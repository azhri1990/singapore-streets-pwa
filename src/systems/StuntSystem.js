/**
 * StuntSystem - SA-style unique stunt jumps.
 *
 * San Andreas scattered unique jumps around the map: hit one at speed, fly,
 * land far enough and it banks cash. Here each un-done jump has a glowing pad;
 * rolling over it fast in a vehicle launches the car (ArcadeVehicleController
 * integrates the arc through drive.vy/airborne), and landing far enough banks
 * the jump once. Progress persists through SaveSystem.
 *
 * Pure helpers are exported so unit tests can pin the tuning headless.
 */
import * as THREE from 'three';
import { MRTStations } from './MRTTravelSystem.js';
import { colorblindEnabled, markerColor } from '../ui/MarkerPalette.js';

export const STUNT_PAD_RADIUS = 8;
export const STUNT_MIN_SPEED = 8;
export const STUNT_MIN_AIR_SECONDS = 0.8;
export const STUNT_MIN_AIR_DISTANCE = 10;
export const STUNT_PAY = 500;
export const STUNT_BONUS = 2500;

const anchor = (station, dx = 0, dz = 0) => {
    const s = MRTStations.find((m) => m.name === station);
    return s ? { x: s.x + dx, z: s.z + dz } : null;
};

const STUNT_DEFS = [
    ['marina-bay', 'Marina Bay', 'Marina Bay', 12, 8],
    ['orchard', 'Orchard Corner', 'Orchard', -6, 6],
    ['kallang', 'Kallang Kick', 'Kallang', 8, -6],
    ['east-coast', 'East Coast Flyer', 'Bedok', -8, 6],
    ['woodlands', 'Woodlands Leap', 'Woodlands', 6, 8],
    ['jurong', 'Jurong Hop', 'Jurong East', 10, -8],
    ['tampines', 'Tampines Boost', 'Tampines', -10, 6],
    ['chinatown', 'Chinatown Pop', 'Chinatown', 6, 6],
    ['little-india', 'Little India Lift', 'Little India', -6, -6],
    ['harbourfront', 'Harbourfront Hurl', 'Outram Park', 8, 10],
];

export const STUNT_JUMPS = STUNT_DEFS.map(([id, label, station, dx, dz]) => {
    const a = anchor(station, dx, dz) || { x: 0, z: 0 };
    return { id, label, x: a.x, z: a.z };
});

/** Upward speed for a launch at a given ground speed. */
export function launchVelocity(speed) {
    const s = Math.max(0, Number(speed) || 0);
    return Math.max(5, Math.min(12, s * 0.4));
}

/** Did the flight count as a stunt jump? */
export function stuntQualifies(airTime, distance) {
    const t = Number(airTime) || 0;
    const d = Number(distance) || 0;
    return t >= STUNT_MIN_AIR_SECONDS && d >= STUNT_MIN_AIR_DISTANCE;
}

export function stuntProgress(done = new Set()) {
    const total = STUNT_JUMPS.length;
    const n = STUNT_JUMPS.filter((j) => done.has(j.id)).length;
    return { done: n, total, pct: Math.round((n / total) * 100), complete: n === total };
}

export function nextStunt(done = new Set()) {
    return STUNT_JUMPS.find((j) => !done.has(j.id)) || null;
}

export class StuntSystem {
    constructor(game) {
        this.game = game;
        this.done = new Set();
        this.active = null; // { id, x, z, airTime }
        this.marker = null;
        this._markerId = null;
        this._updateMarker();
    }

    update(delta) {
        const dt = Math.max(0, Number(delta) || 0);
        const p = this.game?.player;
        const veh = p?.isInVehicle ? p.currentVehicle : null;
        const drive = veh?.userData?.drive;
        if (!veh || !drive || !veh.position) { this.active = null; return; }
        const pos = veh.position;
        if (drive.airborne) {
            if (this.active) this.active.airTime += dt;
            return;
        }
        // Landing: bank a completed jump.
        if (this.active) {
            const a = this.active;
            this.active = null;
            const distance = Math.hypot(pos.x - a.x, pos.z - a.z);
            if (stuntQualifies(a.airTime, distance)) this.award(a.id);
        }
        // Launch when rolling over an un-done pad fast enough.
        const speed = Math.abs(Number(veh.userData.speed) || Number(drive.speed) || 0);
        if (speed < STUNT_MIN_SPEED) return;
        for (const jump of STUNT_JUMPS) {
            if (this.done.has(jump.id)) continue;
            if (Math.hypot(pos.x - jump.x, pos.z - jump.z) > STUNT_PAD_RADIUS) continue;
            drive.vy = launchVelocity(speed);
            this.active = { id: jump.id, x: pos.x, z: pos.z, airTime: 0 };
            try { this.game?.audioManager?.playStarter?.(); } catch (e) { /* ignore */ }
            break;
        }
    }

    award(id) {
        if (this.done.has(id)) return 0;
        this.done.add(id);
        const p = this.game?.player;
        if (p) p.money = (p.money || 0) + STUNT_PAY;
        const prog = stuntProgress(this.done);
        let total = STUNT_PAY;
        if (prog.complete) {
            if (p) p.money = (p.money || 0) + STUNT_BONUS;
            total += STUNT_BONUS;
        }
        try { this.game?.showNotification?.('🪂 STUNT JUMP', `${id} landed! +SGD ${total} (${prog.done}/${prog.total})`); } catch (e) { /* ignore */ }
        try { this.game?.saveSystem?.save?.(); } catch (e) { /* ignore */ }
        this._updateMarker();
        return total;
    }

    serialize() { return { done: [...this.done] }; }

    restore(data) {
        if (!data || !Array.isArray(data.done)) return false;
        const valid = new Set(STUNT_JUMPS.map((j) => j.id));
        this.done = new Set(data.done.filter((id) => valid.has(id)));
        this._updateMarker();
        return true;
    }

    _updateMarker() {
        const next = nextStunt(this.done);
        if (!next) { if (this.marker) { this.marker.visible = false; } return; }
        try {
            if (!this.marker) {
                if (!this.game?.scene) return;
                const marker = new THREE.Mesh(
                    new THREE.CylinderGeometry(STUNT_PAD_RADIUS, STUNT_PAD_RADIUS, 0.12, 24),
                    new THREE.MeshStandardMaterial({ color: markerColor(0x22d3ee, colorblindEnabled()), roughness: 0.9, transparent: true, opacity: 0.5 }),
                );
                marker.position.set(next.x, 0.15, next.z);
                marker.userData.stuntMarker = true;
                this.game?.scene?.add(marker);
                this.marker = marker;
            }
            this.marker.position.set(next.x, 0.15, next.z);
            this.marker.visible = true;
            this._markerId = next.id;
        } catch (e) { /* headless */ }
    }
}
