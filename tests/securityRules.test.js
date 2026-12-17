import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { isAdminUser, isSafeHttpsUrl, ADMIN_EMAIL } from '../src/utils/adminAuth.js';
import { buildPublicProfilePayload } from '../src/utils/publicProfileFields.js';
import { validatePdfUploadFile, isExpectedCloudinaryPdfUrl } from '../src/services/cloudinary.js';
import {
    readCachedSitePolicy,
    writeCachedSitePolicy,
    resolveSitePolicyFallback
} from '../src/utils/sitePolicy.js';
import { CONTENT_SECURITY_POLICY } from '../functions/_shared.js';
import {
    SECURITY_HEADERS,
    applySecurityHeaders,
    stripControlChars,
    isSafeInternalOrHttpsHref,
    buildFallbackBodyHtml,
    buildCachedResponse
} from '../functions/_shared.js';
import { onRequest as middlewareHandler } from '../functions/_middleware.js';

test('firestore.rules closes critical privilege, credit, rating, and suspension loopholes', async () => {
    const rules = await fs.readFile(new URL('../firestore.rules', import.meta.url), 'utf8');

    // Removed vulnerable rules
    assert.doesNotMatch(rules, /!onlyChanges\(\['downloadCount',\s*'verified'\]\)/);
    assert.doesNotMatch(rules, /onlyChanges\(\['notifications',\s*'reports'\]\)/);

    // Enforced safeguards
    assert.match(rules, /email_verified\s*==\s*true/);
    assert.match(rules, /isValidNoteRatingUpdate\(\)/);
    assert.match(rules, /isValidOwnerNoteDelete\(noteId\)/);
    assert.match(rules, /isValidOwnerNoteDeleteUserUpdate\(userId\)/);
    assert.match(rules, /isValidNoteCreateCreditLock\(noteId\)/);
    assert.match(rules, /isValidBountyStake\(userId\)/);
    assert.match(rules, /isValidRequestCreateLock\(requestId\)/);
    assert.match(rules, /isValidRequestFulfillLock\(requestId\)/);
    assert.match(rules, /isValidRequestDeleteLock\(requestId\)/);
    assert.match(rules, /isValidDownloadSpend\(\)/);
    assert.match(rules, /isSafeCrossUserNotification\(targetUid\)/);
    assert.match(rules, /match\s+\/notifications\/\{notifId\}/);
    assert.match(rules, /isValidNoteUploadReward\(userId\)/);
    assert.match(rules, /isValidBountyRefund\(userId\)/);
    assert.match(rules, /isValidBountyFulfillByLink\(userId\)/);
    assert.match(rules, /isValidBountyFulfillByUpload\(userId\)/);
    assert.match(rules, /resource\.data\.requestedBy\s*!=\s*request\.auth\.uid/);
    assert.match(rules, /request\.resource\.data\.credits\s*==\s*5/);

    // Batch-aliasing & zero-clamping regression guards
    assert.match(rules, /prevCredits\s*>=\s*reward/);
    assert.doesNotMatch(rules, /prevCredits\s*>\s*reward\s*\?\s*prevCredits\s*-\s*reward\s*:\s*0/);
    assert.match(rules, /get\('lastCreditAction', ''\) == 'bounty_stake:' \+ reqId/);
    assert.match(rules, /nextAction == 'bounty_stake:' \+ requestId/);
    assert.match(rules, /nextAction == 'bounty_refund:' \+ requestId/);
    assert.match(rules, /nextAction == 'note_delete:' \+ noteId/);
    assert.match(rules, /touchesNoneOf\(\['credits',\s*'uploadCount',\s*'lastRewardNoteId',\s*'lastBountyActionId',\s*'lastDeletedNoteId',\s*'lastCreditAction'\]\)/);
});

test('Client upload, delete, bounty, auth, and report flows match atomic security rules', async () => {
    const uploadSrc = await fs.readFile(new URL('../src/pages/Upload.jsx', import.meta.url), 'utf8');
    assert.match(uploadSrc, /writeBatch\(db\)/);
    assert.match(uploadSrc, /lastRewardNoteId:\s*noteRef\.id/);
    assert.match(uploadSrc, /lastCreditAction:\s*`note_upload:\$\{noteRef\.id\}`/);

    const noteActionsSrc = await fs.readFile(new URL('../src/services/noteActions.js', import.meta.url), 'utf8');
    assert.match(noteActionsSrc, /runTransaction\(db,/);
    assert.match(noteActionsSrc, /transaction\.delete\(noteRef\)/);
    assert.match(noteActionsSrc, /lastDeletedNoteId:\s*noteId/);
    assert.match(noteActionsSrc, /lastCreditAction:\s*`note_delete:\$\{noteId\}`/);
    assert.match(noteActionsSrc, /!options\.isAdminAction\s*&&\s*currentCredits\s*<\s*rewardToDeduct/);

    const adminSrc = await fs.readFile(new URL('../src/pages/AdminPanel.jsx', import.meta.url), 'utf8');
    assert.match(adminSrc, /deleteNoteWithReconciliation\([\s\S]*?isAdminAction:\s*true/);

    const bountiesSrc = await fs.readFile(new URL('../src/pages/Bounties.jsx', import.meta.url), 'utf8');
    assert.match(bountiesSrc, /lastBountyActionId:\s*reqRef\.id/);
    assert.match(bountiesSrc, /lastBountyActionId:\s*requestRef\.id/);
    assert.match(bountiesSrc, /lastCreditAction:\s*`bounty_stake:\$\{reqRef\.id\}`/);
    assert.match(bountiesSrc, /lastCreditAction:\s*`bounty_refund:\$\{reqRef\.id\}`/);
    assert.match(bountiesSrc, /lastCreditAction:\s*`bounty_upload:\$\{noteRef\.id\}:\$\{requestRef\.id\}`/);
    assert.match(bountiesSrc, /lastCreditAction:\s*`bounty_link:\$\{requestRef\.id\}`/);
    assert.match(bountiesSrc, /verified:\s*!!autoVerifyNotes/);
    assert.doesNotMatch(bountiesSrc, /verified:\s*true/);

    const profileSrc = await fs.readFile(new URL('../src/pages/Profile.jsx', import.meta.url), 'utf8');
    assert.match(profileSrc, /updateData\.verified\s*=\s*false/);
    assert.match(profileSrc, /lastBountyActionId:\s*reqRef\.id/);
    assert.match(profileSrc, /lastCreditAction:\s*`bounty_refund:\$\{reqRef\.id\}`/);
    assert.doesNotMatch(profileSrc, /reports:\s*increment\(-1\)/);

    const noteDetailsSrc = await fs.readFile(new URL('../src/pages/NoteDetails.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(noteDetailsSrc, /reports:\s*increment\(1\)/);

    const authSrc = await fs.readFile(new URL('../src/context/AuthContext.jsx', import.meta.url), 'utf8');
    assert.match(authSrc, /uploadCount:\s*0/);
    assert.match(authSrc, /reports:\s*0/);
    assert.match(authSrc, /reauthenticateWithPopup/);
    assert.match(authSrc, /sendEmailVerification/);
    assert.match(authSrc, /getIdToken\(true\)/);
    assert.doesNotMatch(authSrc, /deleteDoc\(doc\(db,\s*'users'/);

    const deleteModalSrc = await fs.readFile(new URL('../src/components/DeleteAccountModal.jsx', import.meta.url), 'utf8');
    assert.match(deleteModalSrc, /auth\/popup-closed-by-user/);
    assert.match(deleteModalSrc, /confirm with your Google account/);
});

test('firestore.rules enforces High-Severity Q&A, chatRooms, suspension, signup toggle, and input schema rules', async () => {
    const rules = await fs.readFile(new URL('../firestore.rules', import.meta.url), 'utf8');

    // Firestore rules v2 syntax guard: `let` bindings must only appear inside `function` bodies, never inside `match` blocks
    const rulesAfterHelpers = rules.slice(rules.indexOf('match /notes/{noteId}'));
    assert.ok(rulesAfterHelpers.length > 0);
    assert.doesNotMatch(rulesAfterHelpers, /\blet\s+/);

    // E: Page Q&A helpers & locks
    assert.match(rules, /function\s+isValidQuestionReplyAppend\(noteId\)/);
    assert.match(rules, /function\s+isValidQuestionUpvoteToggle\(\)/);
    assert.match(rules, /onlyChanges\(\['replies'\]\)\s*&&\s*isValidQuestionReplyAppend\(noteId\)/);
    assert.match(rules, /onlyChanges\(\['upvotedBy'\]\)\s*&&\s*isValidQuestionUpvoteToggle\(\)/);

    // F: ChatRooms & Messages strict membership + delete-for-me lock
    assert.match(rules, /function\s+isRoomMember\(roomId\)/);
    assert.match(rules, /function\s+isValidMessageDeletedByAppend\(\)/);
    assert.match(rules, /request\.resource\.data\.members\.size\(\)\s*==\s*2/);
    assert.match(rules, /touchesNoneOf\(\['members',\s*'createdAt'\]\)/);
    assert.match(rules, /onlyChanges\(\['deletedBy'\]\)\s*&&\s*isValidMessageDeletedByAppend\(\)/);

    // G: Signup kill-switch & suspension enforcement
    assert.match(rules, /function\s+isSignupsAllowed\(\)/);
    assert.match(rules, /function\s+isNotSuspended\(\)/);
    assert.match(rules, /\(isSignupsAllowed\(\)\s*\|\|\s*isAdmin\(\)\)/);

    // H: Reports, Appeals, Support Queries, Search Logs ownership & payload schemas
    assert.match(rules, /match\s+\/reports\/\{reportId\}[\s\S]*?request\.resource\.data\.reporterId\s*==\s*request\.auth\.uid[\s\S]*?request\.resource\.data\.status\s*==\s*'pending'/);
    assert.match(rules, /match\s+\/appeals\/\{appealId\}[\s\S]*?request\.resource\.data\.userId\s*==\s*request\.auth\.uid[\s\S]*?request\.resource\.data\.status\s*==\s*'pending'/);
    // Suspended users must still be able to file appeals
    const appealsSection = rules.match(/match\s+\/appeals\/\{appealId\}[\s\S]*?\n\s*\}/)?.[0] || '';
    assert.doesNotMatch(appealsSection, /isNotSuspended\(\)/);

    assert.match(rules, /match\s+\/queries\/\{id\}[\s\S]*?request\.resource\.data\.userId\s*==\s*request\.auth\.uid[\s\S]*?request\.resource\.data\.uid\s*==\s*request\.auth\.uid/);
    assert.match(rules, /match\s+\/searchLogs\/\{id\}[\s\S]*?keys\(\)\.hasOnly\(\['query',\s*'timestamp',\s*'userEmail',\s*'userId'\]\)/);

    // Support.jsx aligns with queries ownership rule
    const supportSrc = await fs.readFile(new URL('../src/pages/Support.jsx', import.meta.url), 'utf8');
    assert.match(supportSrc, /userId:\s*currentUser\.uid/);
    assert.match(supportSrc, /uid:\s*currentUser\.uid/);
});

test('Medium-Severity rules, client URL/admin guards, and Edge SSR security headers work cleanly', async () => {
    const rules = await fs.readFile(new URL('../firestore.rules', import.meta.url), 'utf8');

    // I: Disallow client user doc deletion & gate user/write ops on email_verified == true
    assert.match(rules, /function\s+isVerifiedUser\(\)/);
    assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
    assert.match(rules, /allow delete:\s*if isAdmin\(\);/);
    assert.match(rules, /match\s+\/scheduled_broadcasts\/\{id\}[\s\S]*?allow read:\s*if isSignedIn\(\)/);

    // J: Tighter Cloudinary path + script/SVG exclusion + schema bounds on profiles, notes, and requests
    assert.match(rules, /function\s+isValidProfileFields\(data\)/);
    assert.match(rules, /function\s+isValidNoteFields\(data\)/);
    assert.match(rules, /function\s+isValidRequestFields\(data\)/);
    assert.match(rules, /\(svg\|html\?\|xhtml\|js\|mjs\)/);
    assert.match(rules, /isValidProfileFields\(request\.resource\.data\)/);
    assert.match(rules, /isValidNoteFields\(request\.resource\.data\)/);
    assert.match(rules, /isValidRequestFields\(request\.resource\.data\)/);

    // K: Admin checks require emailVerified === true & URL validator rejects unsafe schemes
    assert.equal(isAdminUser({ email: ADMIN_EMAIL, emailVerified: true }), true);
    assert.equal(isAdminUser({ email: ADMIN_EMAIL, emailVerified: false }), false);
    assert.equal(isAdminUser({ email: 'other@example.com', emailVerified: true }), false);
    assert.equal(isAdminUser(null), false);

    assert.equal(isSafeHttpsUrl('https://res.cloudinary.com/demo/image/upload/v1/notes.pdf'), true);
    assert.equal(isSafeHttpsUrl('https://res.cloudinary.com/demo/image/upload/v1/notes.pdf', ['res.cloudinary.com']), true);
    assert.equal(isSafeHttpsUrl('https://evil.example.com/payload.pdf', ['res.cloudinary.com']), false);
    assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpsUrl('http://res.cloudinary.com/demo/file.pdf'), false);
    assert.equal(isSafeHttpsUrl('data:text/html,<script>alert(1)</script>'), false);

    const downloadSrc = await fs.readFile(new URL('../src/services/download.js', import.meta.url), 'utf8');
    assert.match(downloadSrc, /isSafeHttpsUrl\(url\)/);
    assert.match(downloadSrc, /noopener,noreferrer/);

    const noteDetailsSrc = await fs.readFile(new URL('../src/pages/NoteDetails.jsx', import.meta.url), 'utf8');
    assert.match(noteDetailsSrc, /isSafeHttpsUrl\(shareImageUrl\)\)\s*window\.open\(shareImageUrl,\s*'_blank',\s*'noopener,noreferrer'\)/);

    const profileSrc = await fs.readFile(new URL('../src/pages/Profile.jsx', import.meta.url), 'utf8');
    assert.match(profileSrc, /allowedImageTypes\s*=\s*\['image\/jpeg',\s*'image\/png',\s*'image\/webp',\s*'image\/gif'\]/);

    // L: Edge SSR security headers, safe href sanitization, and double-escape prevention
    const headersFile = await fs.readFile(new URL('../public/_headers', import.meta.url), 'utf8');
    assert.match(headersFile, /Strict-Transport-Security:\s*max-age=31536000; includeSubDomains/);
    assert.match(headersFile, /Cross-Origin-Opener-Policy:\s*same-origin-allow-popups/);
    assert.match(headersFile, /Content-Security-Policy:.*frame-ancestors 'none'/);
    assert.match(headersFile, /Content-Security-Policy:.*object-src 'none'/);
    assert.match(headersFile, /Content-Security-Policy:.*upgrade-insecure-requests/);
    assert.match(headersFile, /Permissions-Policy:\s*camera=\(self\)/);

    const ssrRes = buildCachedResponse(new Response('ok', { status: 200 }), 300);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        assert.equal(ssrRes.headers.get(k), v);
    }

    // applySecurityHeaders injects all recommended headers across 200 & null-body 304 responses
    const staticAssetRes = applySecurityHeaders(new Response('body', { status: 200, headers: { 'Content-Type': 'application/javascript' } }));
    const notModifiedRes = applySecurityHeaders(new Response(null, { status: 304 }));
    assert.equal(notModifiedRes.status, 304);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        assert.equal(staticAssetRes.headers.get(k), v);
        assert.equal(notModifiedRes.headers.get(k), v);
    }

    // Middleware enforces security headers on both 301 www redirects and apex pass-through responses
    const wwwRes = await middlewareHandler({
        request: new Request('https://www.noteground.in/rank'),
        next: async () => new Response('ok')
    });
    const apexRes = await middlewareHandler({
        request: new Request('https://noteground.in/sitemap-static.xml'),
        next: async () => new Response('<urlset/>', { status: 200, headers: { 'Content-Type': 'application/xml' } })
    });
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        assert.equal(wwwRes.headers.get(k), v);
        assert.equal(apexRes.headers.get(k), v);
    }

    const sitemapSrc = await fs.readFile(new URL('../functions/sitemap-notes.xml.js', import.meta.url), 'utf8');
    assert.match(sitemapSrc, /\.\.\.SECURITY_HEADERS/);
    const legacyNoteRedirectSrc = await fs.readFile(new URL('../functions/note/[[id]].js', import.meta.url), 'utf8');
    assert.match(legacyNoteRedirectSrc, /\.\.\.SECURITY_HEADERS/);

    assert.equal(stripControlChars('Hello\u0000World & Notes'), 'Hello World & Notes');
    assert.equal(isSafeInternalOrHttpsHref('/search'), true);
    assert.equal(isSafeInternalOrHttpsHref('https://noteground.in/notes/a'), true);
    assert.equal(isSafeInternalOrHttpsHref('//evil.com'), false);
    assert.equal(isSafeInternalOrHttpsHref('javascript:alert(1)'), false);

    const fallback = buildFallbackBodyHtml({
        h1: 'Test',
        description: 'Desc',
        links: [{ href: 'javascript:alert(1)', label: 'Bad' }]
    });
    assert.doesNotMatch(fallback, /javascript:/);
    assert.match(fallback, /href="\/"/);
});

test('publicProfiles split protects /users/{uid} PII and downloads abort before delivery on credit failures', async () => {
    const rules = await fs.readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
    const usersSection = rules.slice(
        rules.indexOf('match /users/{userId}'),
        rules.indexOf('match /chatRooms/{roomId}')
    );
    assert.match(usersSection, /allow read:\s*if isOwner\(userId\) \|\| isAdmin\(\);/);
    assert.doesNotMatch(usersSection, /allow read:\s*if isSignedIn\(\)/);
    assert.match(rules, /match\s+\/publicProfiles\/\{userId\}[\s\S]*?allow read:\s*if true;/);
    assert.match(rules, /!request\.resource\.data\.keys\(\)\.hasAny\(\[\s*'email',\s*'downloadHistory',\s*'notifications'/);

    const sanitized = buildPublicProfilePayload('u_123', {
        name: 'Asha',
        email: 'asha@example.com',
        downloadHistory: ['n1', 'n2'],
        notifications: [{ id: '1' }],
        credits: 99,
        reports: 2,
        uploadCount: 4,
        bio: 'CS notes'
    });
    assert.deepEqual(sanitized, {
        userId: 'u_123',
        name: 'Asha',
        displayName: 'Asha',
        bio: 'CS notes',
        uploadCount: 4
    });
    assert.equal('email' in sanitized, false);
    assert.equal('downloadHistory' in sanitized, false);
    assert.equal('notifications' in sanitized, false);
    assert.equal('credits' in sanitized, false);
    assert.equal('reports' in sanitized, false);

    const [leaderboardSrc, messagesSrc, chatRoomSrc, noteDetailsSrc, noteCardSrc] = await Promise.all([
        fs.readFile(new URL('../src/pages/Leaderboard.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/Messages.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/ChatRoom.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/NoteDetails.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/components/NoteCard.jsx', import.meta.url), 'utf8')
    ]);

    assert.match(leaderboardSrc, /collection\(db,\s*'publicProfiles'\)/);
    assert.doesNotMatch(leaderboardSrc, /collection\(db,\s*'users'\)/);
    assert.match(messagesSrc, /collection\(db,\s*'publicProfiles'\)/);
    assert.doesNotMatch(messagesSrc, /collection\(db,\s*'users'\)/);
    assert.match(chatRoomSrc, /collection\(db,\s*'publicProfiles'\)/);
    assert.match(chatRoomSrc, /doc\(db,\s*'publicProfiles',\s*otherUserId\)/);
    assert.doesNotMatch(chatRoomSrc, /doc\(db,\s*'users',\s*otherUserId\)/);
    assert.match(noteDetailsSrc, /doc\(db,\s*'publicProfiles',\s*note\.uploadedBy\)/);
    assert.match(noteDetailsSrc, /throw new Error\('INSUFFICIENT_CREDITS'\)/);
    assert.match(noteCardSrc, /throw new Error\('INSUFFICIENT_CREDITS'\)/);
    assert.match(noteCardSrc, /Download Blocked/);
});

test('Cross-user notifications use subcollection + suspension check and Cloudinary pins cloud_name & PDF extension', async () => {
    const rules = await fs.readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
    const usersSection = rules.slice(
        rules.indexOf('match /users/{userId}'),
        rules.indexOf('match /chatRooms/{roomId}')
    );
    assert.doesNotMatch(usersSection, /\|\|\s*isSafeNotificationAppend\(\)/);
    assert.match(rules, /match \/notifications\/\{notifId\}[\s\S]*?isVerifiedUser\(\) && isNotSuspended\(\) && isSafeCrossUserNotification\(userId\)/);
    assert.match(rules, /isSafeCrossUserNotifNoteContext\(targetUid, nId\)/);
    assert.match(rules, /isSafeCrossUserNotifBountyContext\(targetUid, rId\)/);

    // Pinned Cloudinary cloud name & .pdf suffix
    assert.match(rules, /res\\\\\.cloudinary\\\\\.com\/dlka4woe2\/\(image\|raw\)\/upload\/\[\^\\\\s\?#\]\+\\\\\.\[pP\]\[dD\]\[fF\]\$/);
    assert.match(rules, /fileSizeBytes >= 100/);

    assert.equal(isExpectedCloudinaryPdfUrl('https://res.cloudinary.com/dlka4woe2/image/upload/v1/lecture.pdf', 'dlka4woe2'), true);
    assert.equal(isExpectedCloudinaryPdfUrl('https://res.cloudinary.com/evilcloud/image/upload/v1/lecture.pdf', 'dlka4woe2'), false);
    assert.equal(isExpectedCloudinaryPdfUrl('https://res.cloudinary.com/dlka4woe2/image/upload/v1/photo.png', 'dlka4woe2'), false);
    assert.equal(isExpectedCloudinaryPdfUrl('https://res.cloudinary.com/dlka4woe2/image/upload/v1/photo.png?fake=.pdf', 'dlka4woe2'), false);

    await assert.rejects(
        () => validatePdfUploadFile({ name: 'fake.pdf', type: 'application/pdf', size: 1 }),
        /empty or too small/i
    );
    const badHeaderBlob = new Blob(['<html>not a pdf</html>'.repeat(10)], { type: 'application/pdf' });
    badHeaderBlob.name = 'evil.pdf';
    await assert.rejects(
        () => validatePdfUploadFile(badHeaderBlob),
        /not a valid PDF/i
    );
    const goodHeaderBlob = new Blob(['%PDF-1.7\n' + '0'.repeat(150)], { type: 'application/pdf' });
    goodHeaderBlob.name = 'notes.pdf';
    await validatePdfUploadFile(goodHeaderBlob);
});

test('CSP script-src omits unsafe-inline and ConfigContext fails closed on timeout or error', async () => {
    const [headersFile, indexHtml, configSrc] = await Promise.all([
        fs.readFile(new URL('../public/_headers', import.meta.url), 'utf8'),
        fs.readFile(new URL('../index.html', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/context/ConfigContext.jsx', import.meta.url), 'utf8')
    ]);

    const sharedScriptSrc = CONTENT_SECURITY_POLICY.match(/script-src[^;]+/)?.[0] || '';
    const headerScriptSrc = headersFile.match(/script-src[^;]+/)?.[0] || '';
    assert.ok(sharedScriptSrc.startsWith('script-src'));
    assert.ok(headerScriptSrc.startsWith('script-src'));
    assert.doesNotMatch(sharedScriptSrc, /unsafe-inline/);
    assert.doesNotMatch(headerScriptSrc, /unsafe-inline/);

    // Ensure index.html contains no inline executable scripts
    const scriptTags = [...indexHtml.matchAll(/<script\b([^>]*)>/gi)];
    assert.ok(scriptTags.length > 0);
    for (const [, attrs] of scriptTags) {
        const isJsonLd = /type=["']application\/ld\+json["']/i.test(attrs);
        const hasExternalSrc = /\bsrc=["'][^"']+["']/i.test(attrs);
        assert.equal(isJsonLd || hasExternalSrc, true, `Unexpected inline script in index.html: ${attrs}`);
    }

    // Policy cache & fail-closed fallbacks
    const mem = new Map();
    const storage = {
        getItem: (k) => (mem.has(k) ? mem.get(k) : null),
        setItem: (k, v) => mem.set(k, v)
    };
    writeCachedSitePolicy({ allowGuest: true, allowSignups: true, maintenanceMode: true }, storage);
    const cached = readCachedSitePolicy(storage);
    assert.deepEqual(cached, { allowGuest: true, allowSignups: true, maintenanceMode: true });

    const errorFallback = resolveSitePolicyFallback(
        { allowGuest: true, allowSignups: true, maintenanceMode: false },
        { reason: 'error', cachedPolicy: cached }
    );
    assert.equal(errorFallback.allowSignups, false);
    assert.equal(errorFallback.allowGuest, false);
    assert.equal(errorFallback.maintenanceMode, true);
    assert.equal(errorFallback.configError, true);
    assert.equal(errorFallback.configLoaded, false);

    const timeoutNoCache = resolveSitePolicyFallback(
        { allowGuest: true, allowSignups: true, maintenanceMode: false },
        { reason: 'timeout', cachedPolicy: null }
    );
    assert.equal(timeoutNoCache.allowSignups, false);
    assert.equal(timeoutNoCache.allowGuest, false);
    assert.equal(timeoutNoCache.configTimedOut, true);
    assert.equal(timeoutNoCache.configLoaded, false);

    assert.match(configSrc, /allowSignups:\s*false/);
    assert.match(configSrc, /resolveSitePolicyFallback/);
});
