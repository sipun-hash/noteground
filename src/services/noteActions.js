import { doc, getDoc, runTransaction, arrayUnion } from 'firebase/firestore';
import { db } from './firebase';
import { syncPublicProfile } from './publicProfile';

/**
 * Permanently deletes a note document and reconciles the uploader's credits and upload count
 * inside a single atomic Firestore transaction so Firestore Rules can verify credit reconciliation.
 * 
 * @param {string} noteId - ID of the note to delete
 * @param {object} [existingNoteData] - Optional cached note object if available
 * @param {object} [options] - Configuration options { defaultCreditReward: number }
 * @returns {Promise<{ success: boolean, deductedCredits: number, uploaderId: string | null }>}
 */
export async function deleteNoteWithReconciliation(noteId, existingNoteData = null, options = {}) {
    if (!noteId) return { success: false, deductedCredits: 0, uploaderId: null };

    const noteRef = doc(db, 'notes', noteId);
    let note = existingNoteData;
    if (!note || !note.uploadedBy) {
        try {
            const snap = await getDoc(noteRef);
            if (snap.exists()) {
                note = { id: noteId, ...snap.data() };
            }
        } catch (e) {
            console.warn('[deleteNoteWithReconciliation] Failed to fetch note metadata before deletion:', e);
        }
    }

    let deductedCredits = 0;
    let uploaderId = note?.uploadedBy || null;
    let nextUploadCount = null;

    await runTransaction(db, async (transaction) => {
        const liveNoteSnap = await transaction.get(noteRef);
        if (!liveNoteSnap.exists()) {
            throw new Error('This note has already been deleted.');
        }

        const liveNote = { id: noteId, ...liveNoteSnap.data() };
        uploaderId = liveNote?.uploadedBy || uploaderId;

        let userSnap = null;
        let userRef = null;
        if (uploaderId) {
            userRef = doc(db, 'users', uploaderId);
            userSnap = await transaction.get(userRef);
        }

        transaction.delete(noteRef);

        if (userRef && userSnap && userSnap.exists()) {
            const userData = userSnap.data();
            const rawReward = Number(liveNote?.rewardCredits ?? options.defaultCreditReward ?? 5);
            const rewardToDeduct = Number.isFinite(rawReward) && rawReward >= 0 ? rawReward : 5;
            const currentCredits = Number(userData.credits ?? 0);

            if (!options.isAdminAction && currentCredits < rewardToDeduct) {
                throw new Error(
                    `You need at least ${rewardToDeduct} credits to delete this note so its ${rewardToDeduct}-credit upload reward can be returned.`
                );
            }

            const newCredits = Math.max(0, currentCredits - rewardToDeduct);
            deductedCredits = Math.max(0, currentCredits - newCredits);

            const currentUploads = Number(userData.uploadCount ?? 0);
            const newUploads = Math.max(0, currentUploads - 1);
            nextUploadCount = newUploads;

            const notif = {
                id: 'rev_' + Date.now().toString() + Math.random().toString(36).substr(2, 5),
                type: 'credit_revoked',
                title: 'Credits Reconciled',
                message: `Note "${(liveNote?.title || 'Contribution').slice(0, 80)}" was deleted. ${rewardToDeduct} download credits have been deducted from your account.`,
                time: new Date().toISOString(),
                read: false
            };

            const userUpdate = {
                credits: newCredits,
                uploadCount: newUploads,
                lastDeletedNoteId: noteId,
                lastCreditAction: `note_delete:${noteId}`,
                notifications: arrayUnion(notif)
            };

            transaction.update(userRef, userUpdate);
        }
    });

    if (uploaderId && nextUploadCount !== null) {
        await syncPublicProfile(uploaderId, { uploadCount: nextUploadCount }).catch(() => {});
    }

    return { success: true, deductedCredits, uploaderId };
}
