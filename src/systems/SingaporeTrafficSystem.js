import * as THREE from 'three';
import { SingaporeCurrentState } from './SingaporeCurrentState.js'; // v4.255 live COE premiums
/**
 * Singapore Traffic System
 * Realistic Singapore traffic: ERP, traffic lights, lane discipline, COE
 */

// v4.195: shared signal phase clock (58s cycle: green 25 / yellow 3 /
// red 25 / all-red clearance 5), per-intersection offset. Pure/unit-tested.
export function trafficPhaseAt(tSec, offset = 0) {
    const c = ((tSec + offset) % 58 + 58) % 58;
    if (c < 25) return 'green';
    if (c < 28) return 'yellow';
    if (c < 53) return 'red';
    return 'clearance';
}

// Stop-line decision for AI (and reusable by player systems): hold on
// red/clearance within 14m of the head centre; on yellow only when close
// enough to stop comfortably (<=8m). Green never stops.
export function shouldStopAtLight(distToHead, phase) {
    if (phase === 'red' || phase === 'clearance') return distToHead >= 0 && distToHead < 14;
    if (phase === 'yellow') return distToHead >= 0 && distToHead <= 8;
    return false;
}

export class SingaporeTrafficSystem {
    constructor(game, callbacks = {}) {
        this.game = game;
        this._cb = callbacks; // callback-DI: cross-system signals without direct coupling
        this.trafficLights = [];
        this.vehicles = [];
        this.erpGantries = [];
        this.trafficDensity = 1.0;
        this.timeOfDay = 12;
        this._elapsed = 0; // v4.195 phase clock (sim seconds via update(delta))
        this._syncT = 0;
        // Argon-games port: streamed chunk registry (cx,cz -> {cx,cz,wx,wz,roadLanes}).
        this.activeChunks = new Map();
        this._lastStreamedChunkX = null;
        this._lastStreamedChunkZ = null;
        this.chunkLoadRadius = 2; // 5x5 window (~600m x 600m active world)
    }

    // Safe callback emitter (argon-games callback-DI pattern). Missing
    // callbacks are no-ops so the system never throws when unwired.
    _emit(name, ...args) {
        const cb = this._cb && this._cb[name];
        if (typeof cb === 'function') cb(...args);
    }

    // v4.195: nearest visible signal head + its phase (AI stop decision).
    shouldStopFor(pos) {
        try {
            const heads = this.game?.singaporeDetails?.trafficLightHeads;
            if (!heads?.length || !pos) return false;
            let best = null, bestD = Infinity;
            heads.forEach((h, i) => {
                const d = Math.hypot(h.x - pos.x, h.z - pos.z);
                if (d < bestD) { bestD = d; best = i; }
            });
            if (best === null) return false;
            return shouldStopAtLight(bestD, trafficPhaseAt(this._elapsed || 0, best * 7));
        } catch (e) { return false; }
    }

    // v4.195: drive SingaporeDetails lamp materials from the phase clock
    // (throttled; only emissiveIntensity flips, no per-frame material churn).
    _syncDetailHeads() {
        const heads = this.game?.singaporeDetails?.trafficLightHeads;
        if (!heads?.length) return;
        heads.forEach((h, i) => {
            const phase = trafficPhaseAt(this._elapsed || 0, i * 7);
            h.red.emissiveIntensity = (phase === 'red' || phase === 'clearance') ? 2.2 : 0.05;
            h.yellow.emissiveIntensity = phase === 'yellow' ? 2.2 : 0.05;
            h.green.emissiveIntensity = phase === 'green' ? 2.2 : 0.05;
        });
    }

    // Traffic light states
    createTrafficLight(position) {
        const light = {
            position: position.clone(),
            state: 'green', // green, yellow, red
            timer: 0,
            greenDuration: 30,
            yellowDuration: 3,
            redDuration: 25
        };

        // Create visual
        const poleGeo = new THREE.CylinderGeometry(0.1, 0.1, 4, 8);
        const poleMat = new THREE.MeshStandardMaterial({ 
            color: 0x333333, 
            roughness: 0.8, 
            metalness: 0.2 
        });
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.copy(position);
        pole.position.y += 2;
        pole.castShadow = true;
        pole.receiveShadow = true;
        this.game?.scene?.add(pole);

        const lightGeo = new THREE.SphereGeometry(0.3, 8, 8);
        const lightMat = new THREE.MeshStandardMaterial({ 
            color: 0x00FF00, 
            roughness: 0.5, 
            metalness: 0.0,
            emissive: 0x00FF00,
            emissiveIntensity: 0.5
        });
        const mesh = new THREE.Mesh(lightGeo, lightMat);
        mesh.position.copy(position);
        mesh.position.y += 4;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.game?.scene?.add(mesh);
        light.mesh = mesh;

        this.trafficLights.push(light);
        return light;
    }

    updateTrafficLight(light, delta) {
        light.timer += delta;

        const duration = light.state === 'green' ? light.greenDuration :
                        light.state === 'yellow' ? light.yellowDuration :
                        light.redDuration;

        if (light.timer >= duration) {
            light.timer = 0;
            if (light.state === 'green') light.state = 'yellow';
            else if (light.state === 'yellow') light.state = 'red';
            else light.state = 'green';

            // Update visual (v4.195: emissive too — color alone washed out at night)
            const colors = { green: 0x00FF00, yellow: 0xFFFF00, red: 0xFF0000 };
            light.mesh.material.color.setHex(colors[light.state]);
            light.mesh.material.emissive?.setHex?.(colors[light.state]);
        }
    }

    // COE (Certificate of Entitlement) system — 9 Dec 2026 LTA premiums.
    calculateCOE(vehicleType) {
        const t = SingaporeCurrentState.transport;
        const byType = {
            car: t.coe_category_a,
            motorcycle: t.coe_category_d,
            commercial: t.coe_category_c,
            open: t.coe_category_e,
        };
        return byType[vehicleType] || t.coe_category_e;
    }

    // Traffic density by time of day
    updateTrafficDensity() {
        const hour = new Date().getHours();
        if (hour >= 7 && hour <= 9) this.trafficDensity = 1.5; // Morning rush
        else if (hour >= 17 && hour <= 19) this.trafficDensity = 1.5; // Evening rush
        else if (hour >= 22 || hour <= 5) this.trafficDensity = 0.3; // Night
        else this.trafficDensity = 1.0;
        if (this._liveDensity) this.trafficDensity *= this._liveDensity; // real taxi availability
    }

    // Lane discipline
    enforceLaneDiscipline(vehicle) {
        // Singapore: keep left, no undertaking
        if (vehicle.lane === 'right' && vehicle.speed > 60) {
            // Callback-DI: signal via onLaneViolation (wired to showNotification at boot)
            this._emit('onLaneViolation', vehicle);
        }
    }

    // ============================================================================
    // Argon-games port: left-hand traffic lane pairs (±3.2 m offset per pair)
    // Singapore drives on the left; each road has a coordinate + its pairCoord
    // mirrored across the centre line. rotationY gives travel direction.
    // ============================================================================

    _getTrafficLanes() {
        // Singapore road network lanes (left-hand traffic, ±3.2 m lane-pair offset).
        // Axis 'z' = north/south road (travel along Z, lane separated across X).
        // Axis 'x' = east/west road (travel along X, lane separated across Z).
        return [
            // North-south arteries (axis 'z')
            { axis: 'z', coord: 76.8, pairCoord: 80.0, minCoord: -145, maxCoord: 145, rotationY: 0 },
            { axis: 'z', coord: 80.0, pairCoord: 76.8, minCoord: -145, maxCoord: 145, rotationY: Math.PI },
            { axis: 'z', coord: 36.8, pairCoord: 40.0, minCoord: -145, maxCoord: 145, rotationY: 0 },
            { axis: 'z', coord: 40.0, pairCoord: 36.8, minCoord: -145, maxCoord: 145, rotationY: Math.PI },
            { axis: 'z', coord: -30.8, pairCoord: -27.6, minCoord: -52, maxCoord: 52, rotationY: 0 },
            { axis: 'z', coord: -27.6, pairCoord: -30.8, minCoord: -52, maxCoord: 52, rotationY: Math.PI },
            { axis: 'z', coord: -115.8, pairCoord: -112.6, minCoord: -142, maxCoord: 132, rotationY: 0 },
            { axis: 'z', coord: -112.6, pairCoord: -115.8, minCoord: -142, maxCoord: 132, rotationY: Math.PI },
            // East-west arteries (axis 'x')
            { axis: 'x', coord: 3.2, pairCoord: 0.0, minCoord: -142, maxCoord: 82, rotationY: Math.PI * 0.5 },
            { axis: 'x', coord: 0.0, pairCoord: 3.2, minCoord: -142, maxCoord: 82, rotationY: -Math.PI * 0.5 },
            { axis: 'x', coord: -86.8, pairCoord: -90.0, minCoord: -142, maxCoord: 82, rotationY: Math.PI * 0.5 },
            { axis: 'x', coord: -90.0, pairCoord: -86.8, minCoord: -142, maxCoord: 82, rotationY: -Math.PI * 0.5 },
            { axis: 'x', coord: 95.2, pairCoord: 92.0, minCoord: -142, maxCoord: 82, rotationY: Math.PI * 0.5 },
            { axis: 'x', coord: 92.0, pairCoord: 95.2, minCoord: -142, maxCoord: 82, rotationY: -Math.PI * 0.5 },
        ];
    }

    _getDynamicRoadLanesNear(px, pz) {
        const lanes = [];
        if (Math.abs(px) <= 180 && Math.abs(pz) <= 180) {
            lanes.push(...this._getTrafficLanes());
        }
        const cx = Math.round(px / 120);
        const cz = Math.round(pz / 120);
        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                const ncx = cx + dx;
                const ncz = cz + dz;
                if (Math.abs(ncx) <= 1 && Math.abs(ncz) <= 1 && lanes.length > 0) {
                    continue;
                }
                const roadX = ncx * 120;
                const roadZ = ncz * 120;
                lanes.push(
                    { axis: 'z', coord: roadX - 3.2, pairCoord: roadX + 3.2, minCoord: roadZ - 180, maxCoord: roadZ + 180, rotationY: 0 },
                    { axis: 'z', coord: roadX + 3.2, pairCoord: roadX - 3.2, minCoord: roadZ - 180, maxCoord: roadZ + 180, rotationY: Math.PI },
                    { axis: 'x', coord: roadZ + 3.2, pairCoord: roadZ - 3.2, minCoord: roadX - 180, maxCoord: roadX + 180, rotationY: Math.PI * 0.5 },
                    { axis: 'x', coord: roadZ - 3.2, pairCoord: roadZ + 3.2, minCoord: roadX - 180, maxCoord: roadX + 180, rotationY: -Math.PI * 0.5 }
                );
            }
        }
        return lanes;
    }

    // Teleport-recycle distant AI traffic onto road lanes near the player.
    // Mirrors argon's >210 m distant-traffic recycle (55 m..110 m spawn ring).
    // Operates on any vehicles array (e.g. game.aiTrafficSystem.vehicles).
    recycleDistantVehicles(vehicles, playerX, playerZ) {
        if (!Array.isArray(vehicles) || vehicles.length === 0) return 0;
        const px = Number(playerX) || 0;
        const pz = Number(playerZ) || 0;
        const dynamicLanes = this._getDynamicRoadLanesNear(px, pz);
        const nearLanes = dynamicLanes.filter((lane) =>
            lane.axis === 'z' ? Math.abs(lane.coord - px) <= 145 : Math.abs(lane.coord - pz) <= 145
        );
        const candidateLanes = nearLanes.length > 0 ? nearLanes : dynamicLanes;
        if (candidateLanes.length === 0) return 0;

        let recycled = 0;
        for (let i = vehicles.length - 1; i >= 0; i--) {
            const v = vehicles[i];
            if (!v || v.isParked) continue;
            const distToPlayer = Math.hypot((v.x !== undefined ? v.x : 0) - px, (v.z !== undefined ? v.z : 0) - pz);
            const wrecked = v.isWrecked || v.isExploded;
            if (!(distToPlayer > 210 || (wrecked && distToPlayer > 135))) continue;

            for (let attempt = 0; attempt < 8; attempt++) {
                const lane = candidateLanes[(i + attempt) % candidateLanes.length];
                const dirSign = attempt % 2 === 0 ? 1 : -1;
                const distOffset = 55 + ((i * 17 + attempt * 23) % 55);
                const rawTravel = (lane.axis === 'z' ? pz : px) + dirSign * distOffset;
                const travelCoord = Math.min(Math.max(rawTravel, lane.minCoord ?? rawTravel - 120), lane.maxCoord ?? rawTravel + 120);
                const nx = lane.axis === 'z' ? lane.coord : travelCoord;
                const nz = lane.axis === 'z' ? travelCoord : lane.coord;

                if (Math.hypot(nx - px, nz - pz) < 38) continue;

                let clearSpot = true;
                for (const other of vehicles) {
                    if (other !== v && other.x !== undefined && other.z !== undefined &&
                        Math.hypot(other.x - nx, other.z - nz) < 9.5) {
                        clearSpot = false;
                        break;
                    }
                }
                if (!clearSpot) continue;

                v.x = nx;
                v.z = nz;
                if (v.y !== undefined) v.y = 0;
                if (v.vx !== undefined) v.vx = 0;
                if (v.vz !== undefined) v.vz = 0;
                if (v.speed !== undefined) v.speed = (v.targetSpeed || 11.5) * 0.65;
                if (v.forwardSpeed !== undefined) v.forwardSpeed = v.speed;
                v.laneAxis = lane.axis;
                v.laneCoord = lane.coord;
                v.pairCoord = lane.pairCoord ?? lane.coord;
                v.minRoadCoord = lane.minCoord ?? -180;
                v.maxRoadCoord = lane.maxCoord ?? 180;
                v.laneRotationY = lane.rotationY;
                v.rotationY = lane.rotationY;
                if (v.health !== undefined) { v.health = (v.maxHealth || 100); v.isWrecked = false; v.isExploded = false; }
                this._emit('onVehicleRecycled', v, lane);
                recycled++;
                break;
            }
        }
        return recycled;
    }

    // ============================================================================
    // Argon-games port: deterministic hash-seeded chunk coordinates
    // (mulberry32 PRNG) for reproducible procedural world generation.
    // ============================================================================

    getPlayerChunkCoords(x = 0, z = 0) {
        const cs = 120;
        const half = cs * 0.5;
        return {
            cx: Math.floor((Number(x) + half) / cs),
            cz: Math.floor((Number(z) + half) / cs),
        };
    }

    _mulberry32(seed) {
        let a = (Number(seed) >>> 0) || 1986;
        return () => {
            let t = (a += 0x6d2b79f5);
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // ============================================================================
    // Argon-games port: deterministic hash-seeded chunk streaming
    // Mirrors world_cel_camera.js updateInfiniteChunks / _unloadChunk:
    // a 5x5 chunk window follows the player, distant chunks are unloaded
    // (Chebyshev distance > 3), and every chunk's road lanes are generated
    // deterministically from a mulberry32 seed so the same chunk always
    // yields the same traffic layout. Cross-system signals use callback-DI.
    // ============================================================================

    // Deterministic road lanes for one chunk (cx,cz), hash-seeded so the
    // same chunk always yields the same ±3.2 m left-hand lane-pair layout.
    _generateChunkRoadLanes(cx, cz) {
        const cs = 120;
        const wx = cx * cs;
        const wz = cz * cs;
        const rand = this._mulberry32(cx * 7331 + cz * 9377 + 1986);
        const lanes = [];
        const zMin = wz - 60;
        const zMax = wz + 60;
        const xMin = wx - 60;
        const xMax = wx + 60;
        // N-S lane pair (travel along Z, lanes separated across X).
        const dirZ = rand() < 0.5 ? 1 : -1;
        lanes.push({
            axis: 'z', coord: wx - 3.2, pairCoord: wx + 3.2,
            minCoord: zMin, maxCoord: zMax, rotationY: dirZ === 1 ? 0 : Math.PI,
            x1: wx - 3.2, z1: zMin, x2: wx - 3.2, z2: zMax,
            dirX: 0, dirZ: dirZ, chunkKey: `${cx},${cz}`, speedLimit: 20,
        });
        lanes.push({
            axis: 'z', coord: wx + 3.2, pairCoord: wx - 3.2,
            minCoord: zMin, maxCoord: zMax, rotationY: dirZ === 1 ? Math.PI : 0,
            x1: wx + 3.2, z1: dirZ === 1 ? zMax : zMin, x2: wx + 3.2, z2: dirZ === 1 ? zMin : zMax,
            dirX: 0, dirZ: -dirZ, chunkKey: `${cx},${cz}`, speedLimit: 20,
        });
        // E-W lane pair (travel along X, lanes separated across Z).
        const dirX = rand() < 0.5 ? 1 : -1;
        lanes.push({
            axis: 'x', coord: wz + 3.2, pairCoord: wz - 3.2,
            minCoord: xMin, maxCoord: xMax, rotationY: dirX === 1 ? Math.PI * 0.5 : -Math.PI * 0.5,
            x1: dirX === 1 ? xMin : xMax, z1: wz + 3.2, x2: dirX === 1 ? xMax : xMin, z2: wz + 3.2,
            dirX: dirX, dirZ: 0, chunkKey: `${cx},${cz}`, speedLimit: 20,
        });
        lanes.push({
            axis: 'x', coord: wz - 3.2, pairCoord: wz + 3.2,
            minCoord: xMin, maxCoord: xMax, rotationY: dirX === 1 ? -Math.PI * 0.5 : Math.PI * 0.5,
            x1: dirX === 1 ? xMax : xMin, z1: wz - 3.2, x2: dirX === 1 ? xMin : xMax, z2: wz - 3.2,
            dirX: -dirX, dirZ: 0, chunkKey: `${cx},${cz}`, speedLimit: 20,
        });
        return lanes;
    }

    // Stream a 5x5 chunk window around (playerX, playerZ). Loads new chunks
    // (generating deterministic road lanes), unloads chunks beyond Chebyshev
    // distance > 3 (or on forceReload), and emits onChunkLoaded /
    // onChunkUnloaded callbacks. Returns { loaded, unloaded }.
    updateInfiniteChunks(playerX = 0, playerZ = 0, forceReload = false) {
        const { cx: pcx, cz: pcz } = this.getPlayerChunkCoords(playerX, playerZ);

        if (
            !forceReload &&
            this._lastStreamedChunkX === pcx &&
            this._lastStreamedChunkZ === pcz
        ) {
            return { loaded: 0, unloaded: 0 };
        }
        this._lastStreamedChunkX = pcx;
        this._lastStreamedChunkZ = pcz;

        // 1. Unload distant chunks beyond Chebyshev distance > 3
        let unloaded = 0;
        for (const [key, chunk] of Array.from(this.activeChunks.entries())) {
            const dist = Math.max(Math.abs(chunk.cx - pcx), Math.abs(chunk.cz - pcz));
            if (dist > 3 || forceReload) {
                this._unloadChunk(key, chunk);
                this.activeChunks.delete(key);
                unloaded++;
            }
        }

        // 2. Stream in the 5x5 window (radius = chunkLoadRadius).
        const radius = Math.max(0, Number(this.chunkLoadRadius) || 2);
        let loaded = 0;
        for (let dx = -radius; dx <= radius; dx++) {
            for (let dz = -radius; dz <= radius; dz++) {
                const cx = pcx + dx;
                const cz = pcz + dz;
                const key = `${cx},${cz}`;
                if (!this.activeChunks.has(key)) {
                    const roadLanes = this._generateChunkRoadLanes(cx, cz);
                    this.activeChunks.set(key, {
                        key,
                        cx,
                        cz,
                        wx: cx * 120,
                        wz: cz * 120,
                        roadLanes,
                    });
                    this._emit('onChunkLoaded', cx, cz, roadLanes);
                    loaded++;
                }
            }
        }
        return { loaded, unloaded };
    }

    _unloadChunk(key, chunk) {
        if (!chunk) return;
        this._emit('onChunkUnloaded', chunk.cx, chunk.cz, chunk.roadLanes);
    }

    /** Currently loaded (streamed-in) chunk descriptors. Mirrors Argon's
     *  getActiveChunks(). */
    getActiveChunks() {
        return Array.from(this.activeChunks.values());
    }

    /** Road lanes from all currently active chunks within radius of (x,z). */
    getActiveRoadLanesAround(x = 0, z = 0, radius = 260) {
        const r = Math.max(80, Number(radius) || 260);
        const results = [];
        for (const chunk of this.activeChunks.values()) {
            if (Math.abs(chunk.wx - x) <= r + 60 && Math.abs(chunk.wz - z) <= r + 60) {
                results.push(...chunk.roadLanes);
            }
        }
        return results;
    }

    update(delta) {
        this._elapsed = (this._elapsed || 0) + delta; // v4.195
        this._syncT = (this._syncT || 0) - delta;
        if (this._syncT <= 0) { this._syncT = 0.2; this._syncDetailHeads(); }
        for (const light of this.trafficLights) {
            this.updateTrafficLight(light, delta);
        }
        this.updateTrafficDensity();
        // Stream road-lane chunks around the camera/player (argon port).
        // Debounced internally by chunk coords — cheap when the player stays
        // in the same chunk. Best-effort: never blocks the sim step.
        try {
            const cam = this.game?.camera;
            if (cam && cam.position) {
                this.updateInfiniteChunks(cam.position.x, cam.position.z);
            }
        } catch (e) { /* ignore — streaming is best-effort */ }
    }

    destroy() {
        this.trafficLights = [];
        this.vehicles = [];
        this.activeChunks.clear();
    }
}

if (typeof window !== 'undefined') {
}