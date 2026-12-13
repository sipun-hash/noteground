import test from 'node:test';
import assert from 'node:assert/strict';
import {
    clampQuestionPage,
    normalizeQuestionTag,
    buildPageQuestionPayload,
    buildReplyPayload,
    countQuestionsPerPage,
    filterAndSortQuestions,
    formatRelativeTimeShort
} from '../src/utils/pageQuestions.js';

test('clampQuestionPage and normalizeQuestionTag enforce safe bounds', () => {
    assert.equal(clampQuestionPage(-2, 10), 1);
    assert.equal(clampQuestionPage('abc', 10), 1);
    assert.equal(clampQuestionPage(4, 10), 4);
    assert.equal(clampQuestionPage(25, 10), 10);

    assert.equal(normalizeQuestionTag('Formula'), 'Formula');
    assert.equal(normalizeQuestionTag('Typo'), 'Typo');
    assert.equal(normalizeQuestionTag('InvalidTag'), 'Doubt');
});

test('buildPageQuestionPayload validates input and builds normalized Firestore payload', () => {
    const user = { uid: 'u1', displayName: 'Sipun', email: 'sipun@test.com', photoURL: '' };

    assert.throws(() => buildPageQuestionPayload({ pageNumber: 1, text: 'hi', user: null }), /Authentication required/);
    assert.throws(() => buildPageQuestionPayload({ pageNumber: 1, text: 'no', user }), /at least 3 characters/);
    assert.throws(() => buildPageQuestionPayload({ pageNumber: 1, text: 'a'.repeat(501), user }), /exceed 500 characters/);

    const payload = buildPageQuestionPayload(
        { pageNumber: 12, text: '  Missing minus sign in step 2!  ', tag: 'Typo', user, maxPage: 10 },
        1700000000000
    );

    assert.equal(payload.pageNumber, 10);
    assert.equal(payload.text, 'Missing minus sign in step 2!');
    assert.equal(payload.tag, 'Typo');
    assert.equal(payload.authorId, 'u1');
    assert.equal(payload.authorName, 'Sipun');
    assert.deepEqual(payload.upvotedBy, ['u1']);
    assert.deepEqual(payload.replies, []);
    assert.equal(payload.resolved, false);
    assert.equal(payload.createdAtMs, 1700000000000);
});

test('buildReplyPayload flags uploader responses accurately and validates length', () => {
    assert.throws(() => buildReplyPayload({ text: 'fixed', user: null }), /Authentication required/);
    assert.throws(() => buildReplyPayload({ text: '   ', user: { uid: 'u2' } }), /cannot be empty/);

    const peerReply = buildReplyPayload({ text: 'Try Euler formula', user: { uid: 'u2', displayName: 'Peer' }, noteUploaderId: 'owner_1' }, 5000);
    assert.equal(peerReply.isUploader, false);
    assert.equal(peerReply.text, 'Try Euler formula');

    const uploaderReply = buildReplyPayload({ text: 'Updated Typo: it is +cos(x)', user: { uid: 'owner_1', email: 'author@noteground.in' }, noteUploaderId: 'owner_1' }, 6000);
    assert.equal(uploaderReply.isUploader, true);
    assert.equal(uploaderReply.authorName, 'author');
});

test('countQuestionsPerPage and filterAndSortQuestions organize doubts by page, resolution, and upvotes', () => {
    const sample = [
        { id: 'q1', pageNumber: 4, resolved: true, upvotedBy: ['a', 'b', 'c'], createdAtMs: 300 },
        { id: 'q2', pageNumber: 4, resolved: false, upvotedBy: ['a'], createdAtMs: 100 },
        { id: 'q3', pageNumber: 4, resolved: false, upvotedBy: ['a', 'b'], createdAtMs: 200 },
        { id: 'q4', pageNumber: 9, resolved: false, upvotedBy: ['a'], createdAtMs: 400 }
    ];

    assert.deepEqual(countQuestionsPerPage(sample), { 4: 3, 9: 1 });

    // 'all': unresolved highest-upvotes first, then resolved at bottom
    const allSorted = filterAndSortQuestions(sample, 'all', 4);
    assert.deepEqual(allSorted.map((x) => x.id), ['q3', 'q4', 'q2', 'q1']);

    // 'current' when viewing page 4
    const page4Only = filterAndSortQuestions(sample, 'current', 4);
    assert.deepEqual(page4Only.map((x) => x.id), ['q3', 'q2', 'q1']);

    // explicit page filter
    const page9Only = filterAndSortQuestions(sample, 9, 1);
    assert.deepEqual(page9Only.map((x) => x.id), ['q4']);
});

test('formatRelativeTimeShort formats seconds, minutes, hours, and days', () => {
    const now = 1_700_000_000_000;
    assert.equal(formatRelativeTimeShort(now - 10_000, now), 'Just now');
    assert.equal(formatRelativeTimeShort(now - 5 * 60_000, now), '5m ago');
    assert.equal(formatRelativeTimeShort(now - 3 * 3600_000, now), '3h ago');
    assert.equal(formatRelativeTimeShort(now - 4 * 86400_000, now), '4d ago');
});
