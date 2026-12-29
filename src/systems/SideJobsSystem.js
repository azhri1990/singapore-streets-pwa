/**
 * SideJobsSystem - GTA SA-style vehicle side jobs (v4.366).
 *
 * GTA SA paid you for working vehicles: taxi fares, paramedic calls,
 * firefighter runs, pizza deliveries. This wires the same loop onto the
 * existing Singapore fleet (singaporeTaxi, singaporeAmbulance, fireTruck,
 * scooter): entering a job vehicle starts the job, every level is a
 * pickup -> drop-off pair between city landmarks, leaving the vehicle or
 * letting the clock run out ends it, and the payout rises with the level
 * plus a completion bonus at the last level.
 *
 * Pure helpers are exported so unit tests can pin the tuning headless.
 */
import * as THREE from 'three';
import { MRTStations } from './MRTTravelSystem.js';
import { colorblindEnabled, markerColor } from '../ui/MarkerPalette.js';

export const SIDE_JOBS = {
    taxi: { vehicles: ['singaporeTaxi'], label: 'Taxi Fares', icon: '🚕', basePay: 40, color: 0xf2c94c },
    paramedic: { vehicles: ['singaporeAmbulance'], label: 'Paramedic Calls', icon: '🚑', basePay: 60, color: 0xef4444 },
    firefighter: { vehicles: ['fireTruck', 'fireTruckMini'], label: 'Fire Calls', icon: '🚒', basePay: 70, color: 0xf97316 },
    pizza: { vehicles: ['scooter'], label: 'Pizza Delivery', icon: '🍕', basePay: 30, color: 0x22c55e },
    courier: { vehicles: ['motorcycleCourier'], label: 'Courier Runs', icon: '📦', basePay: 35, color: 0x0ea5e9 },
    bus: { vehicles: ['cityBus', 'doubleDecker'], label: 'Bus Route', icon: '🚌', basePay: 35, color: 0x3b82f6 },
    garbage: { vehicles: ['garbageTruck'], label: 'Garbage Run', icon: '🗑️', basePay: 45, color: 0x84cc16 },
    tow: { vehicles: ['towTruck', 'towTruckMini'], label: 'Tow Calls', icon: '🪝', basePay: 55, color: 0xf97316 },
    trucking: { vehicles: ['tankerTruck', 'cargoTruckLux'], label: 'Trucking Hauls', icon: '🚚', basePay: 80, color: 0xf59e0b },
    valet: { vehicles: ['limousine', 'limoVan'], label: 'Valet Service', icon: '🛎️', basePay: 50, color: 0xa855f7 },
};

export const SIDE_JOB_PICKUP_RADIUS = 5;
export const SIDE_JOB_LEG_SECONDS = 75;
export const SIDE_JOB_LEVELS = 5;
export const SIDE_JOB_RETRY_SECONDS = 10;
export const SIDE_JOB_COMPLETION_BONUS = 250;

/** Job definition for a vehicle type, or null when the vehicle has no job. */
export function jobForVehicleType(type) {
    // Live vehicles are tagged `Vehicle_<factoryType>` (SingaporeGame spawn
    // path), so normalize the prefix before matching.
    let t = String(type || '');
    if (t.startsWith('Vehicle_')) t = t.slice('Vehicle_'.length);
    if (!t) return null;
    for (const [id, job] of Object.entries(SIDE_JOBS)) {
        if (job.vehicles.includes(t)) return { id, ...job };
    }
    return null;
}

/** Seconds allowed for one leg at a level (1-based); shrinks with level. */
export function sideJobLegSeconds(level) {
    const l = Math.max(1, Math.min(SIDE_JOB_LEVELS, Number(level) || 1));
    return Math.max(35, SIDE_JOB_LEG_SECONDS - (l - 1) * 8);
}

/** Payout for finishing one level (pickup + drop-off) of a job. */
export function sideJobPay(jobId, level) {
    const job = SIDE_JOBS[jobId];
    if (!job) return 0;
    const l = Math.max(1, Number(level) || 1);
    return Math.round(job.basePay * l);
}

/** Landmark points jobs can route between (MRT stations sit on streets). */
export function sideJobPoints() {
    return MRTStations.map((s) => ({ x: s.x, z: s.z, name: s.name }));
}

/** Deterministic pick of a point different from `from`, by index. */
export function sideJobPointAt(index, from = null) {
    const points = sideJobPoints();
    if (!points.length) return null;
    let i = Math.abs(Math.floor(index)) % points.length;
    if (from) {
        // Skip the point we just used so a leg always moves somewhere new.
        for (let n = 0; n < points.length; n++) {
            const p = points[(i + n) % points.length];
            if (p.x !== from.x || p.z !== from.z) { i = (i + n) % points.length; break; }
        }
    }
    return points[i];
}

export class SideJobsSystem {
    constructor(game) {
        this.game = game;
        this.active = null; // { id, label, icon, level, leg, target, timeLeft, vehicle, earned }
        this._cooldown = 0;
        this._pointIndex = Math.floor(Math.random() * 97);
        this.hud = null;
        this.marker = null;
        this._hudFields = null;
        this._displayLevel = -1;
        this._displayTarget = '';
    }

    _player() { return this.game?.player; }
    _notify(title, body) { try { this.game?.showNotification?.(title, body); } catch (e) { /* ignore */ } }
    _vehicle() { const p = this._player(); return p?.isInVehicle ? (p.currentVehicle || null) : null; }
    _type(vehicle) { return vehicle?.userData?.type || null; }

    update(delta) {
        const dt = Math.max(0, Number(delta) || 0);
        if (this._cooldown > 0) this._cooldown = Math.max(0, this._cooldown - dt);
        const vehicle = this._vehicle();
        if (this.active) {
            if (!vehicle || vehicle !== this.active.vehicle) { this.fail('You left the job vehicle.'); return; }
            this.active.timeLeft -= dt;
            if (this.active.timeLeft <= 0) { this.fail('Out of time.'); return; }
            const pos = this._player()?.position;
            if (pos) {
                const d = Math.hypot(pos.x - this.active.target.x, pos.z - this.active.target.z);
                if (d <= SIDE_JOB_PICKUP_RADIUS) this._reachTarget();
            }
            this._renderHUD();
        } else if (vehicle && this._cooldown <= 0) {
            const job = jobForVehicleType(this._type(vehicle));
            if (job) this.start(job.id, vehicle);
        }
    }

    start(jobId, vehicle) {
        const job = SIDE_JOBS[jobId];
        if (!job || this.active) return false;
        const target = sideJobPointAt(this._pointIndex++);
        if (!target) return false;
        this.active = {
            id: jobId, label: job.label, icon: job.icon, color: job.color,
            level: 1, leg: 'pickup', target, timeLeft: sideJobLegSeconds(1),
            vehicle, earned: 0,
        };
        this._createMarker(target, job.color);
        this._renderHUD(true);
        this._notify(`${job.icon} ${job.label}`, `Pick up at ${target.name}. Keep the vehicle to keep the job.`);
        return true;
    }

    _reachTarget() {
        const job = this.active;
        if (!job) return;
        if (job.leg === 'pickup') {
            job.leg = 'dropoff';
            job.target = sideJobPointAt(this._pointIndex++, job.target);
            job.timeLeft = sideJobLegSeconds(job.level);
            this._createMarker(job.target, job.color);
            this._notify(`${job.icon} ${job.label}`, `Drop off at ${job.target.name}.`);
            return;
        }
        const pay = sideJobPay(job.id, job.level);
        job.earned += pay;
        this._player().money = (this._player().money || 0) + pay;
        this._notify(`${job.icon} Level ${job.level} done`, `+SGD ${pay}`);
        try { this.game.drivingSettings?.vibrate?.([15, 60, 25]); } catch (e) { /* haptics are best-effort */ }
        if (job.level >= SIDE_JOB_LEVELS) {
            this._finish(`${job.label} complete!`, `Bonus +SGD ${SIDE_JOB_COMPLETION_BONUS}`);
            return;
        }
        job.level += 1;
        job.leg = 'pickup';
        job.target = sideJobPointAt(this._pointIndex++, job.target);
        job.timeLeft = sideJobLegSeconds(job.level);
        this._createMarker(job.target, job.color);
    }

    _finish(title, body) {
        const job = this.active;
        if (!job) return;
        this._player().money = (this._player().money || 0) + SIDE_JOB_COMPLETION_BONUS;
        job.earned += SIDE_JOB_COMPLETION_BONUS;
        this.active = null;
        this._cooldown = SIDE_JOB_RETRY_SECONDS;
        this._removeMarker();
        this._hideHUD();
        this._notify(title, body);
    }

    fail(reason) {
        const job = this.active;
        if (!job) return;
        this.active = null;
        this._cooldown = SIDE_JOB_RETRY_SECONDS;
        this._removeMarker();
        this._hideHUD();
        this._notify('❌ Job ended', `${reason} Earned SGD ${job.earned} this run.`);
    }

    _createMarker(point, color) {
        this._removeMarker();
        try {
            const marker = new THREE.Mesh(
                new THREE.CylinderGeometry(2.4, 2.4, 0.15, 20),
                new THREE.MeshStandardMaterial({ color: markerColor(color, colorblindEnabled()), roughness: 0.9, transparent: true, opacity: 0.85 }),
            );
            marker.position.set(point.x, 0.2, point.z);
            marker.userData.sideJobMarker = true;
            this.game?.scene?.add(marker);
            this.marker = marker;
        } catch (e) { /* headless */ }
    }

    _removeMarker() {
        if (!this.marker) return;
        try {
            this.game?.scene?.remove(this.marker);
            this.marker.geometry.dispose();
            this.marker.material.dispose();
        } catch (e) { /* ignore */ }
        this.marker = null;
    }

    _renderHUD(force = false) {
        if (typeof document === 'undefined' || !this.active) return;
        const job = this.active;
        if (!this.hud) {
            const el = document.createElement('div');
            el.id = 'side-job-hud';
            el.style.cssText = 'position:fixed;right:calc(12px + env(safe-area-inset-right));top:calc(178px + env(safe-area-inset-top));z-index:1001;width:min(250px,calc(100vw - 24px));padding:10px 12px;border:1px solid rgba(255,255,255,.16);border-radius:10px;background:linear-gradient(180deg,rgba(10,18,28,.88),rgba(5,9,16,.88));color:#eef4fb;font:13px/1.5 Arial,Helvetica,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.38);';
            el.innerHTML = '<div data-field="title" style="font-weight:800"></div>'
                + '<div data-field="level" style="color:#f2c94c"></div>'
                + '<div data-field="target" style="color:#c4d4e6"></div>'
                + '<div data-field="dist" style="color:#9fb2c8;font-variant-numeric:tabular-nums"></div>'
                + '<div data-field="time" style="color:#ffcf6d;font-variant-numeric:tabular-nums"></div>';
            document.body.appendChild(el);
            this.hud = el;
            this._hudFields = {
                title: el.querySelector('[data-field="title"]'),
                level: el.querySelector('[data-field="level"]'),
                target: el.querySelector('[data-field="target"]'),
                dist: el.querySelector('[data-field="dist"]'),
                time: el.querySelector('[data-field="time"]'),
            };
            force = true;
        }
        if (force || this._displayLevel !== job.level) {
            this._displayLevel = job.level;
            this._hudFields.title.textContent = `${job.icon} ${job.label}`;
            this._hudFields.level.textContent = `Level ${job.level}/${SIDE_JOB_LEVELS} · ${job.leg === 'pickup' ? 'Pickup' : 'Drop-off'} · earned SGD ${job.earned}`;
        }
        if (force || this._displayTarget !== job.target.name) {
            this._displayTarget = job.target.name;
            this._hudFields.target.textContent = job.target.name;
        }
        const pos = this._player()?.position;
        if (pos) this._hudFields.dist.textContent = `${Math.ceil(Math.hypot(pos.x - job.target.x, pos.z - job.target.z))} m away`;
        this._hudFields.time.textContent = `${Math.max(0, Math.ceil(job.timeLeft))} s left`;
    }

    _hideHUD() {
        if (this.hud) { this.hud.remove(); this.hud = null; this._hudFields = null; }
        this._displayLevel = -1;
        this._displayTarget = '';
    }

    destroy() {
        this.active = null;
        this._removeMarker();
        this._hideHUD();
    }
}
