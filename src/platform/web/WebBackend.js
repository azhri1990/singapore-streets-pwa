/**
 * WebBackend.js - Web platform backend
 * Connects Fdx to browser/platform APIs
 *
 * This implements the "backends" layer in libfdx 4-layer pattern
 *
 * v4.166: dead input-forwarding layer removed. _initKeyboard/_initTouch/
 * _initGamepad forwarded every event to fdx.input().handleExternalInput —
 * a method that never existed on core/Input.js (typeof-guarded no-op),
 * and Input.getState() has zero consumers in src/. Real input lives in
 * ActionInput/DesktopControls/CharacterController/MobileGTAControls/
 * ControllerSupport (all direct window listeners). The gamepad
 * disconnect handler also called undefined _disconnectGamepad (latent
 * throw). Resize/beforeunload wiring below is live and kept.
 */

export class WebBackend {
    constructor(fdx, options = {}) {
        this._fdx = fdx;
        this._options = options;
        this._initPromise = null;
    }

    fdx() { return this._fdx; }
    setFdx(fdx) { this._fdx = fdx; }

    async init() {
        if (this._initPromise) return this._initPromise;
        this._initPromise = this._initAsync();
        await this._initPromise;
    }

    async _initAsync() {
        // WebGL renderer/camera are owned by SingaporeGame (SceneGraph is
        // scene-holder only since v4.170). Setup browser APIs:
        this._setupEventListeners();
        console.log('[WebBackend] initialized');
    }

    _setupEventListeners() {
        window.addEventListener('resize', () => {
            try { this._fdx?.scene?.()?.resize?.(); } catch (e) { /* ignore */ }
        });

        window.addEventListener('beforeunload', () => {
            try { this._fdx?.dispose?.(); } catch (e) { /* ignore */ }
        });
    }

    // Public API for Fdx
    getScene() { return this._fdx?.scene?.(); }
}
