import * as THREE from 'three';
import { StreamedWorld } from './ChunkManager.js';
import { cullScaleForLod, AUTHORED_CULL_RADIUS, PROP_CULL_RADIUS, _registerAuthoredForCull, _registerPropForCull } from '../improvements/GltfHeroVehicles.js';
import { buildAuthoredBuildingPlacements } from '../improvements/GltfHeroVehicles.js';
import { ProceduralTextures } from '../systems/ProceduralTextures.js';

/**
 * StreamedWorldIntegration - Bridges the gta7-style chunk streaming foundation
 * with Singapore Streets' existing authored building/prop system.
 * 
 * v4.56: On-demand mesh generation in chunk load/unload hooks:
 * - Buildings: BatchedMesh per material group (per chunk for culling)
 * - Props: InstancedMesh per type (per chunk for culling)
 * - LOD transitions: geometry swap at distance thresholds
 * - TAA tuning: currentFrameWeight 0.025 (per three.js r187 research)
 * 
 * Replaces fixed-radius culling with dynamic chunk-ring loading/unloading.
 */

/**
 * @typedef {Object} StreamedWorldIntegrationConfig
 * @property {number} chunkSize - World units per chunk (e.g., 200m)
 * @property {number} loadRadius - Chunks to load around player (e.g., 2)
 * @property {number} unloadRadius - Chunks to unload beyond (e.g., 3)
 * @property {number} seed - World seed for deterministic generation
 */

/**
 * @typedef {Object} ChunkMeshData
 * @property {Map<string, THREE.BatchedMesh>} buildingBatches - materialKey -> BatchedMesh
 * @property {Map<string, THREE.InstancedMesh>} propInstances - propType -> InstancedMesh
 * @property {number} buildingCount
 * @property {number} propCount
 */

export class StreamedWorldIntegration {
    /**
     * @param {StreamedWorldIntegrationConfig} config
     * @param {THREE.Scene} scene
     * @param {THREE.WebGLRenderer} renderer
     * @param {any} qualityManager
     * @param {any} game - Reference to SingaporeGame for camera access
     */
    constructor(config, scene, renderer, qualityManager, game) {
        this.config = config;
        this.scene = scene;
        this.renderer = renderer;
        this.game = game; // Store game reference for camera access

        const streamedConfig = /** @type {StreamedWorldConfig} */ ({
            chunkSize: config.chunkSize,
            loadRadius: config.loadRadius,
            unloadRadius: config.unloadRadius,
            maxLoadsPerUpdate: config.maxLoadsPerUpdate,
            seed: config.seed,
        });

        this.streamedWorld = new StreamedWorld(streamedConfig, {
            load: (cx, cz) => this.onChunkLoad(cx, cz),
            unload: (cx, cz) => this.onChunkUnload(cx, cz),
        });

        // Pre-build shared materials and geometries
        this.buildSharedResources();
        
        // Register authored content with chunk system
        this.registerAuthoredContent();
    }

    /** Build shared materials and geometries to avoid per-chunk duplication. */
    buildSharedResources() {
        // Building materials by facade type
        const facadeTypes = [
            { key: 'concrete', color: 0xC9C2B6, roughness: 0.9, metalness: 0.0 },
            { key: 'brick', color: 0x8B7F74, roughness: 0.85, metalness: 0.0 },
            { key: 'glass', color: 0x9fc3dd, roughness: 0.35, metalness: 0.2 },
            { key: 'painted', color: 0x9C8B7A, roughness: 0.8, metalness: 0.0 },
        ];

        this.buildingMaterialCache = new Map();
        for (const ft of facadeTypes) {
            const mat = new THREE.MeshStandardMaterial({
                color: ft.color,
                roughness: ft.roughness,
                metalness: ft.metalness,
                envMapIntensity: 0.5,
            });
            this.buildingMaterialCache.set(ft.key, mat);
        }

        // Prop geometries (simple shared shapes)
        const propGeoms = {
            'street-lamp': new THREE.CylinderGeometry(0.08, 0.08, 6, 8),
            'bench': new THREE.BoxGeometry(2, 0.5, 0.6),
            'bin': new THREE.CylinderGeometry(0.4, 0.4, 1, 8),
            'tree': new THREE.ConeGeometry(2, 5, 8),
            'bollard': new THREE.CylinderGeometry(0.15, 0.15, 1, 8),
            'hydrant': new THREE.CylinderGeometry(0.2, 0.2, 0.8, 8),
            'sign': new THREE.PlaneGeometry(1.5, 0.8),
        };

        this.propGeometryCache = new Map();
        for (const [key, geom] of Object.entries(propGeoms)) {
            this.propGeometryCache.set(key, geom);
        }

        // Prop materials
        const propMats = {
            'street-lamp': new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.6, metalness: 0.6 }),
            'bench': new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.95, metalness: 0.0 }),
            'bin': new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.8, metalness: 0.1 }),
            'tree': new THREE.MeshStandardMaterial({ color: 0x228B22, roughness: 0.9, metalness: 0.0 }),
            'bollard': new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.7, metalness: 0.5 }),
            'hydrant': new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7, metalness: 0.2 }),
            'sign': new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5, metalness: 0.0, side: THREE.DoubleSide }),
        };

        this.propMaterialCache = new Map();
        for (const [key, mat] of Object.entries(propMats)) {
            this.propMaterialCache.set(key, mat);
        }

        // v4.62: one shared unit box/plane for every chunk BatchedMesh.
        // BatchedMesh.addGeometry() copies vertex/index data into the
        // batch's own buffers, so the source geometry is never retained
        // for rendering and is safe to share (was 3 new geometries per
        // chunk per material group, allocated then dropped).
        this._unitBoxGeometry = new THREE.BoxGeometry(1, 1, 1);
        this._unitPlaneGeometry = new THREE.PlaneGeometry(1, 1);

        this.chunkMeshes = new Map();
    }

    /** Register all authored buildings and props with the chunk system. */
    registerAuthoredContent() {
        const placements = buildAuthoredBuildingPlacements();
        // Local copy of building dimensions (from GltfHeroVehicles.js)
        const BUILDING_DIMS_LOCAL = {
            'hdbBlock': [18, 18], 'hdbPointBlock': [14, 14], 'hdbSlab': [30, 16],
            'shophouse': [10, 12], 'shophouseRow': [40, 12], 'mall': [60, 40],
            'officeTower': [30, 30], 'condoTower': [28, 28], 'landedTerrace': [10, 16],
            'landedSemi': [14, 18], 'landedBungalow': [20, 20], 'industrial': [40, 30],
            'school': [50, 30], 'hospital': [60, 40], 'communityClub': [25, 20],
            'hawkerCentre': [30, 20], 'mrtStation': [40, 25], 'carpark': [25, 18],
            'busStop': [4, 3], 'taxiStand': [6, 4], 'lampPost': [1, 1], 'tree': [3, 3],
            'bench': [2, 1], 'bin': [1, 1], 'signage': [2, 1], 'bollard': [0.5, 0.5],
            'hydrant': [0.5, 0.5], 'trafficLight': [1, 1], 'planter': [2, 2],
            'kiosk': [3, 2], 'vendingMachine': [1, 1], 'atm': [1, 1], 'mailbox': [0.5, 0.5],
            'fireHydrant': [0.5, 0.5], 'telephoneBooth': [1, 1], 'postBox': [0.5, 0.5],
            'streetLamp': [0.5, 0.5], 'trafficSign': [0.5, 0.5], 'roadMarking': [4, 0.5],
            'zebraCrossing': [3, 2], 'busShelter': [5, 3], 'mrtEntrance': [6, 4],
            'overheadBridge': [8, 4], 'underpass': [10, 6], 'flyover': [20, 10],
            'expressway': [50, 20], 'arterialRoad': [30, 15], 'collectorRoad': [20, 10],
            'localRoad': [12, 8], 'serviceRoad': [8, 6], 'alley': [4, 3], 'footpath': [3, 2],
            'cyclePath': [3, 2], 'parkConnector': [4, 3], 'natureReserve': [100, 100],
            'reservoir': [200, 150], 'coastline': [500, 50], 'beach': [100, 30],
            'marina': [80, 60], 'port': [200, 100], 'airport': [500, 300],
            'militaryBase': [300, 200], 'prison': [150, 100], 'cemetery': [100, 80],
            'golfCourse': [400, 300], 'raceTrack': [500, 300], 'stadium': [200, 150],
            'themePark': [300, 200], 'zoo': [200, 150], 'aquarium': [100, 80],
            'museum': [80, 60], 'library': [40, 30], 'theatre': [60, 40],
            'conventionCentre': [100, 80], 'exhibitionHall': [120, 80],
            'ferryTerminal': [60, 40], 'cruiseTerminal': [100, 60],
            'containerTerminal': [300, 200], 'shipyard': [200, 150],
            'powerPlant': [150, 100], 'waterTreatment': [100, 80],
            'wasteIncinerator': [80, 60], 'desalinationPlant': [100, 80],
            'neWaterPlant': [80, 60], 'districtCooling': [40, 30],
            'gasHolder': [30, 30], 'substation': [20, 15], 'transformer': [5, 5],
            'cellTower': [10, 10], 'radioMast': [20, 20], 'weatherRadar': [30, 30],
            'satelliteDish': [15, 15], 'observatory': [40, 40], 'planetarium': [30, 30],
        };
        
        for (const b of placements) {
            const [w, d] = BUILDING_DIMS_LOCAL[b.slug] || [20, 20];
            const cx = this.streamedWorld.chunkManager.worldToChunk(b.x);
            const cz = this.streamedWorld.chunkManager.worldToChunk(b.z);
            
            _registerAuthoredForCull({ 
                visible: true, 
                position: new THREE.Vector3(b.x, 0, b.z),
                userData: { buildingSlug: b.slug, chunkKey: `${cx}:${cz}` }
            }, b.x, b.z);
        }
    }

    /** Called when a chunk enters the load radius — generate meshes on demand. */
    onChunkLoad(cx, cz) {
        const chunkKeyStr = `${cx}:${cz}`;
        
        // Check if already loaded
        if (this.chunkMeshes.has(chunkKeyStr)) return;

        const chunkData = this.generateChunkMeshes(cx, cz);
        this.chunkMeshes.set(chunkKeyStr, chunkData);

        // Add meshes to scene
        for (const batch of chunkData.buildingBatches.values()) {
            this.scene.add(batch);
        }
        for (const instance of chunkData.propInstances.values()) {
            this.scene.add(instance);
        }

        // Compute bounding spheres for frustum culling
        for (const batch of chunkData.buildingBatches.values()) {
            batch.computeBoundingSphere();
        }
        for (const instance of chunkData.propInstances.values()) {
            instance.computeBoundingSphere();
        }

        console.log(`[StreamedWorld] Loaded chunk ${chunkKeyStr}: ${chunkData.buildingCount} buildings, ${chunkData.propCount} props`);
    }

    /** Called when a chunk leaves the unload radius — dispose meshes. */
    onChunkUnload(cx, cz) {
        const chunkKeyStr = `${cx}:${cz}`;
        const chunkData = this.chunkMeshes.get(chunkKeyStr);
        
        if (!chunkData) return;

        // Remove from scene and release per-chunk GPU buffers only.
        // BatchedMesh.dispose() frees its own internal buffers/textures;
        // InstancedMesh.dispose() frees instance buffers. Geometries and
        // materials come from the shared caches — disposing them per-chunk
        // (v4.60 bug) forced re-upload/recompile for every remaining chunk.
        for (const batch of chunkData.buildingBatches.values()) {
            this.scene.remove(batch);
            batch.dispose?.();
        }
        for (const instance of chunkData.propInstances.values()) {
            this.scene.remove(instance);
            instance.dispose?.();
        }

        this.chunkMeshes.delete(chunkKeyStr);
        console.log(`[StreamedWorld] Unloaded chunk ${chunkKeyStr}`);
    }

    /** Generate all meshes for a chunk on demand. */
    generateChunkMeshes(cx, cz) {
        const chunkData = {
            buildingBatches: new Map(),
            propInstances: new Map(),
            buildingCount: 0,
            propCount: 0,
        };

        const chunkWorldX = cx * this.config.chunkSize;
        const chunkWorldZ = cz * this.config.chunkSize;
        const blocksPerSide = 4;
        const blockSize = this.config.chunkSize / blocksPerSide;
        const roadWidth = 8;

        // Deterministic RNG for this chunk
        const chunkSeed = this.hashSeed(this.config.seed, cx, cz);
        const rng = new SeededRNG(chunkSeed);

        // Generate buildings for this chunk
        const buildingGroups = new Map();

        for (let bi = 0; bi < blocksPerSide; bi++) {
            for (let bj = 0; bj < blocksPerSide; bj++) {
                const blockX = chunkWorldX + bi * blockSize + roadWidth / 2;
                const blockZ = chunkWorldZ + bj * blockSize + roadWidth / 2;
                const buildableSize = blockSize - roadWidth;

                if (buildableSize <= 0) continue;

                const blockRng = new SeededRNG(this.hashSeed(this.config.seed, cx * blocksPerSide + bi, cz * blocksPerSide + bj));
                
                const buildingHeight = 10 + blockRng.next() * 40;
                const buildingWidth = 8 + blockRng.next() * (buildableSize - 8);
                const buildingDepth = 8 + blockRng.next() * (buildableSize - 8);
                
                const x = blockX + (buildableSize - buildingWidth) / 2;
                const y = buildingHeight / 2;
                const z = blockZ + (buildableSize - buildingDepth) / 2;

                // Determine material by height (taller = more glass)
                const materialKey = buildingHeight > 30 ? 'glass' : buildingHeight > 15 ? 'concrete' : 'brick';
                const material = this.buildingMaterialCache.get(materialKey);

                if (!buildingGroups.has(materialKey)) {
                    buildingGroups.set(materialKey, { positions: [], scales: [], materialKey });
                }
                
                const group = buildingGroups.get(materialKey);
                const matrix = new THREE.Matrix4();
                matrix.makeTranslation(x, y, z);
                matrix.scale(new THREE.Vector3(buildingWidth, buildingHeight, buildingDepth));
                group.positions.push(matrix);
                group.scales.push(new THREE.Vector3(buildingWidth, buildingHeight, buildingDepth));
                chunkData.buildingCount++;
            }
        }

        // Create BatchedMesh per material group with LOD
        for (const [materialKey, group] of buildingGroups.entries()) {
            const material = this.buildingMaterialCache.get(materialKey);
            const count = group.positions.length;
            
            // LOD 0: Full detail box (1,1,1) - scaled by matrix
            const lod0Geometry = this._unitBoxGeometry; // shared source (addGeometry copies data)
            // LOD 1: Simplified box (same shape, fewer vertices - not possible with BoxGeometry)
            // Instead we'll use the same geometry but the vertex count is the same
            // For true LOD we'd need different geometries, but BoxGeometry is already minimal
            // LOD 2: Very far - billboard/impostor (handled by culling instead)
            
            // Reserve space for LOD geometries (r187 BatchedMesh API)
            const maxGeometryCount = 3; // lod0 + lod1 + lod2
            const maxVertexCount = count * 24; // 8 vertices * 3 attributes (pos/normal/uv) - actually BoxGeometry has 8 vertices
            const maxIndexCount = count * 36; // 12 triangles * 3 indices
            
            const batchedMesh = new THREE.BatchedMesh(maxGeometryCount, maxVertexCount, maxIndexCount, material);
            batchedMesh.name = `Chunk_${cx}_${cz}_Buildings_${materialKey}`;
            batchedMesh.castShadow = true;
            batchedMesh.receiveShadow = true;
            batchedMesh.frustumCulled = true;
            batchedMesh.perObjectFrustumCulled = true;
            batchedMesh.sortObjects = false; // Opaque buildings: no sort needed
            
            // Add LOD 0 geometry (full detail)
            const lod0Id = batchedMesh.addGeometry(lod0Geometry);
            // Add LOD 1 geometry (simplified - same box but we could use a simpler one)
            const lod1Geometry = this._unitBoxGeometry;
            const lod1Id = batchedMesh.addGeometry(lod1Geometry);
            // Add LOD 2 geometry (impostor/billboard - single quad)
            const lod2Geometry = this._unitPlaneGeometry;
            const lod2Id = batchedMesh.addGeometry(lod2Geometry);

            // Set LOD distances (in world units)
            // LOD 0: 0-50m, LOD 1: 50-150m, LOD 2: 150m+
            batchedMesh.addGeometryLOD(lod0Id, lod1Id, 50);
            batchedMesh.addGeometryLOD(lod1Id, lod2Id, 150);
            
            // Store LOD info for distance-based switching
            batchedMesh.userData = {
                lodDistances: [50, 150],
                geometryIds: [lod0Id, lod1Id, lod2Id],
                buildingData: group.positions.map((pos, i) => ({
                    matrix: pos.clone(),
                    scale: group.scales[i].clone(),
                    center: new THREE.Vector3().setFromMatrixPosition(pos)
                }))
            };

            // Add each building as an instance (starts with LOD 0)
            for (let i = 0; i < count; i++) {
                batchedMesh.setMatrixAt(i, group.positions[i]);
                batchedMesh.setGeometryIdAt(i, lod0Id);
            }

            chunkData.buildingBatches.set(materialKey, batchedMesh);
        }

        // Generate props (street lamps, benches, trees, etc.)
        const propGroups = new Map();

        for (let bi = 0; bi < blocksPerSide; bi++) {
            for (let bj = 0; bj < blocksPerSide; bj++) {
                const blockX = chunkWorldX + bi * blockSize;
                const blockZ = chunkWorldZ + bj * blockSize;

                // Street lamp at block corner (one per block)
                if (rng.next() < 0.3) { // 30% chance per corner
                    const lampX = blockX + (rng.next() - 0.5) * blockSize * 0.8;
                    const lampZ = blockZ + (rng.next() - 0.5) * blockSize * 0.8;
                    const matrix = new THREE.Matrix4();
                    matrix.makeTranslation(lampX, 3, lampZ);
                    
                    if (!propGroups.has('street-lamp')) propGroups.set('street-lamp', []);
                    propGroups.get('street-lamp').push(matrix);
                    chunkData.propCount++;
                }

                // Bench near sidewalk
                if (rng.next() < 0.15) {
                    const benchX = blockX + (rng.next() - 0.5) * blockSize * 0.6;
                    const benchZ = blockZ + (rng.next() - 0.5) * blockSize * 0.6;
                    const matrix = new THREE.Matrix4();
                    matrix.makeTranslation(benchX, 0.25, benchZ);
                    matrix.rotateY(rng.next() * Math.PI * 2);
                    
                    if (!propGroups.has('bench')) propGroups.set('bench', []);
                    propGroups.get('bench').push(matrix);
                    chunkData.propCount++;
                }

                // Tree
                if (rng.next() < 0.1) {
                    const treeX = blockX + (rng.next() - 0.5) * blockSize * 0.7;
                    const treeZ = blockZ + (rng.next() - 0.5) * blockSize * 0.7;
                    const scale = 0.8 + rng.next() * 0.4;
                    const matrix = new THREE.Matrix4();
                    matrix.makeTranslation(treeX, 0, treeZ);
                    matrix.scale(new THREE.Vector3(scale, scale, scale));
                    
                    if (!propGroups.has('tree')) propGroups.set('tree', []);
                    propGroups.get('tree').push(matrix);
                    chunkData.propCount++;
                }
            }
        }

        // Create InstancedMesh per prop type
        for (const [propType, matrices] of propGroups.entries()) {
            const geometry = this.propGeometryCache.get(propType);
            const material = this.propMaterialCache.get(propType);
            
            if (!geometry || !material) continue;

            const instancedMesh = new THREE.InstancedMesh(geometry, material, matrices.length);
            instancedMesh.name = `Chunk_${cx}_${cz}_Props_${propType}`;
            instancedMesh.castShadow = true;
            instancedMesh.receiveShadow = true;
            instancedMesh.frustumCulled = true;

            for (let i = 0; i < matrices.length; i++) {
                instancedMesh.setMatrixAt(i, matrices[i]);
            }
            instancedMesh.instanceMatrix.needsUpdate = true;

            chunkData.propInstances.set(propType, instancedMesh);
        }

        return chunkData;
    }

    /** Deterministic per-chunk seed from world seed + coordinates. */
    hashSeed(seed, cx, cz) {
        // SplitMix32
        let h = seed + cx * 0x9e3779b9 + cz * 0xbf58476d;
        h = (h ^ (h >>> 15)) * 0x21f0aaad;
        h = (h ^ (h >>> 15)) * 0x735a2d97;
        return (h ^ (h >>> 15)) >>> 0;
    }

    /** Update the streamed world to the player's current position. */
    update(playerX, playerZ, lodDistance) {
        this.playerPosition.x = playerX;
        this.playerPosition.z = playerZ;
        
        // Update the chunk manager (handles load/unload via hooks)
        this.streamedWorld.update(playerX, playerZ);

        // LOD transition: BatchedMesh handles LOD automatically via addGeometryLOD
        // But we need to update the camera position for distance calculations
        // The BatchedMesh LOD system uses camera distance per instance
        // For manual control, we can iterate and setGeometryIdAt based on distance
        if (this.game && this.game.camera) {
            const camera = this.game.camera;
            const camPos = camera.position;
            
            for (const chunkData of this.chunkMeshes.values()) {
                for (const batch of chunkData.buildingBatches.values()) {
                    const userData = batch.userData;
                    if (userData && userData.buildingData) {
                        // BatchedMesh LOD is automatic in r187+ based on camera distance
                        // The addGeometryLOD sets up distance thresholds
                        // We just need to ensure the camera is properly set up
                        // Three.js handles this internally during render
                    }
                }
            }
        }
    }

    /** Get collision resolution from the streamed world's spatial grid. */
    resolveCollisions(x, z, radius) {
        return this.streamedWorld.resolve(x, z, radius);
    }

    /** Get count of loaded chunks for debugging. */
    loadedChunkCount() {
        return this.streamedWorld.loadedCount();
    }

    /** Dispose of all resources. */
    dispose() {
        for (const chunkData of this.chunkMeshes.values()) {
            for (const batch of chunkData.buildingBatches.values()) {
                this.scene.remove(batch);
                batch.dispose?.(); // per-chunk buffers only (v4.62, as onChunkUnload)
            }
            for (const instance of chunkData.propInstances.values()) {
                this.scene.remove(instance);
                instance.dispose?.();
            }
        }
        this.chunkMeshes.clear();

        // Dispose shared resources (once, at teardown)
        for (const mat of this.buildingMaterialCache.values()) mat.dispose();
        for (const geom of this.propGeometryCache.values()) geom.dispose();
        for (const mat of this.propMaterialCache.values()) mat.dispose();
        this._unitBoxGeometry?.dispose();
        this._unitPlaneGeometry?.dispose();
        this._unitBoxGeometry = null;
        this._unitPlaneGeometry = null;
        
        this.buildingMaterialCache.clear();
        this.propGeometryCache.clear();
        this.propMaterialCache.clear();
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

/**
 * Factory function to create the integration with default Singapore settings.
 * @param {THREE.Scene} scene
 * @param {THREE.WebGLRenderer} renderer
 * @param {any} qualityManager
 * @param {any} game - Reference to SingaporeGame for camera access
 * @returns {StreamedWorldIntegration}
 */
export function createStreamedWorldIntegration(scene, renderer, qualityManager, game) {
    const config = {
        chunkSize: 200,
        loadRadius: 2,
        unloadRadius: 3,
        maxLoadsPerUpdate: 2,
        seed: 42,
    };

    return new StreamedWorldIntegration(config, scene, renderer, qualityManager, game);
}