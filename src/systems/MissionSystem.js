import * as THREE from 'three';
import { colorblindEnabled, markerColor } from '../ui/MarkerPalette.js';

/** A compact, offline campaign with checkpoints, rewards and replay scores. */
/** P3 consequence continuity: karma and citizen standing scale mission payouts.
 *  Pure so it is unit-testable; clamped so one streak can never break the economy. */
export function missionPayoutMultiplier(consequence) {
    if (!consequence) return 1;
    const karma = Number(consequence.karma) || 0;
    const citizens = Number(consequence.reputation?.citizens ?? 50);
    const raw = 1 + karma / 500 + (citizens - 50) / 500;
    return Math.round(Math.max(0.7, Math.min(1.4, raw)) * 100) / 100;
}

// v4.398: story chapters unlock in order - chapter N needs N-1 completed.
// Returns true when the mission may be started (non-story always may).
export function storyChapterUnlocked(mission, completedIds) {
    if (!mission?.story || !mission.chapter || mission.chapter <= 1) return true;
    const prev = `story-${String(mission.chapter - 1).padStart(2, '0')}-`;
    return [...(completedIds || [])].some((id) => String(id).startsWith(prev));
}

// Mined from Hitman's escalations: a harder rerun unlocks once its base
// mission is completed (plus the normal story gating).
export function missionUnlocked(mission, completedIds) {
    if (mission?.requires && ![...(completedIds || [])].includes(mission.requires)) return false;
    return storyChapterUnlocked(mission, completedIds);
}

// v4.401: human label for a mission's required vehicle. The hint used to say
// "taxi" even for helicopter/plane missions.
export function requiredVehicleLabel(required) {
    const key = String(required || '');
    const labels = { singaporeTaxi: 'taxi', heli: 'helicopter', plane: 'plane' };
    return labels[key] || key.replace(/([A-Z])/g, ' $1').toLowerCase().trim() || 'vehicle';
}

// Mined from Hitman (Silent Assassin rating): a mission gets a letter rank from
// time, heat and vehicle condition, shown on the scorecard next to the stars.
export function missionRating({ seconds = 0, wanted = 0, condition = 100 } = {}) {
    const t = Math.max(1, Number(seconds) || 0);
    const w = Math.max(0, Number(wanted) || 0);
    const c = Math.max(0, Math.min(100, Number(condition) || 0));
    const score = 100 - Math.max(0, t - 60) * 0.5 - w * 15 - (100 - c) * 0.2;
    if (score >= 90) return 'S';
    if (score >= 75) return 'A';
    if (score >= 55) return 'B';
    if (score >= 35) return 'C';
    return 'D';
}

export class MissionSystem {
    constructor(game) {
        this.game = game;
        this.reputation = 0;
        this.completed = 0;
        this.activeMission = null;
        this.missionMarker = null;
        this.bestScores = {};
        this.missions = [
            { id: 'airport-transfer', title: 'Airport Transfer', type: 'Ride service', description: 'Take the nearby taxi to the Changi terminal pickup point.', start: new THREE.Vector3(5, 0, 5), checkpoints: [new THREE.Vector3(100, 0, 80), new THREE.Vector3(220, 0, 160), new THREE.Vector3(300, 0, 200)], reward: 45, reputation: 5, requiredVehicle: 'singaporeTaxi' },
            { id: 'hawker-delivery', title: 'Hawker Delivery', type: 'Delivery', description: 'Bring a fresh order across the city before it gets cold.', start: new THREE.Vector3(5, 0, 5), checkpoints: [new THREE.Vector3(25, 0, 100), new THREE.Vector3(50, 0, 250)], reward: 35, reputation: 4 },
            { id: 'marina-photo', title: 'Marina Photo Walk', type: 'Tourism', description: 'Visit the Marina skyline and capture the city atmosphere.', start: new THREE.Vector3(5, 0, 5), checkpoints: [new THREE.Vector3(0, 0, 120), new THREE.Vector3(0, 0, 200)], reward: 30, reputation: 3 },
            { id: 'community-check', title: 'Community Check', type: 'Security', description: 'Check in at the neighbourhood hub and keep the district safe.', start: new THREE.Vector3(5, 0, 5), checkpoints: [new THREE.Vector3(-40, 0, -40), new THREE.Vector3(-80, 0, -80)], reward: 40, reputation: 5 },
            { id: 'erp-gantry-run', title: 'ERP Gantry Run', type: 'Drive', description: 'Navigate the expressway ERP gantries during peak hour.', start: new THREE.Vector3(50, 0, 150), checkpoints: [new THREE.Vector3(180, 0, 300), new THREE.Vector3(320, 0, 420)], reward: 55, reputation: 6, requiredVehicle: 'singaporeTaxi' },
            { id: 'mrt-maintenance', title: 'MRT Maintenance Run', type: 'Transport', description: 'Drive the maintenance van to MRT stations across the island.', start: new THREE.Vector3(-60, 0, 60), checkpoints: [new THREE.Vector3(40, 0, 180), new THREE.Vector3(120, 0, 340)], reward: 50, reputation: 5 },
            { id: 'night-market-patrol', title: 'Night Market Patrol', type: 'Security', description: 'Patrol the hawker center area after dark and keep order.', start: new THREE.Vector3(-120, 0, -60), checkpoints: [new THREE.Vector3(-150, 0, -120), new THREE.Vector3(-180, 0, -200)], reward: 48, reputation: 6 },
            { id: 'food-critic-tour', title: 'Food Critic Tour', type: 'Ride service', description: 'Drive a food critic to three popular hawker centres for a review.', start: new THREE.Vector3(10, 0, 40), checkpoints: [new THREE.Vector3(60, 0, 140), new THREE.Vector3(110, 0, 220)], reward: 60, reputation: 7, requiredVehicle: 'singaporeTaxi' },
            // --- GTA-style story campaign: follow Ah Beng's rise across Singapore ---
            { id: 'story-01-arrival', title: 'Chapter 1: New Arrival', type: 'Story', story: true, chapter: 1, description: 'Ah Beng arrives in Singapore with SGD 500. Visit your safehouse, see the hospital, then hit Pay\'n Spray to learn the ropes.', start: new THREE.Vector3(0, 0, 0), checkpoints: [new THREE.Vector3(-20, 0, -14), new THREE.Vector3(30, 0, -22), new THREE.Vector3(60, 0, 60)], reward: 80, reputation: 10 },
            { id: 'story-02-hawker-list', title: 'Chapter 2: The Hawker List', type: 'Story', story: true, chapter: 2, description: 'A hawker lord needs his ingredients delivered. Take the yellow taxi and run the list before lunch rush.', start: new THREE.Vector3(0, 0, 0), checkpoints: [new THREE.Vector3(10, 0, 40), new THREE.Vector3(50, 0, 100), new THREE.Vector3(-80, 0, 80)], reward: 90, reputation: 12, requiredVehicle: 'singaporeTaxi' },
            { id: 'story-03-night-delivery', title: 'Chapter 3: Night Delivery', type: 'Story', story: true, chapter: 3, description: 'One box, no questions. Cross the island after dark — and arrive before the buyer loses patience.', start: new THREE.Vector3(0, 0, 0), checkpoints: [new THREE.Vector3(-60, 0, 60), new THREE.Vector3(-150, 0, -120)], reward: 110, reputation: 14 },
            { id: 'story-04-marina-heat', title: 'Chapter 4: Marina Heat', type: 'Story', story: true, chapter: 4, description: 'The casino job went loud. Reach Marina Bay, then lose the heat at Pay\'n Spray before the roadblocks close in.', start: new THREE.Vector3(0, 0, 0), checkpoints: [new THREE.Vector3(0, 0, 120), new THREE.Vector3(0, 0, 200), new THREE.Vector3(120, 0, -80)], reward: 130, reputation: 16 },
            { id: 'story-05-orchard-getaway', title: 'Chapter 5: Orchard Getaway', type: 'Story', story: true, chapter: 5, description: 'Final run: Orchard Road in a taxi, six-star heat on your tail. End at Pay\'n Spray and disappear into the city.', start: new THREE.Vector3(0, 0, 0), checkpoints: [new THREE.Vector3(-40, 0, -40), new THREE.Vector3(60, 0, 60)], reward: 200, reputation: 25, requiredVehicle: 'singaporeTaxi' },
            // --- v4.376 story arc part 2: Ah Beng goes from runner to boss ---
            { id: 'story-06-jurong-port', title: 'Chapter 6: Jurong Port Run', type: 'Story', story: true, chapter: 6, description: 'The container yard pays cash for quiet drivers. Deliver the crate from Jurong East to Clementi before the shift change.', start: new THREE.Vector3(-200, 0, -100), checkpoints: [new THREE.Vector3(-150, 0, -50), new THREE.Vector3(-80, 0, 30)], reward: 240, reputation: 28 },
            { id: 'story-07-woodlands-border', title: 'Chapter 7: Woodlands Border Heat', type: 'Story', story: true, chapter: 7, description: 'A favour for a friend at the border turns into a chase. Lose the heat between Woodlands and Yishun.', start: new THREE.Vector3(-100, 0, -200), checkpoints: [new THREE.Vector3(-80, 0, -180), new THREE.Vector3(-60, 0, -75)], reward: 280, reputation: 30 },
            { id: 'story-08-punggol-safehouse', title: 'Chapter 8: Punggol Safehouse', type: 'Story', story: true, chapter: 8, description: 'You have money and now you have enemies. Reach the safehouse at Punggol before they do, then shake them at the waterfront.', start: new THREE.Vector3(150, 0, 0), checkpoints: [new THREE.Vector3(165, 0, -150), new THREE.Vector3(178, 0, -168)], reward: 320, reputation: 34 },
            { id: 'story-09-orchard-score', title: 'Chapter 9: Orchard Score', type: 'Story', story: true, chapter: 9, description: 'The big one: a jewellery run through Orchard Road with a taxi as your cover car. Get in, get out, get paid.', start: new THREE.Vector3(-50, 0, -50), checkpoints: [new THREE.Vector3(-30, 0, -20), new THREE.Vector3(0, 0, 30), new THREE.Vector3(60, 0, 60)], reward: 400, reputation: 40, requiredVehicle: 'singaporeTaxi' },
            { id: 'story-10-marina-showdown', title: 'Chapter 10: The Marina Showdown', type: 'Story', story: true, chapter: 10, description: 'Everything comes due at Marina Bay. Outdrive them, outlast them, and end the story at the skyline you arrived under.', start: new THREE.Vector3(0, 0, 50), checkpoints: [new THREE.Vector3(0, 0, 140), new THREE.Vector3(150, 0, -50), new THREE.Vector3(150, 0, 50)], reward: 600, reputation: 60 },
            { id: 'story-11-changi-heat', title: 'Chapter 11: Changi Heat', type: 'Story', story: true, chapter: 11, description: 'The Marina mess made the papers. A friend at Changi needs one last package moved before sunrise - keep it quiet down the ECP.', start: new THREE.Vector3(150, 0, -50), checkpoints: [new THREE.Vector3(180, 0, -40), new THREE.Vector3(70, 0, 20), new THREE.Vector3(0, 0, 50)], reward: 700, reputation: 70 },
            { id: 'story-12-sunrise-finale', title: 'Chapter 12: Sunrise Finale', type: 'Story', story: true, chapter: 12, description: 'Everything comes back to where it started: the skyline. One last drive from Marina South Pier through the sleeping city as Singapore wakes up.', start: new THREE.Vector3(0, 0, 60), checkpoints: [new THREE.Vector3(0, 0, 50), new THREE.Vector3(-30, 0, 20), new THREE.Vector3(-50, 0, -50)], reward: 900, reputation: 90 },
            // --- post-finale arc: Ah Beng runs the city now ---
            { id: 'story-13-the-office', title: 'Chapter 13: The Office', type: 'Story', story: true, chapter: 13, description: 'A new office, same skyline. Ah Beng is the boss now - and bosses do not sleep. Make the rounds from Marina Bay to the old neighbourhoods.', start: new THREE.Vector3(0, 0, 50), checkpoints: [new THREE.Vector3(0, 0, 30), new THREE.Vector3(-10, 0, 25), new THREE.Vector3(-30, 0, 20)], reward: 1000, reputation: 100 },
            { id: 'story-14-hawker-network', title: 'Chapter 14: The Hawker Network', type: 'Story', story: true, chapter: 14, description: 'The hawkers want a new driver for the network: Chinatown to Orchard, Bugis, then Kallang. Use the taxi - nobody looks twice at a taxi.', start: new THREE.Vector3(-30, 0, 20), checkpoints: [new THREE.Vector3(-50, 0, -50), new THREE.Vector3(50, 0, 25), new THREE.Vector3(70, 0, 20)], reward: 1200, reputation: 110, requiredVehicle: 'singaporeTaxi' },
            { id: 'story-15-sentosa-send-off', title: 'Chapter 15: Sentosa Send-off', type: 'Story', story: true, chapter: 15, description: 'Dusk on Sentosa: the last ride of the arc, the beach ahead and the city glittering behind.', start: new THREE.Vector3(0, 0, 60), checkpoints: [new THREE.Vector3(0, 0, 50), new THREE.Vector3(8, 0, 235)], reward: 1500, reputation: 120 },
            // --- Driving School (v4.368): GTA SA-style timed tests in the
            // school car (a taxi), routing between MRT street anchors. The
            // existing star score (<=60s 3 stars, <=120s 2, else 1) is the medal.
            { id: 'driving-school-1', title: 'Driving School: The Basics', type: 'Driving School', description: 'Three gentle checkpoints along the East-West corridor. Keep it on the road.', start: new THREE.Vector3(70, 0, 20), checkpoints: [new THREE.Vector3(90, 0, 18), new THREE.Vector3(100, 0, 15), new THREE.Vector3(120, 0, 10)], reward: 40, reputation: 4, requiredVehicle: 'singaporeTaxi' },
            { id: 'driving-school-2', title: 'Driving School: Precision', type: 'Driving School', description: 'Tighter checkpoints out to Bedok and Tampines. Smooth inputs, no kerbs.', start: new THREE.Vector3(70, 0, 20), checkpoints: [new THREE.Vector3(140, 0, 5), new THREE.Vector3(150, 0, 0), new THREE.Vector3(150, 0, -50)], reward: 60, reputation: 6, requiredVehicle: 'singaporeTaxi' },
            { id: 'driving-school-3', title: 'Driving School: The Circuit', type: 'Driving School', description: 'The full island circuit: Marina Bay, Orchard, Woodlands, Jurong East, Tampines. Stamina test.', start: new THREE.Vector3(70, 0, 20), checkpoints: [new THREE.Vector3(0, 0, 50), new THREE.Vector3(-50, 0, -50), new THREE.Vector3(-100, 0, -200), new THREE.Vector3(-200, 0, -100), new THREE.Vector3(150, 0, -50)], reward: 120, reputation: 10, requiredVehicle: 'singaporeTaxi' },
            // --- Flight School (v4.371): checkpoint tests in the helipad
            // aircraft (typed Vehicle_heli / Vehicle_plane by the expansion).
            { id: 'flight-school-1', title: 'Flight School: Rotary Basics', type: 'Flight School', description: 'Take the helicopter on a slow loop around the helipad. Watch the rotor line.', start: new THREE.Vector3(150, 0, 150), checkpoints: [new THREE.Vector3(150, 0, 120), new THREE.Vector3(180, 0, 150), new THREE.Vector3(150, 0, 180)], reward: 70, reputation: 6, requiredVehicle: 'heli' },
            { id: 'flight-school-2', title: 'Flight School: Cross-Country', type: 'Flight School', description: 'Fly the light plane across the island: Marina Bay, Orchard, then the north woods.', start: new THREE.Vector3(168, 0, 170), checkpoints: [new THREE.Vector3(0, 0, 50), new THREE.Vector3(-50, 0, -50), new THREE.Vector3(-100, 0, -200)], reward: 100, reputation: 8, requiredVehicle: 'plane' },
            { id: 'flight-school-3', title: 'Flight School: The Gauntlet', type: 'Flight School', description: 'A heli gauntlet over the whole city and back to the pad. Steady hands.', start: new THREE.Vector3(150, 0, 150), checkpoints: [new THREE.Vector3(0, 0, 50), new THREE.Vector3(150, 0, -50), new THREE.Vector3(-200, 0, -100), new THREE.Vector3(150, 0, 120)], reward: 150, reputation: 12, requiredVehicle: 'heli' },
            // --- Bike School: SA had four schools; this is the bike one. The
            // bmx spawns near Kallang, so the tests start from there.
            { id: 'bike-school-1', title: 'Bike School: Wheels Up', type: 'Bike School', description: 'Warm up on the bmx: three gentle checkpoints along the Kallang stretch.', start: new THREE.Vector3(70, 0, 24), checkpoints: [new THREE.Vector3(90, 0, 30), new THREE.Vector3(110, 0, 40), new THREE.Vector3(130, 0, 30)], reward: 30, reputation: 3, requiredVehicle: 'bmx' },
            { id: 'bike-school-2', title: 'Bike School: Slalom', type: 'Bike School', description: 'Tight slalom between the checkpoints. Small inputs, one wheel at a time.', start: new THREE.Vector3(70, 0, 24), checkpoints: [new THREE.Vector3(60, 0, 40), new THREE.Vector3(50, 0, 20), new THREE.Vector3(40, 0, 40), new THREE.Vector3(30, 0, 20)], reward: 45, reputation: 4, requiredVehicle: 'bmx' },
            { id: 'bike-school-3', title: 'Bike School: East Coast Run', type: 'Bike School', description: 'The long one: shorefront sprint down East Coast and back up to the park connector.', start: new THREE.Vector3(150, 0, 50), checkpoints: [new THREE.Vector3(150, 0, 0), new THREE.Vector3(100, 0, 15), new THREE.Vector3(120, 0, 40)], reward: 60, reputation: 6, requiredVehicle: 'bmx' },
            // --- Triathlon (v4.375): SA-style checkpoint races on foot, with
            // legs through the marina water (swimming) and along the shore.
            { id: 'triathlon-marina', title: 'Triathlon: Marina Circuit', type: 'Triathlon', description: 'Swim the marina basin, run the promenade, finish at the skyline. No vehicle - your legs only.', start: new THREE.Vector3(0, 0, 60), checkpoints: [new THREE.Vector3(20, 0, 90), new THREE.Vector3(50, 0, 120), new THREE.Vector3(0, 0, 140), new THREE.Vector3(-30, 0, 100)], reward: 80, reputation: 8 },
            { id: 'triathlon-east-coast', title: 'Triathlon: East Coast', type: 'Triathlon', description: 'A long shoreline leg from the Marina to Bedok and back. Pace yourself.', start: new THREE.Vector3(150, 0, 50), checkpoints: [new THREE.Vector3(180, 0, 20), new THREE.Vector3(150, 0, 0), new THREE.Vector3(100, 0, 15), new THREE.Vector3(120, 0, 40)], reward: 100, reputation: 10 },
            // --- city jobs: the non-story work that fills the map ---
            { id: 'city-changi-cargo', title: 'Changi Cargo Run', type: 'Delivery', description: 'Freight for the airport: load the van and run it down the east side to the bay.', start: new THREE.Vector3(150, 0, -50), checkpoints: [new THREE.Vector3(180, 0, -40), new THREE.Vector3(150, 0, 0), new THREE.Vector3(70, 0, 20)], reward: 70, reputation: 7, requiredVehicle: 'van' },
            { id: 'city-sentosa-patrol', title: 'Sentosa Beach Patrol', type: 'Security', description: 'Walk the beach beat from the pier to the sand and back to the promenade.', start: new THREE.Vector3(0, 0, 120), checkpoints: [new THREE.Vector3(8, 0, 235), new THREE.Vector3(0, 0, 140), new THREE.Vector3(-30, 0, 100)], reward: 55, reputation: 5 },
            { id: 'city-punggol-waterway', title: 'Punggol Waterway Walk', type: 'Tourism', description: 'Follow the waterway from Punggol to the coast, then down to the old town.', start: new THREE.Vector3(165, 0, -150), checkpoints: [new THREE.Vector3(178, 0, -168), new THREE.Vector3(140, 0, -100), new THREE.Vector3(100, 0, -60)], reward: 50, reputation: 5 },
            { id: 'city-woodlands-run', title: 'Woodlands Border Run', type: 'Drive', description: 'A quiet favour at the border: taxi to the checkpoint strip and back into the city.', start: new THREE.Vector3(-100, 0, -200), checkpoints: [new THREE.Vector3(-80, 0, -180), new THREE.Vector3(-60, 0, -75), new THREE.Vector3(0, 0, 0)], reward: 65, reputation: 6, requiredVehicle: 'singaporeTaxi' },
            { id: 'city-bugis-night', title: 'Bugis Night Market', type: 'Tourism', description: 'Collect the night-market orders around Bugis and drop them by the bay.', start: new THREE.Vector3(50, 0, 25), checkpoints: [new THREE.Vector3(30, 0, 40), new THREE.Vector3(0, 0, 50), new THREE.Vector3(10, 0, 20)], reward: 45, reputation: 4 },
            // --- escalations (mined from Hitman): harder reruns unlocked by a base mission ---
            { id: 'esc-bugis-2', title: 'Escalation: Bugis After Dark', type: 'Escalation', requires: 'city-bugis-night', description: 'The market wants it done again, tighter: three checkpoints, no dawdling.', start: new THREE.Vector3(50, 0, 25), checkpoints: [new THREE.Vector3(30, 0, 40), new THREE.Vector3(0, 0, 50), new THREE.Vector3(-20, 0, 30)], reward: 80, reputation: 8 },
            { id: 'esc-changi-2', title: 'Escalation: Changi Double Load', type: 'Escalation', requires: 'city-changi-cargo', description: 'Two loads, one van, same shift.', start: new THREE.Vector3(150, 0, -50), checkpoints: [new THREE.Vector3(180, 0, -40), new THREE.Vector3(150, 0, 0), new THREE.Vector3(120, 0, 10), new THREE.Vector3(70, 0, 20)], reward: 95, reputation: 9, requiredVehicle: 'van' },
            { id: 'esc-marina-2', title: 'Escalation: Marina Midnight', type: 'Escalation', requires: 'marina-photo', description: 'The photo walk again, but the city is asleep and the route is longer.', start: new THREE.Vector3(0, 0, 50), checkpoints: [new THREE.Vector3(0, 0, 120), new THREE.Vector3(0, 0, 200), new THREE.Vector3(150, 0, -50)], reward: 100, reputation: 10 },
        ];
        this.createHUD();
    }

    createHUD() {
        this.hud = document.createElement('div');
        this.hud.id = 'mission-hud';
        this.hud.className = 'ss-panel ss-mission-hud';
        this._missionsOpen = false; // v4.33: list collapsed by default (SA-mobile minimal HUD)
        this.hud.style.cssText = 'position:fixed;left:calc(12px + env(safe-area-inset-left));top:calc(178px + env(safe-area-inset-top));z-index:1001;width:min(288px,calc(100vw - 24px));max-height:calc(100dvh - 210px);overflow-y:auto;padding:12px;border:1px solid rgba(255,255,255,.16);border-radius:10px;background:linear-gradient(180deg,rgba(10,18,28,.88),rgba(5,9,16,.88));color:#eef4fb;font:13px/1.5 Arial,Helvetica,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.07);';
        document.body.appendChild(this.hud);
        this.renderHUD();
    }

    getNextAvailableMission() {
        return this.missions.find((mission) => !this.bestScores[mission.id]) || this.missions[0];
    }

    renderHUD() {
        const mission = this.activeMission;
        const cash = Math.round(this.game.player?.money || 0);
        const vehicleHint = mission?.requiredVehicle && !this.hasRequiredVehicle()
            ? `<br><span style="color:#ffcf6d">Enter a ${requiredVehicleLabel(mission.requiredVehicle)} to continue.</span>` : '';
        const status = mission
            ? `<strong style="color:#eef4fb">${mission.title}</strong><br><span style="color:#c4d4e6">${mission.description}</span><br><span style="color:#f2c94c">Checkpoint ${mission.checkpointIndex + 1}/${mission.checkpoints.length}: ${this.distanceToTarget()} m</span>${vehicleHint}`
            : '<strong style="color:#eef4fb">City Campaign</strong><br><span style="color:#c4d4e6">Visit a glowing start point or choose a mission below.</span>';
        const actions = mission ? '<button data-action="retry">⟳ Retry checkpoint</button><button data-action="cancel">Cancel mission</button>'
            : `<button data-action="toggle-missions">${this._missionsOpen ? '▾' : '▸'} Missions (${this.missions.length})</button>` + (this._missionsOpen ? this.missions.map((item) => { const locked = !missionUnlocked(item, Object.keys(this.bestScores)); return `<button data-mission="${item.id}"${locked ? ' data-locked="1" style="opacity:.55"' : ''}>${locked ? '🔒 ' : ''}${item.type}: ${item.title}${this.bestScores[item.id] ? ` · ★ ${this.bestScores[item.id].stars}` : ''}</button>`; }).join('') : '');
        this.hud.innerHTML = `${status}<div style="margin:10px 0;padding:8px 10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);border-radius:8px;color:#cfe0ef;font-variant-numeric:tabular-nums">Cash: SGD ${cash} · Reputation: ${this.reputation} · Completed: ${this.completed}</div><div style="display:grid;gap:6px">${actions}</div>`;
        this.hud.querySelectorAll('[data-mission]').forEach((button) => { button.style.cssText = this.buttonStyle(); button.addEventListener('click', () => this.start(button.dataset.mission)); }); // v4.186
        const cancel = this.hud.querySelector('[data-action="cancel"]');
        if (cancel) { cancel.style.cssText = this.buttonStyle('rgba(224,49,49,.18)'); cancel.addEventListener('click', () => this.cancel()); } // v4.186
        const retry = this.hud.querySelector('[data-action="retry"]');
        if (retry) { retry.style.cssText = this.buttonStyle('rgba(242,201,76,.14)'); retry.addEventListener('click', () => this.retry(true)); }
        const tog = this.hud.querySelector('[data-action="toggle-missions"]');
        if (tog) { tog.style.cssText = this.buttonStyle('rgba(143,208,255,.12)'); tog.addEventListener('click', () => { this._missionsOpen = !this._missionsOpen; this.renderHUD(); }); } // v4.186
    }

    buttonStyle(background = 'rgba(255,255,255,.05)') { return `padding:10px 12px;border:1px solid rgba(255,255,255,.14);border-radius:8px;background:${background};color:#eef4fb;text-align:left;cursor:pointer;font:inherit;font-size:13px;line-height:1.45;`; }

    start(id) {
        const template = this.missions.find((mission) => mission.id === id);
        if (!template || this.activeMission) return false;
        this._lastFailure = null;
        if (!missionUnlocked(template, Object.keys(this.bestScores))) {
            if (template.requires) this.game.showNotification?.('🔒 ESCALATION LOCKED', `Finish ${template.requires} first.`);
            else this.game.showNotification?.('🔒 CHAPTER LOCKED', `Finish Chapter ${template.chapter - 1} first.`);
            return false;
        }
        this.activeMission = { ...template, checkpointIndex: 0, startedAt: this._simMs || 0 }; // v4.173 sim-time
        this.createMarker(this.activeMission.checkpoints[0]);
        this.renderHUD();
        this.game.showNotification?.(`🎯 ${template.title}`, `${template.description} Follow the checkpoint markers.`);
        // v4.394: story chapters open with a cast scene (character continuity) -
        // reuses the existing cutscene machinery; gameplay lines are data-only.
        if (template.story && template.chapter) {
            try { this.game.gtaExpansion?.playChapterScene?.(template.chapter); } catch (e) { /* never block the mission */ }
        }
        return true;
    }

    createMarker(position) {
        this.removeMarker();
        const marker = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.15, 20), new THREE.MeshStandardMaterial({ 
    color: markerColor(0x00e5ff, colorblindEnabled()), 
    roughness: 0.9, 
    metalness: 0.0,
    transparent: true,
    opacity: 0.85
}));
        marker.position.copy(position); marker.position.y = 0.2; marker.userData.missionMarker = true;
        this.game?.scene?.add(marker); this.missionMarker = marker;
    }

    removeMarker() {
        if (!this.missionMarker) return;
        this.game?.scene?.remove(this.missionMarker); this.missionMarker.geometry.dispose(); this.missionMarker.material.dispose(); this.missionMarker = null;
    }

    distanceToTarget() {
        const target = this.activeMission?.checkpoints[this.activeMission.checkpointIndex];
        return target && this.game.player?.position ? Math.ceil(this.game.player.position.distanceTo(target)) : 0;
    }

    hasRequiredVehicle() {
        const required = this.activeMission?.requiredVehicle;
        if (!required) return true;
        return this.game.player?.isInVehicle && this.game.player.currentVehicle?.userData?.type === `Vehicle_${required}`;
    }

    update() {
        // v4.173: sim-time accumulator (pauses when hidden; mission scoring
        // was wall-clock Date.now() incl. background time).
        const _now = performance.now();
        this._simMs = (this._simMs || 0) + Math.min(_now - (this._simLast || _now), 250);
        this._simLast = _now;
        // v4.120: HUD refresh on 500ms bucket CHANGE (~2Hz steady). Was:
        // renderHUD every step during alternating 500ms windows (~50% duty
        // cycle of full innerHTML rebuilds + listener rebinds). Also keeps
        // cash/reputation live when no mission is active.
        const bucket = Math.floor(performance.now() / 500);
        if (bucket !== this._lastHudBucket) {
            this._lastHudBucket = bucket;
            this.renderHUD();
        }
        if (!this.activeMission) return;
        if (this.missionMarker) this.missionMarker.rotation.y += 0.03;
        if (this.distanceToTarget() <= 7 && this.hasRequiredVehicle()) this.reachCheckpoint();
    }

    reachCheckpoint() {
        const mission = this.activeMission;
        mission.checkpointIndex += 1;
        if (mission.checkpointIndex >= mission.checkpoints.length) return this.complete();
        this.createMarker(mission.checkpoints[mission.checkpointIndex]);
        this.game.saveSystem?.save(); // v4.350: checkpoint actually checkpoints (was autosave-only, up to 60s rollback)
        this.renderHUD();
        this.game.showNotification?.('✓ CHECKPOINT', `Checkpoint ${mission.checkpointIndex}/${mission.checkpoints.length} reached.`);
        try { this.game.drivingSettings?.vibrate?.(12); } catch (e) { /* haptics are best-effort */ }
    }

    complete() {
        const mission = this.activeMission;
        if (!mission) return;
        const seconds = Math.max(1, Math.round(((this._simMs || 0) - mission.startedAt) / 1000)); // v4.173 sim-time
        const prior = this.bestScores[mission.id];
        const stars = seconds <= 60 ? 3 : seconds <= 120 ? 2 : 1;
        const score = { seconds, stars };
        const rank = missionRating({ seconds, wanted: this.game.wantedSystem?.wantedLevel || 0, condition: this.game.player?.currentVehicle?.userData?.drive?.condition ?? 100 });
        if (!prior || seconds < prior.seconds) this.bestScores[mission.id] = score;
        // v4.387: consequences pay off - karma/citizen standing scale the reward
        const mult = missionPayoutMultiplier(this.game.consequenceSystem);
        const payout = Math.round(mission.reward * mult);
        const repGain = Math.round(mission.reputation * mult);
        this.game.player.money = (this.game.player.money || 0) + payout;
        this.reputation += repGain; this.completed += 1; this.activeMission = null; this.removeMarker(); this.renderHUD();
        this.showScoreCard(mission, { ...score, payout, repGain, mult, rank }, !prior || seconds < prior.seconds);
        try { this.game.drivingSettings?.vibrate?.([15, 60, 25]); } catch (e) { /* haptics are best-effort */ }
        this.game.attributeSystem?.grantStock?.(1); // one attribute stock per mission (Yakuza-style)
        this.game.saveSystem?.save();
    }

    showScoreCard(mission, score, isBest) {
        this._scoreCard?.remove(); // v4.121: single-instance (was stacking per completion)
        const card = document.createElement('div');
        this._scoreCard = card;
        card.style.cssText = 'position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(2,6,12,.62);font-family:Arial,Helvetica,sans-serif;';
        card.innerHTML = `<section style="width:min(360px,100%);padding:24px;border:1px solid rgba(255,255,255,.18);border-top:3px solid #f2c94c;border-radius:12px;background:linear-gradient(180deg,#0d1826,#060d16);color:#eef4fb;text-align:center;box-shadow:0 16px 40px rgba(0,0,0,.5)"><h2 style="margin:0;color:#eef4fb;font-size:22px;letter-spacing:.02em">Mission Complete</h2><h3 style="margin:8px 0 4px;color:#9fb2c8;font-weight:600">${mission.title}</h3><div style="font-size:30px;color:#f2c94c;letter-spacing:.08em">${'★'.repeat(score.stars)}${'☆'.repeat(3 - score.stars)}</div>${score.rank ? `<div style="font-size:18px;color:#8fd0ff;font-weight:800;letter-spacing:.1em">RANK ${score.rank}</div>` : ''}<p>Time: ${score.seconds}s${isBest ? ' · New best!' : ''}</p><p style="color:#9fe8b1;font-variant-numeric:tabular-nums">+SGD ${score.payout ?? mission.reward}${score.mult && score.mult !== 1 ? ` (x${score.mult.toFixed(2)} standing)` : ''} · +${score.repGain ?? mission.reputation} reputation</p><button style="padding:11px 22px;border:1px solid rgba(255,255,255,.22);border-radius:8px;background:#e8eef6;color:#06121f;font-weight:800;cursor:pointer">Continue</button></section>`;
        card.querySelector('button').addEventListener('click', () => { if (this._scoreCard === card) this._scoreCard = null; card.remove(); }); document.body.appendChild(card); // v4.186
    }

    cancel() { if (!this.activeMission) return; this.activeMission = null; this._lastFailure = null; this.removeMarker(); this.renderHUD(); this.game.showNotification?.('MISSION CANCELLED', 'No rewards were earned.'); }

    /** Mission failed (WASTED/BUSTED): remember where the retry should resume. */
    fail(reason = 'Mission failed') {
        const mission = this.activeMission;
        if (!mission) return false;
        this._lastFailure = { id: mission.id, title: mission.title, checkpointIndex: mission.checkpointIndex };
        this.activeMission = null;
        this.removeMarker();
        this.renderHUD();
        this.game.showNotification?.(`❌ ${reason}`, `${mission.title} failed at checkpoint ${mission.checkpointIndex + 1}/${mission.checkpoints.length}. Retry from the mission list.`);
        return true;
    }

    /** Retry a mission from its checkpoint (default) or from the start. */
    retry(fromCheckpoint = true) {
        if (this.activeMission) {
            const mission = this.activeMission;
            const index = fromCheckpoint ? Math.min(mission.checkpointIndex, mission.checkpoints.length - 1) : 0;
            this.activeMission = { ...mission, checkpointIndex: index, startedAt: this._simMs || 0 };
            this._teleportToCheckpoint(this.activeMission.checkpoints[index]);
            this.createMarker(this.activeMission.checkpoints[index]);
            this.renderHUD();
            this.game.showNotification?.('⟳ MISSION RETRY', `${mission.title} resumes at checkpoint ${index + 1}/${mission.checkpoints.length}.`);
            return true;
        }
        const failure = this._lastFailure;
        if (!failure) return false;
        this._lastFailure = null;
        if (!this.start(failure.id)) return false;
        const index = Math.min(failure.checkpointIndex, this.activeMission.checkpoints.length - 1);
        this.activeMission.checkpointIndex = index;
        this._teleportToCheckpoint(this.activeMission.checkpoints[index]);
        this.createMarker(this.activeMission.checkpoints[index]);
        this.renderHUD();
        return true;
    }

    _teleportToCheckpoint(target) {
        if (!target) return;
        const p = this.game.player;
        if (!p?.position) return;
        p.position.set(target.x, 1, target.z);
        if (p.currentVehicle?.position) p.currentVehicle.position.set(target.x, 0.5, target.z);
    }
    serialize() { return { reputation: this.reputation, completed: this.completed, bestScores: this.bestScores, activeMissionId: this.activeMission?.id || null, checkpointIndex: this.activeMission?.checkpointIndex || 0 }; }
    restore(data = {}) { this.reputation = Number(data.reputation) || 0; this.completed = Number(data.completed) || 0; this.bestScores = data.bestScores || {}; if (data.activeMissionId) { this.start(data.activeMissionId); if (this.activeMission) { this.activeMission.checkpointIndex = Math.min(Number(data.checkpointIndex) || 0, this.activeMission.checkpoints.length - 1); this.createMarker(this.activeMission.checkpoints[this.activeMission.checkpointIndex]); } } this.renderHUD(); }
    destroy() { this.removeMarker(); this.hud?.remove(); }
}
