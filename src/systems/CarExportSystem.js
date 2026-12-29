/**
 * CarExportSystem - SA-style import/export garage.
 *
 * San Andreas ran an export list: bring the wanted cars to the dock garage,
 * get paid per car, and a bonus for clearing the list. Here the yard sits by
 * Jurong East (the western anchor of the streamed world), the wanted list is
 * drawn from vehicle types the game actually spawns, and delivery happens by
 * driving a matching vehicle into the yard ring.
 *
 * Pure helpers are exported so unit tests can pin the list logic headless.
 */
import * as THREE from 'three';
import { MRTStations } from './MRTTravelSystem.js';
import { colorblindEnabled, markerColor } from '../ui/MarkerPalette.js';

export const CAR_EXPORT_LIST = [
    { type: 'vintageCar', pay: 1200 },
    { type: 'retroRoadster', pay: 1100 },
    { type: 'lowrider', pay: 1000 },
    { type: 'sportsCar', pay: 1300 },
    { type: 'limousine', pay: 1400 },
    { type: 'rallyCar', pay: 1500 },
    { type: 'monsterTruck', pay: 1600 },
    { type: 'armoredTruck', pay: 1800 },
    { type: 'iceCreamTruck', pay: 900 },
    { type: 'tukTuk', pay: 800 },
    { type: 'bmx', pay: 300 },
    { type: 'scooter', pay: 350 },
    { type: 'sportsBike', pay: 900 },
    { type: 'convertible', pay: 1200 },
    { type: 'camperVan', pay: 1000 },
    { type: 'classicJeep', pay: 950 },
    { type: 'duneBuggy', pay: 800 },
    { type: 'hatchback', pay: 600 },
    { type: 'jeepPickup', pay: 850 },
    { type: 'keiTruck', pay: 700 },
    { type: 'minibus', pay: 1100 },
    { type: 'mpv', pay: 850 },
    { type: 'pedicab', pay: 400 },
    { type: 'pickup', pay: 900 },
    { type: 'safariJeep', pay: 1000 },
    { type: 'smartCar', pay: 600 },
    { type: 'tankerTruck', pay: 1900 },
    { type: 'van', pay: 700 },
    { type: 'vanCoupe', pay: 800 },
    { type: 'roadster', pay: 1250 },
];
export const CAR_EXPORT_RADIUS = 18;
export const CAR_EXPORT_BONUS = 2500;

/** Live vehicles are tagged `Vehicle_<factoryType>`; strip that prefix. */
export function normalizeVehicleType(type) {
    const t = String(type || '');
    return t.startsWith('Vehicle_') ? t.slice('Vehicle_'.length) : t;
}

/** Wanted-list entry for a vehicle type, or null when not wanted/already shipped. */
export function wantedItem(type, delivered = new Set()) {
    const t = normalizeVehicleType(type);
    if (!t || delivered.has(t)) return null;
    return CAR_EXPORT_LIST.find((i) => i.type === t) || null;
}

/** Progress snapshot for the export list. */
export function exportProgress(delivered = new Set()) {
    const total = CAR_EXPORT_LIST.length;
    const done = CAR_EXPORT_LIST.filter((i) => delivered.has(i.type)).length;
    return { done, total, pct: Math.round((done / total) * 100), complete: done === total };
}

/** Next unshipped vehicle on the list, or null when everything is exported. */
export function nextWanted(delivered = new Set()) {
    return CAR_EXPORT_LIST.find((i) => !delivered.has(i.type)) || null;
}

/** Yard location (Jurong East anchors the western edge of the world). */
export function exportPoint() {
    const s = MRTStations.find((m) => m.name === 'Jurong East');
    return s ? { x: s.x, z: s.z, name: 'Jurong Export Yard' } : null;
}

export class CarExportSystem {
    constructor(game) {
        this.game = game;
        this.delivered = new Set();
        this.marker = null;
        this._msgCd = 0;
    }

    _player() { return this.game?.player; }
    _notify(title, body) { try { this.game?.showNotification?.(title, body); } catch (e) { /* ignore */ } }

    update(delta) {
        const dt = Math.max(0, Number(delta) || 0);
        if (this._msgCd > 0) this._msgCd = Math.max(0, this._msgCd - dt);
        this._ensureMarker();
        const p = this._player();
        if (!p || !p.isInVehicle || !p.currentVehicle || !p.position) return;
        const point = exportPoint();
        if (!point) return;
        const d = Math.hypot(p.position.x - point.x, p.position.z - point.z);
        if (d > CAR_EXPORT_RADIUS) return;
        const item = wantedItem(p.currentVehicle.userData?.type, this.delivered);
        if (!item) {
            if (this._msgCd <= 0) {
                this._msgCd = 5;
                this._notify('📦 Export yard', 'That vehicle is not on the export list.');
            }
            return;
        }
        this.deliver(item.type);
    }

    /** Ship one wanted vehicle: pays its value, and the bonus on completion. */
    deliver(type) {
        const item = wantedItem(type, this.delivered);
        if (!item) return null;
        this.delivered.add(item.type);
        const p = this._player();
        if (p) p.money = (p.money || 0) + item.pay;
        const prog = exportProgress(this.delivered);
        this._notify('📦 Vehicle exported', `${item.type}: +SGD ${item.pay} (${prog.done}/${prog.total})`);
        if (prog.complete) {
            if (p) p.money = (p.money || 0) + CAR_EXPORT_BONUS;
            this._notify('🏆 Export list complete', `All ${prog.total} vehicles shipped! Bonus +SGD ${CAR_EXPORT_BONUS}`);
        }
        return { ...item, ...prog };
    }

    _ensureMarker() {
        if (this.marker) return;
        const point = exportPoint();
        if (!point || !this.game?.scene) return;
        try {
            const marker = new THREE.Mesh(
                new THREE.CylinderGeometry(CAR_EXPORT_RADIUS, CAR_EXPORT_RADIUS, 0.15, 28),
                new THREE.MeshStandardMaterial({ color: markerColor(0xf2c94c, colorblindEnabled()), roughness: 0.9, transparent: true, opacity: 0.55 }),
            );
            marker.position.set(point.x, 0.2, point.z);
            marker.userData.carExportMarker = true;
            this.game?.scene?.add(marker);
            this.marker = marker;
        } catch (e) { /* headless */ }
    }

    serialize() { return { delivered: [...this.delivered] }; }

    restore(data) {
        if (!data || !Array.isArray(data.delivered)) return false;
        const valid = new Set(CAR_EXPORT_LIST.map((i) => i.type));
        this.delivered = new Set(data.delivered.filter((t) => valid.has(t)));
        return true;
    }
}
