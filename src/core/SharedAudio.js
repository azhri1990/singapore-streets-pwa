/**
 * SharedAudio.js — one lazily-created AudioContext for one-shot UI/phone
 * tones (v4.74). Previously each call site (speaker test, test tone,
 * ringtone, notification sound) created a fresh AudioContext and never
 * closed it; browsers cap concurrent contexts, so sounds silently died
 * after enough notifications. The long-lived engine/music context in
 * AudioManager is separate and untouched.
 */

let _ctx = null;

export function getSharedAudioContext() {
    try {
        if (typeof window === 'undefined') return null;
        if (!_ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            _ctx = new AC();
        }
        if (_ctx.state === 'suspended') _ctx.resume().catch(() => { /* ignore */ });
        return _ctx;
    } catch (e) {
        return null;
    }
}
