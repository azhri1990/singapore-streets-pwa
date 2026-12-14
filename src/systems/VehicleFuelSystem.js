/**
 * VehicleFuelSystem — GTA VI-parity fuel loop (v4.251).
 *
 * GTA VI (Rockstar preview reported by Edge, 29 Oct 2026) gives every
 * vehicle a fuel gauge plus an engine-health readout, long tank range and
 * quick refuels at stations, with EVs in the mix. We already ship engine
 * health as `drive.condition`; this module adds the missing fuel half:
 *
 *  - fuel burns only while rolling (100% ≈ 46 min at full throttle,
 *    ≈ 79 min at half throttle — "a long distance" per the preview)
 *  - at 0% the engine cuts: ArcadeVehicleController zeroes throttle and
 *    the car coasts; steering/braking still work
 *  - refuelling is a quick stop: stationary within 14 m of any authored
 *    petrol station pumps 30%/s, so an empty tank is full in ~3.3 s
 *  - low-fuel warnings at 15% and 5%, out-of-fuel notice once
 *
 * Pure helpers are exported so unit tests can pin the tuning without a
 * renderer.
 */
import { FUEL_STATION_SPOTS } from '../improvements/GltfHeroVehicles.js';
import { SingaporeCurrentState } from './SingaporeCurrentState.js'; // v4.255 real 95 RON pump price

export { FUEL_STATION_SPOTS };

export const FUEL_STATION_RADIUS = 14;
export const REFUEL_PER_SECOND = 30;
export const KM_PER_PERCENT = 6;
export const TANK_LITRES = 50; // game design tank size (not a measured figure)

/** Refuel cost in SGD for a fuel-percent swing at a given pump price. */
export function refuelCost(fromFuel, toFuel, pricePerLitre = SingaporeCurrentState.transport.petrol_95_per_litre) {
    const from = Math.max(0, Math.min(100, Number(fromFuel) || 0));
    const to = Math.max(0, Math.min(100, Number(toFuel) || 0));
    const litres = Math.max(0, to - from) / 100 * TANK_LITRES;
    return Math.round(litres * pricePerLitre * 100) / 100;
}

/** Fuel burn in percent per second for a speed ratio (0..1) and throttle. */
export function fuelBurnPerSecond(speedRatio, throttle) {
    const r = Math.max(0, Math.min(1, speedRatio));
    if (r < 0.02 && !throttle) return 0;
    return (0.006 + r * 0.018) * (throttle ? 1.5 : 1);
}

/** Remaining range in km for a fuel percentage (0..100). */
export function fuelRangeKm(fuel) {
    return Math.max(0, Math.min(100, fuel)) * KM_PER_PERCENT;
}

/** Nearest authored fuel station within maxDist (metres), or null. */
export function nearestFuelStation(pos, maxDist = FUEL_STATION_RADIUS) {
    if (!pos) return null;
    let best = null;
    let bestD = maxDist;
    for (const s of FUEL_STATION_SPOTS) {
        const d = Math.hypot(pos.x - s.x, pos.z - s.z);
        if (d <= bestD) { bestD = d; best = s; }
    }
    return best;
}

export class VehicleFuelSystem {
    constructor(game) {
        this.game = game;
        this._refueling = false;
    }

    _notify(title, body) {
        try { this.game.showNotification?.(title, body); } catch (e) { /* ignore */ }
    }

    update(delta) {
        const player = this.game.player;
        const vehicle = player?.currentVehicle;
        if (!player?.isInVehicle || !vehicle) { this._refueling = false; return; }
        const drive = vehicle.userData?.drive;
        if (!drive) return;
        if (typeof drive.fuel !== 'number') drive.fuel = 100;

        const input = this.game.actionInput?.getDrivingInput?.() || {};
        const spec = vehicle.userData.spec || { maxSpeed: 26 };
        const speedRatio = Math.min(1, Math.abs(drive.speed || 0) / Math.max(1, spec.maxSpeed || 26));
        const burn = fuelBurnPerSecond(speedRatio, input.throttle);
        drive.fuel = Math.max(0, drive.fuel - burn * delta);

        drive._fuelCut = drive.fuel <= 0;
        if (drive._fuelCut && !drive._emptyNotified) {
            drive._emptyNotified = true;
            this._notify('⛽ OUT OF FUEL', 'Engine cut. Coast to a stop — refuel at a petrol station.');
        }

        // Warnings are per-vehicle so switching cars does not re-fire them.
        if (!drive._warn15 && drive.fuel <= 15 && drive.fuel > 5) {
            drive._warn15 = true;
            this._notify('⛽ LOW FUEL', `${Math.round(drive.fuel)}% left — about ${Math.round(fuelRangeKm(drive.fuel))} km of driving.`);
        }
        if (!drive._warn5 && drive.fuel <= 5 && drive.fuel > 0) {
            drive._warn5 = true;
            this._notify('⛽ VERY LOW FUEL', `${Math.round(drive.fuel)}% left. Find a station now.`);
        }

        const station = nearestFuelStation(vehicle.position);
        const stationary = Math.abs(drive.speed || 0) < 1.2;
        if (station && stationary && drive.fuel < 100) {
            if (!this._refueling) {
                this._refueling = true;
                drive._refuelFrom = drive.fuel;
                const price = SingaporeCurrentState.transport.petrol_95_per_litre;
                this._notify('⛽ REFUELLING', `Quick stop — 95 RON at SGD ${price.toFixed(2)}/L.`);
            }
            drive.fuel = Math.min(100, drive.fuel + REFUEL_PER_SECOND * delta);
            if (drive.fuel >= 100) {
                this._refueling = false;
                const from = typeof drive._refuelFrom === 'number' ? drive._refuelFrom : 0;
                const litres = (Math.max(0, 100 - from) / 100 * TANK_LITRES).toFixed(1);
                const cost = refuelCost(from, 100);
                delete drive._refuelFrom;
                drive._fuelCut = false;
                drive._warn15 = false; drive._warn5 = false; drive._emptyNotified = false;
                this._notify('⛽ FULL TANK', `100% · ${Math.round(fuelRangeKm(100))} km · ${litres} L ≈ SGD ${cost.toFixed(2)}.`);
            }
        } else if (this._refueling && (!station || !stationary)) {
            this._refueling = false;
        }
    }
}
