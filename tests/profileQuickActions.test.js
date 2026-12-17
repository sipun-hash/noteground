import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
    PROFILE_AVATARS,
    resolveAvatarSrc,
    isPresetAvatarSelected
} from '../src/utils/profileAvatars.js';

test('Profile exposes visible Settings button, refined typography, and BottomBar hosts mobile avatar & quick actions', async () => {
    const profileSrc = await fs.readFile(new URL('../src/pages/Profile.jsx', import.meta.url), 'utf8');
    const bottomBarSrc = await fs.readFile(new URL('../src/components/BottomBar.jsx', import.meta.url), 'utf8');
    const navbarSrc = await fs.readFile(new URL('../src/components/Navbar.jsx', import.meta.url), 'utf8');
    const indexCss = await fs.readFile(new URL('../src/index.css', import.meta.url), 'utf8');

    // Visible Settings & Performance Hub triggers use fast touch navigation & route prefetching
    assert.match(profileSrc, /prefetchRoute\('\/settings'\)/);
    assert.match(profileSrc, /prefetchRoute\('\/activity'\)/);
    assert.match(profileSrc, /createFastTouchNavProps\(navigate,\s*'\/settings',\s*\(\)\s*=>\s*navigate\('\/settings'\)\)[\s\S]*?<Settings\b[\s\S]*?>Settings<\/span>/);
    assert.match(profileSrc, /createFastTouchNavProps\(navigate,\s*'\/activity',\s*\(\)\s*=>\s*navigate\('\/activity'\)\)[\s\S]*?>Performance Hub<\/h4>/);

    // Quick actions menu is hosted on BottomBar rather than inside Profile detail container
    assert.doesNotMatch(profileSrc, /aria-label="Profile Quick Actions"/);
    assert.match(navbarSrc, /<Link to="\/profile"[^>]*className="hide-on-mobile"/);
    assert.match(bottomBarSrc, /import Avatar from '\.\/Avatar'/);
    assert.match(bottomBarSrc, /<Avatar\s+src=\{avatarSrc\}\s+name=\{avatarName\}/);
    assert.match(bottomBarSrc, /const isOnProfile = isActive\('\/profile'\);/);
    assert.match(bottomBarSrc, /const showProfileMenu = isOnProfile && !hidden && menuRouteKey === currentRouteKey;/);
    assert.match(bottomBarSrc, /if \(!isOnProfile\) \{[\s\S]*?navigate\('\/profile'\);/);
    assert.match(bottomBarSrc, /role="menu"[\s\S]*?aria-label="Profile Quick Actions"/);
    for (const label of ['Edit Profile', 'Upload Notes', 'Manage Credits', 'Performance Hub', 'Account Settings', 'Log Out']) {
        assert.ok(bottomBarSrc.includes(label), `Expected BottomBar quick action option: ${label}`);
    }

    // Lighter typography on profile header, stats, and tab buttons
    assert.match(profileSrc, /fontSize:\s*'1\.05rem',\s*fontWeight:\s*'650'/);
    assert.doesNotMatch(profileSrc, /fontWeight:\s*'1000'/);
    assert.match(indexCss, /\.profile-tab-btn\s*\{[\s\S]*?font-weight:\s*550;\s*font-size:\s*0\.74rem;/);

    // ProfileSkeleton mirrors 2-column .profile-layout with Bento KPI tiles + staggered cards
    const skeletonSrc = await fs.readFile(new URL('../src/components/Skeleton.jsx', import.meta.url), 'utf8');
    assert.match(skeletonSrc, /export const ProfileSkeleton = \(\) =>[\s\S]*?className="profile-layout"[\s\S]*?className="profile-sidebar"[\s\S]*?className="profile-main"[\s\S]*?NoteCardSkeleton key=\{i\} compact=\{true\} index=\{i\}/);
});

test('Settings renders clean modular section cards, fast SPA navigation, and real account status', async () => {
    const settingsSrc = await fs.readFile(new URL('../src/pages/Settings.jsx', import.meta.url), 'utf8');

    assert.match(settingsSrc, /className="settings-surface-card settings-profile-card"/);
    assert.match(settingsSrc, /aria-label="Account & Session"/);
    assert.match(settingsSrc, /aria-label="App & Shortcuts"/);
    assert.match(settingsSrc, /aria-label="Platform & Legal"/);
    assert.match(settingsSrc, /aria-label="Danger Zone"/);

    // Passes click fallback to createFastTouchNavProps and avoids full-page reload or native alert()
    assert.match(settingsSrc, /createFastTouchNavProps\(navigate,\s*to,\s*\(\)\s*=>\s*navigate\(to\)\)/);
    assert.doesNotMatch(settingsSrc, /window\.location\.href\s*=/);
    assert.doesNotMatch(settingsSrc, /\balert\(/);
    assert.doesNotMatch(settingsSrc, /Verified Student/);
    assert.doesNotMatch(settingsSrc, /settings-action-sub/);
});

test('Performance Hub renders light KPI strip, rounded date modal, slug links, and capture sort dismiss', async () => {
    const activitySrc = await fs.readFile(new URL('../src/pages/Activity.jsx', import.meta.url), 'utf8');
    const navbarSrc = await fs.readFile(new URL('../src/components/Navbar.jsx', import.meta.url), 'utf8');

    // Light full-width KPI strip replaces floating black pill and 950 weights
    assert.match(activitySrc, /className="perf-kpi-grid"/);
    assert.doesNotMatch(activitySrc, /fontWeight:\s*'950'/);
    assert.doesNotMatch(activitySrc, /background:\s*'linear-gradient\(135deg,\s*#000/);

    // Preserves SEO slugs, uses pointerdown capture for sort dropdown, and fixes 0px modal corners
    assert.match(activitySrc, /slug:\s*data\.slug\s*\|\|\s*null/);
    assert.match(activitySrc, /document\.addEventListener\('pointerdown',\s*handler,\s*true\)/);
    assert.doesNotMatch(activitySrc, /borderRadius:\s*'0px'/);

    // Depth effect UI + crispy violet gradient + no trailing min-height 100vh blank gap
    assert.match(activitySrc, /\.perf-page-shell\s*\{(?![\s\S]*?min-height:\s*100vh;)[\s\S]*?padding:\s*0 0 1\.5rem;/);
    assert.match(activitySrc, /linear-gradient\(135deg,\s*#7c3aed 0%,\s*#6d28d9 100%\)/);
    assert.match(activitySrc, /inset 0 5px 12px rgba\(124, 58, 237/);

    // Mobile hides global top Navbar header on /activity and Performance Hub title has no leading icon
    assert.match(navbarSrc, /\.nav-header\.activity-mobile-hide/);
    assert.match(activitySrc, /@media \(max-width: 768px\)\s*\{[\s\S]*?\.perf-page-shell\s*\{\s*margin-top:\s*-70px;/);
    assert.match(activitySrc, /<h1 className="perf-page-title">\s*<span>Performance Hub<\/span>\s*<\/h1>/);
});

test('Edit Profile provides curated SVG avatar gallery compliant with firestore rules and refreshed 2-column layout', async () => {
    assert.ok(PROFILE_AVATARS.length >= 8, `Expected at least 8 preset avatars, found ${PROFILE_AVATARS.length}`);

    for (const preset of PROFILE_AVATARS) {
        assert.match(preset.remoteUrl, /^https:\/\/[^\s]+$/, `Preset ${preset.id} remoteUrl must satisfy firestore.rules isValidSafeHttpsUrl`);
        const assetPath = new URL(`../public${preset.localSrc}`, import.meta.url);
        const svgContent = await fs.readFile(assetPath, 'utf8');
        assert.match(svgContent, /^<svg[\s\S]*<\/svg>\s*$/);
        assert.equal(resolveAvatarSrc(preset.remoteUrl), preset.localSrc);
        assert.equal(isPresetAvatarSelected(preset.remoteUrl, preset), true);
    }

    assert.equal(resolveAvatarSrc('https://res.cloudinary.com/demo/image/upload/v1/user.jpg'), 'https://res.cloudinary.com/demo/image/upload/v1/user.jpg');
    assert.equal(resolveAvatarSrc(''), '');

    const editSrc = await fs.readFile(new URL('../src/components/EditProfileView.jsx', import.meta.url), 'utf8');
    const profileSrc = await fs.readFile(new URL('../src/pages/Profile.jsx', import.meta.url), 'utf8');
    const avatarSrc = await fs.readFile(new URL('../src/components/Avatar.jsx', import.meta.url), 'utf8');
    const settingsSrc = await fs.readFile(new URL('../src/pages/Settings.jsx', import.meta.url), 'utf8');

    assert.match(editSrc, /className="edit-layout-grid"/);
    assert.match(editSrc, /className="edit-avatar-well"/);
    assert.match(editSrc, /PROFILE_AVATARS\.map/);
    assert.match(editSrc, /className="edit-save-btn"/);
    assert.match(profileSrc, /import EditProfileView from '\.\.\/components\/EditProfileView'/);
    assert.match(profileSrc, /<EditProfileView/);
    assert.match(avatarSrc, /resolveAvatarSrc/);
    assert.match(settingsSrc, /resolveAvatarSrc/);
});

test('Profile Reports tab renders layered depth cards, 5-strike safety well, and mobile responsive rules', async () => {
    const profileSrc = await fs.readFile(new URL('../src/pages/Profile.jsx', import.meta.url), 'utf8');

    assert.match(profileSrc, /className="profile-reports-view"/);
    assert.match(profileSrc, /className="profile-reports-card"/);
    assert.match(profileSrc, /className="profile-safety-pill"/);
    assert.match(profileSrc, /className="profile-safety-well"/);
    assert.match(profileSrc, /className="profile-safety-meter-row" role="progressbar"/);
    assert.match(profileSrc, /className="profile-guidelines-btn"/);
    assert.match(profileSrc, /className="profile-reports-empty-well"/);
    assert.match(profileSrc, /Account Safety: \{strikeCount\} \/ 5/);
    assert.match(profileSrc, /navigate\('\/guidelines'\)/);
    assert.match(profileSrc, /openModal\('withdraw_report', report\.id\)/);
    assert.match(profileSrc, /openModal\('resolve_report', report\.id\)/);
    assert.match(profileSrc, /@media \(max-width: 640px\)\s*\{[\s\S]*?\.profile-reports-card/);
});
