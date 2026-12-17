import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    signInWithPopup,
    updateProfile,
    deleteUser,
    reauthenticateWithCredential,
    reauthenticateWithPopup,
    sendEmailVerification,
    EmailAuthProvider,
    GoogleAuthProvider
} from 'firebase/auth';
import { auth, googleProvider, db } from '../services/firebase';
import { doc, getDoc, setDoc, serverTimestamp, onSnapshot, collection, query, where, getDocs } from 'firebase/firestore';
import { syncPublicProfile } from '../services/publicProfile';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [currentUser, setCurrentUser] = useState(null);
    const [emailVerified, setEmailVerified] = useState(false);
    const [userProfile, setUserProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const isDeletingAccountRef = useRef(false);
    const syncedPublicSnapshotKeyRef = useRef('');
    const baseUserProfileRef = useRef(null);
    const subNotificationsRef = useRef([]);

    const publishMergedProfile = () => {
        const base = baseUserProfileRef.current;
        if (!base) {
            setUserProfile(null);
            return;
        }
        const docNotifs = Array.isArray(base.notifications) ? base.notifications : [];
        const subNotifs = Array.isArray(subNotificationsRef.current) ? subNotificationsRef.current : [];
        const mergedMap = new Map();
        for (const item of docNotifs) {
            if (item && (item.id || item.time)) {
                mergedMap.set(item.id || item.time, item);
            }
        }
        for (const item of subNotifs) {
            if (item && (item.id || item.time)) {
                mergedMap.set(item.id || item.time, item);
            }
        }
        const mergedNotifications = Array.from(mergedMap.values()).sort((a, b) => {
            const ta = new Date(a?.time || a?.createdAt?.toMillis?.() || 0).getTime() || 0;
            const tb = new Date(b?.time || b?.createdAt?.toMillis?.() || 0).getTime() || 0;
            return tb - ta;
        });
        setUserProfile(prev => ({
            ...(prev?.unreadMessages !== undefined ? { unreadMessages: prev.unreadMessages } : {}),
            ...base,
            notifications: mergedNotifications
        }));
    };

    const ensureVerifiedUserProfile = async (user) => {
        if (!user || !user.emailVerified || isDeletingAccountRef.current) return null;
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
            await syncPublicProfile(user.uid, snap.data(), { touchLastSeen: true });
            return snap.data();
        }

        const starterProfile = {
            userId: user.uid,
            name: user.displayName || 'Student',
            email: user.email,
            photoURL: user.photoURL || '',
            credits: 5,
            uploadCount: 0,
            downloadHistory: [],
            reports: 0,
            createdAt: serverTimestamp()
        };
        await setDoc(userRef, starterProfile);
        await syncPublicProfile(user.uid, starterProfile, { touchLastSeen: true });
        return starterProfile;
    };

    // Sign up — guarded by Firestore config (allowSignups flag) and requires email verification before Firestore writes
    const signup = async (email, password, name) => {
        // 🔒 Server-side guard: Read live config before allowing signup.
        // This blocks signups even if someone bypasses the UI via DevTools.
        const configSnap = await getDoc(doc(db, 'config', 'site'));
        const allowSignups = configSnap.exists() ? configSnap.data().allowSignups : false;
        if (!allowSignups) {
            throw { code: 'auth/signups-disabled', message: 'Registrations are currently closed.' };
        }

        const res = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(res.user, { displayName: name });
        await sendEmailVerification(res.user);

        if (res.user.emailVerified) {
            await ensureVerifiedUserProfile({ ...res.user, displayName: name, email });
        }

        return res;
    };

    const resendVerificationEmail = async () => {
        const user = auth.currentUser || currentUser;
        if (!user) throw { code: 'auth/no-current-user', message: 'Please sign in again.' };
        await sendEmailVerification(user);
    };

    const refreshEmailVerification = async () => {
        const user = auth.currentUser || currentUser;
        if (!user) return false;
        await user.reload();
        if (user.emailVerified) {
            await user.getIdToken(true);
            setEmailVerified(true);
            setCurrentUser(user);
            await ensureVerifiedUserProfile(user);
            return true;
        }
        return false;
    };


    // Login
    const login = (email, password) => {
        return signInWithEmailAndPassword(auth, email, password);
    };

    // Google Login
    const loginWithGoogle = async (forceSelect = false) => {
        if (forceSelect) {
            googleProvider.setCustomParameters({
                prompt: 'select_account'
            });
        } else {
            // Reset to default if not forcing
            googleProvider.setCustomParameters({
                prompt: ''
            });
        }

        const res = await signInWithPopup(auth, googleProvider);
        const userDoc = await getDoc(doc(db, 'users', res.user.uid));

        if (!userDoc.exists()) {
            // 🔒 Guard: check allowSignups before creating a NEW account via Google
            const configSnap = await getDoc(doc(db, 'config', 'site'));
            const allowSignups = configSnap.exists() ? configSnap.data().allowSignups : false;
            if (!allowSignups) {
                // Sign them out immediately — they don't have an account and signups are closed
                await signOut(auth);
                throw { code: 'auth/signups-disabled', message: 'Registrations are currently closed.' };
            }

            const newUserDoc = {
                userId: res.user.uid,
                name: res.user.displayName,
                email: res.user.email,
                photoURL: res.user.photoURL,
                credits: 5,
                uploadCount: 0,
                downloadHistory: [],
                reports: 0,
                createdAt: serverTimestamp()
            };
            await setDoc(doc(db, 'users', res.user.uid), newUserDoc);
            await syncPublicProfile(res.user.uid, newUserDoc, { touchLastSeen: true });
        }
        return res;
    };

    // Logout
    const logout = () => signOut(auth);

    // Presence Logic: Update lastSeen every 4 minutes (verified accounts only)
    useEffect(() => {
        if (!currentUser || !emailVerified || isDeletingAccountRef.current) return;

        const updateLastSeen = async () => {
            if (isDeletingAccountRef.current) return;
            try {
                await setDoc(doc(db, 'users', currentUser.uid), {
                    lastSeen: serverTimestamp()
                }, { merge: true });
                await syncPublicProfile(currentUser.uid, {}, { touchLastSeen: true });
            } catch (err) {
                console.error("Presence update failed:", err);
            }
        };

        updateLastSeen(); // Initial call
        const interval = setInterval(updateLastSeen, 4 * 60 * 1000); // Every 4 mins

        return () => clearInterval(interval);
    }, [currentUser, emailVerified]);

    useEffect(() => {
        let unsubDoc = null;
        let unsubNotifs = null;
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            setCurrentUser(user);
            setEmailVerified(Boolean(user?.emailVerified));
            if (user) {
                if (unsubDoc) { unsubDoc(); unsubDoc = null; }
                if (unsubNotifs) { unsubNotifs(); unsubNotifs = null; }

                unsubNotifs = onSnapshot(collection(db, 'users', user.uid, 'notifications'), (nSnap) => {
                    if (isDeletingAccountRef.current) return;
                    subNotificationsRef.current = nSnap.docs.map((d) => ({
                        ...d.data(),
                        id: d.data().id || d.id,
                        _docId: d.id,
                        _notifSource: 'subcollection'
                    }));
                    publishMergedProfile();
                }, () => {});

                unsubDoc = onSnapshot(doc(db, 'users', user.uid), async (snap) => {
                    if (isDeletingAccountRef.current) {
                        setLoading(false);
                        return;
                    }
                    const isVerifiedNow = Boolean(user.emailVerified);
                    if (snap.exists()) {
                        const data = snap.data();
                        let realCredits = data.credits;
                        let needsSync = false;
                        const updates = {};

                        // Clamp negative credits to 0 instead of using broken recalculation formulas
                        if (realCredits !== undefined && realCredits < 0) {
                            realCredits = 0;
                            updates.credits = 0;
                            needsSync = true;
                        } else {
                            realCredits = Math.max(0, realCredits ?? 5);
                        }

                        // Auto-Heal: Sync uploadCount from DB notes if missing (for legacy users)
                        if (isVerifiedNow && data.uploadCount === undefined) {
                            try {
                                const qNotes = query(collection(db, 'notes'), where('uploadedBy', '==', user.uid));
                                const snapNotes = await getDocs(qNotes);
                                updates.uploadCount = snapNotes.size;
                                needsSync = true;
                            } catch (e) {
                                console.warn("Failed to auto-sync uploadCount:", e);
                            }
                        }

                        // Auto-Heal: Sync downloadHistory if missing
                        if (isVerifiedNow && data.downloadHistory === undefined) {
                            updates.downloadHistory = [];
                            needsSync = true;
                        }

                        // Auto-Heal: Sync photoURL from Auth to DB if missing
                        if (isVerifiedNow && user.photoURL && !data.photoURL) {
                            updates.photoURL = user.photoURL;
                            needsSync = true;
                        }

                        if (isVerifiedNow && needsSync) {
                            setDoc(doc(db, 'users', user.uid), updates, { merge: true }).catch(() => { });
                        }

                        const mergedProfile = { ...data, ...updates, credits: realCredits };
                        if (isVerifiedNow) {
                            const pubKey = `${user.uid}:${mergedProfile.name || ''}:${mergedProfile.displayName || ''}:${mergedProfile.photoURL || ''}:${mergedProfile.uploadCount ?? 0}`;
                            if (syncedPublicSnapshotKeyRef.current !== pubKey) {
                                syncedPublicSnapshotKeyRef.current = pubKey;
                                syncPublicProfile(user.uid, mergedProfile);
                            }
                        }

                        baseUserProfileRef.current = mergedProfile;
                        publishMergedProfile();
                    } else if (isVerifiedNow && !isDeletingAccountRef.current) {
                        baseUserProfileRef.current = { credits: 5, notifications: [] };
                        publishMergedProfile();
                        const starterDoc = {
                            userId: user.uid,
                            name: user.displayName || 'Student',
                            email: user.email,
                            photoURL: user.photoURL || '',
                            credits: 5,
                            uploadCount: 0,
                            downloadHistory: [],
                            reports: 0,
                            createdAt: serverTimestamp()
                        };
                        setDoc(doc(db, 'users', user.uid), starterDoc).catch(console.error);
                        syncPublicProfile(user.uid, starterDoc, { touchLastSeen: true });
                    } else {
                        baseUserProfileRef.current = null;
                        subNotificationsRef.current = [];
                        setUserProfile(null);
                    }
                    setLoading(false);
                }, (err) => {
                    console.warn("User profile fetch failed:", err);
                    setLoading(false);
                });
            } else {
                if (unsubDoc) { unsubDoc(); unsubDoc = null; }
                if (unsubNotifs) { unsubNotifs(); unsubNotifs = null; }
                baseUserProfileRef.current = null;
                subNotificationsRef.current = [];
                setEmailVerified(false);
                setUserProfile(null);
                setLoading(false);
            }
        });
        return () => {
            unsubscribe();
            if (unsubDoc) unsubDoc();
            if (unsubNotifs) unsubNotifs();
        };
    }, []);

    // Listen to Unread Chats
    useEffect(() => {
        if (!currentUser) return;

        const q = query(
            collection(db, 'chatRooms'),
            where('members', 'array-contains', currentUser.uid)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const totalUnread = snapshot.docs.reduce((acc, d) => {
                const data = d.data();
                return acc + (data.unreadCount?.[currentUser.uid] || 0);
            }, 0);

            setUserProfile(prev => prev ? ({ ...prev, unreadMessages: totalUnread }) : prev);
        }, (err) => console.warn("Unread chats fetch failed:", err));

        return () => unsubscribe();
    }, [currentUser]);

    // Delete Account: Re-authenticate first and delete Firebase Auth directly.
    // Client-side Firestore user deletion is intentionally disabled by rules to prevent
    // strike wipes and starter-credit resets on auth/requires-recent-login failures.
    const deleteUserAccount = async (password = null) => {
        const user = auth.currentUser || currentUser;
        if (!user) return;

        isDeletingAccountRef.current = true;
        try {
            const isGoogleAccount = Boolean(
                user.providerData?.some((provider) => provider.providerId === 'google.com')
            );

            if (password) {
                const credential = EmailAuthProvider.credential(user.email, password);
                await reauthenticateWithCredential(user, credential);
            } else if (isGoogleAccount) {
                const reauthProvider = new GoogleAuthProvider();
                reauthProvider.setCustomParameters({ prompt: 'select_account' });
                await reauthenticateWithPopup(user, reauthProvider);
            }

            await deleteUser(user);
            setUserProfile(null);
            setCurrentUser(null);
            setEmailVerified(false);
        } finally {
            isDeletingAccountRef.current = false;
        }
    };

    const value = {
        currentUser,
        emailVerified,
        userProfile,
        loading,
        signup,
        login,
        loginWithGoogle,
        logout,
        deleteUserAccount,
        resendVerificationEmail,
        refreshEmailVerification
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};
