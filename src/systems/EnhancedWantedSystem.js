import * as THREE from 'three';
import { disguiseDecayMultiplier } from './DisguiseStealthSystem.js';
import { disposeOwnedVehicle } from '../improvements/SingaporeVehicles.js'; // v4.107
/**
 * Enhanced Wanted System - Based on neon-mayhem
 * Heat-based with witnessing, escalation, cooling
 */

// v4.206 GTA7 traffic-ai.md IDM (Treiber et al.): closed-form car-following
// accel. Params per doc: T~1.3s headway, s0~2m jam gap (surface-to-surface),
// a~1.5, b~2.5, delta=4. Pure/unit-tested.
export function idmAccel(v, v0, leaderV, gap, P = {}) {
    const a = P.a ?? 1.5, b = P.b ?? 2.5, T = P.T ?? 1.3, s0 = P.s0 ?? 2;
    const sStar = s0 + Math.max(0, v * T + (v * (v - leaderV)) / (2 * Math.sqrt(a * b)));
    const s = Math.max(gap, 0.1);
    return a * (1 - Math.pow(v / Math.max(v0, 0.1), 4) - Math.pow(sStar / s, 2));
}

// v4.199 GTA7 drivePolice helpers (Vehicles.ts/math.ts verbatim formulas):
// pursuit w=1.0 toward lead point, separation w=1.7 within 14m (inv-sq).
// v4.199 GTA7 exact (core/math.ts): can still stop within gap at decel;
// damp-rate approach used for AI cruise/brake blending (AITrafficSystem).
export function safeApproachSpeedFor(gap, decel) {
    return Math.sqrt(2 * decel * Math.max(0, gap));
}
export function approachRate(current, target, rate, dt) {
    return (current || 0) + (target - (current || 0)) * (1 - Math.exp(-rate * Math.max(0, dt || 0)));
}
// v4.207 roadblock placement (GTA7 police-chase-ai punch-list): line of
// cruisers 38m ahead of the quarry, nose toward the player. Pure/tested.
export function roadblockPositions(px, pz, vx, vz) {
    const sp = Math.hypot(vx || 0, vz || 0);
    const dx = sp > 0.5 ? vx / sp : 0, dz = sp > 0.5 ? vz / sp : -1;
    const cx = px + dx * 38, cz = pz + dz * 38;
    const ry = Math.atan2(dz, -dx); // nose +X convention, facing back at player
    return [-6, 0, 6].map(lat => ({ x: cx + (-dz) * lat, z: cz + dx * lat, ry }));
}

export function pursuitSpeedFor(gap, base, max, gain) {
    return Math.min(max, base + Math.max(0, gap) * gain);
}
export function leadTimeFor(gap, pursuerSpeed, targetSpeed, maxLead) {
    return Math.min(maxLead, gap / Math.max(1e-3, pursuerSpeed + targetSpeed));
}
export function policeSteerDir(px, pz, tx, tz, tvx, tvz, lead, others) {
    let dx = tx + tvx * lead - px;
    let dz = tz + tvz * lead - pz;
    const pl = Math.hypot(dx, dz) || 1e-3;
    dx = (dx / pl) * 1.0; dz = (dz / pl) * 1.0;
    let sx = 0, sz = 0;
    for (const o of others || []) {
        const op = o?.mesh?.position || o?.position || o;
        if (!op || op.x === undefined) continue;
        const ax = px - op.x, az = pz - op.z;
        const d = Math.hypot(ax, az);
        if (d > 1e-3 && d < 14) { sx += ax / (d * d); sz += az / (d * d); }
    }
    const sl = Math.hypot(sx, sz);
    if (sl > 1e-3) { dx += (sx / sl) * 1.7; dz += (sz / sl) * 1.7; }
    const cl = Math.hypot(dx, dz) || 1e-3;
    return { x: dx / cl, z: dz / cl };
}

// v4.198 GTA7-exact cooling: hold while seen; after 4s unseen grace,
// decay 11 heat/s (0-100 scale). Pure/unit-tested.
export function heatDecayFor(seenNow, unseenSec, delta) {
    if (seenNow) return 0;
    return unseenSec > 4 ? 11 * (delta || 0) : 0;
}

/** How far the police can see you: darkness and a disguise both shrink it
 *  (Manhunt-style concealment). */
export function policeSightRadius(base = 60, { nighttime = false, disguised = false } = {}) {
    const n = Number(base);
    let r = Number.isFinite(n) ? Math.max(0, n) : 60;
    if (nighttime) r *= 0.7;
    if (disguised) r *= 0.85;
    return Math.round(r * 10) / 10;
}

/** Heat lost by ramming a police unit at an impact damage (NFS pursuit breaker). */
export function pursuitBreakerHeat(damage = 0) {
    const d = Math.max(0, Number(damage) || 0);
    if (d <= 0) return 0;
    return Math.min(25, Math.max(5, Math.round(d)));
}

// v4.196: pure sight/cooling helpers. lastSeen is sim-ms; 0 = never seen.
export function isSeenRecently(nowMs, lastSeenMs, windowSec = 2) {
    return (lastSeenMs || 0) > 0 && ((nowMs - lastSeenMs) / 1000) < windowSec;
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// True when any police unit is within sight range of (tx,tz). Units may be
// live {mesh:{position}} entries or plain {x,z} fixtures (tests).
export function anyPoliceSees(units, tx, tz, range = 60) {
    if (!units?.length || tx === undefined || tz === undefined) return false;
    const r2 = range * range;
    for (const u of units) {
        const p = u?.mesh?.position || u?.position || u;
        if (!p || p.x === undefined) continue;
        const dx = p.x - tx, dz = p.z - tz;
        if (dx * dx + dz * dz < r2) return true;
    }
    return false;
}

export class EnhancedWantedSystem {
    constructor(game) {
        this.game = game;
        this.heat = 0;
        this.maxHeat = 900; // Argon-games port: 0-900 heat scale (replaces 0-100 v4.198)
        this.lastCrime = -99;
        this.lastSeen = (this._simNowMs || 0); // v4.196 stamp
        this.peak = 0;
        
        // Thresholds for star levels: argon-games heat→stars, 0-6.
        // 6th tier added at floor ~800 (true 6★ — Argon caps at 5 in code despite README claim).
        this.thresholds = [0, 100, 220, 360, 520, 700, 800];
        this.maxStars = 6;
        
        // Heat values for crimes — rescaled ×9 from 0-100 v4.198 to 0-900 argon scale.
        this.crimeHeat = {
            hit_ped: 144,   // was 16
            kill_ped: 630,  // was 70
            jack: 522,      // was 58
            shoot_car: 162, // was 18
            hit_car: 45,    // was 5
            kill_cop: 900,  // was 170 → clamped to max (6★)
            steal_police: 675, // was 75
            hit_cop_car: 234,  // was 26
            speeding: 90,   // was 10
            running_red: 270,  // was 30
            shooting: 450,  // was 50
            robbery: 720,   // was 80
        };
        
        // Crimes that always draw heat even unwitnessed
        this.alwaysHeat = { kill_cop: 1, steal_police: 1 };
        
        // Per-victim crimes
        this.perVictim = { kill_ped: 1, kill_cop: 1 };
        
        this.crimeCooldown = {};
        this.roadblocks = [];
        this.spikes = [];
        this.helicopter = null;
        this.announcedArmy = false;
        this.pendingCalls = []; // witness phone-call reports (Port Calloway-inspired)
        
        // Argon-games pursuit / escape / cop-takedown model (0-900 heat, true 6★).
        this.callbacks = {};                          // callback-DI wiring (see main.js)
        this.copsRequired = 0;                        // takedown quota for current star level
        this.copsWrecked = 0;                         // cops wrecked this star level
        this.totalCopsWrecked = 0;                    // lifetime total
        this.escapeTimer = 0;                         // escape countdown (seconds)
        this.escapeDuration = 0;                      // escape duration based on stars
        this.pursuitSpawnGraceTimer = 0;              // grace before pursuit units spawn
        this.copsSpawnedForCurrentStar = 0;           // pursuit units spawned this star
        this.isEvading = false;                       // player is actively evading (unseen)
        
        this.setupUI();
    }
    
    setupUI() {
        this.ui = document.createElement('div');
        this.ui.id = 'wanted-ui-enhanced';
        this.ui.className = 'ss-wanted';
        this.ui.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            display: flex;
            gap: 4px;
            z-index: 1000;
            pointer-events: none;
        `;
        document.body.appendChild(this.ui);
        this.updateUI();
    }
    
    updateUI() {
        this.ui.innerHTML = '';
        const stars = this.getStars();
        const searching = !!(this._searchingNotified && stars > 0);
        for (let i = 0; i < this.maxStars; i++) {
            const on = i < stars;
            const color = on ? (searching ? '#9ca3af' : '#f5f7fa') : 'rgba(255,255,255,0.22)';
            const glow = on ? (searching ? 'rgba(156,163,175,0.25)' : 'rgba(255,255,255,0.35)') : 'transparent';
            const star = document.createElement('div');
            star.style.cssText = `
                width: 26px;
                height: 26px;
                font-size: 20px;
                line-height: 26px;
                text-align: center;
                color: ${color};
                text-shadow: 0 0 10px ${glow};
                transition: color 0.2s, text-shadow 0.2s;
                opacity: ${searching && on ? '0.65' : '1'};
            `;
            star.textContent = '★';
            this.ui.appendChild(star);
        }
    }
    
    // Check if crime is witnessed
    isWitnessed(pos) {
        return !!this._findWitness(pos, 1.0);
    }

    _findWitness(pos, vis = 1.0) {
        const peds = this.game.world?.peds || [];
        if (!pos) return null;
        // Port Calloway-inspired: rain/fog reduces how far witnesses can see crimes.
        const weather = this.game?.weatherSystem;
        let weatherVis = 1.0;
        if (weather?.isRaining) weatherVis *= 0.75;
        if (weather?.isWet && !weather?.isRaining) weatherVis *= 0.9;
        for (let i = 0; i < peds.length; i++) {
            const p = peds[i];
            if (!p || p.dead) continue;
            const ppos = p.pos || p.position;
            if (!ppos) continue;
            const range = (p.isCop ? 95 : 32) * vis * weatherVis;
            const dist = Math.hypot(ppos.x - pos.x, (ppos.z ?? 0) - (pos.z ?? 0));
            if (dist < range) return p;
        }
        return null;
    }

    // Civilian who saw from farther away can phone it in (Port Calloway-inspired).
    _findPhoneWitness(pos) {
        const peds = this.game.world?.peds || [];
        if (!pos) return null;
        let best = null, bestD = 70;
        for (let i = 0; i < peds.length; i++) {
            const p = peds[i];
            if (!p || p.dead || p.isCop || p.phoneCall) continue;
            const ppos = p.pos || p.position;
            if (!ppos) continue;
            const d = Math.hypot(ppos.x - pos.x, (ppos.z ?? 0) - (pos.z ?? 0));
            if (d >= 32 && d < bestD) { best = p; bestD = d; }
        }
        return best;
    }

    _queueWitnessCall(type, pos, witness) {
        if (!witness || !pos) return false;
        this.pendingCalls = this.pendingCalls || [];
        if (this.pendingCalls.length >= 2) return false;
        // Avoid duplicate calls for same witness/crime window.
        if (this.pendingCalls.some(c => c.witness === witness)) return false;
        const now = (this._simNowMs || 0);
        const call = { type, x: pos.x, z: pos.z ?? 0, witness, t: 3.5, total: 3.5, startedAt: now };
        witness.phoneCall = call;
        this.pendingCalls.push(call);
        if (this.game?.showNotification) this.game.showNotification('📱 WITNESS', 'Someone saw that... and is calling the police!');
        try { this.game?.gtaSystems?.instantReplay?.markEvent?.('witness_call_queued', { type }); } catch (e) { /* ignore */ }
        return true;
    }

    _updateWitnessCalls(delta) {
        const calls = this.pendingCalls || [];
        if (!calls.length) return;
        for (let i = calls.length - 1; i >= 0; i--) {
            const c = calls[i];
            const w = c.witness;
            const wpos = w?.pos || w?.position;
            const ppos = this.game?.player?.currentVehicle?.position || this.game?.player?.position;
            // Cancel if witness is gone/dead or too far from crime location.
            const witnessGone = !w || w.dead;
            const witnessMovedFar = wpos ? Math.hypot(wpos.x - c.x, (wpos.z ?? 0) - c.z) > 95 : false;
            if (witnessGone || witnessMovedFar) {
                if (w) w.phoneCall = null;
                calls.splice(i, 1);
                continue;
            }
            // If player gets close and intimidates (very close), chance to scare off.
            if (ppos && Math.hypot(ppos.x - c.x, (ppos.z ?? 0) - c.z) < 10) {
                c.t += delta * 0.5; // proximity delays the call a bit
            }
            c.t -= delta;
            if (c.t <= 0) {
                if (w) w.phoneCall = null;
                calls.splice(i, 1);
                // Call completed: report crime as phoned in (reduced heat share).
                this._applyCrimeHeat(c.type, { x: c.x, y: 0, z: c.z }, 0.6, true);
            }
        }
    }

    _applyCrimeHeat(type, pos, gainScale = 1, phonedIn = false) {
        const now = (this._simNowMs || 0);
        this.crimeCooldown[type] = now;
        this.lastCrime = now;
        const before = this.getStars();
        const gain = (this.crimeHeat[type] || 20) * (1 + before * 0.10) * gainScale;
        this.heat = Math.min(this.maxHeat, this.heat + gain);
        if (type === 'kill_cop') this.heat = Math.max(this.heat, this.thresholds[2] + 10);
        if (type === 'steal_police') this.heat = Math.max(this.heat, this.thresholds[1] + 5);
        const capStar = Math.max(type === 'kill_cop' ? 2 : 0, Math.min(5, before + 1));
        if (capStar < 5) this.heat = Math.min(this.heat, this.thresholds[capStar + 1] - 8);
        this.lastSeen = (this._simNowMs || 0);
        if (this.heat > 0) this._wasWanted = true;
        this._searchingNotified = false; // new crime/sighting breaks police-searching state
        const after = this.getStars();
        this.peak = Math.max(this.peak || 0, after);
        if (after > before && this.game?.showNotification) {
            const msg = after >= 5 ? 'MOST WANTED! 5 stars — SAF forces inbound!' : `Wanted level: ${after} stars`;
            this.game?.showNotification(after >= 5 ? '🚨 MOST WANTED' : '🚨 WANTED', msg);
        }
        if (after > before) {
            this._dispatchT = Math.min(this._dispatchT ?? 6, 2); // prompt dispatch on escalation
            try { this.game?.gtaSystems?.instantReplay?.markEvent?.('wanted_star', { from: before, to: after }); } catch (e) { /* ignore */ }
        }
        if (after >= 3) this.spawnHelicopter();
        if (after >= 4) this.setupRoadblocks();
        if (after >= 5) this.spawnArmy();
        this.updateUI();
        this.spawnPoliceResponse();
        if (phonedIn && this.game?.showNotification) {
            this.game?.showNotification('📞 999 CALL', 'A witness reported the crime to police.');
        }
        if (phonedIn) {
            try { this.game?.gtaSystems?.instantReplay?.markEvent?.('witness_call', { type }); } catch (e) { /* ignore */ }
        }
        return true;
    }
    
    // Report a crime
    reportCrime(type, pos) {
        if (!this.game.player || this.game.player.state !== 'alive') return false;
        
        const now = (this._simNowMs || 0);
        if (!this.perVictim[type] && this.crimeCooldown[type] && now - this.crimeCooldown[type] < 1200) return false;

        if (this.alwaysHeat[type] || this.isWitnessed(pos)) {
            return this._applyCrimeHeat(type, pos, 1, false);
        }

        // Not directly witnessed: a farther civilian may phone it in after a delay.
        const witness = this._findPhoneWitness(pos);
        if (witness) return this._queueWitnessCall(type, pos, witness);
        // 25nyak-inspired: petty crime can go unseen; give rare quiet feedback (no heat).
        if (this.heat <= 0) {
            const petty = (this.crimeHeat[type] || 20) <= 20;
            if (petty) {
                try { const st = this.game?.gtaSystems?.standard?.stats; if (st) st.crimesDodged = (st.crimesDodged || 0) + 1; } catch (e) { /* ignore */ }
                try { this.game?.gtaSystems?.dailyChallenges?.addProgress?.('crimes_dodged', 1); } catch (e) { /* ignore */ }
            }
            const nowMs = (this._simNowMs || 0);
            if ((nowMs - (this._lastNoWitnessNotifyMs || 0)) > 8000) {
                this._lastNoWitnessNotifyMs = nowMs;
                if (this.game?.showNotification) this.game.showNotification('👀 NO WITNESSES', 'Nobody reported that.');
                try { this.game?.gtaSystems?.instantReplay?.markEvent?.('no_witness', { type, petty }); } catch (e) { /* ignore */ }
            }
        }
        return false;
    }

    // Legacy WantedSystem compatibility (v4.16). The game wires this
    // Enhanced system, but older callers (VehicleTheft.startSteal, Combat,
    // Consequence, PhoneCall, RandomEvents) still invoke the old
    // commitCrime(type, severity) API and threw
    // "commitCrime is not a function" at runtime (desktop CDP smoke, KeyE
    // vehicle steal). Map legacy crime names onto the heat table and reuse
    // reportCrime so witness/cooldown/star-cap rules stay in one place;
    // when unwitnessed (reportCrime adds nothing) apply the mapped heat
    // directly, since those legacy callers committed the crime regardless.
    commitCrime(crimeType, severity = 1) {
        const legacyMap = { theft: 'jack', murder: 'kill_ped', drug_trafficking: 'robbery', general: 'robbery' };
        const type = legacyMap[crimeType] || crimeType;
        const pos = this.game?.player?.position;
        const beforeHeat = this.heat;
        const handled = this.reportCrime(type, pos);
        if (handled || this.heat !== beforeHeat) return;
        // Legacy fallback: unwitnessed crimes still count for these callers.
        this._applyCrimeHeat(type, pos, Math.max(1, severity || 1), false);
    }

    // Legacy addHeat(amount): literal heat points, matching
    // SingaporeRealismSystem.addHeat semantics (Disguise cover-blown,
    // SmartNation intrusion-detected callers). Previously threw TypeError.
    addHeat(amount) {
        const before = this.getStars();
        this.heat = Math.min(this.maxHeat, this.heat + (amount || 0));
        this.lastCrime = (this._simNowMs || 0);
        this.lastSeen = (this._simNowMs || 0);
        if (this.heat > 0) this._wasWanted = true;
        this._searchingNotified = false; // new heat breaks police-searching state
        const after = this.getStars();
        this.peak = Math.max(this.peak || 0, after);
        if (after > before) this._dispatchT = Math.min(this._dispatchT ?? 6, 2);
        if (after > before && this.game?.showNotification) {
            const msg = after >= 5 ? 'MOST WANTED! 5 stars — SAF forces inbound!' : `Wanted level: ${after} stars`;
            this.game?.showNotification(after >= 5 ? '🚨 MOST WANTED' : '🚨 WANTED', msg);
        }
        if (after > before) {
            try { this.game?.gtaSystems?.instantReplay?.markEvent?.('wanted_star', { from: before, to: after }); } catch (e) { /* ignore */ }
        }
        if (after >= 3) this.spawnHelicopter();
        if (after >= 4) this.setupRoadblocks();
        if (after >= 5) this.spawnArmy();
        this.updateUI();
        if (this.heat > 0) this.spawnPoliceResponse();
    }

    // Legacy getHeat() (NPCLivingWorld suspicion checks). Previously threw.
    getHeat() {
        return this.heat;
    }

    // Legacy wantedLevel/level accessors (SaveSystem persistence,
    // ControllerSupport light bar). Derived from heat so saves round-trip.
    get wantedLevel() { return this.getStars(); }
    set wantedLevel(n) { this.setWanted(n); }
    get level() { return this.getStars(); }
    set level(n) { this.setWanted(n); }

    // Note gunfire
    noteGunfire(pos) {
        if (!this.game.player || this.game.player.state !== 'alive') return;
        
        const now = (this._simNowMs || 0);
        if (this.crimeCooldown.gunfire && now - this.crimeCooldown.gunfire < 2500) return;
        
        // Check if anyone nearby heard it
        const peds = this.game.world?.peds || [];
        let heard = false;
        for (let i = 0; i < peds.length; i++) {
            if (!peds[i].dead) {
                const dist = Math.sqrt((peds[i].pos.x - pos.x) ** 2 + (peds[i].pos.z - pos.z) ** 2);
                if (dist < 40) { heard = true; break; }
            }
        }
        if (!heard) return;
        
        this.crimeCooldown.gunfire = now;
        this.lastCrime = now;
        
        const before = this.getStars();
        this.heat = Math.max(this.heat + 12 * (1 + before * 0.10), this.thresholds[1] + 5); // v4.198 rescaled to 0-100 heat (was 55)
        this.heat = Math.min(this.maxHeat, this.heat);
        this.lastSeen = (this._simNowMs || 0); // v4.196 stamp (was =0: seenRecently could never fire)
        
        if (this.getStars() > before) {
            const after = this.getStars();
            if (this.game?.showNotification) {
                const msg = after >= 5 ? 'MOST WANTED! 5 stars — SAF forces inbound!' : `Wanted level: ${after} stars`;
                this.game?.showNotification(after >= 5 ? '🚨 MOST WANTED' : '🚨 WANTED', msg);
            }
            try { this.game?.gtaSystems?.instantReplay?.markEvent?.('wanted_star', { from: before, to: after }); } catch (e) { /* ignore */ }
        }
        
        this.updateUI();
    }
    
    // Set wanted level manually
    setWanted(n, opts = {}) {
        n = Math.max(0, Math.min(this.maxStars, Math.floor(n)));
        const silent = !!opts.silent;
        const peakBeforeClear = this.peak || 0;
        if (n === 0) this.peak = 0;
        this.heat = n === 0 ? 0 : Math.min(this.maxHeat, this.thresholds[n] + 25); // v4.198 clamp to 0-100
        if (n > 0) {
            this.lastCrime = (this._simNowMs || 0);
            this.lastSeen = (this._simNowMs || 0); // v4.196 stamp (was =0: seenRecently could never fire)
            this._wasWanted = true;
            this.peak = Math.max(this.peak || 0, n);
        }
        if (this.game?.showNotification && !silent) {
            if (n === 0) this.game?.showNotification('✅ WANTED CLEARED', peakBeforeClear > 0 ? `Escaped ${peakBeforeClear}-star heat.` : 'You escaped the heat.');
            else {
                const msg = n >= 5 ? 'MOST WANTED! 5 stars — SAF forces inbound!' : `Wanted level: ${n} stars`;
                this.game?.showNotification(n >= 5 ? '🚨 MOST WANTED' : '🚨 WANTED', msg);
            }
        }
        // DualSense haptic feedback on wanted level
        if (this.game.controllerSupport?.isDualSense && n > 0) {
            this.game.controllerSupport.triggerWantedLevelHaptic(n);
        }
        if (n === 0) {
            const wasWanted = !!this._wasWanted;
            this._wasWanted = false;
            this._searchingNotified = false;
            this._marineNotified = false;
            this.announcedArmy = false;
            this.searchPos = null;
            this._searchRadius = 20;
            this._dispatchT = 6;
            this._lastDisguiseSwapMs = 0; // gta7-js inspired: reset swap-cooldown on clear
            this._lastNoWitnessNotifyMs = 0;
            try { this.game?.gtaSystems?.instantReplay?.markEvent?.(silent ? 'wanted_cleared_silent' : 'wanted_cleared', { peak: peakBeforeClear, silent }); } catch (e) { /* ignore */ }
            try {
                if (!silent && wasWanted) {
                    this.game?.gtaSystems?.dailyChallenges?.addProgress?.('evade_wanted', 1);
                    try { const st = this.game?.gtaSystems?.standard?.stats; if (st) st.evades = (st.evades || 0) + 1; } catch (e) { /* ignore */ }
                    // Max Payne/Sleeping Dogs-inspired: successful escape gives a small second-wind recovery.
                    const p = this.game?.player;
                    if (p && (p.health || 0) > 0 && (p.health || 0) < (p.maxHealth || 100)) {
                        p.health = Math.min((p.maxHealth || 100), (p.health || 0) + 10);
                    }
                    // GTA-style escape reward: surviving higher heat pays a small bounty bonus.
                    if (peakBeforeClear >= 2) {
                        const bounty = peakBeforeClear * 50;
                        if (p) p.money = (p.money || 0) + bounty;
                        try { this.game?.gtaSystems?.instantReplay?.markEvent?.('evade_reward', { peak: peakBeforeClear, bounty }); } catch (e) { /* ignore */ }
                    }
                }
            } catch (e) { /* ignore */ }
        }
        this.updateUI();
        if (n === 0) this.clearCops();
        this._syncChaseMusic();
    }

    // Argon-games port: heat→stars helper, extended to true 6★ (floor ~800).
    // Mirrors argon _heatToStars but with the 6th tier at threshold[6] = 800.
    _heatToStars(heat) {
        const h = Math.max(0, Number(heat) || 0);
        if (h < this.thresholds[1]) return 0;
        if (h < this.thresholds[2]) return 1;
        if (h < this.thresholds[3]) return 2;
        if (h < this.thresholds[4]) return 3;
        if (h < this.thresholds[5]) return 4;
        if (h < this.thresholds[6]) return 5;
        return 6;
    }

    // Argon-games cop-takedown: wreck a pursued police vehicle, mark it with a
    // red X, bump takedown counters, and escalate wanted level if at zero.
    _wreckPoliceVehicle(cop, reason = 'COP TAKEDOWN!') {
        if (!cop || cop.isWrecked) return false;
        cop.isWrecked = true;
        cop.isPursuitCop = false;
        // Dramatic wreck silhouette: tilt body slightly
        if (cop.mesh) {
            cop.mesh.rotation.z = (Math.random() < 0.5 ? 1 : -1) * 0.14;
        }
        // Update Grand Theft Argon cop-takedown counters
        const stars = this.wantedStars || this.getStars();
        if (stars === 0) {
            this.setWantedStars(1);
        }
        this.copsWrecked = (this.copsWrecked || 0) + 1;
        this.totalCopsWrecked = (this.totalCopsWrecked || 0) + 1;
        this.callbacks.onCallout?.(reason, 'COP WRECKED', '#ff3030');
        try { this.game?.gtaSystems?.instantReplay?.markEvent?.('cop_takedown', { stars: this.getStars() }); } catch (e) { /* ignore */ }
        return true;
    }

    // Argon-games setWantedStars(stars): clamps to maxStars (now 6 → true 6★),
    // sets heat to the floor of the new star tier, runs the takedown quota,
    // escape timer and callback-driven callouts/sound/HUD.
    setWantedStars(stars) {
        const clamped = clamp(Math.round(stars), 0, this.maxStars);
        const prev = this.wantedStars || this.getStars();
        this.wantedStars = clamped;

        if (clamped === 0) {
            this.wantedHeat = 0;
            this.copsRequired = 0;
            this.copsWrecked = 0;
            this.copsSpawnedForCurrentStar = 0;
            this.escapeTimer = 0;
            this.escapeProgress = 0;
            this.isEvading = false;
            this.pursuitSpawnGraceTimer = 0;
            if (this.helicopter) { this._disposeHelicopter(); this.helicopter = null; }
            this._clearRoadblocks();
            if (this.policeUnits) {
                for (const v of this.policeUnits) {
                    if (v && v.mesh && v.mesh !== this.game?.player?.currentVehicle) { v.isPursuitCop = false; }
                }
            }
        } else {
            const heatFloors = [0, 110, 230, 370, 530, 710, 810];
            this.wantedHeat = Math.max(this.wantedHeat || 0, heatFloors[clamped]);
            this.copsRequired = clamped;
            this.escapeDuration = clamped <= 1 ? 5.5 : clamped === 2 ? 7.0 : clamped === 3 ? 8.5 : clamped === 4 ? 10.0 : 12.0;
            this.escapeTimer = 0;
            this.escapeProgress = 0;
            this.isEvading = false;
            this.timeSinceLastCrime = 0;
            if (clamped !== prev) {
                this.copsWrecked = clamp(this.copsWrecked || 0, 0, Math.max(0, this.copsRequired - 1));
                this.copsSpawnedForCurrentStar = 0;
            }
            this.pursuitSpawnGraceTimer = 2.0;
            if (this.policeUnits) {
                for (const v of this.policeUnits) {
                    if (v && v.mesh && v !== this.game?.player?.currentVehicle && !v.isWrecked && !v.isExploded) { v.isPursuitCop = true; }
                }
            }
        }

        if (clamped !== prev) {
            this.callbacks.onWantedChange?.(this.getWantedHUDState());
            if (clamped > prev) {
                this.callbacks.onPlaySound?.('police_siren');
            }
        }
        return this.getWantedHUDState();
    }

    /** Drop heat directly (pursuit breakers); clears the wanted level at zero. */
    clearWanted(reason = 'cleared') {
        const hadStars = this.getStars() > 0;
        if (this.policeUnits) {
            for (const u of this.policeUnits) {
                if (u && u.mesh && u.mesh !== this.game?.player?.currentVehicle) { u.isPursuitCop = false; }
            }
        }
        const state = this.setWantedStars(0);
        if (hadStars && reason === 'escaped') {
            this.callbacks.onCallout?.('PURSUIT ESCAPED!', 'HEAT CLEARED', '#00e5ff');
            this.callbacks.onPursuitEscaped?.(state);
        }
        return state;
    }

    getWantedHUDState() {
        const stars = this.wantedStars || this.getStars();
        let activeCopsCount = 0;
        if (this.policeUnits) {
            for (const v of this.policeUnits) {
                if (v && !v.isWrecked && !v.isExploded && v !== this.game?.player?.currentVehicle && stars > 0) { activeCopsCount++; }
            }
        }
        return {
            stars,
            copsRequired: this.copsRequired || 0,
            copsWrecked: this.copsWrecked || 0,
            totalCopsWrecked: this.totalCopsWrecked || 0,
            activeCopsCount,
            heliActive: Boolean(stars >= 5 && this.helicopter?.mesh),
            isEvading: Boolean(stars > 0 && this.isEvading),
            escapeProgress: stars > 0 ? clamp(this.escapeTimer / this.escapeDuration, 0, 1) : 0,
        };
    }

    _syncChaseMusic() {
        try {
            const stars = this.getStars();
            const shouldPlay = stars >= 2 && !this.suspended;
            if (shouldPlay) {
                if (!this._chaseAudio) {
                    const a = new Audio('./audio/chase.mp3');
                    a.loop = true;
                    a.volume = 0.28;
                    a.preload = 'auto';
                    this._chaseAudio = a;
                }
                if (this._chaseAudio.paused) {
                    const p = this._chaseAudio.play();
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                }
            } else if (this._chaseAudio && !this._chaseAudio.paused) {
                this._chaseAudio.pause();
                this._chaseAudio.currentTime = 0;
            }
        } catch (_) { /* audio optional */ }
    }

    clearWanted(opts = {}) {
        const stars = this.getStars();
        this.setWanted(0, opts);
        this._syncChaseMusic();
        return stars;
    }
    
    clearCops() {
        this._syncChaseMusic();
        // Remove police units
        if (this.policeUnits) {
            this.policeUnits.forEach(unit => {
                if (unit.mesh) { disposeOwnedVehicle(unit.mesh); this.game?.scene?.remove(unit.mesh); } // v4.107
            });
        }
        this.policeUnits = [];
        this._disposeHelicopter();
        if (this.roadblocks) { // v4.207 dispose roadblock meshes too (was leaked)
            this.roadblocks.forEach(rb => {
                if (rb?.mesh) { disposeOwnedVehicle(rb.mesh); this.game?.scene?.remove(rb.mesh); }
            });
        }
        this.roadblocks = [];
        if (this.spikes?.length) {
            this.spikes.forEach(sp => {
                if (sp?.mesh) {
                    this.game?.scene?.remove(sp.mesh);
                    sp.mesh.traverse?.((m) => { m.geometry?.dispose?.(); if (m.material) { (Array.isArray(m.material)?m.material:[m.material]).forEach(mat=>mat?.dispose?.()); } });
                }
            });
        }
        this.spikes = [];
        if (this.pendingCalls) {
            this.pendingCalls.forEach(c => { if (c?.witness) c.witness.phoneCall = null; });
            this.pendingCalls = [];
        }
    }

    _disposeHelicopter() {
        try {
            const h = this.helicopter;
            if (h?.mesh) {
                if (h.spot) { h.spot.intensity = 0; }
                this.game?.scene?.remove(h.mesh);
                h.mesh.traverse((m) => {
                    if (m.geometry) m.geometry.dispose?.();
                    if (m.material) {
                        const mats = Array.isArray(m.material) ? m.material : [m.material];
                        mats.forEach(mat => mat?.dispose?.());
                    }
                });
            }
        } catch (e) { /* ignore */ }
        this.helicopter = null;
    }
    
    spawnPoliceResponse() {
        const stars = this.getStars();
        const unitsToSpawn = [0, 1, 2, 3, 4, 6, 6][stars] || 0;
        
        for (let i = 0; i < unitsToSpawn; i++) {
            if (!this.policeUnits) this.policeUnits = [];
            if (this.policeUnits.length < 20) {
                this.spawnPoliceUnit();
            }
        }
    }
    
    spawnPoliceUnit() {
        // Create police vehicle (simplified)
        const policeCar = this.game.createVehicle ? this.game.createVehicle('singaporePolice') : null;
        if (policeCar) {
            const angle = Math.random() * Math.PI * 2;
            const dist = 50 + Math.random() * 100;
            policeCar.position.set(
                this.game.player.position.x + Math.cos(angle) * dist,
                0.5,
                this.game.player.position.z + Math.sin(angle) * dist
            );
            if (!this.policeUnits) this.policeUnits = [];
            this.policeUnits.push({
                mesh: policeCar,
                target: this.game.player,
                speed: 25 + Math.random() * 10
            });
            this.game?.scene?.add(policeCar);
        }
    }
    
    spawnHelicopter() {
        if (this.helicopter?.mesh || this.helicopter?.active) return;
        try {
            const scene = this.game?.scene;
            const pl = this.game?.player;
            const tp = pl?.currentVehicle?.position || pl?.position;
            if (!scene || !tp) { this.helicopter = { active: true, pending: true }; return; }

            const g = new THREE.Group();
            g.name = 'PoliceHeli';
            const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1d2b45, metalness: 0.55, roughness: 0.4 });
            const darkMat = new THREE.MeshStandardMaterial({ color: 0x16213a, metalness: 0.5, roughness: 0.45 });
            const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.7, 4.6), bodyMat);
            body.position.y = 1.8; body.castShadow = true; g.add(body);
            const nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.2, 1.2), darkMat);
            nose.position.set(0, 1.6, 2.7); g.add(nose);
            const glass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 1.4), new THREE.MeshStandardMaterial({ color: 0x9fc0d8, emissive: 0x223344, metalness: 0.2, roughness: 0.2 }));
            glass.position.set(0, 2.35, 1.9); g.add(glass);
            const tail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 4.4), bodyMat);
            tail.position.set(0, 2.1, -4.2); g.add(tail);
            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 1.0), bodyMat);
            fin.position.set(0, 3.0, -6.0); g.add(fin);
            for (const sx of [-1.05, 1.05]) {
                const skid = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 4.0), new THREE.MeshStandardMaterial({ color: 0x2a2a2e }));
                skid.position.set(sx, 0.1, 0.4); g.add(skid);
                for (const sz of [1.4, -0.8]) {
                    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), new THREE.MeshStandardMaterial({ color: 0x2a2a2e }));
                    leg.position.set(sx, 0.6, sz); g.add(leg);
                }
            }
            const mainRotor = new THREE.Group();
            mainRotor.position.set(0, 2.95, 0.4);
            const bladeMat = new THREE.MeshStandardMaterial({ color: 0x15151a, transparent: true, opacity: 0.85 });
            const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 11), bladeMat);
            const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 11), bladeMat);
            b2.rotation.y = Math.PI / 2; mainRotor.add(b1, b2); g.add(mainRotor);
            const tailRotor = new THREE.Group();
            tailRotor.position.set(0.42, 2.6, -6.1);
            tailRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.2), bladeMat));
            g.add(tailRotor);
            const disc = new THREE.Mesh(new THREE.CircleGeometry(5.5, 24), new THREE.MeshBasicMaterial({ color: 0x2a2a30, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
            disc.rotation.x = -Math.PI / 2; disc.position.set(0, 2.98, 0.4); g.add(disc);
            // Searchlight (visual cone) + real spotlight
            const cone = new THREE.Mesh(new THREE.ConeGeometry(7, 26, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
            cone.position.set(0, -12, 2); g.add(cone);
            const spot = new THREE.SpotLight(0xfff2c0, 1.8, 140, Math.PI / 6, 0.4, 1);
            spot.position.set(0, 1.2, 2.2);
            spot.castShadow = false;
            g.add(spot); g.add(spot.target);
            spot.target.position.set(0, -40, 10);
            // Strobe (leonida-style red/blue police beacon)
            const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
            strobe.position.set(0, 3.2, -1.2);
            g.add(strobe);

            // Mark procedural visuals so an optional GLB model can replace them safely.
            for (const c of [body, nose, glass, tail, fin, mainRotor, tailRotor, disc]) c.userData.procHeli = true;
            g.children.forEach(c => { if (c !== cone && c !== spot && c !== spot.target && c !== strobe && c.type !== 'SpotLight') c.userData.procHeli = c.userData.procHeli || false; });
            // also mark skids/legs (added earlier in loop)
            g.children.forEach(c => { if (c.isMesh && c.geometry?.type === 'BoxGeometry' && c !== body && c !== nose && c !== glass && c !== tail && c !== fin && c !== strobe) c.userData.procHeli = true; });

            const angle = Math.random() * Math.PI * 2;
            const dist = 90 + Math.random() * 40;
            g.position.set(tp.x + Math.cos(angle) * dist, 45, tp.z + Math.sin(angle) * dist);
            scene.add(g);

            this.helicopter = {
                active: true,
                mesh: g,
                mainRotor,
                tailRotor,
                bladeMat,
                disc,
                spot,
                spotTarget: spot.target,
                strobe,
                orbitA: angle,
                speed: 18,
                shootT: 2.5,
                lastSeenMs: 0,
            };
            // Optional mined asset: swap procedural shell with GLB when available.
            this._tryLoadHeliModel(g);
            if (this.game?.showNotification) this.game.showNotification('🚁 POLICE HELI', 'Police helicopter deployed — stay out of sight!');
        } catch (e) {
            console.warn('Helicopter spawn failed', e);
            this.helicopter = { active: true, pending: true };
        }
    }

    _tryLoadHeliModel(group) {
        try {
            import('three/examples/jsm/loaders/GLTFLoader.js').then(({ GLTFLoader }) => {
                const loader = new GLTFLoader();
                loader.load('./models/police-heli-lod2.glb', (gltf) => {
                    try {
                        if (!group || !group.parent || group.userData.heliGlbLoaded) return;
                        const model = gltf?.scene;
                        if (!model) return;
                        // Normalize size/orientation for this scene's heli scale.
                        const box = new THREE.Box3().setFromObject(model);
                        const size = new THREE.Vector3();
                        box.getSize(size);
                        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
                        const scale = 7.5 / maxDim;
                        model.scale.setScalar(scale);
                        model.rotation.y = Math.PI;
                        // Center roughly on procedural body.
                        const center = new THREE.Vector3();
                        box.getCenter(center);
                        model.position.sub(center.multiplyScalar(scale));
                        model.position.y += 1.6;
                        model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
                        // Hide procedural shell/disc but keep functional light/cone/strobe/rotors.
                        group.traverse((o) => {
                            if (!o.isMesh) return;
                            if (o.geometry?.type === 'ConeGeometry') return; // spotlight cone
                            if (o.geometry?.type === 'SphereGeometry') return; // strobe
                            // keep rotor blades/disc-ish procedural bits? hide them too; GLB is the visual.
                            o.visible = false;
                        });
                        model.userData.heliModel = true;
                        group.add(model);
                        group.userData.heliGlbLoaded = true;
                    } catch (_) { /* keep procedural */ }
                }, undefined, () => { /* keep procedural */ });
            }).catch(() => { /* keep procedural */ });
        } catch (_) { /* keep procedural */ }
    }
    
    _updateHelicopter(delta, nowMs) {
        const h = this.helicopter;
        if (!h) return;
        const stars = this.getStars();
        if (stars < 3) { this._disposeHelicopter(); return; }
        if (!h.mesh) {
            // pending/invalid state: retry spawn occasionally
            if (!h._retryAt || nowMs >= h._retryAt) { h._retryAt = (nowMs || 0) + 1500; this.helicopter = null; this.spawnHelicopter(); }
            return;
        }
        const pl = this.game?.player;
        const tp = pl?.currentVehicle?.position || pl?.position;
        if (!tp) return;

        // Orbit above player (Port Calloway/OpenCity-inspired), with gentle bob.
        h.orbitA = (h.orbitA || 0) + delta * 0.45;
        const radius = stars >= 5 ? 22 : 28;
        const desiredY = Math.max(38, (tp.y || 0) + 28);
        const tx = tp.x + Math.sin(h.orbitA) * radius;
        const tz = tp.z + Math.cos(h.orbitA) * radius;
        const pos = h.mesh.position;
        // Smooth chase
        pos.x += (tx - pos.x) * Math.min(1, delta * 1.2);
        pos.z += (tz - pos.z) * Math.min(1, delta * 1.2);
        pos.y += (desiredY - pos.y) * Math.min(1, delta * 0.8);
        // Face player
        const lookA = Math.atan2(tp.x - pos.x, tp.z - pos.z);
        h.mesh.rotation.y = lookA;
        // Slight bank based on orbit
        h.mesh.rotation.z = Math.sin(h.orbitA * 1.3) * 0.08;
        h.mesh.rotation.x = -0.04;

        // Rotor spin
        const spin = delta * 20;
        if (h.mainRotor) h.mainRotor.rotation.y += spin;
        if (h.tailRotor) h.tailRotor.rotation.x += spin * 1.6;
        if (h.disc) h.disc.material.opacity = 0.18 + Math.abs(Math.sin((nowMs || 0) * 0.02)) * 0.06;
        // Police strobe (leonida-stories-3d inspired)
        if (h.strobe?.material) {
            const blink = Math.floor(((nowMs || 0) / 180)) % 2 === 0;
            h.strobe.material.color.setHex(blink ? 0xff3030 : 0x3050ff);
        }

        // Searchlight tracks player
        if (h.spot && h.spotTarget) {
            h.spotTarget.position.set(tp.x, (tp.y || 0) + 0.5, tp.z);
            h.spotTarget.updateMatrixWorld?.();
        }

        // Sight: heli sees over obstacles (simplified LOS from above) within range.
        const dx = tp.x - pos.x;
        const dz = tp.z - pos.z;
        const flatDist = Math.hypot(dx, dz);
        const canSee = flatDist < 120 && pos.y > (tp.y || 0) + 8;
        if (canSee) {
            this.lastSeen = nowMs || this.lastSeen;
            h.lastSeenMs = nowMs || 0;
            // At 4+ stars, helicopter spotlight pressure adds small heat if player lingers visible.
            if (stars >= 4) {
                h._pressureT = (h._pressureT || 0) + delta;
                if (h._pressureT > 4) {
                    h._pressureT = 0;
                    this.heat = Math.min(this.maxHeat, this.heat + 2); // gentle pressure, not a star jump
                    this.updateUI();
                }
            } else {
                h._pressureT = 0;
            }
        } else {
            h._pressureT = 0;
        }

        // Flavor: occasional radio callout when heli first reacquires.
        if (canSee && (!h._seenNotified || (nowMs - (h._seenNotifiedAt || 0) > 12000))) {
            h._seenNotified = true;
            h._seenNotifiedAt = nowMs || 0;
            if (this.game?.showNotification && stars >= 3) {
                this.game?.showNotification('🚁 SPOTLIGHT', 'Police helicopter has visual contact!');
            }
        } else if (!canSee && flatDist > 160) {
            h._seenNotified = false;
        }
    }

    // v4.207: real roadblocks (was a console.log stub): static cruisers
    // across the player's path ahead, 25s TTL, ram-able via car-car pass.
    setupRoadblocks() {
        try {
            if (this.roadblocks?.length) return;
            const pl = this.game?.player;
            const tp = pl?.currentVehicle?.position || pl?.position;
            if (!tp) return;
            let vx = 0, vz = 0;
            if (pl?.isInVehicle && pl.currentVehicle) {
                const sp = pl.currentVehicle.userData?.speed || 0;
                const ry = pl.currentVehicle.rotation?.y || 0;
                vx = -Math.sin(ry) * sp; vz = -Math.cos(ry) * sp;
            } else if (pl?.velocity) { vx = pl.velocity.x || 0; vz = pl.velocity.z || 0; }
            const spots = roadblockPositions(tp.x, tp.z, vx, vz);
            this.roadblocks = [];
            this.spikes = this.spikes || [];
            for (const s of spots) {
                const car = this.game.createVehicle ? this.game.createVehicle('singaporePolice') : null;
                if (!car) continue;
                car.position.set(s.x, 0.5, s.z);
                car.rotation.y = s.ry;
                this.game?.scene?.add(car);
                this.roadblocks.push({ mesh: car, ttl: 25 });
            }
            // Spike strip in front of roadblock (GTA-style) - slows player vehicle on contact.
            if (spots.length) {
                const mid = spots[1] || spots[0];
                const spd = Math.hypot(vx, vz);
                const dx = spd > 0.5 ? vx / spd : 0, dz = spd > 0.5 ? vz / spd : -1;
                const sx = mid.x - dx * 6, sz = mid.z - dz * 6;
                const strip = new THREE.Group();
                for (let i = -3; i <= 3; i++) {
                    const tooth = new THREE.Mesh(
                        new THREE.ConeGeometry(0.18, 0.35, 4),
                        new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.8, roughness: 0.25 })
                    );
                    tooth.position.set(i * 0.9, 0.18, 0);
                    strip.add(tooth);
                }
                const base = new THREE.Mesh(
                    new THREE.BoxGeometry(7.2, 0.08, 1.2),
                    new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.4, roughness: 0.7 })
                );
                base.position.y = 0.04;
                strip.add(base);
                strip.position.set(sx, 0, sz);
                strip.rotation.y = Math.atan2(dz, -dx);
                this.game?.scene?.add(strip);
                this.spikes.push({ mesh: strip, x: sx, z: sz, ttl: 25, used: false });
            }
            if (this.roadblocks.length && this.game?.showNotification) {
                this.game?.showNotification('🚧 ROADBLOCK', 'Roadblock ahead — spikes deployed!');
            }
            if (this.roadblocks.length) {
                try { this.game?.gtaSystems?.instantReplay?.markEvent?.('roadblock', { count: this.roadblocks.length, spikes: this.spikes?.length || 0 }); } catch (e) { /* ignore */ }
            }
        } catch (e) { /* ignore */ }
    }
    
    spawnArmy() {
        if (!this.announcedArmy) {
            this.announcedArmy = true;
            if (this.game?.showNotification) {
                this.game?.showNotification('🪖 ARMY DEPLOYED', 'Singapore Armed Forces deployed!');
            }
        }
    }
    
    update(delta) {
        this._simNowMs = (this._simNowMs || 0) + Math.min((delta || 0) * 1000, 250); // v4.174 sim-time (heat cooling was wall-clock)
        const now = this._simNowMs;
        this._updateWitnessCalls(delta);
        if (this.heat <= 0) { if (this._chaseAudio && !this._chaseAudio.paused) this._syncChaseMusic(); return; }
        
        // Update police units (v4.199 GTA7 drivePolice blend: pursuit lead +
        // separation + obstacle feeler; 150m leash re-summons at 72m)
        if (this.policeUnits) {
            const sw = this.game?.streamedWorld;
            const tp0 = this.game?.player?.currentVehicle?.position || this.game?.player?.position || null;
            let tvx = 0, tvz = 0;
            try {
                const pl = this.game?.player;
                if (pl?.isInVehicle && pl.currentVehicle) {
                    const sp = pl.currentVehicle.userData?.speed || 0;
                    const ry = pl.currentVehicle.rotation?.y || 0;
                    tvx = -Math.sin(ry) * sp; tvz = -Math.cos(ry) * sp;
                } else if (pl?.velocity) { tvx = pl.velocity.x || 0; tvz = pl.velocity.z || 0; }
            } catch (e) { /* ignore */ }
            // Last-seen search (Port Calloway-inspired): when unseen, pursue last known
            // position instead of omnisciently tracking the player.
            let targetPos = tp0;
            let targetVx = tvx, targetVz = tvz;
            try {
                const seenByUnits = !!(tp0 && anyPoliceSees(this.policeUnits, tp0.x, tp0.z, this._sightRadius()));
                const seenByHeli = !!(this.helicopter?.mesh && isSeenRecently(now, this.helicopter.lastSeenMs, 1.2));
                if (seenByUnits || seenByHeli) {
                    this.searchPos = tp0 ? { x: tp0.x, z: tp0.z } : this.searchPos;
                    this._searchRadius = 20;
                    this.lastSeen = now; // gta7-inspired: eyes on you => wanted holds
                    if (this._searchingNotified) { this._searchingNotified = false; this.updateUI?.(); }
                } else {
                    // Vice Coast-inspired: search radius grows over time and scales with wanted level.
                    const stars = this.getStars();
                    const maxR = 140 + stars * 20;
                    this._searchRadius = Math.min(maxR, (this._searchRadius || 20) + delta * (3 + stars * 0.4));
                    const unseenForNow = (now - Math.max(this.lastSeen || 0, this.lastCrime || 0)) / 1000;
                    if (unseenForNow > 1.5 && this.searchPos) {
                        targetPos = this.searchPos;
                        targetVx = 0; targetVz = 0;
                        if (!this._searchingNotified) {
                            this._searchingNotified = true;
                            if (this.game?.showNotification) this.game.showNotification('👮 POLICE SEARCHING', 'Police lost sight — stay hidden.');
                            try { this.game?.gtaSystems?.instantReplay?.markEvent?.('police_searching', {}); } catch (e) { /* ignore */ }
                            this.updateUI?.();
                        }
                    }
                }
            } catch (e) { /* ignore */ }
            for (let ui = 0; ui < this.policeUnits.length; ui++) {
                const unit = this.policeUnits[ui];
                if (!unit.mesh || !unit.target || !tp0) continue;
                const mp = unit.mesh.position;
                // Respawn leash uses actual player position (not stale search point)
                let dx = tp0.x - mp.x, dz = tp0.z - mp.z;
                let gap = Math.hypot(dx, dz) || 1e-3;
                if (gap > 150) {
                    const ang = Math.random() * Math.PI * 2;
                    mp.x = tp0.x + Math.cos(ang) * 72; mp.z = tp0.z + Math.sin(ang) * 72;
                    unit._vx = 0; unit._vz = 0;
                    dx = tp0.x - mp.x; dz = tp0.z - mp.z; gap = Math.hypot(dx, dz) || 1e-3;
                }
                const tpos = targetPos || tp0;
                dx = tpos.x - mp.x; dz = tpos.z - mp.z;
                gap = Math.hypot(dx, dz) || 1e-3;
                const base = unit.speed || 32;
                const chaseSpeed = pursuitSpeedFor(gap, base, base + 18, 0.6);
                const lead = leadTimeFor(gap, chaseSpeed, Math.hypot(targetVx, targetVz), 1.2);
                // v4.206 flanking slots (GTA7 police-chase-ai punch-list): aim
                // offset laterally from the quarry by per-unit slot
                const FLANK = [0, -9, 9, -14, 14];
                const slot = FLANK[ui % FLANK.length] || 0;
                let aimX = tpos.x, aimZ = tpos.z;
                if (slot) {
                    const tsp = Math.hypot(targetVx, targetVz);
                    let pxv = -dz / gap, pzv = dx / gap; // perp of pursuit dir (fallback)
                    if (tsp > 0.5) { pxv = -targetVz / tsp; pzv = targetVx / tsp; }
                    aimX += pxv * slot; aimZ += pzv * slot;
                }
                const dir = policeSteerDir(mp.x, mp.z, aimX, aimZ, targetVx, targetVz, lead, this.policeUnits.filter(u => u !== unit));
                let dirX = dir.x, dirZ = dir.z;
                try { // obstacle feeler: veer along push-out normal (GTA7 AVOID_W 3.0)
                    const sp = Math.hypot(unit._vx || 0, unit._vz || 0);
                    const hx = sp > 0.5 ? unit._vx / sp : dx / gap;
                    const hz = sp > 0.5 ? unit._vz / sp : dz / gap;
                    const feeler = 8.9 + sp * 0.25; // CAR_RADIUS 1.9 + 7
                    const fx = mp.x + hx * feeler, fz = mp.z + hz * feeler;
                    const probe = sw?.resolveCollisions?.(fx, fz, 1.9);
                    if (probe) {
                        const nx = probe.x - fx, nz = probe.z - fz;
                        const nl = Math.hypot(nx, nz);
                        if (nl > 1e-3) { dirX += (nx / nl) * 3.0; dirZ += (nz / nl) * 3.0; }
                    }
                } catch (e) { /* ignore */ }
                const cl = Math.hypot(dirX, dirZ) || 1e-3;
                unit._vx = THREE.MathUtils.damp(unit._vx || 0, (dirX / cl) * chaseSpeed, 5, delta);
                unit._vz = THREE.MathUtils.damp(unit._vz || 0, (dirZ / cl) * chaseSpeed, 5, delta);
                mp.x += unit._vx * delta;
                mp.z += unit._vz * delta;
                // v4.49 convention: police nose is +X (heading from velocity)
                if (Math.hypot(unit._vx, unit._vz) > 0.5) unit.mesh.rotation.y = Math.atan2(-unit._vz, unit._vx);
            }
        }
        
        // v4.207 roadblock TTL decay (sim-time)
        if (this.roadblocks?.length) {
            if (this.getStars() < 3) {
                this.roadblocks.forEach(rb => { if (rb?.mesh) { disposeOwnedVehicle(rb.mesh); this.game?.scene?.remove(rb.mesh); } });
                this.roadblocks = [];
            } else {
                for (let i = this.roadblocks.length - 1; i >= 0; i--) {
                    const rb = this.roadblocks[i];
                    rb.ttl -= delta;
                    if (rb.ttl <= 0) {
                        if (rb.mesh) { disposeOwnedVehicle(rb.mesh); this.game?.scene?.remove(rb.mesh); }
                        this.roadblocks.splice(i, 1);
                    }
                }
            }
        }
        // Spike strips: slow player vehicle on contact, then expire.
        if (this.spikes?.length) {
            if (this.getStars() < 3) {
                this.spikes.forEach(sp => {
                    if (sp?.mesh) {
                        this.game?.scene?.remove(sp.mesh);
                        sp.mesh.traverse?.((m) => { m.geometry?.dispose?.(); if (m.material) { (Array.isArray(m.material)?m.material:[m.material]).forEach(mat=>mat?.dispose?.()); } });
                    }
                });
                this.spikes = [];
            } else {
                const pl = this.game?.player;
                const veh = pl?.currentVehicle;
                const vp = veh?.position || null;
                for (let i = this.spikes.length - 1; i >= 0; i--) {
                    const sp = this.spikes[i];
                    sp.ttl -= delta;
                    if (!sp.used && vp && Math.hypot(vp.x - sp.x, (vp.z ?? 0) - sp.z) < 3.5) {
                        sp.used = true;
                        try {
                            if (typeof veh.userData?.speed === 'number') veh.userData.speed *= 0.25;
                            if (veh.velocity) { veh.velocity.x *= 0.25; veh.velocity.z *= 0.25; }
                            if (veh.chassisBody?.velocity) { veh.chassisBody.velocity.x *= 0.25; veh.chassisBody.velocity.z *= 0.25; }
                        } catch (e) { /* ignore */ }
                        if (this.game?.showNotification) this.game.showNotification('🛞 SPIKES!', "Tires shredded — you're losing speed!");
                        try { this.game?.gtaSystems?.instantReplay?.markEvent?.('spike_hit', { x: sp.x, z: sp.z }); } catch (e) { /* ignore */ }
                    }
                    if (sp.ttl <= 0 || (sp.used && sp.ttl < 22)) {
                        if (sp.mesh) {
                            this.game?.scene?.remove(sp.mesh);
                            sp.mesh.traverse?.((m) => { m.geometry?.dispose?.(); if (m.material) { (Array.isArray(m.material)?m.material:[m.material]).forEach(mat=>mat?.dispose?.()); } });
                        }
                        this.spikes.splice(i, 1);
                    }
                }
            }
        }

        // Water-escape pressure (Port Calloway-inspired): swimming/boating while wanted is visible.
        try {
            const pl = this.game?.player;
            const swimming = !!pl?.isSwimming;
            const inBoat = !!(pl?.isInVehicle && (pl.currentVehicle?.userData?.boat || pl.currentVehicle?.boat || /boat|yacht|jet/i.test(pl.currentVehicle?.userData?.kind || pl.currentVehicle?.kind || '')));
            if ((swimming || inBoat) && this.heat > 0) {
                this.lastSeen = now; // hard to vanish in open water
                if (!this._marineNotified && this.getStars() >= 2) {
                    this._marineNotified = true;
                    const msg = inBoat ? 'Harbor patrol tracking your boat escape!' : 'Coast response tracking your water escape!';
                    if (this.game?.showNotification) this.game.showNotification('🚤 MARINE ALERT', msg);
                    try { this.game?.gtaSystems?.instantReplay?.markEvent?.('marine_alert', { boat: !!inBoat, stars: this.getStars() }); } catch (e) { /* ignore */ }
                }
                // Port Calloway-inspired: air support is effective over water when cars are not.
                if (inBoat && this.getStars() >= 2 && !this.helicopter?.mesh) this.spawnHelicopter();
            } else if (!swimming && !inBoat) {
                this._marineNotified = false;
            }
        } catch (e) { /* ignore */ }

        // v4.453+: real police helicopter pursuit (replaces stub). Keeps pressure
        // by maintaining line-of-sight from above while wanted >= 3.
        if (this.helicopter?.pending && this.getStars() >= 3) {
            this.helicopter = null;
            this.spawnHelicopter();
        }
        this._updateHelicopter(delta, now);

        // Cooling system (v4.198 GTA7-exact): stamp sightings every tick;
        // wanted HOLDS while seen, cools 11/s after a 4s unseen grace
        // (measured from last sighting or last crime, whichever newer).
        let seenNow = false;
        let nearestCop = Infinity;
        try {
            const tp = this.game.player?.currentVehicle?.position || this.game.player?.position;
            if (tp && anyPoliceSees(this.policeUnits, tp.x, tp.z, this._sightRadius())) { this.lastSeen = now; seenNow = true; }
            if (tp) {
                for (const u of (this.policeUnits || [])) {
                    const p = u?.mesh?.position; if (!p) continue;
                    const d = Math.hypot(p.x - tp.x, (p.z ?? 0) - (tp.z ?? 0));
                    if (d < nearestCop) nearestCop = d;
                }
            }
        } catch (e) { /* ignore */ }
        // ACTUAL-GTB-inspired: periodic police radio dispatch while suspect is seen.
        try {
            if (seenNow && this.heat > 0) {
                this._dispatchT = (this._dispatchT ?? 6) - delta;
                if (this._dispatchT <= 0) {
                    this._dispatchT = 14;
                    const star = this.getStars();
                    if (star > 0 && this.game?.showNotification) this.game.showNotification('📻 DISPATCH', `Suspect spotted. ${star}-star response active.`);
                }
            } else {
                this._dispatchT = Math.min((this._dispatchT ?? 6), 6);
            }
        } catch (e) { /* ignore */ }
        // gta7-js inspired: switching rides while unseen sheds heat (cooldown).
        try {
            const veh = this.game?.player?.currentVehicle || null;
            const vid = veh ? (veh.uuid || veh.id || veh.mesh?.uuid || 'veh') : null;
            if (this._lastVehId === undefined) this._lastVehId = vid;
            else if (vid !== this._lastVehId) {
                const prev = this._lastVehId;
                this._lastVehId = vid;
                const nowMs = (this._simNowMs || 0);
                if (vid && prev !== null && this.heat > 0 && !seenNow && (nowMs - (this._lastDisguiseSwapMs || 0) > 6000)) {
                    const before = this.getStars();
                    this.heat = Math.max(0, this.heat - 20);
                    this._lastDisguiseSwapMs = nowMs;
                    const after = this.getStars();
                    if (after < before && this.game?.showNotification) this.game.showNotification('🚗 SWITCHED RIDES', 'Cops lost your description.');
                    if (this.heat <= 0) this.clearWanted();
                    else this.updateUI?.();
                }
            }
        } catch (e) { /* ignore */ }
        const unseenFor = seenNow ? 0 : (now - Math.max(this.lastSeen || 0, this.lastCrime || 0)) / 1000;
        // Maswanda-inspired: hidden/crouched players cool heat faster when unseen.
        const hiddenBonus = (!seenNow && (this.game?.player?.crouching || this.game?.player?.isCrouching)) ? 1.25 : 1;
        // Vice Coast-inspired: staying inside the police search circle slows evasion/cooling.
        let searchPenalty = 1;
        try {
            if (!seenNow && this.searchPos) {
                const p = this.game?.player?.currentVehicle?.position || this.game?.player?.position;
                if (p) {
                    const d = Math.hypot((p.x||0) - this.searchPos.x, ((p.z ?? 0)) - (this.searchPos.z ?? 0));
                    if (d < (this._searchRadius || 40)) searchPenalty = 0.75;
                }
            }
        } catch (e) { /* ignore */ }
        // kinoy/gta6-01 inspired: no decay while a cop is right on top of you.
        const proximityHold = (!seenNow && nearestCop < 15) ? 0 : 1;
        const decay = heatDecayFor(seenNow, unseenFor, delta) * this._decayMultiplier() * hiddenBonus * searchPenalty * proximityHold;
        if (decay > 0) this.heat = Math.max(0, this.heat - decay);
        this.updateUI();
        if (this.heat <= 0) this.clearWanted();
    }

    // A convincing disguise helps the heat cool faster (social stealth).
    _decayMultiplier() {
        const d = this.game?.disguiseSystem;
        let mult = disguiseDecayMultiplier({ hasDisguise: !!d?.currentDisguise, blending: !!d?.isBlending });
        // Maswanda-inspired: cooling faster at safehouse when unseen.
        try {
            const L = this.game?.gtaSystems?.standard?.locations?.safehouse;
            const p = this.game?.player?.currentVehicle?.position || this.game?.player?.position;
            if (L && p && Math.hypot((p.x||0) - L.x, ((p.z ?? p.y) || 0) - L.z) < 12) mult *= 1.5;
        } catch (e) { /* ignore */ }
        return mult;
    }

    // Mined from Manhunt: darkness and a disguise shrink how far police see you.
    _sightRadius() {
        const hour = Number(this.game?.graphicsUpgrade?._timeOfDayHour);
        const h = Number.isFinite(hour) ? hour : new Date().getHours();
        const nighttime = h >= 19 || h < 7;
        return policeSightRadius(60, { nighttime, disguised: !!this.game?.disguiseSystem?.currentDisguise });
    }

    /** Drop heat directly (pursuit breakers); clears the wanted level at zero. */
    coolHeat(amount = 0) {
        const before = this.heat || 0;
        this.heat = Math.max(0, before - Math.max(0, Number(amount) || 0));
        if (this.heat <= 0) this.clearWanted();
        return before - this.heat;
    }
    
    getStars() {
        // NOTE: a duplicate recursive getStars() { return this.getStars(); } used to
        // live here at the end of the class, overriding the correct implementation
        // above and overflowing the stack on any wanted-level query.
        let s = 0;
        for (let i = this.maxStars; i >= 1; i--) {
            if (this.heat >= this.thresholds[i]) { s = i; break; }
        }
        return s;
    }
    
    isWanted() {
        return this.heat > 0;
    }
}
