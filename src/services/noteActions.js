import { doc, getDoc, deleteDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Permanently deletes a note document and reconciles the uploader's credits and upload count.
 * Prevents the infinite credit exploit where users upload notes to gain credits and delete them.
 * 
 * @param {string} noteId - ID of the note to delete
 * @param {object} [existingNoteData] - Optional cached note object if available
 * @param {object} [options] - Configuration options { defaultCreditReward: number }
 * @returns {Promise<{ success: boolean, deductedCredits: number, uploaderId: string | null }>}
 */
export async function deleteNoteWithReconciliation(noteId, existingNoteData = null, options = {}) {
    if (!noteId) return { success: false, deductedCredits: 0, uploaderId: null };

    let note = existingNoteData;
    // If we don't have the note or uploader information, fetch it before deletion
    if (!note || !note.uploadedBy) {
        try {
            const snap = await getDoc(doc(db, 'notes', noteId));
            if (snap.exists()) {
                note = { id: noteId, ...snap.data() };
            }
        } catch (e) {
            console.warn('[deleteNoteWithReconciliation] Failed to fetch note metadata before deletion:', e);
        }
    }

    // 1. Permanently delete the note document from Firestore
    await deleteDoc(doc(db, 'notes', noteId));

    // 2. Reconcile uploader balance and stats if uploader ID is present
    let deductedCredits = 0;
    const uploaderId = note?.uploadedBy;

    if (uploaderId) {
        try {
            const rewardToDeduct = Number(note.rewardCredits ?? options.defaultCreditReward ?? 5);
            const userRef = doc(db, 'users', uploaderId);
            const userSnap = await getDoc(userRef);

            if (userSnap.exists()) {
                const userData = userSnap.data();
                const currentCredits = Number(userData.credits ?? 5);
                const newCredits = Math.max(0, currentCredits - rewardToDeduct);
                deductedCredits = currentCredits - newCredits;

                const currentUploads = Number(userData.uploadCount ?? 1);
                const newUploads = Math.max(0, currentUploads - 1);

                const notif = {
                    id: 'rev_' + Date.now().toString() + Math.random().toString(36).substr(2, 5),
                    type: 'credit_revoked',
                    title: 'Credits Reconciled',
                    message: `Note "${note.title || 'Contribution'}" was deleted. ${rewardToDeduct} download credits have been deducted from your account.`,
                    time: new Date().toISOString(),
                    read: false
                };

                await updateDoc(userRef, {
                    credits: newCredits,
                    uploadCount: newUploads,
                    notifications: arrayUnion(notif)
                });
            }
        } catch (err) {
            console.error('[deleteNoteWithReconciliation] Failed to reconcile uploader credits:', err);
        }
    }

    return { success: true, deductedCredits, uploaderId };
}
