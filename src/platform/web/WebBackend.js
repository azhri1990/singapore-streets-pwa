/**
 * WebBackend.js - Web platform backend
 * Connects Fdx to browser/platform APIs
 * 
 * This implements the "backends" layer in libfdx 4-layer pattern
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
        // Initialize WebGL context (handled by SceneGraph)
        // Setup browser APIs
        this._setupEventListeners();
        this._initKeyboard();
        this._initTouch();
        this._initGamepad();
        console.log('[WebBackend] initialized');
    }

    // Forward platform input to the Fdx input system when available; never throw.
    // (Called from keyboard/touch/gamepad listeners registered in _init*.)
    _notifyInput(type, data) {
        try {
            const input = this._fdx?.input?.();
            if (input && typeof input.handleExternalInput === 'function') {
                input.handleExternalInput(type, data);
            }
        } catch (e) { /* input forwarding is best-effort only */ }
    }

    _setupEventListeners() {
        window.addEventListener('resize', () => {
            try { this._fdx?.scene?.()?.resize?.(); } catch (e) { /* ignore */ }
        });

        window.addEventListener('beforeunload', () => {
            try { this._fdx?.dispose?.(); } catch (e) { /* ignore */ }
        });
    }

    _initKeyboard() {
        const keys = new Set();
        window.addEventListener('keydown', (e) => {
            keys.add(e.key.toLowerCase());
            this._notifyInput('key', { key: e.key, down: true });
        });
        window.addEventListener('keyup', (e) => {
            keys.delete(e.key.toLowerCase());
            this._notifyInput('key', { key: e.key, down: false });
        });
        // v4.158: focus loss — release held keys downstream too (keyup never arrives)
        window.addEventListener('blur', () => {
            for (const k of [...keys]) this._notifyInput('key', { key: k, down: false });
            keys.clear();
        });
    }

    _initTouch() {
        let touchActive = false;
        window.addEventListener('touchstart', (e) => {
            touchActive = true;
            if (e.touches[0]) {
                this._notifyInput('touch', {
                    x: e.touches[0].clientX,
                    y: e.touches[0].clientY,
                    down: true
                });
            }
        });
        window.addEventListener('touchmove', (e) => {
            if (touchActive) {
                this._notifyInput('touch', {
                    x: e.touches[0].clientX,
                    y: e.touches[0].clientY,
                    down: true
                });
            }
        });
        window.addEventListener('touchend', (e) => {
            touchActive = false;
            this._notifyInput('touch', {
                x: e.changedTouches[0]?.clientX || 0,
                y: e.changedTouches[0]?.clientY || 0,
                down: false
            });
        });
    }

    _initGamepad() {
        // Gamepad support
        const controllers = [];
        window.addEventListener('gamepadconnected', (e) => {
            const gp = e.gamepad;
            controllers.push(gp);
            this._connectGamepad(gp);
        });
        window.addEventListener('gamepaddisconnected', (e) => {
            const index = controllers.indexOf(e.gamepad);
            if (index > -1) {
                controllers.splice(index, 1);
                this._disconnectGamepad(controllers[index]);
            }
        });
    }

    _connectGamepad(gp) {
        const gamepad = gp;
        if (typeof gamepad.on !== 'function') return; // standard Gamepad API has no .on()
        try {
            gamepad.on('button', (buttonIndex, isPressed) => {
                const action = this._fdx?.input?.()?._keyMap?.get(`GP${buttonIndex}`);
                if (action) this._fdx.input()._inputState.keys.add(action);
            });
            gamepad.on('axis', (axis, value) => {
                // Handle axis input
            });
        } catch (e) { /* ignore non-standard gamepad objects */ }
    }

    // Public API for Fdx
    getInput() { return this._fdx?.input?.(); }
    getScene() { return this._fdx?.scene?.(); }
    getInputState() { return this._fdx?.input?.()?._inputState; }
}