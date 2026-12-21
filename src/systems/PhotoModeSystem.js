/**
 * PhotoModeSystem - free photo camera with HUD hide and PNG capture.
 *
 * Mined from StarKnightt/island (three.js open world with a photo mode):
 * orbit the camera around the player, hide the HUD, capture the frame.
 * The camera override runs after the follow cam each frame, so exiting
 * simply hands control back. Capture re-renders right before toDataURL
 * because the WebGL drawing buffer is not preserved.
 */
import * as THREE from 'three';

export const PHOTO_MIN_DISTANCE = 3;
export const PHOTO_MAX_DISTANCE = 40;
export const PHOTO_PITCH_LIMIT = Math.PI / 2 - 0.08;

export function clampPhotoPitch(pitch) {
    const p = Number(pitch);
    if (!Number.isFinite(p)) return 0;
    return Math.max(-PHOTO_PITCH_LIMIT, Math.min(PHOTO_PITCH_LIMIT, p));
}

export function clampPhotoDistance(distance) {
    const d = Number(distance);
    if (!Number.isFinite(d)) return 9;
    return Math.max(PHOTO_MIN_DISTANCE, Math.min(PHOTO_MAX_DISTANCE, d));
}

/** Orbit camera position around a target; the camera then looks at it. */
export function photoCameraPosition(target, yaw = 0, pitch = 0.3, distance = 9) {
    const t = target || { x: 0, y: 0, z: 0 };
    const d = clampPhotoDistance(distance);
    const p = clampPhotoPitch(pitch);
    const y = Number(yaw) || 0;
    return {
        x: (Number(t.x) || 0) + Math.sin(y) * Math.cos(p) * d,
        y: (Number(t.y) || 0) + Math.sin(p) * d + 1.2,
        z: (Number(t.z) || 0) + Math.cos(y) * Math.cos(p) * d,
    };
}

/** Download name: only safe characters survive. */
export function photoFileName(stamp = 'shot') {
    const safe = String(stamp).replace(/[^0-9A-Za-z-]/g, '-').replace(/-+/g, '-');
    return `singapore-streets-${safe}.png`;
}

export const PHOTO_FILTERS = {
    none: '',
    noir: 'grayscale(1) contrast(1.15)',
    sepia: 'sepia(0.85) saturate(1.2)',
    vivid: 'saturate(1.6) contrast(1.05)',
};

/** CSS filter for a named photo filter ('' for none/unknown). */
export function photoFilterCss(name) {
    return PHOTO_FILTERS[String(name)] || '';
}

export class PhotoModeSystem {
    constructor(game) {
        this.game = game;
        this.active = false;
        this.yaw = Math.PI;
        this.pitch = 0.35;
        this.distance = 9;
        this.filter = 'none';
        this._pointer = null;
        this._style = null;
        this._toolbar = null;
        this._toggle = null;
        this._createUI();
    }

    /** Runs after the follow cam every frame; only while active. */
    update() {
        if (!this.active) return;
        const cam = this.game?.camera;
        const target = this.game?.player?.position;
        if (!cam || !target) return;
        const pos = photoCameraPosition(target, this.yaw, this.pitch, this.distance);
        cam.position.set(pos.x, pos.y, pos.z);
        cam.lookAt(target.x, (target.y || 0) + 1.2, target.z);
    }

    enter() {
        if (this.active) return false;
        this.active = true;
        this._applyFilterPreview();
        this._hideHUD();
        if (this._toggle) this._toggle.style.display = 'none';
        if (this._toolbar) this._toolbar.style.display = 'flex';
        return true;
    }

    exit() {
        if (!this.active) return false;
        this.active = false;
        this._pointer = null;
        const canvas = this.game?.renderer?.domElement;
        if (canvas?.style) canvas.style.filter = '';
        this._showHUD();
        if (this._toggle) this._toggle.style.display = '';
        if (this._toolbar) this._toolbar.style.display = 'none';
        return true;
    }

    toggle() { return this.active ? this.exit() : this.enter(); }

    /** Next filter in the ring; previews live on the canvas. */
    cycleFilter() {
        const names = Object.keys(PHOTO_FILTERS);
        this.filter = names[(names.indexOf(this.filter) + 1) % names.length];
        this._applyFilterPreview();
        return this.filter;
    }

    _applyFilterPreview() {
        const canvas = this.game?.renderer?.domElement;
        if (canvas?.style) canvas.style.filter = photoFilterCss(this.filter);
    }

    /** Re-render (buffer not preserved) then grab a PNG data URL.
     *  A filter is baked by redrawing through a 2D canvas (CSS filters
     *  alone are preview-only and never reach toDataURL). */
    capture() {
        const r = this.game?.renderer;
        if (!r?.render || !r.domElement?.toDataURL) return null;
        try {
            r.render(this.game.scene, this.game.camera);
            const css = photoFilterCss(this.filter);
            let url = null;
            if (css && typeof document !== 'undefined') {
                const src = r.domElement;
                const c = document.createElement('canvas');
                c.width = src.width;
                c.height = src.height;
                const ctx = c.getContext('2d');
                if (ctx) {
                    ctx.filter = css;
                    ctx.drawImage(src, 0, 0);
                    url = c.toDataURL('image/png');
                }
            }
            if (!url) url = r.domElement.toDataURL('image/png');
            this._download(url);
            return url;
        } catch (e) { return null; }
    }

    _download(url) {
        if (typeof document === 'undefined' || !url) return;
        const a = document.createElement('a');
        a.href = url;
        a.download = photoFileName(new Date().toISOString());
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    _hideHUD() {
        if (typeof document === 'undefined') return;
        if (!this._style) {
            this._style = document.createElement('style');
            this._style.textContent = 'body.photo-mode #mission-hud, body.photo-mode #side-job-hud, body.photo-mode #stadium-hud, body.photo-mode .ss-panel, body.photo-mode #phone-hud, body.photo-mode .ss-mission-hud { display: none !important; }';
            document.head.appendChild(this._style);
        }
        document.body.classList.add('photo-mode');
    }

    _showHUD() {
        if (typeof document === 'undefined') return;
        document.body.classList.remove('photo-mode');
        this._style?.remove();
        this._style = null;
    }

    _createUI() {
        if (typeof document === 'undefined') return;
        const btnCss = 'padding:8px 12px;border:1px solid rgba(255,255,255,.25);border-radius:8px;background:rgba(10,18,28,.82);color:#eef4fb;font:13px Arial,Helvetica,sans-serif;cursor:pointer';
        this._toggle = document.createElement('button');
        this._toggle.textContent = '📷';
        this._toggle.setAttribute('aria-label', 'Photo mode');
        this._toggle.style.cssText = `position:fixed;left:calc(12px + env(safe-area-inset-left));bottom:calc(150px + env(safe-area-inset-bottom));z-index:1002;${btnCss}`;
        this._toggle.addEventListener('click', () => this.toggle());
        document.body.appendChild(this._toggle);

        this._toolbar = document.createElement('div');
        this._toolbar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(18px + env(safe-area-inset-bottom));z-index:1003;display:none;gap:8px;padding:8px;border:1px solid rgba(255,255,255,.18);border-radius:12px;background:rgba(6,12,20,.88)';
        const mk = (label, aria, fn) => {
            const b = document.createElement('button');
            b.textContent = label;
            b.setAttribute('aria-label', aria);
            b.style.cssText = btnCss;
            b.addEventListener('click', fn);
            this._toolbar.appendChild(b);
        };
        mk('➖', 'Zoom out', () => { this.distance = clampPhotoDistance(this.distance + 2); });
        mk('🎨', 'Cycle photo filter', () => this.cycleFilter());
        mk('📸 Capture', 'Capture photo', () => this.capture());
        mk('➕', 'Zoom in', () => { this.distance = clampPhotoDistance(this.distance - 2); });
        mk('✕ Exit', 'Exit photo mode', () => this.exit());
        document.body.appendChild(this._toolbar);

        const canvas = this.game?.renderer?.domElement;
        canvas?.addEventListener('pointerdown', (e) => this._onPointerDown(e));
        canvas?.addEventListener('pointermove', (e) => this._onPointerMove(e));
        canvas?.addEventListener('pointerup', (e) => this._onPointerUp(e));
        canvas?.addEventListener('pointercancel', (e) => this._onPointerUp(e));
        canvas?.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
        document.addEventListener('keydown', (e) => {
            const tag = e.target?.tagName || '';
            if (tag === 'INPUT' || tag === 'TEXTAREA') return;
            if (e.key === 'p' || e.key === 'P') this.toggle();
            else if (this.active && e.key === 'Escape') this.exit();
        });
    }

    _onPointerDown(e) {
        if (!this.active || this._pointer) return;
        this._pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
        try { e.target?.setPointerCapture?.(e.pointerId); } catch (err) { /* ignore */ }
    }

    _onPointerMove(e) {
        const p = this._pointer;
        if (!this.active || !p || e.pointerId !== p.id) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        this.yaw -= dx * 0.005;
        this.pitch = clampPhotoPitch(this.pitch + dy * 0.004);
    }

    _onPointerUp(e) {
        if (this._pointer && e.pointerId === this._pointer.id) this._pointer = null;
    }

    _onWheel(e) {
        if (!this.active) return;
        e.preventDefault?.();
        this.distance = clampPhotoDistance(this.distance + Math.sign(e.deltaY) * 1.5);
    }
}
