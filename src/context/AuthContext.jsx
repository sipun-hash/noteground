import React, { createContext, useContext, useEffect, useState } from 'react';
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    signInWithPopup,
    updateProfile,
    deleteUser,
    reauthenticateWithCredential,
    EmailAuthProvider,
    GoogleAuthProvider
} from 'firebase/auth';
import { auth, googleProvider, db } from '../services/firebase';
import { doc, getDoc, setDoc, serverTimestamp, onSnapshot, collection, query, where, deleteDoc, getDocs } from 'firebase/firestore';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [currentUser, setCurrentUser] = useState(null);
    const [userProfile, setUserProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    // Sign up — guarded by Firestore config (allowSignups flag)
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

        // Save to Firestore
        await setDoc(doc(db, 'users', res.user.uid), {
            userId: res.user.uid,
            name,
            email,
            photoURL: res.user.photoURL || '',
            credits: 5,
            createdAt: serverTimestamp()
        });

        return res;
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

            await setDoc(doc(db, 'users', res.user.uid), {
                userId: res.user.uid,
                name: res.user.displayName,
                email: res.user.email,
                photoURL: res.user.photoURL,
                credits: 5,
                createdAt: serverTimestamp()
            });
        }
        return res;
    };

    // Logout
    const logout = () => signOut(auth);

    // Presence Logic: Update lastSeen every 4 minutes
    useEffect(() => {
        if (!currentUser) return;

        const updateLastSeen = async () => {
            try {
                await setDoc(doc(db, 'users', currentUser.uid), {
                    lastSeen: serverTimestamp()
                }, { merge: true });
            } catch (err) {
                console.error("Presence update failed:", err);
            }
        };

        updateLastSeen(); // Initial call
        const interval = setInterval(updateLastSeen, 4 * 60 * 1000); // Every 4 mins

        return () => clearInterval(interval);
    }, [currentUser]);

    useEffect(() => {
        let unsubDoc = null;
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            setCurrentUser(user);
            if (user) {
                if (unsubDoc) { unsubDoc(); unsubDoc = null; }
                unsubDoc = onSnapshot(doc(db, 'users', user.uid), async (snap) => {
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
                        if (data.uploadCount === undefined) {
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
                        if (data.downloadHistory === undefined) {
                            updates.downloadHistory = [];
                            needsSync = true;
                        }

                        // Auto-Heal: Sync photoURL from Auth to DB if missing
                        if (user.photoURL && !data.photoURL) {
                            updates.photoURL = user.photoURL;
                            needsSync = true;
                        }

                        if (needsSync) {
                            setDoc(doc(db, 'users', user.uid), updates, { merge: true }).catch(() => { });
                        }

                        setUserProfile({ ...data, ...updates, credits: realCredits });
                    } else {
                        setUserProfile({ credits: 5 });
                        setDoc(doc(db, 'users', user.uid), {
                            userId: user.uid,
                            name: user.displayName || 'Student',
                            email: user.email,
                            photoURL: user.photoURL,
                            credits: 5,
                            createdAt: serverTimestamp()
                        }).catch(console.error);
                    }
                    setLoading(false);
                }, (err) => {
                    console.warn("User profile fetch failed:", err);
                    setLoading(false);
                });
            } else {
                if (unsubDoc) { unsubDoc(); unsubDoc = null; }
                setUserProfile(null);
                setLoading(false);
            }
        });
        return () => {
            unsubscribe();
            if (unsubDoc) unsubDoc();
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

    // Delete Account
    const deleteUserAccount = async (password = null) => {
        if (!currentUser) return;

        // Note: For Google accounts, they should re-auth using loginWithGoogle(true) 
        // before calling this if they get a requires-recent-login error.
        if (password) {
            const credential = EmailAuthProvider.credential(currentUser.email, password);
            await reauthenticateWithCredential(currentUser, credential);
        }

        // Cleanup Firestore data (optional but recommended)
        try {
            await deleteDoc(doc(db, 'users', currentUser.uid));
        } catch (err) {
            console.warn("Firestore cleanup failed, proceeding with auth deletion:", err);
        }

        return deleteUser(currentUser);
    };

    const value = {
        currentUser,
        userProfile,
        loading,
        signup,
        login,
        loginWithGoogle,
        logout,
        deleteUserAccount
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};
