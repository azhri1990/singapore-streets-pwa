/**
 * main.js - Singapore Streets entry point (libfdx Launcher layer)
 * 
 * This is the launcher layer in the libfdx 4-layer pattern:
 * - Selects backend/provider stack
 * - Creates typed runtime root (Fdx)
 * - Initializes game
 * - Explicit ownership of all resources (no globals)
 */

import { SingaporeGame } from './game/SingaporeGame.js';
import { Fdx } from './core/Fdx.js';
import { WebBackend } from './platform/web/WebBackend.js';

// v4.171: core/Log.js gate removed — the index.html inline gate
// (sg-debug, evaluated once at boot) is the single console.log gate;
// the second gate used different keys and re-read storage per call.

let fdxInstance = null;
let gameInstance = null;
let backendInstance = null;

/**
 * Launcher function - assembles backend + runtime + game
 * Explicitly wires all layers together
 */
async function initGame() {
    console.log('[Launcher] Initializing Singapore Streets...');

    // Layer 3: Backend provider (fdx wired up after Fdx creation below)
    const backend = new WebBackend(null, { isMobile: true });

    // Layer 1: Typed runtime root
    const fdx = new Fdx({ backend });
    backend.setFdx(fdx);

    // Initialize backend
    await backend.init();
    await fdx.init();

    // v4.139: AgentCoordinator/MobileSupervisor removed — constructed
    // here with Fdx as "game", never started (no callers, no intervals),
    // and every game method they poll (getFPS/getBatteryLevel/…) does
    // not exist on Fdx or SingaporeGame. Both files deleted (851 lines).
    // Real performance adaptation lives in QualityManager/GraphicsUpgrade.

    // v4.172: yield one frame so the loading screen (menu video/poster +
    // progress bar from index.html) actually paints before the long
    // synchronous SingaporeGame constructor blocks the main thread.
    await new Promise((resolve) => requestAnimationFrame(resolve));

    // Layer 4: Launcher - create game with Fdx dependency injection
    const game = new SingaporeGame(fdx);
    window.__gameReady = true;
    clearTimeout(window.__bootWatchdog);

    // Store instances (explicitly owned, no globals)
    fdxInstance = fdx;
    gameInstance = game;
    backendInstance = backend;

    // Attach to Fdx for typed access
    fdx.registerService('game', game);
    // Phase 6 Gate 4: CDN-split builds (window.__SG_CDN__ injected by
    // build-apk.sh --cdn-split) prefetch Split B packs post-first-frame.
    // Default builds carry __SG_CDN__ = null / absent and never fetch.
    try {
        const cfg = (typeof window !== 'undefined') ? window.__SG_CDN__ : null;
        if (cfg && cfg.base) {
            const { prefetchCdnPacks } = await import('./improvements/GltfHeroVehicles.js');
            const schedule = (typeof requestIdleCallback !== 'undefined')
                ? (cb) => requestIdleCallback(cb, { timeout: 4000 })
                : (cb) => setTimeout(cb, 0);
            schedule(() => {
                prefetchCdnPacks(cfg.base, { cacheName: cfg.cacheName || 'sgstreets-cdn-fleet' })
                    .then((r) => console.log('[CDN] prefetch', JSON.stringify({ ok: r.ok, verified: r.verified, skipped: r.skipped, failed: r.failed.length })))
                    .catch((e) => console.warn('[CDN] prefetch error', e && e.message));
            });
        }
    } catch (e) { /* CDN prefetch must never break boot */ }

    console.log('[Launcher] Game initialization complete');
    return game;
}

// Age gate: bound here (not inline onclick) so it works under CSP and in
// WebView. Module scripts are deferred, so the DOM normally exists — but
// if evaluated before <body> parsed (or the bundle executes early), the
// button lookup returns null and NO listener attaches: the v2.39 bug
// reported on-device ("did not pass"). Bind defensively: retry on
// DOMContentLoaded, and delegate at document level as a backstop.
function dismissAgeGate() {
    const el = document.getElementById('loading');
    if (el) el.style.display = 'none';
    const errs = document.getElementById('boot-errors');
    if (errs && window.__gameReady) errs.style.display = 'none';
}
function bindAgeGate() {
    try {
        const btn = document.getElementById('confirm-18');
        if (btn && !btn._sgBound) {
            btn._sgBound = true;
            btn.addEventListener('pointerdown', dismissAgeGate);
            btn.addEventListener('click', dismissAgeGate);
        }
    } catch (e) { /* ignore */ }
}
bindAgeGate();
if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindAgeGate, { once: true });
}
// Delegated backstop: any tap landing on the button (or inside #age-gate
// while the gate is the topmost overlay) dismisses, even if direct
// binding above missed for any reason.
try {
    document.addEventListener('pointerdown', (e) => {
        const t = e.target;
        if (t && (t.id === 'confirm-18' || t.closest?.('#age-gate'))) dismissAgeGate();
    }, true);
} catch (e) { /* ignore */ }

// Initialize the game
initGame().then(() => dismissAgeGate()).catch((error) => {
    console.error('[Launcher] Game initialization failed:', error);
    if (typeof window !== 'undefined') {
        window.__bootErrors = window.__bootErrors || [];
        window.__bootErrors.push('Launcher init failed: ' + (error && error.message ? error.message : error));
        window.showBootErrors?.();
    }
});

// Export for testing/debugging
export { fdxInstance, gameInstance, backendInstance, Fdx };