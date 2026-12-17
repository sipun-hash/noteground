import SEO from '../components/SEO';
import { SITE_SCHEMAS } from '../utils/seoSchemas';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { uploadToCloudinary } from '../services/cloudinary';
import { generateSlug } from '../utils/slugify';
import { db } from '../services/firebase';
import { cacheService } from '../services/cacheService';
import { useDebounce } from '../hooks/useDebounce';
import { syncPublicProfile } from '../services/publicProfile';
import { formatRelativeTimeCompact } from '../utils/dateFormat';
import { 
    collection, 
    updateDoc, 
    setDoc,
    doc, 
    query, 
    where, 
    orderBy, 
    onSnapshot, 
    increment, 
    arrayUnion, 
    getDocs, 
    serverTimestamp,
    limit,
    runTransaction
} from 'firebase/firestore';
import { 
    Award, 
    Zap, 
    Plus, 
    Search, 
    X, 
    ChevronLeft, 
    User, 
    Clock, 
    Check, 
    CheckCircle2, 
    AlertTriangle, 
    UploadCloud, 
    FileText, 
    Link2, 
    Send, 
    Sparkles,
    Trash2,
    HelpCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ConfirmModal, ButtonLoader } from '../components/Feedback';
import { CompactNoteItemSkeleton } from '../components/Skeleton';
import { getCreditSystemGuide } from '../utils/creditRules';

const Bounties = () => {
    const { currentUser, userProfile } = useAuth();
    const config = useConfig();
    const { creditsPerUpload = 5, downloadCost = 1, autoVerifyNotes = false } = config;
    const creditGuide = useMemo(() => getCreditSystemGuide({ creditsPerUpload, downloadCost }), [creditsPerUpload, downloadCost]);
    const [showBountyGuide, setShowBountyGuide] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();

    useEffect(() => {
        if (location.state && location.state.prefilledTitle) {
            setRequestForm(prev => ({
                ...prev,
                title: location.state.prefilledTitle
            }));
            setShowRequestModal(true);
            // Clean browser history state cleanly without breaking React Router
            window.history.replaceState(null, '', window.location.pathname);
        }
    }, [location.state]);

    // Board states with in-memory caching
    const cachedRequests = cacheService.get('bounties:requests') || [];
    const [requests, setRequests] = useState(cachedRequests);
    const [loading, setLoading] = useState(cachedRequests.length === 0);
    const [searchQuery, setSearchQuery] = useState('');
    const debouncedSearch = useDebounce(searchQuery, 250);
    const [activeTab, setActiveTab] = useState('active'); // active, fulfilled, mine
    const [selectedRequest, setSelectedRequest] = useState(null);

    // Modal states
    const [showRequestModal, setShowRequestModal] = useState(false);
    const [showFulfillModal, setShowFulfillModal] = useState(false);
    const [showCancelModal, setShowCancelModal] = useState(false);

    // Form states - Creating Request
    const [requestForm, setRequestForm] = useState({
        title: '',
        subject: '',
        description: '',
        bountyAmount: 5
    });
    const [requestError, setRequestError] = useState('');
    const [submittingRequest, setSubmittingRequest] = useState(false);
    const [bountyDropdownOpen, setBountyDropdownOpen] = useState(false);

    // Form states - Fulfilling Request
    const [fulfillTab, setFulfillTab] = useState('upload'); // upload, link
    const [fulfillFile, setFulfillFile] = useState(null);
    const [fulfillNotesList, setFulfillNotesList] = useState([]);
    const [loadingNotes, setLoadingNotes] = useState(false);
    const [selectedExistingNote, setSelectedExistingNote] = useState(null);
    const [fulfillError, setFulfillError] = useState('');
    const [submittingFulfillment, setSubmittingFulfillment] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef(null);

    // Real-time snapshot listener with cache update
    useEffect(() => {
        const q = query(collection(db, 'requests'), orderBy('createdAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setRequests(list);
            cacheService.set('bounties:requests', list, 2 * 60 * 1000);
            setLoading(false);
        }, (error) => {
            console.error("Firestore real-time subscription error:", error);
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    // Fetch user's existing uploads for linking
    const fetchUserNotes = async () => {
        if (!currentUser) return;
        setLoadingNotes(true);
        try {
            const q = query(
                collection(db, 'notes'), 
                where('uploadedBy', '==', currentUser.uid)
            );
            const snap = await getDocs(q);
            const list = snap.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .filter(n => n.archived !== true);
            setFulfillNotesList(list);
        } catch (err) {
            console.error("Error fetching user notes:", err);
        } finally {
            setLoadingNotes(false);
        }
    };

    useEffect(() => {
        if (showFulfillModal && fulfillTab === 'link') {
            fetchUserNotes();
        }
    }, [showFulfillModal, fulfillTab]);

    // Handle creating a request
    const handleCreateRequest = async (e) => {
        e.preventDefault();
        setRequestError('');

        if (!currentUser) {
            setRequestError('You must be signed in to request a note.');
            return;
        }

        const title = requestForm.title.trim();
        const subject = requestForm.subject.trim();
        const description = requestForm.description.trim();
        const bounty = parseInt(requestForm.bountyAmount);

        if (!title || !subject || !description) {
            setRequestError('Please fill in all fields.');
            return;
        }

        if (title.length < 5) {
            setRequestError('Title must be at least 5 characters long.');
            return;
        }

        if (description.length < 15) {
            setRequestError('Description must be at least 15 characters to explain what you need.');
            return;
        }

        const currentCredits = userProfile?.credits ?? 0;
        if (currentCredits < bounty) {
            setRequestError(`Insufficient credits. You need ${bounty} credits, but you only have ${currentCredits}.`);
            return;
        }

        setSubmittingRequest(true);
        try {
            const userRef = doc(db, 'users', currentUser.uid);
            const reqRef = doc(collection(db, 'requests'));

            await runTransaction(db, async (transaction) => {
                const userSnap = await transaction.get(userRef);
                const liveCredits = userSnap.exists() ? Number(userSnap.data().credits ?? 0) : 0;
                if (liveCredits < bounty) {
                    throw new Error(`Insufficient credits. You need ${bounty} credits, but you only have ${liveCredits}.`);
                }

                transaction.update(userRef, {
                    credits: increment(-bounty),
                    lastBountyActionId: reqRef.id,
                    lastCreditAction: `bounty_stake:${reqRef.id}`
                });

                transaction.set(reqRef, {
                    title,
                    subject: subject.toLowerCase(),
                    description,
                    bountyAmount: bounty,
                    requestedBy: currentUser.uid,
                    userName: currentUser.displayName || 'Anonymous Student',
                    userPhoto: currentUser.photoURL || '',
                    fulfilled: false,
                    fulfilledBy: null,
                    fulfilledByName: null,
                    noteId: null,
                    noteSlug: null,
                    createdAt: serverTimestamp(),
                    fulfilledAt: null
                });
            });

            // Reset request form
            setRequestForm({
                title: '',
                subject: '',
                description: '',
                bountyAmount: 5
            });
            setShowRequestModal(false);
        } catch (err) {
            console.error("Error creating request:", err);
            setRequestError(err.message || 'Failed to create request. Please try again.');
        } finally {
            setSubmittingRequest(false);
        }
    };

    // Handle canceling a request (refunds credits atomically)
    const handleCancelRequest = async () => {
        if (!selectedRequest || !currentUser) return;
        if (selectedRequest.requestedBy !== currentUser.uid) return;

        setLoading(true);
        try {
            const reqRef = doc(db, 'requests', selectedRequest.id);
            const userRef = doc(db, 'users', currentUser.uid);

            await runTransaction(db, async (transaction) => {
                const reqDoc = await transaction.get(reqRef);
                if (!reqDoc.exists()) {
                    throw new Error("Request no longer exists or has already been canceled.");
                }

                const reqData = reqDoc.data();
                if (reqData.fulfilled) {
                    throw new Error("Cannot cancel a request that has already been fulfilled.");
                }

                // Atomically refund credits and delete the request
                transaction.update(userRef, {
                    credits: increment(reqData.bountyAmount || selectedRequest.bountyAmount || 5),
                    lastBountyActionId: reqRef.id,
                    lastCreditAction: `bounty_refund:${reqRef.id}`
                });
                transaction.delete(reqRef);
            });

            setShowCancelModal(false);
            setSelectedRequest(null);
        } catch (err) {
            console.error("Error canceling request atomically:", err);
            alert(err.message || "Failed to cancel request. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    // Fulfill by Uploading a New PDF
    const handleFulfillByUpload = async (e) => {
        e.preventDefault();
        setFulfillError('');

        if (!fulfillFile) {
            setFulfillError('Please select a PDF file to upload.');
            return;
        }
        if (selectedRequest?.requestedBy === currentUser?.uid) {
            setFulfillError('You cannot fulfill your own request.');
            return;
        }

        setSubmittingFulfillment(true);
        try {
            // 1. Generate unique slug for the note
            let baseSlug = generateSlug(selectedRequest.title);
            let finalSlug = baseSlug;
            let slugExists = true;
            let counter = 1;
            while(slugExists) {
                const slugQuery = query(collection(db, 'notes'), where('slug', '==', finalSlug), limit(1));
                const slugSnap = await getDocs(slugQuery);
                if(slugSnap.empty) {
                    slugExists = false;
                } else {
                    finalSlug = `${baseSlug}-${counter}`;
                    counter++;
                }
            }

            // 2. Upload file to Cloudinary (strictly verified PDF)
            const { url, publicId, pages } = await uploadToCloudinary(fulfillFile, { expectPdf: true });

            const reward = Number.isInteger(creditsPerUpload) ? creditsPerUpload : 5;
            const requestRef = doc(db, 'requests', selectedRequest.id);
            const fulfillerRef = doc(db, 'users', currentUser.uid);
            const noteRef = doc(collection(db, 'notes'));
            let totalReward = Number(selectedRequest.bountyAmount || 0) + reward;

            await runTransaction(db, async (transaction) => {
                const reqSnap = await transaction.get(requestRef);
                if (!reqSnap.exists()) throw new Error('Request no longer exists.');
                const reqData = reqSnap.data();
                if (reqData.fulfilled) throw new Error('This request has already been fulfilled.');
                if (reqData.requestedBy === currentUser.uid) throw new Error('You cannot fulfill your own request.');

                const bountyAmt = Number(reqData.bountyAmount || selectedRequest.bountyAmount || 0);
                totalReward = bountyAmt + reward;

                const rawReqTitle = String(selectedRequest?.title || 'Requested Note').trim() || 'Requested Note';
                const fulfillSuffix = ' (Fulfillment)';
                const fulfillTitle = `${rawReqTitle.slice(0, 180 - fulfillSuffix.length).trim()}${fulfillSuffix}`;
                const fulfillPrefix = 'Uploaded to fulfill note request bounty: "';
                const fulfillDescBody = String(selectedRequest?.description || '').trim().slice(0, 2000 - fulfillPrefix.length - 1);
                const fulfillSubject = String(selectedRequest?.subject || 'general').trim().toLowerCase().slice(0, 80) || 'general';
                transaction.set(noteRef, {
                    title: fulfillTitle,
                    subject: fulfillSubject,
                    slug: finalSlug,
                    description: `${fulfillPrefix}${fulfillDescBody}"`,
                    fileURL: url,
                    publicId,
                    pages: pages || 1,
                    uploadedBy: currentUser.uid,
                    userName: (currentUser.displayName || 'Anonymous Student').trim().slice(0, 80) || 'Anonymous Student',
                    userPhoto: currentUser.photoURL || '',
                    downloadCount: 0,
                    viewCount: 0,
                    verified: !!autoVerifyNotes,
                    rewardCredits: reward,
                    createdAt: serverTimestamp()
                });

                transaction.update(requestRef, {
                    fulfilled: true,
                    fulfilledBy: currentUser.uid,
                    fulfilledByName: currentUser.displayName || 'Anonymous Student',
                    noteId: noteRef.id,
                    noteSlug: finalSlug,
                    fulfilledAt: serverTimestamp()
                });

                const fulfillerNotif = {
                    id: 'bf_' + Date.now().toString() + Math.random().toString(36).substr(2, 5),
                    type: 'credit',
                    title: 'Bounty Reward Claimed!',
                    message: `You earned +${totalReward} credits for fulfilling "${selectedRequest.title.slice(0, 80)}" with a new upload.`,
                    time: new Date().toISOString(),
                    read: false
                };

                transaction.update(fulfillerRef, {
                    uploadCount: increment(1),
                    credits: increment(totalReward),
                    lastRewardNoteId: noteRef.id,
                    lastBountyActionId: requestRef.id,
                    lastCreditAction: `bounty_upload:${noteRef.id}:${requestRef.id}`,
                    notifications: arrayUnion(fulfillerNotif)
                });
            });

            syncPublicProfile(currentUser.uid, { uploadCount: Number(userProfile?.uploadCount || 0) + 1 });

            // Notify the requester via dedicated inbox subcollection (best-effort; never breaks atomic fulfillment)
            try {
                const notifId = 'br_' + Date.now().toString() + Math.random().toString(36).substr(2, 5);
                const requesterNotifRef = doc(db, 'users', selectedRequest.requestedBy, 'notifications', notifId);
                await setDoc(requesterNotifRef, {
                    id: notifId,
                    type: 'award',
                    title: 'Bounty Request Fulfilled!',
                    message: `${(currentUser.displayName || 'A classmate').slice(0, 50)} fulfilled your request for "${selectedRequest.title.slice(0, 80)}".`,
                    time: new Date().toISOString(),
                    read: false,
                    senderId: currentUser.uid,
                    requestId: requestRef.id
                });
            } catch { /* ignore notification permission/missing-user error */ }

            // Reset states
            setFulfillFile(null);
            setShowFulfillModal(false);
            setSelectedRequest(null);
        } catch (err) {
            console.error("Fulfillment upload failed:", err);
            setFulfillError(err.message || 'Upload failed. Please try again.');
        } finally {
            setSubmittingFulfillment(false);
        }
    };

    // Fulfill by Linking an Existing Note
    const handleFulfillByLink = async () => {
        setFulfillError('');
        if (!selectedExistingNote) {
            setFulfillError('Please select one of your uploaded notes.');
            return;
        }
        if (selectedRequest?.requestedBy === currentUser?.uid) {
            setFulfillError('You cannot fulfill your own request.');
            return;
        }

        setSubmittingFulfillment(true);
        try {
            const requestRef = doc(db, 'requests', selectedRequest.id);
            const fulfillerRef = doc(db, 'users', currentUser.uid);

            await runTransaction(db, async (transaction) => {
                const reqSnap = await transaction.get(requestRef);
                if (!reqSnap.exists()) throw new Error('Request no longer exists.');
                const reqData = reqSnap.data();
                if (reqData.fulfilled) throw new Error('This request has already been fulfilled.');
                if (reqData.requestedBy === currentUser.uid) throw new Error('You cannot fulfill your own request.');

                const bountyAmt = Number(reqData.bountyAmount || selectedRequest.bountyAmount || 0);

                transaction.update(requestRef, {
                    fulfilled: true,
                    fulfilledBy: currentUser.uid,
                    fulfilledByName: currentUser.displayName || 'Anonymous Student',
                    noteId: selectedExistingNote.id,
                    noteSlug: selectedExistingNote.slug,
                    fulfilledAt: serverTimestamp()
                });

                const fulfillerNotif = {
                    id: 'bfl_' + Date.now().toString() + Math.random().toString(36).substr(2, 5),
                    type: 'credit',
                    title: 'Bounty Claimed!',
                    message: `You earned +${bountyAmt} credits for linking your note to "${selectedRequest.title.slice(0, 80)}".`,
                    time: new Date().toISOString(),
                    read: false
                };

                transaction.update(fulfillerRef, {
                    credits: increment(bountyAmt),
                    lastBountyActionId: requestRef.id,
                    lastCreditAction: `bounty_link:${requestRef.id}`,
                    notifications: arrayUnion(fulfillerNotif)
                });
            });

            // Notify the requester via dedicated inbox subcollection (best-effort)
            try {
                const notifId = 'br_' + Date.now().toString() + Math.random().toString(36).substr(2, 5);
                const requesterNotifRef = doc(db, 'users', selectedRequest.requestedBy, 'notifications', notifId);
                await setDoc(requesterNotifRef, {
                    id: notifId,
                    type: 'award',
                    title: 'Bounty Request Fulfilled!',
                    message: `${(currentUser.displayName || 'A classmate').slice(0, 50)} linked their note to fulfill "${selectedRequest.title.slice(0, 80)}".`,
                    time: new Date().toISOString(),
                    read: false,
                    senderId: currentUser.uid,
                    requestId: requestRef.id
                });
            } catch { /* ignore */ }

            setShowFulfillModal(false);
            setSelectedRequest(null);
            setSelectedExistingNote(null);
        } catch (err) {
            console.error("Fulfillment linking failed:", err);
            setFulfillError(err.message || 'Linking failed. Please try again.');
        } finally {
            setSubmittingFulfillment(false);
        }
    };

    // Filtered lists with memoization and debounced search
    const filteredRequests = useMemo(() => {
        const queryTerm = debouncedSearch.trim().toLowerCase();
        return requests.filter(req => {
            const matchesSearch = !queryTerm || 
                                  req.title?.toLowerCase().includes(queryTerm) || 
                                  req.subject?.toLowerCase().includes(queryTerm);
            
            if (!matchesSearch) return false;

            if (activeTab === 'active') {
                return !req.fulfilled;
            } else if (activeTab === 'fulfilled') {
                return req.fulfilled;
            } else if (activeTab === 'mine') {
                return currentUser && req.requestedBy === currentUser.uid;
            }
            return true;
        });
    }, [requests, debouncedSearch, activeTab, currentUser]);

    const formatTime = (timestamp) => formatRelativeTimeCompact(timestamp);

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.type !== 'application/pdf') {
                setFulfillError('Only PDF files are allowed.');
                return;
            }
            if (file.size > 5 * 1024 * 1024) {
                setFulfillError('File size exceeds 5MB limit.');
                return;
            }
            setFulfillError('');
            setFulfillFile(file);
        }
    };

    return (
        <div className="bounties-wrapper">
            <SEO
                title="Note Bounties – Request & Fulfill Academic Material"
                description="Stuck on a subject? Stake download credits and request missing PYQs, lecture notes, or lab manuals. Help others by fulfilling active note bounties."
                canonicalPath="/bounties"
                structuredData={[
                    ...SITE_SCHEMAS,
                    {
                        '@type': 'WebPage',
                        name: 'Note Bounties – Request & Fulfill Academic Material | Noteground',
                        url: 'https://noteground.in/bounties'
                    }
                ]}
            />

            <style>{`
                .bounties-wrapper {
                    max-width: 1100px;
                    margin: 0 auto;
                    padding: 2rem 1.5rem 6rem;
                }
                .bounties-mobile-header {
                    display: none;
                }
                .bounties-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 1.5rem;
                    margin-bottom: 1.5rem;
                }
                .bounties-title-area {
                    max-width: 650px;
                }
                .bounties-title {
                    font-size: 1.8rem;
                    font-weight: 950;
                    letter-spacing: -1.2px;
                    color: var(--text-main);
                    line-height: 1.1;
                    margin: 0 0 0.15rem 0;
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                }
                .bounties-subtitle {
                    color: var(--text-muted);
                    font-size: 0.85rem;
                    font-weight: 600;
                    line-height: 1.4;
                    margin: 0;
                }
                .bounties-cta-btn {
                    padding: 0.55rem 1.25rem;
                    border-radius: var(--radius-pill);
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    color: white;
                    font-weight: 850;
                    font-size: 0.82rem;
                    display: flex;
                    align-items: center;
                    gap: 0.4rem;
                    border: 1px solid rgba(255, 255, 255, 0.15);
                    cursor: pointer;
                    box-shadow: 0 4px 15px rgba(124, 58, 237, 0.28), 0 2px 4px rgba(0, 0, 0, 0.05);
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .bounties-cta-btn:hover {
                    transform: translateY(-1.5px);
                    box-shadow: 0 8px 22px rgba(124, 58, 237, 0.38), 0 3px 6px rgba(0, 0, 0, 0.08);
                    background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
                }
                .bounties-cta-btn:active {
                    transform: translateY(0.5px);
                    box-shadow: inset 1px 1px 4px rgba(0, 0, 0, 0.25);
                }
                .bounties-controls {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 1rem;
                    margin-bottom: 1.5rem;
                    flex-wrap: wrap;
                }
                .bounties-tabs {
                    display: flex;
                    gap: 0.35rem;
                    background: #f3e8ff;
                    padding: 0.3rem;
                    border-radius: 50px;
                    border: 1px solid rgba(124, 58, 237, 0.12);
                    box-shadow: inset 2px 2px 6px rgba(124, 58, 237, 0.12);
                }
                .bounties-tab-btn {
                    padding: 0.4rem 1.1rem;
                    border-radius: 50px;
                    font-size: 0.8rem;
                    font-weight: 800;
                    border: none;
                    background: transparent;
                    color: var(--text-muted);
                    cursor: pointer;
                    transition: color 0.2s ease;
                    position: relative;
                }
                .bounties-tab-btn.active {
                    color: var(--primary);
                }
                .bounties-search-wrap {
                    position: relative;
                    width: 320px;
                }
                .bounties-search-input {
                    width: 100%;
                    padding: 0.55rem 1rem 0.55rem 2.3rem;
                    border-radius: 50px;
                    border: 1px solid rgba(124, 58, 237, 0.12);
                    background: #fdfcff;
                    font-size: 0.82rem;
                    font-weight: 600;
                    outline: none;
                    box-shadow: inset 2px 2px 5px rgba(124, 58, 237, 0.08), inset -2px -2px 5px rgba(255, 255, 255, 0.8);
                    transition: all 0.2s ease;
                }
                .bounties-search-input::placeholder {
                    font-style: italic;
                    color: var(--text-muted);
                    opacity: 0.75;
                    font-weight: 500;
                }
                .bounties-search-input:focus {
                    background: #ffffff;
                    border-color: var(--primary-accent);
                    box-shadow: inset 2px 2px 5px rgba(163, 177, 198, 0.3), inset -2px -2px 5px rgba(255, 255, 255, 0.9), 0 0 0 3px rgba(99, 102, 241, 0.12);
                }
                .bounties-recessed-tray {
                    background: #f5f3ff !important;
                    box-shadow: inset 0 6px 12px rgba(124, 58, 237, 0.1), inset 0 -6px 12px rgba(255, 255, 255, 0.85) !important;
                    border-radius: 24px !important;
                    padding: 0.75rem !important;
                    border: 1.5px solid rgba(124, 58, 237, 0.18) !important;
                    overflow: hidden !important;
                    width: 100% !important;
                    margin-top: 1rem !important;
                }
                .bounties-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
                    gap: 1.25rem;
                }
                .bounty-card {
                    background: #ffffff !important;
                    border: 1px solid rgba(0, 0, 0, 0.04) !important;
                    border-radius: 20px !important;
                    padding: 1.5rem;
                    display: flex;
                    flex-direction: column;
                    gap: 1.1rem;
                    position: relative;
                    overflow: hidden;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
                    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.02), 0 1px 3px rgba(0, 0, 0, 0.01) !important;
                }
                .bounty-card:hover {
                    box-shadow: 0 10px 20px rgba(163, 177, 198, 0.25), 0 4px 8px rgba(163, 177, 198, 0.15) !important;
                    transform: translateY(-2px) !important;
                }
                .bounty-card-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-start;
                    gap: 0.75rem;
                }
                .bounty-card-subject {
                    background: rgba(99, 102, 241, 0.08);
                    color: var(--primary);
                    font-size: 0.68rem;
                    font-weight: 800;
                    padding: 0.2rem 0.65rem;
                    border-radius: 50px;
                    text-transform: capitalize;
                }
                .bounty-card-amount {
                    display: flex;
                    align-items: center;
                    gap: 0.25rem;
                    background: #fef3c7;
                    color: #d97706;
                    font-size: 0.75rem;
                    font-weight: 900;
                    padding: 0.25rem 0.65rem;
                    border-radius: 50px;
                    box-shadow: 0 4px 10px rgba(217, 119, 6, 0.1);
                }
                .bounty-card-title {
                    font-size: 1.05rem;
                    fontWeight: 900;
                    color: var(--text-main);
                    line-height: 1.3;
                    letter-spacing: -0.2px;
                }
                .bounty-card-desc {
                    color: var(--text-muted);
                    font-size: 0.78rem;
                    line-height: 1.45;
                    font-weight: 600;
                    flex: 1;
                }
                .bounty-card-footer {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    border-top: 1px solid rgba(0,0,0,0.04);
                    padding-top: 0.85rem;
                }
                .bounty-card-user {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    font-size: 0.72rem;
                    font-weight: 700;
                    color: var(--text-main);
                }
                .bounty-card-avatar {
                    width: 24px;
                    height: 24px;
                    border-radius: 50%;
                    background: #f1f5f9;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 0.6rem;
                    color: var(--text-muted);
                }
                .bounty-card-time {
                    font-size: 0.7rem;
                    color: var(--text-muted);
                    font-weight: 600;
                    display: flex;
                    align-items: center;
                    gap: 0.25rem;
                }
                .bounty-card-btn {
                    width: 100%;
                    padding: 0.55rem;
                    border-radius: 14px;
                    border: none;
                    background: #1e293b;
                    color: white;
                    font-weight: 800;
                    font-size: 0.78rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.35rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .bounty-card-btn:hover {
                    background: var(--primary);
                }
                .bounty-card-btn.secondary {
                    background: #f1f5f9;
                    color: #ef4444;
                }
                .bounty-card-btn.secondary:hover {
                    background: #fee2e2;
                }
                .bounty-card-btn.success {
                    background: rgba(16, 185, 129, 0.1);
                    color: #059669;
                    cursor: default;
                }

                /* Modals Styling */
                .modal-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.4);
                    backdrop-filter: blur(8px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 1200;
                    padding: 1rem;
                }
                .modal-card {
                    background: white;
                    border-radius: 24px;
                    width: 100%;
                    max-width: 520px;
                    max-height: 90vh;
                    overflow-y: auto;
                    box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25);
                    border: 1px solid rgba(255,255,255,0.7);
                    display: flex;
                    flex-direction: column;
                }
                .modal-header {
                    padding: 1.5rem;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    border-bottom: 1px solid #f1f5f9;
                }
                .modal-title {
                    font-size: 1.25rem;
                    font-weight: 900;
                    letter-spacing: -0.5px;
                    color: var(--text-main);
                }
                .modal-body {
                    padding: 1.5rem;
                    display: flex;
                    flex-direction: column;
                    gap: 1.25rem;
                }
                .modal-close-btn {
                    border: none;
                    background: transparent;
                    color: var(--text-muted);
                    cursor: pointer;
                    padding: 0.25rem;
                    border-radius: 50%;
                    transition: all 0.2s;
                }
                .modal-close-btn:hover {
                    background: #f1f5f9;
                    color: var(--text-main);
                }
                
                .form-group {
                    display: flex;
                    flex-direction: column;
                    gap: 0.45rem;
                }
                .form-label {
                    font-size: 0.78rem;
                    font-weight: 800;
                    color: var(--text-main);
                }
                 .form-input, .form-textarea, .form-select {
                    padding: 0.75rem 1rem;
                    border-radius: 14px;
                    font-size: 0.82rem;
                    font-weight: 600;
                    font-family: inherit;
                    background: var(--surface);
                    border: 1px solid rgba(124, 58, 237, 0.08);
                    outline: none;
                    box-shadow: var(--shadow-inset);
                    transition: all 0.2s ease;
                }
                .form-input:focus, .form-textarea:focus, .form-select:focus {
                    border-color: var(--primary-accent);
                    box-shadow: inset 2px 2px 5px rgba(163, 177, 198, 0.5), inset -2px -2px 5px rgba(255, 255, 255, 0.8), 0 0 0 3px rgba(99, 102, 241, 0.12);
                    background: white;
                }
                .form-textarea::placeholder {
                    font-family: inherit;
                    font-style: italic;
                    font-weight: 500;
                    color: var(--text-muted);
                    opacity: 0.85;
                }

                .fulfill-tabs {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    background: #f1f5f9;
                    padding: 0.25rem;
                    border-radius: 14px;
                    margin-bottom: 1rem;
                }
                .fulfill-tab-btn {
                    padding: 0.5rem;
                    font-size: 0.78rem;
                    font-weight: 800;
                    border: none;
                    background: transparent;
                    color: var(--text-muted);
                    cursor: pointer;
                    border-radius: 11px;
                    transition: all 0.2s;
                }
                .fulfill-tab-btn.active {
                    background: white;
                    color: var(--primary);
                    box-shadow: 0 2px 6px rgba(0,0,0,0.04);
                }
                .dropzone-area {
                    border: 2px dashed rgba(163, 177, 198, 0.5);
                    border-radius: 16px;
                    padding: 1.75rem 1rem;
                    text-align: center;
                    cursor: pointer;
                    transition: all 0.25s ease;
                }
                .dropzone-area:hover, .dropzone-area.dragging {
                    border-color: var(--primary);
                    background: rgba(99, 102, 241, 0.02);
                }

                .linked-note-card {
                    padding: 0.75rem 1rem;
                    border-radius: 14px;
                    border: 1px solid rgba(0,0,0,0.06);
                    background: #f8fafc;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    transition: all 0.2s;
                }
                .linked-note-card:hover {
                    border-color: var(--primary);
                    background: white;
                }
                .linked-note-card.selected {
                    border-color: #059669;
                    background: rgba(16, 185, 129, 0.02);
                    box-shadow: 0 4px 10px rgba(16, 185, 129, 0.05);
                }

                @media (max-width: 768px) {
                    .bounties-wrapper {
                        padding-top: 1rem !important;
                        margin-top: -70px !important;
                    }
                    .bounties-header {
                        display: none !important;
                    }
                    .bounties-back-btn-desktop {
                        display: none !important;
                    }
                    .bounties-mobile-header {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        padding: 0.8rem 1rem;
                        background: rgba(255, 255, 255, 0.85);
                        backdrop-filter: blur(20px);
                        -webkit-backdrop-filter: blur(20px);
                        border-bottom: 1px solid rgba(124, 58, 237, 0.08);
                        position: sticky;
                        top: 0;
                        z-index: 100;
                        margin: -1rem -1.5rem 1.25rem -1.5rem;
                        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.02);
                    }
                    .bounties-mobile-back {
                        background: transparent;
                        border: none;
                        color: var(--text-main);
                        padding: 0.4rem;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }
                    .bounties-mobile-title {
                        font-weight: 850;
                        font-size: 1rem;
                        color: var(--text-main);
                        letter-spacing: -0.2px;
                    }
                    .bounties-mobile-cta {
                        background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                        color: white;
                        border: none;
                        padding: 0.45rem 0.85rem;
                        border-radius: 20px;
                        font-weight: 800;
                        font-size: 0.75rem;
                        display: flex;
                        align-items: center;
                        gap: 4px;
                        box-shadow: 0 4px 10px rgba(124, 58, 237, 0.2);
                    }
                    .bounties-controls {
                        flex-direction: column;
                        align-items: stretch;
                        gap: 0.75rem;
                        margin-bottom: 1rem;
                    }
                    .bounties-tabs {
                        width: 100%;
                        display: grid;
                        grid-template-columns: repeat(auto-fit, minmax(1px, 1fr));
                    }
                    .bounties-tab-btn {
                        padding: 0.45rem 0.5rem;
                        text-align: center;
                    }
                    .bounties-search-wrap {
                        width: 100%;
                    }
                }
            `}</style>

            {/* Custom Mobile Header */}
            <div className="bounties-mobile-header">
                <button onClick={() => navigate('/')} className="bounties-mobile-back">
                    <ChevronLeft size={20} strokeWidth={2.5} />
                </button>
                <span className="bounties-mobile-title">Note Bounties</span>
                <button className="bounties-mobile-cta" onClick={() => {
                    if (!currentUser) navigate('/login');
                    else setShowRequestModal(true);
                }}>
                    <Plus size={15} strokeWidth={3} /> Request
                </button>
            </div>

            <button onClick={() => navigate('/')}
                className="bounties-back-btn-desktop"
                style={{
                    display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--primary-accent)',
                    marginBottom: '0.65rem', fontWeight: '800', fontSize: '0.78rem', background: 'transparent',
                    padding: 0, border: 'none', cursor: 'pointer', transition: 'all 0.3s ease', width: 'fit-content'
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'translateX(-3px)'; }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'translateX(0)'; }}
            >
                <ChevronLeft size={14} strokeWidth={3} /> Back to study feed
            </button>

            {/* Header Area */}
            <div className="bounties-header">
                <div className="bounties-title-area">
                    <h1 className="bounties-title">
                        Note <span style={{ background: 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Bounties</span>
                    </h1>
                    <p className="bounties-subtitle">
                        Stake credits to request missing notes, earn payouts immediately when fulfilling requests, or cancel open requests anytime for a full refund.
                    </p>
                    <button
                        type="button"
                        onClick={() => setShowBountyGuide(v => !v)}
                        aria-expanded={showBountyGuide}
                        style={{
                            marginTop: '0.45rem',
                            background: 'rgba(124, 58, 237, 0.08)',
                            color: '#6d28d9',
                            border: '1px solid rgba(124, 58, 237, 0.16)',
                            borderRadius: '999px',
                            padding: '0.28rem 0.72rem',
                            fontSize: '0.72rem',
                            fontWeight: '800',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            cursor: 'pointer'
                        }}
                    >
                        <HelpCircle size={13} />
                        {showBountyGuide ? 'Hide how credits & bounties work' : 'How credits, payouts & refunds work'}
                    </button>
                </div>
                <button className="bounties-cta-btn" onClick={() => {
                    if (!currentUser) navigate('/login');
                    else setShowRequestModal(true);
                }}>
                    <Plus size={16} strokeWidth={3} /> Request Note
                </button>
            </div>

            {showBountyGuide && (
                <div
                    style={{
                        background: '#ffffff',
                        borderRadius: '18px',
                        padding: '1rem 1.2rem',
                        marginBottom: '1.15rem',
                        border: '1px solid rgba(124, 58, 237, 0.14)',
                        boxShadow: '0 4px 14px rgba(124, 58, 237, 0.06)',
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                        gap: '0.85rem',
                        fontSize: '0.75rem',
                        lineHeight: 1.5
                    }}
                >
                    <div>
                        <div style={{ fontWeight: '850', color: '#6d28d9', marginBottom: '0.2rem' }}>1. Earn &amp; Spend Credits</div>
                        <p style={{ margin: 0, color: 'var(--text-muted)', fontWeight: '600' }}>
                            New accounts start with +5 credits. Upload PDFs (+{creditsPerUpload}), fulfill bounties (+5 to +50), or spend -{downloadCost} credit once per unique note download (re-downloads are free).
                        </p>
                    </div>
                    <div>
                        <div style={{ fontWeight: '850', color: '#047857', marginBottom: '0.2rem' }}>2. When Rewards Are Paid</div>
                        <p style={{ margin: 0, color: 'var(--text-muted)', fontWeight: '600' }}>
                            {creditGuide.payoutTiming}
                        </p>
                    </div>
                    <div>
                        <div style={{ fontWeight: '850', color: '#b45309', marginBottom: '0.2rem' }}>3. If Unfulfilled</div>
                        <p style={{ margin: 0, color: 'var(--text-muted)', fontWeight: '600' }}>
                            {creditGuide.unfulfilledPolicy}
                        </p>
                    </div>
                </div>
            )}

            {/* Controls Row */}
            <div className="bounties-controls">
                <div className="bounties-tabs">
                    <button 
                        className={`bounties-tab-btn ${activeTab === 'active' ? 'active' : ''}`}
                        onClick={() => setActiveTab('active')}
                    >
                        {activeTab === 'active' && (
                            <motion.div 
                                layoutId="activeBountiesTab"
                                style={{
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    bottom: 0,
                                    background: 'white',
                                    borderRadius: '50px',
                                    boxShadow: '0 4px 10px rgba(124, 58, 237, 0.12), 0 2px 4px rgba(0, 0, 0, 0.02)',
                                    zIndex: 0
                                }}
                                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                            />
                        )}
                        <span style={{ position: 'relative', zIndex: 1 }}>Active Requests</span>
                    </button>
                    <button 
                        className={`bounties-tab-btn ${activeTab === 'fulfilled' ? 'active' : ''}`}
                        onClick={() => setActiveTab('fulfilled')}
                    >
                        {activeTab === 'fulfilled' && (
                            <motion.div 
                                layoutId="activeBountiesTab"
                                style={{
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    bottom: 0,
                                    background: 'white',
                                    borderRadius: '50px',
                                    boxShadow: '0 4px 10px rgba(124, 58, 237, 0.12), 0 2px 4px rgba(0, 0, 0, 0.02)',
                                    zIndex: 0
                                }}
                                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                            />
                        )}
                        <span style={{ position: 'relative', zIndex: 1 }}>Fulfilled</span>
                    </button>
                    {currentUser && (
                        <button 
                            className={`bounties-tab-btn ${activeTab === 'mine' ? 'active' : ''}`}
                            onClick={() => setActiveTab('mine')}
                        >
                            {activeTab === 'mine' && (
                                <motion.div 
                                    layoutId="activeBountiesTab"
                                    style={{
                                        position: 'absolute',
                                        top: 0,
                                        left: 0,
                                        right: 0,
                                        bottom: 0,
                                        background: 'white',
                                        borderRadius: '50px',
                                        boxShadow: '0 4px 10px rgba(124, 58, 237, 0.12), 0 2px 4px rgba(0, 0, 0, 0.02)',
                                        zIndex: 0
                                    }}
                                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                                />
                            )}
                            <span style={{ position: 'relative', zIndex: 1 }}>My Requests</span>
                        </button>
                    )}
                </div>

                <div className="bounties-search-wrap">
                    <Search size={15} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input 
                        type="text" 
                        placeholder="Search subject or keywords..." 
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="bounties-search-input"
                    />
                </div>
            </div>

            {loading ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
                    {[...Array(6)].map((_, i) => (
                        <div key={i} className="soft-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div className="skeleton skeleton-pill" style={{ width: '80px', height: '22px' }} />
                                <div className="skeleton skeleton-pill" style={{ width: '90px', height: '22px' }} />
                            </div>
                            <div className="skeleton skeleton-title" style={{ width: '85%', height: '18px' }} />
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <div className="skeleton skeleton-text" style={{ width: '100%', height: '12px' }} />
                                <div className="skeleton skeleton-text" style={{ width: '70%', height: '12px' }} />
                            </div>
                            <div style={{ marginTop: 'auto', paddingTop: '0.75rem', borderTop: '1px solid rgba(0,0,0,0.04)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div className="skeleton skeleton-text" style={{ width: '60px', height: '10px' }} />
                                <div className="skeleton skeleton-pill" style={{ width: '85px', height: '28px' }} />
                            </div>
                        </div>
                    ))}
                </div>
            ) : filteredRequests.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '5rem 2rem', background: 'white', borderRadius: '24px', border: '1px solid rgba(0,0,0,0.03)' }}>
                    <AlertTriangle size={36} color="var(--text-muted)" style={{ margin: '0 auto 1rem' }} />
                    <h3 style={{ fontWeight: '800', fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '0.25rem' }}>No requests found</h3>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: '600' }}>
                        {searchQuery ? "Try searching for a different subject or term." : "Be the first to request a study note or resource!"}
                    </p>
                </div>
            ) : (
                <div className="bounties-recessed-tray">
                    <div className="bounties-grid">
                        {filteredRequests.map((req) => (
                            <div className="bounty-card" key={req.id}>
                                <div className="bounty-card-header">
                                    <span className="bounty-card-subject">{req.subject}</span>
                                    <span className="bounty-card-amount">
                                        <Zap size={12} fill="currentColor" />
                                        {req.bountyAmount}
                                    </span>
                                </div>

                                <h3 className="bounty-card-title">{req.title}</h3>
                                <p className="bounty-card-desc">{req.description}</p>

                                <div className="bounty-card-footer">
                                    <div className="bounty-card-user">
                                        {req.userPhoto ? (
                                            <img src={req.userPhoto} alt={req.userName} style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover' }} loading="lazy" />
                                        ) : (
                                            <div className="bounty-card-avatar"><User size={12} /></div>
                                        )}
                                        <span>{req.userName}</span>
                                    </div>
                                    <span className="bounty-card-time">
                                        <Clock size={12} />
                                        {formatTime(req.createdAt)}
                                    </span>
                                </div>

                                {/* Conditional Action Buttons */}
                                {req.fulfilled ? (
                                    <Link 
                                        to={`/notes/${req.noteSlug}`}
                                        className="bounty-card-btn"
                                        style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)' }}
                                    >
                                        <Check size={14} strokeWidth={3} /> View Fulfilled Note
                                    </Link>
                                ) : currentUser && req.requestedBy === currentUser.uid ? (
                                    <button 
                                        className="bounty-card-btn secondary"
                                        onClick={() => {
                                            setSelectedRequest(req);
                                            setShowCancelModal(true);
                                        }}
                                    >
                                        <Trash2 size={13} /> Cancel Request (Refund)
                                    </button>
                                ) : (
                                    <button 
                                        className="bounty-card-btn"
                                        onClick={() => {
                                            if (!currentUser) navigate('/login');
                                            else {
                                                setSelectedRequest(req);
                                                setShowFulfillModal(true);
                                            }
                                        }}
                                    >
                                        Fulfill Bounty (+{req.bountyAmount} credits)
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* ── Modal: Request Note ── */}
            <AnimatePresence>
                {showRequestModal && (
                    <div className="modal-overlay" onClick={() => setShowRequestModal(false)}>
                        <motion.div 
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            className="modal-card" 
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h3 className="modal-title">Request Study Material</h3>
                                <button className="modal-close-btn" onClick={() => setShowRequestModal(false)}>
                                    <X size={18} />
                                </button>
                            </div>
                            <form onSubmit={handleCreateRequest}>
                                <div className="modal-body">
                                    {requestError && (
                                        <div style={{ color: '#dc2626', background: '#fef2f2', padding: '0.65rem 1rem', borderRadius: '12px', fontSize: '0.78rem', fontWeight: '700', border: '1px solid #fee2e2' }}>
                                            {requestError}
                                        </div>
                                    )}

                                    <div className="form-group">
                                        <label className="form-label">Title / Topic Needed</label>
                                        <input 
                                            type="text" 
                                            placeholder="e.g. Calculus Unit 3 Solved PYQs (2024)"
                                            required
                                            value={requestForm.title}
                                            onChange={e => setRequestForm({...requestForm, title: e.target.value})}
                                            className="form-input"
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">Subject</label>
                                        <input 
                                            type="text" 
                                            placeholder="e.g. Mathematics"
                                            required
                                            value={requestForm.subject}
                                            onChange={e => setRequestForm({...requestForm, subject: e.target.value})}
                                            className="form-input"
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">Details / Requirements</label>
                                        <textarea 
                                            placeholder="Be descriptive. e.g. 'I specifically need the solved lab records for experiments 5 to 8 showing the circuit diagrams.'"
                                            required
                                            rows={4}
                                            value={requestForm.description}
                                            onChange={e => setRequestForm({...requestForm, description: e.target.value})}
                                            className="form-textarea"
                                        />
                                    </div>

                                    <div className="form-group" style={{ position: 'relative' }}>
                                        <label className="form-label">Bounty Offer (Credits)</label>
                                        
                                        {/* Click outside overlay */}
                                        {bountyDropdownOpen && (
                                            <div 
                                                style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 }} 
                                                onClick={() => setBountyDropdownOpen(false)}
                                            />
                                        )}

                                        <div 
                                            onClick={() => setBountyDropdownOpen(!bountyDropdownOpen)}
                                            style={{
                                                padding: '0.75rem 1rem',
                                                borderRadius: '14px',
                                                fontSize: '0.82rem',
                                                fontWeight: '700',
                                                fontFamily: 'inherit',
                                                background: 'var(--surface)',
                                                border: '1px solid rgba(124, 58, 237, 0.08)',
                                                outline: 'none',
                                                boxShadow: bountyDropdownOpen ? 'inset 2px 2px 5px rgba(163, 177, 198, 0.5), inset -2px -2px 5px rgba(255, 255, 255, 0.8), 0 0 0 3px rgba(99, 102, 241, 0.12)' : 'var(--shadow-inset)',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                color: 'var(--text-main)',
                                                transition: 'all 0.2s ease',
                                                position: 'relative',
                                                zIndex: 1000
                                            }}
                                        >
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <Zap size={14} fill="currentColor" style={{ 
                                                    color: requestForm.bountyAmount === 5 ? '#10b981' : 
                                                           requestForm.bountyAmount === 10 ? '#3b82f6' : 
                                                           requestForm.bountyAmount === 20 ? '#f59e0b' : '#ef4444' 
                                                }} />
                                                <span>
                                                    {requestForm.bountyAmount} Credits ({
                                                        requestForm.bountyAmount === 5 ? 'Basic request' :
                                                        requestForm.bountyAmount === 10 ? 'Medium urgency' :
                                                        requestForm.bountyAmount === 20 ? 'High priority!' : 'Desperate help needed'
                                                    })
                                                </span>
                                            </span>
                                            <span style={{ 
                                                fontSize: '0.55rem', 
                                                color: 'var(--text-muted)',
                                                transform: bountyDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                                                transition: 'transform 0.2s ease'
                                            }}>▼</span>
                                        </div>

                                        <AnimatePresence>
                                            {bountyDropdownOpen && (
                                                <motion.div 
                                                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                                                    transition={{ duration: 0.15, ease: 'easeOut' }}
                                                    style={{
                                                        position: 'absolute',
                                                        bottom: '100%',
                                                        left: 0,
                                                        right: 0,
                                                        zIndex: 1001,
                                                        background: '#ffffff',
                                                        border: '1px solid rgba(124, 58, 237, 0.12)',
                                                        borderRadius: '16px',
                                                        boxShadow: '0 -10px 25px rgba(124, 58, 237, 0.12), 0 -4px 10px rgba(0, 0, 0, 0.04)',
                                                        marginBottom: '0.4rem',
                                                        overflow: 'hidden',
                                                        padding: '0.35rem',
                                                        transformOrigin: 'bottom center'
                                                    }}
                                                >
                                                    {[
                                                        { val: 5, label: '5 Credits', desc: 'Basic request', color: '#10b981' },
                                                        { val: 10, label: '10 Credits', desc: 'Medium urgency', color: '#3b82f6' },
                                                        { val: 20, label: '20 Credits', desc: 'High priority!', color: '#f59e0b' },
                                                        { val: 50, label: '50 Credits', desc: 'Desperate help needed', color: '#ef4444' }
                                                    ].map((opt) => (
                                                        <div 
                                                            key={opt.val}
                                                            onClick={() => {
                                                                setRequestForm({...requestForm, bountyAmount: opt.val});
                                                                setBountyDropdownOpen(false);
                                                            }}
                                                            style={{
                                                                padding: '0.65rem 0.8rem',
                                                                borderRadius: '10px',
                                                                cursor: 'pointer',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                transition: 'all 0.15s ease',
                                                                background: requestForm.bountyAmount === opt.val ? '#f5f3ff' : 'transparent',
                                                                border: requestForm.bountyAmount === opt.val ? '1px solid rgba(124, 58, 237, 0.08)' : '1px solid transparent'
                                                            }}
                                                            onMouseOver={e => {
                                                                e.currentTarget.style.background = '#f5f3ff';
                                                            }}
                                                            onMouseOut={e => {
                                                                e.currentTarget.style.background = requestForm.bountyAmount === opt.val ? '#f5f3ff' : 'transparent';
                                                            }}
                                                        >
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                <Zap size={13} fill="currentColor" style={{ color: opt.color }} />
                                                                <span style={{ fontWeight: '750', fontSize: '0.8rem', color: 'var(--text-main)' }}>
                                                                    {opt.label}
                                                                </span>
                                                            </div>
                                                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '700' }}>
                                                                {opt.desc}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '0.25rem', lineHeight: 1.4 }}>
                                            <Zap size={11} fill="currentColor" style={{ color: '#d97706', flexShrink: 0 }} /> 
                                            Staked credits are reserved now ({userProfile?.credits ?? 0} remaining). Open requests never auto-expire — if unfulfilled, cancel anytime in My Requests for a 100% refund.
                                        </span>
                                    </div>

                                    <button 
                                        type="submit" 
                                        disabled={submittingRequest}
                                        style={{
                                            width: '100%',
                                            padding: '0.75rem',
                                            borderRadius: '14px',
                                            background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
                                            color: 'white',
                                            fontWeight: '850',
                                            fontSize: '0.85rem',
                                            border: 'none',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '0.5rem',
                                            boxShadow: '0 4px 12px rgba(124, 58, 237, 0.25)',
                                            marginTop: '0.5rem',
                                            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                                        }}
                                        onMouseOver={e => {
                                            e.currentTarget.style.transform = 'translateY(-1px)';
                                            e.currentTarget.style.boxShadow = '0 6px 16px rgba(124, 58, 237, 0.35)';
                                        }}
                                        onMouseOut={e => {
                                            e.currentTarget.style.transform = 'translateY(0)';
                                            e.currentTarget.style.boxShadow = '0 4px 12px rgba(124, 58, 237, 0.25)';
                                        }}
                                    >
                                        {submittingRequest ? <ButtonLoader /> : <><Send size={15} /> Stake Bounty & Post</>}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* ── Modal: Fulfill Bounty ── */}
            <AnimatePresence>
                {showFulfillModal && selectedRequest && (
                    <div className="modal-overlay" onClick={() => setShowFulfillModal(false)}>
                        <motion.div 
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            className="modal-card" 
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h3 className="modal-title">Fulfill Note Request</h3>
                                <button className="modal-close-btn" onClick={() => setShowFulfillModal(false)}>
                                    <X size={18} />
                                </button>
                            </div>
                            <div className="modal-body">
                                {/* Bounty Brief */}
                                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '16px', border: '1px solid rgba(0,0,0,0.03)' }}>
                                    <h4 style={{ fontWeight: '800', fontSize: '0.85rem', marginBottom: '0.2rem', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                        <Award size={14} color="var(--primary)" /> {selectedRequest.title}
                                    </h4>
                                    <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                                        Staked Bounty: <span style={{ color: '#d97706', fontWeight: '800' }}>{selectedRequest.bountyAmount} credits</span>
                                    </p>
                                </div>

                                {fulfillError && (
                                    <div style={{ color: '#dc2626', background: '#fef2f2', padding: '0.65rem 1rem', borderRadius: '12px', fontSize: '0.78rem', fontWeight: '700', border: '1px solid #fee2e2' }}>
                                        {fulfillError}
                                    </div>
                                )}

                                {/* Choice Tabs */}
                                <div className="fulfill-tabs">
                                    <button 
                                        className={`fulfill-tab-btn ${fulfillTab === 'upload' ? 'active' : ''}`}
                                        onClick={() => setFulfillTab('upload')}
                                    >
                                        Upload New PDF
                                    </button>
                                    <button 
                                        className={`fulfill-tab-btn ${fulfillTab === 'link' ? 'active' : ''}`}
                                        onClick={() => setFulfillTab('link')}
                                    >
                                        Link Existing Note
                                    </button>
                                </div>

                                {fulfillTab === 'upload' ? (
                                    <form onSubmit={handleFulfillByUpload}>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                            <div 
                                                className={`dropzone-area ${isDragging ? 'dragging' : ''}`}
                                                onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                                                onDragLeave={() => setIsDragging(false)}
                                                onDrop={e => {
                                                    e.preventDefault();
                                                    setIsDragging(false);
                                                    const files = e.dataTransfer.files;
                                                    if (files.length) handleFileChange({ target: { files } });
                                                }}
                                                onClick={() => fileInputRef.current?.click()}
                                            >
                                                <input 
                                                    type="file" 
                                                    accept=".pdf" 
                                                    ref={fileInputRef}
                                                    style={{ display: 'none' }}
                                                    onChange={handleFileChange}
                                                />
                                                {fulfillFile ? (
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', color: '#059669', fontWeight: '750', fontSize: '0.8rem' }}>
                                                        <FileText size={18} />
                                                        <span>{fulfillFile.name}</span>
                                                    </div>
                                                ) : (
                                                    <div>
                                                        <UploadCloud size={28} style={{ color: 'var(--text-muted)', margin: '0 auto 0.5rem' }} />
                                                        <p style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-main)' }}>Click to select PDF document</p>
                                                        <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>PDF file up to 5MB</p>
                                                    </div>
                                                )}
                                            </div>

                                            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '600', lineHeight: 1.45 }}>
                                                * Uploading a new PDF pays the staked bounty (+{selectedRequest.bountyAmount}) plus +{creditsPerUpload} upload credits (<span style={{ color: '#059669', fontWeight: '800' }}>{selectedRequest.bountyAmount + creditsPerUpload} total</span>), credited immediately upon submission.
                                            </span>

                                            <button 
                                                type="submit" 
                                                disabled={submittingFulfillment}
                                                style={{
                                                    width: '100%',
                                                    padding: '0.75rem',
                                                    borderRadius: '14px',
                                                    background: '#10b981',
                                                    color: 'white',
                                                    fontWeight: '800',
                                                    fontSize: '0.85rem',
                                                    border: 'none',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: '0.5rem',
                                                    boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)'
                                                }}
                                            >
                                                {submittingFulfillment ? <ButtonLoader /> : <><Check size={16} strokeWidth={2.5} /> Upload & Fulfill</>}
                                            </button>
                                        </div>
                                    </form>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                        {loadingNotes ? (
                                            <CompactNoteItemSkeleton />
                                        ) : fulfillNotesList.length === 0 ? (
                                            <div style={{ textAlign: 'center', padding: '1.5rem', background: '#f8fafc', borderRadius: '16px', border: '1px solid rgba(0,0,0,0.03)' }}>
                                                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                                                    You haven't uploaded any notes yet.
                                                </p>
                                            </div>
                                        ) : (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '220px', overflowY: 'auto', paddingRight: '0.25rem' }}>
                                                {fulfillNotesList.map(note => (
                                                    <div 
                                                        key={note.id}
                                                        className={`linked-note-card ${selectedExistingNote?.id === note.id ? 'selected' : ''}`}
                                                        onClick={() => setSelectedExistingNote(note)}
                                                    >
                                                        <div>
                                                            <p style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-main)', marginBottom: '0.1rem' }}>{note.title}</p>
                                                            <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '600' }}>Subject: {note.subject}</p>
                                                        </div>
                                                        {selectedExistingNote?.id === note.id && (
                                                            <CheckCircle2 size={16} color="#059669" />
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '600', lineHeight: 1.45 }}>
                                            * Linking an existing upload pays the staked bounty (+{selectedRequest.bountyAmount} credits) immediately upon confirmation.
                                        </span>

                                        <button 
                                            type="button" 
                                            onClick={handleFulfillByLink}
                                            disabled={submittingFulfillment || !selectedExistingNote}
                                            style={{
                                                width: '100%',
                                                padding: '0.75rem',
                                                borderRadius: '14px',
                                                background: '#10b981',
                                                color: 'white',
                                                fontWeight: '800',
                                                fontSize: '0.85rem',
                                                border: 'none',
                                                cursor: selectedExistingNote ? 'pointer' : 'not-allowed',
                                                opacity: selectedExistingNote ? 1 : 0.6,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: '0.5rem',
                                                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)'
                                            }}
                                        >
                                            {submittingFulfillment ? <ButtonLoader /> : <><Link2 size={16} /> Link & Fulfill (+{selectedRequest.bountyAmount} credits)</>}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* ── Modal: Cancel Request Confirmation ── */}
            <ConfirmModal
                isOpen={showCancelModal}
                title="Cancel Note Request?"
                message={`Are you sure you want to cancel the request "${selectedRequest?.title}"? Staking value of ${selectedRequest?.bountyAmount} credits will be refunded to your balance.`}
                confirmText="Yes, Cancel & Refund"
                cancelText="Keep Request"
                onConfirm={handleCancelRequest}
                onCancel={() => { setShowCancelModal(false); setSelectedRequest(null); }}
                type="danger"
            />
        </div>
    );
};

export default Bounties;
