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
        this.element.className = 'ss-panel ss-driving-hud';
        this.element.style.cssText = 'position:fixed;right:calc(16px + env(safe-area-inset-right));bottom:calc(18px + env(safe-area-inset-bottom));z-index:1002;display:none;min-width:148px;padding:12px;border:1px solid rgba(255,255,255,.16);border-radius:10px;background:linear-gradient(180deg,rgba(10,18,28,.88),rgba(5,9,16,.88));box-shadow:0 10px 28px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.07);color:#eef4fb;font:12px/1.55 Arial,Helvetica,sans-serif;text-align:right;pointer-events:none;font-variant-numeric:tabular-nums;';
        this._speedEl = document.createElement('strong');
        this._speedEl.style.cssText = 'font-size:26px;font-weight:800;color:#eef4fb;letter-spacing:.01em;';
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
        hintEl.style.color = '#6e8299';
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
            this._condEl.style.color = drive.condition > 30 ? '#9fe8b1' : '#ff9d9d';
        }
        const fuel = typeof drive.fuel === 'number' ? drive.fuel : 100;
        const fuelRounded = Math.round(fuel);
        if (fuelRounded !== this._lastFuel) {
            this._lastFuel = fuelRounded;
            this._fuelEl.textContent = `Fuel ${fuelRounded}% · ≈ ${Math.round(fuelRangeKm(fuelRounded))} km`;
            this._fuelEl.style.color = fuelRounded > 25 ? '#9fe8b1' : fuelRounded > 10 ? '#f2c94c' : '#ff9d9d';
        }
    }

    destroy() { this.element?.remove(); }
}
