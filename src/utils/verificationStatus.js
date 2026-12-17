export const VERIFICATION_DEFINITION = {
    title: 'What “Verified” Means',
    summary:
        'A Verified badge indicates a Noteground moderator checked that the PDF opens cleanly, is legible, matches its listed title and subject, and complies with community guidelines.',
    disclaimer:
        'Verification is a format and moderation check — it does not guarantee exam syllabus alignment, solution accuracy, or error-free academic content. Always check previews and peer ratings.',
    criteria: [
        'Working, readable PDF document',
        'Title and subject match the uploaded pages',
        'No obvious copyright, spam, or harmful content'
    ],
    limitations: [
        'Does not certify factual or answer-key correctness',
        'Does not guarantee match with a specific university syllabus'
    ]
};

export const VERIFICATION_TOOLTIPS = {
    verified:
        'Verified (Moderator Reviewed): Checked for PDF readability, matching title/subject metadata, and guidelines. Does not guarantee academic accuracy.',
    pending:
        'Unreviewed (Pending Moderation): Community upload not yet checked by a moderator. Review previews and peer ratings before relying on it.'
};

/**
 * Returns the explicit review status metadata for a note document so every note
 * clearly communicates whether it has been moderator-reviewed or is unreviewed.
 */
export function getNoteReviewStatus(note) {
    const isVerified = Boolean(note?.verified);
    if (isVerified) {
        return {
            status: 'verified',
            verified: true,
            label: 'Verified',
            badgeText: 'VERIFIED',
            summary:
                'Checked by a moderator for PDF readability, matching title/subject metadata, and guideline compliance (not a syllabus or accuracy guarantee).',
            tooltip: VERIFICATION_TOOLTIPS.verified
        };
    }

    return {
        status: 'pending',
        verified: false,
        label: 'Unreviewed',
        badgeText: 'UNREVIEWED',
        summary:
            'Community upload pending moderator review. Please inspect the page previews and community ratings before relying on these notes.',
        tooltip: VERIFICATION_TOOLTIPS.pending
    };
}
