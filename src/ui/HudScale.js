/**
 * HUD size setting - the "let players adjust text size" accessibility
 * guideline. Every HUD surface shares the `ss-panel` class (or is the mission
 * HUD / phone panel), so one zoom rule scales them all without touching the
 * hundreds of inline styles.
 *
 * Pure builders are exported so unit tests can pin the CSS headless.
 */

export const HUD_SCALES = ['normal', 'large', 'huge'];
export const HUD_SCALE_FACTORS = { normal: 1, large: 1.15, huge: 1.3 };

/** Next scale in the ring (unknown values restart at normal). */
export function nextHudScale(current) {
    const i = HUD_SCALES.indexOf(String(current));
    return HUD_SCALES[(i + 1) % HUD_SCALES.length];
}

/** CSS for a scale; the normal scale needs no rule at all. */
export function hudScaleCss(name) {
    const f = HUD_SCALE_FACTORS[name];
    if (!f || f === 1) return '';
    return `.ss-panel, #mission-hud, .sg-phone-panel { zoom: ${f}; }`;
}

/** Apply (and persist nothing - callers own storage) the scale to the DOM. */
export function applyHudScale(name, doc = typeof document !== 'undefined' ? document : null) {
    if (!doc) return false;
    let el = doc.getElementById('sg-hud-scale');
    if (!el) {
        el = doc.createElement('style');
        el.id = 'sg-hud-scale';
        doc.head.appendChild(el);
    }
    el.textContent = hudScaleCss(name);
    return true;
}
