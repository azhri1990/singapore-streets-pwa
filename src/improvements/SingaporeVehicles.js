import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; // v4.385 merged vehicle parts

// v4.76: shared geometry cache. The factory previously allocated fresh
// Box/Cylinder/Plane geometries per spawn (identical dims per type),
// leaking GPU buffers on churn spawns (police/mission vehicles) and
// paying first-upload cost repeatedly. Keyed by rounded dims; cached
// geometries are immutable and never disposed (bounded by type count).
const _geoCache = new Map();
function _boxGeo(w, h, d) {
    const k = `b${w.toFixed(2)}|${h.toFixed(2)}|${d.toFixed(2)}`;
    let g = _geoCache.get(k);
    if (!g) { g = new THREE.BoxGeometry(w, h, d); _geoCache.set(k, g); }
    return g;
}
function _cylGeo(rt, rb, h, seg) {
    const k = `c${rt}|${rb}|${h}|${seg}`;
    let g = _geoCache.get(k);
    if (!g) { g = new THREE.CylinderGeometry(rt, rb, h, seg); _geoCache.set(k, g); }
    return g;
}
function _planeGeo(w, h) {
    const k = `p${w.toFixed(2)}|${h.toFixed(2)}`;
    let g = _geoCache.get(k);
    if (!g) { g = new THREE.PlaneGeometry(w, h); _geoCache.set(k, g); }
    return g;
}
// v4.385 draw-call cut: merge same-material parts of one vehicle into a single
// mesh (two bumpers -> one, two headlights -> one, ...). Each part pair was a
// separate draw call in every pass, including the shadow pass; the merged
// geometry is cached like every other factory geometry.
function _mergedPairGeo(geo, offsets) {
    const k = `m${geo.uuid}|${offsets.map((o) => o.join(',')).join(';')}`;
    let g = _geoCache.get(k);
    if (!g) {
        const parts = offsets.map((o) => {
            const p = geo.clone();
            p.translate(o[0], o[1], o[2]);
            return p;
        });
        g = mergeGeometries(parts, false);
        parts.forEach((p) => p.dispose());
        _geoCache.set(k, g);
    }
    return g;
}

// v4.77: shared-material caches for constant-param factory materials.
// NOT shared (mutated per vehicle by name in ArcadeVehicleController /
// AIFeatures): TailLight, ReverseLight, RoofLightL/R — those stay
// per-spawn. Indicators clone the shared base per mesh, as before.
const _matCache = new Map();
function _stdMat(key, params) {
    let m = _matCache.get(key);
    if (!m) { m = new THREE.MeshStandardMaterial(params); _matCache.set(key, m); }
    return m;
}
const _bodyMatCache = new Map();

/** v4.107: dispose only per-spawn owned materials (tail/reverse/roof/
 * indicator clones, GLB paint clones — marked userData._owned).
 * Shared cached geometries/materials (v4.76/v4.77, GLB cache) are
 * never disposed. Called on vehicle despawn / GLB upgrade swap. */
export function disposeOwnedVehicle(group) {
    if (!group?.traverse) return;
    group.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) { if (m?.userData?._owned) m.dispose?.(); }
    });
}

// Singapore-specific vehicle configurations
export const SingaporeVehicleTypes = {
    // BMX bicycle (v4.375 triathlon / street cruising) - light, nimble, slow
    bmx: {
        maxSpeed: 14,
        accel: 6,
        grip: 5.8,
        turn: 3.0,
        hp: 60,
        length: 1.7,
        width: 0.55,
        colors: [0xef4444, 0x111827, 0x3b82f6],
        bodyH: 0.5, cabinScale: 0.2, cabinX: 0
    },
    // Lowrider (slammed cruiser)
    lowrider: {
        maxSpeed: 30,
        accel: 11,
        grip: 5.2,
        turn: 2.2,
        hp: 340,
        length: 4.9,
        width: 1.95,
        colors: [0xa855f7, 0x0ea5e9, 0x111827],
        bodyH: 0.8, cabinScale: 0.4, cabinX: -0.5
    },

    // Retro roadster (vintage open-top)
    retroRoadster: {
        maxSpeed: 32,
        accel: 12,
        grip: 5.5,
        turn: 2.5,
        hp: 310,
        length: 4.1,
        width: 1.8,
        colors: [0xa7f3d0, 0xf5f0e1, 0x7f1d1d],
        bodyH: 0.82, cabinScale: 0.32, cabinX: -0.8,
        convertible: true
    },

    // Vintage classic car
    vintageCar: {
        maxSpeed: 27,
        accel: 9.0,
        grip: 5.0,
        turn: 2.0,
        hp: 230,
        length: 4.4,
        width: 1.85,
        colors: [0xf5f0e1, 0x0f766e, 0x7f1d1d, 0x1e3a8a],
        bodyH: 1.15, cabinScale: 0.46, cabinX: -0.3
    },

    // Yellow Taxis - iconic Singapore cabs
    singaporeTaxi: {
        hero: true, // S1: tevy city-taxi GLB swap (LOD0 near / LOD2 far)
        maxSpeed: 28,
        accel: 10.5,
        grip: 5.2,
        turn: 2.2,
        hp: 245,
        length: 4.5,
        width: 1.9,
        colors: [0xFFFF00, 0xFFD700, 0xFFED00],
        cab: true,
        isTaxi: true
    },
    
    // Crossover SUV (family all-rounder)
    crossover: {
        maxSpeed: 28,
        accel: 10,
        grip: 5.6,
        turn: 2.1,
        hp: 310,
        length: 4.8,
        width: 1.95,
        colors: [0x94a3b8, 0x2563eb, 0x111827, 0xf8fafc],
        bodyH: 1.5, cabinScale: 0.52, cabinX: -0.4
    },

    // MPV / Family vehicles
    mpv: {
        maxSpeed: 26,
        accel: 9.5,
        grip: 5.8,
        turn: 1.9,
        hp: 320,
        length: 4.8,
        width: 1.95,
        colors: [0xFFFFFF, 0xC0C0C0, 0x000080, 0x008000],
        isMPV: true
    },
    
    // Tuk-tuk (three-wheeler taxi)
    tukTuk: {
        maxSpeed: 26,
        accel: 10,
        grip: 5.2,
        turn: 2.6,
        hp: 150,
        length: 2.7,
        width: 1.6,
        colors: [0x2563eb, 0xfacc15, 0x16a34a],
        bodyH: 1.25, cabinScale: 0.45, cabinX: -0.2
    },

    // Mini coupe (tiny two-box)
    miniCoupe: {
        maxSpeed: 31,
        accel: 12.5,
        grip: 5.7,
        turn: 2.7,
        hp: 230,
        length: 3.4,
        width: 1.7,
        colors: [0xfacc15, 0x111827, 0x0ea5e9],
        bodyH: 0.95, cabinScale: 0.48, cabinX: -0.2
    },

    // Sports hatch (hot hatch)
    sportsHatch: {
        maxSpeed: 37,
        accel: 14.5,
        grip: 5.9,
        turn: 2.7,
        hp: 370,
        length: 4.1,
        width: 1.85,
        colors: [0x22d3ee, 0x111827, 0xfacc15],
        bodyH: 1.0, cabinScale: 0.52, cabinX: -0.3
    },

    // Fire hatch (rescue hatchback, roof lights)
    fireHatch: {
        maxSpeed: 34,
        accel: 13,
        grip: 5.7,
        turn: 2.6,
        hp: 340,
        length: 4.3,
        width: 1.85,
        colors: [0xdc2626, 0xf8fafc],
        bodyH: 1.05, cabinScale: 0.52, cabinX: -0.3,
        roofLights: true
    },

    // Luxury hatch (premium compact)
    luxuryHatch: {
        maxSpeed: 34,
        accel: 12.5,
        grip: 5.7,
        turn: 2.6,
        hp: 340,
        length: 4.3,
        width: 1.9,
        colors: [0x111827, 0xf5f0e1, 0xf59e0b],
        bodyH: 1.1, cabinScale: 0.52, cabinX: -0.3
    },

    // Cargo hatch (panel delivery hatch)
    cargoHatch: {
        maxSpeed: 31,
        accel: 11.8,
        grip: 5.5,
        turn: 2.5,
        hp: 250,
        length: 4.4,
        width: 1.9,
        colors: [0xf8fafc, 0x94a3b8, 0xf97316],
        bodyH: 1.35, cabinScale: 0.55, cabinX: -0.3
    },

    // Luxury micro hatch (premium tiny city hatch)
    // Luxury micro sedan (premium tiny saloon)
    // Mini micro sedan (compact tiny saloon)
    // Luxury mini sedan (premium compact saloon)
    // Mini sedan (compact saloon)
    miniSedanMini: {
        maxSpeed: 30,
        accel: 11.8,
        grip: 5.8,
        turn: 2.6,
        hp: 345,
        length: 4.4,
        width: 1.86,
        colors: [0x64748b, 0xf8fafc, 0x111827],
        bodyH: 1.12, cabinScale: 0.49, cabinX: -0.3
    },

    miniSedanLux: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.8,
        turn: 2.6,
        hp: 340,
        length: 4.3,
        width: 1.84,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.15, cabinScale: 0.5, cabinX: -0.3
    },

    microSedanMini: {
        maxSpeed: 30,
        accel: 11.4,
        grip: 5.7,
        turn: 2.6,
        hp: 300,
        length: 3.9,
        width: 1.75,
        colors: [0xf97316, 0xf8fafc, 0x111827],
        bodyH: 1.1, cabinScale: 0.47, cabinX: -0.3
    },

    microSedanLux: {
        maxSpeed: 31,
        accel: 11.6,
        grip: 5.8,
        turn: 2.6,
        hp: 320,
        length: 4.0,
        width: 1.78,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.12, cabinScale: 0.48, cabinX: -0.3
    },

    // Mini micro hatch (compact tiny city hatch)
    // Luxury mini hatchback (premium compact hatch)
    // Mini hatchback (compact hatch)
    miniHatchMini: {
        maxSpeed: 28,
        accel: 11.0,
        grip: 5.6,
        turn: 2.6,
        hp: 300,
        length: 4.3,
        width: 1.84,
        colors: [0xf97316, 0xf8fafc, 0x111827],
        bodyH: 1.3, cabinScale: 0.55, cabinX: -0.5
    },

    miniHatchLux: {
        maxSpeed: 32,
        accel: 12.4,
        grip: 5.8,
        turn: 2.6,
        hp: 355,
        length: 4.6,
        width: 1.9,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.35, cabinScale: 0.57, cabinX: -0.5
    },

    microHatchMini: {
        maxSpeed: 29,
        accel: 11.6,
        grip: 5.5,
        turn: 2.7,
        hp: 230,
        length: 3.3,
        width: 1.66,
        colors: [0x22c55e, 0xf8fafc, 0x111827],
        bodyH: 1.06, cabinScale: 0.5, cabinX: -0.2
    },

    microHatchLux: {
        maxSpeed: 31,
        accel: 12.7,
        grip: 5.6,
        turn: 2.7,
        hp: 255,
        length: 3.3,
        width: 1.68,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.08, cabinScale: 0.5, cabinX: -0.2
    },

    // Micro hatch (tiny city hatch)
    microHatch: {
        maxSpeed: 30,
        accel: 12.5,
        grip: 5.5,
        turn: 2.7,
        hp: 200,
        length: 3.2,
        width: 1.65,
        colors: [0xdc2626, 0xfacc15, 0x38bdf8],
        bodyH: 1.05, cabinScale: 0.5, cabinX: -0.2
    },

    // Stretch luxury sedan (long premium saloon)
    // Luxury cargo sedan (premium panel saloon)
    // Mini cargo sedan (compact panel saloon)
    cargoSedanMini: {
        maxSpeed: 31,
        accel: 12.0,
        grip: 5.8,
        turn: 2.6,
        hp: 360,
        length: 4.6,
        width: 1.88,
        colors: [0x0ea5e9, 0xf8fafc, 0x111827],
        bodyH: 1.12, cabinScale: 0.48, cabinX: -0.4
    },

    cargoSedanLux: {
        maxSpeed: 34,
        accel: 13.2,
        grip: 5.9,
        turn: 2.5,
        hp: 395,
        length: 5.0,
        width: 1.92,
        colors: [0x111827, 0xd4af37, 0xf5f0e1],
        bodyH: 1.15, cabinScale: 0.5, cabinX: -0.4
    },

    // Stretch mini sedan (long compact saloon)
    stretchSedanMini: {
        maxSpeed: 33,
        accel: 12.6,
        grip: 5.9,
        turn: 2.6,
        hp: 375,
        length: 4.9,
        width: 1.9,
        colors: [0x365314, 0xf8fafc, 0x111827],
        bodyH: 1.05, cabinScale: 0.47, cabinX: -0.4
    },

    stretchSedanLux: {
        maxSpeed: 36,
        accel: 13.8,
        grip: 6.0,
        turn: 2.5,
        hp: 410,
        length: 5.1,
        width: 1.92,
        colors: [0x111827, 0xd4af37, 0xf5f0e1],
        bodyH: 1.02, cabinScale: 0.48, cabinX: -0.4
    },

    // Mini cargo coupe (compact panel coupe)
    cargoCoupeMini: {
        maxSpeed: 28,
        accel: 10.4,
        grip: 5.5,
        turn: 2.5,
        hp: 305,
        length: 4.1,
        width: 1.82,
        colors: [0x7c3aed, 0xf8fafc, 0x111827],
        bodyH: 1.28, cabinScale: 0.54, cabinX: -0.4
    },

    // Cargo coupe (panel coupe)
    cargoCoupe: {
        maxSpeed: 29,
        accel: 10.5,
        grip: 5.5,
        turn: 2.4,
        hp: 320,
        length: 4.5,
        width: 1.9,
        colors: [0xf8fafc, 0x94a3b8, 0x365314],
        bodyH: 1.25, cabinScale: 0.55, cabinX: -0.4
    },

    // Luxury cargo coupe (premium panel coupe)
    cargoCoupeLux: {
        maxSpeed: 31,
        accel: 11.4,
        grip: 5.6,
        turn: 2.4,
        hp: 340,
        length: 4.6,
        width: 1.95,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.3, cabinScale: 0.55, cabinX: -0.5
    },

    // Micro coupe (tiny two-box)
    // Luxury micro coupe (premium tiny two-box)
    // Mini micro coupe (compact tiny two-box)
    // Luxury mini coupe (premium compact GT)
    // Mini coupe (compact GT)
    miniCoupeMini: {
        maxSpeed: 33,
        accel: 12.7,
        grip: 5.9,
        turn: 2.7,
        hp: 390,
        length: 4.4,
        width: 1.88,
        colors: [0x7c3aed, 0x111827, 0xf8fafc],
        bodyH: 1.0, cabinScale: 0.46, cabinX: -0.4
    },

    miniCoupeLux: {
        maxSpeed: 35,
        accel: 13.4,
        grip: 6.0,
        turn: 2.7,
        hp: 410,
        length: 4.5,
        width: 1.92,
        colors: [0x111827, 0xd4af37, 0x7c1d1d],
        bodyH: 1.02, cabinScale: 0.47, cabinX: -0.4
    },

    microCoupeMini: {
        maxSpeed: 29,
        accel: 11.0,
        grip: 5.6,
        turn: 2.8,
        hp: 280,
        length: 3.4,
        width: 1.68,
        colors: [0x0ea5e9, 0xf8fafc, 0x111827],
        bodyH: 1.22, cabinScale: 0.54, cabinX: -0.3
    },

    microCoupeLux: {
        maxSpeed: 30,
        accel: 11.2,
        grip: 5.7,
        turn: 2.8,
        hp: 300,
        length: 3.5,
        width: 1.7,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.25, cabinScale: 0.55, cabinX: -0.3
    },

    microCoupe: {
        maxSpeed: 32,
        accel: 12.8,
        grip: 5.6,
        turn: 2.8,
        hp: 240,
        length: 3.5,
        width: 1.7,
        colors: [0xfacc15, 0x111827, 0xec4899],
        bodyH: 0.98, cabinScale: 0.5, cabinX: -0.2
    },

    // Micro city car (tiny 2-seater)
    smartCar: {
        maxSpeed: 34,
        accel: 13,
        grip: 5.6,
        turn: 2.8,
        hp: 170,
        length: 2.8,
        width: 1.5,
        colors: [0xef4444, 0xf8fafc, 0x0ea5e9],
        bodyH: 1.1, cabinScale: 0.5, cabinX: -0.1
    },

    // Roadster (low open-top sports)
    roadster: {
        maxSpeed: 40,
        accel: 16,
        grip: 5.8,
        turn: 2.8,
        hp: 380,
        length: 4.3,
        width: 1.85,
        colors: [0xfacc15, 0xef4444, 0x111827, 0x0ea5e9],
        bodyH: 0.78, cabinScale: 0.3, cabinX: -0.9,
        convertible: true
    },

    // Police prisoner van (tall, roof light bar)
    policeVan: {
        maxSpeed: 25,
        accel: 8.5,
        grip: 5.4,
        turn: 1.9,
        hp: 310,
        length: 5.6,
        width: 2.1,
        colors: [0xf8fafc, 0x2563eb],
        bodyH: 2.0, cabinScale: 0.85, cabinX: -0.8,
        police: true, roofLights: true
    },

    // Camper van (raised roof box body)
    camperVan: {
        maxSpeed: 23,
        accel: 8.0,
        grip: 5.2,
        turn: 1.9,
        hp: 290,
        length: 5.4,
        width: 2.05,
        colors: [0xfef3c7, 0xbfdbfe, 0xfbcfe8],
        bodyH: 2.25, cabinScale: 0.9, cabinX: -0.7
    },

    // Retro luxury van (premium two-tone)
    retroVanLux: {
        maxSpeed: 27,
        accel: 9.8,
        grip: 5.5,
        turn: 2.1,
        hp: 350,
        length: 5.5,
        width: 2.0,
        colors: [0xf5f0e1, 0xd4af37, 0x7f1d1d],
        bodyH: 2.0, cabinScale: 0.82, cabinX: -0.6
    },

    // Retro camper van (two-tone palette)
    retroVan: {
        maxSpeed: 25,
        accel: 9.0,
        grip: 5.3,
        turn: 2.0,
        hp: 270,
        length: 4.9,
        width: 1.95,
        colors: [0xf5f0e1, 0x7dd3fc, 0xfbcfe8],
        bodyH: 1.9, cabinScale: 0.8, cabinX: -0.4
    },

    // Safari van (tour shuttle)
    safariVan: {
        maxSpeed: 25,
        accel: 8.8,
        grip: 5.4,
        turn: 2.0,
        hp: 350,
        length: 6.0,
        width: 2.1,
        colors: [0x365314, 0xf59e0b, 0xf8fafc],
        bodyH: 2.1, cabinScale: 0.8, cabinX: -0.5
    },

    // Limo van (stretched passenger van)
    limoVan: {
        maxSpeed: 26,
        accel: 9.2,
        grip: 5.3,
        turn: 1.9,
        hp: 330,
        length: 6.4,
        width: 2.05,
        colors: [0x111827, 0xf8fafc, 0x7f1d1d],
        bodyH: 2.0, cabinScale: 0.75, cabinX: -0.6
    },

    // Cargo mini van (compact panel van)
    // Luxury cargo van (premium panel van)
    cargoVanLux: {
        maxSpeed: 29,
        accel: 10.6,
        grip: 5.6,
        turn: 2.0,
        hp: 385,
        length: 5.6,
        width: 2.05,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 2.0, cabinScale: 0.62, cabinX: -0.9
    },

    cargoVanMini: {
        maxSpeed: 26,
        accel: 9.6,
        grip: 5.5,
        turn: 2.3,
        hp: 300,
        length: 4.2,
        width: 1.85,
        colors: [0xf8fafc, 0xf97316, 0x94a3b8],
        bodyH: 1.8, cabinScale: 0.62, cabinX: -0.4
    },

    // Luxury micro van (premium tiny city van)
    // Mini micro van (compact tiny city van)
    // Luxury mini van (premium people-mover)
    // Mini van (compact people-mover)
    miniVanMini: {
        maxSpeed: 28,
        accel: 10.0,
        grip: 5.4,
        turn: 2.0,
        hp: 340,
        length: 5.3,
        width: 2.0,
        colors: [0x2563eb, 0xf8fafc, 0x111827],
        bodyH: 1.95, cabinScale: 0.64, cabinX: -0.9
    },

    miniVanLux: {
        maxSpeed: 30,
        accel: 11.0,
        grip: 5.6,
        turn: 2.0,
        hp: 385,
        length: 5.6,
        width: 2.05,
        colors: [0x111827, 0xd4af37, 0xf5f0e1],
        bodyH: 2.0, cabinScale: 0.66, cabinX: -0.9
    },

    microVanMini: {
        maxSpeed: 27,
        accel: 10.2,
        grip: 5.5,
        turn: 2.5,
        hp: 240,
        length: 3.5,
        width: 1.68,
        colors: [0x0ea5e9, 0xf8fafc, 0x111827],
        bodyH: 1.65, cabinScale: 0.66, cabinX: -0.2
    },

    microVanLux: {
        maxSpeed: 29,
        accel: 10.8,
        grip: 5.6,
        turn: 2.5,
        hp: 265,
        length: 3.7,
        width: 1.75,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.75, cabinScale: 0.68, cabinX: -0.2
    },

    // Micro kei van (tiny city van)
    microVan: {
        maxSpeed: 27,
        accel: 10.5,
        grip: 5.5,
        turn: 2.5,
        hp: 210,
        length: 3.6,
        width: 1.7,
        colors: [0xf8fafc, 0xfacc15, 0x7dd3fc],
        bodyH: 1.7, cabinScale: 0.7, cabinX: -0.2
    },

    // Convertible van (open-top tourer)
    convertibleVan: {
        maxSpeed: 26,
        accel: 9.4,
        grip: 5.4,
        turn: 2.0,
        hp: 340,
        length: 5.8,
        width: 2.05,
        colors: [0xf5f0e1, 0x0f766e, 0xf59e0b],
        bodyH: 1.6, cabinScale: 0.5, cabinX: -0.8,
        convertible: true
    },

    // Fire service van (roof light bar)
    fireVan: {
        maxSpeed: 27,
        accel: 9.8,
        grip: 5.5,
        turn: 2.0,
        hp: 360,
        length: 5.6,
        width: 2.05,
        colors: [0xdc2626, 0xf8fafc],
        bodyH: 2.0, cabinScale: 0.8, cabinX: -0.6,
        roofLights: true
    },

    // Van pickup (hybrid cargo van)
    vanPickup: {
        maxSpeed: 27,
        accel: 9.8,
        grip: 5.4,
        turn: 2.1,
        hp: 330,
        length: 5.2,
        width: 2.0,
        colors: [0x0ea5e9, 0xf8fafc, 0x111827],
        bodyH: 1.5, cabinScale: 0.55, cabinX: -0.9
    },

    // Micro bus (compact shuttle)
    microBus: {
        maxSpeed: 26,
        accel: 8.8,
        grip: 5.6,
        turn: 2.0,
        hp: 370,
        length: 5.4,
        width: 2.1,
        colors: [0xf97316, 0xf8fafc, 0x14b8a6],
        isBus: true,
        bodyH: 1.95
    },

    // Luxury sports van (premium tinted people-mover)
    sportsVanLux: {
        maxSpeed: 29,
        accel: 10.4,
        grip: 5.6,
        turn: 2.0,
        hp: 370,
        length: 5.7,
        width: 2.05,
        colors: [0xc0c0c0, 0x111827, 0x7f1d1d],
        bodyH: 1.85, cabinScale: 0.64, cabinX: -0.6
    },

    // Sports van (tinted people-mover)
    sportsVan: {
        maxSpeed: 28,
        accel: 10.2,
        grip: 5.5,
        turn: 2.0,
        hp: 350,
        length: 5.6,
        width: 2.05,
        colors: [0x111827, 0xf97316, 0x2563eb],
        bodyH: 1.7, cabinScale: 0.62, cabinX: -0.6
    },

    // Luxury van (executive people-mover)
    luxuryVan: {
        maxSpeed: 27,
        accel: 9.6,
        grip: 5.5,
        turn: 2.0,
        hp: 355,
        length: 6.2,
        width: 2.1,
        colors: [0x111827, 0xf5f0e1, 0x7f1d1d],
        bodyH: 2.05, cabinScale: 0.78, cabinX: -0.6
    },

    // Tow van (van-based recovery)
    towVan: {
        maxSpeed: 26,
        accel: 9.4,
        grip: 5.5,
        turn: 2.0,
        hp: 345,
        length: 5.7,
        width: 2.05,
        colors: [0xfacc15, 0x111827, 0xf8fafc],
        bodyH: 1.95, cabinScale: 0.8, cabinX: -0.6
    },

    // Luxury mini van (premium compact people-mover)
    luxuryVanMini: {
        maxSpeed: 27,
        accel: 9.8,
        grip: 5.5,
        turn: 2.2,
        hp: 320,
        length: 4.8,
        width: 1.95,
        colors: [0x111827, 0xf5f0e1, 0x7f1d1d],
        bodyH: 1.85, cabinScale: 0.72, cabinX: -0.5
    },

    // Van coupe (sleek people carrier)
    vanCoupe: {
        maxSpeed: 30,
        accel: 10.8,
        grip: 5.6,
        turn: 2.2,
        hp: 365,
        length: 5.0,
        width: 1.95,
        colors: [0xc0c0c0, 0xdc2626, 0x111827],
        bodyH: 1.6, cabinScale: 0.6, cabinX: -0.7
    },

    // Stretch mini van (long kei people-mover)
    stretchVanMini: {
        maxSpeed: 27,
        accel: 9.8,
        grip: 5.4,
        turn: 2.2,
        hp: 300,
        length: 5.9,
        width: 1.9,
        colors: [0x2563eb, 0xf8fafc, 0x111827],
        bodyH: 1.95, cabinScale: 0.66, cabinX: -0.9
    },

    // Stretch luxury van (extended premium people-mover)
    stretchVanLux: {
        maxSpeed: 28,
        accel: 10.0,
        grip: 5.5,
        turn: 1.9,
        hp: 375,
        length: 6.6,
        width: 2.1,
        colors: [0x111827, 0xf5f0e1, 0xd4af37],
        bodyH: 2.1, cabinScale: 0.72, cabinX: -0.9
    },

    // Luxury micro truck (premium kei pickup)
    // Mini micro truck (compact kei pickup)
    microTruckMini: {
        maxSpeed: 27,
        accel: 10.0,
        grip: 5.5,
        turn: 2.4,
        hp: 315,
        length: 4.1,
        width: 1.82,
        colors: [0xfacc15, 0xf8fafc, 0x111827],
        bodyH: 1.48, cabinScale: 0.48, cabinX: 0.7
    },

    // Luxury mini truck (premium compact pickup)
    // Mini truck (compact pickup)
    miniTruckMini: {
        maxSpeed: 26,
        accel: 9.6,
        grip: 5.4,
        turn: 2.1,
        hp: 325,
        length: 4.8,
        width: 1.95,
        colors: [0xef4444, 0xf8fafc, 0x111827],
        bodyH: 1.72, cabinScale: 0.5, cabinX: 1.0
    },

    miniTruckLux: {
        maxSpeed: 30,
        accel: 11.0,
        grip: 5.6,
        turn: 2.4,
        hp: 365,
        length: 4.6,
        width: 1.92,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.52, cabinScale: 0.5, cabinX: 0.8
    },

    microTruckLux: {
        maxSpeed: 28,
        accel: 10.4,
        grip: 5.5,
        turn: 2.4,
        hp: 330,
        length: 4.2,
        width: 1.85,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.5, cabinScale: 0.5, cabinX: 0.7
    },

    // Panel van / delivery
    van: {
        maxSpeed: 24,
        accel: 8.5,
        grip: 5.2,
        turn: 1.8,
        hp: 280,
        length: 5.2,
        width: 2.0,
        colors: [0xf8fafc, 0x94a3b8, 0x2563eb],
        bodyH: 1.9, cabinScale: 0.9, cabinX: -0.9
    },

    // Compact cars
    compact: {
        maxSpeed: 32,
        accel: 12,
        grip: 4.8,
        turn: 2.3,
        hp: 220,
        length: 4.2,
        width: 1.8,
        colors: [0xFFFFFF, 0xFF0000, 0x0000FF, 0x808080, 0x000000]
    },
    
    // Hatchback
    // Stretch luxury hatchback (long premium hatch)
    // Stretch mini hatchback (long compact hatch)
    stretchHatchMini: {
        maxSpeed: 30,
        accel: 11.6,
        grip: 5.7,
        turn: 2.6,
        hp: 335,
        length: 4.7,
        width: 1.88,
        colors: [0x0ea5e9, 0xf8fafc, 0x111827],
        bodyH: 1.38, cabinScale: 0.56, cabinX: -0.5
    },

    stretchHatchLux: {
        maxSpeed: 32,
        accel: 12.4,
        grip: 5.8,
        turn: 2.6,
        hp: 350,
        length: 4.9,
        width: 1.9,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.35, cabinScale: 0.58, cabinX: -0.5
    },

    // Luxury cargo hatchback (premium panel hatch)
    // Mini cargo hatchback (compact panel hatch)
    cargoHatchMini: {
        maxSpeed: 29,
        accel: 11.2,
        grip: 5.6,
        turn: 2.5,
        hp: 325,
        length: 4.5,
        width: 1.88,
        colors: [0xef4444, 0xf8fafc, 0x111827],
        bodyH: 1.4, cabinScale: 0.54, cabinX: -0.5
    },

    cargoHatchLux: {
        maxSpeed: 30,
        accel: 11.4,
        grip: 5.7,
        turn: 2.5,
        hp: 345,
        length: 4.8,
        width: 1.92,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.42, cabinScale: 0.56, cabinX: -0.5
    },

    hatchback: {
        maxSpeed: 33,
        accel: 12.5,
        grip: 5.0,
        turn: 2.4,
        hp: 240,
        length: 4.3,
        width: 1.85,
        colors: [0xf97316, 0x22c55e, 0x3b82f6, 0xeab308],
        bodyH: 1.15, cabinScale: 0.55, cabinX: -0.35
    },

    // Police car - Singapore Police Force
    singaporePolice: {
        maxSpeed: 35,
        accel: 13.5,
        grip: 5.0,
        turn: 2.4,
        hp: 280,
        length: 4.6,
        width: 1.95,
        colors: [0xFFFFFF],
        isPolice: true,
        police: true
    },
    
    // Ambulance
    singaporeAmbulance: {
        maxSpeed: 27,
        accel: 8.5,
        grip: 5.6,
        turn: 1.8,
        hp: 335,
        length: 5.3,
        width: 2.15,
        colors: [0xFFFFFF],
        isAmbulance: true
    },
    
    // Bus (SBS Transit style)
    cityBus: {
        maxSpeed: 22,
        accel: 6.5,
        grip: 6.5,
        turn: 1.4,
        hp: 600,
        length: 12.0,
        width: 2.5,
        colors: [0xFFFFFF, 0xFF0000, 0x000080],
        isBus: true
    },
    
    // Minibus (small shuttle bus)
    minibus: {
        maxSpeed: 25,
        accel: 8.2,
        grip: 5.8,
        turn: 1.9,
        hp: 390,
        length: 7.2,
        width: 2.2,
        colors: [0x14b8a6, 0xf8fafc, 0x2563eb],
        isBus: true,
        bodyH: 2.0
    },

    // Tour coach
    tourBus: {
        maxSpeed: 24,
        accel: 7.0,
        grip: 6.2,
        turn: 1.4,
        hp: 560,
        length: 10.5,
        width: 2.5,
        colors: [0xf8fafc, 0x38bdf8, 0xf59e0b],
        isBus: true,
        bodyH: 2.3
    },

    // Double-decker bus (iconic SG)
    doubleDecker: {
        maxSpeed: 21,
        accel: 6.2,
        grip: 6.5,
        turn: 1.3,
        hp: 650,
        length: 11.0,
        width: 2.55,
        colors: [0xdc2626, 0xf8fafc, 0x2563eb],
        isBus: true,
        bodyH: 2.7
    },

    // School bus (tall yellow)
    schoolBus: {
        maxSpeed: 20,
        accel: 6.0,
        grip: 6.0,
        turn: 1.3,
        hp: 520,
        length: 9.5,
        width: 2.4,
        colors: [0xfacc15, 0xf59e0b],
        isBus: true,
        bodyH: 2.1
    },

    // Luxury cargo truck (premium box truck)
    cargoTruckLux: {
        maxSpeed: 25,
        accel: 8.4,
        grip: 5.6,
        turn: 1.8,
        hp: 440,
        length: 7.6,
        width: 2.4,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 2.4, cabinScale: 0.36, cabinX: 2.6
    },

    // Panel truck (cab-forward box truck)
    panelTruck: {
        maxSpeed: 24,
        accel: 8.0,
        grip: 5.5,
        turn: 1.8,
        hp: 400,
        length: 7.4,
        width: 2.35,
        colors: [0xf8fafc, 0xf97316, 0x94a3b8],
        bodyH: 2.3, cabinScale: 0.35, cabinX: 2.6
    },

    // Camper truck (box camper conversion)
    camperTruck: {
        maxSpeed: 23,
        accel: 8.0,
        grip: 5.4,
        turn: 1.8,
        hp: 410,
        length: 7.0,
        width: 2.35,
        colors: [0xf8fafc, 0xf97316, 0x0ea5e9],
        bodyH: 2.35, cabinScale: 0.35, cabinX: 2.4
    },

    // Monster truck ( oversized stance, tall cabin )
    monsterTruck: {
        maxSpeed: 26,
        accel: 9.5,
        grip: 5.4,
        turn: 1.7,
        hp: 520,
        length: 6.2,
        width: 2.5,
        colors: [0x111827, 0xdc2626, 0xf97316],
        bodyH: 2.0, cabinScale: 0.45, cabinX: -0.8
    },

    // Armored cash truck
    armoredTruck: {
        maxSpeed: 23,
        accel: 7.6,
        grip: 5.6,
        turn: 1.7,
        hp: 460,
        length: 7.8,
        width: 2.45,
        colors: [0x374151, 0x1e3a8a, 0x111827],
        bodyH: 2.15, cabinScale: 0.4, cabinX: 2.4
    },

    // Kei truck (tiny work pickup)
    keiTruck: {
        maxSpeed: 27,
        accel: 10.5,
        grip: 5.4,
        turn: 2.4,
        hp: 190,
        length: 3.4,
        width: 1.55,
        colors: [0xf8fafc, 0x2563eb, 0x94a3b8],
        bodyH: 1.35, cabinScale: 0.42, cabinX: 0.7
    },

    // Tanker truck (fuel bowser)
    tankerTruck: {
        maxSpeed: 23,
        accel: 7.8,
        grip: 5.6,
        turn: 1.7,
        hp: 450,
        length: 7.8,
        width: 2.45,
        colors: [0xf8fafc, 0xdc2626, 0x94a3b8],
        bodyH: 2.2, cabinScale: 0.38, cabinX: 2.6
    },

    // Mini tow truck (compact recovery)
    towTruckMini: {
        maxSpeed: 25,
        accel: 9.0,
        grip: 5.6,
        turn: 2.0,
        hp: 370,
        length: 5.2,
        width: 2.1,
        colors: [0xfacc15, 0xf8fafc, 0x111827],
        bodyH: 1.5, cabinScale: 0.42, cabinX: 1.6
    },

    // Stretch luxury truck (long premium pickup)
    stretchTruckLux: {
        maxSpeed: 30,
        accel: 11.2,
        grip: 5.7,
        turn: 2.1,
        hp: 395,
        length: 5.9,
        width: 2.1,
        colors: [0x111827, 0xd4af37, 0xf5f0e1],
        bodyH: 1.55, cabinScale: 0.5, cabinX: -0.9
    },

    // Stretch mini truck (long-bed kei pickup)
    stretchTruckMini: {
        maxSpeed: 28,
        accel: 10.2,
        grip: 5.6,
        turn: 2.3,
        hp: 320,
        length: 4.9,
        width: 1.9,
        colors: [0x365314, 0xf8fafc, 0x111827],
        bodyH: 1.5, cabinScale: 0.44, cabinX: 0.9
    },

    // Tow truck (flatbed carrier)
    // Mini cargo truck (compact box truck)
    cargoTruckMini: {
        maxSpeed: 27,
        accel: 9.8,
        grip: 5.4,
        turn: 2.0,
        hp: 340,
        length: 5.4,
        width: 2.0,
        colors: [0xf8fafc, 0x2563eb, 0x111827],
        bodyH: 1.9, cabinScale: 0.5, cabinX: 1.2
    },

    towTruck: {
        maxSpeed: 24,
        accel: 7.8,
        grip: 5.6,
        turn: 1.7,
        hp: 420,
        length: 7.6,
        width: 2.4,
        colors: [0xfacc15, 0x111827, 0xdc2626],
        bodyH: 1.35, cabinScale: 0.42, cabinX: 2.2
    },

    // Garbage / refuse truck (tall box body, beacon lights)
    garbageTruck: {
        maxSpeed: 22,
        accel: 6.8,
        grip: 5.8,
        turn: 1.5,
        hp: 440,
        length: 8.6,
        width: 2.5,
        colors: [0x16a34a, 0x64748b, 0x0f766e],
        bodyH: 2.3, cabinScale: 0.38, cabinX: 2.6,
        roofLights: true
    },

    // Safari tour truck (open-top, tall)
    safariTruck: {
        maxSpeed: 24,
        accel: 8.2,
        grip: 5.6,
        turn: 1.8,
        hp: 330,
        length: 6.4,
        width: 2.2,
        colors: [0x365314, 0xf8fafc, 0xb45309],
        bodyH: 1.7, cabinScale: 0.5, cabinX: -1.2
    },

    // Mini fire truck (compact rescue)
    fireTruckMini: {
        maxSpeed: 26,
        accel: 8.8,
        grip: 5.8,
        turn: 1.9,
        hp: 380,
        length: 5.4,
        width: 2.15,
        colors: [0xdc2626, 0xf8fafc],
        bodyH: 2.0, cabinScale: 0.4, cabinX: 1.8,
        roofLights: true
    },

    // Fire truck (roof light bar, front cab)
    fireTruck: {
        maxSpeed: 25,
        accel: 7.5,
        grip: 6.0,
        turn: 1.6,
        hp: 480,
        length: 8.2,
        width: 2.4,
        colors: [0xdc2626, 0xf8fafc],
        bodyH: 2.15, cabinScale: 0.4, cabinX: 2.4,
        roofLights: true
    },

    // Tractor trailer (long-haul tractor unit)
    tractorTrailer: {
        maxSpeed: 24,
        accel: 7.6,
        grip: 5.8,
        turn: 1.6,
        hp: 500,
        length: 8.5,
        width: 2.5,
        colors: [0x16a34a, 0xf8fafc, 0xdc2626],
        bodyH: 1.9, cabinScale: 0.35, cabinX: 2.8
    },

    // Tractor (farm workhorse)
    tractor: {
        maxSpeed: 18,
        accel: 7.0,
        grip: 5.8,
        turn: 1.9,
        hp: 300,
        length: 5.2,
        width: 2.2,
        colors: [0x16a34a, 0xdc2626, 0x2563eb],
        bodyH: 1.7, cabinScale: 0.38, cabinX: 1.6
    },

    // Dune buggy (open beach toy)
    // Luxury mini buggy (premium beach buggy)
    // Mini buggy (compact beach buggy)
    // Luxury micro buggy (premium mini beach buggy)
    // Mini micro buggy (compact mini beach buggy)
    microBuggyMini: {
        maxSpeed: 27,
        accel: 10.8,
        grip: 5.6,
        turn: 2.7,
        hp: 320,
        length: 3.7,
        width: 1.8,
        colors: [0xef4444, 0xf8fafc, 0x111827],
        bodyH: 1.28, cabinScale: 0.42, cabinX: -0.2
    },

    // Luxury micro polaris (premium mini side-by-side)
    // Luxury cargo polaris (premium box-backed side-by-side)
    // Mini cargo polaris (compact box-backed side-by-side)
    cargoPolarisMini: {
        maxSpeed: 27,
        accel: 10.4,
        grip: 5.5,
        turn: 2.4,
        hp: 345,
        length: 4.6,
        width: 1.94,
        colors: [0x14b8a6, 0xf8fafc, 0x111827],
        bodyH: 1.56, cabinScale: 0.47, cabinX: 0.6
    },

    cargoPolarisLux: {
        maxSpeed: 29,
        accel: 11.2,
        grip: 5.7,
        turn: 2.4,
        hp: 375,
        length: 4.8,
        width: 1.98,
        colors: [0xd4af37, 0xf8fafc, 0x111827],
        bodyH: 1.58, cabinScale: 0.48, cabinX: 0.6
    },

    // Mini micro polaris (compact mini side-by-side)
    // Luxury mini polaris (premium compact side-by-side)
    // Luxury buggy max (premium flagship beach buggy)
    // Mini polaris max 2 (compact flagship side-by-side, purple edition)
    // Midi polaris max (mid flagship side-by-side)
    // Midi buggy max 2 (mid flagship beach buggy, gold edition)
    // Midi buggy max 3 (mid flagship beach buggy, red edition)
    // Luxury buggy max 3 (premium flagship beach buggy, crimson edition)
    buggyMaxLux3: {
        maxSpeed: 34,
        accel: 12.8,
        grip: 6.0,
        turn: 2.5,
        hp: 435,
        length: 4.7,
        width: 1.98,
        colors: [0x7c1d1d, 0xd4af37, 0xf8fafc],
        bodyH: 1.44, cabinScale: 0.44, cabinX: -0.3
    },

    // Midi buggy max 4 (mid flagship beach buggy, blue edition)
    // Midi buggy max 5 (mid flagship beach buggy, purple edition)
    // Midi buggy max 6 (mid flagship beach buggy, crimson edition)
    buggyMaxMidi6: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.6,
        hp: 435,
        length: 4.6,
        width: 1.94,
        colors: [0x7c1d1d, 0xf8fafc, 0x111827],
        bodyH: 1.44, cabinScale: 0.44, cabinX: -0.3
    },

    buggyMaxMidi5: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.6,
        hp: 430,
        length: 4.6,
        width: 1.94,
        colors: [0x7c3aed, 0xf8fafc, 0x111827],
        bodyH: 1.44, cabinScale: 0.44, cabinX: -0.3
    },

    buggyMaxMidi4: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.6,
        hp: 425,
        length: 4.6,
        width: 1.94,
        colors: [0x0ea5e9, 0xf8fafc, 0x111827],
        bodyH: 1.44, cabinScale: 0.44, cabinX: -0.3
    },

    buggyMaxMidi3: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.6,
        hp: 420,
        length: 4.6,
        width: 1.94,
        colors: [0x7c1d1d, 0xf8fafc, 0x111827],
        bodyH: 1.44, cabinScale: 0.44, cabinX: -0.3
    },

    buggyMaxMidi2: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.6,
        hp: 415,
        length: 4.6,
        width: 1.94,
        colors: [0xd4af37, 0xf8fafc, 0x111827],
        bodyH: 1.44, cabinScale: 0.44, cabinX: -0.3
    },

    polarisMaxMidi2: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.5,
        hp: 410,
        length: 4.6,
        width: 1.94,
        colors: [0x7c1d1d, 0xf8fafc, 0x111827],
        bodyH: 1.46, cabinScale: 0.46, cabinX: -0.3
    },

    polarisMaxMini2: {
        maxSpeed: 31,
        accel: 12.0,
        grip: 5.9,
        turn: 2.6,
        hp: 400,
        length: 4.4,
        width: 1.92,
        colors: [0x7c3aed, 0xf8fafc, 0x111827],
        bodyH: 1.44, cabinScale: 0.45, cabinX: -0.3
    },

    buggyMaxLux: {
        maxSpeed: 32,
        accel: 12.0,
        grip: 5.8,
        turn: 2.5,
        hp: 400,
        length: 4.3,
        width: 1.92,
        colors: [0xd4af37, 0x7c1d1d, 0xf8fafc],
        bodyH: 1.38, cabinScale: 0.44, cabinX: -0.3
    },

    miniPolarisLux: {
        maxSpeed: 30,
        accel: 11.4,
        grip: 5.7,
        turn: 2.5,
        hp: 365,
        length: 4.3,
        width: 1.9,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.4, cabinScale: 0.46, cabinX: -0.3
    },

    microPolarisMini: {
        maxSpeed: 28,
        accel: 11.2,
        grip: 5.7,
        turn: 2.6,
        hp: 335,
        length: 3.9,
        width: 1.84,
        colors: [0xef4444, 0xf8fafc, 0x111827],
        bodyH: 1.32, cabinScale: 0.44, cabinX: -0.3
    },

    microPolarisLux: {
        maxSpeed: 30,
        accel: 11.6,
        grip: 5.8,
        turn: 2.5,
        hp: 370,
        length: 4.1,
        width: 1.9,
        colors: [0xd4af37, 0xf8fafc, 0x111827],
        bodyH: 1.35, cabinScale: 0.45, cabinX: -0.3
    },

    microBuggyLux: {
        maxSpeed: 29,
        accel: 11.2,
        grip: 5.7,
        turn: 2.6,
        hp: 345,
        length: 3.8,
        width: 1.84,
        colors: [0xd4af37, 0xf8fafc, 0x111827],
        bodyH: 1.3, cabinScale: 0.43, cabinX: -0.2
    },

    // Mini cargo buggy (compact box-backed buggy)
    // Luxury cargo buggy (premium box-backed buggy)
    cargoBuggyLux: {
        maxSpeed: 28,
        accel: 10.6,
        grip: 5.6,
        turn: 2.5,
        hp: 355,
        length: 4.4,
        width: 1.95,
        colors: [0xd4af37, 0xf8fafc, 0x111827],
        bodyH: 1.6, cabinScale: 0.47, cabinX: -0.4
    },

    cargoBuggyMini: {
        maxSpeed: 25,
        accel: 10.0,
        grip: 5.4,
        turn: 2.5,
        hp: 315,
        length: 4.2,
        width: 1.9,
        colors: [0x14b8a6, 0xf8fafc, 0x111827],
        bodyH: 1.55, cabinScale: 0.46, cabinX: -0.4
    },

    miniBuggyMini: {
        maxSpeed: 26,
        accel: 10.4,
        grip: 5.5,
        turn: 2.6,
        hp: 300,
        length: 3.5,
        width: 1.76,
        colors: [0x14b8a6, 0xf8fafc, 0x111827],
        bodyH: 1.22, cabinScale: 0.41, cabinX: -0.2
    },

    miniBuggyLux: {
        maxSpeed: 28,
        accel: 10.8,
        grip: 5.6,
        turn: 2.6,
        hp: 330,
        length: 3.6,
        width: 1.8,
        colors: [0xf97316, 0xf8fafc, 0x111827],
        bodyH: 1.25, cabinScale: 0.42, cabinX: -0.2
    },

    // Stretch luxury buggy (long premium beach buggy)
    // Stretch mini buggy (long compact beach buggy)
    // Stretch mini polaris (long compact side-by-side)
    // Stretch luxury polaris (long premium side-by-side)
    // Mini polaris max (compact flagship side-by-side)
    // Luxury polaris max (premium flagship side-by-side)
    polarisMaxLux: {
        maxSpeed: 34,
        accel: 12.8,
        grip: 6.0,
        turn: 2.5,
        hp: 430,
        length: 4.9,
        width: 2.0,
        colors: [0xd4af37, 0xf8fafc, 0x111827],
        bodyH: 1.52, cabinScale: 0.47, cabinX: -0.3
    },

    polarisMaxMini: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.5,
        hp: 405,
        length: 4.5,
        width: 1.94,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bodyH: 1.45, cabinScale: 0.46, cabinX: -0.3
    },

    // Mini polaris max (compact flagship side-by-side)
    // Luxury mini polaris max (premium compact side-by-side)
    // Luxury polaris max 2 (premium flagship side-by-side)
    polarisMaxLux2: {
        maxSpeed: 35,
        accel: 13.0,
        grip: 6.0,
        turn: 2.5,
        hp: 445,
        length: 4.9,
        width: 2.0,
        colors: [0xd4af37, 0x7c1d1d, 0xf8fafc],
        bodyH: 1.52, cabinScale: 0.47, cabinX: -0.3
    },

    miniPolarisMaxLux: {
        maxSpeed: 33,
        accel: 12.6,
        grip: 6.0,
        turn: 2.5,
        hp: 420,
        length: 4.7,
        width: 1.96,
        colors: [0xd4af37, 0xf8fafc, 0x111827],
        bodyH: 1.5, cabinScale: 0.46, cabinX: -0.3
    },

    // Mini buggy max 2 (compact flagship beach buggy, teal edition)
    // Luxury buggy max 2 (premium flagship beach buggy, gold edition)
    buggyMaxLux2: {
        maxSpeed: 33,
        accel: 12.4,
        grip: 5.9,
        turn: 2.5,
        hp: 420,
        length: 4.5,
        width: 1.95,
        colors: [0xd4af37, 0xf8fafc, 0x111827],
        bodyH: 1.42, cabinScale: 0.44, cabinX: -0.3
    },

    // Midi buggy max (mid flagship beach buggy)
    // Midi polaris max 3 (mid flagship side-by-side, purple edition)
    // Luxury polaris max 3 (premium flagship side-by-side)
    polarisMaxLux3: {
        maxSpeed: 35,
        accel: 13.0,
        grip: 6.0,
        turn: 2.5,
        hp: 450,
        length: 4.9,
        width: 2.0,
        colors: [0xd4af37, 0x7c1d1d, 0xf8fafc],
        bodyH: 1.52, cabinScale: 0.47, cabinX: -0.3
    },

    // Midi polaris max 4 (mid flagship side-by-side, teal edition)
    // Midi polaris max 5 (mid flagship side-by-side, blue edition)
    // Midi polaris max 6 (mid flagship side-by-side, orange edition)
    polarisMaxMidi6: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.5,
        hp: 430,
        length: 4.6,
        width: 1.94,
        colors: [0xf97316, 0xf8fafc, 0x111827],
        bodyH: 1.46, cabinScale: 0.46, cabinX: -0.3
    },

    polarisMaxMidi5: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.5,
        hp: 425,
        length: 4.6,
        width: 1.94,
        colors: [0x0ea5e9, 0xf8fafc, 0x111827],
        bodyH: 1.46, cabinScale: 0.46, cabinX: -0.3
    },

    polarisMaxMidi4: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.5,
        hp: 420,
        length: 4.6,
        width: 1.94,
        colors: [0x14b8a6, 0xf8fafc, 0x111827],
        bodyH: 1.46, cabinScale: 0.46, cabinX: -0.3
    },

    polarisMaxMidi3: {
        maxSpeed: 32,
        accel: 12.2,
        grip: 5.9,
        turn: 2.5,
        hp: 415,
        length: 4.6,
        width: 1.94,
        colors: [0x7c3aed, 0xf8fafc, 0x111827],
        bodyH: 1.46, cabinScale: 0.46, cabinX: -0.3
    },

    buggyMaxMidi: {
        maxSpeed: 31,
        accel: 12.0,
        grip: 5.9,
        turn: 2.6,
        hp: 405,
        length: 4.5,
        width: 1.94,
        colors: [0x0ea5e9, 0xf8fafc, 0x111827],
        bodyH: 1.42, cabinScale: 0.44, cabinX: -0.3
    },

    buggyMaxMini2: {
        maxSpeed: 30,
        accel: 11.8,
        grip: 5.9,
        turn: 2.6,
        hp: 390,
        length: 4.3,
        width: 1.9,
        colors: [0x14b8a6, 0xf8fafc, 0x111827],
        bodyH: 1.36, cabinScale: 0.43, cabinX: -0.3
    },

    buggyMaxMini: {
        maxSpeed: 31,
        accel: 12.0,
        grip: 5.9,
        turn: 2.6,
        hp: 395,
        length: 4.4,
        width: 1.92,
        colors: [0x7c3aed, 0xf8fafc, 0x111827],
        bodyH: 1.44, cabinScale: 0.45, cabinX: -0.3
    },

    stretchPolarisLux: {
        maxSpeed: 31,
        accel: 11.8,
        grip: 5.8,
        turn: 2.5,
        hp: 395,
        length: 5.0,
        width: 1.98,
        colors: [0xd4af37, 0xf8fafc, 0x111827],
        bodyH: 1.48, cabinScale: 0.45, cabinX: -0.3
    },

    stretchPolarisMini: {
        maxSpeed: 28,
        accel: 10.8,
        grip: 5.7,
        turn: 2.5,
        hp: 340,
        length: 4.6,
        width: 1.92,
        colors: [0x14b8a6, 0xf8fafc, 0x111827],
        bodyH: 1.42, cabinScale: 0.44, cabinX: -0.3
    },

    stretchBuggyMini: {
        maxSpeed: 28,
        accel: 11.0,
        grip: 5.7,
        turn: 2.6,
        hp: 340,
        length: 4.2,
        width: 1.92,
        colors: [0x14b8a6, 0xf8fafc, 0x111827],
        bodyH: 1.38, cabinScale: 0.43, cabinX: -0.3
    },

    stretchBuggyLux: {
        maxSpeed: 31,
        accel: 11.6,
        grip: 5.8,
        turn: 2.5,
        hp: 380,
        length: 4.4,
        width: 1.95,
        colors: [0xf97316, 0xf8fafc, 0x111827],
        bodyH: 1.4, cabinScale: 0.44, cabinX: -0.3
    },

    duneBuggy: {
        maxSpeed: 34,
        accel: 14,
        grip: 5.6,
        turn: 2.9,
        hp: 290,
        length: 3.6,
        width: 1.8,
        colors: [0xf97316, 0x111827, 0x22d3ee],
        bodyH: 0.95, cabinScale: 0.3, cabinX: -0.6,
        convertible: true
    },

    // Golf cart (tiny open buggy)
    golfCart: {
        maxSpeed: 17,
        accel: 8,
        grip: 5.4,
        turn: 3.0,
        hp: 110,
        length: 2.2,
        width: 1.2,
        colors: [0xf8fafc, 0x16a34a, 0xef4444],
        bodyH: 0.85, cabinScale: 0.3, cabinX: -0.3,
        convertible: true
    },

    // Ice-cream pushcart (tiny vendor trike)
    iceCreamCart: {
        maxSpeed: 13,
        accel: 6,
        grip: 4.4,
        turn: 3.2,
        hp: 70,
        length: 1.9,
        width: 0.95,
        colors: [0xfbcfe8, 0xf8fafc, 0xbfdbfe],
        bike: true
    },

    // Cargo trike (box-front delivery trike)
    cargoTrike: {
        maxSpeed: 20,
        accel: 8.5,
        grip: 4.8,
        turn: 3.0,
        hp: 140,
        length: 2.6,
        width: 1.25,
        colors: [0xf8fafc, 0xf97316, 0x22c55e],
        bike: true
    },

    // Sidecar motorcycle
    sidecarBike: {
        maxSpeed: 29,
        accel: 10.5,
        grip: 5.0,
        turn: 3.0,
        hp: 170,
        length: 2.6,
        width: 1.35,
        colors: [0xdc2626, 0x111827, 0xf5f0e1],
        bike: true
    },

    // Sports bike (naked cafe racer)
    sportsBike: {
        maxSpeed: 38,
        accel: 13.5,
        grip: 5.6,
        turn: 3.1,
        hp: 260,
        length: 2.2,
        width: 0.7,
        colors: [0x22d3ee, 0x111827, 0xdc2626],
        bike: true
    },

    // Electric scooter (PMD)
    electricScooter: {
        maxSpeed: 22,
        accel: 9,
        grip: 4.8,
        turn: 3.2,
        hp: 90,
        length: 1.7,
        width: 0.55,
        colors: [0x14b8a6, 0x111827, 0xf8fafc],
        bike: true
    },

    // Police motorcycle
    policeBike: {
        maxSpeed: 36,
        accel: 13,
        grip: 5.4,
        turn: 3.0,
        hp: 280,
        length: 2.3,
        width: 0.75,
        colors: [0x2563eb, 0xf8fafc, 0xfacc15],
        bike: true
    },

    // Fire motorcycle
    fireBike: {
        maxSpeed: 35,
        accel: 12.5,
        grip: 5.4,
        turn: 3.0,
        hp: 250,
        length: 2.3,
        width: 0.72,
        colors: [0xdc2626, 0xf8fafc],
        bike: true
    },

    // Mini bike (tiny moped)
    miniBike: {
        maxSpeed: 24,
        accel: 10,
        grip: 4.9,
        turn: 3.1,
        hp: 130,
        length: 1.8,
        width: 0.6,
        colors: [0xa7f3d0, 0xf5f0e1, 0xf9a8d4],
        bike: true
    },

    // Retro motorcycle (vintage roadster bike)
    retroBike: {
        maxSpeed: 33,
        accel: 11.5,
        grip: 5.3,
        turn: 3.0,
        hp: 220,
        length: 2.2,
        width: 0.68,
        colors: [0xf5f0e1, 0x7c2d12, 0x365314],
        bike: true
    },

    // Cargo bike (box-front weekday load bike)
    cargoBike: {
        maxSpeed: 21,
        accel: 8.5,
        grip: 4.8,
        turn: 3.1,
        hp: 150,
        length: 2.5,
        width: 1.1,
        colors: [0xf97316, 0xf8fafc, 0x22c55e],
        bike: true
    },

    // Luxury motorcycle (premium tourer)
    luxuryBike: {
        maxSpeed: 39,
        accel: 14,
        grip: 5.7,
        turn: 3.0,
        hp: 300,
        length: 2.4,
        width: 0.78,
        colors: [0x111827, 0xf59e0b, 0xf8fafc],
        bike: true
    },

    // Tow bike (recovery motorcycle)
    towBike: {
        maxSpeed: 30,
        accel: 11,
        grip: 5.2,
        turn: 3.0,
        hp: 230,
        length: 2.4,
        width: 0.8,
        colors: [0xfacc15, 0x111827, 0xf8fafc],
        bike: true
    },

    // Stretch bike (long-wheelbase motorcycle)
    // Stretch luxury bike (long premium motorcycle)
    // Stretch mini bike (long compact motorcycle)
    stretchBikeMini: {
        maxSpeed: 30,
        accel: 11.4,
        grip: 5.3,
        turn: 3.0,
        hp: 220,
        length: 2.5,
        width: 0.72,
        colors: [0xef4444, 0x111827, 0xf8fafc],
        bike: true
    },

    stretchBikeLux: {
        maxSpeed: 33,
        accel: 12.0,
        grip: 5.4,
        turn: 2.9,
        hp: 245,
        length: 2.6,
        width: 0.75,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bike: true
    },

    stretchBike: {
        maxSpeed: 34,
        accel: 12,
        grip: 5.3,
        turn: 2.9,
        hp: 240,
        length: 2.7,
        width: 0.72,
        colors: [0x111827, 0xdc2626, 0xf5f0e1],
        bike: true
    },

    // Luxury cargo bike (premium box trike)
    // Mini cargo bike (compact box trike)
    cargoBikeMini: {
        maxSpeed: 22,
        accel: 9.0,
        grip: 5.0,
        turn: 3.0,
        hp: 175,
        length: 2.6,
        width: 1.1,
        colors: [0x0ea5e9, 0xf8fafc, 0x111827],
        bike: true
    },

    cargoBikeLux: {
        maxSpeed: 23,
        accel: 9.2,
        grip: 5.0,
        turn: 3.0,
        hp: 190,
        length: 2.7,
        width: 1.15,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bike: true
    },

    // Luxury micro bike (premium mini motorcycle)
    // Mini micro bike (compact tiny motorcycle)
    microBikeMini: {
        maxSpeed: 26,
        accel: 10.6,
        grip: 5.1,
        turn: 3.2,
        hp: 180,
        length: 2.0,
        width: 0.65,
        colors: [0x38bdf8, 0x111827, 0xf8fafc],
        bike: true
    },

    // Luxury mini bike (premium compact motorcycle)
    // Mini bike (compact motorcycle)
    miniBikeMini: {
        maxSpeed: 25,
        accel: 10.3,
        grip: 5.1,
        turn: 3.2,
        hp: 170,
        length: 1.9,
        width: 0.62,
        colors: [0x14b8a6, 0xf8fafc, 0x111827],
        bike: true
    },

    miniBikeLux: {
        maxSpeed: 31,
        accel: 11.8,
        grip: 5.3,
        turn: 3.1,
        hp: 235,
        length: 2.3,
        width: 0.72,
        colors: [0x111827, 0xd4af37, 0xf8fafc],
        bike: true
    },

    microBikeLux: {
        maxSpeed: 30,
        accel: 11.5,
        grip: 5.2,
        turn: 3.1,
        hp: 210,
        length: 2.1,
        width: 0.68,
        colors: [0xd4af37, 0x111827, 0xf8fafc],
        bike: true
    },

    // Pedicab (three-wheeler cycle taxi)
    pedicab: {
        maxSpeed: 16,
        accel: 7,
        grip: 4.6,
        turn: 3.2,
        hp: 90,
        length: 2.4,
        width: 1.1,
        colors: [0xef4444, 0x22c55e, 0x3b82f6],
        bike: true
    },

    // Courier motorcycle (delivery top box)
    motorcycleCourier: {
        maxSpeed: 32,
        accel: 11.5,
        grip: 5.0,
        turn: 3.0,
        hp: 160,
        length: 2.3,
        width: 0.7,
        colors: [0x22c55e, 0xf97316, 0xffcc00],
        bike: true
    },

    // Scooter (tiny two-wheeler)
    scooter: {
        maxSpeed: 30,
        accel: 11,
        grip: 5.0,
        turn: 3.0,
        hp: 120,
        length: 2.0,
        width: 0.65,
        colors: [0xfbcfe8, 0x7dd3fc, 0xfef08a, 0xf8fafc],
        bike: true
    },

    // Motorcycle (common)
    singaporeMotorcycle: {
        maxSpeed: 48,
        accel: 22,
        grip: 2.9,
        turn: 3.2,
        hp: 180,
        length: 2.1,
        width: 0.7,
        colors: [0x000000, 0xFF0000, 0xFFFFFF, 0x000080],
        bike: true
    },

    // Classic jeep (vintage 4x4)
    classicJeep: {
        maxSpeed: 26,
        accel: 9.0,
        grip: 5.9,
        turn: 2.0,
        hp: 290,
        length: 4.3,
        width: 1.9,
        colors: [0xf5f0e1, 0x365314, 0x7f1d1d],
        bodyH: 1.25, cabinScale: 0.42, cabinX: -0.5
    },

    // Safari jeep (long-wheelbase tourer)
    safariJeep: {
        maxSpeed: 27,
        accel: 10,
        grip: 6.0,
        turn: 2.0,
        hp: 320,
        length: 4.9,
        width: 2.0,
        colors: [0xf59e0b, 0x365314, 0xf8fafc],
        bodyH: 1.3, cabinScale: 0.44, cabinX: -0.7
    },

    // Jeep pickup (long-bed 4x4)
    jeepPickup: {
        maxSpeed: 28,
        accel: 10.2,
        grip: 6.0,
        turn: 2.1,
        hp: 320,
        length: 4.9,
        width: 2.0,
        colors: [0x365314, 0xf8fafc, 0x78716c],
        bodyH: 1.3, cabinScale: 0.44, cabinX: -0.9
    },

    // Fire patrol jeep (roof light bar)
    fireJeep: {
        maxSpeed: 29,
        accel: 10.5,
        grip: 6.0,
        turn: 2.1,
        hp: 330,
        length: 4.6,
        width: 2.0,
        colors: [0xdc2626, 0xf8fafc],
        bodyH: 1.3, cabinScale: 0.44, cabinX: -0.7,
        roofLights: true
    },

    // Mini jeep (tiny 4x4)
    miniJeep: {
        maxSpeed: 26,
        accel: 10,
        grip: 5.8,
        turn: 2.5,
        hp: 220,
        length: 3.4,
        width: 1.7,
        colors: [0xdc2626, 0xfacc15, 0x2563eb],
        bodyH: 1.15, cabinScale: 0.48, cabinX: -0.3
    },

    // Box jeep (square-body 4x4)
    boxJeep: {
        maxSpeed: 27,
        accel: 9.6,
        grip: 5.9,
        turn: 2.1,
        hp: 315,
        length: 4.5,
        width: 1.95,
        colors: [0x365314, 0xf8fafc, 0x111827],
        bodyH: 1.45, cabinScale: 0.5, cabinX: -0.6
    },

    // Van jeep (SUV-van hybrid)
    vanJeep: {
        maxSpeed: 28,
        accel: 10.2,
        grip: 5.8,
        turn: 2.1,
        hp: 335,
        length: 4.7,
        width: 2.0,
        colors: [0x365314, 0xf8fafc, 0x78716c],
        bodyH: 1.55, cabinScale: 0.52, cabinX: -0.8
    },

    // Camper jeep (roof-box overlander)
    camperJeep: {
        maxSpeed: 27,
        accel: 9.8,
        grip: 5.9,
        turn: 2.1,
        hp: 335,
        length: 4.9,
        width: 2.0,
        colors: [0x365314, 0xf8fafc, 0xf59e0b],
        bodyH: 1.7, cabinScale: 0.48, cabinX: -0.9
    },

    // Luxury cargo jeep (premium wagon 4x4)
    cargoJeepLux: {
        maxSpeed: 29,
        accel: 10.6,
        grip: 6.0,
        turn: 2.1,
        hp: 365,
        length: 5.4,
        width: 2.05,
        colors: [0x111827, 0xd4af37, 0x365314],
        bodyH: 1.65, cabinScale: 0.52, cabinX: -0.9
    },

    // Cargo jeep (box-backed 4x4)
    // Mini cargo jeep (compact box-backed 4x4)
    cargoJeepMini: {
        maxSpeed: 27,
        accel: 10.0,
        grip: 5.8,
        turn: 2.3,
        hp: 315,
        length: 4.3,
        width: 1.85,
        colors: [0xf97316, 0xf8fafc, 0x111827],
        bodyH: 1.55, cabinScale: 0.48, cabinX: -0.7
    },

    cargoJeep: {
        maxSpeed: 27,
        accel: 9.8,
        grip: 5.9,
        turn: 2.0,
        hp: 325,
        length: 5.0,
        width: 2.0,
        colors: [0x365314, 0xf59e0b, 0xf8fafc],
        bodyH: 1.6, cabinScale: 0.45, cabinX: -0.9
    },

    // Sports jeep (street-tuned 4x4)
    sportsJeep: {
        maxSpeed: 31,
        accel: 11.5,
        grip: 5.9,
        turn: 2.3,
        hp: 360,
        length: 4.6,
        width: 2.0,
        colors: [0xdc2626, 0x111827, 0xf8fafc],
        bodyH: 1.2, cabinScale: 0.46, cabinX: -0.7
    },

    // Luxury jeep (premium 4x4)
    luxuryJeep: {
        maxSpeed: 30,
        accel: 11,
        grip: 6.0,
        turn: 2.2,
        hp: 380,
        length: 4.8,
        width: 2.05,
        colors: [0x111827, 0xf5f0e1, 0x7f1d1d],
        bodyH: 1.4, cabinScale: 0.5, cabinX: -0.8
    },

    // Luxury jeep van (premium wagon)
    luxuryJeepVan: {
        maxSpeed: 29,
        accel: 10.4,
        grip: 5.8,
        turn: 2.1,
        hp: 360,
        length: 5.6,
        width: 2.05,
        colors: [0x111827, 0xf5f0e1, 0x7f1d1d],
        bodyH: 1.8, cabinScale: 0.68, cabinX: -0.9
    },

    // Jeep van (tall wagon 4x4)
    jeepVan: {
        maxSpeed: 29,
        accel: 10.4,
        grip: 5.8,
        turn: 2.1,
        hp: 345,
        length: 5.4,
        width: 2.05,
        colors: [0x365314, 0xf8fafc, 0x78716c],
        bodyH: 1.75, cabinScale: 0.62, cabinX: -0.9
    },

    // Jeep hatch (wagon 4x4)
    jeepHatch: {
        maxSpeed: 29,
        accel: 10.4,
        grip: 5.8,
        turn: 2.3,
        hp: 335,
        length: 4.6,
        width: 1.95,
        colors: [0x365314, 0xf5f0e1, 0x78716c],
        bodyH: 1.3, cabinScale: 0.52, cabinX: -0.4
    },

    // Tow jeep (recovery 4x4)
    towJeep: {
        maxSpeed: 28,
        accel: 10.2,
        grip: 5.9,
        turn: 2.2,
        hp: 345,
        length: 4.7,
        width: 2.0,
        colors: [0xfacc15, 0x111827, 0xf8fafc],
        bodyH: 1.45, cabinScale: 0.48, cabinX: -0.7
    },

    // Retro jeep (vintage 4x4)
    retroJeep: {
        maxSpeed: 27,
        accel: 9.4,
        grip: 5.9,
        turn: 2.1,
        hp: 315,
        length: 4.4,
        width: 1.9,
        colors: [0xf5f0e1, 0x365314, 0x7f1d1d],
        bodyH: 1.3, cabinScale: 0.44, cabinX: -0.5
    },

    // Jeep limo (stretched 4x4)
    jeepLimo: {
        maxSpeed: 29,
        accel: 10.2,
        grip: 5.8,
        turn: 2.0,
        hp: 360,
        length: 5.6,
        width: 2.0,
        colors: [0x111827, 0xf5f0e1, 0x365314],
        bodyH: 1.45, cabinScale: 0.55, cabinX: -0.9
    },

    // Sidecar jeep (wagon 4x4)
    sidecarJeep: {
        maxSpeed: 28,
        accel: 10.0,
        grip: 5.8,
        turn: 2.1,
        hp: 330,
        length: 4.8,
        width: 2.0,
        colors: [0xdc2626, 0xf5f0e1, 0x365314],
        bodyH: 1.35, cabinScale: 0.5, cabinX: -0.7
    },

    // Stretch luxury jeep (long premium wagon)
    stretchJeepLux: {
        maxSpeed: 31,
        accel: 11.0,
        grip: 5.9,
        turn: 2.0,
        hp: 390,
        length: 5.7,
        width: 2.05,
        colors: [0x111827, 0xd4af37, 0xf5f0e1],
        bodyH: 1.6, cabinScale: 0.54, cabinX: -0.9
    },

    // Stretch mini jeep (long compact wagon)
    stretchJeepMini: {
        maxSpeed: 28,
        accel: 10.4,
        grip: 5.8,
        turn: 2.2,
        hp: 330,
        length: 5.0,
        width: 1.92,
        colors: [0x365314, 0xf8fafc, 0x111827],
        bodyH: 1.5, cabinScale: 0.52, cabinX: -0.8
    },

    // Stretch jeep (long-wheelbase wagon)
    stretchJeep: {
        maxSpeed: 28,
        accel: 10.2,
        grip: 5.8,
        turn: 2.0,
        hp: 345,
        length: 5.6,
        width: 2.0,
        colors: [0x111827, 0xf5f0e1, 0x365314],
        bodyH: 1.45, cabinScale: 0.58, cabinX: -0.9
    },

    // Open-top jeep / SUV
    // Luxury micro jeep (premium mini 4x4)
    // Mini micro jeep (compact mini 4x4)
    // Luxury mini jeep (premium compact 4x4)
    // Mini jeep (compact 4x4)
    miniJeepMini: {
        maxSpeed: 27,
        accel: 10.4,
        grip: 5.9,
        turn: 2.4,
        hp: 325,
        length: 4.0,
        width: 1.84,
        colors: [0xf97316, 0xf8fafc, 0x111827],
        bodyH: 1.48, cabinScale: 0.48, cabinX: -0.5
    },

    miniJeepLux: {
        maxSpeed: 30,
        accel: 11.2,
        grip: 6.0,
        turn: 2.4,
        hp: 360,
        length: 4.4,
        width: 1.95,
        colors: [0x111827, 0xd4af37, 0x365314],
        bodyH: 1.55, cabinScale: 0.5, cabinX: -0.6
    },

    microJeepMini: {
        maxSpeed: 27,
        accel: 10.2,
        grip: 5.9,
        turn: 2.4,
        hp: 310,
        length: 3.9,
        width: 1.8,
        colors: [0xf97316, 0xf8fafc, 0x111827],
        bodyH: 1.48, cabinScale: 0.48, cabinX: -0.5
    },

    microJeepLux: {
        maxSpeed: 28,
        accel: 10.6,
        grip: 5.9,
        turn: 2.4,
        hp: 335,
        length: 4.0,
        width: 1.82,
        colors: [0x111827, 0xd4af37, 0x365314],
        bodyH: 1.5, cabinScale: 0.5, cabinX: -0.5
    },

    jeep: {
        maxSpeed: 29,
        accel: 10.5,
        grip: 6.2,
        turn: 2.1,
        hp: 300,
        length: 4.4,
        width: 1.95,
        colors: [0x365314, 0x78716c, 0x1e3a8a],
        bodyH: 1.25, cabinScale: 0.42, cabinX: -0.55
    },

    // Mini limo (compact stretch)
    miniLimo: {
        maxSpeed: 30,
        accel: 10.8,
        grip: 5.4,
        turn: 2.2,
        hp: 335,
        length: 4.6,
        width: 1.9,
        colors: [0x111827, 0xc0c0c0, 0x7f1d1d],
        bodyH: 1.05, cabinScale: 0.55, cabinX: -0.5
    },

    // Stretch limousine
    limousine: {
        maxSpeed: 26, accel: 7, grip: 4.6, turn: 1.2, hp: 380,
        length: 7.6, width: 2.0,
        colors: [0x111827, 0x1f2937, 0x000000],
        bodyH: 1.35
    },

    // Convertible pickup (open-top truck)
    convertiblePickup: {
        maxSpeed: 30,
        accel: 11,
        grip: 5.3,
        turn: 2.2,
        hp: 320,
        length: 5.1,
        width: 2.0,
        colors: [0x0f766e, 0xf8fafc, 0xf59e0b],
        bodyH: 1.0, cabinScale: 0.34, cabinX: -0.8,
        convertible: true
    },

    // Retro pickup (vintage work truck)
    retroTruck: {
        maxSpeed: 28,
        accel: 9.8,
        grip: 5.4,
        turn: 2.1,
        hp: 310,
        length: 5.0,
        width: 2.0,
        colors: [0xf5f0e1, 0xdc2626, 0x365314],
        bodyH: 1.35, cabinScale: 0.42, cabinX: 1.4
    },

    // Sports truck (street pickup)
    sportsTruck: {
        maxSpeed: 32,
        accel: 12,
        grip: 5.6,
        turn: 2.3,
        hp: 380,
        length: 5.2,
        width: 2.05,
        colors: [0xf97316, 0x111827, 0x2563eb],
        bodyH: 1.15, cabinScale: 0.4, cabinX: 1.3
    },

    // Luxury pickup truck (premium street truck)
    luxuryTruck: {
        maxSpeed: 31,
        accel: 11.8,
        grip: 5.7,
        turn: 2.2,
        hp: 395,
        length: 5.3,
        width: 2.1,
        colors: [0x111827, 0xf5f0e1, 0x7f1d1d],
        bodyH: 1.4, cabinScale: 0.42, cabinX: 1.2
    },

    // Luxury mini truck (premium kei pickup)
    luxuryTruckMini: {
        maxSpeed: 29,
        accel: 10.6,
        grip: 5.6,
        turn: 2.3,
        hp: 330,
        length: 4.3,
        width: 1.85,
        colors: [0x111827, 0xf5f0e1, 0xd4af37],
        bodyH: 1.5, cabinScale: 0.44, cabinX: 0.9
    },

    // Pickup truck (cabin forward, open bed behind)
    pickup: {
        maxSpeed: 24, accel: 8, grip: 4.8, turn: 1.7, hp: 300,
        length: 5.2, width: 1.95,
        colors: [0x7f1d1d, 0x374151, 0x1e3a5f],
        bodyH: 1.1, cabinX: -1.1
    },

    // Rally truck (pickup-based desert runner)
    rallyTruck: {
        maxSpeed: 31,
        accel: 11.5,
        grip: 5.8,
        turn: 2.2,
        hp: 390,
        length: 5.4,
        width: 2.1,
        colors: [0x2563eb, 0xf8fafc, 0xdc2626],
        bodyH: 1.5, cabinScale: 0.4, cabinX: 1.2
    },

    // Rally hatch (gravel stance)
    rallyCar: {
        maxSpeed: 36,
        accel: 14,
        grip: 5.9,
        turn: 2.6,
        hp: 360,
        length: 4.2,
        width: 1.9,
        colors: [0xf8fafc, 0x2563eb, 0xdc2626],
        bodyH: 1.05, cabinScale: 0.5, cabinX: -0.4
    },

    // Fire chief coupe (roof light bar)
    fireCoupe: {
        maxSpeed: 40,
        accel: 15,
        grip: 5.9,
        turn: 2.7,
        hp: 400,
        length: 4.4,
        width: 1.9,
        colors: [0xdc2626, 0xf8fafc],
        bodyH: 0.95, cabinScale: 0.42, cabinX: -0.5,
        roofLights: true
    },

    // Retro coupe (vintage closed coupe)
    retroCoupe: {
        maxSpeed: 33,
        accel: 12.5,
        grip: 5.6,
        turn: 2.5,
        hp: 350,
        length: 4.3,
        width: 1.85,
        colors: [0xf5f0e1, 0x7f1d1d, 0x365314],
        bodyH: 1.0, cabinScale: 0.44, cabinX: -0.4
    },

    // Luxury coupe (premium GT)
    luxuryCoupe: {
        maxSpeed: 42,
        accel: 15,
        grip: 5.9,
        turn: 2.6,
        hp: 430,
        length: 4.6,
        width: 1.95,
        colors: [0x111827, 0xf5f0e1, 0x7f1d1d],
        bodyH: 0.92, cabinScale: 0.44, cabinX: -0.5
    },

    // Stretch luxury coupe (long premium GT)
    // Stretch mini coupe (long compact GT)
    stretchCoupeMini: {
        maxSpeed: 34,
        accel: 12.8,
        grip: 5.9,
        turn: 2.7,
        hp: 380,
        length: 4.8,
        width: 1.9,
        colors: [0x7c3aed, 0x111827, 0xf8fafc],
        bodyH: 1.0, cabinScale: 0.45, cabinX: -0.5
    },

    stretchCoupeLux: {
        maxSpeed: 42,
        accel: 15.4,
        grip: 6.0,
        turn: 2.6,
        hp: 455,
        length: 5.3,
        width: 1.98,
        colors: [0x111827, 0xd4af37, 0x7f1d1d],
        bodyH: 0.96, cabinScale: 0.44, cabinX: -0.6
    },

    // Stretch coupe (long GT coupe)
    stretchCoupe: {
        maxSpeed: 41,
        accel: 15,
        grip: 5.9,
        turn: 2.6,
        hp: 420,
        length: 5.2,
        width: 1.95,
        colors: [0x111827, 0x7f1d1d, 0xf5f0e1],
        bodyH: 0.98, cabinScale: 0.46, cabinX: -0.6
    },

    // Low sports car
    sportsCar: {
        maxSpeed: 44, accel: 16, grip: 5.8, turn: 2.6, hp: 420,
        length: 4.4, width: 1.9,
        colors: [0xdc2626, 0xf59e0b, 0x2563eb, 0xf8fafc],
        bodyH: 0.95
    },

    // Open-top convertible
    convertible: {
        maxSpeed: 38, accel: 14, grip: 5.4, turn: 2.4, hp: 340,
        length: 4.6, width: 1.9,
        colors: [0xf8fafc, 0xdc2626, 0xf59e0b, 0x0ea5e9],
        bodyH: 0.85, cabinScale: 0.34, cabinX: -0.7, convertible: true
    },

    // Ice-cream truck (boxy, pastel)
    iceCreamTruck: {
        maxSpeed: 23,
        accel: 8.0,
        grip: 5.4,
        turn: 1.9,
        hp: 260,
        length: 5.6,
        width: 2.1,
        colors: [0xfbcfe8, 0xfef9c3, 0xbfdbfe],
        bodyH: 2.0, cabinScale: 0.85, cabinX: -0.8
    },

    // Box truck / lorry
    truck: {
        maxSpeed: 20, accel: 5, grip: 6.0, turn: 1.1, hp: 700,
        length: 6.8, width: 2.3,
        colors: [0xd6d3d1, 0x94a3b8, 0x7f1d1d],
        bodyH: 2.1, cabinX: 2.0
    }
};

export class SingaporeVehicleFactory {
    static createVehicle(type, position, rotation) {
        const spec = SingaporeVehicleTypes[type];
        if (!spec) throw new Error(`Unknown vehicle type: ${type}`);
        
        const group = new THREE.Group();
        
        // Car body based on vehicle type (bodyH varies: sports low, truck tall)
        const bodyH = spec.bodyH || 1.4;
        const bodyGeo = _boxGeo(spec.length, bodyH, spec.width);
        const color = spec.colors[Math.floor(Math.random() * spec.colors.length)];
        // v4.77: body paint cached by type+color (params are type-derived
        // only; never mutated per vehicle — GLB upgrades clone the tint).
        const bodyMatKey = `${type}|${color}`;
        let bodyMat = _bodyMatCache.get(bodyMatKey);
        if (!bodyMat) {
            bodyMat = new THREE.MeshPhysicalMaterial({
                color,
                roughness: spec.bodyH ? 0.32 : 0.7,
                metalness: spec.bodyH ? 0.35 : 0.1,
                envMapIntensity: spec.bodyH ? 1.5 : 1.0,
                // Clearcoat car paint (ultra-real sun/sky streaks on bodywork)
                clearcoat: spec.bodyH ? 1.0 : 0,
                clearcoatRoughness: 0.12
            });
            _bodyMatCache.set(bodyMatKey, bodyMat);
        }
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 0.25 + bodyH / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        // Cabin (upper body) — makes vehicles read as cars, not slabs
        if (!spec.isBus && !spec.bike && !spec.convertible) {
            const cabinGeo = _boxGeo(spec.length * (spec.cabinScale || 0.48), 0.68, spec.width * 0.86);
            const cabinMat = _stdMat('cabin', {
                color: 0x1f3448,
                roughness: 0.12,
                metalness: 0.9,
                envMapIntensity: 1.5
            });
            const cabin = new THREE.Mesh(cabinGeo, cabinMat);
            cabin.position.set(spec.cabinX ?? -spec.length * 0.06, 0.25 + bodyH + 0.28, 0);
            cabin.castShadow = true;
            group.add(cabin);

            // Bumpers (v4.385: one merged mesh instead of two draw calls)
            const bumperMat = _stdMat('bumper', { color: 0x222831, roughness: 0.6, metalness: 0.3 });
            const bumperGeo = _boxGeo(0.22, 0.38, spec.width * 0.98);
            const bumpers = new THREE.Mesh(_mergedPairGeo(bumperGeo, [
                [spec.length / 2 + 0.08, 0.5, 0],
                [-spec.length / 2 - 0.08, 0.5, 0],
            ]), bumperMat);
            group.add(bumpers);

            // Headlights (warm emissive) + taillights (red)
            const headMat = _stdMat('headlight', { color: 0xfff6c9, emissive: 0xffedb0, emissiveIntensity: 1.6 });
            const tailMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 1.8 });
            tailMat.userData._owned = true; // v4.107: per-vehicle (brake emissive mutated)
            const indMat = _stdMat('indicator-base', { color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.15 }); // cloned per indicator below
            indMat.userData._owned = true; // v4.107: clones inherit via Material.copy userData JSON-clone
            const revMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xf8fafc, emissiveIntensity: 0.12 });
            revMat.userData._owned = true; // v4.107: per-vehicle (reverse emissive mutated)
            // v4.385: the left/right pair of each light is one merged mesh. The
            // pair always shares one material (tail/head/reverse), so emissive
            // animations by mesh name keep working unchanged.
            const hlGeo = _boxGeo(0.08, 0.26, 0.38);
            const headlights = new THREE.Mesh(_mergedPairGeo(hlGeo, [
                [spec.length / 2 + 0.02, 0.88, -spec.width * 0.3],
                [spec.length / 2 + 0.02, 0.88, spec.width * 0.3],
            ]), headMat);
            group.add(headlights);
            const tlGeo = _boxGeo(0.08, 0.22, 0.38);
            const taillights = new THREE.Mesh(_mergedPairGeo(tlGeo, [
                [-spec.length / 2 - 0.02, 0.88, -spec.width * 0.3],
                [-spec.length / 2 - 0.02, 0.88, spec.width * 0.3],
            ]), tailMat);
            taillights.name = 'TailLight';
            group.add(taillights);
            const revGeo = _boxGeo(0.08, 0.18, 0.26);
            const reverseLights = new THREE.Mesh(_mergedPairGeo(revGeo, [
                [-spec.length / 2 - 0.02, 0.88, -spec.width * 0.46],
                [-spec.length / 2 - 0.02, 0.88, spec.width * 0.46],
            ]), revMat);
            reverseLights.name = 'ReverseLight';
            group.add(reverseLights);
            for (const side of [-1, 1]) {
                const ind = new THREE.Mesh(_boxGeo(0.08, 0.2, 0.3), indMat.clone());
                ind.name = side > 0 ? 'IndicatorR' : 'IndicatorL';
                ind.position.set(spec.length / 2 + 0.02, 0.88, side * spec.width * 0.46);
                group.add(ind);
            }
        }
        
        // Emergency roof lights (police / fire truck): alternating red/blue
        if (spec.police || spec.roofLights) {
            for (const side of [-1, 1]) {
                const roofMat = new THREE.MeshStandardMaterial({ color: side > 0 ? 0xef4444 : 0x3b82f6, emissive: side > 0 ? 0xef4444 : 0x3b82f6, emissiveIntensity: 0.2 });
                roofMat.userData._owned = true; // v4.107: per-vehicle (roof strobe mutated)
                const rl = new THREE.Mesh(_boxGeo(0.5, 0.18, 0.34), roofMat);
                rl.name = side > 0 ? 'RoofLightR' : 'RoofLightL';
                rl.position.set((spec.cabinX ?? -spec.length * 0.06) + spec.length * 0.15, 0.25 + bodyH + 0.72, side * 0.35);
                group.add(rl);
            }
        }

        // Windows
        const windowMat = _stdMat('window', { 
            color: 0x87CEEB, 
            roughness: 0.2, 
            metalness: 0.0,
            transparent: true,
            opacity: 0.6 
        });
        const windshieldGeo = _planeGeo(spec.length * 0.8, 0.8);
        const windshield = new THREE.Mesh(windshieldGeo, windowMat);
        windshield.position.set(0, 1.0, spec.width/2 + 0.01);
        windshield.userData.detail = true; // v4.388: hidden beyond the detail LOD distance
        group.add(windshield);
        
        // Wheels
        const wheelGeo = _cylGeo(0.35, 0.35, 0.25, 16);
        const wheelMat = _stdMat('wheel', { 
            color: 0x111111, 
            roughness: 0.8, 
            metalness: 0.5 
        });
        const wheelPositions = spec.bike ? [
            [-spec.length / 2 + 0.25, 0.35, 0],
            [spec.length / 2 - 0.25, 0.35, 0]
        ] : [
            [-spec.length/2 + 0.5, 0.35, spec.width/2 + 0.05],
            [spec.length/2 - 0.5, 0.35, spec.width/2 + 0.05],
            [-spec.length/2 + 0.5, 0.35, -spec.width/2 - 0.05],
            [spec.length/2 - 0.5, 0.35, -spec.width/2 - 0.05]
        ];
        
        wheelPositions.forEach(wp => {
            const wheel = new THREE.Mesh(wheelGeo, wheelMat);
            wheel.rotation.x = Math.PI / 2;
            wheel.position.set(wp[0], wp[1], wp[2]);
            wheel.userData.detail = true; // v4.386: hidden beyond the detail LOD distance
            group.add(wheel);
        });
        
        // Singapore-specific features
        if (type === 'singaporeTaxi') {
            // Taxi sign on top
            const signGeo = _boxGeo(1.2, 0.2, 0.1);
            const signMat = _stdMat('taxi-sign', { 
                color: 0x000000, 
                roughness: 0.9, 
                metalness: 0.0 
            });
            const sign = new THREE.Mesh(signGeo, signMat);
            sign.position.set(0, 1.6, 0);
            sign.castShadow = true;
            sign.receiveShadow = true;
            group.add(sign);
            
            // Roof light
            const lightGeo = _boxGeo(1.0, 0.15, 1.0);
            const lightMat = _stdMat('taxi-light', { 
                color: 0xFFFF00, 
                roughness: 0.5, 
                metalness: 0.0,
                emissive: 0xFFFF00,
                emissiveIntensity: 0.5
            });
            const light = new THREE.Mesh(lightGeo, lightMat);
            light.position.set(0, 1.7, 0);
            light.castShadow = true;
            light.receiveShadow = true;
            group.add(light);
        }
        
        if (type === 'singaporePolice') {
            // Blue side stripe (SPF livery)
            const stripeGeo = _boxGeo(spec.length * 0.92, 0.32, 0.04);
            const stripeMat = _stdMat('police-stripe', { color: 0x1d4ed8, roughness: 0.35, metalness: 0.2 });
            for (const side of [-1, 1]) {
                const stripe = new THREE.Mesh(stripeGeo, stripeMat);
                stripe.position.set(0, 0.82, side * (spec.width / 2 + 0.02));
                group.add(stripe);
            }
            // Police lights
            const lightGeo = _boxGeo(0.5, 0.1, 0.3);
            const redLight = new THREE.Mesh(lightGeo, _stdMat('police-red', {
                color: 0xFF0000, 
                roughness: 0.5, 
                metalness: 0.0,
                emissive: 0xFF0000,
                emissiveIntensity: 0.5
            }));
            redLight.position.set(0.3, 1.2, spec.width/2 + 0.05);
            redLight.castShadow = true;
            redLight.receiveShadow = true;
            group.add(redLight);
            
            const blueLight = new THREE.Mesh(lightGeo, _stdMat('police-blue', {
                color: 0x0000FF, 
                roughness: 0.5, 
                metalness: 0.0,
                emissive: 0x0000FF,
                emissiveIntensity: 0.5
            }));
            blueLight.position.set(-0.3, 1.2, spec.width/2 + 0.05);
            blueLight.castShadow = true;
            blueLight.receiveShadow = true;
            group.add(blueLight);
        }
        
        if (type === 'cityBus') {
            // Bus windows
            for (let i = -4; i <= 4; i++) {
                if (i === 0) continue;
                const windowGeo = _planeGeo(1.8, 1.2);
                const windowMesh = new THREE.Mesh(windowGeo, windowMat);
                windowMesh.position.set(i * 1.2, 0.8, spec.width/2 + 0.01);
                group.add(windowMesh);
            }
            
            // Bus destination display
            const displayGeo = _boxGeo(1.5, 0.3, 0.1);
            const displayMat = _stdMat('bus-display', {
                color: 0xFF0000, 
                roughness: 0.9, 
                metalness: 0.0
            });
            const display = new THREE.Mesh(displayGeo, displayMat);
            display.position.set(0, 2.0, spec.width/2 + 0.05);
            display.castShadow = true;
            display.receiveShadow = true;
            group.add(display);
        }
        
        // Store vehicle data
        group.userData = {
            type,
            spec,
            speed: 0,
            maxSpeed: spec.maxSpeed,
            acceleration: spec.accel,
            grip: spec.grip
        };
        
        if (position) group.position.copy(position);
        if (rotation) group.rotation.y = rotation;
        
        return group;
    }
}
