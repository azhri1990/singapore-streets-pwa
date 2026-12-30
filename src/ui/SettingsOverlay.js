/**
 * SettingsOverlay.js — 5-tab settings menu inspired by FrostFrontend
 * Tabs: Graphics, Sound, Controls, Touch, Updates
 * Uses localStorage for persistence, integrates with mobile systems
 */
import { sanitizeGraphics, sanitizeSound } from '../tuning.js';
import { getSharedAudioContext } from '../core/SharedAudio.js';
export class SettingsOverlay {
    constructor(game) {
        this.game = game;
        this.isOpen = false;
        this.activeTab = 'graphics';
        this.tabs = ['graphics', 'sound', 'controls', 'touch', 'updates'];
        this.settings = this.load();
        this.touchLayout = this.loadTouchLayout();
        this.createUI();
        this.bindKeys();
    }

    load() {
        try {
            return {
                graphics: sanitizeGraphics({ quality: 'high', renderScale: 1.0, shadows: true, particles: true, fpsCap: 30, vsync: true, brightness: this.game?.qualityManager?.brightness ?? 1, fov: Math.round(this.game?.camera?.fov || 75), ...JSON.parse(localStorage.getItem('sg-graphics') || '{}') }), // v4.347 seed brightness/fov from live QM/camera
                sound: sanitizeSound({ master: 0.8, music: 0.7, sfx: 0.8, voice: 0.9, speakerTest: false, ...JSON.parse(localStorage.getItem('sg-sound') || '{}') }),
                controls: { gamepad: true, gamepadDeadzone: 0.15, invertY: false, vibration: true, keyboardRemap: {}, ...JSON.parse(localStorage.getItem('sg-controls') || '{}') },
                touch: { joystickPos: { x: 30, y: 30 }, joystickSize: 120, joystickOpacity: 0.5, mirrorMode: false, buttonScale: 1.0, buttonOpacity: 0.7, cameraSensitivity: 1.0, autoAim: true, driveMode: 'buttons', autoAccelerate: false, invertCamY: false, ...JSON.parse(localStorage.getItem('sg-touch') || '{}') }, // v4.192/v4.198
                updates: { autoCheck: true, lastCheck: 0, channel: 'stable', ...JSON.parse(localStorage.getItem('sg-updates') || '{}') }
            };
        } catch {
            return {
                graphics: sanitizeGraphics({ quality: 'high', renderScale: 1.0, shadows: true, particles: true, fpsCap: 30, vsync: true, brightness: this.game?.qualityManager?.brightness ?? 1, fov: Math.round(this.game?.camera?.fov || 75) }),
                sound: sanitizeSound({ master: 0.8, music: 0.7, sfx: 0.8, voice: 0.9, speakerTest: false }),
                controls: { gamepad: true, gamepadDeadzone: 0.15, invertY: false, vibration: true, keyboardRemap: {} },
                touch: { joystickPos: { x: 30, y: 30 }, joystickSize: 120, joystickOpacity: 0.5, mirrorMode: false, buttonScale: 1.0, buttonOpacity: 0.7, cameraSensitivity: 1.0, autoAim: true, driveMode: 'buttons', autoAccelerate: false, invertCamY: false }, // v4.192/v4.198
                updates: { autoCheck: true, lastCheck: 0, channel: 'stable' }
            };
        }
    }

    loadTouchLayout() {
        try {
            return JSON.parse(localStorage.getItem('sg-touch-layout') || '{}');
        } catch {
            return {};
        }
    }

    save() {
        // v4.89: persist best-effort — storage failure (quota/private
        // mode) must never abort the live apply below.
        try {
            localStorage.setItem('sg-graphics', JSON.stringify(this.settings.graphics));
            localStorage.setItem('sg-sound', JSON.stringify(this.settings.sound));
            localStorage.setItem('sg-controls', JSON.stringify(this.settings.controls));
            localStorage.setItem('sg-touch', JSON.stringify(this.settings.touch));
            localStorage.setItem('sg-updates', JSON.stringify(this.settings.updates));
        } catch (e) { console.warn('[SettingsOverlay] persist failed:', e); }
        this.applyAll();
    }

    applyAll() {
        this.applyGraphics();
        this.applySound();
        this.applyControls();
        this.applyTouch();
    }

    applyGraphics() {
        const g = this.settings.graphics;
        if (this.game.renderer) {
            this.game.renderer.setPixelRatio(Math.min(window.devicePixelRatio, g.renderScale));
        }
        if (this.game.setGraphicsQuality) this.game.setGraphicsQuality(g.quality);
        if (this.game.setRenderScale) this.game.setRenderScale(g.renderScale);
        this.game.particleEffects?.setUserEnabled?.(g.particles !== false); // v4.80: was dead toggle
        this.game.qualityManager?.setOverrides?.({ shadows: g.shadows, fpsCap: g.fpsCap, vsync: g.vsync }); // v4.81: were dead toggles; v4.140: +vsync (was dead)
        // v4.347: brightness (exposure) + FOV, wired to QM/camera
        if (g.brightness != null && this.game.qualityManager) {
            this.game.qualityManager.brightness = g.brightness;
            this.game.qualityManager.applyBrightness?.();
            try { localStorage.setItem('sg-brightness', String(g.brightness)); } catch (e) { /* ignore */ }
        }
        if (g.fov != null && this.game.camera) {
            this.game.camera.fov = g.fov;
            this.game.camera.updateProjectionMatrix?.();
        }
    }

    applySound() {
        const s = this.settings.sound;
        if (this.game.audioManager) {
            this.game.audioManager.setMasterVolume(s.master);
            this.game.audioManager.setMusicVolume(s.music);
            this.game.audioManager.setSFXVolume(s.sfx);
            this.game.audioManager.setVoiceVolume(s.voice);
        }
        if (s.speakerTest) { s.speakerTest = false; this.runSpeakerTest(); } // v4.90: one-shot (was replaying on every save)
        if (this.game.spotify && this.game.spotify.setEnabled) this.game.spotify.setEnabled(!!s.spotify); // v4.458: gate Spotify Connect on the sound-tab opt-in
    }

    applyControls() {
        const c = this.settings.controls;
        if (this.game.controllerSupport) {
            this.game.controllerSupport.deadzone = c.gamepadDeadzone;
            this.game.controllerSupport.enabled = c.gamepad;
            this.game.controllerSupport.vibration = c.vibration;
            this.game.controllerSupport.invertY = !!c.invertY; // v4.82: was dead toggle
        }
        if (this.game.player) {
            this.game.player.invertY = !!c.invertY;
            if (this.game.player.thirdPersonCamera) this.game.player.thirdPersonCamera.invertY = !!c.invertY;
            this.game.player.keyRemap = { ...(c.keyboardRemap || {}) }; // v4.84
        }
        if (this.game.desktopControls) this.game.desktopControls.keyRemap = { ...(c.keyboardRemap || {}) };
    }

    applyTouch() {
        const t = this.settings.touch;
        if (this.game.mobileGTAControls) {
            this.game.mobileGTAControls.updateSettings?.(t); // v4.87: was updateTouchSettings (nonexistent -> threw on save)
        }
        if (this.game.mobileTouchSystem) {
            this.game.mobileTouchSystem.updateSettings(t);
        }
    }

    runSpeakerTest() {
        const ctx = getSharedAudioContext(); // v4.74: shared singleton, no per-tap context leak
        if (!ctx) return;
        const playTone = (freq, pan, delay) => {
            setTimeout(() => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                const panner = ctx.createStereoPanner();
                osc.frequency.value = freq;
                osc.type = 'sine';
                gain.gain.value = 0.1;
                panner.pan.value = pan;
                osc.connect(gain).connect(panner).connect(ctx.destination); // v4.351: masterGain is a DIFFERENT AudioContext - cross-connect threw InvalidStateError; same-context destination is correct
                osc.start();
                osc.stop(ctx.currentTime + 0.5);
            }, delay);
        };
        playTone(440, -1, 0);       // Left
        playTone(440, 1, 600);      // Right
        playTone(440, 0, 1200);     // Both
    }

    createUI() {
        this.container = document.createElement('div');
        this.container.id = 'settings-overlay';
        this.container.style.cssText = `
            position: fixed;
            inset: 0;
            z-index: 20000;
            display: none;
            background: linear-gradient(180deg, #08131f 0%, #040a12 55%, #03070d 100%);
            font-family: var(--ss-font, Arial, Helvetica, sans-serif);
            color: #fff;
            overflow: auto;
        `;

        this.container.innerHTML = `
            <div style="max-width: 900px; margin: 0 auto; padding: 20px 20px calc(20px + env(safe-area-inset-bottom));">
                <!-- Header -->
                <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 16px; border-bottom: 1px solid rgba(255,255,255,.14); margin-bottom: 20px;">
                    <h1 style="margin: 0; font-size: 26px; font-weight: 800; letter-spacing: .06em; color: #eef4fb; border-left: 4px solid #e03131; padding-left: 12px; line-height: 1.1;">SETTINGS</h1>
                    <button id="settings-close" style="width: 48px; height: 48px; flex: 0 0 48px; border: 1px solid rgba(255,90,82,.45); border-radius: 10px; background: rgba(224,49,49,.14); box-shadow: inset 0 1px 0 rgba(255,255,255,.07); color: #ffb4ac; font-size: 22px; cursor: pointer; touch-action: manipulation;">✕</button>
                </div>

                <!-- Tab Bar -->
                <div id="settings-tabs" style="display: flex; gap: 6px; margin-bottom: 20px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08); border-radius: 12px; padding: 6px; flex-wrap: wrap;">
                    ${this.tabs.map(tab => `
                        <button class="settings-tab" data-tab="${tab}" style="
                            flex: 1; min-width: 120px; min-height: 48px; padding: 12px 16px;
                            border: 0; border-radius: 8px;
                            background: ${tab === this.activeTab ? 'linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%)' : 'transparent'};
                            color: ${tab === this.activeTab ? '#06121f' : '#9fb2c8'};
                            font-weight: 800; font-size: 13px; letter-spacing: .05em;
                            cursor: pointer; touch-action: manipulation;
                        ">${tab.toUpperCase()}</button>
                    `).join('')}
                </div>

                <!-- Tab Panels -->
                <div id="settings-panels">
                    ${this.renderGraphicsTab()}
                    ${this.renderSoundTab()}
                    ${this.renderControlsTab()}
                    ${this.renderTouchTab()}
                    ${this.renderUpdatesTab()}
                </div>

                <!-- Footer -->
                <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid rgba(255,255,255,.12); display: flex; gap: 12px; justify-content: flex-end; flex-wrap: wrap;">
                    <button id="settings-reset" style="min-height: 48px; padding: 12px 24px; border: 1px solid rgba(255,255,255,.28); border-radius: 10px; background: rgba(255,255,255,.04); color: #eef4fb; font-weight: 700; cursor: pointer; touch-action: manipulation;">Reset to Defaults</button>
                    <button id="settings-save" style="min-height: 48px; padding: 12px 24px; border: 0; border-radius: 10px; background: linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,.35); color: #06121f; font-weight: 800; letter-spacing: .03em; cursor: pointer; touch-action: manipulation;">Save & Close</button>
                </div>
            </div>
        `;

        document.body.appendChild(this.container);
        this.bindEvents();
    }

    renderGraphicsTab() {
        const g = this.settings.graphics;
        const qNow = g.quality === 'medium' ? 'mid' : g.quality; // v4.347 legacy alias normalize
        const sect = (title) => `<div style="margin:18px 0 4px;font-size:11px;font-weight:800;letter-spacing:.22em;color:#8fd0ff;">${title}</div>`;
        const row = (label, hint, control) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;padding:11px 2px;border-bottom:1px solid rgba(255,255,255,.08);">
            <div style="min-width:0;"><div style="font-weight:700;color:#eef4fb;">${label}</div><div style="font-size:11px;color:#9fb2c8;margin-top:2px;">${hint}</div></div>
            <div style="flex:0 0 46%;max-width:300px;">${control}</div></div>`;
        const slider = (id, min, max, step, value, valId, valText) => `<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" style="width:100%;accent-color:#8fd0ff;"><div style="text-align:right;font-size:12px;color:#8fd0ff;font-variant-numeric:tabular-nums;" id="${valId}">${valText}</div>`;
        const toggle = (id, checked) => `<label style="display:flex;align-items:center;gap:10px;cursor:pointer;justify-content:flex-end;"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''} style="width:22px;height:22px;accent-color:#8fd0ff;"></label>`;
        const presetBtn = (val, label) => `<button data-gfx-quality="${val}" style="flex:1;min-height:44px;padding:10px 4px;border-radius:8px;cursor:pointer;border:1px solid rgba(255,255,255,.16);font-weight:800;font-size:12px;letter-spacing:.06em;background:${qNow === val ? 'linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%)' : 'rgba(255,255,255,.06)'};color:${qNow === val ? '#06121f' : '#eef4fb'};">${label}</button>`;
        return `
            <div class="settings-panel" data-panel="graphics" style="${this.activeTab === 'graphics' ? '' : 'display:none'}">
                <h2 style="color:#8fd0ff;margin-bottom:4px;font-size:22px;letter-spacing:.03em;">Graphics</h2>
                <div style="font-size:12px;color:#9fb2c8;">Professional display & performance tuning. Changes apply instantly.</div>
                ${sect('DISPLAY')}
                ${row('Brightness', 'Overall exposure. Higher is brighter (HDR tone mapping).', slider('gfx-brightness', 0.5, 1.5, 0.05, g.brightness ?? 1, 'gfx-brightness-value', Math.round((g.brightness ?? 1) * 100) + '%'))}
                ${row('Field of View', 'Camera viewing angle. Wider sees more; higher can distort edges.', slider('gfx-fov', 60, 100, 1, g.fov ?? 75, 'gfx-fov-value', (g.fov ?? 75) + '°'))}
                ${row('Render Scale', 'Internal resolution multiplier. Lower is faster but softer.', slider('gfx-render', 0.5, 1.5, 0.05, g.renderScale, 'gfx-render-value', g.renderScale.toFixed(2) + '×'))}
                ${row('V-Sync', 'Synchronise frame pacing with display refresh.', toggle('gfx-vsync', g.vsync))}
                ${sect('QUALITY')}
                ${row('Quality Preset', 'Adaptive auto quality still sheds resolution under load.', `<div style="display:flex;gap:6px;">${presetBtn('low', 'LOW')}${presetBtn('mid', 'MED')}${presetBtn('high', 'HIGH')}${presetBtn('ultra', 'ULTRA')}</div>`)}
                ${row('Shadows', 'Real-time shadow maps. Off for maximum performance.', toggle('gfx-shadows', g.shadows))}
                ${row('Particles & Effects', 'Weather, smoke and impact particles.', toggle('gfx-particles', g.particles))}
                ${row('Visual Style', 'Modern HD = full next-gen rendering. Classic SA = San Andreas flat lighting & smog.', `<div style="display:flex;gap:6px;">
                    <button data-gfx-visual="modern" style="flex:1;min-height:44px;padding:10px 4px;border-radius:8px;cursor:pointer;border:1px solid rgba(255,255,255,.16);font-weight:800;font-size:12px;letter-spacing:.06em;background:${!this.game.graphicsUpgrade?.classicLighting ? 'linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%)' : 'rgba(255,255,255,.06)'};color:${!this.game.graphicsUpgrade?.classicLighting ? '#06121f' : '#eef4fb'};">MODERN HD</button>
                    <button data-gfx-visual="classic" style="flex:1;min-height:44px;padding:10px 4px;border-radius:8px;cursor:pointer;border:1px solid rgba(255,255,255,.16);font-weight:800;font-size:12px;letter-spacing:.06em;background:${this.game.graphicsUpgrade?.classicLighting ? 'linear-gradient(180deg, #f5bd7a 0%, #e8945a 100%)' : 'rgba(255,255,255,.06)'};color:${this.game.graphicsUpgrade?.classicLighting ? '#1a0e02' : '#eef4fb'};">CLASSIC SA</button>
                </div>`)} // v4.348 segmented visual-style (replaces lone classic checkbox)
                ${sect('PERFORMANCE')}
                ${row('FPS Cap', 'Frame rate limit. 30 matches the mobile cinematic lock.', slider('gfx-fps', 30, 60, 5, g.fpsCap, 'gfx-fps-value', g.fpsCap))}
                ${row('Draw Distance', 'How far buildings and props stream in. Shorter is faster.', slider('gfx-draw', 50, 300, 10, this.game.qualityManager?.preset?.lodDistance || 200, 'gfx-draw-value', (this.game.qualityManager?.preset?.lodDistance || 200) + 'm'))}
                ${row('Day Length', 'Full day/night cycle duration in seconds.', slider('gfx-daylen', 60, 1800, 60, Math.round((this.game.graphicsUpgrade?._dayLengthMs || 720000) / 1000), 'gfx-daylen-value', Math.round((this.game.graphicsUpgrade?._dayLengthMs || 720000) / 1000) + 's'))}
                <div style="margin-top:16px;padding:12px 14px;background:rgba(143,208,255,.08);border-radius:10px;border:1px solid rgba(143,208,255,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.06);font-size:12px;line-height:1.5;color:#c7d5e6;">
                    <strong>GPU:</strong> <span id="gfx-gpu-info">Detecting...</span><span id="gfx-battery"></span>
                </div>
            </div>
        `;
    }

    renderSoundTab() {
        const s = this.settings.sound;
        return `
            <div class="settings-panel" data-panel="sound" style="${this.activeTab === 'sound' ? '' : 'display:none'}">
                <h2 style="color: #8fd0ff; margin-bottom: 16px; font-size: 22px; letter-spacing: .03em;">Sound</h2>
                <div style="display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));">
                    <div style="padding: 14px; background: rgba(10,18,28,.78); border: 1px solid rgba(255,255,255,.1); border-radius: 10px; box-shadow: inset 0 1px 0 rgba(255,255,255,.05);">
                        <label style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px; font-weight: 700; color: #eef4fb;">Master Volume <span id="snd-master-value" style="color: #8fd0ff; font-variant-numeric: tabular-nums;">${Math.round(s.master * 100)}%</span></label>
                        <input type="range" id="snd-master" min="0" max="1" step="0.05" value="${s.master}" style="width: 100%;">
                    </div>
                    <div style="padding: 14px; background: rgba(10,18,28,.78); border: 1px solid rgba(255,255,255,.1); border-radius: 10px; box-shadow: inset 0 1px 0 rgba(255,255,255,.05);">
                        <label style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px; font-weight: 700; color: #eef4fb;">Music Volume <span id="snd-music-value" style="color: #8fd0ff; font-variant-numeric: tabular-nums;">${Math.round(s.music * 100)}%</span></label>
                        <input type="range" id="snd-music" min="0" max="1" step="0.05" value="${s.music}" style="width: 100%;">
                    </div>
                    <div style="padding: 14px; background: rgba(10,18,28,.78); border: 1px solid rgba(255,255,255,.1); border-radius: 10px; box-shadow: inset 0 1px 0 rgba(255,255,255,.05);">
                        <label style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px; font-weight: 700; color: #eef4fb;">SFX Volume <span id="snd-sfx-value" style="color: #8fd0ff; font-variant-numeric: tabular-nums;">${Math.round(s.sfx * 100)}%</span></label>
                        <input type="range" id="snd-sfx" min="0" max="1" step="0.05" value="${s.sfx}" style="width: 100%;">
                    </div>
                    <div style="padding: 14px; background: rgba(10,18,28,.78); border: 1px solid rgba(255,255,255,.1); border-radius: 10px; box-shadow: inset 0 1px 0 rgba(255,255,255,.05);">
                        <label style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px; font-weight: 700; color: #eef4fb;">Voice Volume <span id="snd-voice-value" style="color: #8fd0ff; font-variant-numeric: tabular-nums;">${Math.round(s.voice * 100)}%</span></label>
                        <input type="range" id="snd-voice" min="0" max="1" step="0.05" value="${s.voice}" style="width: 100%;">
                    </div>
                    <div style="grid-column: 1/-1; padding: 14px; background: rgba(29,185,84,.10); border: 1px solid rgba(29,185,84,.30); border-radius: 10px; box-shadow: inset 0 1px 0 rgba(255,255,255,.05);">
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; font-weight: 700; color: #eef4fb;">
                            <input type="checkbox" id="snd-spotify" ${s.spotify ? 'checked' : ''} style="width: 20px; height: 20px; accent-color: #1DB954;">
                            <span>Spotify Connect</span>
                        </label>
                        <p style="color: #9fb2c8; font-size: 12px; margin: 6px 0 0;">Play Spotify in-game (requires Spotify app + Premium). Ducks game music while playing.</p>
                    </div>
                    <div style="grid-column: 1/-1; padding: 14px; background: rgba(10,18,28,.78); border: 1px solid rgba(255,255,255,.1); border-radius: 10px; box-shadow: inset 0 1px 0 rgba(255,255,255,.05);">
                        <h3 style="color: #f2c94c; margin: 16px 0 8px; font-size: 15px; letter-spacing: .04em;">Speaker Test</h3>
                        <p style="color: #9fb2c8; margin-bottom: 12px; font-size: 13px; line-height: 1.5;">Test stereo output. Each tone plays for 0.5s.</p>
                        <div style="display: flex; gap: 12px; flex-wrap: wrap;">
                            <button id="snd-test-left" style="flex: 1; min-width: 120px; min-height: 48px; padding: 12px; border: 1px solid rgba(143,208,255,.35); border-radius: 10px; background: rgba(143,208,255,.16); box-shadow: inset 0 1px 0 rgba(255,255,255,.06); color: #eef4fb; font-weight: 700; cursor: pointer; touch-action: manipulation;">Left Speaker</button>
                            <button id="snd-test-right" style="flex: 1; min-width: 120px; min-height: 48px; padding: 12px; border: 1px solid rgba(242,201,76,.35); border-radius: 10px; background: rgba(242,201,76,.14); box-shadow: inset 0 1px 0 rgba(255,255,255,.06); color: #eef4fb; font-weight: 700; cursor: pointer; touch-action: manipulation;">Right Speaker</button>
                            <button id="snd-test-both" style="flex: 1; min-width: 120px; min-height: 48px; padding: 12px; border: 1px solid rgba(255,255,255,.18); border-radius: 10px; background: rgba(255,255,255,.07); box-shadow: inset 0 1px 0 rgba(255,255,255,.06); color: #eef4fb; font-weight: 700; cursor: pointer; touch-action: manipulation;">Both Speakers</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    renderControlsTab() {
        const c = this.settings.controls;
        return `
            <div class="settings-panel" data-panel="controls" style="${this.activeTab === 'controls' ? '' : 'display:none'}">
                <h2 style="color: #8fd0ff; margin-bottom: 16px; font-size: 22px; letter-spacing: .03em;">Controls</h2>
                <div style="display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));">
                    <div>
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" id="ctrl-gamepad" ${c.gamepad ? 'checked' : ''} style="width: 20px; height: 20px;">
                            <span>Enable Gamepad</span>
                        </label>
                    </div>
                    <div>
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" id="ctrl-vibration" ${c.vibration ? 'checked' : ''} style="width: 20px; height: 20px;">
                            <span>Controller Vibration</span>
                        </label>
                    </div>
                    <div>
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" id="ctrl-invertY" ${c.invertY ? 'checked' : ''} style="width: 20px; height: 20px;">
                            <span>Invert Y Axis (Camera)</span>
                        </label>
                    </div>
                    <div>
                        <label style="display: block; margin-bottom: 8px;">Gamepad Deadzone <span id="ctrl-dz-value">${(c.gamepadDeadzone * 100).toFixed(0)}%</span></label>
                        <input type="range" id="ctrl-deadzone" min="0.05" max="0.3" step="0.01" value="${c.gamepadDeadzone}" style="width: 100%;">
                    </div>
                    <div style="grid-column: 1/-1;">
                        <h3 style="color: #f2c94c; margin: 16px 0 8px; font-size: 15px; letter-spacing: .04em;">Button Remapping</h3>
                        <p style="color: #9fb2c8; margin-bottom: 12px; font-size: 13px; line-height: 1.5;">Click a button to remap. Press Escape to cancel.</p>
                        <div id="ctrl-remap-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 8px;">
                            ${Object.entries({
                                'Move Forward': 'forward', 'Move Back': 'back', 'Strafe Left': 'left', 'Strafe Right': 'right',
                                'Jump': 'jump', 'Sprint': 'sprint'
                                // v4.84: grid repurposed to keyboard actions with real consumers
                                // (CharacterController + DesktopControls). Previous gamepad-action
                                // rows (crouch/aim/chat/...) had zero consumers anywhere.
                            }).map(([label, action]) => `
                                <button class="remap-btn" data-action="${action}" style="min-height: 48px; padding: 10px 12px; border: 1px solid rgba(255,255,255,.14); border-radius: 8px; background: rgba(10,18,28,.78); box-shadow: inset 0 1px 0 rgba(255,255,255,.05); color: #eef4fb; cursor: pointer; touch-action: manipulation; text-align: left;">
                                    <span style="color: #8fd0ff;">${label}:</span> <span class="remap-value">${c.keyboardRemap[action] || 'default'}</span>
                                </button>
                            `).join('')}
                        </div>
                    </div>
                    <div style="grid-column: 1/-1; padding: 14px; background: rgba(242,201,76,.08); border-radius: 10px; border: 1px solid rgba(242,201,76,.32); box-shadow: inset 0 1px 0 rgba(255,255,255,.05); line-height: 1.6;">
                        <strong>Connected:</strong> <span id="ctrl-gamepad-status" style="color: ${this.game?.controllerSupport?.connected ? '#9fe8b1' : '#ff7a6e'}">${this.game?.controllerSupport?.connected ? 'Gamepad Connected' : 'No Gamepad'}</span>
                        <button id="ctrl-webhid" style="margin-left: 12px; min-height: 44px; padding: 8px 14px; border: 1px solid rgba(242,201,76,.45); border-radius: 8px; background: rgba(242,201,76,.14); color: #eef4fb; font-weight: 700; cursor: pointer; touch-action: manipulation;">Connect DualSense (WebHID)</button>
                    </div>
                </div>
            </div>
        `;
    }

    renderTouchTab() {
        const t = this.settings.touch;
        return `
            <div class="settings-panel" data-panel="touch" style="${this.activeTab === 'touch' ? '' : 'display:none'}">
                <h2 style="color: #8fd0ff; margin-bottom: 16px; font-size: 22px; letter-spacing: .03em;">Touch Controls</h2>
                <div style="display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));">
                    <div>
                        <label style="display: block; margin-bottom: 8px;">Joystick Size <span id="touch-joy-size-value">${t.joystickSize}px</span></label>
                        <input type="range" id="touch-joy-size" min="80" max="200" step="10" value="${t.joystickSize}" style="width: 100%;">
                    </div>
                    <div>
                        <label style="display: block; margin-bottom: 8px;">Joystick Opacity <span id="touch-joy-op-value">${(t.joystickOpacity * 100).toFixed(0)}%</span></label>
                        <input type="range" id="touch-joy-op" min="0.2" max="1" step="0.05" value="${t.joystickOpacity}" style="width: 100%;">
                    </div>
                    <div>
                        <label style="display: block; margin-bottom: 8px;">Button Scale <span id="touch-btn-scale-value">${t.buttonScale.toFixed(2)}×</span></label>
                        <input type="range" id="touch-btn-scale" min="0.7" max="1.5" step="0.05" value="${t.buttonScale}" style="width: 100%;">
                    </div>
                    <div>
                        <label style="display: block; margin-bottom: 8px;">Button Opacity <span id="touch-btn-op-value">${(t.buttonOpacity * 100).toFixed(0)}%</span></label>
                        <input type="range" id="touch-btn-op" min="0.3" max="1" step="0.05" value="${t.buttonOpacity}" style="width: 100%;">
                    </div>
                    <div>
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" id="touch-mirror" ${t.mirrorMode ? 'checked' : ''} style="width: 20px; height: 20px;">
                            <span>Mirror Mode (Left-handed)</span>
                        </label>
                    </div>
                    <div>
                        <label style="display: block; margin-bottom: 8px;">Camera Sensitivity <span id="touch-cam-sens-value">${(t.cameraSensitivity ?? 1).toFixed(1)}×</span></label>
                        <input type="range" id="touch-cam-sens" min="0.3" max="2.5" step="0.1" value="${t.cameraSensitivity ?? 1}" style="width: 100%;">
                    </div>
                    <div style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                        <input type="checkbox" id="touch-autoaim" ${t.autoAim !== false ? 'checked' : ''} style="width: 20px; height: 20px;">
                        <span>Auto-Aim (touch combat assist)</span>
                    </div>
                    <div style="grid-column: 1/-1;">
                        <label style="display: block; margin-bottom: 8px;">Driving Steering Mode (SA Mobile tri-mode)</label>
                        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                            <button data-drive-mode="buttons" style="flex: 1; min-width: 110px; min-height: 48px; padding: 12px; border: 1px solid rgba(255,255,255,.16); border-radius: 10px; background: ${(t.driveMode || 'buttons') === 'buttons' ? 'linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%)' : 'rgba(255,255,255,.06)'}; color: ${(t.driveMode || 'buttons') === 'buttons' ? '#06121f' : '#eef4fb'}; font-weight: 800; cursor: pointer;">🔘 Buttons</button>
                            <button data-drive-mode="stick" style="flex: 1; min-width: 110px; min-height: 48px; padding: 12px; border: 1px solid rgba(255,255,255,.16); border-radius: 10px; background: ${t.driveMode === 'stick' ? 'linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%)' : 'rgba(255,255,255,.06)'}; color: ${t.driveMode === 'stick' ? '#06121f' : '#eef4fb'}; font-weight: 800; cursor: pointer;">🕹️ Analog Stick</button>
                            <button data-drive-mode="tilt" style="flex: 1; min-width: 110px; min-height: 48px; padding: 12px; border: 1px solid rgba(255,255,255,.16); border-radius: 10px; background: ${t.driveMode === 'tilt' ? 'linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%)' : 'rgba(255,255,255,.06)'}; color: ${t.driveMode === 'tilt' ? '#06121f' : '#eef4fb'}; font-weight: 800; cursor: pointer;">📐 Tilt</button>
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                        <input type="checkbox" id="touch-autoacc" ${t.autoAccelerate ? 'checked' : ''} style="width: 20px; height: 20px;">
                        <span>Auto-Accelerate (driving)</span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                        <input type="checkbox" id="touch-invcam" ${t.invertCamY ? 'checked' : ''} style="width: 20px; height: 20px;">
                        <span>Invert Camera Y</span>
                    </div>
                    <div style="grid-column: 1/-1;">
                        <h3 style="color: #f2c94c; margin: 16px 0 8px; font-size: 15px; letter-spacing: .04em;">Position Editor</h3>
                        <p style="color: #9fb2c8; margin-bottom: 12px; font-size: 13px; line-height: 1.5;">Drag controls to reposition. Tap Save Positions when done.</p>
                        <div style="display: flex; gap: 12px; flex-wrap: wrap;">
                            <button id="touch-edit-pos" style="flex: 1; min-width: 140px; min-height: 48px; padding: 12px; border: 1px solid rgba(143,208,255,.35); border-radius: 10px; background: rgba(143,208,255,.16); box-shadow: inset 0 1px 0 rgba(255,255,255,.06); color: #eef4fb; font-weight: 800; cursor: pointer; touch-action: manipulation;">Edit Positions</button>
                            <button id="touch-save-pos" style="flex: 1; min-width: 140px; min-height: 48px; padding: 12px; border: 0; border-radius: 10px; background: linear-gradient(180deg, #c4f5d2 0%, #9fe8b1 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,.35); color: #061a0c; font-weight: 800; cursor: pointer; touch-action: manipulation; display: none;">Save Positions</button>
                            <button id="touch-reset-pos" style="flex: 1; min-width: 140px; min-height: 48px; padding: 12px; border: 1px solid rgba(255,90,82,.45); border-radius: 10px; background: rgba(224,49,49,.18); box-shadow: inset 0 1px 0 rgba(255,255,255,.06); color: #ffb4ac; font-weight: 800; cursor: pointer; touch-action: manipulation;">Reset Positions</button>
                        </div>
                    </div>
                    <div style="grid-column: 1/-1; padding: 12px 14px; background: rgba(143,208,255,.08); border-radius: 10px; border: 1px solid rgba(143,208,255,.28); box-shadow: inset 0 1px 0 rgba(255,255,255,.06); color: #c7d5e6; font-size: 13px; line-height: 1.5;">
                        <strong>Touch Target Minimum:</strong> 48×48px (enforced by MobileUISystem)
                    </div>
                </div>
            </div>
        `;
    }

    renderUpdatesTab() {
        const u = this.settings.updates;
        return `
            <div class="settings-panel" data-panel="updates" style="${this.activeTab === 'updates' ? '' : 'display:none'}">
                <h2 style="color: #8fd0ff; margin-bottom: 16px; font-size: 22px; letter-spacing: .03em;">Updates</h2>
                <div style="display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));">
                    <div>
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" id="upd-auto" ${u.autoCheck ? 'checked' : ''} style="width: 20px; height: 20px;">
                            <span>Auto-check for updates</span>
                        </label>
                    </div>
                    <div>
                        <label style="display: block; margin-bottom: 8px;">Update Channel</label>
                        <select id="upd-channel" style="width: 100%; min-height: 48px; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,.18); background: rgba(10,18,28,.9); color: #eef4fb; font-weight: 700;">
                            <option value="stable" ${u.channel === 'stable' ? 'selected' : ''}>Stable</option>
                            <option value="beta" ${u.channel === 'beta' ? 'selected' : ''}>Beta</option>
                            <option value="nightly" ${u.channel === 'nightly' ? 'selected' : ''}>Nightly</option>
                        </select>
                    </div>
                    <div style="grid-column: 1/-1;">
                        <h3 style="color: #f2c94c; margin: 16px 0 8px; font-size: 15px; letter-spacing: .04em;">Manual Check</h3>
                        <p style="color: #9fb2c8; margin-bottom: 12px; font-size: 13px; line-height: 1.5;">Checks GitHub releases for new versions.</p>
                        <div style="display: flex; gap: 12px; flex-wrap: wrap;">
                            <button id="upd-check" style="flex: 1; min-width: 160px; min-height: 48px; padding: 14px; border: 0; border-radius: 10px; background: linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,.35); color: #06121f; font-weight: 800; letter-spacing: .03em; cursor: pointer; touch-action: manipulation;">Check for Updates</button>
                        </div>
                        <div id="upd-result" style="margin-top: 12px; min-height: 24px; color: #9fe8b1; line-height: 1.5;"></div>
                    </div>
                    <div style="grid-column: 1/-1;">
                        <h3 style="color: #f2c94c; margin: 16px 0 8px; font-size: 15px; letter-spacing: .04em;">Version Info</h3>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; font-size: 13px; font-variant-numeric: tabular-nums;">
                            <div><span style="color: #9fb2c8;">Current:</span> <span id="upd-current">…</span></div>
                            <div><span style="color: #9fb2c8;">Build:</span> <span id="upd-build">Development</span></div>
                            <div><span style="color: #9fb2c8;">Last Check:</span> <span id="upd-last">${u.lastCheck ? new Date(u.lastCheck).toLocaleString() : 'Never'}</span></div>
                            <div><span style="color: #9fb2c8;">Channel:</span> <span id="upd-ch-display">${u.channel}</span></div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    bindEvents() {
        // Close button
        this.container.querySelector('#settings-close').addEventListener('click', () => this.close()); // v4.186

        // Tab switching
        this.container.querySelectorAll('.settings-tab').forEach(btn => {
            btn.addEventListener('click', () => this.switchTab(btn.dataset.tab)); // v4.186
        });

        // Save/Reset
        this.container.querySelector('#settings-save').addEventListener('click', () => { this.save(); this.close(); }); // v4.186
        this.container.querySelector('#settings-reset').addEventListener('click', () => this.resetToDefaults()); // v4.186

        // Graphics tab
        this.bindGraphicsEvents();
        // Sound tab
        this.bindSoundEvents();
        // Controls tab
        this.bindControlsEvents();
        // Touch tab
        this.bindTouchEvents();
        // Updates tab
        this.bindUpdatesEvents();
    }

    bindGraphicsEvents() {
        const g = this.settings.graphics;
        const update = (key, val) => { g[key] = val; this.save(); }; // v4.90: save()->applyAll already applies graphics (was double-apply)
        let _debounce = null;
        const updateSoon = (key, val) => { clearTimeout(_debounce); _debounce = setTimeout(() => update(key, val), 150); }; // slider ticks: one apply per pause, not per tick

        // v4.347: segmented preset buttons (GTA-style) replace the <select>
        this.container.querySelectorAll('[data-gfx-quality]').forEach(btn => {
            btn.addEventListener('click', () => {
                update('quality', btn.dataset.gfxQuality);
                this.container.querySelectorAll('[data-gfx-quality]').forEach(b => {
                    const on = b === btn;
                    b.style.background = on ? 'linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%)' : 'rgba(255,255,255,.06)';
                    b.style.color = on ? '#06121f' : '#eef4fb';
                });
            });
        });
        this.container.querySelector('#gfx-brightness')?.addEventListener('input', e => { // v4.347
            const v = parseFloat(e.target.value);
            updateSoon('brightness', v);
            const el = this.container.querySelector('#gfx-brightness-value'); if (el) el.textContent = Math.round(v * 100) + '%';
        });
        this.container.querySelector('#gfx-fov')?.addEventListener('input', e => { // v4.347
            const v = parseInt(e.target.value);
            updateSoon('fov', v);
            const el = this.container.querySelector('#gfx-fov-value'); if (el) el.textContent = v + '°';
        });
        this.container.querySelector('#gfx-render').addEventListener('input', e => { // v4.186
            const v = parseFloat(e.target.value);
            updateSoon('renderScale', v);
            this.container.querySelector('#gfx-render-value').textContent = v.toFixed(2) + '×';
        });
        this.container.querySelector('#gfx-shadows').addEventListener('change', e => update('shadows', e.target.checked)); // v4.186
        this.container.querySelector('#gfx-particles').addEventListener('change', e => update('particles', e.target.checked)); // v4.186
        this.container.querySelector('#gfx-vsync').addEventListener('change', e => update('vsync', e.target.checked)); // v4.186
        // v4.143: Battery Status API readout (secure contexts only since
        // Chrome 103 — localhost/HTTPS fine; absent elsewhere → blank).
        try {
            if (navigator.getBattery) {
                navigator.getBattery().then(b => {
                    if (this._batteryMgr === b) { this._batteryUpd?.(); return; }
                    this._batteryMgr = b;
                    this._batteryUpd = () => {
                        const el = this.container.querySelector('#gfx-battery');
                        if (el) el.textContent = ` · Battery ${Math.round((b.level || 0) * 100)}%${b.charging ? ' (charging)' : ''}`;
                    };
                    b.addEventListener?.('levelchange', this._batteryUpd);
                    b.addEventListener?.('chargingchange', this._batteryUpd);
                    this._batteryUpd();
                }).catch(() => { /* unsupported */ });
            }
        } catch (e) { /* ignore */ }
        this.container.querySelector('#gfx-fps').addEventListener('input', e => { // v4.186
            const v = parseInt(e.target.value);
            updateSoon('fpsCap', v);
            this.container.querySelector('#gfx-fps-value').textContent = v;
        });

        // v4.91: Classic Lighting + Day Length (GU setters existed but had no UI)
        this.container.querySelectorAll('[data-gfx-visual]').forEach(btn => { // v4.348 segmented (was #gfx-classic checkbox)
            btn.addEventListener('click', () => {
                const classic = btn.dataset.gfxVisual === 'classic';
                this.game.graphicsUpgrade?.setClassicLighting?.(classic);
                this.container.querySelectorAll('[data-gfx-visual]').forEach(b => {
                    const on = b === btn;
                    b.style.background = on ? (classic ? 'linear-gradient(180deg, #f5bd7a 0%, #e8945a 100%)' : 'linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%)') : 'rgba(255,255,255,.06)';
                    b.style.color = on ? (classic ? '#1a0e02' : '#06121f') : '#eef4fb';
                });
            });
        });
        let _dayDebounce = null;
        this.container.querySelector('#gfx-daylen').addEventListener('input', e => { // v4.186
            const v = parseInt(e.target.value);
            this.container.querySelector('#gfx-daylen-value').textContent = v + 's';
            clearTimeout(_dayDebounce);
            _dayDebounce = setTimeout(() => this.game.graphicsUpgrade?.setDayLength?.(v), 150);
        });
        let _drawDebounce = null;
        this.container.querySelector('#gfx-draw').addEventListener('input', e => { // v4.186
            const v = parseInt(e.target.value);
            this.container.querySelector('#gfx-draw-value').textContent = v + 'm';
            clearTimeout(_drawDebounce);
            _drawDebounce = setTimeout(() => this.game.qualityManager?.setDrawDistance?.(v), 150); // v4.92
        });

        // GPU info
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        if (gl) {
            const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
            const renderer = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
            this.container.querySelector('#gfx-gpu-info').textContent = renderer;
        }
    }

    bindSoundEvents() {
        const s = this.settings.sound;
        const update = (key, val) => { s[key] = val; this.save(); }; // v4.90: save()->applyAll already applies sound
        let _debounce = null;
        const updateSoon = (key, val) => { clearTimeout(_debounce); _debounce = setTimeout(() => update(key, val), 150); };

        ['master', 'music', 'sfx', 'voice'].forEach(k => {
            const el = this.container.querySelector(`#snd-${k}`);
            if (el) {
                el.addEventListener('input', e => { // v4.186
                    const v = parseFloat(e.target.value);
                    updateSoon(k, v);
                    this.container.querySelector(`#snd-${k}-value`).textContent = Math.round(v * 100) + '%';
                });
            }
        });

        this.container.querySelector('#snd-test-left').addEventListener('click', () => this.playTestTone(-1)); // v4.186
        this.container.querySelector('#snd-test-right').addEventListener('click', () => this.playTestTone(1)); // v4.186
        this.container.querySelector('#snd-test-both').addEventListener('click', () => this.playTestTone(0)); // v4.186

        // v4.458: Spotify Connect opt-in toggle (settings-gated). save()
        // -> applyAll -> applySound calls spotify.setEnabled, so the
        // integration loads/disconnects in line with the checkbox.
        const spotifyEl = this.container.querySelector('#snd-spotify');
        if (spotifyEl) {
            spotifyEl.addEventListener('change', () => {
                s.spotify = spotifyEl.checked;
                this.save();
            });
        }
    }

    playTestTone(pan) {
        const ctx = getSharedAudioContext();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const panner = ctx.createStereoPanner();
        osc.frequency.value = 440;
        osc.type = 'sine';
        gain.gain.value = 0.15;
        panner.pan.value = pan;
        osc.connect(gain).connect(panner).connect(ctx.destination); // v4.351: masterGain is a DIFFERENT AudioContext - cross-connect threw InvalidStateError; same-context destination is correct
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
    }

    bindControlsEvents() {
        const c = this.settings.controls;
        const update = (key, val) => { c[key] = val; this.save(); }; // v4.90: save()->applyAll already applies controls
        let _debounce = null;
        const updateSoon = (key, val) => { clearTimeout(_debounce); _debounce = setTimeout(() => update(key, val), 150); };

        this.container.querySelector('#ctrl-gamepad').addEventListener('change', e => update('gamepad', e.target.checked)); // v4.186
        this.container.querySelector('#ctrl-vibration').addEventListener('change', e => update('vibration', e.target.checked)); // v4.186
        this.container.querySelector('#ctrl-invertY').addEventListener('change', e => update('invertY', e.target.checked)); // v4.186
        this.container.querySelector('#ctrl-deadzone').addEventListener('input', e => { // v4.186
            const v = parseFloat(e.target.value);
            updateSoon('gamepadDeadzone', v);
            this.container.querySelector('#ctrl-dz-value').textContent = (v * 100).toFixed(0) + '%';
        });

        // Remap buttons
        this.container.querySelectorAll('.remap-btn').forEach(btn => {
            btn.addEventListener('click', () => this.startRemap(btn.dataset.action, btn)); // v4.186
        });

        // v4.249: WebHID DualSense access is user-gesture gated (was a boot-time
        // requestDevice call that always threw). Picker opens on tap only.
        const webhidBtn = this.container.querySelector('#ctrl-webhid');
        if (webhidBtn) {
            webhidBtn.addEventListener('click', async () => {
                const cs = this.game.controllerSupport;
                if (!cs?.setupWebHID) { webhidBtn.textContent = 'WebHID unavailable'; return; }
                webhidBtn.disabled = true;
                webhidBtn.textContent = 'Waiting for picker…';
                const ok = await cs.setupWebHID();
                webhidBtn.disabled = false;
                webhidBtn.textContent = ok ? 'DualSense connected ✓' : 'Connect DualSense (WebHID)';
            });
        }

        // Update gamepad status (v4.102: tracked + cleared on rebind —
        // bindControlsEvents runs again after resetToDefaults UI rebuild,
        // previously stacking one live poller per rebuild)
        if (this._gamepadStatusTimer) clearInterval(this._gamepadStatusTimer);
        if (this.game.controllerSupport) {
            const status = this.container.querySelector('#ctrl-gamepad-status');
            this._gamepadStatusTimer = setInterval(() => {
                if (status) {
                    status.textContent = this.game.controllerSupport.connected ? 'Gamepad Connected' : 'No Gamepad';
                    status.style.color = this.game.controllerSupport.connected ? '#9fe8b1' : '#ff7a6e';
                }
            }, 1000);
        }
    }

    startRemap(action, btnEl) {
        btnEl.textContent = 'Press a key...';
        btnEl.style.background = 'rgba(242,201,76,0.32)';

        const handler = (e) => {
            e.preventDefault();
            const key = e.code || e.key;
            this.settings.controls.keyboardRemap[action] = key;
            btnEl.querySelector('.remap-value').textContent = key;
            btnEl.textContent = `${action}: ${key}`;
            btnEl.style.background = '';
            document.removeEventListener('keydown', handler);
            this.save();
        };

        document.addEventListener('keydown', handler);
        // Timeout after 5s
        setTimeout(() => {
            document.removeEventListener('keydown', handler);
            btnEl.textContent = `${action}: ${this.settings.controls.keyboardRemap[action] || 'default'}`;
            btnEl.style.background = '';
        }, 5000);
    }

    bindTouchEvents() {
        const t = this.settings.touch;
        const update = (key, val) => { t[key] = val; this.save(); }; // v4.90: save()->applyAll already applies touch
        let _debounce = null;
        const updateSoon = (key, val) => { clearTimeout(_debounce); _debounce = setTimeout(() => update(key, val), 150); };

        this.container.querySelector('#touch-joy-size').addEventListener('input', e => { // v4.186
            const v = parseInt(e.target.value);
            updateSoon('joystickSize', v);
            this.container.querySelector('#touch-joy-size-value').textContent = v + 'px';
        });
        this.container.querySelector('#touch-joy-op').addEventListener('input', e => { // v4.186
            const v = parseFloat(e.target.value);
            updateSoon('joystickOpacity', v);
            this.container.querySelector('#touch-joy-op-value').textContent = Math.round(v * 100) + '%';
        });
        this.container.querySelector('#touch-btn-scale').addEventListener('input', e => { // v4.186
            const v = parseFloat(e.target.value);
            updateSoon('buttonScale', v);
            this.container.querySelector('#touch-btn-scale-value').textContent = v.toFixed(2) + '×';
        });
        this.container.querySelector('#touch-btn-op').addEventListener('input', e => { // v4.186
            const v = parseFloat(e.target.value);
            updateSoon('buttonOpacity', v);
            this.container.querySelector('#touch-btn-op-value').textContent = Math.round(v * 100) + '%';
        });
        this.container.querySelector('#touch-mirror').addEventListener('change', e => { // v4.186
            update('mirrorMode', e.target.checked);
            if (this.game.mobileGTAControls) this.game.mobileGTAControls.setMirrorMode(e.target.checked);
        });
        this.container.querySelector('#touch-cam-sens')?.addEventListener('input', e => { // v4.192
            const v = parseFloat(e.target.value);
            updateSoon('cameraSensitivity', v);
            const el = this.container.querySelector('#touch-cam-sens-value'); if (el) el.textContent = v.toFixed(1) + '×';
        });
        this.container.querySelector('#touch-autoaim')?.addEventListener('change', e => { // v4.192
            update('autoAim', e.target.checked);
        });
        this.container.querySelectorAll('[data-drive-mode]').forEach(btn => btn.addEventListener('click', () => { // v4.198 SA-Mobile tri-mode
            const mode = btn.dataset.driveMode;
            update('driveMode', mode);
            try { this.game.mobileGTAControls?.setDriveMode?.(mode); } catch (e) { /* ignore */ }
            this.container.querySelectorAll('[data-drive-mode]').forEach(b => { const on = b.dataset.driveMode === mode; b.style.background = on ? 'linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%)' : 'rgba(255,255,255,.06)'; b.style.color = on ? '#06121f' : '#eef4fb'; });
        }));
        this.container.querySelector('#touch-autoacc')?.addEventListener('change', e => { update('autoAccelerate', e.target.checked); }); // v4.198
        this.container.querySelector('#touch-invcam')?.addEventListener('change', e => { update('invertCamY', e.target.checked); }); // v4.198

        // Position editor
        this.editingPositions = false;
        this.container.querySelector('#touch-edit-pos').addEventListener('click', () => this.enterPositionEdit()); // v4.186
        this.container.querySelector('#touch-save-pos').addEventListener('click', () => this.exitPositionEdit(true)); // v4.186
        this.container.querySelector('#touch-reset-pos').addEventListener('click', () => this.resetTouchPositions()); // v4.186
    }

    enterPositionEdit() {
        this.editingPositions = true;
        this.container.querySelector('#touch-edit-pos').style.display = 'none';
        this.container.querySelector('#touch-save-pos').style.display = 'inline-block';

        // Make joystick and buttons draggable
        if (this.game.mobileGTAControls) {
            this.game.mobileGTAControls.enablePositionEdit(true);
        }
        if (this.game.mobileTouchSystem) {
            this.game.mobileTouchSystem.enablePositionEdit(true);
        }
    }

    exitPositionEdit(save) {
        this.editingPositions = false;
        this.container.querySelector('#touch-edit-pos').style.display = 'inline-block';
        this.container.querySelector('#touch-save-pos').style.display = 'none';

        if (this.game.mobileGTAControls) {
            const pos = this.game.mobileGTAControls.disablePositionEdit(save);
            if (save && pos) {
                this.settings.touch.joystickPos = pos.joystick;
                this.touchLayout = pos.layout;
                try { localStorage.setItem('sg-touch-layout', JSON.stringify(this.touchLayout)); } catch (e) { /* ignore */ }
                this.save();
            }
        }
        if (this.game.mobileTouchSystem) {
            this.game.mobileTouchSystem.disablePositionEdit(save);
        }
    }

    resetTouchPositions() {
        this.settings.touch.joystickPos = { x: 30, y: 30 };
        this.touchLayout = {};
        try { localStorage.setItem('sg-touch-layout', JSON.stringify({})); } catch (e) { /* ignore */ }
        this.save();
        this.applyTouch();
    }

    bindUpdatesEvents() {
        const u = this.settings.updates;
        const update = (key, val) => { u[key] = val; this.save(); };

        this.container.querySelector('#upd-auto').addEventListener('change', e => update('autoCheck', e.target.checked)); // v4.186
        this.container.querySelector('#upd-channel').addEventListener('change', e => { // v4.186
            update('channel', e.target.value);
            this.container.querySelector('#upd-ch-display').textContent = e.target.value;
        });
        this.container.querySelector('#upd-check').addEventListener('click', () => this.checkForUpdates()); // v4.186
    }

    async checkForUpdates() {
        const btn = this.container.querySelector('#upd-check');
        const result = this.container.querySelector('#upd-result');
        btn.disabled = true;
        btn.textContent = 'Checking...';
        result.textContent = 'Fetching latest version...';

        try {
            // v4.83: compare bundled version.json (local) vs main-branch
            // version.json (remote). The old checker compared GitHub
            // releases/latest (stuck at the v1.0.0 tag release) against a
            // hardcoded '1.0.0', so it forever reported "latest".
            // Channel preference is recorded only — all channels track
            // main until release branches exist.
            const local = await fetch('./version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
            const currentVersion = (local && local.version) || 'unknown';
            this.container.querySelector('#upd-current').textContent = currentVersion;
            const response = await fetch('https://raw.githubusercontent.com/azhri1990/singapore-streets-pwa/main/public/version.json', { cache: 'no-store' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const remote = await response.json();
            const latestVersion = remote.version || 'unknown';
            this.settings.updates.lastCheck = Date.now();
            this.save();
            this.container.querySelector('#upd-last').textContent = new Date().toLocaleString();

            if (currentVersion !== 'unknown' && this.compareVersions(latestVersion, currentVersion) > 0) {
                result.innerHTML = `<strong style="color: #f2c94c;">Update available: ${latestVersion}</strong> (you have ${currentVersion})<br><span style="color:#9fb2c8;">Download the latest APK from the project page.</span>`;
            } else {
                result.innerHTML = `<strong style="color: #9fe8b1;">You're on the latest version (${currentVersion})</strong>`;
            }
        } catch (e) {
            result.innerHTML = `<span style="color: #ff7a6e;">Error: ${e.message}</span>`;
        } finally {
            btn.disabled = false;
            btn.textContent = 'Check for Updates';
        }
    }

    compareVersions(a, b) {
        const pa = a.split('.').map(Number);
        const pb = b.split('.').map(Number);
        for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
            const na = pa[i] || 0, nb = pb[i] || 0;
            if (na > nb) return 1;
            if (na < nb) return -1;
        }
        return 0;
    }

    switchTab(tab) {
        this.activeTab = tab;
        this.container.querySelectorAll('.settings-tab').forEach(btn => {
            btn.style.background = btn.dataset.tab === tab ? 'linear-gradient(180deg, #c9eaff 0%, #8fd0ff 100%)' : 'transparent';
            btn.style.color = btn.dataset.tab === tab ? '#06121f' : '#9fb2c8';
        });
        this.container.querySelectorAll('.settings-panel').forEach(panel => {
            panel.style.display = panel.dataset.panel === tab ? '' : 'none';
        });
    }

    resetToDefaults() {
        if (!confirm('Reset all settings to defaults?')) return;
        localStorage.removeItem('sg-graphics');
        localStorage.removeItem('sg-sound');
        localStorage.removeItem('sg-controls');
        localStorage.removeItem('sg-touch');
        localStorage.removeItem('sg-updates');
        localStorage.removeItem('sg-touch-layout');
        this.settings = this.load();
        this.touchLayout = {};
        this.save();
        this.applyAll();
        // Refresh UI
        this.container.remove();
        this.createUI();
        this.bindEvents();
    }

    bindKeys() {
        this.keyHandler = (e) => {
            if (e.key === 'Escape' && this.isOpen) this.close();
            if (e.key === 'F1' || (e.key === ',' && e.ctrlKey)) this.toggle();
        };
        document.addEventListener('keydown', this.keyHandler);
    }

    toggle() {
        if (this.isOpen) this.close(); else this.open();
    }

    open() {
        this.isOpen = true;
        this.container.style.display = 'block';
        document.body.style.overflow = 'hidden';
        // Pause game if running
        this.game?.pause?.(); // v4.346: guard undefined game (same crash class as QM closeMenu)
        // v4.83: honour autoCheck (stored preference previously never fired)
        try {
            const u = this.settings.updates;
            if (u?.autoCheck && (!u.lastCheck || Date.now() - u.lastCheck > 24 * 3600 * 1000)) void this.checkForUpdates();
        } catch (e) { /* ignore */ }
    }

    close() {
        this.isOpen = false;
        this.container.style.display = 'none';
        document.body.style.overflow = '';
        // Resume game
        this.game?.resume?.(); // v4.346: guard undefined game
    }

    destroy() {
        document.removeEventListener('keydown', this.keyHandler);
        this.container?.remove();
    }
}

// Export for global access
if (typeof window !== 'undefined') {
}