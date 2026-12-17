import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
    isNotificationSoundEnabled,
    setNotificationSoundEnabled,
    playCalmNotificationSound
} from '../src/utils/notificationSound.js';

function createMockStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v))
    };
}

function createMockAudioWindow() {
    const playedOscillators = [];
    class FakeAudioContext {
        constructor() {
            this.state = 'running';
            this.currentTime = 1.0;
            this.destination = { id: 'dest' };
        }
        resume() {
            this.state = 'running';
            return Promise.resolve();
        }
        createOscillator() {
            const osc = {
                type: 'sine',
                frequency: { setValueAtTime: (val) => { osc.freq = val; } },
                connect: () => {},
                start: (t) => { osc.startedAt = t; },
                stop: (t) => { osc.stoppedAt = t; }
            };
            playedOscillators.push(osc);
            return osc;
        }
        createGain() {
            return {
                gain: {
                    setValueAtTime: () => {},
                    linearRampToValueAtTime: () => {},
                    exponentialRampToValueAtTime: () => {}
                },
                connect: () => {}
            };
        }
    }
    return {
        win: { AudioContext: FakeAudioContext },
        playedOscillators
    };
}

test('notificationSound preference defaults on, persists mute toggle, and plays gentle sine chimes cleanly', () => {
    const storage = createMockStorage();
    assert.equal(isNotificationSoundEnabled(storage), true);

    setNotificationSoundEnabled(false, storage);
    assert.equal(isNotificationSoundEnabled(storage), false);

    const { win, playedOscillators } = createMockAudioWindow();
    // Respects muted state unless forced for preview
    assert.equal(playCalmNotificationSound('notification', { win, storage, nowMs: 10_000 }), false);
    assert.equal(playedOscillators.length, 0);

    // Force preview plays warm 2-note sine chime
    assert.equal(playCalmNotificationSound('notification', { win, storage, force: true, nowMs: 11_000 }), true);
    assert.equal(playedOscillators.length, 2);
    assert.ok(playedOscillators.every((o) => o.type === 'sine'));

    // Re-enabled plays normally and enforces cooldown
    setNotificationSoundEnabled(true, storage);
    assert.equal(playCalmNotificationSound('chat', { win, storage, nowMs: 15_000 }), true);
    assert.equal(playedOscillators.length, 4);
    assert.equal(playCalmNotificationSound('chat', { win, storage, nowMs: 15_200 }), false);
});

test('LiveToast triggers calm incoming sounds, Settings hosts sound toggle, and Notifications renders square feed + light floating docks', async () => {
    const liveToastSrc = await fs.readFile(new URL('../src/components/LiveToast.jsx', import.meta.url), 'utf8');
    const notifSrc = await fs.readFile(new URL('../src/pages/Notifications.jsx', import.meta.url), 'utf8');
    const settingsSrc = await fs.readFile(new URL('../src/pages/Settings.jsx', import.meta.url), 'utf8');

    assert.match(liveToastSrc, /attachAudioUnlockListener/);
    assert.match(liveToastSrc, /playCalmNotificationSound\('chat'\)/);
    assert.match(liveToastSrc, /playCalmNotificationSound\('notification'\)/);

    // Sound preference lives on Settings, not inside Notifications top bar
    assert.match(settingsSrc, /handleToggleNotificationSound/);
    assert.match(settingsSrc, /aria-label="Toggle notification sound"/);
    assert.doesNotMatch(notifSrc, /handleToggleSound/);

    // Filter pills track lives outside sticky header; selection shows Cancel; square list container; taller docks & light violet palette
    assert.match(notifSrc, /<div className="notif-sticky-header">[\s\S]*?<\/div>\s*\{\/\* ── Mobile\/Tablet Filter Pills Track \(Outside Header\)/);
    assert.match(notifSrc, /<span>Cancel<\/span>/);
    assert.doesNotMatch(notifSrc, /<span>Done<\/span>/);
    assert.match(notifSrc, /\.notif-sidebar\s*\{[\s\S]*?linear-gradient\(135deg,\s*#f5f3ff/);
    assert.match(notifSrc, /\.notif-sidebar-item\.active\s*\{[\s\S]*?linear-gradient\(135deg,\s*#7c3aed 0%,\s*#6d28d9 100%\)/);
    assert.match(notifSrc, /\.notif-list-container\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(notifSrc, /\.notif-row-main\s*\{[\s\S]*?min-height:\s*68px;/);
    assert.match(notifSrc, /\.notif-page-root\s*\{(?![\s\S]*?min-height:\s*100vh;)/);
    assert.match(notifSrc, /\.notif-chip-badge\s*\{[\s\S]*?white-space:\s*nowrap;/);
    assert.match(notifSrc, /\.notif-header-top-row\s*\{[\s\S]*?flex-wrap:\s*nowrap;/);
    assert.match(notifSrc, /\.notif-batch-bar\s*\{[\s\S]*?z-index:\s*25000;[\s\S]*?min-height:\s*54px;/);
});
