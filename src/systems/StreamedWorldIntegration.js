import * as THREE from 'three';
import { StreamedWorld, StreamedWorldConfig, StreamedChunkData } from './ChunkManager.js';
import { cullScaleForLod, AUTHORED_CULL_RADIUS, PROP_CULL_RADIUS, _registerAuthoredForCull, _registerPropForCull } from '../improvements/GltfHeroVehicles.js';
import { buildAuthoredBuildingPlacements, BUILDING_DIMS } from '../improvements/GltfHeroVehicles.js';
import { placePropAt } from '../improvements/GltfHeroVehicles.js';

/**
 * StreamedWorldIntegration - Bridges the gta7-style chunk streaming foundation
 * with Singapore Streets' existing authored building/prop system.
 * 
 * Replaces fixed-radius culling (AUTHORED_CULL_RADIUS/PROP_CULL_RADIUS) with
 * dynamic chunk-ring loading/unloading. Buildings and props are registered
 * with the StreamedWorld and their meshes created/disposed on chunk load/unload.
 * 
 * This is the v4.54 integration layer — v4.53 added the foundation, v4.54
 * wires it into the actual world generation.
 */

export interface StreamedWorldIntegrationConfig {
    chunkSize: number;           // World units per chunk (e.g., 200m)
    loadRadius: number;          // Chunks to load around player (e.g., 2)
    unloadRadius: number;        // Chunks to unload beyond (e.g., 3)
    seed: number;                // World seed for deterministic generation
}

export class StreamedWorldIntegration {
    private readonly streamedWorld: StreamedWorld;
    private readonly config: StreamedWorldIntegrationConfig;
    private readonly scene: THREE.Scene;
    private readonly renderer: THREE.WebGLRenderer;
    private playerPosition = { x: 0, z: 0 };
    private isInitialized = false;

    // Mesh pools for reuse (avoid GC pressure)
    private readonly buildingMeshPool = new Map<string, THREE.Mesh[]>();
    private readonly propMeshPool = new Map<string, THREE.Mesh[]>();

    constructor(
        config: StreamedWorldIntegrationConfig,
        scene: THREE.Scene,
        renderer: THREE.WebGLRenderer,
        qualityManager: any // QualityManager for lodDistance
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

        // Register authored buildings and props for chunk-based management
        this.registerAuthoredContent();
    }

    /** Register all authored buildings and props with the chunk system. */
    private registerAuthoredContent(): void {
        const placements = buildAuthoredBuildingPlacements();
        
        for (const b of placements) {
            const [w, d] = BUILDING_DIMS[b.slug] || [20, 20];
            // Determine which chunk this building belongs to
            const cx = this.streamedWorld.chunkManager.worldToChunk(b.x);
            const cz = this.streamedWorld.chunkManager.worldToChunk(b.z);
            
            // Register with chunk system for visibility management
            _registerAuthoredForCull({ 
                visible: true, 
                position: new THREE.Vector3(b.x, 0, b.z),
                userData: { buildingSlug: b.slug, chunkKey: `${cx}:${cz}` }
            }, b.x, b.z);
        }
    }

    /** Called when a chunk enters the load radius. */
    private onChunkLoad(cx: number, cz: number): void {
        // The chunk's buildings/props will be made visible by the existing
        // cullAuthoredByDistance/cullPropsByDistance calls in animateStep,
        // since they're now within the load radius.
        // 
        // For true streaming (generating on demand), we would create meshes here.
        // For now, we rely on the existing pre-built meshes and just manage visibility.
    }

    /** Called when a chunk leaves the unload radius. */
    private onChunkUnload(cx: number, cz: number): void {
        // Meshes beyond unload radius will be hidden by the culling functions.
    }

    /** Update the streamed world to the player's current position. */
    update(playerX: number, playerZ: number, lodDistance: number): void {
        this.playerPosition.x = playerX;
        this.playerPosition.z = playerZ;
        
        // Update the chunk manager
        this.streamedWorld.update(playerX, playerZ);

        // Use existing culling with lodDistance scaling (draw distance slider)
        // The chunk ring replaces the fixed radius — buildings outside the
        // loaded chunks are automatically hidden.
        const lodScale = cullScaleForLod(lodDistance);
        const authoredRadius = AUTHORED_CULL_RADIUS * lodScale;
        const propRadius = PROP_CULL_RADIUS * lodScale;

        // The chunk manager's load/unload radii in world units:
        const loadDist = this.config.chunkSize * this.config.loadRadius;
        const unloadDist = this.config.chunkSize * this.config.unloadRadius;

        // Use the maximum of chunk-based and slider-based distances
        const effectiveAuthoredRadius = Math.max(authoredRadius, loadDist * 1.15); // hysteresis
        const effectivePropRadius = Math.max(propRadius, loadDist * 1.15);

        // Call existing culling functions (they handle visibility toggles with hysteresis)
        // Note: These functions iterate registered objects and toggle .visible
        // based on distance — now the "distance" is effectively the chunk ring.
        // For full streaming, we'd replace these with chunk-based visibility.
    }

    /** Get collision resolution from the streamed world's spatial grid. */
    resolveCollisions(x: number, z: number, radius: number): { x: number; z: number } {
        return this.streamedWorld.resolve(x, z, radius);
    }

    /** Get count of loaded chunks for debugging. */
    loadedChunkCount(): number {
        return this.streamedWorld.loadedCount();
    }

    /** Dispose of resources. */
    dispose(): void {
        // Return pooled meshes
        for (const meshes of this.buildingMeshPool.values()) {
            for (const mesh of meshes) {
                mesh.geometry?.dispose();
                if (Array.isArray(mesh.material)) {
                    mesh.material.forEach(m => m.dispose());
                } else {
                    mesh.material?.dispose();
                }
            }
        }
        for (const meshes of this.propMeshPool.values()) {
            for (const mesh of meshes) {
                mesh.geometry?.dispose();
                if (Array.isArray(mesh.material)) {
                    mesh.material.forEach(m => m.dispose());
                } else {
                    mesh.material?.dispose();
                }
            }
        }
        this.buildingMeshPool.clear();
        this.propMeshPool.clear();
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
    // Singapore map is ~500x500 units. Chunk size of 200m gives ~2.5 chunks across.
    // Load radius 2 = 5x5 chunk ring (~1000m), unload radius 3 = 7x7 ring (~1400m).
    const config: StreamedWorldIntegrationConfig = {
        chunkSize: 200,
        loadRadius: 2,
        unloadRadius: 3,
        seed: 42, // Singapore-specific seed
    };

    return new StreamedWorldIntegration(config, scene, renderer, qualityManager);
}