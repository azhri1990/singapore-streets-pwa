import * as THREE from 'three';
import { pursuitBreakerHeat } from './EnhancedWantedSystem.js';
import { spinGltfWheels, upgradeVehicleToLOD0 } from '../improvements/GltfHeroVehicles.js';

const _UP = new THREE.Vector3(0, 1, 0); // v4.113: shared axis (was allocated per 120Hz substep)

// Wet-road handling factors (v2.47) — pure, unit-tested headless.
export function wetGripFactor(raining) { return raining ? 0.72 : 1; }
// v4.198 GTA7-exact crash damage (VehicleModel.ts): free at <=12 m/s,
// 1.0 health per m/s above, capped at 30% of 100 per single hit.
export function crashDamage(impactSpeed) {
    const s = Math.abs(impactSpeed || 0);
    return Math.min(30, Math.max(0, s - 12) * 1.0);
}
// v4.211 GTA7 car-physics-profiles: collision radius per vehicle class
// (spec.radius overrides; else derived from mass). Pure/unit-tested.
export function radiusForMass(mass) {
    const m = mass || 1200;
    return m < 350 ? 1.2 : m < 900 ? 1.5 : m < 2600 ? 1.9 : m < 5000 ? 2.3 : 2.8;
}
export function radiusForSpec(spec) {
    return spec?.radius ?? radiusForMass(spec?.mass);
}

// v4.214 GTA7 stepVehicle port (VehicleModel.ts) in OUR heading convention
// (forward = (-sin h, -cos h), steer+ = right). Pure/unit-tested.
export function stepVehicleFor(st, input, cfg, dt) {
    const clamp1 = (v) => Math.max(-1, Math.min(1, v));
    const throttle = clamp1(input.throttle || 0), steer = clamp1(input.steer || 0);
    let vx = st.vx || 0, vz = st.vz || 0;
    const fx0 = -Math.sin(st.heading), fz0 = -Math.cos(st.heading);
    const vForward0 = vx * fx0 + vz * fz0;
    if (throttle !== 0) {
        const opposing = (vForward0 > 1e-4 && throttle < 0) || (vForward0 < -1e-4 && throttle > 0);
        const acc = opposing ? cfg.brakePower : cfg.enginePower;
        vx += fx0 * throttle * acc * dt;
        vz += fz0 * throttle * acc * dt;
    }
    const speed = Math.hypot(vx, vz);
    if (speed > 1e-5) {
        const decel = (cfg.rollingResistance + (input.handbrake ? cfg.handbrakeDrag : 0)) * dt;
        const factor = Math.max(0, 1 - decel / speed);
        vx *= factor; vz *= factor;
    }
    vx -= vx * cfg.drag * dt;
    vz -= vz * cfg.drag * dt;
    const authority = Math.max(0, Math.min(1, Math.hypot(vx, vz) / cfg.gripSpeed));
    const dir = vForward0 < -1e-4 && !input.handbrake ? -1 : 1;
    const steerMul = input.handbrake ? cfg.handbrakeSteer : 1;
    const heading = st.heading - steer * cfg.turnRate * authority * dir * steerMul * dt;
    const nfx = -Math.sin(heading), nfz = -Math.cos(heading);
    const nrx = Math.cos(heading), nrz = -Math.sin(heading);
    let forward = vx * nfx + vz * nfz;
    let lateral = vx * nrx + vz * nrz;
    const grip = input.handbrake ? cfg.gripHandbrake : cfg.gripNormal;
    lateral *= Math.exp(-grip * dt);
    forward = Math.max(-cfg.reverseMaxSpeed, Math.min(cfg.maxSpeed, forward));
    vx = nfx * forward + nrx * lateral;
    vz = nfz * forward + nrz * lateral;
    return { x: st.x + vx * dt, z: st.z + vz * dt, heading, vx, vz, lateral }; // lateral = post-grip slide, for drift scoring
}

// v4.210 unflip mod: car is rolled if its world-up Y component collapses.
export function isOverturnedUp(upY) { return upY < 0.15; }

// v4.202 GTA7 resolveCarImpulse (Collision.ts): mass-weighted impulse.
export function resolveCarImpulseFor(vn, ma, mb, e = 0.4) {
    return (-(1 + e) * vn) / (1 / ma + 1 / mb);
}
// v4.201 GTA7 circle/circle car overlap (rSum = CAR_RADIUS*2 = 3.8):
// normal points traffic->player; null when separated. Pure/unit-tested.
export function carCarOverlap(px, pz, tx, tz, rSum) {
    const dx = px - tx, dz = pz - tz;
    const d = Math.hypot(dx, dz);
    if (d >= rSum) return null;
    if (d < 1e-3) return { nx: 1, nz: 0, depth: rSum };
    return { nx: dx / d, nz: dz / d, depth: rSum - d };
}
// GLB door swing envelope (v2.53): opens 0-0.3s, holds, closes by 1.2s.
export function doorSwingAngle(t) {
    if (!(t > 0) || t >= 1.2) return 0;
    return THREE.MathUtils.clamp(Math.min(t / 0.3, (1.2 - t) / 0.3), 0, 1) * 0.85;
}
export function wetBrakeFactor(raining) { return raining ? 0.8 : 1; }
// Reverse beep cadence (v2.72): interval shrinks as reverse speed grows.
export function reverseBeepInterval(speed) {
    const s = Math.abs(speed || 0);
    if (s <= 0.5) return 0.55;
    return Math.min(0.55, Math.max(0.18, 1.1 / s));
}

/**
 * Accessible arcade vehicle motion for the lightweight Three.js city.
 * It intentionally favours responsive controls over full rigid-body simulation.
 */
// Mined from apex-formula's SteeringModel: steering should feel like a wheel,
// not a switch - rate-based approach, quick counter-steer through centre,
// speed-sensitive lock, and auto-centre on release. Pure and unit-tested.
export function steerToward(current, target, speedKmh = 0, dt = 1 / 60, opts = {}) {
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    const cur = clamp(n(current));
    const tgt = clamp(n(target));
    const d = Math.max(0, n(dt));
    if (d === 0) return cur;
    const speed = Math.max(0, n(speedKmh));
    const baseRate = opts.assist === false ? 8 : 11;
    const speedFactor = Math.max(0.45, Math.min(1, 80 / Math.max(40, speed))); // less lock with speed
    const rate = baseRate * speedFactor;
    if (tgt === 0) {
        const step = Math.max(rate, 4) * d; // release auto-centres
        return Math.abs(cur) <= step ? 0 : cur - Math.sign(cur) * step;
    }
    const crossing = cur !== 0 && Math.sign(tgt) !== Math.sign(cur);
    const step = (crossing ? Math.max(rate, 14) : rate) * d; // counter-steer is always quick
    const diff = tgt - cur;
    return Math.abs(diff) <= step ? tgt : cur + Math.sign(diff) * step;
}

// Hard landings hurt: vertical speed beyond 6 m/s costs condition.
export function landingDamage(vy) {
    const v = Number(vy) || 0;
    if (v > -6) return 0;
    return Math.min(40, Math.round((-v - 6) * 4));
}

export class ArcadeVehicleController {
    constructor(game) {
        this.game = game;
        this._engineId = 'playerEngine';
        this._engineOn = false;
        this._engineRetry = 0;
        this._wasInVehicle = false;
        this._skidCooldown = 0;
        this._beepCooldown = 0;
        this._tickCooldown = 0;
        this.velocity = new THREE.Vector3();
        this.forward = new THREE.Vector3();
        this.right = new THREE.Vector3();
        this._tmpA = new THREE.Vector3(); // v4.113: skid/spray scratch (was clone() per event)
        this._tmpB = new THREE.Vector3();
        this._tmpC = new THREE.Vector3();
        this._tmpD = new THREE.Vector3();
    }

    initialise(vehicle) {
        const state = vehicle.userData.drive || {};
        vehicle.userData.drive = {
            speed: 0,
            steering: 0,
            condition: 100,
            fuel: 100, // v4.251 GTA VI parity: every vehicle has a fuel gauge
            distance: 0,
            _vx: 0, _vz: 0, // v4.214 stepVehicle velocity state
            ...state
        };
    }

    update(delta) {
        const player = this.game.player;
        const vehicle = player?.currentVehicle;
        if (!player?.isInVehicle || !vehicle) {
            if (this._wasInVehicle) {
                this._wasInVehicle = false;
                try {
                    const pp = vehicle?.position || player?.position;
                    this.game.audioManager?.playDoorThunk?.(pp ? [pp.x, pp.y, pp.z] : [0, 0, 0]);
                } catch (e) { /* ignore */ }
            }
            if (this._engineOn) {
                this._engineOn = false;
                try { this.game.audioManager?.stopEngineSound(this._engineId); } catch (e) { /* ignore */ }
            }
            try {
                const cam = this.game.camera;
                if (cam && Math.abs(cam.fov - 75) > 0.05) { cam.fov += (75 - cam.fov) * Math.min(1, delta * 4); cam.updateProjectionMatrix(); }
            } catch (e) { /* ignore */ }
            return;
        }
        this.initialise(vehicle);
        const state = vehicle.userData.drive;
        const spec = vehicle.userData.spec || { maxSpeed: 26, accel: 9, grip: 5, turn: 2 };
        const settings = player.drivingSettings || {};
        // v4.251: shallow copy so VehicleFuelSystem's engine cut can zero
        // throttle without mutating ActionInput's internal state.
        const input = { ...(this.game.actionInput?.getDrivingInput() || {}) };
        if (state._fuelCut) input.throttle = 0; // out of fuel: coast, no power
        const maxSpeed = spec.maxSpeed * (state.condition <= 25 ? 0.72 : 1);
        // Wet roads (v2.47): grip factors feed stepVehicle (v4.214 GTA7 model).
        const raining = !!this.game.graphicsUpgrade?._isRaining;
        // v4.214: scalar speed pre-integration removed — stepVehicleFor owns
        // throttle/brake/drag/reverse-clamp inside _integrateMotion substeps.
        const speedRatio = Math.min(1, Math.abs(state.speed) / maxSpeed);
        const sensitivity = settings.steering ?? 1;
        const steeringTarget = (input.steer || 0) * sensitivity;
        // Wheel-like steering (mined from apex-formula): rate-based, quick
        // counter-steer, less lock at speed, auto-centre on release.
        state.steering = steerToward(state.steering, steeringTarget, Math.abs(state.speed || 0) * 3.6, delta, { assist: settings.assist !== false });
        // Procedural engine audio via the existing AudioManager chain
        try {
            const am = this.game.audioManager;
            if (am?.audioContext && am?.spatialAudio) {
                if (!this._engineOn) {
                    this._engineRetry -= delta;
                    if (this._engineRetry <= 0) {
                        const typeKey = String(vehicle.userData.type || '').replace('Vehicle_', '');
                        const started = am.createEngineSound(this._engineId, typeKey, [vehicle.position.x, vehicle.position.y, vehicle.position.z]);
                        this._engineOn = !!started;
                        this._engineRetry = 1.5;
                    }
                }
                if (this._engineOn) {
                    const rpm = THREE.MathUtils.clamp(0.18 + speedRatio * 0.82 + (input.throttle ? 0.12 : 0), 0, 1);
                    am.setEngineRPM(this._engineId, rpm);
                    // Wind rush grows with speed (v2.47).
                    try { am.setWindIntensity?.(speedRatio); } catch (e) { /* ignore */ }
                    // Wet tyre-spray hiss while raining at speed (v2.49).
                    try { am.setSprayIntensity?.(raining ? speedRatio : 0); } catch (e) { /* ignore */ }
                    am.spatialAudio.updateSoundPosition?.(this._engineId, [vehicle.position.x, vehicle.position.y, vehicle.position.z]);
                }
            }
        } catch (e) { /* ignore */ }
        // Exhaust backfire on throttle lift at speed (edge-triggered, v2.51)
        {
            const thrNow = !!input.throttle;
            if (!thrNow && state._thrPrev && Math.abs(state.speed) > 12 && Math.random() < 0.6) {
                try { this.game.audioManager?.playBackfire?.(0.4 + Math.random() * 0.6); } catch (e) { /* ignore */ }
            }
            state._thrPrev = thrNow;
        }
        // Speed FOV kick: widen slightly with speed for a sense of velocity
        try {
            const cam = this.game.camera;
            if (cam) {
                const targetFov = 75 + speedRatio * 8;
                if (Math.abs(cam.fov - targetFov) > 0.05) { cam.fov += (targetFov - cam.fov) * Math.min(1, delta * 4); cam.updateProjectionMatrix(); }
            }
        } catch (e) { /* ignore */ }
        // Door thunk on hop-in + tyre skid while handbraking at speed
        if (!this._wasInVehicle) {
            this._wasInVehicle = true;
            state._doorT = 1.2; // GLB door swing (v2.53)
            try { this.game.audioManager?.playDoorThunk?.([vehicle.position.x, vehicle.position.y, vehicle.position.z]); } catch (e) { /* ignore */ }
            try { this.game.audioManager?.playStarter?.(); } catch (e) { /* ignore */ }
            // Entered car upgrades to LOD0 hero geometry (v2.73).
            try {
                const vt = String(vehicle.userData.type || '').replace('Vehicle_', '');
                if (vt && !vehicle.userData._lod0Tried) {
                    vehicle.userData._lod0Tried = true;
                    upgradeVehicleToLOD0(this.game.renderer, vehicle, vt).catch(() => {});
                }
            } catch (e) { /* ignore */ }
        }
        if (state._doorT > 0) state._doorT = Math.max(0, state._doorT - delta);
        this._skidCooldown -= delta;
        // v4.210 unflip mod: rolled + nearly stopped for 1.2s -> right the car
        try {
            this._tmpC.set(0, 1, 0).applyQuaternion(vehicle.quaternion);
            if (isOverturnedUp(this._tmpC.y) && Math.abs(state.speed) < 1.5) {
                this._flipT = (this._flipT || 0) + delta;
                if (this._flipT > 1.2) {
                    vehicle.rotation.x = 0; vehicle.rotation.z = 0;
                    vehicle.position.y = Math.max(vehicle.position.y, 0.5) + 0.6;
                    state.speed = 0; this._flipT = 0;
                    try { this.game.showNotification?.('🔧 UNFLIP', 'Car righted.'); } catch (e) { /* ignore */ }
                }
            } else this._flipT = 0;
        } catch (e) { this._flipT = 0; }
        this._collisionSndCd = (this._collisionSndCd || 0) - delta; // v4.197 crash-sound rate limit (sim-time)
        // Skid marks (v2.50): fade aging + lay marks every ~0.45 m of slide.
        try { this.game.particleEffects?.skidMarks?.update?.(delta); } catch (e) { /* ignore */ }
        if (input.handbrake && Math.abs(state.speed) > 8) {
            this._lastSkidDist = this._lastSkidDist ?? -10;
            if (Math.abs(state.distance - this._lastSkidDist) > 0.45) {
                this._lastSkidDist = state.distance;
                try {
                    const heading = this._tmpA.copy(this.velocity);
                    heading.y = 0;
                    if (heading.lengthSq() > 0.01) {
                        heading.normalize();
                        const right = this._tmpB.crossVectors(heading, _UP).normalize();
                        const vLen = spec.length || 4.5;
                        const vWid = spec.width || 1.9;
                        const rear = this._tmpC.copy(vehicle.position).addScaledVector(heading, -(vLen / 2 - 0.4));
                        const yaw = Math.atan2(heading.x, heading.z);
                        for (const s of [-1, 1]) {
                            const p = this._tmpD.copy(rear).addScaledVector(right, s * (vWid / 2 - 0.15));
                            this.game.particleEffects?.skidMarks?.addMark(p.x, p.z, yaw);
                        }
                    }
                } catch (e) { /* ignore */ }
            }
        }
        if (input.handbrake && Math.abs(state.speed) > 8 && this._skidCooldown <= 0) {
            this._skidCooldown = 0.45;
            try { this.game.audioManager?.playSkid?.([vehicle.position.x, vehicle.position.y, vehicle.position.z]); } catch (e) { /* ignore */ }
        }
        this._tickCooldown -= delta;
        if (Math.abs(state.steering) > 0.15 && this._tickCooldown <= 0) {
            this._tickCooldown = 0.4;
            try { this.game.audioManager?.playIndicatorTick?.(); } catch (e) { /* ignore */ }
        }
        this._beepCooldown -= delta;
        if (state.speed < -0.5 && this._beepCooldown <= 0) {
            this._beepCooldown = reverseBeepInterval(state.speed);
            try { this.game.audioManager?.playReverseBeep?.([vehicle.position.x, vehicle.position.y, vehicle.position.z]); } catch (e) { /* ignore */ }
        }
        // v4.23 (drive-game pattern): integrate vehicle motion at 120 Hz
        // substeps inside the 30 Hz SA-mobile sim tick (max 4 catch-up).
        const subSteps = Math.min(4, Math.max(1, Math.ceil(delta / (1 / 120))));
        for (let si = 0; si < subSteps; si++) this._integrateMotion(vehicle, state, input, settings, spec, raining, delta / subSteps);
        this._resolveVehicleCollisions(vehicle, state, delta); // v4.194: building push-out + crash damage
        // Wet-road spray mist behind the car at speed (v2.47).
        this._sprayCooldown = (this._sprayCooldown || 0) - delta;
        if (raining && Math.abs(state.speed) > 6 && this._sprayCooldown <= 0) {
            this._sprayCooldown = 0.12;
            try {
                const back = this._tmpA.copy(this.velocity).normalize().multiplyScalar(-2.4);
                const sprayPos = this._tmpB.copy(vehicle.position).add(back);
                sprayPos.y = 0.35;
                this.game.particleEffects?.triggerExhaust?.(sprayPos, 3);
            } catch (e) { /* ignore */ }
        }
        // v4.189: dry-exhaust puffs under throttle (pool was trigger-only
        // with no dry caller; spray above reuses the same pool when raining)
        this._exhaustCooldown = (this._exhaustCooldown || 0) - delta;
        if (!raining && input.throttle > 0.3 && Math.abs(state.speed) > 2 && this._exhaustCooldown <= 0) {
            this._exhaustCooldown = 0.15;
            try {
                const back = this._tmpA.copy(this.velocity).normalize().multiplyScalar(-2.2);
                const exPos = this._tmpB.copy(vehicle.position).add(back);
                exPos.y = Math.max(0.3, vehicle.position.y - 0.3);
                this.game.particleEffects?.triggerExhaust?.(exPos, 3);
            } catch (e) { /* ignore */ }
        }
        // Vertical motion for stunt jumps: gravity while airborne, ground glue otherwise.
        const _drive = vehicle.userData.drive;
        if (_drive) {
            _drive.vy = (_drive.vy || 0) - 9.81 * delta;
            vehicle.position.y += _drive.vy * delta;
            if (vehicle.position.y <= 0.5) {
                const impact = _drive.vy || 0;
                vehicle.position.y = 0.5;
                _drive.vy = 0;
                _drive.airborne = false;
                const dmg = landingDamage(impact);
                if (dmg > 0) {
                    state.condition = Math.max(0, (state.condition ?? 100) - dmg);
                    try { this.game.drivingSettings?.vibrate?.([20, 35, 20]); } catch (e) { /* ignore */ }
                    try { this.game.particleEffects?.triggerDust?.(vehicle.position, 3); } catch (e) { /* ignore */ }
                    try { this.game.player?.addShake?.(0.35); } catch (e) { /* ignore */ }
                }
            } else {
                _drive.airborne = true;
            }
        } else {
            vehicle.position.y = Math.max(0.5, vehicle.position.y);
        }
        // state.distance now accumulates inside _integrateMotion substeps (v4.23)
        vehicle.userData.speed = state.speed;

        this.updateVisuals(vehicle, state, input, delta);
        // Suspension pitch/roll (smoothed): squat under acceleration, lean in turns
        const accelNow = (state.speed - (state._prevSpeed || 0)) / Math.max(delta, 0.001);
        state._prevSpeed = state.speed;
        const pitchT = THREE.MathUtils.clamp(accelNow * 0.004, -0.06, 0.06);
        const rollT = THREE.MathUtils.clamp(-state.steering * Math.min(1, Math.abs(state.speed) / (spec.maxSpeed || 26)) * 0.07 + (state.condition < 20 && Math.abs(state.speed) > 2 ? Math.sin(state.distance * 2.0) * 0.035 : 0), -0.11, 0.11);
        vehicle.rotation.x += (pitchT - vehicle.rotation.x) * Math.min(1, delta * 6);
        vehicle.rotation.z += (rollT - vehicle.rotation.z) * Math.min(1, delta * 6);
        this.checkBounds(vehicle, state);
        // v4.191: damage smoke/fire (pools were trigger-only with no
        // callers; condition drops on bounds impacts, rises via wash/tuning)
        this._smokeCooldown = (this._smokeCooldown || 0) - delta;
        if (state.condition < 60 && this._smokeCooldown <= 0) {
            this._smokeCooldown = 0.18;
            try {
                const sp = this._tmpA.copy(vehicle.position);
                sp.y += 0.9;
                this.game.particleEffects?.triggerSmoke?.(sp, state.condition < 25 ? 4 : 2);
                if (state.condition < 25) this.game.particleEffects?.triggerFire?.(sp, 2);
            } catch (e) { /* ignore */ }
        }
    }

    // Pure motion integration (turn + traction velocity + position),
    // called in <=1/120s substeps from update(). No audio/edge side
    // effects here — those stay once-per-tick in update().
    _integrateMotion(vehicle, state, input, settings, spec, raining, delta) {
        // v4.214 GTA7 stepVehicle port: velocity-vector dynamics with lateral
        // grip bleed (handbrake slashes grip -> powerslides). Config derived
        // from the per-type spec so tuning/classes still differentiate cars.
        const condMul = state.condition <= 25 ? 0.72 : 1;
        const cfg = {
            enginePower: (spec.accel || 9) * 1.4,
            brakePower: 34,
            reverseMaxSpeed: (spec.maxSpeed || 26) * 0.34,
            maxSpeed: (spec.maxSpeed || 26) * condMul,
            drag: 0.06,
            rollingResistance: 4,
            turnRate: (spec.turn || 2) * 1.35,
            gripSpeed: 9,
            gripNormal: 10 * wetGripFactor(raining) * (settings.assist === false ? 0.55 : 1) * (0.7 + (spec.grip || 5) * 0.06),
            gripHandbrake: 0.7 * wetGripFactor(raining),
            handbrakeDrag: 4,
            handbrakeSteer: 1.4,
        };
        const s = { x: vehicle.position.x, z: vehicle.position.z, heading: vehicle.rotation.y, vx: state._vx || 0, vz: state._vz || 0 };
        const thr = (input.throttle ? 1 : 0) + (input.brake ? -1 : 0);
        const out = stepVehicleFor(s, { throttle: thr, steer: state.steering || 0, handbrake: !!input.handbrake }, cfg, delta);
        vehicle.position.x = out.x;
        vehicle.position.z = out.z;
        vehicle.rotation.y = out.heading;
        state._vx = out.vx; state._vz = out.vz;
        this.velocity.set(out.vx, 0, out.vz);
        const fx = -Math.sin(out.heading), fz = -Math.cos(out.heading);
        state.speed = out.vx * fx + out.vz * fz;
        state.distance = (state.distance || 0) + Math.hypot(out.vx, out.vz) * delta;
        state.lateral = out.lateral || 0;
        this.game?.driftSystem?.update(delta, { lateral: state.lateral, speed: Math.abs(state.speed) });
    }

    updateVisuals(vehicle, state, input, delta = 1 / 60) {
        // S5: roll/yaw tevy GLB wheel pivots on swapped hero cars.
        try { spinGltfWheels(vehicle, state.speed || 0, delta, state.steering ?? input.steer ?? 0); } catch (e) { /* ignore */ }
        // GLB door swing on hop-in (v2.53): left doors hinge +, right −.
        try {
            const doors = vehicle.userData.gltfDoors;
            if (Array.isArray(doors) && doors.length) {
                const a = doorSwingAngle(state._doorT || 0);
                for (const d of doors) d.rotation.y = (/L$/i.test(d.name || '') ? 1 : -1) * a;
            }
        } catch (e) { /* ignore */ }
        vehicle.children.forEach((child) => {
            if (child.geometry?.type === 'CylinderGeometry' && child.position.y < 0.6) {
                child.rotation.z -= state.speed * 0.08;
                if (child.position.x > 0) child.rotation.y = -state.steering * 0.42;
            }
            if (child.name === 'TailLight' && child.material) {
                try { child.material.emissiveIntensity = input.brake ? 3.4 : 1.1; } catch (e) { /* ignore */ }
            }
            if (child.name === 'ReverseLight' && child.material) {
                try { child.material.emissiveIntensity = (input.brake && state.speed < 0.5) ? 2.4 : 0.12; } catch (e) { /* ignore */ }
            }
            if ((child.name === 'RoofLightL' || child.name === 'RoofLightR') && child.material) {
                try {
                    const phase = Math.floor(performance.now() / 300) % 2;
                    const on = child.name === 'RoofLightL' ? phase === 0 : phase === 1;
                    child.material.emissiveIntensity = on ? 2.8 : 0.2;
                } catch (e) { /* ignore */ }
            }
            if ((child.name === 'IndicatorL' || child.name === 'IndicatorR') && child.material) {
                try {
                    const steer = input.steer || 0;
                    const active = child.name === 'IndicatorL' ? steer < -0.1 : steer > 0.1;
                    const blinkOn = Math.floor(performance.now() / 400) % 2 === 0;
                    child.material.emissiveIntensity = (active && blinkOn) ? 2.6 : 0.15;
                } catch (e) { /* ignore */ }
            }
        });
        if (input.handbrake && Math.abs(state.speed) > 8) this.game.drivingSettings?.vibrate(10);
    }

    checkBounds(vehicle, state) {
        const limit = 490;
        const outside = Math.abs(vehicle.position.x) > limit || Math.abs(vehicle.position.z) > limit;
        if (!outside) return;
        vehicle.position.x = THREE.MathUtils.clamp(vehicle.position.x, -limit, limit);
        vehicle.position.z = THREE.MathUtils.clamp(vehicle.position.z, -limit, limit);
        const hardHit = Math.abs(state.speed) > 5;
        state.speed *= -0.22;
        this._applyConditionDamage(vehicle, state, 3, hardHit ? 8 : 0); // v4.191 sparks via shared helper
        this.game.drivingSettings?.vibrate([20, 35, 20]);
    }

    // v4.194: shared condition damage (bounds hits + building crashes):
    // sparks scaled by severity, one-shot explosion at 0 (re-arms on repair).
    _applyConditionDamage(vehicle, state, dmg, sparks = 0) {
        if (sparks > 0) {
            try { this.game.particleEffects?.triggerSparks?.(vehicle.position, sparks); } catch (e) { /* ignore */ }
        }
        // v4.197: crash feedback wired (playCollision + triggerDust had zero
        // callers build-wide): thud scaled by damage, dust on hard hits.
        if (dmg >= 4 && (this._collisionSndCd || 0) <= 0) {
            this._collisionSndCd = 0.3;
            try { this.game.audioManager?.playCollision?.(dmg, [vehicle.position.x, vehicle.position.y, vehicle.position.z]); } catch (e) { /* ignore */ }
        }
        if (dmg >= 8) {
            try { this.game.particleEffects?.triggerDust?.(vehicle.position, Math.min(10, Math.round(dmg / 2))); } catch (e) { /* ignore */ }
        }
        state.condition = Math.max(0, (state.condition ?? 100) - dmg);
        if (state.condition <= 0 && !state._exploded) {
            state._exploded = true;
            try { this.game.particleEffects?.triggerExplosion?.(vehicle.position, 30, 3); } catch (e) { /* ignore */ }
            // v4.204 GTA7 wreck: player car worn out -> eject + heavy damage
            // (existing CharacterController death/respawn flow takes it from here)
            try {
                const pl = this.game.player;
                if (pl?.isInVehicle && pl.currentVehicle === vehicle) {
                    pl.exitVehicle?.();
                    pl.takeDamage?.(60);
                }
            } catch (e) { /* ignore */ }
        } else if (state.condition > 0) {
            state._exploded = false;
        }
    }

    // v4.194: player vehicle vs building grid (was missing entirely — the
    // streamed SpatialGrid only resolved on-foot entities). Circle push-out
    // via the same resolveCollisions path; push-out distance / dt estimates
    // closing speed for crashDamage (gta7 collide pattern).
    _resolveVehicleCollisions(vehicle, state, delta) {
        const sw = this.game.streamedWorld;
        if (sw?.resolveCollisions) {
            const px = vehicle.position.x, pz = vehicle.position.z;
            let r = null;
            try { r = sw.resolveCollisions(px, pz, radiusForSpec(vehicle.userData?.spec)); } catch (e) { /* ignore */ } // v4.211 profile radius (was flat 1.6)
            if (r) {
                const pushed = Math.hypot(r.x - px, r.z - pz);
                vehicle.position.x = r.x;
                vehicle.position.z = r.z;
                if (pushed > 0.001) {
                    const impactSpeed = pushed / Math.max(delta || 0, 0.001);
                    const dmg = crashDamage(impactSpeed);
                    if (dmg > 0) { // free bump / wall scrape below GTA7 threshold
                        this._applyConditionDamage(vehicle, state, dmg, Math.min(14, Math.round(dmg)));
                        state.speed = impactSpeed > 18 ? state.speed * -0.18 : state.speed * 0.3;
                        try { this.game.drivingSettings?.vibrate([25, 45, 25]); } catch (e) { /* ignore */ }
                    }
                }
            }
        }
        this._resolveCarCar(vehicle, state); // v4.201 GTA7 shared collide pass (lite)
    }

    // v4.201: player vehicle vs AI traffic cars — circle separation +
    // closing-speed crash damage (momentum-lite vs GTA7 full exchange).
    _resolveCarCar(vehicle, state) {
        let list = null;
        try { list = this.game.aiTrafficSystem?.vehicles; } catch (e) { /* ignore */ }
        // v4.207 roadblocks join the same collide pass (static, mass from spec)
        try {
            const rbs = this.game.wantedSystem?.roadblocks;
            if (rbs?.length) list = [...(list || []), ...rbs.map(rb => ({ mesh: rb.mesh, _vx: 0, _vz: 0 }))];
        } catch (e) { /* ignore */ }
        if (!list?.length) return;
        const ry = vehicle.rotation?.y || 0;
        const fx = -Math.sin(ry), fz = -Math.cos(ry);
        let pvx = fx * (state.speed || 0), pvz = fz * (state.speed || 0);
        const ma = vehicle.userData?.spec?.mass || 1200;
        for (const tv of list) {
            const tm = tv?.mesh;
            if (!tm?.position || tm === vehicle) continue;
            const mb = tm.userData?.spec?.mass || tv.spec?.mass || 1200;
            const rSum = radiusForSpec(vehicle.userData?.spec) + radiusForSpec(tm.userData?.spec || tv.spec); // v4.211 profile radii
            const ov = carCarOverlap(vehicle.position.x, vehicle.position.z, tm.position.x, tm.position.z, rSum);
            if (!ov) continue;
            // v4.202 GTA7 mass-biased separation: player share = mb/(ma+mb)
            const fa = mb / (ma + mb);
            vehicle.position.x += ov.nx * ov.depth * fa;
            vehicle.position.z += ov.nz * ov.depth * fa;
            tm.position.x -= ov.nx * ov.depth * (1 - fa);
            tm.position.z -= ov.nz * ov.depth * (1 - fa);
            // GTA7 momentum exchange along the normal (restitution 0.4)
            const vn = (pvx - (tv._vx || 0)) * ov.nx + (pvz - (tv._vz || 0)) * ov.nz;
            if (vn < 0) {
                const imp = resolveCarImpulseFor(vn, ma, mb, 0.4);
                pvx += (imp / ma) * ov.nx; pvz += (imp / ma) * ov.nz;
                tv._vx = (tv._vx || 0) - (imp / mb) * ov.nx;
                tv._vz = (tv._vz || 0) - (imp / mb) * ov.nz;
                state.speed = pvx * fx + pvz * fz; // longitudinal channel (heading model)
                const dmg = crashDamage(-vn); // both take closing speed as impact
                if (dmg > 0) {
                    this._applyConditionDamage(vehicle, state, dmg, Math.min(14, Math.round(dmg)));
                    try { this.game.drivingSettings?.vibrate([25, 45, 25]); } catch (e) { /* ignore */ }
                    // NFS pursuit breaker: ramming a police unit cools the heat.
                    try {
                        const isCop = /police/i.test(String(tm.userData?.type || ''));
                        const wanted = this.game.wantedSystem;
                        if (isCop && wanted && (wanted.wantedLevel || 0) > 0) {
                            const cooled = wanted.coolHeat?.(pursuitBreakerHeat(dmg));
                            if (cooled) this.game.showNotification?.('🚔 PURSUIT BREAKER', `Rammed a police unit: heat -${cooled}.`);
                        }
                    } catch (e) { /* ignore */ }
                    // traffic damage + wreck/recycle (GTA7 damage->wreck path)
                    try {
                        const tu = tm.userData;
                        tu.health = (tu.health ?? 100) - dmg;
                        if (tu.health <= 0) {
                            this.game.particleEffects?.triggerExplosion?.(tm.position, 20, 2.5);
                            const rp = tv.route?.[0];
                            if (rp) { tm.position.set(rp.x, 0.5, rp.z); tv.routeIdx = 0; }
                            tu.health = 100; tv._speed = 0; tv._vx = 0; tv._vz = 0;
                        }
                    } catch (e) { /* ignore */ }
                }
            }
        }
    }
}
