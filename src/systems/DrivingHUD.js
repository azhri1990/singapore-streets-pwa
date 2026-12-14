/** Minimal driving telemetry for the active arcade vehicle.
 *  v4.100: DOM built once; text/colour writes only on value change
 *  (was innerHTML rebuild every sim step while driving).
 *  v4.251: GTA VI parity — fuel gauge + remaining range beside engine health. */
import { fuelRangeKm } from './VehicleFuelSystem.js';

export class DrivingHUD {
    constructor(game) {
        this.game = game;
        this._visible = false;
        this._lastKmh = -1;
        this._lastCond = -1;
        this._lastFuel = -1;
        this.element = document.createElement('div');
        this.element.id = 'driving-hud';
        this.element.style.cssText = 'position:fixed;right:16px;bottom:18px;z-index:1002;display:none;min-width:132px;padding:10px 12px;border:1px solid #00d9ff;border-radius:9px;background:rgba(5,15,28,.88);color:#fff;font:12px Arial,sans-serif;text-align:right;pointer-events:none;';
        this._speedEl = document.createElement('strong');
        this._speedEl.style.cssText = 'font-size:23px;color:#00e5ff';
        this.element.appendChild(this._speedEl);
        const unitEl = document.createElement('span');
        unitEl.textContent = ' km/h';
        this.element.appendChild(unitEl);
        this.element.appendChild(document.createElement('br'));
        this._condEl = document.createElement('span');
        this.element.appendChild(this._condEl);
        this.element.appendChild(document.createElement('br'));
        this._fuelEl = document.createElement('span');
        this.element.appendChild(this._fuelEl);
        this.element.appendChild(document.createElement('br'));
        const hintEl = document.createElement('span');
        hintEl.style.color = '#b4cbe0';
        hintEl.textContent = 'WASD / arrows · Space brake · F exit';
        this.element.appendChild(hintEl);
        document.body.appendChild(this.element);
    }

    update() {
        const vehicle = this.game.player?.currentVehicle;
        if (!this.game.player?.isInVehicle || !vehicle) {
            if (this._visible) { this.element.style.display = 'none'; this._visible = false; }
            return;
        }
        if (!this._visible) { this.element.style.display = 'block'; this._visible = true; }
        const drive = vehicle.userData.drive || { speed: 0, condition: 100 };
        const kmh = Math.round(Math.abs(drive.speed) * 3.6);
        if (kmh !== this._lastKmh) {
            this._lastKmh = kmh;
            this._speedEl.textContent = String(kmh);
        }
        const cond = Math.round(drive.condition);
        if (cond !== this._lastCond) {
            this._lastCond = cond;
            this._condEl.textContent = `Vehicle condition ${cond}%`;
            this._condEl.style.color = drive.condition > 30 ? '#a8ffb0' : '#ff8b8b';
        }
        const fuel = typeof drive.fuel === 'number' ? drive.fuel : 100;
        const fuelRounded = Math.round(fuel);
        if (fuelRounded !== this._lastFuel) {
            this._lastFuel = fuelRounded;
            this._fuelEl.textContent = `Fuel ${fuelRounded}% · ≈ ${Math.round(fuelRangeKm(fuelRounded))} km`;
            this._fuelEl.style.color = fuelRounded > 25 ? '#a8ffb0' : fuelRounded > 10 ? '#ffd479' : '#ff8b8b';
        }
    }

    destroy() { this.element?.remove(); }
}
