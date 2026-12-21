import * as THREE from 'three';
import { voiceSynth } from './VoiceSynthesizer.js';
import { SingaporeVoiceProfiles, getRandomVoiceProfile, getRandomPhrase, getGreeting } from './SingaporeVoices.js';
import { SingaporeAreas, SingaporeHawkerCentres, SingaporeRadioStations } from '../world/SingaporeLocations.js';
import { OmniroutePassthrough, getOmniroutePassthrough } from './OmniroutePassthrough.js';
import { BehaviorTrees } from './BehaviorTree.js';
import { spinGltfWheels } from './GltfHeroVehicles.js';
import { safeApproachSpeedFor, approachRate, idmAccel } from '../systems/EnhancedWantedSystem.js'; // v4.199 GTA7 math (node-testable home)

/**
 * AI Features for Singapore Streets
 * Uses OmniRoute API for LLM-powered game features
 */

// The local OmniRoute server is optional. Configure a token at build time with
// VITE_OMNIROUTE_API_KEY rather than embedding credentials in the app bundle.
const OMNIROUTE_URL = import.meta.env?.VITE_OMNIROUTE_URL || 'http://127.0.0.1:20128/v1'; // v4.352: ?. so Node/unit imports don't crash
const API_KEY = import.meta.env?.VITE_OMNIROUTE_API_KEY || '';

// Singleton instance for the game
export const omniroute = getOmniroutePassthrough();

export class AIGameMaster {
    constructor(game) {
        this.game = game;
        this.conversationHistory = [];
        this.activeQuests = [];
        this.npcPersonalities = new Map();
    }

    // Generate dynamic missions using LLM
    async generateMission(context = {}) {
        const prompt = `Generate a Singapore-themed GTA-style mission.
Context: ${JSON.stringify(context)}
Location: Singapore (HDB estates, Marina Bay, Orchard, Chinatown, Little India)
Laws: Singapore law applies - left-hand driving, ERP gantries, strict penalties for drugs/vandalism, caning for certain offenses
Vehicle: ${context.vehicle || 'any'}
Time: ${context.time || 'day'}
Weather: ${context.weather || 'clear'}

Return JSON:
{
  "title": "Mission name",
  "description": "Brief description",
  "type": "delivery|race|chase|escort|pickup|investigation",
  "location": "Specific Singapore location",
  "reward": { "money": 500, "rep": 50 },
  "objectives": ["Objective 1", "Objective 2"],
  "difficulty": 1-5,
  "timeLimit": seconds or null
}`;

        try {
            const response = await this.callLLM(prompt, 'nvidia/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');
            return JSON.parse(response);
        } catch (e) {
            return this.getFallbackMission(context);
        }
    }

    // Generate NPC dialogue
    async generateNPCDialogue(npcType, situation, playerContext = {}) {
        // Determine voice profile based on NPC type and context
        const allRaces = ['chinese_singaporean', 'malay_singaporean', 'indian_singaporean', 'eurasian_singaporean', 'filipino', 'indonesian', 'malaysian', 'bangladeshi', 'thai', 'myanmar'];
        
        const voiceProfiles = {
            'hawker': ['chinese_singaporean', 'malay_singaporean', 'indian_singaporean'],
            'taxi': ['chinese_singaporean', 'malay_singaporean', 'indian_singaporean'],
            'police': ['chinese_singaporean', 'malay_singaporean', 'indian_singaporean'],
            'student': allRaces,
            'office': allRaces,
            'elderly': allRaces,
            'construction': allRaces.filter(r => r !== 'eurasian_singaporean'),
            'cleaner': ['filipino', 'indonesian'],
            'delivery': allRaces,
            'tourist': allRaces
        };
        
        const profiles = voiceProfiles[npcType] || voiceProfiles.hawker;
        const voiceProfile = profiles[Math.floor(Math.random() * profiles.length)];
        
        const prompts = {
            'hawker': `You're a Singapore hawker uncle/auntie. Speak with Singlish. Situation: ${situation}. Keep it under 50 words.`,
            'taxi': `You're a Singapore taxi driver. Singlish. Situation: ${situation}. Under 50 words.`,
            'police': `You're Singapore Police. Professional but local. Situation: ${situation}. Under 50 words.`,
            'student': `You're a Singapore student. Casual Singlish. Situation: ${situation}. Under 50 words.`,
            'office': `You're a CBD office worker. Stressed Singlish. Situation: ${situation}. Under 50 words.`,
            'elderly': `You're a Singapore pioneer generation uncle/auntie. Warm Singlish. Situation: ${situation}. Under 50 words.`
        };

        const prompt = prompts[npcType] || prompts['hawker'];
        
        try {
            const response = await this.callLLM(prompt, 'nvidia/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');
            const trimmed = response.trim();
            // Speak the dialogue with appropriate voice
            voiceSynth.speakSinglish(trimmed, voiceProfile);
            return trimmed;
        } catch (e) {
            const fallback = this.getFallbackDialogue(npcType);
            voiceSynth.speakSinglish(fallback, voiceProfile);
            return fallback;
        }
    }

    // AI Traffic Director - manages AI vehicle behavior
    async getTrafficDecision(vehicle, surroundings) {
        const prompt = `Singapore traffic AI decision.
Vehicle: ${vehicle.type} at ${vehicle.speed}km/h
Surroundings: ${JSON.stringify(surroundings)}
Road rules: Left-side driving, ERP zones, bus lanes, yellow box junctions
Output JSON: { "action": "accelerate|brake|turn_left|turn_right|change_lane|stop", "reason": "why" }`;

        try {
            const response = await this.callLLM(prompt, 'nvidia/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');
            return JSON.parse(response);
        } catch (e) {
            return { action: 'continue', reason: 'fallback' };
        }
    }

    // Dynamic world events
    async generateWorldEvent(gameState) {
        const prompt = `Generate a dynamic Singapore open-world event.
Game state: ${JSON.stringify(gameState)}
Types: traffic_jam|rain_storm|police_raid|hawker_festival|erp_price_change|mrt_breakdown|celebrity_sighting|accident|road_work|flash_flood
Output JSON: { "type": "event_type", "location": "specific place", "description": "what happens", "duration": seconds, "effects": ["gameplay effects"] }`;

        try {
            const response = await this.callLLM(prompt, 'nvidia/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');
            return JSON.parse(response);
        } catch (e) {
            return this.getFallbackEvent();
        }
    }

    // AI Radio DJ commentary
    async generateRadioCommentary(context) {
        const prompt = `You're a Singapore radio DJ (like 987FM, Class 95, or 988 NOW). 
Context: ${JSON.stringify(context)}
Give a 30-second commentary with authentic Singapore flavor. Mention: 
- Traffic conditions (PIE, CTE, ECP, ERP rates)
- Weather (tropical, rain, humidity)
- Local events (hawker festivals, MRT updates)
- Singapore life (HDB, food, shopping)
Use natural Singlish (lah, leh, lor, meh, sia). Reference real Singapore places.`;

        try {
            return await this.callLLM(prompt, 'nvidia/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');
        } catch (e) {
            return "Good morning Singapore! Traffic heavy on PIE towards Tuas. ERP rates up at Orchard. Stay cool lah!";
        }
    }

    // Core LLM call
    async callLLM(prompt, model = 'nvidia/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning') {
        const payload = {
            model,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.7,
            max_tokens: 300
        };

        const result = await omniroute.call('/chat/completions', payload, {
            useCache: false,
            priority: 5
        });

        if (result.ok && result.data?.choices?.[0]?.message?.content) {
            return result.data.choices[0].message.content;
        }

        // Fallback to direct call if passthrough failed
        const directResponse = await fetch(`${OMNIROUTE_URL}/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(API_KEY ? { Authorization: `Bearer ${API_KEY}` } : {}) },
            body: JSON.stringify(payload)
        });
        const data = await directResponse.json();
        return data.choices[0].message.content;
    }

    // Fallback methods (no API needed)
    getFallbackMission(context) {
        const missions = [
            {
                title: "Hawker Delivery Rush",
                description: "Deliver 10 packets of chicken rice before lunch crowd",
                type: "delivery",
                location: "Maxwell Food Centre",
                reward: { money: 300, rep: 30 },
                objectives: ["Pick up orders", "Deliver to offices", "Return for payment"],
                difficulty: 2,
                timeLimit: 300
            },
            {
                title: "ERP Gantry Race",
                description: "Race through ERP zones before rates change",
                type: "race",
                location: "Orchard Road ERP",
                reward: { money: 500, rep: 50 },
                objectives: ["Pass 5 gantries", "Beat 6PM rate hike", "Avoid TP"],
                difficulty: 3,
                timeLimit: 600
            },
            {
                title: "Taxi Uncle's Lost Tourist",
                description: "Help lost tourist find their hotel",
                type: "escort",
                location: "Changi Airport to Marina Bay",
                reward: { money: 400, rep: 40 },
                objectives: ["Pick up tourist", "Navigate to hotel", "Avoid traffic"],
                difficulty: 2,
                timeLimit: 900
            }
        ];
        return missions[Math.floor(Math.random() * missions.length)];
    }

    getFallbackDialogue(npcType) {
        const dialogues = {
            'hawker': ["Eh, want chicken rice or not? Queue long but worth wait!", "Boss, today special - chilli crab bee hoon!", "Young people nowadays, don't know good food lah."],
            'taxi': ["Where to go? Orchard? ERP expensive now leh.", "Eh, cannot stop here, TP will summon me.", "Cash or NETS? No GrabPay, machine broken."],
            'police': ["Sir, license and NRIC please. Routine check.", "This area ERP zone, you pay already?", "Drive safe lah, roads wet after rain."],
            'student': ["Cher, today got exam meh? So stressed.", "After school go Bugis eat KFC.", "Mum say must study but I want play game."],
            'office': ["Wah, this project deadline tomorrow, die liao.", "Lunch go where? Cai fan again?", "Boss ask OT again, my life not my own."],
            'elderly': ["Ah boy, eat already or not? Come, I cook for you.", "Last time Kampong Glam very different.", "Take care crossing road, cars very fast now."]
        };
        const list = dialogues[npcType] || dialogues.hawker;
        return list[Math.floor(Math.random() * list.length)];
    }

    getFallbackEvent() {
        const events = [
            { type: 'rain_storm', location: 'Marina Bay', description: 'Sudden tropical downpour! Roads slippery.', duration: 300, effects: ['reduced_grip', 'wipers_needed', 'traffic_slow'] },
            { type: 'traffic_jam', location: 'CTE towards city', description: 'Major jam on CTE, accident at Braddell.', duration: 600, effects: ['traffic_slow', 'alternate_route'] },
            { type: 'hawker_festival', location: 'Chinatown', description: 'Hawker festival! Food discounts everywhere.', duration: 1800, effects: ['pedestrian_increase', 'food_buff'] },
            { type: 'flash_flood', location: 'Orchard Road', description: 'Flash flood at Orchard! Basement carparks affected.', duration: 1200, effects: ['road_closed', 'traffic_divert'] }
        ];
        return events[Math.floor(Math.random() * events.length)];
    }
}

// AI Traffic System
// Rush-hour flow factor by hour of day (v2.48): peaks crawl, nights flow.
export function trafficFlowFactor(hour) {
    const h = ((Math.floor(hour ?? 12) % 24) + 24) % 24;
    if ((h >= 7 && h < 9) || (h >= 17 && h < 20)) return 0.55;
    if (h >= 9 && h < 17) return 1;
    if (h >= 20 && h < 23) return 0.9;
    return 1.15;
}

// Blocked-driver honk gate (v2.94): player close ahead and (near-)stopped.
export function honkDecision(distToPlayer, playerSpeed, ahead) {
    return (distToPlayer || 99) < 9 && Math.abs(playerSpeed || 0) < 2 && (ahead || 0) > 0.2;
}

// v4.390 draw-call trim: traffic visibility radius. Every visible vehicle
// draws ~15 meshes, so the count scales with radius squared - 1.25x at the
// high tier (250 m) kept nearly the whole 317-car fleet on screen. Capped at
// 160 m so the high tier matches what the eye resolves while low/mid keep
// their existing (smaller) radius.
export function trafficVisibleRadius(lodDistance) {
    const base = (lodDistance || 200) * 1.25;
    return Math.min(base, 160);
}

import { erpRateFor } from '../core/GameLoop.js';

// v4.112: hoisted out of updateVehicleAI (was allocated per vehicle per
// step: ~1800 objects/s at 60 vehicles x 30Hz)
// v4.224 light sub-mesh distance culling (draw-call census: ~1400 light meshes scene-wide)
const LIGHT_MESH_NAMES = new Set(['TailLight', 'ReverseLight', 'IndicatorL', 'IndicatorR', 'RoofLightL', 'RoofLightR']);

/** Behavior bucket for a vehicle type (pure; cached per vehicle below). */
export function trafficBehaviorKey(type) {
    const t = String(type || 'private').toLowerCase();
    if (t.includes('taxi')) return 'taxi';
    if (t.includes('police')) return 'police';
    if (t.includes('bus')) return 'bus';
    if (t.includes('grab')) return 'grab';
    return 'private';
}

/** Uniform grid of vehicles for the leader scan (rebuilt once per frame). */
export function buildVehicleGrid(vehicles, cellSize = 25) {
    const grid = new Map();
    for (const v of vehicles || []) {
        const p = v?.mesh?.position;
        if (!p) continue;
        const key = `${Math.floor(p.x / cellSize)},${Math.floor(p.z / cellSize)}`;
        const cell = grid.get(key);
        if (cell) cell.push(v); else grid.set(key, [v]);
    }
    return grid;
}

/** Nearest vehicle ahead in the corridor, scanning the 3x3 cells around origin.
 *  Bounded by design: leaders beyond the 3x3 window are ignored (they barely
 *  affect IDM at that range). */
export function nearestLeaderInGrid(grid, origin, ux, uz, cellSize = 25, maxSide = 2.6) {
    const out = { leaderGap: Infinity, leader: null };
    if (!grid || !origin) return out;
    const cx = Math.floor(origin.x / cellSize);
    const cz = Math.floor(origin.z / cellSize);
    for (let ix = cx - 1; ix <= cx + 1; ix++) {
        for (let iz = cz - 1; iz <= cz + 1; iz++) {
            const cell = grid.get(`${ix},${iz}`);
            if (!cell) continue;
            for (const ov of cell) {
                const p = ov.mesh.position;
                const relX = p.x - origin.x, relZ = p.z - origin.z;
                const ahead = relX * ux + relZ * uz;
                const side = Math.abs(relX * uz - relZ * ux);
                if (ahead > 0 && side < maxSide && ahead < out.leaderGap) {
                    out.leaderGap = ahead;
                    out.leader = ov;
                }
            }
        }
    }
    return out;
}

const VEHICLE_BEHAVIORS = {
    'taxi': { aggressive: 0.7, laneChange: 0.8, speedLimit: 1.1 },
    'bus': { aggressive: 0.3, laneChange: 0.2, speedLimit: 0.9 },
    'police': { aggressive: 0.9, laneChange: 0.9, speedLimit: 1.3 },
    'private': { aggressive: 0.5, laneChange: 0.5, speedLimit: 1.0 },
    'grab': { aggressive: 0.6, laneChange: 0.7, speedLimit: 1.05 }
};

export class AITrafficSystem {
    constructor() {
        this.vehicles = [];
        this.erpZones = [
            { name: 'Orchard', active: true, rate: 3.0, baseRate: 3.0 },
            { name: 'CBD', active: true, rate: 2.5, baseRate: 2.5 },
            { name: 'CTE', active: true, rate: 2.0, baseRate: 2.0 },
            { name: 'PIE', active: false, rate: 1.5, baseRate: 1.5 }
        ];
    }

    update(delta, gameState) {
        // Update ERP rates based on time
        this.updateERPRates();
        // Hoisted per-frame invariant: cull radius depends on the preset only.
        this._visR = trafficVisibleRadius(gameState?.qualityManager?.preset?.lodDistance);
        // One grid per frame for the IDM leader scan (was O(n^2) per vehicle).
        this._grid = buildVehicleGrid(this.vehicles);

        // Process each AI vehicle
        for (const vehicle of this.vehicles) this.updateVehicleAI(vehicle, delta, gameState);
    }

    updateERPRates() {
        const hour = new Date().getHours();
        if (hour === this._erpHour) return; // rates only change with the hour
        this._erpHour = hour;
        this.erpZones.forEach(zone => {
            // Peak hours: 7-9am, 5-8pm
            zone.active = (hour >= 7 && hour < 9) || (hour >= 17 && hour < 20);
            zone.rate = erpRateFor(zone.baseRate ?? zone.rate, zone.active); // v4.112: idempotent (was *=1.5 every step -> Infinity)
        });
    }

    updateVehicleAI(vehicle, delta, gameState) {
        // Singapore driving behavior (v4.112: module-level VEHICLE_BEHAVIORS)

        // Vehicles pushed by SingaporeGame are plain objects ({...userData, mesh})
        // without changeLane()/distanceToZone() methods — normalise the type key
        // (e.g. 'singaporeTaxi' -> 'taxi') instead of assuming class instances.
        let behavior = vehicle._behavior;
        if (!behavior || vehicle._behaviorType !== vehicle.type) {
            vehicle._behaviorType = vehicle.type;
            behavior = VEHICLE_BEHAVIORS[trafficBehaviorKey(vehicle.type)] || VEHICLE_BEHAVIORS.private;
            vehicle._behavior = behavior;
        }

        // Apply behavior (+ rush-hour flow by time of day, v2.48)
        vehicle.targetSpeed = (vehicle.maxSpeed || 20) * behavior.speedLimit * trafficFlowFactor(gameState?.time);

        // Drive the route loop (skipped for the player's own vehicle)
        const mesh = vehicle.mesh;
        if (mesh && mesh.position && Array.isArray(vehicle.route) && vehicle.route.length
            && gameState?.player?.currentVehicle !== mesh) {
            // v4.05: traffic vehicles hide beyond range (route movement
            // continues cheaply; wheel/light/honk work skipped when hidden).
            // v4.352 (ENG #2): radius scales with preset draw distance
            // (was tier-blind 250m - Low/Mid drew the whole 316-car fleet),
            // and hidden vehicles cheap-advance below with NO IDM scan.
            let _hidden = false;
            try {
                const pp0 = gameState?.player?.currentVehicle?.position || gameState?.player?.position;
                if (pp0) {
                    const visR = this._visR ?? trafficVisibleRadius(gameState?.qualityManager?.preset?.lodDistance);
                    _hidden = Math.sqrt((pp0.x - mesh.position.x) ** 2 + (pp0.z - mesh.position.z) ** 2) >= visR;
                    mesh.visible = !_hidden;
                }
            } catch (e) { /* ignore */ }
            const target = vehicle.route[vehicle.routeIdx || 0];
            const dx = target.x - mesh.position.x;
            const dz = target.z - mesh.position.z;
            const dist = Math.sqrt(dx * dx + dz * dz);
            if (dist < 3) {
                vehicle.routeIdx = ((vehicle.routeIdx || 0) + 1) % vehicle.route.length;
                vehicle._speed = 0; vehicle._vx = 0; vehicle._vz = 0; // v4.199 impact queries read these
            } else if (_hidden) {
                // v4.352: cheap advance only - no IDM leader scan (O(n^2)
                // over 316 vehicles), no ped braking, collision, or wheels.
                const sp = vehicle._speed || Math.min((vehicle.targetSpeed || 20) * 0.45, 16);
                vehicle._speed = sp;
                vehicle._vx = (dx / dist) * sp; vehicle._vz = (dz / dist) * sp;
                mesh.position.x += vehicle._vx * delta;
                mesh.position.z += vehicle._vz * delta;
                mesh.rotation.y = Math.atan2(-dz, dx);
            } else {
                // v4.195: hold at red signals (phase clock in SingaporeTrafficSystem)
                let heldByLight = false;
                try { heldByLight = !!gameState?.traffic?.shouldStopFor?.(mesh.position); } catch (e) { /* ignore */ }
                // v4.199 GTA7 ped braking: cruise capped by safe approach speed
                // to an on-foot player in-path (lane half 2.6, stop gap 5,
                // decel 7, damp rate 5; normal recover rate 2.6)
                let cruise = heldByLight ? 0 : Math.min(vehicle.targetSpeed * 0.45, 16);
                let rate = 2.6;
                try {
                    const pl = gameState?.player;
                    if (pl && !pl.isInVehicle && pl.position) {
                        const ux = dx / dist, uz = dz / dist;
                        const relX = pl.position.x - mesh.position.x, relZ = pl.position.z - mesh.position.z;
                        const ahead = relX * ux + relZ * uz;
                        const sideways = Math.abs(relX * uz - relZ * ux);
                        if (ahead > 0 && sideways < 2.6) {
                            const safe = safeApproachSpeedFor(ahead - 5, 7);
                            if (safe < cruise) { cruise = safe; rate = 5; }
                        }
                    }
                } catch (e) { /* ignore */ }
                // v4.206 GTA7 traffic-ai IDM: nearest leader ahead in corridor
                // (sideways<2.6) drives longitudinal control; no leader -> damp cruise.
                let leaderGap = Infinity, leaderV = 0;
                try {
                    const ux = dx / dist, uz = dz / dist;
                    const hit = nearestLeaderInGrid(this._grid, mesh.position, ux, uz);
                    if (hit.leader) {
                        leaderGap = hit.leaderGap;
                        leaderV = hit.leader._speed || 0;
                        if (hit.leader.mesh === gameState?.player?.currentVehicle) {
                            const sp = gameState.player.currentVehicle.userData?.speed || 0;
                            const ry = hit.leader.mesh.rotation?.y || 0;
                            leaderV = (-Math.sin(ry) * ux + -Math.cos(ry) * uz) * sp;
                        }
                    }
                } catch (e) { /* ignore */ }
                let speed;
                if (leaderGap < Infinity) {
                    const gapS = Math.max(0.1, leaderGap - 3.8); // surface-to-surface (2x CAR_RADIUS 1.9)
                    const acc = idmAccel(vehicle._speed || 0, cruise, leaderV, gapS);
                    speed = Math.max(0, (vehicle._speed || 0) + acc * delta);
                } else {
                    speed = approachRate(vehicle._speed || 0, cruise, rate, delta);
                }
                vehicle._speed = speed;
                vehicle._vx = (dx / dist) * speed;
                vehicle._vz = (dz / dist) * speed;
                if (speed > 0.01) {
                    mesh.position.x += vehicle._vx * delta;
                    mesh.position.z += vehicle._vz * delta;
                }
                // v4.201 GTA7 shared collision: traffic pushed out of buildings too
                try {
                    const rr = gameState?.streamedWorld?.resolveCollisions?.(mesh.position.x, mesh.position.z, 1.9);
                    if (rr) { mesh.position.x = rr.x; mesh.position.z = rr.z; }
                } catch (e) { /* ignore */ }
                mesh.rotation.y = Math.atan2(-dz, dx);
                // Roll the wheels while driving; brake lights glow into turns,
                // indicators blink while approaching a turn waypoint
                vehicle._blinkT = (vehicle._blinkT || 0) + delta;
                // S5: roll tevy GLB wheel pivots on swapped traffic cars.
                try { spinGltfWheels(mesh, speed, delta, 0); } catch (e) { /* ignore */ }
                // Blocked-driver honk when the player stalls ahead (v2.94).
                vehicle._honkCd = (vehicle._honkCd || 0) - delta;
                try {
                    const pl = gameState?.player;
                    const pp = pl?.currentVehicle?.position || pl?.position;
                    if (pp && vehicle._honkCd <= 0) {
                        const pd = Math.sqrt((pp.x - mesh.position.x) ** 2 + (pp.z - mesh.position.z) ** 2);
                        const ahead = pd > 0.01 ? ((pp.x - mesh.position.x) * dx + (pp.z - mesh.position.z) * dz) / (pd * dist) : 0;
                        const pSpeed = pl?.currentVehicle?.userData?.drive?.speed ?? pl?.currentVehicle?.userData?.speed ?? Math.abs(pl?.velocity?.length?.() ?? 0);
                        if (honkDecision(pd, pSpeed, ahead) && Math.random() < 0.5) {
                            vehicle._honkCd = 4 + Math.random() * 4;
                            gameState.audioManager?.playHorn?.([mesh.position.x, mesh.position.y, mesh.position.z], `horn_${vehicle.physicsId ?? 't'}`);
                        }
                    }
                } catch (e) { /* ignore */ }
                // v4.224 toggle vehicle light sub-meshes by player distance (state-cached)
                try {
                    const ppL = gameState?.player?.currentVehicle?.position || gameState?.player?.position;
                    const pdL = ppL ? Math.sqrt((ppL.x - mesh.position.x) ** 2 + (ppL.z - mesh.position.z) ** 2) : 999;
                    const visL = pdL < 120;
                    if (vehicle._lightsVisible !== visL) {
                        vehicle._lightsVisible = visL;
                        mesh.traverse(o => { if (LIGHT_MESH_NAMES.has(o.name)) o.visible = visL; });
                    }
                    // v4.386: detail LOD - wheels (and other userData.detail
                    // parts) drop out beyond 90 m; at that distance they are
                    // a few pixels but still cost draw calls per vehicle.
                    const visD = pdL < 90;
                    if (vehicle._detailVisible !== visD) {
                        vehicle._detailVisible = visD;
                        mesh.traverse(o => { if (o.userData?.detail) o.visible = visD; });
                    }
                } catch (e) { /* ignore */ }
                mesh.children.forEach(c => {
                    if (c.visible === false) return; // v4.402: hidden wheels/lights skip per-frame work
                    if (c.geometry?.type === 'CylinderGeometry' && c.position.y < 0.6) c.rotation.z -= speed * delta * 1.8;
                    if (c.name === 'TailLight' && c.material) {
                        try { c.material.emissiveIntensity = dist < 16 ? 3.2 : 1.1; } catch (e) { /* ignore */ }
                    }
                    if ((c.name === 'RoofLightL' || c.name === 'RoofLightR') && c.material) {
                        try {
                            const phase = Math.floor((vehicle._blinkT || 0) / 0.3) % 2;
                            const on = c.name === 'RoofLightL' ? phase === 0 : phase === 1;
                            c.material.emissiveIntensity = on ? 2.8 : 0.2;
                        } catch (e) { /* ignore */ }
                    }
                    if ((c.name === 'IndicatorL' || c.name === 'IndicatorR') && c.material) {
                        try {
                            const on = dist < 20 && Math.floor((vehicle._blinkT || 0) / 0.4) % 2 === 0;
                            c.material.emissiveIntensity = on ? 2.6 : 0.15;
                        } catch (e) { /* ignore */ }
                    }
                });
            }
            if (mesh.visible === false) return; // v4.05: skip ERP/lane work when culled
        }

        // ERP avoidance
        if (this.approachingERP(vehicle) && Math.random() < 0.3) {
            this._changeLane(vehicle, 'avoid_erp');
        }

        // Random lane changes
        if (Math.random() < 0.001 * behavior.laneChange) {
            this._changeLane(vehicle, Math.random() > 0.5 ? 'left' : 'right');
        }
    }

    // Vehicles are plain data objects; perform the lane shift on their mesh.
    _changeLane(vehicle, dir) {
        if (typeof vehicle.changeLane === 'function') { vehicle.changeLane(dir); return; }
        vehicle.lane = (vehicle.lane || 0) + (dir === 'left' ? -1 : 1);
        const mesh = vehicle.mesh;
        if (mesh && mesh.position) {
            mesh.position.z += dir === 'left' ? -2.2 : 2.2;
        }
    }

    approachingERP(vehicle) {
        const pos = vehicle.mesh?.position || vehicle.position;
        if (!pos) return false;
        const zonePos = {
            'Orchard': { x: -50, z: -50 }, 'CBD': { x: 0, z: 30 },
            'CTE': { x: 0, z: 0 }, 'PIE': { x: 200, z: 0 },
        };
        return this.erpZones.some(zone => {
            if (!zone.active) return false;
            const zp = zonePos[zone.name];
            const target = (typeof vehicle.distanceToZone === 'function')
                ? vehicle.distanceToZone(zone)
                : (zp ? Math.hypot(pos.x - zp.x, pos.z - zp.z) : Infinity);
            return target < 60;
        });
    }

    // Called by SingaporeAuthorities/Crimes/Realism systems — did not exist before,
    // so any police response threw "spawnPolice is not a function".
    spawnPolice(position) {
        const entry = {
            type: 'police',
            maxSpeed: 35,
            mesh: null,
            position: position ? { x: position.x || 0, z: position.z || 0 } : { x: 0, z: 0 },
            lane: 0,
        };
        this.vehicles.push(entry);
        this.policePresence = (this.policePresence || 0) + 1;
        return entry;
    }

    increasePolicePresence(amount = 1) {
        this.policePresence = (this.policePresence || 0) + amount;
    }
}

// AI Mission Director - oversees game flow
export class AIMissionDirector {
    constructor(gameMaster) {
        this.gameMaster = gameMaster;
        this.activeMissions = [];
        this.completedMissions = [];
        this.difficulty = 1;
    }

    async checkAndGenerateMissions(player) {
        // Generate missions based on player state
        if (this.activeMissions.length < 3 && Math.random() < 0.01) {
            const mission = await this.gameMaster.generateMission({
                playerLevel: this.difficulty,
                location: player.currentArea,
                vehicle: player.currentVehicle?.type,
                time: new Date().getHours(),
                weather: player.currentWeather
            });
            this.activeMissions.push(mission);
            return mission;
        }
        return null;
    }

    completeMission(missionId) {
        const idx = this.activeMissions.findIndex(m => m.id === missionId);
        if (idx >= 0) {
            const mission = this.activeMissions.splice(idx, 1)[0];
            this.completedMissions.push(mission);
            this.difficulty = Math.min(5, this.difficulty + 0.1);
            return mission.reward;
        }
        return null;
    }

    getAvailableMissions() {
        return this.activeMissions;
    }
}

// Export singleton instances
export const aiGameMaster = new AIGameMaster(null);
export const aiTrafficSystem = new AITrafficSystem();
