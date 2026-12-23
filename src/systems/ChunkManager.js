import { bestLedge, bestLedgeTop, resolveCircleAabb } from './Collision.js';

/**
 * ChunkManager - Area-of-interest chunk streaming (gta7 pattern)
 * 
 * Keeps a ring of chunks loaded around a moving point, loading new ones
 * as you approach and unloading those left behind, with hysteresis
 * (load radius < unload radius) so oscillating across a boundary
 * doesn't thrash.
 * 
 * Pure and Three-free — unit testable. The actual work (generating content,
 * building/disposing meshes, registering colliders) is injected as hooks.
 */

/**
 * @typedef {Object} ChunkHooks
 * @property {function(number, number): void} load
 * @property {function(number, number): void} unload
 */

/** Pack two small signed cell indices into one integer map key. */
function chunkKey(cx, cz) {
    return `${cx}:${cz}`;
}

/** Chebyshev distance from center. */
function chebyshevDist(cx, cz, centerCx, centerCz) {
    return Math.max(Math.abs(cx - centerCx), Math.abs(cz - centerCz));
}

/** Chunk coords within Chebyshev `radius` of (cx,cz), nearest-first. */
function chunksInRing(cx, cz, radius) {
    const out = [];
    for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
            out.push({ cx: cx + dx, cz: cz + dz });
        }
    }
    out.sort((a, b) => 
        chebyshevDist(a.cx, a.cz, cx, cz) - chebyshevDist(b.cx, b.cz, cx, cz)
    );
    return out;
}

export class ChunkManager {
    /**
     * @param {number} chunkSize
     * @param {ChunkHooks} hooks
     * @param {number} loadRadius
     * @param {number} unloadRadius
     */
    constructor(chunkSize, hooks, loadRadius = 2, unloadRadius = 3, maxLoadsPerUpdate = 2) {
        this.chunkSize = chunkSize;
        this.hooks = hooks;
        this.loadRadius = loadRadius;
        this.unloadRadius = unloadRadius;
        // v4.61: per-update load budget (gta7 R007) — crossing a chunk
        // border queues the ring instead of generating a whole edge of
        // chunks (mesh gen) in a single frame.
        this.maxLoadsPerUpdate = Math.max(1, maxLoadsPerUpdate || 2);
        this.loaded = new Set();
        this.pending = []; // nearest-first queue of {cx, cz}
        this.centerCx = NaN;
        this.centerCz = NaN;
    }

    /** World coordinate -> chunk coordinate. */
    worldToChunk(world) {
        return Math.floor(world / this.chunkSize);
    }

    /** Reconcile the loaded set to the ring around (x,z). Cheap when the player
     *  hasn't crossed a chunk boundary (recomputes only on change). */
    update(x, z) {
        const cx = this.worldToChunk(x);
        const cz = this.worldToChunk(z);

        if (cx !== this.centerCx || cz !== this.centerCz) {
            this.centerCx = cx;
            this.centerCz = cz;

            // Drop queued loads the player has left behind (hysteresis band).
            this.pending = this.pending.filter(c =>
                chebyshevDist(c.cx, c.cz, cx, cz) <= this.unloadRadius &&
                !this.loaded.has(chunkKey(c.cx, c.cz)));

            // Queue the ring, nearest-first (player's own chunk first).
            const queued = new Set(this.pending.map(c => chunkKey(c.cx, c.cz)));
            for (const c of chunksInRing(cx, cz, this.loadRadius)) {
                const k = chunkKey(c.cx, c.cz);
                if (!this.loaded.has(k) && !queued.has(k)) this.pending.push(c);
            }
            this.pending.sort((a, b) =>
                chebyshevDist(a.cx, a.cz, cx, cz) - chebyshevDist(b.cx, b.cz, cx, cz));

            // Unload anything past the (larger) unload radius — the hysteresis band.
            for (const k of [...this.loaded]) {
                const [lx, lz] = k.split(':').map(Number);
                if (chebyshevDist(lx, lz, cx, cz) > this.unloadRadius) {
                    this.hooks.unload(lx, lz);
                    this.loaded.delete(k);
                }
            }
        }

        // Drain the queue nearest-first, at most maxLoadsPerUpdate per call.
        // Runs even when the center chunk is unchanged, so the ring finishes
        // loading while the player stands still instead of all at once.
        let budget = this.maxLoadsPerUpdate;
        while (budget-- > 0 && this.pending.length > 0) {
            const c = this.pending.shift();
            const k = chunkKey(c.cx, c.cz);
            if (this.loaded.has(k)) continue;
            this.hooks.load(c.cx, c.cz);
            this.loaded.add(k);
        }
    }

    loadedCount() {
        return this.loaded.size;
    }

    /** Chunks queued but not yet generated (v4.61 load budget). */
    pendingCount() {
        return this.pending.length;
    }

    has(cx, cz) {
        return this.loaded.has(chunkKey(cx, cz));
    }

    getCenter() {
        return { cx: this.centerCx, cz: this.centerCz };
    }
}

/**
 * SpatialGrid - Uniform spatial hash over static AABBs (gta7 pattern)
 * 
 * The previous collision path scanned every collider for every actor each step — 
 * O(actors × colliders). This buckets each box into the grid cells it spans once,
 * so a circle only tests the handful of boxes in its own cell neighborhood.
 * 
 * It is the single collision-query authority: `resolve` is push-out-equivalent
 * to `resolveCircle` over the full set, because city buildings never overlap and
 * a small actor circle can only touch at most one box at a time (a per-query stamp
 * guarantees each box is resolved at most once even when it spans cells).
 * 
 * Boxes can be added/removed at runtime (`insert`/`remove`) — the streamed world
 * loads a chunk's colliders on demand and drops them when the chunk unloads.
 */

export class SpatialGrid {
    /**
     * @param {Array<{minX:number,maxX:number,minZ:number,maxZ:number}>} boxes
     * @param {number} cellSize
     */
    constructor(boxes, cellSize) {
        this.cells = new Map();
        this.boxes = [];
        this.stamp = new Int32Array(Math.max(16, boxes.length)).fill(-1);
        this.gen = 0;
        this.inv = 1 / cellSize;
        for (const b of boxes) this.insert(b);
    }

    /** Add a static box; returns an id used to `remove` it later (streaming). */
    insert(box) {
        const id = this.boxes.length;
        this.boxes.push(box);
        if (id >= this.stamp.length) {
            const grown = new Int32Array(this.stamp.length * 2).fill(-1);
            grown.set(this.stamp);
            this.stamp = grown;
        }
        this.forEachCell(box, (k) => {
            const cell = this.cells.get(k);
            if (cell) cell.push(id);
            else this.cells.set(k, [id]);
        });
        return id;
    }

    /** Remove a previously inserted box by id (no-op if already removed). */
    remove(id) {
        const box = this.boxes[id];
        if (!box) return;
        this.forEachCell(box, (k) => {
            const cell = this.cells.get(k);
            if (!cell) return;
            const at = cell.indexOf(id);
            if (at >= 0) cell.splice(at, 1);
            if (cell.length === 0) this.cells.delete(k);
        });
        this.boxes[id] = null;
    }

    /** Push a circle out of any nearby box. Drop-in for `resolveCircle`. */
    resolve(cx, cz, radius) {
        let x = cx;
        let z = cz;
        const gen = ++this.gen;
        const ix0 = Math.floor((cx - radius) * this.inv);
        const ix1 = Math.floor((cx + radius) * this.inv);
        const iz0 = Math.floor((cz - radius) * this.inv);
        const iz1 = Math.floor((cz + radius) * this.inv);
        for (let ix = ix0; ix <= ix1; ix++) {
            for (let iz = iz0; iz <= iz1; iz++) {
                const cell = this.cells.get(key(ix, iz));
                if (!cell) continue;
                for (const bi of cell) {
                    if (this.stamp[bi] === gen) continue;
                    this.stamp[bi] = gen;
                    const box = this.boxes[bi];
                    if (!box) continue;
                    const r = resolveCircleAabb(x, z, radius, box);
                    x = r.x;
                    z = r.z;
                }
            }
        }
        return { x, z };
    }

    /** Visit each unique box near a circle once (read-only queries). */
    query(cx, cz, radius, visit) {
        if (typeof visit !== 'function') return 0;
        const gen = ++this.gen;
        let seen = 0;
        const ix0 = Math.floor((cx - radius) * this.inv);
        const ix1 = Math.floor((cx + radius) * this.inv);
        const iz0 = Math.floor((cz - radius) * this.inv);
        const iz1 = Math.floor((cz + radius) * this.inv);
        for (let ix = ix0; ix <= ix1; ix++) {
            for (let iz = iz0; iz <= iz1; iz++) {
                const cell = this.cells.get(key(ix, iz));
                if (!cell) continue;
                for (const bi of cell) {
                    if (this.stamp[bi] === gen) continue;
                    this.stamp[bi] = gen;
                    const box = this.boxes[bi];
                    if (!box) continue;
                    seen++;
                    visit(box);
                }
            }
        }
        return seen;
    }

    forEachCell(box, fn) {
        const ix0 = Math.floor(box.minX * this.inv);
        const ix1 = Math.floor(box.maxX * this.inv);
        const iz0 = Math.floor(box.minZ * this.inv);
        const iz1 = Math.floor(box.maxZ * this.inv);
        for (let ix = ix0; ix <= ix1; ix++) {
            for (let iz = iz0; iz <= iz1; iz++) {
                fn(key(ix, iz));
            }
        }
    }
}

// Pack two small signed cell indices into one integer map key.
// City coords are a few hundred metres, so indices comfortably fit the +4096 bias / 13-bit shift.
function key(ix, iz) {
    return ((ix + 4096) << 13) | (iz + 4096);
}

/**
 * Authored-building collider heuristic (v4.72): a world-space AABB only
 * becomes a static collider if it is grounded (base at y<=1), tall
 * (>=7m — excludes vehicles/props), with a sane building footprint
 * (4.5m..90m per side — excludes thin masts/windows and whole-district
 * groups). Pure predicate; SingaporeGame applies it during its
 * setup-time scene sweep. Floating canopies (minY>1) are excluded.
 */
export function isBuildingColliderBox(minY, sizeX, sizeY, sizeZ) {
    return minY <= 1.0 && sizeY >= 7 && sizeX >= 4.5 && sizeZ >= 4.5 && sizeX <= 90 && sizeZ <= 90;
}

// v4.213 GTA7 biome model (world/biome.ts): thresholds + per-biome data.
// Urbanity = radial falloff from origin + deterministic wobble (pure
// function of seed,cx,cz). Density roll is the 4th RNG draw so legacy
// height/width/depth draws stay aligned; both chunk generators share
// biomeBuildingFor so meshes and colliders can never desync.
export const BIOME_THRESHOLDS = { urbanCore: 0.78, urban: 0.58, suburb: 0.32 };
export const BIOMES = {
    water: { density: 0, heightRange: [0, 0], propDensity: 0 }, // v4.215 GTA7 sea biome
    urbanCore: { density: 0.95, heightRange: [40, 95], propDensity: 0.35 },
    urban: { density: 0.8, heightRange: [18, 46], propDensity: 0.35 },
    suburb: { density: 0.5, heightRange: [8, 20], propDensity: 0.45 },
    rural: { density: 0.15, heightRange: [5, 11], propDensity: 0.55 },
};
export function chunkHashSeed(seed, x, z) {
    let h = seed + x * 0x9e3779b9 + z * 0xbf58476d;
    h = (h ^ (h >>> 15)) * 0x21f0aaad;
    h = (h ^ (h >>> 15)) * 0x735a2d97;
    return (h ^ (h >>> 15)) >>> 0;
}
export function urbanityFor(cx, cz, seed = 42) {
    const d = Math.hypot(cx * 200 + 100, cz * 200 + 100);
    let h = (seed * 31 + cx * 374761393 + cz * 668265263) >>> 0;
    h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
    const r = ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    return Math.max(0, Math.min(1, 1 / (1 + d * 0.004) + (r - 0.5) * 0.18));
}
export function biomeForUrbanity(u) {
    if (u >= BIOME_THRESHOLDS.urbanCore) return 'urbanCore';
    if (u >= BIOME_THRESHOLDS.urban) return 'urban';
    if (u >= BIOME_THRESHOLDS.suburb) return 'suburb';
    return 'rural';
}
// v4.215 elevation field: land everywhere except the southern sea
// (cz>=5 → z>1000m south = Singapore Strait side). GTA7 seaLevel 0.35.
export function elevationFor(cx, cz) {
    return cz >= 5 ? 0.2 : cz === 4 ? 0.45 : 1;
}
export function classifyBiome(urbanity, elevation) {
    if (elevation < 0.35) return 'water';
    return biomeForUrbanity(urbanity);
}
export function biomeBuildingFor(seed, cx, cz, bi, bj, buildableSize) {
    const biome = classifyBiome(urbanityFor(cx, cz, seed), elevationFor(cx, cz));
    const def = BIOMES[biome];
    const rng = new SeededRNG(chunkHashSeed(seed, cx * 4 + bi, cz * 4 + bj));
    const h01 = rng.next();
    const height = def.heightRange[0] + h01 * (def.heightRange[1] - def.heightRange[0]);
    const width = 8 + rng.next() * (buildableSize - 8);
    const depth = 8 + rng.next() * (buildableSize - 8);
    const densityRoll = rng.next();
    const tint = 0.82 + rng.next() * 0.36; // v4.223 GTA7 R025 per-building brightness jitter +-18%
    return { biome, height, width, depth, skip: densityRoll > def.density, tint };
}

/**
 * @typedef {Object} StreamedChunkData
 * @property {Array<{mesh:any,aabb:{minX:number,maxX:number,minZ:number,maxZ:number}}>} buildings
 * @property {Array<{mesh:any,aabb:{minX:number,maxX:number,minZ:number,maxZ:number}}>} props
 * @property {Array<{x:number,z:number}>} streetlights
 * @property {Array<{minX:number,maxX:number,minZ:number,maxZ:number}>} colliders
 */

/**
 * @typedef {Object} StreamedWorldConfig
 * @property {number} chunkSize
 * @property {number} loadRadius
 * @property {number} unloadRadius
 * @property {number} seed
 */

/**
 * StreamedWorld - Runtime owner of the streamed world (gta7 R007 pattern)
 * 
 * Drives a ChunkManager ring around the player and, as chunks load/unload,
 * keeps the collision SpatialGrid and aggregate lists in sync — then forwards
 * generated chunk data to render hooks so the main thread can build/pool meshes.
 * 
 * Three-free and unit-testable: all rendering is injected via hooks.
 */
export class StreamedWorld {
    /**
     * @param {StreamedWorldConfig} config
     * @param {ChunkHooks} hooks
     */
    constructor(config, hooks) {
        this.config = config;
        this.rng = new SeededRNG(0);
        this.rng.seed = config.seed;
        
        this.grid = new SpatialGrid([], config.chunkSize);
        
        this.chunkManager = new ChunkManager(
            config.chunkSize,
            {
                load: (cx, cz) => this.loadChunk(cx, cz, hooks),
                unload: (cx, cz) => this.unloadChunk(cx, cz, hooks),
            },
            config.loadRadius,
            config.unloadRadius,
            config.maxLoadsPerUpdate,
        );

        this.loadedChunks = new Map();
        this.center = { x: 0, z: 0 };
        this.dirty = false;
    }

    /** Reconcile loaded chunks to the ring around (x,z); cheap within a chunk. */
    update(x, z) {
        this.chunkManager.update(x, z);
        if (this.dirty) {
            // Aggregates are rebuilt in load/unload
            this.dirty = false;
        }
    }

    /** Push a circle out of any loaded building — drop-in for city.grid.resolve. */
    resolve(x, z, r) {
        return this.grid.resolve(x, z, r);
    }

    /** Roof height of a mantleable ledge near a circle, or null. */
    ledgeTopAt(x, z, r, fromY, maxRise = 2.2) {
        return this.ledgeBoxAt(x, z, r, fromY, maxRise)?.maxY ?? null;
    }

    /** Collider box of the highest mantleable ledge near a circle, or null. */
    ledgeBoxAt(x, z, r, fromY, maxRise = 2.2, minRise = 0.3) {
        const hits = [];
        this.grid.query(x, z, r, (box) => hits.push(box));
        return bestLedge(hits, x, z, r, fromY, maxRise, minRise)?.box ?? null;
    }

    /** Any wall collider near a circle (height-agnostic), or null. */
    wallAt(x, z, r) {
        let hit = null;
        this.grid.query(x, z, r, (box) => { if (!hit) hit = box; });
        return hit;
    }

    /** Live building colliders across loaded chunks. */
    get colliders() {
        const cols = [];
        for (const { data } of this.loadedChunks.values()) {
            cols.push(...data.colliders);
        }
        return cols;
    }

    loadedCount() {
        return this.loadedChunks.size;
    }

    has(cx, cz) {
        return this.loadedChunks.has(`${cx}:${cz}`);
    }

    loadChunk(cx, cz, hooks) {
        const chunkKeyStr = `${cx}:${cz}`;
        const data = this.generateChunk(cx, cz);
        
        const colliderIds = data.colliders.map((c) => this.grid.insert(c));
        this.loadedChunks.set(chunkKeyStr, { colliderIds, data });
        this.dirty = true;
        hooks.load(cx, cz);
    }

    unloadChunk(cx, cz, hooks) {
        const chunkKeyStr = `${cx}:${cz}`;
        const rec = this.loadedChunks.get(chunkKeyStr);
        if (rec) {
            for (const id of rec.colliderIds) this.grid.remove(id);
            this.loadedChunks.delete(chunkKeyStr);
            this.dirty = true;
        }
        hooks.unload(cx, cz);
    }

    /**
     * Generate one chunk's worth of content in absolute world coordinates.
     * Pure and deterministic: same (cx,cz,seed) => identical chunk.
     */
    generateChunk(cx, cz) {
        const { chunkSize, seed } = this.config;
        this.rng.seed = this.hashSeed(seed, cx, cz); // per-chunk seed

        const buildings = [];
        const props = [];
        const streetlights = [];
        const colliders = [];

        // Generate a grid of blocks within this chunk
        const blocksPerSide = 4; // 4x4 blocks per chunk
        const blockSize = chunkSize / blocksPerSide;
        const roadWidth = 8;

        for (let bi = 0; bi < blocksPerSide; bi++) {
            for (let bj = 0; bj < blocksPerSide; bj++) {
                const blockX = cx * chunkSize + bi * blockSize + roadWidth / 2;
                const blockZ = cz * chunkSize + bj * blockSize + roadWidth / 2;
                const buildableSize = blockSize - roadWidth;

                if (buildableSize <= 0) continue;

                // v4.213 GTA7 biome generation (shared with mesh gen via biomeBuildingFor)
                const bb = biomeBuildingFor(seed, cx, cz, bi, bj, buildableSize);
                if (!bb.skip) {
                    const buildingHeight = bb.height;
                    const buildingWidth = bb.width;
                    const buildingDepth = bb.depth;

                    const building = {
                        x: blockX + (buildableSize - buildingWidth) / 2,
                        y: buildingHeight / 2,
                        z: blockZ + (buildableSize - buildingDepth) / 2,
                        width: buildingWidth,
                        height: buildingHeight,
                        depth: buildingDepth,
                    };

                    // AABB for collision
                    const aabb = {
                        minX: building.x - buildingWidth / 2,
                        maxX: building.x + buildingWidth / 2,
                        minZ: building.z - buildingDepth / 2,
                        maxZ: building.z + buildingDepth / 2,
                        maxY: buildingHeight, // roof height for mantle/ledge queries
                    };

                    buildings.push({ mesh: null, aabb }); // mesh created by render hook
                    colliders.push(aabb);
                }

                // Streetlight at block corner (one per block, no duplicates across chunks)
                if (bi === 0 && bj === 0) {
                    streetlights.push({ x: cx * chunkSize + 2, z: cz * chunkSize + 2 });
                }
            }
        }

        return { buildings, props, streetlights, colliders };
    }

    /** Deterministic per-chunk seed from world seed + coordinates. */
    hashSeed(seed, cx, cz) {
        return chunkHashSeed(seed, cx, cz); // v4.213 single source (SplitMix32)
    }
}

/** Minimal seeded RNG (SplitMix32) for deterministic generation. */
class SeededRNG {
    constructor(seed) { this.state = seed; }
    set seed(s) { this.state = s; }
    next() {
        this.state = (this.state + 0x9e3779b9) >>> 0;
        let z = this.state;
        z = (z ^ (z >>> 15)) * 0x21f0aaad >>> 0;
        z = (z ^ (z >>> 15)) * 0x735a2d97 >>> 0;
        z = z ^ (z >>> 15);
        return (z >>> 0) / 0x100000000;
    }
}