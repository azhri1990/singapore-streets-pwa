import * as THREE from 'three';
import { ThirdPersonCamera } from '../world/SingaporeMap.js';
import { followDistance, lookLead, remapKey } from '../core/GameLoop.js';
import { radiusForSpec } from '../systems/ArcadeVehicleController.js'; // v4.223 GTA7 resolveActor radii

// v4.223 GTA7 resolveActor (Vehicles.ts): push an on-foot actor's circle
// out of any car it overlaps (cars static). Pure/unit-tested.
export function resolveActorFromCars(x, z, radius, cars) {
    let rx = x, rz = z;
    for (const c of cars || []) {
        const dx = rx - c.x, dz = rz - c.z;
        const rr = radius + (c.r || 1.9);
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2);
        if (d < 1e-4) { rx = c.x + rr; continue; }
        const push = rr - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
    }
    return { x: rx, z: rz };
}

// Reused hot-path temporaries (zero allocation per frame)
const _ccInput = new THREE.Vector3();
const _ccFwd = new THREE.Vector3();
const _ccRight = new THREE.Vector3();
const _ccMoveDir = new THREE.Vector3();
const _ccTargetVel = new THREE.Vector3();
const _ccEuler = new THREE.Euler();
const _ccTargetPos = new THREE.Vector3(); // v4.115: vehicle-camera scratch (was 6 allocs/frame)
const _ccFollowOffset = new THREE.Vector3();
const _ccLookPos = new THREE.Vector3();
const _ccUp = new THREE.Vector3(0, 1, 0);

/**
 * GTA-Style Character Controller
 * On-foot movement, running, jumping, swimming
 */

/** v4.377: aim-layer arm pitch - arms follow the camera pitch, clamped. */
export function aimArmPitchFor(pitch, base = -1.25) {
    const p = Math.max(-0.9, Math.min(0.9, Number(pitch) || 0));
    return base + p;
}

/** v4.378: landing squash 0..1 from the fall speed at touchdown. */
export function landingSquashFor(fallSpeed) {
    const s = Math.abs(Number(fallSpeed) || 0);
    return Math.max(0, Math.min(1, s / 12));
}

/** v4.378: idle arm sway (radians) for a breathing timer. */
export function idleSwayFor(t) {
    return Math.sin((Number(t) || 0) * 1.8) * 0.03;
}

/** v4.379: body bank (radians) into a turn, scaled by speed. */
export function bodyLeanFor(turnRate, speed = 4) {
    const t = Math.max(-3, Math.min(3, Number(turnRate) || 0));
    const s = Math.min(1, Math.max(0, Number(speed) || 0) / 4);
    return Math.max(-0.15, Math.min(0.15, -t * 0.05 * s)) || 0; // || 0: no -0
}

/** v4.411: walk-clip playback rate from ground speed (same tuning as peds). */
export function walkerTimeScale(speed) {
    const s = Number(speed) || 0;
    return Math.max(0.6, Math.min(1.8, s * 0.75));
}

/** v4.415: below this the walk clip pauses so a standing hero doesn't walk in place. */
export function walkerWalkPaused(speed) {
    return (Number(speed) || 0) < 0.3;
}

export const DIVE_SPEED = 12;
export const DIVE_LIFT = 3.2;
export const DIVE_SECONDS = 0.35;
export const DIVE_COOLDOWN = 0.9;

/** May the player dive right now? */
export function canDive({ onGround = false, swimming = false, cooldown = 0 } = {}) {
    return !!onGround && !swimming && !(Number(cooldown) > 0);
}

/** Velocity impulse for a dive in a (possibly zero) direction, falling back to facing. */
export function diveImpulse(dirX, dirZ, facingY = 0) {
    let x = Number(dirX) || 0;
    let z = Number(dirZ) || 0;
    const len = Math.hypot(x, z);
    if (len < 0.01) {
        const yaw = Number(facingY) || 0;
        x = -Math.sin(yaw);
        z = -Math.cos(yaw);
    } else {
        x /= len;
        z /= len;
    }
    return { x: x * DIVE_SPEED, z: z * DIVE_SPEED, y: DIVE_LIFT };
}

export const CLIMB_POSE_SECONDS = 0.4;

/** Arm reach-up pose over a mantle window t in 0..1 (radians on the shoulder). */
export function climbArmPose(t = 0) {
    const tt = Math.max(0, Math.min(1, Number(t) || 0));
    return -Math.sin(tt * Math.PI) * 1.1;
}

/** May the player deliberately drop off the roof hold? */
export function canDrop({ onRoof = false } = {}) {
    return !!onRoof;
}

/** Decaying camera shake offset for remaining shake time t (seconds). */
export function cameraShake(t = 0, duration = 0.35) {
    const d = Math.max(0.01, Number(duration) || 0.35);
    const remaining = Math.max(0, Math.min(d, Number(t) || 0));
    if (remaining <= 0) return 0;
    const p = 1 - remaining / d; // 0 at the start, 1 at the end
    return Math.sin(p * Math.PI * 6) * (1 - p) * 0.15;
}

/** Arm extension over a dive window t in 0..1 (reach out, then settle). */
export function diveArmPose(t = 0) {
    const tt = Math.max(0, Math.min(1, Number(t) || 0));
    return -1.4 * Math.sin(tt * Math.PI);
}

/** Arms during a wall-run: leading arm reaches along the wall, trailing balances. */
export function wallRunArmPose(t = 0) {
    const tt = Math.max(0, Math.min(1, Number(t) || 0));
    const k = Math.sin(tt * Math.PI);
    return { lead: -1.2 * k, trail: 0.8 * k };
}

/** Composite procedural pose for the movement states (arms + legs); the
 *  strongest active state wins. Null when no state is active. */
export function movementPose({ hang = false, wallRunT = 0, climbPoseT = 0, dropT = 0, diveT = 0, climbSeconds = CLIMB_POSE_SECONDS, diveSeconds = DIVE_SECONDS, wallRunSeconds = WALLRUN_SECONDS } = {}) {
    if (hang) return { armL: climbArmPose(0.5), armR: climbArmPose(0.5), legL: 0.3, legR: 0.3 };
    if (Number(wallRunT) > 0) {
        const wr = wallRunArmPose(1 - Number(wallRunT) / wallRunSeconds);
        return { armL: wr.lead, armR: wr.trail, legL: -0.2, legR: 0.2 };
    }
    if (Number(climbPoseT) > 0) {
        const a = climbArmPose(1 - Number(climbPoseT) / climbSeconds);
        return { armL: a, armR: a, legL: -0.25, legR: 0.25 };
    }
    if (Number(diveT) > 0) {
        const a = diveArmPose(1 - Number(diveT) / diveSeconds);
        return { armL: a, armR: a, legL: -0.15, legR: -0.15 };
    }
    if (Number(dropT) > 0) return { armL: -0.6, armR: -0.6, legL: 0.2, legR: 0.2 };
    return null;
}

export const HANG_OFFSET = 1.2;
export const HANG_SHIMMY_SPEED = 3;

/** Hang height below a ledge top. */
export function hangY(ledgeTop) {
    return Math.max(0.5, (Number(ledgeTop) || 0) - HANG_OFFSET);
}

/** Can a falling player grab this ledge (top relative to the feet)? */
export function canHang({ ledgeTop = null, feetY = 0, falling = true } = {}) {
    if (ledgeTop === null || ledgeTop === undefined || !falling) return false;
    const rise = (Number(ledgeTop) || 0) - (Number(feetY) || 0);
    return rise > 2.2 && rise <= 6; // too high to pull up, close enough to grab
}

/** Tangent along the box edge nearest to a point (for shimmying). */
export function ledgeTangent(px, pz, box) {
    if (!box) return { x: 0, z: 1 };
    const x = Number(px) || 0;
    const z = Number(pz) || 0;
    const d = [x - box.minX, box.maxX - x, z - box.minZ, box.maxZ - z];
    const i = d.indexOf(Math.min(...d));
    return i < 2 ? { x: 0, z: 1 } : { x: 1, z: 0 };
}

export const WALLRUN_SECONDS = 0.6;
export const WALLRUN_SPEED = 9;

/** May a wall-run start right now? (Matrix-style, while airborne and holding jump) */
export function canWallRun({ airborne = false, jumpHeld = false, swimming = false, hanging = false, wall = false, moveLen = 0 } = {}) {
    return !!airborne && !!jumpHeld && !swimming && !hanging && !!wall && Number(moveLen) > 0.01;
}

/** Run direction along the wall: the tangent edge, signed by the player's input. */
export function wallRunTangent(px, pz, box, dirX, dirZ) {
    const tan = ledgeTangent(px, pz, box);
    const along = tan.x ? Number(dirX) || 0 : Number(dirZ) || 0;
    const sign = along >= 0 ? 1 : -1;
    return { x: tan.x * sign, z: tan.z * sign };
}

/** May the player mantle right now? Airborne always may; from a roof only while
 *  jump is held (chained multi-ledge ascent); a cooldown blocks re-mantling. */
export function canMantleNow({ onGround = false, onRoof = false, jumpHeld = false, lockT = 0, moveLen = 0 } = {}) {
    if (!(Number(moveLen) > 0.01)) return false;
    if (Number(lockT) > 0) return false;
    if (!onGround) return true;
    return !!onRoof && !!jumpHeld;
}

/** v4.392: cinematic cutscene camera - a slow orbit offset around the actor.
 *  Returns {x, y, z} world-space camera position and the look-at height.
 *  Deterministic so it can be unit-tested; t is seconds since the scene began. */
export function cutsceneCameraPose(t, actorX, actorY, actorZ, baseAngle = 0, radius = 7) {
    const tt = Math.max(0, Number(t) || 0);
    const ease = Math.min(1, tt / 2.5); // ease the orbit in over 2.5 s
    const angle = (Number(baseAngle) || 0) + Math.PI * 0.85 + ease * 0.55 + Math.sin(tt * 0.18) * 0.12;
    const r = radius * (1.25 - 0.25 * ease); // gentle push-in
    return {
        x: actorX + Math.sin(angle) * r,
        y: actorY + 2.1 + Math.sin(tt * 0.35) * 0.18,
        z: actorZ + Math.cos(angle) * r,
        lookY: actorY + 1.35,
    };
}

export class CharacterController {
    constructor(scene, camera) {
        this.scene = scene;
        this.camera = camera;
        
        // Character state
        this.position = new THREE.Vector3(0, 1, 0);
        this.velocity = new THREE.Vector3();
        this.rotation = new THREE.Euler(0, 0, 0, 'YXZ');
        this.onGround = false;
        this.isRunning = false;
        this.isSwimming = false;
        this.isInVehicle = false;
        this.currentVehicle = null;
        
        // Stats
        this.health = 100;
        this.armor = 0;
        this.maxHealth = 100;
        this.maxArmor = 100;
        
        // Movement params
        this.walkSpeed = 5;
        this.runSpeed = 9;
        this.swimSpeed = 3;
        this.jumpForce = 6;
        this.gravity = -15;
        this.friction = 0.85;
        
        // Camera
        this.cameraDistance = 5;
        this.cameraHeight = 2;
        this.mouseSensitivity = 0.002;
        this.invertY = false; // v4.82: SettingsOverlay Controls toggle (was dead)
        this.keyRemap = {}; // v4.84: action -> KeyboardEvent.code (SettingsOverlay remap grid)
        
        // Input state
        this.keys = {};
        this.mouse = { x: 0, y: 0 };
        this.isPointerLocked = false;
        
        // External input for desktop controls
        this.externalMoveInput = new THREE.Vector3();
        this.externalRunning = false;
        this.boundResize = null;
        
        this.setupControls();
        this.createMesh();
    }
    
    createMesh() {
        // Simple character mesh (GTA-style)
        const group = new THREE.Group();
        group.rotation.order = 'YXZ'; // yaw first, then pitch lean stays facing travel direction
        
        // Body — v4.38 realism pass: woven-fabric canvas map (was flat
        // color, the main Roblox tell), broader-than-deep torso taper,
        // neck, default hair cap, hands and shoes below.
        let fabricMap = null;
        try {
            const fc = document.createElement('canvas'); fc.width = fc.height = 128;
            const fx = fc.getContext('2d');
            const id = fx.createImageData(128, 128);
            for (let i = 0; i < 128 * 128; i++) {
                const v = 112 + ((i % 128) % 2 ? 12 : -12) + (Math.floor(i / 128) % 2 ? 7 : -7) + ((i * 37) % 11);
                id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255;
            }
            fx.putImageData(id, 0, 0);
            fabricMap = new THREE.CanvasTexture(fc);
            fabricMap.wrapS = fabricMap.wrapT = THREE.RepeatWrapping; fabricMap.repeat.set(3, 2);
            if ('colorSpace' in fabricMap) fabricMap.colorSpace = THREE.SRGBColorSpace;
        } catch (e) { fabricMap = null; }
        const bodyGeo = new THREE.CapsuleGeometry(0.3, 1.2, 8, 16);
        const bodyMat = new THREE.MeshStandardMaterial({
            color: 0x2a4a8a,
            map: fabricMap,
            roughness: 0.88,
            metalness: 0.0
        });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 0.9;
        body.scale.set(1.12, 1, 0.8); // shoulders broader than deep
        body.castShadow = true;
        body.receiveShadow = true;
        body.userData.part = 'top';
        group.add(body);
        
        // Head
        const headGeo = new THREE.SphereGeometry(0.25, 16, 12);
        const headMat = new THREE.MeshStandardMaterial({
            color: 0xeac8a8,
            roughness: 0.55,
            metalness: 0.0,
            envMapIntensity: 0.7
        });
        const head = new THREE.Mesh(headGeo, headMat);
        head.position.y = 1.7;
        head.castShadow = true;
        head.receiveShadow = true;
        head.userData.part = 'skin';
        group.add(head);
        // Stylized face (v4.408): eyes/brows/mouth are head children so they
        // inherit head motion, and they carry no userData.part so the skin
        // recolor in CharacterCustomization leaves them dark.
        const faceMat = new THREE.MeshStandardMaterial({ color: 0x1d1512, roughness: 0.6, metalness: 0.0 });
        const eyeGeo = new THREE.SphereGeometry(0.03, 8, 6);
        const browGeo = new THREE.BoxGeometry(0.075, 0.018, 0.02);
        for (const sx of [-1, 1]) {
            const eye = new THREE.Mesh(eyeGeo, faceMat);
            eye.position.set(sx * 0.09, 0.06, -0.222);
            head.add(eye);
            const brow = new THREE.Mesh(browGeo, faceMat);
            brow.position.set(sx * 0.09, 0.115, -0.215);
            brow.rotation.z = sx * -0.15;
            head.add(brow);
        }
        const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.016, 0.02), faceMat);
        mouth.position.set(0, -0.07, -0.235);
        head.add(mouth);
        // Neck + default hair cap (hidden when a barber style is applied)
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.16, 10), headMat);
        neck.position.y = 1.5;
        neck.userData.part = 'skin';
        group.add(neck);
        const baseHair = new THREE.Mesh(
            new THREE.SphereGeometry(0.265, 16, 12, 0, Math.PI * 2, 0, 1.9),
            new THREE.MeshStandardMaterial({ color: 0x2b211c, roughness: 0.92, metalness: 0.0 }));
        baseHair.name = 'baseHair';
        baseHair.userData.part = 'hair';
        baseHair.position.y = 1.72;
        baseHair.rotation.x = 0.45; // covers top/back, face (-Z) open
        baseHair.castShadow = true;
        group.add(baseHair);
        
        // Arms
        const armGeo = new THREE.CapsuleGeometry(0.1, 0.6, 4, 8);
        const armMat = new THREE.MeshStandardMaterial({ 
            color: 0x2a4a8a, 
            roughness: 0.7, 
            metalness: 0.0 
        });
        const handGeo = new THREE.SphereGeometry(0.09, 10, 8);
        const handMat = new THREE.MeshStandardMaterial({ color: 0xeac8a8, roughness: 0.6, metalness: 0.0 });
        const leftArm = new THREE.Mesh(armGeo, armMat);
        leftArm.position.set(-0.45, 1.1, 0);
        leftArm.rotation.z = 0.3;
        leftArm.castShadow = true;
        leftArm.receiveShadow = true;
        leftArm.userData.part = 'skin';
        const leftHand = new THREE.Mesh(handGeo, handMat);
        leftHand.position.set(0, -0.42, 0);
        leftHand.userData.part = 'skin';
        leftArm.add(leftHand); // inherits swing
        group.add(leftArm);

        const rightArm = new THREE.Mesh(armGeo, armMat);
        rightArm.position.set(0.45, 1.1, 0);
        rightArm.rotation.z = -0.3;
        rightArm.castShadow = true;
        rightArm.receiveShadow = true;
        rightArm.userData.part = 'skin';
        const rightHand = new THREE.Mesh(handGeo, handMat);
        rightHand.position.set(0, -0.42, 0);
        rightHand.userData.part = 'skin';
        rightArm.add(rightHand);
        group.add(rightArm);
        
        // Legs
        const legGeo = new THREE.CapsuleGeometry(0.12, 0.7, 4, 8);
        const legMat = new THREE.MeshStandardMaterial({
            color: 0x1a2a4a,
            map: fabricMap,
            roughness: 0.9,
            metalness: 0.0
        });
        const shoeGeo = new THREE.BoxGeometry(0.16, 0.09, 0.32);
        const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.55, metalness: 0.05 });
        const leftLeg = new THREE.Mesh(legGeo, legMat);
        leftLeg.position.set(-0.15, 0.35, 0);
        leftLeg.castShadow = true;
        leftLeg.receiveShadow = true;
        leftLeg.userData.part = 'bottom';
        const leftShoe = new THREE.Mesh(shoeGeo, shoeMat);
        leftShoe.position.set(0, -0.47, -0.06); // facing is -Z
        leftShoe.castShadow = true;
        leftShoe.userData.part = 'shoes';
        leftLeg.add(leftShoe); // inherits stride swing
        group.add(leftLeg);

        const rightLeg = new THREE.Mesh(legGeo, legMat);
        rightLeg.position.set(0.15, 0.35, 0);
        rightLeg.castShadow = true;
        rightLeg.receiveShadow = true;
        rightLeg.userData.part = 'bottom';
        const rightShoe = new THREE.Mesh(shoeGeo, shoeMat);
        rightShoe.position.set(0, -0.47, -0.06);
        rightShoe.castShadow = true;
        rightShoe.userData.part = 'shoes';
        rightLeg.add(rightShoe);
        group.add(rightLeg);
        
        this.mesh = group;
        this._armL = leftArm;
        this._armR = rightArm;
        this._legL = leftLeg;
        this._legR = rightLeg;
        this._walkPhase = 0;
        this.mesh.position.copy(this.position);
        this.scene.add(this.mesh);
    }
    
    setupControls() {
        // Keyboard
        this.boundKeyDown = (e) => {
            this.keys[e.code] = true;
            if (e.code === remapKey(this.keyRemap, 'jump', 'Space')) {
                this.jumpHeld = true; // v4.369: jetpack thrust reads the held key
                if (this.onGround && !this.isSwimming) this.jump();
            }
            if (e.code === remapKey(this.keyRemap, 'sprint', 'ShiftLeft')) this.isRunning = true;
            if (e.code === remapKey(this.keyRemap, 'dodge', 'KeyC')) this.dive();
            if (e.code === remapKey(this.keyRemap, 'drop', 'KeyX')) this.dropDown();
        };
        
        this.boundKeyUp = (e) => {
            this.keys[e.code] = false;
            if (e.code === remapKey(this.keyRemap, 'jump', 'Space')) this.jumpHeld = false;
            if (e.code === remapKey(this.keyRemap, 'sprint', 'ShiftLeft')) this.isRunning = false;
        };

        // v4.158: focus loss / tab hide drops held keys (keyup never arrives)
        this.boundBlur = () => { this.keys = {}; this.isRunning = false; this.jumpHeld = false; };
        this.boundVisibility = () => { if (document.hidden) this.boundBlur(); };
        
        this.boundMouseMove = (e) => {
            if (!this.isPointerLocked) return;
            this.rotation.y -= e.movementX * this.mouseSensitivity;
            this.rotation.x -= e.movementY * this.mouseSensitivity * (this.invertY ? -1 : 1);
            this.rotation.x = Math.max(-Math.PI/3, Math.min(Math.PI/3, this.rotation.x));
        };
        
        this.boundClick = () => {
            if (!this.isPointerLocked && !this.isInVehicle) {
                // Only fine-pointer (mouse) devices use pointer lock; on touch
                // WebView it rejects with an unhandled UnknownError promise.
                const finePointer = (typeof window.matchMedia === 'function')
                    ? window.matchMedia('(pointer: fine)').matches
                    : true;
                if (!finePointer) return;
                try {
                    const p = document.body.requestPointerLock();
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                } catch (e) { /* ignore */ }
            }
        };
        
        this.boundPointerLockChange = () => {
            this.isPointerLocked = document.pointerLockElement === document.body;
        };
        
        window.addEventListener('keydown', this.boundKeyDown);
        window.addEventListener('keyup', this.boundKeyUp);
        window.addEventListener('blur', this.boundBlur); // v4.158
        document.addEventListener('visibilitychange', this.boundVisibility); // v4.158
        document.addEventListener('mousemove', this.boundMouseMove);
        document.addEventListener('click', this.boundClick);
        document.addEventListener('pointerlockchange', this.boundPointerLockChange);
    }
    
    tryEnterVehicle() {
        // Find nearest vehicle
        if (this.isInVehicle) return;
        
        let nearest = null;
        let minDist = 3;
        
        this.scene.traverse((obj) => {
            if (obj.userData && obj.userData.type && obj.userData.type.includes('Vehicle')) {
                const dist = this.position.distanceTo(obj.position);
                if (dist < minDist) {
                    minDist = dist;
                    nearest = obj;
                }
            }
        });
        
        if (nearest) {
            this.enterVehicle(nearest);
        }
    }
    
    enterVehicle(vehicle) {
        this.isInVehicle = true;
        this.currentVehicle = vehicle;
        // Quick shrink transition instead of instant hide (0.22s hop-in)
        this._scaleAnim = { t: 0.22, mode: 'in' };
        if (this.mesh) this.mesh.visible = true;
        // Reset the arcade drivetrain for a predictable start.
        vehicle.userData.drive = vehicle.userData.drive || { speed: 0, steering: 0, condition: 100, distance: 0 };
    }
    
    exitVehicle() {
        if (!this.isInVehicle || !this.currentVehicle) return;
        
        this.isInVehicle = false;
        const exitOffset = _ccFollowOffset.set(1.8, 1, 0).applyAxisAngle(_ccUp, this.currentVehicle.rotation.y); // v4.115 scratch
        this.position.copy(this.currentVehicle.position).add(exitOffset);
        this.mesh.visible = true;
        if (this.mesh) this.mesh.scale.setScalar(0.01);
        this._scaleAnim = { t: 0.22, mode: 'out' };
        this.currentVehicle = null;
    }
    
    tryExitVehicle() {
        this.exitVehicle();
    }
    
    playAttackAnim() {
        this._attackT = 0.25;
    }

    jump() {
        if (this.onGround) {
            this.velocity.y = this.jumpForce;
            this.onGround = false;
        }
    }

    /** Kick the camera for an impact (crashes, hard landings). */
    addShake(seconds = 0.35) {
        this._shakeT = Math.max(this._shakeT || 0, Math.max(0, Number(seconds) || 0));
    }

    // Evasive dive (Max Payne shootdodge, without the dive clip): a burst of
    // speed with brief invulnerability, on a cooldown.
    dive() {
        if (!canDive({ onGround: this.onGround, swimming: this.isSwimming, cooldown: this._diveCd })) return false;
        const k = this.keys || {};
        const fwd = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
        const strafe = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
        const yaw = this.rotation?.y || 0;
        const dx = -Math.sin(yaw) * fwd + Math.cos(yaw) * strafe;
        const dz = -Math.cos(yaw) * fwd - Math.sin(yaw) * strafe;
        const imp = diveImpulse(dx, dz, yaw);
        this.velocity.x = imp.x;
        this.velocity.z = imp.z;
        this.velocity.y = Math.max(this.velocity.y, imp.y);
        this.onGround = false;
        this._diveT = DIVE_SECONDS;
        this._diveCd = DIVE_COOLDOWN;
        return true;
    }

    // Deliberate drop from the roof hold or a ledge hang (X): release and fall.
    dropDown() {
        if (this._hang) { this._hang = null; this.velocity.y = -2; this._dropT = 0.3; return true; }
        if (!canDrop({ onRoof: this._climbGroundY != null })) return false;
        this._climbGroundY = null;
        this._roofBox = null;
        this.velocity.y = -2;
        this._dropT = 0.3;
        return true;
    }

    // Mantle onto a low roof found by the streamed world's ledge query. The
    // roof hold stands in for a platform until the player leaves its footprint
    // or jumps off (getGroundHeight honours _climbGroundY). Returns true when
    // the player was pulled up.
    _tryMantle(moveDir, maxRise = 6) {
        const len = moveDir?.length?.() || 0;
        if (!(len > 0.01)) return false;
        const fx = moveDir.x / len, fz = moveDir.z / len;
        try {
            const box = this.game.streamedWorld?.ledgeBoxAt?.(this.position.x + fx * 1.1, this.position.z + fz * 1.1, 0.5, this.position.y, maxRise);
            if (!box) return false;
            this._roofBox = box;
            this._climbGroundY = box.maxY;
            this._mantleLockT = 2; // no instant re-mantle while falling past it
            this.position.y = box.maxY;
            this.position.x += fx * 0.9;
            this.position.z += fz * 0.9;
            this.velocity.y = 0;
            this.onGround = true;
            this._climbPoseT = CLIMB_POSE_SECONDS;
            return true;
        } catch (e) { return false; }
    }

    // Ledge hang: grab a ledge too high to pull up while falling, shimmy along
    // it, climb with jump or drop with X.
    _updateHang(delta, moveDir) {
        const dt = Math.max(0, Number(delta) || 0);
        if (this._hang) {
            const h = this._hang;
            if (this.jumpHeld) { // pull up
                this._climbGroundY = h.top;
                this._roofBox = h.box;
                this.position.y = h.top;
                this._climbPoseT = CLIMB_POSE_SECONDS;
                this._hang = null;
                this.velocity.set(0, 0, 0);
                this.onGround = true;
                return true;
            }
            const k = this.keys || {};
            const tan = ledgeTangent(this.position.x, this.position.z, h.box);
            const along = tan.z
                ? (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0)
                : (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
            if (along) {
                this.position.x += tan.x * along * HANG_SHIMMY_SPEED * dt;
                this.position.z += tan.z * along * HANG_SHIMMY_SPEED * dt;
            }
            const b = h.box;
            const off = this.position.x < b.minX - 0.6 || this.position.x > b.maxX + 0.6 || this.position.z < b.minZ - 0.6 || this.position.z > b.maxZ + 0.6;
            if (off) { this._hang = null; return false; }
            this.position.y = hangY(h.top);
            this.velocity.set(0, 0, 0);
            return true;
        }
        if (this.onGround || this.isSwimming || this.velocity.y > 0) return false;
        if (this.jumpHeld) return false; // holding jump wall-runs instead of grabbing
        const len = moveDir?.length?.() || 0;
        if (len <= 0.01) return false; // grab deliberately, by moving into the wall
        const fx = moveDir.x / len, fz = moveDir.z / len;
        try {
            const box = this.game.streamedWorld?.ledgeBoxAt?.(this.position.x + fx * 1.1, this.position.z + fz * 1.1, 0.5, this.position.y, 6);
            if (!box) return false;
            if (!canHang({ ledgeTop: box.maxY, feetY: this.position.y, falling: true })) return false;
            this._hang = { box, top: box.maxY };
            this.position.y = hangY(box.maxY);
            this.velocity.set(0, 0, 0);
            return true;
        } catch (e) { return false; }
    }

    // Wall-run: while airborne and holding jump beside a wall, run along it
    // briefly with reduced gravity (Matrix-style). Pure gates are exported.
    _updateWallRun(delta, moveDir) {
        const dt = Math.max(0, Number(delta) || 0);
        if ((this._wallRunT || 0) > 0) {
            this._wallRunT = Math.max(0, this._wallRunT - dt);
            const tan = this._wallRunTan || { x: 1, z: 0 };
            this.velocity.x = tan.x * WALLRUN_SPEED;
            this.velocity.z = tan.z * WALLRUN_SPEED;
            this.velocity.y = Math.max(this.velocity.y, -0.5);
            if (!this.jumpHeld) this._wallRunT = 0;
            return true;
        }
        const len = moveDir?.length?.() || 0;
        if (this.onGround || this.isSwimming || this._hang || !this.jumpHeld || len <= 0.01) return false;
        const fx = moveDir.x / len, fz = moveDir.z / len;
        let box = null;
        try { box = this.game.streamedWorld?.wallAt?.(this.position.x + fx * 0.9, this.position.z + fz * 0.9, 0.5) || null; } catch (e) { box = null; }
        if (!canWallRun({ airborne: !this.onGround, jumpHeld: this.jumpHeld, swimming: this.isSwimming, hanging: !!this._hang, wall: !!box, moveLen: len })) return false;
        this._wallRunTan = wallRunTangent(this.position.x, this.position.z, box, fx, fz);
        this._wallRunT = WALLRUN_SECONDS;
        return true;
    }
    
    setMoveInput(x, z, running = false) {
        this.externalMoveInput.set(x, 0, z);
        this.externalRunning = running;
    }

    clearExternalInput() {
        this.externalMoveInput.set(0,0,0);
        this.externalRunning = false;
    }

    update(delta) {
        if (!this.mesh || !this.scene) return;
        // v4.411: skinned hero walker - drive its mixer and match the walk
        // clip to ground speed. The procedural mesh stays as the fallback.
        if (this._walker) {
            const speed = Math.hypot(this.velocity.x, this.velocity.z);
            if (this._walker.walkAction) {
                this._walker.walkAction.paused = walkerWalkPaused(speed);
                if (!this._walker.walkAction.paused) this._walker.walkAction.timeScale = walkerTimeScale(speed);
            }
            try { this._walker.mixer.update(delta); } catch (e) { /* ignore */ }
        }
        this._prevVy = this.velocity.y; // v4.378: fall speed before the physics step (for landing squash)
        this._diveT = Math.max(0, (this._diveT || 0) - delta);
        this._diveCd = Math.max(0, (this._diveCd || 0) - delta);
        this._shakeT = Math.max(0, (this._shakeT || 0) - delta);

        if (this.inputLocked) {
            this.velocity.set(0, 0, 0);
            this.mesh.position.copy(this.position);
            this.mesh.rotation.y = this.rotation.y;
            this.updateCamera();
            return;
        }

        // Hop-in/hop-out scale transition (0.22s)
        if (this._scaleAnim && this.mesh) {
            const anim = this._scaleAnim;
            anim.t -= delta;
            const p = Math.max(0, Math.min(1, 1 - anim.t / 0.22));
            this.mesh.scale.setScalar(Math.max(0.01, anim.mode === 'in' ? 1 - p : p));
            this.mesh.position.copy(this.position);
            if (anim.t <= 0) {
                this.mesh.scale.setScalar(1);
                if (anim.mode === 'in') this.mesh.visible = false;
                this._scaleAnim = null;
            }
        }

        if (this.isInVehicle) {
            this.updateInVehicle(delta);
            return;
        }
        
        // Movement input (reused temp — no per-frame allocation)
        const input = _ccInput.set(0, 0, 0);
        if (this.externalMoveInput.lengthSq() > 0) {
            input.copy(this.externalMoveInput);
        } else {
            if (this.keys[remapKey(this.keyRemap, 'forward', 'KeyW')] || this.keys['ArrowUp']) input.z -= 1;
            if (this.keys[remapKey(this.keyRemap, 'back', 'KeyS')] || this.keys['ArrowDown']) input.z += 1;
            if (this.keys[remapKey(this.keyRemap, 'left', 'KeyA')] || this.keys['ArrowLeft']) input.x -= 1;
            if (this.keys[remapKey(this.keyRemap, 'right', 'KeyD')] || this.keys['ArrowRight']) input.x += 1;
        }
        
        const isRunning = this.externalMoveInput.lengthSq() > 0 ? this.externalRunning : this.isRunning;
        
        // Normalize input
        if (input.length() > 0) {
            input.normalize();
        }
        
        // Apply rotation to input
        _ccEuler.set(0, this.rotation.y, 0);
        const forward = _ccFwd.set(0, 0, -1).applyEuler(_ccEuler);
        const right = _ccRight.set(1, 0, 0).applyEuler(_ccEuler);

        const moveDir = _ccMoveDir.set(0, 0, 0);
        moveDir.addScaledVector(forward, -input.z);
        moveDir.addScaledVector(right, input.x);
        
        // Speed
        const speed = isRunning ? this.runSpeed : this.walkSpeed;
        const targetVel = moveDir.multiplyScalar(speed);
        
        // Apply movement
        this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVel.x, 0.2);
        this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVel.z, 0.2);
        if (this._hang) { this.velocity.x = 0; this.velocity.z = 0; } // hanging holds the wall
        
        // Gravity (a ledge hang holds its height until climbed or dropped)
        if (!this._hang) this.velocity.y += this.gravity * delta;
        
        // Update position
        this.position.x += this.velocity.x * delta;
        this.position.y += this.velocity.y * delta;
        this.position.z += this.velocity.z * delta;

        // v4.223 GTA7 resolveActor: on-foot player pushed out of cars
        try {
            const cars = [];
            for (const tv of this.game.aiTrafficSystem?.vehicles || []) {
                if (tv?.mesh?.position) cars.push({ x: tv.mesh.position.x, z: tv.mesh.position.z, r: radiusForSpec(tv.mesh.userData?.spec || tv.spec) });
            }
            if (cars.length) {
                const pr = resolveActorFromCars(this.position.x, this.position.z, 0.4, cars);
                this.position.x = pr.x; this.position.z = pr.z;
            }
        } catch (e) { /* ignore */ }
        
        // Ground collision (supports platforms / climb tops / water via injected helpers)
        const groundY = typeof this.getGroundHeight === 'function' ? this.getGroundHeight(this.position) : 1;
        if (this.position.y <= groundY) {
            this.position.y = groundY;
            this.velocity.y = 0;
            this.onGround = true;
        } else {
            this.onGround = false;
        }

        // Mantle: airborne, or chained from a roof while holding jump.
        this._mantleLockT = Math.max(0, (this._mantleLockT || 0) - delta);
        if (!this.isSwimming && canMantleNow({ onGround: this.onGround, onRoof: this._climbGroundY != null, jumpHeld: this.jumpHeld, lockT: this._mantleLockT, moveLen: moveDir.length() })) {
            this._tryMantle(moveDir, this._climbGroundY != null ? 6 : 2.2);
        }
        // Drop the roof hold when off the roof or jumping off it.
        if (this._climbGroundY != null) {
            const b = this._roofBox;
            const off = !b || this.position.x < b.minX - 0.6 || this.position.x > b.maxX + 0.6 || this.position.z < b.minZ - 0.6 || this.position.z > b.maxZ + 0.6;
            if (off || this.velocity.y > 0.5) { this._climbGroundY = null; this._roofBox = null; }
        }
        this._updateWallRun(delta, moveDir);
        this._updateHang(delta, moveDir);

        // Swimming check (water zones injected by GTAExpansionSystem)
        const inWater = typeof this.isInWater === 'function' && this.isInWater(this.position);
        if (inWater) {
            this.isSwimming = true;
            this.velocity.y = Math.max(this.velocity.y, -this.swimSpeed);
            if (this.position.y < groundY) this.position.y = groundY;
        } else if (this.position.y < 0.5) {
            this.isSwimming = true;
            this.velocity.y = Math.max(this.velocity.y, -this.swimSpeed);
        } else {
            this.isSwimming = false;
        }
        
        // Friction
        this.velocity.x *= this.friction;
        this.velocity.z *= this.friction;
        
        // Update mesh
        this.mesh.position.copy(this.position);
        this.mesh.rotation.y = this.rotation.y;
        // v4.379: turn lean - the body banks into hard turns while moving
        const yawDelta = this.rotation.y - (this._prevYaw ?? this.rotation.y);
        this._prevYaw = this.rotation.y;
        const turnRate = delta > 0 ? yawDelta / delta : 0;
        const horizSpeedNow = Math.hypot(this.velocity.x, this.velocity.z);
        const targetLean = bodyLeanFor(turnRate, horizSpeedNow);
        this._lean = (this._lean || 0) + (targetLean - (this._lean || 0)) * Math.min(1, delta * 8);
        this.mesh.rotation.z = this._lean;

        // Walk-cycle limb swing (GTA-style stride, speed-scaled; decays to idle)
        const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
        if (this._armL && this._armR && this._legL && this._legR) {
            if (horizSpeed > 0.3 && this.onGround) {
                this._walkPhase += delta * horizSpeed * 1.7;
                const swing = Math.sin(this._walkPhase) * 0.55 * Math.min(1, horizSpeed / 6);
                this._armL.rotation.x = swing;
                this._armR.rotation.x = -swing;
                this._legL.rotation.x = -swing;
                this._legR.rotation.x = swing;
            } else {
                this._armL.rotation.x *= 0.8;
                this._armR.rotation.x *= 0.8;
                this._legL.rotation.x *= 0.8;
                this._legR.rotation.x *= 0.8;
            }
        }
        // v4.378: idle breathing - a slow arm sway instead of a dead pose
        if (horizSpeed <= 0.3 && this.onGround && this._armL && this._armR) {
            this._idlePhase = (this._idlePhase || 0) + delta;
            const sway = idleSwayFor(this._idlePhase);
            this._armL.rotation.x = sway;
            this._armR.rotation.x = -sway;
        } else {
            this._idlePhase = 0;
        }
        // Procedural movement poses (hang, wall-run, mantle, dive, drop) - pure
        // table in movementPose, applied after the walk/idle limb code.
        this._climbPoseT = Math.max(0, (this._climbPoseT || 0) - delta);
        this._dropT = Math.max(0, (this._dropT || 0) - delta);
        if (this._armL && this._armR) {
            const pose = movementPose({ hang: !!this._hang, wallRunT: this._wallRunT, climbPoseT: this._climbPoseT, dropT: this._dropT, diveT: this._diveT });
            if (pose) {
                this._armL.rotation.x = pose.armL;
                this._armR.rotation.x = pose.armR;
                if (this._legL && this._legR) {
                    this._legL.rotation.x = pose.legL;
                    this._legR.rotation.x = pose.legR;
                }
            }
        }
        // v4.378: landing squash - legs bend briefly on a hard touchdown
        const wasOnGround = this._wasOnGround;
        this._wasOnGround = this.onGround;
        if (!wasOnGround && this.onGround && this._prevVy < -4) {
            this._landT = 0.18 * landingSquashFor(this._prevVy);
        }
        if (this._landT > 0 && this._legL && this._legR) {
            this._landT = Math.max(0, this._landT - delta);
            const k = this._landT / 0.18;
            this._legL.rotation.x -= k * 0.25;
            this._legR.rotation.x -= k * 0.25;
        }
        // Sprint lean: torso pitches forward with speed (negative X = toward -Z facing)
        const leanT = horizSpeed > 0.3 ? (isRunning ? -0.22 : -0.08) : 0;
        this.mesh.rotation.x += (leanT - this.mesh.rotation.x) * Math.min(1, delta * 6);

        // Attack punch overlay (decays over 0.25s, overrides right-arm swing)
        if (this._attackT > 0 && this._armR) {
            this._attackT -= delta;
            const p = Math.max(0, 1 - this._attackT / 0.25);
            this._armR.rotation.x = -Math.sin(p * Math.PI) * 1.15;
        }
        // Aim pose: both arms raised forward while aiming
        if (this._aimPose && this._armL && this._armR) {
            // v4.377: upper-body aim layer - arms track the camera pitch
            // (positive pitch = camera above looking down -> arms lower)
            // instead of a fixed pose, while the legs keep their walk cycle.
            const armPitch = aimArmPitchFor(this.rotation.x);
            this._armL.rotation.x = armPitch;
            this._armR.rotation.x = armPitch;
        }

        // Update camera
        this.updateCamera();
    }
    
    updateInVehicle(delta) {
        // Camera follows vehicle; users may choose a closer driving view.
        // v4.37: gta7 follow-cam framing — distance pulls in with speed
        // (followDistance) and the look point leads the velocity
        // (lookLead, stiffness ~3.2/s matches the 0.1/step lerp at 30 Hz).
        if (this.currentVehicle) {
            const vehiclePos = this.currentVehicle.position;
            const close = this.drivingSettings?.camera === 'close';
            const spd = this.currentVehicle.userData.drive?.speed || 0;
            const baseDist = close ? 7 : 12;
            const dist = followDistance(baseDist, close ? 0.08 : 0.15, spd);
            const targetPos = _ccTargetPos.copy(vehiclePos);
            const followOffset = _ccFollowOffset.set(0, close ? 4.5 : 8, dist).applyAxisAngle(_ccUp, this.currentVehicle.rotation.y);
            targetPos.add(followOffset);
            this.camera.position.lerp(targetPos, 1 - Math.exp(-3.5 * (delta || 1 / 60))); // v4.221 frame-rate independent (was fixed 0.1/step tuned for 30Hz)
            const fwd = _ccFwd.set(0, 0, -1).applyAxisAngle(_ccUp, this.currentVehicle.rotation.y);
            const lead = lookLead(3.2, spd, 0);
            const lookPos = _ccLookPos.copy(vehiclePos).addScaledVector(fwd, Math.max(-8, Math.min(10, lead.forward)));
            this.camera.lookAt(lookPos);
        }
    }
    
    updateCamera() {
        if (this.isInVehicle) return;

        // v4.392: during a cutscene/dialogue the input is locked - ease the
        // camera into a slow cinematic orbit instead of the normal follow cam.
        if (this.inputLocked) {
            this._cutsceneT = (this._cutsceneT || 0) + 1 / 60;
            const pose = cutsceneCameraPose(this._cutsceneT, this.position.x, this.position.y, this.position.z, this.rotation.y);
            _ccTargetPos.set(pose.x, pose.y, pose.z);
            this.camera.position.lerp(_ccTargetPos, 1 - Math.exp(-2.2 / 60));
            _ccLookPos.set(this.position.x, pose.lookY, this.position.z);
            this.camera.lookAt(_ccLookPos);
            return;
        }
        this._cutsceneT = 0;

        if (!this.thirdPersonCamera) {
            this.thirdPersonCamera = new ThirdPersonCamera(this.camera, this.mesh);
        }
        
        // Update camera angle from mouse rotation
        this.thirdPersonCamera.angle = this.rotation.y;
        this.thirdPersonCamera.pitch = this.rotation.x;
        
        this.thirdPersonCamera.update(1/60);
        // Impact camera shake (skipped for reduced-motion players).
        if ((this._shakeT || 0) > 0) {
            let reduced = false;
            try { reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
            if (!reduced && this.camera) {
                const off = cameraShake(this._shakeT);
                this.camera.position.x += off;
                this.camera.position.y += off * 0.6;
            }
        }
    }
    
    takeDamage(amount) {
        if ((this._diveT || 0) > 0) return; // dive i-frames
        const dmg = Math.max(0, Number(amount) || 0);
        if (dmg <= 0) return;
        this.addShake(Math.min(0.35, 0.1 + dmg * 0.01)); // impact feel on every real hit
        if (this.armor > 0) {
            const armorDamage = Math.min(this.armor, amount);
            this.armor -= armorDamage;
            amount -= armorDamage;
        }
        this.health = Math.max(0, this.health - amount);
        
        if (this.health <= 0) {
            this.die();
        }
    }
    
    die() {
        // Death animation / respawn
        console.log('Character died');
        this.health = this.maxHealth;
        this.armor = 0;
        this.position.set(0, 1, 0);
        this.velocity.set(0, 0, 0);
    }
    
    heal(amount) {
        this.health = Math.min(this.maxHealth, this.health + amount);
    }
    
    addArmor(amount) {
        this.armor = Math.min(this.maxArmor, this.armor + amount);
    }

    // v4.411: some boot path detaches the hero limbs (observed parent=null
    // while _armL/_legL references survive). Re-attach defensively; keeping
    // the original references preserves the walk-cycle animation.
    ensureLimbs() {
        if (!this.mesh) return false;
        let restored = false;
        for (const part of [this._armL, this._armR, this._legL, this._legR]) {
            if (!part) continue;
            if (part.parent !== this.mesh) {
                this.mesh.add(part);
                restored = true;
            }
            // The walker owns the visible body; a repaired limb must not
            // pop back on beside it.
            if (this._walker && part.visible) part.visible = false;
        }
        return restored;
    }

    destroy() {        // Remove event listeners
        window.removeEventListener('keydown', this.boundKeyDown);
        window.removeEventListener('keyup', this.boundKeyUp);
        window.removeEventListener('blur', this.boundBlur); // v4.158
        document.removeEventListener('visibilitychange', this.boundVisibility); // v4.158
        document.removeEventListener('mousemove', this.boundMouseMove);
        document.removeEventListener('click', this.boundClick);
        document.removeEventListener('pointerlockchange', this.boundPointerLockChange);
        
        // Remove mesh from scene
        if (this.mesh && this.scene) {
            this.scene.remove(this.mesh);
            this.mesh.traverse((obj) => {
                if (obj.geometry) obj.geometry.dispose();
                if (obj.material) obj.material.dispose();
            });
        }
    }
}
