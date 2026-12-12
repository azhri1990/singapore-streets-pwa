import * as THREE from 'three';
import { WeatherSystem } from '../systems/WeatherSystem.js';
import { ProceduralTextures } from '../systems/ProceduralTextures.js';
import { loadTevyGroundMaps, placeStreetProps, placeStreetLightsGLB, buildAuthoredBuildingPlacements, placeAuthoredBuildings, placeCampfires, placeShophouseRow, placeDistrictDressing, placePlaza, placeParkPath, placeParkCorner, placeGatewayPlazas, placeParkLinks, placePlayground, placeGatewayFurniture, placeGreenery, placeStreetDressing2, placeStreetLife, placeIconDressing, placeGlassTower, placeVoidDecks } from '../improvements/GltfHeroVehicles.js';
import { MRTStations } from '../systems/MRTTravelSystem.js';

// Procedural tower facade palettes by height band (v2.63: widened 4 -> 8
// distinct palettes/seeds so the ~65 procedural towers stop looking like
// four photocopies; last band catches all taller CBD glass).
export const FACADE_BUCKETS = [
    { max: 26, base: '#e8ddcb', floors: 7, cols: 7, seed: 55 },
    { max: 42, base: '#d8cfc0', floors: 10, cols: 8, seed: 101 },
    { max: 58, base: '#c9b8a3', floors: 12, cols: 9, seed: 707 },
    { max: 72, base: '#c4ccd4', floors: 16, cols: 9, seed: 202 },
    { max: 92, base: '#a8c4c9', floors: 20, cols: 10, seed: 808 },
    { max: 115, base: '#9fb2c3', floors: 24, cols: 10, seed: 303 },
    { max: 150, base: '#8b93a8', floors: 30, cols: 11, seed: 909 },
    { max: Infinity, base: '#8fa3b8', floors: 34, cols: 12, seed: 404 },
];

// Singapore street/district signs (v3.28, S90): named boards at the
// expressway corners + district gateways. District signs are wide
// two-pole boards (blue), street signs green single-pole boards,
// echoing real SG road-sign colours (white legend on green/blue).
export const SINGAPORE_SIGNS = [
    { name: 'Orchard Rd', x: 19, z: 19, ry: Math.PI / 4, kind: 'street' },
    { name: 'Scotts Rd', x: -19, z: 19, ry: -Math.PI / 4, kind: 'street' },
    { name: 'Newton Rd', x: -19, z: -19, ry: -3 * Math.PI / 4, kind: 'street' },
    { name: 'Rochor Rd', x: 19, z: -19, ry: 3 * Math.PI / 4, kind: 'street' },
    { name: 'Orchard', x: 40, z: 90, ry: 0.3, kind: 'district' },
    // v3.62 rect audit: 4 district boards sat inside building footprints
    // (faults since S90); shifted 2-8m to nearest rect-clear spots.
    { name: 'Marina Bay', x: 166, z: -120, ry: -0.6, kind: 'district' },
    { name: 'Chinatown', x: -122, z: 66, ry: 0.8, kind: 'district' },
    { name: 'Little India', x: -152, z: -70, ry: -0.4, kind: 'district' },
    { name: 'Geylang', x: 150, z: 40, ry: 0.5, kind: 'district' },
    { name: 'Tiong Bahru', x: -70, z: -148, ry: 0.2, kind: 'district' },
    // v3.62 (S124): famous-street blades at their districts (audited spots).
    { name: 'Serangoon Rd', x: -110, z: -113, ry: 0.5, kind: 'street' },
    { name: 'Lorong 14 Geylang', x: 140, z: 58, ry: -0.4, kind: 'street' },
    // v3.63 (S125): lorong sequence + Race Course/Pagoda; Eu Tong Sen moved to pad edge.
    { name: 'Lorong 12 Geylang', x: 128, z: 58, ry: -0.4, kind: 'street' },
    { name: 'Lorong 16 Geylang', x: 152, z: 58, ry: -0.4, kind: 'street' },
    { name: 'Eu Tong Sen St', x: -90, z: 52, ry: 0.8, kind: 'street' },
    { name: 'Race Course Rd', x: -154, z: -112, ry: 0.5, kind: 'street' },
    { name: 'Pagoda St', x: -104, z: 34, ry: 0.9, kind: 'street' },
    { name: 'Tiong Bahru Rd', x: -131, z: -165, ry: 0.2, kind: 'street' },
    { name: 'Orchard Blvd', x: 64, z: 72, ry: 0.3, kind: 'street' },
    { name: 'Bayfront Ave', x: 182, z: -70, ry: -0.5, kind: 'street' },
    { name: 'Killiney Rd', x: 34, z: 58, ry: 0.6, kind: 'street' },
    { name: 'Arab St', x: 62, z: -54, ry: -0.3, kind: 'street' }, // v3.64: moved from (-16,-90) to Kampong Glam pad
    // v3.64 (S126): Kampong Glam district (7th) + Arab St blade moved to it.
    { name: 'Kampong Glam', x: 58, z: -38, ry: 0.6, kind: 'district' },
    // v3.65 (S127): KG micro-lanes + Katong/Holland Village districts.
    { name: 'Bali Ln', x: 36, z: -42, ry: 1.1, kind: 'street' },
    { name: 'Haji Ln', x: 46, z: -30, ry: 0.2, kind: 'street' },
    { name: 'Katong', x: 167, z: 30, ry: -0.7, kind: 'district' }, // v3.67: 8m west of its pad centre
    { name: 'Holland Village', x: -125, z: 39, ry: 0.9, kind: 'district' },
    // v3.66 (S128): Bugis + Joo Chiat named districts (signs+zones).
    { name: 'Bugis', x: 64, z: -64, ry: -0.5, kind: 'district' }, // v3.67: 8m west of pad centre
    { name: 'Joo Chiat', x: 205, z: 47, ry: 0.4, kind: 'district' }, // v3.67: 8m north of pad centre
    // v3.68 (S130): street blades for the four newest districts.
    { name: 'Bugis St', x: 86, z: -76, ry: -0.9, kind: 'street' },
    { name: 'Joo Chiat Rd', x: 226, z: 38, ry: 0.7, kind: 'street' },
    { name: 'East Coast Rd', x: 152, z: 20, ry: 0.1, kind: 'street' },
    { name: 'Holland Ave', x: -99, z: 18, ry: 1.2, kind: 'street' },
    // v3.69 (S131): side-street blades for Little India/Chinatown/Orchard/CBD.
    { name: 'Campbell Ln', x: -140, z: -108, ry: 0.7, kind: 'street' },
    { name: 'New Bridge Rd', x: -92, z: 40, ry: -0.2, kind: 'street' },
    { name: 'Somerset Rd', x: 36, z: 74, ry: 0.9, kind: 'street' },
    { name: 'Shenton Way', x: 176, z: -122, ry: -1.0, kind: 'street' },
    // v3.70 (S132): Bugis/CBD arterial blades.
    { name: 'Stamford Rd', x: 87, z: -51, ry: 0.6, kind: 'street' },
    { name: 'Victoria St', x: 98, z: -44, ry: -0.8, kind: 'street' },
    { name: 'Bras Basah Rd', x: 58, z: -84, ry: 1.0, kind: 'street' },
    { name: 'Robinson Rd', x: 162, z: -104, ry: 0.3, kind: 'street' },
    // v3.71 (S133): Dunlop St/Upper Cross St/Tanglin Rd/Marina Blvd.
    { name: 'Dunlop St', x: -128, z: -84, ry: 1.1, kind: 'street' },
    { name: 'Upper Cross St', x: -84, z: 33, ry: -0.6, kind: 'street' },
    { name: 'Tanglin Rd', x: 22, z: 96, ry: 0.4, kind: 'street' },
    { name: 'Marina Blvd', x: 200, z: -132, ry: 0.8, kind: 'street' },
    // v3.73 (S135): Geylang Rd/Old Airport Rd/Zion Rd/Boat Quay.
    { name: 'Geylang Rd', x: 138, z: 44, ry: 0.2, kind: 'street' },
    { name: 'Old Airport Rd', x: 191, z: 18, ry: -0.4, kind: 'street' },
    { name: 'Zion Rd', x: -122, z: 20, ry: 1.0, kind: 'street' },
    { name: 'Boat Quay', x: 168, z: -96, ry: 0.6, kind: 'street' },
    // v3.74 (S136): Kreta Ayer Rd/Tanjong Pagar Rd/Kim Yam Rd/River Valley Rd.
    { name: 'Kreta Ayer Rd', x: -118, z: 44, ry: -0.9, kind: 'street' },
    { name: 'Tanjong Pagar Rd', x: -79, z: 18, ry: 0.5, kind: 'street' },
    { name: 'Kim Yam Rd', x: 18, z: 57, ry: 1.3, kind: 'street' },
    { name: 'River Valley Rd', x: 24, z: 38, ry: -0.3, kind: 'street' },
    // v3.75 (S137): lorong sequence extended (18/20) + Jalan Besar/Telok Ayer St.
    { name: 'Lorong 18 Geylang', x: 164, z: 58, ry: -0.4, kind: 'street' },
    { name: 'Lorong 20 Geylang', x: 176, z: 58, ry: -0.4, kind: 'street' },
    { name: 'Jalan Besar', x: 120, z: -20, ry: 0.9, kind: 'street' },
    { name: 'Telok Ayer St', x: 150, z: -132, ry: -0.7, kind: 'street' },
    // v3.76 (S138): food-road blades Maxwell Rd/Adam Rd/Upper Thomson Rd/Beach Rd.
    { name: 'Maxwell Rd', x: -102, z: 26, ry: 0.4, kind: 'street' },
    { name: 'Adam Rd', x: -30, z: -44, ry: -1.1, kind: 'street' },
    { name: 'Upper Thomson Rd', x: -38, z: 153, ry: 0.2, kind: 'street' },
    { name: 'Beach Rd', x: 108, z: -62, ry: 0.8, kind: 'street' },
    // v3.77 (S139): Holland Rd/North Bridge Rd/Kallang Rd/Bukit Timah Rd.
    { name: 'Holland Rd', x: -100, z: 41, ry: 0.5, kind: 'street' },
    { name: 'North Bridge Rd', x: 84, z: -34, ry: -0.6, kind: 'street' },
    { name: 'Kallang Rd', x: 196, z: 25, ry: 1.1, kind: 'street' },
    { name: 'Bukit Timah Rd', x: -44, z: -30, ry: 0.3, kind: 'street' },
    // v3.78 (S140): Queen St/Bencoolen St/Sims Ave/Cantonment Rd.
    { name: 'Queen St', x: 112, z: -30, ry: -1.2, kind: 'street' },
    { name: 'Bencoolen St', x: 76, z: -86, ry: 0.6, kind: 'street' },
    { name: 'Sims Ave', x: 209, z: 18, ry: 0.9, kind: 'street' },
    { name: 'Cantonment Rd', x: -64, z: -91, ry: -0.4, kind: 'street' },
    // v3.79 (S141): Hill St/Anson Rd/Phillip St/Church St (CBD heritage).
    { name: 'Hill St', x: 65, z: -42, ry: 0.7, kind: 'street' },
    { name: 'Anson Rd', x: 140, z: -110, ry: -0.5, kind: 'street' },
    { name: 'Phillip St', x: 181, z: -140, ry: 1.0, kind: 'street' },
    { name: 'Church St', x: 180, z: -115, ry: -0.9, kind: 'street' },
    // v3.80 (S142): Dunearn Rd/Farrer Rd/Mohamed Sultan Rd/Havelock Rd.
    { name: 'Dunearn Rd', x: -58, z: 84, ry: 0.8, kind: 'street' },
    { name: 'Farrer Rd', x: -72, z: 66, ry: -0.5, kind: 'street' },
    { name: 'Mohamed Sultan Rd', x: 48, z: 24, ry: 1.2, kind: 'street' },
    { name: 'Havelock Rd', x: 68, z: 28, ry: -0.2, kind: 'street' },
    // v3.81 (S143): Grange Rd/Cuscaden Rd/Alexandra Rd/Commonwealth Dr.
    { name: 'Grange Rd', x: 18, z: 89, ry: 0.9, kind: 'street' },
    { name: 'Cuscaden Rd', x: 22, z: 108, ry: -0.1, kind: 'street' },
    { name: 'Alexandra Rd', x: -92, z: -133, ry: 0.6, kind: 'street' },
    { name: 'Commonwealth Dr', x: -124, z: -169, ry: -0.8, kind: 'street' },
    // v3.82 (S144): Jalan Kayu/Upper Serangoon Rd/Delta Ave/Holland Dr.
    { name: 'Jalan Kayu', x: -20, z: 170, ry: 0.7, kind: 'street' },
    { name: 'Upper Serangoon Rd', x: 78, z: 120, ry: -0.5, kind: 'street' },
    { name: 'Delta Ave', x: -88, z: -180, ry: 1.1, kind: 'street' },
    { name: 'Holland Dr', x: -138, z: 55, ry: -0.3, kind: 'street' },
    // v3.83 (S145): Seng Poh Rd/Kampong Bahru Rd/Changi Rd/Yio Chu Kang Rd.
    { name: 'Seng Poh Rd', x: -88, z: -158, ry: 0.8, kind: 'street' },
    { name: 'Kampong Bahru Rd', x: -116, z: -138, ry: -0.6, kind: 'street' },
    { name: 'Changi Rd', x: 190, z: 60, ry: 0.2, kind: 'street' },
    { name: 'Yio Chu Kang Rd', x: 60, z: 150, ry: 1.0, kind: 'street' },
    // v3.84 (S146): Lavender St/Middle Rd/Selegie Rd/Kerbau Rd.
    { name: 'Lavender St', x: 130, z: -24, ry: 0.4, kind: 'street' },
    { name: 'Middle Rd', x: 94, z: -80, ry: -1.0, kind: 'street' },
    { name: 'Selegie Rd', x: 66, z: -104, ry: 0.7, kind: 'street' },
    { name: 'Kerbau Rd', x: -151, z: -122, ry: -0.5, kind: 'street' },
    // v3.85 (S147): Veerasamy Rd/Hindoo Rd/Weld Rd (Little India lanes) + Syed Alwi Rd.
    { name: 'Veerasamy Rd', x: -163, z: -101, ry: 0.9, kind: 'street' },
    { name: 'Hindoo Rd', x: -168, z: -88, ry: -0.2, kind: 'street' },
    { name: 'Weld Rd', x: -146, z: -84, ry: 1.3, kind: 'street' },
    { name: 'Syed Alwi Rd', x: 104, z: -38, ry: -0.7, kind: 'street' },
    // v3.86 (S148): Lorong 22/24 Geylang + Belilios Rd/Cuff Rd (Little India).
    { name: 'Lorong 22 Geylang', x: 186, z: 53, ry: -0.4, kind: 'street' },
    { name: 'Lorong 24 Geylang', x: 201, z: 58, ry: -0.4, kind: 'street' },
    { name: 'Belilios Rd', x: -160, z: -72, ry: 0.5, kind: 'street' },
    { name: 'Cuff Rd', x: -141, z: -58, ry: -1.0, kind: 'street' },
    // v3.87 (S149): Balestier Rd/Stevens Rd/Nassim Rd/Mackenzie Rd.
    { name: 'Balestier Rd', x: 90, z: 90, ry: 0.6, kind: 'street' },
    { name: 'Stevens Rd', x: -60, z: 120, ry: -0.7, kind: 'street' },
    { name: 'Nassim Rd', x: 30, z: 122, ry: 1.1, kind: 'street' },
    { name: 'Mackenzie Rd', x: 78, z: -96, ry: -0.3, kind: 'street' },
    // v3.88 (S150): Whitley Rd/Moulmein Rd/Boon Keng Rd/Jalan Rajah.
    { name: 'Whitley Rd', x: -50, z: 140, ry: 0.5, kind: 'street' },
    { name: 'Moulmein Rd', x: -74, z: 104, ry: -0.9, kind: 'street' },
    { name: 'Boon Keng Rd', x: 150, z: 30, ry: 0.3, kind: 'street' },
    { name: 'Jalan Rajah', x: 128, z: 36, ry: 1.0, kind: 'street' },
    // v3.89 (S151): Tanjong Katong Rd/Marine Parade Rd/Bedok Rd/Towner Rd.
    { name: 'Tanjong Katong Rd', x: 185, z: 42, ry: 0.5, kind: 'street' },
    { name: 'Marine Parade Rd', x: 190, z: 80, ry: -0.7, kind: 'street' },
    { name: 'Bedok Rd', x: 205, z: 95, ry: 1.2, kind: 'street' },
    { name: 'Towner Rd', x: 168, z: 51, ry: -0.2, kind: 'street' },
    // v3.90 (S152): Lorong 26/28 Geylang + Aljunied Rd/Paya Lebar Rd.
    { name: 'Lorong 26 Geylang', x: 212, z: 58, ry: -0.4, kind: 'street' },
    { name: 'Lorong 28 Geylang', x: 224, z: 53, ry: -0.4, kind: 'street' },
    { name: 'Aljunied Rd', x: 144, z: -20, ry: 0.8, kind: 'street' },
    { name: 'Paya Lebar Rd', x: 170, z: -30, ry: -0.1, kind: 'street' },
    // v3.91 (S153): Jalan Bukit Merah/Henderson Rd/Spottiswoode Park Rd/Dorset Rd.
    { name: 'Jalan Bukit Merah', x: -110, z: -190, ry: 0.7, kind: 'street' },
    { name: 'Henderson Rd', x: -95, z: -205, ry: -0.4, kind: 'street' },
    { name: 'Spottiswoode Park Rd', x: -71, z: -124, ry: 1.1, kind: 'street' },
    { name: 'Dorset Rd', x: 153, z: -48, ry: -0.8, kind: 'street' },
    // v3.92 (S154): Strathmore Ave/Dawson Rd/Queensway/Margaret Dr (Queenstown).
    { name: 'Strathmore Ave', x: -140, z: -150, ry: 0.4, kind: 'street' },
    { name: 'Dawson Rd', x: -152, z: -166, ry: -0.6, kind: 'street' },
    { name: 'Queensway', x: -110, z: -215, ry: 1.0, kind: 'street' },
    { name: 'Margaret Dr', x: -130, z: -200, ry: -0.2, kind: 'street' },
    // v3.93 (S155): Toa Payoh/Queenstown/Ang Mo Kio districts + Braddell Rd.
    { name: 'Toa Payoh', x: -90, z: 110, ry: 0.6, kind: 'district' },
    { name: 'Queenstown', x: -130, z: -185, ry: -0.5, kind: 'district' },
    { name: 'Ang Mo Kio', x: 45, z: 155, ry: 0.9, kind: 'district' },
    { name: 'Braddell Rd', x: -70, z: 95, ry: 1.2, kind: 'street' },
    // v3.95 (S157): Lorong Toa Payoh/Stirling Rd/Buona Vista Rd/Dover Rd.
    { name: 'Lorong Toa Payoh', x: -80, z: 125, ry: 0.5, kind: 'street' },
    { name: 'Stirling Rd', x: -145, z: -142, ry: -0.8, kind: 'street' },
    { name: 'Buona Vista Rd', x: -159, z: -120, ry: 1.1, kind: 'street' },
    { name: 'Dover Rd', x: -170, z: -97, ry: -0.3, kind: 'street' },
    // v3.97 (S159): Upper Changi Rd/Thomson Rd/Marymount Rd/McNair Rd (deferred from v3.96 perf round).
    { name: 'Upper Changi Rd', x: 215, z: 105, ry: 0.5, kind: 'street' },
    { name: 'Thomson Rd', x: -30, z: 200, ry: -0.8, kind: 'street' },
    { name: 'Marymount Rd', x: -60, z: 135, ry: 1.1, kind: 'street' },
    { name: 'McNair Rd', x: 138, z: -26, ry: -0.2, kind: 'street' },
];

export function makeSignTexture(name, bg = '#14532d') {
    if (typeof document === 'undefined') return null;
    try {
        const c = document.createElement('canvas');
        c.width = 1024; c.height = 256;
        const g = c.getContext('2d');
        g.fillStyle = bg;
        g.fillRect(0, 0, 1024, 256);
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 10;
        g.strokeRect(14, 14, 996, 228);
        g.fillStyle = '#ffffff';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        let size = 118;
        g.font = `700 ${size}px Arial, sans-serif`;
        while (g.measureText(name).width > 900 && size > 40) {
            size -= 8;
            g.font = `700 ${size}px Arial, sans-serif`;
        }
        g.fillText(name, 512, 134);
        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = 8; // v4.20: sign text stays legible at grazing angles (realistic view)
        if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    } catch (e) { return null; }
}

export function placeSingaporeSigns(scene) {
    if (!scene) return 0;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, metalness: 0.7, roughness: 0.45 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.6 });
    let placed = 0;
    for (const s of SINGAPORE_SIGNS) {
        try {
            const district = s.kind === 'district';
            const bg = district ? '#1e40af' : '#14532d';
            const tex = makeSignTexture(s.name, bg);
            const faceMat = tex
                ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.1 })
                : new THREE.MeshStandardMaterial({ color: new THREE.Color(bg), roughness: 0.55, metalness: 0.1 });
            const bw = district ? 3.4 : 2.0;
            const bh = district ? 0.85 : 0.5;
            const by = district ? 3.3 : 2.6;
            const group = new THREE.Group();
            group.position.set(s.x, 0, s.z);
            group.rotation.y = s.ry || 0;
            const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, by + bh / 2, 8);
            const poleOffsets = district ? [-1.45, 1.45] : [0];
            for (const px of poleOffsets) {
                const pole = new THREE.Mesh(poleGeo, poleMat);
                pole.position.set(px, (by + bh / 2) / 2, 0);
                pole.castShadow = true;
                group.add(pole);
            }
            // v3.98: paired planes instead of 6-material box (6 draw calls
            // -> 2; correct text on both faces). Edge-on sliver is 7cm thin.
            // v4.14: boards are thin/low-value shadow casters on mobile; keep poles.
            for (const sgn of [1, -1]) {
                const board = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), faceMat);
                board.position.set(0, by, sgn * 0.036);
                if (sgn < 0) board.rotation.y = Math.PI;
                board.castShadow = false;
                group.add(board);
            }
            scene.add(group);
            placed++;
        } catch (e) { /* one sign failing must not stop the rest */ }
    }
    return placed;
}

// District ambience zones (v3.29, S91): named areas around the district
// sign gateways. districtAt() is pure; the traffic bed gains a small
// bonus in busy districts (Orchard/Geylang loudest).
// Zone centres track the district sign coords (v3.62 relocations).
export const DISTRICT_ZONES = [
    { name: 'Marina Bay', x: 166, z: -120, r: 55, trafficBonus: 0.02 },
    { name: 'Orchard', x: 40, z: 90, r: 55, trafficBonus: 0.03 },
    { name: 'Chinatown', x: -122, z: 66, r: 45, trafficBonus: 0.02 },
    { name: 'Little India', x: -152, z: -70, r: 45, trafficBonus: 0.02 },
    { name: 'Geylang', x: 150, z: 40, r: 50, trafficBonus: 0.03 },
    { name: 'Tiong Bahru', x: -70, z: -148, r: 45, trafficBonus: 0.01 },
    { name: 'Kampong Glam', x: 58, z: -38, r: 40, trafficBonus: 0.01 }, // v3.64
    { name: 'Katong', x: 167, z: 30, r: 40, trafficBonus: 0.01 }, // v3.65, sign-matched v3.67
    { name: 'Holland Village', x: -125, z: 39, r: 40, trafficBonus: 0.01 }, // v3.65
    { name: 'Bugis', x: 64, z: -64, r: 40, trafficBonus: 0.02 }, // v3.66, sign-matched v3.67
    { name: 'Joo Chiat', x: 205, z: 47, r: 40, trafficBonus: 0.01 }, // v3.66, sign-matched v3.67
    { name: 'Toa Payoh', x: -90, z: 110, r: 45, trafficBonus: 0.02 }, // v3.93
    { name: 'Queenstown', x: -130, z: -185, r: 45, trafficBonus: 0.01 }, // v3.93
    { name: 'Ang Mo Kio', x: 45, z: 155, r: 45, trafficBonus: 0.01 }, // v3.93
];

export function districtAt(x, z) {
    let best = null;
    for (const zn of DISTRICT_ZONES) {
        const d = Math.hypot((x || 0) - zn.x, (z || 0) - zn.z);
        if (d <= zn.r && (!best || d < best.d)) best = { name: zn.name, d, trafficBonus: zn.trafficBonus };
    }
    return best;
}

export function districtTrafficBonus(name) {
    const zn = DISTRICT_ZONES.find(z => z.name === name);
    return zn ? zn.trafficBonus : 0;
}

// MRT station totems (v3.29, S91): hero stations get a red MRT sign
// offset (+5,+5) from the station coord onto the pavement edge.
export const MRT_SIGN_STATIONS = [
    'Marina Bay', 'Orchard', 'Dhoby Ghaut', 'Chinatown', 'Little India',
    'Bugis', 'Jurong East', 'Woodlands', 'Tampines', 'Bayshore',
];

export function placeMRTSigns(scene) {
    if (!scene) return 0;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, metalness: 0.7, roughness: 0.45 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, metalness: 0.3, roughness: 0.6 });
    let placed = 0;
    for (const name of MRT_SIGN_STATIONS) {
        try {
            const st = (MRTStations || []).find(s => s.name === name);
            if (!st) continue;
            const tex = makeSignTexture(`MRT ${name}`, '#a1121c');
            const faceMat = tex
                ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.1 })
                : new THREE.MeshStandardMaterial({ color: new THREE.Color('#a1121c'), roughness: 0.55, metalness: 0.1 });
            const group = new THREE.Group();
            group.position.set(st.x + 5, 0, st.z + 5);
            group.rotation.y = Math.PI / 4;
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.6, 8), poleMat);
            pole.position.set(0, 1.3, 0);
            pole.castShadow = true;
            group.add(pole);
            // v3.98: paired planes (2 calls vs box's 6 groups).
            // v4.14: boards are thin/low-value shadow casters on mobile; keep poles.
            for (const sgn of [1, -1]) {
                const board = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.42), faceMat);
                board.position.set(0, 2.35, sgn * 0.03);
                if (sgn < 0) board.rotation.y = Math.PI;
                board.castShadow = false;
                group.add(board);
            }
            scene.add(group);
            placed++;
        } catch (e) { /* one station failing must not stop the rest */ }
    }
    return placed;
}

export class World {
    constructor(scene, renderer = null) {
        this.scene = scene;
        this.renderer = renderer;
        this.weather = new WeatherSystem();
        // Reserve authored-building lots BEFORE procedural placement (S10).
        this._authoredBuildings = buildAuthoredBuildingPlacements();
        this.createGround();
        this.createRoads();
        this.createBuildings();
        this.createLandmarks();
        this.createStreetLights();
        this.createFlyer();
        this.createVegetation();
        // S5 (v2.43): swap procedural canvas ground/road textures for tevy
        // KTX2 PBR sets async; procedural maps stay on any failure.
        this._upgradeGroundMaterials();
        // S8 (v2.46): instanced tevy street props along the verges.
        this._placeStreetProps();
        // S10 (v2.48): authored whole buildings on the reserved lots.
        this._placeAuthoredBuildings();
        // S90 (v3.28): named Singapore street/district signs.
        this._placeStreetSigns();
        // S24 (v2.62): authored dual-arm street lights at the same spots.
        this._placeStreetLightsGLB();
    }

    async _placeStreetLightsGLB() {
        if (!this.renderer || !this.scene) return;
        try {
            const n = await placeStreetLightsGLB(this.renderer, this.scene);
            if (n > 0 && this._lampPoles) this._lampPoles.visible = false;
        } catch (e) { /* procedural poles stay */ }
    }

    _placeStreetSigns() {
        try { placeSingaporeSigns(this.scene); } catch (e) { /* optional dressing */ }
        try { placeMRTSigns(this.scene); } catch (e) { /* optional dressing */ }
    }

    async _placeAuthoredBuildings() {
        if (!this.renderer || !this.scene) return;
        try { await placeAuthoredBuildings(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeCampfires(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeShophouseRow(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeDistrictDressing(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placePlaza(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeParkPath(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeParkCorner(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeGatewayPlazas(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeParkLinks(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placePlayground(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeGatewayFurniture(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeGreenery(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeStreetDressing2(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeStreetLife(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeIconDressing(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeGlassTower(this.renderer, this.scene); } catch (e) { /* optional */ }
        try { await placeVoidDecks(this.renderer, this.scene); } catch (e) { /* optional */ }
    }

    async _placeStreetProps() {
        if (!this.renderer || !this.scene) return;
        try { await placeStreetProps(this.renderer, this.scene); } catch (e) { /* optional dressing */ }
    }

    async _upgradeGroundMaterials() {
        if (!this.renderer) return;
        try {
            const [asphalt, concrete] = await Promise.all([
                loadTevyGroundMaps(this.renderer, 'asphalt'),
                loadTevyGroundMaps(this.renderer, 'worn-concrete'),
            ]);
            const apply = (mat, maps, rx, ry) => {
                if (!mat || !maps) return;
                const prep = (t) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
                const orm = prep(maps.orm);
                mat.map = prep(maps.color);
                mat.normalMap = prep(maps.normal);
                mat.roughnessMap = orm;
                mat.metalnessMap = orm;
                mat.normalScale = new THREE.Vector2(0.8, 0.8);
                mat.roughness = 1.0;
                mat.metalness = 1.0;
                mat.envMapIntensity = 0.7;
                mat.needsUpdate = true;
            };
            apply(this._roadMatNS, asphalt, 28, 1);
            apply(this._roadMatEW, asphalt, 1, 28);
            apply(this._urbanMat, concrete, 80, 80);
            apply(this._walkMat, concrete, 46, 1);
        } catch (e) { /* procedural canvas textures stay */ }
    }

    // Ground height lookup used by vehicle physics for road slopes
    getGroundHeight(x, z) {
        // Our scene uses a flat ground plane at y = 0
        return 0;
    }

    createGround() {
        const groundGeo = new THREE.PlaneGeometry(500, 500);
        const grassTex = ProceduralTextures.terrainNoise(37);
        grassTex.repeat.set(70, 70);
        const groundMat = new THREE.MeshStandardMaterial({
            map: grassTex,
            roughness: 1.0,
            metalness: 0.0
        });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);

        // Urban core: concrete ground under the city districts (grass only at the edges)
        const urbanTex = ProceduralTextures.concreteNoise(43);
        urbanTex.repeat.set(80, 80);
        this._urbanMat = new THREE.MeshStandardMaterial({ map: urbanTex, roughness: 0.95, metalness: 0.0 });
        const urban = new THREE.Mesh(
            new THREE.PlaneGeometry(440, 440),
            this._urbanMat
        );
        urban.rotation.x = -Math.PI / 2;
        urban.position.y = 0.005;
        urban.receiveShadow = true;
        this.scene.add(urban);
    }

    createRoads() {
        // Textured asphalt with worn centre dashes + edge lines (in the tile)
        const roadTexNS = ProceduralTextures.roadNoise(47);
        roadTexNS.repeat.set(28, 1);
        const roadMatNS = new THREE.MeshStandardMaterial({ map: roadTexNS, roughness: 0.82, metalness: 0.0 });
        const roadTexEW = roadTexNS.clone();
        roadTexEW.center.set(0.5, 0.5);
        roadTexEW.rotation = Math.PI / 2;
        roadTexEW.repeat.set(1, 28);
        roadTexEW.needsUpdate = true;
        const roadMatEW = new THREE.MeshStandardMaterial({ map: roadTexEW, roughness: 0.82, metalness: 0.0 });
        this._roadMatNS = roadMatNS;
        this._roadMatEW = roadMatEW;

        const walkTex = ProceduralTextures.concreteNoise(43);
        walkTex.repeat.set(46, 1);
        const walkMat = new THREE.MeshStandardMaterial({ map: walkTex, roughness: 0.88, metalness: 0.0 });
        this._walkMat = walkMat;

        const addPlane = (w, d, x, z, mat, y = 0.01) => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
            m.rotation.x = -Math.PI / 2;
            m.position.set(x, y, z);
            m.receiveShadow = true;
            this.scene.add(m);
            return m;
        };

        // Expressway running north-south (along X in map space) + sidewalks
        addPlane(300, 20, 0, 0, roadMatNS);
        addPlane(20, 300, 0, 0, roadMatEW);
        for (const side of [-1, 1]) {
            addPlane(300, 3, 0, side * 11.5, walkMat, 0.015);
            addPlane(3, 300, side * 11.5, 0, walkMat, 0.015);
        }
    }

    createBuildings() {
        // Window-facade materials by height bucket + shared roof material
        const roofTex = ProceduralTextures.roof(53);
        roofTex.repeat.set(3, 3);
        const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.95, metalness: 0.0 });
        const facadeMat = (base, floors, cols, seed) => {
            const tex = ProceduralTextures.facade({ base, floors, cols, seed });
            const m = new THREE.MeshStandardMaterial({
                map: tex,
                // Night windows glow via the companion emissive canvas
                // (intensity driven per-frame by GraphicsUpgradeSystem).
                emissiveMap: tex.emissiveCanvasTex || null,
                emissive: new THREE.Color(0xffc27a),
                emissiveIntensity: 0,
                roughness: 0.85, metalness: 0.05, envMapIntensity: 0.6,
            });
            m.userData.nightGlow = true;
            return m;
        };
        const buckets = FACADE_BUCKETS.map(b => ({ max: b.max, mat: facadeMat(b.base, b.floors, b.cols, b.seed) }));
        const pickFacade = (h) => buckets.find(b => h <= b.max).mat;
        const matsFor = (h) => { const f = pickFacade(h); return [f, f, roofMat, roofMat, f, f]; };

        // Lot placement: keep buildings off the two expressways (|x|<16 / |z|<16
        // are road corridors) and spaced out — no more towers in the carriageway.
        const placed = [];
        const lotPos = (x0, x1, z0, z1) => {
            for (let attempt = 0; attempt < 24; attempt++) {
                const x = x0 + Math.random() * (x1 - x0);
                const z = z0 + Math.random() * (z1 - z0);
                if (Math.abs(x) < 16 || Math.abs(z) < 16) continue;
                if (placed.some(p => Math.hypot(p.x - x, p.z - z) < 24)) continue;
                // Keep procedural lots off reserved authored-building footprints.
                if ((this._authoredBuildings || []).some(b => Math.hypot(x - b.x, z - b.z) < b.clear)) continue;
                placed.push({ x, z });
                return { x, z };
            }
            return { x: x0 + Math.random() * (x1 - x0), z: z0 + Math.random() * (z1 - z0) };
        };

        const roofs = [];

        // v4.06: split box into side-mesh + roof-mesh (single materials)
        // instead of one 6-material mesh = 6 draw calls per tower.
        const splitBox = (geo, sideMat, topMat) => {
            const grp = new THREE.Group();
            const sideGeo = geo.clone(); sideGeo.groups = [geo.groups[0], geo.groups[1], geo.groups[4], geo.groups[5]]; // +x,-x,+z,-z
            const roofGeo = geo.clone(); roofGeo.groups = [geo.groups[2], geo.groups[3]]; // +y top, -y bottom
            grp.add(new THREE.Mesh(sideGeo, sideMat));
            grp.add(new THREE.Mesh(roofGeo, topMat));
            return grp;
        };
        const prepBuilding = (b) => { b.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return b; };

        // HDB blocks
        for (let i = 0; i < 50; i++) {
            const width = 20 + Math.random() * 10;
            const depth = 20 + Math.random() * 10;
            const height = 30 + Math.random() * 50;

            const buildingGeo = new THREE.BoxGeometry(width, height, depth);
            const building = prepBuilding(splitBox(buildingGeo, pickFacade(height), roofMat));

            const { x, z } = lotPos(-200, 200, -200, 200);
            building.position.set(x, height / 2, z);
            building.castShadow = true;
            building.receiveShadow = true;
            this.scene.add(building);
            roofs.push({ x, z, w: width, d: depth, h: height });
        }

        // CBD skyscrapers — reflective glass curtain walls
        const glassTex = ProceduralTextures.glassCurtain(97);
        glassTex.repeat.set(2, 7);
        const glassMat = new THREE.MeshStandardMaterial({
            map: glassTex, roughness: 0.18, metalness: 0.75, envMapIntensity: 1.3,
            emissiveMap: glassTex.emissiveCanvasTex || null,
            emissive: new THREE.Color(0xffd9a0), emissiveIntensity: 0,
        });
        glassMat.userData.nightGlow = true;
        for (let i = 0; i < 15; i++) {
            const width = 15 + Math.random() * 10;
            const depth = 15 + Math.random() * 10;
            const height = 80 + Math.random() * 120;

            const buildingGeo = new THREE.BoxGeometry(width, height, depth);
            const building = prepBuilding(splitBox(buildingGeo, glassMat, roofMat));

            const { x, z } = lotPos(-100, 100, 100, 300);
            building.position.set(x, height / 2, z);
            building.castShadow = true;
            building.receiveShadow = true;
            this.scene.add(building);
            roofs.push({ x, z, w: width, d: depth, h: height });
        }
        this._addRooftopUnits(roofs);
    }

    // Rooftop plant (v2.61): instanced AC boxes + water tanks on every
    // procedural tower — skyline detail readable from elevated views.
    _addRooftopUnits(roofs) {
        if (!this.scene || !roofs?.length) return 0;
        let seed = 2026;
        const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        const ac = [];
        const tanks = [];
        for (const r of roofs) {
            const n = 2 + Math.floor(rnd() * 2); // 2-3 AC units
            for (let i = 0; i < n; i++) {
                ac.push({
                    x: r.x + (rnd() * 2 - 1) * (r.w / 2 - 1.6),
                    z: r.z + (rnd() * 2 - 1) * (r.d / 2 - 1.6),
                    y: r.h, sx: 1.2 + rnd() * 1.2, sy: 0.6 + rnd() * 0.4, sz: 0.8 + rnd() * 0.6,
                    ry: (rnd() < 0.5 ? 0 : Math.PI / 2),
                });
            }
            if (rnd() < 0.35) {
                tanks.push({
                    x: r.x + (rnd() * 2 - 1) * (r.w / 2 - 2),
                    z: r.z + (rnd() * 2 - 1) * (r.d / 2 - 2),
                    y: r.h, sx: 0.9 + rnd() * 0.5, sy: 1.2 + rnd() * 0.8,
                });
            }
        }
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const Y = new THREE.Vector3(0, 1, 0);
        const v = new THREE.Vector3();
        const s = new THREE.Vector3();
        const acMesh = new THREE.InstancedMesh(
            new THREE.BoxGeometry(1, 1, 1),
            new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.75, metalness: 0.25 }),
            Math.max(1, ac.length));
        ac.forEach((u, i) => {
            q.setFromAxisAngle(Y, u.ry);
            v.set(u.x, u.y + u.sy / 2, u.z);
            s.set(u.sx, u.sy, u.sz);
            m.compose(v, q, s);
            acMesh.setMatrixAt(i, m);
        });
        acMesh.instanceMatrix.needsUpdate = true;
        acMesh.castShadow = true;
        acMesh.receiveShadow = true;
        acMesh.frustumCulled = false;
        this.scene.add(acMesh);
        if (tanks.length) {
            const tankMesh = new THREE.InstancedMesh(
                new THREE.CylinderGeometry(1, 1, 1, 10),
                new THREE.MeshStandardMaterial({ color: 0xb8c0c7, roughness: 0.6, metalness: 0.3 }),
                tanks.length);
            tanks.forEach((u, i) => {
                q.identity();
                v.set(u.x, u.y + u.sy / 2, u.z);
                s.set(u.sx, u.sy, u.sx);
                m.compose(v, q, s);
                tankMesh.setMatrixAt(i, m);
            });
            tankMesh.instanceMatrix.needsUpdate = true;
            tankMesh.castShadow = true;
            tankMesh.receiveShadow = true;
            tankMesh.frustumCulled = false;
            this.scene.add(tankMesh);
        }
        return ac.length + tanks.length;
    }

    createLandmarks() {
        // Marina Bay Sands style skyscraper — glass tower + skypark slab on top
        const mbsTex = ProceduralTextures.glassCurtain(131);
        mbsTex.repeat.set(3, 12);
        const mbsGeo = new THREE.BoxGeometry(25, 150, 25);
        const mbsMat = new THREE.MeshStandardMaterial({
            map: mbsTex, roughness: 0.15, metalness: 0.8, envMapIntensity: 1.4,
            emissiveMap: mbsTex.emissiveCanvasTex || null,
            emissive: new THREE.Color(0xffd9a0), emissiveIntensity: 0,
        });
        mbsMat.userData.nightGlow = true;
        const mbs = new THREE.Mesh(mbsGeo, mbsMat);
        mbs.position.set(0, 75, 150);
        mbs.castShadow = true;
        mbs.receiveShadow = true;
        this.scene.add(mbs);
        const skypark = new THREE.Mesh(
            new THREE.BoxGeometry(34, 3, 30),
            new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.6, metalness: 0.2 })
        );
        skypark.position.set(0, 151.5, 150);
        skypark.castShadow = true; skypark.receiveShadow = true;
        this.scene.add(skypark);
        // Skypark light strip: glowing slab line under the skypark at night.
        const stripMat = new THREE.MeshStandardMaterial({
            color: 0x67e8f9, emissive: new THREE.Color(0x67e8f9), emissiveIntensity: 0,
            roughness: 0.4, metalness: 0.1,
        });
        stripMat.userData.nightGlow = true;
        const skyStrip = new THREE.Mesh(new THREE.BoxGeometry(34.4, 0.35, 30.4), stripMat);
        skyStrip.position.set(0, 150.05, 150);
        this.scene.add(skyStrip);

        // Jewel Changi Airport — glass dome torus at Changi
        const jewel = new THREE.Mesh(
            new THREE.TorusGeometry(11, 3.2, 12, 36),
            new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.12, metalness: 0.7, envMapIntensity: 1.4 })
        );
        jewel.rotation.x = Math.PI / 2;
        jewel.position.set(200, 7, 0);
        jewel.castShadow = true; jewel.receiveShadow = true;
        this.scene.add(jewel);

        // Supertree Grove
        for (let i = 0; i < 12; i++) {
            const trunkGeo = new THREE.CylinderGeometry(1, 1.5, 30, 8);
            const trunkMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
            const trunk = new THREE.Mesh(trunkGeo, trunkMat);
            
            const x = -300 + Math.random() * 100;
            const z = -100 + Math.random() * 100;
            trunk.position.set(x, 15, z);
            this.scene.add(trunk);
        }
    }

    createStreetLights() {
        // Instanced lamp posts along both expressways (pole + glowing head each)
        const spots = [];
        for (let x = -140; x <= 140; x += 28) { spots.push([x, 12, 'z']); spots.push([x, -12, 'z']); }
        for (let z = -140; z <= 140; z += 28) { spots.push([12, z, 'x']); spots.push([-12, z, 'x']); }
        // v4.190: lamp-head positions for GU pooled PointLights (same grid
        // the GLB streetlights use, so pools align either path)
        this.streetlightPositions = spots.map(([x, z, side]) => ({
            x: side === 'x' ? x - Math.sign(x) * 1.4 : x, y: 6,
            z: side === 'z' ? z - Math.sign(z) * 1.4 : z,
        }));
        const poleGeo = new THREE.CylinderGeometry(0.09, 0.15, 6, 6);
        const headGeo = new THREE.SphereGeometry(0.34, 8, 6);
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.6, metalness: 0.6 });
        const headMat = new THREE.MeshStandardMaterial({ color: 0x554411, emissive: 0xffc978, emissiveIntensity: 1.6, roughness: 0.4 });
        const poles = new THREE.InstancedMesh(poleGeo, poleMat, spots.length);
        const heads = new THREE.InstancedMesh(headGeo, headMat, spots.length);
        poles.castShadow = true;
        const dummy = new THREE.Object3D();
        spots.forEach(([x, z, side], i) => {
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.position.set(x, 3, z);
            dummy.updateMatrix();
            poles.setMatrixAt(i, dummy.matrix);
            // head overhangs the road toward the centre line
            const hx = side === 'x' ? x - Math.sign(x) * 1.4 : x;
            const hz = side === 'z' ? z - Math.sign(z) * 1.4 : z;
            dummy.position.set(hx, 6, hz);
            dummy.updateMatrix();
            heads.setMatrixAt(i, dummy.matrix);
        });
        poles.instanceMatrix.needsUpdate = true;
        heads.instanceMatrix.needsUpdate = true;
        this._lampPoles = poles;
        this.scene.add(poles);
        heads.name = 'StreetlightHeads';
        this.scene.add(heads);
        // One-draw-call glow halo over every lamp head (opacity driven by
        // nightF in GraphicsUpgradeSystem; replaces noon-glowing lamps).
        try {
            const glowCv = document.createElement('canvas');
            glowCv.width = 64; glowCv.height = 64;
            const gx = glowCv.getContext('2d');
            const grd = gx.createRadialGradient(32, 32, 2, 32, 32, 30);
            grd.addColorStop(0, 'rgba(255,220,160,1)');
            grd.addColorStop(0.35, 'rgba(255,200,120,0.45)');
            grd.addColorStop(1, 'rgba(255,190,110,0)');
            gx.fillStyle = grd; gx.fillRect(0, 0, 64, 64);
            const glowTex = new THREE.CanvasTexture(glowCv);
            const glowPos = new Float32Array(spots.length * 3);
            spots.forEach(([x, z, side], i) => {
                glowPos[i * 3] = side === 'x' ? x - Math.sign(x) * 1.4 : x;
                glowPos[i * 3 + 1] = 6;
                glowPos[i * 3 + 2] = side === 'z' ? z - Math.sign(z) * 1.4 : z;
            });
            const glowGeo = new THREE.BufferGeometry();
            glowGeo.setAttribute('position', new THREE.BufferAttribute(glowPos, 3));
            const glowMat = new THREE.PointsMaterial({
                map: glowTex, color: 0xffd9a0, size: 4.2, sizeAttenuation: true,
                transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
            });
            const glow = new THREE.Points(glowGeo, glowMat);
            glow.name = 'StreetlightGlow';
            glow.frustumCulled = false;
            this.scene.add(glow);
        } catch (e) { /* ignore */ }
    }

    createFlyer() {
        // Singapore Flyer observation wheel at Marina Bay (rotated in GraphicsUpgradeSystem)
        const group = new THREE.Group();
        group.position.set(90, 0, 185);
        const wheel = new THREE.Group();
        wheel.name = 'SingaporeFlyerWheel';
        wheel.position.y = 18;
        const steel = new THREE.MeshStandardMaterial({ color: 0xd7dde6, roughness: 0.35, metalness: 0.7 });
        // Flyer rim: LED-lit at night (cyan emissive, intensity = nightF x1.15
        // via GraphicsUpgradeSystem nightGlow collection).
        const rimMat = steel.clone();
        rimMat.emissive = new THREE.Color(0x22d3ee);
        rimMat.emissiveIntensity = 0;
        rimMat.userData.nightGlow = true;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(16, 0.45, 10, 48), rimMat);
        rim.castShadow = true;
        wheel.add(rim);
        for (let i = 0; i < 4; i++) {
            const spoke = new THREE.Mesh(new THREE.BoxGeometry(31.5, 0.18, 0.18), steel);
            spoke.rotation.z = (i * Math.PI) / 4;
            wheel.add(spoke);
        }
        const hub = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), steel);
        wheel.add(hub);
        const gondolaColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7];
        for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            const gCol = gondolaColors[i % gondolaColors.length];
            const gMat = new THREE.MeshStandardMaterial({
                color: gCol, roughness: 0.4, metalness: 0.2,
                emissive: new THREE.Color(gCol), emissiveIntensity: 0,
            });
            gMat.userData.nightGlow = true; // capsules glow softly at night
            const gondola = new THREE.Mesh(
                new THREE.BoxGeometry(1.7, 1.5, 1.7), gMat
            );
            gondola.position.set(Math.cos(a) * 16, Math.sin(a) * 16, 0);
            gondola.castShadow = true;
            wheel.add(gondola);
        }
        group.add(wheel);
        for (const sx of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 21, 8), steel);
            leg.position.set(sx * 5, 9, 0);
            leg.rotation.z = sx * -0.5;
            leg.castShadow = true;
            group.add(leg);
        }
        this.scene.add(group);
        this.flyerWheel = wheel;
    }

    createVegetation() {
        // Roadside trees: instanced trunk + canopy blobs (cones read as toys — dropped)
        const canopyMats = [0x2d6a2d, 0x3a7a35, 0x2a5f30, 0x41703a].map(c =>
            new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0.0, flatShading: true }));
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.95, metalness: 0.0 });
        const COUNT = 100;
        const canopyGeo = new THREE.IcosahedronGeometry(2.6, 0);
        const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 4.4, 6);
        const canopies = canopyMats.map(m => {
            const im = new THREE.InstancedMesh(canopyGeo, m, COUNT);
            im.castShadow = true; im.receiveShadow = true;
            return im;
        });
        const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, COUNT);
        trunks.castShadow = true; trunks.receiveShadow = true;
        const counts = [0, 0, 0, 0];
        const dummy = new THREE.Object3D();
        for (let i = 0; i < COUNT; i++) {
            const bucket = i % canopyMats.length;
            const x = -200 + Math.random() * 400;
            const z = -200 + Math.random() * 400;
            const s = 0.8 + Math.random() * 0.6;
            dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
            dummy.position.set(x, 2.2 * s, z);
            dummy.scale.set(s, s, s);
            dummy.updateMatrix();
            trunks.setMatrixAt(i, dummy.matrix);
            dummy.position.set(x, (4.4 + 1.6) * s, z);
            dummy.scale.set(s, s * (0.7 + Math.random() * 0.3), s);
            dummy.updateMatrix();
            canopies[bucket].setMatrixAt(counts[bucket]++, dummy.matrix);
        }
        trunks.count = COUNT;
        trunks.instanceMatrix.needsUpdate = true;
        this.scene.add(trunks);
        canopies.forEach((im, i) => {
            im.count = counts[i];
            im.instanceMatrix.needsUpdate = true;
            this.scene.add(im);
        });
    }

    update(delta) {
        if (this.weather && this.weather.update) {
            this.weather.update(new Date().getHours());
        }
    }
}