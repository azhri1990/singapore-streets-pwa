/**
 * Colorblind-safe marker palette.
 *
 * World markers (missions, side jobs, stunt pads, export yard) are color-coded
 * with hues that deuteranopes and protanopes cannot tell apart. With the
 * setting on, each marker color snaps to its nearest Okabe-Ito hue, the
 * standard colorblind-safe qualitative palette.
 *
 * Pure helpers are exported so unit tests can pin the mapping headless.
 */

// Okabe-Ito palette (distinct for all common types of color blindness).
export const CB_SAFE_COLORS = [0x0072b2, 0xe69f00, 0x009e73, 0xcc79a7, 0xd55e00, 0x56b4e9, 0xf0e442];

/** True when the stored setting is on (default off). */
export function colorblindEnabled(storage = globalThis.localStorage) {
    try { return storage?.getItem('sg-colorblind') === '1'; } catch (e) { return false; }
}

/** Hue in degrees (0..360) of a 0xRRGGBB color. */
export function hueOf(hex) {
    const c = Number(hex) || 0;
    const r = ((c >> 16) & 255) / 255;
    const g = ((c >> 8) & 255) / 255;
    const b = (c & 255) / 255;
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d === 0) return 0;
    let h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return ((h * 60) + 360) % 360;
}

/** Nearest safe color hue distance (wraps around 0/360). */
export function hueDistance(a, b) {
    const d = Math.abs((Number(a) || 0) - (Number(b) || 0));
    return Math.min(d, 360 - d);
}

/** Map a marker color: unchanged when off, snapped to Okabe-Ito when on. */
export function markerColor(base, colorblind = false) {
    const c = Number(base);
    if (!colorblind || !Number.isFinite(c)) return base;
    const h = hueOf(c);
    let best = CB_SAFE_COLORS[0];
    let bestD = Infinity;
    for (const safe of CB_SAFE_COLORS) {
        const d = hueDistance(h, hueOf(safe));
        if (d < bestD) { bestD = d; best = safe; }
    }
    return best;
}
