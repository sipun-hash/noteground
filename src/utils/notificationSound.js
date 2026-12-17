const SOUND_PREF_KEY = 'noteground_notif_sound';
const DEFAULT_COOLDOWN_MS = 1200;

let sharedAudioCtx = null;
let lastPlayedAt = 0;

export function isNotificationSoundEnabled(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage) return true;
    try {
        return storage.getItem(SOUND_PREF_KEY) !== 'off';
    } catch {
        return true;
    }
}

export function setNotificationSoundEnabled(enabled, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage) return;
    try {
        storage.setItem(SOUND_PREF_KEY, enabled ? 'on' : 'off');
    } catch {
        // Ignore storage quota / private mode errors
    }
}

function getAudioContext(win = typeof window !== 'undefined' ? window : null) {
    if (!win) return null;
    const AudioCtx = win.AudioContext || win.webkitAudioContext;
    if (typeof AudioCtx !== 'function') return null;
    if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended' && typeof sharedAudioCtx.resume === 'function') {
        sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
}

/**
 * Unlocks the Web Audio context on the first user interaction so incoming
 * real-time notification chimes can play reliably across mobile and desktop.
 */
export function attachAudioUnlockListener(win = typeof window !== 'undefined' ? window : null, doc = typeof document !== 'undefined' ? document : null) {
    if (!win || !doc) return () => {};
    const unlock = () => {
        try {
            const ctx = getAudioContext(win);
            if (ctx && ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
            }
        } catch {
            // Ignore autoplay guard errors
        }
    };
    const events = ['pointerdown', 'keydown', 'touchstart'];
    for (const ev of events) {
        doc.addEventListener(ev, unlock, { passive: true, once: true });
    }
    return () => {
        for (const ev of events) {
            doc.removeEventListener(ev, unlock);
        }
    };
}

/**
 * Plays a gentle, calm two-note warm sine chime using Web Audio API.
 * Uses soft attack and exponential decay at low gain for an unobtrusive tone.
 */
export function playCalmNotificationSound(variant = 'notification', options = {}) {
    const {
        force = false,
        nowMs = Date.now(),
        win = typeof window !== 'undefined' ? window : null,
        storage = typeof localStorage !== 'undefined' ? localStorage : null
    } = options;

    if (!force && !isNotificationSoundEnabled(storage)) return false;
    if (!force && nowMs - lastPlayedAt < DEFAULT_COOLDOWN_MS) return false;

    let ctx;
    try {
        ctx = getAudioContext(win);
    } catch {
        return false;
    }
    if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
        return false;
    }

    try {
        if (ctx.state === 'suspended' && !force) {
            return false;
        }
        lastPlayedAt = nowMs;

        const t0 = ctx.currentTime || 0;
        // Soft warm major-third / fifth intervals: F5->A5 for alerts, C5->G5 for chat
        const notes = variant === 'chat'
            ? [
                { freq: 523.25, delay: 0, gain: 0.055, decay: 0.36 },
                { freq: 783.99, delay: 0.11, gain: 0.045, decay: 0.48 }
            ]
            : [
                { freq: 698.46, delay: 0, gain: 0.06, decay: 0.38 },
                { freq: 880.0, delay: 0.13, gain: 0.05, decay: 0.55 }
            ];

        for (const n of notes) {
            const osc = ctx.createOscillator();
            const gainNode = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(n.freq, t0 + n.delay);

            const start = t0 + n.delay;
            gainNode.gain.setValueAtTime(0.0001, start);
            gainNode.gain.linearRampToValueAtTime(n.gain, start + 0.022);
            gainNode.gain.exponentialRampToValueAtTime(0.0001, start + n.decay);

            osc.connect(gainNode);
            gainNode.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + n.decay + 0.03);
        }
        return true;
    } catch {
        return false;
    }
}

export function warmAudioContext(win = typeof window !== 'undefined' ? window : null) {
    try {
        return getAudioContext(win);
    } catch {
        return null;
    }
}

/**
 * Plays a crisp, zero-latency mechanical camera shutter click (opening + closing leaf tick).
 */
export function playCameraShutterSound(options = {}) {
    const {
        force = false,
        win = typeof window !== 'undefined' ? window : null,
        storage = typeof localStorage !== 'undefined' ? localStorage : null
    } = options;

    if (!force && !isNotificationSoundEnabled(storage)) return false;

    let ctx;
    try {
        ctx = getAudioContext(win);
    } catch {
        return false;
    }
    if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
        return false;
    }

    try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            ctx.resume().catch(() => {});
        }
        const t0 = ctx.currentTime || 0;

        // Stage 1 & Stage 2 mechanical click transients (opening leaf -> closing tick)
        const clicks = [
            { freqStart: 1650, freqEnd: 310, delay: 0, gain: 0.14, dur: 0.024 },
            { freqStart: 1080, freqEnd: 220, delay: 0.026, gain: 0.095, dur: 0.022 }
        ];
        for (const c of clicks) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(c.freqStart, t0 + c.delay);
            if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
                osc.frequency.exponentialRampToValueAtTime(c.freqEnd, t0 + c.delay + c.dur);
            }
            g.gain.setValueAtTime(0.0001, t0 + c.delay);
            g.gain.linearRampToValueAtTime(c.gain, t0 + c.delay + 0.002);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + c.delay + c.dur);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(t0 + c.delay);
            osc.stop(t0 + c.delay + c.dur + 0.008);
        }

        // Crisp high-pass mechanical air snap when buffer nodes are supported
        if (typeof ctx.createBuffer === 'function' && typeof ctx.createBufferSource === 'function' && ctx.sampleRate) {
            const len = Math.max(64, Math.floor(ctx.sampleRate * 0.032));
            const noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
            const ch = noiseBuf.getChannelData(0);
            for (let i = 0; i < len; i++) {
                ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
            }
            const noiseSrc = ctx.createBufferSource();
            noiseSrc.buffer = noiseBuf;
            const noiseGain = ctx.createGain();
            noiseGain.gain.setValueAtTime(0.085, t0);
            noiseGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.03);
            if (typeof ctx.createBiquadFilter === 'function') {
                const hp = ctx.createBiquadFilter();
                hp.type = 'bandpass';
                hp.frequency.setValueAtTime(2800, t0);
                hp.Q.setValueAtTime(0.9, t0);
                noiseSrc.connect(hp);
                hp.connect(noiseGain);
            } else {
                noiseSrc.connect(noiseGain);
            }
            noiseGain.connect(ctx.destination);
            noiseSrc.start(t0);
        }

        return true;
    } catch {
        return false;
    }
}
