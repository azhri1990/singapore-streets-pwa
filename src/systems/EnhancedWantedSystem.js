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
        this.maxHeat = 100; // v4.198 GTA7-exact heat scale (was 2900)
        this.lastCrime = -99;
        this.lastSeen = (this._simNowMs || 0); // v4.196 stamp (was =0: seenRecently could never fire)
        this.peak = 0;

        // Thresholds for star levels: GTA7 starsFromHeat = ceil(heat/20), 0-5
        this.thresholds = [0, 1, 21, 41, 61, 81];
        this.maxStars = 5;
        
        // Heat values for crimes
        this.crimeHeat = {
            hit_ped: 16, // v4.199 GTA7 CRIME_HEAT per run-over
            kill_ped: 70,
            jack: 58,
            shoot_car: 18,
            hit_car: 5,
            kill_cop: 170,
            steal_police: 75,
            hit_cop_car: 26,
            speeding: 10,
            running_red: 30,
            shooting: 50,
            robbery: 80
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
        for (let i = 0; i < this.maxStars; i++) {
            const star = document.createElement('div');
            star.style.cssText = `
                width: 26px;
                height: 26px;
                font-size: 20px;
                line-height: 26px;
                text-align: center;
                color: ${i < stars ? '#f5f7fa' : 'rgba(255,255,255,0.22)'};
                text-shadow: 0 0 10px ${i < stars ? 'rgba(255,255,255,0.35)' : 'transparent'};
                transition: color 0.2s, text-shadow 0.2s;
            `;
            star.textContent = '★';
            this.ui.appendChild(star);
        }
    }
    
    // Check if crime is witnessed
    isWitnessed(pos) {
        const peds = this.game.world?.peds || [];
        const vis = 1.0; // weather visibility
        for (let i = 0; i < peds.length; i++) {
            const p = peds[i];
            if (p.dead) continue;
            const range = (p.isCop ? 95 : 32) * vis;
            const dist = Math.sqrt((p.pos.x - pos.x) ** 2 + (p.pos.z - pos.z) ** 2);
            if (dist < range) {
                // Check line of sight (simplified)
                return true;
            }
        }
        return false;
    }
    
    // Report a crime
    reportCrime(type, pos) {
        if (!this.game.player || this.game.player.state !== 'alive') return;
        
        const now = (this._simNowMs || 0);
        if (!this.perVictim[type] && this.crimeCooldown[type] && now - this.crimeCooldown[type] < 1200) return;
        if (!this.alwaysHeat[type] && !this.isWitnessed(pos)) return;
        
        this.crimeCooldown[type] = now;
        this.lastCrime = now;
        
        const before = this.getStars();
        
        // Escalation: offending while wanted increases heat more
        const gain = (this.crimeHeat[type] || 20) * (1 + before * 0.10);
        
        this.heat = Math.min(this.maxHeat, this.heat + gain);
        
        // Cop kill floor
        if (type === 'kill_cop') {
            this.heat = Math.max(this.heat, this.thresholds[2] + 10);
        }
        if (type === 'steal_police') {
            this.heat = Math.max(this.heat, this.thresholds[1] + 5);
        }
        
        // No single offence moves more than one star
        const capStar = Math.max(type === 'kill_cop' ? 2 : 0, Math.min(5, before + 1));
        if (capStar < 5) {
            this.heat = Math.min(this.heat, this.thresholds[capStar + 1] - 8);
        }
        
        this.lastSeen = (this._simNowMs || 0); // v4.196 stamp (was =0: seenRecently could never fire)
        
        const after = this.getStars();
        if (after > before) {
            if (this.game.showNotification) {
                this.game.showNotification('🚨 WANTED', `Wanted level: ${after} stars`);
            }
            if (after >= 3) {
                this.spawnHelicopter();
            }
            if (after >= 4) {
                this.setupRoadblocks();
            }
            if (after >= 5) {
                this.spawnArmy();
            }
        }
        
        this.updateUI();
        this.spawnPoliceResponse();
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
        this.reportCrime(type, pos);
        if (this.heat !== beforeHeat) return;
        const beforeStars = this.getStars();
        const gain = (this.crimeHeat[type] || 20) * Math.max(1, severity || 1) * (1 + beforeStars * 0.10);
        this.heat = Math.min(this.maxHeat, this.heat + gain);
        const capStar = Math.min(5, beforeStars + 1);
        if (capStar < 5) this.heat = Math.min(this.heat, this.thresholds[capStar + 1] - 8);
        this.lastCrime = (this._simNowMs || 0);
        this.lastSeen = (this._simNowMs || 0); // v4.196 stamp (was =0: seenRecently could never fire)
        if (this.getStars() > beforeStars && this.game.showNotification) {
            this.game.showNotification('🚨 WANTED', `Wanted level: ${this.getStars()} stars`);
        }
        this.updateUI();
        this.spawnPoliceResponse();
    }

    // Legacy addHeat(amount): literal heat points, matching
    // SingaporeRealismSystem.addHeat semantics (Disguise cover-blown,
    // SmartNation intrusion-detected callers). Previously threw TypeError.
    addHeat(amount) {
        this.heat = Math.min(this.maxHeat, this.heat + (amount || 0));
        this.lastCrime = (this._simNowMs || 0);
        this.updateUI();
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
            if (this.game.showNotification) {
                this.game.showNotification('🚨 WANTED', `Wanted level: ${this.getStars()} stars`);
            }
        }
        
        this.updateUI();
    }
    
    // Set wanted level manually
    setWanted(n) {
        n = Math.max(0, Math.min(this.maxStars, Math.floor(n)));
        if (n === 0) this.peak = 0;
        this.heat = n === 0 ? 0 : Math.min(this.maxHeat, this.thresholds[n] + 25); // v4.198 clamp to 0-100
        if (n > 0) {
            this.lastCrime = (this._simNowMs || 0);
            this.lastSeen = (this._simNowMs || 0); // v4.196 stamp (was =0: seenRecently could never fire)
        }
        if (this.game.showNotification) {
            this.game.showNotification('🚨 WANTED', `Wanted level: ${n} stars`);
        }
        // DualSense haptic feedback on wanted level
        if (this.game.controllerSupport?.isDualSense && n > 0) {
            this.game.controllerSupport.triggerWantedLevelHaptic(n);
        }
        this.updateUI();
        if (n === 0) this.clearCops();
    }
    
    clearWanted() {
        this.setWanted(0);
    }
    
    clearCops() {
        // Remove police units
        if (this.policeUnits) {
            this.policeUnits.forEach(unit => {
                if (unit.mesh) { disposeOwnedVehicle(unit.mesh); this.game.scene.remove(unit.mesh); } // v4.107
            });
        }
        this.policeUnits = [];
        this.helicopter = null;
        if (this.roadblocks) { // v4.207 dispose roadblock meshes too (was leaked)
            this.roadblocks.forEach(rb => {
                if (rb?.mesh) { disposeOwnedVehicle(rb.mesh); this.game.scene.remove(rb.mesh); }
            });
        }
        this.roadblocks = [];
        this.spikes = [];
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
            this.game.scene.add(policeCar);
        }
    }
    
    spawnHelicopter() {
        if (!this.helicopter) {
            console.log('Police helicopter deployed!');
            this.helicopter = { active: true };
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
            for (const s of spots) {
                const car = this.game.createVehicle ? this.game.createVehicle('singaporePolice') : null;
                if (!car) continue;
                car.position.set(s.x, 0.5, s.z);
                car.rotation.y = s.ry;
                this.game.scene.add(car);
                this.roadblocks.push({ mesh: car, ttl: 25 });
            }
            if (this.roadblocks.length && this.game.showNotification) {
                this.game.showNotification('🚧 ROADBLOCK', 'Roadblock ahead — scatter or slow!');
            }
        } catch (e) { /* ignore */ }
    }
    
    spawnArmy() {
        if (!this.announcedArmy) {
            this.announcedArmy = true;
            if (this.game.showNotification) {
                this.game.showNotification('🪖 ARMY DEPLOYED', 'Singapore Armed Forces deployed!');
            }
        }
    }
    
    update(delta) {
        this._simNowMs = (this._simNowMs || 0) + Math.min((delta || 0) * 1000, 250); // v4.174 sim-time (heat cooling was wall-clock)
        if (this.heat <= 0) return;
        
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
            for (let ui = 0; ui < this.policeUnits.length; ui++) {
                const unit = this.policeUnits[ui];
                if (!unit.mesh || !unit.target || !tp0) continue;
                const mp = unit.mesh.position;
                let dx = tp0.x - mp.x, dz = tp0.z - mp.z;
                let gap = Math.hypot(dx, dz) || 1e-3;
                if (gap > 150) {
                    const ang = Math.random() * Math.PI * 2;
                    mp.x = tp0.x + Math.cos(ang) * 72; mp.z = tp0.z + Math.sin(ang) * 72;
                    unit._vx = 0; unit._vz = 0;
                    dx = tp0.x - mp.x; dz = tp0.z - mp.z; gap = Math.hypot(dx, dz) || 1e-3;
                }
                const base = unit.speed || 32;
                const chaseSpeed = pursuitSpeedFor(gap, base, base + 18, 0.6);
                const lead = leadTimeFor(gap, chaseSpeed, Math.hypot(tvx, tvz), 1.2);
                // v4.206 flanking slots (GTA7 police-chase-ai punch-list): aim
                // offset laterally from the quarry by per-unit slot
                const FLANK = [0, -9, 9, -14, 14];
                const slot = FLANK[ui % FLANK.length] || 0;
                let aimX = tp0.x, aimZ = tp0.z;
                if (slot) {
                    const tsp = Math.hypot(tvx, tvz);
                    let pxv = -dz / gap, pzv = dx / gap; // perp of pursuit dir (fallback)
                    if (tsp > 0.5) { pxv = -tvz / tsp; pzv = tvx / tsp; }
                    aimX += pxv * slot; aimZ += pzv * slot;
                }
                const dir = policeSteerDir(mp.x, mp.z, aimX, aimZ, tvx, tvz, lead, this.policeUnits.filter(u => u !== unit));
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
            for (let i = this.roadblocks.length - 1; i >= 0; i--) {
                const rb = this.roadblocks[i];
                rb.ttl -= delta;
                if (rb.ttl <= 0) {
                    if (rb.mesh) { disposeOwnedVehicle(rb.mesh); this.game.scene.remove(rb.mesh); }
                    this.roadblocks.splice(i, 1);
                }
            }
        }

        // Cooling system (v4.198 GTA7-exact): stamp sightings every tick;
        // wanted HOLDS while seen, cools 11/s after a 4s unseen grace
        // (measured from last sighting or last crime, whichever newer).
        const now = (this._simNowMs || 0);
        let seenNow = false;
        try {
            const tp = this.game.player?.currentVehicle?.position || this.game.player?.position;
            if (tp && anyPoliceSees(this.policeUnits, tp.x, tp.z, this._sightRadius())) { this.lastSeen = now; seenNow = true; }
        } catch (e) { /* ignore */ }
        const unseenFor = seenNow ? 0 : (now - Math.max(this.lastSeen || 0, this.lastCrime || 0)) / 1000;
        const decay = heatDecayFor(seenNow, unseenFor, delta) * this._decayMultiplier();
        if (decay > 0) this.heat = Math.max(0, this.heat - decay);
        this.updateUI();
        if (this.heat <= 0) this.clearWanted();
    }

    // A convincing disguise helps the heat cool faster (social stealth).
    _decayMultiplier() {
        const d = this.game?.disguiseSystem;
        return disguiseDecayMultiplier({ hasDisguise: !!d?.currentDisguise, blending: !!d?.isBlending });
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
