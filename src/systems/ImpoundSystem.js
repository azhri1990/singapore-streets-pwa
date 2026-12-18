/**
 * ImpoundSystem - GTA SA-style police impound (v4.367).
 *
 * In GTA SA your wheels do not vanish when the police collar you. Here,
 * getting busted while driving tows the vehicle to the impound lot beside
 * the police station: walk onto the pad and pay a fee to get a matching
 * vehicle back. The lot holds IMPOUND_SLOTS vehicles, oldest towed out
 * first. The original world vehicle is left alone (the engine's traffic
 * entries stay valid); retrieval spawns a fresh factory vehicle, which is
 * exactly what the player sees - their car waiting at the lot.
 *
 * Pure helpers are exported so unit tests can pin the behaviour headless.
 */
import * as THREE from 'three';
import { SingaporeVehicleFactory, SingaporeVehicleTypes } from '../improvements/SingaporeVehicles.js';

export const IMPOUND_SLOTS = 3;
export const IMPOUND_FEE = 150;
export const IMPOUND_PAD_RADIUS = 4;

/** Append an entry to the impound list, keeping at most `slots` (FIFO). */
export function pushImpounded(list, entry, slots = IMPOUND_SLOTS) {
    const next = Array.isArray(list) ? list.slice() : [];
    next.push(entry);
    while (next.length > slots) next.shift();
    return next;
}

/** Fee for retrieving an impounded vehicle (flat, GTA-style). */
export function impoundFee() { return IMPOUND_FEE; }

/** Strip the live `Vehicle_` prefix to the factory type name. */
export function factoryTypeOf(vehicleType) {
    const t = String(vehicleType || '');
    return t.startsWith('Vehicle_') ? t.slice('Vehicle_'.length) : t;
}

export class ImpoundSystem {
    constructor(game) {
        this.game = game;
        this.list = []; // [{ type, at }]
        this.pad = null;
        this.panel = null;
        this._panelOpen = false;
        this._lastPos = null;
        this._buildPad();
    }

    _policeStation() {
        try { return this.game.gtaStandard?.locations?.policeStation || null; } catch (e) { return null; }
    }

    _buildPad() {
        const base = this._policeStation();
        if (!base) return;
        this.padPos = new THREE.Vector3(base.x + 9, 0, base.z - 4);
        try {
            const pad = new THREE.Mesh(
                new THREE.BoxGeometry(6, 0.12, 6),
                new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.8 }),
            );
            pad.position.set(this.padPos.x, 0.06, this.padPos.z);
            pad.userData.impoundPad = true;
            this.game.scene?.add(pad);
            this.pad = pad;
        } catch (e) { /* headless */ }
    }

    _player() { return this.game?.player; }
    _notify(title, body) { try { this.game?.showNotification?.(title, body); } catch (e) { /* ignore */ } }

    /** Called from the busted flow: tow the vehicle the player was driving. */
    impoundCurrentVehicle() {
        const p = this._player();
        const v = p?.isInVehicle ? p.currentVehicle : null;
        const type = factoryTypeOf(v?.userData?.type);
        if (!type) return null;
        this.list = pushImpounded(this.list, { type, at: Date.now() });
        this._notify('🚔 VEHICLE IMPOUNDED', `${type} towed to the police lot. Retrieval: SGD ${IMPOUND_FEE}.`);
        return type;
    }

    /** Pay the fee and spawn the vehicle at the lot. Returns the vehicle or null. */
    retrieve(index = 0) {
        const entry = this.list[index];
        const p = this._player();
        if (!entry || !p) return null;
        if ((p.money || 0) < IMPOUND_FEE) {
            this._notify('🚔 IMPOUND', `Retrieval costs SGD ${IMPOUND_FEE}.`);
            return null;
        }
        p.money -= IMPOUND_FEE;
        this.list.splice(index, 1);
        let vehicle = null;
        try {
            const pos = new THREE.Vector3(this.padPos.x, 0.1, this.padPos.z + 5);
            vehicle = SingaporeVehicleFactory.createVehicle(entry.type, pos, Math.PI);
            const spec = SingaporeVehicleTypes[entry.type] || {};
            vehicle.userData.type = 'Vehicle_' + entry.type;
            vehicle.userData.health = 100;
            vehicle.userData.spec = spec;
            this.game.scene?.add(vehicle);
        } catch (e) {
            this._notify('🚔 IMPOUND', 'Could not release the vehicle.');
            return null;
        }
        this._notify('🚔 RELEASED', `${entry.type} released for SGD ${IMPOUND_FEE}.`);
        this._renderPanel(true);
        return vehicle;
    }

    update() {
        const p = this._player();
        if (!p?.position || !this.padPos) return;
        const near = !p.isInVehicle
            && Math.hypot(p.position.x - this.padPos.x, p.position.z - this.padPos.z) <= IMPOUND_PAD_RADIUS;
        if (near && this.list.length && !this._panelOpen) this._renderPanel(true);
        else if ((!near || !this.list.length) && this._panelOpen) this._renderPanel(false);
    }

    _renderPanel(open) {
        if (typeof document === 'undefined') { this._panelOpen = open; return; }
        if (!open) {
            this.panel?.remove();
            this.panel = null;
            this._panelOpen = false;
            return;
        }
        this._panelOpen = true;
        if (!this.panel) {
            this.panel = document.createElement('div');
            this.panel.id = 'impound-panel';
            this.panel.style.cssText = 'position:fixed;left:50%;bottom:calc(180px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:1002;width:min(300px,calc(100vw - 24px));padding:12px;border:1px solid rgba(255,255,255,.16);border-radius:10px;background:linear-gradient(180deg,rgba(10,18,28,.92),rgba(5,9,16,.92));color:#eef4fb;font:13px/1.5 Arial,Helvetica,sans-serif;';
            document.body.appendChild(this.panel);
        }
        const rows = this.list.map((entry, i) => `<button data-retrieve="${i}" style="display:block;width:100%;margin:4px 0;padding:9px 10px;border:1px solid rgba(255,255,255,.16);border-radius:8px;background:rgba(242,201,76,.14);color:#eef4fb;text-align:left;cursor:pointer;font:inherit">${entry.type} · retrieve SGD ${IMPOUND_FEE}</button>`).join('');
        this.panel.innerHTML = `<div style="font-weight:800;margin-bottom:6px">🚔 SPF Impound Lot</div><div style="color:#c4d4e6;margin-bottom:6px">Cash: SGD ${Math.floor(this._player()?.money || 0)}</div>${rows}`;
        this.panel.querySelectorAll('[data-retrieve]').forEach((b) => {
            b.addEventListener('click', () => this.retrieve(Number(b.dataset.retrieve)));
        });
    }

    serialize() { return { list: this.list.map((e) => ({ type: e.type })) }; }

    restore(data = {}) {
        this.list = Array.isArray(data.list) ? data.list.filter((e) => e?.type).slice(0, IMPOUND_SLOTS) : [];
    }

    destroy() {
        this.panel?.remove();
        this.panel = null;
        this._panelOpen = false;
        if (this.pad) {
            try { this.game.scene?.remove(this.pad); this.pad.geometry.dispose(); this.pad.material.dispose(); } catch (e) { /* ignore */ }
            this.pad = null;
        }
    }
}
