import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'; // v4.415: skinned clones need their own skeleton
import { SingaporeVehicleTypes, disposeOwnedVehicle } from './SingaporeVehicles.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'; // v4.225 authored-build merge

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
 * - Traffic spawns get LOD1 mid tier (~10k tris) for the 8 hero bases
 *   (v4.361), LOD2 (~4k tris) otherwise — visual step-up at near-zero
 *   marginal cost. LOD0 (~22k tris) is reserved for the type flagged
 *   `hero: true` in the factory spec (player-driven cars) and for
 *   player-enter upgrades from LOD1/LOD2.
 * - KTX2 transcoder is BUNDLED (public/models/basis_transcoder.*) — the
 *   jsdelivr default would break offline in the APK WebView.
 * - Tevy fronts face +Z; our factory faces +X. The GLB wrapper is rotated
 *   -90° around Y so the car's nose matches the procedural convention.
 */
// v4.361 ART: bases with a shipped -lod1.glb mid tier (clustered from
// LOD0 at 10k tris). Traffic spawns here; player-enter upgrades to LOD0.
export const LOD1_BASES = new Set(['city-taxi', 'hatchback', 'suv', 'delivery-van',
    'city-bus', 'yellow-taxi', 'kei-van', 'estate-car']);
export const HERO_MODELS = {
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
    // S6 expansion (v2.44): dimension-audited (<=15% L/W vs collider spec)
    // + silhouette-matched additions; same 8 cached GLB bases, zero APK
    // growth. Emergency/open-bed/monster silhouettes deliberately skipped
    // (procedural lightbars/beds read better than a mismatched GLB).
    cityBus: { base: 'city-bus' },
    crossover: { base: 'suv' },
    boxJeep: { base: 'suv' },
    classicJeep: { base: 'suv' },
    camperJeep: { base: 'suv' },
    cargoHatchLux: { base: 'hatchback' },
    cargoHatchMini: { base: 'hatchback' },
    luxuryHatch: { base: 'hatchback' },
    sportsHatch: { base: 'hatchback' },
    miniHatchMini: { base: 'hatchback' },
    compact: { base: 'city-taxi' },
    mpv: { base: 'estate-car' },
    luxuryVan: { base: 'delivery-van' },
    safariVan: { base: 'delivery-van' },
    microVanLux: { base: 'kei-van' },
    // S7 expansion (v2.45): next dimension-audited, silhouette-matched
    // tranche (roster-light types only; emergency/open-bed still skipped).
    cargoJeep: { base: 'suv' },
    luxuryJeep: { base: 'suv' },
    sportsJeep: { base: 'suv' },
    safariJeep: { base: 'suv' },
    retroJeep: { base: 'suv' },
    miniJeepLux: { base: 'suv' },
    miniJeep: { base: 'kei-van' },
    cargoSedanLux: { base: 'estate-car' },
    rallyCar: { base: 'hatchback' },
    vintageCar: { base: 'city-taxi' },
    retroCoupe: { base: 'hatchback' },
    stretchHatchLux: { base: 'estate-car' },
    camperVan: { base: 'delivery-van' },
    retroVan: { base: 'estate-car' },
    cargoCoupeLux: { base: 'estate-car' },
    // S8 expansion (v2.46): next audited tranche.
    cargoJeepMini: { base: 'suv' },
    microJeepLux: { base: 'hatchback' },
    miniJeepMini: { base: 'hatchback' },
    stretchJeepMini: { base: 'estate-car' },
    stretchSedanLux: { base: 'estate-car' },
    miniSedanLux: { base: 'city-taxi' },
    miniCoupeMini: { base: 'city-taxi' },
    stretchHatchMini: { base: 'city-taxi' },
    // S9 expansion (v2.47): audited tranche 3.
    cargoJeepLux: { base: 'suv' },
    jeepVan: { base: 'estate-car' },
    cargoBuggyMini: { base: 'hatchback' },
    cargoBuggyLux: { base: 'hatchback' },
    cargoCoupe: { base: 'estate-car' },
    cargoPolarisLux: { base: 'estate-car' },
    miniCoupeLux: { base: 'estate-car' },
    miniHatchLux: { base: 'estate-car' },
    stretchSedanMini: { base: 'estate-car' },
    buggyMaxMidi6: { base: 'estate-car' },
    polarisMaxMini: { base: 'estate-car' },
    stretchCoupeMini: { base: 'estate-car' },
    // S11 expansion (v2.49): audited tranche 4.
    buggyMaxLux: { base: 'hatchback' },
    buggyMaxLux2: { base: 'estate-car' },
    buggyMaxMini: { base: 'hatchback' },
    buggyMaxMidi: { base: 'estate-car' },
    buggyMaxMidi3: { base: 'estate-car' },
    polarisMaxLux: { base: 'estate-car' },
    polarisMaxMidi2: { base: 'estate-car' },
    polarisMaxMini2: { base: 'hatchback' },
    stretchBuggyLux: { base: 'hatchback' },
    stretchBuggyMini: { base: 'hatchback' },
    stretchPolarisMini: { base: 'estate-car' },
    microPolarisMini: { base: 'hatchback' },
    // S12 expansion (v2.50): audited tranche 5 (Midi/Lux variant families).
    buggyMaxMidi2: { base: 'estate-car' },
    buggyMaxMidi4: { base: 'estate-car' },
    buggyMaxMidi5: { base: 'estate-car' },
    polarisMaxLux2: { base: 'estate-car' },
    polarisMaxLux3: { base: 'estate-car' },
    polarisMaxMidi3: { base: 'estate-car' },
    polarisMaxMidi4: { base: 'estate-car' },
    polarisMaxMidi5: { base: 'estate-car' },
    polarisMaxMidi6: { base: 'estate-car' },
    cargoPolarisMini: { base: 'estate-car' },
    // S13 expansion (v2.51): tranche 6 — family-matched picks from the
    // remaining-pool audit (47 eligible; tuk-tuk/open-bed pickups skipped
    // on silhouette grounds despite passing the footprint test).
    schoolBus: { base: 'city-bus' },
    minibus: { base: 'delivery-van' },
    stretchVanLux: { base: 'delivery-van' },
    stretchVanMini: { base: 'delivery-van' },
    miniVanMini: { base: 'delivery-van' },
    cargoSedanMini: { base: 'city-taxi' },
    luxuryVanMini: { base: 'estate-car' },
    cargoCoupeMini: { base: 'hatchback' },
    microHatch: { base: 'hatchback' },
    microJeepMini: { base: 'suv' },
    smartCar: { base: 'kei-van' },
    stretchCoupeLux: { base: 'estate-car' },
    buggyMaxLux3: { base: 'estate-car' },
    vanJeep: { base: 'suv' },
    // S14 expansion (v2.52): tranche 7 (single-spawn micro/mini family).
    luxuryCoupe: { base: 'estate-car' },
    microCoupeMini: { base: 'kei-van' },
    microHatchLux: { base: 'hatchback' },
    microHatchMini: { base: 'hatchback' },
    microSedanLux: { base: 'city-taxi' },
    microSedanMini: { base: 'city-taxi' },
    miniBuggyMini: { base: 'kei-van' },
    miniSedanMini: { base: 'city-taxi' },
    stretchCoupe: { base: 'estate-car' },
    stretchPolarisLux: { base: 'estate-car' },
    buggyMaxMini2: { base: 'hatchback' },
    // S15 expansion (v2.53): tranche 8 — remaining family-matched pool.
    luxuryJeepVan: { base: 'delivery-van' },
    miniVanLux: { base: 'delivery-van' },
    stretchJeep: { base: 'suv' },
    cargoVanLux: { base: 'delivery-van' },
    retroVanLux: { base: 'delivery-van' },
    microBuggyLux: { base: 'kei-van' },
    microBuggyMini: { base: 'kei-van' },
    microCoupe: { base: 'kei-van' },
    microPolarisLux: { base: 'hatchback' },
    miniBuggyLux: { base: 'kei-van' },
    miniCoupe: { base: 'kei-van' },
    miniPolarisLux: { base: 'hatchback' },
    sidecarJeep: { base: 'suv' },
    vanCoupe: { base: 'estate-car' },
    // S16 final eligible tranche (v2.54): last footprint-eligible types.
    microBus: { base: 'estate-car' },
    microCoupeLux: { base: 'kei-van' },
    stretchJeepLux: { base: 'suv' },
    miniPolarisMaxLux: { base: 'estate-car' },
    // S17 expansion (v2.55): two-wheelers + pickup + police bases.
    policeBike: { base: 'cruiser-motorcycle' },
    luxuryBike: { base: 'cruiser-motorcycle' },
    towBike: { base: 'cruiser-motorcycle' },
    stretchBikeLux: { base: 'cruiser-motorcycle' },
    stretchBikeMini: { base: 'cruiser-motorcycle' },
    sportsBike: { base: 'sport-motorcycle' },
    retroBike: { base: 'sport-motorcycle' },
    microBikeLux: { base: 'sport-motorcycle' },
    fireBike: { base: 'sport-motorcycle' },
    scooter: { base: 'motor-scooter' },
    miniBike: { base: 'motor-scooter' },
    electricScooter: { base: 'electric-kick-scooter' },
    motorcycleCourier: { base: 'delivery-scooter' },
    cargoBike: { base: 'delivery-scooter' },
    cargoBikeMini: { base: 'delivery-scooter' },
    cargoBikeLux: { base: 'delivery-scooter' },
    pickup: { base: 'pickup-truck' },
    vanPickup: { base: 'pickup-truck' },
    jeepPickup: { base: 'pickup-truck' },
    singaporePolice: { base: 'police-car' },
    // S18 expansion (v2.56): remaining-pool completion — trucks, emergency,
    // sports/classic, off-road and leftover two-wheelers. Only open-top
    // convertibles, monster truck, semi-trailer combos and tuk-tuks stay
    // procedural (no silhouette-true GLB exists for them).
    sportsCar: { base: 'electric-gt' },
    lowrider: { base: 'classic-coupe' },
    fireCoupe: { base: 'classic-coupe' },
    sportsVan: { base: 'family-minivan' },
    sportsVanLux: { base: 'family-minivan' },
    towJeep: { base: 'offroad-4x4' },
    duneBuggy: { base: 'dune-buggy' },
    singaporeMotorcycle: { base: 'dirt-bike' },
    miniBikeLux: { base: 'dirt-bike' },
    microBikeMini: { base: 'dirt-bike' },
    stretchBike: { base: 'dirt-bike' },
    cargoTrike: { base: 'quad-bike' },
    sidecarBike: { base: 'quad-bike' },
    golfCart: { base: 'quad-bike' },
    singaporeAmbulance: { base: 'ambulance' },
    fireTruck: { base: 'fire-engine' },
    garbageTruck: { base: 'garbage-truck' },
    truck: { base: 'dump-truck' },
    towTruck: { base: 'tow-truck' },
    tankerTruck: { base: 'fuel-truck' },
    cargoTruckLux: { base: 'cargo-hauler-van' },
    panelTruck: { base: 'cargo-hauler-van' },
    limoVan: { base: 'cargo-hauler-van' },
    camperTruck: { base: 'cargo-hauler-van' },
    armoredTruck: { base: 'armoured-scrap-truck' },
    tractor: { base: 'farm-tractor' },
    fireHatch: { base: 'hatchback' },
    luxuryTruckMini: { base: 'hatchback' },
    microTruckLux: { base: 'hatchback' },
    microTruckMini: { base: 'hatchback' },
    fireJeep: { base: 'suv' },
    jeepLimo: { base: 'suv' },
    miniLimo: { base: 'estate-car' },
    limousine: { base: 'estate-car' },
    miniTruckLux: { base: 'estate-car' },
    miniTruckMini: { base: 'estate-car' },
    stretchTruckMini: { base: 'estate-car' },
    retroTruck: { base: 'pickup-truck' },
    sportsTruck: { base: 'pickup-truck' },
    towVan: { base: 'delivery-van' },
    safariTruck: { base: 'delivery-van' },
    stretchTruckLux: { base: 'delivery-van' },
    cargoTruckMini: { base: 'delivery-van' },
    fireTruckMini: { base: 'delivery-van' },
    fireVan: { base: 'delivery-van' },
    policeVan: { base: 'police-car' },
    miniBikeMini: { base: 'motor-scooter' },
    // S72 expansion (v3.10): non-tevy CC0 source (Grab3D "Cozy Cars Kit",
    // convertible.glb, 18,325 tris, embedded PBR). Dimension-audited vs
    // factory specs (post-scale within clamp) — breaks the convertibles
    // exception: convertible/roadster/retroRoadster now GLB-backed.
    convertible: { base: 'cozy-convertible' },
    roadster: { base: 'cozy-convertible' },
    retroRoadster: { base: 'cozy-convertible' },
    // S73 expansion (v3.11): more Grab3D Cozy-Kit CC0 vehicles, world-
    // bbox dimension-audited (node-transform-aware, post-clamp within
    // 20% of factory spec): monster truck (length clamped 1.3),
    // tuk-tuk (near-exact), ice-cream truck, tow truck (length clamped
    // 0.7). The 18.2 m semi-truck was REJECTED for tractorTrailer
    // (8.5 m spec -> +49% post-clamp, fails audit).
    monsterTruck: { base: 'monster-truck' },
    tukTuk: { base: 'tuk-tuk' },
    iceCreamTruck: { base: 'ice-cream-truck' },
    towTruckMini: { base: 'tow-truck' },
    // S74 expansion (v3.12): Mint normalized-scale singles (kei truck,
    // pedicab — static meshes, no wheel pivots) + Grab3D rally car /
    // vintage truck + 3DAssets ice-cream cart. Widened footprint clamp
    // (0.5-2.0) + cached ground-lift (Mint origins sit mid-height).
    keiTruck: { base: 'mint-kei-truck' },
    pedicab: { base: 'mint-pedicab' },
    rallyTruck: { base: 'rally-car' },
    luxuryTruck: { base: 'vintage-truck' },
    iceCreamCart: { base: 'ice-cream-cart' },
    // S75 expansion (v3.13): mint semi+trailer (delivered 0.439x1.9m,
    // anisotropic ~1.27 stretch to the 2.5x8.5m spec — accepted over
    // box bodies), mint blue minivan -> convertibleVan (closed-roof
    // stand-in, documented), Grab3D pickup-truck -> convertiblePickup
    // (closed cab stand-in, open bed correct). With these, ALL 208
    // factory types are GLB-backed.
    tractorTrailer: { base: 'mint-semi-trailer' },
    convertibleVan: { base: 'mint-minivan' },
    convertiblePickup: { base: 'pickup-truck' },
};

// Tevy GLB footprint per base: [width(x), length(z)] metres (index metadata).
// Clones are uniformly scaled (clamped) so GLB length matches the factory
// collider spec — e.g. mini vans don't wear a full-size delivery body.
const MODEL_DIMS = {
    'city-taxi': [1.747, 4.7], 'hatchback': [2.03, 4.099], 'suv': [2.14, 4.65],
    'estate-car': [2.08, 4.7], 'delivery-van': [2.455, 5.948], 'city-bus': [2.893, 12.4],
    'kei-van': [1.78, 3.395], 'yellow-taxi': [2.13, 5.05],
    'cruiser-motorcycle': [0.908, 2.415], 'sport-motorcycle': [0.703, 2.047],
    'motor-scooter': [0.712, 1.849], 'delivery-scooter': [0.712, 1.981],
    'electric-kick-scooter': [0.453, 1.111], 'pickup-truck': [2.21, 5.3],
    'police-car': [2.13, 5.224],
    'classic-coupe': [2.0, 4.652], 'electric-gt': [2.14, 4.675],
    'family-minivan': [2.25, 5.149], 'offroad-4x4': [2.16, 4.574],
    'dune-buggy': [1.984, 3.942], 'dirt-bike': [0.848, 2.156],
    'quad-bike': [1.179, 2.23], 'ambulance': [2.55, 7.285],
    'fire-engine': [3.21, 10.525], 'garbage-truck': [3.21, 9.965],
    'dump-truck': [3.24, 9.35], 'tow-truck': [2.95, 8.855],
    'fuel-truck': [3.18, 9.131], 'cargo-hauler-van': [2.59, 5.81],
    'armoured-scrap-truck': [2.4, 6.653], 'farm-tractor': [2.43, 4.345],
    'cozy-convertible': [1.755, 4.35],
    'monster-truck': [2.92, 4.58], 'tuk-tuk': [1.46, 2.761],
    'ice-cream-truck': [2.88, 5.856], 'tow-truck': [2.689, 7.91],
    'mint-kei-truck': [0.968, 1.878], 'mint-pedicab': [0.948, 1.897],
    'rally-car': [1.896, 4.393], 'vintage-truck': [1.98, 5.444],
    'ice-cream-cart': [1.6, 1.6],
    'mint-semi-trailer': [0.439, 1.9], 'mint-minivan': [0.854, 1.902],
    'pickup-truck': [2.26, 5.276],
};

let _loader = null;
let _ktx2 = null;
const _groundLift = new Map(); // base -> unscaled bbox minY (v3.12)
const _cache = new Map(); // `${base}-lod${n}` -> Promise<gltf>

// ---------------------------------------------------------------------------
// Phase 6 Gate 2 (CDN split): URL resolver for fleet (LOD2) payloads.
// Split A (lod0/lod1/textures) always ships in-APK and always resolves to
// the bundled URL. Split B (lod2) resolves to the CDN cache ONLY when a
// prefetcher (Gate 3) has configured `setCdnModelBase` AND registered the
// file as downloaded; otherwise the bundled URL — so until Gate 4 ships a
// --cdn-split APK, every URL is byte-identical to pre-Gate-2 behavior and
// a missing pack falls through to today's procedural swap-failure path.
// ---------------------------------------------------------------------------
let _cdnBase = null; // e.g. './models-cdn/' — null until Gate 3 prefetch arms it
const _cdnReady = new Set(); // filenames ('<base>-lod2.glb') verified on disk
// Gate 4 serving layer: blob: URLs minted by the prefetcher from verified
// bytes. Cache Storage alone cannot answer GLTFLoader fetches without a
// controlling service worker (the APK loopback WebView never registers
// one), so the prefetcher registers a blob URL per verified file and the
// resolver prefers it. Name registry below remains the fallback path.
const _cdnBlobs = new Map(); // filename -> blob: URL

export function setCdnModelBase(base) {
    _cdnBase = (typeof base === 'string' && base) ? base.replace(/\/?$/, '/') : null;
    if (!_cdnBase) {
        _cdnReady.clear();
        for (const u of _cdnBlobs.values()) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } }
        _cdnBlobs.clear();
    }
}

export function registerCdnBlobUrl(name, url) {
    if (typeof name === 'string' && name.endsWith('-lod2.glb') && typeof url === 'string' && url) {
        _cdnBlobs.set(name, url);
    }
}

export function cdnBlobCount() { return _cdnBlobs.size; }

// Register files a downloaded pack verified (Gate 3 calls this per pack
// after SHA-256 checks). Returns the count of newly-ready lod2 files.
export function registerCdnPackFiles(names) {
    let added = 0;
    for (const n of names || []) {
        if (typeof n === 'string' && n.endsWith('-lod2.glb') && !_cdnReady.has(n)) {
            _cdnReady.add(n);
            added++;
        }
    }
    return added;
}

export function cdnReadyCount() { return _cdnReady.size; }

/**
 * Resolve the fetch URL for `${base}-lod${lod}.glb`. LOD2 + CDN armed +
 * file registered -> CDN cache; everything else -> bundled models/ URL
 * (identical to the pre-Gate-2 string construction).
 */
export function resolveModelUrl(base, lod) {
    const file = `${base}-lod${lod}.glb`;
    if (lod === 2 && _cdnBase) {
        const blob = _cdnBlobs.get(file);
        if (blob) return blob;
        if (_cdnReady.has(file)) return `${_cdnBase}${file}`;
    }
    return `${import.meta.env?.BASE_URL || './'}models/${file}`;
}

// ---------------------------------------------------------------------------
// Phase 6 Gate 3 (CDN split): prefetcher. Downloads Split B packs from a
// static CDN base, SHA-256-verifies every file against the Gate 1
// manifest, stores verified bytes in the injected cache store, and only
// then registers them for resolveModelUrl. Post-first-frame background
// work: NEVER throws (report carries per-file failures); idempotent
// (already-verified files are skipped without network). The shipped game
// does not call this yet — Gate 4 (--cdn-split APK) wires the invocation
// post-first-frame; until then the CDN base stays disarmed and every
// URL is the bundled one.
// ---------------------------------------------------------------------------
async function _sha256Hex(buf) {
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

// Default store: Cache Storage (survives reloads, same-origin only).
// Tests inject an in-memory store with the same {get,put} surface.
async function _defaultCdnStore(cacheName) {
    if (typeof caches === 'undefined' || !caches.open) return null;
    const cache = await caches.open(cacheName);
    return {
        async get(url) {
            const hit = await cache.match(url);
            return hit ? hit.arrayBuffer() : null;
        },
        async put(url, buf) {
            await cache.put(url, new Response(buf, {
                headers: { 'Content-Type': 'model/gltf-binary' },
            }));
        },
    };
}

/**
 * Prefetch CDN fleet packs. opts: { cacheName, fetchImpl, store }.
 * Returns { ok, packs, files, verified, skipped, failed: [{file, reason}] }.
 * Safe to call repeatedly; safe with no network (reports failures).
 */
export async function prefetchCdnPacks(cdnBase, opts = {}) {
    const report = { ok: false, packs: 0, files: 0, verified: 0, skipped: 0, failed: [] };
    const base = (typeof cdnBase === 'string' && cdnBase) ? cdnBase.replace(/\/?$/, '/') : null;
    if (!base) { report.failed.push({ file: '(manifest)', reason: 'no cdnBase' }); return report; }
    const fetchImpl = opts.fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
    if (!fetchImpl) { report.failed.push({ file: '(manifest)', reason: 'no fetch' }); return report; }
    let store = opts.store || null;
    if (!store) {
        try { store = await _defaultCdnStore(opts.cacheName || 'sgstreets-cdn-fleet'); }
        catch (e) { report.failed.push({ file: '(manifest)', reason: 'store open: ' + String(e && e.message || e) }); return report; }
    }
    if (!store) { report.failed.push({ file: '(manifest)', reason: 'no cache store' }); return report; }

    let manifest;
    try {
        const res = await fetchImpl(`${base}manifest.json`);
        if (!res.ok) throw new Error(`manifest HTTP ${res.status}`);
        manifest = await res.json();
    } catch (e) {
        report.failed.push({ file: '(manifest)', reason: String(e && e.message || e) });
        return report;
    }
    const packs = (manifest.fleet_packs || []).slice().sort((a, b) => (a.seq ?? a.index) - (b.seq ?? b.index));
    report.packs = packs.length;
    setCdnModelBase(base);

    for (const pack of packs) {
        const readyNames = [];
        for (const entry of pack.sha256 || []) {
            report.files++;
            const url = `${base}${entry.name}`;
            try {
                let buf = await store.get(url).catch(() => null);
                if (buf && (await _sha256Hex(buf)) === entry.sha256) {
                    report.skipped++;
                } else {
                    const res = await fetchImpl(url);
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    buf = await res.arrayBuffer();
                    if ((await _sha256Hex(buf)) !== entry.sha256) throw new Error('sha256 mismatch');
                    await store.put(url, buf);
                    report.verified++;
                }
                // Gate 4: mint the serving blob: URL from verified bytes so
                // GLTFLoader can fetch without a service worker. Blob
                // creation is best-effort (name registry path still works).
                try { registerCdnBlobUrl(entry.name, URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' }))); } catch (e) { /* blob path unavailable */ }
                readyNames.push(entry.name);
            } catch (e) {
                report.failed.push({ file: entry.name, reason: String(e && e.message || e) });
            }
        }
        // Register per pack — a half-failed pack still exposes its good files.
        registerCdnPackFiles(readyNames);
    }
    report.ok = report.failed.length === 0;
    return report;
}

function getLoader(renderer) {
    if (_loader) return _loader;
    // v4.69: no setTranscoderPath. With the default empty path, r187
    // KTX2Loader loads basis_transcoder.js/.wasm via import.meta.url
    // (Vite emits them as hashed dist assets, byte-identical to the
    // copies that used to sit in public/models/). The old './models/'
    // path worked but duplicated ~572KB in the APK; public copies
    // removed in v4.69, bundled path is the single source. (28/40
    // sampled GLBs use KHR_texture_basisu, so this path is hot.)
    _ktx2 = new KTX2Loader()
        .detectSupport(renderer);
    _loader = new GLTFLoader()
        .setKTX2Loader(_ktx2)
        .setMeshoptDecoder(MeshoptDecoder);
    return _loader;
}

function loadModel(renderer, base, lod) {
    const key = `${base}-lod${lod}`;
    if (!_cache.has(key)) {
        const url = resolveModelUrl(base, lod);
        const p = getLoader(renderer).loadAsync(url);
        _cache.set(key, p);
        // v4.106: evict on rejection — a transient load failure (server
        // hiccup, aborted fetch) must not poison this model forever;
        // the next spawn retries instead of re-awaiting a dead promise.
        p.catch(() => { if (_cache.get(key) === p) _cache.delete(key); });
    }
    return _cache.get(key);
}

/**
 * Try to upgrade `group` (a procedural vehicle Group from
 * SingaporeVehicleFactory.createVehicle) with a tevy GLB.
 * `lod` 0 = hero quality, 2 = traffic quality. Resolves true on swap.
 */
export async function tryUpgradeVehicle(renderer, group, type, lod = 2, castShadow = true) { // v4.353: traffic passes false
    const model = HERO_MODELS[type];
    if (!model || !group) return false;
    try {
        const baseName = (model.alt && Math.random() < (model.altChance || 0)) ? model.alt : model.base;
        const gltf = await loadModel(renderer, baseName, lod);
        const src = gltf.scene;
        if (!src) return false;

        // Clone so cached originals stay pristine for the next spawn.
        const clone = src.clone(true);
        const facSpec = SingaporeVehicleTypes[type];
        // Footprint-match: per-axis scale so GLB width/length == collider
        // spec (clamped 0.5-6.0 since v3.13 for normalized-scale Mint
        // singles incl. the 0.439m-wide semi; Y = mean of XZ so wheels
        // stay near-round).
        const modelDims = MODEL_DIMS[baseName];
        if (modelDims && facSpec?.length && facSpec?.width) {
            const sx = THREE.MathUtils.clamp(facSpec.width / modelDims[0], 0.5, 6.0);
            const sz = THREE.MathUtils.clamp(facSpec.length / modelDims[1], 0.5, 6.0);
            clone.scale.set(sx, (sx + sz) / 2, sz);
        }
        // Ground lift: tevy/Grab3D origins sit on the ground plane, but
        // Mint singles are centre-origin (minY<0). Cached per base,
        // applied scaled so tires meet the road exactly.
        if (!_groundLift.has(baseName)) {
            let lift = 0;
            try {
                src.updateMatrixWorld(true);
                const bb = new THREE.Box3().setFromObject(src);
                if (Number.isFinite(bb.min.y)) lift = bb.min.y;
            } catch (e) { lift = 0; }
            _groundLift.set(baseName, lift);
        }
        const liftY = _groundLift.get(baseName) || 0;
        if (liftY) clone.position.y = -liftY * clone.scale.y;
        // Per-spawn paint tint: tevy 'paint' is untextured clearcoat, so
        // tinting it with a factory spec color restores the color variety
        // the procedural body had (shared material cloned once per spawn).
        const paintHex = facSpec?.colors?.length
            ? facSpec.colors[(Math.random() * facSpec.colors.length) | 0]
            : null;
        const paintClones = new Map();
        clone.traverse((o) => {
            if (o.isMesh) {
                o.castShadow = castShadow; // v4.353 ART#4: traffic clones don't pay the shadow pass (blob-grounded instead)
                o.receiveShadow = true;
                o.matrixAutoUpdate = false;
                o.updateMatrix();
                if (paintHex !== null && o.material) {
                    const arr = Array.isArray(o.material);
                    const mats = arr ? o.material : [o.material];
                    const mapped = mats.map((m) => {
                        if (m?.name && /paint/i.test(m.name)) {
                            if (!paintClones.has(m)) {
                                const c = m.clone();
                                c.userData._owned = true; // v4.107: per-spawn paint clone, disposed on despawn/upgrade
                                c.color?.setHex(paintHex);
                                paintClones.set(m, c);
                            }
                            return paintClones.get(m);
                        }
                        return m;
                    });
                    o.material = arr ? mapped : mapped[0];
                }
            }
        });

        // tevy fronts +Z -> our convention +X (procedural nose at +X).
        // v4.40 FIX: rotation must be +PI/2 (+Z -> +X). The old -PI/2 mapped
        // fronts to -X, so every GLB car visually drove in reverse
        // (traffic heading atan2(-dz,dx) aligns +X with travel).
        const wrap = new THREE.Group();
        wrap.rotation.y = Math.PI / 2;
        wrap.add(clone);

        // Identify wheels + steering pivots by tevy names for the anim loop.
        const wheels = [];
        const steers = [];
        const doors = [];
        clone.traverse((o) => {
            // Wheel pivots: tevy 'wheel_*' and Grab3D '<model>_wheel_*'
            // ('convertible_wheel_fl' etc). The steering wheel node
            // ('convertible_steering_wheel') matches neither pattern:
            // no trailing '_' after 'wheel', and 'steer_' needs '_'.
            if (/(^|_)wheel_/i.test(o.name || '')) wheels.push(o);
            else if (/(^|_)steer_/i.test(o.name || '')) steers.push(o);
            else if (/^door_/i.test(o.name || '')) doors.push(o);
        });

        // Swap visual children, keep group + userData identical.
        disposeOwnedVehicle(group); // v4.107: release old procedural owned mats before detach
        while (group.children.length) group.remove(group.children[0]);
        group.add(wrap);
        group.userData.gltfWheels = wheels;
        group.userData.gltfSteers = steers;
        group.userData.gltfDoors = doors;
        group.userData.heroModel = `${baseName}-lod${lod}`;
        group.userData.gltfPaint = paintHex;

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

/** Current GLB LOD of a swapped vehicle group (null = procedural/LOD2-less). */
export function heroModelLod(group) {
    const m = /lod(\d+)$/.exec(group?.userData?.heroModel || '');
    return m ? Number(m[1]) : null;
}

/**
 * Upgrade a traffic vehicle the player just entered to LOD0 hero
 * quality (v2.73; v4.361 also from LOD1 mid tier) — the car you drive
 * gets the ~22k-tri model; parked traffic stays cheap. No-op unless
 * the group currently carries LOD1 or LOD2.
 */
export async function upgradeVehicleToLOD0(renderer, group, type) {
    if (!renderer || !group || !type) return false;
    const cur = heroModelLod(group);
    if (cur !== 1 && cur !== 2) return false;
    return tryUpgradeVehicle(renderer, group, type, 0);
}

/** Returned-vehicle async entry used by SingaporeGame (fire-and-forget). */
export function maybeUpgradeVehicle(renderer, group, type, spec) {
    if (!HERO_MODELS[type]) return;
    // Hero flag lives on the FACTORY spec; the spawn-passed spec is the
    // physics spec (mass/maxSpeed) which never carries it — v2.41-v2.43
    // therefore loaded LOD2 for the taxi. Read the factory spec here.
    // v4.361 ART: traffic spawns at mid-tier LOD1 (~10k raw, ~12k
    // scene-commanded) when the hero base has one; player-enter still
    // upgrades to LOD0. Bases without an LOD1 file fall back to LOD2.
    const lod = SingaporeVehicleTypes[type]?.hero ? 0 : (LOD1_BASES.has(HERO_MODELS[type]?.base) ? 1 : 2);
    // Don't block spawn; failures silently keep the procedural car.
    // v4.353: traffic clones cast NO shadows (blob system grounds them;
    // player-enter upgrade via upgradeVehicleToLOD0 keeps castShadow=true).
    tryUpgradeVehicle(renderer, group, type, lod, false).catch(() => {});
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
        const url = resolveModelUrl(slug, 2);
        const p = getLoader(renderer).loadAsync(url);
        _peopleCache.set(slug, p);
        // v4.415: a transient failure must not poison the cache for the
        // whole session (the vehicle loader evicts rejected loads too).
        p.catch(() => { if (_peopleCache.get(slug) === p) _peopleCache.delete(slug); });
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
        // v4.415: plain .clone(true) shares the source skeleton (SkinnedMesh.copy
        // keeps source.skeleton), so the mixer animates bones the renderer never
        // reads and the walker stays in bind pose. SkeletonUtils rebinds it.
        const clone = cloneSkeleton(src);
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
 * v4.411: attach a tevy skinned walker to the player as the visible hero.
 * The procedural mesh stays (hidden) as the fallback and keeps owning the
 * customization data; on any failure the bean remains visible.
 */
export async function tryUpgradePlayer(renderer, player) {
    if (!player || !player.mesh || player._walker) return null;
    try {
        const h = await tryUpgradePedestrian(renderer, player, 0);
        if (!h || !h.group) return null;
        const g = h.group;
        g.position.set(0, 0, 0);
        g.rotation.set(0, 0, 0);
        g.scale.set(1, 1, 1);
        player.mesh.add(g);
        player._walker = h;
        for (const child of [...player.mesh.children]) {
            if (child !== g) child.visible = false;
        }
        // v4.415: hide limbs by reference too - a limb detached at attach
        // time is not a child, so the loop above would miss it and
        // ensureLimbs would re-add it visible next to the walker.
        for (const part of [player._armL, player._armR, player._legL, player._legR]) {
            if (part) part.visible = false;
        }
        return h;
    } finally {
        // Success or failure: the per-frame limb repair can stop.
        player._walkerSettled = true;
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

// ---------------------------------------------------------------------------
// S8 street dressing (v2.46): tevy CC0 street props placed as INSTANCED
// meshes along the sidewalk verges (roads occupy |x|<10 / |z|<10 corridors,
// sidewalks at ±11.5, props at ±13.3+ — clear of carriageways/buildings).
// One InstancedMesh per GLB part => ~1-4 draw calls per prop type total.
// ---------------------------------------------------------------------------
function _mulberry(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function buildStreetPropPlacements() {
        const rng = _mulberry(1337);
        const jit = (a) => (rng() * 2 - 1) * a;
        const placements = {
            'black-steel-street-bollard': [], 'oak-plank-bench': [],
            'street-recycling-bin': [], 'fire-hydrant': [],
            'clipped-hedge-straight': [], 'city-sidewalk-guard-fence-12-m': [],
            'traffic-light': [], 'tree-fern': [],
        };
        const push = (slug, x, z, ry, s = 1) => placements[slug].push({ x: x + jit(0.7), z: z + jit(0.7), ry: ry + jit(0.12), s });
        // Bollards: rows along both streets' outer sidewalk edges.
        for (const fz of [-13.3, 13.3]) for (let x = -144; x <= 144; x += 18) push('black-steel-street-bollard', x, fz, 0);
        for (const fx of [-13.3, 13.3]) for (let z = -144; z <= 144; z += 18) push('black-steel-street-bollard', fx, z, 0);
        // Benches facing the carriageway.
        for (const fz of [-13.6, 13.6]) for (let x = -135; x <= 135; x += 45) push('oak-plank-bench', x, fz, fz > 0 ? Math.PI : 0);
        for (const fx of [-13.6, 13.6]) for (let z = -135; z <= 135; z += 45) push('oak-plank-bench', fx, z, fx > 0 ? -Math.PI / 2 : Math.PI / 2);
        // Recycling bins near benches.
        for (const fz of [-13.4, 13.4]) for (let x = -128; x <= 128; x += 64) push('street-recycling-bin', x, fz, rng() * 6.28);
        for (const fx of [-13.4, 13.4]) for (let z = -128; z <= 128; z += 64) push('street-recycling-bin', fx, z, rng() * 6.28);
        // Hydrants, sparser.
        for (const fz of [-13.5, 13.5]) for (let x = -140; x <= 140; x += 90) push('fire-hydrant', x + 20, fz, rng() * 6.28);
        for (const fx of [-13.5, 13.5]) for (let z = -140; z <= 140; z += 90) push('fire-hydrant', fx, z + 20, rng() * 6.28);
        // Hedges along the outer verge, aligned with each street.
        for (const fz of [-14.4, 14.4]) for (let x = -120; x <= 120; x += 40) push('clipped-hedge-straight', x, fz, Math.PI / 2);
        for (const fx of [-14.4, 14.4]) for (let z = -120; z <= 120; z += 40) push('clipped-hedge-straight', fx, z, 0);
        // Guard-fence 12 m segments chained along sidewalks.
        for (const fz of [-13.9, 13.9]) for (let x = -120; x <= 120; x += 24) push('city-sidewalk-guard-fence-12-m', x, fz, Math.PI / 2);
        for (const fx of [-13.9, 13.9]) for (let z = -120; z <= 120; z += 24) push('city-sidewalk-guard-fence-12-m', fx, z, 0);
        // Street trees on the building line. (v2.49: tree-fern — tropical
        // biome — replaces the temperate young-spruce from v2.46.)
        for (const fz of [-16.5, 16.5]) for (let x = -140; x <= 140; x += 38) push('tree-fern', x + 9, fz, rng() * 6.28, 0.9 + rng() * 0.4);
        for (const fx of [-16.5, 16.5]) for (let z = -140; z <= 140; z += 38) push('tree-fern', fx, z + 9, rng() * 6.28, 0.9 + rng() * 0.4);
        // Traffic lights at the four central junction corners (no jitter).
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            placements['traffic-light'].push({ x: sx * 14.5, z: sz * 14.5, ry: Math.atan2(-sx, -sz), s: 1 });
        }
        return placements;
}

export async function placeStreetProps(renderer, scene) {
    if (!renderer || !scene) return 0;
    try {
        const placements = buildStreetPropPlacements();
        let total = 0;
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const Y = new THREE.Vector3(0, 1, 0);
        const v = new THREE.Vector3();
        const sc = new THREE.Vector3();
        for (const [slug, list] of Object.entries(placements)) {
            if (!list.length) continue;
            const gltf = await loadModel(renderer, slug, 2);
            const src = gltf.scene;
            if (!src) continue;
            src.updateMatrixWorld(true);
            const parts = [];
            src.traverse((o) => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, base: o.matrixWorld.clone() }); });
            for (const part of parts) {
                const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
                im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // v4.137: matrices rewritten per step
                im.castShadow = true;
                im.receiveShadow = true;
                im.frustumCulled = false; // instances span the whole map
                list.forEach((t, i) => {
                    q.setFromAxisAngle(Y, t.ry || 0);
                    v.set(t.x, 0, t.z);
                    sc.setScalar(t.s || 1);
                    m.compose(v, q, sc).multiply(part.base);
                    im.setMatrixAt(i, m);
                });
                im.instanceMatrix.needsUpdate = true;
                scene.add(im);
            }
            total += list.length;
            try { renderer.compileAsync?.(gltf.scene); } catch (e) { /* ignore */ }
        }
        return total;
    } catch (e) {
        return 0; // street dressing is optional; never break world build
    }
}

// ---------------------------------------------------------------------------
// S10 authored buildings (v2.48): whole tevy CC0 buildings at fixed lots.
// World reserves these footprints SYNCHRONOUSLY (before procedural lot
// placement) so procedural towers never interpenetrate them; the GLBs
// themselves load async. Dims: [width(x), depth(z)] metres from index.
// ---------------------------------------------------------------------------
const BUILDING_DIMS = {
    'fuel-station': [16.2, 12.95], 'village-shop': [15.075, 13.86],
    'village-house': [10.76, 11.61], 'red-cottage': [9.65, 8.815],
    'apartment-block': [30.24, 17.3], 'office-tower': [46.6, 29.3],
    'supermarket-shell': [30.54, 21.93], 'fire-station': [30.835, 32],
    'school-building': [42.6, 24.34], 'general-store': [8.818, 12.655],
    'roadside-motel': [40.65, 20.14], 'substation': [31, 31.004],
    'gas-tanks': [47.25, 28.25], 'town-hall': [36, 34],
    'police-station': [31.175, 29.5], 'warehouse': [42.2, 29.65],
    'parking-garage': [40.64, 31.211], 'public-housing-slab': [54.26, 12.45],
    'hospital-building': [54, 38.5], 'corner-shop-block': [20.02, 20.4],
    'railway-station': [18.8, 13.33], 'pencil-building': [8.24, 13.81],
    'mixed-tenant-block': [12.28, 11.62], 'korean-villa-block': [12.585, 11.9],
    'gatehouse': [21.04, 17.88], 'factory-hall': [25.3, 46.35],
    'indoor-pool-hall': [34.61, 20.6], 'truck-stop-canopy': [33, 19],
    'skyscraper-kit': [25.2, 29.1],
    'tower-crane': [6.4, 67.12], 'karaoke-building': [9.76, 14.62],
    'scaffolding-ground-bay': [2.74, 2.7],
    'concrete-frame-build': [28.887, 19.935], 'harbour-office': [18.85, 12.3],
    'village-church': [25.305, 12], 'round-tower': [10.3, 10.3],
    'ferris-wheel': [37.9, 14.963], 'wind-turbine': [80.055, 19.5],
    'swing-ride': [19.699, 19.77], 'ticket-hall': [21.32, 14.3],
    'carousel': [15, 15], 'medieval-tavern': [15.22, 12.315],
    'power-pylon': [16.3, 65.152],
    'drop-tower': [16, 16], 'windmill': [23.895, 12.862],
    'lighthouse': [25.031, 17.114], 'control-tower': [20.48, 16.84],
    'bumper-cars': [21.347, 13.302],
    'concert-stage': [22.209, 15.279], 'refinery-unit': [44, 30],
    'grain-silos': [19.3, 9.595], 'korean-apartment-tower': [42.24, 18.5],
    'turntable': [25.2, 25.2], 'castle-keep': [32.4, 24.4],
    'abandoned-warehouse': [20.49, 30.2], 'workshop-building': [16.946, 14.6],
    'ruined-colonnade': [27.446, 12.814], 'frontier-saloon': [10.885, 16.655],
    'ruined-apartment-shell': [21.725, 17.727],
    'quay-wall-straight': [10, 10.62], 'metro-tunnel-kit': [21.268, 10.298],
    'harbour-crane': [52, 97.09], 'jungle-stepped-temple': [34.068, 32.661],
    'department-store': [12.2, 11.695], 'office-setback': [8.2, 8.654],
    'corner-tenement': [9.426, 9.62], 'garden-apartment': [13, 10.045],
    'cinema-marquee': [12.2, 12.45], 'voxel-town-hall': [12.2, 11.49],
    'hotel-canopy': [8.2, 12.79], 'supermarket': [12.2, 11.7],
    'balcony-walkup': [8.2, 9.62],
    'loading-warehouse': [13.851, 14.495], 'voxel-primary-school': [14.5, 8.655],
    'sawtooth-lofts': [12.2, 8.655], 'terraced-penthouse': [8.201, 9.62],
    'corner-cafe': [9.45, 9.695],
    'branch-library': [12.2, 10.796], 'rail-station': [12.2, 11.494],
    'voxel-fire-station': [12.2, 10.67], 'arcade-market': [12.2, 8.46],
    'clinic-cross': [8.2, 10.295],
    'museum-portico': [12.2, 11.49], 'bus-depot': [12, 10.2],
    'restaurant-terrace': [8.5, 11.54], 'community-hall': [8.2, 10.65],
    'waterworks': [8.6, 8.65],
    'petrol-canopy': [12, 8], 'workshop-shed': [8.2, 10.65],
    'split-level-home': [8.2, 9.49], 'glass-atrium': [8.2, 8.46],
    'porch-bungalow': [8.2, 8.29],
    'voxel-police-station': [8.2, 8.74], 'duplex-stoop': [8.2, 8.1],
    'garage-house': [8.2, 6.66], 'courtyard-rowhouse': [8.2, 6.29],
    'conveyor-transfer-tower': [10.4, 10.408], 'radio-mast-camp': [12.571, 10.886],
    'landing-pad': [30, 31.11],
    'hay-barn': [18.75, 17.5], 'watermill': [14.1, 15.621],
    'jungle-temple-ruin-kit': [19.852, 10.75],
    'primary-crusher': [22.55, 34.358],
    'red-sandstone-arch': [26.476, 9.312], 'overgrown-temple-gate': [11.715, 6.873],
    'billboard-tower': [13.448, 3.886], 'plane-tree': [19.891, 19.09],
    'glass-tower-lobby-floor': [25.2, 29.1], 'military-guard-tower': [15.284, 5.802],
    'stone-chapel': [8.916, 15.115],
};

// v4.251: single source of truth for petrol-station world positions — the
// placement loop and VehicleFuelSystem's refuel zones both read this.
export const FUEL_STATION_SPOTS = [
    { x: 38, z: 24, ry: Math.PI },
    { x: -56, z: -24, ry: 0 },
    { x: 24, z: -46, ry: -Math.PI / 2 },
];

export function buildAuthoredBuildingPlacements() {
    const list = [];
    const add = (slug, x, z, ry) => {
        const [w, d] = BUILDING_DIMS[slug];
        list.push({ slug, x, z, ry, clear: 0.5 * Math.hypot(w, d) + 9 });
    };
    // Fuel stations fronting streets (v4.251: shared spots, also refuel zones).
    for (const s of FUEL_STATION_SPOTS) add('fuel-station', s.x, s.z, s.ry);
    // Shophouse rows fronting the EW street (south faces north, north faces south).
    for (const x of [-90, -70, -50]) add('village-shop', x, 25, Math.PI);
    for (const x of [55, 75, 95]) add('village-shop', x, -25, 0);
    // Houses + cottages in the quadrants.
    add('village-house', 70, 58, 0.4);
    add('village-house', -84, 66, -0.3);
    add('village-house', 88, -58, 2.8);
    add('village-house', -72, -78, 1.2);
    add('red-cottage', 118, 46, 0.2);
    add('red-cottage', -118, -48, 2.9);
    // Apartment slabs on the far ring (beyond procedural lot range ±200).
    add('apartment-block', 224, -70, Math.PI / 2);
    add('apartment-block', 224, 70, Math.PI / 2);
    add('apartment-block', -224, 0, Math.PI / 2);
    add('apartment-block', 70, 224, 0);
    add('apartment-block', -70, -224, 0);
    // Office towers on the far corners (skyline backdrop).
    add('office-tower', 222, 158, Math.PI / 2);
    add('office-tower', -222, -158, Math.PI / 2);
    add('office-tower', 158, -222, 0);
    // S19 civic/commercial blocks (v2.57) — lots checked pairwise-clear
    // against every existing authored footprint above.
    add('supermarket-shell', 128, 18, 0);
    add('supermarket-shell', -135, -70, Math.PI);
    add('fire-station', -40, 64, Math.PI / 2);
    add('school-building', -120, 80, 0);
    add('school-building', 120, -95, 0);
    add('general-store', 64, 20, 0);
    add('general-store', 150, -20, Math.PI);
    add('roadside-motel', -150, 60, Math.PI / 2);
    add('substation', 150, 150, 0);
    add('gas-tanks', -170, -150, 0);
    add('town-hall', 40, -110, 0);
    // S20 batch 3 (v2.58): civic/logistics/housing blocks, lots audited
    // pairwise-clear against all 34 existing authored footprints.
    add('police-station', 95, 130, 0);
    add('warehouse', -160, -40, 0);
    add('parking-garage', 165, 95, 0);
    add('public-housing-slab', 232, -120, Math.PI / 2);
    add('public-housing-slab', -232, 120, Math.PI / 2);
    add('hospital-building', -60, -170, 0);
    add('corner-shop-block', -95, -25, 0.6);
    // S21 batch 4 (v2.59): heritage station + tall infill blocks.
    add('railway-station', 60, -150, 0);
    add('pencil-building', 185, 20, 0);
    add('mixed-tenant-block', -185, 30, 0.4);
    add('mixed-tenant-block', 30, 185, -0.3);
    add('korean-villa-block', -120, -185, 0.2);
    // S22 batch 5 (v2.60): gatehouse/industrial/pool/canopy + ring towers.
    add('gatehouse', 150, -60, 0.8);
    add('factory-hall', -195, -95, Math.PI / 2);
    add('indoor-pool-hall', 60, 170, 0);
    add('truck-stop-canopy', 170, -140, Math.PI / 2);
    add('skyscraper-kit', 235, -160, 0);
    add('skyscraper-kit', -235, 180, 0);
    // S28 batch 6 (v2.66): construction cranes + karaoke tower + scaffold
    // bays clustered at the east crane site (lots pairwise-audited).
    add('tower-crane', 205, 120, 0.3);
    add('tower-crane', -205, -35, 0.8);
    add('karaoke-building', 170, 40, 0);
    add('scaffolding-ground-bay', 190, 104, 0.4);
    add('scaffolding-ground-bay', 220, 136, -0.3);
    add('scaffolding-ground-bay', 192, 138, 1.2);
    // S34 batch 7 (v2.72): construction frame shell + harbour office.
    add('concrete-frame-build', -150, 120, 0.2);
    add('harbour-office', 200, -190, 0);
    // S60 batch 8 (v2.98): landmark infill — church, round tower, a
    // Ferris wheel (Flyer analogue) NW, wind turbine far SW corner.
    // Lots pairwise min-clear audited (see smoke_v298).
    add('village-church', -140, -120, 0.5);
    add('round-tower', 205, -60, 0);
    add('ferris-wheel', -190, 205, 0.3);
    add('wind-turbine', -240, -200, Math.PI / 2);
    // S62 batch 9 (v3.00): swing ride beside the Ferris wheel (amusement
    // cluster NW) + ticket hall NE. Both cranes also gain slew animation
    // via LANDMARK_SPINNERS (no new lots needed for those).
    add('swing-ride', -150, 215, 0.4);
    add('ticket-hall', 190, 175, 0);
    // S63 batch 10 (v3.01): carousel completes the NW amusement cluster
    // (ferris + swing + carousel), tavern infill SE, twin power pylons
    // along the south grass corridor (yawed so the 65 m span runs E-W).
    add('carousel', -205, 155, 0.3);
    add('medieval-tavern', 85, -190, 0.3);
    add('power-pylon', -160, -230, Math.PI / 2);
    add('power-pylon', -40, -240, Math.PI / 2);
    // S64 batch 11 (v3.02): drop tower completes the NW amusement cluster
    // (ferris + swing + carousel + drop tower), windmill on the east
    // grassland. Both animated via LANDMARK_SPINNERS.
    add('drop-tower', -225, 215, 0);
    add('windmill', 215, -140, -0.4);
    // S65 batch 12 (v3.03): lighthouse on the south coast edge (rotating
    // lens), airport control tower east, bumper-cars pavilion completes
    // the NW amusement cluster (cars parked static — orbit headings are
    // not verifiable headless, so no fake driving motion).
    add('lighthouse', 115, -238, 0.2);
    add('control-tower', 238, 0, Math.PI / 2);
    add('bumper-cars', -175, 175, 0.5);
    // S66 batch 13 (v3.04): concert stage w/ sweeping moving heads beside
    // the amusement cluster, refinery unit NE (flickering flare),
    // grain silos SW grassland, Korean apartment tower far north.
    add('concert-stage', -120, 180, 3.0);
    add('refinery-unit', 210, 215, 0.3);
    add('grain-silos', -215, -120, 0);
    add('korean-apartment-tower', -40, 238, 0);
    // S67 batch 14 (v3.05): rotating railway turntable beside the station,
    // castle keep NE, abandoned warehouse NW, workshop building E.
    add('turntable', 95, -165, 0.2);
    add('castle-keep', 180, 235, 0.4);
    add('abandoned-warehouse', -120, 140, 0.2);
    add('workshop-building', 140, 120, -0.3);
    // S68 batch 15 (v3.06): ruined colonnade park piece SW, frontier
    // saloon (swinging batwings) north, ruined apartment shell far west.
    add('ruined-colonnade', -205, -60, 0.7);
    add('frontier-saloon', -85, 215, 0.2);
    add('ruined-apartment-shell', -235, -40, 0.9);
    // S76 batch 16 (v3.14): harbour quay-wall segments along the south
    // edge (port frontage) + an MRT tunnel portal on the west edge.
    add('quay-wall-straight', -190, -240, 0);
    add('quay-wall-straight', -120, -242, 0);
    add('quay-wall-straight', 30, -242, 0);
    add('quay-wall-straight', 85, -243, 0);
    add('metro-tunnel-kit', -238, -110, Math.PI / 2);
    // S77 batch 17 (v3.15): harbour crane on the SE waterfront (upperworks
    // slew via the slew axis) + jungle stepped temple NE grassland.
    add('harbour-crane', 120, -200, 0);
    add('jungle-stepped-temple', 120, 232, 0);
    // S80 batch 18 (v3.18): Voxel City Districts core infill (3DAssets
    // CC0) on gap-audited lots >=44 m from every existing authored
    // placement and clear of the |x|,|z|<16 road corridors.
    add('department-store', -38, 146, 0.2);
    add('office-setback', 30, 110, -0.3);
    add('corner-tenement', -30, -118, 0.5);
    add('garden-apartment', 110, 182, 0.1);
    // S81 batch 19 (v3.19): five more Voxel City Districts buildings on
    // gap-audited lots (>=44 m from all existing authored placements).
    add('cinema-marquee', -90, -126, 0.4);
    add('voxel-town-hall', 30, -190, 0);
    add('hotel-canopy', -190, 90, Math.PI / 2);
    add('supermarket', -78, 114, -0.2);
    add('balcony-walkup', -30, -62, 0.3);
    // S83 batch 20 (v3.21): five more Voxel City Districts buildings on
    // re-gapped lots (>=36 m from all existing authored placements,
    // road corridors avoided; largest footprints on the largest gaps).
    add('loading-warehouse', -76, 170, 0.15);
    add('voxel-primary-school', -190, -190, 0.4);
    add('sawtooth-lofts', 179, -97, -0.3);
    add('terraced-penthouse', 110, 89, 0.2);
    add('corner-cafe', -31, 188, 0.6);
    // S85 batch 21 (v3.23): five more Voxel City Districts buildings on
    // re-gapped lots (>=36 m from all 107 existing authored placements).
    add('branch-library', 128, -139, 0.3);
    add('rail-station', 83, -115, -0.2);
    add('voxel-fire-station', 158, -181, 0.5);
    add('arcade-market', -31, 104, 0.1);
    add('clinic-cross', 71, 98, -0.4);
    // S88 batch 22 (v3.26): five more Voxel City Districts buildings on
    // re-gapped lots (>=30 m from all 112 existing authored placements;
    // largest footprints on the largest gaps).
    add('museum-portico', 32, 68, 0.25);
    add('bus-depot', 53, -73, -0.35);
    add('restaurant-terrace', 152, 188, 0.5);
    add('community-hall', -127, 32, 0.15);
    add('waterworks', 32, 146, -0.5);
    // S92 batch 23 (v3.30): five more Voxel City Districts buildings on
    // re-gapped lots (>=24 m criterion; executed minima 35-36 m).
    add('petrol-canopy', -106, -91, 0.3);
    add('workshop-shed', -118, -148, -0.2);
    add('split-level-home', 185, -31, 0.45);
    add('glass-atrium', -31, -190, 0.1);
    add('porch-bungalow', -187, 125, -0.35);
    // S93 batch 24 (v3.31): last four standalone Voxel City buildings
    // (remaining manifest entries are flat road/sidewalk tiles) on
    // re-gapped lots >=24 m from all 122 prior placements.
    add('voxel-police-station', -154, -190, 0.3);
    add('duplex-stoop', -169, -73, -0.25);
    add('garage-house', 146, 65, 0.45);
    add('courtyard-rowhouse', 149, -112, -0.15);
    // S94 batch 25 (v3.32): tevy leftovers on physically-audited lots —
    // landing pad (30m footprint, only one spot on the map clears it),
    // conveyor transfer tower, radio mast camp.
    add('landing-pad', -61, -109, 0.2);
    add('conveyor-transfer-tower', 116, -49, -0.3);
    add('radio-mast-camp', 89, 35, 0.45);
    // S96 batch 26 (v3.34): rural tevy structures on physically-audited
    // lots — hay barn + turning watermill + jungle ruin kit.
    add('hay-barn', 53, 125, 0.35);
    add('watermill', 98, 65, -0.2);
    add('jungle-temple-ruin-kit', -94, -61, 0.7);
    // S112 batch 27 (v3.50): primary crusher on the west grass edge — the
    // only remaining tevy structure with a physical fit (coaster kit,
    // aircraft hangar and cooling tower have none; rejected).
    add('primary-crusher', 214, -32, 0.25);
    // S121 batch 28 (v3.59): tevy icon structures on physically-audited
    // lots — sandstone arch on the west-grass approach to the west park
    // corner, temple gate on the south-corner path axis (walk-through),
    // billboard tower east of the Geylang pad, rain-tree-scale plane
    // tree in the south grass.
    add('red-sandstone-arch', -196, 60, 0.35);
    add('overgrown-temple-gate', 0, -186, 0);
    add('billboard-tower', 198, 52, -Math.PI / 2);
    add('plane-tree', 26, -158, 0.5);
    // S122 batch 29 (v3.60): glass-tower stack base lot (SE gap; floors
    // stacked by placeGlassTower) + military guard tower (NW gap, north
    // camp setting; the (32,216) gap sat 9m from the north campfire and
    // was rejected). Covered bridge rejected: no watercourse to span.
    add('glass-tower-lobby-floor', 218, -218, 0.2);
    add('military-guard-tower', -58, 196, -0.3);
    // S124 batch 30 (v3.62): two more rain trees (plane-tree) — avenue
    // verge west of the NS avenue + NW park edge (fits audited).
    add('plane-tree', -24, -32, 0.3);
    add('plane-tree', -116, 220, -0.5);
    // S127 batch 31 (v3.65): stone chapel on the south grass (CHIJ/
    // Cathedral-grade stone chapel silhouette; tevy index has no
    // mosque/pagoda standalone — searched, documented in ledger).
    // First-choice north lot (26,218) collided with the north campfire/
    // plaza assemblies — relocated pre-release (twelfth audit catch).
    add('stone-chapel', 44, -216, 0.4);
    return list;
}

// ---------------------------------------------------------------------------
// S16 interior dressing (v2.54): every shop interior (generic 24x24 room at
// far offsets) gets the same authored furniture set, instanced globally:
// runner rug from the door, sofa lounge on the west wall, bench + vending
// machine on the east wall, bookshelf back-west, bin by the door.
// ---------------------------------------------------------------------------
export function buildInteriorDressingPlacements(centers) {
    const placements = {
        'crimson-runner-rug': [], 'sofa': [], 'coffee-table': [], 'armchair': [],
        'floor-lamp': [], 'oak-plank-bench': [], 'drink-vending-machine-white': [],
        'bookshelf': [], 'street-recycling-bin': [],
    };
    for (const c of centers || []) {
        const x = c.x ?? c[0] ?? 0;
        const z = c.z ?? c[1] ?? 0;
        placements['crimson-runner-rug'].push({ x, y: 0.015, z: z + 5.2, ry: 0 });
        placements['sofa'].push({ x: x - 10.8, y: 0, z: z + 1, ry: Math.PI / 2 });
        placements['coffee-table'].push({ x: x - 9.2, y: 0, z: z + 1, ry: Math.PI / 2 });
        placements['armchair'].push({ x: x - 9.2, y: 0, z: z - 1.8, ry: Math.PI / 2 });
        placements['armchair'].push({ x: x - 9.2, y: 0, z: z + 3.8, ry: Math.PI / 2 });
        placements['floor-lamp'].push({ x: x - 10.9, y: 0, z: z + 4.4, ry: 0 });
        placements['oak-plank-bench'].push({ x: x + 10.6, y: 0, z: z + 4, ry: -Math.PI / 2 });
        placements['drink-vending-machine-white'].push({ x: x + 11.3, y: 0, z: z + 7.6, ry: -Math.PI / 2 });
        placements['bookshelf'].push({ x: x - 11.5, y: 0, z: z - 10.6, ry: Math.PI / 2 });
        placements['street-recycling-bin'].push({ x: x + 11.2, y: 0, z: z + 10.6, ry: 0.4 });
    }
    return placements;
}

// Interior dressing visibility registry (v4.10): instanced meshes covering
// all 224 rooms submit every frame if left visible (frustumCulled=false);
// GTAExpansionSystem toggles them with shop occupancy.
const _interiorDressingMeshes = [];
export function _registerInteriorDressingMesh(im) { if (im) _interiorDressingMeshes.push(im); }
export function setInteriorDressingVisible(v) {
    for (const im of _interiorDressingMeshes) im.visible = !!v;
    return _interiorDressingMeshes.length;
}
export function interiorDressingCount() { return _interiorDressingMeshes.length; }

export async function placeInteriorDressing(renderer, scene, centers) {
    if (!renderer || !scene || !centers?.length) return 0;
    try {
        const placements = buildInteriorDressingPlacements(centers); // v4.10 interior-only (see registry above)
        let total = 0;
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const Y = new THREE.Vector3(0, 1, 0);
        const v = new THREE.Vector3();
        const sc = new THREE.Vector3(1, 1, 1);
        for (const [slug, list] of Object.entries(placements)) {
            if (!list.length) continue;
            const gltf = await loadModel(renderer, slug, 2);
            const src = gltf.scene;
            if (!src) continue;
            src.updateMatrixWorld(true);
            const parts = [];
            src.traverse((o) => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, base: o.matrixWorld.clone() }); });
            for (const part of parts) {
                const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
                im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // v4.137: matrices rewritten per step
                im.castShadow = true;
                im.receiveShadow = true;
                im.frustumCulled = false;
                list.forEach((t, i) => {
                    q.setFromAxisAngle(Y, t.ry || 0);
                    v.set(t.x, t.y || 0, t.z);
                    m.compose(v, q, sc).multiply(part.base);
                    im.setMatrixAt(i, m);
                });
                im.instanceMatrix.needsUpdate = true;
                im.visible = false; // v4.10: shown only while inside a shop
                _registerInteriorDressingMesh(im);
                scene.add(im);
            }
            total += list.length;
            try { renderer.compileAsync?.(gltf.scene); } catch (e) { /* ignore */ }
        }
        return total;
    } catch (e) {
        return 0;
    }
}

// ---------------------------------------------------------------------------
// S24 street lights (v2.62): tevy dual-arm highway lamps instanced at the
// exact spots World.createStreetLights already uses (44 lamps, poles at
// |12| from centre lines). GLB is 12.27 m tall with arms along local X;
// scale 0.489 puts heads at ~5.8 m / ±1.3 m reach, matching the existing
// procedural glow heads (y=6, 1.4 m overhang) — heads/glow stay, procedural
// poles hide once the GLB set lands. Arm axis across the carriageway:
// EW-road lamps (z=±12) rotate 90°, NS-road lamps (x=±12) stay 0°.
// ---------------------------------------------------------------------------
export function buildStreetLightPlacements() {
    const list = [];
    for (let x = -140; x <= 140; x += 28) {
        list.push({ x, z: 12, ry: Math.PI / 2, s: 0.489 });
        list.push({ x, z: -12, ry: Math.PI / 2, s: 0.489 });
    }
    for (let z = -140; z <= 140; z += 28) {
        list.push({ x: 12, z, ry: 0, s: 0.489 });
        list.push({ x: -12, z, ry: 0, s: 0.489 });
    }
    return list;
}

export async function placeStreetLightsGLB(renderer, scene) {
    if (!renderer || !scene) return 0;
    try {
        const gltf = await loadModel(renderer, 'highway-street-light', 2);
        const src = gltf.scene;
        if (!src) return 0;
        src.updateMatrixWorld(true);
        const parts = [];
        src.traverse((o) => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, base: o.matrixWorld.clone() }); });
        const list = buildStreetLightPlacements();
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const Y = new THREE.Vector3(0, 1, 0);
        const v = new THREE.Vector3();
        const sc = new THREE.Vector3();
        for (const part of parts) {
            const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
                im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // v4.137: matrices rewritten per step
            im.castShadow = false; // v4.12: lamp poles are hairline casters (optimizer skips instanced)
            im.receiveShadow = true;
            im.frustumCulled = false;
            list.forEach((t, i) => {
                q.setFromAxisAngle(Y, t.ry || 0);
                v.set(t.x, 0, t.z);
                sc.setScalar(t.s || 1);
                m.compose(v, q, sc).multiply(part.base);
                im.setMatrixAt(i, m);
            });
            im.instanceMatrix.needsUpdate = true;
            scene.add(im);
        }
        try { renderer.compileAsync?.(gltf.scene); } catch (e) { /* ignore */ }
        return list.length;
    } catch (e) {
        return 0;
    }
}

// Single authored-prop placement (v2.64): clone a tevy LOD2 prop at an
// absolute transform (interior furniture swaps). Returns false on any
// failure so callers keep their procedural fallback geometry.
export async function placePropAt(renderer, scene, slug, x, y, z, ry = 0, s = 1) {
    if (!renderer || !scene || !slug) return false;
    try {
        const gltf = await loadModel(renderer, slug, 2);
        const clone = gltf.scene.clone(true);
        clone.traverse((o) => {
            if (o.isMesh) {
                // v4.07: props don't cast (mobile conversion — shadow pass
                // only renders building-scale casters; authored buildings
                // set castShadow in their own path). Receive kept.
                o.castShadow = false;
                o.receiveShadow = true;
                o.matrixAutoUpdate = false;
                o.updateMatrix();
            }
        });
        clone.position.set(x, y || 0, z);
        clone.rotation.y = ry;
        if (s !== 1) clone.scale.setScalar(s);
        // v4.239: merge scene-level static props by material (census: authored
        // props are thousands of small meshes). Interior placements (room
        // groups) and animated props keep their clones.
        if (scene.isScene) {
            let propSpinner = null;
            try { propSpinner = findSpinnerNodes(clone, slug); } catch (e) { /* static */ }
            if (!propSpinner) { try { mergeCloneByMaterial(clone, false); } catch (e) { /* keep originals */ } }
        }
        scene.add(clone);
        // v4.03: scene-level props join the distance-cull list (interior
        // placements pass a room GROUP as `scene` — isScene excludes them).
        if (scene.isScene) _registerPropForCull(clone, x, z);
        // Animated props (bus-wash brushes) join the landmark registry.
        try {
            const spinnerSet = findSpinnerNodes(clone, slug);
            if (spinnerSet) _landmarkSpinnerSets.push(spinnerSet);
        } catch (e) { /* static prop is fine */ }
        return clone; // v4.01: callers may register for culling (was: true)
    } catch (e) {
        return false;
    }
}

// Campfire park spots (v3.27, S89): tevy campfire-ring props on grass-ring
// park spots (min 35 m from every authored building lot). Shared with the
// proximity crackle drive in GTAExpansionSystem.
export const CAMPFIRE_SPOTS = [
    { x: 30, z: 225 },
    { x: -225, z: 35 },
    { x: 225, z: 35 },
    { x: 0, z: -225 },
];

// Pixel shophouse row (v3.39, S101): five 4 m facade bays front + back
// with pitched roofs, assembled on a physically-audited core lot —
// Singapore's signature terraced shophouse frontage from 3DAssets
// Pixel Modern City Street bays (CC0).
export const SHOPHOUSE_ROW = { x: -67, z: 140, ry: 0.15 };
export const SHOPHOUSE_ROW2 = { x: -55, z: -55, ry: -0.35 };
const SHOPHOUSE_FRONT = ['pixel-bay-cafe', 'pixel-bay-bookshop', 'pixel-bay-laundrette', 'pixel-bay-awning', 'pixel-bay-apartment'];
const SHOPHOUSE_FRONT2 = ['pixel-bay-corner', 'pixel-bay-cafe', 'pixel-bay-awning', 'pixel-bay-apartment', 'pixel-bay-bookshop'];

async function placeShophouseRowAt(renderer, scene, row, fronts, roofSlug) {
    const { x, z, ry } = row;
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const at = (dx, dz) => [x + dx * cos + dz * sin, z - dx * sin + dz * cos];
    let n = 0;
    for (let i = 0; i < fronts.length; i++) {
        const dx = (i - 2) * 4;
        const [fx, fz] = at(dx, 2.2);
        const [bx, bz] = at(dx, -2.2);
        try { if (await placePropAt(renderer, scene, fronts[i], fx, 0, fz, ry)) n++; } catch (e) { /* ignore */ }
        try { if (await placePropAt(renderer, scene, roofSlug, fx, 3.2, fz, ry)) n++; } catch (e) { /* ignore */ }
        try { if (await placePropAt(renderer, scene, fronts[fronts.length - 1 - i], bx, 0, bz, ry + Math.PI)) n++; } catch (e) { /* ignore */ }
        try { if (await placePropAt(renderer, scene, roofSlug, bx, 3.2, bz, ry + Math.PI)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

export async function placeShophouseRow(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    // S101 row 1 (v3.39): pitched roofs. S102 row 2 (v3.40): corner-led
    // frontage with flat parapet roofs on its own audited lot.
    n += await placeShophouseRowAt(renderer, scene, SHOPHOUSE_ROW, SHOPHOUSE_FRONT, 'pixel-pitched-roof');
    n += await placeShophouseRowAt(renderer, scene, SHOPHOUSE_ROW2, SHOPHOUSE_FRONT2, 'pixel-flat-roof');
    return n;
}

// District dressing (v3.42, S104): hawker carts + stools at the
// Chinatown gateway and neon blade signs along the Geylang strip —
// Singapore street-life detail from tevy CC0 props.
export const HAWKER_SPOTS = [
    { slug: 'street-food-stall-cart', x: -112, z: 50, y: 0, ry: 0.4 },
    { slug: 'street-food-stall-cart', x: -104, z: 60, y: 0, ry: -0.3 },
    { slug: 'street-food-stall-cart', x: -114, z: 64, y: 0, ry: 0.9 },
    { slug: 'a-frame-chalkboard-sign', x: -108, z: 46, y: 0, ry: 0.2 },
    { slug: 'food-stall-stool', x: -110, z: 52, y: 0, ry: 0 },
    { slug: 'food-stall-stool', x: -109, z: 56, y: 0, ry: 0.7 },
    { slug: 'food-stall-stool', x: -106, z: 60, y: 0, ry: 1.4 },
    { slug: 'food-stall-stool', x: -103, z: 64, y: 0, ry: 2.1 },
    { slug: 'food-stall-stool', x: -116, z: 62, y: 0, ry: 2.8 },
    { slug: 'food-stall-stool', x: -107, z: 66, y: 0, ry: 3.5 },
];
export const GEYLANG_NEON_SPOTS = [
    { slug: 'blade-sign-large', x: 138, z: 34, y: 0, ry: Math.PI / 2 },
    { slug: 'blade-sign-small', x: 150, z: 47, y: 0.6, ry: -Math.PI / 2 },
    { slug: 'blade-sign-large', x: 158, z: 30, y: 0, ry: Math.PI / 2 },
    { slug: 'blade-sign-small', x: 180, z: 50, y: 0.6, ry: -Math.PI / 2 },
];

export async function placeDistrictDressing(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of [...HAWKER_SPOTS, ...GEYLANG_NEON_SPOTS]) {
        try { if (await placePropAt(renderer, scene, s.slug, s.x, s.y || 0, s.z, s.ry || 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// Pixel park plaza (v3.43, S105): 3x3 paving tiles + central fountain +
// corner tree pits assembled on the north grass park lot (3DAssets
// Pixel Modern City Street tiles, CC0), beside the north campfire.
export const PLAZA_SPOT = { x: 3, z: 222 };

export async function placePlaza(renderer, scene) {
    if (!renderer || !scene) return 0;
    const { x, z } = PLAZA_SPOT;
    let n = 0;
    for (const dx of [-4, 0, 4]) {
        for (const dz of [-4, 0, 4]) {
            try { if (await placePropAt(renderer, scene, 'pixel-plaza-tile', x + dx, 0.02, z + dz, 0)) n++; } catch (e) { /* ignore */ }
        }
    }
    try { if (await placePropAt(renderer, scene, 'pixel-fountain', x, 0.26, z, 0)) n++; } catch (e) { /* ignore */ }
    for (const [dx, dz] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
        try { if (await placePropAt(renderer, scene, 'pixel-tree-pit', x + dx, 0, z + dz, 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// Park path (v3.44, S106): pixel park-path tiles run south from the
// plaza (S105) toward the urban slab edge, lawn tiles flanking.
export const PARK_PATH = { x: 3, zTiles: [214, 210, 206, 202, 198] };

export async function placeParkPath(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const z of PARK_PATH.zTiles) {
        try { if (await placePropAt(renderer, scene, 'pixel-park-path', PARK_PATH.x, 0.02, z, 0)) n++; } catch (e) { /* ignore */ }
    }
    for (const [dx, z] of [[-4, 206], [4, 206], [-4, 214], [4, 214]]) {
        try { if (await placePropAt(renderer, scene, 'pixel-lawn-tile', PARK_PATH.x + dx, 0.02, z, 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// West park corner (v3.45, S107): 2x2 plaza tiles + corner tree pits on
// the west grass ring beside the west campfire spot (reuses S105 tiles).
export const PARK_CORNER_SPOT = { x: -225, z: 52 };
// East twin (v3.46, S108): mirror corner beside the east campfire spot.
export const PARK_CORNER_EAST = { x: 238, z: 36 };
// South corner (v3.47, S109): third corner beside the south campfire.
export const PARK_CORNER_SOUTH = { x: 0, z: -208 };

async function placeParkCornerAt(renderer, scene, spot) {
    const { x, z } = spot;
    let n = 0;
    for (const dx of [-2, 2]) {
        for (const dz of [-2, 2]) {
            try { if (await placePropAt(renderer, scene, 'pixel-plaza-tile', x + dx, 0.02, z + dz, 0)) n++; } catch (e) { /* ignore */ }
        }
    }
    for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) {
        try { if (await placePropAt(renderer, scene, 'pixel-tree-pit', x + dx, 0, z + dz, 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

export async function placeParkCorner(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    n += await placeParkCornerAt(renderer, scene, PARK_CORNER_SPOT);
    n += await placeParkCornerAt(renderer, scene, PARK_CORNER_EAST);
    n += await placeParkCornerAt(renderer, scene, PARK_CORNER_SOUTH);
    return n;
}

// District gateway plaza pads (v3.48, S110): 2x2 plaza-tile pads beside
// the Chinatown hawker cluster and the Geylang neon strip (reuses S105
// tiles). Centres offset from the gateway signs to stay clear of the
// school/karaoke footprints (audited in smoke).
export const GATEWAY_PLAZA_SPOTS = [
    { x: -106, z: 52 },
    { x: 156, z: 46 },
    // S111 (v3.49): remaining district gateways (Little India, Tiong
    // Bahru, Marina Bay, Orchard), each on a physically-audited pad lot.
    { x: -154, z: -96 },
    { x: -98, z: -146 },
    { x: 190, z: -114 },
    { x: 50, z: 86 },
    // v3.64 (S126): Kampong Glam gateway pad (7th district, audited lot).
    { x: 48, z: -48 },
    // v3.67 (S129): pads for the four zones-only districts (audited lots,
    // mutually >=26m from existing pads; signs relocated >=8m off-centre).
    { x: 165, z: 20 },   // Katong (v349 centre-circle >=5m audit formula)
    { x: -112, z: 22 },  // Holland Village
    { x: 73, z: -70 },   // Bugis
    { x: 214, z: 43 },   // Joo Chiat
    // v3.94 (S156): heartland pads (Toa Payoh/Queenstown/Ang Mo Kio).
    { x: -98, z: 110 },  // Toa Payoh
    { x: -139, z: -179 }, // Queenstown
    { x: 29, z: 163 },   // Ang Mo Kio
];

export async function placeGatewayPlazas(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of GATEWAY_PLAZA_SPOTS) {
        for (const dx of [-2, 2]) {
            for (const dz of [-2, 2]) {
                try { if (await placePropAt(renderer, scene, 'pixel-plaza-tile', s.x + dx, 0.02, s.z + dz, 0)) n++; } catch (e) { /* ignore */ }
            }
        }
        // S112 (v3.50): a bench at each gateway pad's NE corner.
        try { if (await placePropAt(renderer, scene, 'oak-plank-bench', s.x + 5, 0, s.z + 5, -0.6)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// Park link paths (v3.51, S113): plaza-tile paths connecting each park
// corner pad to its campfire (W: 3 tiles south, E: 2 tiles west,
// S: 3 tiles south) — the grass-ring park circuit is now walkable
// end-to-end (reuses S105 tiles, no new downloads).
export const PARK_LINK_TILES = [
    { x: -225, z: 46 }, { x: -225, z: 42 }, { x: -225, z: 38 },
    { x: 232, z: 35 }, { x: 228, z: 35 },
    { x: 0, z: -214 }, { x: 0, z: -218 }, { x: 0, z: -222 },
];

// Plaza->north-campfire link (v3.52, S114): east-west tile run at z=225
// butting the plaza east edge (x=9) to 0.5 m from the campfire ring.
export const PARK_LINK_EAST_TILES = [
    { x: 11, z: 225 }, { x: 15, z: 225 }, { x: 19, z: 225 }, { x: 23, z: 225 }, { x: 27, z: 225 },
];

export async function placeParkLinks(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const t of PARK_LINK_TILES) {
        try { if (await placePropAt(renderer, scene, 'pixel-plaza-tile', t.x, 0.02, t.z, 0)) n++; } catch (e) { /* ignore */ }
    }
    for (const t of PARK_LINK_EAST_TILES) {
        try { if (await placePropAt(renderer, scene, 'pixel-plaza-tile', t.x, 0.02, t.z, 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// Plaza playground (v3.53, S115): slide/swing/sandpit west of the plaza
// + park benches/lamps around it (Pixel Modern City Street, CC0).
export const PLAYGROUND_SPOTS = [
    { slug: 'pixel-playground-slide', x: -8, z: 222, y: 0, ry: Math.PI / 2, half: 2.63 },
    { slug: 'pixel-swing-set', x: -14, z: 222, y: 0, ry: 0, half: 2.06 },
    { slug: 'pixel-sandpit', x: -11, z: 216, y: 0, ry: 0.4, half: 2.12 },
    { slug: 'pixel-park-bench', x: 0, z: 231, y: 0, ry: Math.PI, half: 1.0 },
    { slug: 'pixel-park-bench', x: 6, z: 231, y: 0, ry: Math.PI, half: 1.0 },
    { slug: 'pixel-park-lamp', x: -5, z: 215, y: 0, ry: 0, half: 0.42 },
    { slug: 'pixel-park-lamp', x: 11, z: 229, y: 0, ry: 0, half: 0.42 },
];

export async function placePlayground(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of PLAYGROUND_SPOTS) {
        try { if (await placePropAt(renderer, scene, s.slug, s.x, s.y || 0, s.z, s.ry || 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// Gateway street furniture (v3.54, S116): one Pixel furniture piece per
// district gateway pad (bus shelter / phone kiosk / post box / hydrant),
// placed at the pad's outer corners clear of the pad furniture.
export const GATEWAY_FURNITURE = [
    { slug: 'pixel-phone-kiosk', x: -111, z: 57, ry: 0.3 },
    { slug: 'pixel-fire-hydrant', x: 151, z: 51, ry: 0 },
    // v3.55: three pieces moved off pad-bench spots they shared (S117 fix).
    { slug: 'pixel-post-box', x: -159, z: -91, ry: -0.4 },
    { slug: 'pixel-bus-stop-shelter', x: -103, z: -141, ry: 0.2 },
    { slug: 'pixel-phone-kiosk', x: 185, z: -109, ry: -0.7 },
    { slug: 'pixel-bus-stop-shelter', x: 45, z: 91, ry: 0.9 },
    { slug: 'pixel-post-box', x: 43, z: -43, ry: 0.5 }, // Kampong Glam (v3.64)
    { slug: 'pixel-bus-stop-shelter', x: 160, z: 25, ry: 0.3 }, // Katong (v3.67)
    { slug: 'pixel-post-box', x: -117, z: 27, ry: -0.6 }, // Holland Village
    { slug: 'pixel-phone-kiosk', x: 68, z: -65, ry: 0.4 }, // Bugis
    { slug: 'pixel-fire-hydrant', x: 209, z: 48, ry: 0 }, // Joo Chiat
    { slug: 'pixel-bus-stop-shelter', x: -103, z: 115, ry: 0.6 }, // Toa Payoh (v3.94)
    { slug: 'pixel-post-box', x: -144, z: -174, ry: -0.4 }, // Queenstown
    { slug: 'pixel-phone-kiosk', x: 24, z: 168, ry: 0.2 }, // Ang Mo Kio
];
// Second furniture piece per pad (v3.55, S117): opposite corners.
export const GATEWAY_FURNITURE_2 = [
    { slug: 'pixel-bike-rack', x: -111, z: 47, ry: 0.5 },
    { slug: 'pixel-newspaper-stand', x: 161, z: 41, ry: -0.3 },
    { slug: 'pixel-bollard', x: -159, z: -101, ry: 0 },
    { slug: 'pixel-planter-box', x: -103, z: -151, ry: 0.8 },
    { slug: 'pixel-planter-box', x: 195, z: -119, ry: 0.1 },
    { slug: 'pixel-newspaper-stand', x: 55, z: 81, ry: -0.9 },
    { slug: 'pixel-planter-box', x: 53, z: -53, ry: -0.2 }, // Kampong Glam (v3.64)
    { slug: 'pixel-planter-box', x: 170, z: 15, ry: 0.7 }, // Katong (v3.67)
    { slug: 'pixel-bike-rack', x: -107, z: 17, ry: 0.1 }, // Holland Village
    { slug: 'pixel-newspaper-stand', x: 78, z: -75, ry: -0.5 }, // Bugis
    { slug: 'pixel-planter-box', x: 219, z: 38, ry: 0.3 }, // Joo Chiat
    { slug: 'pixel-newspaper-stand', x: -93, z: 105, ry: -0.7 }, // Toa Payoh (v3.94)
    { slug: 'pixel-planter-box', x: -134, z: -184, ry: 0.5 }, // Queenstown
    { slug: 'pixel-bike-rack', x: 34, z: 158, ry: 0.9 }, // Ang Mo Kio
];

export async function placeGatewayFurniture(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of GATEWAY_FURNITURE) {
        try { if (await placePropAt(renderer, scene, s.slug, s.x, 0, s.z, s.ry || 0)) n++; } catch (e) { /* ignore */ }
    }
    for (const s of GATEWAY_FURNITURE_2) {
        try { if (await placePropAt(renderer, scene, s.slug, s.x, 0, s.z, s.ry || 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// Garden-city greenery around the north plaza (v3.56, S118): street
// trees in grates, staked saplings, flower beds flanking the park path,
// hedge blocks behind the playground, litter bins at bench/playground
// (Pixel Modern City Street, CC0; KIN 29049/29050/29059/29058/29037).
export const GREENERY_SPOTS = [
    { slug: 'pixel-street-tree-grate', x: -20, z: 222, ry: 0.2, half: 1.84 },
    { slug: 'pixel-street-tree-grate', x: -20, z: 216, ry: -0.4, half: 1.84 },
    { slug: 'pixel-street-tree-grate', x: 16, z: 218, ry: 0.7, half: 1.84 },
    { slug: 'pixel-street-tree-grate', x: 17, z: 233, ry: 0.1, half: 1.84 },
    { slug: 'pixel-sapling', x: -17, z: 228, ry: 0.5, half: 0.67 },
    { slug: 'pixel-sapling', x: 18, z: 221, ry: -0.8, half: 0.67 },
    { slug: 'pixel-flower-bed', x: -2, z: 199, ry: 0, half: 1.44 },
    { slug: 'pixel-flower-bed', x: 8, z: 199, ry: 0.3, half: 1.44 },
    { slug: 'pixel-hedge-block', x: -14, z: 210, ry: 0, half: 1.11 },
    { slug: 'pixel-hedge-block', x: -8, z: 210, ry: 0, half: 1.11 },
    { slug: 'pixel-litter-bin', x: 3, z: 229.5, ry: 0, half: 0.41 },
    { slug: 'pixel-litter-bin', x: -11, z: 219, ry: 0.4, half: 0.41 },
];

export async function placeGreenery(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of GREENERY_SPOTS) {
        try { if (await placePropAt(renderer, scene, s.slug, s.x, 0, s.z, s.ry || 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// Street dressing wave 3 (v3.57, S119): cafe tables west of the hawker
// cluster, A-boards on the Geylang shopfront pavement, recycling-bin
// trios (blue/yellow/green SG standard) at plaza + hawker corner,
// parking meters on the south kerb, road-sign posts at Chinatown/
// Geylang pads, dog-waste bin by the park path (Pixel, CC0).
export const STREET_DRESSING2_SPOTS = [
    { slug: 'pixel-cafe-table', x: -121, z: 46, ry: 0.4, half: 1.70 },
    { slug: 'pixel-cafe-table', x: -121, z: 53, ry: -0.6, half: 1.70 },
    { slug: 'pixel-a-board-sign', x: 144, z: 40, ry: 0.3, half: 0.50 },
    { slug: 'pixel-a-board-sign', x: 160, z: 34, ry: -0.5, half: 0.50 },
    { slug: 'pixel-a-board-sign', x: 186, z: 44, ry: 0.8, half: 0.50 },
    { slug: 'pixel-recycling-trio', x: 3, z: 232.5, ry: 0, half: 1.09 },
    { slug: 'pixel-recycling-trio', x: -117, z: 47, ry: -0.3, half: 1.09 },
    // North kerb (v3.57 fix): south-kerb spots collided with the loop-
    // generated village-shop lots at (55..95,-25) — caught by smoke.
    { slug: 'pixel-parking-meter', x: 75, z: 18.5, ry: 0, half: 0.25 },
    { slug: 'pixel-parking-meter', x: 80, z: 18.5, ry: 0, half: 0.25 },
    { slug: 'pixel-parking-meter', x: 85, z: 18.5, ry: 0, half: 0.25 },
    { slug: 'pixel-road-sign-post', x: -100, z: 46, ry: 0.6, half: 0.52 },
    { slug: 'pixel-road-sign-post', x: 148, z: 52, ry: -0.4, half: 0.52 },
    { slug: 'pixel-dog-waste-bin', x: 8.5, z: 210, ry: 0.2, half: 0.33 },
];

export async function placeStreetDressing2(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of STREET_DRESSING2_SPOTS) {
        try { if (await placePropAt(renderer, scene, s.slug, s.x, 0, s.z, s.ry || 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// Street life (v3.58, S120): static Pixel people at their natural spots
// (bus passenger under each shelter, street musician by the playground,
// tourist photographing Marina Bay from its pad, dog walker at the park
// path south end, cafe customer seated at the hawker cafe table) plus
// warning sign posts and tall street lamps (Pixel, CC0).
export const STREET_LIFE_SPOTS = [
    { slug: 'pixel-street-musician', x: -16.5, z: 230, ry: 2.6, half: 0.72 },
    { slug: 'pixel-tourist-camera', x: 192, z: -121, ry: Math.PI, half: 0.55 },
    { slug: 'pixel-bus-passenger', x: 47, z: 93.5, ry: -0.9, half: 0.58 },
    { slug: 'pixel-bus-passenger', x: -101.5, z: -139.5, ry: 0.8, half: 0.58 },
    { slug: 'pixel-dog-walker', x: 6.5, z: 196, ry: 0.3, half: 0.92 },
    { slug: 'pixel-cafe-customer', x: -123.4, z: 46, ry: Math.PI / 2, half: 0.52 },
    { slug: 'pixel-warning-sign-post', x: 100, z: 18.5, ry: 0, half: 0.52 },
    { slug: 'pixel-warning-sign-post', x: -40, z: 18.5, ry: 0.4, half: 0.52 },
    { slug: 'pixel-street-lamp', x: -1, z: 210, ry: 0, half: 0.76 },
    { slug: 'pixel-street-lamp', x: 7, z: 210, ry: 0, half: 0.76 },
    { slug: 'pixel-street-lamp', x: -101, z: 63, ry: 0, half: 0.76 },
];

export async function placeStreetLife(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of STREET_LIFE_SPOTS) {
        try { if (await placePropAt(renderer, scene, s.slug, s.x, 0, s.z, s.ry || 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// SG icon dressing (v3.59, S121): East-Coast lifeguard tower at the east
// edge, mangrove at the west (Sungei Buloh) edge, roadside shrines at
// Little India/Geylang street corners, a vertical LED sign tower on the
// Geylang east approach, and a market stall at the hawker cluster south
// entrance (tevy CC0).
export const ICON_SPOTS = [
    { slug: 'lifeguard-tower', x: 244, z: 50, ry: -0.5, half: 3.47 },
    { slug: 'mangrove-tree', x: -238, z: 20, ry: 0.4, half: 6.84 },
    { slug: 'roadside-shrine', x: -162, z: -84, ry: 0.7, half: 0.92 },
    { slug: 'roadside-shrine', x: 172, z: 52, ry: -0.3, half: 0.92 },
    { slug: 'vertical-sign-tower-tall', x: 191, z: 63, ry: 0.2, half: 0.64 },
    { slug: 'market-stall', x: -107, z: 36, ry: 0.15, half: 2.46 },
    // v3.60 (S122): overhead link bridge across the NS avenue at z=-80
    // (SG-style pedestrian bridge; deck passes over corridor props) +
    // palisade watchtowers at the W/S park corners.
    { slug: 'track-footbridge', x: 0, z: -80, ry: 0, half: 17.83 },
    { slug: 'wooden-palisade-watchtower', x: -238, z: 66, ry: 0.4, half: 2.97 },
    { slug: 'wooden-palisade-watchtower', x: 14, z: -208, ry: -0.6, half: 2.97 },
    // v3.61 (S123): second link bridge across the EW street (ry=90deg).
    { slug: 'track-footbridge', x: -128, z: 0, ry: Math.PI / 2, half: 17.83 },
    // v3.62 (S124): pruned garden pines flanking the temple gate.
    { slug: 'pruned-garden-pine', x: 8, z: -178, ry: 0.4, half: 3.25 },
    { slug: 'pruned-garden-pine', x: -8, z: -178, ry: -0.7, half: 3.25 },
    // v3.65 (S127): wayside shrine at Chinatown pad NE + vermilion garden
    // bridge on the south path by the temple gate (Chinese-garden pair).
    { slug: 'wayside-shrine', x: -98, z: 62, ry: -0.5, half: 0.6 },
    { slug: 'vermilion-arched-garden-bridge', x: 10, z: -172, ry: 0.9, half: 1.7 },
];

// Glass tower stack (v3.60, S122): upper floors stacked on the SE lot
// by floor heights from the index. The lobby piece is already placed by
// placeAuthoredBuildings (same lot/ry/y=0) — stacking it again would
// z-fight, so this list starts at the first office floor (y=7.2).
export const GLASS_TOWER_STACK = [
    { slug: 'glass-tower-office-floor', y: 7.2 },
    { slug: 'glass-tower-office-floor', y: 10.8 },
    { slug: 'glass-tower-terrace-floor', y: 14.4 },
    { slug: 'glass-tower-plant-floor', y: 18.0 },
    { slug: 'glass-tower-crown', y: 22.8 },
];
export const GLASS_TOWER_LOT = { x: 218, z: -218 };

export async function placeGlassTower(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of GLASS_TOWER_STACK) {
        try {
            const clone = await placePropAt(renderer, scene, s.slug, GLASS_TOWER_LOT.x, s.y, GLASS_TOWER_LOT.z, 0.2);
            if (clone) {
                clone.traverse(o => { if (o.isMesh) o.castShadow = true; }); // tower pieces cast (v4.07)
                _registerAuthoredForCull(clone, GLASS_TOWER_LOT.x, GLASS_TOWER_LOT.z); n++;
            }
        } catch (e) { /* ignore */ }
    }
    return n;
}

// --- Authored-building distance culling (v4.01, draw-call round 4) ---
// 142 authored GLB clones total ~941 meshes if all drawn; hide lots beyond
// 300m from the player (per-frame toggle from SingaporeGame.animateStep).
export const AUTHORED_CULL_RADIUS = 300;
const _authoredCullList = [];
export function _registerAuthoredForCull(obj, x, z, rMul = 1) { // v4.237 per-entry radius (sector groups)
    if (obj) _authoredCullList.push({ obj, x, z, rMul: rMul || 1 });
}
export const AUTHORED_SECTOR_SIZE = 220;
export function authoredSectorKey(x, z) {
    return `${Math.floor(x / AUTHORED_SECTOR_SIZE)}:${Math.floor(z / AUTHORED_SECTOR_SIZE)}`;
}
// v4.19: SA-mobile Draw Distance scaling — preset lodDistance (slider,
// persisted) scales both cull radii; 200m baseline = shipped v4.01/v4.03 radii.
export function cullScaleForLod(lodDistance) {
    const lod = lodDistance || 200;
    return Math.max(0.35, Math.min(1.5, lod / 200));
}
export function cullAuthoredByDistance(px, pz, radius = AUTHORED_CULL_RADIUS) {
    let vis = 0;
    for (const e of _authoredCullList) {
        const dx = e.x - px, dz = e.z - pz;
        const d2 = dx * dx + dz * dz;
        // v4.237: per-entry radius multiplier (sector groups cover an area)
        const rr = radius * (e.rMul || 1);
        const r2e = rr * rr;
        // v4.37: hysteresis (gta7 ChunkManager pattern) — visible entries
        // stay until 1.15x radius, hidden ones appear at radius: no thrash
        // flicker when oscillating across the boundary.
        const v = e.obj.visible ? d2 <= r2e * 1.3225 : d2 <= r2e;
        if (e.obj.visible !== v) e.obj.visible = v;
        if (v) vis++;
    }
    return vis;
}
export function authoredCullCount() { return _authoredCullList.length; }

// --- Scene-prop distance culling (v4.03, draw-call round 6) ---
// placePropAt clones parented directly to the scene (dressing waves,
// campfires, park assemblies) hide beyond PROP_CULL_RADIUS; interior-room
// placements are excluded at registration (room visibility governs them).
export const PROP_CULL_RADIUS = 180;
const _propCullList = [];
export function _registerPropForCull(obj, x, z) {
    if (obj) _propCullList.push({ obj, x, z });
}
export function cullPropsByDistance(px, pz, radius = PROP_CULL_RADIUS) {
    let vis = 0;
    const r2 = radius * radius;
    const r2Hyst = r2 * 1.3225; // (1.15x)^2 — v4.63 squared distance, no sqrt
    for (const e of _propCullList) {
        const dx = e.x - px, dz = e.z - pz;
        const d2 = dx * dx + dz * dz;
        const v = e.obj.visible ? d2 <= r2Hyst : d2 <= r2; // v4.37 hysteresis
        if (e.obj.visible !== v) e.obj.visible = v;
        if (v) vis++;
    }
    return vis;
}
export function propCullCount() { return _propCullList.length; }

export async function placeIconDressing(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of ICON_SPOTS) {
        try { if (await placePropAt(renderer, scene, s.slug, s.x, 0, s.z, s.ry || 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// HDB void-deck lounges (v3.61, S123): cafe table + park benches on both
// long sides of every apartment slab (30.24 x 17.3 m), 4.5 m clear of the
// facade — the open ground-floor gathering space under SG public housing,
// placed here on the slab's front apron since slab meshes are solid.
export function voidDeckSpots() {
    const spots = [];
    const placements = buildAuthoredBuildingPlacements();
    // Rectangle guard: drop any piece falling inside another lot's
    // footprint rect (e.g. the south slab's south apron vs the power
    // pylon's 65 m span — caught by the v361 rect audit).
    const insideOtherLot = (x, z, half, own) => {
        for (const o of placements) {
            if (o === own) continue;
            const [w, d] = BUILDING_DIMS[o.slug] || [0, 0];
            const dx = x - o.x, dz = z - o.z, ory = o.ry || 0;
            const lx = dx * Math.cos(ory) - dz * Math.sin(ory);
            const lz = dx * Math.sin(ory) + dz * Math.cos(ory);
            if (Math.abs(lx) < w / 2 + half && Math.abs(lz) < d / 2 + half) return true;
        }
        return false;
    };
    for (const b of placements) {
        if (b.slug !== 'apartment-block') continue;
        const ry = b.ry || 0;
        const cos = Math.cos(ry), sin = Math.sin(ry);
        for (const side of [-1, 1]) {
            const lz = side * (17.3 / 2 + 4.5);
            const toWorld = (lx, lzz) => ({ x: b.x + lx * cos + lzz * sin, z: b.z - lx * sin + lzz * cos });
            const t = toWorld(0, lz);
            if (!insideOtherLot(t.x, t.z, 1.70, b))
                spots.push({ slug: 'pixel-cafe-table', x: t.x, z: t.z, ry: ry + (side > 0 ? 0 : Math.PI), half: 1.70, slab: b });
            for (const lx of [-3.2, 3.2]) {
                const bn = toWorld(lx, lz);
                // v3.64: benches face their table (front +Z assumed): bench at
                // lx=+3.2 faces local -X (ry-90deg), at lx=-3.2 faces +X (ry+90deg).
                const benchRy = ry + (lx > 0 ? -Math.PI / 2 : Math.PI / 2);
                if (!insideOtherLot(bn.x, bn.z, 1.0, b))
                    spots.push({ slug: 'pixel-park-bench', x: bn.x, z: bn.z, ry: benchRy, half: 1.0, slab: b });
            }
        }
    }
    return spots;
}

export async function placeVoidDecks(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of voidDeckSpots()) {
        try { if (await placePropAt(renderer, scene, s.slug, s.x, 0, s.z, s.ry || 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

export async function placeCampfires(renderer, scene) {
    if (!renderer || !scene) return 0;
    let n = 0;
    for (const s of CAMPFIRE_SPOTS) {
        try { if (await placePropAt(renderer, scene, 'campfire-ring', s.x, 0, s.z, 0)) n++; } catch (e) { /* ignore */ }
    }
    return n;
}

// ---------------------------------------------------------------------------
// S57 exterior dressing (v2.95): authored bench + recycling bin instanced
// at every shop doorway (doorPoint computed in createShops), one
// InstancedMesh per prop part for all 224 shops.
// ---------------------------------------------------------------------------
export function buildExteriorDressingPlacements(doorPoints) {
    const benches = [], bins = [];
    for (const p of doorPoints || []) {
        const x = p.x ?? p[0] ?? 0;
        const z = p.z ?? p[1] ?? 0;
        benches.push({ x: x - 2.2, y: 0, z, ry: 0 });
        bins.push({ x: x + 2.2, y: 0, z, ry: 0.4 });
    }
    return { benches, bins };
}

export async function placeExteriorDressing(renderer, scene, doorPoints) {
    if (!renderer || !scene || !doorPoints?.length) return 0;
    try {
        const { benches, bins } = buildExteriorDressingPlacements(doorPoints);
        let total = 0;
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const Y = new THREE.Vector3(0, 1, 0);
        const v = new THREE.Vector3();
        const sc = new THREE.Vector3(1, 1, 1);
        for (const [slug, list] of [['oak-plank-bench', benches], ['street-recycling-bin', bins]]) {
            if (!list.length) continue;
            const gltf = await loadModel(renderer, slug, 2);
            const src = gltf.scene;
            if (!src) continue;
            src.updateMatrixWorld(true);
            const parts = [];
            src.traverse((o) => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, base: o.matrixWorld.clone() }); });
            for (const part of parts) {
                const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
                im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // v4.137: matrices rewritten per step
                im.castShadow = true;
                im.receiveShadow = true;
                im.frustumCulled = false;
                list.forEach((t, i) => {
                    q.setFromAxisAngle(Y, t.ry || 0);
                    v.set(t.x, t.y || 0, t.z);
                    m.compose(v, q, sc).multiply(part.base);
                    im.setMatrixAt(i, m);
                });
                im.instanceMatrix.needsUpdate = true;
                scene.add(im);
            }
            total += list.length;
            try { renderer.compileAsync?.(gltf.scene); } catch (e) { /* ignore */ }
        }
        return total;
    } catch (e) {
        return 0;
    }
}

// ---------------------------------------------------------------------------
// S61 landmark spinners (v2.99): the batch-8 Ferris wheel and wind turbine
// ship named pivot nodes in their GLBs (verified in the glTF node graphs:
// ferris 'wheel' hub at y=22 with 24 gondola_* children hanging on the rim;
// turbine 'rotor' under the nacelle at y=90 with 3 blades). Rotating those
// groups about local Z spins the landmarks; gondolas counter-rotate by the
// same angle so cabins stay upright like the real rides.
// ---------------------------------------------------------------------------
export const FERRIS_PERIOD_S = 240;
export const TURBINE_PERIOD_S = 8;
export const CRANE_SLEW_PERIOD_S = 180;
export const SWING_PERIOD_S = 12;
export const CAROUSEL_PERIOD_S = 10;
export const DROPTOWER_PERIOD_S = 24;
export const DROPTOWER_AMP = 38;
export const WINDMILL_PERIOD_S = 16;
export const LIGHTHOUSE_PERIOD_S = 12;
export const STAGE_HEAD_PERIOD_S = 14;
export const TURNTABLE_PERIOD_S = 90;
export const BATWING_PERIOD_S = 3.2;
export const BRUSH_PERIOD_S = 2;
export const HARBOUR_SLEW_PERIOD_S = 150;
export const WATERWHEEL_PERIOD_S = 6;
// Saloon batwing swing (pure): doors ease in/out together, mirrored.
export function batwingAngleFor(tSec, periodS) {
    const p = periodS > 0 ? periodS : BATWING_PERIOD_S;
    return 0.55 * Math.sin(((tSec || 0) / p) * Math.PI * 2);
}
// Concert moving-head sweep pose (pure): pan swings +-1.1 rad, tilt
// rides at -0.5 +-0.35, per-head phase offsets decorrelate the rig.
export function stageHeadPose(tSec, i) {
    const ph = (i || 0) * 0.9;
    const a = ((tSec || 0) / STAGE_HEAD_PERIOD_S) * Math.PI * 2;
    return { pan: 1.1 * Math.sin(a + ph), tilt: -0.5 + 0.35 * Math.sin(a * 1.7 + ph * 1.3) };
}
// Refinery flare flicker scale (pure, clamped breathing flame card).
export function flareScaleFor(tSec) {
    const t = tSec || 0;
    const v = 1 + 0.22 * Math.sin(t * 9.3) + 0.13 * Math.sin(t * 23.7 + 1.7);
    return Math.min(1.5, Math.max(0.6, v));
}
// Drop-tower carriage cycle: smooth rise (0-65%), hold (65-75%), fast
// drop (75-90%), dwell at base (90-100%). Pure + unit-testable.
export function dropTowerY(tSec, periodS, baseY, amp) {
    const p = periodS > 0 ? periodS : DROPTOWER_PERIOD_S;
    const ph = (((tSec || 0) % p) + p) % p / p;
    const b = baseY || 0, a = amp || 0;
    if (ph < 0.65) { const u = ph / 0.65; return b + a * (u * u * (3 - 2 * u)); }
    if (ph < 0.75) return b + a;
    if (ph < 0.9) { const u = (ph - 0.75) / 0.15; return b + a * (1 - u * u); }
    return b;
}
export function spinAngleFor(tSec, periodS) {
    const p = periodS > 0 ? periodS : TURBINE_PERIOD_S;
    const t = (((tSec || 0) % p) + p) % p;
    return (t / p) * Math.PI * 2;
}
export const LANDMARK_SPINNERS = {
    'ferris-wheel': { node: 'wheel', period: FERRIS_PERIOD_S, counterPrefix: 'gondola_' },
    'wind-turbine': { node: 'rotor', period: TURBINE_PERIOD_S },
    // S62 (v3.00): crane superstructure slews about Y; its trolley is a
    // root-level sibling offset (0,40.2,21) so it must be carried around
    // the mast axis in lockstep (follower). Swing ride spins about Y.
    'tower-crane': { node: 'slewing', period: CRANE_SLEW_PERIOD_S, axis: 'y', follower: 'trolley' },
    'swing-ride': { node: 'top_spin', period: SWING_PERIOD_S, axis: 'y' },
    // S63 (v3.01): carousel platform spins about Y; its canopy is a
    // root-level sibling also pivoting on the centre axis (r=0), so the
    // same follower mechanism re-yaws it in lockstep under the seats.
    'carousel': { node: 'platform', period: CAROUSEL_PERIOD_S, axis: 'y', follower: 'canopy' },
    // S64 (v3.02): drop-tower seat ring rides the mast (lift axis);
    // windmill sails turn about their hub (local Z, like the turbine).
    'drop-tower': { node: 'seat_ring', period: DROPTOWER_PERIOD_S, axis: 'lift', amp: DROPTOWER_AMP },
    'windmill': { node: 'sails', period: WINDMILL_PERIOD_S },
    // S65 (v3.03): lighthouse lens rotates about the lantern axis (its
    // brass/lens children sit at x=z=0 under the lens pivot).
    'lighthouse': { node: 'lens', period: LIGHTHOUSE_PERIOD_S, axis: 'y' },
    // S66 (v3.04): concert stage carries 10 moving_head_N rigs (each with
    // a moving_head_N_head pivot child); refinery flare_flame flickers.
    'concert-stage': { period: STAGE_HEAD_PERIOD_S, axis: 'heads' },
    'refinery-unit': { node: 'flare_flame', period: 1, axis: 'flare' },
    // S67 (v3.05): railway turntable bridge indexes about Y (its end
    // wheels ride the circular pit track as the bridge turns).
    'turntable': { node: 'bridge', period: TURNTABLE_PERIOD_S, axis: 'y' },
    // S68 (v3.06): frontier-saloon batwing doors swing mirrored about
    // their jamb pivots (batwing_L / batwing_R groups at x=+-0.83).
    'frontier-saloon': { node: 'batwing_L', period: BATWING_PERIOD_S, axis: 'batwing', mirror: 'batwing_R' },
    // S73 (v3.11): 3DAssets bus-wash brushes (brush-l/r vertical spin
    // about Y, brush-top overhead spins about X) — registered whenever
    // the prop is placed via placePropAt.
    'bus-wash-frame': { period: BRUSH_PERIOD_S, axis: 'brush' },
    // S77 (v3.15): harbour crane upperworks slew about the mast axis —
    // boom/trolley/forestay/cable_reel are root siblings with arbitrary
    // (x,z) offsets, carried around Y in lockstep (generic slew axis).
    'harbour-crane': { period: HARBOUR_SLEW_PERIOD_S, axis: 'slew', followers: ['boom', 'trolley', 'forestay', 'cable_reel'] },
    // S96 (v3.34): watermill water wheel turns about its axle (local X).
    'watermill': { node: 'water_wheel', period: WATERWHEEL_PERIOD_S, axis: 'x' },
};
const _landmarkSpinnerSets = [];
export function findSpinnerNodes(root, slug) {
    const cfg = LANDMARK_SPINNERS[slug];
    if (!root || !cfg) return null;
    if (cfg.axis === 'slew') {
        const followers = [];
        for (const name of cfg.followers || []) {
            let fNode = null;
            root.traverse((o) => { if (!fNode && o.name === name) fNode = o; });
            if (fNode) followers.push({ node: fNode, bx: fNode.position.x, bz: fNode.position.z, y: fNode.position.y });
        }
        return followers.length
            ? { slug, node: null, followers, counters: [], axis: 'slew', period: cfg.period, baseY: 0, amp: 0 }
            : null;
    }
    if (cfg.axis === 'brush') {
        const brushes = [];
        root.traverse((o) => {
            const m = /^brush-(l|r|top)$/.exec(o.name || '');
            if (m) brushes.push({ node: o, top: m[1] === 'top' });
        });
        return brushes.length
            ? { slug, node: null, brushes, counters: [], followers: [], axis: 'brush', period: cfg.period, baseY: 0, amp: 0 }
            : null;
    }
    if (cfg.axis === 'heads') {
        const heads = [];
        root.traverse((o) => {
            const m = /^moving_head_(\d+)$/.exec(o.name || '');
            if (m) {
                const head = (o.children || []).find(c => /_head$/.test(c.name || ''));
                if (head) heads.push({ head, i: Number(m[1]) });
            }
        });
        heads.sort((a, b) => a.i - b.i);
        return heads.length
            ? { slug, node: null, heads, counters: [], followers: [], axis: 'heads', period: cfg.period, baseY: 0, amp: 0 }
            : null;
    }
    let node = null;
    root.traverse((o) => { if (o.name === cfg.node) node = o; });
    if (!node) return null;
    if (cfg.axis === 'batwing') {
        let mirror = null;
        root.traverse((o) => { if (o.name === cfg.mirror) mirror = o; });
        return {
            slug, node, mirror, counters: [], followers: [], axis: 'batwing',
            period: cfg.period, baseY: node.position.y, amp: 0,
        };
    }
    const counters = [];
    if (cfg.counterPrefix) {
        for (const c of node.children || []) {
            if ((c.name || '').startsWith(cfg.counterPrefix)) counters.push(c);
        }
    }
    const followers = [];
    if (cfg.follower) {
        let fNode = null;
        root.traverse((o) => { if (o.name === cfg.follower) fNode = o; });
        if (fNode) followers.push({ node: fNode, r: fNode.position.z, y: fNode.position.y });
    }
    return {
        slug, node, counters, followers, axis: cfg.axis || 'z', period: cfg.period,
        baseY: node.position.y, amp: cfg.amp || 0,
    };
}
export function animateSpinnerSet(set, tSec) {
    if (set?.axis === 'slew') {
        let n = 0;
        const a = spinAngleFor(tSec, set.period);
        const cos = Math.cos(a), sin = Math.sin(a);
        for (const f of set.followers || []) {
            f.node.position.set(f.bx * cos + f.bz * sin, f.y, -f.bx * sin + f.bz * cos);
            f.node.rotation.y = a;
            n++;
        }
        return n > 0;
    }
    if (set?.axis === 'brush') {
        let n = 0;
        const a = spinAngleFor(tSec, set.period);
        for (const b of set.brushes || []) {
            if (b.top) b.node.rotation.x = a;
            else b.node.rotation.y = a;
            n++;
        }
        return n > 0;
    }
    if (set?.axis === 'heads') {
        let n = 0;
        for (const h of set.heads || []) {
            const pose = stageHeadPose(tSec, h.i);
            h.head.rotation.y = pose.pan;
            h.head.rotation.x = pose.tilt;
            n++;
        }
        return n > 0;
    }
    if (!set?.node) return false;
    if (set.axis === 'flare') {
        const s = flareScaleFor(tSec);
        set.node.scale.set(s, s, s);
        return true;
    }
    if (set.axis === 'batwing') {
        const a = batwingAngleFor(tSec, set.period);
        set.node.rotation.y = a;
        if (set.mirror) set.mirror.rotation.y = -a;
        return true;
    }
    const a = spinAngleFor(tSec, set.period);
    if (set.axis === 'x') {
        set.node.rotation.x = a;
        return true;
    }
    if (set.axis === 'lift') {
        set.node.position.y = dropTowerY(tSec, set.period, set.baseY, set.amp);
        return true;
    }
    if (set.axis === 'y') {
        set.node.rotation.y = a;
        for (const f of set.followers || []) {
            // Carry the offset follower around the mast Y axis in lockstep:
            // base offset (0, y, r) rotated by yaw a -> (r*sin a, y, r*cos a).
            f.node.position.set(f.r * Math.sin(a), f.y, f.r * Math.cos(a));
            f.node.rotation.y = a;
        }
        return true;
    }
    set.node.rotation.z = a;
    for (const c of set.counters || []) c.rotation.z = -a;
    return true;
}
export function updateLandmarkSpinners(tSec) {
    let n = 0;
    for (const s of _landmarkSpinnerSets) if (animateSpinnerSet(s, tSec)) n++;
    return n;
}
export function registeredLandmarkSpinners() {
    return _landmarkSpinnerSets.length;
}

// v4.345: full merge normalization. GLB parts differ not only in
// attribute presence/indexed-ness (v4.226) but also itemSize (color
// 3 vs 4) and array type (Float32 vs normalized Uint8/Uint16 from
// meshopt/quantized exports) - mergeGeometries fails on both
// ("itemSize must be consistent" / "array types consistent").
// Intersect attribute sets, de-index, then coerce every kept
// attribute to Float32Array at a canonical itemSize per attribute.
export function normalizeGeometriesForMerge(geos) {
    let norm = geos.map((g) => g.index ? g.toNonIndexed() : g);
    if (norm.length <= 1) return norm;
    const common = new Set(Object.keys(norm[0].attributes));
    for (const g of norm) for (const k of Object.keys(g.attributes)) if (!common.has(k)) common.delete(k);
    const TARGET = { position: 3, normal: 3, uv: 2, color: 3, tangent: 4 };
    const normDivisor = (attr) => {
        if (!attr.normalized) return 1;
        if (attr.array instanceof Uint8Array) return 255;
        if (attr.array instanceof Uint16Array) return 65535;
        if (attr.array instanceof Int8Array) return 127;
        if (attr.array instanceof Int16Array) return 32767;
        return 1;
    };
    for (const g of norm) {
        for (const k of Object.keys(g.attributes)) if (!common.has(k)) g.deleteAttribute(k);
        for (const k of common) {
            const attr = g.getAttribute(k);
            const want = TARGET[k] || attr.itemSize;
            if (attr.array instanceof Float32Array && attr.itemSize === want) continue;
            const src = attr.array; const oldSize = attr.itemSize; const div = normDivisor(attr);
            const out = new Float32Array(attr.count * want);
            for (let i = 0; i < attr.count; i++) {
                for (let j = 0; j < want; j++) {
                    out[i * want + j] = j < oldSize ? src[i * oldSize + j] / div : 0;
                }
            }
            g.setAttribute(k, new THREE.BufferAttribute(out, want));
        }
    }
    return norm;
}

// v4.225: merge a static GLB clone's sub-meshes by material into fewer
// meshes (authored census: ~941 meshes / 142 buildings). Falls back to
// the original meshes per-material-group on geometry mismatch. Skinned /
// instanced / morphed meshes are left untouched. Pure THREE, testable.
export function mergeCloneByMaterial(root, castShadow = true) { // v4.239 props pass false
    if (!root) return 0;
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const byMat = new Map();
    const toRemove = [];
    root.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
        if (o.geometry?.morphAttributes && (o.geometry.morphAttributes.position?.length || o.geometry.morphAttributes.normal?.length)) return;
        const key = o.material?.uuid || 'm';
        if (!byMat.has(key)) byMat.set(key, { material: o.material, geos: [] });
        const g = o.geometry.clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
        byMat.get(key).geos.push(g);
        toRemove.push(o);
    });
    if (toRemove.length < 4) return 0;
    for (const o of toRemove) o.removeFromParent();
    let made = 0;
    for (const { material, geos } of byMat.values()) {
        const addMesh = (geo) => {
            const m = new THREE.Mesh(geo, material);
            m.castShadow = castShadow; m.receiveShadow = true; m.matrixAutoUpdate = false;
            root.add(m); made++;
        };
        if (geos.length === 1) { addMesh(geos[0]); continue; }
        // v4.226+v4.345 normalize before merge (attribute sets, indexed-ness,
        // itemSizes and array types) so merges land instead of returning null.
        const norm = normalizeGeometriesForMerge(geos);
        const merged = mergeGeometries(norm, false);
        if (merged) addMesh(merged);
        else for (const g of geos) addMesh(g); // attribute mismatch: keep singles
    }
    return made;
}

export async function placeAuthoredBuildings(renderer, scene) {
    if (!renderer || !scene) return 0;
    let placed = 0;
    // v4.237 sector instancing: static buildings bake world geometries into
    // per-sector per-material merged meshes (authored census dominated by
    // ~941 clone meshes). Animated spinner landmarks keep clone path.
    const sectorAccum = new Map(); // sectorKey -> Map(matUuid -> {material, geos})
    const addToSector = (geo, material, wx, wz) => {
        const sk = authoredSectorKey(wx, wz);
        if (!sectorAccum.has(sk)) sectorAccum.set(sk, new Map());
        const groups = sectorAccum.get(sk);
        const key = material?.uuid || 'm';
        if (!groups.has(key)) groups.set(key, { material, geos: [] });
        groups.get(key).geos.push(geo);
    };
    const placeClone = (clone, p, spinnerSet) => {
        clone.traverse((o) => {
            if (o.isMesh) {
                o.castShadow = true;
                o.receiveShadow = true;
                o.matrixAutoUpdate = false;
                o.updateMatrix();
            }
        });
        scene.add(clone);
        _registerAuthoredForCull(clone, p.x, p.z); // v4.01 draw-call cull
        if (spinnerSet) _landmarkSpinnerSets.push(spinnerSet);
    };
    for (const p of buildAuthoredBuildingPlacements()) {
        try {
            const gltf = await loadModel(renderer, p.slug, 2);
            const clone = gltf.scene.clone(true);
            clone.position.set(p.x, 0, p.z);
            clone.rotation.y = p.ry;
            let spinnerSet = null;
            try { spinnerSet = findSpinnerNodes(clone, p.slug); } catch (e) { /* static landmark is fine */ }
            if (spinnerSet) { placeClone(clone, p, spinnerSet); placed++; continue; }
            clone.updateMatrixWorld(true);
            const tempGeos = [];
            let skipped = false;
            clone.traverse((o) => {
                if (!o.isMesh) return;
                if (o.isInstancedMesh || o.isSkinnedMesh || (o.geometry?.morphAttributes && (o.geometry.morphAttributes.position?.length || o.geometry.morphAttributes.normal?.length))) { skipped = true; return; }
                const g = o.geometry.clone();
                g.applyMatrix4(o.matrixWorld); // bake to world space
                tempGeos.push({ geo: g, material: o.material });
            });
            if (skipped || !tempGeos.length) { placeClone(clone, p, null); placed++; continue; }
            for (const t of tempGeos) addToSector(t.geo, t.material, p.x, p.z);
            placed++;
        } catch (e) { /* one building failing must not stop the rest */ }
    }
    for (const [sk, groups] of sectorAccum.entries()) {
        const [sx, sz] = sk.split(':').map(Number);
        const cx = sx * AUTHORED_SECTOR_SIZE + AUTHORED_SECTOR_SIZE / 2;
        const cz = sz * AUTHORED_SECTOR_SIZE + AUTHORED_SECTOR_SIZE / 2;
        const group = new THREE.Group();
        group.name = 'AuthoredSector_' + sk;
        for (const { material, geos } of groups.values()) {
            if (!geos.length) continue;
            const norm = normalizeGeometriesForMerge(geos); // v4.345: full normalization
            const merged = norm.length === 1 ? norm[0] : mergeGeometries(norm, false);
            const parts = merged ? [merged] : norm;
            for (const geo of parts) {
                const m = new THREE.Mesh(geo, material);
                m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false;
                group.add(m);
            }
        }
        scene.add(group);
        _registerAuthoredForCull(group, cx, cz, 1.4); // sector centre + half-diag margin
    }
    return placed;
}
