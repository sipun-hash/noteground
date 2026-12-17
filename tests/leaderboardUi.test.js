import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

test('Leaderboard renders clean bare header icons without subtitle clutter and lighter typography', async () => {
    const leaderboardSrc = await fs.readFile(new URL('../src/pages/Leaderboard.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(leaderboardSrc, /Top contributors who fuel the community\./);
    assert.match(leaderboardSrc, /<section className="hall-of-fame-header"[\s\S]*?<Trophy[\s\S]*?<h1 style=\{\{ fontSize: '1\.12rem', fontWeight: '650'/);
    assert.doesNotMatch(leaderboardSrc, /fontWeight:\s*'900'/);
    assert.doesNotMatch(leaderboardSrc, /background:\s*'#fffbeb'/);
    assert.match(leaderboardSrc, /const DropdownItem =[\s\S]*?padding:\s*'0\.42rem 0\.75rem'/);
    assert.match(leaderboardSrc, /padding:\s*'0\.35rem',[\s\S]*?gap:\s*'1px'/);
    assert.match(leaderboardSrc, /subjectDropdownRef\.current\.contains\(e\.target\)/);
    assert.match(leaderboardSrc, /document\.addEventListener\('pointerdown',\s*handleOutsidePress,\s*true\)/);
    assert.match(leaderboardSrc, /const CAREER_TIERS = \[/);
    assert.match(leaderboardSrc, /key="tier-modal-backdrop"/);
    assert.match(leaderboardSrc, /initial=\{\{\s*scaleX:\s*0\s*\}\}/);
    assert.doesNotMatch(leaderboardSrc, /background:\s*'#1e293b'/);
});
