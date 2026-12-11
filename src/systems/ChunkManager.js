import { type Vec2, type Aabb, resolveCircleAabb } from './Collision.js';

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
export interface ChunkHooks {
    load(cx: number, cz: number): void;
    unload(cx: number, cz: number): void;
}

/** Pack two small signed cell indices into one integer map key. */
function chunkKey(cx: number, cz: number): string {
    return `${cx}:${cz}`;
}

/** Chebyshev distance from center. */
function chebyshevDist(cx: number, cz: number, centerCx: number, centerCz: number): number {
    return Math.max(Math.abs(cx - centerCx), Math.abs(cz - centerCz));
}

/** Chunk coords within Chebyshev `radius` of (cx,cz), nearest-first. */
function chunksInRing(cx: number, cz: number, radius: number): Array<{ cx: number; cz: number }> {
    const out: Array<{ cx: number; cz: number }> = [];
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
    private readonly loaded = new Set<string>();
    private centerCx = NaN;
    private centerCz = NaN;

    constructor(
        private readonly chunkSize: number,
        private readonly hooks: ChunkHooks,
        private readonly loadRadius = 2,
        private readonly unloadRadius = 3,
    ) {}

    /** World coordinate -> chunk coordinate. */
    worldToChunk(world: number): number {
        return Math.floor(world / this.chunkSize);
    }

    /** Reconcile the loaded set to the ring around (x,z). Cheap when the player
     *  hasn't crossed a chunk boundary (recomputes only on change). */
    update(x: number, z: number): void {
        const cx = this.worldToChunk(x);
        const cz = this.worldToChunk(z);
        
        if (cx === this.centerCx && cz === this.centerCz && this.loaded.size > 0) return;
        this.centerCx = cx;
        this.centerCz = cz;

        // Load the ring, nearest-first (so the player's own chunk comes in first).
        for (const c of chunksInRing(cx, cz, this.loadRadius)) {
            const k = chunkKey(c.cx, c.cz);
            if (!this.loaded.has(k)) {
                this.hooks.load(c.cx, c.cz);
                this.loaded.add(k);
            }
        }
        // Unload anything past the (larger) unload radius — the hysteresis band.
        for (const k of [...this.loaded]) {
            const [lx, lz] = k.split(':').map(Number);
            if (chebyshevDist(lx, lz, cx, cz) > this.unloadRadius) {
                this.hooks.unload(lx, lz);
                this.loaded.delete(k);
            }
        }
    }

    loadedCount(): number {
        return this.loaded.size;
    }

    has(cx: number, cz: number): boolean {
        return this.loaded.has(chunkKey(cx, cz));
    }

    getCenter(): { cx: number; cz: number } {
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
    private readonly cells = new Map<number, number[]>();
    private readonly boxes: Array<Aabb | null> = [];
    private stamp: Int32Array;
    private gen = 0;
    private readonly inv: number;

    constructor(boxes: readonly Aabb[], cellSize: number) {
        this.inv = 1 / cellSize;
        this.stamp = new Int32Array(Math.max(16, boxes.length)).fill(-1);
        for (const b of boxes) this.insert(b);
    }

    /** Add a static box; returns an id used to `remove` it later (streaming). */
    insert(box: Aabb): number {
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
    remove(id: number): void {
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
    resolve(cx: number, cz: number, radius: number): Vec2 {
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

    private forEachCell(box: Aabb, fn: (k: number) => void): void {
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
function key(ix: number, iz: number): number {
    return ((ix + 4096) << 13) | (iz + 4096);
}

export interface StreamedChunkData {
    buildings: Array<{ mesh: any; aabb: Aabb }>;
    props: Array<{ mesh: any; aabb: Aabb }>;
    streetlights: Array<{ x: number; z: number }>;
    colliders: Aabb[];
}

export interface StreamedWorldConfig {
    chunkSize: number;
    loadRadius: number;
    unloadRadius: number;
    seed: number;
}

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
    readonly config: StreamedWorldConfig;
    readonly grid: SpatialGrid;
    readonly center = { x: 0, z: 0 };

    private readonly chunkManager: ChunkManager;
    private readonly loadedChunks = new Map<string, { colliderIds: number[]; data: StreamedChunkData }>();
    private readonly rng = new SeededRNG(0);
    private dirty = false;

    constructor(config: StreamedWorldConfig, hooks: ChunkHooks) {
        this.config = config;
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
        );
    }

    /** Reconcile loaded chunks to the ring around (x,z); cheap within a chunk. */
    update(x: number, z: number): void {
        this.chunkManager.update(x, z);
        if (this.dirty) {
            // Aggregates are rebuilt in load/unload
            this.dirty = false;
        }
    }

    /** Push a circle out of any loaded building — drop-in for city.grid.resolve. */
    resolve(x: number, z: number, r: number): Vec2 {
        return this.grid.resolve(x, z, r);
    }

    /** Live building colliders across loaded chunks. */
    get colliders(): readonly Aabb[] {
        const cols: Aabb[] = [];
        for (const { data } of this.loadedChunks.values()) {
            cols.push(...data.colliders);
        }
        return cols;
    }

    loadedCount(): number {
        return this.loadedChunks.size;
    }

    has(cx: number, cz: number): boolean {
        return this.loadedChunks.has(`${cx}:${cz}`);
    }

    private loadChunk(cx: number, cz: number, hooks: ChunkHooks): void {
        const chunkKeyStr = `${cx}:${cz}`;
        const data = this.generateChunk(cx, cz);
        
        const colliderIds = data.colliders.map((c) => this.grid.insert(c));
        this.loadedChunks.set(chunkKeyStr, { colliderIds, data });
        this.dirty = true;
        hooks.load(cx, cz);
    }

    private unloadChunk(cx: number, cz: number, hooks: ChunkHooks): void {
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
    private generateChunk(cx: number, cz: number): StreamedChunkData {
        const { chunkSize, seed } = this.config;
        this.rng.seed = this.hashSeed(seed, cx, cz); // per-chunk seed

        const buildings: Array<{ mesh: any; aabb: Aabb }> = [];
        const props: Array<{ mesh: any; aabb: Aabb }> = [];
        const streetlights: Array<{ x: number; z: number }> = [];
        const colliders: Aabb[] = [];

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

                // Deterministic block content from RNG
                const blockRng = new SeededRNG(this.hashSeed(seed, cx * blocksPerSide + bi, cz * blocksPerSide + bj));
                
                // Generate building
                const buildingHeight = 10 + blockRng.next() * 40; // 10-50m
                const buildingWidth = 8 + blockRng.next() * (buildableSize - 8);
                const buildingDepth = 8 + blockRng.next() * (buildableSize - 8);
                
                const building = {
                    x: blockX + (buildableSize - buildingWidth) / 2,
                    y: buildingHeight / 2,
                    z: blockZ + (buildableSize - buildingDepth) / 2,
                    width: buildingWidth,
                    height: buildingHeight,
                    depth: buildingDepth,
                };

                // AABB for collision
                const aabb: Aabb = {
                    minX: building.x - buildingWidth / 2,
                    maxX: building.x + buildingWidth / 2,
                    minZ: building.z - buildingDepth / 2,
                    maxZ: building.z + buildingDepth / 2,
                };

                buildings.push({ mesh: null, aabb }); // mesh created by render hook
                colliders.push(aabb);

                // Streetlight at block corner (one per block, no duplicates across chunks)
                if (bi === 0 && bj === 0) {
                    streetlights.push({ x: cx * chunkSize + 2, z: cz * chunkSize + 2 });
                }
            }
        }

        return { buildings, props, streetlights, colliders };
    }

    /** Deterministic per-chunk seed from world seed + coordinates. */
    private hashSeed(seed: number, cx: number, cz: number): number {
        // SplitMix32
        let h = seed + cx * 0x9e3779b9 + cz * 0xbf58476d;
        h = (h ^ (h >>> 15)) * 0x21f0aaad;
        h = (h ^ (h >>> 15)) * 0x735a2d97;
        return (h ^ (h >>> 15)) >>> 0;
    }
}

/** Minimal seeded RNG (SplitMix32) for deterministic generation. */
class SeededRNG {
    state: number;
    constructor(seed: number) { this.state = seed; }
    set seed(s: number) { this.state = s; }
    next(): number {
        this.state = (this.state + 0x9e3779b9) >>> 0;
        let z = this.state;
        z = (z ^ (z >>> 15)) * 0x21f0aaad >>> 0;
        z = (z ^ (z >>> 15)) * 0x735a2d97 >>> 0;
        z = z ^ (z >>> 15);
        return (z >>> 0) / 0x100000000;
    }
}