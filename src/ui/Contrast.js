/**
 * High-contrast HUD setting - the accessibility guideline "offer a
 * high-contrast mode". Panels are dark translucent gradients with muted text;
 * this override forces solid black surfaces, white text and white borders on
 * every panel (they all share the `ss-panel` class).
 *
 * Pure builders are exported so unit tests can pin the CSS headless.
 */

export const CONTRAST_MODES = ['normal', 'high'];

/** Next mode in the ring (unknown values restart at normal). */
export function nextContrast(current) {
    return String(current) === 'high' ? 'normal' : 'high';
}

/** CSS for a contrast mode; normal needs no rule at all. */
export function contrastCss(mode) {
    if (String(mode) !== 'high') return '';
    return [
        '.ss-panel, #mission-hud, .sg-phone-panel { background: #000 !important; color: #fff !important; border-color: #fff !important; }',
        '.ss-panel button, .sg-phone-btn { background: #111 !important; color: #fff !important; border: 1px solid #fff !important; }',
    ].join('\n');
}

/** Apply the contrast mode to the DOM (callers own storage). */
export function applyContrast(mode, doc = typeof document !== 'undefined' ? document : null) {
    if (!doc) return false;
    let el = doc.getElementById('sg-contrast');
    if (!el) {
        el = doc.createElement('style');
        el.id = 'sg-contrast';
        doc.head.appendChild(el);
    }
    el.textContent = contrastCss(mode);
    return true;
}
