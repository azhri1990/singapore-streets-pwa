import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * GltfHeroVehicles — S1/S2 of the GTA-fidelity plan (see DIAGNOSTICS.md):
 * swap procedural box-bodied cars for CC0 tevy.dev GLBs (meshopt + KTX2,
 * 3 LOD tiers, named wheel pivots) with a strict procedural fallback.
 *
 * Design constraints (2026-12-10 research):
 * - Spawn stays synchronous: SingaporeGame creates the procedural vehicle
 *   immediately; the GLB loads async and, on success, REPLACES the visual
 *   children of that same Group (physics/userData untouched). On any
 *   failure the procedural car simply stays — no crash path.
 * - Traffic spawns get LOD2 (~4k tris, ~110 KB) — visual step-up at
 *   near-zero marginal cost. LOD0 (~40k tris) is reserved for the type
 *   flagged `hero: true` in the factory spec (player-driven cars).
 * - KTX2 transcoder is BUNDLED (public/models/basis_transcoder.*) — the
 *   jsdelivr default would break offline in the APK WebView.
 * - Tevy fronts face +Z; our factory faces +X. The GLB wrapper is rotated
 *   -90° around Y so the car's nose matches the procedural convention.
 */
const HERO_MODELS = {
    singaporeTaxi: { base: 'city-taxi' },
    hatchback: { base: 'hatchback' },
    // No 'suv' factory type exists in the roster — jeep/jeepHatch carry
    // the SUV silhouette in our fleet, so the tevy suv GLB maps there.
    jeep: { base: 'suv' },
    jeepHatch: { base: 'suv' },
};

let _loader = null;
let _ktx2 = null;
const _cache = new Map(); // `${base}-lod${n}` -> Promise<gltf>

function getLoader(renderer) {
    if (_loader) return _loader;
    const base = import.meta.env?.BASE_URL || './';
    _ktx2 = new KTX2Loader()
        .setTranscoderPath(`${base}models/`)
        .detectSupport(renderer);
    _loader = new GLTFLoader()
        .setKTX2Loader(_ktx2)
        .setMeshoptDecoder(MeshoptDecoder);
    return _loader;
}

function loadModel(renderer, base, lod) {
    const key = `${base}-lod${lod}`;
    if (!_cache.has(key)) {
        const url = `${import.meta.env?.BASE_URL || './'}models/${base}-lod${lod}.glb`;
        _cache.set(key, getLoader(renderer).loadAsync(url));
    }
    return _cache.get(key);
}

/**
 * Try to upgrade `group` (a procedural vehicle Group from
 * SingaporeVehicleFactory.createVehicle) with a tevy GLB.
 * `lod` 0 = hero quality, 2 = traffic quality. Resolves true on swap.
 */
export async function tryUpgradeVehicle(renderer, group, type, lod = 2) {
    const model = HERO_MODELS[type];
    if (!model || !group) return false;
    try {
        const gltf = await loadModel(renderer, model.base, lod);
        const src = gltf.scene;
        if (!src) return false;

        // Clone so cached originals stay pristine for the next spawn.
        const clone = src.clone(true);
        clone.traverse((o) => {
            if (o.isMesh) {
                o.castShadow = true;
                o.receiveShadow = true;
                o.matrixAutoUpdate = false;
                o.updateMatrix();
            }
        });

        // tevy fronts +Z -> our convention +X (procedural nose at +X).
        const wrap = new THREE.Group();
        wrap.rotation.y = -Math.PI / 2;
        wrap.add(clone);

        // Identify wheels by tevy pivot names for the anim loop.
        const wheels = [];
        clone.traverse((o) => {
            if (/^wheel_/i.test(o.name || '')) wheels.push(o);
        });

        // Swap visual children, keep group + userData identical.
        while (group.children.length) group.remove(group.children[0]);
        group.add(wrap);
        group.userData.gltfWheels = wheels;
        group.userData.heroModel = `${model.base}-lod${lod}`;

        // Prewarm: compile programs + upload textures now, not on screen.
        try { renderer.compileAsync?.(gltf.scene); } catch (e) { /* ignore */ }
        return true;
    } catch (e) {
        return false; // procedural fallback stays; never throw into spawn
    }
}

/** Returned-vehicle async entry used by SingaporeGame (fire-and-forget). */
export function maybeUpgradeVehicle(renderer, group, type, spec) {
    if (!HERO_MODELS[type]) return;
    const lod = spec?.hero ? 0 : 2;
    // Don't block spawn; failures silently keep the procedural car.
    tryUpgradeVehicle(renderer, group, type, lod).catch(() => {});
}
