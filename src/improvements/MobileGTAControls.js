import * as THREE from 'three';

// Reused hot-path temporaries (zero allocation per frame)
const _mgFwd = new THREE.Vector3();
const _mgRight = new THREE.Vector3();
const _mgMoveDir = new THREE.Vector3();
const _mgEuler = new THREE.Euler();
/**
 * Mobile GTA-Style Controls for Singapore Streets
 * Touch-based controls optimized for mobile gameplay
 * Enhanced with FrostFrontend-style settings and Skull-Kid persistent joystick
 */

export class MobileGTAControls {
    constructor(game) {
        this.game = game;
        this.isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
        this._settings = this.loadSettings();
        this._editingPosition = false;

        if (this.isMobile) {
            this.setupMobileControls();
        }
        // v4.350: clear held touch state on hide (missed pointercancel must
        // not leave joystick/throttle stuck on resume).
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) { this.joystickActive = false; this._sprintHeld = false; this._driveByHeld = false; this._attackHeld = false; }
            });
        }
    }

    loadSettings() {
        // v4.350 (DESIGN audit): merge defaults UNDER stored JSON - fresh
        // installs previously had no autoAim key, so the combat gate
        // (=== true) silently disabled auto-aim out of the box.
        const defaults = { autoAim: true, joystickSize: 120, joystickOpacity: 0.5, buttonScale: 1.0, mirrorMode: false };
        try {
            return { ...defaults, ...JSON.parse(localStorage.getItem('sg-touch') || '{}') };
        } catch {
            return { ...defaults };
        }
    }

    saveSettings() {
        try { localStorage.setItem('sg-touch', JSON.stringify(this._settings)); } catch (e) { /* ignore */ } // v4.89
    }

    updateSettings(settings) {
        Object.assign(this._settings, settings);
        this.saveSettings();
        this.applySettings();
    }

    // Definitive-style aiming/camera schemes: 'modern' = auto-follow camera
    // behind movement; 'classic' = manual camera only.
    setControlScheme(scheme) {
        this._settings.controlScheme = scheme === 'classic' ? 'classic' : 'modern';
        this.saveSettings();
        try { this.game.showNotification?.('🎮 CONTROLS', scheme === 'classic' ? 'Classic scheme' : 'Modern scheme (auto camera)'); } catch (e) { /* ignore */ }
    }

    applySettings() {
        if (this.joystick) {
            const size = this._settings.joystickSize || 120;
            const opacity = this._settings.joystickOpacity ?? 0.5;
            const pos = this._settings.joystickPos || { x: 30, y: 30 };
            const mirror = this._settings.mirrorMode || false;

            this.joystick.style.width = `${size}px`;
            this.joystick.style.height = `${size}px`;
            this.joystick.style.background = `rgba(0, 0, 0, ${opacity})`;
            // v4.350: preserve safe-area insets (was clobbered to plain px,
            // losing notch/home-indicator clearance from createJoystick).
            this.joystick.style.left = `calc(${pos.x}px + env(safe-area-inset-left, 0px))`;
            this.joystick.style.bottom = `calc(${pos.y}px + env(safe-area-inset-bottom, 0px))`;

            if (mirror) {
                this.joystick.style.left = 'auto';
                this.joystick.style.right = `calc(${pos.x}px + env(safe-area-inset-right, 0px))`;
            }
        }

        if (this.actionButtons) {
            const scale = this._settings.buttonScale || 1.0;
            const opacity = this._settings.buttonOpacity ?? 0.7;
            // actionButtons is a container <div> of buttons (see createActionButtons),
            // not an array — iterate its child buttons.
            this.actionButtons.querySelectorAll('button').forEach(btn => {
                btn.style.width = `${60 * scale}px`;
                btn.style.height = `${60 * scale}px`;
                btn.style.background = `rgba(0, 0, 0, ${opacity})`;
            });
        }

        if (this.drivingPad) {
            const scale = this._settings.buttonScale || 1.0;
            const opacity = this._settings.buttonOpacity ?? 0.7;
            this.drivingPad.querySelectorAll('button').forEach(btn => {
                btn.style.width = `${58 * scale}px`;
                btn.style.height = `${58 * scale}px`;
                btn.style.background = `rgba(0, 0, 0, ${opacity})`;
            });
        }
    }

    setMirrorMode(mirror) {
        this._settings.mirrorMode = mirror;
        this.saveSettings();
        this.applySettings();
        if (this.actionButtons) {
            if (mirror) {
                this.actionButtons.style.left = '30px';
                this.actionButtons.style.right = 'auto';
            } else {
                this.actionButtons.style.left = 'auto';
                this.actionButtons.style.right = '30px';
            }
        }
    }

    enablePositionEdit(enabled) {
        this._editingPosition = enabled;
        if (enabled) {
            this.joystick.style.borderColor = '#ff5a52';
            this.joystick.style.borderWidth = '3px';
            this.setupDrag(this.joystick, 'joystick');
            if (this.actionButtons) {
                this.actionButtons.style.border = '2px dashed #ff5a52';
            }
        } else {
            this.joystick.style.borderColor = 'rgba(255, 255, 255, 0.35)';
            this.joystick.style.borderWidth = '2px';
        }
    }

    disablePositionEdit(save) {
        this._editingPosition = false;
        this.joystick.style.borderColor = 'rgba(255, 255, 255, 0.35)';
        this.joystick.style.borderWidth = '2px';
        if (save) {
            const pos = {
                x: parseInt(this.joystick.style.left) || 30,
                y: parseInt(this.joystick.style.bottom) || 30
            };
            this._settings.joystickPos = pos;
            this.saveSettings();
            return { joystick: pos, layout: this._settings };
        }
        return null;
    }

    setupDrag(element, id) {
        // v4.153: Pointer Events + capture (replaces touch/mouse pairs and
        // document-level mousemove — capture retargets move/up here).
        let startX, startY, initialLeft, initialBottom;
        let dragPointerId = null;
        const handleStart = (e) => {
            if (dragPointerId !== null) return;
            e.preventDefault();
            dragPointerId = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            initialLeft = parseInt(element.style.left) || 30;
            initialBottom = parseInt(element.style.bottom) || 30;
            try { element.setPointerCapture(e.pointerId); } catch (err) { /* implicit capture covers touch */ }
        };
        const handleMove = (e) => {
            if (!this._editingPosition || e.pointerId !== dragPointerId) return;
            e.preventDefault();
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            element.style.left = `${initialLeft + dx}px`;
            element.style.bottom = `${initialBottom - dy}px`;
        };
        const handleEnd = (e) => {
            if (e.pointerId !== dragPointerId) return;
            dragPointerId = null;
            startX = startY = initialLeft = initialBottom = 0;
        };
        element.addEventListener('pointerdown', handleStart);
        element.addEventListener('pointermove', handleMove);
        element.addEventListener('pointerup', handleEnd);
        element.addEventListener('pointercancel', handleEnd);
    }

    setupMobileControls() {
        this.createJoystick();
        this.createDrivingControls();
        this.createActionButtons();
        this.createWeaponWheel();
        this.createCameraControl();
        this.createSettingsButton();
        this.setupTouchEvents();
        this.applySettings();
    }

    createJoystick() {
        this.joystick = document.createElement('div');
        this.joystick.id = 'mobile-joystick';
        this.joystick.style.cssText = `
            position: fixed;
            bottom: calc(30px + env(safe-area-inset-bottom));
            left: calc(30px + env(safe-area-inset-left));
            width: 120px;
            height: 120px;
            background: linear-gradient(180deg, rgba(52,66,88,.72), rgba(10,14,22,.72));box-shadow: inset 0 1px 0 rgba(255,255,255,.18), 0 6px 18px rgba(0,0,0,.35);
            border: 1px solid rgba(255, 255, 255, 0.28);
            border-radius: 50%;
            z-index: 1000;
            touch-action: none;
        `;

        this.joystickKnob = document.createElement('div');
        this.joystickKnob.style.cssText = `
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 50px;
            height: 50px;
            background: rgba(238, 244, 251, 0.85);
            box-shadow: inset 0 1px 0 rgba(255,255,255,.5), 0 2px 8px rgba(0,0,0,.35);
            border-radius: 50%;
            transition: all 0.1s;
        `;
        this.joystick.appendChild(this.joystickKnob);
        document.body.appendChild(this.joystick);

        this.joystickActive = false;
        this.joystickInput = { x: 0, y: 0 };
    }

    createDrivingControls() {
        this.drivingButtons = {};
        const pad = document.createElement('div');
        pad.id = 'mobile-driving-controls';
        // GTA SA mobile driving layout: steering bottom-left, pedals bottom-right.
        pad.style.cssText = 'position:fixed;left:0;right:0;bottom:calc(18px + env(safe-area-inset-bottom));z-index:1002;display:none;pointer-events:none;touch-action:none;height:110px;';
        const addButton = (label, action, css) => {
            const button = document.createElement('button');
            button.textContent = label;
            button.style.cssText = 'position:absolute;pointer-events:auto;border:1px solid rgba(255,255,255,.28);border-radius:50%;background:linear-gradient(180deg,rgba(52,66,88,.88),rgba(10,14,22,.88));box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 4px 12px rgba(0,0,0,.35);color:#fff;font-size:20px;touch-action:none;' + css;
            const set = (active) => { this.drivingButtons[action] = active; button.style.background = active ? 'rgba(143,208,255,.45)' : 'rgba(8,14,24,.72)'; };
            // v4.151: Pointer Events replace touch+mouse pairs — capture
            // also fixes mouse drag-off leaving the button stuck held.
            button.addEventListener('pointerdown', (event) => {
                event.preventDefault();
                set(true);
                try { button.setPointerCapture(event.pointerId); } catch (err) { /* implicit capture covers touch */ }
            });
            const releaseBtn = () => set(false);
            button.addEventListener('pointerup', releaseBtn);
            button.addEventListener('pointercancel', releaseBtn);
            pad.appendChild(button);
        };
        addButton('◀', 'left', 'left:26px;bottom:8px;width:68px;height:68px;');
        addButton('▶', 'right', 'left:106px;bottom:8px;width:68px;height:68px;');
        addButton('▼', 'brake', 'right:116px;bottom:8px;width:72px;height:72px;');
        addButton('▲', 'throttle', 'right:26px;bottom:18px;width:80px;height:80px;font-size:24px;');
        addButton('⏹', 'handbrake', 'right:120px;bottom:92px;width:52px;height:52px;font-size:16px;');
        // Steering-mode cycle button (SA mobile tri-mode: buttons / stick / tilt)
        const tiltBtn = document.createElement('button');
        tiltBtn.textContent = this._settings?.driveMode === 'tilt' ? '📐' : this._settings?.driveMode === 'stick' ? '🕹️' : '🔘'; // v4.192
        tiltBtn.title = 'Tilt steering';
        tiltBtn.style.cssText = 'position:absolute;left:186px;bottom:8px;width:52px;height:52px;pointer-events:auto;border:1px solid rgba(255,255,255,.28);border-radius:50%;background:linear-gradient(180deg,rgba(52,66,88,.88),rgba(10,14,22,.88));box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 4px 12px rgba(0,0,0,.35);color:#fff;font-size:18px;touch-action:none;';
        tiltBtn.addEventListener('pointerdown', (event) => { event.preventDefault(); this._toggleTilt(); }); // v4.152 Pointer Events
        pad.appendChild(tiltBtn);
        this._tiltBtn = tiltBtn; // v4.192: mode-cycle label sync
        const hornBtn = document.createElement('button');
        hornBtn.textContent = '📯';
        hornBtn.title = 'Horn';
        hornBtn.style.cssText = 'position:absolute;left:186px;bottom:72px;width:52px;height:52px;pointer-events:auto;border:1px solid rgba(255,255,255,.28);border-radius:50%;background:linear-gradient(180deg,rgba(52,66,88,.88),rgba(10,14,22,.88));box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 4px 12px rgba(0,0,0,.35);color:#fff;font-size:18px;touch-action:none;';
        hornBtn.addEventListener('pointerdown', (event) => { // v4.152 Pointer Events
            event.preventDefault();
            try {
                const v = this.game.player?.currentVehicle;
                if (v) this.game.audioManager?.playHorn?.([v.position.x, v.position.y, v.position.z]);
            } catch (e) { /* ignore */ }
        }, { passive: false });
        pad.appendChild(hornBtn);
        // v4.212 SA-Mobile drive-by fire button (hold to fire; weapon cooldown gates rate)
        const fireBtn = document.createElement('button');
        fireBtn.textContent = '🔫';
        fireBtn.title = 'Drive-by fire (hold)';
        fireBtn.style.cssText = 'position:absolute;left:186px;bottom:132px;width:52px;height:52px;pointer-events:auto;border:1px solid rgba(255,255,255,.28);border-radius:50%;background:linear-gradient(180deg,rgba(52,66,88,.92),rgba(10,14,22,.92));color:#fff;font-size:22px;touch-action:none;';
        fireBtn.addEventListener('pointerdown', (event) => { event.preventDefault(); this._driveByHeld = true; try { fireBtn.setPointerCapture(event.pointerId); } catch (err) { /* implicit capture covers touch */ } try { this.game.combatSystem?.attack?.(); } catch (e) { /* ignore */ } });
        const fireRel = () => { this._driveByHeld = false; };
        fireBtn.addEventListener('pointerup', fireRel);
        fireBtn.addEventListener('pointercancel', fireRel);
        pad.appendChild(fireBtn);
        // v4.370 lowrider hydraulics (only shown while driving a lowrider)
        const hydroBtn = document.createElement('button');
        hydroBtn.textContent = '🔩';
        hydroBtn.title = 'Hydraulics';
        hydroBtn.style.cssText = 'position:absolute;left:186px;bottom:192px;width:52px;height:52px;pointer-events:auto;border:1px solid rgba(255,255,255,.28);border-radius:50%;background:linear-gradient(180deg,rgba(52,66,88,.92),rgba(10,14,22,.92));color:#fff;font-size:20px;touch-action:none;display:none;';
        hydroBtn.addEventListener('pointerdown', (event) => { event.preventDefault(); try { this.game.gtaExpansion?.triggerHydraulics?.(); } catch (e) { /* ignore */ } });
        pad.appendChild(hydroBtn);
        this._hydroBtn = hydroBtn;
        document.body.appendChild(pad);
        this.drivingPad = pad;
    }

    // SA-mobile tri-mode driving: buttons (default) / analog stick / device tilt.
    // v4.192: stick mode added (was buttons/tilt only); button cycles all three.
    // v4.198: SA-Mobile steering-mode selector — Settings Touch tab calls
    // setDriveMode(mode); pad button cycles when mode is omitted.
    setDriveMode(mode) {
        if (mode === undefined || mode === null) {
            const cur = this._settings?.driveMode;
            mode = cur === 'buttons' ? 'stick' : cur === 'stick' ? 'tilt' : 'buttons';
        }
        if (mode !== 'stick' && mode !== 'tilt') mode = 'buttons';
        this._settings.driveMode = mode;
        this.saveSettings();
        try { if (this._tiltBtn) this._tiltBtn.textContent = mode === 'tilt' ? '📐' : mode === 'stick' ? '🕹️' : '🔘'; } catch (e) { /* ignore */ }
        try { this.game.showNotification?.('📐 STEERING', mode === 'tilt' ? 'Tilt steering ON — tilt your phone to steer' : mode === 'stick' ? 'Stick steering ON — drag the left stick' : 'Button steering ON'); } catch (e) { /* ignore */ }
        if (mode === 'stick') return; // joystick already on-screen; update() feeds analog steer
        if (mode === 'buttons') {
            if (this.drivingButtons) { this.drivingButtons.left = false; this.drivingButtons.right = false; }
            return;
        }
        const enable = () => this._bindTilt();
        try {
            if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
                DeviceOrientationEvent.requestPermission().then((res) => { if (res === 'granted') enable(); }).catch(() => {});
            } else enable();
        } catch (e) { enable(); }
    }

    _toggleTilt() { this.setDriveMode(); } // v4.198: pad button cycles buttons -> stick -> tilt

    _bindTilt() {
        if (this._tiltBound) return;
        this._tiltBound = true;
        window.addEventListener('deviceorientation', (e) => {
            if (this._settings.driveMode !== 'tilt') return;
            if (!this.game.player?.isInVehicle || !this.drivingButtons) return;
            const gamma = e.gamma || 0;
            this.drivingButtons.right = gamma > 12;
            this.drivingButtons.left = gamma < -12;
        });
    }

    createCameraControl() {
        this.cameraArea = document.createElement('div');
        this.cameraArea.id = 'mobile-camera';
        this.cameraArea.style.cssText = `
            position: fixed;
            top: 0;
            right: 0;
            width: 50%;
            height: 70%;
            z-index: 999;
            touch-action: none;
        `;
        document.body.appendChild(this.cameraArea);

        // v4.149: Pointer Events (MDN unified model) — one path for touch/
        // pen/mouse instead of touch-only; explicit capture keeps drags
        // alive outside the element; pointercancel replaces touchcancel.
        let lastPt = null;
        let camPointerId = null;
        this.cameraArea.addEventListener('pointerdown', (e) => {
            if (camPointerId !== null) return;
            camPointerId = e.pointerId;
            lastPt = { clientX: e.clientX, clientY: e.clientY };
            try { this.cameraArea.setPointerCapture(e.pointerId); } catch (err) { /* implicit capture covers touch */ }
        });

        this.cameraArea.addEventListener('pointermove', (e) => {
            if (!lastPt || e.pointerId !== camPointerId) return;
            const deltaX = e.clientX - lastPt.clientX;
            const deltaY = e.clientY - lastPt.clientY;

            if (this.game.player) {
                this._lastCamTouchAt = performance.now();
                // v4.192: camera sensitivity setting (SA Mobile/Definitive expose it; was hardcoded 0.005)
                const camSens = Math.max(0.3, Math.min(3, this._settings?.cameraSensitivity ?? 1));
                this.game.player.rotation.y -= deltaX * 0.005 * camSens;
                this.game.player.rotation.x -= deltaY * 0.005 * camSens * (this._settings?.invertCamY ? -1 : 1); // v4.198 SA-Mobile invert camera Y
                this.game.player.rotation.x = Math.max(-Math.PI/3, Math.min(Math.PI/3, this.game.player.rotation.x));
            }

            lastPt = { clientX: e.clientX, clientY: e.clientY };
        });

        const camEnd = (e) => {
            if (e.pointerId === camPointerId) { camPointerId = null; lastPt = null; }
        };
        this.cameraArea.addEventListener('pointerup', camEnd);
        this.cameraArea.addEventListener('pointercancel', camEnd);
    }

    createActionButtons() {
        this.actionButtons = document.createElement('div');
        this.actionButtons.id = 'mobile-action-buttons';
        this.actionButtons.style.cssText = `
            position: fixed;
            bottom: calc(30px + env(safe-area-inset-bottom));
            right: calc(30px + env(safe-area-inset-right));
            display: flex;
            flex-direction: column;
            gap: 10px;
            z-index: 1000;
        `;

        const jumpBtn = this.createButton('⬆️', 'jump', () => {
            if (this.game.player && this.game.player.onGround) {
                this.game.player.jump();
            }
        });
        // v4.369: hold jump for jetpack thrust (tap still jumps on foot).
        jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.game.player) this.game.player.jumpHeld = true; });
        const endJumpHold = () => { if (this.game.player) this.game.player.jumpHeld = false; };
        jumpBtn.addEventListener('pointerup', endJumpHold);
        jumpBtn.addEventListener('pointercancel', endJumpHold);
        jumpBtn.addEventListener('pointerleave', endJumpHold);

        const enterBtn = this.createButton('✋', 'interact', () => {
            this.game.interactionSystem?.interact();
        });

        // v4.356: hold-to-fire (was tap-per-shot; rifle cooldown 150ms made
        // thumbs tap every round). Immediate first shot on pointerdown,
        // then update() repeats while held (CombatSystem cooldown gates).
        const attackBtn = this.createButton('⚔️', 'attack', null, true);
        attackBtn.setAttribute('aria-label', 'Attack (hold to fire)');
        attackBtn.addEventListener('pointerdown', (e) => { // v4.151 Pointer Events
            e.preventDefault();
            this._attackHeld = true;
            attackBtn.style.background = 'rgba(255, 90, 82, 0.75)';
            try { attackBtn.setPointerCapture(e.pointerId); } catch (err) { /* implicit capture covers touch */ }
            try { this.game.combatSystem?.attack?.(); } catch (err) { /* ignore */ }
        });
        const attackRelease = () => {
            this._attackHeld = false;
            attackBtn.style.background = 'rgba(8, 14, 24, 0.7)';
        };
        attackBtn.addEventListener('pointerup', attackRelease);
        attackBtn.addEventListener('pointercancel', attackRelease);
        // v4.356: AIM toggle (was right-mouse only; crosshair unreachable on touch)
        const aimBtn = this.createButton('🎯', 'aim', null, true);
        aimBtn.setAttribute('aria-label', 'Aim (toggle)');
        aimBtn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            try { this.game.combatSystem?.toggleAim?.(); } catch (err) { /* ignore */ }
            const aiming = !!this.game.combatSystem?.isAiming;
            aimBtn.style.background = aiming ? 'rgba(255, 170, 60, 0.85)' : 'rgba(8, 14, 24, 0.7)';
        });

        const sprintBtn = this.createButton('🏃', 'sprint', null, true);
        sprintBtn.addEventListener('pointerdown', (e) => { // v4.151 Pointer Events
            this._sprintHeld = true;
            sprintBtn.style.background = 'rgba(255, 90, 82, 0.75)';
            try { sprintBtn.setPointerCapture(e.pointerId); } catch (err) { /* implicit capture covers touch */ }
        });
        const sprintRelease = () => {
            this._sprintHeld = false;
            sprintBtn.style.background = 'rgba(8, 14, 24, 0.7)';
        };
        sprintBtn.addEventListener('pointerup', sprintRelease);
        sprintBtn.addEventListener('pointercancel', sprintRelease);

        // v4.356 DESIGN reorder: attack bottom-most (prime thumb), aim above
        // it, sprint above aim (was: sprint bottom, attack ~120px up).
        this.actionButtons.appendChild(jumpBtn);
        enterBtn.title = 'Interact';
        enterBtn.setAttribute('aria-label', 'Interact');
        jumpBtn.setAttribute('aria-label', 'Jump');
        this.actionButtons.appendChild(enterBtn);
        this.actionButtons.appendChild(sprintBtn);
        this.actionButtons.appendChild(aimBtn);
        this.actionButtons.appendChild(attackBtn);

        document.body.appendChild(this.actionButtons);
    }

    createButton(emoji, id, onClick, isHold = false) {
        const btn = document.createElement('button');
        btn.id = `mobile-btn-${id}`;
        btn.textContent = emoji;
        btn.style.cssText = `
            width: 60px;
            height: 60px;
            background: linear-gradient(180deg, rgba(30,44,62,.88), rgba(8,14,24,.88));
            border: 1px solid rgba(255, 255, 255, 0.28);
            border-radius: 50%;
            box-shadow: inset 0 1px 0 rgba(255,255,255,.14), 0 4px 14px rgba(0,0,0,.35);
            font-size: 24px;
            color: white;
            cursor: pointer;
            touch-action: manipulation;
            user-select: none;
            -webkit-user-select: none;
            display: flex;
            align-items: center;
            justify-content: center;
        `;

        if (onClick) {
            // v4.152: Pointer Events tap (parity: fires on down, like touchstart)
            btn.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                onClick();
                btn.style.background = 'rgba(0, 255, 255, 0.5)'; // v4.152 pressed-state literal pinned by unit test
            });
            const btnRelease = () => { btn.style.background = 'rgba(0, 0, 0, 0.7)'; };
            btn.addEventListener('pointerup', btnRelease);
            btn.addEventListener('pointercancel', btnRelease);
        }

        return btn;
    }

    createWeaponWheel() {
        this.weaponWheel = document.createElement('div');
        this.weaponWheel.id = 'mobile-weapon-wheel';
        this.weaponWheel.className = 'ss-fab';
        this.weaponWheel.style.cssText = `
            position: fixed;
            top: calc(196px + env(safe-area-inset-top));
            right: calc(14px + env(safe-area-inset-right));
            width: 50px;
            height: 50px;
            background: linear-gradient(180deg, rgba(30,44,62,.92), rgba(8,14,24,.92));
            border: 1px solid rgba(255, 255, 255, 0.28);
            border-radius: 50%;
            box-shadow: 0 6px 18px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.14);
            z-index: 1000;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 20px;
            cursor: pointer;
            touch-action: manipulation;
        `;
        this.weaponWheel.textContent = '⚔️';
        this.weaponWheel.addEventListener('pointerdown', (e) => { // v4.152 Pointer Events
            e.preventDefault();
            this._toggleWeaponWheel();
        });
        document.body.appendChild(this.weaponWheel);

        // Radial-style weapon wheel panel (tap a weapon to equip it)
        const panel = document.createElement('div');
        panel.id = 'mobile-weapon-panel';
        panel.className = 'ss-panel';
        panel.style.cssText = 'position:fixed;right:calc(14px + env(safe-area-inset-right));top:calc(254px + env(safe-area-inset-top));z-index:1003;display:none;flex-direction:column;gap:6px;background:rgba(6,12,20,.95);border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:10px;min-width:190px;box-shadow:0 14px 34px rgba(0,0,0,.48);font-family:Arial,Helvetica,sans-serif;';
        document.body.appendChild(panel);
        this._weaponPanel = panel;
    }

    _toggleWeaponWheel() {
        const panel = this._weaponPanel;
        const combat = this.game?.combatSystem;
        if (!panel || !combat) return;
        if (panel.style.display === 'flex') { panel.style.display = 'none'; return; }
        panel.innerHTML = '';
        Object.keys(combat.weapons).forEach((name) => {
            const w = combat.weapons[name];
            const b = document.createElement('button');
            b.textContent = `${name === combat.currentWeapon ? '▶ ' : ''}${name.toUpperCase()} · ${w.ammo === Infinity ? '∞' : w.ammo} ammo`;
            b.style.cssText = 'padding:10px 12px;border-radius:8px;border:1px solid ' + (name === combat.currentWeapon ? 'rgba(143,208,255,.6)' : 'rgba(255,255,255,.14)') + ';background:' +
                (name === combat.currentWeapon ? 'rgba(143,208,255,.22)' : 'rgba(255,255,255,.05)') +
                ';color:#eef4fb;font:inherit;font-size:13px;cursor:pointer;text-align:left;';
            b.addEventListener('click', () => { // v4.186
                combat.currentWeapon = name;
                try { this.game.showNotification?.('🔫 WEAPON', name.toUpperCase()); } catch (e) { /* ignore */ }
                panel.style.display = 'none';
            });
            panel.appendChild(b);
        });
        panel.style.display = 'flex';
    }

    createSettingsButton() {
        this.settingsButton = document.createElement('button');
        this.settingsButton.id = 'mobile-settings-btn';
        this.settingsButton.className = 'ss-fab';
        this.settingsButton.textContent = '⚙️';
        this.settingsButton.title = 'Settings';
        this.settingsButton.style.cssText = `
            position: fixed;
            top: calc(196px + env(safe-area-inset-top));
            right: calc(72px + env(safe-area-inset-right));
            width: 50px;
            height: 50px;
            background: linear-gradient(180deg, rgba(30,44,62,.92), rgba(8,14,24,.92));
            box-shadow: 0 6px 18px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.14);
            border: 1px solid rgba(255, 255, 255, 0.28);
            border-radius: 50%;
            z-index: 1000;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 22px;
            cursor: pointer;
            touch-action: manipulation;
        `;
        this.settingsButton.addEventListener('pointerdown', (e) => { // v4.152 Pointer Events
            e.preventDefault();
            if (this.game.settingsOverlay) {
                this.game.settingsOverlay.toggle();
            }
        });
        document.body.appendChild(this.settingsButton);
    }

    setupTouchEvents() {
        // GTA SA mobile style: track the active pointer by id and recompute
        // the stick centre from the live element rect on every move (the old
        // code captured the centre once at setup, breaking after layout
        // changes). v4.150: Pointer Events (unified touch/mouse/pen +
        // capture) replace the touch-only handlers; math unchanged.
        let joystickPointerId = null;
        let joyRect = null; // v4.155: cached per drag (was getBoundingClientRect per move = forced layout)
        const maxDist = 48;

        this.joystick.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            if (joystickPointerId !== null) return;
            joystickPointerId = e.pointerId;
            this.joystickActive = true;
            joyRect = this.joystick.getBoundingClientRect();
            try { this.joystick.setPointerCapture(e.pointerId); } catch (err) { /* implicit capture covers touch */ }
        });

        this.joystick.addEventListener('pointermove', (e) => {
            e.preventDefault();
            if (e.pointerId !== joystickPointerId) return;
            const rect = joyRect || this.joystick.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const dx = e.clientX - centerX;
            const dy = e.clientY - centerY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const clampedDist = Math.min(dist, maxDist);
            const angle = Math.atan2(dy, dx);
            const knobX = Math.cos(angle) * clampedDist;
            const knobY = Math.sin(angle) * clampedDist;
            this.joystickKnob.style.transform = `translate(calc(-50% + ${knobX}px), calc(-50% + ${knobY}px))`;
            this.joystickInput.x = knobX / maxDist;
            this.joystickInput.y = knobY / maxDist;
        });

        const endPointer = (e) => {
            if (e.pointerId !== joystickPointerId) return;
            joystickPointerId = null;
            joyRect = null; // v4.155
            this.joystickActive = false;
            this.joystickInput = { x: 0, y: 0 };
            this.joystickKnob.style.transform = 'translate(-50%, -50%)';
        };
        this.joystick.addEventListener('pointerup', endPointer);
        this.joystick.addEventListener('pointercancel', endPointer);
    }

    update(delta) {
        if (!this.isMobile || !this.game.player) return;

        const player = this.game.player;
        const driving = player.isInVehicle;
        if (this.drivingPad) this.drivingPad.style.display = driving ? 'block' : 'none';
        if (this._hydroBtn) this._hydroBtn.style.display = driving && String(player.currentVehicle?.userData?.type || '').includes('lowrider') ? 'block' : 'none';
        // GTA mobile layout: on-foot buttons hide while driving
        if (this.actionButtons) this.actionButtons.style.display = driving ? 'none' : 'flex';
        if (driving) {
            if (this._driveByHeld) { try { this.game.combatSystem?.attack?.(); } catch (e) { /* ignore */ } } // v4.212 hold-to-fire drive-by
            // v4.192: analog stick steering (deadzoned) when driveMode='stick'
            const stickX = this.joystickInput?.x || 0;
            const stickSteer = this._settings.driveMode === 'stick' ? (Math.abs(stickX) > 0.12 ? stickX : 0) : null;
            this.game.actionInput?.setTouchDriving({
                throttle: (this.drivingButtons.throttle || (this._settings?.autoAccelerate && !this.drivingButtons.brake)) ? 1 : 0, // v4.198 SA-Mobile auto-accelerate
                brake: this.drivingButtons.brake ? 1 : 0,
                steer: stickSteer !== null ? stickSteer : (this.drivingButtons.right ? 1 : 0) - (this.drivingButtons.left ? 1 : 0),
                handbrake: Boolean(this.drivingButtons.handbrake)
            });
            return;
        }
        this.game.actionInput?.setTouchDriving({ throttle: 0, brake: 0, steer: 0, handbrake: false });
        // v4.356 DESIGN slice 3: hold-to-fire on foot (parity with drive-by;
        // weapon cooldown inside CombatSystem.attack rate-limits)
        if (this._attackHeld) { try { this.game.combatSystem?.attack?.(); } catch (e) { /* ignore */ } }
        if (this.joystickActive) {
            _mgEuler.set(0, player.rotation.y, 0);
            const forward = _mgFwd.set(0, 0, -1).applyEuler(_mgEuler);
            const right = _mgRight.set(1, 0, 0).applyEuler(_mgEuler);
            // v4.350: 0.12 dead-zone on foot (was raw - 2px drift = creep;
            // stick-steering already had one, on-foot stick did not)
            const _jx = Math.abs(this.joystickInput.x) > 0.12 ? this.joystickInput.x : 0;
            const _jy = Math.abs(this.joystickInput.y) > 0.12 ? this.joystickInput.y : 0;
            const moveDir = _mgMoveDir.set(0, 0, 0);
            moveDir.addScaledVector(forward, -_jy);
            moveDir.addScaledVector(right, _jx);
            // Auto-sprint: push the stick to the edge (GTA SA mobile style) or hold 🏃
            const stickMag = Math.hypot(this.joystickInput.x, this.joystickInput.y);
            const sprinting = this._sprintHeld || stickMag > 0.92;
            player.isRunning = sprinting;
            const speed = sprinting ? player.runSpeed : player.walkSpeed;
            player.velocity.x = moveDir.x * speed;
            player.velocity.z = moveDir.z * speed;
            // Modern scheme: camera slowly centres behind movement direction
            // (only when the player hasn't manually dragged the camera recently)
            if (this._settings.controlScheme !== 'classic'
                && performance.now() - (this._lastCamTouchAt || 0) > 2000
                && (moveDir.x !== 0 || moveDir.z !== 0)) {
                const targetYaw = Math.atan2(-moveDir.x, -moveDir.z);
                let diff = targetYaw - player.rotation.y;
                diff = ((diff + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
                player.rotation.y += diff * Math.min(1, delta * 3.5);
            }
        }
    }

    createAIButtons() {
        const aiContainer = document.createElement('div');
        aiContainer.id = 'mobile-ai-buttons';
        aiContainer.style.cssText = `
            position: fixed;
            top: 20px;
            left: 20px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            z-index: 1000;
        `;

        const aiBtn = this.createSmallButton('🤖', 'AI Chat', () => {
            if (this.game.aiChatUI) this.game.aiChatUI.toggle();
        });

        const missionBtn = this.createSmallButton('🎯', 'Mission', () => {
            if (this.game.generateQuickMission) this.game.generateQuickMission();
        });

        const radioBtn = this.createSmallButton('📻', 'Radio', () => {
            if (this.game.toggleRadio) this.game.toggleRadio();
        });

        const saveBtn = this.createSmallButton('💾', 'Save', () => {
            if (this.game.saveSystem) this.game.saveSystem.save();
        });

        aiContainer.appendChild(aiBtn);
        aiContainer.appendChild(missionBtn);
        aiContainer.appendChild(radioBtn);
        aiContainer.appendChild(saveBtn);

        document.body.appendChild(aiContainer);
    }

    createSmallButton(emoji, label, onClick) {
        const btn = document.createElement('button');
        btn.style.cssText = `
            width: 45px;
            height: 45px;
            background: rgba(0, 0, 0, 0.7);
            border: 1px solid rgba(0, 255, 255, 0.5);
            border-radius: 8px;
            font-size: 18px;
            color: white;
            cursor: pointer;
            touch-action: manipulation;
            display: flex;
            align-items: center;
            justify-content: center;
        `;
        btn.textContent = emoji;
        btn.title = label;
        btn.addEventListener('pointerdown', (e) => { // v4.152 Pointer Events
            e.preventDefault();
            onClick();
            btn.style.background = 'rgba(0, 255, 255, 0.5)';
        });
        const aiBtnRelease = () => { btn.style.background = 'rgba(0, 0, 0, 0.7)'; };
        btn.addEventListener('pointerup', aiBtnRelease);
        btn.addEventListener('pointercancel', aiBtnRelease);
        return btn;
    }

    // Called every frame by SingaporeGame.animateStep — must exist. Updates the
    // mobile health-bar fill created in createMobileHUD().
    updateHUD() {
        try {
            const fill = this._healthFill || document.getElementById('mobile-health-fill');
            if (!fill) return;
            this._healthFill = fill;
            const p = this.game?.player;
            const pct = p ? Math.max(0, Math.min(100, (p.health ?? 100) / (p.maxHealth || 100) * 100)) : 100;
            fill.style.width = pct + '%';
            fill.style.background = pct > 50 ? '#9fe8b1' : pct > 25 ? '#f2c94c' : '#e5484d';
        } catch (e) { /* HUD is cosmetic — never break the render loop */ }
    }

    createMobileHUD() {
        const hud = document.createElement('div');
        hud.id = 'mobile-hud';
        hud.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            display: flex;
            gap: 10px;
            z-index: 1000;
            pointer-events: none;
        `;

        const healthBar = document.createElement('div');
        healthBar.id = 'mobile-health';
        healthBar.style.cssText = `
            width: 120px;
            height: 10px;
            background: rgba(4,10,18,0.72);
            border: 1px solid rgba(255,255,255,0.35);
            border-radius: 5px;
            overflow: hidden;
            box-shadow: 0 4px 14px rgba(0,0,0,.35);
        `;
        const healthFill = document.createElement('div');
        healthFill.id = 'mobile-health-fill';
        healthFill.style.cssText = 'width:100%;height:100%;background:#9fe8b1;transition:width .2s;';
        this._healthFill = healthFill;
        healthBar.appendChild(healthFill);
        hud.appendChild(healthBar);
        document.body.appendChild(hud);
    }
}

export function isMobileDevice() {
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}