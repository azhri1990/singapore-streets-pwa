/**
 * WakeLockSystem - keeps the screen on while you play.
 *
 * Mined from StarKnightt/island (three.js open world that holds a screen wake
 * lock). The Screen Wake Lock API is dropped whenever the page hides, so the
 * sentinel is re-requested on visibilitychange instead of being held once.
 * Everything is guarded: unsupported WebViews (and Node tests) are a no-op.
 */

export function wakeLockSupported(nav = globalThis.navigator) {
    return !!nav?.wakeLock?.request;
}

export class WakeLockSystem {
    constructor(game, nav = globalThis.navigator) {
        this.game = game;
        this.nav = nav;
        this.sentinel = null;
        this.enabled = true;
        this._boundVis = () => this._onVisibility();
        this._boundRetry = () => this.request();
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', this._boundVis);
            // Some WebViews only grant the lock after a user gesture.
            document.addEventListener('pointerdown', this._boundRetry, { once: true, passive: true });
        }
    }

    async request() {
        if (!this.enabled || this.sentinel || !wakeLockSupported(this.nav)) return false;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
        try {
            this.sentinel = await this.nav.wakeLock.request('screen');
            this.sentinel?.addEventListener?.('release', () => { this.sentinel = null; });
            return true;
        } catch (e) {
            this.sentinel = null;
            return false;
        }
    }

    async release() {
        try { await this.sentinel?.release?.(); } catch (e) { /* ignore */ }
        this.sentinel = null;
    }

    _onVisibility() {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') this.request();
        else this.sentinel = null;
    }

    destroy() {
        if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this._boundVis);
            document.removeEventListener('pointerdown', this._boundRetry);
        }
        this.release();
    }
}
