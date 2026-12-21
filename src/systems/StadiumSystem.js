/**
 * StadiumSystem - SA-style stadium events at Kallang Stadium.
 *
 * San Andreas ran four arena events in its stadiums. This hosts the three
 * driving ones - 8-Track (car oval), Kickstart (bike figure-8) and Dirt Track
 * (off-road zigzag) - as checkpoint races: enter an allowed vehicle, run the
 * circuit for a set number of laps before the clock runs out, earn a medal
 * payout by time. Best times and completed events persist through SaveSystem.
 * The combat event (Blood Bowl) stays open: it needs an arena fight framework.
 *
 * Clocks run on sim time accumulated from update(dt), never wall clock.
 * Pure helpers are exported so unit tests can pin circuits and payouts.
 */
import * as THREE from 'three';
import { MRTStations } from './MRTTravelSystem.js';
import { normalizeVehicleType } from './CarExportSystem.js';

export const STADIUM_EVENTS = {
    eightTrack: { label: '🏁 8-Track', pattern: 'oval', radius: 60, laps: 2, vehicle: ['rallyCar', 'sportsCar', 'monsterTruck'], goldMs: 80000, silverMs: 130000, pay: { gold: 800, silver: 450, bronze: 200 } },
    kickstart: { label: '🏍️ Kickstart', pattern: 'figure8', radius: 55, laps: 2, vehicle: ['sportsBike', 'motorcycleCourier', 'sidecarBike'], goldMs: 85000, silverMs: 140000, pay: { gold: 900, silver: 500, bronze: 220 } },
    dirtTrack: { label: '🏎️ Dirt Track', pattern: 'zigzag', radius: 65, laps: 3, vehicle: ['rallyTruck', 'monsterTruck', 'duneBuggy'], goldMs: 95000, silverMs: 150000, pay: { gold: 1000, silver: 550, bronze: 250 } },
    bloodBowl: { label: '🩸 Blood Bowl', combat: true, durationMs: 90000, radius: 32, pay: 1200 },
};
export const STADIUM_CHECKPOINT_RADIUS = 9;
export const STADIUM_TIMEOUT_MS = 300000;
export const STADIUM_POINTS = 6;

/** Deterministic circuit around a centre; patterns differ per event. */
export function circuitPoints(pattern = 'oval', center = { x: 0, z: 0 }, radius = 60, count = STADIUM_POINTS) {
    const n = Math.max(3, Math.floor(Number(count) || STADIUM_POINTS));
    const r = Math.max(10, Number(radius) || 60);
    const cx = Number(center.x) || 0;
    const cz = Number(center.z) || 0;
    const pts = [];
    for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        let x = cx + Math.cos(t) * r;
        let z = cz + Math.sin(t) * r;
        if (pattern === 'figure8') {
            x = cx + Math.sin(t) * r;
            z = cz + Math.sin(t * 2) * r * 0.6;
        } else if (pattern === 'zigzag') {
            x = cx - r + (i / n) * r * 2;
            z = cz + (i % 2 ? r * 0.5 : -r * 0.5);
        }
        pts.push({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 });
    }
    return pts;
}

/** Stadium anchor: Kallang (the National Stadium area). */
export function stadiumPoint() {
    const s = MRTStations.find((m) => m.name === 'Kallang');
    return s ? { x: s.x, z: s.z, name: 'Kallang Stadium' } : null;
}

export function eventCircuit(eventId) {
    const ev = STADIUM_EVENTS[eventId];
    const center = stadiumPoint();
    if (!ev || !center) return [];
    return circuitPoints(ev.pattern, center, ev.radius);
}

/** Medal tier for a finish time, or null when over the bronze window. */
export function medalFor(eventId, ms) {
    const ev = STADIUM_EVENTS[eventId];
    if (!ev) return null;
    const t = Number(ms);
    if (!Number.isFinite(t) || t <= 0) return null;
    if (t <= ev.goldMs) return 'gold';
    if (t <= ev.silverMs) return 'silver';
    if (t <= STADIUM_TIMEOUT_MS) return 'bronze';
    return null;
}

/** Payout for a finish time (0 without a medal). */
export function eventPay(eventId, ms) {
    const ev = STADIUM_EVENTS[eventId];
    const medal = medalFor(eventId, ms);
    if (!ev || !medal) return 0;
    return ev.pay[medal] || 0;
}

export class StadiumSystem {
    constructor(game) {
        this.game = game;
        this.active = null; // { id, label, points, laps, stage, elapsed, earned }
        this.bests = {}; // eventId -> best ms
        this.completed = new Set(); // eventIds finished at least once
        this.hud = null;
        this._fields = null;
    }

    _player() { return this.game?.player; }
    _notify(title, body) { try { this.game?.showNotification?.(title, body); } catch (e) { /* ignore */ } }

    update(delta) {
        const dt = Math.max(0, Number(delta) || 0);
        const a = this.active;
        if (!a) return;
        a.elapsed += dt;
        const p = this._player();
        if (!p) return;
        if (a.combat) {
            const center = stadiumPoint();
            const out = center && p.position ? Math.hypot(p.position.x - center.x, p.position.z - center.z) : 0;
            if (out > a.radius) { this.fail('You left the arena.'); return; }
            const stars = a.elapsed >= 60 ? 5 : a.elapsed >= 30 ? 4 : 3;
            if (stars !== this._stars) { this._stars = stars; this.game?.wantedSystem?.setWanted?.(stars); }
            if (a.elapsed * 1000 >= a.durationMs) { this.finish(); return; }
            this._renderHUD();
            return;
        }
        if (a.elapsed * 1000 > STADIUM_TIMEOUT_MS) { this.fail('Timed out.'); return; }
        if (!p.isInVehicle) { this.fail('You left the vehicle.'); return; }
        const pos = p.currentVehicle?.position || p.position;
        if (!pos) return;
        const pt = a.points[a.stage % a.points.length];
        if (pt && Math.hypot(pos.x - pt.x, pos.z - pt.z) < STADIUM_CHECKPOINT_RADIUS) {
            a.stage++;
            if (a.stage >= a.points.length * a.laps) { this.finish(); return; }
            try { this.game?.audioManager?.playCheckpoint?.(); } catch (e) { /* ignore */ }
        }
        this._renderHUD();
    }

    start(eventId) {
        const ev = STADIUM_EVENTS[eventId];
        if (!ev || this.active) return false;
        const p = this._player();
        const center = stadiumPoint();
        if (ev.combat) {
            if (!p) return false;
            if (p.isInVehicle) { this._notify(ev.label, 'Step out of the vehicle first.'); return false; }
            if (!center) return false;
            if (p.position) { p.position.x = center.x; p.position.z = center.z; p.position.y = 1; }
            this._stars = 3;
            try { this.game?.wantedSystem?.setWanted?.(3); } catch (e) { /* ignore */ }
            this.active = { id: eventId, label: ev.label, combat: true, radius: ev.radius, durationMs: ev.durationMs, elapsed: 0, points: [], laps: 0, stage: 0 };
            this._notify(`${ev.label} STARTED`, `Survive ${Math.round(ev.durationMs / 1000)}s inside the Kallang ring. The heat rises every 30s.`);
            return true;
        }
        if (!p?.isInVehicle) { this._notify(ev.label, 'Enter a vehicle first.'); return false; }
        const type = normalizeVehicleType(p.currentVehicle?.userData?.type);
        if (!ev.vehicle.includes(type)) {
            this._notify(ev.label, `Needs one of: ${ev.vehicle.join(', ')}.`);
            return false;
        }
        const points = eventCircuit(eventId);
        if (!points.length) return false;
        this.active = { id: eventId, label: ev.label, points, laps: ev.laps, stage: 0, elapsed: 0, earned: 0 };
        this._notify(`${ev.label} STARTED`, `${ev.laps} laps around ${stadiumPoint().name}. Reach every glowing checkpoint.`);
        return true;
    }

    finish() {
        const a = this.active;
        if (!a) return null;
        const ev = STADIUM_EVENTS[a.id] || {};
        const ms = Math.round(a.elapsed * 1000);
        const medal = ev.combat ? 'survived' : medalFor(a.id, ms);
        const pay = ev.combat ? (ev.pay || 0) : eventPay(a.id, ms);
        this.active = null;
        this.completed.add(a.id);
        if (!ev.combat && (!this.bests[a.id] || ms < this.bests[a.id])) this.bests[a.id] = ms;
        if (ev.combat) {
            try { this.game?.wantedSystem?.clearWanted?.(); } catch (e) { /* ignore */ }
            this._stars = 0;
        }
        const p = this._player();
        if (p && pay) p.money = (p.money || 0) + pay;
        try { this.game?.audioManager?.playMissionComplete?.(); } catch (e) { /* ignore */ }
        this._notify('🏟️ STADIUM FINISH', `${a.label} ${medal ? String(medal).toUpperCase() : 'finished'} in ${(ms / 1000).toFixed(1)}s — +SGD ${pay}.` + (ev.combat ? '' : ` Best: ${(this.bests[a.id] / 1000).toFixed(1)}s.`));
        this._save();
        this._renderHUD(true);
        return { ms, medal, pay };
    }

    fail(reason) {
        const a = this.active;
        if (!a) return;
        this.active = null;
        if (STADIUM_EVENTS[a.id]?.combat) {
            try { this.game?.wantedSystem?.clearWanted?.(); } catch (e) { /* ignore */ }
            this._stars = 0;
        }
        this._notify('❌ Stadium event ended', reason);
        this._renderHUD(true);
    }

    serialize() {
        return { bests: { ...this.bests }, completed: [...this.completed] };
    }

    restore(data) {
        if (!data || typeof data !== 'object') return false;
        const bests = data.bests || {};
        for (const id of Object.keys(STADIUM_EVENTS)) {
            const ms = Number(bests[id]);
            if (Number.isFinite(ms) && ms > 0) this.bests[id] = ms;
        }
        if (Array.isArray(data.completed)) {
            this.completed = new Set(data.completed.filter((id) => STADIUM_EVENTS[id]));
        }
        return true;
    }

    _save() { try { this.game?.saveSystem?.save?.(); } catch (e) { /* ignore */ } }

    _renderHUD(force = false) {
        if (typeof document === 'undefined') return;
        const a = this.active;
        if (!a) {
            if (this.hud) { this.hud.remove(); this.hud = null; this._fields = null; }
            return;
        }
        if (!this.hud) {
            const el = document.createElement('div');
            el.id = 'stadium-hud';
            el.style.cssText = 'position:fixed;left:calc(12px + env(safe-area-inset-left));top:calc(178px + env(safe-area-inset-top));z-index:1001;width:min(240px,calc(100vw - 24px));padding:10px 12px;border:1px solid rgba(255,255,255,.16);border-radius:10px;background:linear-gradient(180deg,rgba(10,18,28,.88),rgba(5,9,16,.88));color:#eef4fb;font:13px/1.5 Arial,Helvetica,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.38);';
            el.innerHTML = '<div data-field="title" style="font-weight:800"></div>'
                + '<div data-field="lap" style="color:#f2c94c"></div>'
                + '<div data-field="time" style="color:#ffcf6d;font-variant-numeric:tabular-nums"></div>';
            document.body.appendChild(el);
            this.hud = el;
            this._fields = {
                title: el.querySelector('[data-field="title"]'),
                lap: el.querySelector('[data-field="lap"]'),
                time: el.querySelector('[data-field="time"]'),
            };
            force = true;
        }
        const lap = Math.min(a.laps, Math.floor(a.stage / a.points.length) + 1);
        this._fields.title.textContent = a.label;
        if (a.combat) {
            this._fields.lap.textContent = `Survive ${Math.max(0, Math.ceil(a.durationMs / 1000 - a.elapsed))}s · ${this._stars || 3}★ heat`;
        } else {
            this._fields.lap.textContent = `Lap ${lap}/${a.laps} · checkpoint ${(a.stage % a.points.length) + 1}/${a.points.length}`;
        }
        this._fields.time.textContent = `${(a.elapsed).toFixed(1)}s`;
    }
}
