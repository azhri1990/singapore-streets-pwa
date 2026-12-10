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
    singaporeTaxi: { base: 'city-taxi', alt: 'yellow-taxi', altChance: 0.35 },
    hatchback: { base: 'hatchback' },
    // No 'suv' factory type exists in the roster — jeep/jeepHatch carry
    // the SUV silhouette in our fleet, so the tevy suv GLB maps there.
    jeep: { base: 'suv' },
    jeepHatch: { base: 'suv' },
    // S5 expansion (v2.43): remaining downloaded tevy road vehicles,
    // mapped onto spawning factory types with matching silhouettes.
    van: { base: 'delivery-van' },
    cargoVanMini: { base: 'delivery-van' },
    doubleDecker: { base: 'city-bus' },
    tourBus: { base: 'city-bus' },
    microVan: { base: 'kei-van' },
    microVanMini: { base: 'kei-van' },
    cargoHatch: { base: 'estate-car' },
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
        const baseName = (model.alt && Math.random() < (model.altChance || 0)) ? model.alt : model.base;
        const gltf = await loadModel(renderer, baseName, lod);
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

        // Identify wheels + steering pivots by tevy names for the anim loop.
        const wheels = [];
        const steers = [];
        clone.traverse((o) => {
            if (/^wheel_/i.test(o.name || '')) wheels.push(o);
            else if (/^steer_/i.test(o.name || '')) steers.push(o);
        });

        // Swap visual children, keep group + userData identical.
        while (group.children.length) group.remove(group.children[0]);
        group.add(wrap);
        group.userData.gltfWheels = wheels;
        group.userData.gltfSteers = steers;
        group.userData.heroModel = `${baseName}-lod${lod}`;

        // Prewarm: compile programs + upload textures now, not on screen.
        try { renderer.compileAsync?.(gltf.scene); } catch (e) { /* ignore */ }
        return true;
    } catch (e) {
        return false; // procedural fallback stays; never throw into spawn
    }
}

/**
 * Roll tevy wheel pivots (and yaw steering pivots) for a swapped vehicle.
 * No-op for procedural cars. Wheel radius ~0.34 m (tevy road cars).
 * `steer` is the damped steering input (-1..1, + = right turn).
 */
export function spinGltfWheels(group, speed, delta, steer = 0) {
    const wheels = group?.userData?.gltfWheels;
    if (!Array.isArray(wheels) || !wheels.length) return false;
    const dTheta = (speed * (delta || 0)) / 0.34;
    for (const w of wheels) w.rotation.x += dTheta;
    const steers = group.userData.gltfSteers;
    if (Array.isArray(steers)) {
        const yaw = THREE.MathUtils.clamp(-(steer || 0) * 0.45, -0.5, 0.5);
        for (const s of steers) s.rotation.y = yaw;
    }
    return true;
}

/** Returned-vehicle async entry used by SingaporeGame (fire-and-forget). */
export function maybeUpgradeVehicle(renderer, group, type, spec) {
    if (!HERO_MODELS[type]) return;
    const lod = spec?.hero ? 0 : 2;
    // Don't block spawn; failures silently keep the procedural car.
    tryUpgradeVehicle(renderer, group, type, lod).catch(() => {});
}

// ---------------------------------------------------------------------------
// S5 people: tevy skinned walkers (shared 55-joint skeleton, idle/walk
// clips) for the first few pedestrians; the instanced capsule crowd stays
// for everyone else. Driven by the same route/yaw state in GTAVISystems.
// ---------------------------------------------------------------------------
const PEOPLE_MODELS = ['casual-walker', 'dog-walker'];
const _peopleCache = new Map();

function loadPerson(renderer, slug) {
    if (!_peopleCache.has(slug)) {
        const url = `${import.meta.env?.BASE_URL || './'}models/${slug}-lod2.glb`;
        _peopleCache.set(slug, getLoader(renderer).loadAsync(url));
    }
    return _peopleCache.get(slug);
}

/**
 * Attach a tevy walker to `ped` (state object with route/idx/speed/scaleVal).
 * Returns a handle {group, mixer, walkAction} or null on any failure.
 * The caller drives group.position/rotation from ped state each frame and
 * updates mixer with dt; the instanced capsule for this ped should be
 * hidden (scale 0) by the caller once a handle exists.
 */
export async function tryUpgradePedestrian(renderer, ped, index = 0) {
    try {
        const slug = PEOPLE_MODELS[index % PEOPLE_MODELS.length];
        const gltf = await loadPerson(renderer, slug);
        const src = gltf.scene;
        if (!src) return null;
        const clone = src.clone(true);
        clone.traverse((o) => {
            if (o.isMesh) {
                o.castShadow = true;
                o.receiveShadow = true;
                o.matrixAutoUpdate = false;
                o.updateMatrix();
            }
        });
        const mixer = new THREE.AnimationMixer(clone);
        let walkAction = null;
        for (const clip of gltf.animations || []) {
            const act = mixer.clipAction(clip);
            if (clip.name === 'walk') { walkAction = act; act.enabled = true; act.play(); }
            else if (clip.name === 'idle') { act.enabled = true; act.play(); }
        }
        try { renderer.compileAsync?.(gltf.scene); } catch (e) { /* ignore */ }
        return { group: clone, mixer, walkAction, slug };
    } catch (e) {
        return null; // capsule ped stays; never throw into the ped loop
    }
}

/**
 * S5 grounds: tevy KTX2 PBR sets (asphalt / worn-concrete @1K, tileable).
 * Applies color+normal+ORM to a material in place; returns false on any
 * failure so procedural canvas textures stay. Repeat is set by caller via
 * material.map.repeat (textures share the material's repeat through the
 * loader clones below).
 */
const _matCache = new Map();
export async function loadTevyGroundMaps(renderer, slug) {
    const key = slug;
    if (!_matCache.has(key)) {
        _matCache.set(key, (async () => {
            const ktx2 = getLoader(renderer).userData?.ktx2 || null;
            const loader = ktx2 || _ktx2;
            if (!loader) return null;
            const base = `${import.meta.env?.BASE_URL || './'}models/${slug}`;
            const [color, normal, orm] = await Promise.all([
                loader.loadAsync(`${base}-color-1k.ktx2`),
                loader.loadAsync(`${base}-normal-1k.ktx2`),
                loader.loadAsync(`${base}-orm-1k.ktx2`),
            ]);
            for (const t of [color, normal, orm]) {
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
                t.anisotropy = 8;
            }
            color.colorSpace = THREE.SRGBColorSpace;
            return { color, normal, orm };
        })());
    }
    return _matCache.get(key);
}
