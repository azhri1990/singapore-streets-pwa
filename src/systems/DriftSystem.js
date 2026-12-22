/**
 * DriftSystem - arcade drift scoring with a combo meter.
 *
 * A slide builds a combo while the post-grip lateral slip (reported by
 * stepVehicle) stays above the threshold; letting the car grip back up decays
 * the combo and banks it after a short grace period. Banked points feed a
 * running total and a best score that persist through SaveSystem.
 *
 * Pure helpers are exported so unit tests can pin the scoring headless.
 */

export const DRIFT_MIN_SPEED = 6; // m/s
export const DRIFT_MIN_SLIP = 1.2; // m/s lateral
export const DRIFT_TTL = 2.5; // seconds to keep an unbanked combo alive
export const DRIFT_DECAY = 0.9; // per second while not drifting

/** Points-per-second weight from the slide, 0 when not really drifting. */
export function driftIntensity(lateral, speed) {
    const lat = Math.abs(Number(lateral) || 0);
    const sp = Math.abs(Number(speed) || 0);
    if (sp < DRIFT_MIN_SPEED || lat < DRIFT_MIN_SLIP) return 0;
    return lat * Math.min(1, sp / 40);
}

/** Points earned this step for an intensity, scaled by the combo multiplier. */
export function driftPoints(intensity, dt, combo = 1) {
    const i = Math.max(0, Number(intensity) || 0);
    const d = Math.max(0, Number(dt) || 0);
    const c = Math.max(1, Number(combo) || 1);
    return i * d * 10 * c;
}

/** Combo multiplier: +0.5 per 500 banked-in-combo points, capped at 5x. */
export function comboMultiplier(points) {
    return Math.min(5, 1 + Math.floor(Math.max(0, Number(points) || 0) / 500) * 0.5);
}

export class DriftSystem {
    constructor(game) {
        this.game = game;
        this.combo = 0;
        this.ttl = 0;
        this.best = 0;
        this.total = 0;
        this.hud = null;
        this._fields = null;
    }

    update(dt, slip = {}) {
        const d = Math.max(0, Number(dt) || 0);
        const intensity = driftIntensity(slip.lateral, slip.speed);
        if (intensity > 0) {
            this.ttl = DRIFT_TTL;
            this.combo += driftPoints(intensity, d, comboMultiplier(this.combo));
        } else if (this.combo > 0) {
            this.ttl -= d;
            this.combo *= Math.pow(DRIFT_DECAY, d);
            if (this.ttl <= 0) this.bank();
        }
        this._renderHUD();
    }

    /** End the combo: add to the totals, keep the best, persist. */
    bank() {
        const earned = Math.round(this.combo);
        this.combo = 0;
        this.ttl = 0;
        if (earned <= 0) return 0;
        this.total += earned;
        const improved = earned > this.best;
        if (improved) this.best = earned;
        try { this.game?.showNotification?.('💨 DRIFT BANKED', `+${earned} drift points (best ${this.best})`); } catch (e) { /* ignore */ }
        // Saving on every drift can hitch on a phone: persist only a new best
        // (the autosave covers the rest of the progress).
        if (improved) { try { this.game?.saveSystem?.save?.(); } catch (e) { /* ignore */ } }
        return earned;
    }

    serialize() { return { best: this.best, total: this.total }; }

    restore(data) {
        if (!data || typeof data !== 'object') return false;
        this.best = Math.max(0, Number(data.best) || 0);
        this.total = Math.max(0, Number(data.total) || 0);
        return true;
    }

    _renderHUD() {
        if (typeof document === 'undefined') return;
        const live = this.combo >= 1;
        if (!live) {
            if (this.hud) { this.hud.remove(); this.hud = null; this._fields = null; }
            return;
        }
        if (!this.hud) {
            const el = document.createElement('div');
            el.id = 'drift-hud';
            el.style.cssText = 'position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:1001;padding:8px 14px;border:1px solid rgba(255,255,255,.16);border-radius:999px;background:rgba(6,12,20,.82);color:#eef4fb;font:700 14px Arial,Helvetica,sans-serif;pointer-events:none;font-variant-numeric:tabular-nums;';
            el.innerHTML = '<span data-field="pts"></span> <span data-field="mul" style="color:#f2c94c"></span>';
            document.body.appendChild(el);
            this.hud = el;
            this._fields = { pts: el.querySelector('[data-field="pts"]'), mul: el.querySelector('[data-field="mul"]') };
        }
        this._fields.pts.textContent = `💨 ${Math.round(this.combo)}`;
        this._fields.mul.textContent = `×${comboMultiplier(this.combo).toFixed(1)}`;
    }
}
