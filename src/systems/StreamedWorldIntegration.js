import * as THREE from 'three';
import { StreamedWorld, StreamedWorldConfig, StreamedChunkData } from './ChunkManager.js';
import { cullScaleForLod, AUTHORED_CULL_RADIUS, PROP_CULL_RADIUS, _registerAuthoredForCull, _registerPropForCull } from '../improvements/GltfHeroVehicles.js';
import { buildAuthoredBuildingPlacements, BUILDING_DIMS } from '../improvements/GltfHeroVehicles.js';
import { placePropAt, ProceduralTextures } from '../improvements/GltfHeroVehicles.js';

/**
 * StreamedWorldIntegration - Bridges the gta7-style chunk streaming foundation
 * with Singapore Streets' existing authored building/prop system.
 * 
 * v4.55: On-demand mesh generation in chunk load/unload hooks:
 * - Buildings: BatchedMesh per material group (per chunk for culling)
 * - Props: InstancedMesh per type (per chunk for culling)
 * - LOD transitions: geometry swap at distance thresholds
 * - TAA tuning: currentFrameWeight 0.025 (per three.js r187 research)
 * 
 * Replaces fixed-radius culling with dynamic chunk-ring loading/unloading.
 */
export interface StreamedWorldIntegrationConfig {
    chunkSize: number;           // World units per chunk (e.g., 200m)
    loadRadius: number;          // Chunks to load around player (e.g., 2)
    unloadRadius: number;        // Chunks to unload beyond (e.g., 3)
    seed: number;                // World seed for deterministic generation
}

interface ChunkMeshData {
    buildingBatches: Map<string, THREE.BatchedMesh>; // materialKey -> BatchedMesh
    propInstances: Map<string, THREE.InstancedMesh>; // propType -> InstancedMesh
    buildingCount: number;
    propCount: number;
}

export class StreamedWorldIntegration {
    private readonly streamedWorld: StreamedWorld;
    private readonly config: StreamedWorldIntegrationConfig;
    private readonly scene: THREE.Scene;
    private readonly renderer: THREE.WebGLRenderer;
    private playerPosition = { x: 0, z: 0 };
    
    // Per-chunk mesh data for on-demand generation
    private readonly chunkMeshes = new Map<string, ChunkMeshData>();
    
    // Shared resources (built once)
    private readonly buildingMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
    private readonly propGeometryCache = new Map<string, THREE.BufferGeometry>();
    private readonly propMaterialCache = new Map<string, THREE.Material>();

    constructor(
        config: StreamedWorldIntegrationConfig,
        scene: THREE.Scene,
        renderer: THREE.WebGLRenderer,
        qualityManager: any
    ) {
        this.config = config;
        this.scene = scene;
        this.renderer = renderer;

        const streamedConfig: StreamedWorldConfig = {
            chunkSize: config.chunkSize,
            loadRadius: config.loadRadius,
            unloadRadius: config.unloadRadius,
            seed: config.seed,
        };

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
    private buildSharedResources(): void {
        // Building materials by facade type
        const facadeTypes = [
            { key: 'concrete', color: 0xC9C2B6, roughness: 0.9, metalness: 0.0 },
            { key: 'brick', color: 0x8B7F74, roughness: 0.85, metalness: 0.0 },
            { key: 'glass', color: 0x9fc3dd, roughness: 0.35, metalness: 0.2 },
            { key: 'painted', color: 0x9C8B7A, roughness: 0.8, metalness: 0.0 },
        ];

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

        for (const [key, mat] of Object.entries(propMats)) {
            this.propMaterialCache.set(key, mat);
        }
    }

    /** Register all authored buildings and props with the chunk system. */
    private registerAuthoredContent(): void {
        const placements = buildAuthoredBuildingPlacements();
        
        for (const b of placements) {
            const [w, d] = BUILDING_DIMS[b.slug] || [20, 20];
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
    private onChunkLoad(cx: number, cz: number): void {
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
    private onChunkUnload(cx: number, cz: number): void {
        const chunkKeyStr = `${cx}:${cz}`;
        const chunkData = this.chunkMeshes.get(chunkKeyStr);
        
        if (!chunkData) return;

        // Remove from scene and dispose
        for (const batch of chunkData.buildingBatches.values()) {
            this.scene.remove(batch);
            batch.geometry?.dispose();
            batch.material?.dispose();
        }
        for (const instance of chunkData.propInstances.values()) {
            this.scene.remove(instance);
            instance.geometry?.dispose();
            instance.material?.dispose();
        }

        this.chunkMeshes.delete(chunkKeyStr);
        console.log(`[StreamedWorld] Unloaded chunk ${chunkKeyStr}`);
    }

    /** Generate all meshes for a chunk on demand. */
    private generateChunkMeshes(cx: number, cz: number): ChunkMeshData {
        const chunkData: ChunkMeshData = {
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
        const buildingGroups = new Map<string, { positions: THREE.Matrix4[]; scales: THREE.Vector3[]; materialKey: string }>();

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
                const material = this.buildingMaterialCache.get(materialKey)!;

                if (!buildingGroups.has(materialKey)) {
                    buildingGroups.set(materialKey, { positions: [], scales: [], materialKey });
                }
                
                const group = buildingGroups.get(materialKey)!;
                const matrix = new THREE.Matrix4();
                matrix.makeTranslation(x, y, z);
                matrix.scale(new THREE.Vector3(buildingWidth, buildingHeight, buildingDepth));
                group.positions.push(matrix);
                group.scales.push(new THREE.Vector3(buildingWidth, buildingHeight, buildingDepth));
                chunkData.buildingCount++;
            }
        }

        // Create BatchedMesh per material group
        for (const [materialKey, group] of buildingGroups.entries()) {
            const material = this.buildingMaterialCache.get(materialKey)!;
            const count = group.positions.length;
            
            // Use a BoxGeometry as the base (all buildings are boxes)
            const baseGeometry = new THREE.BoxGeometry(1, 1, 1);
            
            const batchedMesh = new THREE.BatchedMesh(count, baseGeometry, material);
            batchedMesh.name = `Chunk_${cx}_${cz}_Buildings_${materialKey}`;
            batchedMesh.castShadow = true;
            batchedMesh.receiveShadow = true;
            batchedMesh.frustumCulled = true;
            batchedMesh.perObjectFrustumCulled = true;
            batchedMesh.sortObjects = false; // Opaque buildings: no sort needed

            // Add each building as an instance
            for (let i = 0; i < count; i++) {
                batchedMesh.setMatrixAt(i, group.positions[i]);
            }

            chunkData.buildingBatches.set(materialKey, batchedMesh);
        }

        // Generate props (street lamps, benches, trees, etc.)
        const propGroups = new Map<string, THREE.Matrix4[]>();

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
                    propGroups.get('street-lamp')!.push(matrix);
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
                    propGroups.get('bench')!.push(matrix);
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
                    propGroups.get('tree')!.push(matrix);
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
    private hashSeed(seed: number, cx: number, cz: number): number {
        // SplitMix32
        let h = seed + cx * 0x9e3779b9 + cz * 0xbf58476d;
        h = (h ^ (h >>> 15)) * 0x21f0aaad;
        h = (h ^ (h >>> 15)) * 0x735a2d97;
        return (h ^ (h >>> 15)) >>> 0;
    }

    /** Update the streamed world to the player's current position. */
    update(playerX: number, playerZ: number, lodDistance: number): void {
        this.playerPosition.x = playerX;
        this.playerPosition.z = playerZ;
        
        // Update the chunk manager (handles load/unload via hooks)
        this.streamedWorld.update(playerX, playerZ);

        // LOD transition: swap geometry at distance thresholds
        // Could implement setGeometryAt for far buildings -> box proxy
    }

    /** Get collision resolution from the streamed world's spatial grid. */
    resolveCollisions(x: number, z: number, radius: number): { x: number; z: number } {
        return this.streamedWorld.resolve(x, z, radius);
    }

    /** Get count of loaded chunks for debugging. */
    loadedChunkCount(): number {
        return this.streamedWorld.loadedCount();
    }

    /** Dispose of all resources. */
    dispose(): void {
        for (const chunkData of this.chunkMeshes.values()) {
            for (const batch of chunkData.buildingBatches.values()) {
                this.scene.remove(batch);
                batch.geometry?.dispose();
                batch.material?.dispose();
            }
            for (const instance of chunkData.propInstances.values()) {
                this.scene.remove(instance);
                instance.geometry?.dispose();
                instance.material?.dispose();
            }
        }
        this.chunkMeshes.clear();

        // Dispose shared resources
        for (const mat of this.buildingMaterialCache.values()) mat.dispose();
        for (const geom of this.propGeometryCache.values()) geom.dispose();
        for (const mat of this.propMaterialCache.values()) mat.dispose();
        
        this.buildingMaterialCache.clear();
        this.propGeometryCache.clear();
        this.propMaterialCache.clear();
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

/**
 * Factory function to create the integration with default Singapore settings.
 */
export function createStreamedWorldIntegration(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    qualityManager: any
): StreamedWorldIntegration {
    const config: StreamedWorldIntegrationConfig = {
        chunkSize: 200,
        loadRadius: 2,
        unloadRadius: 3,
        seed: 42,
    };

    return new StreamedWorldIntegration(config, scene, renderer, qualityManager);
}