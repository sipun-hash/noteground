/**
 * Central rules describing how Noteground credits and note bounties work,
 * aligned directly with client transactions and firestore.rules enforcement.
 */
export function getCreditSystemGuide({ creditsPerUpload = 5, downloadCost = 1 } = {}) {
    const uploadReward = Number.isInteger(creditsPerUpload) && creditsPerUpload > 0 ? creditsPerUpload : 5;
    const dlCost = Number.isInteger(downloadCost) && downloadCost > 0 ? downloadCost : 1;

    return {
        earning: [
            {
                id: 'signup',
                title: 'New Account Welcome Bonus',
                desc: 'Credited automatically when you create your Noteground account.',
                badge: '+5'
            },
            {
                id: 'upload',
                title: 'Upload Study Notes',
                desc: `Credited immediately when your PDF upload finishes (automatically deducted if you delete that note).`,
                badge: `+${uploadReward}`
            },
            {
                id: 'bounty',
                title: 'Fulfill a Note Bounty',
                desc: `Link an existing note to claim the requester's staked bounty immediately, or upload a new PDF to earn the bounty plus +${uploadReward} upload credits.`,
                badge: '5–50+'
            }
        ],
        spending: [
            {
                id: 'download',
                title: 'Unlock a Note Download',
                desc: `Charged once per unique note when downloading another student's upload. Re-downloads and your own uploads are free (0 credits).`,
                badge: `-${dlCost}`
            },
            {
                id: 'stake',
                title: 'Stake a Note Bounty',
                desc: 'Credits are reserved immediately when you post a request and released to the classmate who fulfills it (or refunded 100% if you cancel).',
                badge: '5–50'
            }
        ],
        payoutTiming:
            'Upload rewards and bounty payouts are credited to your balance immediately when the upload or fulfillment transaction completes — there is no manual payout delay.',
        unfulfilledPolicy:
            'Active requests do not auto-expire. Your staked credits stay held while open; if no one fulfills your request, click "Cancel Request (Refund)" in My Requests at any time for an instant 100% credit refund.'
    };
}
