import * as THREE from 'three';
import { SingaporeVehicleFactory } from '../improvements/SingaporeVehicles.js';
import { placeInteriorDressing, placePropAt, placeExteriorDressing, CAMPFIRE_SPOTS, setInteriorDressingVisible } from '../improvements/GltfHeroVehicles.js';
import { ProceduralTextures } from './ProceduralTextures.js';
import { distToRects, waterGainFor, campfireGainFor, caveGainFor, dungeonGainFor } from '../improvements/AudioManager.js';
import { encodeModCode, decodeModCode } from './GTAVISystems.js'; // v4.210 mod-code sharing
import { TURF_RUNNERS, raceOrder, betPayout, placePayout } from './TurfClub.js'; // v4.370 horse betting, v4.397 place bets
import { BURGLARY_ITEMS, NOISE_LIMIT, noiseAfter, isCaught, lootValue, burglaryOrder } from './Burglary.js'; // v4.373

/**
 * GTAExpansionSystem — closes the remaining GTA gaps:
 *  - Enterable shops with buy systems: weapon shop, clothes shop, gym, casino (slots + blackjack)
 *  - Vehicle tuning shop: engine / grip / armor / nitro upgrades + respray (drive-in)
 *  - Climbing: stair towers, rooftop platforms and a climbable wall (E to climb)
 *  - Swimming areas: pool + marina basin (slowed movement, buoyancy)
 *  - Flyable helicopter + plane, drivable boats, parachute exit from aircraft
 *  - Dialogue / cutscene-style story scenes (letterbox, typewriter, E/click to advance)
 */

// Saturated deterministic pseudo-random in [0,1)
function rand01(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// v4.369 jetpack tuning (GTA SA's Black Project reward). Pure so tests
// can pin the flight feel without a renderer.
export const JETPACK_THRUST = 26;      // m/s^2 upward while jump is held
export const JETPACK_MAX_RISE = 6;     // m/s cap on upward speed
export const JETPACK_FALL_CLAMP = -2.2; // slow descent while gliding
/** Next vertical velocity for a jetpack wearer (held = thrust). */
export function jetpackLiftFor(velocityY, held, dt = 0.016) {
    const vy = Number(velocityY) || 0;
    if (held) return Math.min(JETPACK_MAX_RISE, vy + JETPACK_THRUST * dt);
    return Math.max(JETPACK_FALL_CLAMP, vy);
}

/** v4.370 lowrider hydraulic tilt (radians) for a bounce timer t: 1 -> 0. */
export function hydraulicTiltFor(t) {
    const tt = Math.max(0, Math.min(1, Number(t) || 0));
    return Math.sin((1 - tt) * 20) * 0.1 * tt;
}

/** v4.396 lowrider competition: score for one bounce at phase p in [0,1) of the
 *  beat cycle - center of the beat scores 100, edges fall off quadratically. */
export function bounceScoreFor(p) {
    const phase = Math.abs(Number(p) || 0) % 1;
    const off = Math.min(phase, 1 - phase); // distance to the beat center
    return Math.max(0, Math.round(100 * (1 - off / 0.5) ** 2));
}

/** v4.396 lowrider competition: multiplier from a streak of good bounces. */
export function bounceStreakMultiplier(streak) {
    return 1 + Math.min(4, Math.floor((Number(streak) || 0) / 5)) * 0.5;
}

const OUTFITS = {
    default: { name: 'Starter Tee', top: 0x2a4a8a, legs: 0x1a2a4a, price: 0 },
    teal: { name: 'Teal Hawker Fit', top: 0x0d9488, legs: 0x134e4a, price: 100 },
    red: { name: 'Delivery Rider Red', top: 0xdc2626, legs: 0x7f1d1d, price: 150 },
    stealth: { name: 'Night Stealth Black', top: 0x111827, legs: 0x030712, price: 250 },
    gold: { name: 'Boss Gold', top: 0xd4af37, legs: 0x713f12, price: 500 },
};

const SPEAKERS = {
    Narrator: '#94a3b8', 'Ah Beng': '#38bdf8', 'Auntie Mei': '#f472b6',
    'Officer Lim': '#60a5fa', 'Uncle Wong': '#facc15', 'Dealer': '#a78bfa',
};

const SCENES = {
    intro: [
        { s: 'Narrator', t: 'Singapore, 2026. A young man steps off the MRT with SGD 500 and a taxi licence in his pocket.' },
        { s: 'Ah Beng', t: 'Right. New island, new life. Time to make some real money — the legal way. Mostly.' },
        { s: 'Auntie Mei', t: 'Ah Beng! Your safehouse key is under the mat. And boy — stay out of trouble with the SPF, ah?' },
        { s: 'Ah Beng', t: 'No promises, Auntie. But I\'ll try. First stop: make a name in this city.' },
    ],
    safehouse: [
        { s: 'Ah Beng', t: 'Home. Small, but it\'s mine. Park the car outside, rest the legs — tomorrow the city pays.' },
        { s: 'Narrator', t: 'Safehouses heal you, save your game, and store your vehicle in the garage.' },
    ],
    casino: [
        { s: 'Dealer', t: 'Welcome to Marina Sands, sir. Slots, blackjack... the house always smiles here.' },
        { s: 'Ah Beng', t: 'Then let\'s see if today the house frowns. Deal me in.' },
    ],
};

// v4.394: short chapter-opening scenes for the story arc - character
// continuity across Ah Beng's rise, reusing the SPEAKERS cast and the
// cutscene machinery. Two lines each keeps them skippable.
export const CHAPTER_SCENES = {
    1: [
        { s: 'Narrator', t: 'Chapter 1. A young man, SGD 500 and a taxi licence. Singapore does not wait.' },
        { s: 'Ah Beng', t: 'New island, new life. Let\'s see what this city pays for a honest day.' },
    ],
    2: [
        { s: 'Uncle Wong', t: 'The hawker list is not a menu, boy. Every stall owes somebody.' },
        { s: 'Ah Beng', t: 'Then I\'ll do the deliveries and learn who owes who.' },
    ],
    3: [
        { s: 'Ah Beng', t: 'One box, no questions, after dark. The city looks different at 3am.' },
        { s: 'Narrator', t: 'It is at night that Ah Beng\'s name starts to travel.' },
    ],
    4: [
        { s: 'Dealer', t: 'The casino job went well? Then Marina is your kind of heat.' },
        { s: 'Ah Beng', t: 'Heat I can handle. It\'s the cooling off period I worry about.' },
    ],
    5: [
        { s: 'Officer Lim', t: 'Orchard road, evening rush. Keep it clean, and we stay friends.' },
        { s: 'Ah Beng', t: 'Clean as the MRT floor, sir.' },
    ],
    6: [
        { s: 'Uncle Wong', t: 'Jurong port pays cash for quiet drivers. Quiet, understand?' },
        { s: 'Ah Beng', t: 'I\'m a taxi driver. Quiet is the job.' },
    ],
    7: [
        { s: 'Officer Lim', t: 'Woodlands border. Something crossed that shouldn\'t have.' },
        { s: 'Ah Beng', t: 'And I just happen to be driving away from it. Typical Tuesday.' },
    ],
    8: [
        { s: 'Auntie Mei', t: 'Punggol safehouse. You have money and now enemies, boy. Rest here.' },
        { s: 'Ah Beng', t: 'Thanks, Auntie. Keep the kopi warm.' },
    ],
    9: [
        { s: 'Dealer', t: 'The big one, Orchard. Everyone wants a piece of this score.' },
        { s: 'Ah Beng', t: 'Then let them want. I\'ll take the piece that pays.' },
    ],
    10: [
        { s: 'Narrator', t: 'Marina Bay. Everything Ah Beng built meets everyone he crossed.' },
        { s: 'Ah Beng', t: 'Alright. Let\'s settle this like Singaporeans - quietly, then all at once.' },
    ],
    11: [
        { s: 'Narrator', t: 'Chapter 11. The papers called it a marina accident. Ah Beng called it Tuesday.' },
        { s: 'Ah Beng', t: 'One last delivery to Changi. Then I sleep for a week.' },
    ],
    12: [
        { s: 'Narrator', t: 'Chapter 12. Sunrise over the bay, and the city is still standing.' },
        { s: 'Ah Beng', t: 'Same skyline that watched me arrive. Let\'s give it a good morning.' },
    ],
    13: [
        { s: 'Narrator', t: 'Chapter 13. A new office, same skyline. Ah Beng is the boss now - and bosses do not sleep.' },
        { s: 'Ah Beng', t: 'Nice desk. Shame about the paperwork.' },
    ],
    14: [
        { s: 'Uncle Wong', t: 'Hawker network wants a new driver. You look like you can eat paperwork, boy.' },
        { s: 'Ah Beng', t: 'I can eat chilli crab too. Where do we start?' },
    ],
    15: [
        { s: 'Narrator', t: 'Chapter 15. Sentosa at dusk: the last ride of the arc, and the city glitters behind.' },
        { s: 'Ah Beng', t: 'One more sunset run. Then I rest. Maybe.' },
    ],
};

export class GTAExpansionSystem {
    constructor(game) {
        this.game = game;
        this.scene = game.scene;
        this.player = game.player;

        // Player extension state
        const p = this.player;
        if (p) {
            p.weapons = p.weapons || { pistol: false, smg: false, rifle: false };
            p.equippedWeapon = p.equippedWeapon || null;
            p.strength = p.strength ?? 1;
            p.money = p.money ?? 500;
        }
        this.ownedOutfits = new Set(['default']);
        this.currentOutfit = 'default';
        this.flags = { introPlayed: false, safehouseScene: false, casinoScene: false };
        this._lastMissionCompleted = 0;
        this._chapterSceneTimer = -1;
        this._introTimer = 2.0;

        this.waterRects = [
            { x: 185, z: 95, hw: 22, hd: 14 },    // swimming pool / lagoon
            { x: 190, z: -160, hw: 24, hd: 16 },  // marina boat basin
        ];
        this.platforms = [];   // {x,z,hw,hd,topY}
        this.climbZones = [];  // {base:Vector3, top:Vector3}
        this.climbAnim = null;
        this.insideShop = null;
        this._keys = new Set();
        this._nitroTimer = 0;
        this._prevVehicle = null;
        this._parachuting = false;
        this._jetpackPickup = null;
        this._jetpackFlame = null;
        this._hydraulicT = 0;
        this._hydraulicVehicle = null;

        this.shops = {
            weapon: { name: 'Ordnance SG — Weapons', exterior: new THREE.Vector3(90, 0, -40), interior: new THREE.Vector3(1000, 0, 800), beam: 0xef4444, floor: 0x334155, wall: 0x64748b },
            clothes: { name: 'Orchard Threads — Clothes', exterior: new THREE.Vector3(-90, 0, 80), interior: new THREE.Vector3(1100, 0, 800), beam: 0xec4899, floor: 0x831843, wall: 0xfbcfe8 },
            gym: { name: 'HWANG GYM', exterior: new THREE.Vector3(140, 0, 40), interior: new THREE.Vector3(1200, 0, 800), beam: 0x22c55e, floor: 0x14532d, wall: 0xbbf7d0 },
            casino: { name: 'Marina Sands Casino', exterior: new THREE.Vector3(180, 0, -140), interior: new THREE.Vector3(1300, 0, 800), beam: 0xf59e0b, floor: 0x451a03, wall: 0xfde68a },
            kopitiam: { name: 'Ah Huat Kopitiam', exterior: new THREE.Vector3(48, 0, -48), interior: new THREE.Vector3(1400, 0, 800), beam: 0xfb923c, floor: 0x7c2d12, wall: 0xfed7aa },
            tattoo: { name: 'Golden Mile Tattoo', exterior: new THREE.Vector3(-60, 0, -120), interior: new THREE.Vector3(1500, 0, 800), beam: 0xa855f7, floor: 0x2e1065, wall: 0xe9d5ff },
            barber: { name: 'Barisan Barber SG', exterior: new THREE.Vector3(110, 0, 60), interior: new THREE.Vector3(1600, 0, 800), beam: 0x38bdf8, floor: 0x0c4a6e, wall: 0xbae6fd },
            electronics: { name: 'Sim Lim SG — Electronics', exterior: new THREE.Vector3(-170, 0, 40), interior: new THREE.Vector3(1700, 0, 800), beam: 0x22d3ee, floor: 0x164e63, wall: 0xa5f3fc },
            pawnshop: { name: 'Cash Converters SG — Pawn', exterior: new THREE.Vector3(80, 0, 120), interior: new THREE.Vector3(1800, 0, 800), beam: 0xfacc15, floor: 0x713f12, wall: 0xfde68a },
            pitstop: { name: 'Pitstop Auto SG', exterior: new THREE.Vector3(54, 0, 140), interior: new THREE.Vector3(1900, 0, 800), beam: 0xeab308, floor: 0x44403c, wall: 0xd6d3d1 },
            mart: { name: '24H Marts SG', exterior: new THREE.Vector3(-140, 0, -60), interior: new THREE.Vector3(2000, 0, 800), beam: 0x4ade80, floor: 0x14532d, wall: 0xdcfce7 },
            hardware: { name: 'HomeFix Hardware SG', exterior: new THREE.Vector3(-40, 0, 150), interior: new THREE.Vector3(2100, 0, 800), beam: 0xf97316, floor: 0x57534e, wall: 0xe7e5e4 },
            carlot: { name: 'Second-Hand Car Lot SG', exterior: new THREE.Vector3(150, 0, -190), interior: new THREE.Vector3(2200, 0, 800), beam: 0x38bdf8, floor: 0x374151, wall: 0xbfdbfe },
            ferry: { name: 'Marina South Ferry Terminal', exterior: new THREE.Vector3(20, 0, 230), interior: new THREE.Vector3(2300, 0, 800), beam: 0x67e8f9, floor: 0x0e7490, wall: 0xcffafe },
            arcade: { name: 'Timezone Arcade SG', exterior: new THREE.Vector3(-180, 0, 120), interior: new THREE.Vector3(2400, 0, 800), beam: 0xe879f9, floor: 0x3b0764, wall: 0xf5d0fe },
            hawker: { name: 'Maxwell Food Centre', exterior: new THREE.Vector3(-30, 0, 20), interior: new THREE.Vector3(2500, 0, 800), beam: 0xfb7185, floor: 0x7f1d1d, wall: 0xfecdd3 },
            turfclub: { name: 'Turf Club SG', exterior: new THREE.Vector3(-100, 0, 140), interior: new THREE.Vector3(23400, 0, 800), beam: 0x84cc16, floor: 0x14532d, wall: 0xd9f99d },
            burglary: { name: 'HDB Unit (night entry)', exterior: new THREE.Vector3(-120, 0, 160), interior: new THREE.Vector3(23500, 0, 800), beam: 0x64748b, floor: 0x292524, wall: 0xd6d3d1 },
            bookshop: { name: 'Kinokuniya SG — Books', exterior: new THREE.Vector3(-120, 0, -30), interior: new THREE.Vector3(2600, 0, 800), beam: 0xa78bfa, floor: 0x4c1d95, wall: 0xede9fe },
            petshop: { name: 'Pet Lovers Centre SG', exterior: new THREE.Vector3(90, 0, -170), interior: new THREE.Vector3(2700, 0, 800), beam: 0xf9a8d4, floor: 0x831843, wall: 0xfbcfe8 },
            cinema: { name: 'Cathay Cineleisure SG', exterior: new THREE.Vector3(170, 0, 90), interior: new THREE.Vector3(2800, 0, 800), beam: 0xf43f5e, floor: 0x450a0a, wall: 0x881337 },
            pharmacy: { name: 'Guardian Pharmacy SG', exterior: new THREE.Vector3(-70, 0, -160), interior: new THREE.Vector3(2900, 0, 800), beam: 0x2dd4bf, floor: 0x134e4a, wall: 0xccfbf1 },
            hotel: { name: 'Hotel Boss SG — Rooms', exterior: new THREE.Vector3(200, 0, 180), interior: new THREE.Vector3(3000, 0, 800), beam: 0xfbbf24, floor: 0x451a03, wall: 0xfef3c7 },
            clinic: { name: 'Raffles Medical SG — Hospital', exterior: new THREE.Vector3(-20, 0, -200), interior: new THREE.Vector3(3100, 0, 800), beam: 0xffffff, floor: 0xe2e8f0, wall: 0xf8fafc },
            bank: { name: 'DBS Branch SG — Bank', exterior: new THREE.Vector3(60, 0, -20), interior: new THREE.Vector3(3200, 0, 800), beam: 0x3b82f6, floor: 0x1e3a8a, wall: 0xdbeafe },
            club: { name: 'Zouk SG — Nightclub', exterior: new THREE.Vector3(-160, 0, 170), interior: new THREE.Vector3(3300, 0, 800), beam: 0xe879f9, floor: 0x18181b, wall: 0x3f3f46 },
            airport: { name: 'Changi Airport T1 SG', exterior: new THREE.Vector3(230, 0, -60), interior: new THREE.Vector3(3400, 0, 800), beam: 0x38bdf8, floor: 0x0c4a6e, wall: 0xe0f2fe },
            police: { name: 'Cantonment Police Division SG', exterior: new THREE.Vector3(-190, 0, -140), interior: new THREE.Vector3(3500, 0, 800), beam: 0x3b82f6, floor: 0x1e3a8a, wall: 0xbfdbfe },
            spa: { name: 'Healing Spa SG', exterior: new THREE.Vector3(40, 0, 190), interior: new THREE.Vector3(3600, 0, 800), beam: 0x34d399, floor: 0x064e3b, wall: 0xd1fae5 },
            mrt: { name: 'Orchard MRT Station SG', exterior: new THREE.Vector3(-40, 0, -40), interior: new THREE.Vector3(3700, 0, 800), beam: 0xef4444, floor: 0x7f1d1d, wall: 0xfecaca },
            escape: { name: 'Escape Room SG — The Vault', exterior: new THREE.Vector3(150, 0, 30), interior: new THREE.Vector3(3800, 0, 800), beam: 0xa855f7, floor: 0x2e1065, wall: 0xe9d5ff },
            pool: { name: 'Bishan CC Pool SG', exterior: new THREE.Vector3(-120, 0, 210), interior: new THREE.Vector3(3900, 0, 800), beam: 0x22d3ee, floor: 0x164e63, wall: 0xa5f3fc },
            carpark: { name: 'UBI Multi-Storey Carpark SG', exterior: new THREE.Vector3(120, 0, -120), interior: new THREE.Vector3(4000, 0, 800), beam: 0xfacc15, floor: 0x374151, wall: 0x9ca3af },
            library: { name: 'NLB Library SG', exterior: new THREE.Vector3(-160, 0, -60), interior: new THREE.Vector3(4100, 0, 800), beam: 0x34d399, floor: 0x78350f, wall: 0xfde68a },
            bowling: { name: 'Kallang Bowl SG', exterior: new THREE.Vector3(180, 0, 140), interior: new THREE.Vector3(4200, 0, 800), beam: 0x38bdf8, floor: 0x1e3a8a, wall: 0xbfdbfe },
            carwash: { name: 'Lava Auto Spa SG — Car Wash', exterior: new THREE.Vector3(100, 0, 160), interior: new THREE.Vector3(4300, 0, 800), beam: 0x38bdf8, floor: 0x075985, wall: 0xbae6fd },
            rooftop: { name: 'Level 33 Rooftop Bar SG', exterior: new THREE.Vector3(190, 0, -170), interior: new THREE.Vector3(4400, 0, 800), beam: 0xf59e0b, floor: 0x451a03, wall: 0xfef3c7 },
            climbing: { name: 'OnTheRock Climbing SG', exterior: new THREE.Vector3(-190, 0, 60), interior: new THREE.Vector3(4500, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            vr: { name: 'VR Esports Arena SG', exterior: new THREE.Vector3(-60, 0, 150), interior: new THREE.Vector3(4600, 0, 800), beam: 0x22d3ee, floor: 0x083344, wall: 0xa5f3fc },
            driving: { name: 'SSD Driving Centre SG', exterior: new THREE.Vector3(150, 0, 190), interior: new THREE.Vector3(4700, 0, 800), beam: 0xfacc15, floor: 0x422006, wall: 0xfef9c3 },
            photo: { name: 'Studio One Photography SG', exterior: new THREE.Vector3(70, 0, -190), interior: new THREE.Vector3(4800, 0, 800), beam: 0xf9a8d4, floor: 0x500724, wall: 0xfce7f3 },
            cooking: { name: 'The Cooking Studio SG', exterior: new THREE.Vector3(-30, 0, 120), interior: new THREE.Vector3(4900, 0, 800), beam: 0xfb923c, floor: 0x7c2d12, wall: 0xffedd5 },
            ktv: { name: 'Karaoke KTV Lounge SG', exterior: new THREE.Vector3(110, 0, -150), interior: new THREE.Vector3(5000, 0, 800), beam: 0xe879f9, floor: 0x3b0764, wall: 0xf5d0fe },
            garden: { name: 'Tengah Community Garden SG', exterior: new THREE.Vector3(0, 0, -230), interior: new THREE.Vector3(5100, 0, 800), beam: 0x4ade80, floor: 0x14532d, wall: 0xdcfce7 },
            boardgames: { name: 'Memory Lane Board Games Café SG', exterior: new THREE.Vector3(-90, 0, -220), interior: new THREE.Vector3(5200, 0, 800), beam: 0xa78bfa, floor: 0x2e1065, wall: 0xe9d5ff },
            prawning: { name: 'Bishan Prawning Pond SG', exterior: new THREE.Vector3(60, 0, 230), interior: new THREE.Vector3(5300, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xbae6fd },
            pottery: { name: 'T studio Pottery SG', exterior: new THREE.Vector3(-200, 0, -30), interior: new THREE.Vector3(5400, 0, 800), beam: 0xfb923c, floor: 0x431407, wall: 0xffedd5 },
            chess: { name: 'Tiong Bahru Chess Corner SG', exterior: new THREE.Vector3(30, 0, -90), interior: new THREE.Vector3(5500, 0, 800), beam: 0xe7e5e4, floor: 0x44403c, wall: 0xe7e5e4 },
            whisky: { name: 'The Whisky Lounge SG', exterior: new THREE.Vector3(210, 0, 60), interior: new THREE.Vector3(5600, 0, 800), beam: 0xd97706, floor: 0x451a03, wall: 0xfde68a },
            jigsaw: { name: 'Jigsaw Café SG', exterior: new THREE.Vector3(-150, 0, 140), interior: new THREE.Vector3(5700, 0, 800), beam: 0x38bdf8, floor: 0x0c4a6e, wall: 0xe0f2fe },
            gelato: { name: 'Venezia Gelato SG', exterior: new THREE.Vector3(-170, 0, 90), interior: new THREE.Vector3(5800, 0, 800), beam: 0xf9a8d4, floor: 0x500724, wall: 0xfce7f3 },
            bubbletea: { name: 'Koi Bubble Tea SG', exterior: new THREE.Vector3(80, 0, 80), interior: new THREE.Vector3(5900, 0, 800), beam: 0xfacc15, floor: 0x451a03, wall: 0xfef9c3 },
            trampoline: { name: 'BOUNCE Trampoline Park SG', exterior: new THREE.Vector3(-40, 0, 180), interior: new THREE.Vector3(6000, 0, 800), beam: 0x818cf8, floor: 0x1e1b4b, wall: 0xc7d2fe },
            florist: { name: 'Same Day Florist SG', exterior: new THREE.Vector3(140, 0, -60), interior: new THREE.Vector3(6100, 0, 800), beam: 0xf472b6, floor: 0x500724, wall: 0xfce7f3 },
            icerink: { name: 'Kallang Ice World SG', exterior: new THREE.Vector3(-40, 0, -170), interior: new THREE.Vector3(6200, 0, 800), beam: 0x7dd3fc, floor: 0x082f49, wall: 0xe0f2fe },
            windtunnel: { name: 'Wind Tunnel SG — Indoor Skydiving', exterior: new THREE.Vector3(190, 0, 190), interior: new THREE.Vector3(6300, 0, 800), beam: 0x818cf8, floor: 0x1e1b4b, wall: 0xe0e7ff },
            snooker: { name: 'Hippos Snooker Hall SG', exterior: new THREE.Vector3(-80, 0, 200), interior: new THREE.Vector3(6400, 0, 800), beam: 0x22c55e, floor: 0x052e16, wall: 0xbbf7d0 },
            nightmarket: { name: 'Pasar Malam Night Market SG', exterior: new THREE.Vector3(160, 0, 200), interior: new THREE.Vector3(6500, 0, 800), beam: 0xf43f5e, floor: 0x500724, wall: 0xfbcfe8 },
            vinyl: { name: 'Vinyl Records SG', exterior: new THREE.Vector3(-130, 0, -190), interior: new THREE.Vector3(6600, 0, 800), beam: 0x111827, floor: 0x292524, wall: 0xe7e5e4 },
            perfume: { name: 'Fragrance Atelier SG', exterior: new THREE.Vector3(90, 0, -210), interior: new THREE.Vector3(6700, 0, 800), beam: 0xc4b5fd, floor: 0x2e1065, wall: 0xede9fe },
            darts: { name: 'Bulls & Barrels Darts Bar SG', exterior: new THREE.Vector3(55, 0, 190), interior: new THREE.Vector3(6800, 0, 800), beam: 0xef4444, floor: 0x450a0a, wall: 0xfecaca },
            omakase: { name: 'Sakura Omakase SG', exterior: new THREE.Vector3(215, 0, -110), interior: new THREE.Vector3(6900, 0, 800), beam: 0xf8fafc, floor: 0x292524, wall: 0xf5f5f4 },
            graffiti: { name: 'Graffiti Studio SG', exterior: new THREE.Vector3(-190, 0, -90), interior: new THREE.Vector3(7000, 0, 800), beam: 0xec4899, floor: 0x18181b, wall: 0xe4e4e7 },
            shoeshine: { name: 'Shoe Shine Bar SG', exterior: new THREE.Vector3(45, 0, 215), interior: new THREE.Vector3(7100, 0, 800), beam: 0xd6d3d1, floor: 0x44403c, wall: 0xf5f5f4 },
            fortune: { name: 'Fortune Café SG', exterior: new THREE.Vector3(-110, 0, -40), interior: new THREE.Vector3(7200, 0, 800), beam: 0xa78bfa, floor: 0x2e1065, wall: 0xede9fe },
            petgroom: { name: 'Pawsh Pet Grooming SG', exterior: new THREE.Vector3(175, 0, 175), interior: new THREE.Vector3(7300, 0, 800), beam: 0xf9a8d4, floor: 0x500724, wall: 0xfce7f3 },
            karting: { name: 'Kartright Indoor Karting SG', exterior: new THREE.Vector3(170, 0, 230), interior: new THREE.Vector3(7400, 0, 800), beam: 0xef4444, floor: 0x18181b, wall: 0xd4d4d8 },
            teahouse: { name: 'Teahouse by the Lake SG', exterior: new THREE.Vector3(-215, 0, 120), interior: new THREE.Vector3(7500, 0, 800), beam: 0x86efac, floor: 0x14532d, wall: 0xdcfce7 },
            ramen: { name: 'Ramen Bar Ippudo-style SG', exterior: new THREE.Vector3(120, 0, -30), interior: new THREE.Vector3(7600, 0, 800), beam: 0xef4444, floor: 0x450a0a, wall: 0xfecaca },
            bonsai: { name: 'Bonsai Omiya SG', exterior: new THREE.Vector3(-60, 0, -215), interior: new THREE.Vector3(7700, 0, 800), beam: 0x4ade80, floor: 0x14532d, wall: 0xdcfce7 },
            archery: { name: 'ArrowZone Archery SG', exterior: new THREE.Vector3(-100, 0, -170), interior: new THREE.Vector3(7800, 0, 800), beam: 0xef4444, floor: 0x450a0a, wall: 0xfecaca },
            kineticsand: { name: 'Kinetic Sand Studio SG', exterior: new THREE.Vector3(185, 0, -180), interior: new THREE.Vector3(7900, 0, 800), beam: 0xfacc15, floor: 0x422006, wall: 0xfef9c3 },
            candle: { name: 'Candle Atelier SG', exterior: new THREE.Vector3(130, 0, 190), interior: new THREE.Vector3(8000, 0, 800), beam: 0xfbbf24, floor: 0x451a03, wall: 0xfef3c7 },
            terrarium: { name: 'Terrarium Workshop SG', exterior: new THREE.Vector3(-215, 0, -120), interior: new THREE.Vector3(8100, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            glassblow: { name: 'Glassblowing Studio SG', exterior: new THREE.Vector3(205, 0, -190), interior: new THREE.Vector3(8200, 0, 800), beam: 0xfb923c, floor: 0x431407, wall: 0xffedd5 },
            soap: { name: 'Soap Making Studio SG', exterior: new THREE.Vector3(15, 0, -225), interior: new THREE.Vector3(8300, 0, 800), beam: 0xf9a8d4, floor: 0x500724, wall: 0xfce7f3 },
            leather: { name: 'Leather Workshop SG', exterior: new THREE.Vector3(-185, 0, 175), interior: new THREE.Vector3(8400, 0, 800), beam: 0xb45309, floor: 0x451a03, wall: 0xfde68a },
            honey: { name: 'Honey Farm Shop SG', exterior: new THREE.Vector3(135, 0, 215), interior: new THREE.Vector3(8500, 0, 800), beam: 0xfacc15, floor: 0x422006, wall: 0xfef9c3 },
            macaron: { name: 'Macaron Atelier SG', exterior: new THREE.Vector3(-145, 0, 215), interior: new THREE.Vector3(8600, 0, 800), beam: 0xf9a8d4, floor: 0x500724, wall: 0xfce7f3 },
            kite: { name: 'Kite Workshop SG', exterior: new THREE.Vector3(225, 0, -40), interior: new THREE.Vector3(8700, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            axe: { name: 'Axe Throwing SG', exterior: new THREE.Vector3(-205, 0, 40), interior: new THREE.Vector3(8800, 0, 800), beam: 0xb45309, floor: 0x451a03, wall: 0xfde68a },
            hotpot: { name: 'Hotpot Buffet SG', exterior: new THREE.Vector3(105, 0, 215), interior: new THREE.Vector3(8900, 0, 800), beam: 0xef4444, floor: 0x450a0a, wall: 0xfecaca },
            volleyball: { name: 'Beach Volleyball Court SG', exterior: new THREE.Vector3(-235, 0, -40), interior: new THREE.Vector3(9000, 0, 800), beam: 0xfacc15, floor: 0x713f12, wall: 0xfef9c3 },
            bakery: { name: 'Heritage Bakery SG', exterior: new THREE.Vector3(175, 0, 235), interior: new THREE.Vector3(9100, 0, 800), beam: 0xfb923c, floor: 0x431407, wall: 0xffedd5 },
            floorball: { name: 'Floorball Arena SG', exterior: new THREE.Vector3(-120, 0, -230), interior: new THREE.Vector3(9200, 0, 800), beam: 0x818cf8, floor: 0x1e1b4b, wall: 0xe0e7ff },
            donuts: { name: 'Doughnut Lab SG', exterior: new THREE.Vector3(65, 0, 235), interior: new THREE.Vector3(9300, 0, 800), beam: 0xec4899, floor: 0x500724, wall: 0xfce7f3 },
            futsal: { name: 'Futsal Arena SG', exterior: new THREE.Vector3(-160, 0, -230), interior: new THREE.Vector3(9400, 0, 800), beam: 0x22c55e, floor: 0x14532d, wall: 0xbbf7d0 },
            mochi: { name: 'Mochi Lab SG', exterior: new THREE.Vector3(150, 0, 235), interior: new THREE.Vector3(9500, 0, 800), beam: 0xfbcfe8, floor: 0x500724, wall: 0xfce7f3 },
            minigolf: { name: 'Glow Mini Golf SG', exterior: new THREE.Vector3(-225, 0, -170), interior: new THREE.Vector3(9600, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xbbf7d0 },
            cheese: { name: 'The Cheese Bar SG', exterior: new THREE.Vector3(225, 0, 40), interior: new THREE.Vector3(9700, 0, 800), beam: 0xfacc15, floor: 0x422006, wall: 0xfef9c3 },
            chocolate: { name: 'Chocolate Factory SG', exterior: new THREE.Vector3(-95, 0, 230), interior: new THREE.Vector3(9800, 0, 800), beam: 0x92400e, floor: 0x451a03, wall: 0xfde68a },
            icebath: { name: 'Ice Bath Recovery SG', exterior: new THREE.Vector3(215, 0, -215), interior: new THREE.Vector3(9900, 0, 800), beam: 0x7dd3fc, floor: 0x082f49, wall: 0xe0f2fe },
            flea: { name: 'Flea Market SG', exterior: new THREE.Vector3(-235, 0, 60), interior: new THREE.Vector3(10000, 0, 800), beam: 0xf59e0b, floor: 0x451a03, wall: 0xfef3c7 },
            prata: { name: 'Prata House SG', exterior: new THREE.Vector3(135, 0, -225), interior: new THREE.Vector3(10100, 0, 800), beam: 0xfb923c, floor: 0x431407, wall: 0xffedd5 },
            durian: { name: 'Durian Stall SG', exterior: new THREE.Vector3(-105, 0, 185), interior: new THREE.Vector3(10200, 0, 800), beam: 0x84cc16, floor: 0x365314, wall: 0xecfccb },
            gramophone: { name: 'Gramophone Café SG', exterior: new THREE.Vector3(195, 0, 100), interior: new THREE.Vector3(10300, 0, 800), beam: 0xd6d3d1, floor: 0x44403c, wall: 0xf5f5f4 },
            rooftopCinema: { name: 'Rooftop Cinema SG', exterior: new THREE.Vector3(-135, 0, -205), interior: new THREE.Vector3(10400, 0, 800), beam: 0x818cf8, floor: 0x1e1b4b, wall: 0xe0e7ff },
            pettingzoo: { name: 'Petting Zoo Café SG', exterior: new THREE.Vector3(235, 0, -140), interior: new THREE.Vector3(10500, 0, 800), beam: 0x4ade80, floor: 0x14532d, wall: 0xdcfce7 },
            bubblefootball: { name: 'Bubble Football SG', exterior: new THREE.Vector3(-245, 0, 160), interior: new THREE.Vector3(10600, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            waffle: { name: 'Waffle House SG', exterior: new THREE.Vector3(95, 0, -235), interior: new THREE.Vector3(10700, 0, 800), beam: 0xf59e0b, floor: 0x451a03, wall: 0xfef3c7 },
            bungee: { name: 'Bungee Tower SG', exterior: new THREE.Vector3(-255, 0, -60), interior: new THREE.Vector3(10800, 0, 800), beam: 0xef4444, floor: 0x450a0a, wall: 0xfecaca },
            churros: { name: 'Churros Stand SG', exterior: new THREE.Vector3(215, 0, 215), interior: new THREE.Vector3(10900, 0, 800), beam: 0xf59e0b, floor: 0x451a03, wall: 0xfef3c7 },
            lasertag: { name: 'Laser Tag Arena SG', exterior: new THREE.Vector3(-245, 0, -150), interior: new THREE.Vector3(11000, 0, 800), beam: 0xef4444, floor: 0x18181b, wall: 0x3f3f46 },
            pancakes: { name: 'Pancake House SG', exterior: new THREE.Vector3(45, 0, -245), interior: new THREE.Vector3(11100, 0, 800), beam: 0xfbbf24, floor: 0x451a03, wall: 0xfef3c7 },
            floattank: { name: 'Float Tank Studio SG', exterior: new THREE.Vector3(-255, 0, 190), interior: new THREE.Vector3(11200, 0, 800), beam: 0x7dd3fc, floor: 0x082f49, wall: 0xe0f2fe },
            herbal: { name: 'Herbal Medicine Hall SG', exterior: new THREE.Vector3(205, 0, -235), interior: new THREE.Vector3(11300, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            bubblepop: { name: 'Bubble Pop Hall SG', exterior: new THREE.Vector3(-225, 0, 215), interior: new THREE.Vector3(11400, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            journal: { name: 'Journaling Café SG', exterior: new THREE.Vector3(155, 0, -215), interior: new THREE.Vector3(11500, 0, 800), beam: 0xa78bfa, floor: 0x2e1065, wall: 0xede9fe },
            snowcity: { name: 'Snow City SG', exterior: new THREE.Vector3(-245, 0, -190), interior: new THREE.Vector3(11600, 0, 800), beam: 0xe0f2fe, floor: 0x082f49, wall: 0xf0f9ff },
            icekacang: { name: 'Ice Kacang Stall SG', exterior: new THREE.Vector3(65, 0, -245), interior: new THREE.Vector3(11700, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            fishspa: { name: 'Fish Spa SG', exterior: new THREE.Vector3(-245, 0, -230), interior: new THREE.Vector3(12800, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            birdsong: { name: 'Birdsong Café SG', exterior: new THREE.Vector3(245, 0, 190), interior: new THREE.Vector3(12900, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            planetarium: { name: 'Planetarium SG', exterior: new THREE.Vector3(-155, 0, -245), interior: new THREE.Vector3(13000, 0, 800), beam: 0x818cf8, floor: 0x1e1b4b, wall: 0xe0e7ff },
            calligraphy: { name: 'Calligraphy Studio SG', exterior: new THREE.Vector3(255, 0, -60), interior: new THREE.Vector3(13100, 0, 800), beam: 0xa78bfa, floor: 0x2e1065, wall: 0xede9fe },
            muraltour: { name: 'Mural Tour Desk SG', exterior: new THREE.Vector3(-75, 0, 255), interior: new THREE.Vector3(13200, 0, 800), beam: 0xec4899, floor: 0x500724, wall: 0xfce7f3 },
            sourdough: { name: 'Sourdough School SG', exterior: new THREE.Vector3(225, 0, 245), interior: new THREE.Vector3(13300, 0, 800), beam: 0xf59e0b, floor: 0x451a03, wall: 0xfef3c7 },
            floatbreakfast: { name: 'Floating Breakfast Pool SG', exterior: new THREE.Vector3(-255, 0, -160), interior: new THREE.Vector3(13400, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            rotibakar: { name: 'Roti Bakar Stall SG', exterior: new THREE.Vector3(175, 0, -245), interior: new THREE.Vector3(13500, 0, 800), beam: 0xfb923c, floor: 0x431407, wall: 0xffedd5 },
            weaving: { name: 'Weaving Studio SG', exterior: new THREE.Vector3(-85, 0, 255), interior: new THREE.Vector3(13600, 0, 800), beam: 0xa78bfa, floor: 0x2e1065, wall: 0xede9fe },
            kakigori: { name: 'Kakigōri Café SG', exterior: new THREE.Vector3(255, 0, -175), interior: new THREE.Vector3(13700, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            duckpin: { name: 'Duckpin Bowling SG', exterior: new THREE.Vector3(-235, 0, 225), interior: new THREE.Vector3(13800, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            reflexology: { name: 'Reflexology Studio SG', exterior: new THREE.Vector3(145, 0, -255), interior: new THREE.Vector3(13900, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            herbals: { name: 'Herb Garden Workshop SG', exterior: new THREE.Vector3(-255, 0, 100), interior: new THREE.Vector3(14000, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            kintsugi: { name: 'Kintsugi Studio SG', exterior: new THREE.Vector3(255, 0, 120), interior: new THREE.Vector3(14100, 0, 800), beam: 0xd4af37, floor: 0x451a03, wall: 0xfef3c7 },
            apambalik: { name: 'Apam Balik Stall SG', exterior: new THREE.Vector3(-255, 0, -215), interior: new THREE.Vector3(14200, 0, 800), beam: 0xf59e0b, floor: 0x451a03, wall: 0xfef3c7 },
            bubur: { name: 'Bubur Cha Cha Stall SG', exterior: new THREE.Vector3(135, 0, 255), interior: new THREE.Vector3(14300, 0, 800), beam: 0xec4899, floor: 0x500724, wall: 0xfce7f3 },
            pau: { name: 'Pau Stall SG', exterior: new THREE.Vector3(-185, 0, 245), interior: new THREE.Vector3(14400, 0, 800), beam: 0xf8fafc, floor: 0x44403c, wall: 0xf5f5f4 },
            sugarcane: { name: 'Sugarcane Juice Stall SG', exterior: new THREE.Vector3(255, 0, -215), interior: new THREE.Vector3(14500, 0, 800), beam: 0x84cc16, floor: 0x365314, wall: 0xecfccb },
            nightsafari: { name: 'Night Safari Tours SG', exterior: new THREE.Vector3(-265, 0, -60), interior: new THREE.Vector3(14600, 0, 800), beam: 0x818cf8, floor: 0x1e1b4b, wall: 0xe0e7ff },
            fishhead: { name: 'Fishhead Curry Stall SG', exterior: new THREE.Vector3(165, 0, 255), interior: new THREE.Vector3(14700, 0, 800), beam: 0xef4444, floor: 0x450a0a, wall: 0xfecaca },
            sakebar: { name: 'Sake Bar SG', exterior: new THREE.Vector3(-255, 0, -195), interior: new THREE.Vector3(14800, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            petanque: { name: 'Pétanque Court SG', exterior: new THREE.Vector3(255, 0, -245), interior: new THREE.Vector3(14900, 0, 800), beam: 0xa3e635, floor: 0x365314, wall: 0xecfccb },
            peranakan: { name: 'Peranakan Museum Café SG', exterior: new THREE.Vector3(-135, 0, 255), interior: new THREE.Vector3(15000, 0, 800), beam: 0xf472b6, floor: 0x500724, wall: 0xfbcfe8 },
            chillicrab: { name: 'Chilli Crab Restaurant SG', exterior: new THREE.Vector3(255, 0, 145), interior: new THREE.Vector3(15100, 0, 800), beam: 0xef4444, floor: 0x450a0a, wall: 0xfecaca },
            meerebus: { name: 'Mee Rebus Stall SG', exterior: new THREE.Vector3(-255, 0, 235), interior: new THREE.Vector3(15200, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            botanic: { name: 'Botanic Gardens Café SG', exterior: new THREE.Vector3(195, 0, -255), interior: new THREE.Vector3(15300, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            tekka: { name: 'Tekka Market Food Centre SG', exterior: new THREE.Vector3(-245, 0, -185), interior: new THREE.Vector3(15400, 0, 800), beam: 0xfacc15, floor: 0x713f12, wall: 0xfef9c3 },
            macritchie: { name: 'MacRitchie Boardwalk Café SG', exterior: new THREE.Vector3(245, 0, 235), interior: new THREE.Vector3(15500, 0, 800), beam: 0x2dd4bf, floor: 0x042f2e, wall: 0xccfbf1 },
            eastcoast: { name: 'East Coast Lagoon Food Village SG', exterior: new THREE.Vector3(265, 0, 85), interior: new THREE.Vector3(15600, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            changivillage: { name: 'Changi Village Hawker SG', exterior: new THREE.Vector3(235, 0, -215), interior: new THREE.Vector3(15700, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            jurong: { name: 'Jurong Lake Café SG', exterior: new THREE.Vector3(-265, 0, 125), interior: new THREE.Vector3(15800, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            punggol: { name: 'Punggol Waterway Café SG', exterior: new THREE.Vector3(155, 0, 265), interior: new THREE.Vector3(15900, 0, 800), beam: 0x2dd4bf, floor: 0x042f2e, wall: 0xccfbf1 },
            woodlands: { name: 'Woodlands Waterfront Café SG', exterior: new THREE.Vector3(-275, 0, -45), interior: new THREE.Vector3(16000, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            bedok: { name: 'Bedok Food Centre SG', exterior: new THREE.Vector3(205, 0, 205), interior: new THREE.Vector3(16100, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            tampines: { name: 'Tampines Hub Café SG', exterior: new THREE.Vector3(245, 0, -95), interior: new THREE.Vector3(16200, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            sengkang: { name: 'Sengkang Riverside Café SG', exterior: new THREE.Vector3(85, 0, -275), interior: new THREE.Vector3(16300, 0, 800), beam: 0x2dd4bf, floor: 0x042f2e, wall: 0xccfbf1 },
            angmo: { name: 'Ang Mo Kio Hub Café SG', exterior: new THREE.Vector3(-215, 0, -275), interior: new THREE.Vector3(16400, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            yishun: { name: 'Yishun Pond Café SG', exterior: new THREE.Vector3(-95, 0, 275), interior: new THREE.Vector3(16500, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            serangoon: { name: 'Serangoon Garden Café SG', exterior: new THREE.Vector3(125, 0, -245), interior: new THREE.Vector3(16600, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            hougang: { name: 'Hougang Hawker Centre SG', exterior: new THREE.Vector3(-165, 0, 265), interior: new THREE.Vector3(16700, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            pasir: { name: 'Pasir Ris Park Café SG', exterior: new THREE.Vector3(275, 0, -175), interior: new THREE.Vector3(16800, 0, 800), beam: 0x2dd4bf, floor: 0x042f2e, wall: 0xccfbf1 },
            clementi: { name: 'Clementi Mall Café SG', exterior: new THREE.Vector3(-275, 0, 55), interior: new THREE.Vector3(16900, 0, 800), beam: 0xfacc15, floor: 0x713f12, wall: 0xfef9c3 },
            queenstown: { name: 'Queenstown Café SG', exterior: new THREE.Vector3(-185, 0, -245), interior: new THREE.Vector3(17000, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            bukit: { name: 'Bukit Timah Café SG', exterior: new THREE.Vector3(-285, 0, 165), interior: new THREE.Vector3(17100, 0, 800), beam: 0x16a34a, floor: 0x052e16, wall: 0xdcfce7 },
            toapayoh: { name: 'Toa Payoh Hub Café SG', exterior: new THREE.Vector3(-55, 0, -275), interior: new THREE.Vector3(17200, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            geylang: { name: 'Geylang Serai Café SG', exterior: new THREE.Vector3(265, 0, 35), interior: new THREE.Vector3(17300, 0, 800), beam: 0xef4444, floor: 0x450a0a, wall: 0xfecaca },
            woodleigh: { name: 'Woodleigh Village Café SG', exterior: new THREE.Vector3(145, 0, -275), interior: new THREE.Vector3(17400, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            novena: { name: 'Novena Hub Café SG', exterior: new THREE.Vector3(-145, 0, -215), interior: new THREE.Vector3(17500, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            kembangan: { name: 'Kembangan Café SG', exterior: new THREE.Vector3(195, 0, 55), interior: new THREE.Vector3(17600, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            siglap: { name: 'Siglap Centre Café SG', exterior: new THREE.Vector3(275, 0, 185), interior: new THREE.Vector3(17700, 0, 800), beam: 0x2dd4bf, floor: 0x042f2e, wall: 0xccfbf1 },
            eunos: { name: 'Eunos Crescent Café SG', exterior: new THREE.Vector3(185, 0, -65), interior: new THREE.Vector3(17800, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            katong: { name: 'Katong Heritage Café SG', exterior: new THREE.Vector3(285, 0, 145), interior: new THREE.Vector3(17900, 0, 800), beam: 0xec4899, floor: 0x500724, wall: 0xfce7f3 },
            whampoa: { name: 'Whampoa Drive Café SG', exterior: new THREE.Vector3(-105, 0, -255), interior: new THREE.Vector3(18000, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            balestier: { name: 'Balestier Road Café SG', exterior: new THREE.Vector3(-255, 0, -135), interior: new THREE.Vector3(18100, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            farrer: { name: 'Farrer Park Café SG', exterior: new THREE.Vector3(-175, 0, -185), interior: new THREE.Vector3(18200, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            mustafa: { name: 'Mustafa Centre Café SG', exterior: new THREE.Vector3(-245, 0, -55), interior: new THREE.Vector3(18300, 0, 800), beam: 0xfacc15, floor: 0x713f12, wall: 0xfef9c3 },
            aljunied: { name: 'Aljunied Café SG', exterior: new THREE.Vector3(215, 0, -45), interior: new THREE.Vector3(18400, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            payalebar: { name: 'Paya Lebar Quarter Café SG', exterior: new THREE.Vector3(235, 0, 255), interior: new THREE.Vector3(18500, 0, 800), beam: 0xa78bfa, floor: 0x2e1065, wall: 0xede9fe },
            potong: { name: 'Potong Pasir Café SG', exterior: new THREE.Vector3(-135, 0, -265), interior: new THREE.Vector3(18600, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            bendemeer: { name: 'Bendemeer Café SG', exterior: new THREE.Vector3(155, 0, -165), interior: new THREE.Vector3(18700, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            kovan: { name: 'Kovan Café SG', exterior: new THREE.Vector3(205, 0, -115), interior: new THREE.Vector3(18800, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            bartley: { name: 'Bartley Café SG', exterior: new THREE.Vector3(-195, 0, 95), interior: new THREE.Vector3(18900, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            tiongbahru: { name: 'Tiong Bahru Café SG', exterior: new THREE.Vector3(-275, 0, 215), interior: new THREE.Vector3(19000, 0, 800), beam: 0xf59e0b, floor: 0x451a03, wall: 0xfef3c7 },
            joochiat: { name: 'Joo Chiat Café SG', exterior: new THREE.Vector3(275, 0, -205), interior: new THREE.Vector3(19100, 0, 800), beam: 0xec4899, floor: 0x500724, wall: 0xfce7f3 },
            boonlay: { name: 'Boon Lay Centre Café SG', exterior: new THREE.Vector3(-285, 0, 145), interior: new THREE.Vector3(19200, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            jurongeast: { name: 'Jurong East Hub Café SG', exterior: new THREE.Vector3(-285, 0, 235), interior: new THREE.Vector3(19300, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            alexandra: { name: 'Alexandra Café SG', exterior: new THREE.Vector3(-255, 0, 195), interior: new THREE.Vector3(19400, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            delta: { name: 'Delta Avenue Café SG', exterior: new THREE.Vector3(185, 0, 275), interior: new THREE.Vector3(19500, 0, 800), beam: 0x2dd4bf, floor: 0x042f2e, wall: 0xccfbf1 },
            bukitbatok: { name: 'Bukit Batok Café SG', exterior: new THREE.Vector3(-285, 0, 55), interior: new THREE.Vector3(19600, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            tamanjurong: { name: 'Taman Jurong Café SG', exterior: new THREE.Vector3(-275, 0, 255), interior: new THREE.Vector3(19700, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            boonkeng: { name: 'Boon Keng Café SG', exterior: new THREE.Vector3(215, 0, -85), interior: new THREE.Vector3(19800, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            lavender: { name: 'Lavender Street Café SG', exterior: new THREE.Vector3(-215, 0, -205), interior: new THREE.Vector3(19900, 0, 800), beam: 0xa78bfa, floor: 0x2e1065, wall: 0xede9fe },
            thomson: { name: 'Thomson Road Café SG', exterior: new THREE.Vector3(-265, 0, -115), interior: new THREE.Vector3(20000, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            macpherson: { name: 'MacPherson Café SG', exterior: new THREE.Vector3(245, 0, -155), interior: new THREE.Vector3(20100, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            dakota: { name: 'Dakota Café SG', exterior: new THREE.Vector3(225, 0, -95), interior: new THREE.Vector3(20200, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            mountbatten: { name: 'Mountbatten Café SG', exterior: new THREE.Vector3(-225, 0, 175), interior: new THREE.Vector3(20300, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            kallang: { name: 'Kallang Café SG', exterior: new THREE.Vector3(225, 0, -175), interior: new THREE.Vector3(20400, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            rochor: { name: 'Rochor Café SG', exterior: new THREE.Vector3(-245, 0, 85), interior: new THREE.Vector3(20500, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            jalanbesar: { name: 'Jalan Besar Café SG', exterior: new THREE.Vector3(255, 0, -65), interior: new THREE.Vector3(20600, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            kinggeorge: { name: 'King George Café SG', exterior: new THREE.Vector3(-255, 0, -175), interior: new THREE.Vector3(20700, 0, 800), beam: 0xa78bfa, floor: 0x2e1065, wall: 0xede9fe },
            gombak: { name: 'Gombak Café SG', exterior: new THREE.Vector3(265, 0, 75), interior: new THREE.Vector3(20800, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            yiochukang: { name: 'Yio Chu Kang Café SG', exterior: new THREE.Vector3(-265, 0, -95), interior: new THREE.Vector3(20900, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            serangoonnorth: { name: 'Serangoon North Café SG', exterior: new THREE.Vector3(275, 0, 15), interior: new THREE.Vector3(21000, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            hougangnorth: { name: 'Hougang North Café SG', exterior: new THREE.Vector3(-275, 0, -145), interior: new THREE.Vector3(21100, 0, 800), beam: 0xa78bfa, floor: 0x2e1065, wall: 0xede9fe },
            defu: { name: 'Defu Lane Café SG', exterior: new THREE.Vector3(285, 0, -35), interior: new THREE.Vector3(21200, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            lorongchuan: { name: 'Lorong Chuan Café SG', exterior: new THREE.Vector3(-285, 0, -215), interior: new THREE.Vector3(21300, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            sennett: { name: 'Sennett Café SG', exterior: new THREE.Vector3(285, 0, 105), interior: new THREE.Vector3(21400, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            kimkeat: { name: 'Kim Keat Café SG', exterior: new THREE.Vector3(-285, 0, -235), interior: new THREE.Vector3(21500, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            whitespace: { name: 'Whampoa West Café SG', exterior: new THREE.Vector3(295, 0, 35), interior: new THREE.Vector3(21600, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            towner: { name: 'Towner Café SG', exterior: new THREE.Vector3(-295, 0, -255), interior: new THREE.Vector3(21700, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            benson: { name: 'Benson Café SG', exterior: new THREE.Vector3(295, 0, 145), interior: new THREE.Vector3(21800, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            geylangbahru: { name: 'Geylang Bahru Café SG', exterior: new THREE.Vector3(-285, 0, 45), interior: new THREE.Vector3(21900, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            aljuniedgdn: { name: 'Aljunied Garden Café SG', exterior: new THREE.Vector3(295, 0, 155), interior: new THREE.Vector3(22000, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            uppserangoon: { name: 'Upper Serangoon Café SG', exterior: new THREE.Vector3(-295, 0, 65), interior: new THREE.Vector3(22100, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            bartleyroad: { name: 'Bartley Road Café SG', exterior: new THREE.Vector3(295, 0, 205), interior: new THREE.Vector3(22200, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            potongpasir: { name: 'Potong Pasir North Café SG', exterior: new THREE.Vector3(-295, 0, -105), interior: new THREE.Vector3(22300, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            kovanbartley: { name: 'Kovan Bartley Café SG', exterior: new THREE.Vector3(295, 0, 215), interior: new THREE.Vector3(22400, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            upperpaya: { name: 'Upper Paya Lebar Café SG', exterior: new THREE.Vector3(-295, 0, -125), interior: new THREE.Vector3(22500, 0, 800), beam: 0xa78bfa, floor: 0x2e1065, wall: 0xede9fe },
            kallangbahru: { name: 'Kallang Bahru Café SG', exterior: new THREE.Vector3(295, 0, 225), interior: new THREE.Vector3(22600, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            bendemeerwest: { name: 'Bendemeer West Café SG', exterior: new THREE.Vector3(-295, 0, -135), interior: new THREE.Vector3(22700, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            whampoaeast: { name: 'Whampoa East Café SG', exterior: new THREE.Vector3(295, 0, 235), interior: new THREE.Vector3(22800, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            kallangwest: { name: 'Kallang West Café SG', exterior: new THREE.Vector3(-295, 0, -155), interior: new THREE.Vector3(22900, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            defulane: { name: 'Defu Lane Café SG', exterior: new THREE.Vector3(295, 0, 245), interior: new THREE.Vector3(23000, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            bendemeerroad: { name: 'Bendemeer Road Café SG', exterior: new THREE.Vector3(-295, 0, -165), interior: new THREE.Vector3(23100, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            sennetwest: { name: 'Sennett West Café SG', exterior: new THREE.Vector3(295, 0, 255), interior: new THREE.Vector3(23200, 0, 800), beam: 0x38bdf8, floor: 0x082f49, wall: 0xe0f2fe },
            defuroad: { name: 'Defu Road Café SG', exterior: new THREE.Vector3(-295, 0, -185), interior: new THREE.Vector3(23300, 0, 800), beam: 0xf97316, floor: 0x431407, wall: 0xffedd5 },
            ceramic: { name: 'Ceramic Painting Studio SG', exterior: new THREE.Vector3(-245, 0, 90), interior: new THREE.Vector3(11800, 0, 800), beam: 0xec4899, floor: 0x500724, wall: 0xfce7f3 },
            sushiClass: { name: 'Sushi Making Class SG', exterior: new THREE.Vector3(235, 0, -120), interior: new THREE.Vector3(11900, 0, 800), beam: 0xef4444, floor: 0x450a0a, wall: 0xfecaca },
            aroma: { name: 'Aromatherapy Studio SG', exterior: new THREE.Vector3(-255, 0, -30), interior: new THREE.Vector3(12000, 0, 800), beam: 0xc4b5fd, floor: 0x2e1065, wall: 0xede9fe },
            takoyaki: { name: 'Takoyaki Stand SG', exterior: new THREE.Vector3(105, 0, 235), interior: new THREE.Vector3(12100, 0, 800), beam: 0xfb923c, floor: 0x431407, wall: 0xffedd5 },
            skatepark: { name: 'Skate Park SG', exterior: new THREE.Vector3(-165, 0, 235), interior: new THREE.Vector3(12200, 0, 800), beam: 0x38bdf8, floor: 0x1e293b, wall: 0xe2e8f0 },
            tauhuay: { name: 'Tau Huay Stall SG', exterior: new THREE.Vector3(245, 0, -60), interior: new THREE.Vector3(12300, 0, 800), beam: 0xf8fafc, floor: 0x44403c, wall: 0xf5f5f4 },
            catcafe: { name: 'Cat Café SG', exterior: new THREE.Vector3(-65, 0, 245), interior: new THREE.Vector3(12400, 0, 800), beam: 0xf9a8d4, floor: 0x500724, wall: 0xfce7f3 },
            smoothie: { name: 'Smoothie Bar SG', exterior: new THREE.Vector3(185, 0, 235), interior: new THREE.Vector3(12500, 0, 800), beam: 0x4ade80, floor: 0x052e16, wall: 0xdcfce7 },
            toyshop: { name: 'Heritage Toy Shop SG', exterior: new THREE.Vector3(-95, 0, 245), interior: new THREE.Vector3(12600, 0, 800), beam: 0xef4444, floor: 0x450a0a, wall: 0xfecaca },
            pastaclass: { name: 'Pasta Making Class SG', exterior: new THREE.Vector3(245, 0, -190), interior: new THREE.Vector3(12700, 0, 800), beam: 0xfacc15, floor: 0x422006, wall: 0xfef3c7 },
        };
        this.tuningPos = new THREE.Vector3(40, 0, 140);

        // Inject ground/water helpers into the character controller
        if (p) {
            p.getGroundHeight = (pos) => this._groundHeightAt(pos || p.position);
            p.isInWater = (pos) => this._inWater(pos || p.position) && !p.isInVehicle;
        }

        this.createDOM();
        this.createWaterAndClimb();
        this.createShops();
        this.createTuningShop();
        this.createAircraftAndBoats();
        this.bindKeys();
    }

    /* ---------------- helpers ---------------- */

    _dist2D(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
    _pos() {
        const p = this.player;
        if (!p) return new THREE.Vector3();
        return (p.isInVehicle && p.currentVehicle) ? p.currentVehicle.position : p.position;
    }
    _pay(cost) {
        const p = this.player;
        if ((p.money || 0) < cost) { this._notify('💸 NOT ENOUGH CASH', `Need SGD ${cost}, you have SGD ${Math.floor(p.money || 0)}.`); return false; }
        p.money -= cost;
        try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
        return true;
    }
    _notify(title, msg) { try { this.game.showNotification?.(title, msg); } catch { /* noop */ } }
    _save() { try { this.game.saveSystem?.save?.(); } catch { /* noop */ } }

    _inWater(pos) {
        if (!pos) return false;
        return this.waterRects.some(r => Math.abs(pos.x - r.x) <= r.hw && Math.abs(pos.z - r.z) <= r.hd);
    }

    _groundHeightAt(pos) {
        const p = this.player;
        if (p && p._climbGroundY != null) return p._climbGroundY;
        if (!pos) return 1;
        let top = null;
        for (const pl of this.platforms) {
            if (Math.abs(pos.x - pl.x) <= pl.hw && Math.abs(pos.z - pl.z) <= pl.hd) {
                top = top === null ? pl.topY : Math.max(top, pl.topY);
            }
        }
        if (top !== null) return top;
        if (this._inWater(pos)) return 0.55;
        return 1;
    }

    _beam(color, pos, radius = 1.1) {
        const beam = new THREE.Mesh(
            this._cylGeo(radius, radius, 40, 12),
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })
        );
        beam.position.set(pos.x, 20, pos.z);
        this.scene.add(beam);
        return beam; // v3.99: stored for distance culling
    }

    _pad(pos, color, r = 3) {
        const pad = new THREE.Mesh(this._cylGeo(r, r, 0.15, 24),
            new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.6 }));
        pad.position.set(pos.x, 0.1, pos.z);
        pad.receiveShadow = true;
        this.scene.add(pad);
        return pad; // v3.99: stored for distance culling
    }

    // v4.395: shared BoxGeometry cache - createShops alone used to allocate
    // ~2,400 identical geometries (224 interiors x floor/walls/ceiling/exterior
    // parts) on top of every other _box caller. Dimensions are the only key
    // because the geometry is never mutated; materials stay per-mesh.
    _boxGeo(w, h, d) {
        this._boxGeoCache = this._boxGeoCache || new Map();
        const k = `${w}|${h}|${d}`;
        let g = this._boxGeoCache.get(k);
        if (!g) { g = new THREE.BoxGeometry(w, h, d); this._boxGeoCache.set(k, g); }
        return g;
    }

    // v4.403: same sharing for the cylinders used by shopfront beams and pads
    // (one geometry per distinct radius instead of one per shop).
    _cylGeo(rt, rb, h, seg) {
        this._cylGeoCache = this._cylGeoCache || new Map();
        const k = `${rt}|${rb}|${h}|${seg}`;
        let g = this._cylGeoCache.get(k);
        if (!g) { g = new THREE.CylinderGeometry(rt, rb, h, seg); this._cylGeoCache.set(k, g); }
        return g;
    }

    _box(w, h, d, color, x, y, z, parent) {
        const m = new THREE.Mesh(this._boxGeo(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
        m.position.set(x, y, z);
        // S176 (v4.15): parented boxes are shop-interior rooms / shopfront-group
        // small props. Interiors are hidden unless occupied (v3.96) and lit by
        // the one shared synced point light (v3.72), so sun-shadow casting is
        // pure waste there. Scene-parented boxes (roofs/structures) keep casting.
        m.castShadow = !parent || parent === this.scene; m.receiveShadow = true;
        (parent || this.scene).add(m);
        return m;
    }

    /* ---------------- DOM: prompt, shop panel, cutscene ---------------- */

    createDOM() {
        const prompt = document.createElement('button');
        prompt.className = 'ss-panel';
        prompt.style.cssText = 'position:fixed;left:50%;bottom:175px;transform:translateX(-50%);z-index:1003;padding:10px 18px;border:1px solid rgba(255,255,255,.28);border-radius:999px;background:rgba(6,12,20,.92);color:#eef4fb;font:bold 13px Arial,Helvetica,sans-serif;display:none;cursor:pointer;box-shadow:0 8px 22px rgba(0,0,0,.4);';
        prompt.addEventListener('click', () => this.interact()); // v4.186
        document.body.appendChild(prompt);
        this.promptEl = prompt;

        const panel = document.createElement('div');
        panel.id = 'expansion-panel';
        panel.className = 'ss-panel ss-expansion-panel';
        panel.style.cssText = 'position:fixed;right:14px;top:50%;transform:translateY(-50%);z-index:1004;width:min(330px,calc(100vw - 28px));max-height:82vh;overflow:auto;padding:14px;border:1px solid rgba(255,255,255,.18);border-top:3px solid #8fd0ff;border-radius:12px;background:rgba(6,12,20,.96);color:#eef4fb;font:13px/1.5 Arial,Helvetica,sans-serif;display:none;box-shadow:0 16px 40px rgba(0,0,0,.5);';
        document.body.appendChild(panel);
        this.panelEl = panel;

        const cs = document.createElement('div');
        cs.style.cssText = 'position:fixed;inset:0;z-index:10070;display:none;pointer-events:none;font-family:Arial,sans-serif;';
        cs.innerHTML = `
            <div style="position:absolute;top:0;left:0;right:0;height:11vh;background:#000"></div>
            <div style="position:absolute;bottom:0;left:0;right:0;height:11vh;background:#000"></div>
            <div id="cs-box" style="position:absolute;left:50%;bottom:13vh;transform:translateX(-50%);width:min(640px,92vw);padding:14px 18px;border-radius:12px;background:rgba(0,0,0,.82);border:1px solid rgba(255,255,255,.25);display:flex;gap:14px;align-items:flex-start;">
                <div id="cs-avatar" style="flex:0 0 auto;width:52px;height:52px;border-radius:50%;background:#8fd0ff;color:#04111a;font:bold 22px Arial,Helvetica,sans-serif;display:flex;align-items:center;justify-content:center">?</div>
                <div style="flex:1;min-width:0">
                    <div id="cs-speaker" style="font-weight:700;color:#8fd0ff;margin-bottom:4px">Narrator</div>
                    <div id="cs-text" style="color:#fff;font-size:16px;min-height:44px"></div>
                    <div style="text-align:right;color:#94a3b8;font-size:11px;margin-top:6px">E / Click ▸</div>
                </div>
            </div>`;
        document.body.appendChild(cs);
        this.cutsceneEl = cs;
        this.cs = {
            box: cs.querySelector('#cs-box'),
            avatar: cs.querySelector('#cs-avatar'),
            speaker: cs.querySelector('#cs-speaker'),
            text: cs.querySelector('#cs-text'),
        };
        this.cs.box.style.pointerEvents = 'auto';
        this.cs.box.style.cursor = 'pointer';
        this.cs.box.addEventListener('click', () => this._advanceCutscene()); // v4.186
        this._csQueue = [];
        this._csActive = null;
    }

    _panel(title, bodyHtml) {
        this.panelEl.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,.1)">
            <strong style="color:#eef4fb;font-size:16px;font-weight:800">${title}</strong>
            <button data-close style="background:rgba(224,49,49,.16);color:#ffb4ac;border:1px solid rgba(255,90,82,.45);border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;flex:0 0 auto">Close ✕</button></div>
            <div style="color:#9fb2c8;margin-bottom:10px;font-variant-numeric:tabular-nums">Cash: SGD ${Math.floor(this.player?.money || 0)}</div>${bodyHtml}`;
        this.panelEl.style.display = 'block';
        this.panelEl.querySelector('[data-close]').addEventListener('click', () => this._closePanel()); // v4.186
        const bind = (sel, fn) => this.panelEl.querySelectorAll(sel).forEach(el => el.addEventListener('click', () => fn(el)));
        const btn = 'display:block;width:100%;text-align:left;margin:0 0 8px;padding:10px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#eef4fb;cursor:pointer;font:inherit;font-size:13px;line-height:1.45;';
        this.panelEl.querySelectorAll('button:not([data-close])').forEach(b => b.style.cssText = btn);
        return bind;
    }

    _closePanel() { this.panelEl.style.display = 'none'; }

    /* ---------------- Cutscenes ---------------- */

    playScene(lines, onDone) {
        if (!lines?.length) { onDone?.(); return; }
        this._csQueue.push({ lines, onDone });
        if (!this._csActive) this._startNextCutscene();
    }

    // v4.394: chapter-opening cast scene for the story arc. The mission clock
    // restarts once the scene ends so dialogue time never counts against the
    // player's mission time.
    playChapterScene(chapter) {
        const lines = CHAPTER_SCENES[chapter];
        if (!lines) return false;
        this.playScene(lines, () => {
            const m = this.game?.missionSystem?.activeMission;
            if (m) m.startedAt = this.game.missionSystem._simMs || 0;
        });
        return true;
    }

    _startNextCutscene() {
        const next = this._csQueue.shift();
        if (!next) {
            this._csActive = null;
            if (this.player) this.player.inputLocked = false;
            this.cutsceneEl.style.display = 'none';
            return;
        }
        this._csActive = { ...next, index: 0, chars: 0 };
        if (this.player) this.player.inputLocked = true;
        this.cutsceneEl.style.display = 'block';
        this._renderCutsceneLine();
    }

    _renderCutsceneLine() {
        const cs = this._csActive;
        const line = cs.lines[cs.index];
        // v4.125: speaker/avatar only on line change (was every typewriter step)
        if (cs._renderedIndex !== cs.index) {
            cs._renderedIndex = cs.index;
            this.cs.speaker.textContent = line.s;
            this.cs.speaker.style.color = SPEAKERS[line.s] || '#7dd3fc';
            const avatarColor = SPEAKERS[line.s] || '#38bdf8';
            this.cs.avatar.style.background = avatarColor;
            this.cs.avatar.textContent = (line.s[0] || '?').toUpperCase();
        }
        this.cs.text.textContent = line.t.slice(0, Math.floor(cs.chars));
    }

    _advanceCutscene() {
        const cs = this._csActive;
        if (!cs) return;
        const line = cs.lines[cs.index];
        if (cs.chars < line.t.length) { cs.chars = line.t.length; this._renderCutsceneLine(); return; }
        cs.index++;
        if (cs.index >= cs.lines.length) {
            const done = cs.onDone;
            this._csActive = null;
            this._startNextCutscene();
            done?.();
        } else {
            cs.chars = 0;
            this._renderCutsceneLine();
        }
    }

    /* ---------------- Water & climbing structures ---------------- */

    createWaterAndClimb() {
        for (const r of this.waterRects) {
            const sand = this._box(r.hw * 2 + 4, 0.18, r.hd * 2 + 4, 0xe7c98a, r.x, 0.05, r.z);
            sand.material.map = ProceduralTextures.sandNoise(67);
            sand.material.map.repeat.set(10, 7);
            sand.material.needsUpdate = true;
            sand.material.roughness = 1;
            const waterTex = ProceduralTextures.water(71 + this.waterRects.indexOf(r) * 17);
            waterTex.repeat.set(6, 4);
            const waterNormal = ProceduralTextures.normalFromTexture(waterTex, 1.0);
            waterNormal.repeat.set(6, 4);
            this.waterTexture = waterTex;
            // v4.365: animated normal-mapped water with clearcoat. A planar
            // Reflector would double the scene's draw calls per water body,
            // so the ripple is a scrolling normal map over the env reflection.
            const waterMat = new THREE.MeshPhysicalMaterial({
                map: waterTex, color: 0x9fd8f2, transparent: true, opacity: 0.82,
                roughness: 0.12, metalness: 0.1, envMapIntensity: 1.6,
                normalMap: waterNormal, normalScale: new THREE.Vector2(0.7, 0.7),
                clearcoat: 1.0, clearcoatRoughness: 0.08,
            });
            (this.waterMaterials = this.waterMaterials || []).push(waterMat);
            const water = new THREE.Mesh(new THREE.BoxGeometry(r.hw * 2, 0.18, r.hd * 2), waterMat);
            water.name = 'ExpansionWater';
            water.position.set(r.x, 0.45, r.z);
            water.receiveShadow = true;
            this.scene.add(water);
            this._beam(0x38bdf8, new THREE.Vector3(r.x - r.hw, 0, r.z), 0.5);
        }
        this._makeStairTower(new THREE.Vector3(70, 0, -70), 'x');
        this._makeStairTower(new THREE.Vector3(-160, 0, 120), 'z');
        this._makeClimbWall(new THREE.Vector3(-120, 0, -40));
    }

    _makeStairTower(base, dir) {
        const steps = 6;
        for (let i = 0; i < steps; i++) {
            const topY = 1 + i * 1.1;
            const off = i * 1.7;
            const x = dir === 'x' ? base.x + off : base.x;
            const z = dir === 'z' ? base.z + off : base.z;
            const hw = dir === 'x' ? 0.95 : 2.2;
            const hd = dir === 'z' ? 0.95 : 2.2;
            this._box(hw * 2, topY, hd * 2, i % 2 ? 0x94a3b8 : 0x7d8aa0, x, topY / 2, z);
            this.platforms.push({ x, z, hw, hd, topY });
            // safety rail posts
            this._box(0.12, 0.9, 0.12, 0xf59e0b, x + (dir === 'x' ? 0 : hw - 0.2), topY + 0.45, z + (dir === 'z' ? 0 : hd - 0.2));
        }
        const topX = dir === 'x' ? base.x + steps * 1.7 : base.x;
        const topZ = dir === 'z' ? base.z + steps * 1.7 : base.z;
        this._beam(0xf59e0b, new THREE.Vector3(topX, 0, topZ), 0.6);
    }

    _makeClimbWall(pos) {
        // Vertical wall with handholds; E at its base climbs to the rooftop platform
        this._box(1.2, 8, 10, 0x8a6d4b, pos.x, 4, pos.z);
        for (let i = 0; i < 14; i++) {
            const y = 1 + rand01(i * 3 + 1) * 6.4;
            const z = pos.z - 4 + rand01(i * 5 + 2) * 8;
            this._box(0.5, 0.22, 0.7, 0xfde68a, pos.x + 0.8, y, z);
        }
        this.platforms.push({ x: pos.x, z: pos.z, hw: 1.4, hd: 5.2, topY: 8 });
        this._beam(0xfde68a, new THREE.Vector3(pos.x + 3, 0, pos.z), 0.6);
        this.climbZones.push({
            base: new THREE.Vector3(pos.x + 3.2, 1, pos.z),
            top: new THREE.Vector3(pos.x, 8.4, pos.z),
        });
    }

    /* ---------------- Shops ---------------- */

    // v3.72: ONE shared interior light, synced per-frame to the active
    // shop interior (was: 224 always-on PointLights -> shader uniform
    // overflow + FPS collapse on device GPUs; found via on-device boot log).
    _syncInteriorLight() {
        if (!this._interiorLight) return;
        const def = this.insideShop ? this.shops[this.insideShop] : null;
        if (def && def.interior) {
            this._interiorLight.position.set(def.interior.x, 3.6, def.interior.z);
            this._interiorLight.intensity = 55;
        } else {
            this._interiorLight.intensity = 0;
        }
        // v3.96: only the active interior is visible — 224 always-visible
        // rooms (thousands of meshes) cost thousands of draw calls/frame
        // (device report: 10,794 calls @ FPS 10). Toggled here per-frame.
        // v3.99: shop EXTERIORS also distance-culled (>150m from player) —
        // benchmarking targets: Epic mobile guidance ~700 calls (Tab S6) /
        // <500 low-end; classic GTA frame ~660 (re3 RenderDoc). Exterior
        // group + beam + door pad hide together; exit pad follows room.
        try { setInteriorDressingVisible(!!def); } catch (e) { /* ignore */ } // v4.10
        if (this.shops) {
            let pp = null;
            try { pp = this._pos(); } catch (e) { pp = null; }
            if (!this._shopEntries) this._shopEntries = Object.entries(this.shops); // v4.123 cached
            for (const [kind, d] of this._shopEntries) {
                if (d._room) d._room.visible = (this.insideShop === kind);
                if (d._exitPad) d._exitPad.visible = (this.insideShop === kind);
                if (d._extGroup && pp && d.exterior) {
                    const near = Math.hypot(d.exterior.x - pp.x, d.exterior.z - pp.z) < 150;
                    d._extGroup.visible = near;
                    if (d._beamMesh) d._beamMesh.visible = near;
                    if (d._doorPad) d._doorPad.visible = near;
                }
            }
        }
    }

    createShops() {
        this._interiorLight = new THREE.PointLight(0xffe3b3, 0, 42, 1.6);
        this._interiorLight.position.set(1000, 3.6, 800);
        if (this.scene) this.scene.add(this._interiorLight);
        // S19 (v2.57): textured interior shells — shared concrete canvas
        // texture (repeat 10) tinted per venue (lightened 35% to white so
        // the multiply keeps the venue hue without going mud-black).
        const shellTex = ProceduralTextures.concreteNoise(43);
        shellTex.repeat.set(10, 10);
        const shellMats = new Map();
        const shellMat = (color) => {
            if (!shellMats.has(color)) {
                const tint = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35);
                shellMats.set(color, new THREE.MeshStandardMaterial({ map: shellTex, color: tint, roughness: 0.92 }));
            }
            return shellMats.get(color);
        };
        for (const [kind, def] of Object.entries(this.shops)) {
            // Exterior building + pad + beam
            const g = new THREE.Group();
            const main = this._box(10, 5, 8, def.wall, 0, 2.5, 0, g);
            main.material.roughness = 0.85;
            this._box(11, 0.5, 9, 0x334155, 0, 5.2, 0, g);
            this._box(8, 1, 0.3, def.beam, 0, 4, 4.1, g); // sign band
            this._box(1.6, 2.6, 0.25, 0x111827, 0, 1.3, 4.05, g); // door
            g.position.copy(def.exterior);
            this.scene.add(g);
            def._extGroup = g; // v3.99: distance-culled in _syncInteriorLight
            def.doorPoint = new THREE.Vector3(def.exterior.x, 1, def.exterior.z + 5.5);
            def._doorPad = this._pad(def.doorPoint, def.beam, 2.4);
            def._beamMesh = this._beam(def.beam, def.exterior);

            // Interior room
            const c = def.interior;
            const room = new THREE.Group();
            const floorMesh = new THREE.Mesh(this._boxGeo(24, 0.2, 24), shellMat(def.floor));
            floorMesh.position.set(c.x, -0.1, c.z);
            floorMesh.receiveShadow = true;
            room.add(floorMesh);
            const wall = (x, z, w, d) => {
                const m = new THREE.Mesh(this._boxGeo(w, 4, d), shellMat(def.wall));
                m.position.set(x, 2, z);
                m.castShadow = false; m.receiveShadow = true; // S176: interior shell, no sun cast (shared interior light)
                room.add(m);
                return m;
            };
            wall(c.x, c.z - 12, 24, 0.4); wall(c.x - 12, c.z, 0.4, 24); wall(c.x + 12, c.z, 0.4, 24);
            wall(c.x - 7, c.z + 12, 10, 0.4); wall(c.x + 7, c.z + 12, 10, 0.4);
            // v3.72: ceiling panel only — a real PointLight per shop (224)
            // blew MAX_FRAGMENT_UNIFORM_VECTORS on device GPUs. One shared
            // light is synced to the active interior (_syncInteriorLight).
            this._box(3.2, 0.12, 1.2, 0xffe3b3, c.x, 3.9, c.z, room);
            room.visible = false; // v3.96: shown only while insideShop === kind
            def._room = room;
            this.scene.add(room);
            def.spawn = new THREE.Vector3(c.x, 1, c.z + 9);
            def.exitPoint = new THREE.Vector3(c.x, 1, c.z + 11);
            def.counterPoint = new THREE.Vector3(c.x, 1, c.z - 4);
            def._exitPad = this._pad(def.exitPoint, def.beam, 2);
            this._shopFurniture(kind, def, room);
        }
        // S16 (v2.54): authored furniture dressing in every interior (async,
        // instanced globally — one draw call per prop part for all rooms).
        try {
            const centers = Object.values(this.shops).map(d => d.interior);
            placeInteriorDressing(this.game?.renderer, this.scene, centers).catch(() => {});
            const doors = Object.values(this.shops).map(d => d.doorPoint).filter(Boolean);
            placeExteriorDressing(this.game?.renderer, this.scene, doors).catch(() => {});
        } catch (e) { /* optional dressing */ }
    }

    _shopFurniture(kind, def, room) {
        const c = def.interior;
        if (kind === 'weapon') {
            this._box(10, 1.1, 1.2, 0x1f2937, c.x, 0.55, c.z - 6, room); // gun counter
            for (let i = -2; i <= 2; i++) this._box(1.6, 0.25, 0.3, 0x111827, c.x + i * 2, 1.5, c.z - 11.5, room); // wall rifles
            this._box(3, 2.2, 0.8, 0x374151, c.x - 9, 1.1, c.z - 4, room);
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'bookshelf', c.x - 11.3, 0, c.z - 8, Math.PI / 2);
            } catch (e) { /* procedural cabinet stays */ }
        } else if (kind === 'clothes') {
            this._box(9, 1, 1.2, 0x9d174d, c.x, 0.5, c.z - 6, room); // counter
            for (let i = -1; i <= 1; i++) {
                // mannequins
                const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.1, 6, 12), new THREE.MeshStandardMaterial({ color: [0xef4444, 0x22c55e, 0x3b82f6][i + 1], roughness: 0.8 }));
                body.position.set(c.x + i * 3.2, 1.1, c.z - 9); room.add(body);
                const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), new THREE.MeshStandardMaterial({ color: 0xeac8a8, roughness: 0.8 }));
                head.position.set(c.x + i * 3.2, 2.15, c.z - 9); room.add(head);
            }
            this._box(6, 1.6, 1, 0xf9a8d4, c.x + 8, 0.8, c.z - 2, room); // folded clothes shelf
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-8.5, 8.5]) placePropAt(R, room, 'wardrobe', c.x + dx, 0, c.z - 10.8, 0);
            } catch (e) { /* procedural shelves stay */ }
        } else if (kind === 'gym') {
            for (let i = -1; i <= 1; i++) {
                this._box(0.18, 0.18, 3.2, 0x374151, c.x + i * 3, 0.5, c.z - 4, room); // bench bars
                this._box(0.8, 0.8, 0.8, 0x111827, c.x + i * 3, 0.4, c.z - 5.4, room);
                this._box(0.8, 0.8, 0.8, 0x111827, c.x + i * 3, 0.4, c.z - 2.6, room);
            }
            this._box(5, 4, 0.3, 0x9ca3af, c.x, 2, c.z - 11.6, room); // mirror
            this._box(2.2, 3.4, 1.6, 0xdc2626, c.x + 8.5, 1.7, c.z + 2, room); // punching bag machine
            try {
                const R = this.game?.renderer;
                if (R) {
                    placePropAt(R, room, 'treadmill', c.x - 8, 0, c.z - 8, Math.PI);
                    placePropAt(R, room, 'weight-bench', c.x - 3, 0, c.z + 4, Math.PI / 2);
                    placePropAt(R, room, 'dumbbell-rack', c.x + 8, 0, c.z - 9, 0);
                }
            } catch (e) { /* procedural gym kit stays */ }
        } else if (kind === 'casino') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 6, 0, c.z - 0.4, Math.PI);
            } catch (e) { /* procedural card tables stay */ }
            for (let i = -1; i <= 1; i++) {
                const table = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.9, 20), new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.7 }));
                table.position.set(c.x + i * 6, 0.45, c.z - 3); room.add(table);
                for (let j = 0; j < 4; j++) {
                    const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), new THREE.MeshStandardMaterial({ color: [0xef4444, 0x3b82f6, 0xf8fafc, 0xf59e0b][j] }));
                    chip.position.set(c.x + i * 6 + (rand01(i * 9 + j) - 0.5) * 2, 0.95, c.z - 3 + (rand01(j * 7 + i + 3) - 0.5) * 2);
                    room.add(chip);
                }
            }
            this._box(4, 2.4, 0.4, 0xf59e0b, c.x, 2.2, c.z - 11.5, room); // slots backdrop
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'coffee-table', c.x + i * 6 + 3.2, 0, c.z - 3, 0);
            } catch (e) { /* procedural card tables stay */ }
            // S72 (v3.10): authored card tables from non-tevy CC0 sources
            // (Grab3D poker set + 3DAssets saloon card tables) join the
            // cylinder tables — the slots/blackjack floor finally has
            // real gaming furniture.
            try {
                const R = this.game?.renderer;
                if (R) {
                    placePropAt(R, room, 'poker-table', c.x, 0, c.z - 8.5, 0.4, 1.15);
                    for (const dx of [-3, 3]) placePropAt(R, room, 'saloon-card-table', c.x + dx, 0, c.z - 7.5, dx < 0 ? 0.3 : -0.3, 1.2);
                }
            } catch (e) { /* procedural card tables stay */ }
        } else if (kind === 'kopitiam') {
            this._box(11, 1.1, 1.4, 0x9a3412, c.x, 0.55, c.z - 6, room); // drinks counter
            this._box(10, 0.9, 1.1, 0x78350f, c.x, 0.45, c.z - 9.5, room); // food stall
            for (let i = -2; i <= 2; i++) {
                // round kopitiam tables with stools
                const table = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 14), new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.5 }));
                table.position.set(c.x + i * 3.4, 0.75, c.z + 1); room.add(table);
                for (let s = 0; s < 3; s++) {
                    const a = (s / 3) * Math.PI * 2 + i;
                    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.6 }));
                    stool.position.set(c.x + i * 3.4 + Math.cos(a) * 1.3, 0.25, c.z + 1 + Math.sin(a) * 1.3);
                    room.add(stool);
                }
            }
            this._box(6, 2.6, 0.3, 0x9a3412, c.x, 1.8, c.z - 11.6, room); // menu sign board
            // Authored counters in front of the procedural ones (v2.64).
            try {
                const R = this.game?.renderer;
                if (R) {
                    placePropAt(R, room, 'street-food-counter', c.x - 2.9, 0, c.z - 5.1, 0);
                    placePropAt(R, room, 'street-food-counter', c.x + 2.9, 0, c.z - 5.1, 0);
                    placePropAt(R, room, 'street-food-counter', c.x, 0, c.z - 8.6, 0);
                }
            } catch (e) { /* procedural counters stay */ }
        } else if (kind === 'tattoo') {
            this._box(9, 1, 1.2, 0x3b0764, c.x, 0.5, c.z - 6, room); // counter
            this._box(2.2, 0.7, 1, 0x701a75, c.x - 3, 0.45, c.z - 1, room); // recliner bed
            this._box(2.2, 0.7, 1, 0x701a75, c.x + 3, 0.45, c.z - 1, room);
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3, 3]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 0.3, Math.PI);
            } catch (e) { /* procedural recliners stay */ }
            for (let i = -2; i <= 2; i++) {
                // flash-art panels on the back wall
                const art = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.1),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0xec4899, 0x111827, 0x2563eb, 0xd4af37][i + 2], roughness: 0.6 }));
                art.position.set(c.x + i * 2.2, 2.2, c.z - 11.5);
                room.add(art);
            }
        } else if (kind === 'barber') {
            const R = this.game?.renderer;
            for (let i = -1; i <= 1; i++) {
                const chairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.5, 12), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5 }));
                chairBase.position.set(c.x + i * 3.2, 0.55, c.z - 3); room.add(chairBase);
                const chairBack = this._box(0.9, 1.1, 0.25, 0x7f1d1d, c.x + i * 3.2, 1.3, c.z - 2.5, room);
                
                const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2),
                    new THREE.MeshStandardMaterial({ color: 0xbfe3f5, roughness: 0.08, metalness: 0.9, envMapIntensity: 1.8 }));
                mirror.position.set(c.x + i * 3.2, 1.9, c.z - 5.5);
                room.add(mirror);
                if (R) placePropAt(R, room, 'armchair', c.x + i * 3.2, 0, c.z - 3, Math.PI);
            }
            this._box(10, 0.9, 1, 0x075985, c.x, 0.45, c.z - 8, room); // tool counter
        } else if (kind === 'pitstop') {
            this._box(11, 1.1, 1.4, 0x57534e, c.x, 0.55, c.z - 6, room); // workbench
            for (let i = -1; i <= 1; i++) {
                const post = this._box(0.6, 4, 0.6, 0xeab308, c.x + i * 4, 2, c.z - 1, room); // lift posts
                
            }
            this._box(9, 0.25, 1.2, 0x44403c, c.x, 3.4, c.z - 1, room); // lift crossbar
            try {
                const R = this.game?.renderer;
                if (R) for (const dz of [-6, 3.5]) placePropAt(R, room, 'bookshelf', c.x - 11.3, 0, c.z + dz, Math.PI / 2);
            } catch (e) { /* procedural lift kit stays */ }
            for (let i = 0; i < 3; i++) {
                const tire = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.18, 8, 16),
                    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 }));
                tire.rotation.x = Math.PI / 2;
                tire.position.set(c.x - 8, 0.2 + i * 0.38, c.z - 4);
                room.add(tire);
            }
            this._box(6, 2, 0.3, 0x57534e, c.x, 1.9, c.z - 11.6, room); // tool wall
        } else if (kind === 'mart') {
            for (let r = 0; r < 3; r++) {
                const shelf = this._box(10, 1.9, 0.8, 0xe7e5e4, c.x, 0.95, c.z - 4 - r * 3, room);
                
                for (let i = -4; i <= 4; i++) {
                    this._box(0.5, 0.7, 0.3, [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7][(i + 4) % 5],
                        c.x + i * 1.05, 1.35, c.z - 3.55 - r * 3, room);
                }
            }
            this._box(9, 1.05, 1.3, 0x0369a1, c.x, 0.52, c.z + 3, room); // checkout counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3.4, 0, 3.4]) placePropAt(R, room, 'checkout-counter', c.x + dx, 0, c.z + 3, Math.PI);
            } catch (e) { /* procedural checkout stays */ }
            this._box(1.4, 2.6, 1, 0xf0f9ff, c.x - 8, 1.3, c.z - 6, room); // fridge
        } else if (kind === 'turfclub') {
            this._box(11, 1.1, 1.2, 0x78350f, c.x, 0.55, c.z + 4, room); // betting counter
            this._box(12, 2.6, 0.3, 0x14532d, c.x, 2.3, c.z - 11.5, room); // tote board backdrop
            for (let i = 0; i < 4; i++) {
                this._box(1.4, 0.9, 0.7, 0x334155, c.x - 6 + i * 4, 0.45, c.z - 3, room); // punters' stools
                this._box(1.2, 0.6, 0.5, 0xf8fafc, c.x - 6 + i * 4, 1.35, c.z - 3, room); // racing forms
            }
            this._box(2.0, 0.4, 0.3, 0xfacc15, c.x, 1.3, c.z + 3.4, room); // payout tray
        } else if (kind === 'burglary') {
            this._box(7, 1.0, 2.2, 0x57534e, c.x, 0.5, c.z - 6, room); // sofa
            this._box(2.6, 1.5, 0.3, 0x111827, c.x - 6, 1.2, c.z - 10, room); // TV
            this._box(0.2, 0.5, 0.2, 0x374151, c.x - 6, 0.25, c.z - 9.6, room); // TV stand
            this._box(4, 0.9, 3, 0xb45309, c.x + 6, 0.45, c.z + 4, room); // bed
            this._box(1.6, 1.2, 0.8, 0x78350f, c.x + 8, 0.6, c.z - 6, room); // cabinet
            this._box(0.6, 0.4, 0.4, 0xfacc15, c.x + 8, 1.35, c.z - 6, room); // jewellery on top
        } else if (kind === 'hardware') {
            this._box(11, 1.1, 1.3, 0x57534e, c.x, 0.55, c.z - 6, room); // counter
            for (let r = 0; r < 2; r++) {
                this._box(12, 2.2, 0.7, 0xa8a29e, c.x, 1.1, c.z - 9 - r * 2.5, room); // shelving
                for (let i = -4; i <= 4; i++) {
                    this._box(0.45, 0.8, 0.35, [0xef4444, 0xf59e0b, 0x2563eb, 0x16a34a][(i + 4) % 4],
                        c.x + i * 1.2, 1.5, c.z - 8.55 - r * 2.5, room);
                }
            }
            this._box(2.4, 1.6, 1.2, 0xdc2626, c.x + 8, 0.8, c.z - 2, room); // tool cabinet
            try {
                const R = this.game?.renderer;
                if (R) for (const dz of [-8, -4, 4]) placePropAt(R, room, 'bookshelf', c.x - 11.3, 0, c.z + dz, Math.PI / 2);
            } catch (e) { /* procedural shelving stays */ }
        } else if (kind === 'carlot') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5.5, Math.PI);
            } catch (e) { /* procedural carlot kit stays */ }
            this._box(11, 1.1, 1.3, 0x1e40af, c.x, 0.55, c.z - 6, room); // sales counter
            for (let i = -1; i <= 1; i++) {
                const displayCar = SingaporeVehicleFactory.createVehicle(
                    ['compact', 'sportsCar', 'mpv'][i + 1],
                    new THREE.Vector3(c.x + i * 7, 0.1, c.z + 2), i * 0.4);
                displayCar.traverse(o => { if (o.isMesh) o.castShadow = false; });
                room.add(displayCar);
            }
            this._box(8, 2.6, 0.3, 0x1e40af, c.x, 2, c.z - 11.6, room); // showroom sign wall
        } else if (kind === 'ferry') {
            this._box(11, 1.1, 1.3, 0x0e7490, c.x, 0.55, c.z - 6, room); // ticket counter
            for (let i = -2; i <= 2; i++) {
                const seat = this._box(0.7, 0.5, 0.7, 0x0369a1, c.x + i * 2.4, 0.45, c.z + 2, room);
                
            }
            this._box(10, 2.4, 0.3, 0x67e8f9, c.x, 2, c.z - 11.6, room); // departure board
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'oak-plank-bench', c.x, 0, c.z + 5.5, 0);
            } catch (e) { /* procedural seats stay */ }
            const boat = SingaporeVehicleFactory.createVehicle('mpv', new THREE.Vector3(c.x - 7, 0.1, c.z - 8), 0.4);
            boat.traverse(o => { if (o.isMesh) o.castShadow = false; });
            room.add(boat); // model ferryprop display
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z + 5.5, 0);
            } catch (e) { /* procedural seats stay */ }
        } else if (kind === 'arcade') {
            for (let i = -2; i <= 2; i++) {
                const cab = this._box(1.1, 1.9, 0.9, [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7][i + 2], c.x + i * 2.2, 0.95, c.z - 6, room);
                
                const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.7),
                    new THREE.MeshStandardMaterial({ color: 0x111827, emissive: [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7][i + 2], emissiveIntensity: 0.9 }));
                screen.position.set(c.x + i * 2.2, 1.45, c.z - 5.53);
                room.add(screen);
            }
            this._box(9, 1, 1.2, 0x701a75, c.x, 0.5, c.z + 3, room); // prize counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -2; i <= 2; i++) placePropAt(R, room, 'armchair', c.x + i * 2.2, 0, c.z - 4.6, Math.PI);
            } catch (e) { /* procedural cabinets stay */ }
        } else if (kind === 'hawker') {
            const R = this.game?.renderer;
            for (let i = -2; i <= 2; i++) {
                this._box(3.4, 1, 1.1, 0x991b1b, c.x + i * 3.6, 0.5, c.z - 7, room); // stall counters
                this._box(3, 0.5, 0.8, 0xfecdd3, c.x + i * 3.6, 1.15, c.z - 7, room); // stall canopy
                if (R) placePropAt(R, room, 'street-food-counter', c.x + i * 3.6, 0, c.z - 6.1, 0);
            }
            for (let i = -1; i <= 1; i++) {
                const table = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.08, 14), new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.5 }));
                table.position.set(c.x + i * 4, 0.75, c.z + 2); room.add(table);
            }
        } else if (kind === 'bookshop') {
            for (let r = 0; r < 3; r++) {
                this._box(11, 2.6, 0.6, 0x5b21b6, c.x, 1.3, c.z - 5 - r * 3, room); // shelves
                for (let i = -4; i <= 4; i++) {
                    this._box(0.4, 0.7, 0.3, [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7][(i + r + 4) % 5],
                        c.x + i * 1.15, 1.35, c.z - 4.6 - r * 3, room);
                }
            }
            this._box(4, 0.9, 1.6, 0x4c1d95, c.x, 0.45, c.z + 3, room); // reading table
            try {
                const R = this.game?.renderer;
                if (R) for (const dz of [-8, -4, 0, 4]) placePropAt(R, room, 'bookshelf', c.x - 11.3, 0, c.z + dz, Math.PI / 2);
            } catch (e) { /* procedural shelves stay */ }
        } else if (kind === 'petshop') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z + 4.9, 0);
            } catch (e) { /* procedural petshop kit stays */ }
            for (let i = -1; i <= 1; i++) {
                const cage = this._box(2.2, 1.4, 1.2, 0x9ca3af, c.x + i * 3.4, 0.7, c.z - 6, room);
                cage.material = cage.material.clone();
                cage.material.transparent = true; cage.material.opacity = 0.55;
                const petBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.4, 4, 8),
                    new THREE.MeshStandardMaterial({ color: [0xd6a05a, 0x9ca3af, 0xf59e0b][i + 1], roughness: 0.9 }));
                petBody.rotation.z = Math.PI / 2;
                petBody.position.set(c.x + i * 3.4, 0.55, c.z - 6);
                room.add(petBody);
            }
            this._box(4, 1.2, 1, 0x38bdf8, c.x + 7, 0.6, c.z - 2, room); // aquarium
            this._box(9, 1, 1.2, 0x831843, c.x, 0.5, c.z + 4, room); // checkout
        } else if (kind === 'cinema') {
            const R = this.game?.renderer;
            const screen = this._box(11, 4.5, 0.25, 0xf8fafc, c.x, 2.6, c.z - 11.4, room); // cinema screen
            screen.material = screen.material.clone();
            screen.material.emissive = new THREE.Color(0x334155);
            screen.material.emissiveIntensity = 0.7;
            for (let r = 0; r < 3; r++) {
                for (let i = -2; i <= 2; i++) {
                    const seat = this._box(1.1, 0.6, 0.9, 0x991b1b, c.x + i * 1.9, 0.45, c.z - 3 + r * 3, room);
                    
                    if (R) placePropAt(R, room, 'armchair', c.x + i * 1.9, 0, c.z - 3 + r * 3, Math.PI);
                }
            }
            this._box(0.4, 2.2, 0.4, 0xfacc15, c.x - 8, 1.1, c.z - 8, room); // projector beam post
        } else if (kind === 'pharmacy') {
            for (let r = 0; r < 2; r++) {
                this._box(11, 2.2, 0.7, 0xf0fdfa, c.x, 1.1, c.z - 6 - r * 3, room); // shelves
                for (let i = -4; i <= 4; i++) {
                    this._box(0.4, 0.7, 0.35, [0x2dd4bf, 0x38bdf8, 0xf472b6, 0xfacc15][(i + r + 4) % 4],
                        c.x + i * 1.15, 1.4, c.z - 5.55 - r * 3, room);
                }
            }
            this._box(9, 1.05, 1.3, 0x0d9488, c.x, 0.52, c.z + 3, room); // counter
            this._box(1.6, 1.6, 0.8, 0xf0fdfa, c.x + 8, 0.8, c.z - 3, room); // fridge cabinet
            try {
                const R = this.game?.renderer;
                if (R) {
                    placePropAt(R, room, 'bookshelf', c.x - 9.5, 0, c.z - 6, 0);
                    placePropAt(R, room, 'bookshelf', c.x + 9.5, 0, c.z - 6, 0);
                }
            } catch (e) { /* procedural shelves stay */ }
        } else if (kind === 'hotel') {
            const bed = this._box(3.4, 0.7, 2.2, 0xf8fafc, c.x - 4, 0.45, c.z - 4, room); // bed
            
            this._box(3.4, 0.25, 2.2, 0x2563eb, c.x - 4, 0.62, c.z - 4, room); // blanket
            this._box(1.2, 0.3, 1.6, 0xffffff, c.x - 5.4, 0.85, c.z - 4, room); // pillows
            this._box(1, 0.9, 1, 0x92400e, c.x - 0.5, 0.45, c.z - 5.5, room); // nightstand
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8),
                new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 1.6 }));
            lamp.position.set(c.x - 0.5, 1.25, c.z - 5.5);
            room.add(lamp);
            this._box(9, 1.05, 1.3, 0x92400e, c.x + 3, 0.52, c.z + 3, room); // reception desk
            try {
                const R = this.game?.renderer;
                if (R) {
                    placePropAt(R, room, 'double-bed', c.x + 4.5, 0, c.z - 4, Math.PI / 2);
                    placePropAt(R, room, 'wardrobe', c.x + 11.4, 0, c.z - 6, -Math.PI / 2);
                }
            } catch (e) { /* procedural hotel kit stays */ }
        } else if (kind === 'clinic') {
            this._box(3, 1, 1.4, 0xf8fafc, c.x - 5, 0.5, c.z - 5, room); // exam bed
            this._box(3, 0.2, 1.4, 0x38bdf8, c.x - 5, 1.05, c.z - 5, room); // bed sheet
            this._box(1.4, 2.2, 0.7, 0xe0f2fe, c.x + 6, 1.1, c.z - 5, room); // cabinet
            try {
                const R = this.game?.renderer;
                if (R) {
                    placePropAt(R, room, 'wardrobe', c.x + 6, 0, c.z - 5, 0);
                    placePropAt(R, room, 'bookshelf', c.x - 11.3, 0, c.z - 9, Math.PI / 2);
                }
            } catch (e) { /* procedural clinic kit stays */ }
            this._box(0.9, 1.5, 0.9, 0xf8fafc, c.x + 8.5, 0.75, c.z - 2, room); // stool-ish trolley
            this._box(9, 1.05, 1.3, 0x0284c7, c.x, 0.52, c.z + 3, room); // reception counter
        } else if (kind === 'bank') {
            this._box(12, 1.15, 1.2, 0x1e40af, c.x, 0.57, c.z - 6, room); // teller counter
            for (let i = -1; i <= 1; i++) {
                this._box(1.6, 2.2, 0.5, 0x60a5fa, c.x + i * 4, 1.1, c.z - 10.5, room); // teller windows
            }
            const vault = this._box(2.6, 3, 0.5, 0x94a3b8, c.x, 1.5, c.z - 11.4, room); // vault door
            
            this._box(3, 1.8, 0.8, 0x2563eb, c.x + 8, 0.9, c.z - 2, room); // ATM block
            try {
                const R = this.game?.renderer;
                if (R) {
                    placePropAt(R, room, 'through-wall-atm', c.x + 8, 0, c.z - 1.2, 0);
                    placePropAt(R, room, 'atm-kiosk', c.x - 9.8, 0, c.z + 9, 0.25);
                    placePropAt(R, room, 'atm-kiosk', c.x + 9.8, 0, c.z + 9, -0.25);
                }
            } catch (e) { /* procedural ATM block stays */ }
        } else if (kind === 'club') {
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'dj-booth', c.x, 0, c.z - 10.5, 0);
                // S74 (v3.12): authored speaker stacks flank the booth
                // (3DAssets CC0 stadium stack, scaled to club size).
                if (R) for (const dx of [-3.4, 3.4]) placePropAt(R, room, 'speaker-stack', c.x + dx, 0, c.z - 10.5, dx < 0 ? 0.35 : -0.35, 1.15);
            } catch (e) { /* procedural booth stays */ }
            for (let i = -2; i <= 2; i++) {
                for (let j = 0; j < 2; j++) {
                    const tile = this._box(2.2, 0.12, 2.2, [0xe879f9, 0x22d3ee, 0xfacc15][(i + j + 5) % 3],
                        c.x + i * 2.4, 0.06, c.z - 2 + j * 2.4, room);
                    tile.material = tile.material.clone();
                    tile.material.emissive = new THREE.Color([0xa21caf, 0x0e7490, 0xa16207][(i + j + 5) % 3]);
                    tile.material.emissiveIntensity = 0.8;
                }
            }
            this._box(2, 3.4, 1, 0x27272a, c.x - 9, 1.7, c.z - 6, room); // speaker stack L
            this._box(2, 3.4, 1, 0x27272a, c.x + 9, 1.7, c.z - 6, room); // speaker stack R
            this._box(13, 1.6, 0.3, 0x18181b, c.x, 3.6, c.z - 11.4, room); // DJ booth backboard
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6, 6]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 4, Math.PI);
            } catch (e) { /* procedural speaker stacks stay */ }
        } else if (kind === 'airport') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.4, 1.15, 1.1, 0x0369a1, c.x + i * 4.2, 0.57, c.z - 7, room); // check-in counters
                this._box(0.9, 0.6, 0.45, [0xef4444, 0xf59e0b, 0x22c55e][i + 1], c.x + i * 4.2 - 2.6, 0.3, c.z - 4, room); // luggage
            }
            this._box(11, 2.2, 0.3, 0x38bdf8, c.x, 2, c.z - 11.6, room); // departures board
            const fin = this._box(0.3, 3.2, 2.2, 0x2563eb, c.x + 9, 1.6, c.z - 9, room); // tail fin display
            fin.rotation.z = 0.35;
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-4.2, 0, 4.2]) placePropAt(R, room, 'checkout-counter', c.x + dx, 0, c.z - 7, 0);
            } catch (e) { /* procedural check-in desks stay */ }
        } else if (kind === 'police') {
            this._box(11, 1.15, 1.2, 0x1e40af, c.x, 0.57, c.z - 5, room); // custody counter
            for (let i = -3; i <= 3; i++) {
                this._box(0.12, 2.6, 0.12, 0x94a3b8, c.x - 6 + i * 0.55, 1.3, c.z - 10, room); // cell bars
            }
            this._box(4.4, 2.6, 0.3, 0x1e3a8a, c.x - 6, 1.3, c.z - 11.4, room); // cell back wall
            this._box(8, 1.6, 0.3, 0x2563eb, c.x + 3, 2.2, c.z - 11.6, room); // division sign
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'bookshelf', c.x + 11.3, 0, c.z - 9, -Math.PI / 2);
            } catch (e) { /* procedural custody kit stays */ }
        } else if (kind === 'spa') {
            const R = this.game?.renderer;
            for (let i = -1; i <= 1; i++) {
                const bed = this._box(2.6, 0.7, 1.3, 0xffffff, c.x + i * 4, 0.45, c.z - 5, room); // massage beds
                
                this._box(2.6, 0.15, 1.3, 0x6ee7b7, c.x + i * 4, 0.88, c.z - 5, room); // towel sheet
                if (R) placePropAt(R, room, 'double-bed', c.x + i * 4, 0.55, c.z - 5, Math.PI / 2);
                const candle = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.8 }));
                candle.position.set(c.x + i * 4 - 1.8, 0.95, c.z - 5);
                room.add(candle);
            }
            this._box(9, 1.05, 1.3, 0x065f46, c.x, 0.52, c.z + 3, room); // reception
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'sauna', c.x + 9.8, 0, c.z - 8, -Math.PI / 2);
            } catch (e) { /* procedural spa kit stays */ }
            this._box(0.25, 2.4, 6, 0xa7f3d0, c.x - 7, 1.2, c.z - 4, room); // privacy screens
            this._box(0.25, 2.4, 6, 0xa7f3d0, c.x + 7, 1.2, c.z - 4, room);
        } else if (kind === 'mrt') {
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'ticket-gate-row', c.x, 0, c.z - 5, 0);
            } catch (e) { /* procedural gates stay */ }
            for (let i = -1; i <= 1; i++) {
                const gate = this._box(1.2, 1.1, 1.6, 0x991b1b, c.x + i * 3.4, 0.55, c.z - 5, room); // ticket gates
                
                const arrow = this._box(0.5, 0.18, 0.1, 0x22c55e, c.x + i * 3.4, 1.25, c.z - 4.15, room);
                arrow.material = arrow.material.clone();
                arrow.material.emissive = new THREE.Color(0x16a34a);
                arrow.material.emissiveIntensity = 1.4;
            }
            this._box(11, 2.4, 0.3, 0xef4444, c.x, 2, c.z - 11.6, room); // line map wall
            this._box(12, 0.15, 1, 0xfacc15, c.x, 0.08, c.z + 2, room); // platform yellow line
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-7, 7]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z + 3.5, 0);
            } catch (e) { /* procedural gates stay */ }
        } else if (kind === 'escape') {
            this._box(2, 3.2, 0.35, 0x7c2d12, c.x, 1.6, c.z - 11.4, room); // vault door
            this._box(1.1, 1.5, 0.2, 0xfacc15, c.x + 2.2, 1.4, c.z - 11.4, room); // keypad panel
            this._box(5, 0.9, 2.4, 0x3b0764, c.x - 5, 0.45, c.z - 3, room); // clue table
            this._box(8, 2.2, 0.25, 0x581c87, c.x + 4, 1.6, c.z - 11.5, room); // clue board
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6.5, -3.5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z - 1.5, Math.PI);
            } catch (e) { /* procedural clue table stays */ }
        } else if (kind === 'pool') {
            const water = this._box(12, 0.25, 6, 0x38bdf8, c.x, 0.55, c.z - 4, room); // pool surface
            water.material = water.material.clone();
            water.material.transparent = true; water.material.opacity = 0.75;
            for (let i = -1; i <= 1; i++) {
                this._box(12, 0.1, 0.25, 0xf8fafc, c.x, 0.72, c.z - 6 + i * 2, room); // lane ropes
            }
            this._box(11, 1, 1.2, 0x0369a1, c.x, 0.5, c.z + 4, room); // poolside counter
            this._box(3, 0.5, 1.8, 0xfda4af, c.x - 7, 0.35, c.z + 1, room); // deck chair bench
            try {
                const R = this.game?.renderer;
                if (R) {
                    placePropAt(R, room, 'oak-plank-bench', c.x - 7, 0, c.z - 2.5, 0);
                    placePropAt(R, room, 'oak-plank-bench', c.x - 7, 0, c.z + 4.5, 0);
                }
            } catch (e) { /* procedural deck bench stays */ }
        } else if (kind === 'carpark') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6, 6]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z + 6, 0);
            } catch (e) { /* procedural carpark kit stays */ }
            for (let r = 0; r < 2; r++) {
                for (let i = -2; i <= 2; i++) {
                    this._box(0.15, 0.04, 4.5, 0xf8fafc, c.x + i * 3.6, 0.72, c.z - 4 - r * 5, room); // bay lines
                }
            }
            for (let i = -1; i <= 1; i++) {
                const pillar = this._box(0.9, 3.4, 0.9, 0x6b7280, c.x + i * 6, 1.7, c.z - 8, room); // pillars
                
            }
            this._box(10, 1.8, 0.3, 0xfacc15, c.x, 2.2, c.z - 11.6, room); // level sign
        } else if (kind === 'library') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dz of [-8, -4, 4, 8]) placePropAt(R, room, 'bookshelf', c.x - 11.3, 0, c.z + dz, Math.PI / 2);
            } catch (e) { /* procedural stacks stay */ }
            for (let r = 0; r < 2; r++) {
                this._box(11, 2.6, 0.7, 0x92400e, c.x, 1.3, c.z - 6 - r * 3, room); // stacks
                for (let i = -4; i <= 4; i++) {
                    this._box(0.35, 0.7, 0.3, [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b][(i + r + 4) % 4],
                        c.x + i * 1.1, 1.35, c.z - 5.55 - r * 3, room);
                }
            }
            for (let i = -1; i <= 1; i++) {
                this._box(4, 0.85, 1.6, 0x78350f, c.x + i * 4.5, 0.42, c.z + 2, room); // reading tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 1.5 }));
                lamp.position.set(c.x + i * 4.5, 1.15, c.z + 2);
                room.add(lamp);
            }
        } else if (kind === 'bowling') {
            const lane = this._box(3.2, 0.18, 11, 0x2563eb, c.x, 0.35, c.z - 5, room); // lane surface
            lane.material = lane.material.clone();
            lane.material.roughness = 0.25;
            for (let i = -1; i <= 1; i++) {
                const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.55, 8),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                pin.position.set(c.x + i * 0.9, 0.72, c.z - 9.6);
                room.add(pin);
            }
            this._box(7, 1, 1.4, 0x1e40af, c.x, 0.5, c.z + 3.5, room); // ball return counter
            // S75 (v3.13): authored modular lane over the procedural slab
            // (3DAssets CC0 kit): range-finder module at the foul line,
            // two lane modules, gutter pairs alongside, pin deck with a
            // full rack. Approach module omitted (would pierce the ball
            // return counter). Procedural lane/pins retained underneath.
            try {
                const R = this.game?.renderer;
                if (R) {
                    placePropAt(R, room, 'bowling-lane-arrows', c.x, 0.44, c.z - 0.81, 0);
                    for (const dz of [-3.85, -6.9]) placePropAt(R, room, 'bowling-lane-module', c.x, 0.44, c.z + dz, 0);
                    for (const dz of [-0.81, -3.85, -6.9]) placePropAt(R, room, 'bowling-gutter-pair', c.x, 0.44, c.z + dz, 0);
                    placePropAt(R, room, 'bowling-pin-deck', c.x, 0.44, c.z - 9.07, 0);
                }
            } catch (e) { /* procedural lane kit stays */ }
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'coffee-table', c.x - 5.5, 0, c.z + 3.5, 0);
            } catch (e) { /* procedural lane kit stays */ }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3, 3]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5.5, Math.PI);
            } catch (e) { /* procedural lane kit stays */ }
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.35 }));
            ball.position.set(c.x - 2, 0.85, c.z + 3.5);
            room.add(ball);
        } else if (kind === 'carwash') {
            const arch = this._box(7, 0.5, 1, 0x38bdf8, c.x, 3.1, c.z - 4, room); // gantry arch
            
            this._box(0.6, 3.1, 0.8, 0x0369a1, c.x - 3.2, 1.55, c.z - 4, room);
            this._box(0.6, 3.1, 0.8, 0x0369a1, c.x + 3.2, 1.55, c.z - 4, room);
            this._box(9, 2, 0.3, 0x0ea5e9, c.x, 2, c.z - 11.6, room); // foam sign wall
            // S73 (v3.11): authored wash portal behind the arch — 3DAssets
            // CC0 bus-wash frame with spinning brushes (auto-registered).
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'bus-wash-frame', c.x, 0, c.z - 6.5, 0);
            } catch (e) { /* procedural gantry stays */ }
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'street-food-counter', c.x - 5.5, 0, c.z + 1, 0);
            } catch (e) { /* procedural gantry stays */ }
            this._box(6, 1, 1.2, 0x075985, c.x, 0.5, c.z + 3, room); // pay counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-7, 7]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z + 3, 0);
            } catch (e) { /* procedural gantry stays */ }
        } else if (kind === 'rooftop') {
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 1.05, 1, 0x92400e, c.x + i * 4, 0.52, c.z - 6, room); // bar counter segments
                const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.85, 10),
                    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.7 }));
                stool.position.set(c.x + i * 4, 0.42, c.z - 4.6);
                room.add(stool);
            }
            for (let i = -2; i <= 2; i++) {
                const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.9 }));
                bulb.position.set(c.x + i * 2.8, 3.1 - Math.abs(i) * 0.18, c.z + 1);
                room.add(bulb);
            }
            this._box(12, 0.2, 0.3, 0x451a03, c.x, 3.25, c.z + 1, room); // festoon wire
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6, 6]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 6, Math.PI);
            } catch (e) { /* procedural stools stay */ }
        } else if (kind === 'climbing') {
            const wall = this._box(13, 4.2, 0.5, 0x9a3412, c.x, 2.1, c.z - 10, room); // boulder wall
            
            const holdCols = [0xef4444, 0x3b82f6, 0x22c55e, 0xfacc15, 0xec4899];
            for (let i = 0; i < 14; i++) {
                const hx = c.x - 5.5 + ((i * 37) % 11);
                const hy = 0.7 + ((i * 53) % 32) / 10;
                this._box(0.5, 0.45, 0.35, holdCols[i % 5], hx, hy, c.z - 9.5, room); // holds
            }
            const mat = this._box(12, 0.4, 4, 0x1c1917, c.x, 0.2, c.z - 7.5, room); // crash mat
            
            this._box(8, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 3, room); // reception
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-7, 7]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural climbing kit stays */ }
        } else if (kind === 'vr') {
            const screen = this._box(11, 3.4, 0.3, 0x0e7490, c.x, 2.2, c.z - 11.4, room); // arena screen
            screen.material = screen.material.clone();
            screen.material.emissive = new THREE.Color(0x0891b2);
            screen.material.emissiveIntensity = 1.1;
            for (let i = -1; i <= 1; i++) {
                this._box(2.2, 0.6, 1.4, 0x155e75, c.x + i * 3.6, 0.35, c.z - 3, room); // gaming pods
                this._box(1.4, 0.5, 0.9, 0x22d3ee, c.x + i * 3.6, 1.1, c.z - 4.2, room); // headset shelf block
            }
            this._box(9, 1, 1.2, 0x083344, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 3.6, 0, c.z - 1.6, Math.PI);
            } catch (e) { /* procedural pods stay */ }
        } else if (kind === 'driving') {
            this._box(4, 1.6, 2, 0x854d0e, c.x - 4, 0.8, c.z - 5, room); // simulator rig base
            this._box(2, 1.2, 0.4, 0x111827, c.x - 4, 1.6, c.z - 6.4, room); // sim screen
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'armchair', c.x - 4, 0, c.z - 3.2, Math.PI);
            } catch (e) { /* procedural sim rig stays */ }
            for (let i = -1; i <= 1; i++) {
                const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.3, 0.7, 8),
                    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 }));
                cone.position.set(c.x + 3 + i * 2, 0.35, c.z - 4 - i);
                room.add(cone);
            }
            this._box(9, 1.05, 1.3, 0xa16207, c.x, 0.52, c.z + 3, room); // test counter
        } else if (kind === 'photo') {
            this._box(9, 4.4, 0.25, 0xf8fafc, c.x, 2.2, c.z - 10.5, room); // white backdrop
            for (const sx of [-6, 6]) {
                const soft = this._box(0.9, 1.4, 0.4, 0xfef9c3, c.x + sx, 2.2, c.z - 6, room); // softboxes
                soft.material = soft.material.clone();
                soft.material.emissive = new THREE.Color(0xfde68a);
                soft.material.emissiveIntensity = 1.6;
                this._box(0.15, 2.2, 0.15, 0x111827, c.x + sx, 1.1, c.z - 6, room); // stands
            }
            this._box(0.7, 0.5, 0.5, 0x111827, c.x, 1.1, c.z - 2, room); // camera on tripod block
            this._box(0.15, 1.1, 0.15, 0x111827, c.x, 0.55, c.z - 2, room);
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'armchair', c.x, 0, c.z - 4, 0);
            } catch (e) { /* procedural backdrop stays */ }
        } else if (kind === 'cooking') {
            this._box(10, 1, 1.4, 0x9a3412, c.x, 0.5, c.z - 6, room); // stove counter
            for (let i = -1; i <= 1; i++) {
                const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.4, 12),
                    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, metalness: 0.6, roughness: 0.35 }));
                pot.position.set(c.x + i * 3, 1.2, c.z - 6);
                room.add(pot);
            }
            for (let i = -2; i <= 2; i++) {
                this._box(0.6, 0.8, 0.4, [0xef4444, 0x22c55e, 0xf59e0b, 0xf8fafc, 0xa855f7][i + 2],
                    c.x + i * 1.6, 1.8, c.z - 10.5, room); // ingredient shelf jars
            }
            this._box(8, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 3, room); // prep counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 5.1, 0);
            } catch (e) { /* procedural stove counter stays */ }
        } else if (kind === 'ktv') {
            const screen = this._box(10, 3.6, 0.3, 0x111827, c.x, 2.2, c.z - 11.4, room); // lyric screen
            screen.material = screen.material.clone();
            screen.material.emissive = new THREE.Color(0x701a75);
            screen.material.emissiveIntensity = 1.2;
            for (const sx of [-6, 6]) {
                this._box(0.12, 1.4, 0.12, 0x111827, c.x + sx, 0.7, c.z - 3, room); // mic stands
                const mic = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xa21caf, emissiveIntensity: 0.9 }));
                mic.position.set(c.x + sx, 1.5, c.z - 3);
                room.add(mic);
            }
            this._box(9, 0.8, 2.2, 0x581c87, c.x, 0.45, c.z - 1, room); // sofa bench
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0xf5d0fe, emissive: 0xe879f9, emissiveIntensity: 1.1 }));
            ball.position.set(c.x, 3.4, c.z + 2);
            room.add(ball); // disco ball
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3, 3]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 1.2, Math.PI);
            } catch (e) { /* procedural sofa bench stays */ }
        } else if (kind === 'garden') {
            for (let r = 0; r < 2; r++) {
                for (let i = -1; i <= 1; i++) {
                    this._box(3.4, 0.55, 1.6, 0x78350f, c.x + i * 4.2, 0.28, c.z - 4 - r * 3.4, room); // planter beds
                    this._box(3.2, 0.16, 1.4, 0x365314, c.x + i * 4.2, 0.6, c.z - 4 - r * 3.4, room); // soil/greenery
                }
            }
            this._box(2.4, 2.2, 1.2, 0x166534, c.x + 8, 1.1, c.z - 6, room); // tool shed
            const can = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.55, 10),
                new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.5 }));
            can.position.set(c.x - 7, 0.28, c.z - 2);
            room.add(can); // watering can
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'clipped-hedge-straight', c.x + dx, 0, c.z - 10.5, 0);
            } catch (e) { /* procedural planters stay */ }
        } else if (kind === 'boardgames') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.6, 0.85, 2.2, 0x4c1d95, c.x + i * 4.4, 0.42, c.z - 4, room); // café tables
                for (const off of [-0.5, 0.5]) {
                    this._box(0.7, 0.1, 0.7, [0xef4444, 0x22c55e][off > 0 ? 1 : 0], c.x + i * 4.4 + off, 0.9, c.z - 4, room); // card piles
                }
            }
            for (let i = -2; i <= 2; i++) {
                this._box(1.2, 2.4, 0.6, 0x5b21b6, c.x + i * 2.4, 1.2, c.z - 10.5, room); // game shelves
            }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'bookshelf', c.x + dx, 0, c.z - 10.5, 0);
            } catch (e) { /* procedural game shelves stay */ }
        } else if (kind === 'prawning') {
            const pond = this._box(12, 0.3, 6, 0x0284c7, c.x, 0.5, c.z - 5, room); // pond surface
            pond.material = pond.material.clone();
            pond.material.transparent = true; pond.material.opacity = 0.8;
            for (let i = -2; i <= 2; i++) {
                const rod = this._box(0.07, 0.07, 2.6, 0xfacc15, c.x + i * 2.4, 1.1, c.z - 3.4, room); // rods
                rod.rotation.x = 0.5;
                const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.5, 10),
                    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 }));
                bucket.position.set(c.x + i * 2.4, 0.25, c.z - 1.6);
                room.add(bucket);
            }
            this._box(8, 1, 1.2, 0x075985, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5.5, 5.5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 0.2, 0);
            } catch (e) { /* procedural pond kit stays */ }
        } else if (kind === 'pottery') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 3.6, Math.PI);
            } catch (e) { /* procedural wheels stay */ }
            for (let i = -1; i <= 1; i++) {
                const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.9, 12),
                    new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.6 }));
                wheel.position.set(c.x + i * 4, 0.45, c.z - 5);
                room.add(wheel);
                const clayMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.5, 10),
                    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 }));
                clayMesh.position.set(c.x + i * 4, 1.15, c.z - 5);
                room.add(clayMesh);
            }
            this._box(3, 2.6, 1.6, 0x57534e, c.x + 8, 1.3, c.z - 7, room); // kiln
            for (let i = 0; i < 4; i++) {
                const pot = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8),
                    new THREE.MeshStandardMaterial({ color: [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b][i], roughness: 0.5 }));
                pot.position.set(c.x - 7 + i * 1.1, 1.5, c.z - 10.8);
                room.add(pot);
            }
        } else if (kind === 'chess') {
            try {
                const R = this.game?.renderer;
                if (R) for (const [dz, ry] of [[-2.4, Math.PI], [-5.6, 0]]) placePropAt(R, room, 'armchair', c.x, 0, c.z + dz, ry);
            } catch (e) { /* procedural stone tables stay */ }
            for (let t = -1; t <= 1; t++) {
                this._box(3.4, 0.85, 2.2, 0x57534e, c.x + t * 4.4, 0.42, c.z - 4, room); // stone tables
                for (let i = 0; i < 8; i++) {
                    if (i % 2 === 0) this._box(0.55, 0.08, 0.55, 0xf8fafc, c.x + t * 4.4 - 1 + (i % 4) * 0.62, 0.9, c.z - 4.4 + Math.floor(i / 4) * 0.62, room);
                }
            }
            for (let i = -2; i <= 2; i++) {
                const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.7, 8),
                    new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf8fafc : 0x111827, roughness: 0.5 }));
                piece.position.set(c.x + i * 1.1, 1.15, c.z - 9.5);
                room.add(piece);
            }
        } else if (kind === 'whisky') {
            for (let r = 0; r < 2; r++) {
                this._box(11, 0.3, 0.7, 0x451a03, c.x, 1.4 + r * 0.9, c.z - 9, room); // bottle shelves
                for (let i = -4; i <= 4; i++) {
                    this._box(0.35, 0.8, 0.35, [0xd97706, 0xb45309, 0x92400e, 0xf59e0b][(i + r + 4) % 4],
                        c.x + i * 1.15, 1.95 + r * 0.9, c.z - 9, room);
                }
            }
            this._box(10, 1.1, 1.3, 0x451a03, c.x, 0.55, c.z - 3, room); // bar counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'bookshelf', c.x + dx, 0, c.z - 9, 0);
            } catch (e) { /* procedural bottle shelves stay */ }
            for (let i = -1; i <= 1; i++) {
                const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12),
                    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));
                barrel.position.set(c.x + i * 3.4, 0.55, c.z + 2);
                room.add(barrel);
            }
        } else if (kind === 'jigsaw') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.6, 0.85, 2.4, 0x075985, c.x + i * 4.4, 0.42, c.z - 4, room); // puzzle tables
                this._box(2.2, 0.08, 1.6, [0x38bdf8, 0xf472b6, 0x4ade80][i + 1], c.x + i * 4.4, 0.9, c.z - 4, room); // puzzle mats
            }
            this._box(10, 2.2, 0.6, 0x0369a1, c.x, 1.6, c.z - 10.5, room); // box-art shelves wall
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.4, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural puzzle tables stay */ }
        } else if (kind === 'gelato') {
            this._box(9, 1.35, 1.1, 0xfbcfe8, c.x, 0.67, c.z - 7, room); // display counter
            for (let i = -3; i <= 3; i++) {
                this._box(0.55, 0.5, 0.55, [0xef4444, 0xf59e0b, 0x22c55e, 0xec4899, 0x3b82f6, 0xa855f7, 0xf8fafc][i + 3],
                    c.x + i * 1.15, 1.6, c.z - 7, room); // flavour tubs
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.8, 1.4, 0x881337, c.x + i * 4, 0.4, c.z + 1, room); // café tables
            }
            this._box(0.35, 2.2, 0.35, 0x881337, c.x + 7, 1.1, c.z - 4, room); // cone sign post
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural display counter stays */ }
        } else if (kind === 'bubbletea') {
            this._box(9, 1.05, 1.3, 0x854d0e, c.x, 0.52, c.z - 6, room); // order counter
            for (let i = -2; i <= 2; i++) {
                const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.55, 10),
                    new THREE.MeshStandardMaterial({ color: [0xfde68a, 0xfbcfe8, 0xbfdbfe, 0xbbf7d0, 0xfed7aa][i + 2], roughness: 0.4 }));
                cup.position.set(c.x + i * 1.6, 1.32, c.z - 6);
                room.add(cup);
            }
            this._box(11, 0.25, 0.6, 0x451a03, c.x, 2.4, c.z - 11.4, room); // straw rail
            this._box(3, 1.8, 0.9, 0xfacc15, c.x + 7, 0.9, c.z - 3, room); // topping station
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 5.1, 0);
            } catch (e) { /* procedural order counter stays */ }
        } else if (kind === 'trampoline') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural trampoline kit stays */ }
            for (let i = -1; i <= 1; i++) {
                const bed = this._box(3.4, 0.3, 3.4, 0x312e81, c.x + i * 4.2, 0.55, c.z - 4, room); // tramp beds
                bed.material = bed.material.clone();
                bed.material.emissive = new THREE.Color(0x4338ca);
                bed.material.emissiveIntensity = 0.5;
                this._box(3.8, 0.9, 0.15, 0x818cf8, c.x + i * 4.2, 1.1, c.z - 5.8, room); // safety rails
            }
            this._box(9, 1, 1.2, 0x1e1b4b, c.x, 0.5, c.z + 3, room); // counter
        } else if (kind === 'florist') {
            for (let i = -2; i <= 2; i++) {
                const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.6, 10),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
                bucket.position.set(c.x + i * 2.2, 0.3, c.z - 5);
                room.add(bucket);
                const blooms = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0xec4899, 0xfacc15, 0xa855f7, 0xf8fafc][i + 2], roughness: 0.8 }));
                blooms.position.set(c.x + i * 2.2, 0.85, c.z - 5);
                room.add(blooms);
            }
            this._box(8, 1.05, 1.3, 0x9d174d, c.x, 0.52, c.z + 2, room); // wrap counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'clipped-hedge-straight', c.x + dx, 0, c.z - 10.5, 0);
            } catch (e) { /* procedural buckets stay */ }
        } else if (kind === 'icerink') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-4, 4]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural icerink kit stays */ }
            const ice = this._box(12, 0.22, 7, 0xe0f2fe, c.x, 0.4, c.z - 4, room); // ice surface
            ice.material = ice.material.clone();
            ice.material.roughness = 0.15;
            this._box(12.6, 0.9, 0.3, 0x38bdf8, c.x, 0.75, c.z - 7.6, room); // boards
            this._box(12.6, 0.9, 0.3, 0x38bdf8, c.x, 0.75, c.z - 0.4, room);
            this._box(7, 1, 1.2, 0x0369a1, c.x, 0.5, c.z + 3, room); // skate counter
        } else if (kind === 'windtunnel') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural windtunnel kit stays */ }
            const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 4.2, 18, 1, true),
                new THREE.MeshStandardMaterial({ color: 0x818cf8, transparent: true, opacity: 0.35, roughness: 0.2, side: THREE.DoubleSide }));
            tube.position.set(c.x, 2.1, c.z - 6);
            room.add(tube);
            const fan = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.4, 18),
                new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.5 }));
            fan.position.set(c.x, 0.2, c.z - 6);
            room.add(fan);
            this._box(8, 1, 1.2, 0x1e1b4b, c.x, 0.5, c.z + 3, room); // briefing counter
        } else if (kind === 'snooker') {
            const table = this._box(6.4, 0.7, 3.2, 0x166534, c.x, 0.75, c.z - 5, room); // snooker table
            
            this._box(6.6, 0.18, 3.4, 0x14532d, c.x, 1.15, c.z - 5, room); // baize top rim
            for (const [px, pz] of [[-3, -1.4], [3, -1.4], [-3, 1.4], [3, 1.4]]) {
                const pocket = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 10),
                    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 }));
                pocket.position.set(c.x + px, 1.26, c.z - 5 + pz);
                room.add(pocket);
            }
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8),
                new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }));
            ball.position.set(c.x, 1.4, c.z - 5);
            room.add(ball);
            this._box(7, 1, 1.2, 0x052e16, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-4.5, 4.5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z - 1.5, Math.PI);
            } catch (e) { /* procedural table stays */ }
        } else if (kind === 'nightmarket') {
            for (let i = -2; i <= 2; i++) {
                this._box(2.6, 1.1, 1.2, 0x881337, c.x + i * 3, 0.55, c.z - 7, room); // stalls
                const canopy = this._box(2.8, 0.12, 1.6, [0xef4444, 0xf59e0b, 0x22c55e, 0x3b82f6, 0xec4899][i + 2], c.x + i * 3, 2.3, c.z - 7, room);
                canopy.rotation.z = 0.12;
                for (const px of [-1.2, 1.2]) this._box(0.12, 2.3, 0.12, 0x57534e, c.x + i * 3 + px, 1.15, c.z - 7, room);
            }
            this._box(9, 0.14, 1, 0xfacc15, c.x, 3, c.z - 1, room); // festoon strip
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3, 3]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural stalls stay */ }
        } else if (kind === 'vinyl') {
            for (let i = -2; i <= 2; i++) {
                this._box(1.8, 2.2, 0.5, 0x44403c, c.x + i * 2.4, 1.1, c.z - 8, room); // record bins
                this._box(1.1, 1.1, 0.08, [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6, 0xec4899][i + 2], c.x + i * 2.4, 1.7, c.z - 7.7, room); // sleeve art
            }
            const deck = this._box(3, 0.5, 2, 0x111827, c.x, 0.7, c.z - 3, room); // turntable bench
            
            const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 20),
                new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.35 }));
            disc.position.set(c.x, 1.0, c.z - 3);
            room.add(disc);
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'bookshelf', c.x + dx, 0, c.z - 8, 0);
            } catch (e) { /* procedural record bins stay */ }
        } else if (kind === 'perfume') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'bookshelf', c.x + dx, 0, c.z - 10.8, 0);
            } catch (e) { /* procedural perfume kit stays */ }
            this._box(9, 1.1, 1.2, 0x4c1d95, c.x, 0.55, c.z - 6, room); // blending counter
            for (let i = -3; i <= 3; i++) {
                const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.55, 8),
                    new THREE.MeshStandardMaterial({ color: [0xc4b5fd, 0xf9a8d4, 0xfde68a, 0x93c5fd][Math.abs(i) % 4], roughness: 0.25 }));
                bottle.position.set(c.x + i * 1.2, 1.4, c.z - 6);
                room.add(bottle);
            }
            this._box(10, 2.4, 0.5, 0x5b21b6, c.x, 1.6, c.z - 10.8, room); // scent library wall
        } else if (kind === 'darts') {
            for (let i = -1; i <= 1; i++) {
                const board = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 20),
                    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 }));
                board.rotation.x = Math.PI / 2;
                board.position.set(c.x + i * 4, 1.8, c.z - 10.8);
                room.add(board);
                const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 12),
                    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.6 }));
                bull.rotation.x = Math.PI / 2;
                bull.position.set(c.x + i * 4, 1.8, c.z - 10.7);
                room.add(bull);
            }
            this._box(9, 1, 1.2, 0x450a0a, c.x, 0.5, c.z + 3, room); // bar counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 8.6, Math.PI);
            } catch (e) { /* procedural boards stay */ }
        } else if (kind === 'omakase') {
            this._box(11, 1.15, 1.4, 0xe7e5e4, c.x, 0.57, c.z - 6, room); // chef counter
            for (let i = -2; i <= 2; i++) {
                const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.8, 10),
                    new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.6 }));
                stool.position.set(c.x + i * 2.2, 0.4, c.z - 4.2);
                room.add(stool);
                const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.08, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
                plate.position.set(c.x + i * 2.2, 1.2, c.z - 6);
                room.add(plate);
            }
            this._box(6, 2, 0.4, 0x44403c, c.x, 2.2, c.z - 11.4, room); // kitchen pass
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -2; i <= 2; i++) placePropAt(R, room, 'armchair', c.x + i * 2.2, 0, c.z - 4.2, Math.PI);
            } catch (e) { /* procedural stools stay */ }
        } else if (kind === 'graffiti') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6, 6]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z + 5, 0);
            } catch (e) { /* procedural graffiti kit stays */ }
            this._box(12, 3.4, 0.3, 0xe4e4e7, c.x, 1.9, c.z - 10.5, room); // legal wall
            for (let i = 0; i < 5; i++) {
                this._box(1.6, 1.1, 0.1, [0xec4899, 0x22d3ee, 0xfacc15, 0xa3e635, 0xa855f7][i], c.x - 4 + i * 2, 1.8 + (i % 2) * 0.7, c.z - 10.25, room);
            }
            for (let i = -2; i <= 2; i++) {
                const can = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.45, 8),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b, 0xec4899][i + 2], roughness: 0.4 }));
                can.position.set(c.x - 5 + i * 0.5, 0.23, c.z - 5);
                room.add(can);
            }
            this._box(7, 1, 1.2, 0x27272a, c.x, 0.5, c.z + 3, room); // counter
        } else if (kind === 'shoeshine') {
            for (let i = -1; i <= 1; i++) {
                this._box(1.2, 1.1, 1.2, 0x57534e, c.x + i * 3.2, 0.55, c.z - 5, room); // shine thrones
                this._box(1.4, 0.3, 1.4, 0x292524, c.x + i * 3.2, 1.25, c.z - 5, room); // footrests
            }
            this._box(8, 1, 1.2, 0x44403c, c.x, 0.5, c.z + 3, room); // polish counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 3.2, 0, c.z - 3.5, Math.PI);
            } catch (e) { /* procedural thrones stay */ }
            for (let i = -2; i <= 1; i++) {
                this._box(0.4, 0.3, 0.4, [0x78350f, 0x111827, 0xf8fafc, 0x7f1d1d][i + 2], c.x + i * 1.1, 1.15, c.z + 3, room); // polish tins
            }
        } else if (kind === 'fortune') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 0.85, 2, 0x4c1d95, c.x + i * 4.2, 0.42, c.z - 4, room); // café tables
                const orb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10),
                    new THREE.MeshStandardMaterial({ color: 0xc4b5fd, emissive: 0x7c3aed, emissiveIntensity: 1.2, roughness: 0.2 }));
                orb.position.set(c.x + i * 4.2, 1.15, c.z - 4);
                room.add(orb);
            }
            this._box(9, 2, 0.3, 0x2e1065, c.x, 2, c.z - 11.4, room); // star chart wall
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural café tables stay */ }
        } else if (kind === 'petgroom') {
            for (let i = -1; i <= 1; i++) {
                this._box(2.4, 0.9, 1.4, 0xfbcfe8, c.x + i * 3.6, 0.45, c.z - 5, room); // grooming tables
                const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 0.5, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                tub.position.set(c.x + i * 3.6, 1.15, c.z - 5);
                room.add(tub);
            }
            this._box(7, 1, 1.2, 0x9d174d, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 3.6, 0, c.z - 3.4, Math.PI);
            } catch (e) { /* procedural grooming tables stay */ }
        } else if (kind === 'karting') {
            for (let i = 0; i < 3; i++) {
                const tireStack = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.22, 8, 14),
                    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 }));
                tireStack.rotation.x = Math.PI / 2;
                tireStack.position.set(c.x - 6 + i * 5, 0.25, c.z - 8);
                room.add(tireStack);
            }
            const kart = this._box(2.2, 0.5, 1.2, 0xdc2626, c.x, 0.45, c.z - 3, room); // display kart
            
            const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }));
            helmet.position.set(c.x, 0.95, c.z - 3);
            room.add(helmet);
            this._box(8, 1, 1.2, 0x27272a, c.x, 0.5, c.z + 3, room); // pit counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5.5, Math.PI);
            } catch (e) { /* procedural kart kit stays */ }
        } else if (kind === 'teahouse') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural low tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.55, 1.8, 0x78350f, c.x + i * 4.2, 0.3, c.z - 4, room); // low tables
                const pot = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.5 }));
                pot.position.set(c.x + i * 4.2, 0.75, c.z - 4);
                room.add(pot);
            }
            for (let i = -2; i <= 2; i++) {
                this._box(0.25, 2.6, 0.25, 0x365314, c.x + i * 2.6, 1.3, c.z - 10.6, room); // bamboo screen posts
            }
            this._box(11, 0.2, 0.2, 0x365314, c.x, 2.6, c.z - 10.6, room);
        } else if (kind === 'ramen') {
            this._box(10, 1.1, 1.3, 0x7f1d1d, c.x, 0.55, c.z - 6, room); // noodle counter
            for (let i = -2; i <= 2; i++) {
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.22, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
                bowl.position.set(c.x + i * 2.1, 1.2, c.z - 6);
                room.add(bowl);
                const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.75, 10),
                    new THREE.MeshStandardMaterial({ color: 0x450a0a, roughness: 0.6 }));
                stool.position.set(c.x + i * 2.1, 0.37, c.z - 4.4);
                room.add(stool);
            }
            for (let i = -2; i <= 2; i++) {
                const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfca5a5, emissive: 0xef4444, emissiveIntensity: 1.3 }));
                lantern.position.set(c.x + i * 2.6, 2.9, c.z - 2);
                room.add(lantern);
            }
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -2; i <= 2; i++) placePropAt(R, room, 'armchair', c.x + i * 2.1, 0, c.z - 4.4, Math.PI);
            } catch (e) { /* procedural stools stay */ }
        } else if (kind === 'bonsai') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.4, 0.9, 1.6, 0x78350f, c.x + i * 4.2, 0.45, c.z - 5, room); // display stands
                const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.3, 10),
                    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));
                pot.position.set(c.x + i * 4.2, 1.05, c.z - 5);
                room.add(pot);
                const tree = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9 }));
                tree.position.set(c.x + i * 4.2, 1.55, c.z - 5);
                tree.scale.y = 0.75;
                room.add(tree);
            }
            this._box(8, 2.2, 0.8, 0x14532d, c.x, 1.4, c.z - 10.8, room); // nursery shelves
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'clipped-hedge-straight', c.x + dx, 0, c.z - 10.5, 0);
            } catch (e) { /* procedural stands stay */ }
        } else if (kind === 'archery') {
            for (let i = -1; i <= 1; i++) {
                const target = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.16, 20),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }));
                target.rotation.x = Math.PI / 2;
                target.position.set(c.x + i * 3.4, 1.6, c.z - 10.4);
                room.add(target);
                const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.18, 12),
                    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.8 }));
                bull.rotation.x = Math.PI / 2;
                bull.position.set(c.x + i * 3.4, 1.6, c.z - 10.3);
                room.add(bull);
            }
            this._box(10, 0.3, 0.3, 0x78350f, c.x, 1.05, c.z - 2, room); // shooting line rail
            this._box(7, 1, 1.2, 0x7f1d1d, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 3.4, 0, c.z - 0.8, Math.PI);
            } catch (e) { /* procedural targets stay */ }
        } else if (kind === 'kineticsand') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.4, 0.8, 2.2, 0x854d0e, c.x + i * 4.2, 0.4, c.z - 4, room); // sand tables
                const mound = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0x22c55e, 0x3b82f6][i + 1], roughness: 1 }));
                mound.scale.y = 0.45;
                mound.position.set(c.x + i * 4.2, 0.95, c.z - 4);
                room.add(mound);
            }
            this._box(9, 2, 0.5, 0xa16207, c.x, 1.5, c.z - 10.8, room); // mould shelf wall
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural sand tables stay */ }
        } else if (kind === 'candle') {
            for (let i = -1; i <= 1; i++) {
                const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.1, 12),
                    new THREE.MeshStandardMaterial({ color: [0xf59e0b, 0xec4899, 0x38bdf8][i + 1], roughness: 0.6 }));
                pillar.position.set(c.x + i * 3, 1.5, c.z - 7);
                room.add(pillar);
                const flame = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 2.2 }));
                flame.position.set(c.x + i * 3, 2.2, c.z - 7);
                room.add(flame);
            }
            this._box(8, 1, 1.2, 0x451a03, c.x, 0.5, c.z + 3, room); // pouring counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural pillars stay */ }
        } else if (kind === 'terrarium') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'clipped-hedge-straight', c.x + dx, 0, c.z - 10.5, 0);
            } catch (e) { /* procedural work tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.4, 0.85, 2, 0x14532d, c.x + i * 4.2, 0.42, c.z - 4, room); // work tables
                const dome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
                    new THREE.MeshStandardMaterial({ color: 0xbbf7d0, transparent: true, opacity: 0.35, roughness: 0.15 }));
                dome.position.set(c.x + i * 4.2, 0.85, c.z - 4);
                room.add(dome);
                const plant = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9 }));
                plant.position.set(c.x + i * 4.2, 1.0, c.z - 4);
                room.add(plant);
            }
            this._box(9, 2.2, 0.5, 0x14532d, c.x, 1.5, c.z - 10.8, room); // plant shelves
        } else if (kind === 'glassblow') {
            const furnace = this._box(3, 2.6, 2, 0x7c2d12, c.x - 6, 1.3, c.z - 7, room); // furnace
            
            const glow = this._box(1.4, 1.2, 0.2, 0xf97316, c.x - 6, 1.5, c.z - 5.9, room);
            glow.material = glow.material.clone();
            glow.material.emissive = new THREE.Color(0xea580c);
            glow.material.emissiveIntensity = 2.0;
            for (let i = -1; i <= 1; i++) {
                const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6),
                    new THREE.MeshStandardMaterial({ color: 0x78716c, metalness: 0.7, roughness: 0.4 }));
                pipe.rotation.z = Math.PI / 2;
                pipe.position.set(c.x + i * 3, 1.1, c.z - 4);
                room.add(pipe);
                const vase = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8),
                    new THREE.MeshStandardMaterial({ color: [0x7dd3fc, 0xf9a8d4, 0xa7f3d0][i + 1], roughness: 0.2, transparent: true, opacity: 0.75 }));
                vase.position.set(c.x + i * 3 + 1.4, 1.05, c.z - 4);
                room.add(vase);
            }
            this._box(7, 1, 1.2, 0x431407, c.x, 0.5, c.z + 3, room); // bench counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3, 3]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z - 2.6, Math.PI);
            } catch (e) { /* procedural furnace kit stays */ }
        } else if (kind === 'soap') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural work tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.4, 0.85, 2, 0x9d174d, c.x + i * 4.2, 0.42, c.z - 4, room); // work tables
                for (let b = 0; b < 3; b++) {
                    this._box(0.5, 0.35, 0.5, [0xfbcfe8, 0xbbf7d0, 0xbfdbfe][b], c.x + i * 4.2 - 0.8 + b * 0.8, 1.0, c.z - 4, room); // soap loaves
                }
            }
            for (let i = -2; i <= 2; i++) {
                const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.5, 8),
                    new THREE.MeshStandardMaterial({ color: [0xf59e0b, 0xec4899, 0x22c55e, 0x3b82f6, 0xa855f7][i + 2], roughness: 0.4 }));
                bottle.position.set(c.x + i * 1.3, 1.6, c.z - 10.5);
                room.add(bottle);
            }
        } else if (kind === 'leather') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural workbenches stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.4, 0.85, 2, 0x78350f, c.x + i * 4.2, 0.42, c.z - 4, room); // workbenches
                const hide = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 12),
                    new THREE.MeshStandardMaterial({ color: [0xb45309, 0x7c2d12, 0x44403c][i + 1], roughness: 0.9 }));
                hide.position.set(c.x + i * 4.2, 0.95, c.z - 4);
                room.add(hide);
            }
            for (let i = -2; i <= 2; i++) {
                this._box(0.7, 1.1, 0.5, [0x92400e, 0x451a03, 0x111827, 0x7f1d1d, 0xd6d3d1][i + 2], c.x + i * 1.8, 1.4, c.z - 10.6, room); // bag shelf
            }
        } else if (kind === 'honey') {
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 1.4, 1.2, 0xf59e0b, c.x + i * 3.6, 0.7, c.z - 6, room); // hive boxes
                this._box(2.8, 0.18, 1.4, 0xb45309, c.x + i * 3.6, 1.5, c.z - 6, room); // hive lids
            }
            for (let i = -3; i <= 3; i++) {
                const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.42, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3 }));
                jar.position.set(c.x + i * 1.1, 1.25, c.z - 1.5);
                room.add(jar);
            }
            this._box(8, 1, 1.2, 0x92400e, c.x, 0.5, c.z + 2, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5.5, 5.5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 1.5, 0);
            } catch (e) { /* procedural hive boxes stay */ }
        } else if (kind === 'macaron') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural display counter stays */ }
            this._box(9, 1.3, 1.1, 0xfbcfe8, c.x, 0.65, c.z - 7, room); // glass display counter
            for (let i = -3; i <= 3; i++) {
                const mac = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0xf59e0b, 0x22c55e, 0xec4899, 0x3b82f6, 0xa855f7, 0xf8fafc][i + 3], roughness: 0.6 }));
                mac.position.set(c.x + i * 1.1, 1.45, c.z - 7);
                room.add(mac);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.8, 1.4, 0x831843, c.x + i * 4, 0.4, c.z + 1, room); // café tables
            }
        } else if (kind === 'kite') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'bookshelf', c.x + dx, 0, c.z - 10.5, 0);
            } catch (e) { /* procedural kites stay */ }
            for (let i = -1; i <= 1; i++) {
                const kite = this._box(1.4, 1.8, 0.08, [0xef4444, 0x22d3ee, 0xfacc15][i + 1], c.x + i * 4, 2, c.z - 10.8, room); // wall kites
                kite.rotation.z = Math.PI / 4;
            }
            for (let i = -2; i <= 2; i++) {
                const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 10),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
                spool.rotation.z = Math.PI / 2;
                spool.position.set(c.x + i * 1.4, 1.1, c.z - 5);
                room.add(spool);
            }
            this._box(8, 1, 1.2, 0x075985, c.x, 0.5, c.z + 3, room); // counter
        } else if (kind === 'axe') {
            for (let i = -1; i <= 1; i++) {
                const log = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 14),
                    new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 }));
                log.rotation.x = Math.PI / 2;
                log.position.set(c.x + i * 3.6, 1.6, c.z - 10.4);
                room.add(log);
                this._box(2.2, 0.15, 1.2, 0x78350f, c.x + i * 3.6, 0.5, c.z - 3, room); // throwing pads
            }
            this._box(8, 1, 1.2, 0x451a03, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural pads stay */ }
        } else if (kind === 'hotpot') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 0.85, 2.2, 0x7f1d1d, c.x + i * 4.2, 0.42, c.z - 4, room); // buffet tables
                const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.3, 14),
                    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, metalness: 0.6, roughness: 0.35 }));
                pot.position.set(c.x + i * 4.2, 1.0, c.z - 4);
                room.add(pot);
            }
            this._box(10, 2, 0.5, 0x881337, c.x, 1.6, c.z - 10.8, room); // ingredient shelf wall
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural buffet tables stay */ }
        } else if (kind === 'volleyball') {
            const sand = this._box(11, 0.3, 6, 0xe3c184, c.x, 0.45, c.z - 4, room); // sand court
            sand.material = sand.material.clone();
            sand.material.roughness = 1;
            this._box(0.15, 2.6, 0.15, 0x57534e, c.x - 3.2, 1.3, c.z - 4, room); // net posts
            this._box(0.15, 2.6, 0.15, 0x57534e, c.x + 3.2, 1.3, c.z - 4, room);
            const net = this._box(6.4, 0.7, 0.06, 0xf8fafc, c.x, 2.0, c.z - 4, room); // net band
            net.material = net.material.clone();
            net.material.transparent = true; net.material.opacity = 0.6;
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 }));
            ball.position.set(c.x, 0.85, c.z - 4);
            room.add(ball);
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-7.5, 7.5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 4, Math.PI / 2);
            } catch (e) { /* procedural court stays */ }
        } else if (kind === 'bakery') {
            this._box(9, 1.3, 1.1, 0xf5f0e1, c.x, 0.65, c.z - 7, room); // display counter
            for (let i = -3; i <= 3; i++) {
                this._box(0.7, 0.4, 0.7, [0xd97706, 0xb45309, 0xef4444, 0xf59e0b, 0x92400e, 0xfacc15, 0xf8fafc][i + 3],
                    c.x + i * 1.15, 1.5, c.z - 7, room); // pastry trays
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.8, 1.4, 0x78350f, c.x + i * 4, 0.4, c.z + 1, room); // café tables
            }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural display counter stays */ }
        } else if (kind === 'floorball') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-7.5, 7.5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 4, Math.PI / 2);
            } catch (e) { /* procedural floorball kit stays */ }
            const court = this._box(13, 0.22, 7, 0x312e81, c.x, 0.4, c.z - 4, room); // court surface
            court.material = court.material.clone();
            court.material.roughness = 0.4;
            for (const gx of [-5.4, 5.4]) {
                this._box(0.3, 1.2, 2, 0xdc2626, c.x + gx, 0.6, c.z - 4, room); // goals
            }
            for (let i = -1; i <= 1; i++) {
                const stick = this._box(0.08, 1.4, 0.08, 0xf8fafc, c.x + i * 2.4, 0.9, c.z - 2, room); // spare sticks
                stick.rotation.z = 0.3;
            }
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8),
                new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }));
            ball.position.set(c.x, 0.6, c.z - 4);
            room.add(ball);
        } else if (kind === 'donuts') {
            this._box(9, 1.3, 1.1, 0xfbcfe8, c.x, 0.65, c.z - 7, room); // display case
            for (let i = -3; i <= 3; i++) {
                const d = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.13, 8, 16),
                    new THREE.MeshStandardMaterial({ color: [0xec4899, 0xf59e0b, 0x3b82f6, 0x22c55e, 0xa855f7, 0xef4444, 0xf8fafc][i + 3], roughness: 0.5 }));
                d.rotation.x = Math.PI / 2;
                d.position.set(c.x + i * 1.15, 1.45, c.z - 7);
                room.add(d);
            }
            this._box(7, 1, 1.2, 0x881337, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural display case stays */ }
        } else if (kind === 'futsal') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-7.5, 7.5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 4, Math.PI / 2);
            } catch (e) { /* procedural futsal kit stays */ }
            const court = this._box(13, 0.22, 7, 0x166534, c.x, 0.4, c.z - 4, room); // court surface
            court.material = court.material.clone();
            court.material.roughness = 0.5;
            for (const gx of [-5.6, 5.6]) {
                this._box(0.3, 1.3, 2.4, 0xdc2626, c.x + gx, 0.65, c.z - 4, room); // goals
            }
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
            ball.position.set(c.x, 0.75, c.z - 4);
            room.add(ball);
            this._box(8, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 3, room); // counter
        } else if (kind === 'mochi') {
            this._box(9, 1.3, 1.1, 0xfbcfe8, c.x, 0.65, c.z - 7, room); // display case
            for (let i = -3; i <= 3; i++) {
                const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8),
                    new THREE.MeshStandardMaterial({ color: [0xec4899, 0xf59e0b, 0x22c55e, 0x3b82f6, 0xa855f7, 0xf8fafc, 0xef4444][i + 3], roughness: 0.7 }));
                m.position.set(c.x + i * 1.1, 1.5, c.z - 7);
                room.add(m);
            }
            this._box(7, 1, 1.2, 0x881337, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural display case stays */ }
        } else if (kind === 'minigolf') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-7.5, 7.5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 4, Math.PI / 2);
            } catch (e) { /* procedural minigolf kit stays */ }
            const green = this._box(12, 0.25, 6, 0x16a34a, c.x, 0.45, c.z - 4, room); // putting green
            green.material = green.material.clone();
            green.material.emissive = new THREE.Color(0x14532d);
            green.material.emissiveIntensity = 0.7;
            for (let i = -1; i <= 1; i++) {
                const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 12),
                    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 }));
                hole.position.set(c.x + i * 3.6, 0.62, c.z - 4);
                room.add(hole);
                const flag = this._box(0.08, 1.1, 0.08, 0xf8fafc, c.x + i * 3.6 + 0.35, 1.1, c.z - 4, room);
                
            }
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }));
            ball.position.set(c.x, 0.72, c.z - 2);
            room.add(ball);
        } else if (kind === 'cheese') {
            this._box(9, 1.3, 1.1, 0xfef3c7, c.x, 0.65, c.z - 7, room); // display counter
            for (let i = -2; i <= 2; i++) {
                const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14),
                    new THREE.MeshStandardMaterial({ color: [0xfacc15, 0xf59e0b, 0xf8fafc, 0xef4444, 0x84cc16][i + 2], roughness: 0.6 }));
                wheel.position.set(c.x + i * 1.7, 1.45, c.z - 7);
                room.add(wheel);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.6, 0x78350f, c.x + i * 4, 0.42, c.z + 1, room); // tasting tables
            }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural display counter stays */ }
        } else if (kind === 'chocolate') {
            const vat = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.2, 16),
                new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.5 }));
            vat.position.set(c.x - 4, 0.6, c.z - 6);
            room.add(vat);
            const chocTop = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.15, 16),
                new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.25 }));
            chocTop.position.set(c.x - 4, 1.25, c.z - 6);
            room.add(chocTop);
            for (let i = -1; i <= 1; i++) {
                this._box(3, 1.1, 1.2, 0x92400e, c.x + i * 3.6 + 2, 0.55, c.z - 6, room); // moulding benches
            }
            this._box(8, 1, 1.2, 0x451a03, c.x, 0.5, c.z + 3, room); // shop counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural moulding benches stay */ }
        } else if (kind === 'icebath') {
            for (let i = -1; i <= 1; i++) {
                const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.85, 0.85, 14),
                    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.3 }));
                tub.position.set(c.x + i * 3.4, 0.42, c.z - 5);
                room.add(tub);
                const water = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 14),
                    new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8, roughness: 0.15 }));
                water.position.set(c.x + i * 3.4, 0.82, c.z - 5);
                room.add(water);
            }
            this._box(7, 1, 1.2, 0x075985, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-4, 4]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 1.5, Math.PI);
            } catch (e) { /* procedural tubs stay */ }
        } else if (kind === 'flea') {
            for (let i = -2; i <= 2; i++) {
                this._box(2.4, 0.9, 1.4, 0x92400e, c.x + i * 2.8, 0.45, c.z - 6, room); // market stalls
                const clutter = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b, 0xa855f7][i + 2], roughness: 0.8 }));
                clutter.position.set(c.x + i * 2.8, 1.1, c.z - 6);
                room.add(clutter);
            }
            this._box(10, 2, 0.3, 0xb45309, c.x, 1.8, c.z - 11.4, room); // banner wall
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.8, 2.8]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 5.1, 0);
            } catch (e) { /* procedural stalls stay */ }
        } else if (kind === 'prata') {
            this._box(9, 1.05, 1.3, 0x9a3412, c.x, 0.52, c.z - 6, room); // griddle counter
            const griddle = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.15, 18),
                new THREE.MeshStandardMaterial({ color: 0x44403c, metalness: 0.5, roughness: 0.4 }));
            griddle.position.set(c.x - 3, 1.1, c.z - 6);
            room.add(griddle);
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.6, 0x7c2d12, c.x + i * 4, 0.42, c.z + 1, room); // tables
            }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 5.1, 0);
            } catch (e) { /* procedural griddle counter stays */ }
        } else if (kind === 'durian') {
            for (let i = -1; i <= 1; i++) {
                const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.9 }));
                fruit.scale.y = 0.8;
                fruit.position.set(c.x + i * 3, 0.85, c.z - 6);
                room.add(fruit);
                this._box(1.6, 0.8, 1.2, 0x4d7c0f, c.x + i * 3, 0.4, c.z - 6, room); // crates
            }
            this._box(8, 1, 1.2, 0x365314, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6, 6]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 4.5, 0);
            } catch (e) { /* procedural crates stay */ }
        } else if (kind === 'gramophone') {
            const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.18, 0.9, 14, 1, true),
                new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide }));
            horn.rotation.x = Math.PI / 2.4;
            horn.position.set(c.x, 2.1, c.z - 8);
            room.add(horn);
            this._box(2.4, 1.1, 2, 0x78350f, c.x, 0.55, c.z - 8, room); // cabinet base
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.8, 1.4, 0x44403c, c.x + i * 4, 0.4, c.z + 1, room); // café tables
            }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-4, 4]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 2.2, Math.PI);
            } catch (e) { /* procedural café tables stay */ }
        } else if (kind === 'rooftopCinema') {
            const screen = this._box(11, 4.4, 0.3, 0xe0f2fe, c.x, 2.4, c.z - 11.4, room); // outdoor screen
            screen.material = screen.material.clone();
            screen.material.emissive = new THREE.Color(0x7dd3fc);
            screen.material.emissiveIntensity = 1.2;
            for (let i = -2; i <= 2; i++) {
                for (let r2 = 0; r2 < 2; r2++) {
                    this._box(1.3, 0.5, 0.8, 0x312e81, c.x + i * 2.2, 0.3, c.z - 3 + r2 * 2.4, room); // deck seats
                }
            }
            this._box(7, 1, 1.2, 0x1e1b4b, c.x, 0.5, c.z + 3, room); // concession counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -2; i <= 2; i++) placePropAt(R, room, 'armchair', c.x + i * 2.2, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural deck seats stay */ }
        } else if (kind === 'pettingzoo') {
            for (let i = -1; i <= 1; i++) {
                for (let b = 0; b < 4; b++) {
                    this._box(0.14, 1.1, 0.14, 0x78350f, c.x + i * 4.4 - 1.3 + b * 0.85, 0.55, c.z - 5 - (b % 2) * 2, room); // pen slats
                }
                const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.5, 10),
                    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 1 }));
                hay.position.set(c.x + i * 4.4, 0.25, c.z - 5);
                room.add(hay);
                const goat = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8),
                    new THREE.MeshStandardMaterial({ color: [0xf8fafc, 0xd6d3d1, 0x92400e][i + 1], roughness: 0.9 }));
                goat.scale.set(1.2, 0.85, 0.9);
                goat.position.set(c.x + i * 4.4, 0.75, c.z - 5.4);
                room.add(goat);
            }
            this._box(8, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 3, room); // feed counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z + 5, 0);
            } catch (e) { /* procedural pens stay */ }
        } else if (kind === 'bubblefootball') {
            const court = this._box(12, 0.22, 7, 0x075985, c.x, 0.4, c.z - 4, room); // pitch surface
            court.material = court.material.clone();
            court.material.roughness = 0.5;
            for (const gx of [-5.2, 5.2]) {
                this._box(0.3, 1.2, 2.2, 0x38bdf8, c.x + gx, 0.6, c.z - 4, room); // goals
            }
            for (let i = -1; i <= 1; i++) {
                const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0x22d3ee, 0xfacc15][i + 1], transparent: true, opacity: 0.55, roughness: 0.2 }));
                bubble.position.set(c.x + i * 3, 1.15, c.z - 3);
                room.add(bubble);
            }
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6, 6]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural pitch stays */ }
        } else if (kind === 'waffle') {
            this._box(9, 1.3, 1.1, 0xfde68a, c.x, 0.65, c.z - 7, room); // display case
            for (let i = -3; i <= 3; i++) {
                const w = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.14, 12),
                    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 }));
                w.position.set(c.x + i * 1.15, 1.45, c.z - 7);
                room.add(w);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.8, 1.4, 0x92400e, c.x + i * 4, 0.4, c.z + 1, room); // tables
            }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural display case stays */ }
        } else if (kind === 'bungee') {
            const tower = this._box(1.2, 7, 1.2, 0x991b1b, c.x - 5, 3.5, c.z - 7, room); // jump tower
            
            this._box(3.4, 0.3, 3.4, 0x7f1d1d, c.x - 5, 7.1, c.z - 7, room); // platform
            const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6),
                new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 }));
            cord.position.set(c.x - 5, 5.2, c.z - 7);
            room.add(cord);
            const mat = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.5, 16),
                new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.9 }));
            mat.position.set(c.x - 5, 0.25, c.z - 7);
            room.add(mat); // landing cushion
            this._box(7, 1, 1.2, 0x450a0a, c.x + 2, 0.5, c.z + 2, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [4, 7]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural tower stays */ }
        } else if (kind === 'churros') {
            this._box(8, 1.2, 1.1, 0xfde68a, c.x, 0.6, c.z - 7, room); // fryer counter
            for (let i = -2; i <= 2; i++) {
                const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.85, 8),
                    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 }));
                ch.rotation.z = 0.5;
                ch.position.set(c.x + i * 0.9, 1.5, c.z - 7);
                room.add(ch);
            }
            this._box(7, 1, 1.2, 0x92400e, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural fryer counter stays */ }
        } else if (kind === 'lasertag') {
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 1.6, 1, 0x27272a, c.x + i * 3.6, 0.8, c.z - 6, room); // cover blocks
                const sensor = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.6 }));
                sensor.position.set(c.x + i * 3.6, 1.85, c.z - 6);
                room.add(sensor);
            }
            this._box(12, 0.2, 0.2, 0xef4444, c.x, 2.9, c.z - 11.4, room); // neon strip
            this._box(7, 1, 1.2, 0x18181b, c.x, 0.5, c.z + 3, room); // gear counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural cover blocks stay */ }
        } else if (kind === 'pancakes') {
            this._box(9, 1.3, 1.1, 0xfde68a, c.x, 0.65, c.z - 7, room); // display case
            for (let i = -3; i <= 3; i++) {
                const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12),
                    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 }));
                stack.position.set(c.x + i * 1.15, 1.45, c.z - 7);
                room.add(stack);
            }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural display case stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.8, 1.4, 0x92400e, c.x + i * 4, 0.4, c.z + 1, room); // tables
            }
        } else if (kind === 'floattank') {
            for (let i = -1; i <= 1; i++) {
                const tank = this._box(2.6, 1.1, 1.6, 0xe0f2fe, c.x + i * 3.8, 0.55, c.z - 5, room); // float pods
                tank.material = tank.material.clone();
                tank.material.transparent = true; tank.material.opacity = 0.85;
                const lid = this._box(2.6, 0.18, 1.6, 0x38bdf8, c.x + i * 3.8, 1.2, c.z - 5, room);
                
            }
            this._box(7, 1, 1.2, 0x075985, c.x, 0.5, c.z + 3, room); // reception
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-4, 4]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural pods stay */ }
        } else if (kind === 'herbal') {
            for (let i = -2; i <= 2; i++) {
                this._box(1.5, 2.4, 0.6, 0x14532d, c.x + i * 2.4, 1.2, c.z - 9.5, room); // herb cabinets
                for (let b = 0; b < 3; b++) {
                    this._box(0.4, 0.5, 0.3, [0xef4444, 0xf59e0b, 0x22c55e][b], c.x + i * 2.4 - 0.4 + b * 0.4, 1.5, c.z - 9.1, room);
                }
            }
            this._box(8, 1, 1.2, 0x365314, c.x, 0.5, c.z + 2, room); // dispensary counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'bookshelf', c.x + dx, 0, c.z - 9.5, 0);
            } catch (e) { /* procedural cabinets stay */ }
        } else if (kind === 'bubblepop') {
            for (let i = -1; i <= 1; i++) {
                const sheet = this._box(3.2, 0.9, 2, 0x7dd3fc, c.x + i * 3.8, 0.45, c.z - 4, room); // bubble sheets
                sheet.material = sheet.material.clone();
                sheet.material.transparent = true; sheet.material.opacity = 0.8;
                for (let b = 0; b < 3; b++) {
                    const bub = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6),
                        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.3 }));
                    bub.position.set(c.x + i * 3.8 - 0.8 + b * 0.8, 0.98, c.z - 4);
                    room.add(bub);
                }
            }
            this._box(7, 1, 1.2, 0x075985, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 3.8, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural sheets stay */ }
        } else if (kind === 'journal') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 0.85, 2, 0x4c1d95, c.x + i * 4.2, 0.42, c.z - 4, room); // writing desks
                const lampGlow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 1.5 }));
                lampGlow.position.set(c.x + i * 4.2, 1.25, c.z - 4.6);
                room.add(lampGlow);
            }
            this._box(10, 2.2, 0.5, 0x5b21b6, c.x, 1.5, c.z - 10.8, room); // stationery shelves
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural desks stay */ }
        } else if (kind === 'snowcity') {
            const slope = this._box(11, 0.4, 6, 0xf0f9ff, c.x, 0.6, c.z - 5, room); // snow slope
            slope.rotation.z = 0.18;
            slope.material = slope.material.clone();
            slope.material.roughness = 0.25;
            for (let i = -1; i <= 1; i++) {
                this._box(0.2, 2.6, 0.2, 0x64748b, c.x + i * 4 + 5, 1.3, c.z - 8, room); // lift posts
            }
            const snowman = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }));
            snowman.position.set(c.x - 6, 0.7, c.z - 3);
            room.add(snowman);
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-7.5, 7.5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 4, Math.PI / 2);
            } catch (e) { /* procedural slope stays */ }
        } else if (kind === 'icekacang') {
            this._box(8, 1.2, 1.1, 0x075985, c.x, 0.6, c.z - 7, room); // shaving counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural shaving counter stays */ }
            for (let i = -2; i <= 2; i++) {
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.2, 0.25, 12),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0x22c55e, 0x3b82f6, 0xec4899, 0xf59e0b][i + 2], roughness: 0.4 }));
                bowl.position.set(c.x + i * 1.5, 1.35, c.z - 7);
                room.add(bowl);
            }
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 3, room); // counter
        } else if (kind === 'ceramic') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 0.85, 2, 0x831843, c.x + i * 4.2, 0.42, c.z - 4, room); // painting tables
                const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.35, 12),
                    new THREE.MeshStandardMaterial({ color: [0xec4899, 0x38bdf8, 0xfacc15][i + 1], roughness: 0.5 }));
                mug.position.set(c.x + i * 4.2, 1.05, c.z - 4);
                room.add(mug);
            }
            for (let i = -2; i <= 2; i++) {
                this._box(0.35, 0.7, 0.35, [0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b, 0xa855f7][i + 2], c.x + i * 1.6, 1.6, c.z - 10.6, room); // paint pots shelf
            }
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural painting tables stay */ }
        } else if (kind === 'sushiClass') {
            this._box(10, 1.05, 1.3, 0xe7e5e4, c.x, 0.52, c.z - 6, room); // prep counter
            for (let i = -2; i <= 2; i++) {
                const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 10),
                    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 }));
                roll.position.set(c.x + i * 1.8, 1.2, c.z - 6);
                room.add(roll);
                const nigiri = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0xf97316, 0xec4899, 0xf8fafc, 0x22c55e][i + 2], roughness: 0.6 }));
                nigiri.scale.y = 0.6;
                nigiri.position.set(c.x + i * 1.8 + 0.5, 1.2, c.z - 6);
                room.add(nigiri);
            }
            this._box(7, 1, 1.2, 0x450a0a, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -2; i <= 2; i++) placePropAt(R, room, 'armchair', c.x + i * 1.8, 0, c.z - 4.2, Math.PI);
            } catch (e) { /* procedural prep counter stays */ }
        } else if (kind === 'aroma') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6, 6]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural beds stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.8, 1.6, 0xede9fe, c.x + i * 3.8, 0.4, c.z - 5, room); // massage beds
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0xfbcfe8, emissive: 0xec4899, emissiveIntensity: 1.2 }));
                lamp.position.set(c.x + i * 3.8, 1.15, c.z - 5);
                room.add(lamp);
            }
            for (let i = -2; i <= 2; i++) {
                const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.5, 8),
                    new THREE.MeshStandardMaterial({ color: [0xa78bfa, 0xf9a8d4, 0x93c5fd, 0x86efac, 0xfde68a][i + 2], roughness: 0.3 }));
                bottle.position.set(c.x + i * 1.4, 1.7, c.z - 10.6);
                room.add(bottle);
            }
        } else if (kind === 'takoyaki') {
            this._box(8, 1.2, 1.1, 0x9a3412, c.x, 0.6, c.z - 7, room); // griddle counter
            const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.18, 18),
                new THREE.MeshStandardMaterial({ color: 0x44403c, metalness: 0.5, roughness: 0.4 }));
            plate.position.set(c.x - 2, 1.3, c.z - 7);
            room.add(plate);
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.8, 1.4, 0x7c2d12, c.x + i * 4, 0.4, c.z + 1, room); // tables
            }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural griddle counter stays */ }
        } else if (kind === 'skatepark') {
            const ramp = this._box(7, 0.3, 4, 0x475569, c.x - 2, 0.9, c.z - 6, room); // quarter ramp
            ramp.rotation.z = 0.5;
            const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.5, 16),
                new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }));
            bowl.position.set(c.x + 4, 0.25, c.z - 5);
            room.add(bowl);
            const board = this._box(0.9, 0.08, 0.35, 0xdc2626, c.x, 0.65, c.z - 2, room); // parked board
            
            this._box(7, 1, 1.2, 0x1e293b, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6, 6]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural ramp stays */ }
        } else if (kind === 'tauhuay') {
            this._box(8, 1.2, 1.1, 0xf5f5f4, c.x, 0.6, c.z - 7, room); // steamer counter
            for (let i = -2; i <= 2; i++) {
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.2, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 1.4, 1.3, c.z - 7);
                room.add(bowl);
            }
            const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.9, 14),
                new THREE.MeshStandardMaterial({ color: 0xd6d3d1, metalness: 0.5, roughness: 0.4 }));
            pot.position.set(c.x + 5, 0.45, c.z - 6);
            room.add(pot);
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.4]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural steamer counter stays */ }
        } else if (kind === 'catcafe') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 0.85, 2, 0x831843, c.x + i * 4.2, 0.42, c.z - 4, room); // café tables
                const cat = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8),
                    new THREE.MeshStandardMaterial({ color: [0xf97316, 0x111827, 0xf8fafc][i + 1], roughness: 0.9 }));
                cat.scale.set(1.15, 0.8, 0.9);
                cat.position.set(c.x + i * 4.2 + 0.8, 0.95, c.z - 4);
                room.add(cat);
                const earL = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 6),
                    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 }));
                earL.position.set(c.x + i * 4.2 + 0.68, 1.2, c.z - 3.8);
                room.add(earL);
            }
            this._box(8, 1, 1.2, 0x500724, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural café tables stay */ }
        } else if (kind === 'smoothie') {
            this._box(8, 1.2, 1.1, 0x16a34a, c.x, 0.6, c.z - 7, room); // blender counter
            for (let i = -2; i <= 2; i++) {
                const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.42, 10),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0xf59e0b, 0x22c55e, 0xa855f7, 0xec4899][i + 2], roughness: 0.3 }));
                glass.position.set(c.x + i * 1.3, 1.45, c.z - 7);
                room.add(glass);
            }
            this._box(7, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural blender counter stays */ }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural blender counter stays */ }
        } else if (kind === 'toyshop') {
            for (let i = -2; i <= 2; i++) {
                this._box(1.6, 2.1, 0.6, 0x7f1d1d, c.x + i * 2.4, 1.05, c.z - 9.5, room); // toy shelves
                const toy = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b, 0xec4899][i + 2], roughness: 0.5 }));
                toy.position.set(c.x + i * 2.4, 1.7, c.z - 9.1);
                room.add(toy);
            }
            this._box(7, 1, 1.2, 0x450a0a, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-9.5, 9.5]) placePropAt(R, room, 'bookshelf', c.x + dx, 0, c.z - 9.5, 0);
            } catch (e) { /* procedural toy shelves stay */ }
        } else if (kind === 'pastaclass') {
            this._box(10, 1.05, 1.3, 0xe7e5e4, c.x, 0.52, c.z - 6, room); // prep counter
            for (let i = -2; i <= 2; i++) {
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.22, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 1.8, 1.15, c.z - 6);
                room.add(bowl);
                const dough = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.9 }));
                dough.scale.y = 0.55;
                dough.position.set(c.x + i * 1.8, 1.32, c.z - 6);
                room.add(dough);
            }
            this._box(7, 1, 1.2, 0x422006, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -2; i <= 2; i++) placePropAt(R, room, 'armchair', c.x + i * 1.8, 0, c.z - 4.2, Math.PI);
            } catch (e) { /* procedural prep counter stays */ }
        } else if (kind === 'fishspa') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 3.8, 0, c.z - 3.2, Math.PI);
            } catch (e) { /* procedural fishspa kit stays */ }
            for (let i = -1; i <= 1; i++) {
                const tank = this._box(3, 0.8, 1.6, 0x0369a1, c.x + i * 3.8, 0.4, c.z - 5, room); // foot tanks
                tank.material = tank.material.clone();
                tank.material.transparent = true; tank.material.opacity = 0.85;
                const water = this._box(2.8, 0.15, 1.4, 0x38bdf8, c.x + i * 3.8, 0.85, c.z - 5, room);
                water.material = water.material.clone();
                water.material.transparent = true; water.material.opacity = 0.7;
            }
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 3, room); // counter
        } else if (kind === 'birdsong') {
            for (let i = -2; i <= 2; i++) {
                this._box(0.18, 2.6, 0.18, 0x78350f, c.x + i * 2.6, 1.3, c.z - 9.5, room); // perch posts
                const cage = this._box(0.9, 1.1, 0.9, 0xd6d3d1, c.x + i * 2.6, 2.2, c.z - 9.5, room); // bird cages
                cage.material = cage.material.clone();
                cage.material.transparent = true; cage.material.opacity = 0.55;
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.8, 1.4, 0x14532d, c.x + i * 4, 0.4, c.z + 1, room); // café tables
            }
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.2, Math.PI);
            } catch (e) { /* procedural café tables stay */ }
        } else if (kind === 'planetarium') {
            const dome = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
                new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.9, side: THREE.DoubleSide }));
            dome.position.set(c.x, 0.4, c.z - 4);
            room.add(dome);
            const proj = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.8 }));
            proj.position.set(c.x, 1.4, c.z - 4);
            room.add(proj);
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.7, 1.4, 0x312e81, c.x + i * 3.6, 0.35, c.z - 1, room); // recliner benches
            }
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 3.6, 0, c.z + 0.8, Math.PI);
            } catch (e) { /* procedural recliners stay */ }
        } else if (kind === 'calligraphy') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 0.85, 2, 0x4c1d95, c.x + i * 4.2, 0.42, c.z - 4, room); // writing desks
                const scroll = this._box(1.4, 0.06, 0.9, 0xf8fafc, c.x + i * 4.2, 0.9, c.z - 4, room); // scrolls
                scroll.rotation.y = 0.3;
            }
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural writing desks stay */ }
            for (let i = -2; i <= 2; i++) {
                const brush = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6),
                    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 }));
                brush.rotation.z = 0.9;
                brush.position.set(c.x + i * 1.4, 1.6, c.z - 10.6);
                room.add(brush);
            }
        } else if (kind === 'muraltour') {
            for (let i = -2; i <= 2; i++) {
                const panel = this._box(2.2, 2.6, 0.25, [0xef4444, 0x22d3ee, 0xfacc15, 0xa3e635, 0xec4899][i + 2], c.x + i * 2.6, 1.5, c.z - 10.8, room); // mural panels
                panel.rotation.z = (i % 2 ? 0.06 : -0.06);
            }
            this._box(8, 1, 1.2, 0x500724, c.x, 0.5, c.z + 3, room); // tour desk
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6, 6]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z + 5, 0);
            } catch (e) { /* procedural desk stays */ }
            const spray = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 8),
                new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 }));
            spray.position.set(c.x - 3, 1.25, c.z + 3);
            room.add(spray);
        } else if (kind === 'sourdough') {
            this._box(10, 1.05, 1.3, 0xe7e5e4, c.x, 0.52, c.z - 6, room); // bench counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 5.1, 0);
            } catch (e) { /* procedural bench counter stays */ }
            for (let i = -2; i <= 2; i++) {
                const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10),
                    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 }));
                loaf.scale.y = 0.62;
                loaf.position.set(c.x + i * 1.9, 1.25, c.z - 6);
                room.add(loaf);
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 1.9 + 0.7, 1.15, c.z - 6);
                room.add(bowl);
            }
            const oven = this._box(3, 2.4, 1.8, 0x57534e, c.x + 7, 1.2, c.z - 8, room); // deck oven
            
        } else if (kind === 'floatbreakfast') {
            const pool = this._box(11, 0.35, 6, 0x38bdf8, c.x, 0.5, c.z - 4, room); // pool surface
            pool.material = pool.material.clone();
            pool.material.transparent = true; pool.material.opacity = 0.8;
            for (let i = -1; i <= 1; i++) {
                const tray = this._box(2.2, 0.12, 1.2, 0xf8fafc, c.x + i * 3.4, 0.75, c.z - 4, room); // floating trays
                
                const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.3, 10),
                    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }));
                cup.position.set(c.x + i * 3.4, 0.95, c.z - 4);
                room.add(cup);
            }
            this._box(8, 1, 1.2, 0x075985, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6.5, 6.5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 1, Math.PI);
            } catch (e) { /* procedural pool stays */ }
        } else if (kind === 'rotibakar') {
            this._box(9, 1.1, 1.2, 0x9a3412, c.x, 0.55, c.z - 7, room); // grill counter
            const grill = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.14, 16),
                new THREE.MeshStandardMaterial({ color: 0x44403c, metalness: 0.5, roughness: 0.4 }));
            grill.position.set(c.x - 2, 1.2, c.z - 7);
            room.add(grill);
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.8, 1.4, 0x7c2d12, c.x + i * 4, 0.4, c.z + 1, room); // tables
            }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 5.1, 0);
            } catch (e) { /* procedural grill counter stays */ }
        } else if (kind === 'weaving') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 0.9, 1.8, 0x5b21b6, c.x + i * 4.2, 0.45, c.z - 4, room); // loom benches
                const cloth = this._box(2.2, 0.12, 1.2, [0xa78bfa, 0xf9a8d4, 0x93c5fd][i + 1], c.x + i * 4.2, 0.95, c.z - 4, room); // woven cloth
                cloth.rotation.x = -0.5;
            }
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4.2, 0, c.z - 2.2, Math.PI);
            } catch (e) { /* procedural loom benches stay */ }
            for (let i = -2; i <= 2; i++) {
                const yarn = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0xf59e0b, 0x22c55e, 0x3b82f6, 0xec4899][i + 2], roughness: 0.9 }));
                yarn.position.set(c.x + i * 1.6, 1.5, c.z - 10.8);
                room.add(yarn);
            }
        } else if (kind === 'kakigori') {
            this._box(8, 1.2, 1.1, 0xe0f2fe, c.x, 0.6, c.z - 7, room); // shaving counter
            for (let i = -2; i <= 2; i++) {
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.25, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
                bowl.position.set(c.x + i * 1.7, 1.35, c.z - 7);
                room.add(bowl);
                const ice = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10),
                    new THREE.MeshStandardMaterial({ color: [0xef4444, 0x22c55e, 0x3b82f6, 0xec4899, 0xf59e0b][i + 2], roughness: 0.7 }));
                ice.scale.y = 0.75;
                ice.position.set(c.x + i * 1.7, 1.6, c.z - 7);
                room.add(ice);
            }
            this._box(7, 1, 1.2, 0x075985, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural shaving counter stays */ }
        } else if (kind === 'duckpin') {
            for (let l = 0; l < 2; l++) {
                const lane = this._box(2, 0.18, 9, 0x2563eb, c.x - 2.4 + l * 4.8, 0.4, c.z - 5, room); // short lanes
                lane.material = lane.material.clone();
                lane.material.roughness = 0.3;
                for (let i = -1; i <= 1; i++) {
                    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.42, 8),
                        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
                    pin.position.set(c.x - 2.4 + l * 4.8 + i * 0.45, 0.7, c.z - 9);
                    room.add(pin);
                }
            }
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }));
            ball.position.set(c.x, 0.75, c.z - 1.5);
            room.add(ball);
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.4, 2.4]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 1, Math.PI);
            } catch (e) { /* procedural lanes stay */ }
        } else if (kind === 'reflexology') {
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.85, 1.6, 0x14532d, c.x + i * 3.8, 0.42, c.z - 4, room); // recliners
                const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.4, 0.35, 12),
                    new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8, roughness: 0.3 }));
                basin.position.set(c.x + i * 3.8, 0.95, c.z - 2.8);
                room.add(basin);
            }
            this._box(7, 1, 1.2, 0x052e16, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 3.8, 0, c.z - 1.6, Math.PI);
            } catch (e) { /* procedural recliners stay */ }
        } else if (kind === 'herbals') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 0.8, 1.8, 0x365314, c.x + i * 4, 0.4, c.z - 4, room); // planter benches
                for (let p2 = 0; p2 < 3; p2++) {
                    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.35, 10),
                        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));
                    pot.position.set(c.x + i * 4 - 0.8 + p2 * 0.8, 0.95, c.z - 4);
                    room.add(pot);
                    const herb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6),
                        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.9 }));
                    herb.scale.y = 0.75;
                    herb.position.set(c.x + i * 4 - 0.8 + p2 * 0.8, 1.25, c.z - 4);
                    room.add(herb);
                }
            }
            this._box(8, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6.5, 6.5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 2, 0);
            } catch (e) { /* procedural planter benches stay */ }
        } else if (kind === 'kintsugi') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3, 3]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z - 4.2, Math.PI);
            } catch (e) { /* procedural repair bench stays */ }
            this._box(9, 1.05, 1.3, 0x78350f, c.x, 0.52, c.z - 6, room); // repair bench
            for (let i = -2; i <= 2; i++) {
                const shard = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
                shard.scale.set(1, 0.6, 1);
                shard.position.set(c.x + i * 1.7, 1.2, c.z - 6);
                room.add(shard);
                const gold = this._box(0.5, 0.06, 0.12, 0xd4af37, c.x + i * 1.7, 1.38, c.z - 6, room); // gold seams
                gold.material = gold.material.clone();
                gold.material.emissive = new THREE.Color(0xb45309);
                gold.material.emissiveIntensity = 0.8;
            }
            this._box(7, 1, 1.2, 0x451a03, c.x, 0.5, c.z + 3, room); // counter
        } else if (kind === 'apambalik') {
            const griddle = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.2, 18),
                new THREE.MeshStandardMaterial({ color: 0x44403c, metalness: 0.5, roughness: 0.4 }));
            griddle.position.set(c.x - 3, 1.1, c.z - 6);
            room.add(griddle);
            this._box(8, 1.1, 1.2, 0x92400e, c.x, 0.55, c.z - 6, room); // stall counter
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.8, 1.4, 0x78350f, c.x + i * 4, 0.4, c.z + 1, room); // tables
            }
            const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.5, 12),
                new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }));
            stack.position.set(c.x + 2, 1.35, c.z - 6);
            room.add(stack);
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 5.1, 0);
            } catch (e) { /* procedural stall counter stays */ }
        } else if (kind === 'bubur') {
            const pot = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.1, 16),
                new THREE.MeshStandardMaterial({ color: 0xd6d3d1, metalness: 0.6, roughness: 0.35 }));
            pot.position.set(c.x - 3, 0.55, c.z - 6);
            room.add(pot);
            const soup = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 16),
                new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.3 }));
            soup.position.set(c.x - 3, 1.15, c.z - 6);
            room.add(soup);
            for (let i = -1; i <= 1; i++) {
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.2, 0.22, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 2.2 + 1.5, 1.1, c.z - 6);
                room.add(bowl);
            }
            this._box(7, 1, 1.2, 0x500724, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z + 3.9, 0);
            } catch (e) { /* procedural counter stays */ }
        } else if (kind === 'pau') {
            const steamer = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.9, 16),
                new THREE.MeshStandardMaterial({ color: 0xd6d3d1, metalness: 0.5, roughness: 0.4 }));
            steamer.position.set(c.x - 3, 0.65, c.z - 6);
            room.add(steamer);
            for (let i = -1; i <= 1; i++) {
                const bun = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10),
                    new THREE.MeshStandardMaterial({ color: [0xf8fafc, 0xfde68a, 0xfbcfe8][i + 1], roughness: 0.7 }));
                bun.scale.y = 0.75;
                bun.position.set(c.x + i * 2.2 + 1, 1.25, c.z - 6);
                room.add(bun);
            }
            this._box(8, 1, 1.2, 0x44403c, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z + 3.9, 0);
            } catch (e) { /* procedural counter stays */ }
        } else if (kind === 'sugarcane') {
            this._box(7, 1.1, 1.2, 0x65a30d, c.x, 0.55, c.z - 7, room); // press counter
            for (let i = -2; i <= 2; i++) {
                const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.8, 8),
                    new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.8 }));
                cane.rotation.z = 0.4;
                cane.position.set(c.x + i * 1.2, 1.6, c.z - 8);
                room.add(cane);
            }
            const press = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.8, 12),
                new THREE.MeshStandardMaterial({ color: 0x78716c, metalness: 0.6, roughness: 0.35 }));
            press.position.set(c.x + 3, 0.7, c.z - 7);
            room.add(press);
            try {
                const R = this.game?.renderer;
                if (R) placePropAt(R, room, 'street-food-counter', c.x, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural press counter stays */ }
        } else if (kind === 'nightsafari') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 0.9, 1.8, 0x312e81, c.x + i * 4, 0.45, c.z - 4, room); // tram benches
                const spot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.6 }));
                spot.position.set(c.x + i * 4, 1.6, c.z - 5.2);
                room.add(spot);
            }
            const moon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10),
                new THREE.MeshStandardMaterial({ color: 0xf1f5f9, emissive: 0xe2e8f0, emissiveIntensity: 0.9 }));
            moon.position.set(c.x + 6, 3.2, c.z - 10);
            room.add(moon);
            this._box(7, 1, 1.2, 0x1e1b4b, c.x, 0.5, c.z + 3, room); // ticket counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-6, 6]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z + 1, 0);
            } catch (e) { /* procedural tram benches stay */ }
        } else if (kind === 'fishhead') {
            this._box(8, 1.1, 1.2, 0x7f1d1d, c.x, 0.55, c.z - 7, room); // claypot counter
            for (let i = -1; i <= 1; i++) {
                const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 0.4, 14),
                    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.6 }));
                pot.position.set(c.x + i * 2.6, 1.3, c.z - 7);
                room.add(pot);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x450a0a, c.x + i * 4, 0.42, c.z + 1, room); // tables
            }
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural claypot counter stays */ }
        } else if (kind === 'sakebar') {
            this._box(8, 1.1, 1.2, 0x164e63, c.x, 0.55, c.z - 6, room); // bar counter
            for (let i = -2; i <= 2; i++) {
                const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.8, 10),
                    new THREE.MeshStandardMaterial({ color: 0x082f49, roughness: 0.6 }));
                stool.position.set(c.x + i * 2, 0.4, c.z - 4.4);
                room.add(stool);
                const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.22, 10),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
                cup.position.set(c.x + i * 2, 1.2, c.z - 6);
                room.add(cup);
            }
            for (let i = -2; i <= 2; i++) {
                const tokkuri = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.5, 10),
                    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 }));
                tokkuri.position.set(c.x + i * 1.6, 1.85, c.z - 10.6);
                room.add(tokkuri);
            }
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -2; i <= 2; i++) placePropAt(R, room, 'armchair', c.x + i * 2, 0, c.z - 4.4, Math.PI);
            } catch (e) { /* procedural stools stay */ }
        } else if (kind === 'petanque') {
            const court = this._box(11, 0.25, 6, 0xd6d3d1, c.x, 0.42, c.z - 4, room); // gravel court
            court.material = court.material.clone();
            court.material.roughness = 1;
            for (let i = -2; i <= 2; i++) {
                const boule = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10),
                    new THREE.MeshStandardMaterial({ color: 0x78716c, metalness: 0.7, roughness: 0.35 }));
                boule.position.set(c.x + i * 1.4, 0.68, c.z - 4 + (i % 2) * 0.7);
                room.add(boule);
            }
            const jack = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8),
                new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }));
            jack.position.set(c.x + 2, 0.65, c.z - 4);
            room.add(jack);
            this._box(7, 1, 1.2, 0x365314, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-7.5, 7.5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 4, Math.PI / 2);
            } catch (e) { /* procedural court stays */ }
        } else if (kind === 'peranakan') {
            this._box(8, 1, 1.2, 0x9d174d, c.x, 0.5, c.z - 6, room); // kaya counter
            for (let i = -1; i <= 1; i++) {
                const tile = this._box(1.4, 0.15, 1.4, [0xec4899, 0x38bdf8, 0xfacc15][i + 1], c.x + i * 3, 1.05, c.z - 6, room);
                tile.material = tile.material.clone();
                tile.material.roughness = 0.3;
                this._box(2.6, 0.85, 1.5, 0x500724, c.x + i * 4, 0.42, c.z + 1, room); // tables
            }
            const nyonya = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10),
                new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.7 }));
            nyonya.scale.set(1, 1.25, 1);
            nyonya.position.set(c.x + 5, 1.6, c.z - 10);
            room.add(nyonya);
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 5.1, 0);
            } catch (e) { /* procedural kaya counter stays */ }
        } else if (kind === 'chillicrab') {
            this._box(9, 1.1, 1.2, 0x7f1d1d, c.x, 0.55, c.z - 7, room); // seafood counter
            for (let i = -1; i <= 1; i++) {
                const crab = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10),
                    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 }));
                crab.scale.set(1.3, 0.55, 1);
                crab.position.set(c.x + i * 3, 1.25, c.z - 7);
                room.add(crab);
                this._box(3, 0.85, 1.6, 0x450a0a, c.x + i * 4, 0.42, c.z + 1, room); // tables
            }
            const wok = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.6, 0.35, 16),
                new THREE.MeshStandardMaterial({ color: 0x44403c, metalness: 0.6, roughness: 0.35 }));
            wok.position.set(c.x - 4, 1.3, c.z - 7);
            room.add(wok);
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 6.1, 0);
            } catch (e) { /* procedural seafood counter stays */ }
        } else if (kind === 'meerebus') {
            const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1, 16),
                new THREE.MeshStandardMaterial({ color: 0xd6d3d1, metalness: 0.5, roughness: 0.4 }));
            pot.position.set(c.x - 3, 0.5, c.z - 6);
            room.add(pot);
            const gravy = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.12, 16),
                new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.3 }));
            gravy.position.set(c.x - 3, 1.05, c.z - 6);
            room.add(gravy);
            for (let i = -1; i <= 1; i++) {
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 2.2 + 1, 1.12, c.z - 6);
                room.add(bowl);
                this._box(2.6, 0.85, 1.5, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // tables
            }
            this._box(7, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 3, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-2.9, 2.9]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z + 3.9, 0);
            } catch (e) { /* procedural counter stays */ }
        } else if (kind === 'botanic') {
            for (let i = -2; i <= 2; i++) {
                const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.3, 0.6, 12),
                    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));
                pot.position.set(c.x + i * 2.4, 0.3, c.z - 8);
                room.add(pot);
                const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.9 }));
                leaf.position.set(c.x + i * 2.4, 1, c.z - 8);
                room.add(leaf);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.6, 0.85, 1.5, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            const swan = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
            swan.scale.set(1.2, 0.8, 0.8);
            swan.position.set(c.x + 4, 1.1, c.z - 10);
            room.add(swan);
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.2, Math.PI);
            } catch (e) { /* procedural café tables stay */ }
        } else if (kind === 'tekka') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3.4, 0, 3.4]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 8.2, 0);
            } catch (e) { /* procedural stalls stay */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xfacc15, 0x22c55e, 0xef4444, 0x38bdf8, 0xf472b6][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // market stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x713f12, c.x + i * 4, 0.42, c.z + 1, room); // food tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x713f12, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'macritchie') {
            const boardwalk = this._box(12, 0.25, 3, 0x92400e, c.x, 0.35, c.z - 4, room); // boardwalk planks
            boardwalk.material = boardwalk.material.clone();
            boardwalk.material.roughness = 1;
            for (let i = -2; i <= 2; i++) {
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 8),
                    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
                post.position.set(c.x + i * 2.8, 0.9, c.z - 5.4);
                room.add(post);
            }
            const kayak = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.6, 4, 10),
                new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.5 }));
            kayak.rotation.z = Math.PI / 2;
            kayak.position.set(c.x + 4, 1, c.z - 10);
            room.add(kayak);
            this._box(7, 1, 1.2, 0x042f2e, c.x, 0.5, c.z + 3, room); // café counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 1.5, 0);
            } catch (e) { /* procedural boardwalk stays */ }
        } else if (kind === 'eastcoast') {
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0x38bdf8, 0xfacc15, 0xef4444, 0x22c55e, 0xf472b6][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // lagoon stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z + 1, room); // sea-view tables
            }
            this._box(10, 0.8, 0.3, 0x0369a1, c.x, 1.8, c.z - 10.8, room); // village sign board
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3.4, 3.4]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 8.2, 0);
            } catch (e) { /* procedural stalls stay */ }
        } else if (kind === 'changivillage') {
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xf97316, 0x22c55e, 0xfacc15, 0x38bdf8, 0xef4444][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // hawker stalls
            }
            for (let i = -1; i <= 1; i++) {
                const wok = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.45, 0.3, 14),
                    new THREE.MeshStandardMaterial({ color: 0x44403c, metalness: 0.6, roughness: 0.35 }));
                wok.position.set(c.x + i * 3.2, 1.15, c.z - 7);
                room.add(wok);
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // tables
            }
            this._box(8, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // drinks counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3.4, 3.4]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 8.2, 0);
            } catch (e) { /* procedural stalls stay */ }
        } else if (kind === 'jurong') {
            for (let i = -2; i <= 2; i++) {
                const bush = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10),
                    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9 }));
                bush.position.set(c.x + i * 2.8, 0.6, c.z - 9);
                room.add(bush);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z + 1, room); // lake-view tables
            }
            const heron = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.2, 10),
                new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.6 }));
            heron.position.set(c.x + 4, 1.2, c.z - 10);
            room.add(heron);
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural lake-view tables stay */ }
        } else if (kind === 'punggol') {
            const waterway = this._box(12, 0.25, 3.5, 0x0e7490, c.x, 0.35, c.z - 5, room); // waterway strip
            waterway.material = waterway.material.clone();
            waterway.material.roughness = 0.15;
            waterway.material.metalness = 0.1;
            for (let i = -2; i <= 2; i++) {
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 3, 1.8, c.z - 6.8);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x042f2e, c.x + i * 4, 0.42, c.z + 1, room); // tables
            }
            this._box(7, 1, 1.2, 0x042f2e, c.x, 0.5, c.z + 4, room); // café counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.6, Math.PI);
            } catch (e) { /* procedural tables stay */ }
        } else if (kind === 'woodlands') {
            const jetty = this._box(11, 0.25, 3, 0x92400e, c.x, 0.35, c.z - 4, room); // waterfront jetty
            jetty.material = jetty.material.clone();
            jetty.material.roughness = 1;
            for (let i = -2; i <= 2; i++) {
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.5, 8),
                    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
                post.position.set(c.x + i * 2.8, 0.9, c.z - 5.4);
                room.add(post);
            }
            const boat = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10),
                new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }));
            boat.scale.set(1.8, 0.5, 0.7);
            boat.position.set(c.x - 4, 0.6, c.z - 10);
            room.add(boat);
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 3, room); // café counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'oak-plank-bench', c.x + dx, 0, c.z - 1.5, 0);
            } catch (e) { /* procedural jetty stays */ }
        } else if (kind === 'bedok') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3.4, 3.4]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 8.2, 0);
            } catch (e) { /* procedural stalls stay */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xf97316, 0x22c55e, 0xfacc15, 0xef4444, 0x38bdf8][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // food stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'tampines') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural hub benches stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x14532d, c.x + i * 4, 0.5, c.z - 5, room); // hub benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(7, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'sengkang') {
            const river = this._box(12, 0.25, 3.5, 0x0e7490, c.x, 0.35, c.z - 5, room); // riverside strip
            river.material = river.material.clone();
            river.material.roughness = 0.15;
            river.material.metalness = 0.1;
            for (let i = -2; i <= 2; i++) {
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 3, 1.8, c.z - 6.8);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x042f2e, c.x + i * 4, 0.42, c.z + 1, room); // tables
            }
            this._box(7, 1, 1.2, 0x042f2e, c.x, 0.5, c.z + 4, room); // café counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural tables stay */ }
        } else if (kind === 'angmo') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural angmo kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x7c2d12, c.x + i * 4, 0.5, c.z - 5, room); // hub benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(7, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'yishun') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural pond tables stay */ }
            const pond = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.3, 20),
                new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.15 }));
            pond.position.set(c.x, 0.5, c.z - 6);
            room.add(pond);
            for (let i = -2; i <= 2; i++) {
                const bush = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.9 }));
                bush.position.set(c.x + i * 2.6, 0.6, c.z - 9.5);
                room.add(bush);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z + 1, room); // pond-view tables
            }
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'serangoon') {
            for (let i = -2; i <= 2; i++) {
                const bush = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10),
                    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9 }));
                bush.position.set(c.x + i * 2.6, 0.55, c.z - 9);
                room.add(bush);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // garden tables
            }
            const arch = this._box(9, 0.4, 0.4, 0x14532d, c.x, 2.6, c.z - 6, room); // garden arch beam
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 4, room); // café counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural garden tables stay */ }
        } else if (kind === 'hougang') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3.4, 3.4]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 8.2, 0);
            } catch (e) { /* procedural stalls stay */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xf97316, 0x22c55e, 0xfacc15, 0xef4444, 0x38bdf8][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // hawker stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'pasir') {
            for (let i = -2; i <= 2; i++) {
                const palm = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 10),
                    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9 }));
                palm.position.set(c.x + i * 2.8, 1.4, c.z - 9);
                room.add(palm);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x042f2e, c.x + i * 4, 0.42, c.z + 1, room); // park tables
            }
            const shell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 }));
            shell.scale.set(1, 0.6, 1);
            shell.position.set(c.x + 4, 1.1, c.z - 10);
            room.add(shell);
            this._box(7, 1, 1.2, 0x042f2e, c.x, 0.5, c.z + 4, room); // café counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural park tables stay */ }
        } else if (kind === 'clementi') {
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x713f12, c.x + i * 4, 0.5, c.z - 5, room); // mall benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x713f12, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x713f12, c.x, 0.5, c.z + 4, room); // counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural café tables stay */ }
        } else if (kind === 'queenstown') {
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x052e16, c.x + i * 4, 0.42, c.z - 2, room); // neighbourhood tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const crown = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1, 12),
                new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.3 }));
            crown.position.set(c.x, 2, c.z - 9);
            room.add(crown);
            this._box(7, 1, 1.2, 0x052e16, c.x, 0.5, c.z + 4, room); // café counter
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural neighbourhood tables stay */ }
        } else if (kind === 'bukit') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural jungle-edge tables stay */ }
            for (let i = -2; i <= 2; i++) {
                const fern = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.8, 10),
                    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 }));
                fern.position.set(c.x + i * 2.8, 0.9, c.z - 9);
                room.add(fern);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // jungle-edge tables
            }
            this._box(7, 1, 1.2, 0x052e16, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'toapayoh') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural hub benches stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x7c2d12, c.x + i * 4, 0.5, c.z - 5, room); // hub benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(7, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'geylang') {
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xf472b6][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // serai stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x450a0a, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x450a0a, c.x, 0.5, c.z + 4, room); // drinks counter
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3.4, 3.4]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 8.2, 0);
            } catch (e) { /* procedural stalls stay */ }
        } else if (kind === 'woodleigh') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural village tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // village tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'novena') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural café tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x14532d, c.x + i * 4, 0.5, c.z - 5, room); // hub benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(7, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'kembangan') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural neighbourhood tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // neighbourhood tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'siglap') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural seaside tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x042f2e, c.x + i * 4, 0.42, c.z + 1, room); // seaside tables
            }
            const palm = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.4, 10),
                new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9 }));
            palm.position.set(c.x - 4, 1.5, c.z - 9);
            room.add(palm);
            const palm2 = palm.clone();
            palm2.position.set(c.x + 4, 1.5, c.z - 9);
            room.add(palm2);
            this._box(7, 1, 1.2, 0x042f2e, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'eunos') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural crescent tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z - 2, room); // crescent tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x7c2d12, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'katong') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural heritage tables stay */ }
            for (let i = -2; i <= 2; i++) {
                const tile = this._box(1.4, 0.15, 1.4, [0xec4899, 0x38bdf8, 0xfacc15, 0x22c55e, 0xf97316][i + 2], c.x + i * 2.8, 1.05, c.z - 6, room);
                tile.material = tile.material.clone();
                tile.material.roughness = 0.3;
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x500724, c.x + i * 4, 0.42, c.z + 1, room); // heritage tables
            }
            this._box(8, 1, 1.2, 0x9d174d, c.x, 0.5, c.z - 6, room); // kaya counter
            this._box(7, 1, 1.2, 0x500724, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'whampoa') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural drive tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z - 2, room); // drive tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x7c2d12, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'balestier') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3.4, 3.4]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 8.2, 0);
            } catch (e) { /* procedural road stalls stay */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0x38bdf8, 0xfacc15, 0xef4444, 0x22c55e, 0xf472b6][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // road stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'farrer') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural park tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x052e16, c.x + i * 4, 0.42, c.z - 2, room); // park tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x14532d, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x052e16, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'mustafa') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-3.4, 3.4]) placePropAt(R, room, 'street-food-counter', c.x + dx, 0, c.z - 8.2, 0);
            } catch (e) { /* procedural bazaar stalls stay */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xfacc15, 0xef4444, 0x22c55e, 0x38bdf8, 0xf97316][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // bazaar stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x713f12, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x713f12, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'aljunied') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural neighbourhood tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // neighbourhood tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'payalebar') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural café tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x4c1d95, c.x + i * 4, 0.5, c.z - 5, room); // quarter benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x2e1065, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x4c1d95, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'potong') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural pasir tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // pasir tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'bendemeer') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural river tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // river tables
            }
            const jetty = this._box(10, 0.25, 2.5, 0x92400e, c.x, 0.35, c.z - 5, room);
            jetty.material = jetty.material.clone();
            jetty.material.roughness = 1;
            for (let i = -2; i <= 2; i++) {
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 8),
                    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
                post.position.set(c.x + i * 2.8, 0.9, c.z - 6.2);
                room.add(post);
            }
            this._box(7, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'kovan') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural neighbourhood tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // neighbourhood tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'bartley') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z + 2.4, Math.PI);
            } catch (e) { /* procedural garden tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // garden tables
            }
            for (let i = -2; i <= 2; i++) {
                const bush = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9 }));
                bush.position.set(c.x + i * 2.8, 0.55, c.z - 9);
                room.add(bush);
            }
            this._box(7, 1, 1.2, 0x052e16, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'tiongbahru') {
            try {
                const R = this.game?.renderer;
                if (R) for (let i = -1; i <= 1; i++) placePropAt(R, room, 'armchair', c.x + i * 4, 0, c.z - 0.6, Math.PI);
            } catch (e) { /* procedural heritage tables stay */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x451a03, c.x + i * 4, 0.42, c.z - 2, room); // heritage tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x92400e, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x451a03, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'joochiat') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural joochiat kit stays */ }
            for (let i = -2; i <= 2; i++) {
                const tile = this._box(1.4, 0.15, 1.4, [0xec4899, 0x38bdf8, 0xfacc15, 0x22c55e, 0xf97316][i + 2], c.x + i * 2.8, 1.05, c.z - 6, room);
                tile.material = tile.material.clone();
                tile.material.roughness = 0.3;
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x500724, c.x + i * 4, 0.42, c.z + 1, room); // heritage tables
            }
            this._box(8, 1, 1.2, 0x9d174d, c.x, 0.5, c.z - 6, room); // kaya counter
            this._box(7, 1, 1.2, 0x500724, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'boonlay') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural boonlay kit stays */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xf97316, 0x22c55e, 0xfacc15, 0xef4444, 0x38bdf8][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // market stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'jurongeast') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural jurongeast kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x075985, c.x + i * 4, 0.5, c.z - 5, room); // hub benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x082f49, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(7, 1, 1.2, 0x075985, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'alexandra') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural alexandra kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // village tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'delta') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural delta kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x042f2e, c.x + i * 4, 0.42, c.z + 1, room); // river tables
            }
            const jetty = this._box(10, 0.25, 2.5, 0x92400e, c.x, 0.35, c.z - 5, room);
            jetty.material = jetty.material.clone();
            jetty.material.roughness = 1;
            for (let i = -2; i <= 2; i++) {
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 8),
                    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
                post.position.set(c.x + i * 2.8, 0.9, c.z - 6.2);
                room.add(post);
            }
            this._box(7, 1, 1.2, 0x042f2e, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'bukitbatok') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural bukitbatok kit stays */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xf97316, 0x22c55e, 0xfacc15, 0xef4444, 0x38bdf8][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // market stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'tamanjurong') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural tamanjurong kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x075985, c.x + i * 4, 0.5, c.z - 5, room); // neighbourhood benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x082f49, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(7, 1, 1.2, 0x075985, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'boonkeng') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural boonkeng kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // neighbourhood tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'lavender') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural lavender kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x4c1d95, c.x + i * 4, 0.5, c.z - 5, room); // street benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x2e1065, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x4c1d95, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'thomson') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural thomson kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // road tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'macpherson') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural macpherson kit stays */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xf97316, 0x22c55e, 0xfacc15, 0xef4444, 0x38bdf8][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // market stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'dakota') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural dakota kit stays */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0x38bdf8, 0xfacc15, 0xef4444, 0x22c55e, 0xf97316][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // market stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'mountbatten') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural mountbatten kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x14532d, c.x + i * 4, 0.5, c.z - 5, room); // garden benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(7, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'kallang') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural kallang kit stays */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0x38bdf8, 0xfacc15, 0xef4444, 0x22c55e, 0xf97316][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // market stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'rochor') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural rochor kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x7c2d12, c.x + i * 4, 0.5, c.z - 5, room); // street benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'jalanbesar') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural jalanbesar kit stays */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xf97316, 0x22c55e, 0xfacc15, 0xef4444, 0x38bdf8][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // market stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'kinggeorge') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural kinggeorge kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x4c1d95, c.x + i * 4, 0.5, c.z - 5, room); // avenue benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x2e1065, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x4c1d95, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'gombak') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural gombak kit stays */ }
            for (let i = -2; i <= 2; i++) {
                this._box(2.8, 1.8, 1.4, [0xf97316, 0x22c55e, 0xfacc15, 0xef4444, 0x38bdf8][i + 2], c.x + i * 3.4, 0.9, c.z - 9, room); // market stalls
            }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            this._box(8, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'yiochukang') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural yiochukang kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x075985, c.x + i * 4, 0.5, c.z - 5, room); // estate benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x082f49, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x075985, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'serangoonnorth') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural serangoonnorth kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x7c2d12, c.x + i * 4, 0.5, c.z - 5, room); // estate benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'hougangnorth') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural hougangnorth kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x2e1065, c.x + i * 4, 0.42, c.z + 1, room); // garden tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x4c1d95, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x2e1065, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'defu') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural defu kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // workshop tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'lorongchuan') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural lorongchuan kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // estate tables
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
                bowl.position.set(c.x + i * 4, 1, c.z + 1);
                room.add(bowl);
            }
            const arch2 = this._box(9, 0.4, 0.4, 0x7c2d12, c.x, 2.6, c.z - 6, room);
            arch2.material = arch2.material.clone();
            arch2.material.roughness = 0.8;
            this._box(8, 1, 1.2, 0x431407, c.x, 0.5, c.z + 4, room); // drinks counter
        } else if (kind === 'sennett') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural sennett kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // estate tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'kimkeat') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural kimkeat kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x7c2d12, c.x + i * 4, 0.5, c.z - 5, room); // estate benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'whitespace') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural whitespace kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // west tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'towner') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural towner kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x14532d, c.x + i * 4, 0.5, c.z - 5, room); // estate benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'benson') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural benson kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // estate tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'geylangbahru') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural geylangbahru kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x7c2d12, c.x + i * 4, 0.5, c.z - 5, room); // estate benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'aljuniedgdn') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural aljuniedgdn kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // garden tables
                const bush = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9 }));
                bush.position.set(c.x + i * 4 - 1, 0.55, c.z - 4);
                room.add(bush);
            }
            const arch = this._box(9, 0.4, 0.4, 0x14532d, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x052e16, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'uppserangoon') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural uppserangoon kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x075985, c.x + i * 4, 0.5, c.z - 5, room); // estate benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x082f49, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x075985, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'bartleyroad') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural bartleyroad kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x7c2d12, c.x + i * 4, 0.5, c.z - 5, room); // road benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'potongpasir') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural potongpasir kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // neighbourhood tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'kovanbartley') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural kovanbartley kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // estate tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'upperpaya') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural upperpaya kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x4c1d95, c.x + i * 4, 0.5, c.z - 5, room); // quarter benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x2e1065, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x4c1d95, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'kallangbahru') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural kallangbahru kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // market tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'bendemeerwest') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural bendemeerwest kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x14532d, c.x + i * 4, 0.5, c.z - 5, room); // river benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'whampoaeast') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural whampoaeast kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // east tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'kallangwest') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural kallangwest kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x7c2d12, c.x + i * 4, 0.5, c.z - 5, room); // estate benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'defulane') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural defulane kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // workshop tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'bendemeerroad') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural bendemeerroad kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x14532d, c.x + i * 4, 0.5, c.z - 5, room); // river benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x052e16, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x14532d, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'sennetwest') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural sennetwest kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3, 0.85, 1.6, 0x082f49, c.x + i * 4, 0.42, c.z - 2, room); // estate tables
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 3.5);
                room.add(lamp);
            }
            const arch = this._box(9, 0.4, 0.4, 0x0369a1, c.x, 2.6, c.z - 6, room);
            arch.material = arch.material.clone();
            arch.material.roughness = 0.8;
            this._box(7, 1, 1.2, 0x082f49, c.x, 0.5, c.z + 4, room); // café counter
        } else if (kind === 'defuroad') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural defuroad kit stays */ }
            for (let i = -1; i <= 1; i++) {
                this._box(3.2, 1, 1.8, 0x7c2d12, c.x + i * 4, 0.5, c.z - 5, room); // workshop benches
                const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
                lamp.position.set(c.x + i * 4, 1.7, c.z - 6);
                room.add(lamp);
            }
            for (let i = -1; i <= 1; i++) {
                this._box(2.8, 0.85, 1.5, 0x431407, c.x + i * 4, 0.42, c.z + 1, room); // café tables
            }
            this._box(8, 1, 1.2, 0x7c2d12, c.x, 0.5, c.z + 4, room); // counter
        } else if (kind === 'electronics') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural electronics kit stays */ }
            this._box(11, 1.1, 1.3, 0x155e75, c.x, 0.55, c.z - 6, room); // gadget counter
            for (let i = -2; i <= 2; i++) {
                const gadget = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.15),
                    new THREE.MeshStandardMaterial({ color: [0x22d3ee, 0xe879f9, 0xfacc15, 0x4ade80, 0xfb7185][i + 2], roughness: 0.35, metalness: 0.4, emissive: [0x22d3ee, 0xe879f9, 0xfacc15, 0x4ade80, 0xfb7185][i + 2], emissiveIntensity: 0.25 }));
                gadget.position.set(c.x + i * 2, 1.45, c.z - 6.2);
                room.add(gadget);
            }
            this._box(5, 2.4, 1, 0x0e7490, c.x + 8, 1.2, c.z - 3, room); // server rack
            this._box(4, 1.6, 0.3, 0x164e63, c.x, 2.4, c.z - 11.6, room); // display wall
        } else if (kind === 'pawnshop') {
            try {
                const R = this.game?.renderer;
                if (R) for (const dx of [-5, 5]) placePropAt(R, room, 'armchair', c.x + dx, 0, c.z + 5, Math.PI);
            } catch (e) { /* procedural pawnshop kit stays */ }
            this._box(11, 1.15, 1.4, 0x713f12, c.x, 0.58, c.z - 6, room); // pawn counter
            for (const dx of [-4, 0, 4]) {
                // glass display cases with goodies
                const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 0.9),
                    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.15, metalness: 0.7, envMapIntensity: 1.4 }));
                caseMesh.position.set(c.x + dx, 0.75, c.z - 9);
                
                room.add(caseMesh);
            }
            this._box(7, 2.2, 0.8, 0x92400e, c.x - 8, 1.1, c.z - 2, room); // vault shelf
        }
    }

    enterShop(kind) {
        const def = this.shops[kind];
        const p = this.player;
        if (!def || !p) return;
        if (p.isInVehicle) { try { p.exitVehicle(); } catch { /* noop */ } }
        this.insideShop = kind;
        p.position.copy(def.spawn);
        p.velocity?.set?.(0, 0, 0);
        if (p.mesh) p.mesh.position.copy(p.position);
        if (kind === 'casino' && !this.flags.casinoScene) {
            this.flags.casinoScene = true;
            this.playScene(SCENES.casino);
        }
        this.openShop(kind);
    }

    exitShop() {
        const def = this.shops[this.insideShop];
        this.insideShop = null;
        if (this._snakeTimer) { clearInterval(this._snakeTimer); this._snakeTimer = null; }
        if (this._trailerTimer) { clearInterval(this._trailerTimer); this._trailerTimer = null; }
        if (this._bowlTimer) { clearInterval(this._bowlTimer); this._bowlTimer = null; }
        if (this._vrTimer) { clearInterval(this._vrTimer); this._vrTimer = null; }
        if (this._licenceTimer) { clearInterval(this._licenceTimer); this._licenceTimer = null; }
        if (this._ktvTimer) { clearInterval(this._ktvTimer); this._ktvTimer = null; }
        if (this._prawnTimer) { clearInterval(this._prawnTimer); this._prawnTimer = null; }
        this._closePanel();
        if (def && this.player) {
            this.player.position.set(def.exterior.x, 1, def.exterior.z + 8);
            this.player.velocity?.set?.(0, 0, 0);
            if (this.player.rotation) this.player.rotation.y = Math.PI;
            if (this.player.mesh) this.player.mesh.position.copy(this.player.position);
        }
    }

    openShop(kind) {
        if (kind === 'weapon') this._renderWeaponShop();
        else if (kind === 'clothes') this._renderClothesShop();
        else if (kind === 'gym') this._renderGym();
        else if (kind === 'casino') this._renderCasino();
        else if (kind === 'kopitiam') this._renderKopitiam();
        else if (kind === 'tattoo') this._renderTattoo();
        else if (kind === 'barber') this._renderBarber();
        else if (kind === 'electronics') this._renderElectronics();
        else if (kind === 'pawnshop') this._renderPawnshop();
        else if (kind === 'pitstop') this._renderPitstop();
        else if (kind === 'mart') this._renderMart();
        else if (kind === 'hardware') this._renderHardware();
        else if (kind === 'carlot') this._renderCarLot();
        else if (kind === 'ferry') this._renderFerry();
        else if (kind === 'arcade') this._renderArcade();
        else if (kind === 'hawker') this._renderHawker();
        else if (kind === 'turfclub') this._renderTurfClub();
        else if (kind === 'burglary') this._renderBurglary();
        else if (kind === 'bookshop') this._renderBookshop();
        else if (kind === 'petshop') this._renderPetshop();
        else if (kind === 'cinema') this._renderCinema();
        else if (kind === 'pharmacy') this._renderPharmacy();
        else if (kind === 'hotel') this._renderHotel();
        else if (kind === 'clinic') this._renderClinic();
        else if (kind === 'bank') this._renderBank();
        else if (kind === 'club') this._renderClub();
        else if (kind === 'airport') this._renderAirport();
        else if (kind === 'police') this._renderPoliceStation();
        else if (kind === 'spa') this._renderSpa();
        else if (kind === 'mrt') this._renderMRT();
        else if (kind === 'escape') this._renderEscape();
        else if (kind === 'pool') this._renderPool();
        else if (kind === 'carpark') this._renderCarpark();
        else if (kind === 'library') this._renderLibrary();
        else if (kind === 'bowling') this._renderBowling();
        else if (kind === 'carwash') this._renderCarWash();
        else if (kind === 'rooftop') this._renderRooftop();
        else if (kind === 'climbing') this._renderClimbing();
        else if (kind === 'vr') this._renderVR();
        else if (kind === 'driving') this._renderDrivingCentre();
        else if (kind === 'photo') this._renderPhotoStudio();
        else if (kind === 'cooking') this._renderCooking();
        else if (kind === 'ktv') this._renderKTV();
        else if (kind === 'garden') this._renderGarden();
        else if (kind === 'boardgames') this._renderMemoryMatch();
        else if (kind === 'prawning') this._renderPrawning();
        else if (kind === 'pottery') this._renderPottery();
        else if (kind === 'chess') this._renderChess();
        else if (kind === 'whisky') this._renderWhisky();
        else if (kind === 'jigsaw') this._renderJigsaw();
        else if (kind === 'gelato') this._renderGelato();
        else if (kind === 'bubbletea') this._renderBubbleTea();
        else if (kind === 'trampoline') this._renderTrampoline();
        else if (kind === 'florist') this._renderFlorist();
        else if (kind === 'icerink') this._renderIceRink();
        else if (kind === 'windtunnel') this._renderWindTunnel();
        else if (kind === 'snooker') this._renderSnooker();
        else if (kind === 'nightmarket') this._renderNightMarket();
        else if (kind === 'vinyl') this._renderVinyl();
        else if (kind === 'perfume') this._renderPerfume();
        else if (kind === 'darts') this._renderDarts();
        else if (kind === 'omakase') this._renderOmakase();
        else if (kind === 'graffiti') this._renderGraffiti();
        else if (kind === 'shoeshine') this._renderShoeShine();
        else if (kind === 'fortune') this._renderFortune();
        else if (kind === 'petgroom') this._renderPetGroom();
        else if (kind === 'karting') this._renderKarting();
        else if (kind === 'teahouse') this._renderTeahouse();
        else if (kind === 'ramen') this._renderRamen();
        else if (kind === 'bonsai') this._renderBonsai();
        else if (kind === 'archery') this._renderArchery();
        else if (kind === 'kineticsand') this._renderKineticSand();
        else if (kind === 'candle') this._renderCandle();
        else if (kind === 'terrarium') this._renderTerrarium();
        else if (kind === 'glassblow') this._renderGlassblow();
        else if (kind === 'soap') this._renderSoap();
        else if (kind === 'leather') this._renderLeather();
        else if (kind === 'honey') this._renderHoney();
        else if (kind === 'macaron') this._renderMacaron();
        else if (kind === 'kite') this._renderKite();
        else if (kind === 'axe') this._renderAxe();
        else if (kind === 'hotpot') this._renderHotpot();
        else if (kind === 'volleyball') this._renderVolleyball();
        else if (kind === 'bakery') this._renderBakery();
        else if (kind === 'floorball') this._renderFloorball();
        else if (kind === 'donuts') this._renderDonuts();
        else if (kind === 'futsal') this._renderFutsal();
        else if (kind === 'mochi') this._renderMochi();
        else if (kind === 'minigolf') this._renderMiniGolf();
        else if (kind === 'cheese') this._renderCheese();
        else if (kind === 'chocolate') this._renderChocolate();
        else if (kind === 'icebath') this._renderIceBath();
        else if (kind === 'flea') this._renderFlea();
        else if (kind === 'prata') this._renderPrata();
        else if (kind === 'durian') this._renderDurian();
        else if (kind === 'gramophone') this._renderGramophone();
        else if (kind === 'rooftopCinema') this._renderRooftopCinema();
        else if (kind === 'pettingzoo') this._renderPettingZoo();
        else if (kind === 'bubblefootball') this._renderBubbleFootball();
        else if (kind === 'waffle') this._renderWaffle();
        else if (kind === 'bungee') this._renderBungee();
        else if (kind === 'churros') this._renderChurros();
        else if (kind === 'lasertag') this._renderLaserTag();
        else if (kind === 'pancakes') this._renderPancakes();
        else if (kind === 'floattank') this._renderFloatTank();
        else if (kind === 'herbal') this._renderHerbal();
        else if (kind === 'bubblepop') this._renderBubblePop();
        else if (kind === 'journal') this._renderJournal();
        else if (kind === 'snowcity') this._renderSnowCity();
        else if (kind === 'icekacang') this._renderIceKacang();
        else if (kind === 'fishspa') this._renderFishSpa();
        else if (kind === 'birdsong') this._renderBirdsong();
        else if (kind === 'planetarium') this._renderPlanetarium();
        else if (kind === 'calligraphy') this._renderCalligraphy();
        else if (kind === 'muraltour') this._renderMuralTour();
        else if (kind === 'sourdough') this._renderSourdough();
        else if (kind === 'floatbreakfast') this._renderFloatBreakfast();
        else if (kind === 'rotibakar') this._renderRotiBakar();
        else if (kind === 'weaving') this._renderWeaving();
        else if (kind === 'kakigori') this._renderKakigori();
        else if (kind === 'duckpin') this._renderDuckpin();
        else if (kind === 'reflexology') this._renderReflexology();
        else if (kind === 'herbals') this._renderHerbals();
        else if (kind === 'kintsugi') this._renderKintsugi();
        else if (kind === 'apambalik') this._renderApamBalik();
        else if (kind === 'bubur') this._renderBubur();
        else if (kind === 'pau') this._renderPau();
        else if (kind === 'sugarcane') this._renderSugarcane();
        else if (kind === 'nightsafari') this._renderNightSafari();
        else if (kind === 'fishhead') this._renderFishhead();
        else if (kind === 'sakebar') this._renderSakeBar();
        else if (kind === 'petanque') this._renderPetanque();
        else if (kind === 'peranakan') this._renderPeranakan();
        else if (kind === 'chillicrab') this._renderChilliCrab();
        else if (kind === 'meerebus') this._renderMeeRebus();
        else if (kind === 'botanic') this._renderBotanic();
        else if (kind === 'tekka') this._renderTekka();
        else if (kind === 'macritchie') this._renderMacRitchie();
        else if (kind === 'eastcoast') this._renderEastCoast();
        else if (kind === 'changivillage') this._renderChangiVillage();
        else if (kind === 'jurong') this._renderJurong();
        else if (kind === 'punggol') this._renderPunggol();
        else if (kind === 'woodlands') this._renderWoodlands();
        else if (kind === 'bedok') this._renderBedok();
        else if (kind === 'tampines') this._renderTampines();
        else if (kind === 'sengkang') this._renderSengkang();
        else if (kind === 'angmo') this._renderAngMo();
        else if (kind === 'yishun') this._renderYishun();
        else if (kind === 'serangoon') this._renderSerangoon();
        else if (kind === 'hougang') this._renderHougang();
        else if (kind === 'pasir') this._renderPasir();
        else if (kind === 'clementi') this._renderClementi();
        else if (kind === 'queenstown') this._renderQueenstown();
        else if (kind === 'bukit') this._renderBukit();
        else if (kind === 'toapayoh') this._renderToaPayoh();
        else if (kind === 'geylang') this._renderGeylang();
        else if (kind === 'woodleigh') this._renderWoodleigh();
        else if (kind === 'novena') this._renderNovena();
        else if (kind === 'kembangan') this._renderKembangan();
        else if (kind === 'siglap') this._renderSiglap();
        else if (kind === 'eunos') this._renderEunos();
        else if (kind === 'katong') this._renderKatong();
        else if (kind === 'whampoa') this._renderWhampoa();
        else if (kind === 'balestier') this._renderBalestier();
        else if (kind === 'farrer') this._renderFarrer();
        else if (kind === 'mustafa') this._renderMustafa();
        else if (kind === 'aljunied') this._renderAljunied();
        else if (kind === 'payalebar') this._renderPayaLebar();
        else if (kind === 'potong') this._renderPotong();
        else if (kind === 'bendemeer') this._renderBendemeer();
        else if (kind === 'kovan') this._renderKovan();
        else if (kind === 'bartley') this._renderBartley();
        else if (kind === 'tiongbahru') this._renderTiongBahru();
        else if (kind === 'joochiat') this._renderJooChiat();
        else if (kind === 'boonlay') this._renderBoonLay();
        else if (kind === 'jurongeast') this._renderJurongEast();
        else if (kind === 'alexandra') this._renderAlexandra();
        else if (kind === 'delta') this._renderDelta();
        else if (kind === 'bukitbatok') this._renderBukitBatok();
        else if (kind === 'tamanjurong') this._renderTamanJurong();
        else if (kind === 'boonkeng') this._renderBoonKeng();
        else if (kind === 'lavender') this._renderLavender();
        else if (kind === 'thomson') this._renderThomson();
        else if (kind === 'macpherson') this._renderMacPherson();
        else if (kind === 'dakota') this._renderDakota();
        else if (kind === 'mountbatten') this._renderMountbatten();
        else if (kind === 'kallang') this._renderKallang();
        else if (kind === 'rochor') this._renderRochor();
        else if (kind === 'jalanbesar') this._renderJalanBesar();
        else if (kind === 'kinggeorge') this._renderKingGeorge();
        else if (kind === 'gombak') this._renderGombak();
        else if (kind === 'yiochukang') this._renderYioChuKang();
        else if (kind === 'serangoonnorth') this._renderSerangoonNorth();
        else if (kind === 'hougangnorth') this._renderHougangNorth();
        else if (kind === 'defu') this._renderDefu();
        else if (kind === 'lorongchuan') this._renderLorongChuan();
        else if (kind === 'sennett') this._renderSennett();
        else if (kind === 'kimkeat') this._renderKimKeat();
        else if (kind === 'whitespace') this._renderWhampoaWest();
        else if (kind === 'towner') this._renderTowner();
        else if (kind === 'benson') this._renderBenson();
        else if (kind === 'geylangbahru') this._renderGeylangBahru();
        else if (kind === 'aljuniedgdn') this._renderAljuniedGarden();
        else if (kind === 'uppserangoon') this._renderUpperSerangoon();
        else if (kind === 'bartleyroad') this._renderBartleyRoad();
        else if (kind === 'potongpasir') this._renderPotongPasirNorth();
        else if (kind === 'kovanbartley') this._renderKovanBartley();
        else if (kind === 'upperpaya') this._renderUpperPaya();
        else if (kind === 'kallangbahru') this._renderKallangBahru();
        else if (kind === 'bendemeerwest') this._renderBendemeerWest();
        else if (kind === 'whampoaeast') this._renderWhampoaEast();
        else if (kind === 'kallangwest') this._renderKallangWest();
        else if (kind === 'defulane') this._renderDefuLane();
        else if (kind === 'bendemeerroad') this._renderBendemeerRoad();
        else if (kind === 'sennetwest') this._renderSennettWest();
        else if (kind === 'defuroad') this._renderDefuRoad();
        else if (kind === 'ceramic') this._renderCeramic();
        else if (kind === 'sushiClass') this._renderSushiClass();
        else if (kind === 'aroma') this._renderAroma();
        else if (kind === 'takoyaki') this._renderTakoyaki();
        else if (kind === 'skatepark') this._renderSkatepark();
        else if (kind === 'tauhuay') this._renderTauHuay();
        else if (kind === 'catcafe') this._renderCatCafe();
        else if (kind === 'smoothie') this._renderSmoothie();
        else if (kind === 'toyshop') this._renderToyShop();
        else if (kind === 'pastaclass') this._renderPastaClass();
    }

    _renderHardware(msg = '') {
        const p = this.player;
        p.lockpicks = p.lockpicks || 0;
        const body = `<div style="margin-bottom:8px">🔨 HomeFix — tools for home… and other projects.</div>
            <button data-item="medkit">🩹 Medkit — SGD 100 (full heal)</button>
            <button data-item="lockpick">🔑 Lockpick ×1 — SGD 120 (owned: ${p.lockpicks})</button>
            <button data-item="usikepick" ${p.lockpicks > 0 ? '' : 'disabled style="opacity:.5"'}>🔓 Use lockpick — slip one wanted star</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🔨 HomeFix Hardware SG', body);
        bind('[data-item]', (el) => {
            const item = el.dataset.item;
            if (item === 'medkit') {
                if (!this._pay(100)) return this._renderHardware('Need SGD 100.');
                try { this.game.gtaStandard?.heal?.(); } catch (e) { if (p) p.health = p.maxHealth || 100; }
                this._notify('🩹 MEDKIT', 'Patched up. Good as new.');
            } else if (item === 'lockpick') {
                if (!this._pay(120)) return this._renderHardware('Need SGD 120.');
                p.lockpicks++;
                this._notify('🔑 LOCKPICK', `Lockpick bought (owned: ${p.lockpicks}).`);
            } else if (item === 'usikepick') {
                if (p.lockpicks <= 0) return;
                p.lockpicks--;
                try { this.game.gtaVI?._addStars?.(-1); } catch (e) { /* ignore */ }
                try { this.game.gtaVI?.profile?.add?.(2, 'slipped the cordon'); } catch (e) { /* ignore */ }
                this._notify('🔓 LOCKPICK USED', 'One wanted star shaken off.');
            }
            this._save();
            this._renderHardware('');
        });
    }

    _renderCarLot(msg = '') {
        const def = this.shops.carlot;
        const vi = this.game.gtaVI;
        const ownedCount = vi?.registeredVehicles?.size || 0;
        const body = `<div style="margin-bottom:8px">🚗 Second-hand lot — drive it home today. Owned: ${ownedCount}</div>
            <button data-buycar="compact">🚙 Compact — SGD 400</button>
            <button data-buycar="sportsCar">🏎️ Sports Car — SGD 1,500</button>
            <button data-sellcar="1" ${ownedCount > 0 ? '' : 'disabled style="opacity:.5"'}>♻️ Sell a registered car (50% value)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🚗 Second-Hand Car Lot SG', body);
        const spawnBought = (type, price) => {
            if (!this._pay(price)) { this._renderCarLot(`Need SGD ${price}.`); return; }
            const slot = ownedCount % 4;
            const pos = new THREE.Vector3(def.exterior.x - 9 + slot * 6, 0.5, def.exterior.z + 10);
            const veh = SingaporeVehicleFactory.createVehicle(type, pos, 0.3);
            veh.userData.type = 'Vehicle_' + type;
            this.scene.add(veh);
            let attrs = null;
            try { attrs = vi?._assignAttrs?.(veh); } catch (e) { /* ignore */ }
            if (attrs && vi) {
                attrs.registered = true;
                attrs.tracker = 'none';
                attrs.locked = false;
                vi.registeredVehicles.set(attrs.id, veh);
                vi.stats.carsRegistered++;
            }
            this._notify('🚗 CAR BOUGHT', `${type} waiting outside. Use Scooter Bros to deliver it anywhere.`);
            this._save();
            this._renderCarLot(`${type} purchased — outside the lot!`);
        };
        bind('[data-buycar]', (el) => spawnBought(el.dataset.buycar, el.dataset.buycar === 'sportsCar' ? 1500 : 400));
        bind('[data-sellcar]', () => {
            const entry = vi ? [...vi.registeredVehicles.entries()][0] : null;
            if (!entry) return this._renderCarLot('No registered cars to sell.');
            const [id, veh] = entry;
            let value = 250;
            try { value = vi._assignAttrs(veh).value || 250; } catch (e) { /* ignore */ }
            const payout = Math.floor(value * 0.5);
            try { this.scene.remove(veh); } catch (e) { /* ignore */ }
            vi.registeredVehicles.delete(id);
            this.player.money = (this.player.money || 0) + payout;
            this._notify('♻️ CAR SOLD', `Sold for SGD ${payout}.`);
            this._save();
            this._renderCarLot(`Sold one car for SGD ${payout}.`);
        });
    }

    _renderHawker(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Maxwell Food Centre — pick a stall, any stall.</div>
            <button data-dish="ckt">🍝 Char Kway Teow — SGD 6 (+60 HP)</button>
            <button data-dish="wanton">🍜 Wanton Mee — SGD 5 (+40 HP)</button>
            <button data-dish="sugarcane">🥤 Sugarcane Juice — SGD 2 (full stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Maxwell Food Centre', body);
        bind('[data-dish]', (el) => {
            const dish = el.dataset.dish;
            const prices = { ckt: 6, wanton: 5, sugarcane: 2 };
            if (!this._pay(prices[dish])) return this._renderHawker('Not enough cash.');
            const std = this.game.gtaStandard;
            if (dish === 'ckt') {
                try { std?.heal?.(60); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 60); }
                if (p) p.armor = Math.min(p.maxArmor || 100, (p.armor || 0) + 10);
                this._notify('🍝 CKT', '+60 HP, +10 armor. Wok hei!');
            } else if (dish === 'wanton') {
                try { std?.heal?.(40); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 40); }
                this._notify('🍜 WANTON MEE', '+40 HP. Slurping sounds intensify.');
            } else {
                if (std) std.stamina = 100;
                this._notify('🥤 SUGARCANE', 'Stamina refilled. Power!');
            }
            this._save();
            this._renderHawker('Sedap! Come again.');
        });
    }

    _renderBookshop(msg = '') {
        const p = this.player;
        p.books = p.books || [];
        const books = [
            { id: 'maxwell', name: 'Maxwell Tales', price: 30, text: 'Maxwell Food Centre has fed Chinatown since 1947. The chicken rice uncle still remembers every regular\u2019s order.' },
            { id: 'sentosa', name: 'Sentosa Stories', price: 45, text: 'Sentosa began as Pulau Belakang Mati — \u201cthe island behind death\u201d. Now it hosts beaches, a Universal park and one very smug merlion.' },
            { id: 'erp', name: 'ERP: A Love Story', price: 60, text: 'In 2027 the gantries came down. The blue ovals stayed. Somewhere, a satellite silently took SGD 3.00 from a beige MPV.' },
            { id: 'tengah', name: 'Tengah: Forest Town', price: 80, text: 'Singapore\u2019s newest town grows around its forest corridor — car-free centre, robot buses on trial, and 28,000 neighbours who all moved in last year.' },
        ];
        const rows = books.map(b => {
            const owned = p.books.includes(b.id);
            return `<button data-book="${b.id}">${owned ? '📖' : '🏷️'} ${b.name} — ${owned ? 'owned · read' : 'SGD ' + b.price}</button>`;
        }).join('');
        const body = rows + `<div style="color:#fde68a;margin-top:6px;white-space:pre-wrap">${msg}</div>`;
        const bind = this._panel('📚 Kinokuniya SG — Books', body);
        bind('[data-book]', (el) => {
            const b = books.find(x => x.id === el.dataset.book);
            if (!p.books.includes(b.id)) {
                if (!this._pay(b.price)) return this._renderBookshop('Not enough cash.');
                p.books.push(b.id);
                this._save();
            }
            this._renderBookshop(b.text);
        });
    }

    _renderPetshop(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🐾 Pet Lovers Centre — companions who follow you everywhere (like a good sidekick).</div>
            <button data-pet="dog">🐕 Adopt Dog — SGD 500 ${p.petType === 'dog' ? '(current)' : ''}</button>
            <button data-pet="cat">🐈 Adopt Cat — SGD 350 ${p.petType === 'cat' ? '(current)' : ''}</button>
            <button data-pet="none" ${p.petType ? '' : 'disabled style="opacity:.5"'}>👋 Rehome companion</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🐾 Pet Lovers Centre SG', body);
        bind('[data-pet]', (el) => {
            const kind = el.dataset.pet;
            if (kind === 'none') {
                p.petType = null;
                try { this.game.gtaVI?._removePet?.(); } catch (e) { /* ignore */ }
                this._notify('🐾 PET', 'Your companion found a new home.');
                this._save();
                return this._renderPetshop('Companion rehomed.');
            }
            const price = kind === 'dog' ? 500 : 350;
            if (p.petType === kind) return this._renderPetshop('Already with you!');
            if (!this._pay(price)) return this._renderPetshop(`Need SGD ${price}.`);
            p.petType = kind;
            try { this.game.gtaVI?._ensurePet?.(kind); } catch (e) { /* ignore */ }
            this._notify('🐾 PET', kind === 'dog' ? 'Dog adopted! It trots after you.' : 'Cat adopted! It pretends not to care, but follows.');
            try { this.game.gtaVI?.profile?.add?.(2, 'adopted a companion'); } catch (e) { /* ignore */ }
            this._save();
            this._renderPetshop(`${kind === 'dog' ? 'Dog' : 'Cat'} adopted — check behind you!`);
        });
    }

    _renderCinema(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:6px">🎬 Now showing: the trailer for <b>Singapore Streets: The Movie</b> — procedurally animated, zero video bytes.</div>
            <canvas data-trailer width="280" height="160" style="width:280px;height:160px;background:#020617;border:2px solid #f43f5e;border-radius:8px;display:block;margin:6px auto"></canvas>
            <button data-ticket="1">🎟️ Watch feature — SGD 12 (full stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎬 Cathay Cineleisure SG', body);
        const canvas = this.panelEl?.querySelector?.('[data-trailer]');
        const ctx = canvas?.getContext?.('2d');
        if (this._trailerTimer) { clearInterval(this._trailerTimer); this._trailerTimer = null; }
        if (ctx) {
            let t = 0;
            const lines = ['SINGAPORE STREETS', 'THE MOVIE', 'COMING SOON'];
            const draw = () => {
                t += 0.05;
                const grd = ctx.createLinearGradient(0, 0, 0, 160);
                grd.addColorStop(0, '#0f172a'); grd.addColorStop(1, '#7c2d12');
                ctx.fillStyle = grd; ctx.fillRect(0, 0, 280, 160);
                ctx.fillStyle = '#facc15';
                ctx.beginPath(); ctx.arc(238 - (t * 6) % 60, 32, 13, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#164e63';
                for (let i = 0; i < 9; i++) {
                    const h = 45 + ((i * 37) % 55);
                    const x = ((i * 34 - t * 14) % 310 + 310) % 310 - 15;
                    ctx.fillRect(x, 160 - h, 26, h);
                }
                ctx.fillStyle = '#fda4af'; ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center';
                ctx.fillText(lines[Math.floor(t / 2.2) % 3], 140, 128);
            };
            draw();
            this._trailerTimer = setInterval(draw, 50);
            this._trailerDraw = draw;
        }
        bind('[data-ticket]', () => {
            if (!this._pay(12)) return this._renderCinema('Need SGD 12 for the ticket.');
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            this._notify('🎬 CINEMA', 'Two hours in the dark. Refreshed, popcorn aside.');
            this._save();
            this._renderCinema('Feature watched. Stamina restored — credits roll.');
        });
    }

    _renderPharmacy(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">💊 Guardian Pharmacy — patch yourself up properly.</div>
            <button data-med="bandage">🩹 Bandage Kit — SGD 25 (+30 HP)</button>
            <button data-med="vitamin">💊 Vitamin Boost — SGD 15 (full stamina)</button>
            <button data-med="vest">🦺 Kevlar Vest — SGD 300 (full armor)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('💊 Guardian Pharmacy SG', body);
        bind('[data-med]', (el) => {
            const med = el.dataset.med;
            const prices = { bandage: 25, vitamin: 15, vest: 300 };
            if (!this._pay(prices[med])) return this._renderPharmacy(`Need SGD ${prices[med]}.`);
            const std = this.game.gtaStandard;
            if (med === 'bandage') {
                try { std?.heal?.(30); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 30); }
                this._notify('🩹 BANDAGED', '+30 HP. Barely a scratch.');
            } else if (med === 'vitamin') {
                if (std) std.stamina = 100;
                this._notify('💊 VITAMINS', 'Stamina refilled. Glow-up complete.');
            } else {
                if (p) p.armor = Math.min(p.maxArmor || 100, 100);
                this._notify('🦺 KEVLAR VEST', 'Armor maxed. Walk tall.');
            }
            this._save();
            this._renderPharmacy('Take care, neighbour.');
        });
    }

    _renderHotel(msg = '') {
        const p = this.player;
        const def = this.shops.hotel;
        const body = `<div style="margin-bottom:8px">🛏️ Hotel Boss — a proper bed, a proper sleep. Wakes you fully healed (+save point).</div>
            <button data-rent="1">🔑 Rent room — SGD 200 (sleep, full HP/stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🛏️ Hotel Boss SG', body);
        bind('[data-rent]', () => {
            if (!this._pay(200)) return this._renderHotel('Need SGD 200 for the room.');
            this._closePanel();
            if (this._snakeTimer) { clearInterval(this._snakeTimer); this._snakeTimer = null; }
            if (this._trailerTimer) { clearInterval(this._trailerTimer); this._trailerTimer = null; }
            try { this.game.gtaStandard?.heal?.(); } catch (e) { /* ignore */ }
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            if (p) {
                if (p.isInVehicle) { try { p.exitVehicle(); } catch (e) { /* ignore */ } }
                p.position.set(def.interior.x, 1, def.interior.z + 6);
                p.velocity?.set?.(0, 0, 0);
                if (p.mesh) p.mesh.position.copy(p.position);
            }
            this.insideShop = 'hotel';
            this._notify('🛏️ HOTEL BOSS', 'You slept. Fully healed, saved at the hotel.');
            this._save();
        });
    }

    _renderClinic(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏥 Raffles Medical — full-service patch-ups, discretion tier: maximum.</div>
            <button data-svc="heal">🩺 Surgeon — SGD 80 (full heal)</button>
            <button data-svc="surgery">🎭 Plastic Surgery — SGD 2,000 (−2 wanted stars)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏥 Raffles Medical SG', body);
        bind('[data-svc]', (el) => {
            const svc = el.dataset.svc;
            if (svc === 'heal') {
                if (!this._pay(80)) return this._renderClinic('Need SGD 80.');
                try { this.game.gtaStandard?.heal?.(); } catch (e) { if (p) p.health = p.maxHealth || 100; }
                if (p && (p.health || 0) < (p.maxHealth || 100)) p.health = p.maxHealth || 100;
                this._notify('🩺 SURGEON', 'Patched up head to toe. New you.');
                this._renderClinic('All healed up.');
            } else {
                if (!this._pay(2000)) return this._renderClinic('Need SGD 2,000. Even good taste is expensive.');
                try { this.game.gtaVI?._addStars?.(-2); } catch (e) { /* ignore */ }
                try { this.game.gtaVI?.profile?.add?.(1, 'got a new face'); } catch (e) { /* ignore */ }
                this._notify('🎭 PLASTIC SURGERY', 'New face, fewer stars. Uncanny.');
                this._renderClinic('New face acquired. −2 wanted stars.');
            }
            this._save();
        });
    }

    _renderBank(msg = '') {
        const p = this.player;
        const bank = this.game.gtaVI?.bank;
        const bal = bank ? Math.floor(bank.checking || 0) : 0;
        const cash = Math.floor(p?.money || 0);
        const body = `<div style="margin-bottom:8px">🏦 Account balance: <b>SGD ${bal}</b> · Cash on you: <b>SGD ${cash}</b></div>
            <button data-bankop="deposit" ${cash > 0 ? '' : 'disabled style="opacity:.5"'}>💰 Deposit all cash</button>
            <button data-bankop="withdraw" ${bal >= 500 ? '' : 'disabled style="opacity:.5"'}>🏧 Withdraw SGD 500</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏦 DBS Branch SG', body);
        if (!bank) return;
        bind('[data-bankop]', (el) => {
            const op = el.dataset.bankop;
            if (op === 'deposit') {
                const amt = Math.floor(p.money || 0);
                if (amt <= 0) return this._renderBank('No cash to deposit.');
                p.money -= amt;
                bank.checking = (bank.checking || 0) + amt;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('🏦 DEPOSIT', `SGD ${amt} banked. Safer than under the mattress.`);
                this._save();
                this._renderBank(`Deposited SGD ${amt}.`);
            } else {
                if ((bank.checking || 0) < 500) return this._renderBank('Balance below SGD 500.');
                bank.checking -= 500;
                p.money = (p.money || 0) + 500;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('🏧 WITHDRAWN', 'SGD 500 in hand.');
                this._save();
                this._renderBank('Withdrew SGD 500.');
            }
        });
    }

    _renderClub(msg = '') {
        const p = this.player;
        if (!this._danceState) this._danceState = { seq: [], idx: 0, level: 1, streak: 0, best: 0 };
        const st = this._danceState;
        const arrows = { up: '⬆️', down: '⬇️', left: '⬅️', right: '➡️' };
        const seqText = st.seq.length
            ? st.seq.map((a, i) => i === st.idx ? `<b style="color:#fde68a">${arrows[a]}</b>` : arrows[a]).join(' ')
            : '— press Start —';
        const body = `<div style="margin-bottom:6px">🪩 Dance floor: repeat the sequence. Each clear round pays SGD 60 + level bonus. Best streak: ${st.best}</div>
            <div style="text-align:center;font-size:22px;margin:8px 0">${seqText}</div>
            <div style="text-align:center;font-size:18px">
                <button data-dance="up" style="width:56px;height:46px">⬆️</button><br>
                <button data-dance="left" style="width:56px;height:46px">⬅️</button>
                <button data-dance="down" style="width:56px;height:46px">⬇️</button>
                <button data-dance="right" style="width:56px;height:46px">➡️</button>
            </div>
            <button data-dancestart="1">▶️ Start / reset run (level ${st.level})</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🪩 Zouk SG — Nightclub', body);
        const dirs = ['up', 'down', 'left', 'right'];
        const newSeq = () => {
            const len = 3 + st.level;
            st.seq = Array.from({ length: len }, () => dirs[Math.floor(Math.random() * 4)]);
            st.idx = 0;
        };
        bind('[data-dancestart]', () => {
            st.level = 1; st.streak = 0; newSeq();
            this._renderClub('Beat drops — follow the sequence!');
        });
        bind('[data-dance]', (el) => {
            if (!st.seq.length) return this._renderClub('Press Start first!');
            const pressed = el.dataset.dance;
            if (pressed !== st.seq[st.idx]) {
                st.streak = 0;
                return this._renderClub(`💥 Missed at ${arrows[st.seq[st.idx]]}! Streak lost. Press Start to retry.`);
            }
            st.idx++;
            st.streak++;
            st.best = Math.max(st.best, st.streak);
            if (st.idx >= st.seq.length) {
                const payout = 60 + st.level * 20;
                if (p) p.money = (p.money || 0) + payout;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('🪩 DANCE FLOOR', `Round clear! +SGD ${payout}.`);
                st.level++;
                this._save();
                newSeq();
                return this._renderClub(`🔥 Round clear! +SGD ${payout}. Level ${st.level} — longer sequence…`);
            }
            this._renderClub();
        });
    }

    _renderAirport(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">✈️ Changi T1 — next flight: Singapore → Sentosa (40 min, no jet lag).</div>
            <button data-flight="1">🎟️ Flight ticket — SGD 150</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('✈️ Changi Airport T1 SG', body);
        bind('[data-flight]', () => {
            if (!this._pay(150)) return this._renderAirport('Need SGD 150 for the ticket.');
            this._closePanel();
            this.insideShop = null;
            if (this._snakeTimer) { clearInterval(this._snakeTimer); this._snakeTimer = null; }
            if (this._trailerTimer) { clearInterval(this._trailerTimer); this._trailerTimer = null; }
            if (p) {
                if (p.isInVehicle) { try { p.exitVehicle(); } catch (e) { /* ignore */ } }
                p.position.set(60, 1, 238);
                p.velocity?.set?.(0, 0, 0);
                if (p.mesh) p.mesh.position.copy(p.position);
            }
            this._notify('✈️ CHANGI', 'Touched down at Sentosa. The drive home is RydeMe’s problem now.');
            this._save();
        });
    }

    _renderPoliceStation(msg = '') {
        const p = this.player;
        const vi = this.game.gtaVI;
        let stars = 0;
        try { stars = vi?._stars?.() || 0; } catch (e) { /* ignore */ }
        const fine = stars * 400;
        const body = `<div style="margin-bottom:8px">🚔 Wanted level: <b>★${stars}</b> — settle it at the counter, or hand yourself in.</div>
            <button data-settle="fine" ${stars > 0 ? '' : 'disabled style="opacity:.5"'}>💵 Pay fine — SGD ${fine} (clear all stars)</button>
            <button data-settle="surrender" ${stars > 0 ? '' : 'disabled style="opacity:.5"'}>🤲 Surrender — free, lose 10% cash</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🚔 Cantonment Police Division', body);
        bind('[data-settle]', (el) => {
            let now = 0;
            try { now = vi?._stars?.() || 0; } catch (e) { /* ignore */ }
            if (now <= 0) return this._renderPoliceStation('Record is clean, citizen.');
            if (el.dataset.settle === 'fine') {
                const cost = now * 400;
                if (!this._pay(cost)) return this._renderPoliceStation(`Fine is SGD ${cost}.`);
                try { vi._addStars?.(-now); } catch (e) { /* ignore */ }
                this._notify('🚔 FINE PAID', `SGD ${cost}. Record wiped — walk free.`);
                this._save();
                this._renderPoliceStation('Fine paid. All stars cleared.');
            } else {
                const lost = Math.floor((p?.money || 0) * 0.1);
                if (p) p.money -= lost;
                try { vi._addStars?.(-now); } catch (e) { /* ignore */ }
                try { vi.profile?.add?.(-3, 'surrendered'); } catch (e) { /* ignore */ }
                this._notify('🤲 SURRENDERED', `Processed and released. −SGD ${lost} (10%).`);
                this._save();
                this._renderPoliceStation(`Surrendered. Released minus SGD ${lost}.`);
            }
        });
    }

    _renderSpa(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🧖 Healing Spa — hot stones, cold towels, zero questions.</div>
            <button data-spa="1">💆 Full treatment — SGD 60 (+30 HP, full stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧖 Healing Spa SG', body);
        bind('[data-spa]', () => {
            if (!this._pay(60)) return this._renderSpa('Need SGD 60.');
            const std = this.game.gtaStandard;
            try { std?.heal?.(30); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 30); }
            if (std) std.stamina = 100;
            this._notify('🧖 SPA', 'Reborn. Smells like lemongrass and decisions.');
            this._save();
            this._renderSpa('Ahhh. Come back when the city hurts.');
        });
    }

    _renderMRT(msg = '') {
        const p = this.player;
        const dests = [
            { name: '🍊 Orchard', x: -90, z: 88 },
            { name: '🏖️ Sentosa', x: 0, z: 238 },
            { name: '✈️ Changi Airport', x: 230, z: -52 },
        ];
        const rows = dests.map((d, i) => `<button data-mrt="${i}">🚇 ${d.name} — SGD 2</button>`).join('');
        const body = `<div style="margin-bottom:8px">🚇 Fast travel — the MRT beats ERP traffic every time.</div>
            ${rows}
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🚇 Orchard MRT Station SG', body);
        bind('[data-mrt]', (el) => {
            const dest = dests[Number(el.dataset.mrt)];
            if (!dest) return;
            if (!this._pay(2)) return this._renderMRT('Need SGD 2. Even trains take card now.');
            this._closePanel();
            this.insideShop = null;
            if (this._snakeTimer) { clearInterval(this._snakeTimer); this._snakeTimer = null; }
            if (this._trailerTimer) { clearInterval(this._trailerTimer); this._trailerTimer = null; }
            if (p) {
                if (p.isInVehicle) { try { p.exitVehicle(); } catch (e) { /* ignore */ } }
                p.position.set(dest.x, 1, dest.z);
                p.velocity?.set?.(0, 0, 0);
                if (p.mesh) p.mesh.position.copy(p.position);
            }
            this._notify('🚇 MRT', `Arrived: ${dest.name}. Mind the gap (and the ERP).`);
            this._save();
        });
    }

    _renderEscape(msg = '') {
        const st = this._escapeState || (this._escapeState = { code: null, guess: [], attemptsLeft: 8, paid: false, won: 0 });
        const pad = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]
            .map(d => `<button data-digit="${d}" style="width:52px;height:44px;margin:2px">${d}</button>`).join('');
        const guessShown = st.guess.length ? st.guess.join(' ') : '_ _ _ _';
        const status = st.code
            ? `Attempts left: ${st.attemptsLeft} · Guess: <b>${guessShown}</b>`
            : 'No active vault. Pay the entry to start.';
        const body = `<div style="margin-bottom:6px">🔐 Crack the 4-digit vault code in 8 tries. Win pays <b>SGD 300</b>. Entry SGD 50.</div>
            <div style="text-align:center;margin:6px 0">${status}</div>
            <div style="text-align:center;max-width:190px;margin:0 auto">${pad}</div>
            <button data-escstart="1">🔑 New game — SGD 50</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🔐 Escape Room SG — The Vault', body);
        bind('[data-escstart]', () => {
            if (!this._pay(50)) return this._renderEscape('Need SGD 50 entry.');
            st.code = [0, 1, 2, 3].map(() => Math.floor(Math.random() * 10));
            st.guess = [];
            st.attemptsLeft = 8;
            st.paid = true;
            this._renderEscape('Vault sealed. Enter your first guess…');
        });
        bind('[data-digit]', (el) => {
            if (!st.code) return this._renderEscape('Pay entry first — the vault is not open yet.');
            st.guess.push(Number(el.dataset.digit));
            if (st.guess.length < 4) return this._renderEscape();
            const g = st.guess;
            st.guess = [];
            st.attemptsLeft--;
            let exact = 0, wrongPlace = 0;
            const codeLeft = [...st.code];
            g.forEach((d, i) => { if (d === st.code[i]) { exact++; codeLeft[i] = null; } });
            g.forEach((d, i) => {
                if (d !== st.code[i]) {
                    const j = codeLeft.indexOf(d);
                    if (j >= 0) { wrongPlace++; codeLeft[j] = null; }
                }
            });
            if (exact === 4) {
                st.code = null; st.paid = false; st.won++;
                const p = this.player;
                if (p) p.money = (p.money || 0) + 300;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                try { this.game.gtaVI?.profile?.add?.(3, 'cracked the vault'); } catch (e) { /* ignore */ }
                this._notify('🔐 VAULT CRACKED', '+SGD 300. Smooth operator.');
                this._save();
                return this._renderEscape('🔓 CRACKED! +SGD 300. One more run?');
            }
            if (st.attemptsLeft <= 0) {
                const answer = st.code.join('');
                st.code = null; st.paid = false;
                return this._renderEscape(`💥 Locked out! The code was ${answer}. Pay entry and retry.`);
            }
            this._renderEscape(`Guess: ${g.join('')} → ${exact} exact, ${wrongPlace} right digit wrong place. ${st.attemptsLeft} tries left.`);
        });
    }

    _renderBurglary(msg = '') {
        const night = (this.game.graphicsUpgrade?._lastNightF || 0) >= 0.5;
        if (!this._burglary || this._burglary.done) {
            const seed = Math.floor(Math.random() * 100000);
            this._burglary = { order: burglaryOrder(seed), grabbed: new Set(), noise: 0, items: [], done: false };
        }
        const b = this._burglary;
        if (!night) {
            this._panel('🏠 HDB Unit', '<div style="margin-bottom:8px">Lights are on inside and the family is watching TV. Come back after dark.</div>');
            return;
        }
        const rows = b.order.map((i) => {
            const it = BURGLARY_ITEMS[i];
            const got = b.grabbed.has(i);
            return `<button data-grab="${i}" ${got ? 'disabled style="opacity:.4"' : ''}>${it.icon} ${it.label} · SGD ${it.value} · noise +${it.noise}</button>`;
        }).join('');
        const body = `<div style="margin-bottom:8px">🌙 The household is asleep. Noise <b>${b.noise}</b>/${NOISE_LIMIT} · Bag <b>SGD ${lootValue(b.items)}</b></div>
            ${rows}
            <button data-bail="1" style="margin-top:6px">🚪 Leave quietly with the bag</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏠 HDB Unit (night entry)', body);
        bind('[data-grab]', (el) => {
            const i = Number(el.dataset.grab);
            if (b.grabbed.has(i) || b.done) return;
            b.grabbed.add(i);
            b.items.push(BURGLARY_ITEMS[i]);
            b.noise = noiseAfter(b.noise, BURGLARY_ITEMS[i]);
            if (isCaught(b.noise)) {
                const lost = lootValue(b.items);
                b.items = [];
                b.done = true;
                try {
                    const w = this.game.wantedSystem;
                    if (w) { w.wantedLevel = Math.min(6, (w.wantedLevel || 0) + 1); w.updateUI?.(); }
                } catch (e) { /* ignore */ }
                this._notify('🚨 CAUGHT', `The homeowner woke up. Lost SGD ${lost} of loot.`);
                return this._renderBurglary('Caught! The bag is gone and the police have your description.');
            }
            return this._renderBurglary();
        });
        bind('[data-bail]', () => {
            const payout = lootValue(b.items);
            b.done = true;
            if (payout > 0) {
                const vi = this.game.gtaVI;
                if (vi) vi.lootBag = (vi.lootBag || 0) + payout;
                else this.player.money = (this.player.money || 0) + payout;
                this._notify('💰 BAG SECURED', `SGD ${payout} of goods stashed. Fence it at Cash Converters.`);
            }
            this._save();
            this._closePanel();
        });
    }

    _renderTurfClub(msg = '') {
        const runners = TURF_RUNNERS.map((r, i) => `<button data-horse="${i}">🏇 ${r.name} · ${r.odds.toFixed(1)}× · win bet SGD 100</button><button data-place="${i}">└ place (top-2) · ${Math.max(1, 1 + (r.odds - 1) * 0.4).toFixed(1)}×</button>`).join('');
        const body = `<div style="margin-bottom:8px">🏇 Singapore Turf Club — six runners, SGD 100 a ticket. Win pays stake × odds; place pays a shorter price for a top-2 finish.</div>
            ${runners}
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏇 Turf Club SG', body);
        bind('[data-horse]', (el) => {
            const pick = Number(el.dataset.horse);
            if (!this._pay(100)) return this._renderTurfClub('Need SGD 100 for a ticket.');
            this._turfRace = (this._turfRace || 0) + 1;
            const order = raceOrder(TURF_RUNNERS, this._turfRace * 7919);
            const winner = order[0];
            const won = winner === pick;
            const pay = betPayout(100, TURF_RUNNERS[pick].odds, won);
            if (pay) this.player.money = (this.player.money || 0) + pay;
            this._save();
            return this._renderTurfClub(won
                ? `🏁 ${TURF_RUNNERS[winner].name} wins! You collected SGD ${pay}.`
                : `🏁 ${TURF_RUNNERS[winner].name} wins. Your ${TURF_RUNNERS[pick].name} placed ${order.indexOf(pick) + 1}/${TURF_RUNNERS.length}.`);
        });
        bind('[data-place]', (el) => {
            const pick = Number(el.dataset.place);
            if (!this._pay(100)) return this._renderTurfClub('Need SGD 100 for a ticket.');
            this._turfRace = (this._turfRace || 0) + 1;
            const order = raceOrder(TURF_RUNNERS, this._turfRace * 7919);
            const position = order.indexOf(pick) + 1;
            const pay = placePayout(100, TURF_RUNNERS[pick].odds, position);
            if (pay) this.player.money = (this.player.money || 0) + pay;
            this._save();
            return this._renderTurfClub(pay
                ? `🏁 ${TURF_RUNNERS[order[0]].name} wins. Your ${TURF_RUNNERS[pick].name} placed ${position}/6 - place ticket pays SGD ${pay}.`
                : `🏁 ${TURF_RUNNERS[order[0]].name} wins. Your ${TURF_RUNNERS[pick].name} placed ${position}/6 - outside the top two.`);
        });
    }

    _renderPool(msg = '') {
        const p = this.player;
        const trained = !!p?.swimTrained;
        const body = `<div style="margin-bottom:8px">🏊 Bishan CC Pool — lessons that actually stick. ${trained ? '(Trained: +speed on foot)' : ''}</div>
            <button data-lesson="1">🏊 Swim lesson — SGD 80 ${trained ? '(refresher: heal + stamina)' : '(+foot speed, full stamina)'}</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏊 Bishan CC Pool SG', body);
        bind('[data-lesson]', () => {
            if (!this._pay(80)) return this._renderPool('Need SGD 80.');
            if (p && !p.swimTrained) {
                p.swimTrained = true;
                p.runSpeed = (p.runSpeed || 9) + 0.4;
                p.walkSpeed = (p.walkSpeed || 5) + 0.2;
            }
            const std = this.game.gtaStandard;
            try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
            if (std) std.stamina = 100;
            this._notify('🏊 SWIM LESSON', trained ? 'Refresher done. Still got it.' : 'Certified swimmer! Legs feel quicker already.');
            this._save();
            this._renderPool(trained ? 'Refresher complete. +20 HP, stamina full.' : 'Lesson complete! +foot speed, stamina full.');
        });
    }

    _renderCarpark(msg = '') {
        const p = this.player;
        const def = this.shops.carpark;
        const near = this._nearestVehicleTo(def.exterior, 35);
        const owned = !!p?.ownCarpark;
        const parked = this._parkedVehicle || null;
        const body = `<div style="margin-bottom:8px">🅿️ Your lot: <b>${owned ? 'Level 3, Lot 42 (owned)' : 'not owned'}</b> · Stored car: <b>${parked ? (parked.userData?.type || 'vehicle') : 'none'}</b></div>
            <button data-park="buy" ${owned ? 'disabled style="opacity:.5"' : ''}>🔑 Buy parking lot — SGD 5,000</button>
            <button data-park="store" ${owned && near ? '' : 'disabled style="opacity:.5"'}>🚗 Store nearest car (${near ? Math.round(near.distance) + ' m' : 'none nearby'})</button>
            <button data-park="retrieve" ${owned && parked ? '' : 'disabled style="opacity:.5"'}>↩️ Retrieve stored car here</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🅿️ UBI Multi-Storey Carpark SG', body);
        bind('[data-park]', (el) => {
            const op = el.dataset.park;
            if (op === 'buy') {
                if (!this._pay(5000)) return this._renderCarpark('Need SGD 5,000 for the lot.');
                p.ownCarpark = true;
                this._notify('🅿️ LOT BOUGHT', 'Level 3, Lot 42. Yours, permanently.');
                this._save();
                return this._renderCarpark('Lot purchased — store any car below.');
            }
            if (op === 'store') {
                const found = this._nearestVehicleTo(def.exterior, 35);
                if (!found?.vehicle) return this._renderCarpark('No vehicle near the carpark to store.');
                found.vehicle.position.set(def.exterior.x - 6, 0.5, def.exterior.z + 12);
                this._parkedVehicle = found.vehicle;
                this._notify('🅿️ CAR STORED', 'Safe in Lot 42. Retrieve it any time you are here.');
                this._save();
                return this._renderCarpark('Car stored in Lot 42.');
            }
            if (op === 'retrieve') {
                const veh = this._parkedVehicle;
                if (!veh) return this._renderCarpark('No stored car to retrieve.');
                const pp = p?.position;
                veh.position.set(pp ? pp.x + 4 : def.exterior.x, 0.5, pp ? pp.z + 4 : def.exterior.z);
                this._parkedVehicle = null;
                this._notify('↩️ CAR RETRIEVED', 'Your car rolled up, tax disc and all.');
                this._save();
                return this._renderCarpark('Stored car retrieved to your side.');
            }
        });
    }

    _renderLibrary(msg = '') {
        const p = this.player;
        const titles = ['Maxwell Tales', 'Sentosa Stories', 'ERP: A Love Story', 'Tengah: Forest Town', 'The Kallang Roar', 'Geylang Nights'];
        const pick = titles[Math.floor(Math.random() * titles.length)];
        const body = `<div style="margin-bottom:8px">📖 NLB Library — quiet floors, loud imaginations. Studying sharpens the Criminal Profile… down a notch, actually: nothing.</div>
            <button data-lib="study">📚 Study session — SGD 5 (focus +10, +10 HP)</button>
            <button data-lib="borrow">📕 Borrow: “${pick}” — free</button>
            <div style="color:#fde68a;margin-top:6px;white-space:pre-wrap">${msg}</div>`;
        const bind = this._panel('📖 NLB Library SG', body);
        bind('[data-lib]', (el) => {
            if (el.dataset.lib === 'study') {
                if (!this._pay(5)) return this._renderLibrary('Need SGD 5.');
                try { this.game.gtaVI?.profile?.add?.(1, 'hit the books'); } catch (e) { /* ignore */ }
                try { this.game.gtaVI.focus = Math.min(100, (this.game.gtaVI.focus || 0) + 10); } catch (e) { /* ignore */ }
                try { this.game.gtaStandard?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('📚 STUDY', 'Focus sharpened. Examiners everywhere fear you.');
                this._save();
                this._renderLibrary('Two chapters down. +Focus.');
            } else {
                try { this.game.gtaVI?.profile?.add?.(1, 'borrowed a book'); } catch (e) { /* ignore */ }
                this._notify('📕 BORROWED', `“${pick}” checked out. Due: eventually.`);
                this._save();
                this._renderLibrary(`Checked out “${pick}”. Happy reading.`);
            }
        });
    }

    _renderBowling(msg = '') {
        const p = this.player;
        const st = this._bowlState || (this._bowlState = { meter: 0, t: 0, throws: 0, totalPins: 0 });
        if (this._bowlTimer) { clearInterval(this._bowlTimer); this._bowlTimer = null; }
        const body = `<div style="margin-bottom:6px">🎳 Stop the meter in the <b>green sweet spot</b> (right side). Strike = SGD 150.</div>
            <div style="position:relative;height:18px;background:#450a0a;border:1px solid #38bdf8;border-radius:6px;margin:8px 0">
                <div style="position:absolute;right:12%;width:10%;top:0;bottom:0;background:#22c55e;border-radius:4px"></div>
                <div data-meter style="position:absolute;left:0;top:0;bottom:0;width:5%;background:#facc15;border-radius:6px"></div>
            </div>
            <div style="text-align:center">Throws: ${st.throws} · Pins: ${st.totalPins}</div>
            <button data-bowl="1">🎳 BOWL!</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎳 Kallang Bowl SG', body);
        this._bowlTimer = setInterval(() => {
            st.t += 0.09;
            st.meter = 0.5 + 0.5 * Math.sin(st.t * 2.6);
            try {
                const bar = this.panelEl?.querySelector?.('[data-meter]');
                if (bar) bar.style.width = `${Math.round(st.meter * 100)}%`;
            } catch (e) { /* ignore */ }
        }, 40);
        if (typeof this._bowlTimer === 'object' && this._bowlTimer?.unref) this._bowlTimer.unref?.();
        bind('[data-bowl]', () => {
            const dist = Math.abs((st.meter || 0) - 0.83);
            const pins = dist < 0.05 ? 10 : dist < 0.15 ? 7 : dist < 0.3 ? 4 : 1;
            const payout = pins * 15;
            st.throws++;
            st.totalPins += pins;
            if (p) p.money = (p.money || 0) + payout;
            try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
            if (pins === 10) this._notify('🎳 STRIKE!', '+SGD 150. Lane 7 royalty.');
            this._save();
            this._renderBowling(pins === 10 ? '🎳 STRIKE! +SGD 150' : `${pins} pins — +SGD ${payout}. Meter was at ${Math.round(st.meter * 100)}% (sweet spot ≈83%).`);
        });
    }

    _renderCarWash(msg = '') {
        const def = this.shops.carwash;
        const found = this._nearestVehicleTo(def.exterior, 35);
        const v = found?.vehicle;
        const cond = v?.userData?.drive?.condition;
        const body = `<div style="margin-bottom:8px">🧽 Lava Auto Spa — nearest car: <b>${v ? (v.userData.type || 'vehicle') + ' (' + Math.round(found.distance) + ' m)' + (cond !== undefined ? ', condition ' + Math.round(cond) + '%' : '') : 'none nearby'}</b></div>
            <button data-wash="1" ${v ? '' : 'disabled style="opacity:.5"'}>🫧 Deluxe wash — SGD 40 (+25% condition, less grime)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧽 Lava Auto Spa SG', body);
        bind('[data-wash]', () => {
            const f2 = this._nearestVehicleTo(def.exterior, 35);
            const veh = f2?.vehicle;
            if (!veh) return this._renderCarWash('No vehicle nearby to wash.');
            if (!this._pay(40)) return this._renderCarWash('Need SGD 40.');
            veh.userData.drive = veh.userData.drive || { speed: 0, steering: 0, condition: 100, distance: 0 };
            veh.userData.drive.condition = Math.min(100, (veh.userData.drive.condition ?? 100) + 25);
            this._notify('🫧 CAR WASH', 'Soap cannon deployed. Smells like lemons and lies.');
            this._save();
            this._renderCarWash('Washed! Condition +25%.');
        });
    }

    _renderRooftop(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍸 Level 33 — skyline views, sky-high prices, worth every cent.</div>
            <button data-drink="sg">🍹 Singapore Sling — SGD 18 (full stamina)</button>
            <button data-drink="platter">🧀 Cheese Platter — SGD 28 (+15 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍸 Level 33 Rooftop Bar SG', body);
        bind('[data-drink]', (el) => {
            const drink = el.dataset.drink;
            if (!this._pay(drink === 'sg' ? 18 : 28)) return this._renderRooftop('Not enough cash for that.');
            const std = this.game.gtaStandard;
            if (drink === 'sg') {
                if (std) std.stamina = 100;
                try { this.game.gtaVI?.profile?.add?.(1, 'sipped the skyline'); } catch (e) { /* ignore */ }
                this._notify('🍹 SINGAPORE SLING', 'Full stamina. Cherry approved.');
                this._renderRooftop('Sling sipped. Stamina full.');
            } else {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                this._notify('🧀 PLATTER', '+15 HP. Classy calories.');
                this._renderRooftop('Platter eaten. +15 HP.');
            }
            this._save();
        });
    }

    _renderClimbing(msg = '') {
        const p = this.player;
        const st = this._climbState || (this._climbState = { presses: 0, startedAt: 0, tops: 0 });
        const elapsed = st.startedAt ? Math.max(0, ((this._simNowMs || 0) - st.startedAt) / 1000) : 0;
        const body = `<div style="margin-bottom:6px">🧗 Tap <b>CLIMB</b> fast — reach the top (18 grabs) within 6 seconds for SGD 120. Tops: ${st.tops}</div>
            <div style="text-align:center;margin:8px 0">Grabs: <b>${st.presses}/18</b>${st.presses ? ` · <span data-elapsed>${elapsed.toFixed(1)}s</span>` : ''}</div>
            <div style="height:14px;background:#3b0764;border-radius:6px;margin:6px 0"><div data-climbbar style="height:100%;width:${Math.min(100, (st.presses / 18) * 100)}%;background:#f97316;border-radius:6px"></div></div>
            <button data-climb="1" style="width:100%;height:52px;font-size:18px">🧗 CLIMB!</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧗 OnTheRock Climbing SG', body);
        bind('[data-climb]', () => {
            const now = (this._simNowMs || 0);
            if (!st.startedAt || now - st.startedAt > 6000) { st.presses = 0; st.startedAt = now; }
            st.presses++;
            const secs = (now - st.startedAt) / 1000;
            if (st.presses >= 18 && secs <= 6) {
                st.tops++;
                st.presses = 0; st.startedAt = 0;
                if (p) p.money = (p.money || 0) + 120;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('🧗 TOPPED OUT', '+SGD 120. Chalk dust and glory.');
                this._save();
                return this._renderClimbing(`🧗 TOPPED OUT in ${secs.toFixed(1)}s! +SGD 120`);
            }
            if (secs > 6) {
                st.presses = 0; st.startedAt = 0;
                return this._renderClimbing('⏱️ Too slow — chalked hands, bruised ego. Go again!');
            }
            this._renderClimbing();
        });
    }

    _renderVR(msg = '') {
        const p = this.player;
        const st = this._vrState || (this._vrState = { active: -1, hits: 0, misses: 0, running: false, startedAt: 0 });
        const cells = Array.from({ length: 9 }, (_, i) =>
            `<button data-cell="${i}" style="width:56px;height:48px;margin:2px;font-size:20px">${st.running && st.active === i ? '🎯' : '·'}</button>`).join('');
        const status = st.running
            ? `Hits: ${st.hits} · Misses: ${st.misses} · ends in ${Math.max(0, 20 - Math.floor(((this._simNowMs || 0) - st.startedAt) / 1000))}s`
            : `Best run payout pending — last hits: ${st.hits}. SGD 10 per hit.`;
        const body = `<div style="margin-bottom:6px">🥽 Aim trainer: tap the 🎯 before it jumps. 20 seconds, SGD 10/hit.</div>
            <div style="text-align:center;margin:6px 0">${status}</div>
            <div style="text-align:center;max-width:200px;margin:0 auto">${cells}</div>
            <button data-vrstart="1">▶️ Start run (20s)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🥽 VR Esports Arena SG', body);
        const moveTarget = () => {
            let n = Math.floor(Math.random() * 9);
            if (n === st.active) n = (n + 1) % 9;
            st.active = n;
            try {
                this.panelEl?.querySelectorAll?.('[data-cell]').forEach((b, i) => {
                    b.textContent = st.running && i === st.active ? '🎯' : '·';
                });
            } catch (e) { /* ignore */ }
        };
        const finish = (finalMsg) => {
            st.running = false;
            if (this._vrTimer) { clearInterval(this._vrTimer); this._vrTimer = null; }
            const payout = st.hits * 10;
            if (p) p.money = (p.money || 0) + payout;
            try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
            this._notify('🥽 VR ARENA', `Run over: ${st.hits} hits, +SGD ${payout}.`);
            this._save();
            this._renderVR(finalMsg || `⏱️ Time! ${st.hits} hits → +SGD ${payout}.`);
        };
        if (this._vrTimer) { clearInterval(this._vrTimer); this._vrTimer = null; }
        if (st.running) {
            this._vrTimer = setInterval(() => {
                if (!st.running) return;
                if ((this._simNowMs || 0) - st.startedAt > 20000) return finish();
                moveTarget();
            }, 650);
            if (typeof this._vrTimer === 'object' && this._vrTimer?.unref) this._vrTimer.unref?.();
        }
        bind('[data-vrstart]', () => {
            st.running = true;
            st.hits = 0; st.misses = 0;
            st.startedAt = (this._simNowMs || 0);
            st.active = Math.floor(Math.random() * 9);
            this._renderVR('Run live — zap the targets!');
        });
        bind('[data-cell]', (el) => {
            if (!st.running) return this._renderVR('Press Start first, champ.');
            if ((this._simNowMs || 0) - st.startedAt > 20000) return finish();
            const cell = Number(el.dataset.cell);
            if (cell === st.active) {
                st.hits++;
                try { this.game.audioManager?.playLaserHit?.(); } catch (e) { /* ignore */ }
                moveTarget();
                this._renderVR(`💥 Hit! (${st.hits})`);
            } else {
                st.misses++;
                this._renderVR('Miss — target jumps anyway soon.');
            }
        });
    }

    _renderDrivingCentre(msg = '') {
        const p = this.player;
        const st = this._licenceState || (this._licenceState = { meter: 0, t: 0, round: 0, passes: 0, active: false });
        const licenced = !!p?.licence;
        const body = `<div style="margin-bottom:6px">🚦 Licence test: stop the meter in the <b>green zone</b>. Best 2 of 3 passes. Fee SGD 150/test. ${licenced ? '<b>Licensed ✓</b>' : ''}</div>
            <div style="position:relative;height:18px;background:#450a0a;border:1px solid #facc15;border-radius:6px;margin:8px 0">
                <div style="position:absolute;left:42%;width:20%;top:0;bottom:0;background:#22c55e;border-radius:4px"></div>
                <div data-licmeter style="position:absolute;left:0;top:0;bottom:0;width:5%;background:#f97316;border-radius:6px"></div>
            </div>
            <div style="text-align:center">Round: ${st.active ? st.round + 1 : 0}/3 · Passes: ${st.passes}</div>
            <button data-lictest="1">🛑 BRAKE TEST</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🚦 SSD Driving Centre SG', body);
        if (this._licenceTimer) { clearInterval(this._licenceTimer); this._licenceTimer = null; }
        this._licenceTimer = setInterval(() => {
            st.t += 0.08;
            st.meter = 0.5 + 0.5 * Math.sin(st.t * 3.1);
            try {
                const bar = this.panelEl?.querySelector?.('[data-licmeter]');
                if (bar) bar.style.width = `${Math.round(st.meter * 100)}%`;
            } catch (e) { /* ignore */ }
        }, 40);
        if (typeof this._licenceTimer === 'object' && this._licenceTimer?.unref) this._licenceTimer.unref?.();
        bind('[data-lictest]', () => {
            if (!st.active) {
                if (p?.licence) return this._renderDrivingCentre('You already hold a licence, legend.');
                if (!this._pay(150)) return this._renderDrivingCentre('Test fee is SGD 150.');
                st.active = true; st.round = 0; st.passes = 0;
            }
            const inZone = st.meter >= 0.42 && st.meter <= 0.62;
            if (inZone) st.passes++;
            st.round++;
            if (st.round >= 3) {
                const passed = st.passes >= 2;
                st.active = false;
                if (passed) {
                    if (p) p.licence = true;
                    try { this.game.gtaVI?.profile?.add?.(2, 'passed the licence test'); } catch (e) { /* ignore */ }
                    this._notify('🚦 LICENCED', 'Test passed! Drive legally-ish.');
                    this._save();
                    return this._renderDrivingCentre(`✅ PASSED (${st.passes}/3)! Licence issued.`);
                }
                return this._renderDrivingCentre(`❌ Failed (${st.passes}/3). The examiner sends regards. Retry when ready.`);
            }
            this._renderDrivingCentre(inZone ? `✅ In the zone! (${st.passes} pass so far)` : '❌ Outside the zone…');
        });
    }

    _renderPhotoStudio(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">📸 Studio One — portfolio shoots for aspiring legends.</div>
            <button data-shoot="full">📸 Full portfolio shoot — SGD 120 (+3 profile)</button>
            <button data-shoot="head">🤳 Express headshot — SGD 40 (+1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('📸 Studio One Photography SG', body);
        bind('[data-shoot]', (el) => {
            const full = el.dataset.shoot === 'full';
            if (!this._pay(full ? 120 : 40)) return this._renderPhotoStudio(`Need SGD ${full ? 120 : 40}.`);
            try { this.game.gtaVI?.profile?.add?.(full ? 3 : 1, full ? 'did a portfolio shoot' : 'got headshots'); } catch (e) { /* ignore */ }
            try {
                const std = this.game.gtaStandard;
                if (std) std.stamina = Math.max(0, (std.stamina || 100) - (full ? 20 : 5));
            } catch (e) { /* ignore */ }
            this._notify('📸 PHOTO SHOOT', full ? 'Portfolio ready. Agent signed (pending).' : 'Headshots done. Smouldering intensifies.');
            this._save();
            this._renderPhotoStudio(full ? 'Portfolio complete. +3 profile.' : 'Headshots complete. +1 profile.');
        });
    }

    _renderCooking(msg = '') {
        const p = this.player;
        const ings = { rice: '🍚 Rice', chicken: '🍗 Chicken', cucumber: '🥒 Cucumber', soy: '🍶 Soy', chili: '🌶️ Chili', egg: '🥚 Egg' };
        const recipes = [
            { name: 'Hainanese Chicken Rice', seq: ['rice', 'chicken', 'cucumber', 'soy'] },
            { name: 'Chilli Crab (lite)', seq: ['chili', 'egg', 'chicken', 'soy'] },
            { name: 'Garden Salad Bowl', seq: ['cucumber', 'egg', 'rice', 'chili'] },
        ];
        const st = this._cookState || (this._cookState = { recipe: null, idx: 0, wins: 0 });
        const seqShown = st.recipe
            ? st.recipe.seq.map((k2, i) => i === st.idx ? `<b style="color:#fde68a">${ings[k2]}</b>` : ings[k2]).join(' → ')
            : '— pick a recipe —';
        const pad = Object.keys(ings).map(k2 =>
            `<button data-ing="${k2}" style="width:96px;height:44px;margin:2px">${ings[k2]}</button>`).join('');
        const body = `<div style="margin-bottom:6px">🍳 Add ingredients in recipe order. Finish a dish: +SGD 90 and dinner (+30 HP). Dishes won: ${st.wins}</div>
            <div style="text-align:center;margin:6px 0">${st.recipe ? `<b>${st.recipe.name}:</b> ` : ''}${seqShown}</div>
            <div style="text-align:center;max-width:220px;margin:0 auto">${pad}</div>
            <button data-cookstart="1">👨‍🍳 New recipe — SGD 30</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍳 The Cooking Studio SG', body);
        bind('[data-cookstart]', () => {
            if (!this._pay(30)) return this._renderCooking('Class fee is SGD 30.');
            st.recipe = recipes[Math.floor(Math.random() * recipes.length)];
            st.idx = 0;
            this._renderCooking(`Recipe: ${st.recipe.name} — start cooking!`);
        });
        bind('[data-ing]', (el) => {
            if (!st.recipe) return this._renderCooking('Pick a recipe first (SGD 30).');
            const got = el.dataset.ing;
            if (got !== st.recipe.seq[st.idx]) {
                st.idx = 0;
                return this._renderCooking(`🔥 Burnt! You needed ${ings[st.recipe.seq[0]]} first. Restarted.`);
            }
            st.idx++;
            if (st.idx >= st.recipe.seq.length) {
                const dish = st.recipe.name;
                st.recipe = null; st.idx = 0; st.wins++;
                if (p) p.money = (p.money || 0) + 90;
                try { this.game.gtaStandard?.heal?.(30); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 30); }
                try { this.game.audioManager?.playSizzle?.(); } catch (e) { /* ignore */ }
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('🍳 DISH SERVED', `${dish} perfected. +SGD 90, +30 HP (you ate it).`);
                this._save();
                return this._renderCooking(`🍳 ${dish} served! +SGD 90, +30 HP.`);
            }
            this._renderCooking();
        });
    }

    _renderKTV(msg = '') {
        const p = this.player;
        const st = this._ktvState || (this._ktvState = { meter: 0, t: 0, notes: 0, hits: 0, active: false });
        const body = `<div style="margin-bottom:6px">🎤 Sing 5 notes: hit SING while the needle is in the <b>green</b>. SGD 18/note, +SGD 50 bonus for 4+.</div>
            <div style="position:relative;height:18px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);border-radius:6px;margin:8px 0">
                <div style="position:absolute;left:45%;width:20%;top:0;bottom:0;background:#22c55e;border-radius:4px"></div>
                <div data-ktvmeter style="position:absolute;left:0;top:0;bottom:0;width:5%;background:#facc15;border-radius:6px"></div>
            </div>
            <div style="text-align:center">Notes: ${st.notes}/5 · On-pitch: ${st.hits}</div>
            <button data-sing="1" style="width:100%;height:52px;font-size:18px">🎤 SING!</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎤 Karaoke KTV Lounge SG', body);
        if (this._ktvTimer) { clearInterval(this._ktvTimer); this._ktvTimer = null; }
        this._ktvTimer = setInterval(() => {
            st.t += 0.09;
            st.meter = 0.5 + 0.5 * Math.sin(st.t * 2.9);
            try {
                const bar = this.panelEl?.querySelector?.('[data-ktvmeter]');
                if (bar) bar.style.width = `${Math.round(st.meter * 100)}%`;
            } catch (e) { /* ignore */ }
        }, 40);
        if (typeof this._ktvTimer === 'object' && this._ktvTimer?.unref) this._ktvTimer.unref?.();
        bind('[data-sing]', () => {
            if (!st.active) {
                if (!this._pay(25)) return this._renderKTV('Room fee is SGD 25.');
                st.active = true; st.notes = 0; st.hits = 0;
            }
            const onPitch = st.meter >= 0.45 && st.meter <= 0.65;
            if (onPitch) st.hits++;
            st.notes++;
            if (st.notes >= 5) {
                const payout = st.hits * 18 + (st.hits >= 4 ? 50 : 0);
                st.active = false;
                if (p) p.money = (p.money || 0) + payout;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                if (st.hits >= 4) this._notify('🎤 CROONER', `${st.hits}/5 on pitch! +SGD ${payout}. Mic drop.`);
                this._save();
                const summary = st.hits >= 4 ? `🎤 Standing ovation! ${st.hits}/5 on pitch → +SGD ${payout}` : `Song done: ${st.hits}/5 on pitch → +SGD ${payout}`;
                st.notes = 0; st.hits = 0;
                return this._renderKTV(summary);
            }
            this._renderKTV(onPitch ? '🎵 On pitch!' : '🎵 Off-key… next note!');
        });
    }

    _renderGarden(msg = '') {
        const p = this.player;
        if (!p.garden) p.garden = { plantedAt: 0, crops: 0 };
        const g = p.garden;
        const now = Date.now();
        const ready = g.plantedAt ? Math.min(g.crops, Math.floor((now - g.plantedAt) / 45000)) : 0;
        const nextIn = g.crops && ready < g.crops ? Math.max(0, Math.ceil((g.plantedAt + (ready + 1) * 45000 - now) / 1000)) : 0;
        const body = `<div style="margin-bottom:8px">🌱 Plot: <b>${g.crops} crop(s) planted</b>${g.crops ? ` · ${ready} ready${ready < g.crops ? ` · next in ${nextIn}s` : ''}` : ''} · Crop sells for SGD 40 after 45s.</div>
            <button data-garden="plant" ${g.crops >= 3 ? 'disabled style="opacity:.5"' : ''}>🌱 Plant crop — SGD 10 (max 3)</button>
            <button data-garden="harvest" ${ready > 0 ? '' : 'disabled style="opacity:.5"'}>🧺 Harvest ready (${ready})</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌱 Tengah Community Garden SG', body);
        bind('[data-garden]', (el) => {
            const now2 = Date.now();
            if (el.dataset.garden === 'plant') {
                if (g.crops >= 3) return this._renderGarden('Plot is full (3 crops).');
                if (!this._pay(10)) return this._renderGarden('Seeds are SGD 10.');
                if (!g.plantedAt) g.plantedAt = now2;
                g.crops++;
                this._save();
                return this._renderGarden('Planted! Water it with patience (45s).');
            }
            const readyNow = g.plantedAt ? Math.min(g.crops, Math.floor((now2 - g.plantedAt) / 45000)) : 0;
            if (readyNow <= 0) return this._renderGarden('Nothing ripe yet — give it time.');
            const payout = readyNow * 40;
            g.crops -= readyNow;
            g.plantedAt = g.crops > 0 ? g.plantedAt + readyNow * 45000 : 0;
            p.money = (p.money || 0) + payout;
            try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
            this._notify('🧺 HARVEST', `${readyNow} crop(s) sold for +SGD ${payout}.`);
            this._save();
            this._renderGarden(`Harvested ${readyNow} crop(s): +SGD ${payout}.`);
        });
    }

    _renderMemoryMatch(msg = '') {
        const p = this.player;
        const st = this._memoryState || (this._memoryState = { deck: null, open: [], matched: [], moves: 0, active: false, wins: 0 });
        const faces = ['🍜', '🚗', '🦁', '🌴'];
        const buildDeck = () => {
            const d = [...faces, ...faces];
            for (let i = d.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [d[i], d[j]] = [d[j], d[i]];
            }
            return d;
        };
        const cards = st.deck
            ? st.deck.map((f, i) => {
                const shown = st.matched.includes(i) || st.open.includes(i);
                return `<button data-card="${i}" style="width:56px;height:52px;margin:3px;font-size:24px">${shown ? f : '🂠'}</button>`;
            }).join('')
            : '<div style="color:#a5b4fc">No game in progress.</div>';
        const body = `<div style="margin-bottom:6px">🃏 Memory Match: find 4 pairs. Clear the board for <b>SGD 150</b>. Entry SGD 20. Wins: ${st.wins} · Moves: ${st.moves}</div>
            <div style="text-align:center;max-width:220px;margin:0 auto">${cards}</div>
            <button data-memstart="1">🃏 New game — SGD 20</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🃏 Memory Lane Board Games Café', body);
        bind('[data-memstart]', () => {
            if (!this._pay(20)) return this._renderMemoryMatch('Entry is SGD 20.');
            st.deck = buildDeck();
            st.open = []; st.matched = []; st.moves = 0; st.active = true;
            this._renderMemoryMatch('Cards dealt. Flip two!');
        });
        bind('[data-card]', (el) => {
            if (!st.active || !st.deck) return this._renderMemoryMatch('Start a new game first (SGD 20).');
            const idx = Number(el.dataset.card);
            if (st.matched.includes(idx) || st.open.includes(idx)) return this._renderMemoryMatch();
            if (st.open.length === 2) st.open = []; // close previous mismatched pair
            st.open.push(idx);
            if (st.open.length === 2) {
                st.moves++;
                const [a, b] = st.open;
                if (st.deck[a] === st.deck[b]) {
                    st.matched.push(a, b);
                    st.open = [];
                    if (st.matched.length === 8) {
                        st.active = false; st.wins++;
                        if (p) p.money = (p.money || 0) + 150;
                        try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                        this._notify('🃏 MEMORY MASTER', `Board cleared in ${st.moves} moves! +SGD 150.`);
                        this._save();
                        return this._renderMemoryMatch(`🏆 Cleared in ${st.moves} moves! +SGD 150.`);
                    }
                    return this._renderMemoryMatch(`✅ Pair! (${st.matched.length / 2}/4)`);
                }
                return this._renderMemoryMatch('❌ No match — cards stay up until your next flip.');
            }
            this._renderMemoryMatch();
        });
    }

    _renderPrawning(msg = '') {
        const p = this.player;
        const st = this._prawnState || (this._prawnState = { meter: 0, t: 0, round: 0, catches: 0, value: 0, active: false });
        const zoneW = Math.max(0.12, 0.3 - st.round * 0.04);
        const zoneL = (0.5 - zoneW / 2) * 100, zoneWpc = zoneW * 100;
        const body = `<div style="margin-bottom:6px">🦐 Prawning pond: 5 casts, zone shrinks each cast. Reel in the green. SGD 20/session.</div>
            <div style="position:relative;height:18px;background:#082f49;border:1px solid #38bdf8;border-radius:6px;margin:8px 0">
                <div style="position:absolute;left:${zoneL}%;width:${zoneWpc}%;top:0;bottom:0;background:#22c55e;border-radius:4px"></div>
                <div data-prawnmeter style="position:absolute;left:0;top:0;bottom:0;width:5%;background:#facc15;border-radius:6px"></div>
            </div>
            <div style="text-align:center">Cast ${Math.min(5, st.round + (st.active ? 1 : 0))}/5 · Prawns: ${st.catches} · Haul so far: SGD ${st.value}</div>
            <button data-reel="1" style="width:100%;height:52px;font-size:18px">🦐 REEL!</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🦐 Bishan Prawning Pond SG', body);
        if (this._prawnTimer) { clearInterval(this._prawnTimer); this._prawnTimer = null; }
        this._prawnTimer = setInterval(() => {
            st.t += 0.11;
            st.meter = 0.5 + 0.5 * Math.sin(st.t * 3.4);
            try {
                const bar = this.panelEl?.querySelector?.('[data-prawnmeter]');
                if (bar) bar.style.width = `${Math.round(st.meter * 100)}%`;
            } catch (e) { /* ignore */ }
        }, 40);
        if (typeof this._prawnTimer === 'object' && this._prawnTimer?.unref) this._prawnTimer.unref?.();
        bind('[data-reel]', () => {
            if (!st.active) {
                if (!this._pay(20)) return this._renderPrawning('Session is SGD 20.');
                st.active = true; st.round = 0; st.catches = 0; st.value = 0;
            }
            const w = Math.max(0.12, 0.3 - st.round * 0.04);
            const hit = Math.abs(st.meter - 0.5) < w / 2;
            if (hit) {
                st.catches++;
                st.value += 25 + st.round * 5;
                try { this.game.audioManager?.playSplash?.(); } catch (e) { /* ignore */ }
            }
            st.round++;
            if (st.round >= 5) {
                const payout = st.value;
                st.active = false;
                if (p) p.money = (p.money || 0) + payout;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('🦐 PRAWNING', `${st.catches}/5 prawns! Haul sold +SGD ${payout}.`);
                this._save();
                const summary = `Session over: ${st.catches}/5 prawns → +SGD ${payout}.`;
                st.round = 0; st.catches = 0; st.value = 0;
                return this._renderPrawning(summary);
            }
            this._renderPrawning(hit ? '🦐 Got one! Splash!' : '💨 Slipped away…');
        });
    }

    _renderPottery(msg = '') {
        const p = this.player;
        const st = this._potteryState || (this._potteryState = { clay: 0, active: false, pots: 0 });
        const body = `<div style="margin-bottom:6px">🏺 Shape the clay, then FINISH in the sweet band. <b>85–100 = perfect (SGD 120)</b>, 60–84 = lumpy (SGD 40), over 100 collapses! Pots sold: ${st.pots}</div>
            <div style="position:relative;height:18px;background:#431407;border:1px solid #fb923c;border-radius:6px;margin:8px 0">
                <div style="position:absolute;left:85%;width:15%;top:0;bottom:0;background:#22c55e;border-radius:4px"></div>
                <div data-claybar style="position:absolute;left:0;top:0;bottom:0;width:${Math.min(100, st.clay)}%;background:#f97316;border-radius:6px"></div>
            </div>
            <div style="text-align:center">Clay shaped: <b>${Math.round(st.clay)}%</b></div>
            <button data-shape="1" style="width:48%;height:48px">🏺 SHAPE</button>
            <button data-finish="1" style="width:48%;height:48px">✅ FINISH</button>
            <button data-potstart="1" style="width:100%;height:44px;margin-top:6px">🌀 New lump — SGD 35</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏺 T studio Pottery SG', body);
        bind('[data-potstart]', () => {
            if (!this._pay(35)) return this._renderPottery('Clay session is SGD 35.');
            st.clay = 0; st.active = true;
            this._renderPottery('Fresh lump on the wheel. Shape it!');
        });
        bind('[data-shape]', () => {
            if (!st.active) return this._renderPottery('Start a new lump first (SGD 35).');
            st.clay += 11 + Math.floor(Math.random() * 6);
            if (st.clay > 100) {
                st.clay = 0; st.active = false;
                return this._renderPottery('💥 Collapsed! Too much enthusiasm. New lump?');
            }
            this._renderPottery();
        });
        bind('[data-finish]', () => {
            if (!st.active) return this._renderPottery('No clay on the wheel — start a lump first.');
            const clay = st.clay;
            st.clay = 0; st.active = false;
            let payout = 0, verdict = '';
            if (clay >= 85) { payout = 120; verdict = '🏺 Gallery-grade pot!'; }
            else if (clay >= 60) { payout = 40; verdict = '🏺 Lumpy but lovable.'; }
            else { verdict = '🏺 Too small to sell — recycle the clay.'; }
            if (payout > 0) {
                st.pots++;
                if (p) p.money = (p.money || 0) + payout;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('🏺 POTTERY', `${verdict} +SGD ${payout}.`);
                this._save();
            }
            this._renderPottery(payout > 0 ? `${verdict} +SGD ${payout} (shaped ${Math.round(clay)}%)` : verdict);
        });
    }

    _renderChess(msg = '') {
        const p = this.player;
        const st = this._chessState || (this._chessState = { board: Array(9).fill(''), active: false, wins: 0, losses: 0 });
        const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
        const winner = (b) => {
            for (const [a, c2, d] of LINES) if (b[a] && b[a] === b[c2] && b[a] === b[d]) return b[a];
            return b.every(x => x) ? 'draw' : '';
        };
        const completing = (b, mark) => {
            for (const line of LINES) {
                const vals = line.map(i => b[i]);
                if (vals.filter(v => v === mark).length === 2 && vals.includes('')) return line[vals.indexOf('')];
            }
            return -1;
        };
        const aiMove = (b) => {
            let m = completing(b, 'O');
            if (m >= 0) return m;
            m = completing(b, 'X');
            if (m >= 0) return m;
            if (!b[4]) return 4;
            const corners = [0, 2, 6, 8].filter(i => !b[i]);
            if (corners.length) return corners[Math.floor(Math.random() * corners.length)];
            const empty = b.map((v, i) => v ? -1 : i).filter(i => i >= 0);
            return empty.length ? empty[Math.floor(Math.random() * empty.length)] : -1;
        };
        const cells = st.board.map((v, i) =>
            `<button data-cell="${i}" style="width:56px;height:52px;margin:3px;font-size:24px">${v === 'X' ? '❌' : v === 'O' ? '⭕' : '·'}</button>`).join('');
        const body = `<div style="margin-bottom:6px">♟️ House rules: you are ❌, house is ⭕ (blocks your wins — rude). Win pays <b>SGD 80</b>, draw refunds entry. Record W ${st.wins} · L ${st.losses}</div>
            <div style="text-align:center;max-width:210px;margin:0 auto">${cells}</div>
            <button data-chessstart="1">♟️ New game — SGD 20</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('♟️ Tiong Bahru Chess Corner', body);
        bind('[data-chessstart]', () => {
            if (!this._pay(20)) return this._renderChess('Entry is SGD 20.');
            st.board = Array(9).fill('');
            st.active = true;
            this._renderChess('Your move, ❌!');
        });
        bind('[data-cell]', (el) => {
            if (!st.active) return this._renderChess('Start a new game first (SGD 20).');
            const idx = Number(el.dataset.cell);
            if (st.board[idx]) return this._renderChess();
            st.board[idx] = 'X';
            try { this.game.audioManager?.playBoardClick?.(); } catch (e) { /* ignore */ }
            let w = winner(st.board);
            if (w === 'X') {
                st.active = false; st.wins++;
                if (p) p.money = (p.money || 0) + 80;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('♟️ CHECKMATE-LITE', '+SGD 80. The corner applauds politely.');
                this._save();
                return this._renderChess('🏆 You win! +SGD 80.');
            }
            if (w === 'draw') {
                st.active = false;
                if (p) p.money = (p.money || 0) + 20;
                this._save();
                return this._renderChess('🤝 Draw — entry refunded (SGD 20).');
            }
            const ai = aiMove(st.board);
            if (ai >= 0) {
                st.board[ai] = 'O';
                try { this.game.audioManager?.playBoardClick?.(); } catch (e) { /* ignore */ }
            }
            w = winner(st.board);
            if (w === 'O') {
                st.active = false; st.losses++;
                this._save();
                return this._renderChess('⭕ House wins. The corner nods sagely.');
            }
            if (w === 'draw') {
                st.active = false;
                if (p) p.money = (p.money || 0) + 20;
                this._save();
                return this._renderChess('🤝 Draw — entry refunded (SGD 20).');
            }
            this._renderChess(ai >= 0 && completing(st.board, 'X') < 0 ? '⭕ House moved…' : '⭕ House blocked you!');
        });
    }

    _renderWhisky(msg = '') {
        const p = this.player;
        if (!p.whisky) p.whisky = null;
        const now = Date.now();
        const ageMin = p.whisky ? (now - p.whisky.boughtAt) / 60000 : 0;
        const value = p.whisky ? Math.floor(p.whisky.price * (1 + Math.min(0.5, ageMin * 0.02))) : 0;
        const body = `<div style="margin-bottom:8px">🥃 Bottle held: <b>${p.whisky ? `1 × SGD ${p.whisky.price} (now ≈ SGD ${value}, +${Math.min(50, Math.floor(ageMin * 2))}%)` : 'none'}</b> — bottles appreciate ~2%/min, capped +50%.</div>
            <button data-whisky="buy" ${p.whisky ? 'disabled style="opacity:.5"' : ''}>🍾 Buy bottle — SGD 500</button>
            <button data-whisky="sell" ${p.whisky ? '' : 'disabled style="opacity:.5"'}>♻️ Sell bottle (≈ SGD ${value})</button>
            <button data-whisky="taste">🥃 Tasting flight — SGD 45 (full stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🥃 The Whisky Lounge SG', body);
        bind('[data-whisky]', (el) => {
            const op = el.dataset.whisky;
            if (op === 'buy') {
                if (p.whisky) return this._renderWhisky('One bottle at a time — cellar rules.');
                if (!this._pay(500)) return this._renderWhisky('Need SGD 500 for the bottle.');
                p.whisky = { boughtAt: Date.now(), price: 500 };
                this._notify('🍾 BOTTLE BOUGHT', 'Let it breathe. And appreciate.');
                this._save();
                return this._renderWhisky('Bottle acquired. Sell later for more.');
            }
            if (op === 'sell') {
                if (!p.whisky) return this._renderWhisky('No bottle to sell.');
                const age = (Date.now() - p.whisky.boughtAt) / 60000;
                const payout = Math.floor(p.whisky.price * (1 + Math.min(0.5, age * 0.02)));
                p.whisky = null;
                p.money = (p.money || 0) + payout;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('♻️ BOTTLE SOLD', `+SGD ${payout}. Liquid capital realised.`);
                this._save();
                return this._renderWhisky(`Sold for SGD ${payout}.`);
            }
            if (!this._pay(45)) return this._renderWhisky('Flight is SGD 45.');
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'attended a tasting'); } catch (e) { /* ignore */ }
            this._notify('🥃 TASTING', 'Full stamina. Notes of oak and consequence.');
            this._save();
            this._renderWhisky('Tasting done. Stamina full.');
        });
    }

    _renderJigsaw(msg = '') {
        const p = this.player;
        const st = this._jigsawState || (this._jigsawState = { board: [0, 1, 2, 3, 4, 5, 6, 7, 8], blank: 8, moves: 0, active: false, wins: 0 });
        const adjacent = (a, b) => Math.abs(Math.floor(a / 3) - Math.floor(b / 3)) + Math.abs((a % 3) - (b % 3)) === 1;
        const newGame = () => {
            st.board = [0, 1, 2, 3, 4, 5, 6, 7, 8];
            st.blank = 8;
            let prev = -1;
            for (let i = 0; i < 40; i++) {
                const opts = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(ix => adjacent(ix, st.blank) && ix !== prev);
                const pick = opts[Math.floor(Math.random() * opts.length)];
                st.board[st.blank] = st.board[pick];
                prev = st.blank;
                st.blank = pick;
                st.board[st.blank] = 8;
            }
            st.moves = 0;
            st.active = true;
        };
        const tiles = st.board.map((v, i) =>
            `<button data-tile="${i}" style="width:56px;height:52px;margin:3px;font-size:20px">${v === 8 ? '·' : v + 1}</button>`).join('');
        const body = `<div style="margin-bottom:6px">🧩 Slide tiles to order 1–8 (blank last). Solve for <b>SGD 120</b>. Entry SGD 15. Solved: ${st.wins} · Moves: ${st.moves}</div>
            <div style="text-align:center;max-width:210px;margin:0 auto">${tiles}</div>
            <button data-jigstart="1">🧩 New puzzle — SGD 15</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧩 Jigsaw Café SG', body);
        bind('[data-jigstart]', () => {
            if (!this._pay(15)) return this._renderJigsaw('Entry is SGD 15.');
            newGame();
            this._renderJigsaw('Slide away!');
        });
        bind('[data-tile]', (el) => {
            if (!st.active) return this._renderJigsaw('Start a puzzle first (SGD 15).');
            const idx = Number(el.dataset.tile);
            if (idx === st.blank || !adjacent(idx, st.blank)) return this._renderJigsaw();
            st.board[st.blank] = st.board[idx];
            st.board[idx] = 8;
            st.blank = idx;
            st.moves++;
            try { this.game.audioManager?.playBoardClick?.(); } catch (e) { /* ignore */ }
            const solved = st.board.every((v, i) => v === i);
            if (solved) {
                st.active = false; st.wins++;
                if (p) p.money = (p.money || 0) + 120;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('🧩 PUZZLE DONE', `Solved in ${st.moves} moves! +SGD 120.`);
                this._save();
                return this._renderJigsaw(`🏆 Solved in ${st.moves} moves! +SGD 120.`);
            }
            this._renderJigsaw();
        });
    }

    _renderGelato(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍦 Venezia Gelato — stracciatella weather, finally.</div>
            <button data-gelato="single">🍦 Single scoop — SGD 8 (+15 stamina)</button>
            <button data-gelato="double">🍨 Double scoop — SGD 14 (+30 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍦 Venezia Gelato SG', body);
        bind('[data-gelato]', (el) => {
            const dbl = el.dataset.gelato === 'double';
            if (!this._pay(dbl ? 14 : 8)) return this._renderGelato(`Need SGD ${dbl ? 14 : 8}.`);
            const std = this.game.gtaStandard;
            if (dbl) {
                try { std?.heal?.(30); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 30); }
                this._notify('🍨 DOUBLE SCOOP', '+30 HP. Brain freeze excluded.');
                this._renderGelato('Double scoop eaten. +30 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 15);
                this._notify('🍦 SINGLE SCOOP', '+15 stamina. Pistachio genius.');
                this._renderGelato('Single scoop eaten. +15 stamina.');
            }
            this._save();
        });
    }

    _renderBubbleTea(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🧋 Koi Bubble Tea — pearls mandatory, queue eternal.</div>
            <button data-bbt="classic">🧋 Classic Milk Tea — SGD 6 (full stamina)</button>
            <button data-bbt="brown">🍯 Brown Sugar Boba — SGD 9 (+10 HP, +10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧋 Koi Bubble Tea SG', body);
        bind('[data-bbt]', (el) => {
            const brown = el.dataset.bbt === 'brown';
            if (!this._pay(brown ? 9 : 6)) return this._renderBubbleTea(`Need SGD ${brown ? 9 : 6}.`);
            const std = this.game.gtaStandard;
            if (brown) {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍯 BROWN SUGAR BOBA', '+10 HP/+10 stamina. Tiger stripes!');
                this._renderBubbleTea('Brown sugar boba slurped.');
            } else {
                if (std) std.stamina = 100;
                this._notify('🧋 MILK TEA', 'Stamina full. Pearls chewed: 47.');
                this._renderBubbleTea('Classic milk tea finished. Stamina full.');
            }
            this._save();
        });
    }

    _renderTrampoline(msg = '') {
        const body = `<div style="margin-bottom:8px">🤸 BOUNCE — gravity is optional for the next hour.</div>
            <button data-bounce="1">🤸 Open bounce session — SGD 25 (full stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🤸 BOUNCE Trampoline Park SG', body);
        bind('[data-bounce]', () => {
            if (!this._pay(25)) return this._renderTrampoline('Session is SGD 25.');
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'bounced it out'); } catch (e) { /* ignore */ }
            this._notify('🤸 BOUNCE', 'Airborne. Stamina maxed, dignity pending.');
            this._save();
            this._renderTrampoline('Session done. Full stamina — gravity restored.');
        });
    }

    _renderFlorist(msg = '') {
        const body = `<div style="margin-bottom:8px">💐 Same Day Florist — apologies, celebrations, and everything between.</div>
            <button data-flower="bouquet">💐 Mixed bouquet — SGD 45 (+2 profile)</button>
            <button data-flower="wreath">🌸 Orchid arrangement — SGD 80 (+3 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('💐 Same Day Florist SG', body);
        bind('[data-flower]', (el) => {
            const orchid = el.dataset.flower === 'wreath';
            if (!this._pay(orchid ? 80 : 45)) return this._renderFlorist(`Need SGD ${orchid ? 80 : 45}.`);
            try { this.game.gtaVI?.profile?.add?.(orchid ? 3 : 2, orchid ? 'sent orchids' : 'sent flowers'); } catch (e) { /* ignore */ }
            this._notify(orchid ? '🌸 ORCHIDS SENT' : '💐 BOUQUET SENT', orchid ? 'Impeccable taste, delivered.' : 'Someone just had a better day.');
            this._save();
            this._renderFlorist(orchid ? 'Orchids dispatched. +3 profile.' : 'Bouquet dispatched. +2 profile.');
        });
    }

    _renderIceRink(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">⛸️ Kallang Ice World — spins optional, dignity negotiable.</div>
            <button data-skate="1">⛸️ Skate session — SGD 20 (full stamina, +5 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('⛸️ Kallang Ice World SG', body);
        bind('[data-skate]', () => {
            if (!this._pay(20)) return this._renderIceRink('Session is SGD 20.');
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            try { this.game.gtaStandard?.heal?.(5); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 5); }
            this._notify('⛸️ ICE RINK', 'Only fell twice. Personal best.');
            this._save();
            this._renderIceRink('Skated. Full stamina restored.');
        });
    }

    _renderWindTunnel(msg = '') {
        const body = `<div style="margin-bottom:8px">🪂 Wind Tunnel — freefall, minus the falling out of the sky part.</div>
            <button data-fly="1">🪂 Flight session — SGD 45 (full stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🪂 Wind Tunnel SG', body);
        bind('[data-fly]', () => {
            if (!this._pay(45)) return this._renderWindTunnel('Session is SGD 45.');
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'flew indoors'); } catch (e) { /* ignore */ }
            this._notify('🪂 WIND TUNNEL', 'You flew. Legally, indoors, insured.');
            this._save();
            this._renderWindTunnel('Flight done. Full stamina.');
        });
    }

    _renderSnooker(msg = '') {
        const body = `<div style="margin-bottom:8px">🎱 Hippos Snooker — baize, chalk, and quiet hustling.</div>
            <button data-snooker="1">🎱 Table time — SGD 15 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎱 Hippos Snooker Hall SG', body);
        bind('[data-snooker]', () => {
            if (!this._pay(15)) return this._renderSnooker('Table is SGD 15.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'played snooker'); } catch (e) { /* ignore */ }
            this._notify('🎱 SNOOKER', 'Frame played. Cue sponsored by nobody.');
            this._save();
            this._renderSnooker('Frame done. +10 stamina.');
        });
    }

    _renderNightMarket(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏮 Pasar Malam — fairy lights, satay smoke, zero regrets.</div>
            <button data-stall="satay">🍢 Satay (10 sticks) — SGD 12 (+20 HP)</button>
            <button data-stall="teh">☕ Teh Tarik — SGD 4 (+20 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏮 Pasar Malam Night Market SG', body);
        bind('[data-stall]', (el) => {
            const satay = el.dataset.stall === 'satay';
            if (!this._pay(satay ? 12 : 4)) return this._renderNightMarket(`Need SGD ${satay ? 12 : 4}.`);
            const std = this.game.gtaStandard;
            if (satay) {
                try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                this._notify('🍢 SATAY', '+20 HP. Peanut sauce supremacy.');
                this._renderNightMarket('Satay eaten. +20 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 20);
                this._notify('☕ TEH TARIK', '+20 stamina. Frothy and fast.');
                this._renderNightMarket('Teh tarik finished. +20 stamina.');
            }
            this._save();
        });
    }

    _renderVinyl(msg = '') {
        const p = this.player;
        const owned = p?.vinyls || 0;
        const body = `<div style="margin-bottom:8px">🎵 Vinyl Records — crates of groove, prices of history. Owned: ${owned}</div>
            <button data-vinyl="buy">🎵 Buy LP — SGD 30 (+2 profile)</button>
            <button data-vinyl="listen">🎧 Listening booth — SGD 8 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎵 Vinyl Records SG', body);
        bind('[data-vinyl]', (el) => {
            if (el.dataset.vinyl === 'buy') {
                if (!this._pay(30)) return this._renderVinyl('Need SGD 30.');
                p.vinyls = (p.vinyls || 0) + 1;
                try { this.game.gtaVI?.profile?.add?.(2, 'bought vinyl'); } catch (e) { /* ignore */ }
                this._save();
                this._renderVinyl(`LP added (owned: ${p.vinyls}). Warm sound, warm heart.`);
            } else {
                if (!this._pay(8)) return this._renderVinyl('Booth is SGD 8.');
                try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
                this._save();
                this._renderVinyl('Listening session done. +10 stamina.');
            }
        });
    }

    _renderPerfume(msg = '') {
        const body = `<div style="margin-bottom:8px">🌸 Fragrance Atelier — blend a signature scent, leave unforgettable.</div>
            <button data-perfume="blend">🌸 Blend session — SGD 40 (+3 profile, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌸 Fragrance Atelier SG', body);
        bind('[data-perfume]', () => {
            if (!this._pay(40)) return this._renderPerfume('Session is SGD 40.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 5); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(3, 'blended a signature scent'); } catch (e) { /* ignore */ }
            this._notify('🌸 SIGNATURE SCENT', 'Now walk in and own rooms.');
            this._save();
            this._renderPerfume('Blended! +3 profile, +5 stamina. Smell expensive.');
        });
    }

    _renderDarts(msg = '') {
        const body = `<div style="margin-bottom:8px">🎯 Bulls & Barrels — 501, chalk, bragging rights.</div>
            <button data-darts="1">🎯 Board time — SGD 15 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎯 Bulls & Barrels Darts Bar SG', body);
        bind('[data-darts]', () => {
            if (!this._pay(15)) return this._renderDarts('Board is SGD 15.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'played darts'); } catch (e) { /* ignore */ }
            this._notify('🎯 DARTS', '180! (In your head, still counts.)');
            this._save();
            this._renderDarts('Game done. Bullseye energy +10 stamina.');
        });
    }

    _renderOmakase(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍣 Sakura Omakase — trust the chef, all 12 courses.</div>
            <button data-omakase="1">🍣 Omakase set — SGD 120 (+60 HP, +2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍣 Sakura Omakase SG', body);
        bind('[data-omakase]', () => {
            if (!this._pay(120)) return this._renderOmakase('Set is SGD 120.');
            try { this.game.gtaStandard?.heal?.(60); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 60); }
            try { this.game.gtaVI?.profile?.add?.(2, 'trusted the chef'); } catch (e) { /* ignore */ }
            this._notify('🍣 OMAKASE', '+60 HP. Worth every dollar, twice.');
            this._save();
            this._renderOmakase('Omakase complete. +60 HP.');
        });
    }

    _renderGraffiti(msg = '') {
        const colors = ['Hot Pink', 'Cyan Voltage', 'Taxi Yellow', 'Lime Riot', 'Ultraviolet'];
        const pick = colors[Math.floor(Math.random() * colors.length)];
        const body = `<div style="margin-bottom:8px">🎨 Graffiti Studio — legal walls, unlimited flair.</div>
            <button data-spray="1">🎨 Spray session (${pick}) — SGD 30 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎨 Graffiti Studio SG', body);
        bind('[data-spray]', () => {
            if (!this._pay(30)) return this._renderGraffiti('Session is SGD 30.');
            try { this.game.gtaVI?.profile?.add?.(2, 'painted the legal wall'); } catch (e) { /* ignore */ }
            this._notify('🎨 SPRAYED', `${pick} forever. The wall approves.`);
            this._save();
            this._renderGraffiti(`Sprayed in ${pick}. +2 profile.`);
        });
    }

    _renderShoeShine(msg = '') {
        const body = `<div style="margin-bottom:8px">👞 Shoe Shine Bar — mirror finish, old-school courtesy.</div>
            <button data-shine="1">👞 Full shine — SGD 10 (+1 profile, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('👞 Shoe Shine Bar SG', body);
        bind('[data-shine]', () => {
            if (!this._pay(10)) return this._renderShoeShine('Shine is SGD 10.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 5); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'got the mirror shine'); } catch (e) { /* ignore */ }
            this._notify('👞 SHINED', 'So glossy you can see your wanted level reflect.');
            this._save();
            this._renderShoeShine('Shined to a mirror. +1 profile.');
        });
    }

    _renderFortune(msg = '') {
        const fortunes = [
            'A red car brings unexpected money. (Drive the Lowrider.)',
            'Your lucky number is 8. Also your ERP bill.',
            'Beware a friend offering “one last job”.',
            'The void deck holds a secret. It always does.',
            'Smooth roads ahead, traffic light cooperating.',
            'A prawn finds you before you find it.',
        ];
        const pick = fortunes[Math.floor(Math.random() * fortunes.length)];
        const body = `<div style="margin-bottom:8px">🔮 Fortune Café — coffee strong, destiny stronger.</div>
            <button data-fortune="1">🔮 Reading — SGD 28 (+1 profile)</button>
            <div style="color:#fde68a;margin-top:6px;white-space:pre-wrap">${msg}</div>`;
        const bind = this._panel('🔮 Fortune Café SG', body);
        bind('[data-fortune]', () => {
            if (!this._pay(28)) return this._renderFortune('Reading is SGD 28.');
            try { this.game.gtaVI?.profile?.add?.(1, 'consulted the stars'); } catch (e) { /* ignore */ }
            this._save();
            this._renderFortune(`🔮 “${pick}”`);
        });
    }

    _renderPetGroom(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🛁 Pawsh Grooming — muddy paws in, runway models out. ${p?.petType ? `Companion with you: ${p.petType}.` : 'No companion adopted yet (Pet Lovers Centre).'}</div>
            <button data-groom="1" ${p?.petType ? '' : 'disabled style="opacity:.5"'}>🛁 Groom companion — SGD 35 (+1 profile, +10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🛁 Pawsh Pet Grooming SG', body);
        bind('[data-groom]', () => {
            if (!p?.petType) return this._renderPetGroom('Adopt a companion first (Pet Lovers Centre).');
            if (!this._pay(35)) return this._renderPetGroom('Groom is SGD 35.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'groomed the companion'); } catch (e) { /* ignore */ }
            this._notify('🛁 GROOMED', 'Your companion smells of lemongrass and confidence.');
            this._save();
            this._renderPetGroom('Groomed! +1 profile, +10 stamina.');
        });
    }

    _renderKarting(msg = '') {
        const body = `<div style="margin-bottom:8px">🏎️ Kartright — 200cc of pure consequence.</div>
            <button data-kart="1">🏎️ Race session — SGD 35 (full stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏎️ Kartright Indoor Karting SG', body);
        bind('[data-kart]', () => {
            if (!this._pay(35)) return this._renderKarting('Session is SGD 35.');
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'won the karting'); } catch (e) { /* ignore */ }
            this._notify('🏎️ KARTING', 'P1 (of 1 kart). Champion energy.');
            this._save();
            this._renderKarting('Session done. Full stamina.');
        });
    }

    _renderTeahouse(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍵 Teahouse by the Lake — slow water, slower breathing.</div>
            <button data-tea="1">🍵 Tea ceremony — SGD 25 (+15 HP, +10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍵 Teahouse by the Lake SG', body);
        bind('[data-tea]', () => {
            if (!this._pay(25)) return this._renderTeahouse('Ceremony is SGD 25.');
            try { this.game.gtaStandard?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            this._notify('🍵 TEA CEREMONY', 'Centre achieved. +15 HP, +10 stamina.');
            this._save();
            this._renderTeahouse('Ceremony complete. Serenity restored.');
        });
    }

    _renderRamen(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Ramen Bar — 18-hour broth, 18-second slurp.</div>
            <button data-ramen="tono">🍜 Tonkotsu bowl — SGD 16 (+30 HP)</button>
            <button data-ramen="shoyu">🍥 Shoyu bowl — SGD 13 (+15 HP, +10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Ramen Bar SG', body);
        bind('[data-ramen]', (el) => {
            const tono = el.dataset.ramen === 'tono';
            if (!this._pay(tono ? 16 : 13)) return this._renderRamen(`Need SGD ${tono ? 16 : 13}.`);
            const std = this.game.gtaStandard;
            if (tono) {
                try { std?.heal?.(30); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 30); }
                this._notify('🍜 TONKOTSU', '+30 HP. Broth hugs from inside.');
                this._renderRamen('Tonkotsu slurped. +30 HP.');
            } else {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍥 SHOYU', '+15 HP, +10 stamina. Light but mighty.');
                this._renderRamen('Shoyu slurped. +15 HP/+10 stamina.');
            }
            this._save();
        });
    }

    _renderBonsai(msg = '') {
        const p = this.player;
        const owned = p?.bonsai || 0;
        const body = `<div style="margin-bottom:8px">🌳 Bonsai Omiya — 40-year trees, lifelong projects. Owned: ${owned}</div>
            <button data-bonsai="1">🌳 Buy bonsai — SGD 60 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌳 Bonsai Omiya SG', body);
        bind('[data-bonsai]', () => {
            if (!this._pay(60)) return this._renderBonsai('Bonsai is SGD 60.');
            p.bonsai = (p.bonsai || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'adopted a bonsai'); } catch (e) { /* ignore */ }
            this._notify('🌳 BONSAI', 'Water it. Prune it. It outlives your crimes.');
            this._save();
            this._renderBonsai(`Bonsai adopted (owned: ${p.bonsai}). +2 profile.`);
        });
    }

    _renderArchery(msg = '') {
        const body = `<div style="margin-bottom:8px">🏹 ArrowZone — lanes, longbows, and quiet bragging.</div>
            <button data-archery="1">🏹 Lane session — SGD 18 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏹 ArrowZone Archery SG', body);
        bind('[data-archery]', () => {
            if (!this._pay(18)) return this._renderArchery('Lane is SGD 18.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'hit the gold'); } catch (e) { /* ignore */ }
            this._notify('🏹 ARCHERY', 'Three arrows, three bullseyes (allegedly).');
            this._save();
            this._renderArchery('Session done. Robin Hood energy.');
        });
    }

    _renderKineticSand(msg = '') {
        const body = `<div style="margin-bottom:8px">🏖️ Kinetic Sand Studio — mould it, slice it, ASMR it.</div>
            <button data-sand="1">🏖️ Sand session — SGD 22 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏖️ Kinetic Sand Studio SG', body);
        bind('[data-sand]', () => {
            if (!this._pay(22)) return this._renderKineticSand('Session is SGD 22.');
            try { this.game.gtaVI?.profile?.add?.(2, 'sculpted kinetic sand'); } catch (e) { /* ignore */ }
            this._notify('🏖️ SAND STUDIO', 'Castle built. Anxiety, sanded away.');
            this._save();
            this._renderKineticSand('Session done. +2 profile.');
        });
    }

    _renderCandle(msg = '') {
        const body = `<div style="margin-bottom:8px">🕯️ Candle Atelier — pour, scent, cure, glow.</div>
            <button data-candle="1">🕯️ Pour session — SGD 25 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🕯️ Candle Atelier SG', body);
        bind('[data-candle]', () => {
            if (!this._pay(25)) return this._renderCandle('Session is SGD 25.');
            try { this.game.gtaVI?.profile?.add?.(2, 'poured candles'); } catch (e) { /* ignore */ }
            this._notify('🕯️ CANDLE ATELIER', 'Hand-poured and emotionally stable.');
            this._save();
            this._renderCandle('Candle poured. +2 profile.');
        });
    }

    _renderTerrarium(msg = '') {
        const p = this.player;
        const owned = p?.terrariums || 0;
        const body = `<div style="margin-bottom:8px">🌿 Terrarium Workshop — tiny forests, big calm. Owned: ${owned}</div>
            <button data-terrarium="1">🌿 Build terrarium — SGD 35 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Terrarium Workshop SG', body);
        bind('[data-terrarium]', () => {
            if (!this._pay(35)) return this._renderTerrarium('Workshop is SGD 35.');
            p.terrariums = (p.terrariums || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'built a terrarium'); } catch (e) { /* ignore */ }
            this._notify('🌿 TERRARIUM', 'A forest that fits on your desk. Water weekly.');
            this._save();
            this._renderTerrarium(`Terrarium built (owned: ${p.terrariums}). +2 profile.`);
        });
    }

    _renderGlassblow(msg = '') {
        const body = `<div style="margin-bottom:8px">🔥 Glassblowing Studio — 1,200°C and one steady breath.</div>
            <button data-glass="1">🔥 Blow a vase — SGD 40 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🔥 Glassblowing Studio SG', body);
        bind('[data-glass]', () => {
            if (!this._pay(40)) return this._renderGlassblow('Session is SGD 40.');
            try { this.game.gtaVI?.profile?.add?.(2, 'blew glass'); } catch (e) { /* ignore */ }
            this._notify('🔥 GLASSBLOWING', 'Vase blown. Lungs: championship level.');
            this._save();
            this._renderGlassblow('Vase complete. +2 profile.');
        });
    }

    _renderSoap(msg = '') {
        const p = this.player;
        const owned = p?.soaps || 0;
        const body = `<div style="margin-bottom:8px">🧼 Soap Making Studio — cold process, warm hearts. Bars made: ${owned}</div>
            <button data-soap="1">🧼 Make soap — SGD 25 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧼 Soap Making Studio SG', body);
        bind('[data-soap]', () => {
            if (!this._pay(25)) return this._renderSoap('Session is SGD 25.');
            p.soaps = (p.soaps || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'made soap'); } catch (e) { /* ignore */ }
            this._notify('🧼 SOAP STUDIO', 'Saponification achieved. Smells lavender-ish.');
            this._save();
            this._renderSoap(`Soap cured (made: ${p.soaps}). +2 profile.`);
        });
    }

    _renderLeather(msg = '') {
        const p = this.player;
        const owned = p?.leatherGoods || 0;
        const body = `<div style="margin-bottom:8px">👜 Leather Workshop — wallets that outlive trends. Made: ${owned}</div>
            <button data-leather="1">👜 Craft a wallet — SGD 45 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('👜 Leather Workshop SG', body);
        bind('[data-leather]', () => {
            if (!this._pay(45)) return this._renderLeather('Session is SGD 45.');
            p.leatherGoods = (p.leatherGoods || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'crafted leather goods'); } catch (e) { /* ignore */ }
            this._notify('👜 LEATHERWORK', 'Hand-stitched. Smells like craftsmanship.');
            this._save();
            this._renderLeather(`Wallet stitched (made: ${p.leatherGoods}). +2 profile.`);
        });
    }

    _renderHoney(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍯 Honey Farm Shop — raw, local, golden.</div>
            <button data-honey="jar">🍯 Honey jar — SGD 18 (+20 HP)</button>
            <button data-honey="comb">🐝 Honeycomb — SGD 30 (+15 HP, +10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍯 Honey Farm Shop SG', body);
        bind('[data-honey]', (el) => {
            const comb = el.dataset.honey === 'comb';
            if (!this._pay(comb ? 30 : 18)) return this._renderHoney(`Need SGD ${comb ? 30 : 18}.`);
            const std = this.game.gtaStandard;
            if (comb) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🐝 HONEYCOMB', '+15 HP/+10 stamina. Bee-approved.');
                this._renderHoney('Honeycomb eaten. Golden hour internalised.');
            } else {
                try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                this._notify('🍯 HONEY JAR', '+20 HP. Sweet escape.');
                this._renderHoney('Honey jar enjoyed. +20 HP.');
            }
            this._save();
        });
    }

    _renderMacaron(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌸 Macaron Atelier — pastel perfection, Paris prices.</div>
            <button data-macaron="box">🎁 Box of 6 — SGD 24 (+20 HP)</button>
            <button data-macaron="tasting">🌸 Tasting flight — SGD 18 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌸 Macaron Atelier SG', body);
        bind('[data-macaron]', (el) => {
            const box = el.dataset.macaron === 'box';
            if (!this._pay(box ? 24 : 18)) return this._renderMacaron(`Need SGD ${box ? 24 : 18}.`);
            const std = this.game.gtaStandard;
            if (box) {
                try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                this._notify('🎁 MACARONS', '+20 HP. Pastel power.');
                this._renderMacaron('Box enjoyed. +20 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                try { this.game.gtaVI?.profile?.add?.(1, 'did a macaron tasting'); } catch (e) { /* ignore */ }
                this._notify('🌸 TASTING', '+10 stamina. Pistachio supremacy.');
                this._renderMacaron('Tasting done. +10 stamina.');
            }
            this._save();
        });
    }

    _renderKite(msg = '') {
        const p = this.player;
        const owned = p?.kites || 0;
        const body = `<div style="margin-bottom:8px">🪁 Kite Workshop — build it, fly it, lose it (briefly). Kites made: ${owned}</div>
            <button data-kite="1">🪁 Build a kite — SGD 20 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🪁 Kite Workshop SG', body);
        bind('[data-kite]', () => {
            if (!this._pay(20)) return this._renderKite('Workshop is SGD 20.');
            p.kites = (p.kites || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'built a kite'); } catch (e) { /* ignore */ }
            this._notify('🪁 KITE BUILT', 'Catches wind beautifully. Yours forever (probably).');
            this._save();
            this._renderKite(`Kite built (made: ${p.kites}). +2 profile.`);
        });
    }

    _renderAxe(msg = '') {
        const body = `<div style="margin-bottom:8px">🪓 Axe Throwing — lumberjack cosplay, licensed.</div>
            <button data-axe="1">🪓 Lane session — SGD 20 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🪓 Axe Throwing SG', body);
        bind('[data-axe]', () => {
            if (!this._pay(20)) return this._renderAxe('Lane is SGD 20.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'threw axes'); } catch (e) { /* ignore */ }
            this._notify('🪓 AXE THROWING', 'Bullseye-ish. The log fears you now.');
            this._save();
            this._renderAxe('Session done. +10 stamina.');
        });
    }

    _renderHotpot(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍲 Hotpot Buffet — all-you-can-eat, all-you-can-sweat.</div>
            <button data-hotpot="1">🍲 Buffet — SGD 22 (+40 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍲 Hotpot Buffet SG', body);
        bind('[data-hotpot]', () => {
            if (!this._pay(22)) return this._renderHotpot('Buffet is SGD 22.');
            try { this.game.gtaStandard?.heal?.(40); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 40); }
            this._notify('🍲 HOTPOT', '+40 HP. Broth level: unreasonably high.');
            this._save();
            this._renderHotpot('Buffet conquered. +40 HP.');
        });
    }

    _renderVolleyball(msg = '') {
        const body = `<div style="margin-bottom:8px">🏐 Beach Volleyball — sand in places sand should never be.</div>
            <button data-volley="1">🏐 Court session — SGD 15 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏐 Beach Volleyball Court SG', body);
        bind('[data-volley]', () => {
            if (!this._pay(15)) return this._renderVolleyball('Court is SGD 15.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'played beach volleyball'); } catch (e) { /* ignore */ }
            this._notify('🏐 VOLLEYBALL', 'Spiked it. Sand everywhere. Worth it.');
            this._save();
            this._renderVolleyball('Match done. +10 stamina.');
        });
    }

    _renderBakery(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🧁 Heritage Bakery — kaya puffs since forever.</div>
            <button data-bakery="kueh">🧁 Kueh box — SGD 10 (+20 HP)</button>
            <button data-bakery="bun">🍞 Curry bun — SGD 6 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧁 Heritage Bakery SG', body);
        bind('[data-bakery]', (el) => {
            const kueh = el.dataset.bakery === 'kueh';
            if (!this._pay(kueh ? 10 : 6)) return this._renderBakery(`Need SGD ${kueh ? 10 : 6}.`);
            const std = this.game.gtaStandard;
            if (kueh) {
                try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                this._notify('🧁 KUEH BOX', '+20 HP. Coconuty salvation.');
                this._renderBakery('Kueh box eaten. +20 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍞 CURRY BUN', '+10 HP/+5 stamina. Warm hug, edible.');
                this._renderBakery('Curry bun eaten.');
            }
            this._save();
        });
    }

    _renderFloorball(msg = '') {
        const body = `<div style="margin-bottom:8px">🏑 Floorball Arena — indoor hockey, zero ice.</div>
            <button data-floorball="1">🏑 Match session — SGD 15 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏑 Floorball Arena SG', body);
        bind('[data-floorball]', () => {
            if (!this._pay(15)) return this._renderFloorball('Session is SGD 15.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'played floorball'); } catch (e) { /* ignore */ }
            this._notify('🏑 FLOORBALL', 'Hat-trick (of bruises). +10 stamina.');
            this._save();
            this._renderFloorball('Match done. +10 stamina.');
        });
    }

    _renderDonuts(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍩 Doughnut Lab — glazed, sprinkled, unapologetic.</div>
            <button data-donut="box">🍩 Box of 3 — SGD 12 (+15 HP)</button>
            <button data-donut="single">🍩 Single ring — SGD 5 (+5 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍩 Doughnut Lab SG', body);
        bind('[data-donut]', (el) => {
            const box = el.dataset.donut === 'box';
            if (!this._pay(box ? 12 : 5)) return this._renderDonuts(`Need SGD ${box ? 12 : 5}.`);
            const std = this.game.gtaStandard;
            if (box) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                this._notify('🍩 DONUTS', '+15 HP. Sprinkles are a food group now.');
                this._renderDonuts('Box devoured. +15 HP.');
            } else {
                try { std?.heal?.(5); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 5); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍩 SINGLE RING', '+5 HP/+5 stamina. Restraint: failed.');
                this._renderDonuts('Single ring eaten.');
            }
            this._save();
        });
    }

    _renderFutsal(msg = '') {
        const body = `<div style="margin-bottom:8px">⚽ Futsal Arena — five-a-side, full-throttle.</div>
            <button data-futsal="1">⚽ Pitch booking — SGD 15 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('⚽ Futsal Arena SG', body);
        bind('[data-futsal]', () => {
            if (!this._pay(15)) return this._renderFutsal('Pitch is SGD 15.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'played futsal'); } catch (e) { /* ignore */ }
            this._notify('⚽ FUTSAL', 'Top bins. Shin pads earned their keep.');
            this._save();
            this._renderFutsal('Match played. +10 stamina.');
        });
    }

    _renderMochi(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍡 Mochi Lab — pillows you can eat.</div>
            <button data-mochi="trio">🍡 Mochi trio — SGD 12 (+15 HP)</button>
            <button data-mochi="single">🍡 Single mochi — SGD 5 (+5 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍡 Mochi Lab SG', body);
        bind('[data-mochi]', (el) => {
            const trio = el.dataset.mochi === 'trio';
            if (!this._pay(trio ? 12 : 5)) return this._renderMochi(`Need SGD ${trio ? 12 : 5}.`);
            const std = this.game.gtaStandard;
            if (trio) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                this._notify('🍡 MOCHI TRIO', '+15 HP. Pillow physics, edible edition.');
                this._renderMochi('Trio eaten. +15 HP.');
            } else {
                try { std?.heal?.(5); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 5); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍡 MOCHI', '+5 HP/+5 stamina. One is never enough.');
                this._renderMochi('Single mochi eaten.');
            }
            this._save();
        });
    }

    _renderMiniGolf(msg = '') {
        const body = `<div style="margin-bottom:8px">⛳ Glow Mini Golf — neon greens, questionable physics.</div>
            <button data-golf="1">⛳ Round of 18 — SGD 18 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('⛳ Glow Mini Golf SG', body);
        bind('[data-golf]', () => {
            if (!this._pay(18)) return this._renderMiniGolf('Round is SGD 18.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'aced mini golf'); } catch (e) { /* ignore */ }
            this._notify('⛳ MINI GOLF', 'Hole in one (the ball counts it).');
            this._save();
            this._renderMiniGolf('Round complete. +10 stamina.');
        });
    }

    _renderCheese(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🧀 The Cheese Bar — wheels, wedges, wine-adjacent energy.</div>
            <button data-cheese="board">🧀 Tasting board — SGD 28 (+20 HP)</button>
            <button data-cheese="wheel">🧀 Mini wheel — SGD 22 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧀 The Cheese Bar SG', body);
        bind('[data-cheese]', (el) => {
            const board = el.dataset.cheese === 'board';
            if (!this._pay(board ? 28 : 22)) return this._renderCheese(`Need SGD ${board ? 28 : 22}.`);
            if (board) {
                try { this.game.gtaStandard?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                this._notify('🧀 TASTING BOARD', '+20 HP. Aged like your priors.');
                this._renderCheese('Board devoured. +20 HP.');
            } else {
                try { this.game.gtaVI?.profile?.add?.(2, 'bought a cheese wheel'); } catch (e) { /* ignore */ }
                this._notify('🧀 MINI WHEEL', 'A wheel of your very own. Roll with it.');
                this._renderCheese('Mini wheel acquired. +2 profile.');
            }
            this._save();
        });
    }

    _renderChocolate(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍫 Chocolate Factory — tempering since 1987.</div>
            <button data-choc="tour">🍫 Factory tour + tasting — SGD 20 (+10 HP, +1 profile)</button>
            <button data-choc="bar">🍫 Truffle bar — SGD 12 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍫 Chocolate Factory SG', body);
        bind('[data-choc]', (el) => {
            const tour = el.dataset.choc === 'tour';
            if (!this._pay(tour ? 20 : 12)) return this._renderChocolate(`Need SGD ${tour ? 20 : 12}.`);
            const std = this.game.gtaStandard;
            try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
            if (tour) try { this.game.gtaVI?.profile?.add?.(1, 'toured the chocolate factory'); } catch (e) { /* ignore */ }
            this._notify('🍫 CHOCOLATE', tour ? 'Tour + tastings. Golden ticket energy.' : 'Truffle acquired. +10 HP.');
            this._save();
            this._renderChocolate(tour ? 'Tour done. +10 HP, +1 profile.' : 'Truffle eaten. +10 HP.');
        });
    }

    _renderIceBath(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🧊 Ice Bath Recovery — 8°C of character building.</div>
            <button data-icebath="1">🧊 Plunge session — SGD 30 (full stamina, +20 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧊 Ice Bath Recovery SG', body);
        bind('[data-icebath]', () => {
            if (!this._pay(30)) return this._renderIceBath('Session is SGD 30.');
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            try { this.game.gtaStandard?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
            this._notify('🧊 ICE BATH', 'Awake beyond awake. Legs: brand new.');
            this._save();
            this._renderIceBath('Plunge complete. Full stamina, +20 HP.');
        });
    }

    _rerollFlea(names) {
        this._fleaCurrent = { name: names[Math.floor(Math.random() * names.length)], price: 80 + Math.floor(Math.random() * 120) };
        return this._fleaCurrent;
    }

    _renderFlea(msg = '') {
        const p = this.player;
        const names = ['Rotary phone', 'Film camera', 'Vinyl player', 'Porcelain vase', 'Retro radio', 'Typewriter'];
        if (!this._fleaCurrent) this._rerollFlea(names);
        const cur = this._fleaCurrent;
        const held = p?.flea || null;
        const heldVal = held ? Math.floor(held.price * (1 + Math.min(0.5, ((Date.now() - held.boughtAt) / 60000) * 0.02))) : 0;
        const body = `<div style="margin-bottom:8px">🏺 Flea Market — treasures appreciate ~2%/min (cap +50%).</div>
            <div style="margin-bottom:6px">Stall: <b>${cur.name}</b> — SGD ${cur.price} ${held ? '' : `<button data-flea="buy">Buy</button>`}</div>
            <div style="margin-bottom:6px">You hold: <b>${held ? `${held.name} (≈ SGD ${heldVal})` : 'nothing'}</b> ${held ? `<button data-flea="sell">Sell (≈ SGD ${heldVal})</button>` : ''}</div>
            <button data-flea="reroll">🔀 Stall restock (free)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏺 Flea Market SG', body);
        bind('[data-flea]', (el) => {
            const op = el.dataset.flea;
            if (op === 'reroll') {
                this._rerollFlea(names);
                return this._renderFlea(`Fresh find: ${this._fleaCurrent.name} — SGD ${this._fleaCurrent.price}.`);
            }
            if (op === 'buy') {
                if (p.flea) return this._renderFlea('Hands full — sell your current find first.');
                const item = this._fleaCurrent;
                if (!this._pay(item.price)) return this._renderFlea(`Need SGD ${item.price}.`);
                p.flea = { name: item.name, price: item.price, boughtAt: Date.now() };
                this._rerollFlea(names);
                this._notify('🏺 FLEA FIND', `${item.name} acquired for SGD ${item.price}.`);
                this._save();
                return this._renderFlea(`Bought ${item.name}. Let it appreciate…`);
            }
            if (op === 'sell') {
                if (!p.flea) return this._renderFlea('Nothing to sell.');
                const val = Math.floor(p.flea.price * (1 + Math.min(0.5, ((Date.now() - p.flea.boughtAt) / 60000) * 0.02)));
                const nm = p.flea.name;
                p.flea = null;
                p.money = (p.money || 0) + val;
                try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
                this._notify('🏺 FLEA SOLD', `${nm} sold for SGD ${val}.`);
                this._save();
                return this._renderFlea(`Sold ${nm} for SGD ${val}.`);
            }
        });
    }

    _renderPrata(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🫓 Prata House — crispy, buttery, non-negotiable.</div>
            <button data-prata="kosong">🫓 Prata kosong — SGD 4 (+10 HP)</button>
            <button data-prata="egg">🥚 Egg prata — SGD 7 (+25 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🫓 Prata House SG', body);
        bind('[data-prata]', (el) => {
            const egg = el.dataset.prata === 'egg';
            if (!this._pay(egg ? 7 : 4)) return this._renderPrata(`Need SGD ${egg ? 7 : 4}.`);
            const std = this.game.gtaStandard;
            if (egg) {
                try { std?.heal?.(25); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 25); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🥚 EGG PRATA', '+25 HP/+5 stamina. Crispy edges achieved.');
                this._renderPrata('Egg prata devoured. +25 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🫓 PRATA KOSONG', '+10 HP. Curry river, please.');
                this._renderPrata('Kosong eaten. +10 HP.');
            }
            this._save();
        });
    }

    _renderDurian(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🦔 Durian Stall — king of fruits, banned from two hotels.</div>
            <button data-durian="maoshan">👑 Mao Shan Wang — SGD 15 (+25 HP)</button>
            <button data-durian="d24">🫒 D24 — SGD 10 (+12 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🦔 Durian Stall SG', body);
        bind('[data-durian]', (el) => {
            const king = el.dataset.durian === 'maoshan';
            if (!this._pay(king ? 15 : 10)) return this._renderDurian(`Need SGD ${king ? 15 : 10}.`);
            const std = this.game.gtaStandard;
            if (king) {
                try { std?.heal?.(25); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 25); }
                this._notify('👑 MAO SHAN WANG', '+25 HP. Royalty, custard division.');
                this._renderDurian('Mao Shan Wang eaten. +25 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🫒 D24', '+12 HP/+5 stamina. Bittersweet glory.');
                this._renderDurian('D24 eaten.');
            }
            this._save();
        });
    }

    _renderGramophone(msg = '') {
        const body = `<div style="margin-bottom:8px">🎺 Gramophone Café — crackle, warmth, zero skips.</div>
            <button data-gramo="1">🎺 Listening session — SGD 10 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎺 Gramophone Café SG', body);
        bind('[data-gramo]', () => {
            if (!this._pay(10)) return this._renderGramophone('Session is SGD 10.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'listened to the gramophone'); } catch (e) { /* ignore */ }
            this._notify('🎺 GRAMOPHONE', 'Side A complete. Soul: restored.');
            this._save();
            this._renderGramophone('Session done. +10 stamina.');
        });
    }

    _renderRooftopCinema(msg = '') {
        const body = `<div style="margin-bottom:8px">🎬 Rooftop Cinema — stars above, stars on screen.</div>
            <button data-cinema="1">🎬 Evening screening — SGD 15 (full stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎬 Rooftop Cinema SG', body);
        bind('[data-cinema]', () => {
            if (!this._pay(15)) return this._renderRooftopCinema('Ticket is SGD 15.');
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'watched rooftop cinema'); } catch (e) { /* ignore */ }
            this._notify('🎬 ROOFTOP CINEMA', 'Intermission naps: elite-tier.');
            this._save();
            this._renderRooftopCinema('Screening done. Full stamina.');
        });
    }

    _renderPettingZoo(msg = '') {
        const p = this.player;
        const visits = p?.zooVisits || 0;
        const body = `<div style="margin-bottom:8px">🐐 Petting Zoo Café — goats, guineas, and decaf lattes. Visits: ${visits}</div>
            <button data-zoo="1">🐐 Feed session — SGD 12 (+10 HP, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🐐 Petting Zoo Café SG', body);
        bind('[data-zoo]', () => {
            if (!this._pay(12)) return this._renderPettingZoo('Session is SGD 12.');
            p.zooVisits = (p.zooVisits || 0) + 1;
            try { this.game.gtaStandard?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
            try { this.game.gtaVI?.profile?.add?.(1, 'fed the goats'); } catch (e) { /* ignore */ }
            this._notify('🐐 PETTING ZOO', 'Goat approved. +10 HP.');
            this._save();
            this._renderPettingZoo(`Fed the animals (visits: ${p.zooVisits}). +10 HP.`);
        });
    }

    _renderBubbleFootball(msg = '') {
        const body = `<div style="margin-bottom:8px">⚽ Bubble Football — human bowling, but sport.</div>
            <button data-bubble="1">⚽ Match session — SGD 18 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('⚽ Bubble Football SG', body);
        bind('[data-bubble]', () => {
            if (!this._pay(18)) return this._renderBubbleFootball('Session is SGD 18.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'played bubble football'); } catch (e) { /* ignore */ }
            this._notify('⚽ BUBBLE FOOTBALL', 'Bounced, rolled, scored. Champion.');
            this._save();
            this._renderBubbleFootball('Match done. +10 stamina.');
        });
    }

    _renderWaffle(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🧇 Waffle House — grid-ironed happiness.</div>
            <button data-waffle="kaya">🧇 Kaya waffle — SGD 11 (+20 HP)</button>
            <button data-waffle="icecream">🍨 Waffle + ice cream — SGD 14 (+15 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧇 Waffle House SG', body);
        bind('[data-waffle]', (el) => {
            const ice = el.dataset.waffle === 'icecream';
            if (!this._pay(ice ? 14 : 11)) return this._renderWaffle(`Need SGD ${ice ? 14 : 11}.`);
            const std = this.game.gtaStandard;
            if (ice) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍨 WAFFLE + ICE CREAM', '+15 HP/+5 stamina. Hot meets cold meets you.');
                this._renderWaffle('Waffle + ice cream eaten.');
            } else {
                try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                this._notify('🧇 KAYA WAFFLE', '+20 HP. Grid lines of joy.');
                this._renderWaffle('Kaya waffle eaten. +20 HP.');
            }
            this._save();
        });
    }

    _renderBungee(msg = '') {
        const body = `<div style="margin-bottom:8px">🎢 Bungee Tower — scream at 40 km/h, bounce at heart rates.</div>
            <button data-bungee="1">🎢 Jump session — SGD 30 (full stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎢 Bungee Tower SG', body);
        bind('[data-bungee]', () => {
            if (!this._pay(30)) return this._renderBungee('Jump is SGD 30.');
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'jumped off a tower'); } catch (e) { /* ignore */ }
            this._notify('🎢 BUNGEE', 'Airborne. Screamed in two languages.');
            this._save();
            this._renderBungee('Jump done. Full stamina restored.');
        });
    }

    _renderChurros(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍫 Churros Stand — cinnamon sugar dragnet.</div>
            <button data-churros="box">🍫 Churros box — SGD 8 (+15 HP)</button>
            <button data-churros="dip">🍫 Churros + chocolate dip — SGD 11 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍫 Churros Stand SG', body);
        bind('[data-churros]', (el) => {
            const dip = el.dataset.churros === 'dip';
            if (!this._pay(dip ? 11 : 8)) return this._renderChurros(`Need SGD ${dip ? 11 : 8}.`);
            const std = this.game.gtaStandard;
            if (dip) {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍫 CHURROS + DIP', '+10 HP/+5 stamina. Chocolate emergency handled.');
                this._renderChurros('Churros + dip eaten.');
            } else {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                this._notify('🍫 CHURROS', '+15 HP. Cinnamon coating: industrial grade.');
                this._renderChurros('Churros box eaten. +15 HP.');
            }
            this._save();
        });
    }

    _renderLaserTag(msg = '') {
        const body = `<div style="margin-bottom:8px">🔫 Laser Tag Arena — pew pew, legally.</div>
            <button data-lasertag="1">🔫 Match session — SGD 18 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🔫 Laser Tag Arena SG', body);
        bind('[data-lasertag]', () => {
            if (!this._pay(18)) return this._renderLaserTag('Match is SGD 18.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'won laser tag'); } catch (e) { /* ignore */ }
            this._notify('🔫 LASER TAG', 'Top fragger. The sensor vest fears you.');
            this._save();
            this._renderLaserTag('Match done. +10 stamina.');
        });
    }

    _renderPancakes(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🥞 Pancake House — stacks on stacks.</div>
            <button data-pancakes="kaya">🥞 Kaya pancake set — SGD 9 (+12 HP)</button>
            <button data-pancakes="banana">🍌 Banana choc stack — SGD 13 (+20 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🥞 Pancake House SG', body);
        bind('[data-pancakes]', (el) => {
            const banana = el.dataset.pancakes === 'banana';
            if (!this._pay(banana ? 13 : 9)) return this._renderPancakes(`Need SGD ${banana ? 13 : 9}.`);
            const std = this.game.gtaStandard;
            if (banana) {
                try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍌 BANANA CHOC STACK', '+20 HP/+5 stamina. Syrup river achieved.');
                this._renderPancakes('Banana choc stack eaten.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🥞 KAYA PANCAKE', '+12 HP. Crispy-edged nostalgia.');
                this._renderPancakes('Kaya pancake eaten. +12 HP.');
            }
            this._save();
        });
    }

    _renderFloatTank(msg = '') {
        const body = `<div style="margin-bottom:8px">🧊 Float Tank Studio — zero gravity, zero notifications.</div>
            <button data-float="1">🧊 Float session — SGD 40 (full stamina, +20 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧊 Float Tank Studio SG', body);
        bind('[data-float]', () => {
            if (!this._pay(40)) return this._renderFloatTank('Session is SGD 40.');
            try { this.game.gtaStandard.stamina = 100; } catch (e) { /* ignore */ }
            try { this.game.gtaStandard?.heal?.(20); } catch (e) { const p = this.player; if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
            this._notify('🧊 FLOAT TANK', 'Profoundly buoyant. Legs: renewed.');
            this._save();
            this._renderFloatTank('Float done. Full stamina, +20 HP.');
        });
    }

    _renderHerbal(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Herbal Medicine Hall — traditional tonics, modern snap.</div>
            <button data-herbal="tonic">🌿 Ginseng tonic — SGD 15 (+25 HP)</button>
            <button data-herbal="tea">🍵 Herbal tea course — SGD 12 (+10 HP, +10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Herbal Medicine Hall SG', body);
        bind('[data-herbal]', (el) => {
            const tea = el.dataset.herbal === 'tea';
            if (!this._pay(tea ? 12 : 15)) return this._renderHerbal(`Need SGD ${tea ? 12 : 15}.`);
            const std = this.game.gtaStandard;
            if (tea) {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 HERBAL TEA', '+10 HP/+10 stamina. Bitter, then better.');
                this._renderHerbal('Tea course complete.');
            } else {
                try { std?.heal?.(25); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 25); }
                this._notify('🌿 GINSENG TONIC', '+25 HP. Root power.');
                this._renderHerbal('Tonic taken. +25 HP.');
            }
            this._save();
        });
    }

    _renderBubblePop(msg = '') {
        const body = `<div style="margin-bottom:8px">🫧 Bubble Pop Hall — industrial-grade satisfaction.</div>
            <button data-bubblepop="1">🫧 Pop session — SGD 8 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🫧 Bubble Pop Hall SG', body);
        bind('[data-bubblepop]', () => {
            if (!this._pay(8)) return this._renderBubblePop('Session is SGD 8.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            this._notify('🫧 BUBBLE POP', 'Every bubble. Every single one. Peace.');
            this._save();
            this._renderBubblePop('All popped. +10 stamina.');
        });
    }

    _renderJournal(msg = '') {
        const p = this.player;
        const entries = p?.journalEntries || 0;
        const body = `<div style="margin-bottom:8px">📓 Journaling Café — prompts, pens, and permission to overshare. Entries: ${entries}</div>
            <button data-journal="1">📓 Guided session — SGD 12 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('📓 Journaling Café SG', body);
        bind('[data-journal]', () => {
            if (!this._pay(12)) return this._renderJournal('Session is SGD 12.');
            p.journalEntries = (p.journalEntries || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'journaled it out'); } catch (e) { /* ignore */ }
            this._notify('📓 JOURNALING', 'Dear diary, today we did crimes (allegedly).');
            this._save();
            this._renderJournal(`Entry written (total: ${p.journalEntries}). +2 profile.`);
        });
    }

    _renderSnowCity(msg = '') {
        const body = `<div style="margin-bottom:8px">⛷️ Snow City — winter, minus the winter.</div>
            <button data-snow="1">⛷️ Ski session — SGD 25 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('⛷️ Snow City SG', body);
        bind('[data-snow]', () => {
            if (!this._pay(25)) return this._renderSnowCity('Session is SGD 25.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'skied indoors'); } catch (e) { /* ignore */ }
            this._notify('⛷️ SNOW CITY', 'Fell 4 times. Worth every bruise.');
            this._save();
            this._renderSnowCity('Session done. +10 stamina.');
        });
    }

    _renderIceKacang(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍧 Ice Kacang Stall — shaved ice, maximum syrup.</div>
            <button data-kacang="special">🍧 Special ice kacang — SGD 6 (+15 HP)</button>
            <button data-kacang="plain">🍧 Plain shaved ice — SGD 3 (+5 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍧 Ice Kacang Stall SG', body);
        bind('[data-kacang]', (el) => {
            const special = el.dataset.kacang === 'special';
            if (!this._pay(special ? 6 : 3)) return this._renderIceKacang(`Need SGD ${special ? 6 : 3}.`);
            const std = this.game.gtaStandard;
            if (special) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                this._notify('🍧 ICE KACANG', '+15 HP. Brain freeze: briefly victorious.');
                this._renderIceKacang('Special eaten. +15 HP.');
            } else {
                try { std?.heal?.(5); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 5); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍧 SHAVED ICE', '+5 HP/+5 stamina. Simple pleasures.');
                this._renderIceKacang('Plain ice enjoyed.');
            }
            this._save();
        });
    }

    _renderCeramic(msg = '') {
        const p = this.player;
        const owned = p?.ceramics || 0;
        const body = `<div style="margin-bottom:8px">🎨 Ceramic Painting Studio — glazed-to-order masterpieces. Painted: ${owned}</div>
            <button data-ceramic="1">🎨 Painting session — SGD 28 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎨 Ceramic Painting Studio SG', body);
        bind('[data-ceramic]', () => {
            if (!this._pay(28)) return this._renderCeramic('Session is SGD 28.');
            p.ceramics = (p.ceramics || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'painted ceramics'); } catch (e) { /* ignore */ }
            this._notify('🎨 CERAMICS', 'Kiln-bound and beautiful. Dishwasher-proof legend.');
            this._save();
            this._renderCeramic(`Piece fired (painted: ${p.ceramics}). +2 profile.`);
        });
    }

    _renderSushiClass(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍣 Sushi Making Class — roll like a pro, eat like a critic.</div>
            <button data-sushiclass="1">🍣 Hands-on class — SGD 35 (+20 HP, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍣 Sushi Making Class SG', body);
        bind('[data-sushiclass]', () => {
            if (!this._pay(35)) return this._renderSushiClass('Class is SGD 35.');
            try { this.game.gtaStandard?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
            try { this.game.gtaVI?.profile?.add?.(1, 'learned sushi making'); } catch (e) { /* ignore */ }
            this._notify('🍣 SUSHI CLASS', 'Omakase-grade rolls, self-made. +20 HP.');
            this._save();
            this._renderSushiClass('Class complete. +20 HP, +1 profile.');
        });
    }

    _renderAroma(msg = '') {
        const body = `<div style="margin-bottom:8px">🪻 Aromatherapy Studio — lavender levels: therapeutic.</div>
            <button data-aroma="1">🪻 Massage session — SGD 30 (+15 HP, +10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🪻 Aromatherapy Studio SG', body);
        bind('[data-aroma]', () => {
            if (!this._pay(30)) return this._renderAroma('Session is SGD 30.');
            try { this.game.gtaStandard?.heal?.(15); } catch (e) { const p = this.player; if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            this._notify('🪻 AROMATHERAPY', 'Shoulders down two inches. Zen achieved.');
            this._save();
            this._renderAroma('Massage done. +15 HP, +10 stamina.');
        });
    }

    _renderTakoyaki(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🐙 Takoyaki Stand — molten octopus balls of joy.</div>
            <button data-takoyaki="box">🐙 Takoyaki box (8 pc) — SGD 9 (+18 HP)</button>
            <button data-takoyaki="single">🐙 Single ball — SGD 3 (+5 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🐙 Takoyaki Stand SG', body);
        bind('[data-takoyaki]', (el) => {
            const box = el.dataset.takoyaki === 'box';
            if (!this._pay(box ? 9 : 3)) return this._renderTakoyaki(`Need SGD ${box ? 9 : 3}.`);
            try { this.game.gtaStandard?.heal?.(box ? 18 : 5); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + (box ? 18 : 5)); }
            this._notify('🐙 TAKOYAKI', box ? '+18 HP. Molten centre, embrace it.' : '+5 HP. Third degree delicious.');
            this._save();
            this._renderTakoyaki(box ? 'Box eaten. +18 HP.' : 'Single ball eaten. +5 HP.');
        });
    }

    _renderSkatepark(msg = '') {
        const body = `<div style="margin-bottom:8px">🛹 Skate Park — kickflip your worries away.</div>
            <button data-skatepark="1">🛹 Park session — SGD 15 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🛹 Skate Park SG', body);
        bind('[data-skatepark]', () => {
            if (!this._pay(15)) return this._renderSkatepark('Session is SGD 15.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'landed a kickflip'); } catch (e) { /* ignore */ }
            this._notify('🛹 SKATE PARK', 'Landed it first try (nobody saw).');
            this._save();
            this._renderSkatepark('Session done. +10 stamina.');
        });
    }

    _renderTauHuay(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍮 Tau Huay Stall — silky beancurd, heritage-grade.</div>
            <button data-tauhuay="ginger">🍮 Ginger tau huay — SGD 6 (+12 HP)</button>
            <button data-tauhuay="plain">🍮 Plain tau huay — SGD 3 (+5 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍮 Tau Huay Stall SG', body);
        bind('[data-tauhuay]', (el) => {
            const ginger = el.dataset.tauhuay === 'ginger';
            if (!this._pay(ginger ? 6 : 3)) return this._renderTauHuay(`Need SGD ${ginger ? 6 : 3}.`);
            const std = this.game.gtaStandard;
            if (ginger) {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍮 GINGER TAU HUAY', '+12 HP. Warmth with a kick.');
                this._renderTauHuay('Ginger tau huay eaten. +12 HP.');
            } else {
                try { std?.heal?.(5); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 5); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍮 PLAIN TAU HUAY', '+5 HP/+5 stamina. Quiet comfort.');
                this._renderTauHuay('Plain tau huay eaten.');
            }
            this._save();
        });
    }

    _renderCatCafe(msg = '') {
        const p = this.player;
        const visits = p?.catVisits || 0;
        const body = `<div style="margin-bottom:8px">🐱 Cat Café — resident cats, zero responsibilities. Visits: ${visits}</div>
            <button data-catcafe="1">🐱 Cuddle session — SGD 15 (+1 profile, +10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🐱 Cat Café SG', body);
        bind('[data-catcafe]', () => {
            if (!this._pay(15)) return this._renderCatCafe('Session is SGD 15.');
            p.catVisits = (p.catVisits || 0) + 1;
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'cuddled café cats'); } catch (e) { /* ignore */ }
            this._notify('🐱 CAT CAFÉ', 'Purified by purrs. +10 stamina.');
            this._save();
            this._renderCatCafe(`Cuddled (visits: ${p.catVisits}). +10 stamina.`);
        });
    }

    _renderSmoothie(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🥤 Smoothie Bar — blended greens, visible virtue.</div>
            <button data-smoothie="green">🥬 Green detox — SGD 7 (+12 HP)</button>
            <button data-smoothie="berry">🍓 Berry blast — SGD 8 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🥤 Smoothie Bar SG', body);
        bind('[data-smoothie]', (el) => {
            const berry = el.dataset.smoothie === 'berry';
            if (!this._pay(berry ? 8 : 7)) return this._renderSmoothie(`Need SGD ${berry ? 8 : 7}.`);
            const std = this.game.gtaStandard;
            if (berry) {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍓 BERRY BLAST', '+10 HP/+5 stamina. Antioxidant overdrive.');
                this._renderSmoothie('Berry blast downed.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🥬 GREEN DETOX', '+12 HP. Tastes like a reset button.');
                this._renderSmoothie('Green detox downed. +12 HP.');
            }
            this._save();
        });
    }

    _renderToyShop(msg = '') {
        const p = this.player;
        const owned = p?.toys || 0;
        const body = `<div style="margin-bottom:8px">🧸 Heritage Toy Shop — tin wind-ups and memories. Owned: ${owned}</div>
            <button data-toy="1">🧸 Buy vintage toy — SGD 35 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧸 Heritage Toy Shop SG', body);
        bind('[data-toy]', () => {
            if (!this._pay(35)) return this._renderToyShop('Toy is SGD 35.');
            p.toys = (p.toys || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'bought a vintage toy'); } catch (e) { /* ignore */ }
            this._notify('🧸 TOY BOUGHT', 'Wind it up. Childhood, rebooted.');
            this._save();
            this._renderToyShop(`Toy acquired (owned: ${p.toys}). +2 profile.`);
        });
    }

    _renderPastaClass(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍝 Pasta Making Class — flour everywhere, shame nowhere.</div>
            <button data-pastaclass="1">🍝 Hands-on class — SGD 30 (+15 HP, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍝 Pasta Making Class SG', body);
        bind('[data-pastaclass]', () => {
            if (!this._pay(30)) return this._renderPastaClass('Class is SGD 30.');
            try { this.game.gtaStandard?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
            try { this.game.gtaVI?.profile?.add?.(1, 'handmade pasta'); } catch (e) { /* ignore */ }
            this._notify('🍝 PASTA CLASS', 'Fresh tagliatelle, zero regrets. +15 HP.');
            this._save();
            this._renderPastaClass('Class complete. +15 HP, +1 profile.');
        });
    }

    _renderFishSpa(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🐟 Fish Spa — tiny dentists, premium tickles.</div>
            <button data-fishspa="1">🐟 Foot spa session — SGD 20 (+15 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🐟 Fish Spa SG', body);
        bind('[data-fishspa]', () => {
            if (!this._pay(20)) return this._renderFishSpa('Session is SGD 20.');
            try { this.game.gtaStandard?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 5); } catch (e) { /* ignore */ }
            this._notify('🐟 FISH SPA', 'Nibbled to renewal. +15 HP.');
            this._save();
            this._renderFishSpa('Session done. +15 HP.');
        });
    }

    _renderBirdsong(msg = '') {
        const body = `<div style="margin-bottom:8px">🐦 Birdsong Café — dawn chorus, all day.</div>
            <button data-birdsong="1">🐦 Listening session — SGD 8 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🐦 Birdsong Café SG', body);
        bind('[data-birdsong]', () => {
            if (!this._pay(8)) return this._renderBirdsong('Session is SGD 8.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'listened to birdsong'); } catch (e) { /* ignore */ }
            this._notify('🐦 BIRDSONG', 'Chorus appreciated. Stamina rising.');
            this._save();
            this._renderBirdsong('Session done. +10 stamina.');
        });
    }

    _renderPlanetarium(msg = '') {
        const body = `<div style="margin-bottom:8px">🔭 Planetarium — the night sky, indoors, on demand.</div>
            <button data-planetarium="1">🔭 Star show — SGD 15 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🔭 Planetarium SG', body);
        bind('[data-planetarium]', () => {
            if (!this._pay(15)) return this._renderPlanetarium('Show is SGD 15.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'watched the stars indoors'); } catch (e) { /* ignore */ }
            this._notify('🔭 PLANETARIUM', 'Saturn sends its regards. +10 stamina.');
            this._save();
            this._renderPlanetarium('Show complete. +10 stamina.');
        });
    }

    _renderCalligraphy(msg = '') {
        const p = this.player;
        const owned = p?.calligraphy || 0;
        const body = `<div style="margin-bottom:8px">🖌️ Calligraphy Studio — ink, breath, intention. Pieces: ${owned}</div>
            <button data-calligraphy="1">🖌️ Brush session — SGD 18 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🖌️ Calligraphy Studio SG', body);
        bind('[data-calligraphy]', () => {
            if (!this._pay(18)) return this._renderCalligraphy('Session is SGD 18.');
            p.calligraphy = (p.calligraphy || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'practised calligraphy'); } catch (e) { /* ignore */ }
            this._notify('🖌️ CALLIGRAPHY', 'One perfect stroke. Framed emotionally.');
            this._save();
            this._renderCalligraphy(`Stroke complete (pieces: ${p.calligraphy}). +2 profile.`);
        });
    }

    _renderMuralTour(msg = '') {
        const p = this.player;
        const tours = p?.muralTours || 0;
        const body = `<div style="margin-bottom:8px">🎨 Mural Tour Desk — guided walls, hidden stories. Tours: ${tours}</div>
            <button data-muraltour="1">🎨 Guided tour — SGD 25 (+10 stamina, +2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎨 Mural Tour Desk SG', body);
        bind('[data-muraltour]', () => {
            if (!this._pay(25)) return this._renderMuralTour('Tour is SGD 25.');
            p.muralTours = (p.muralTours || 0) + 1;
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(2, 'took the mural tour'); } catch (e) { /* ignore */ }
            this._notify('🎨 MURAL TOUR', 'Every wall explained. Culture: acquired.');
            this._save();
            this._renderMuralTour(`Tour complete (tours: ${p.muralTours}). +10 stamina, +2 profile.`);
        });
    }

    _renderSourdough(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍞 Sourdough School — starter cultures older than your crimes.</div>
            <button data-sourdough="1">🍞 Baking class — SGD 30 (+15 HP, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍞 Sourdough School SG', body);
        bind('[data-sourdough]', () => {
            if (!this._pay(30)) return this._renderSourdough('Class is SGD 30.');
            try { this.game.gtaStandard?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
            try { this.game.gtaVI?.profile?.add?.(1, 'baked sourdough'); } catch (e) { /* ignore */ }
            this._notify('🍞 SOURDOUGH SCHOOL', 'Crust: perfected. Starter: named Gerald.');
            this._save();
            this._renderSourdough('Class complete. +15 HP, +1 profile.');
        });
    }

    _renderFloatBreakfast(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🥐 Floating Breakfast Pool — breakfast, but make it buoyant.</div>
            <button data-floatbf="1">🥐 Floating brunch — SGD 20 (+20 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🥐 Floating Breakfast Pool SG', body);
        bind('[data-floatbf]', () => {
            if (!this._pay(20)) return this._renderFloatBreakfast('Brunch is SGD 20.');
            try { this.game.gtaStandard?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 5); } catch (e) { /* ignore */ }
            this._notify('🥐 FLOATING BRUNCH', '+20 HP/+5 stamina. Croissants at sea level.');
            this._save();
            this._renderFloatBreakfast('Brunch conquered. +20 HP.');
        });
    }

    _renderRotiBakar(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍞 Roti Bakar Stall — charcoal gold standard.</div>
            <button data-rotibakar="kaya">🍞 Kaya butter toast — SGD 5 (+12 HP)</button>
            <button data-rotibakar="egg">🥚 Egg toast set — SGD 8 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍞 Roti Bakar Stall SG', body);
        bind('[data-rotibakar]', (el) => {
            const egg = el.dataset.rotibakar === 'egg';
            if (!this._pay(egg ? 8 : 5)) return this._renderRotiBakar(`Need SGD ${egg ? 8 : 5}.`);
            const std = this.game.gtaStandard;
            if (egg) {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🥚 EGG TOAST SET', '+10 HP/+5 stamina. Kopi pending.');
                this._renderRotiBakar('Egg toast set eaten.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍞 KAYA TOAST', '+12 HP. Buttered heavily, as tradition demands.');
                this._renderRotiBakar('Kaya toast eaten. +12 HP.');
            }
            this._save();
        });
    }

    _renderWeaving(msg = '') {
        const p = this.player;
        const owned = p?.weavings || 0;
        const body = `<div style="margin-bottom:8px">🧶 Weaving Studio — warp, weft, wonder. Pieces: ${owned}</div>
            <button data-weaving="1">🧶 Loom session — SGD 22 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧶 Weaving Studio SG', body);
        bind('[data-weaving]', () => {
            if (!this._pay(22)) return this._renderWeaving('Session is SGD 22.');
            p.weavings = (p.weavings || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'wove cloth'); } catch (e) { /* ignore */ }
            this._notify('🧶 WEAVING', 'Cloth woven. Threads: cooperating.');
            this._save();
            this._renderWeaving(`Cloth finished (pieces: ${p.weavings}). +2 profile.`);
        });
    }

    _renderKakigori(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍧 Kakigōri Café — shaved ice, feather-light.</div>
            <button data-kakigori="strawberry">🍓 Strawberry kakigōri — SGD 9 (+15 HP)</button>
            <button data-kakigori="matcha">🍵 Matcha kakigōri — SGD 10 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍧 Kakigōri Café SG', body);
        bind('[data-kakigori]', (el) => {
            const matcha = el.dataset.kakigori === 'matcha';
            if (!this._pay(matcha ? 10 : 9)) return this._renderKakigori(`Need SGD ${matcha ? 10 : 9}.`);
            const std = this.game.gtaStandard;
            if (matcha) {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍵 MATCHA KAKIGŌRI', '+10 HP/+5 stamina. Ice, but make it zen.');
                this._renderKakigori('Matcha kakigōri eaten.');
            } else {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                this._notify('🍓 STRAWBERRY KAKIGŌRI', '+15 HP. Brain freeze excluded.');
                this._renderKakigori('Strawberry kakigōri eaten. +15 HP.');
            }
            this._save();
        });
    }

    _renderDuckpin(msg = '') {
        const body = `<div style="margin-bottom:8px">🎳 Duckpin Bowling — small balls, big opinions.</div>
            <button data-duckpin="1">🎳 Lane session — SGD 15 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎳 Duckpin Bowling SG', body);
        bind('[data-duckpin]', () => {
            if (!this._pay(15)) return this._renderDuckpin('Lane is SGD 15.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'bowled duckpin'); } catch (e) { /* ignore */ }
            this._notify('🎳 DUCKPIN', 'Strike! Small ball, huge energy.');
            this._save();
            this._renderDuckpin('Session done. +10 stamina.');
        });
    }

    _renderReflexology(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🦶 Reflexology Studio — pressure points, pressure released.</div>
            <button data-reflex="1">🦶 Foot session — SGD 18 (+15 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🦶 Reflexology Studio SG', body);
        bind('[data-reflex]', () => {
            if (!this._pay(18)) return this._renderReflexology('Session is SGD 18.');
            try { this.game.gtaStandard?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 5); } catch (e) { /* ignore */ }
            this._notify('🦶 REFLEXOLOGY', '+15 HP/+5 stamina. Feet: officially forgiven.');
            this._save();
            this._renderReflexology('Session done. +15 HP.');
        });
    }

    _renderHerbals(msg = '') {
        const p = this.player;
        const owned = p?.herbs || 0;
        const body = `<div style="margin-bottom:8px">🌿 Herb Garden Workshop — grow your own green pharmacy. Pots: ${owned}</div>
            <button data-herbals="1">🌿 Planting session — SGD 20 (+2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Herb Garden Workshop SG', body);
        bind('[data-herbals]', () => {
            if (!this._pay(20)) return this._renderHerbals('Session is SGD 20.');
            p.herbs = (p.herbs || 0) + 1;
            try { this.game.gtaVI?.profile?.add?.(2, 'planted herbs'); } catch (e) { /* ignore */ }
            this._notify('🌿 HERBALS', 'Basil adopted. Mint plotting takeover.');
            this._save();
            this._renderHerbals(`Herb planted (pots: ${p.herbs}). +2 profile.`);
        });
    }

    _renderKintsugi(msg = '') {
        const p = this.player;
        const owned = p?.kintsugi || 0;
        const body = `<div style="margin-bottom:8px">🏺 Kintsugi Studio — broken, golden, better. Pieces: ${owned}</div>
            <button data-kintsugi="1">🏺 Repair session — SGD 30 (+15 HP, +2 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏺 Kintsugi Studio SG', body);
        bind('[data-kintsugi]', () => {
            if (!this._pay(30)) return this._renderKintsugi('Session is SGD 30.');
            p.kintsugi = (p.kintsugi || 0) + 1;
            try { this.game.gtaStandard?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
            try { this.game.gtaVI?.profile?.add?.(2, 'repaired with kintsugi'); } catch (e) { /* ignore */ }
            this._notify('🏺 KINTSUGI', 'Cracks turned gold. So were you.');
            this._save();
            this._renderKintsugi(`Piece restored (pieces: ${p.kintsugi}). +15 HP.`);
        });
    }

    _renderApamBalik(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🥞 Apam Balik Stall — crispy edges, molten middle.</div>
            <button data-apam="classic">🥞 Classic apam balik — SGD 6 (+12 HP)</button>
            <button data-apam="choc">🍫 Chocolate apam — SGD 8 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🥞 Apam Balik Stall SG', body);
        bind('[data-apam]', (el) => {
            const choc = el.dataset.apam === 'choc';
            if (!this._pay(choc ? 8 : 6)) return this._renderApamBalik(`Need SGD ${choc ? 8 : 6}.`);
            const std = this.game.gtaStandard;
            if (choc) {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍫 CHOC APAM', '+10 HP/+5 stamina. Folded happiness.');
                this._renderApamBalik('Chocolate apam eaten.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🥞 APAM BALIK', '+12 HP. Peanut crunch: audible.');
                this._renderApamBalik('Classic apam eaten. +12 HP.');
            }
            this._save();
        });
    }

    _renderBubur(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍧 Bubur Cha Cha Stall — coconut milk, sweet potato rainbows.</div>
            <button data-bubur="special">🍧 Special bubur — SGD 7 (+15 HP)</button>
            <button data-bubur="plain">🍧 Plain bubur — SGD 4 (+8 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍧 Bubur Cha Cha Stall SG', body);
        bind('[data-bubur]', (el) => {
            const special = el.dataset.bubur === 'special';
            if (!this._pay(special ? 7 : 4)) return this._renderBubur(`Need SGD ${special ? 7 : 4}.`);
            const std = this.game.gtaStandard;
            if (special) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                this._notify('🍧 BUBUR SPECIAL', '+15 HP. Rainbow achieved, spoon optional.');
                this._renderBubur('Special bubur eaten. +15 HP.');
            } else {
                try { std?.heal?.(8); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 8); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍧 PLAIN BUBUR', '+8 HP/+5 stamina. Quiet comfort.');
                this._renderBubur('Plain bubur eaten.');
            }
            this._save();
        });
    }

    _renderPau(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍞 Pau Stall — steamed buns, cloud-soft and honest.</div>
            <button data-pau="char-siu">🍞 Char siu pau — SGD 4 (+10 HP)</button>
            <button data-pau="kaya">🥥 Kaya pau — SGD 4 (+8 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍞 Pau Stall SG', body);
        bind('[data-pau]', (el) => {
            const kaya = el.dataset.pau === 'kaya';
            if (!this._pay(4)) return this._renderPau('Pau is SGD 4.');
            const std = this.game.gtaStandard;
            if (kaya) {
                try { std?.heal?.(8); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 8); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🥥 KAYA PAU', '+8 HP/+5 stamina. Sweet steam therapy.');
                this._renderPau('Kaya pau eaten.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍞 CHAR SIU PAU', '+10 HP. Classic for a reason.');
                this._renderPau('Char siu pau eaten. +10 HP.');
            }
            this._save();
        });
    }

    _renderSugarcane(msg = '') {
        const body = `<div style="margin-bottom:8px">🥤 Sugarcane Juice Stall — pressed to order, ice on request.</div>
            <button data-sugarcane="1">🥤 Fresh-pressed juice — SGD 3 (+15 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🥤 Sugarcane Juice Stall SG', body);
        bind('[data-sugarcane]', () => {
            if (!this._pay(3)) return this._renderSugarcane('Juice is SGD 3.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 15); } catch (e) { /* ignore */ }
            this._notify('🥤 SUGARCANE', '+15 stamina. Sweet, cold, instant.');
            this._save();
            this._renderSugarcane('Juice downed. +15 stamina.');
        });
    }

    _renderNightSafari(msg = '') {
        const p = this.player;
        const visits = p?.safariVisits || 0;
        const body = `<div style="margin-bottom:8px">🦉 Night Safari Tours — eyeshine not included. Visits: ${visits}</div>
            <button data-nightsafari="1">🦉 Guided night tour — SGD 28 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🦉 Night Safari Tours SG', body);
        bind('[data-nightsafari]', () => {
            if (!this._pay(28)) return this._renderNightSafari('Tour is SGD 28.');
            p.safariVisits = (p.safariVisits || 0) + 1;
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'took the night safari'); } catch (e) { /* ignore */ }
            this._notify('🦉 NIGHT SAFARI', 'Spotted: owl, leopard, your own reflection.');
            this._save();
            this._renderNightSafari(`Tour complete (visits: ${p.safariVisits}). +10 stamina.`);
        });
    }

    _renderFishhead(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🐟 Fishhead Curry Stall — claypot legend, bib provided.</div>
            <button data-fishhead="claypot">🫕 Claypot fishhead curry — SGD 14 (+25 HP)</button>
            <button data-fishhead="combo">🍚 Curry + rice set — SGD 11 (+15 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🐟 Fishhead Curry Stall SG', body);
        bind('[data-fishhead]', (el) => {
            const claypot = el.dataset.fishhead === 'claypot';
            if (!this._pay(claypot ? 14 : 11)) return this._renderFishhead(`Need SGD ${claypot ? 14 : 11}.`);
            const std = this.game.gtaStandard;
            if (claypot) {
                try { std?.heal?.(25); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 25); }
                this._notify('🫕 FISHHEAD CLAYPOT', '+25 HP. Worth every splash risk.');
                this._renderFishhead('Claypot fishhead eaten. +25 HP.');
            } else {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍚 CURRY SET', '+15 HP/+5 stamina. Gravy lake secured.');
                this._renderFishhead('Curry set eaten.');
            }
            this._save();
        });
    }

    _renderSakeBar(msg = '') {
        const body = `<div style="margin-bottom:8px">🍶 Sake Bar SG — junmai flights, cedar-box warmth.</div>
            <button data-sake="flight">🍶 Sake flight (3 pours) — SGD 25 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍶 Sake Bar SG', body);
        bind('[data-sake]', () => {
            if (!this._pay(25)) return this._renderSakeBar('Flight is SGD 25.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'did a sake flight'); } catch (e) { /* ignore */ }
            this._notify('🍶 SAKE BAR', 'Junmai ginjo, warmed to perfection.');
            this._save();
            this._renderSakeBar('Flight finished. +10 stamina, +1 profile.');
        });
    }

    _renderPetanque(msg = '') {
        const body = `<div style="margin-bottom:8px">⚪ Pétanque Court — gravel, steel, suspiciously serious.</div>
            <button data-petanque="1">⚪ Court session — SGD 12 (+10 stamina, +1 profile)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('⚪ Pétanque Court SG', body);
        bind('[data-petanque]', () => {
            if (!this._pay(12)) return this._renderPetanque('Court is SGD 12.');
            try { const s = this.game.gtaStandard; if (s) s.stamina = Math.min(100, (s.stamina || 0) + 10); } catch (e) { /* ignore */ }
            try { this.game.gtaVI?.profile?.add?.(1, 'played pétanque'); } catch (e) { /* ignore */ }
            this._notify('⚪ PÉTANQUE', 'Jack kissed. Uncles nodding approvingly.');
            this._save();
            this._renderPetanque('Session done. +10 stamina.');
        });
    }

    _renderPeranakan(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌺 Peranakan Museum Café — nyonya tiles, kaya done properly.</div>
            <button data-peranakan="set">🍰 Nyonya tea set — SGD 18 (+15 HP, +5 stamina)</button>
            <button data-peranakan="kaya">🍞 Kaya toast set — SGD 9 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌺 Peranakan Museum Café SG', body);
        bind('[data-peranakan]', (el) => {
            const set = el.dataset.peranakan === 'set';
            if (!this._pay(set ? 18 : 9)) return this._renderPeranakan(`Need SGD ${set ? 18 : 9}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍰 NYONYA TEA SET', '+15 HP/+5 stamina. Tile-level elegance.');
                this._renderPeranakan('Tea set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍞 KAYA TOAST SET', '+10 HP. Butter-to-kaya ratio: correct.');
                this._renderPeranakan('Kaya toast eaten. +10 HP.');
            }
            this._save();
        });
    }

    _renderChilliCrab(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🦀 Chilli Crab Restaurant — bib on, sleeves up, mantou ready.</div>
            <button data-chillicrab="signature">🦀 Signature chilli crab — SGD 45 (+30 HP)</button>
            <button data-chillicrab="side">🍜 Crab beehoon side — SGD 16 (+12 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🦀 Chilli Crab Restaurant SG', body);
        bind('[data-chillicrab]', (el) => {
            const sig = el.dataset.chillicrab === 'signature';
            if (!this._pay(sig ? 45 : 16)) return this._renderChilliCrab(`Need SGD ${sig ? 45 : 16}.`);
            const std = this.game.gtaStandard;
            if (sig) {
                try { std?.heal?.(30); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 30); }
                this._notify('🦀 CHILLI CRAB', '+30 HP. Sauce status: legendary.');
                this._renderChilliCrab('Signature chilli crab demolished. +30 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 CRAB BEEHOON', '+12 HP/+5 stamina. Broth appreciation society.');
                this._renderChilliCrab('Crab beehoon slurped. +12 HP.');
            }
            this._save();
        });
    }

    _renderMeeRebus(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Mee Rebus Stall — thick gravy, thicker nostalgia.</div>
            <button data-meerebus="special">🍜 Special mee rebus — SGD 6 (+12 HP)</button>
            <button data-meerebus="plain">🍜 Plain mee rebus — SGD 4 (+8 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Mee Rebus Stall SG', body);
        bind('[data-meerebus]', (el) => {
            const special = el.dataset.meerebus === 'special';
            if (!this._pay(special ? 6 : 4)) return this._renderMeeRebus(`Need SGD ${special ? 6 : 4}.`);
            const std = this.game.gtaStandard;
            if (special) {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍜 MEE REBUS SPECIAL', '+12 HP. Egg placement: perfect.');
                this._renderMeeRebus('Special mee rebus slurped. +12 HP.');
            } else {
                try { std?.heal?.(8); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 8); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 PLAIN MEE REBUS', '+8 HP/+5 stamina. Gravy never misses.');
                this._renderMeeRebus('Plain mee rebus eaten. +8 HP.');
            }
            this._save();
        });
    }

    _renderBotanic(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Botanic Gardens Café — rainforest53 energy, flat white.</div>
            <button data-botanic="brunch">🌿 Garden brunch set — SGD 22 (+15 HP, +10 stamina)</button>
            <button data-botanic="palm">🌴 Palm-shade iced tea — SGD 7 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Botanic Gardens Café SG', body);
        bind('[data-botanic]', (el) => {
            const brunch = el.dataset.botanic === 'brunch';
            if (!this._pay(brunch ? 22 : 7)) return this._renderBotanic(`Need SGD ${brunch ? 22 : 7}.`);
            const std = this.game.gtaStandard;
            if (brunch) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌿 GARDEN BRUNCH', '+15 HP/+10 stamina. Swan-approved seating.');
                this._renderBotanic('Garden brunch finished. +15 HP/+10 stamina.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌴 PALM ICED TEA', '+10 stamina. Shade doing shade things.');
                this._renderBotanic('Iced tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderTekka(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🧺 Tekka Market Food Centre — 100 stalls, zero wrong answers.</div>
            <button data-tekka="feast">🧺 Market feast crawl — SGD 15 (+20 HP)</button>
            <button data-tekka="roti">🫓 Roti prata pair — SGD 6 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🧺 Tekka Market Food Centre SG', body);
        bind('[data-tekka]', (el) => {
            const feast = el.dataset.tekka === 'feast';
            if (!this._pay(feast ? 15 : 6)) return this._renderTekka(`Need SGD ${feast ? 15 : 6}.`);
            const std = this.game.gtaStandard;
            if (feast) {
                try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                this._notify('🧺 TEKKA FEAST', '+20 HP. Crawl status: legendary.');
                this._renderTekka('Market feast complete. +20 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🫓 ROTI PRATA', '+10 HP/+5 stamina. Flipping included, free of charge.');
                this._renderTekka('Prata pair eaten. +10 HP.');
            }
            this._save();
        });
    }

    _renderMacRitchie(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🛶 MacRitchie Boardwalk Café — reservoir views, kayak envy.</div>
            <button data-macritchie="kayak">🛶 Kayak rental session — SGD 20 (+10 stamina, +1 profile)</button>
            <button data-macritchie="tea">🍵 Boardwalk iced tea — SGD 6 (+8 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🛶 MacRitchie Boardwalk Café SG', body);
        bind('[data-macritchie]', (el) => {
            const kayak = el.dataset.macritchie === 'kayak';
            if (!this._pay(kayak ? 20 : 6)) return this._renderMacRitchie(`Need SGD ${kayak ? 20 : 6}.`);
            const std = this.game.gtaStandard;
            if (kayak) {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                try { this.game.gtaVI?.profile?.add?.(1, 'kayaked at MacRitchie'); } catch (e) { /* ignore */ }
                this._notify('🛶 KAYAKING', '+10 stamina/+1 profile. Otters unimpressed, supportive.');
                this._renderMacRitchie('Kayak session done. +10 stamina.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 8);
                this._notify('🍵 BOARDWALK TEA', '+8 stamina. Plank-level views.');
                this._renderMacRitchie('Iced tea finished. +8 stamina.');
            }
            this._save();
        });
    }

    _renderEastCoast(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏖️ East Coast Lagoon Food Village — sea breeze included, sandals optional.</div>
            <button data-eastcoast="platter">🍤 Seafood platter crawl — SGD 18 (+22 HP)</button>
            <button data-eastcoast="stingray">🐟 Stingray plate — SGD 12 (+14 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏖️ East Coast Lagoon Food Village SG', body);
        bind('[data-eastcoast]', (el) => {
            const platter = el.dataset.eastcoast === 'platter';
            if (!this._pay(platter ? 18 : 12)) return this._renderEastCoast(`Need SGD ${platter ? 18 : 12}.`);
            const std = this.game.gtaStandard;
            if (platter) {
                try { std?.heal?.(22); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 22); }
                this._notify('🍤 LAGOON PLATTER', '+22 HP. Sambal level: respectful.');
                this._renderEastCoast('Seafood platter demolished. +22 HP.');
            } else {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🐟 STINGRAY PLATE', '+14 HP/+5 stamina. Banana leaf supremacy.');
                this._renderEastCoast('Stingray plate eaten. +14 HP.');
            }
            this._save();
        });
    }

    _renderChangiVillage(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍛 Changi Village Hawker — where nasi lemak lives its best life.</div>
            <button data-changivillage="nasilemak">🍛 Nasi lemak special — SGD 7 (+15 HP)</button>
            <button data-changivillage="satay">🍢 Satay set (6 sticks) — SGD 8 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍛 Changi Village Hawker SG', body);
        bind('[data-changivillage]', (el) => {
            const nasi = el.dataset.changivillage === 'nasilemak';
            if (!this._pay(nasi ? 7 : 8)) return this._renderChangiVillage(`Need SGD ${nasi ? 7 : 8}.`);
            const std = this.game.gtaStandard;
            if (nasi) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                this._notify('🍛 NASI LEMAK', '+15 HP. Coconut rice: undefeated.');
                this._renderChangiVillage('Nasi lemak eaten. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍢 SATAY SET', '+10 HP/+5 stamina. Peanut sauce diplomacy.');
                this._renderChangiVillage('Satay set eaten. +10 HP.');
            }
            this._save();
        });
    }

    _renderJurong(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🦩 Jurong Lake Café — herons, gardens, second breakfasts.</div>
            <button data-jurong="set">🦩 Lakeside brunch set — SGD 20 (+18 HP, +10 stamina)</button>
            <button data-jurong="tea">🍵 Garden iced tea — SGD 6 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🦩 Jurong Lake Café SG', body);
        bind('[data-jurong]', (el) => {
            const set = el.dataset.jurong === 'set';
            if (!this._pay(set ? 20 : 6)) return this._renderJurong(`Need SGD ${set ? 20 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(18); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 18); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🦩 LAKESIDE BRUNCH', '+18 HP/+10 stamina. Heron approves from a distance.');
                this._renderJurong('Lakeside brunch finished. +18 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 GARDEN TEA', '+10 stamina. Breathing exercises: acquired.');
                this._renderJurong('Garden tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderPunggol(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌊 Punggol Waterway Café — otters run this stretch, you're a guest.</div>
            <button data-punggol="crawl">🌊 Waterway food crawl — SGD 16 (+20 HP)</button>
            <button data-punggol="coffee">☕ Waterway kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌊 Punggol Waterway Café SG', body);
        bind('[data-punggol]', (el) => {
            const crawl = el.dataset.punggol === 'crawl';
            if (!this._pay(crawl ? 16 : 4)) return this._renderPunggol(`Need SGD ${crawl ? 16 : 4}.`);
            const std = this.game.gtaStandard;
            if (crawl) {
                try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                this._notify('🌊 WATERWAY CRAWL', '+20 HP. Otter audience: mildly impressed.');
                this._renderPunggol('Waterway crawl complete. +20 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ WATERWAY KOPI', '+10 HP/+5 stamina. Fuel for the boardwalk.');
                this._renderPunggol('Kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderWoodlands(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">⚓ Woodlands Waterfront Café — causeway views, jetty air.</div>
            <button data-woodlands="set">⚓ Waterfront brunch set — SGD 21 (+18 HP, +10 stamina)</button>
            <button data-woodlands="kopi">☕ Jetty kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('⚓ Woodlands Waterfront Café SG', body);
        bind('[data-woodlands]', (el) => {
            const set = el.dataset.woodlands === 'set';
            if (!this._pay(set ? 21 : 4)) return this._renderWoodlands(`Need SGD ${set ? 21 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(18); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 18); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('⚓ WATERFRONT BRUNCH', '+18 HP/+10 stamina. Causeway breeze: complimentary.');
                this._renderWoodlands('Waterfront brunch finished. +18 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ JETTY KOPI', '+10 HP/+5 stamina. Dockside fuel secured.');
                this._renderWoodlands('Jetty kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderBedok(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍲 Bedok Food Centre — block 618 energy, zero skips allowed.</div>
            <button data-bedok="crawl">🍲 Food centre crawl — SGD 14 (+20 HP)</button>
            <button data-bedok="lorry">🍜 Lorry mee bowl — SGD 6 (+12 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍲 Bedok Food Centre SG', body);
        bind('[data-bedok]', (el) => {
            const crawl = el.dataset.bedok === 'crawl';
            if (!this._pay(crawl ? 14 : 6)) return this._renderBedok(`Need SGD ${crawl ? 14 : 6}.`);
            const std = this.game.gtaStandard;
            if (crawl) {
                try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                this._notify('🍲 BEDOK CRAWL', '+20 HP. Stall-hopping cardio counts double.');
                this._renderBedok('Bedok crawl complete. +20 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 LORRY MEE', '+12 HP/+5 stamina. Thick gravy, thicker belt notch.');
                this._renderBedok('Lorry mee slurped. +12 HP.');
            }
            this._save();
        });
    }

    _renderTampines(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏛️ Tampines Hub Café — regional hub energy, proper kopi.</div>
            <button data-tampines="set">🏛️ Hub brunch set — SGD 19 (+18 HP, +10 stamina)</button>
            <button data-tampines="kopi">☕ Hub kopi-o — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏛️ Tampines Hub Café SG', body);
        bind('[data-tampines]', (el) => {
            const set = el.dataset.tampines === 'set';
            if (!this._pay(set ? 19 : 4)) return this._renderTampines(`Need SGD ${set ? 19 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(18); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 18); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🏛️ HUB BRUNCH', '+18 HP/+10 stamina. East side, best side (locally biased).');
                this._renderTampines('Hub brunch finished. +18 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ HUB KOPI-O', '+10 HP/+5 stamina. Strong enough to file paperwork.');
                this._renderTampines('Kopi-o downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderSengkang(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌊 Sengkang Riverside Café — LRT views, river air.</div>
            <button data-sengkang="set">🌊 Riverside tea set — SGD 17 (+16 HP, +5 stamina)</button>
            <button data-sengkang="snack">🥪 Riverside snack plate — SGD 9 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌊 Sengkang Riverside Café SG', body);
        bind('[data-sengkang]', (el) => {
            const set = el.dataset.sengkang === 'set';
            if (!this._pay(set ? 17 : 9)) return this._renderSengkang(`Need SGD ${set ? 17 : 9}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🌊 RIVERSIDE TEA SET', '+16 HP/+5 stamina. LRT-spotting: competitive sport now.');
                this._renderSengkang('Riverside tea set finished. +16 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🥪 RIVERSIDE SNACK', '+10 HP. River breeze seasoning: free.');
                this._renderSengkang('Snack plate eaten. +10 HP.');
            }
            this._save();
        });
    }

    _renderAngMo(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Ang Mo Kio Hub Café — heartland headquarters energy.</div>
            <button data-angmo="set">🏢 Hub set lunch — SGD 13 (+16 HP, +5 stamina)</button>
            <button data-angmo="bakso">🍜 Bakso bowl — SGD 7 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Ang Mo Kio Hub Café SG', body);
        bind('[data-angmo]', (el) => {
            const set = el.dataset.angmo === 'set';
            if (!this._pay(set ? 13 : 7)) return this._renderAngMo(`Need SGD ${set ? 13 : 7}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 HUB SET LUNCH', '+16 HP/+5 stamina. Heartland HQ: fuelled.');
                this._renderAngMo('Hub set lunch finished. +16 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍜 BAKSO BOWL', '+10 HP. Meatball diplomacy: successful.');
                this._renderAngMo('Bakso bowl slurped. +10 HP.');
            }
            this._save();
        });
    }

    _renderYishun(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🦆 Yishun Pond Café — otters run the pond, you just visit.</div>
            <button data-yishun="set">🦆 Pond-side brunch — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-yishun="tea">🍵 Pond iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🦆 Yishun Pond Café SG', body);
        bind('[data-yishun]', (el) => {
            const set = el.dataset.yishun === 'set';
            if (!this._pay(set ? 18 : 5)) return this._renderYishun(`Need SGD ${set ? 18 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🦆 POND BRUNCH', '+16 HP/+10 stamina. Otter landlords accept brunch rent.');
                this._renderYishun('Pond brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 POND TEA', '+10 stamina. Pondside pacing: elite.');
                this._renderYishun('Pond tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderSerangoon(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Serangoon Garden Café — chilli crab's quieter cousin lives here.</div>
            <button data-serangoon="set">🌿 Garden tea set — SGD 16 (+15 HP, +5 stamina)</button>
            <button data-serangoon="cake">🍰 Kaya cake slice — SGD 6 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Serangoon Garden Café SG', body);
        bind('[data-serangoon]', (el) => {
            const set = el.dataset.serangoon === 'set';
            if (!this._pay(set ? 16 : 6)) return this._renderSerangoon(`Need SGD ${set ? 16 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🌿 GARDEN TEA SET', '+15 HP/+5 stamina. Garden-city certification: renewed.');
                this._renderSerangoon('Garden tea set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍰 KAYA CAKE', '+10 HP. Pandan levels: architectural.');
                this._renderSerangoon('Kaya cake eaten. +10 HP.');
            }
            this._save();
        });
    }

    _renderHougang(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍲 Hougang Hawker Centre — rojak roulette, sambal stakes.</div>
            <button data-hougang="rojak">🍲 Rojak special bowl — SGD 7 (+14 HP)</button>
            <button data-hougang="crawl">🍲 Hawker crawl — SGD 13 (+18 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍲 Hougang Hawker Centre SG', body);
        bind('[data-hougang]', (el) => {
            const rojak = el.dataset.hougang === 'rojak';
            if (!this._pay(rojak ? 7 : 13)) return this._renderHougang(`Need SGD ${rojak ? 7 : 13}.`);
            const std = this.game.gtaStandard;
            if (rojak) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                this._notify('🍲 ROJAK SPECIAL', '+14 HP. Prawn paste diplomacy: accepted.');
                this._renderHougang('Rojak bowl demolished. +14 HP.');
            } else {
                try { std?.heal?.(18); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 18); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍲 HOUGANG CRAWL', '+18 HP/+5 stamina. Stall-to-stall cardio: complete.');
                this._renderHougang('Hawker crawl complete. +18 HP.');
            }
            this._save();
        });
    }

    _renderPasir(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌴 Pasir Ris Park Café — beach breeze, mangrove shade.</div>
            <button data-pasir="set">🌴 Park brunch set — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-pasir="shake">🥥 Coconut shake — SGD 6 (+12 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌴 Pasir Ris Park Café SG', body);
        bind('[data-pasir]', (el) => {
            const set = el.dataset.pasir === 'set';
            if (!this._pay(set ? 18 : 6)) return this._renderPasir(`Need SGD ${set ? 18 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌴 PARK BRUNCH', '+16 HP/+10 stamina. Mangrove boardwalk: elite cardio route.');
                this._renderPasir('Park brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 12);
                this._notify('🥥 COCONUT SHAKE', '+12 stamina. Straw-powered hydration.');
                this._renderPasir('Coconut shake downed. +12 stamina.');
            }
            this._save();
        });
    }

    _renderClementi(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🛍️ Clementi Mall Café — west side best side, unbothered.</div>
            <button data-clementi="set">🛍️ Mall café set lunch — SGD 14 (+16 HP, +5 stamina)</button>
            <button data-clementi="kopi">☕ Mall kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🛍️ Clementi Mall Café SG', body);
        bind('[data-clementi]', (el) => {
            const set = el.dataset.clementi === 'set';
            if (!this._pay(set ? 14 : 4)) return this._renderClementi(`Need SGD ${set ? 14 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🛍️ MALL SET LUNCH', '+16 HP/+5 stamina. West-side fuel: secured.');
                this._renderClementi('Mall set lunch finished. +16 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ MALL KOPI', '+10 HP/+5 stamina. Escalator-adjacent energy.');
                this._renderClementi('Mall kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderQueenstown(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">👑 Queenstown Café — Singapore's first satellite town, still reigning.</div>
            <button data-queenstown="set">👑 Heritage tea set — SGD 15 (+15 HP, +5 stamina)</button>
            <button data-queenstown="bun">🍞 Butter bun + kopi — SGD 5 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('👑 Queenstown Café SG', body);
        bind('[data-queenstown]', (el) => {
            const set = el.dataset.queenstown === 'set';
            if (!this._pay(set ? 15 : 5)) return this._renderQueenstown(`Need SGD ${set ? 15 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('👑 HERITAGE TEA SET', '+15 HP/+5 stamina. Satellite-town royalty fuel.');
                this._renderQueenstown('Heritage tea set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍞 BUTTER BUN + KOPI', '+10 HP. Old-school combo, undefeated.');
                this._renderQueenstown('Butter bun + kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderBukit(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Bukit Timah Café — reserve-edge calm, trailhead fuel.</div>
            <button data-bukit="set">🌿 Trailhead brunch — SGD 19 (+18 HP, +10 stamina)</button>
            <button data-bukit="juice">🥤 Jungle juice — SGD 6 (+12 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Bukit Timah Café SG', body);
        bind('[data-bukit]', (el) => {
            const set = el.dataset.bukit === 'set';
            if (!this._pay(set ? 19 : 6)) return this._renderBukit(`Need SGD ${set ? 19 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(18); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 18); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌿 TRAILHEAD BRUNCH', '+18 HP/+10 stamina. Reserve air: premium grade.');
                this._renderBukit('Trailhead brunch finished. +18 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 12);
                this._notify('🥤 JUNGLE JUICE', '+12 stamina. Ferns whispering approval.');
                this._renderBukit('Jungle juice downed. +12 stamina.');
            }
            this._save();
        });
    }

    _renderToaPayoh(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Toa Payoh Hub Café — central heartland, lorong energy.</div>
            <button data-toapayoh="set">🏢 Hub set lunch — SGD 13 (+16 HP, +5 stamina)</button>
            <button data-toapayoh="lor mee">🍜 Lor mee bowl — SGD 6 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Toa Payoh Hub Café SG', body);
        bind('[data-toapayoh]', (el) => {
            const set = el.dataset.toapayoh === 'set';
            if (!this._pay(set ? 13 : 6)) return this._renderToaPayoh(`Need SGD ${set ? 13 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 HUB SET LUNCH', '+16 HP/+5 stamina. Central fuel, zero detours.');
                this._renderToaPayoh('Hub set lunch finished. +16 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍜 LOR MEE', '+12 HP. Gravy lake: mapped and conquered.');
                this._renderToaPayoh('Lor mee slurped. +12 HP.');
            }
            this._save();
        });
    }

    _renderGeylang(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌙 Geylang Serai Café — Ramadan bazaar energy, all year.</div>
            <button data-geylang="feast">🌙 Serai feast crawl — SGD 16 (+20 HP)</button>
            <button data-geylang="satay">🍢 Ponggol satay set — SGD 8 (+12 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌙 Geylang Serai Café SG', body);
        bind('[data-geylang]', (el) => {
            const feast = el.dataset.geylang === 'feast';
            if (!this._pay(feast ? 16 : 8)) return this._renderGeylang(`Need SGD ${feast ? 16 : 8}.`);
            const std = this.game.gtaStandard;
            if (feast) {
                try { std?.heal?.(20); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 20); }
                this._notify('🌙 SERAI FEAST', '+20 HP. Bazaar crawl: undefeated.');
                this._renderGeylang('Serai feast complete. +20 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍢 PONG GOL SATAY', '+12 HP/+5 stamina. Charcoal perfume: complimentary.');
                this._renderGeylang('Satay set eaten. +12 HP.');
            }
            this._save();
        });
    }

    _renderWoodleigh(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌳 Woodleigh Village Café — Bidadari greens, slow mornings.</div>
            <button data-woodleigh="set">🌳 Village brunch set — SGD 17 (+16 HP, +10 stamina)</button>
            <button data-woodleigh="tea">🍵 Village iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌳 Woodleigh Village Café SG', body);
        bind('[data-woodleigh]', (el) => {
            const set = el.dataset.woodleigh === 'set';
            if (!this._pay(set ? 17 : 5)) return this._renderWoodleigh(`Need SGD ${set ? 17 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌳 VILLAGE BRUNCH', '+16 HP/+10 stamina. Heritage-town calm: fully charged.');
                this._renderWoodleigh('Village brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 VILLAGE TEA', '+10 stamina. Shaded tables doing their job.');
                this._renderWoodleigh('Village tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderNovena(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏥 Novena Hub Café — care-sector fuel, quietly excellent kopi.</div>
            <button data-novena="set">🏥 Hub set breakfast — SGD 12 (+15 HP, +5 stamina)</button>
            <button data-novena="kopi">☕ Hub kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏥 Novena Hub Café SG', body);
        bind('[data-novena]', (el) => {
            const set = el.dataset.novena === 'set';
            if (!this._pay(set ? 12 : 4)) return this._renderNovena(`Need SGD ${set ? 12 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏥 HUB BREAKFAST', '+15 HP/+5 stamina. Shift-fuel, certified.');
                this._renderNovena('Hub breakfast finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ HUB KOPI', '+10 HP/+5 stamina. Ward-round ready.');
                this._renderNovena('Hub kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderKembangan(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Kembangan Café — east coast mornings, unhurried.</div>
            <button data-kembangan="set">🌿 Kopi + toast set — SGD 8 (+12 HP, +5 stamina)</button>
            <button data-kembangan="mee">🍜 Mee siam bowl — SGD 6 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Kembangan Café SG', body);
        bind('[data-kembangan]', (el) => {
            const set = el.dataset.kembangan === 'set';
            if (!this._pay(set ? 8 : 6)) return this._renderKembangan(`Need SGD ${set ? 8 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🌿 KOPI + TOAST SET', '+12 HP/+5 stamina. East-side pace: correct.');
                this._renderKembangan('Kopi + toast finished. +12 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍜 MEE SIAM', '+10 HP. Tangy, timely, gone in minutes.');
                this._renderKembangan('Mee siam slurped. +10 HP.');
            }
            this._save();
        });
    }

    _renderSiglap(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌴 Siglap Centre Café — sea breeze included with every order.</div>
            <button data-siglap="set">🌴 Seaside brunch set — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-siglap="shake">🥥 Coconut shake — SGD 6 (+12 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌴 Siglap Centre Café SG', body);
        bind('[data-siglap]', (el) => {
            const set = el.dataset.siglap === 'set';
            if (!this._pay(set ? 18 : 6)) return this._renderSiglap(`Need SGD ${set ? 18 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌴 SEASIDE BRUNCH', '+16 HP/+10 stamina. Palm-shade seating: premium.');
                this._renderSiglap('Seaside brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 12);
                this._notify('🥥 COCONUT SHAKE', '+12 stamina. Straw-powered sea breeze.');
                this._renderSiglap('Coconut shake downed. +12 stamina.');
            }
            this._save();
        });
    }

    _renderEunos(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌙 Eunos Crescent Café — Malay heritage mornings, strong teh.</div>
            <button data-eunos="set">🌙 Crescent breakfast set — SGD 11 (+14 HP, +5 stamina)</button>
            <button data-eunos="teh">🍵 Teh tarik — SGD 3 (+8 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌙 Eunos Crescent Café SG', body);
        bind('[data-eunos]', (el) => {
            const set = el.dataset.eunos === 'set';
            if (!this._pay(set ? 11 : 3)) return this._renderEunos(`Need SGD ${set ? 11 : 3}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🌙 CRESCENT BREAKFAST', '+14 HP/+5 stamina. Crescent fuel: rounded and complete.');
                this._renderEunos('Crescent breakfast finished. +14 HP.');
            } else {
                try { std?.heal?.(8); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 8); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍵 TEH TARIK', '+8 HP/+5 stamina. Pour height: strictly theatrical.');
                this._renderEunos('Teh tarik downed. +8 HP.');
            }
            this._save();
        });
    }

    _renderKatong(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍰 Katong Heritage Café — Peranakan tiles, kaya done right.</div>
            <button data-katong="set">🍰 Nyonya tea set — SGD 17 (+16 HP, +5 stamina)</button>
            <button data-katong="laksa">🍜 Katong laksa — SGD 8 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍰 Katong Heritage Café SG', body);
        bind('[data-katong]', (el) => {
            const set = el.dataset.katong === 'set';
            if (!this._pay(set ? 17 : 8)) return this._renderKatong(`Need SGD ${set ? 17 : 8}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍰 NYONYA TEA SET', '+16 HP/+5 stamina. Tile-grade elegance, edible edition.');
                this._renderKatong('Nyonya tea set finished. +16 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍜 KATONG LAKSA', '+12 HP. Short-noodle diplomacy: signed.');
                this._renderKatong('Katong laksa slurped. +12 HP.');
            }
            this._save();
        });
    }

    _renderWhampoa(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍲 Whampoa Drive Café — old-school food centre soul, river bend calm.</div>
            <button data-whampoa="set">🍲 Drive set breakfast — SGD 10 (+14 HP, +5 stamina)</button>
            <button data-whampoa="fish">🐟 Fish soup bowl — SGD 7 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍲 Whampoa Drive Café SG', body);
        bind('[data-whampoa]', (el) => {
            const set = el.dataset.whampoa === 'set';
            if (!this._pay(set ? 10 : 7)) return this._renderWhampoa(`Need SGD ${set ? 10 : 7}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍲 DRIVE SET BREAKFAST', '+14 HP/+5 stamina. Old-school fuel, river-bend edition.');
                this._renderWhampoa('Drive set breakfast finished. +14 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🐟 FISH SOUP', '+12 HP. Broth clarity: museum-grade.');
                this._renderWhampoa('Fish soup slurped. +12 HP.');
            }
            this._save();
        });
    }

    _renderBalestier(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Balestier Road Café — bak kut teh territory, pepper-forward.</div>
            <button data-balestier="bkt">🍜 Bak kut teh set — SGD 12 (+18 HP)</button>
            <button data-balestier="tauhu">🍢 Tauhu goreng plate — SGD 6 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Balestier Road Café SG', body);
        bind('[data-balestier]', (el) => {
            const bkt = el.dataset.balestier === 'bkt';
            if (!this._pay(bkt ? 12 : 6)) return this._renderBalestier(`Need SGD ${bkt ? 12 : 6}.`);
            const std = this.game.gtaStandard;
            if (bkt) {
                try { std?.heal?.(18); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 18); }
                this._notify('🍜 BAK KUT TEH', '+18 HP. Pepper level: Balestier-certified.');
                this._renderBalestier('Bak kut teh demolished. +18 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍢 TAUHU GORENG', '+10 HP/+5 stamina. Peanut sauce: no skimping detected.');
                this._renderBalestier('Tauhu goreng eaten. +10 HP.');
            }
            this._save();
        });
    }

    _renderFarrer(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌳 Farrer Park Café — park-edge calm, heritage air.</div>
            <button data-farrer="set">🌳 Park brunch set — SGD 16 (+16 HP, +10 stamina)</button>
            <button data-farrer="juice">🥤 Park juice — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌳 Farrer Park Café SG', body);
        bind('[data-farrer]', (el) => {
            const set = el.dataset.farrer === 'set';
            if (!this._pay(set ? 16 : 5)) return this._renderFarrer(`Need SGD ${set ? 16 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌳 PARK BRUNCH', '+16 HP/+10 stamina. Park-edge recharge: complete.');
                this._renderFarrer('Park brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🥤 PARK JUICE', '+10 stamina. Shaded-table technology at work.');
                this._renderFarrer('Park juice downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderMustafa(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🛍️ Mustafa Centre Café — open-late energy, biryani diplomacy.</div>
            <button data-mustafa="biryani">🍛 Biryani set — SGD 10 (+16 HP)</button>
            <button data-mustafa="teh">🍵 Masala teh — SGD 3 (+8 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🛍️ Mustafa Centre Café SG', body);
        bind('[data-mustafa]', (el) => {
            const biryani = el.dataset.mustafa === 'biryani';
            if (!this._pay(biryani ? 10 : 3)) return this._renderMustafa(`Need SGD ${biryani ? 10 : 3}.`);
            const std = this.game.gtaStandard;
            if (biryani) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                this._notify('🍛 BIRYANI SET', '+16 HP. Saffron rice: no notes, only respect.');
                this._renderMustafa('Biryani set demolished. +16 HP.');
            } else {
                try { std?.heal?.(8); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 8); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍵 MASALA TEH', '+8 HP/+5 stamina. Spice-warmth diplomacy: accepted.');
                this._renderMustafa('Masala teh downed. +8 HP.');
            }
            this._save();
        });
    }

    _renderAljunied(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Aljunied Café — MRT-side mornings, no-frills proper.</div>
            <button data-aljunied="set">🍜 Neighbourhood set breakfast — SGD 9 (+12 HP, +5 stamina)</button>
            <button data-aljunied="bcm">🍜 Bak chor mee — SGD 6 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Aljunied Café SG', body);
        bind('[data-aljunied]', (el) => {
            const set = el.dataset.aljunied === 'set';
            if (!this._pay(set ? 9 : 6)) return this._renderAljunied(`Need SGD ${set ? 9 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 NEIGHBOURHOOD SET', '+12 HP/+5 stamina. Station-side fuel: dependable.');
                this._renderAljunied('Neighbourhood set finished. +12 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍜 BAK CHOR MEE', '+10 HP. Minced-meat diplomacy: concluded.');
                this._renderAljunied('Bak chor mee slurped. +10 HP.');
            }
            this._save();
        });
    }

    _renderPayaLebar(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Paya Lebar Quarter Café — polished, vertical, coffee-forward.</div>
            <button data-payalebar="set">🏢 Quarter brunch set — SGD 20 (+18 HP, +10 stamina)</button>
            <button data-payalebar="kopi">☕ Quarter kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Paya Lebar Quarter Café SG', body);
        bind('[data-payalebar]', (el) => {
            const set = el.dataset.payalebar === 'set';
            if (!this._pay(set ? 20 : 4)) return this._renderPayaLebar(`Need SGD ${set ? 20 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(18); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 18); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🏢 QUARTER BRUNCH', '+18 HP/+10 stamina. Glass-tower fuel: premium grade.');
                this._renderPayaLebar('Quarter brunch finished. +18 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ QUARTER KOPI', '+10 HP/+5 stamina. Boardroom-ready, street-approved.');
                this._renderPayaLebar('Quarter kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderPotong(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Potong Pasir Café — quiet heartland mornings, proper kopi.</div>
            <button data-potong="set">🌿 Kopi + kaya toast set — SGD 7 (+12 HP, +5 stamina)</button>
            <button data-potong="mee">🍜 Mee goreng — SGD 6 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Potong Pasir Café SG', body);
        bind('[data-potong]', (el) => {
            const set = el.dataset.potong === 'set';
            if (!this._pay(set ? 7 : 6)) return this._renderPotong(`Need SGD ${set ? 7 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🌿 KOPI + TOAST SET', '+12 HP/+5 stamina. Quiet-town fuel: exacting standards met.');
                this._renderPotong('Kopi + toast finished. +12 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍜 MEE GORENG', '+10 HP. Wok hei: politely present, loudly delicious.');
                this._renderPotong('Mee goreng demolished. +10 HP.');
            }
            this._save();
        });
    }

    _renderBendemeer(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌊 Bendemeer Café — river bend views, jetty-side calm.</div>
            <button data-bendemeer="set">🌊 Riverside brunch set — SGD 15 (+15 HP, +10 stamina)</button>
            <button data-bendemeer="tea">🍵 Riverside iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌊 Bendemeer Café SG', body);
        bind('[data-bendemeer]', (el) => {
            const set = el.dataset.bendemeer === 'set';
            if (!this._pay(set ? 15 : 5)) return this._renderBendemeer(`Need SGD ${set ? 15 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌊 RIVERSIDE BRUNCH', '+15 HP/+10 stamina. Bend views: river does the seasoning.');
                this._renderBendemeer('Riverside brunch finished. +15 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 RIVERSIDE TEA', '+10 stamina. Jetty breeze: complimentary refill.');
                this._renderBendemeer('Riverside tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderKovan(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Kovan Café — heartland corner, kopi done properly.</div>
            <button data-kovan="set">🍜 Corner set breakfast — SGD 9 (+12 HP, +5 stamina)</button>
            <button data-kovan="mee">🍜 Mee pok — SGD 6 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Kovan Café SG', body);
        bind('[data-kovan]', (el) => {
            const set = el.dataset.kovan === 'set';
            if (!this._pay(set ? 9 : 6)) return this._renderKovan(`Need SGD ${set ? 9 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 CORNER SET', '+12 HP/+5 stamina. Corner-café certification: renewed daily.');
                this._renderKovan('Corner set finished. +12 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍜 MEE POK', '+10 HP. Vinegar-to-chilli ratio: diplomatically balanced.');
                this._renderKovan('Mee pok slurped. +10 HP.');
            }
            this._save();
        });
    }

    _renderBartley(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Bartley Café — garden-edge calm, stream-side air.</div>
            <button data-bartley="set">🌿 Garden brunch set — SGD 16 (+16 HP, +10 stamina)</button>
            <button data-bartley="tea">🍵 Garden iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Bartley Café SG', body);
        bind('[data-bartley]', (el) => {
            const set = el.dataset.bartley === 'set';
            if (!this._pay(set ? 16 : 5)) return this._renderBartley(`Need SGD ${set ? 16 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌿 GARDEN BRUNCH', '+16 HP/+10 stamina. Stream-side seating: fully recharged.');
                this._renderBartley('Garden brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 GARDEN TEA', '+10 stamina. Leaf-shade technology at work.');
                this._renderBartley('Garden tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderTiongBahru(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏛️ Tiong Bahru Café — heritage blocks, unhurried kopi.</div>
            <button data-tiongbahru="set">🏛️ Heritage set breakfast — SGD 12 (+14 HP, +5 stamina)</button>
            <button data-tiongbahru="kopi">☕ Heritage kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏛️ Tiong Bahru Café SG', body);
        bind('[data-tiongbahru]', (el) => {
            const set = el.dataset.tiongbahru === 'set';
            if (!this._pay(set ? 12 : 4)) return this._renderTiongBahru(`Need SGD ${set ? 12 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏛️ HERITAGE SET', '+14 HP/+5 stamina. Streamlined-deco fuel: timeless.');
                this._renderTiongBahru('Heritage set finished. +14 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ HERITAGE KOPI', '+10 HP/+5 stamina. Old-town pace, correct strength.');
                this._renderTiongBahru('Heritage kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderJooChiat(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍰 Joo Chiat Café — Peranakan tiles, kaya done properly.</div>
            <button data-joochiat="set">🍰 Nyonya tea set — SGD 17 (+16 HP, +5 stamina)</button>
            <button data-joochiat="laksa">🍜 Joo Chiat laksa — SGD 8 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍰 Joo Chiat Café SG', body);
        bind('[data-joochiat]', (el) => {
            const set = el.dataset.joochiat === 'set';
            if (!this._pay(set ? 17 : 8)) return this._renderJooChiat(`Need SGD ${set ? 17 : 8}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍰 NYONYA TEA SET', '+16 HP/+5 stamina. Tile-grade elegance, edible edition.');
                this._renderJooChiat('Nyonya tea set finished. +16 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍜 JOO CHIAT LAKSA', '+12 HP. Coconut-rich, spoon-shortened by design.');
                this._renderJooChiat('Joo Chiat laksa slurped. +12 HP.');
            }
            this._save();
        });
    }

    _renderBoonLay(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Boon Lay Centre Café — Jurong-west mornings, no shortcuts.</div>
            <button data-boonlay="set">🍜 Centre set breakfast — SGD 12 (+14 HP, +5 stamina)</button>
            <button data-boonlay="wanton">🍜 Wanton mee — SGD 6 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Boon Lay Centre Café SG', body);
        bind('[data-boonlay]', (el) => {
            const set = el.dataset.boonlay === 'set';
            if (!this._pay(set ? 12 : 6)) return this._renderBoonLay(`Need SGD ${set ? 12 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 CENTRE SET', '+14 HP/+5 stamina. West-side fuel: full and frank.');
                this._renderBoonLay('Centre set finished. +14 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍜 WANTON MEE', '+10 HP. Char-siu-to-soup ratio: impeccably west.');
                this._renderBoonLay('Wanton mee slurped. +10 HP.');
            }
            this._save();
        });
    }

    _renderJurongEast(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Jurong East Hub Café — interchange energy, lake-district calm.</div>
            <button data-jurongeast="set">🏢 Hub brunch set — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-jurongeast="tea">🍵 Hub iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Jurong East Hub Café SG', body);
        bind('[data-jurongeast]', (el) => {
            const set = el.dataset.jurongeast === 'set';
            if (!this._pay(set ? 18 : 5)) return this._renderJurongEast(`Need SGD ${set ? 18 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🏢 HUB BRUNCH', '+16 HP/+10 stamina. Interchange pace, lake calm aftertaste.');
                this._renderJurongEast('Hub brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 HUB TEA', '+10 stamina. Platform-adjacent refreshment: delivered.');
                this._renderJurongEast('Hub tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderAlexandra(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Alexandra Café — village-edge calm, heritage air.</div>
            <button data-alexandra="set">🌿 Village set breakfast — SGD 14 (+15 HP, +5 stamina)</button>
            <button data-alexandra="kopi">☕ Village kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Alexandra Café SG', body);
        bind('[data-alexandra]', (el) => {
            const set = el.dataset.alexandra === 'set';
            if (!this._pay(set ? 14 : 4)) return this._renderAlexandra(`Need SGD ${set ? 14 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🌿 VILLAGE SET', '+15 HP/+5 stamina. Quiet-morning fuel, correctly brewed.');
                this._renderAlexandra('Village set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ VILLAGE KOPI', '+10 HP/+5 stamina. Strong enough for the whole estate.');
                this._renderAlexandra('Village kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderDelta(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌊 Delta Avenue Café — river-bend views, jetty-side calm.</div>
            <button data-delta="set">🌊 Riverside brunch set — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-delta="tea">🍵 Riverside iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌊 Delta Avenue Café SG', body);
        bind('[data-delta]', (el) => {
            const set = el.dataset.delta === 'set';
            if (!this._pay(set ? 18 : 5)) return this._renderDelta(`Need SGD ${set ? 18 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌊 RIVERSIDE BRUNCH', '+16 HP/+10 stamina. Delta air: premium, unhurried.');
                this._renderDelta('Riverside brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 RIVERSIDE TEA', '+10 stamina. Jetty shade doing quiet work.');
                this._renderDelta('Riverside tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderBukitBatok(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Bukit Batok Café — west-side mornings, properly fed.</div>
            <button data-bukitbatok="set">🍜 Centre set breakfast — SGD 11 (+14 HP, +5 stamina)</button>
            <button data-bukitbatok="nasi">🍛 Nasi lemak — SGD 8 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Bukit Batok Café SG', body);
        bind('[data-bukitbatok]', (el) => {
            const set = el.dataset.bukitbatok === 'set';
            if (!this._pay(set ? 11 : 8)) return this._renderBukitBatok(`Need SGD ${set ? 11 : 8}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 CENTRE SET', '+14 HP/+5 stamina. West-side fuel: no shortcuts taken.');
                this._renderBukitBatok('Centre set finished. +14 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍛 NASI LEMAK', '+12 HP. Coconut rice diplomacy: fully ratified.');
                this._renderBukitBatok('Nasi lemak eaten. +12 HP.');
            }
            this._save();
        });
    }

    _renderTamanJurong(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Taman Jurong Café — old-estate calm, coffee done right.</div>
            <button data-tamanjurong="set">🏢 Estate set lunch — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-tamanjurong="kopi">☕ Estate kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Taman Jurong Café SG', body);
        bind('[data-tamanjurong]', (el) => {
            const set = el.dataset.tamanjurong === 'set';
            if (!this._pay(set ? 18 : 4)) return this._renderTamanJurong(`Need SGD ${set ? 18 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🏢 ESTATE SET', '+16 HP/+10 stamina. Old-estate fuel: honest and hot.');
                this._renderTamanJurong('Estate set finished. +16 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ESTATE KOPI', '+10 HP/+5 stamina. Block-corner strength, delivered.');
                this._renderTamanJurong('Estate kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderBoonKeng(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Boon Keng Café — heartland corner, kopi done properly.</div>
            <button data-boonkeng="set">🍜 Corner set breakfast — SGD 10 (+14 HP, +5 stamina)</button>
            <button data-boonkeng="ckt">🍜 Char kway teow — SGD 7 (+11 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Boon Keng Café SG', body);
        bind('[data-boonkeng]', (el) => {
            const set = el.dataset.boonkeng === 'set';
            if (!this._pay(set ? 10 : 7)) return this._renderBoonKeng(`Need SGD ${set ? 10 : 7}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 CORNER SET', '+14 HP/+5 stamina. Corner-café standards: upheld daily.');
                this._renderBoonKeng('Corner set finished. +14 HP.');
            } else {
                try { std?.heal?.(11); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 11); }
                this._notify('🍜 CHAR KWAY TEOW', '+11 HP. Wok hei: present and accounted for.');
                this._renderBoonKeng('Char kway teow demolished. +11 HP.');
            }
            this._save();
        });
    }

    _renderLavender(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🪻 Lavender Street Café — street-corner calm, strong kopi.</div>
            <button data-lavender="set">🪻 Street set breakfast — SGD 16 (+15 HP, +5 stamina)</button>
            <button data-lavender="tea">🍵 Street iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🪻 Lavender Street Café SG', body);
        bind('[data-lavender]', (el) => {
            const set = el.dataset.lavender === 'set';
            if (!this._pay(set ? 16 : 5)) return this._renderLavender(`Need SGD ${set ? 16 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🪻 STREET SET', '+15 HP/+5 stamina. Corner fuel, street-approved.');
                this._renderLavender('Street set finished. +15 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 STREET TEA', '+10 stamina. Shaded tables doing quiet work.');
                this._renderLavender('Street tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderThomson(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Thomson Road Café — reservoir-edge calm, strong kopi.</div>
            <button data-thomson="set">🌿 Road set breakfast — SGD 15 (+15 HP, +5 stamina)</button>
            <button data-thomson="kopi">☕ Road kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Thomson Road Café SG', body);
        bind('[data-thomson]', (el) => {
            const set = el.dataset.thomson === 'set';
            if (!this._pay(set ? 15 : 4)) return this._renderThomson(`Need SGD ${set ? 15 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🌿 ROAD SET', '+15 HP/+5 stamina. Reservoir-road fuel: properly strong.');
                this._renderThomson('Road set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ROAD KOPI', '+10 HP/+5 stamina. Shaded-corner strength, delivered.');
                this._renderThomson('Road kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderMacPherson(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 MacPherson Café — market mornings, broth before business.</div>
            <button data-macpherson="set">🍜 Market set breakfast — SGD 16 (+16 HP, +5 stamina)</button>
            <button data-macpherson="laksa">🍜 Market laksa — SGD 8 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 MacPherson Café SG', body);
        bind('[data-macpherson]', (el) => {
            const set = el.dataset.macpherson === 'set';
            if (!this._pay(set ? 16 : 8)) return this._renderMacPherson(`Need SGD ${set ? 16 : 8}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 MARKET SET', '+16 HP/+5 stamina. Market-morning fuel: full and frank.');
                this._renderMacPherson('Market set finished. +16 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍜 MARKET LAKSA', '+12 HP. Coconut broth diplomacy: concluded.');
                this._renderMacPherson('Market laksa slurped. +12 HP.');
            }
            this._save();
        });
    }

    _renderDakota(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Dakota Café — market mornings, broth before business.</div>
            <button data-dakota="set">🍜 Market set breakfast — SGD 11 (+14 HP, +5 stamina)</button>
            <button data-dakota="char">🍛 Char siew rice — SGD 8 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Dakota Café SG', body);
        bind('[data-dakota]', (el) => {
            const set = el.dataset.dakota === 'set';
            if (!this._pay(set ? 11 : 8)) return this._renderDakota(`Need SGD ${set ? 11 : 8}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 MARKET SET', '+14 HP/+5 stamina. Market fuel: hot, fast, correct.');
                this._renderDakota('Market set finished. +14 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍛 CHAR SIEW RICE', '+12 HP. Glaze-to-rice ratio: diplomatically balanced.');
                this._renderDakota('Char siew rice eaten. +12 HP.');
            }
            this._save();
        });
    }

    _renderMountbatten(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Mountbatten Café — leafy-road calm, strong kopi.</div>
            <button data-mountbatten="set">🌿 Road set brunch — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-mountbatten="kopi">☕ Road kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Mountbatten Café SG', body);
        bind('[data-mountbatten]', (el) => {
            const set = el.dataset.mountbatten === 'set';
            if (!this._pay(set ? 18 : 4)) return this._renderMountbatten(`Need SGD ${set ? 18 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌿 ROAD SET', '+16 HP/+10 stamina. Leafy-road recharge: complete.');
                this._renderMountbatten('Road set finished. +16 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ROAD KOPI', '+10 HP/+5 stamina. Shaded-corner strength, delivered.');
                this._renderMountbatten('Road kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderKallang(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Kallang Café — riverside market mornings, strong shallot oil.</div>
            <button data-kallang="set">🍜 Market set breakfast — SGD 12 (+14 HP, +5 stamina)</button>
            <button data-kallang="ckt">🍜 Char kway teow — SGD 8 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Kallang Café SG', body);
        bind('[data-kallang]', (el) => {
            const set = el.dataset.kallang === 'set';
            if (!this._pay(set ? 12 : 8)) return this._renderKallang(`Need SGD ${set ? 12 : 8}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 MARKET SET', '+14 HP/+5 stamina. Riverside market fuel: hot and honest.');
                this._renderKallang('Market set finished. +14 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍜 CHAR KWAY TEOW', '+12 HP. Wok hei present, cockles accounted for.');
                this._renderKallang('Char kway teow demolished. +12 HP.');
            }
            this._save();
        });
    }

    _renderRochor(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌆 Rochor Café — city fringe calm, kopi with intent.</div>
            <button data-rochor="set">🌆 Fringe brunch set — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-rochor="kopi">☕ Fringe kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌆 Rochor Café SG', body);
        bind('[data-rochor]', (el) => {
            const set = el.dataset.rochor === 'set';
            if (!this._pay(set ? 18 : 4)) return this._renderRochor(`Need SGD ${set ? 18 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌆 FRINGE BRUNCH', '+16 HP/+10 stamina. City-fringe fuel: quietly premium.');
                this._renderRochor('Fringe brunch finished. +16 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ FRINGE KOPI', '+10 HP/+5 stamina. Strong enough for the whole road.');
                this._renderRochor('Fringe kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderJalanBesar(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Jalan Besar Café — market mornings, broth before business.</div>
            <button data-jalanbesar="set">🍜 Market set breakfast — SGD 12 (+14 HP, +5 stamina)</button>
            <button data-jalanbesar="char">🍛 Char siew rice — SGD 8 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Jalan Besar Café SG', body);
        bind('[data-jalanbesar]', (el) => {
            const set = el.dataset.jalanbesar === 'set';
            if (!this._pay(set ? 12 : 8)) return this._renderJalanBesar(`Need SGD ${set ? 12 : 8}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 MARKET SET', '+14 HP/+5 stamina. Market fuel: hot, fast, correct.');
                this._renderJalanBesar('Market set finished. +14 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍛 CHAR SIEW RICE', '+12 HP. Glaze-to-rice ratio: diplomatically balanced.');
                this._renderJalanBesar('Char siew rice eaten. +12 HP.');
            }
            this._save();
        });
    }

    _renderKingGeorge(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">👑 King George Café — avenue calm, kopi with intent.</div>
            <button data-kinggeorge="set">👑 Avenue brunch set — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-kinggeorge="epi">☕ Avenue kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('👑 King George Café SG', body);
        bind('[data-kinggeorge]', (el) => {
            const set = el.dataset.kinggeorge === 'set';
            if (!this._pay(set ? 18 : 4)) return this._renderKingGeorge(`Need SGD ${set ? 18 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('👑 AVENUE BRUNCH', '+16 HP/+10 stamina. Avenue fuel: quiet and premium.');
                this._renderKingGeorge('Avenue brunch finished. +16 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ AVENUE KOPI', '+10 HP/+5 stamina. Regal strength, street price.');
                this._renderKingGeorge('Avenue kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderGombak(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Gombak Café — north-side mornings, broth before business.</div>
            <button data-gombak="set">🍜 Market set breakfast — SGD 12 (+14 HP, +5 stamina)</button>
            <button data-gombak="nasi">🍛 Nasi lemak — SGD 8 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Gombak Café SG', body);
        bind('[data-gombak]', (el) => {
            const set = el.dataset.gombak === 'set';
            if (!this._pay(set ? 12 : 8)) return this._renderGombak(`Need SGD ${set ? 12 : 8}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🍜 MARKET SET', '+14 HP/+5 stamina. North-side fuel: hot and honest.');
                this._renderGombak('Market set finished. +14 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍛 NASI LEMAK', '+12 HP. Coconut rice diplomacy: fully ratified.');
                this._renderGombak('Nasi lemak eaten. +12 HP.');
            }
            this._save();
        });
    }

    _renderYioChuKang(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Yio Chu Kang Café — kampung-edge calm, kopi with intent.</div>
            <button data-yiochukang="set">🏢 Estate brunch set — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-yiochukang="kopi">☕ Estate kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Yio Chu Kang Café SG', body);
        bind('[data-yiochukang]', (el) => {
            const set = el.dataset.yiochukang === 'set';
            if (!this._pay(set ? 18 : 4)) return this._renderYioChuKang(`Need SGD ${set ? 18 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🏢 ESTATE BRUNCH', '+16 HP/+10 stamina. Kampung-edge fuel: quiet and premium.');
                this._renderYioChuKang('Estate brunch finished. +16 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ESTATE KOPI', '+10 HP/+5 stamina. Estate strength, delivered hot.');
                this._renderYioChuKang('Estate kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderSerangoonNorth(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Serangoon North Café — estate mornings, kopi with intent.</div>
            <button data-serangoonnorth="set">🏢 Estate set breakfast — SGD 14 (+15 HP, +5 stamina)</button>
            <button data-serangoonnorth="kopi">☕ Estate kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Serangoon North Café SG', body);
        bind('[data-serangoonnorth]', (el) => {
            const set = el.dataset.serangoonnorth === 'set';
            if (!this._pay(set ? 14 : 4)) return this._renderSerangoonNorth(`Need SGD ${set ? 14 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 ESTATE SET', '+15 HP/+5 stamina. North-estate fuel: hot and exact.');
                this._renderSerangoonNorth('Estate set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ESTATE KOPI', '+10 HP/+5 stamina. Block-corner strength, delivered.');
                this._renderSerangoonNorth('Estate kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderHougangNorth(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Hougang North Café — garden-edge calm, lor-mee mornings.</div>
            <button data-hougangnorth="set">🌿 Garden brunch set — SGD 17 (+16 HP, +10 stamina)</button>
            <button data-hougangnorth="lormee">🍜 Lor mee bowl — SGD 7 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Hougang North Café SG', body);
        bind('[data-hougangnorth]', (el) => {
            const set = el.dataset.hougangnorth === 'set';
            if (!this._pay(set ? 17 : 7)) return this._renderHougangNorth(`Need SGD ${set ? 17 : 7}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌿 GARDEN BRUNCH', '+16 HP/+10 stamina. Garden-edge recharge: complete.');
                this._renderHougangNorth('Garden brunch finished. +16 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍜 LOR MEE', '+12 HP. Gravy lake: mapped and conquered.');
                this._renderHougangNorth('Lor mee slurped. +12 HP.');
            }
            this._save();
        });
    }

    _renderDefu(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🔧 Defu Lane Café — workshop-row mornings, kopi with intent.</div>
            <button data-defu="set">🔧 Workshop set breakfast — SGD 13 (+14 HP, +5 stamina)</button>
            <button data-defu="kopi">☕ Workshop kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🔧 Defu Lane Café SG', body);
        bind('[data-defu]', (el) => {
            const set = el.dataset.defu === 'set';
            if (!this._pay(set ? 13 : 4)) return this._renderDefu(`Need SGD ${set ? 13 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🔧 WORKSHOP SET', '+14 HP/+5 stamina. Workshop fuel: torqued and hot.');
                this._renderDefu('Workshop set finished. +14 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ WORKSHOP KOPI', '+10 HP/+5 stamina. Spanner-grade strength, delivered.');
                this._renderDefu('Workshop kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderLorongChuan(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Lorong Chuan Café — estate calm, kopi done properly.</div>
            <button data-lorongchuan="set">🏢 Estate set lunch — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-lorongchuan="lor">🍜 Lor mee bowl — SGD 7 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Lorong Chuan Café SG', body);
        bind('[data-lorongchuan]', (el) => {
            const set = el.dataset.lorongchuan === 'set';
            if (!this._pay(set ? 18 : 7)) return this._renderLorongChuan(`Need SGD ${set ? 18 : 7}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🏢 ESTATE SET', '+16 HP/+10 stamina. Estate fuel: honest and hot.');
                this._renderLorongChuan('Estate set finished. +16 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍜 LOR MEE', '+12 HP. Gravy lake: mapped and conquered.');
                this._renderLorongChuan('Lor mee slurped. +12 HP.');
            }
            this._save();
        });
    }

    _renderSennett(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Sennett Café — estate mornings, kopi with intent.</div>
            <button data-sennett="set">🏢 Estate set breakfast — SGD 14 (+15 HP, +5 stamina)</button>
            <button data-sennett="kopi">☕ Estate kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Sennett Café SG', body);
        bind('[data-sennett]', (el) => {
            const set = el.dataset.sennett === 'set';
            if (!this._pay(set ? 14 : 4)) return this._renderSennett(`Need SGD ${set ? 14 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 ESTATE SET', '+15 HP/+5 stamina. Estate fuel: hot and exact.');
                this._renderSennett('Estate set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ESTATE KOPI', '+10 HP/+5 stamina. Block-corner strength, delivered.');
                this._renderSennett('Estate kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderKimKeat(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🍜 Kim Keat Café — heartland mornings, broth before business.</div>
            <button data-kimkeat="set">🍜 Estate set lunch — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-kimkeat="lor">🍜 Lor mee bowl — SGD 7 (+12 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🍜 Kim Keat Café SG', body);
        bind('[data-kimkeat]', (el) => {
            const set = el.dataset.kimkeat === 'set';
            if (!this._pay(set ? 18 : 7)) return this._renderKimKeat(`Need SGD ${set ? 18 : 7}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍜 ESTATE SET', '+16 HP/+10 stamina. Heartland fuel: honest and hot.');
                this._renderKimKeat('Estate set finished. +16 HP.');
            } else {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                this._notify('🍜 LOR MEE', '+12 HP. Gravy lake: mapped and conquered.');
                this._renderKimKeat('Lor mee slurped. +12 HP.');
            }
            this._save();
        });
    }

    _renderWhampoaWest(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Whampoa West Café — estate mornings, kopi with intent.</div>
            <button data-whitespace="set">🏢 Estate set breakfast — SGD 14 (+15 HP, +5 stamina)</button>
            <button data-whitespace="kopi">☕ Estate kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Whampoa West Café SG', body);
        bind('[data-whitespace]', (el) => {
            const set = el.dataset.whitespace === 'set';
            if (!this._pay(set ? 14 : 4)) return this._renderWhampoaWest(`Need SGD ${set ? 14 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 ESTATE SET', '+15 HP/+5 stamina. West-estate fuel: hot and exact.');
                this._renderWhampoaWest('Estate set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ESTATE KOPI', '+10 HP/+5 stamina. Block-corner strength, delivered.');
                this._renderWhampoaWest('Estate kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderTowner(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Towner Café — garden-edge calm, stream-side air.</div>
            <button data-towner="set">🌿 Garden brunch set — SGD 17 (+16 HP, +10 stamina)</button>
            <button data-towner="tea">🍵 Garden iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Towner Café SG', body);
        bind('[data-towner]', (el) => {
            const set = el.dataset.towner === 'set';
            if (!this._pay(set ? 17 : 5)) return this._renderTowner(`Need SGD ${set ? 17 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌿 GARDEN BRUNCH', '+16 HP/+10 stamina. Garden-edge recharge: complete.');
                this._renderTowner('Garden brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 GARDEN TEA', '+10 stamina. Leaf-shade technology at work.');
                this._renderTowner('Garden tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderBenson(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Benson Café — estate mornings, kopi with intent.</div>
            <button data-benson="set">🏢 Estate set breakfast — SGD 14 (+15 HP, +5 stamina)</button>
            <button data-benson="kopi">☕ Estate kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Benson Café SG', body);
        bind('[data-benson]', (el) => {
            const set = el.dataset.benson === 'set';
            if (!this._pay(set ? 14 : 4)) return this._renderBenson(`Need SGD ${set ? 14 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 ESTATE SET', '+15 HP/+5 stamina. Estate fuel: hot and exact.');
                this._renderBenson('Estate set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ESTATE KOPI', '+10 HP/+5 stamina. Block-corner strength, delivered.');
                this._renderBenson('Estate kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderGeylangBahru(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Geylang Bahru Café — estate calm, kopi done properly.</div>
            <button data-geylangbahru="set">🏢 Estate brunch set — SGD 17 (+16 HP, +10 stamina)</button>
            <button data-geylangbahru="tea">🍵 Estate iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Geylang Bahru Café SG', body);
        bind('[data-geylangbahru]', (el) => {
            const set = el.dataset.geylangbahru === 'set';
            if (!this._pay(set ? 17 : 5)) return this._renderGeylangBahru(`Need SGD ${set ? 17 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🏢 ESTATE BRUNCH', '+16 HP/+10 stamina. Bahru-side fuel: quiet and premium.');
                this._renderGeylangBahru('Estate brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 ESTATE TEA', '+10 stamina. Shaded tables doing quiet work.');
                this._renderGeylangBahru('Estate tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderAljuniedGarden(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Aljunied Garden Café — estate calm, kopi done properly.</div>
            <button data-aljuniedgdn="set">🌿 Garden set breakfast — SGD 13 (+14 HP, +5 stamina)</button>
            <button data-aljuniedgdn="kopi">☕ Garden kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Aljunied Garden Café SG', body);
        bind('[data-aljuniedgdn]', (el) => {
            const set = el.dataset.aljuniedgdn === 'set';
            if (!this._pay(set ? 13 : 4)) return this._renderAljuniedGarden(`Need SGD ${set ? 13 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(14); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 14); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🌿 GARDEN SET', '+14 HP/+5 stamina. Garden-side fuel: quiet and correct.');
                this._renderAljuniedGarden('Garden set finished. +14 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ GARDEN KOPI', '+10 HP/+5 stamina. Leaf-shade strength, delivered.');
                this._renderAljuniedGarden('Garden kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderUpperSerangoon(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Upper Serangoon Café — estate calm, kopi with intent.</div>
            <button data-uppserangoon="set">🏢 Estate brunch set — SGD 17 (+16 HP, +10 stamina)</button>
            <button data-uppserangoon="tea">🍵 Estate iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Upper Serangoon Café SG', body);
        bind('[data-uppserangoon]', (el) => {
            const set = el.dataset.uppserangoon === 'set';
            if (!this._pay(set ? 17 : 5)) return this._renderUpperSerangoon(`Need SGD ${set ? 17 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🏢 ESTATE BRUNCH', '+16 HP/+10 stamina. Upper-estate fuel: quiet and premium.');
                this._renderUpperSerangoon('Estate brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 ESTATE TEA', '+10 stamina. Shaded tables doing quiet work.');
                this._renderUpperSerangoon('Estate tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderBartleyRoad(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Bartley Road Café — estate mornings, kopi with intent.</div>
            <button data-bartleyroad="set">🏢 Road set breakfast — SGD 15 (+15 HP, +5 stamina)</button>
            <button data-bartleyroad="kopi">☕ Road kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Bartley Road Café SG', body);
        bind('[data-bartleyroad]', (el) => {
            const set = el.dataset.bartleyroad === 'set';
            if (!this._pay(set ? 15 : 4)) return this._renderBartleyRoad(`Need SGD ${set ? 15 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 ROAD SET', '+15 HP/+5 stamina. Road-side fuel: hot and exact.');
                this._renderBartleyRoad('Road set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ROAD KOPI', '+10 HP/+5 stamina. Corner strength, delivered hot.');
                this._renderBartleyRoad('Road kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderPotongPasirNorth(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Potong Pasir North Café — quiet heartland mornings, proper kopi.</div>
            <button data-potongpasir="set">🌿 Kopi + toast set — SGD 8 (+12 HP, +5 stamina)</button>
            <button data-potongpasir="mee">🍜 Mee goreng — SGD 6 (+10 HP)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Potong Pasir North Café SG', body);
        bind('[data-potongpasir]', (el) => {
            const set = el.dataset.potongpasir === 'set';
            if (!this._pay(set ? 8 : 6)) return this._renderPotongPasirNorth(`Need SGD ${set ? 8 : 6}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(12); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 12); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🌿 KOPI + TOAST SET', '+12 HP/+5 stamina. North-side calm: correctly brewed.');
                this._renderPotongPasirNorth('Kopi + toast finished. +12 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                this._notify('🍜 MEE GORENG', '+10 HP. Wok hei: politely present, loudly delicious.');
                this._renderPotongPasirNorth('Mee goreng demolished. +10 HP.');
            }
            this._save();
        });
    }

    _renderKovanBartley(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Kovan Bartley Café — estate mornings, kopi with intent.</div>
            <button data-kovanbartley="set">🏢 Estate set breakfast — SGD 14 (+15 HP, +5 stamina)</button>
            <button data-kovanbartley="kopi">☕ Estate kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Kovan Bartley Café SG', body);
        bind('[data-kovanbartley]', (el) => {
            const set = el.dataset.kovanbartley === 'set';
            if (!this._pay(set ? 14 : 4)) return this._renderKovanBartley(`Need SGD ${set ? 14 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 ESTATE SET', '+15 HP/+5 stamina. Estate fuel: hot and exact.');
                this._renderKovanBartley('Estate set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ESTATE KOPI', '+10 HP/+5 stamina. Block-corner strength, delivered.');
                this._renderKovanBartley('Estate kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderUpperPaya(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Upper Paya Lebar Café — quarter calm, kopi done right.</div>
            <button data-upperpaya="set">🏢 Quarter brunch set — SGD 19 (+17 HP, +10 stamina)</button>
            <button data-upperpaya="tea">🍵 Quarter iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Upper Paya Lebar Café SG', body);
        bind('[data-upperpaya]', (el) => {
            const set = el.dataset.upperpaya === 'set';
            if (!this._pay(set ? 19 : 5)) return this._renderUpperPaya(`Need SGD ${set ? 19 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(17); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 17); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🏢 QUARTER BRUNCH', '+17 HP/+10 stamina. Quarter fuel: polished and hot.');
                this._renderUpperPaya('Quarter brunch finished. +17 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 QUARTER TEA', '+10 stamina. Shaded-quarter refreshment, delivered.');
                this._renderUpperPaya('Quarter tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderKallangBahru(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Kallang Bahru Café — estate mornings, kopi with intent.</div>
            <button data-kallangbahru="set">🏢 Estate set breakfast — SGD 15 (+15 HP, +5 stamina)</button>
            <button data-kallangbahru="kopi">☕ Estate kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Kallang Bahru Café SG', body);
        bind('[data-kallangbahru]', (el) => {
            const set = el.dataset.kallangbahru === 'set';
            if (!this._pay(set ? 15 : 4)) return this._renderKallangBahru(`Need SGD ${set ? 15 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 ESTATE SET', '+15 HP/+5 stamina. Bahru-side fuel: hot and exact.');
                this._renderKallangBahru('Estate set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ESTATE KOPI', '+10 HP/+5 stamina. Block-corner strength, delivered.');
                this._renderKallangBahru('Estate kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderBendemeerWest(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Bendemeer West Café — river-bend calm, kopi done right.</div>
            <button data-bendemeerwest="set">🌿 Riverside brunch set — SGD 17 (+16 HP, +10 stamina)</button>
            <button data-bendemeerwest="tea">🍵 Riverside iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Bendemeer West Café SG', body);
        bind('[data-bendemeerwest]', (el) => {
            const set = el.dataset.bendemeerwest === 'set';
            if (!this._pay(set ? 17 : 5)) return this._renderBendemeerWest(`Need SGD ${set ? 17 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌿 RIVERSIDE BRUNCH', '+16 HP/+10 stamina. West-bend recharge: complete.');
                this._renderBendemeerWest('Riverside brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 RIVERSIDE TEA', '+10 stamina. Jetty shade doing quiet work.');
                this._renderBendemeerWest('Riverside tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderWhampoaEast(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Whampoa East Café — estate mornings, kopi with intent.</div>
            <button data-whampoaeast="set">🏢 Estate set breakfast — SGD 15 (+15 HP, +5 stamina)</button>
            <button data-whampoaeast="kopi">☕ Estate kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Whampoa East Café SG', body);
        bind('[data-whampoaeast]', (el) => {
            const set = el.dataset.whampoaeast === 'set';
            if (!this._pay(set ? 15 : 4)) return this._renderWhampoaEast(`Need SGD ${set ? 15 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 ESTATE SET', '+15 HP/+5 stamina. East-estate fuel: hot and exact.');
                this._renderWhampoaEast('Estate set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ESTATE KOPI', '+10 HP/+5 stamina. Block-corner strength, delivered.');
                this._renderWhampoaEast('Estate kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderKallangWest(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Kallang West Café — estate calm, kopi done properly.</div>
            <button data-kallangwest="set">🏢 Estate brunch set — SGD 17 (+16 HP, +10 stamina)</button>
            <button data-kallangwest="tea">🍵 Estate iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Kallang West Café SG', body);
        bind('[data-kallangwest]', (el) => {
            const set = el.dataset.kallangwest === 'set';
            if (!this._pay(set ? 17 : 5)) return this._renderKallangWest(`Need SGD ${set ? 17 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🏢 ESTATE BRUNCH', '+16 HP/+10 stamina. West-estate fuel: quiet and premium.');
                this._renderKallangWest('Estate brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 ESTATE TEA', '+10 stamina. Shaded tables doing quiet work.');
                this._renderKallangWest('Estate tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderDefuLane(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🔧 Defu Lane Café — workshop-row mornings, kopi with intent.</div>
            <button data-defulane="set">🔧 Workshop set breakfast — SGD 14 (+15 HP, +5 stamina)</button>
            <button data-defulane="kopi">☕ Workshop kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🔧 Defu Lane Café SG', body);
        bind('[data-defulane]', (el) => {
            const set = el.dataset.defulane === 'set';
            if (!this._pay(set ? 14 : 4)) return this._renderDefuLane(`Need SGD ${set ? 14 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🔧 WORKSHOP SET', '+15 HP/+5 stamina. Lane fuel: torqued and hot.');
                this._renderDefuLane('Workshop set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ WORKSHOP KOPI', '+10 HP/+5 stamina. Spanner-grade strength, delivered.');
                this._renderDefuLane('Workshop kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderBendemeerRoad(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🌿 Bendemeer Road Café — river-bend calm, kopi done right.</div>
            <button data-bendemeerroad="set">🌿 Road brunch set — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-bendemeerroad="tea">🍵 Road iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🌿 Bendemeer Road Café SG', body);
        bind('[data-bendemeerroad]', (el) => {
            const set = el.dataset.bendemeerroad === 'set';
            if (!this._pay(set ? 18 : 5)) return this._renderBendemeerRoad(`Need SGD ${set ? 18 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🌿 ROAD BRUNCH', '+16 HP/+10 stamina. Bend-side fuel: quiet and premium.');
                this._renderBendemeerRoad('Road brunch finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 ROAD TEA', '+10 stamina. Shaded tables doing quiet work.');
                this._renderBendemeerRoad('Road tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _renderSennettWest(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🏢 Sennett West Café — estate mornings, kopi with intent.</div>
            <button data-sennetwest="set">🏢 Estate set breakfast — SGD 15 (+15 HP, +5 stamina)</button>
            <button data-sennetwest="kopi">☕ Estate kopi — SGD 4 (+10 HP, +5 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏢 Sennett West Café SG', body);
        bind('[data-sennetwest]', (el) => {
            const set = el.dataset.sennetwest === 'set';
            if (!this._pay(set ? 15 : 4)) return this._renderSennettWest(`Need SGD ${set ? 15 : 4}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(15); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 15); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('🏢 ESTATE SET', '+15 HP/+5 stamina. West-estate fuel: hot and exact.');
                this._renderSennettWest('Estate set finished. +15 HP.');
            } else {
                try { std?.heal?.(10); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 10); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 5);
                this._notify('☕ ESTATE KOPI', '+10 HP/+5 stamina. Block-corner strength, delivered.');
                this._renderSennettWest('Estate kopi downed. +10 HP.');
            }
            this._save();
        });
    }

    _renderDefuRoad(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">🔧 Defu Road Café — workshop-row mornings, kopi done right.</div>
            <button data-defuroad="set">🔧 Workshop set lunch — SGD 18 (+16 HP, +10 stamina)</button>
            <button data-defuroad="tea">🍵 Workshop iced tea — SGD 5 (+10 stamina)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🔧 Defu Road Café SG', body);
        bind('[data-defuroad]', (el) => {
            const set = el.dataset.defuroad === 'set';
            if (!this._pay(set ? 18 : 5)) return this._renderDefuRoad(`Need SGD ${set ? 18 : 5}.`);
            const std = this.game.gtaStandard;
            if (set) {
                try { std?.heal?.(16); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 16); }
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🔧 WORKSHOP SET', '+16 HP/+10 stamina. Row fuel: torqued and hot.');
                this._renderDefuRoad('Workshop set finished. +16 HP.');
            } else {
                if (std) std.stamina = Math.min(100, (std.stamina || 0) + 10);
                this._notify('🍵 WORKSHOP TEA', '+10 stamina. Bench-side refreshment, delivered.');
                this._renderDefuRoad('Workshop tea downed. +10 stamina.');
            }
            this._save();
        });
    }

    _nearestVehicleTo(point, maxDist = 30) {
        let best = null, bestD = Infinity;
        try {
            // v4.119: 1s TTL-cached vehicle list (was full-scene traverse per panel render)
            const now = performance.now();
            if (!this._vehicleListCache || now - this._vehicleListCache.at >= 1000) {
                const list = [];
                this.scene.traverse((o) => {
                    const t = o.userData?.type;
                    if (typeof t === 'string' && t.includes('Vehicle') && o.position) list.push(o);
                });
                this._vehicleListCache = { at: now, list };
            }
            for (const o of this._vehicleListCache.list) {
                if (o.parent === null) continue; // v4.127: detached since snapshot
                const d = Math.hypot(o.position.x - point.x, o.position.z - point.z);
                if (d < bestD) { bestD = d; best = o; }
            }
        } catch (e) { /* ignore */ }
        return best && bestD <= maxDist ? { vehicle: best, distance: bestD } : null;
    }

    _renderPitstop(msg = '') {
        const def = this.shops.pitstop;
        const found = this._nearestVehicleTo(def.exterior, 35);
        const v = found?.vehicle;
        const body = `<div style="margin-bottom:8px">🔧 Pitstop Auto — nearest car: <b>${v ? (v.userData.type || 'vehicle') + ' (' + Math.round(found.distance) + ' m)' : 'none nearby'}</b></div>
            <button data-svc="repair" ${v ? '' : 'disabled style="opacity:.5"'}>🔩 Full repair — SGD 150</button>
            <button data-svc="nitro" ${v ? '' : 'disabled style="opacity:.5"'}>🔥 Nitro refill ×3 — SGD 100</button>
            <button data-svc="spoiler" ${v ? '' : 'disabled style="opacity:.5"'}>🏎️ GT spoiler fitting — SGD 250</button>
            <button data-svc="paint" ${v ? '' : 'disabled style="opacity:.5"'}>🎨 Premium respray — SGD 200</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🔧 Pitstop Auto SG', body);
        bind('[data-svc]', (el) => {
            const f2 = this._nearestVehicleTo(def.exterior, 35);
            const veh = f2?.vehicle;
            if (!veh) return this._renderPitstop('No vehicle nearby to work on.');
            veh.userData.drive = veh.userData.drive || { speed: 0, steering: 0, condition: 100, distance: 0, nitroCharges: 0 };
            const svc = el.dataset.svc;
            if (svc === 'repair') {
                if (!this._pay(150)) return this._renderPitstop('Need SGD 150.');
                veh.userData.drive.condition = 100;
                this._notify('🔧 PITSTOP', 'Fully repaired.');
            } else if (svc === 'nitro') {
                if (!this._pay(100)) return this._renderPitstop('Need SGD 100.');
                veh.userData.drive.nitroCharges = (veh.userData.drive.nitroCharges || 0) + 3;
                this._notify('🔥 NITRO', `+3 charges (total ${veh.userData.drive.nitroCharges}). Hold N.`);
            } else if (svc === 'spoiler') {
                if (!this._pay(250)) return this._renderPitstop('Need SGD 250.');
                veh.userData.tuning = veh.userData.tuning || { engine: 0, grip: 0, armor: 0, nitro: 0 };
                veh.userData.tuning.engine = Math.max(2, veh.userData.tuning.engine || 0);
                try { this._applyTuningVisuals(veh); } catch (e) { /* ignore */ }
                this._notify('🏎️ SPOILER', 'GT wing fitted. Looks fast already.');
            } else if (svc === 'paint') {
                if (!this._pay(200)) return this._renderPitstop('Need SGD 200.');
                this._respray(veh);
                this._notify('🎨 PAINT', 'Premium respray done.');
            }
            this._save();
            this._renderPitstop('Done — anything else?');
        });
    }

    _renderMart(msg = '') {
        const body = `<div style="margin-bottom:8px">🛒 24H Marts — open all night, like every good GTA shop.</div>
            <button data-item="drink">⚡ Energy Drink — SGD 3 (full stamina)</button>
            <button data-item="snack">🍫 Snack Bar — SGD 4 (+25 HP)</button>
            <button data-item="scratch">🎟️ Scratch Card — SGD 20 (win up to SGD 500)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🛒 24H Marts SG', body);
        bind('[data-item]', (el) => {
            const item = el.dataset.item;
            const prices = { drink: 3, snack: 4, scratch: 20 };
            if (!this._pay(prices[item])) return this._renderMart('Not enough cash.');
            const p = this.player;
            const std = this.game.gtaStandard;
            if (item === 'drink') {
                if (std) std.stamina = 100;
                this._notify('⚡ ENERGY DRINK', 'Stamina refilled. Buzzing!');
                this._renderMart('Buzzing on energy drink.');
            } else if (item === 'snack') {
                try { std?.heal?.(25); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 25); }
                this._notify('🍫 SNACK BAR', '+25 HP. Tastes like victory.');
                this._renderMart('Snack eaten. +25 HP.');
            } else {
                const roll = Math.random();
                const win = roll < 0.5 ? 0 : roll < 0.8 ? 50 : roll < 0.95 ? 150 : 500;
                if (win > 0) p.money = (p.money || 0) + win;
                this._notify('🎟️ SCRATCH CARD', win > 0 ? `WINNER! +SGD ${win}` : 'Blank card. SGD 20 down the drain.');
                this._renderMart(win > 0 ? `You won SGD ${win}!` : 'Blank… try again?');
            }
            this._save();
        });
    }

    _ensureDrone() {
        const p = this.player;
        if (!p?.droneOwned || this._drone) return;
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.55),
            new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.5 }));
        body.castShadow = true;
        g.add(body);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0x22d3ee, emissiveIntensity: 1.6 }));
        eye.position.set(0, -0.05, 0.3);
        g.add(eye);
        this._droneRotors = [];
        for (const [rx, rz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
            const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 12),
                new THREE.MeshBasicMaterial({ color: 0x9ca3af, transparent: true, opacity: 0.55 }));
            rotor.position.set(rx, 0.12, rz);
            g.add(rotor);
            this._droneRotors.push(rotor);
        }
        this.scene.add(g);
        this._drone = g;
    }

    _updateDrone(dt) {
        if (!this.player?.droneOwned) return;
        this._ensureDrone();
        if (!this._drone) return;
        const t = performance.now() / 1000;
        const p = this._pos ? this._pos() : this.player.position;
        this._drone.position.set(
            p.x + Math.sin(t * 0.7) * 2.4,
            p.y + 2.7 + Math.sin(t * 2.3) * 0.18,
            p.z + Math.cos(t * 0.7) * 2.4
        );
        this._drone.rotation.y = t * 0.7;
        for (const r of this._droneRotors || []) r.rotation.y += dt * 40;
    }

    _renderFerry(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">⛴️ Marina South Ferry — Sentosa beach in minutes, no ERP anxiety.</div>
            <button data-ticket="1">🎟️ Ferry ticket to Sentosa — SGD 30</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('⛴️ Marina South Ferry Terminal', body);
        bind('[data-ticket]', () => {
            if (!this._pay(30)) return this._renderFerry('Need SGD 30 for the ticket.');
            this._closePanel();
            this.insideShop = null;
            if (this._snakeTimer) { clearInterval(this._snakeTimer); this._snakeTimer = null; }
            if (p) {
                if (p.isInVehicle) { try { p.exitVehicle(); } catch (e) { /* ignore */ } }
                p.position.set(0, 1, 238);
                p.velocity?.set?.(0, 0, 0);
                if (p.mesh) p.mesh.position.copy(p.position);
            }
            this._notify('⛴️ SENTOSA', 'You arrived at Sentosa beach. RydeMe can bring you home.');
            this._save();
        });
    }

    _renderArcade(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:6px">🕹️ Snake — eat pellets, cash out points at SGD 2/pt. Arrows below or swipe keys.</div>
            <canvas data-snake width="240" height="240" style="width:240px;height:240px;background:#052e16;border:2px solid #4ade80;border-radius:8px;display:block;margin:6px auto"></canvas>
            <div style="text-align:center;font-size:18px">
                <button data-dir="up" style="width:52px;height:44px">⬆️</button><br>
                <button data-dir="left" style="width:52px;height:44px">⬅️</button>
                <button data-dir="down" style="width:52px;height:44px">⬇️</button>
                <button data-dir="right" style="width:52px;height:44px">➡️</button>
            </div>
            <button data-cashout="1">💰 Cash out (<span data-score>0</span> pts)</button>
            <button data-restart="1">🔄 Restart run</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🕹️ Timezone Arcade SG', body);
        const canvas = this.panelEl.querySelector('[data-snake]');
        const ctx = canvas?.getContext?.('2d');
        const scoreEl = this.panelEl.querySelector('[data-score]');
        const CELL = 12, N = 20;
        let snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
        let dir = { x: 1, y: 0 }, pending = { x: 1, y: 0 };
        let food = { x: 15, y: 10 };
        let score = 0, alive = true;
        const draw = () => {
            if (!ctx) return;
            ctx.fillStyle = '#052e16'; ctx.fillRect(0, 0, 240, 240);
            ctx.fillStyle = '#facc15';
            ctx.fillRect(food.x * CELL + 2, food.y * CELL + 2, CELL - 4, CELL - 4);
            snake.forEach((s, i) => {
                ctx.fillStyle = i === 0 ? '#4ade80' : '#22c55e';
                ctx.fillRect(s.x * CELL + 1, s.y * CELL + 1, CELL - 2, CELL - 2);
            });
            if (scoreEl) scoreEl.textContent = String(score);
        };
        const step = () => {
            if (!alive || !ctx) return;
            dir = pending;
            const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
            if (head.x < 0 || head.y < 0 || head.x >= N || head.y >= N
                || snake.some(s => s.x === head.x && s.y === head.y)) {
                alive = false;
                this._renderArcade(`💀 Game over — ${score} pts. Cash out or restart!`);
                return;
            }
            snake.unshift(head);
            if (head.x === food.x && head.y === food.y) {
                score += 10;
                food = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) };
            } else {
                snake.pop();
            }
            draw();
        };
        if (this._snakeTimer) clearInterval(this._snakeTimer);
        this._snakeTimer = setInterval(step, 160);
        this._snakeSetDir = (d) => {
            const map = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
            const nd = map[d];
            if (nd && !(nd.x === -dir.x && nd.y === -dir.y)) pending = nd;
        };
        bind('[data-dir]', (el) => this._snakeSetDir?.(el.dataset.dir));
        bind('[data-restart]', () => this._renderArcade('New run — good luck!'));
        bind('[data-cashout]', () => {
            if (score <= 0) return this._renderArcade('No points yet — play first!');
            const payout = score * 2;
            p.money = (p.money || 0) + payout;
            this._notify('🕹️ ARCADE', `Cashed out ${score} pts for SGD ${payout}.`);
            this._save();
            score = 0;
            alive = false;
            if (this._snakeTimer) { clearInterval(this._snakeTimer); this._snakeTimer = null; }
            this._renderArcade(`Cashed out +SGD ${payout}!`);
        });
        draw();
    }

    _renderElectronics(msg = '') {
        const p = this.player;
        const clonerOwned = p.keyCloner || this.game.gtaVI?.plugins?.keyCloner;
        const body = `<div style="margin-bottom:8px">🔌 Gadgets of questionable legality. No receipt, no questions.</div>
            <button data-buy="cloner">${clonerOwned ? '🔑 Key Cloner — INSTALLED ✓' : '🔑 Key Cloner — SGD 800 (unlock cars quietly)'}</button>
            <button data-buy="drone">${p.droneOwned ? '🛸 Drone — OWNED ✓ (following you)' : '🛸 Survey Drone — SGD 500 (companion drone)'}</button>
            <button data-buy="nvg">${p.nightVision ? '🥽 Night-Vision Goggles — OWNED ✓' : '🥽 Night-Vision Goggles — SGD 600'}</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🔌 Sim Lim SG — Electronics', body);
        bind('[data-buy]', (el) => {
            const item = el.dataset.buy;
            if (item === 'cloner') {
                if (clonerOwned) return this._renderElectronics('Key Cloner already installed.');
                if (!this._pay(800)) return this._renderElectronics('Need SGD 800.');
                p.keyCloner = true;
                if (this.game.gtaVI) this.game.gtaVI.plugins.keyCloner = true;
                this._notify('🔑 KEY CLONER', 'Locked cars now open quietly (trackers still alert).');
            } else if (item === 'drone') {
                if (p.droneOwned) return this._renderElectronics('Drone already following you.');
                if (!this._pay(500)) return this._renderElectronics('Need SGD 500.');
                p.droneOwned = true;
                this._ensureDrone();
                this._notify('🛸 DRONE', 'Survey drone deployed. It follows you everywhere.');
            } else if (item === 'nvg') {
                if (p.nightVision) return this._renderElectronics('Goggles already owned.');
                if (!this._pay(600)) return this._renderElectronics('Need SGD 600.');
                p.nightVision = true;
                try {
                    const c = this.game.renderer?.domElement;
                    if (c) c.style.filter = 'brightness(1.18) hue-rotate(18deg) saturate(1.1)';
                } catch (e) { /* ignore */ }
                this._notify('🥽 NIGHT VISION', 'Goggles on — the city looks greener already.');
            }
            this._save();
            this._renderElectronics('Purchase complete.');
        });
    }

    _renderPawnshop(msg = '') {
        const vi = this.game.gtaVI;
        const loot = vi?.lootBag || 0;
        const body = `<div style="margin-bottom:8px">💰 Cash Converters SG — we buy, no questions. 70% is better than Ah Kow's fence (60%).</div>
            <button data-sell="1" ${loot > 0 ? '' : 'disabled style="opacity:.5"'}>♻️ Sell loot bag (SGD ${loot}) at 70% — SGD ${Math.floor(loot * 0.7)}</button>
            <button data-buypistol="1">${this.player.weapons?.pistol ? '🔫 Pistol — OWNED ✓' : '🔫 Second-hand Pistol — SGD 150'}</button>
            <button data-buyarmor="1">🛡️ Second-hand Armor +100 — SGD 200</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('💰 Cash Converters SG', body);
        bind('[data-sell]', () => {
            if (!vi || vi.lootBag <= 0) return;
            const payout = Math.floor(vi.lootBag * 0.7);
            vi.lootBag = 0;
            this.player.money = (this.player.money || 0) + payout;
            vi.stats.fenceSales++;
            vi.profile.add(3, 'pawned quietly');
            this._notify('💰 PAWNED', `+SGD ${payout} (70% pawn rate).`);
            this._save();
            this._renderPawnshop(`Sold! +SGD ${payout}.`);
        });
        bind('[data-buypistol]', () => {
            const p = this.player;
            p.weapons = p.weapons || {};
            if (p.weapons.pistol) return this._renderPawnshop('You already pack a pistol.');
            if (!this._pay(150)) return this._renderPawnshop('Need SGD 150.');
            p.weapons.pistol = true;
            p.equippedWeapon = 'pistol';
            this._notify('🔫 PISTOL', 'Second-hand, first quality. Equipped.');
            this._save();
            this._renderPawnshop('Pistol purchased and equipped.');
        });
        bind('[data-buyarmor]', () => {
            const p = this.player;
            if ((p.armor || 0) >= 100) return this._renderPawnshop('Armor already full.');
            if (!this._pay(200)) return this._renderPawnshop('Need SGD 200.');
            p.armor = p.maxArmor || 100;
            this._notify('🛡️ ARMOR', 'Second-hand vest fitted (+100).');
            this._save();
            this._renderPawnshop('Armor fitted.');
        });
    }

    _applyTattooMesh(id) {
        const p = this.player;
        if (!p?.mesh) return;
        const colors = { tribal: 0x111827, orchid: 0xec4899, anchor: 0x2563eb, dragon: 0xdc2626 };
        const color = colors[id];
        if (color === undefined) return;
        if (!p._tattooMesh) {
            p._tattooMesh = new THREE.Mesh(
                new THREE.BoxGeometry(0.36, 0.52, 0.05),
                new THREE.MeshStandardMaterial({ color, roughness: 0.6, emissive: color, emissiveIntensity: 0.15 })
            );
            p._tattooMesh.position.set(0, 1.05, 0.34);
            p.mesh.add(p._tattooMesh);
        } else {
            p._tattooMesh.material.color.setHex(color);
            p._tattooMesh.material.emissive.setHex(color);
        }
    }

    _renderTattoo(msg = '') {
        const p = this.player;
        const designs = [
            { id: 'tribal', name: 'Tribal Band', price: 200, color: 0x111827 },
            { id: 'orchid', name: 'Orchid Sleeve', price: 300, color: 0xec4899 },
            { id: 'anchor', name: 'Anchor', price: 400, color: 0x2563eb },
            { id: 'dragon', name: 'Dragon', price: 800, color: 0xdc2626 },
        ];
        const rows = designs.map(d => {
            const owned = p.tattoos?.includes(d.id);
            const worn = p.currentTattoo === d.id;
            return `<button data-tattoo="${d.id}">${worn ? '▶' : owned ? '✓' : '✒️'} ${d.name} — ${worn ? 'INKED' : owned ? 'owned · click to apply' : 'SGD ' + d.price}</button>`;
        }).join('');
        const bind = this._panel('✒️ Golden Mile Tattoo', rows + `<div style="color:#fde68a;margin-top:6px">${msg}</div>`);
        bind('[data-tattoo]', (el) => {
            const d = designs.find(x => x.id === el.dataset.tattoo);
            p.tattoos = p.tattoos || [];
            if (!p.tattoos.includes(d.id)) {
                if (!this._pay(d.price)) { this._renderTattoo('Not enough cash.'); return; }
                p.tattoos.push(d.id);
            }
            p.currentTattoo = d.id;
            this._applyTattooMesh(d.id);
            this._notify('✒️ TATTOO', `${d.name} inked. Looking sharp.`);
            this._save();
            this._renderTattoo(`${d.name} applied.`);
        });
    }

    _applyHair(style) {
        const p = this.player;
        if (!p?.mesh) return;
        if (p._hairMesh) { p.mesh.remove(p._hairMesh); p._hairMesh.geometry?.dispose?.(); p._hairMesh = null; }
        const _baseHair = p.mesh.getObjectByName?.('baseHair');
        if (_baseHair) _baseHair.visible = (style === 'bald'); // v4.38 realism pass
        if (style === 'bald') return;
        let mesh = null;
        if (style === 'cap') {
            mesh = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 12),
                new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.8 }));
            mesh.position.set(0, 1.92, 0);
        } else if (style === 'mohawk') {
            mesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.38, 0.52),
                new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 }));
            mesh.position.set(0, 1.98, 0);
        } else if (style === 'long') {
            mesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.9 }));
            mesh.position.set(0, 1.78, 0.09);
            mesh.scale.set(1, 1.25, 1);
        }
        if (mesh) { mesh.castShadow = true; p.mesh.add(mesh); p._hairMesh = mesh; }
    }

    _renderBarber(msg = '') {
        const p = this.player;
        const styles = [
            { id: 'bald', name: 'Bald', price: 0 },
            { id: 'buzz', name: 'Buzz Cut', price: 20 },
            { id: 'cap', name: 'Snapback Cap', price: 50 },
            { id: 'mohawk', name: 'Mohawk', price: 80 },
            { id: 'long', name: 'Long Hair', price: 100 },
        ];
        p.hairStyles = p.hairStyles || ['bald'];
        const rows = styles.map(s => {
            const owned = p.hairStyles.includes(s.id);
            const worn = (p.hairStyle || 'bald') === s.id;
            return `<button data-hair="${s.id}">${worn ? '▶' : owned ? '✓' : '✂️'} ${s.name} — ${worn ? 'CURRENT' : owned ? 'owned · click to wear' : 'SGD ' + s.price}</button>`;
        }).join('');
        const bind = this._panel('✂️ Barisan Barber SG', rows + `<div style="color:#fde68a;margin-top:6px">${msg}</div>`);
        bind('[data-hair]', (el) => {
            const s = styles.find(x => x.id === el.dataset.hair);
            if (!p.hairStyles.includes(s.id)) {
                if (s.price > 0 && !this._pay(s.price)) { this._renderBarber('Not enough cash.'); return; }
                p.hairStyles.push(s.id);
            }
            p.hairStyle = s.id;
            this._applyHair(s.id);
            this._notify('✂️ BARBER', `${s.name} — fresh cut!`);
            this._save();
            this._renderBarber(`${s.name} applied.`);
        });
    }

    _renderKopitiam(msg = '') {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">☕ Ah Huat Kopitiam — makan stops restore you, GTA-style.</div>
            <button data-food="rice">🍚 Chicken Rice — SGD 5 (full heal)</button>
            <button data-food="kopi">☕ Kopi — SGD 2 (full stamina)</button>
            <button data-food="set">🥪 Kaya Toast Set — SGD 8 (+50 HP, +25 armor)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('☕ Ah Huat Kopitiam', body);
        bind('[data-food]', (el) => {
            const kind = el.dataset.food;
            const prices = { rice: 5, kopi: 2, set: 8 };
            if (!this._pay(prices[kind])) { this._renderKopitiam('Not enough cash.'); return; }
            const std = this.game.gtaStandard;
            if (kind === 'rice') {
                try { std?.heal?.(); } catch (e) { if (p) p.health = p.maxHealth || 100; }
                this._notify('🍚 CHICKEN RICE', 'Fully healed. Shiok!');
            } else if (kind === 'kopi') {
                if (std) std.stamina = 100;
                this._notify('☕ KOPI', 'Stamina refilled. Power!');
            } else {
                try { std?.heal?.(50); } catch (e) { if (p) p.health = Math.min(p.maxHealth || 100, (p.health || 0) + 50); }
                if (p) p.armor = Math.min(p.maxArmor || 100, (p.armor || 0) + 25);
                this._notify('🥪 KAYA TOAST SET', '+50 HP, +25 armor.');
            }
            this._save();
            this._renderKopitiam('Thanks for eating at Ah Huat!');
        });
    }

    _renderWeaponShop() {
        const p = this.player;
        const items = [
            { id: 'pistol', name: '🔫 Pistol', price: 200 },
            { id: 'smg', name: '💥 Micro SMG', price: 500 },
            { id: 'rifle', name: '🎯 AK Rifle', price: 1000 },
        ];
        const rows = items.map(it => {
            const owned = p.weapons?.[it.id];
            const equipped = p.equippedWeapon === it.id;
            return `<button data-weapon="${it.id}" ${owned ? 'data-equip="1"' : ''}>${it.name} — ${owned ? (equipped ? 'EQUIPPED (1/2/3)' : 'Owned · click to equip') : 'SGD ' + it.price}</button>`;
        }).join('');
        const body = rows + `<button data-armor="1">🛡️ Kevlar Armor +100 — SGD 300${(p.armor || 0) >= 100 ? ' (FULL)' : ''}</button>
            <div style="color:#cbd5f5;margin-top:6px">Weapons: ${Object.entries(p.weapons || {}).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none'} · Press 1/2/3 to equip</div>`;
        const bind = this._panel('🔫 Ordnance SG', body);
        bind('[data-weapon]', (el) => {
            const id = el.dataset.weapon;
            if (p.weapons?.[id]) { p.equippedWeapon = id; this._notify('🔫 EQUIPPED', `Weapon equipped: ${id}.`); this._renderWeaponShop(); return; }
            const price = { pistol: 200, smg: 500, rifle: 1000 }[id];
            if (!this._pay(price)) return;
            p.weapons[id] = true; p.equippedWeapon = id;
            this._notify('🔫 PURCHASED', `${id} added to your inventory.`);
            this._save(); this._renderWeaponShop();
        });
        bind('[data-armor]', () => {
            if ((p.armor || 0) >= 100) { this._notify('🛡️ ARMOR', 'Armor already full.'); return; }
            if (!this._pay(300)) return;
            p.armor = p.maxArmor || 100;
            this._notify('🛡️ ARMOR', 'Kevlar installed: +100 armor.');
            this._save(); this._renderWeaponShop();
        });
    }

    _applyOutfit(id) {
        const outfit = OUTFITS[id];
        if (!outfit || !this.player?.mesh) return;
        const parts = this.player.mesh.children;
        const top = new THREE.Color(outfit.top);
        const legs = new THREE.Color(outfit.legs);
        if (parts[0]) parts[0].material?.color?.copy(top);                    // torso
        if (parts[4]) parts[4].material?.color?.copy(top);                    // left arm
        if (parts[5]) parts[5].material?.color?.copy(top);                    // right arm
        if (parts[6]) parts[6].material?.color?.copy(legs);                   // left leg
        if (parts[7]) parts[7].material?.color?.copy(legs);                   // right leg
        this.currentOutfit = id;
    }

    _renderClothesShop() {
        const rows = Object.entries(OUTFITS).map(([id, o]) => {
            const owned = this.ownedOutfits.has(id);
            const worn = this.currentOutfit === id;
            return `<button data-outfit="${id}">👕 ${o.name} — ${worn ? 'WORN' : owned ? 'click to wear' : 'SGD ' + o.price}</button>`;
        }).join('');
        const bind = this._panel('👕 Orchard Threads', rows);
        bind('[data-outfit]', (el) => {
            const id = el.dataset.outfit;
            if (!this.ownedOutfits.has(id)) {
                if (!this._pay(OUTFITS[id].price)) return;
                this.ownedOutfits.add(id);
                this._notify('👕 PURCHASED', `${OUTFITS[id].name} added to wardrobe.`);
            }
            this._applyOutfit(id);
            this._notify('👕 OUTFIT', `Now wearing: ${OUTFITS[id].name}`);
            this._save(); this._renderClothesShop();
        });
    }

    _renderGym() {
        const p = this.player;
        const body = `<div style="margin-bottom:8px">💪 Strength: ${p.strength || 1}/10<br>Training boosts strength and refills stamina.</div>
            <button data-train="1">🏋️ Train hard — SGD 30 (+1 Strength)</button>
            <button data-rest="1">🧘 Rest &amp; shower — free (full stamina)</button>`;
        const bind = this._panel('🏋️ HWANG GYM', body);
        bind('[data-train]', () => {
            if ((p.strength || 1) >= 10) { this._notify('🏋️ GYM', 'Max strength reached, boss.'); return; }
            if (!this._pay(30)) return;
            p.strength = (p.strength || 1) + 1;
            if (this.game.gtaStandard) this.game.gtaStandard.stamina = 100;
            this._notify('🏋️ TRAINED', `Strength increased to ${p.strength}/10.`);
            this._save(); this._renderGym();
        });
        bind('[data-rest]', () => {
            if (this.game.gtaStandard) this.game.gtaStandard.stamina = 100;
            this._notify('🧘 RESTED', 'Showered and refreshed. Stamina full.');
        });
    }

    _handValue(cards) {
        let total = 0, aces = 0;
        for (const c of cards) {
            if (c === 'A') { total += 11; aces++; }
            else if (['K', 'Q', 'J'].includes(c)) total += 10;
            else total += parseInt(c, 10);
        }
        while (total > 21 && aces > 0) { total -= 10; aces--; }
        return total;
    }

    _drawCard() {
        const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
        return ranks[Math.floor(Math.random() * ranks.length)];
    }

    _renderCasino(msg = '') {
        const bj = this._bj;
        const bjHtml = bj
            ? `<div style="margin:6px 0">🃏 Blackjack (bet SGD ${bj.bet})<br>Dealer: ${bj.dealer.join(' ')} (${bj.done ? this._handValue(bj.dealer) : '?'})<br>You: ${bj.player.join(' ')} (${this._handValue(bj.player)})<br>
               ${bj.active ? '<button data-bj-hit="1">Hit</button><button data-bj-stand="1">Stand</button>' : '<button data-bj-deal="1">Deal again — SGD 25</button>'}</div>`
            : `<button data-bj-deal="1">🃏 Blackjack — deal SGD 25</button>`;
        const body = `<div>🎰 Slots: <button data-slot="10" style="display:inline;width:auto">Bet 10</button> <button data-slot="50" style="display:inline;width:auto">Bet 50</button></div>
            <div id="casino-msg" style="color:#fde68a;min-height:22px;margin:4px 0">${msg || 'Place your bets, Ah Beng.'}</div>${bjHtml}`;
        const bind = this._panel('🎰 Marina Sands Casino', body);
        bind('[data-slot]', (el) => {
            const bet = Number(el.dataset.slot);
            if (!this._pay(bet)) { this._renderCasino('Not enough cash!'); return; }
            const syms = ['🍒', '🍋', '🔔', '7️⃣', '💎'];
            const spin = [0, 1, 2].map(() => syms[Math.floor(Math.random() * syms.length)]);
            let mult = 0;
            if (spin[0] === spin[1] && spin[1] === spin[2]) mult = spin[0] === '7️⃣' ? 20 : spin[0] === '💎' ? 10 : 5;
            else if (spin[0] === spin[1] || spin[1] === spin[2] || spin[0] === spin[2]) mult = 1.5;
            const payout = Math.floor(bet * mult);
            if (payout > 0) this.player.money += payout;
            try {
                if (payout > 0) this.game.audioManager?.playSlotWin?.(mult >= 5 ? 1 : 0.6);
                else this.game.audioManager?.playSlotLose?.();
            } catch (e) { /* ignore */ }
            this._renderCasino(`${spin.join(' ')} — ${payout > 0 ? `won SGD ${payout}!` : `lost SGD ${bet}.`}`);
            this._save();
        });
        bind('[data-bj-deal]', () => {
            if (!this._pay(25)) { this._renderCasino('Not enough cash for blackjack!'); return; }
            this._bj = { player: [this._drawCard(), this._drawCard()], dealer: [this._drawCard(), this._drawCard()], bet: 25, active: true, done: false };
            try { this.game.audioManager?.playCardSlide?.(); } catch (e) { /* ignore */ }
            this._renderCasino('Your move.');
        });
        bind('[data-bj-hit]', () => {
            const b = this._bj; if (!b?.active) return;
            b.player.push(this._drawCard());
            try { this.game.audioManager?.playCardSlide?.(); } catch (e) { /* ignore */ }
            if (this._handValue(b.player) > 21) { b.active = false; b.done = true; this._bjSettle(b, false); }
            else this._renderCasino('Hit or stand?');
        });
        bind('[data-bj-stand]', () => {
            const b = this._bj; if (!b?.active) return;
            while (this._handValue(b.dealer) < 17) b.dealer.push(this._drawCard());
            b.active = false; b.done = true;
            this._bjSettle(b, null);
        });
    }

    _bjSettle(b, playerBust) {
        const pv = this._handValue(b.player), dv = this._handValue(b.dealer);
        let msg, payout = 0;
        if (playerBust) msg = `Bust with ${pv}! Dealer wins. Lost SGD ${b.bet}.`;
        else if (dv > 21) { payout = b.bet * 2; msg = `Dealer busts (${dv})! Won SGD ${payout}.`; }
        else if (pv > dv) { payout = b.bet * 2; msg = `You win ${pv} vs ${dv}! Won SGD ${payout}.`; }
        else if (pv === dv) { payout = b.bet; msg = `Push at ${pv}. Bet returned.`; }
        else msg = `Dealer wins ${dv} vs ${pv}. Lost SGD ${b.bet}.`;
        if (payout > 0) this.player.money += payout;
        try {
            if (payout > b.bet) this.game.audioManager?.playSlotWin?.(0.8);
            else if (payout === b.bet) this.game.audioManager?.playSlotWin?.(0.3);
            else this.game.audioManager?.playSlotLose?.();
        } catch (e) { /* ignore */ }
        this._save();
        this._renderCasino(msg);
    }

    /* ---------------- Tuning shop ---------------- */

    createTuningShop() {
        const pos = this.tuningPos;
        const g = new THREE.Group();
        for (const dx of [-4, 4]) this._box(0.7, 4.6, 0.7, 0x78350f, dx, 2.3, 0, g);
        this._box(9, 0.8, 1, 0xeab308, 0, 4.9, 0, g);
        this._box(7, 0.25, 7, 0x1f2937, 0, 0.12, 0, g);
        g.position.copy(pos);
        this.scene.add(g);
        this._pad(pos, 0xeab308, 4.5);
        this._beam(0xeab308, pos, 1.4);
    }

    _tuningState(vehicle) {
        vehicle.userData.tuning = vehicle.userData.tuning || { engine: 0, grip: 0, armor: 0, nitro: 0 };
        vehicle.userData._baseSpec = vehicle.userData._baseSpec || { ...(vehicle.userData.spec || {}) };
        vehicle.userData.drive = vehicle.userData.drive || { speed: 0, steering: 0, condition: 100, distance: 0, nitroCharges: 0 };
        return vehicle.userData.tuning;
    }

    _applyTuningVisuals(vehicle) {
        const t = vehicle.userData.tuning;
        if (!t) return;
        let spoiler = vehicle.children.find(c => c.name === 'TuningSpoiler');
        if (!spoiler) {
            spoiler = new THREE.Group();
            spoiler.name = 'TuningSpoiler';
            const wing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 2.1), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 }));
            wing.position.y = 0.55; spoiler.add(wing);
            for (const dz of [-0.8, 0.8]) {
                const strut = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.15), new THREE.MeshStandardMaterial({ color: 0x111827 }));
                strut.position.set(0, 0.25, dz); spoiler.add(strut);
            }
            spoiler.position.set(-2.4, 1.35, 0);
            spoiler.visible = false;
            vehicle.add(spoiler);
        }
        spoiler.visible = t.engine >= 2;
        let glow = vehicle.children.find(c => c.name === 'TuningGlow');
        if (!glow) {
            glow = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 1.9), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.75 }));
            glow.name = 'TuningGlow';
            glow.position.y = 0.18;
            glow.visible = false;
            vehicle.add(glow);
        }
        glow.visible = t.nitro >= 1;
        // v4.210 paint finish mods: matte / chrome / iridescent over body panels
        const paint = t.paint || 0;
        vehicle.traverse((o) => {
            if (o.isMesh && o.geometry?.type === 'BoxGeometry' && o.geometry.parameters?.width > 1.4 && o.geometry?.parameters?.height >= 1 && o.name !== 'TuningGlow' && o.material?.isMeshStandardMaterial) {
                const m = o.material;
                if (m.userData._origFinish === undefined) m.userData._origFinish = { r: m.roughness, mt: m.metalness, ir: m.iridescence || 0 };
                const o0 = m.userData._origFinish;
                if (paint === 1) { m.roughness = 0.95; m.metalness = 0.05; m.iridescence = 0; }
                else if (paint === 2) { m.roughness = 0.12; m.metalness = 1.0; m.iridescence = 0; }
                else if (paint === 3) { m.roughness = 0.3; m.metalness = 0.1; m.iridescence = 1.0; if ('iridescenceIOR' in m) m.iridescenceIOR = 1.6; }
                else { m.roughness = o0.r; m.metalness = o0.mt; m.iridescence = o0.ir; }
                m.needsUpdate = true;
            }
        });
    }

    _respray(vehicle, colorHex) {
        const colors = colorHex ? [colorHex] : [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7, 0xec4899, 0x14b8a6, 0xf8fafc, 0xeab308];
        const col = colors[Math.floor(Math.random() * colors.length)];
        vehicle.traverse((o) => {
            if (o.isMesh && o.geometry?.type === 'BoxGeometry' && o.geometry.parameters?.width > 1.4 && o.geometry.parameters?.height >= 1 && o.name !== 'TuningGlow') {
                o.material = o.material.clone();
                o.material.color.setHex(col);
            }
        });
    }

    openTuning() {
        const p = this.player;
        const v = p?.currentVehicle;
        if (!v?.userData) return;
        const t = this._tuningState(v);
        const base = v.userData._baseSpec;
        const rows = `
            <button data-up="engine">🚀 Engine Lv${t.engine}/5 — SGD ${300 * (t.engine + 1)} (speed/accel${t.engine >= 5 ? ' · MAX' : ''})</button>
            <button data-up="grip">🛞 Grip Lv${t.grip}/5 — SGD ${250 * (t.grip + 1)}${t.grip >= 5 ? ' · MAX' : ''}</button>
            <button data-up="armor">🛡️ Armor Lv${t.armor}/3 — SGD ${400 * (t.armor + 1)} (full repair${t.armor >= 3 ? ' · MAX' : ''})</button>
            <button data-up="nitro">🔥 Nitro Lv${t.nitro}/3 — SGD ${350 * (t.nitro + 1)} (hold N to boost${t.nitro >= 3 ? ' · MAX' : ''})</button>
            <button data-respray="1">🎨 Respray — SGD 80</button>
            <button data-paint="1">🖌️ Paint finish: ${['Stock', 'Matte', 'Chrome', 'Iridescent'][(t.paint || 0)]} — SGD ${200 * ((t.paint || 0) + 1)}${(t.paint || 0) >= 3 ? ' · MAX' : ''}</button>
            <textarea data-modcode placeholder="Mod code (SGMOD1....) — export yours or paste a friend's build" style="width:100%;height:54px;background:#0b1220;color:#7dd3fc;border:1px solid #334155;border-radius:8px;margin-top:6px"></textarea>
            <button data-modexport="1">📤 Export mod code</button>
            <button data-modimport="1">📥 Import mod code</button>
            <button data-register="1">📋 Register vehicle (clear standard tracker)</button>
            <div style="color:#cbd5f5;margin-top:6px">Nitro charges: ${v.userData.drive.nitroCharges || 0} · Condition: ${Math.round(v.userData.drive.condition || 100)}%<br>Engine ≥Lv2 adds spoiler · Nitro adds underglow.</div>`;
        const bind = this._panel('🔧 SG Tuning Garage', rows);
        bind('[data-up]', (el) => {
            const key = el.dataset.up;
            const max = { engine: 5, grip: 5, armor: 3, nitro: 3 }[key];
            if (t[key] >= max) { this._notify('🔧 TUNING', 'Already maxed out.'); return; }
            const cost = { engine: 300, grip: 250, armor: 400, nitro: 350 }[key] * (t[key] + 1);
            if (!this._pay(cost)) return;
            t[key]++;
            const spec = v.userData.spec = v.userData.spec || { ...base };
            if (key === 'engine') { spec.maxSpeed = (base.maxSpeed || 26) + t.engine * 4; spec.accel = (base.accel || 9) + t.engine * 2; }
            if (key === 'grip') { spec.grip = (base.grip || 5) + t.grip * 1.2; }
            if (key === 'armor') { v.userData.drive.condition = 100; }
            if (key === 'nitro') { v.userData.drive.nitroCharges = (v.userData.drive.nitroCharges || 0) + 3; }
            this._applyTuningVisuals(v);
            this._notify('🔧 TUNING', `${key} upgraded to Lv${t[key]}. (-SGD ${cost})`);
            this._save();
            this.openTuning();
        });
        bind('[data-respray]', () => {
            if (!this._pay(80)) return;
            this._respray(v);
            this._notify('🎨 RESPRAY', 'Fresh coat applied. (-SGD 80)');
            this._save(); this.openTuning();
        });
        bind('[data-paint]', () => { // v4.210 paint finish upgrades
            const cur = t.paint || 0;
            if (cur >= 3) { this._notify('🖌️ PAINT', 'Already iridescent.'); return; }
            if (!this._pay(200 * (cur + 1))) return;
            t.paint = cur + 1;
            this._applyTuningVisuals(v);
            this._notify('🖌️ PAINT', `Finish: ${['Stock', 'Matte', 'Chrome', 'Iridescent'][t.paint]}. (-SGD ${200 * (cur + 1)})`);
            this._save(); this.openTuning();
        });
        bind('[data-modexport]', () => { // v4.210 share this build as a code
            const code = encodeModCode({ engine: t.engine, grip: t.grip, armor: t.armor, nitro: t.nitro, paint: t.paint || 0 });
            const ta = this.phonePanel.querySelector('[data-modcode]');
            if (ta) ta.value = code;
        });
        bind('[data-modimport]', () => {
            const ta = this.phonePanel.querySelector('[data-modcode]');
            const data = decodeModCode(ta ? ta.value : '');
            if (!data) { this._notify('📥 MOD CODE', 'Invalid code — paste a full SGMOD1 code.'); return; }
            Object.assign(t, data);
            const spec = v.userData.spec = v.userData.spec || { ...base };
            spec.maxSpeed = (base.maxSpeed || 26) + t.engine * 4;
            spec.accel = (base.accel || 9) + t.engine * 2;
            spec.grip = (base.grip || 5) + t.grip * 1.2;
            this._applyTuningVisuals(v);
            this._notify('📥 MOD CODE', 'Build applied (engine/grip/paint).');
            this._save(); this.openTuning();
        });
        bind('[data-register]', () => {
            if (this.game.gtaVI?.registerCurrentVehicle?.()) this.openTuning();
        });
    }

    /* ---------------- Aircraft & boats ---------------- */

    _wheel(parent, x, y, z) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.25, 12), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 }));
        w.rotation.x = Math.PI / 2; w.position.set(x, y, z); parent.add(w);
        return w;
    }

    _makeHeli(pos) {
        const g = new THREE.Group();
        const body = this._box(2, 2, 5, 0x2563eb, 0, 1.4, 0, g);
        body.material.metalness = 0.3;
        this._box(1.7, 1.2, 1.2, 0x7dd3fc, 0, 1.3, -2.6, g);          // glass cockpit (nose = -Z)
        this._box(0.5, 0.5, 4.2, 0x1e40af, 0, 1.8, 4.2, g);          // tail boom
        this._box(0.15, 1.2, 0.9, 0x1e40af, 0, 2.2, 6.2, g);         // tail fin
        for (const dx of [-0.9, 0.9]) {
            const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.4, 8), new THREE.MeshStandardMaterial({ color: 0x374151 }));
            skid.rotation.x = Math.PI / 2; skid.position.set(dx, 0.25, 0); g.add(skid);
        }
        const rotor = new THREE.Group();
        rotor.name = 'Rotor';
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.08, 0.35), new THREE.MeshStandardMaterial({ color: 0x111827 })); rotor.add(b1);
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 8.5), new THREE.MeshStandardMaterial({ color: 0x111827 })); rotor.add(b2);
        rotor.position.y = 2.6;
        g.add(rotor);
        g.userData = { type: 'Vehicle_heli', aircraft: true, kind: 'heli', rotor, spec: { maxSpeed: 32, accel: 13, grip: 4, turn: 2.4 } };
        g.position.copy(pos);
        this.scene.add(g);
        return g;
    }

    _makePlane(pos, rotY) {
        const g = new THREE.Group();
        this._box(1.8, 1.4, 7, 0xf8fafc, 0, 1.1, 0, g);
        this._box(1.5, 0.8, 1.4, 0x38bdf8, 0, 1.7, -2.2, g);          // cockpit
        this._box(9, 0.15, 1.3, 0xdc2626, 0, 1.3, -0.3, g);           // main wing
        this._box(3, 0.12, 0.9, 0xdc2626, 0, 1.5, 3.3, g);            // tail wing
        this._box(0.15, 1.1, 0.9, 0xdc2626, 0, 1.9, 3.4, g);          // tail fin
        const prop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.1), new THREE.MeshStandardMaterial({ color: 0x111827 }));
        prop.name = 'Prop'; prop.position.set(0, 1.1, -3.7); g.add(prop);
        this._wheel(g, -0.6, 0.3, -2.6); this._wheel(g, 0.6, 0.3, -2.6); this._wheel(g, 0, 0.3, 2.4);
        g.userData = { type: 'Vehicle_plane', aircraft: true, kind: 'plane', prop, spec: { maxSpeed: 52, accel: 18, grip: 4, turn: 1.5 } };
        g.position.copy(pos);
        g.rotation.y = rotY;
        this.scene.add(g);
        return g;
    }

    _makeBoat(pos, kind, color) {
        const g = new THREE.Group();
        const L = kind === 'yacht' ? 11 : 7;
        this._box(2.6, 1, L, color, 0, 0.6, 0, g);
        const bow = this._box(2.2, 0.9, 2, color, 0, 0.6, -L / 2 - 0.6, g);
        bow.rotation.y = Math.PI / 4;
        this._box(2, 1.1, L * 0.4, 0xf8fafc, 0, 1.5, L * 0.08, g);     // cabin
        this._box(2.7, 0.3, L * 0.9, 0x0ea5e9, 0, 0.95, 0, g);         // stripe/deck line
        g.userData = { type: `Vehicle_${kind}`, boat: true, kind, spec: { maxSpeed: kind === 'yacht' ? 16 : 26, accel: 9, grip: 3.5, turn: kind === 'yacht' ? 1.1 : 1.7 } };
        g.position.copy(pos);
        g.rotation.y = rand01(pos.x) * 0.6 - 0.3;
        this.scene.add(g);
        return g;
    }

    createAircraftAndBoats() {
        // Helipad + parked helicopter
        const padPos = new THREE.Vector3(150, 0, 150);
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 0.2, 24), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 }));
        pad.position.set(padPos.x, 0.1, padPos.z); pad.receiveShadow = true; this.scene.add(pad);
        this._beam(0xef4444, padPos, 1.2);
        this._makeHeli(new THREE.Vector3(padPos.x, 0.4, padPos.z));
        this._makePlane(new THREE.Vector3(168, 0.4, 170), 0.5);
        this._beam(0x38bdf8, new THREE.Vector3(168, 0, 170), 1.2);
        // v4.369: jetpack pickup beside the helipad (walk over it to equip)
        const jp = new THREE.Group();
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.72, 10),
            new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.3 }));
        tank.position.y = 1.0;
        jp.add(tank);
        for (const dx of [-0.16, 0.16]) {
            const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 8),
                new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.8, roughness: 0.4 }));
            nozzle.position.set(dx, 0.66, 0);
            nozzle.rotation.x = Math.PI;
            jp.add(nozzle);
        }
        jp.position.set(156, 0, 150);
        this.scene.add(jp);
        this._jetpackPickup = jp;
        this._beam(0xf97316, new THREE.Vector3(156, 0, 150), 1.2);
        // Boats in the marina basin
        this._makeBoat(new THREE.Vector3(190, 0.35, -160), 'speedboat', 0xdc2626);
        this._makeBoat(new THREE.Vector3(206, 0.35, -148), 'yacht', 0xf8fafc);
        this._beam(0x0ea5e9, new THREE.Vector3(190, 0, -160), 1.2);
    }

    /* ---------------- Interaction ---------------- */

    bindKeys() {
        this._onKeyDown = (e) => {
            this._keys.add(e.code);
            if (e.code === 'KeyE' && !e.repeat) {
                if (this._csActive) this._advanceCutscene();
                else this.interact();
            }
            if (e.code === 'Digit1') this._equipWeapon('pistol');
            if (e.code === 'Digit2') this._equipWeapon('smg');
            if (e.code === 'Digit3') this._equipWeapon('rifle');
            if (e.code === 'KeyH' && !e.repeat) this.triggerHydraulics(); // v4.370 lowrider bounce
        };
        this._onKeyUp = (e) => this._keys.delete(e.code);
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
    }

    _equipWeapon(id) {
        const p = this.player;
        if (!p?.weapons?.[id]) { this._notify('🔫 WEAPON', `You don't own the ${id} yet — visit Ordnance SG.`); return; }
        p.equippedWeapon = id;
        this._notify('🔫 EQUIPPED', `${id} equipped.`);
    }

    _findAction() {
        const pos = this._pos();
        const p = this.player;
        if (this._csActive) return null;
        if (this.climbAnim) return null;
        if (this.insideShop) {
            const def = this.shops[this.insideShop];
            if (def && this._dist2D(pos, def.exitPoint) < 3.5) return { action: 'exitShop', label: 'E — Leave shop' };
            if (def && this._dist2D(pos, def.counterPoint) < 5) return { action: 'openShop', label: `E — Browse ${def.name}` };
            return null;
        }
        if (p?.isInVehicle) {
            if (this._dist2D(pos, this.tuningPos) < 8) return { action: 'tuning', label: 'E — SG Tuning Garage (upgrades)' };
            return null;
        }
        if (!this._shopEntries) this._shopEntries = Object.entries(this.shops); // v4.123 cached
        for (const [kind, def] of this._shopEntries) {
            if (this._dist2D(pos, def.doorPoint) < 4.5) return { action: 'enterShop', kind, label: `E — Enter ${def.name}` };
        }
        for (const zone of this.climbZones) {
            if (this._dist2D(pos, zone.base) < 4.5) return { action: 'climb', zone, label: 'E — Climb wall 🧗' };
        }
        return null;
    }

    interact() {
        const found = this._findAction();
        if (!found) return;
        if (found.action === 'enterShop') this.enterShop(found.kind);
        else if (found.action === 'exitShop') this.exitShop();
        else if (found.action === 'openShop') this.openShop(this.insideShop);
        else if (found.action === 'tuning') this.openTuning();
        else if (found.action === 'climb') this._startClimb(found.zone);
    }

    _startClimb(zone) {
        const p = this.player;
        if (!p || p.isInVehicle) return;
        this.climbAnim = {
            t: 0, duration: 1.4,
            from: p.position.clone(),
            to: zone.top.clone(),
        };
        p.velocity?.set?.(0, 0, 0);
        this._notify('🧗 CLIMBING', 'Hand over hand…');
    }

    /* ---------------- Per-frame update ---------------- */

    _updateClimb(dt) {
        const anim = this.climbAnim;
        const p = this.player;
        if (!anim || !p) return;
        anim.t += dt / anim.duration;
        const t = Math.min(1, anim.t);
        p.position.lerpVectors(anim.from, anim.to, t);
        p.position.y = anim.from.y + (anim.to.y - anim.from.y) * t;
        p._climbGroundY = p.position.y;
        p.velocity?.set?.(0, 0, 0);
        if (p.mesh) p.mesh.position.copy(p.position);
        if (t >= 1) {
            this.climbAnim = null;
            delete p._climbGroundY;
            p.onGround = true;
            this._notify('🧗 TOP', 'Rooftop reached. Mind the fall damage on the way down!');
        }
    }

    /** v4.369: jetpack pickup + flight (GTA SA's Black Project reward). */
    _updateJetpack(dt) {
        const p = this.player;
        if (!p) return;
        // Pickup: walk over the prop beside the helipad to equip it once.
        if (this._jetpackPickup && this._jetpackPickup.visible && !p.hasJetpack) {
            const d = Math.hypot(p.position.x - this._jetpackPickup.position.x, p.position.z - this._jetpackPickup.position.z);
            if (d < 2.5) {
                p.hasJetpack = true;
                this._jetpackPickup.visible = false;
                this._equipJetpackVisual(p);
                this._notify('🚀 JETPACK', 'Hold jump to fly, release to glide. Land to stow it.');
            }
        }
        if (!p.hasJetpack || p.isInVehicle) {
            if (this._jetpackFlame) this._jetpackFlame.visible = false;
            return;
        }
        const held = !!p.jumpHeld;
        if (held || !p.onGround) p.velocity.y = jetpackLiftFor(p.velocity.y, held, dt);
        if (this._jetpackFlame) {
            this._jetpackFlame.visible = held;
            if (held) this._jetpackFlame.scale.y = 0.8 + Math.random() * 0.5;
        }
    }

    _equipJetpackVisual(p) {
        try {
            if (!p.mesh || this._jetpackFlame) return;
            const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.22),
                new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 }));
            pack.position.set(0, 1.05, -0.24);
            p.mesh.add(pack);
            const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 8),
                new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 }));
            flame.position.set(0, 0.5, -0.24);
            flame.rotation.x = Math.PI;
            p.mesh.add(flame);
            this._jetpackFlame = flame;
        } catch (e) { /* headless */ }
    }

    /** v4.370: lowrider hydraulic bounce (visual pitch rock, no physics change).
     *  v4.396: repeated presses run a beat-timed bounce competition - each
     *  bounce scores by how close it lands to the beat, streaks multiply. */
    triggerHydraulics() {
        const p = this.player;
        const v = p?.isInVehicle ? p.currentVehicle : null;
        if (!v || !String(v.userData?.type || '').includes('lowrider')) {
            this._notify('🔩 HYDRAULICS', 'Only lowriders have the pumps.');
            return false;
        }
        this._hydraulicVehicle = v;
        this._hydraulicT = 1;
        const now = (this._simNowMs || 0) / 1000;
        const comp = this._bounceComp;
        if (!comp || now - comp.lastAt > 3) {
            // start (or restart) a 12-bounce competition
            this._bounceComp = { startedAt: now, lastAt: now, beat: 0.5, score: 0, streak: 0, bounces: 0, left: 12 };
            this._notify('🔩 LOWRIDER BOUNCE', 'Hit the beat! Bounce with H - 12 chances.');
        } else {
            const phase = ((now - comp.startedAt) % comp.beat) / comp.beat;
            const pts = bounceScoreFor(phase);
            if (pts >= 60) comp.streak++; else comp.streak = 0;
            comp.score += Math.round(pts * bounceStreakMultiplier(comp.streak));
            comp.bounces++;
            comp.left--;
            comp.lastAt = now;
            if (comp.left <= 0) {
                const prize = Math.round(comp.score / 4);
                if (p) p.money = (p.money || 0) + prize;
                this._notify('🏆 LOWRIDER CONTEST', `Score ${comp.score} - you win SGD ${prize}!`);
                this._bounceComp = null;
            } else {
                this._notify('🔩 BOUNCE', `${pts >= 60 ? '✓' : '✗'} +${pts} (x${bounceStreakMultiplier(comp.streak)}) · ${comp.left} left`);
            }
        }
        return true;
    }

    _updateHydraulics(dt) {
        const v = this._hydraulicVehicle;
        if (!v || !this._hydraulicT) return;
        const p = this.player;
        if (!p?.isInVehicle || p.currentVehicle !== v) {
            v.rotation.x = 0;
            this._hydraulicVehicle = null;
            this._hydraulicT = 0;
            return;
        }
        this._hydraulicT = Math.max(0, this._hydraulicT - dt * 1.6);
        v.rotation.x = hydraulicTiltFor(this._hydraulicT);
        if (this._hydraulicT <= 0) {
            v.rotation.x = 0;
            this._hydraulicVehicle = null;
        }
    }

    _updateAircraftBoats(dt) {
        const p = this.player;
        const v = p?.currentVehicle;
        const t = performance.now() / 1000;
        // Parachute: exited an aircraft mid-air
        const wasInAircraft = this._prevVehicle?.userData?.aircraft;
        if (wasInAircraft && !p?.isInVehicle && p.position && p.position.y > 4) this._parachuting = true;
        if (this._parachuting && p) {
            p.velocity.y = Math.max(p.velocity.y, -3.2);
            if (p.onGround) this._parachuting = false;
        }
        this._prevVehicle = (p?.isInVehicle && p.currentVehicle) ? p.currentVehicle : null;

        if (!v?.userData) return;
        const ud = v.userData;
        const speed = Math.abs(ud.drive?.speed || 0);
        if (ud.aircraft) {
            if (ud.rotor) ud.rotor.rotation.y += dt * (speed > 0.5 ? 30 : 5);
            if (ud.prop) ud.prop.rotation.z += dt * (speed > 0.5 ? 38 : 0);
            const targetY = speed > 9 ? Math.min(75, 0.5 + (speed - 9) * 1.7) : 0.5;
            v.position.y += (targetY - v.position.y) * Math.min(1, dt * 1.4);
            const pitch = ud.kind === 'plane' ? (speed > 12 ? 0.16 : 0) : (speed > 12 ? -0.1 : 0);
            v.rotation.x += (pitch - v.rotation.x) * Math.min(1, dt * 3);
        } else if (ud.boat) {
            v.position.y = 0.35 + Math.sin(t * 1.8 + v.position.x * 0.1) * 0.07;
            v.rotation.z = Math.sin(t * 1.3 + v.position.z * 0.08) * 0.03;
        }
        // Nitro boost (hold N) after tuning
        if (ud.drive && this._keys.has('KeyN') && (ud.drive.nitroCharges || 0) > 0) {
            this._nitroTimer += dt;
            ud.drive.speed = Math.min((ud.spec?.maxSpeed || 30) * 1.45, (ud.drive.speed || 0) + 22 * dt);
            if (this._nitroTimer >= 0.5) {
                this._nitroTimer = 0;
                ud.drive.nitroCharges--;
                this._notify('🔥 NITRO', `${ud.drive.nitroCharges} charge(s) left`);
            }
        }
    }

    _updateSwimSpeed() {
        const p = this.player;
        if (!p || p.isInVehicle) return;
        const inWater = this._inWater(p.position);
        p.walkSpeed = inWater ? 2.6 : 5;
        if (inWater && p.isSwimming) {
            p.position.y = 0.55 + Math.sin(performance.now() / 500) * 0.06 + 0.06 * Math.abs(Math.sin(performance.now() / 700));
        }
    }

    _updateCutscene(dt) {
        if (this._introTimer > 0) {
            this._introTimer -= dt;
            if (this._introTimer <= 0 && !this.flags.introPlayed) {
                this.flags.introPlayed = true;
                this.playScene(SCENES.intro);
            }
        }
        if (this._chapterSceneTimer > 0) {
            this._chapterSceneTimer -= dt;
            if (this._chapterSceneTimer <= 0) {
                const n = this._lastMissionCompleted;
                this.playScene([
                    { s: 'Uncle Wong', t: `Word travels fast in this city, Ah Beng. ${n} job(s) done — the hawker lords are talking about you.` },
                    { s: 'Ah Beng', t: 'Good. Let them talk. Bigger jobs are coming — I can feel it.' },
                    { s: 'Officer Lim', t: 'Keep it clean, Ah Beng. The SPF is watching your shiny new reputation.' },
                ]);
            }
        }
        const cs = this._csActive;
        if (cs) {
            const line = cs.lines[cs.index];
            if (cs.chars < line.t.length) {
                const prevShown = Math.floor(cs.chars);
                cs.chars = Math.min(line.t.length, cs.chars + dt * 42);
                if (Math.floor(cs.chars) !== prevShown) this._renderCutsceneLine(); // v4.125: text write only on new char
            }
        }
    }

    _updateTriggers() {
        // Police stand down while you're inside any shop interior
        if (this.game.gtaStandard) this.game.gtaStandard._playerInInterior = !!this.insideShop;
        // Safehouse first-entry scene
        const insideSafehouse = !!this.game.gtaStandard?.insideSafehouse;
        if (insideSafehouse && !this._wasInSafehouse && !this.flags.safehouseScene) {
            this.flags.safehouseScene = true;
            this.playScene(SCENES.safehouse);
        }
        this._wasInSafehouse = insideSafehouse;
        // Chapter-complete teaser scene (delayed so the score card shows first)
        const completed = this.game.missionSystem?.completed || 0;
        if (completed > this._lastMissionCompleted) {
            this._lastMissionCompleted = completed;
            if (completed >= 1) this._chapterSceneTimer = 5;
        }
        this._syncInteriorLight();
        // Auto-close shop panel if somehow teleported far away
        if (this.insideShop) {
            const def = this.shops[this.insideShop];
            if (def && this._dist2D(this._pos(), def.interior) > 20) {
                this.insideShop = null;
                this._closePanel();
            }
        }
        // Water slowdown / bob
        this._updateSwimSpeed();
    }

    _setPromptVisible(vis) {
        if (this._promptVisible === vis) return;
        this._promptVisible = vis;
        this.promptEl.style.display = vis ? 'block' : 'none';
    }

    _updatePrompt() {
        // v4.122: label/display writes only on change (was every sim step)
        if (this._csActive) { this._setPromptVisible(false); return; }
        const found = this._findAction();
        if (found) {
            if (this._promptLabel !== found.label) {
                this._promptLabel = found.label;
                this.promptEl.textContent = found.label;
            }
            this._setPromptVisible(true);
        } else {
            this._setPromptVisible(false);
        }
    }

    update(dt = 1 / 60) {
        this._simNowMs = (this._simNowMs || 0) + Math.min((dt || 0) * 1000, 250); // v4.175 sim-time (minigames)
        // Animated water: scrolling normal map = moving ripples, no extra pass.
        if (this.waterMaterials && this.waterMaterials.length) {
            this._waterTime = (this._waterTime || 0) + Math.min(dt || 0, 0.25);
            const wt = this._waterTime;
            for (const m of this.waterMaterials) {
                if (m.map) m.map.offset.set(wt * 0.015, wt * 0.008);
                if (m.normalMap) m.normalMap.offset.set(-wt * 0.02, wt * 0.012);
            }
        }
        if (!this.player) return;
        this._updateCutscene(dt);
        this._updateClimb(dt);
        this._updateAircraftBoats(dt);
        this._updateJetpack(dt);
        this._updateHydraulics(dt);
        this._updateDrone(dt);
        this._updateTriggers();
        this._updatePrompt();
        this._updateWaterAudio();
    }

    // Shoreline lap ambience by proximity to the real water rects (v3.08).
    _updateWaterAudio() {
        try {
            const pos = this._pos();
            if (!pos) return;
            // v4.124: only push gain changes to the audio setters (was 6
            // setTargetAtTime automation events per sim step, forever).
            if (!this._waterAudioCache) this._waterAudioCache = {};
            const setGain = (key, val) => {
                const prev = this._waterAudioCache[key];
                if (prev === undefined || Math.abs(val - prev) > 0.01) {
                    this._waterAudioCache[key] = val;
                    return val;
                }
                return null;
            };
            const d = distToRects(pos.x, pos.z, this.waterRects);
            const wg = waterGainFor(d);
            const wv = setGain('water', wg); if (wv !== null) this.game?.audioManager?.setWaterIntensity?.(wv);
            // S87 (v3.25): recorded ocean loop rides the same proximity.
            const ov = setGain('ocean', wg * 1.5); if (ov !== null) this.game?.audioManager?.setOceanIntensity?.(ov);
            // S97 (v3.35): recorded river loop under the ocean (softer).
            const rv = setGain('river', wg * 0.9); if (rv !== null) this.game?.audioManager?.setRiverIntensity?.(rv);
            // S89 (v3.27): campfire crackle by proximity to park fire pits.
            this._campfireRects = this._campfireRects || CAMPFIRE_SPOTS.map(s => ({ x: s.x, z: s.z, hw: 2, hd: 2 }));
            const cd = distToRects(pos.x, pos.z, this._campfireRects);
            const cv = setGain('campfire', campfireGainFor(cd)); if (cv !== null) this.game?.audioManager?.setCampfireIntensity?.(cv);
            // S99 (v3.37): cave drip bed by proximity to the MRT tunnel portal.
            this._tunnelRects = this._tunnelRects || [{ x: -238, z: -110, hw: 12, hd: 6 }];
            const td = distToRects(pos.x, pos.z, this._tunnelRects);
            const tv = setGain('cave', caveGainFor(td)); if (tv !== null) this.game?.audioManager?.setCaveIntensity?.(tv);
            // S103 (v3.41): dungeon drip bed inside MRT station interiors.
            const dv = setGain('dungeon', dungeonGainFor(this.insideShop)); if (dv !== null) this.game?.audioManager?.setDungeonIntensity?.(dv);
        } catch (e) { /* ignore */ }
    }

    serialize() {
        return {
            weapons: { ...(this.player?.weapons || {}) },
            equippedWeapon: this.player?.equippedWeapon || null,
            strength: this.player?.strength ?? 1,
            ownedOutfits: [...this.ownedOutfits],
            currentOutfit: this.currentOutfit,
            flags: { ...this.flags },
        };
    }

    restore(data = {}) {
        const p = this.player;
        if (!p) return;
        if (data.weapons) p.weapons = { ...p.weapons, ...data.weapons };
        if (data.equippedWeapon) p.equippedWeapon = data.equippedWeapon;
        if (typeof data.strength === 'number') p.strength = data.strength;
        if (Array.isArray(data.ownedOutfits)) this.ownedOutfits = new Set([...this.ownedOutfits, ...data.ownedOutfits]);
        if (data.flags) this.flags = { ...this.flags, ...data.flags };
        if (data.currentOutfit && this.ownedOutfits.has(data.currentOutfit)) this._applyOutfit(data.currentOutfit);
    }

    destroy() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        this.promptEl?.remove();
        this.panelEl?.remove();
        this.cutsceneEl?.remove();
        if (this.player) {
            delete this.player.getGroundHeight;
            delete this.player.isInWater;
            this.player.inputLocked = false;
        }
    }
}
