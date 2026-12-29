import * as THREE from 'three';
import { interrogationOutcome } from '../systems/Interrogation.js';
import { nearestHazard } from '../systems/EnvironmentFinishers.js';
import { canStash, stashHas, stashLimitFor } from '../systems/WeaponStash.js';
/**
 * GTA-Style Combat System
 * Punching, shooting, weapons
 */

// v4.192: touch auto-aim pick — nearest-to-crosshair target inside range+cone.
// Entries are plain {x,y,z,ref}; forward is normalised internally. Pure/unit-tested.
export function pickAutoAimTarget(entries, origin, forward, range, coneCos = 0.906) {
    if (!entries?.length || !origin || !forward) return null;
    const fl = Math.hypot(forward.x, forward.y, forward.z);
    if (!fl) return null;
    const fx = forward.x / fl, fy = forward.y / fl, fz = forward.z / fl;
    let best = null, bestCos = -Infinity, bestLen = Infinity;
    for (const e of entries) {
        const dx = e.x - origin.x, dy = e.y - origin.y, dz = e.z - origin.z;
        const len = Math.hypot(dx, dy, dz);
        if (!len || len > range) continue;
        const cos = (dx * fx + dy * fy + dz * fz) / len;
        if (cos < coneCos) continue; // ~25 deg cone around crosshair
        if (!best || cos > bestCos + 0.02 || (Math.abs(cos - bestCos) <= 0.02 && len < bestLen)) {
            best = e.ref; bestCos = cos; bestLen = len;
        }
    }
    return best;
}

export class CombatSystem {
    constructor(game) {
        this.game = game;
        this.currentWeapon = 'fists';
        this.weapons = {
            'fists': { damage: 10, range: 1.5, cooldown: 500, ammo: Infinity },
            'bat': { damage: 25, range: 2, cooldown: 800, ammo: Infinity },
            'pistol': { damage: 35, range: 50, cooldown: 300, ammo: 50 },
            'shotgun': { damage: 60, range: 20, cooldown: 1200, ammo: 20 },
            'rifle': { damage: 45, range: 100, cooldown: 150, ammo: 120 },
            'sniper': { damage: 100, range: 200, cooldown: 2000, ammo: 10 }
        };
        
        this.lastAttackTime = 0;
        this.isAiming = false;
        this.crosshair = null;
        
        this.setupControls();
        this.createCrosshair();
    }
    
    // v4.355 (DESIGN slice 2): ammo persistence (was reset to full on
    // every load - free refill exploit).
    serializeAmmo() {
        const ammo = {};
        for (const [k, w] of Object.entries(this.weapons)) {
            if (Number.isFinite(w.ammo)) ammo[k] = Math.max(0, Math.floor(w.ammo));
        }
        return { ammo, currentWeapon: this.weapons[this.currentWeapon] ? this.currentWeapon : 'fists' };
    }

    restoreAmmo(data) {
        if (!data || typeof data !== 'object') return;
        if (data.ammo) {
            for (const [k, v] of Object.entries(data.ammo)) {
                if (this.weapons[k] && Number.isFinite(v)) this.weapons[k].ammo = Math.max(0, Math.floor(v));
            }
        }
        if (data.currentWeapon && this.weapons[data.currentWeapon]) this.currentWeapon = data.currentWeapon;
    }

    // GTA VI-style weapon storage: the driven vehicle's boot holds spare guns.
    vehicleStash() {
        const v = this.game.player?.currentVehicle;
        const stash = v?.userData?.drive?.stash;
        return Array.isArray(stash) ? stash : null;
    }

    stashCurrentWeapon() {
        const v = this.game.player?.currentVehicle;
        if (!v) { this.game.showNotification?.('🎒 BOOT', 'Get in a vehicle first.'); return false; }
        const name = this.currentWeapon;
        const w = this.weapons[name];
        if (!w || !Number.isFinite(w.ammo) || w.ammo <= 0) { this.game.showNotification?.('🎒 BOOT', 'Only guns with ammo can be stored.'); return false; }
        v.userData.drive = v.userData.drive || { speed: 0, steering: 0, condition: 100, distance: 0 };
        const stash = v.userData.drive.stash || (v.userData.drive.stash = []);
        const limit = stashLimitFor(v.userData.type);
        if (limit <= 0) { this.game.showNotification?.('🎒 BOOT', 'This ride has no boot.'); return false; }
        if (!canStash(stash, limit)) { this.game.showNotification?.('🎒 BOOT', `The boot is full (${limit}).`); return false; }
        if (stashHas(stash, name)) { this.game.showNotification?.('🎒 BOOT', 'That gun is already in the boot.'); return false; }
        stash.push({ name, ammo: w.ammo });
        w.ammo = 0;
        this.currentWeapon = 'fists';
        this.game.showNotification?.('🎒 BOOT', `Stored the ${name} in the boot.`);
        return true;
    }

    withdrawWeapon(name) {
        const stash = this.vehicleStash();
        if (!stash) return false;
        const i = stash.findIndex((e) => e && e.name === String(name));
        if (i < 0) return false;
        const [entry] = stash.splice(i, 1);
        const w = this.weapons[entry.name];
        if (w) w.ammo = (Number.isFinite(w.ammo) ? w.ammo : 0) + (Number(entry.ammo) || 0);
        this.currentWeapon = entry.name;
        this.game.showNotification?.('🎒 BOOT', `Took the ${entry.name} back (${entry.ammo} rounds).`);
        return true;
    }

    setupControls() {
        window.addEventListener('mousedown', (e) => {
            if (e.button === 0) this.attack();
            if (e.button === 2) this.toggleAim();
        });
        
        window.addEventListener('contextmenu', (e) => e.preventDefault());
        
        window.addEventListener('keydown', (e) => {
            if (e.repeat) return; // v4.147
            if (e.code === 'KeyQ') this.cycleWeapon(-1);
            if (e.code === 'KeyE') this.cycleWeapon(1);
            if (e.code === 'KeyR') this.reload();
        });
    }
    
    createCrosshair() {
        this.crosshair = document.createElement('div');
        this.crosshair.id = 'crosshair';
        this.crosshair.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 20px;
            height: 20px;
            pointer-events: none;
            z-index: 1000;
            display: none;
        `;
        this.crosshair.innerHTML = `
            <div style="position: absolute; top: 50%; left: 0; width: 100%; height: 2px; background: #ff0000; transform: translateY(-50%);"></div>
            <div style="position: absolute; left: 50%; top: 0; width: 2px; height: 100%; background: #ff0000; transform: translateX(-50%);"></div>
        `;
        document.body.appendChild(this.crosshair);
    }
    
    toggleAim() {
        this.isAiming = !this.isAiming;
        this.crosshair.style.display = this.isAiming ? 'block' : 'none';
        try { this.game.player._aimPose = this.isAiming; } catch (e) { /* ignore */ }
    }
    
    cycleWeapon(direction) {
        const weaponNames = Object.keys(this.weapons);
        const currentIndex = weaponNames.indexOf(this.currentWeapon);
        const newIndex = (currentIndex + direction + weaponNames.length) % weaponNames.length;
        this.currentWeapon = weaponNames[newIndex];
        
        if (this.game.showNotification) {
            this.game.showNotification('🔫 WEAPON', this.currentWeapon.toUpperCase());
        }
    }
    
    reload() {
        const weapon = this.weapons[this.currentWeapon];
        if (weapon.ammo !== Infinity) {
            weapon.ammo = this.getMaxAmmo(this.currentWeapon);
            if (this.game.showNotification) {
                this.game.showNotification('🔄 RELOAD', `${this.currentWeapon}: ${weapon.ammo}`);
            }
        }
    }
    
    getMaxAmmo(weaponName) {
        const maxAmmo = { 'pistol': 50, 'shotgun': 20, 'rifle': 120, 'sniper': 10 };
        return maxAmmo[weaponName] || 0;
    }
    
    attack() {
        const now = Date.now();
        const weapon = this.weapons[this.currentWeapon];
        
        if (now - this.lastAttackTime < weapon.cooldown) return;
        if (weapon.ammo <= 0 && weapon.ammo !== Infinity) {
            if (this.game.showNotification) {
                this.game.showNotification('⚠️ EMPTY', 'Out of ammo! Press R to reload');
            }
            return;
        }
        
        this.lastAttackTime = now;
        try { this.game.player?.playAttackAnim?.(); } catch (e) { /* ignore */ }
        
        if (weapon.ammo !== Infinity) {
            weapon.ammo--;
        }
        
        // DualSense haptic feedback on attack
        if (this.game.controllerSupport?.isDualSense) {
            if (this.currentWeapon === 'fists' || this.currentWeapon === 'bat') {
                this.game.controllerSupport.triggerCrashHaptic(0.4);
            } else if (this.currentWeapon === 'shotgun') {
                this.game.controllerSupport.triggerExplosionHaptic(0.6);
            } else if (this.currentWeapon === 'sniper') {
                this.game.controllerSupport.triggerExplosionHaptic(0.8);
            } else {
                this.game.controllerSupport.triggerGunshotHaptic(0.5);
            }
        }
        
        // Melee attack
        if (this.currentWeapon === 'fists' || this.currentWeapon === 'bat') {
            this.meleeAttack(weapon);
        } else if (!this._autoAimAttack(weapon)) {
            this.rangedAttack(weapon);
        }
    }

    // v4.192: SA-Mobile-style auto-aim (touch only, Settings > Touch toggle,
    // default ON for fresh touch installs). Snaps facing to crosshair-nearest
    // target in range/cone and fires; returns false to fall back to raycast.
    _autoAimAttack(weapon) {
        try {
            const mgc = this.game.mobileGTAControls;
            if (!mgc?.isMobile || mgc._settings?.autoAim === false) return false; // v4.350: default ON (undefined = on)
            const entries = [];
            this.game?.scene?.traverse?.((obj) => {
                if (obj.userData?.health && obj !== this.game.player?.mesh && obj.position) {
                    entries.push({ x: obj.position.x, y: obj.position.y, z: obj.position.z, ref: obj });
                }
            });
            const dir = new THREE.Vector3();
            this.game.camera.getWorldDirection(dir);
            const target = pickAutoAimTarget(entries, this.game.camera.position, dir, weapon.range);
            if (!target) return false;
            const p = this.game.player;
            const dx = target.position.x - p.position.x, dz = target.position.z - p.position.z;
            if ((dx || dz) && p.rotation) p.rotation.y = Math.atan2(-dx, -dz);
            this.damageTarget(target, weapon.damage);
            return true;
        } catch (e) { return false; }
    }
    
    meleeAttack(weapon) {
        // Check for nearby targets
        const playerPos = this.game.player.position;
        const range = weapon.range;
        
        this.game?.scene?.traverse?.((obj) => {
            if (obj.userData && obj.userData.health && obj !== this.game.player.mesh) {
                const dist = playerPos.distanceTo(obj.position);
                if (dist < range) {
                    const hpBefore = Number(obj.userData.health) || 0;
                    this.damageTarget(obj, weapon.damage * (this.game.player?.attrMeleeMul || 1)); // technique attribute
                    try {
                        if (this.game.combatStyles) {
                            this.game.combatStyles.registerHit(obj, weapon.damage);
                            this.game.combatStyles.trySpecialAttack(obj); // charged flow lands a finisher
                        } else {
                            this.game.loadCombatStyles?.().catch?.(() => {}); // first hit loads the styles system
                        }
                    } catch (e) { /* ignore */ }
                    // One finisher per downed target: a nearby vehicle slam wins
                    // over questioning (they are the same takedown moment).
                    try { if (!this._environmentalFinisher(obj)) this._interrogate(obj, hpBefore, weapon.damage); } catch (e) { /* ignore */ }
                }
            }
        });
        // v4.207 GTA7 punch-gib for instanced crowd peds (no per-ped health node)
        try {
            const dir = new THREE.Vector3();
            this.game.camera?.getWorldDirection?.(dir);
            this.game.gtaVI?.punchGib?.(playerPos.x, playerPos.z, dir.x, dir.z);
        } catch (e) { /* ignore */ }
    }

    // Punisher-style interrogation: a suspect downed by a melee hit talks once
    // for cash and a wanted-level reduction.
    _interrogate(target, healthBefore, damage) {
        this._interrogated = this._interrogated || new WeakSet();
        if (this._interrogated.has(target)) return null;
        const wanted = this.game.wantedSystem?.wantedLevel || 0;
        const out = interrogationOutcome({ healthBefore, damage, wanted });
        if (!out) return null;
        this._interrogated.add(target);
        const p = this.game.player;
        if (p) p.money = (p.money || 0) + out.cash;
        if (out.heatDrop > 0) this.game.wantedSystem?.setWanted?.(Math.max(0, wanted - out.heatDrop));
        this.game.showNotification?.('🔎 INTERROGATION', `Suspect talked: +SGD ${out.cash}${out.heatDrop ? `, heat -${out.heatDrop}` : ''}.`);
        return out;
    }

    // Sleeping Dogs-style environmental finisher: a downed target near a
    // vehicle is slammed into it, once, for a cash bonus.
    _environmentalFinisher(target) {
        this._envFinished = this._envFinished || new WeakSet();
        if (this._envFinished.has(target)) return null;
        if ((Number(target?.userData?.health) || 0) > 0) return null; // only downed targets
        const pos = target?.position || {};
        const hit = nearestHazard(pos.x, pos.z, this.game.aiTrafficSystem?.vehicles || []);
        if (!hit) return null;
        this._envFinished.add(target);
        const p = this.game.player;
        if (p) p.money = (p.money || 0) + hit.bonus;
        this.game.showNotification?.('💥 ENVIRONMENTAL FINISHER', `Slammed into a vehicle: +SGD ${hit.bonus}.`);
        return hit;
    }
    
    rangedAttack(weapon) {
        // Raycast from camera
        const raycaster = new THREE.Raycaster();
        raycaster.camera = this.game.camera; // Sprite.raycast reads raycaster.camera.matrixWorld — null camera threw TypeError via BVH sprite path (on-device, Dec 17)
        const direction = new THREE.Vector3();
        this.game.camera.getWorldDirection(direction);
        raycaster.set(this.game.camera.position, direction);
        
        let intersects = [];
        if (this.game?.scene) {
            try { intersects = raycaster.intersectObjects(this.game.scene.children, true); } catch (e) { intersects = []; }
        }

        let tracerDone = false;
        for (const hit of intersects) {
            if (hit.distance > weapon.range) break;

            // Check if hit a target
            let target = hit.object;
            while (target && !target.userData.health) {
                target = target.parent;
            }

            if (target && target.userData.health) {
                this.damageTarget(target, weapon.damage);
                try { this.game.gtaVI?.spawnTracer?.(this.game.camera.position, hit.point); tracerDone = true; } catch (e) { /* ignore */ } // v4.211 visible shot
                break;
            }
        }
        if (!tracerDone) {
            try {
                const far = raycaster.ray.at(weapon.range, new THREE.Vector3());
                this.game.gtaVI?.spawnTracer?.(this.game.camera.position, far);
            } catch (e) { /* ignore */ }
        }
    }
    
    damageTarget(target, damage) {
        target.userData.health -= damage;
        
        // Create gore effect
        if (this.game.goreSystem) {
            const isGun = this.currentWeapon !== 'fists' && this.currentWeapon !== 'bat';
            if (isGun) {
                const dir = new THREE.Vector3();
                this.game.camera.getWorldDirection(dir);
                this.game.goreSystem.createGunshotWound(target.position, dir);
            } else {
                this.game.goreSystem.createMeleeGore(target.position, this.currentWeapon);
            }
        }
        
        // Visual feedback
        if (target.material) {
            const originalColor = target.material.color.clone();
            target.material.color.set(0xff0000);
            setTimeout(() => {
                if (target.material) target.material.color.copy(originalColor);
            }, 100);
        }
        
        if (target.userData.health <= 0) {
            // v4.212: shot-out vehicles wreck + recycle (was: killTarget no-op,
            // wrecks kept driving at negative health forever)
            if (String(target.userData.type || '').startsWith('Vehicle_')) this._wreckVehicle(target);
            else this.killTarget(target);
        }

        // Commit crime if hitting police or pedestrian
        if (target.userData.type === 'police' || target.userData.type === 'pedestrian') {
            if (this.game.wantedSystem) {
                this.game.wantedSystem.commitCrime('shooting', 2);
            }
        } else if (String(target.userData.type || '').startsWith('Vehicle_')) {
            try { this.game.wantedSystem?.commitCrime?.('shoot_car', 1); } catch (e) { /* ignore */ } // v4.212 drive-by heat (crimeHeat table)
        }
    }

    // v4.212: vehicle shot to 0 health -> explode + recycle traffic entry
    // to its route start at full health (GTA7 wreck-recycle pattern).
    _wreckVehicle(target) {
        try { this.game.particleEffects?.triggerExplosion?.(target.position, 20, 2.5); } catch (e) { /* ignore */ }
        try {
            const entry = (this.game.aiTrafficSystem?.vehicles || []).find(v => v.mesh === target);
            if (entry) {
                const rp = entry.route?.[0];
                if (rp && target.position?.set) target.position.set(rp.x, 0.5, rp.z);
                entry.routeIdx = 0; entry._speed = 0; entry._vx = 0; entry._vz = 0;
                target.userData.health = 100;
            }
        } catch (e) { /* ignore */ }
    }
    
    killTarget(target) {
        if (target.userData.type === 'pedestrian') {
            // Remove pedestrian
            this.game?.scene?.remove(target);
        }
    }
    
    update(delta) {
        // Update weapon cooldowns, etc.
    }
}
