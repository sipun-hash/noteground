import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
    VERIFICATION_DEFINITION,
    VERIFICATION_TOOLTIPS,
    getNoteReviewStatus
} from '../src/utils/verificationStatus.js';

test('getNoteReviewStatus and VERIFICATION_DEFINITION expose clear verified and unreviewed states', () => {
    const verifiedStatus = getNoteReviewStatus({ verified: true });
    assert.equal(verifiedStatus.status, 'verified');
    assert.equal(verifiedStatus.verified, true);
    assert.equal(verifiedStatus.label, 'Verified');
    assert.equal(verifiedStatus.badgeText, 'VERIFIED');
    assert.equal(verifiedStatus.tooltip, VERIFICATION_TOOLTIPS.verified);
    assert.match(verifiedStatus.summary, /moderator/i);

    const pendingStatus = getNoteReviewStatus({ verified: false });
    assert.equal(pendingStatus.status, 'pending');
    assert.equal(pendingStatus.verified, false);
    assert.equal(pendingStatus.label, 'Unreviewed');
    assert.equal(pendingStatus.badgeText, 'UNREVIEWED');
    assert.equal(pendingStatus.tooltip, VERIFICATION_TOOLTIPS.pending);
    assert.match(pendingStatus.summary, /pending moderator review/i);

    const missingFieldStatus = getNoteReviewStatus({});
    assert.equal(missingFieldStatus.status, 'pending');

    assert.ok(VERIFICATION_DEFINITION.criteria.length >= 3);
    assert.ok(VERIFICATION_DEFINITION.limitations.length >= 2);
    assert.match(VERIFICATION_DEFINITION.disclaimer, /does not guarantee/i);
});

test('Notes show review status consistently and unsupported verification claims are removed', async () => {
    const badgeSrc = await fs.readFile(new URL('../src/components/VerifiedBadge.jsx', import.meta.url), 'utf8');
    assert.match(badgeSrc, /getNoteReviewStatus\(\{\s*verified\s*\}\)/);
    assert.match(badgeSrc, /status\.badgeText/);

    const noteCardSrc = await fs.readFile(new URL('../src/components/NoteCard.jsx', import.meta.url), 'utf8');
    assert.match(noteCardSrc, /<VerifiedBadge verified=\{Boolean\(note\.verified\)\} size=\{11\} \/>/);

    const profileSrc = await fs.readFile(new URL('../src/pages/Profile.jsx', import.meta.url), 'utf8');
    assert.match(profileSrc, /<VerifiedBadge verified=\{Boolean\(note\.verified\)\} size=\{11\} \/>/);

    const noteDetailsSrc = await fs.readFile(new URL('../src/pages/NoteDetails.jsx', import.meta.url), 'utf8');
    assert.match(noteDetailsSrc, /verified=\{Boolean\(note\.verified\)\}/);
    assert.match(noteDetailsSrc, /to="\/guidelines#verification"/);

    const guidelinesSrc = await fs.readFile(new URL('../src/pages/Guidelines.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(guidelinesSrc, /Verified Policy/);
    assert.match(guidelinesSrc, /id="verification"/);
    assert.match(guidelinesSrc, /VERIFICATION_DEFINITION\.disclaimer/);

    const featureSliderSrc = await fs.readFile(new URL('../src/components/FeatureSlider.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(featureSliderSrc, /Every upload is reviewed/i);
    assert.doesNotMatch(featureSliderSrc, /Verified academic notes shared by top-performing students/i);

    const privacySrc = await fs.readFile(new URL('../src/pages/PrivacyPolicy.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(privacySrc, />Verified<\/span>/);

    for (const relPath of ['../index.html', '../src/components/SEO.jsx', '../src/pages/Home.jsx', '../functions/_shared.js']) {
        const src = await fs.readFile(new URL(relPath, import.meta.url), 'utf8');
        assert.doesNotMatch(src, /Download verified Maths/i);
    }
});
