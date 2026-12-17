import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { getCreditSystemGuide } from '../src/utils/creditRules.js';

test('getCreditSystemGuide reflects dynamic upload/download rates and clear payout/refund policies', () => {
    const defaults = getCreditSystemGuide();
    assert.equal(defaults.earning.length, 3);
    assert.equal(defaults.spending.length, 2);
    assert.equal(defaults.earning[0].badge, '+5');
    assert.equal(defaults.earning[1].badge, '+5');
    assert.equal(defaults.spending[0].badge, '-1');
    assert.match(defaults.payoutTiming, /immediately/i);
    assert.match(defaults.unfulfilledPolicy, /do not auto-expire/i);
    assert.match(defaults.unfulfilledPolicy, /100% credit refund/i);

    const custom = getCreditSystemGuide({ creditsPerUpload: 8, downloadCost: 2 });
    assert.equal(custom.earning[1].badge, '+8');
    assert.match(custom.earning[2].desc, /\+8 upload credits/);
    assert.equal(custom.spending[0].badge, '-2');
});

test('ManageCredits, Bounties, and Support clearly document earning, spending, payout timing, and refunds', async () => {
    const creditsSrc = await fs.readFile(new URL('../src/pages/ManageCredits.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(creditsSrc, /Consistent Quality/);
    assert.doesNotMatch(creditsSrc, /Unlock verified materials/);
    assert.match(creditsSrc, /getCreditSystemGuide\(\{\s*creditsPerUpload,\s*downloadCost\s*\}\)/);
    assert.match(creditsSrc, /Payout Timing &amp; Unfulfilled Bounties/);
    assert.match(creditsSrc, /data\.rewardCredits \?\? creditsPerUpload/);

    const bountiesSrc = await fs.readFile(new URL('../src/pages/Bounties.jsx', import.meta.url), 'utf8');
    assert.match(bountiesSrc, /How credits, payouts & refunds work/);
    assert.match(bountiesSrc, /creditGuide\.payoutTiming/);
    assert.match(bountiesSrc, /creditGuide\.unfulfilledPolicy/);
    assert.match(bountiesSrc, /never auto-expire/i);
    assert.match(bountiesSrc, /immediately upon submission/i);
    assert.match(bountiesSrc, /immediately upon confirmation/i);

    const supportSrc = await fs.readFile(new URL('../src/pages/Support.jsx', import.meta.url), 'utf8');
    assert.match(supportSrc, /How do credits work/);
    assert.match(supportSrc, /When are bounty rewards paid/);
    assert.doesNotMatch(supportSrc, /50MB/);

    // Clean header (no back-button circle container, no header bottom line), no "Send us..." subtitle, lighter typography
    assert.doesNotMatch(supportSrc, /Send us a message and we'll reply soon/);
    assert.match(supportSrc, /\.support-nav\s*\{[\s\S]*?border-bottom:\s*none\s*!important;/);
    const backBtnMatch = supportSrc.match(/<button[\s\S]{0,500}?className="support-back-btn"[\s\S]*?<\/button>/);
    assert.ok(backBtnMatch, 'Expected support-back-btn button');
    assert.doesNotMatch(backBtnMatch[0], /borderRadius:\s*'50%'|background:\s*'#fff'/);
    assert.doesNotMatch(supportSrc, /fontWeight:\s*'950'/);
});
