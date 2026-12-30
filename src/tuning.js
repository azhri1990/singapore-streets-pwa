/**
 * Settings sanitizers (persisted-blob hardening).
 * v4.142: the TUNING balance table (110 lines) was removed — it was
 * assigned to game.tuning/window.tuning but read nowhere in src/.
 */


// v4.22: pure settings sanitizer (gta7 options.sanitize pattern) — persisted
// graphics blobs are untrusted (old builds wrote fpsCap up to 120); clamp
// every field to the SA-mobile-supported ranges, fall back per-field.
export function sanitizeGraphics(raw) {
    const o = (raw && typeof raw === 'object') ? raw : {};
    const num = (v, fb) => (typeof v === 'number' && Number.isFinite(v)) ? v : fb;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    return {
        quality: ['low', 'mid', 'medium', 'high', 'ultra'].includes(o.quality) ? o.quality : 'high',
        renderScale: clamp(num(o.renderScale, 1.0), 0.5, 1.5),
        shadows: o.shadows !== false,
        particles: o.particles !== false,
        fpsCap: clamp(Math.round(num(o.fpsCap, 30)), 30, 60),
        vsync: o.vsync !== false,
        brightness: clamp(num(o.brightness, 1.0), 0.5, 1.5), // v4.347 exposure slider (QM brightness)
        fov: clamp(Math.round(num(o.fov, 75)), 60, 100), // v4.347 camera field of view
    };
}

// v4.458: Spotify foreground ducking — game music drops to 25% while
// Spotify playback is active and returns to the user's base volume after.
export const SPOTIFY_DUCK_RATIO = 0.25;

export function duckedMusicVolume(base, ducked) {
    const b = Number.isFinite(base) ? Math.min(1, Math.max(0, base)) : 0.7;
    return ducked ? b * SPOTIFY_DUCK_RATIO : b;
}

// v4.23: same pure-sanitize pattern for persisted sound settings
// (all volumes clamped 0..1, per-field fallback — gta7 options.sanitize).
export function sanitizeSound(raw) {
    const o = (raw && typeof raw === 'object') ? raw : {};
    const vol = (v, fb) => {
        const n = (typeof v === 'number' && Number.isFinite(v)) ? v : fb;
        return Math.max(0, Math.min(1, n));
    };
    return {
        master: vol(o.master, 0.8),
        music: vol(o.music, 0.7),
        sfx: vol(o.sfx, 0.8),
        voice: vol(o.voice, 0.9),
        speakerTest: o.speakerTest === true,
        // v4.458: Spotify Web Playback SDK opt-in (settings-gated, off by
        // default). Requires Spotify app + Premium account on device.
        spotify: o.spotify === true,
    };
}