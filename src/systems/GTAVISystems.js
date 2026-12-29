import * as THREE from 'three';
import { SingaporeVehicleFactory, disposeOwnedVehicle } from '../improvements/SingaporeVehicles.js'; // v4.108 rival disposal
import { tryUpgradePedestrian } from '../improvements/GltfHeroVehicles.js';
import { footstepSurfaceFor } from '../improvements/AudioManager.js';
import { getSharedAudioContext } from '../core/SharedAudio.js'; // v4.138 radio on shared context
import { mrtStationsOpenNow } from './MRTTravelSystem.js'; // v4.210 Mission Studio destinations; v4.243 open-now gating
import { HURRY_TIP, SKIP_SURCHARGE, rideFare, sharedRide, rideDurationSeconds, hurryRemaining, pickLine, DRIVER_LINES, PASSENGER_LINES } from './RydeMe.js'; // v4.253 RydeMe parity
import { BUILTIN_PACKS, MAX_PACKS, installPack, removePack, parseInstalled, resolvePacks, radioStationsFrom, missionJobsFrom } from './ModPacks.js'; // v4.254 data-only mod packs
import { SingaporeCurrentState } from './SingaporeCurrentState.js'; // v4.255 verified 2026 COE/petrol footer
import { GIRLFRIENDS, DATE_ACTIONS, AFFECTION_MAX, tierFor, actionGain } from './GirlfriendsSystem.js'; // v4.374 dating
import { SIDE_JOBS } from './SideJobsSystem.js'; // v4.382 activities index
import { GYM_EXERCISES } from './GymSystem.js'; // SA body stats
import { exportProgress, nextWanted } from './CarExportSystem.js'; // SA import/export list
import { STADIUM_EVENTS } from './StadiumSystem.js'; // SA stadium events
import { CHEATS } from './CheatsSystem.js'; // SA cheat list
import { applyHudScale, nextHudScale } from '../ui/HudScale.js'; // HUD size setting
import { applyContrast, nextContrast } from '../ui/Contrast.js'; // high-contrast HUD
import { HOOP_SHOTS, hoopGrade, hoopPhase, hoopPrize, shotScoreFor } from './HoopShot.js'; // basketball court
import { ATTRIBUTES, ATTRIBUTE_LABELS } from './AttributeSystem.js'; // Yakuza-style attributes
import { BOWLING_FRAMES, BOWLING_METER_SECONDS, aimFrom, bowlingPrize, bowlingScore, pinsFor, powerFrom } from './Bowling.js'; // bowling
import { judgeNote, karaokeNotes, karaokePrize } from './Karaoke.js'; // karaoke
import { POOL_SHOTS, POOL_TABLE, createPoolBalls, poolPrize, simulateShot } from './Pool.js'; // pool
import { nextStunt, stuntProgress } from './StuntSystem.js'; // SA stunt jumps
import { RACE_COURSES, raceCoursePoints, raceThresholds, rivalStepSpeed, speedtrapBonus } from './RaceCourses.js'; // multi-course races
import { InstantReplaySystem } from './InstantReplaySystem.js'; // OpenCity-inspired rolling replay buffer
import { DailyChallengesSystem } from './DailyChallengesSystem.js'; // deterministic daily objectives

/**
 * CriminalProfile — GTA VI-style reputation: Professional -> Hardened -> Violent
 * -> Psycho -> Irredeemable. Drives Focus gain rules and police behaviour
 * (Psycho+ cannot surrender and gets busted faster).
 */
export class CriminalProfile {
    constructor(system) {
        this.system = system;
        this.score = 15;
    }
    get tierIndex() {
        const s = this.score;
        return s >= 60 ? 0 : s >= 25 ? 1 : s >= -20 ? 2 : s >= -60 ? 3 : 4;
    }
    get tierName() {
        return ['Professional', 'Hardened', 'Violent', 'Psycho', 'Irredeemable'][this.tierIndex];
    }
    add(delta, reason) {
        const before = this.tierIndex;
        this.score = Math.max(-100, Math.min(100, this.score + delta));
        this.system._gainFocusFrom(before, delta);
        const after = this.tierIndex;
        if (after !== before) {
            this.system._notify('🎭 CRIMINAL PROFILE',
                `You are now ${this.tierName}${reason ? ' — ' + reason : ''}`);
            if (after >= 4) this.system._notify('🚨 IRREDEEMABLE', 'There is no coming back from this. Police will shoot on sight.');
        }
        return after;
    }
    serialize() { return this.score; }
    restore(v) { if (typeof v === 'number') this.score = Math.max(-100, Math.min(100, v)); }
}

/**
 * GTAVISystems — GTA VI-inspired systems for Singapore Streets:
 *  - Criminal Profile + Focus slow-mo (V key, profile-gated gain)
 *  - WAiNK vehicle scanning: locks, alarms, trackers, value
 *  - Vehicle registration at the tuning shop (clears standard trackers)
 *  - Phone apps: BuckMe, RydeMe, Scooter Bros, SG Real Estate, Cop Scanner,
 *    Key Cloner, Snapmatic, Fence
 *  - Shop robberies: mask/CCTV/witness outcomes, loot bag, profile consequences
 */
// v4.126: static defs hoisted (were rebuilt per call in hot loops)
const MISSION_DEFS = [
            { name: 'First Fare', desc: 'Pick up the passenger at Orchard, drop them at Marina Sands.', points: [{ x: -90, z: 88 }, { x: 180, z: -140 }], reward: 300 },
            { name: 'Hot Wheels', desc: 'Boost any car and deliver it to UBI Carpark (Lot 42 area).', points: [{ x: 114, z: -108 }], reward: 500, needVehicle: true },
            { name: 'Night Circuit', desc: 'Hit 3 checkpoints in 90 seconds.', points: [{ x: -150, z: 60 }, { x: 150, z: -150 }, { x: 0, z: 200 }], reward: 600, needVehicle: true, timed: 90 },
            { name: 'Shake the Heat', desc: 'Earn 2 wanted stars, then lose them all.', points: [], reward: 400, special: 'stars' },
            { name: "Kingpin's Errand", desc: 'With loot bag ≥ SGD 50, reach the Sentosa docks.', points: [{ x: 20, z: 235 }], reward: 1000, needVehicle: true, needLoot: 50 },
            { name: 'Border Run', desc: '120 seconds, 4 checkpoints, one island. Floor it.', points: [{ x: -180, z: -60 }, { x: 180, z: 60 }, { x: -60, z: 190 }, { x: 120, z: -190 }], reward: 900, needVehicle: true, timed: 120 },
            { name: 'Paper Trail', desc: 'Register a vehicle in your name at the tuning shops (Pitstop / phone WAiNK flow).', points: [], reward: 700, special: 'registered' },
            { name: 'Empire Builder', desc: 'Reach SGD 10,000 total (cash + bank + savings).', points: [], reward: 1500, special: 'wealth' },
            { name: 'Showroom Shine', desc: 'Be driving a vehicle in ≥90% condition (Pitstop repairs, washes help).', points: [], reward: 800, special: 'cleanCar' },
            { name: 'The Fleet', desc: 'Own 3 registered vehicles (WAiNK + registration, or the car lot).', points: [], reward: 2000, special: 'fleet' },
            { name: 'Courier Prime', desc: 'Complete 3 delivery contracts (Missions app below).', points: [], reward: 1000, special: 'deliveries' },
            { name: 'Showcase Value', desc: 'Build a registered fleet worth SGD 5,000+ (Business app shows value).', points: [], reward: 1200, special: 'showValue' },
            { name: 'Repeat Offender', desc: 'Claim 2 Most-Wanted bounties (earn 3 stars, escape clean).', points: [], reward: 1500, special: 'bounties' },
            { name: 'Island Regular', desc: 'Finish 3 races (GP laps or point-to-point sprints).', points: [], reward: 1200, special: 'races' },
            { name: 'Tycoon Status', desc: 'Own 3 businesses (Business app).', points: [], reward: 2500, special: 'bizCount' },
            { name: 'Business Builder', desc: 'Own all 5 businesses (Business app).', points: [], reward: 1800, special: 'biz5' },
            { name: 'Rival Slayer', desc: 'Beat the rival car twice (either direction, Missions app).', points: [], reward: 2000, special: 'rivalWins' },
            { name: 'Sprint King', desc: 'Finish 3 point-to-point sprints (Missions app).', points: [], reward: 1500, special: 'sprints' },
            { name: 'Money Printer', desc: 'Earn SGD 5,000 from your businesses (ticks + offline).', points: [], reward: 2000, special: 'bizEarn' },
            { name: 'Album Complete', desc: 'Snap all 6 scenic photo spots (Snapmatic hunt).', points: [], reward: 2500, special: 'album' },
            { name: 'Island Legend', desc: 'Find all 10 Merlions AND complete the photo album.', points: [], reward: 5000, special: 'legend' },
            { name: 'Logistics Boss', desc: 'Complete 5 more delivery contracts.', points: [], reward: 1800, special: 'deliveries', need: 5 },
            { name: 'Money Printer II', desc: 'Earn SGD 20,000 more from your businesses.', points: [], reward: 3000, special: 'bizEarn', need: 20000 },
            { name: 'Blue Chip Fleet', desc: 'Reach SGD 10,000 fleet showcase value (Business app).', points: [], reward: 2000, special: 'showValue10' },
            { name: 'Century Club', desc: 'Finish 5 more races (GP laps or sprints).', points: [], reward: 2500, special: 'races', need: 5 },
            { name: 'Courier Legend', desc: 'Complete 10 more delivery contracts.', points: [], reward: 3000, special: 'deliveries', need: 10 },
            { name: 'Money Printer III', desc: 'Earn SGD 50,000 more from your businesses.', points: [], reward: 5000, special: 'bizEarn', need: 50000 },
            { name: 'Race Royalty', desc: 'Finish 10 more races (GP laps or sprints).', points: [], reward: 3500, special: 'races', need: 10 },
            { name: 'Empire Complete', desc: 'Upgrade every business to Mk2 (Business app).', points: [], reward: 4000, special: 'bizAllMk2' },
            { name: 'Sprint Legend', desc: 'Finish 10 more point-to-point sprints.', points: [], reward: 3000, special: 'sprints', need: 10 },
            { name: 'Bounty Hunter Elite', desc: 'Claim 5 more Most-Wanted bounties.', points: [], reward: 3500, special: 'bounties', need: 5 },
            { name: 'Courier Mythic', desc: 'Complete 20 more delivery contracts.', points: [], reward: 4000, special: 'deliveries', need: 20 },
            { name: 'Endgame Tycoon', desc: 'Earn SGD 100,000 more from your businesses.', points: [], reward: 6000, special: 'bizEarn', need: 100000 },
            { name: 'Rival Emperor', desc: 'Beat the rival car 5 more times (either direction).', points: [], reward: 4000, special: 'rivalWins', need: 5 },
            { name: 'Blue Chip Fleet II', desc: 'Reach SGD 15,000 fleet showcase value.', points: [], reward: 4500, special: 'showValue15' },
            { name: 'Century Racer', desc: 'Finish 15 more races (GP laps or sprints).', points: [], reward: 5000, special: 'races', need: 15 },
            { name: 'Endgame Tycoon II', desc: 'Earn SGD 200,000 more from your businesses.', points: [], reward: 8000, special: 'bizEarn', need: 200000 },
            { name: 'Bounty Legend', desc: 'Claim 10 more Most-Wanted bounties.', points: [], reward: 4500, special: 'bounties', need: 10 },
            { name: 'Rival Emperor', desc: 'Beat the rival car 5 more times (either direction).', points: [], reward: 4500, special: 'rivalWins', need: 5 },
            { name: 'Courier Mythic II', desc: 'Complete 30 more delivery contracts.', points: [], reward: 5000, special: 'deliveries', need: 30 },
            { name: 'Endgame Tycoon III', desc: 'Earn SGD 500,000 more from your businesses.', points: [], reward: 10000, special: 'bizEarn', need: 500000 },
            { name: 'Sprint Mythic II', desc: 'Finish 30 more point-to-point sprints.', points: [], reward: 6000, special: 'sprints', need: 30 },
            { name: 'Bounty Mythic', desc: 'Claim 10 more Most-Wanted bounties.', points: [], reward: 6500, special: 'bounties', need: 10 },
            { name: 'Courier Mythic II', desc: 'Complete 50 more delivery contracts.', points: [], reward: 8000, special: 'deliveries', need: 50 },
            { name: 'Tycoon V', desc: 'Earn SGD 2,000,000 more from your businesses.', points: [], reward: 15000, special: 'bizEarn', need: 2000000 },
            { name: 'Race Eternal', desc: 'Finish 25 more races (GP laps or sprints).', points: [], reward: 7000, special: 'races', need: 25 },
            { name: 'Bounty Eternal', desc: 'Claim 15 more Most-Wanted bounties.', points: [], reward: 7000, special: 'bounties', need: 15 },
            { name: 'Sprint Mythic', desc: 'Finish 20 more point-to-point sprints.', points: [], reward: 5500, special: 'sprints', need: 20 },
            { name: 'Tycoon IV', desc: 'Earn SGD 1,000,000 more from your businesses.', points: [], reward: 12000, special: 'bizEarn', need: 1000000 },
            { name: 'Courier Dynasty', desc: 'Complete 75 more delivery contracts.', points: [], reward: 10000, special: 'deliveries', need: 75 },
            { name: 'Tycoon VI', desc: 'Earn SGD 5,000,000 more from your businesses.', points: [], reward: 20000, special: 'bizEarn', need: 5000000 },
            { name: 'Sprint Eternal', desc: 'Finish 40 more point-to-point sprints.', points: [], reward: 8000, special: 'sprints', need: 40 },
            { name: 'Bounty Dynasty', desc: 'Claim 20 more Most-Wanted bounties.', points: [], reward: 8000, special: 'bounties', need: 20 },
            { name: 'Rival Mythic', desc: 'Beat the rival car 10 more times (either direction).', points: [], reward: 9000, special: 'rivalWins', need: 10 },
            { name: 'Courier Eternal II', desc: 'Complete 100 more delivery contracts.', points: [], reward: 12000, special: 'deliveries', need: 100 },
            { name: 'Race Eternal II', desc: 'Finish 25 more races (GP laps or sprints).', points: [], reward: 10000, special: 'races', need: 25 },
            { name: 'Tycoon VII', desc: 'Earn SGD 10,000,000 more from your businesses.', points: [], reward: 25000, special: 'bizEarn', need: 10000000 },
            { name: 'Courier Monarch', desc: 'Complete 150 more delivery contracts.', points: [], reward: 15000, special: 'deliveries', need: 150 },
            { name: 'Bounty Sovereign', desc: 'Claim 25 more Most-Wanted bounties.', points: [], reward: 9000, special: 'bounties', need: 25 },
            { name: 'Race Dynasty', desc: 'Finish 50 more races (GP laps or sprints).', points: [], reward: 12000, special: 'races', need: 50 },
            { name: 'Tycoon VIII', desc: 'Earn SGD 10,000,000 more from your businesses.', points: [], reward: 30000, special: 'bizEarn', need: 10000000 },
            { name: 'Bounty Eternal II', desc: 'Claim 25 more Most-Wanted bounties.', points: [], reward: 9000, special: 'bounties', need: 25 },
            { name: 'Courier Sovereign', desc: 'Complete 200 more delivery contracts.', points: [], reward: 18000, special: 'deliveries', need: 200 },
            { name: 'Sprint Sovereign', desc: 'Finish 50 more point-to-point sprints.', points: [], reward: 10000, special: 'sprints', need: 50 },
            { name: 'Tycoon IX', desc: 'Earn SGD 20,000,000 more from your businesses.', points: [], reward: 30000, special: 'bizEarn', need: 20000000 },
            { name: 'Rival Sovereign', desc: 'Beat the rival car 20 more times (either direction).', points: [], reward: 12000, special: 'rivalWins', need: 20 },
            { name: 'Courier Dynasty', desc: 'Complete 250 more delivery contracts.', points: [], reward: 20000, special: 'deliveries', need: 250 },
            { name: 'Bounty Monarch', desc: 'Claim 50 more Most-Wanted bounties.', points: [], reward: 15000, special: 'bounties', need: 50 },
            { name: 'Tycoon X', desc: 'Earn SGD 30,000,000 more from your businesses.', points: [], reward: 35000, special: 'bizEarn', need: 30000000 },
            { name: 'Race Eternal III', desc: 'Finish 75 more races (GP laps or sprints).', points: [], reward: 15000, special: 'races', need: 75 },
            { name: 'Sprint Dynasty', desc: 'Finish 75 more point-to-point sprints.', points: [], reward: 12000, special: 'sprints', need: 75 },
            { name: 'Tycoon XI', desc: 'Earn SGD 40,000,000 more from your businesses.', points: [], reward: 40000, special: 'bizEarn', need: 40000000 },
            { name: 'Courier Eternal III', desc: 'Complete 300 more delivery contracts.', points: [], reward: 22000, special: 'deliveries', need: 300 },
            { name: 'Bounty Eternal III', desc: 'Claim 75 more Most-Wanted bounties.', points: [], reward: 18000, special: 'bounties', need: 75 },
            { name: 'Rival Eternal II', desc: 'Beat the rival car 30 more times (either direction).', points: [], reward: 15000, special: 'rivalWins', need: 30 },
            { name: 'Tycoon XII', desc: 'Earn SGD 50,000,000 more from your businesses.', points: [], reward: 45000, special: 'bizEarn', need: 50000000 },
            { name: 'Courier Monarch II', desc: 'Complete 350 more delivery contracts.', points: [], reward: 25000, special: 'deliveries', need: 350 },
            { name: 'Sprint Eternal II', desc: 'Finish 100 more point-to-point sprints.', points: [], reward: 15000, special: 'sprints', need: 100 },
            { name: 'Bounty Monarch II', desc: 'Claim 100 more Most-Wanted bounties.', points: [], reward: 20000, special: 'bounties', need: 100 },
            { name: 'Tycoon XIII', desc: 'Earn SGD 60,000,000 more from your businesses.', points: [], reward: 50000, special: 'bizEarn', need: 60000000 },
            { name: 'Race Monarch II', desc: 'Finish 100 more races (GP laps or sprints).', points: [], reward: 18000, special: 'races', need: 100 },
            { name: 'Tycoon XIV', desc: 'Earn SGD 70,000,000 more from your businesses.', points: [], reward: 55000, special: 'bizEarn', need: 70000000 },
            { name: 'Race Eternal IV', desc: 'Finish 125 more races (GP laps or sprints).', points: [], reward: 20000, special: 'races', need: 125 },
            { name: 'Sprint Monarch II', desc: 'Finish 125 more point-to-point sprints.', points: [], reward: 18000, special: 'sprints', need: 125 },
            { name: 'Bounty Eternal IV', desc: 'Claim 125 more Most-Wanted bounties.', points: [], reward: 22000, special: 'bounties', need: 125 },
            { name: 'Tycoon XV', desc: 'Earn SGD 80,000,000 more from your businesses.', points: [], reward: 60000, special: 'bizEarn', need: 80000000 },
            { name: 'Courier Sovereign II', desc: 'Complete 400 more delivery contracts.', points: [], reward: 30000, special: 'deliveries', need: 400 },
            { name: 'Tycoon XVI', desc: 'Earn SGD 90,000,000 more from your businesses.', points: [], reward: 65000, special: 'bizEarn', need: 90000000 },
            { name: 'Race Dynasty II', desc: 'Finish 150 more races (GP laps or sprints).', points: [], reward: 22000, special: 'races', need: 150 },
            { name: 'Courier Eternal IV', desc: 'Complete 450 more delivery contracts.', points: [], reward: 32000, special: 'deliveries', need: 450 },
            { name: 'Sprint Dynasty II', desc: 'Finish 150 more point-to-point sprints.', points: [], reward: 20000, special: 'sprints', need: 150 },
            { name: 'Tycoon XVII', desc: 'Earn SGD 100,000,000 more from your businesses.', points: [], reward: 70000, special: 'bizEarn', need: 100000000 },
            { name: 'Bounty Dynasty II', desc: 'Claim 150 more Most-Wanted bounties.', points: [], reward: 24000, special: 'bounties', need: 150 },
            { name: 'Race Sovereign II', desc: 'Finish 175 more races (GP laps or sprints).', points: [], reward: 24000, special: 'races', need: 175 },
            { name: 'Courier Monarch III', desc: 'Complete 500 more delivery contracts.', points: [], reward: 35000, special: 'deliveries', need: 500 },
            { name: 'Tycoon XVIII', desc: 'Earn SGD 110,000,000 more from your businesses.', points: [], reward: 75000, special: 'bizEarn', need: 110000000 },
            { name: 'Sprint Eternal III', desc: 'Finish 175 more point-to-point sprints.', points: [], reward: 22000, special: 'sprints', need: 175 },
            { name: 'Race Eternal V', desc: 'Finish 200 more races (GP laps or sprints).', points: [], reward: 26000, special: 'races', need: 200 },
            { name: 'Bounty Sovereign II', desc: 'Claim 175 more Most-Wanted bounties.', points: [], reward: 26000, special: 'bounties', need: 175 },
            { name: 'Tycoon XIX', desc: 'Earn SGD 120,000,000 more from your businesses.', points: [], reward: 80000, special: 'bizEarn', need: 120000000 },
            { name: 'Courier Eternal V', desc: 'Complete 550 more delivery contracts.', points: [], reward: 38000, special: 'deliveries', need: 550 },
            { name: 'Sprint Sovereign II', desc: 'Finish 200 more point-to-point sprints.', points: [], reward: 24000, special: 'sprints', need: 200 },
            { name: 'Bounty Eternal V', desc: 'Claim 200 more Most-Wanted bounties.', points: [], reward: 28000, special: 'bounties', need: 200 },
            { name: 'Tycoon XX', desc: 'Earn SGD 130,000,000 more from your businesses.', points: [], reward: 85000, special: 'bizEarn', need: 130000000 },
            { name: 'Race Monarch III', desc: 'Finish 225 more races (GP laps or sprints).', points: [], reward: 28000, special: 'races', need: 225 },
            { name: 'Tycoon XXI', desc: 'Earn SGD 140,000,000 more from your businesses.', points: [], reward: 90000, special: 'bizEarn', need: 140000000 },
            { name: 'Courier Eternal VI', desc: 'Complete 600 more delivery contracts.', points: [], reward: 40000, special: 'deliveries', need: 600 },
            { name: 'Sprint Eternal IV', desc: 'Finish 225 more point-to-point sprints.', points: [], reward: 26000, special: 'sprints', need: 225 },
            { name: 'Bounty Sovereign III', desc: 'Claim 225 more Most-Wanted bounties.', points: [], reward: 30000, special: 'bounties', need: 225 },
            { name: 'Tycoon XXIII', desc: 'Earn SGD 160,000,000 more from your businesses.', points: [], reward: 100000, special: 'bizEarn', need: 160000000 },
            { name: 'Race Eternal VII', desc: 'Finish 275 more races (GP laps or sprints).', points: [], reward: 32000, special: 'races', need: 275 },
            { name: 'Courier Eternal VIII', desc: 'Complete 700 more delivery contracts.', points: [], reward: 45000, special: 'deliveries', need: 700 },
            { name: 'Bounty Eternal VI', desc: 'Claim 250 more Most-Wanted bounties.', points: [], reward: 32000, special: 'bounties', need: 250 },
            { name: 'Tycoon XXIV', desc: 'Earn SGD 170,000,000 more from your businesses.', points: [], reward: 105000, special: 'bizEarn', need: 170000000 },
            { name: 'Race Dynasty III', desc: 'Finish 300 more races (GP laps or sprints).', points: [], reward: 34000, special: 'races', need: 300 },
            { name: 'Courier Eternal IX', desc: 'Complete 750 more delivery contracts.', points: [], reward: 45000, special: 'deliveries', need: 750 },
            { name: 'Bounty Eternal VII', desc: 'Claim 275 more Most-Wanted bounties.', points: [], reward: 34000, special: 'bounties', need: 275 },
            { name: 'Tycoon XXV', desc: 'Earn SGD 180,000,000 more from your businesses.', points: [], reward: 110000, special: 'bizEarn', need: 180000000 },
            { name: 'Sprint Eternal V', desc: 'Finish 275 more point-to-point sprints.', points: [], reward: 30000, special: 'sprints', need: 275 },
            { name: 'Courier Eternal X', desc: 'Complete 800 more delivery contracts.', points: [], reward: 48000, special: 'deliveries', need: 800 },
            { name: 'Bounty Dynasty III', desc: 'Claim 300 more Most-Wanted bounties.', points: [], reward: 36000, special: 'bounties', need: 300 },
            { name: 'Tycoon XXVI', desc: 'Earn SGD 190,000,000 more from your businesses.', points: [], reward: 115000, special: 'bizEarn', need: 190000000 },
            { name: 'Race Sovereign IV', desc: 'Finish 325 more races (GP laps or sprints).', points: [], reward: 36000, special: 'races', need: 325 },
            { name: 'Courier Eternal XI', desc: 'Complete 850 more delivery contracts.', points: [], reward: 50000, special: 'deliveries', need: 850 },
            { name: 'Sprint Dynasty IV', desc: 'Finish 300 more point-to-point sprints.', points: [], reward: 32000, special: 'sprints', need: 300 },
            { name: 'Tycoon XXVII', desc: 'Earn SGD 200,000,000 more from your businesses.', points: [], reward: 120000, special: 'bizEarn', need: 200000000 },
            { name: 'Race Dynasty IV', desc: 'Finish 350 more races (GP laps or sprints).', points: [], reward: 38000, special: 'races', need: 350 },
            { name: 'Courier Eternal XII', desc: 'Complete 900 more delivery contracts.', points: [], reward: 52000, special: 'deliveries', need: 900 },
            { name: 'Bounty Eternal VIII', desc: 'Claim 300 more Most-Wanted bounties.', points: [], reward: 38000, special: 'bounties', need: 300 },
            { name: 'Tycoon XXVIII', desc: 'Earn SGD 210,000,000 more from your businesses.', points: [], reward: 125000, special: 'bizEarn', need: 210000000 },
            { name: 'Race Eternal VIII', desc: 'Finish 375 more races (GP laps or sprints).', points: [], reward: 40000, special: 'races', need: 375 },
            { name: 'Courier Eternal XIII', desc: 'Complete 950 more delivery contracts.', points: [], reward: 55000, special: 'deliveries', need: 950 },
            { name: 'Sprint Dynasty V', desc: 'Finish 325 more point-to-point sprints.', points: [], reward: 34000, special: 'sprints', need: 325 },
            { name: 'Tycoon XXXI', desc: 'Earn SGD 250,000,000 more from your businesses.', points: [], reward: 150000, special: 'bizEarn', need: 250000000 },
            { name: 'Race Dynasty VII', desc: 'Finish 450 more races (GP laps or sprints).', points: [], reward: 46000, special: 'races', need: 450 },
            { name: 'Courier Eternal XVI', desc: 'Complete 1050 more delivery contracts.', points: [], reward: 62000, special: 'deliveries', need: 1050 },
            { name: 'Bounty Dynasty IV', desc: 'Claim 350 more Most-Wanted bounties.', points: [], reward: 42000, special: 'bounties', need: 350 },
            { name: 'Tycoon XXX', desc: 'Earn SGD 240,000,000 more from your businesses.', points: [], reward: 140000, special: 'bizEarn', need: 240000000 },
            { name: 'Race Dynasty VI', desc: 'Finish 425 more races (GP laps or sprints).', points: [], reward: 44000, special: 'races', need: 425 },
            { name: 'Courier Eternal XV', desc: 'Complete 1000 more delivery contracts.', points: [], reward: 60000, special: 'deliveries', need: 1000 },
            { name: 'Bounty Eternal IX', desc: 'Claim 325 more Most-Wanted bounties.', points: [], reward: 40000, special: 'bounties', need: 325 },
            { name: 'Tycoon XXIX', desc: 'Earn SGD 220,000,000 more from your businesses.', points: [], reward: 130000, special: 'bizEarn', need: 220000000 },
            { name: 'Race Dynasty V', desc: 'Finish 400 more races (GP laps or sprints).', points: [], reward: 42000, special: 'races', need: 400 },
            { name: 'Courier Eternal XIV', desc: 'Complete 1000 more delivery contracts.', points: [], reward: 58000, special: 'deliveries', need: 1000 },
            { name: 'Sprint Eternal VI', desc: 'Finish 350 more point-to-point sprints.', points: [], reward: 36000, special: 'sprints', need: 350 },
            { name: 'Tycoon XXII', desc: 'Earn SGD 150,000,000 more from your businesses.', points: [], reward: 95000, special: 'bizEarn', need: 150000000 },
            { name: 'Race Eternal VI', desc: 'Finish 250 more races (GP laps or sprints).', points: [], reward: 30000, special: 'races', need: 250 },
            { name: 'Courier Eternal VII', desc: 'Complete 650 more delivery contracts.', points: [], reward: 42000, special: 'deliveries', need: 650 },
            { name: 'Sprint Monarch III', desc: 'Finish 250 more point-to-point sprints.', points: [], reward: 28000, special: 'sprints', need: 250 },
        ];

// v4.126: static defs hoisted (were rebuilt per call in hot loops)
const COLLECTIBLE_DEFS = [
            { id: 'merlion-park', name: 'Merlion Park', x: 120, z: 190 },
            { id: 'supertree', name: 'Supertree Grove', x: 190, z: -190 },
            { id: 'flyer', name: 'Singapore Flyer', x: 60, z: -220 },
            { id: 'void-deck', name: 'HDB Void Deck', x: -160, z: -160 },
            { id: 'hawker-hero', name: 'Hawker Stall Hero', x: -30, z: 20 },
            { id: 'sentosa-globe', name: 'Sentosa Globe', x: 0, z: 235 },
            { id: 'changi-falls', name: 'Changi Waterfall', x: 230, z: -60 },
            { id: 'night-safari', name: 'Night Safari Gate', x: -190, z: 60 },
            { id: 'tekka', name: 'Tekka Market', x: 90, z: -90 },
            { id: 'woodlands', name: 'Woodlands Checkpoint', x: -200, z: -200 },
        ];

// v4.199 GTA7 ped panic (Pedestrians.ts verbatim thresholds): proximity
// bolt within 5.5m, or sideways dodge when a fast threat (>8 m/s) bears
// down within 18m along a 3.6m-wide corridor. Pure/unit-tested.
export function pedFleeDir(px, pz, threat) {
    const out = { scared: false, fx: 0, fz: 0 };
    if (!threat) return out;
    const dx = px - threat.x, dz = pz - threat.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 5.5) {
        out.scared = true;
        out.fx = dist > 1e-3 ? dx / dist : 1;
        out.fz = dist > 1e-3 ? dz / dist : 0;
        return out;
    }
    const ts = Math.hypot(threat.vx || 0, threat.vz || 0);
    if (ts > 8 && dist < 18) {
        const tnx = threat.vx / ts, tnz = threat.vz / ts;
        const ahead = dx * tnx + dz * tnz;
        const lateral = dx * tnz - dz * tnx;
        if (ahead > 0 && Math.abs(lateral) < 3.6) {
            out.scared = true;
            const side = lateral >= 0 ? 1 : -1;
            out.fx = tnz * side;
            out.fz = -tnx * side;
        }
    }
    return out;
}

// v4.210 mod-code sharing (MTA resource-sharing lite): tuning build <-> code.
export function encodeModCode(data) {
    try { return 'SGMOD1.' + btoa(unescape(encodeURIComponent(JSON.stringify(data)))); } catch (e) { return ''; }
}
export function decodeModCode(str) {
    try {
        const s = String(str || '').trim();
        if (!s.startsWith('SGMOD1.')) return null;
        const obj = JSON.parse(decodeURIComponent(escape(atob(s.slice(7)))));
        const num = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
        return { engine: num(obj.engine, 5), grip: num(obj.grip, 5), armor: num(obj.armor, 3), nitro: num(obj.nitro, 3), paint: num(obj.paint, 3) };
    } catch (e) { return null; }
}
export function studioRewardFor(dist) {
    return Math.round((300 + Math.max(0, dist || 0) * 2) / 10) * 10;
}

// v4.204 GTA7 Debris piece step: gravity 20, bounce once (vy*-0.45 when
// fast), ground friction when settled, spin, life decay. Pure/unit-tested.
export function debrisStep(p, dt) {
    p.vy -= 20 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.1) {
        p.y = 0.1;
        if (Math.abs(p.vy) > 1.2) { p.vy *= -0.45; }
        else { p.vy = 0; p.vx *= 0.7; p.vz *= 0.7; }
    }
    p.rx += p.spinX * dt; p.rz += p.spinZ * dt;
    p.life -= dt;
    return p;
}

// v4.203 GTA7 shove tumble (Pedestrians.updateShoved): fall to PI/2 at
// 9 rad/s during the first stretch, clamber back over the last 0.5s.
export function tumbleFor(shoveT, prevTumble, dt) {
    if (shoveT > 0.5) return Math.min(Math.PI / 2, (prevTumble || 0) + dt * 9);
    return Math.max(0, shoveT / 0.5) * (Math.PI / 2);
}

import { EARBUDS_PRICE, nextStationIndex, radioGainFor, canPlayRadio } from './RadioDial.js';

export function postBenchStats(json, fetchImpl = (typeof fetch === 'function' ? fetch : null), port = 8766) {
    // v4.383: hand benchmark numbers to a dev listener on the Termux loopback
    // (tools/device-bench.mjs). Fire-and-forget: nothing leaves the device and
    // a missing listener is silently ignored.
    if (!json || !fetchImpl) return Promise.resolve(false);
    try {
        return fetchImpl(`http://127.0.0.1:${port}/bench`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json })
            .then((r) => !!r && (r.ok === undefined ? true : r.ok))
            .catch(() => false);
    } catch (e) { return Promise.resolve(false); }
}

/**
 * v4.393: NPC idle variety - arm pose (radians, x-axis) for an idle kind.
 * 'phone' holds the arm up to the ear, 'smoke' raises it to the mouth with a
 * slow puffing motion, anything else keeps the walking swing.
 */
export function pedIdleArmFor(kind, t, walkSwing = 0) {
    const tt = Number(t) || 0;
    if (kind === 'phone') return -2.3;
    if (kind === 'smoke') return -1.85 + Math.sin(tt * 1.4) * 0.12;
    return walkSwing;
}

export class GTAVISystems {
    constructor(game) {
        this.game = game;
        this.scene = game.scene;
        this.player = game.player;

        this.profile = new CriminalProfile(this);
        if (this.game) this.game.criminalProfile = this.profile;
        this.focus = 30;
        this.focusActive = false;
        this.lootBag = 0;

        this.bank = { checking: 0, savings: 0, limit: 15000, silver: false, goalMet: false };
        this.plugins = { copScanner: false, copScannerOn: false, keyCloner: false, mask: false };
        this.ownedGarages = new Set();
        this.registeredVehicles = new Map();
        this._vehCounter = 0;
        this._prevVehicle = null;
        this._robCooldownUntil = 0;
        this._cctvDestroyed = false;
        this._lastShop = null;
        this._hudTimer = 0;
        this._pollTimer = 0;
        this._keys = new Set();
        this.stats = { robberies: 0, vehiclesScanned: 0, carsRegistered: 0, fenceSales: 0, taxiFares: 0 };
        this._smokeSprites = [];
        this._smokeTimer = 0;
        // v4.384: perf auto-report to a dev listener on the Termux loopback
        // (tools/device-bench.mjs). Silent no-op when nothing is listening;
        // backs off exponentially after failures so a normal install pays
        // one refused fetch, then one attempt per 10 min at most.
        this._autoBenchAt = 20; // first attempt 20 s of sim time after boot
        this.instantReplay = new InstantReplaySystem({ seconds: 20, hz: 10 }); // v4.453+ OpenCity-inspired replay buffer
        this._replayTimer = 0;
        this.dailyChallenges = new DailyChallengesSystem(); // v4.453+ daily objectives
        this._dailyCashBaseline = null;
        this._autoBenchBackoff = 60;
        this._autoBenchOk = false;
        this._radioCtx = null;
        this._radioGain = null;
        this._radioOn = false;
        this._radioStationIdx = 0;
        this._radioStepIdx = 0;
        this._radioTimer = 0;
        // v4.252 GTA VI parity: on-foot radio needs owned earbuds (SGD 119).
        this._earbuds = false;
        try { this._earbuds = localStorage.getItem('sg-earbuds') === '1'; } catch (e) { /* no storage */ }
        // v4.254 data-only mod packs: ids only, resolved against built-ins.
        this._modPackIds = [];
        try { this._modPackIds = parseInstalled(localStorage.getItem('sg-modpacks')); } catch (e) { /* no storage */ }
        this._radioGainMode = null;
        this._petMesh = null;
        this._petKind = null;
        this._petLegs = [];
        this._petTail = null;
        this._petPhase = 0;
        this._petPos = new THREE.Vector3();
        this._stepAcc = 0;
        this._lastStepPos = null;
        this._missionsDone = 0;
        this._missionIdx = -1;
        this._missionStage = 0;
        this._missionDeadline = 0;
        this._collected = new Set();
        this._collectBonusDone = false;
        this._photos = new Set();
        this._photoBonusDone = false;
        this._race = { active: false, stage: 0, startedAt: 0 };
        this._raceBestMs = 0;
        this._raceBestRevMs = 0;
        this._delivery = { active: false, stage: 0, from: null, to: null, dist: 0, deadline: 0 };
        this._deliveriesDone = 0;
        this._bizOwned = new Set();
        this._bizTimer = 0;
        this._bizLastTick = Date.now();
        this._bizEarnings = 0;
        this._collTiersDone = new Set();
        this._bizLevels = {};
        this._bounty = { active: false, stage: 0, point: null, peak: 0, deadline: 0 };
        this._bountiesDone = 0;
        this._sprint = { active: false, stage: 0, from: null, to: null, dist: 0, parMs: 0, startedAt: 0, deadline: 0 };
        this._sprintsDone = 0;
        this._racesDone = 0;
        this._prestigeLevel = 0;
        this._showTiersDone = new Set();
        this._showTimer = 0;
        this._streakDay = '';
        this._streakCount = 0;
        this._rival = { active: false, stage: 1, mesh: null, finished: false, startedAt: 0 };

        this.garageList = [
            { id: 'tengah', name: 'Tengah Eco Garage', price: 300 },
            { id: 'geylang', name: 'Geylang Loft Garage', price: 600 },
            { id: 'marina', name: 'Marina One Podium', price: 1200 },
            { id: 'orchard', name: 'Orchard Central', price: 2000 },
        ];

        this._wrapWantedReporting();
        this.createDOM();
        this.createPedestrians();
        this.bindKeys();
    }

    _dist2D(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
    _pos() {
        const p = this.player;
        if (!p) return new THREE.Vector3();
        return (p.isInVehicle && p.currentVehicle) ? p.currentVehicle.position : p.position;
    }
    _stars() {
        try { return this.game.wantedSystem?.getStars?.() || 0; } catch { return 0; }
    }
    _addStars(n) {
        try {
            const w = this.game.wantedSystem;
            if (w) w.setWanted(Math.max(0, Math.min(w.maxStars || 6, this._stars() + n)));
        } catch (e) { /* ignore */ }
    }
    _notify(t, m) { try { this.game.showNotification?.(t, m); } catch { /* noop */ } }
    _save() { try { this.game.saveSystem?.save?.(); } catch { /* noop */ } }
    _payWallet(cost) {
        const p = this.player;
        if (!p || (p.money || 0) < cost) { this._notify('💸 NOT ENOUGH CASH', `Need SGD ${cost}.`); return false; }
        p.money -= cost;
        return true;
    }
    _gainFocusFrom(tierBefore, delta) {
        if (tierBefore >= 4) return;
        let gain = 0;
        if (delta > 0 && tierBefore <= 1) gain = delta * 1.5;
        if (delta < 0 && tierBefore >= 2) gain = (-delta) * 0.6;
        this.focus = Math.max(0, Math.min(100, this.focus + gain));
    }

    _wrapWantedReporting() {
        try {
            const w = this.game.wantedSystem;
            if (!w || typeof w.reportCrime !== 'function' || w._gtaVIWrapped) return;
            const orig = w.reportCrime.bind(w);
            const profile = this.profile;
            const effects = {
                kill_cop: -40, kill_ped: -35, hit_ped: -10, hit_cop_car: -15,
                steal_police: -25, shooting: -8, robbery: 6, jack: -3, shoot_car: -4,
            };
            w.reportCrime = (type, pos) => {
                if (effects[type] !== undefined) profile.add(effects[type]);
                return orig(type, pos);
            };
            w._gtaVIWrapped = true;
        } catch (e) { /* ignore */ }
    }

    /* ---------------- vehicle attributes / WAiNK ---------------- */

    _assignAttrs(v) {
        if (v._gtaAttrs) return v._gtaAttrs;
        const i = this._vehCounter++;
        const rawType = String(v.userData?.type || 'Vehicle').replace('Vehicle_', '');
        const low = rawType.toLowerCase();
        const isPolice = low.includes('police') || !!v.userData?.isPoliceCar;
        const locked = !isPolice && (i % 3 === 0);
        const tracker = isPolice ? 'none' : (i % 5 === 0 ? 'advanced' : (i % 2 === 0 ? 'standard' : 'none'));
        const values = { singaporeTaxi: 180, mpv: 250, compact: 220, singaporePolice: 0, singaporeAmbulance: 400, cityBus: 900, singaporeMotorcycle: 120 };
        v._gtaAttrs = {
            id: 'veh' + i, type: rawType, locked,
            alarm: locked && (i % 2 === 0),
            tracker, value: values[rawType] ?? 250, registered: false,
        };
        return v._gtaAttrs;
    }

    _collectVehicles() {
        // v4.119: 1s TTL cache — full-scene traverse per scan was the cost;
        // the vehicle object set changes rarely (refs stay valid, positions read live).
        const now = performance.now();
        if (this._vehicleCache && now - this._vehicleCache.at < 1000) {
            // v4.127: drop refs detached (scene.remove sets parent=null)
            // since the snapshot — explicit-null only, undefined passes.
            if (this._vehicleCache.list.some(o => o.parent === null)) {
                this._vehicleCache = { at: this._vehicleCache.at, list: this._vehicleCache.list.filter(o => o.parent !== null) };
            }
            return this._vehicleCache.list;
        }
        const list = [];
        try {
            this.scene.traverse((o) => {
                const t = o.userData?.type;
                if (typeof t === 'string' && t.includes('Vehicle') && o.position) list.push(o);
            });
        } catch (e) { /* ignore */ }
        this._vehicleCache = { at: now, list };
        return list;
    }

    _nearestVehicle(maxDist = 15) {
        const pos = this._pos();
        let best = null, bestD = Infinity;
        for (const v of this._collectVehicles()) {
            if (v === this.player?.currentVehicle) continue;
            const d = this._dist2D(pos, v.position);
            if (d < bestD) { bestD = d; best = v; }
        }
        return best && bestD <= maxDist ? { vehicle: best, distance: bestD } : null;
    }

    _onEnterVehicle(v) {
        const a = this._assignAttrs(v);
        if (a.registered || a.type.toLowerCase().includes('police')) return;
        if (a.locked && !this.plugins.keyCloner) {
            if (a.alarm) {
                try { this.game.audioManager?.playCarAlarm?.([v.position?.x || 0, v.position?.y || 0, v.position?.z || 0]); } catch (e) { /* ignore */ }
            }
            this._notify('🚗 WAiNK', a.alarm
                ? 'Alarm blaring! The owner has been alerted.'
                : 'Locked — you forced it. Noisy.');
            this.profile.add(a.alarm ? -6 : -3, 'forced entry');
            this._addStars(1);
        }
        if (a.tracker === 'advanced') {
            this._notify('📡 TRACKER', 'Advanced tracker pinged the owner — police dispatched!');
            this.profile.add(-5, 'tracked theft');
            this._addStars(1);
        } else if (a.tracker === 'standard') {
            this._notify('📡 TRACKER', 'Standard tracker logged. Register it at a tuning shop.');
        }
    }

    registerCurrentVehicle() {
        const v = this.player?.currentVehicle;
        if (!v) { this._notify('📋 REGISTER', 'Enter a vehicle first, then visit the tuning shop.'); return false; }
        const a = this._assignAttrs(v);
        if (a.registered) { this._notify('📋 REGISTER', 'Already registered in your name.'); return true; }
        if (a.tracker === 'advanced') { this._notify('📋 REGISTER', 'Advanced trackers cannot be registered — dump this car.'); return false; }
        const fee = a.tracker === 'standard' ? 200 : 100;
        if (!this._payWallet(fee)) return false;
        a.tracker = 'none';
        a.registered = true;
        a.locked = false;
        this.registeredVehicles.set(a.id, v);
        this.stats.carsRegistered++;
        this.profile.add(3, 'registered cleanly');
        this._notify('📋 REGISTERED', `${a.type} is now legally yours. (SGD ${fee})`);
        this._save();
        return true;
    }

    /* ---------------- pedestrians (living city) ---------------- */

    createPedestrians() {
        const N = 36;
        const centers = [[0, 50], [-50, -50], [-30, 20], [120, -40], [-100, -200], [200, 0]];
        const shirtColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7, 0xf8fafc, 0xec4899, 0x14b8a6];
        const bodyGeo = new THREE.CapsuleGeometry(0.3, 0.85, 4, 10);
        const headGeo = new THREE.SphereGeometry(0.23, 10, 8);
        this.pedBodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), N);
        this.pedBodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // v4.137: per-step ped matrices
        this.pedBodies.castShadow = true;
        this.pedBodies.receiveShadow = true;
        this.pedHeads = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, envMapIntensity: 0.7 }), N);
        this.pedHeads.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // v4.137
        this.pedHeads.receiveShadow = true;
        this.pedHeads.castShadow = true;
        const armGeo = new THREE.BoxGeometry(0.11, 0.55, 0.11);
        this.pedArms = new THREE.InstancedMesh(armGeo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), N * 2);
        this.pedArms.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // v4.137
        this.pedArms.castShadow = true;
        this.pedArms.receiveShadow = true;
        // v2.52: instanced caps for the capsule crowd (far peds read much
        // better with headwear variety; hidden under tevy GLB walkers).
        const hatGeo = new THREE.CylinderGeometry(0.17, 0.21, 0.15, 10);
        this.pedHats = new THREE.InstancedMesh(hatGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), N);
        this.pedHats.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // v4.137
        this.pedHats.castShadow = true;
        this.pedHats.receiveShadow = true;
        this.peds = [];
        this.pedStates = [];
        const col = new THREE.Color();
        for (let i = 0; i < N; i++) {
            const c = centers[i % centers.length];
            const half = 14 + (i % 3) * 6;
            const route = [
                { x: c[0] - half, z: c[1] - half }, { x: c[0] + half, z: c[1] - half },
                { x: c[0] + half, z: c[1] + half }, { x: c[0] - half, z: c[1] + half },
            ];
            const isCop = i % 9 === 0;
            const start = route[i % 4];
            const ped = {
                route, idx: i % 4,
                speed: 1.8 + ((i * 37) % 10) / 6,
                scaleVal: 0.92 + ((i * 29) % 10) / 40,
                phonePose: i % 5 === 2,
                idleKind: i % 5 === 2 ? 'phone' : (i % 7 === 3 ? 'smoke' : 'walk'),
                hasHat: i % 3 !== 0,
                phase: (i * 1.37) % (Math.PI * 2),
                state: { pos: { x: start.x, z: start.z }, dead: false, isCop },
            };
            this.peds.push(ped);
            this.pedStates.push(ped.state);
            col.setHex(isCop ? 0x1d4ed8 : shirtColors[i % shirtColors.length]);
            ped.colorHex = col.getHex(); // v4.204 debris gib palette
            this.pedBodies.setColorAt(i, col);
            // Per-instance skin tones (material color is white, instance
            // color carries the tone — varied crowd at close range).
            // NOTE: separate Color — `col` still holds the shirt color for
            // the arm instance colors below.
            const skinTones = [0xe8c39e, 0xd9a066, 0xb07a4a, 0x8a5a34, 0xf0d5b8];
            this.pedHeads.setColorAt(i, new THREE.Color(skinTones[i % skinTones.length]));
            this.pedArms.setColorAt(i * 2, col);
            this.pedArms.setColorAt(i * 2 + 1, col);
            const hatColors = [0xdc2626, 0x2563eb, 0xf8fafc, 0x111827, 0xd6a05a, 0x16a34a];
            this.pedHats.setColorAt(i, new THREE.Color(isCop ? 0x1d4ed8 : hatColors[i % hatColors.length]));
        }
        if (this.pedBodies.instanceColor) this.pedBodies.instanceColor.needsUpdate = true;
        if (this.pedHeads.instanceColor) this.pedHeads.instanceColor.needsUpdate = true;
        if (this.pedArms.instanceColor) this.pedArms.instanceColor.needsUpdate = true;
        if (this.pedHats.instanceColor) this.pedHats.instanceColor.needsUpdate = true;
        this.scene.add(this.pedBodies);
        this.scene.add(this.pedHeads);
        this.scene.add(this.pedArms);
        this.scene.add(this.pedHats);
        this._pedDummy = new THREE.Object3D();
        this._pedDummy.rotation.order = 'YXZ';
        // Expose to EnhancedWantedSystem.isWitnessed (reads game.world.peds)
        if (this.game.world) this.game.world.peds = this.pedStates;
    }

    /* ---------------- vehicle damage smoke ---------------- */

    _smokeTexture() {
        if (this._smokeTex) return this._smokeTex;
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
        g.addColorStop(0, 'rgba(255,255,255,0.85)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        this._smokeTex = new THREE.CanvasTexture(c);
        return this._smokeTex;
    }

    // v4.204 GTA7 Debris (lite): pooled instanced cubes flung on gibs —
    // gravity/bounce/spin/fade via debrisStep; 120 cap, 12 per burst.
    _ensureDebris() {
        if (this._debris) return this._debris;
        try {
            const geo = new THREE.BoxGeometry(1, 1, 1);
            const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
            const mesh = new THREE.InstancedMesh(geo, mat, 120);
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.frustumCulled = false;
            this.scene.add(mesh);
            this._debris = { mesh, pieces: [], dummy: new THREE.Object3D() };
            this._debrisColor = new THREE.Color();
        } catch (e) { this._debris = null; }
        return this._debris;
    }

    _debrisBurst(x, z, colorHex, vx, vz) {
        const d = this._ensureDebris();
        if (!d) return;
        for (let k = 0; k < 12 && d.pieces.length < 120; k++) {
            const r = Math.random;
            const colPick = r() < 0.25 ? 0xd8b48a : r() < 0.4 ? 0x2a2a2a : colorHex; // GTA7 skin/dark/shirt palette
            d.pieces.push({
                x, y: 0.6, z,
                vx: vx * 0.3 + (r() - 0.5) * 5, vy: 3 + r() * 5, vz: vz * 0.3 + (r() - 0.5) * 5,
                rx: 0, rz: 0, spinX: (r() - 0.5) * 12, spinZ: (r() - 0.5) * 12,
                life: 2.6, size: 0.14 + r() * 0.2, color: colPick,
            });
        }
    }

    _updateDebris(dt) {
        const d = this._debris;
        if (!d) return;
        const dummy = d.dummy;
        let n = 0;
        for (let i = d.pieces.length - 1; i >= 0; i--) {
            const p = d.pieces[i];
            debrisStep(p, dt);
            if (p.life <= 0) { d.pieces.splice(i, 1); continue; }
            const s = p.size * Math.min(1, p.life / 0.5);
            dummy.position.set(p.x, p.y, p.z);
            dummy.rotation.set(p.rx, 0, p.rz);
            dummy.scale.setScalar(Math.max(0.001, s));
            dummy.updateMatrix();
            d.mesh.setMatrixAt(n, dummy.matrix);
            this._debrisColor.setHex(p.color);
            d.mesh.setColorAt(n, this._debrisColor);
            n++;
        }
        d.mesh.count = n;
        d.mesh.instanceMatrix.needsUpdate = true;
        if (d.mesh.instanceColor) d.mesh.instanceColor.needsUpdate = true;
    }

    // v4.207 GTA7 punch(): gib nearest walking ped within 2.6m roughly in
    // front (dot>0) — same pixel burst as a car hit, raises heat as a kill.
    punchGib(x, z, dirX, dirZ) {
        if (!this.peds?.length) return false;
        let best = -1, bestD2 = 2.6 * 2.6;
        this.peds.forEach((ped, i) => {
            if (ped.state.dead) return;
            const dx = ped.state.pos.x - x, dz = ped.state.pos.z - z;
            const d2 = dx * dx + dz * dz;
            if (d2 > bestD2) return;
            const d = Math.sqrt(d2) || 1e-3;
            if ((dx / d) * dirX + (dz / d) * dirZ < 0) return; // must be in front
            bestD2 = d2; best = i;
        });
        if (best < 0) return false;
        const ped = this.peds[best];
        ped.state.dead = true; ped._respawnT = 3.5; ped._shoveT = 0;
        try { this.game.goreSystem?.createBloodSplatter?.(new THREE.Vector3(ped.state.pos.x, 1, ped.state.pos.z), 9, 2); } catch (e) { /* ignore */ }
        this._debrisBurst(ped.state.pos.x, ped.state.pos.z, ped.colorHex || 0xcccccc, dirX * 9, dirZ * 9);
        try { this.game.wantedSystem?.commitCrime?.('kill_ped', 1); } catch (e) { /* ignore */ }
        return true;
    }

    // v4.211 pooled tracer projectiles (GTA7 weapons-combat doc pattern):
    // visible shot streaks camera->endpoint, 0.09s life, 24-deep pool.
    spawnTracer(from, to) {
        if (!this._tracers) {
            try {
                this._tracers = [];
                const geo = new THREE.BoxGeometry(0.06, 0.06, 1);
                for (let i = 0; i < 24; i++) {
                    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
                    m.visible = false;
                    this.scene.add(m);
                    this._tracers.push({ mesh: m, life: 0 });
                }
            } catch (e) { this._tracers = []; }
        }
        const t = this._tracers.find(tr => tr.life <= 0);
        if (!t || !from || !to) return;
        const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
        const len = Math.hypot(dx, dy, dz);
        if (!(len > 0.5)) return;
        t.mesh.position.set(from.x + dx / 2, from.y + dy / 2, from.z + dz / 2);
        t.mesh.lookAt(to.x, to.y, to.z);
        t.mesh.scale.set(1, 1, len);
        t.mesh.material.opacity = 0.9;
        t.mesh.visible = true;
        t.life = 0.09;
    }

    _updateTracers(dt) {
        if (!this._tracers) return;
        for (const t of this._tracers) {
            if (t.life <= 0) continue;
            t.life -= dt;
            t.mesh.material.opacity = Math.max(0, t.life / 0.09) * 0.9;
            if (t.life <= 0) t.mesh.visible = false;
        }
    }

    _updateSmoke(dt) {
        const veh = this.player?.isInVehicle ? this.player.currentVehicle : null;
        const cond = veh?.userData?.drive?.condition;
        if (!veh || cond === undefined || cond > 45) {
            for (const s of this._smokeSprites || []) { s.material.opacity = 0; s.userData.age = 99; }
            return;
        }
        if (!this._smokeSprites.length) {
            const tex = this._smokeTexture();
            for (let i = 0; i < 10; i++) {
                const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, color: cond < 20 ? 0x555555 : 0x999999 });
                const sp = new THREE.Sprite(mat);
                sp.scale.set(0.6, 0.6, 1);
                sp.userData.age = 99;
                this.scene.add(sp);
                this._smokeSprites.push(sp);
            }
        }
        this._smokeTimer -= dt;
        if (this._smokeTimer <= 0) {
            this._smokeTimer = cond < 20 ? 0.07 : 0.16;
            const sp = this._smokeSprites.find(s => s.userData.age > 0.9);
            if (sp) {
                const yaw = veh.rotation.y;
                sp.position.set(
                    veh.position.x + Math.cos(yaw) * 2.0 + (Math.random() - 0.5) * 0.5,
                    veh.position.y + 1.0,
                    veh.position.z - Math.sin(yaw) * 2.0 + (Math.random() - 0.5) * 0.5
                );
                sp.scale.set(0.55, 0.55, 1);
                sp.userData.age = 0;
                sp.userData.life = cond < 20 ? 1.3 : 0.9;
                sp.material.color.setHex(cond < 20 ? 0x444444 : 0x888888);
            }
        }
        for (const sp of this._smokeSprites) {
            if (sp.userData.age > (sp.userData.life || 0.9)) { sp.material.opacity = 0; continue; }
            sp.userData.age += dt;
            const f = Math.min(1, sp.userData.age / (sp.userData.life || 0.9));
            sp.position.y += dt * 1.7;
            const sc = 0.55 + f * 1.5;
            sp.scale.set(sc, sc, 1);
            sp.material.opacity = 0.5 * (1 - f);
        }
    }

    /* ---------------- generative radio (0 shipped audio bytes) ---------------- */

    _radioStations() {
        return [
            { name: 'SG98 FM — Pop Hits', root: 261.63, tempo: 0.34, wave: 'square', scale: [0, 2, 4, 7, 9], melody: [12, 16, 19, 24, 21, 19, 16, 12] },
            { name: 'Ria Beats — Dangdut', root: 220.0, tempo: 0.27, wave: 'sawtooth', scale: [0, 2, 3, 5, 7, 8, 10], melody: [0, 3, 5, 7, 10, 7, 5, 3] },
            { name: 'Night Drive — Synthwave', root: 196.0, tempo: 0.4, wave: 'triangle', scale: [0, 3, 5, 7, 10], melody: [24, 22, 19, 17, 19, 22, 24, 27] },
        ].concat(radioStationsFrom(this._installedPacks())); // v4.254 mod-packed stations
    }

    _installedPacks() {
        return resolvePacks(this._modPackIds, BUILTIN_PACKS);
    }

    _saveModPacks(ids) {
        this._modPackIds = ids.slice(0, MAX_PACKS);
        try { localStorage.setItem('sg-modpacks', JSON.stringify(this._modPackIds)); } catch (e) { /* ignore */ }
    }

    _ensureRadioAudio() {
        if (this._radioCtx) return true;
        try {
            // v4.138: shared singleton context (was own context, never
            // resumed — radio beeps scheduled on a suspended clock).
            const ctx = getSharedAudioContext();
            if (!ctx) return false;
            this._radioCtx = ctx;
            this._radioGain = ctx.createGain();
            this._radioGain.gain.value = 0.12;
            this._radioGain.connect(ctx.destination);
            return true;
        } catch (e) { return false; }
    }

    _radioNote(freq, type, at, dur, vol) {
        const ctx = this._radioCtx;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        g.gain.setValueAtTime(vol, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + dur);
        osc.connect(g); g.connect(this._radioGain);
        osc.start(at); osc.stop(at + dur + 0.05);
    }

    _radioStep() {
        if (!this._radioCtx || !this._radioOn) return;
        const stations = this._radioStations();
        this._radioStationIdx = ((this._radioStationIdx % stations.length) + stations.length) % stations.length; // v4.254: packs change the count
        const st = stations[this._radioStationIdx];
        const ctx = this._radioCtx;
        const now = ctx.currentTime + 0.03;
        const step = this._radioStepIdx++;
        const semi = st.scale[step % st.scale.length];
        const bassFreq = st.root * Math.pow(2, semi / 12) / 2;
        this._radioNote(bassFreq, 'triangle', now, st.tempo * 0.9, 0.6);
        const melSemi = st.melody[step % st.melody.length];
        const leadFreq = st.root * Math.pow(2, melSemi / 12);
        this._radioNote(leadFreq, st.wave, now + st.tempo * 0.5, st.tempo * 0.45, 0.16);
        if (step % 2 === 1) this._radioNote(6000, 'square', now + st.tempo * 0.75, 0.04, 0.05);
    }

    _updateRadio(dt) {
        this._applyRadioContext();
        if (!this._radioOn || !this._radioCtx) return;
        this._radioTimer -= dt;
        while (this._radioTimer <= 0) {
            this._radioStep();
            const count = this._radioStations().length;
            this._radioTimer += this._radioStations()[((this._radioStationIdx % count) + count) % count].tempo;
        }
    }

    // City ambience: looped filtered brown noise (traffic hum) via WebAudio.
    _ensureAmbience() {
        if (!this._ensureRadioAudio()) return false;
        if (this._ambGain) return true;
        try {
            const ctx = this._radioCtx;
            const len = ctx.sampleRate * 2;
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const d = buf.getChannelData(0);
            let last = 0;
            for (let i = 0; i < len; i++) {
                const w = Math.random() * 2 - 1;
                last = (last + 0.02 * w) / 1.02;
                d[i] = last * 3.2;
            }
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.loop = true;
            const f = ctx.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = 420;
            this._ambGain = ctx.createGain();
            this._ambGain.gain.value = 0;
            src.connect(f); f.connect(this._ambGain); this._ambGain.connect(ctx.destination);
            src.start();
            return true;
        } catch (e) { return false; }
    }

    _renderWeather(msg = '') {
        const raining = !!this.game.graphicsUpgrade?._isRaining;
        const body = `
            <button data-wx="rain">🌧 Force rain — wet roads, spray, thunder</button>
            <button data-wx="clear">☀️ Clear skies</button>
            <button data-time="7.5">🌅 Morning 07:30</button>
            <button data-time="12">☀️ Noon 12:00</button>
            <button data-time="17.5">🌇 Golden hour 17:30</button>
            <button data-time="19.5">🌆 Dusk 19:30</button>
            <button data-time="22">🌙 Night 22:00</button>
            <div style="color:#fde68a;margin-top:6px">${msg || (raining ? 'Raining now — auto-cycle resumes after this shower.' : 'Clear now — auto-cycle will bring rain later.')}</div>`;
        const bind = this._panel('🌦 Weather & Time', body);
        bind('[data-wx]', (el) => {
            const want = el.dataset.wx === 'rain';
            try { this.game.graphicsUpgrade?.setWeather?.(want, true); } catch (e) { /* ignore */ } // v4.189 manual override
            this._renderWeather(want ? 'Rain forced — check the wet roads + thunder audio.' : 'Skies cleared.');
        });
        bind('[data-time]', (el) => {
            const h = parseFloat(el.dataset.time);
            try { this.game.graphicsUpgrade?.setTimeOfDay?.(h); } catch (e) { /* ignore */ }
            this._renderWeather(`Time of day set to ${el.dataset.time}:00 — sun, sky and lamps follow.`);
        });
    }

    _renderRadio(msg = '') {
        const stations = this._radioStations();
        const n = stations.length;
        const idx = ((this._radioStationIdx % n) + n) % n;
        const inVehicle = !!this.game.player?.isInVehicle;
        const canPlay = canPlayRadio(inVehicle, this._earbuds);
        const context = inVehicle ? 'Car speakers' : (this._earbuds ? 'Earbuds' : 'On foot — earbuds needed');
        const dial = `<div data-dial-strip style="display:flex;align-items:center;gap:8px;padding:6px 0;touch-action:pan-y">
            <span data-dial="-1" role="button" aria-label="Previous station" style="width:42px;height:42px;display:flex;align-items:center;justify-content:center;border:1px solid #38bdf8;border-radius:8px;background:#0c2a44;color:#fff;font-size:18px">◀</span>
            <div style="flex:1;text-align:center;color:#7dd3fc">${stations[idx].name}<br><span style="color:#94a3b8;font-size:11px">${context}</span></div>
            <span data-dial="1" role="button" aria-label="Next station" style="width:42px;height:42px;display:flex;align-items:center;justify-content:center;border:1px solid #38bdf8;border-radius:8px;background:#0c2a44;color:#fff;font-size:18px">▶</span>
        </div>`;
        const action = canPlay
            ? `<button data-toggle="1">${this._radioOn ? '⏹ Stop radio' : '▶ Play radio'}</button>`
            : `<button data-buy-earbuds="1">🎧 Buy earbuds — SGD ${EARBUDS_PRICE} (listen on foot)</button>`;
        const rows = stations.map((s, i) =>
            `<button data-station="${i}">${this._radioOn && idx === i ? '▶' : '📻'} ${s.name}</button>`).join('');
        const body = `${dial}${action}
            <button data-amb="1">${this._ambOn ? '🌃 Ambience ON — click to mute city hum' : '🌃 City ambience — traffic hum'}</button>
            ${rows}
            <div style="color:#fde68a;margin-top:6px">${msg || 'Scroll ◀ ▶ or swipe to tune. Car speakers always on; earbuds needed on foot.'}</div>`;
        const bind = this._panel('📻 Radio SG', body);
        bind('[data-station]', (el) => {
            this._radioStationIdx = Number(el.dataset.station);
            if (this._radioOn) {
                try { this.game.audioManager?.playStationId?.(stations[this._radioStationIdx].name); } catch (e) { /* ignore */ }
                this._renderRadio(`Now playing: ${stations[this._radioStationIdx].name}`);
            }
            else this._renderRadio(`Selected: ${stations[this._radioStationIdx].name} — press Play.`);
        });
        bind('[data-dial]', (el) => this._cycleRadioStation(Number(el.dataset.dial) < 0 ? -1 : 1));
        const strip = this.phonePanel.querySelector('[data-dial-strip]');
        if (strip) {
            // v4.252 pointer scroll (Pointer Events + pointerId; no touch/mouse handlers).
            let startX = 0, startId = null;
            strip.addEventListener('pointerdown', (e) => {
                startId = e.pointerId; startX = e.clientX;
                try { strip.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
            });
            strip.addEventListener('pointerup', (e) => {
                if (e.pointerId !== startId) return;
                startId = null;
                const dx = e.clientX - startX;
                if (Math.abs(dx) > 28) this._cycleRadioStation(dx < 0 ? 1 : -1);
            });
            strip.addEventListener('pointercancel', () => { startId = null; });
        }
        bind('[data-buy-earbuds]', () => {
            if (!this._payWallet(EARBUDS_PRICE)) return this._renderRadio(`Need SGD ${EARBUDS_PRICE} in wallet for earbuds.`);
            this._earbuds = true;
            try { localStorage.setItem('sg-earbuds', '1'); } catch (e) { /* ignore */ }
            this._notify('🎧 EARBUDS BOUGHT', 'On-foot radio unlocked — city noise muted.');
            this._renderRadio('Earbuds equipped — press Play.');
        });
        bind('[data-toggle]', () => {
            if (this._radioOn) {
                this._radioOn = false;
                this._radioGainMode = null;
                // v4.351: ramp gain to 0 instead of suspending the SHARED ctx
                // (suspend silenced phone/UI tones too - AUDIO audit)
                try { this._radioGain?.gain.setTargetAtTime(0, this._radioCtx.currentTime, 0.05); } catch (e) { /* ignore */ }
                this._renderRadio('Radio stopped.');
            } else if (!canPlayRadio(!!this.game.player?.isInVehicle, this._earbuds)) {
                this._renderRadio(`On foot needs earbuds — SGD ${EARBUDS_PRICE}.`);
            } else if (this._ensureRadioAudio()) {
                this._radioOn = true;
                this._radioGainMode = null; // re-apply car/earbuds gain
                try { this.game.audioManager?.playStationId?.(stations[idx].name); } catch (e) { /* ignore */ }
                this._radioStepIdx = 0;
                this._radioTimer = 0;
                try { this._radioCtx.resume?.(); } catch (e) { /* ignore */ }
                this._renderRadio(`Now playing: ${stations[idx].name}`);
            } else {
                this._renderRadio('Web Audio unavailable on this device.');
            }
        });
        bind('[data-amb]', () => {
            if (!this._ensureAmbience()) return this._renderRadio('Web Audio unavailable on this device.');
            this._ambOn = !this._ambOn;
            try {
                this._radioCtx.resume?.();
                this._ambGain.gain.setTargetAtTime(this._ambOn ? 0.05 : 0, this._radioCtx.currentTime, 0.4);
            } catch (e) { /* ignore */ }
            this._renderRadio(this._ambOn ? 'City ambience ON — traffic hum.' : 'City ambience muted.');
        });
    }

    _cycleRadioStation(dir) {
        const stations = this._radioStations();
        this._radioStationIdx = nextStationIndex(this._radioStationIdx, stations.length, dir);
        const name = stations[this._radioStationIdx].name;
        if (this._radioOn) {
            try { this.game.audioManager?.playStationId?.(name); } catch (e) { /* ignore */ }
        }
        this._renderRadio(`${this._radioOn ? 'Tuned' : 'Selected'}: ${name}`);
    }

    _applyRadioContext() {
        const inVehicle = !!this.game.player?.isInVehicle;
        if (this._radioOn && !inVehicle && !this._earbuds) {
            // GTA VI parity: car speakers do not follow you out of the car.
            this._radioOn = false;
            this._radioGainMode = null;
            try { this._radioGain?.gain.setTargetAtTime(0, this._radioCtx.currentTime, 0.05); } catch (e) { /* ignore */ } // v4.351: gain ramp, not shared-ctx suspend
            this._notify('📻 RADIO OFF', `Car speakers left behind — buy earbuds (SGD ${EARBUDS_PRICE}) to listen on foot.`);
            return;
        }
        if (!this._radioOn || !this._radioGain) return;
        const mode = inVehicle ? 'car' : 'earbuds';
        if (mode === this._radioGainMode) return;
        this._radioGainMode = mode;
        const g = radioGainFor(inVehicle, this._earbuds);
        try { this._radioGain.gain.setTargetAtTime(g, this._radioCtx.currentTime, 0.2); } catch (e) { this._radioGain.gain.value = g; }
    }

    /* ---------------- data-only mod packs (v4.254) ---------------- */

    _renderMods(msg = '') {
        const installed = this._installedPacks();
        const has = (id) => installed.some(p => p.id === id);
        const rows = BUILTIN_PACKS.map(p => {
            const on = has(p.id);
            const detail = p.kind === 'radio'
                ? `📻 Extra station: ${p.station.name}`
                : `🎬 Studio job: ${p.mission.name} → ${p.mission.to} (SGD ${p.mission.reward})`;
            return `<div class="sg-mod-row">
                <b>${p.name}</b> <span style="color:#9fb2c8">v${p.version} · ${p.kind}</span><br>
                <span style="color:#a9bed4;font-size:12px">${detail}</span><br>
                <button data-mod="${p.id}" data-act="${on ? 'remove' : 'install'}">${on ? '🗑 Remove' : '⬇️ Install'}</button>
            </div>`;
        }).join('');
        const body = `${rows}
            <div style="color:#94a3b8;font-size:12px;margin-top:6px">Data-only packs: validated manifest, no code execution or eval, max ${MAX_PACKS} installed. ${installed.length}/${MAX_PACKS} installed.</div>
            <div style="color:#fde68a;margin-top:6px">${msg || 'Radio packs add a station; mission packs add a Mission Studio job.'}</div>`;
        const bind = this._panel('🧩 Mod Packs', body);
        bind('[data-mod]', (el) => {
            const pack = BUILTIN_PACKS.find(p => p.id === el.dataset.mod);
            if (!pack) return;
            if (el.dataset.act === 'remove') {
                this._saveModPacks(removePack(installed, pack.id).map(p => p.id));
                if (pack.kind === 'mission') {
                    const kept = this._studioList().filter(j => !(j.name === pack.mission.name && j.to === pack.mission.to));
                    this._studioSave(kept);
                }
                this._notify('🧩 MOD REMOVED', `${pack.name} removed.`);
                this._renderMods(`${pack.name} removed.`);
                return;
            }
            const res = installPack(installed, pack);
            if (!res.ok) return this._renderMods(`Install failed: ${res.errors.join('; ')}`);
            this._saveModPacks(res.installed.map(p => p.id));
            if (pack.kind === 'mission') {
                const jobs = this._studioList();
                if (!jobs.some(j => j.name === pack.mission.name && j.to === pack.mission.to)) {
                    jobs.push({ ...pack.mission, done: false });
                    this._studioSave(jobs);
                }
            }
            this._notify('🧩 MOD INSTALLED', `${pack.name} ${pack.kind === 'radio' ? 'added to the radio dial' : 'added to Mission Studio'}.`);
            this._renderMods(`${pack.name} installed.`);
        });
    }

    /* ---------------- verified SG 2026 data dashboard (v4.256) ---------------- */

    _renderSGData() {
        const cs = SingaporeCurrentState;
        const d = cs.demographics, t = cs.transport, h = cs.housing, e = cs.economy, tr = cs.tourism;
        const hc = cs.healthcare, av = cs.aviation;
        const fmt = (n) => Number(n).toLocaleString('en-SG');
        const rows = [
            ['👥 Population (Jun 2026)', `${fmt(d.population)} total · ${fmt(d.citizens)} citizens · ${fmt(d.permanent_residents)} PRs · median age ${d.citizen_median_age}`],
            ['🚇 Transport (2025/2026)', `${t.mrt_stations} MRT stations (${t.mrt_stations_post_tel5} after 26 Dec) · ${t.rail_network_km} km rail · ${fmt(t.public_transport_daily_rides)} rides/day · taxi ${fmt(t.taxi_fleet)} · TEL5/DTL3e opens 26 Dec 12:00 (+${t.tel5_dtl3e_km} km, 3 stations) · TEL ${t.tel_stations_after} stations/${t.tel_length_km_after} km after · journeys: ${t.tel5_journeys[0].from}→${t.tel5_journeys[0].to} ${t.tel5_journeys[0].before_min}→${t.tel5_journeys[0].after_min} min, ${t.tel5_journeys[1].from}→${t.tel5_journeys[1].to} save up to ${t.tel5_journeys[1].saved_up_to_min} min (LTA) · ERP2 from ${t.erp2_2027.from}: OBU mandatory (${t.erp2_2027.obu_fitted.split(' ')[0]} fitted), gantries phased out, blue oval markings · 2027 rail: ${t.rail_2027_outlook.new_mrt_line_2027}; RTS Link expected Feb 2027 · MRT reliability Oct-26: ${fmt(t.rail_reliability_oct2026.overall_mkbf_train_km)} train-km between >5-min delays (LTA) · 2025 monthly MRT peaked ${t.monthly_ridership_2025.mrt_peak_month} at ${fmt(t.monthly_ridership_2025.mrt_peak_daily)} rides/day · Oct-26 P2P: ${t.p2p_oct2026.ride_hail_daily_trips_k}k ride-hail vs ${t.p2p_oct2026.street_hail_daily_trips_k}k street-hail trips/day, taxi fleet ${fmt(t.p2p_oct2026.taxi_fleet_total)} · Sep-26 QoS demerit fails: ${t.taxi_qos_sep2026.demerit_point_fails.join(', ')} · vehicle population Sep-26: ${fmt(t.vehicle_population_sep2026.total)} · MKBF 2025 avg ${fmt(t.rail_reliability_history.overall_annual_mkbf[2025])} train-km · BYD EV registrations Nov-26: ${fmt(t.car_registrations_2026.byd_ev_monthly_jul_nov[4])} (total ${fmt(t.car_registrations_2026.byd_total_nov2026)}) · ERP Dec: school-holiday cuts at ${t.erp_dec2026.school_holiday_reductions.locations} locs (incl. AYE Jurong Town Hall set), +$1 from 4 Jan 2027 · FRE 2026 fares from 26 Dec: +${t.fare_review_2026.granted_pct.toFixed(1)}% (adult card +12-13 cents, passes unchanged)`],
            ['🚗 COE (9 Dec 2026)', `A $${fmt(t.coe_category_a)} · B $${fmt(t.coe_category_b)} · C $${fmt(t.coe_category_c)} · D $${fmt(t.coe_category_d)} · E $${fmt(t.coe_category_e)} · Dec 1st exercise: ${fmt(t.coe_exercise_dec2026_1.total_bids)} bids for ${fmt(t.coe_exercise_dec2026_1.total_quota)} quota (A ${fmt(t.coe_exercise_dec2026_1.cat_a_bids)}/${fmt(t.coe_exercise_dec2026_1.cat_a_quota)}) · Nov26-Jan27 quota ${fmt(t.coe_quota_nov26_jan27.total)} · Jan-Nov26 new registrations ${fmt(t.new_registrations_2026.jan_nov_total)}`],
            ['⛽ Petrol (12 Dec 2026)', `95 RON SGD ${t.petrol_95_per_litre.toFixed(2)}/L (majors; range 3.50-3.60) · power Q4-26 ${t.utility_tariffs_q4_2026.electricity_ex_gst_cents_per_kwh}c/kWh ex-GST (SP), gas ${t.utility_tariffs_q4_2026.gas_ex_gst_cents_per_kwh}c · carbon $${t.carbon_tax_sgd_per_tonne}/t, water $${t.water_price_sgd_per_m3.first_40}/m3`],
            ['🏠 HDB resale (Q3 2026)', `RPI ${h.hdb_resale_price_index} · ${h.hdb_rpi_qoq}% q/q (3rd straight fall; peak ${h.hdb_rpi_peak}) · ${fmt(h.hdb_resale_transactions_q3_2026)} resales, +19.5% q/q · Nov flash: ${fmt(h.hdb_resale_nov_2026.transactions)} deals, prices +${h.hdb_resale_nov_2026.price_change_mom_pct}% m/m · private (URA 3Q26): index ${h.ura_private_q3_2026.price_index} (+${h.ura_private_q3_2026.price_qoq_pct}% q/q), rents +${h.ura_private_q3_2026.rental_qoq_pct}% · Nov BTO: ${fmt(h.bto_nov_2026.flats)} flats in ${h.bto_nov_2026.projects} projects, ${fmt(h.bto_nov_2026.applications)} applications (${h.bto_nov_2026.applications_per_flat} per flat; 4-room first-timer rates ${h.bto_nov_2026.first_timer_family_4room_range} · 2026 launches ${fmt(h.bto_nov_2026.launch_total_2026.total)} flats incl SBF · commercial 3Q26: office price idx ${h.ura_commercial_q3_2026.office_price_index}, retail ${h.ura_commercial_q3_2026.retail_price_index}; office vacancy ${h.ura_commercial_q3_2026.office_vacancy_pct}% · Feb-27 BTO ~${fmt(h.bto_feb2027_preview.flats)} flats (${h.bto_feb2027_preview.towns}) + ~${fmt(h.bto_feb2027_preview.sbf_flats)} SBF · Brickland ${fmt(h.bto_feb2027_preview.projects_breakdown[3].flats)} largest`],
            ['✈️ Tourism (Jan-Oct 2026)', `~${(tr.arrivals_2026_ytd / 1e6).toFixed(1)}M arrivals (${(tr.arrivals_2026_yoy * 100).toFixed(1)}% y/y) · Oct ${(tr.october_2026_arrivals / 1e6).toFixed(2)}M · forecast ${tr.forecast_2026}`],
            ['💰 Income (Jun 2026, advance)', `Median gross SGD ${fmt(e.median_income_incl_cpf)}/mo incl employer CPF (+${e.income_growth_nominal}% nominal, +${e.income_growth_real}% real) · SGD ${fmt(e.median_income)} excl · P20 SGD ${fmt(e.income_p20)} · unemployment PMET ${e.unemployment_pmet}% / non-PMET ${e.unemployment_non_pmet}% · 3Q26: jobs +${fmt(e.labour_market_3q_2026.employment_growth_3q)}, unemployment ${e.labour_market_3q_2026.unemployment_overall_sep}% (citizen ${e.labour_market_3q_2026.unemployment_citizen_sep}%), retrenchments ${fmt(e.labour_market_3q_2026.retrenchments_3q)} · resident LFPR ${e.labour_force_2026.resident_lfpr_pct}% (super-aged society 2026) · CPF Jan-27: OW ceiling $${fmt(e.cpf_rates_jan2027.ow_ceiling_sgd)}, >55-60 total ${e.cpf_rates_jan2027.age_above_55_to_60.total_pct}%, >60-65 ${e.cpf_rates_jan2027.age_above_60_to_65.total_pct}% · PWM 2027: security officer ≥$${fmt(e.pwm_wages_2027.security_inhouse_monthly_2027.security_officer)}/mo, general cleaner $${fmt(e.pwm_wages_2027.cleaning_monthly_jul2027.general_indoor)} from Jul-27, retail asst ≥$${fmt(e.pwm_wages_2027.retail_monthly.sep2026.retail_assistant)} · LQS $${fmt(e.lqs_2026.full_time_monthly_sgd)} · EP/S Pass Jan-27: $${fmt(e.pass_thresholds_jan2027.ep.general)}/$${fmt(e.pass_thresholds_jan2027.s_pass.general)} · GSTV-26 cash up to $${fmt(e.gstv_2026.cash.av_up_to_21000_sgd)} · U-Save FY26 $${fmt(e.gstv_2026.u_save_fy2026_quarterly.one_two_room)}/qtr · WIS to $${fmt(e.wis.employee_max_per_year.age_60_plus_and_pwd)}/yr · Baby Gift $${fmt(e.family_support.sg_child_support_from_apr2027.baby_gift)} from Apr-27 · tobacco duty +${e.tobacco_excise_2026.increase_pct}% (${e.tobacco_excise_2026.cigarettes_new_cents_per_stick}c/stick) · Silver Support to $${fmt(e.silver_support.quarterly_by_flat_pchi_le_1500_and_above.one_two_room[0])}/qtr · SkillsFuture $${fmt(e.skillsfuture_credit.opening_age25_sgd)} (25+) / $${fmt(e.skillsfuture_credit.mid_career_age40_sgd)} mid-career · MediShield $${fmt(e.medishield_life_table_b.annual_by_age_next_birthday['21-30'])}/yr (21-30)`],
            ['🌏 Macro & trade (3Q/Oct 2026)', `GDP 3Q26 +${e.gdp_q3_2026_yoy}% y/y (${e.gdp_3q_2026_qq_sa}% q/q) · 2026 forecast ${e.gdp_forecast_2026} · 2027 ${e.gdp_forecast_2027} (METI) · NODX 3Q26 +${e.nodx_3q_2026_yoy}% (electronics +${e.nodx_electronics_3q_yoy}%, AI demand) · 2026 NODX forecast ${e.nodx_forecast_2026} · Retail Oct26 +${e.retail_oct_2026_yoy}% y/y, petrol stations +${e.petrol_station_sales_oct_2026_yoy}% (DOS) · CPI Oct26 +${e.cpi_oct_2026_yoy}% (core +${e.mas_core_oct_2026_yoy}%) · NODX Oct26 +${e.nodx_oct_2026_yoy}% y/y (electronics +${e.nodx_electronics_oct_2026_yoy}%) · Budget 2027 in ${e.budget_2027.presentation} (consultation to ${e.budget_2027.consultation.split(' - ')[1]}) · NODX Nov26 +${e.nodx_nov_2026_yoy}% y/y (electronics +${e.nodx_electronics_nov_2026_yoy}%) · 3Q26 sectors: wholesale +${e.gdp_sectors_3q2026_yoy.wholesale_trade}%, construction +${e.gdp_sectors_3q2026_yoy.construction}%, manufacturing +${e.gdp_sectors_3q2026_yoy.manufacturing}% · CPI Oct: private transport +${e.cpi_components_oct2026_yoy.private_transport}%, food +${e.cpi_components_oct2026_yoy.food}%, services +${e.cpi_components_oct2026_yoy.services}% · IP Oct26 +${e.ip_oct_2026_yoy}% · 3Q26 jobs: construction +${fmt(e.employment_3q2026_by_sector.construction)}, manufacturing +${fmt(e.employment_3q2026_by_sector.manufacturing)} · productivity wholesale +${e.productivity_3q2026.va_per_hour_wholesale_yoy}%/hr, ULC ${e.productivity_3q2026.ulc_overall_yoy}% · MAS Oct26 held S$NEER appreciation slope · wholesale 3Q26: domestic +${e.wholesale_trade_3q2026.domestic_yoy_pct}%, foreign +${e.wholesale_trade_3q2026.foreign_yoy_pct}% (DOS; foreign electronics +${e.wholesale_trade_3q2026.foreign_electronics_components_yoy_pct}%, chemicals +${e.wholesale_trade_3q2026.domestic_chemicals_yoy_pct}%) · 3Q26 demand: external +${e.demand_3q2026_yoy.external_demand}%, domestic +${e.demand_3q2026_yoy.domestic_demand_total}%, GFCF +${e.demand_3q2026_yoy.gfcf}%, services trade +${e.demand_3q2026_yoy.services_trade}% · services exports +${e.services_trade_3q2026_detail.exports_yoy_pct}%, BOP surplus SGD ${e.services_trade_3q2026_detail.bop_surplus_sgd_b}B · services receipts 3Q26 +${e.business_receipts_3q2026.services_yoy_pct}% y/y (transport +${e.business_receipts_3q2026.transport_storage_yoy_pct}%, wholesale +${e.business_receipts_3q2026.wholesale_yoy_pct}%) · household debt/income ${e.financial_stability_2026.household_debt_to_income}x (MAS FSR) · manufactured PPI Oct +${e.ppi_manufactured_yoy_pct.oct_2026}% y/y (electrical machinery +${e.ppi_components_oct2026_yoy_pct.electrical_machinery_parts}%) · EDB 4Q26 outlook +${e.edb_expectations_4q2026.outlook_net_balance_pct}% net · CPI by income 1H26: low +${e.cpi_income_groups_1h2026.lowest20_yoy_pct}%, mid +${e.cpi_income_groups_1h2026.middle60_yoy_pct}%, high +${e.cpi_income_groups_1h2026.highest20_yoy_pct}% (drivers: ${e.cpi_income_groups_1h2026.main_upward_contributors}; food basket wt L20 ${(e.cpi_income_groups_1h2026.basket_weights_per_10000.food.lowest20 / 100).toFixed(1)}% vs H20 ${(e.cpi_income_groups_1h2026.basket_weights_per_10000.food.highest20 / 100).toFixed(1)}%; transport wt L20 ${(e.cpi_income_groups_1h2026.transport_weights_per_10000.lowest20 / 100).toFixed(1)}% vs H20 ${(e.cpi_income_groups_1h2026.transport_weights_per_10000.highest20 / 100).toFixed(1)}%; health CPI L20 +${e.cpi_income_groups_1h2026.division_yoy_1h2026_pct.health.lowest20}% vs H20 +${e.cpi_income_groups_1h2026.division_yoy_1h2026_pct.health.highest20}%; ICT ${e.cpi_income_groups_1h2026.division_yoy_1h2026_pct.ict.lowest20}% all groups; clothing L20 ${e.cpi_income_groups_1h2026.division_yoy_1h2026_pct.clothing.lowest20}% (1H26); health wt L20 ${(e.cpi_income_groups_1h2026.health_weights_per_10000.lowest20 / 100).toFixed(1)}% vs H20 ${(e.cpi_income_groups_1h2026.health_weights_per_10000.highest20 / 100).toFixed(1)}%; recreation wt L20 ${(e.cpi_income_groups_1h2026.recreation_weights_per_10000.lowest20 / 100).toFixed(1)}% vs H20 ${(e.cpi_income_groups_1h2026.recreation_weights_per_10000.highest20 / 100).toFixed(1)}% · ex-rentals wt L20 ${fmt(e.cpi_income_groups_1h2026.ex_imputed_rentals_weight_per_10000.lowest20)}; transport CPI 2H25 L20 +${e.cpi_income_groups_1h2026.division_yoy_2h2025_pct.transport.lowest20}% vs 1H26 +${e.cpi_income_groups_1h2026.transport_inflation_1h2026_pct.lowest20}%; education CPI L20 ${e.cpi_income_groups_1h2026.division_yoy_2h2025_pct.education.lowest20}% (2H25); clothing L20 ${e.cpi_income_groups_1h2026.division_yoy_2h2025_pct.clothing.lowest20}% (2H25)) · services trade 2024 S$${e.services_trade_2024.total_sgd_b}B (transport & storage S$${e.services_trade_by_enterprise_2024.transport_storage_sgd_b}B; SME trade +${e.services_trade_by_enterprise_2024.sme_yoy_pct}% vs non-SME +${e.services_trade_by_enterprise_2024.non_sme_yoy_pct}%; imports S$${e.services_trade_2024.imports_sgd_b}B (EU-27 S$${e.services_trade_2024.imports_by_market_2024_sgd_b.eu27}B #2)) · Oct-26 total trade +${e.total_trade_oct2026_yoy_pct.merchandise}% y/y · FDI stock SGD ${fmt(e.fdi_2024.stock_sgd_b)}B (2024; top-5 industries ${e.fdi_2024.top5_industries_inflows_share_pct}% of inflows; N. America SGD ${fmt(e.fdi_2024.regions_stock_sgd_b.north_america)}B top region)`],
            ['🌧 Climate (Nov/Dec 2026)', `NE monsoon from ${cs.climate_nov_2026.ne_monsoon_onset} · rainfall ${cs.climate_nov_2026.rainfall_2nd_fortnight} (2nd half) · highs ${cs.climate_nov_2026.daily_max_temp_c}°C (NEA/MSS, 16 Nov) · early Dec: ${cs.climate_dec_2026.pattern} · Dec 1st-fortnight rainfall ${cs.climate_dec_2026.first_fortnight_rainfall} · late-Nov peak ${cs.climate_dec_2026.nov_2nd_fortnight_peak_rainfall_mm.toFixed(1)}mm (Seraya Rd 29 Nov)`],
            ['🏥 Healthcare (2025-26)', `${hc.acute_hospitals} acute hospitals · ${fmt(hc.acute_beds)} acute beds · ${fmt(hc.acute_admissions_2025)} acute admissions & ${fmt(hc.ae_attendances_2025)} A&E attendances (2025) · ${hc.doctors_per_1000} doctors/1,000 · ${hc.nurses_per_1000} nurses/1,000 · BOR ~${hc.avg_bor_target}% target (max ${hc.bor_recommended_max}%), Sengkang ${hc.sengkang_bor_2026}% · A&E Mon ${fmt(hc.ae_monday_patients)} vs Sat ${fmt(hc.ae_saturday_patients)}`],
            ['✈️ Changi (Jan-Oct 2026)', `${(av.changi_passengers_2026_ytd / 1e6).toFixed(1)}M passenger movements · Oct ${(av.changi_october_2026 / 1e6).toFixed(2)}M · Q3 ${(av.changi_q3_2026 / 1e6).toFixed(1)}M (+0.4% y/y) · T5 on track mid-2030s, total capacity toward ${(av.terminal_5_total_capacity / 1e6).toFixed(0)}M`],
            ['✈️ Tourism receipts', `2025 record S$${(tr.receipts_2025 / 1e9).toFixed(1)}B on ${(tr.arrivals_2025 / 1e6).toFixed(1)}M arrivals · Q1 2026 S$${(tr.receipts_q1_2026 / 1e9).toFixed(2)}B (+${(tr.receipts_q1_yoy * 100).toFixed(1)}%) · 1H 2026 S$${(tr.receipts_1h_2026 / 1e9).toFixed(1)}B (${(tr.receipts_1h_yoy * 100).toFixed(1)}% y/y) · Q2 S$7.21B -6.2% · 1H components: shopping +${tr.receipts_1h2026_components_yoy_pct.shopping}%, sightseeing/gaming +${tr.receipts_1h2026_components_yoy_pct.sightseeing_gaming}%, accommodation ${tr.receipts_1h2026_components_yoy_pct.accommodation}%, F&B ${tr.receipts_1h2026_components_yoy_pct.food_beverage}% · Q3 pending`],
            ['🌏 Source markets (Jan-Oct 2026)', `China ${(tr.source_markets_2026.mainland_china.arrivals / 1e6).toFixed(1)}M (+5%) · Indonesia ${(tr.source_markets_2026.indonesia.arrivals / 1e6).toFixed(1)}M (-10%) · Australia ${(tr.source_markets_2026.australia.arrivals / 1e6).toFixed(1)}M (+1%) · October China ${fmt(tr.source_markets_2026.october_china)} was the largest · Jan-Sep arrivals ${(tr.arrivals_jan_sep_2026 / 1e6).toFixed(1)}M · 1H receipts by market: China S$${tr.receipts_markets_1h2026.mainland_china_sgd_b}B, Indonesia S$${tr.receipts_markets_1h2026.indonesia_sgd_b}B, Australia S$${tr.receipts_markets_1h2026.australia_sgd_b}B · by air ${tr.arrivals_by_mode_jan_sep_2026.air_share_pct}% · fastest-growing: ${tr.fastest_growing_market_jan_sep_2026.market} +${tr.fastest_growing_market_jan_sep_2026.yoy_pct}% · Jan-Sep exact: Indonesia ${fmt(tr.arrivals_markets_jan_sep_2026.indonesia.arrivals)}, UK ${fmt(tr.arrivals_markets_jan_sep_2026.united_kingdom.arrivals)}, Thailand ${fmt(tr.arrivals_markets_jan_sep_2026.thailand.arrivals)}, France ${fmt(tr.arrivals_markets_jan_sep_2026.france.arrivals)}, Bangladesh ${fmt(tr.arrivals_markets_jan_sep_2026.bangladesh.arrivals)}, Switzerland ${fmt(tr.arrivals_markets_jan_sep_2026.switzerland.arrivals)}, Russia ${fmt(tr.arrivals_markets_jan_sep_2026.russia.arrivals)}, Belgium ${fmt(tr.arrivals_markets_jan_sep_2026.belgium_luxembourg.arrivals)}, Sweden ${fmt(tr.arrivals_markets_jan_sep_2026.sweden.arrivals)}, Ireland ${fmt(tr.arrivals_markets_jan_sep_2026.ireland.arrivals)}, Pakistan ${fmt(tr.arrivals_markets_jan_sep_2026.pakistan.arrivals)}, Egypt ${fmt(tr.arrivals_markets_jan_sep_2026.egypt.arrivals)} · Oct-26 exact ${fmt(tr.october_2026_exact.arrivals)} arrivals (${fmt(tr.october_2026_exact.overnight_visitors)} overnight, air ${fmt(tr.october_2026_exact.by_mode.air)} 82%, stay ${tr.october_2026_exact.avg_length_of_stay_nights} nights)`],
            ['🏨 Hotels (2025/Q1 2026)', `Occupancy ${(tr.hotel_occupancy_2025 * 100).toFixed(1)}% (from ${(tr.hotel_occupancy_2024 * 100).toFixed(1)}% in 2024) · ARR SGD ${tr.hotel_arr_sgd.toFixed(2)} · RevPAR SGD ${tr.hotel_revpar_sgd.toFixed(2)} · Q1 2026 occupancy ${(tr.hotel_q1_2026.occupancy * 100).toFixed(2)}% (from ${(tr.hotel_q1_2026.occupancy_q1_2025 * 100).toFixed(2)}% Q1 2025), ARR SGD ${tr.hotel_q1_2026.arr_sgd} · Jan-Sep 2026: occupancy ${(tr.hotels_jan_sep_2026.occupancy * 100).toFixed(1)}%, ARR SGD ${tr.hotels_jan_sep_2026.arr_sgd}, RevPAR SGD ${tr.hotels_jan_sep_2026.revpar_sgd} · Oct-26 (F1): occupancy ${tr.hotels_oct2026.occupancy_pct}%, ADR SGD ${tr.hotels_oct2026.adr_sgd}`],
            ['🏭 Industry pay (2025)', `Median gross/mo incl CPF: Manufacturing $${fmt(e.industry_income_2025.manufacturing)} · Construction $${fmt(e.industry_income_2025.construction)} · Retail $${fmt(e.industry_income_2025.wholesale_retail)} · Transport $${fmt(e.industry_income_2025.transport_storage)} · F&B $${fmt(e.industry_income_2025.accommodation_food)} · ICT $${fmt(e.industry_income_2025.infocomm)} · Finance $${fmt(e.industry_income_2025.finance_insurance)}`],
        ];
        const body = rows.map(([k, v]) => `<div class="sg-data-row"><span class="sg-data-row-title">${k}</span><span class="sg-data-row-value">${v}</span></div>`).join('')
            + `<div class="sg-data-source">Sources: PIB 2026 (25 Sep), LTA (9 Dec 2026 / 2025), HDB (23 Oct 2026), STB (Nov 2026), MOM Advance Release 2026 (27 Nov), CAG (Oct 2026), MOH (2024), pricehip (12 Dec 2026).</div>`;
        this._panel('🇸🇬 SG 2026 Data', body);
    }

    /* ---------------- companion pet ---------------- */

    _ensurePet(kind) {
        if (!kind || !this.scene) return;
        if (this._petMesh && this._petKind === kind) return;
        this._removePet();
        this._petKind = kind;
        const g = new THREE.Group();
        const bodyCol = kind === 'dog' ? 0xd6a05a : 0x9ca3af;
        const darkCol = kind === 'dog' ? 0x8a5a2b : 0x4b5563;
        const bodyMat = new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.9 });
        const darkMat = new THREE.MeshStandardMaterial({ color: darkCol, roughness: 0.9 });
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 4, 8), bodyMat);
        body.rotation.x = Math.PI / 2;
        body.position.y = 0.45;
        g.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), bodyMat);
        head.position.set(0, 0.62, 0.42);
        g.add(head);
        for (const s of [-1, 1]) {
            const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.05), darkMat);
            ear.position.set(s * 0.14, 0.72, 0.4);
            ear.rotation.z = s * 0.25;
            g.add(ear);
        }
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14),
            new THREE.MeshStandardMaterial({ color: kind === 'dog' ? 0xdc2626 : 0xec4899, roughness: 0.6 }));
        collar.position.set(0, 0.55, 0.34);
        g.add(collar);
        this._petLegs = [];
        for (const lx of [-0.13, 0.13]) {
            for (const lz of [-0.24, 0.24]) {
                const hip = new THREE.Group();
                hip.position.set(lx, 0.38, lz);
                const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.36, 6), darkMat);
                leg.position.y = -0.18;
                hip.add(leg);
                g.add(hip);
                this._petLegs.push(hip);
            }
        }
        const tail = new THREE.Group();
        tail.position.set(0, 0.52, -0.38);
        const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.4, 6), darkMat);
        tailMesh.position.y = 0.18;
        tailMesh.rotation.x = -0.5;
        tail.add(tailMesh);
        g.add(tail);
        this._petTail = tail;
        g.traverse(o => { if (o.isMesh) o.castShadow = true; });
        const pp = this.player?.position;
        this._petPos.set(pp ? pp.x + 1.5 : 0, 0.03, pp ? pp.z + 1.5 : 0);
        g.position.copy(this._petPos);
        this.scene.add(g);
        this._petMesh = g;
    }

    _removePet() {
        if (this._petMesh) {
            // v4.108: pet geometries/materials are built fresh per _ensurePet — dispose them
            try {
                this._petMesh.traverse((o) => {
                    if (!o.isMesh) return;
                    o.geometry?.dispose?.();
                    const mats = Array.isArray(o.material) ? o.material : [o.material];
                    for (const m of mats) m?.dispose?.();
                });
            } catch (e) { /* ignore */ }
            try { this.scene.remove(this._petMesh); } catch (e) { /* ignore */ }
            this._petMesh = null;
        }
        this._petKind = null;
        this._petLegs = [];
        this._petTail = null;
    }

    _updatePet(dt) {
        if (!this._petMesh && this.player?.petType) this._ensurePet(this.player.petType);
        if (!this._petMesh || !this.player) return;
        if (this.player.isInVehicle) { this._petMesh.visible = false; return; }
        const pp = this.player.position;
        if (!pp) return;
        this._petMesh.visible = true;
        const dx = pp.x - this._petPos.x;
        const dz = pp.z - this._petPos.z;
        const d = Math.hypot(dx, dz);
        const followDist = 2.2;
        let moving = 0;
        if (d > followDist) {
            const sp = Math.min(8.5, (d - followDist) * 2.4);
            const step = Math.min(d - followDist, sp * dt);
            this._petPos.x += (dx / d) * step;
            this._petPos.z += (dz / d) * step;
            this._petMesh.rotation.y = Math.atan2(dx, dz);
            this._petPhase += dt * sp * 1.7;
            moving = Math.min(1, sp / 5);
        } else {
            this._petPhase += dt * 2;
        }
        this._petLegs.forEach((hip, i) => {
            hip.rotation.x = Math.sin(this._petPhase + (i % 2 ? Math.PI : 0)) * 0.55 * moving;
        });
        if (this._petTail) this._petTail.rotation.y = Math.sin(this._petPhase * 2.1) * 0.55;
        this._petMesh.position.set(this._petPos.x, 0.03 + Math.abs(Math.sin(this._petPhase)) * 0.05 * moving, this._petPos.z);
    }

    /* ---------------- on-foot footsteps ---------------- */

    _updateFootsteps(dt) {
        const p = this.player;
        if (!p || p.isInVehicle || !p.position) { this._lastStepPos = null; this._stepAcc = 0; return; }
        const pos = p.position;
        if (!this._lastStepPos) { this._lastStepPos = { x: pos.x, z: pos.z }; return; }
        const d = Math.hypot(pos.x - this._lastStepPos.x, pos.z - this._lastStepPos.z);
        this._lastStepPos = { x: pos.x, z: pos.z };
        this._stepAcc += d;
        if (this._stepAcc >= 2.3) {
            this._stepAcc = 0;
            try {
                const surface = footstepSurfaceFor(pos.x, pos.z, this.game?.gtaExpansion?.insideShop);
                const wet = !!this.game?.graphicsUpgrade?._isRaining;
                this.game?.audioManager?.playFootstep?.([pos.x, pos.y, pos.z], surface, wet);
            } catch (e) { /* ignore */ }
        }
    }

    /* ---------------- story mission chain ---------------- */

    _missionDefs() {
        return MISSION_DEFS; // v4.126: module const (was fresh array per call)
    }

    _startMission(idx) {
        const defs = this._missionDefs();
        const i = idx === undefined ? (this._missionsDone || 0) : idx;
        if (i !== (this._missionsDone || 0) || i >= defs.length) return false;
        this._missionIdx = i;
        this._missionStage = 0;
        this._missionBase = defs[i].special === 'deliveries' ? (this._deliveriesDone || 0)
            : defs[i].special === 'bounties' ? (this._bountiesDone || 0)
            : defs[i].special === 'rivalWins' ? (this._rivalWins || 0)
            : defs[i].special === 'sprints' ? (this._sprintsDone || 0)
            : defs[i].special === 'bizEarn' ? (this._bizEarnings || 0)
            : defs[i].special === 'races' ? ((this._racesDone || 0) + (this._sprintsDone || 0)) : 0;
        this._missionDeadline = defs[i].timed ? (this._simNowMs || 0) + defs[i].timed * 1000 : 0;
        this._notify('🎯 MISSION', `${defs[i].name} — ${defs[i].desc} (reward SGD ${defs[i].reward})`);
        return true;
    }

    _completeMission() {
        const def = this._missionDefs()[this._missionIdx];
        if (!def) return;
        this._missionsDone = this._missionIdx + 1;
        this._missionIdx = -1;
        this._missionStage = 0;
        this._missionDeadline = 0;
        const pay = def.reward * (1 + (this._prestigeLevel || 0));
        if (this.player) this.player.money = (this.player.money || 0) + pay;
        try { this.game.audioManager?.playMissionComplete?.(); } catch (e) { /* ignore */ }
        try { this.profile?.add?.(4, `completed ${def.name}`); } catch (e) { /* ignore */ }
        try { this.game.progression?.gainExperience?.(Math.max(10, Math.round(pay / 10))); } catch (e) { /* ignore */ } // v4.197: progression XP hook (was unconsumed)
        this._notify('🎯 MISSION COMPLETE', `${def.name} — +SGD ${pay}${this._prestigeLevel ? ` (prestige x${1 + this._prestigeLevel})` : ''}.`);
        this._save();
    }

    _updateMission(dt) {
        if (this._missionIdx === undefined || this._missionIdx < 0) return;
        const def = this._missionDefs()[this._missionIdx];
        if (!def) { this._missionIdx = -1; return; }
        const p = this.player;
        if (def.special === 'stars') {
            let stars = 0;
            try { stars = this._stars(); } catch (e) { /* ignore */ }
            if (this._missionStage === 0 && stars >= 2) {
                this._missionStage = 1;
                this._notify('🎯 SHAKE THE HEAT', 'Now lose the heat — break line of sight, lay low.');
            } else if (this._missionStage === 1 && stars === 0) {
                this._completeMission();
            }
            return;
        }
        if (def.special === 'registered') {
            if (p?.isInVehicle && p.currentVehicle) {
                let a = null;
                try { a = this._assignAttrs(p.currentVehicle); } catch (e) { /* ignore */ }
                if (a?.registered) this._completeMission();
            }
            return;
        }
        if (def.special === 'wealth') {
            const total = (p?.money || 0) + (this.bank?.checking || 0) + (this.bank?.savings || 0);
            if (total >= 10000) this._completeMission();
            return;
        }
        if (def.special === 'cleanCar') {
            const cond = p?.isInVehicle ? (p.currentVehicle?.userData?.drive?.condition ?? 100) : -1;
            if (cond >= 90) this._completeMission();
            return;
        }
        if (def.special === 'fleet') {
            if ((this.registeredVehicles?.size || 0) >= 3) this._completeMission();
            return;
        }
        if (def.special === 'deliveries') {
            if ((this._deliveriesDone || 0) >= (this._missionBase || 0) + (def.need || 3)) this._completeMission();
            return;
        }
        if (def.special === 'bounties') {
            if ((this._bountiesDone || 0) >= (this._missionBase || 0) + (def.need || 2)) this._completeMission();
            return;
        }
        if (def.special === 'showValue') {
            if (this._showcaseValue() >= 5000) this._completeMission();
            return;
        }
        if (def.special === 'races') {
            if (((this._racesDone || 0) + (this._sprintsDone || 0)) >= (this._missionBase || 0) + (def.need || 3)) this._completeMission();
            return;
        }
        if (def.special === 'showValue10') {
            if (this._showcaseValue() >= 10000) this._completeMission();
            return;
        }
        if (def.special === 'bizAllMk2') {
            const allMk2 = this._businessDefs().every(b => this._bizOwned?.has(b.id) && (this._bizLevels?.[b.id] || 1) >= 2);
            if (allMk2) this._completeMission();
            return;
        }
        if (def.special === 'bizCount') {
            if ((this._bizOwned?.size || 0) >= 3) this._completeMission();
            return;
        }
        if (def.special === 'biz5') {
            if ((this._bizOwned?.size || 0) >= 5) this._completeMission();
            return;
        }
        if (def.special === 'rivalWins') {
            if ((this._rivalWins || 0) >= (this._missionBase || 0) + (def.need || 2)) this._completeMission();
            return;
        }
        if (def.special === 'showValue15') {
            if (this._showcaseValue() >= 15000) this._completeMission();
            return;
        }
        if (def.special === 'sprints') {
            if ((this._sprintsDone || 0) >= (this._missionBase || 0) + (def.need || 3)) this._completeMission();
            return;
        }
        if (def.special === 'bizEarn') {
            if ((this._bizEarnings || 0) >= (this._missionBase || 0) + (def.need || 5000)) this._completeMission();
            return;
        }
        if (def.special === 'album') {
            if ((this._photos?.size || 0) >= 6) this._completeMission();
            return;
        }
        if (def.special === 'legend') {
            if ((this._collected?.size || 0) >= 10 && (this._photos?.size || 0) >= 6) this._completeMission();
            return;
        }
        if (def.timed && this._missionDeadline && (this._simNowMs || 0) > this._missionDeadline) {
            this._missionIdx = -1; this._missionStage = 0; this._missionDeadline = 0;
            try { this.game.audioManager?.playFailBuzz?.(); } catch (e) { /* ignore */ }
            this._notify('🎯 MISSION FAILED', `${def.name} — out of time. Restart from the Missions app.`);
            this._save();
            return;
        }
        if (def.needVehicle && !p?.isInVehicle) return;
        if (def.needLoot && (this.lootBag || 0) < def.needLoot) return;
        const pos = p?.isInVehicle ? (p.currentVehicle?.position || p.position) : p?.position;
        if (!pos) return;
        const pt = def.points[this._missionStage];
        if (!pt) return;
        if (Math.hypot(pos.x - pt.x, pos.z - pt.z) < 7) {
            this._missionStage++;
            if (this._missionStage >= def.points.length) this._completeMission();
            else {
                try { this.game.audioManager?.playCheckpoint?.(); } catch (e) { /* ignore */ }
                this._notify('🎯 MISSION', `${def.name} — checkpoint ${this._missionStage}/${def.points.length} reached.`);
            }
        }
    }

    // v4.210 Mission Studio (DYOM-lite): player-authored go-to jobs at MRT
    // stations, persisted locally, paid + XP on arrival, gold beacon marker.
    _studioList() {
        try { const l = JSON.parse(localStorage.getItem('sg-user-missions') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; }
    }
    _studioSave(list) {
        try { localStorage.setItem('sg-user-missions', JSON.stringify((list || []).slice(0, 20))); } catch (e) { /* ignore */ }
    }
    _studioMarkerAt(x, z) {
        this._studioClearMarker();
        try {
            const m = new THREE.Mesh(
                new THREE.CylinderGeometry(2, 2, 16, 20, 1, true),
                new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
            m.position.set(x, 8, z);
            this.scene.add(m);
            this._studioMarker = m;
        } catch (e) { /* ignore */ }
    }
    _studioClearMarker() {
        if (this._studioMarker) {
            try { this.scene.remove(this._studioMarker); this._studioMarker.geometry.dispose(); this._studioMarker.material.dispose(); } catch (e) { /* ignore */ }
            this._studioMarker = null;
        }
    }
    _studioStart(idx) {
        const list = this._studioList();
        const m = list[idx];
        if (!m || m.done) { this._renderStudio('Pick an unfinished job.'); return; }
        this._studioActive = { ...m, idx };
        this._studioMarkerAt(m.x, m.z);
        this._notify('🎬 CUSTOM JOB', `${m.name} → ${m.to} (SGD ${m.reward}). Follow the beacon!`);
        this._renderStudio(`Active: ${m.name} → ${m.to}.`);
    }
    _updateUserMissions(dt) {
        const a = this._studioActive;
        if (!a) return;
        if (this._studioMarker) this._studioMarker.rotation.y += dt * 1.5;
        const pp = this._pos();
        if (Math.hypot(pp.x - a.x, pp.z - a.z) < 10) {
            const list = this._studioList();
            if (list[a.idx] && !list[a.idx].done) { list[a.idx].done = true; this._studioSave(list); }
            if (this.player) this.player.money = (this.player.money || 0) + a.reward;
            try { this.game.audioManager?.playMissionComplete?.(); } catch (e) { /* ignore */ }
            try { this.game.progression?.gainExperience?.(Math.max(10, Math.round(a.reward / 10))); } catch (e) { /* ignore */ }
            try { this.profile?.add?.(4, `completed custom job ${a.name}`); } catch (e) { /* ignore */ }
            this._notify('🎬 CUSTOM JOB DONE', `${a.name} — +SGD ${a.reward}.`);
            this._studioActive = null;
            this._studioClearMarker();
        }
    }
    _renderStudio(msg = '') {
        const list = this._studioList();
        const idx = this._studioIdx || 0;
        const spotsNow = mrtStationsOpenNow(); // v4.243 TEL5 stations join after 26 Dec 2026
        const spot = spotsNow[idx % spotsNow.length];
        const pp = this._pos();
        const dist = Math.round(Math.hypot(spot.x - pp.x, spot.z - pp.z));
        const reward = studioRewardFor(dist);
        const rows = list.map((m, i) => `<div style="margin:4px 0">${i + 1}. <b>${m.name}</b> → ${m.to} · SGD ${m.reward} ${m.done ? '✅' : ''} <button data-studio-start="${i}">▶ Start</button> <button data-studio-del="${i}">🗑</button></div>`).join('') || '<div>No custom jobs yet — make one!</div>';
        const body = `<input id="studio-name" placeholder="Job name (optional)" maxlength="40" style="width:100%;padding:10px;margin-bottom:6px;background:#0b1220;color:#fff;border:1px solid #334155;border-radius:8px">
            <button data-studio-cycle="1">📍 Destination: ${spot.name} (${dist}m · SGD ${reward}) — tap to change</button>
            <button data-studio-create="1">🎬 Publish job — SGD 250</button>
            <div style="margin-top:8px">${rows}</div>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎬 Mission Studio', body);
        bind('[data-studio-cycle]', () => { this._studioIdx = (idx + 1) % mrtStationsOpenNow().length; this._renderStudio(); });
        bind('[data-studio-create]', () => {
            if (!this._payWallet(250)) { this._renderStudio('Need SGD 250 to publish a job.'); return; }
            const nameEl = this.phonePanel.querySelector('#studio-name');
            const name = ((nameEl && nameEl.value) || '').trim().slice(0, 40) || `Custom Job ${list.length + 1}`;
            list.push({ name, to: spot.name, x: spot.x, z: spot.z, reward, done: false });
            this._studioSave(list);
            this._renderStudio(`Published “${name}” → ${spot.name}. Start it when ready.`);
        });
        bind('[data-studio-start]', (el) => { this._studioStart(parseInt(el.dataset.studioStart, 10)); });
        bind('[data-studio-del]', (el) => {
            list.splice(parseInt(el.dataset.studioDel, 10), 1);
            this._studioSave(list);
            this._renderStudio('Job deleted.');
        });
    }

    _renderMissions(msg = '') {
        const defs = this._missionDefs();
        const done = this._missionsDone || 0;
        const active = this._missionIdx >= 0 ? defs[this._missionIdx] : null;
        const rows = defs.map((d, i) => {
            const status = i < done ? '✅ done' : i === this._missionIdx ? '▶ active' : i === done ? '🔓 available' : '🔒 locked';
            return `<div style="margin:6px 0"><b>${d.name}</b> (${status})<br><span style="color:#a5b4fc;font-size:12px">${d.desc} — SGD ${d.reward}</span></div>`;
        }).join('');
        const objective = active
            ? (active.special === 'stars'
                ? (this._missionStage === 0 ? 'Objective: gain 2 wanted stars.' : 'Objective: lose all wanted stars.')
                : active.special === 'registered'
                    ? 'Objective: register your current vehicle (register it, then sit in it).'
                    : active.special === 'wealth'
                        ? 'Objective: reach SGD 10,000 total across cash + bank + savings.'
                        : active.special === 'cleanCar'
                            ? 'Objective: drive a vehicle at ≥90% condition (repair at Pitstop Auto).'
                            : active.special === 'fleet'
                                ? `Objective: own 3 registered vehicles (now ${this.registeredVehicles?.size || 0}).`
                                : active.special === 'deliveries'
                                    ? `Objective: complete ${active.need || 3} delivery contracts (${Math.min(active.need || 3, (this._deliveriesDone || 0) - (this._missionBase || 0))}/${active.need || 3}).`
                                    : active.special === 'bounties'
                                        ? `Objective: claim ${active.need || 2} bounties (${Math.min(active.need || 2, (this._bountiesDone || 0) - (this._missionBase || 0))}/${active.need || 2}).`
                                        : active.special === 'showValue'
                                            ? `Objective: fleet showcase value ≥ SGD 5,000 (now SGD ${this._showcaseValue().toLocaleString()}).`
                                            : active.special === 'races'
                                                ? `Objective: finish ${active.need || 3} races (now ${Math.min(active.need || 3, ((this._racesDone || 0) + (this._sprintsDone || 0)) - (this._missionBase || 0))}/${active.need || 3}).`
                                                : active.special === 'showValue10'
                                                    ? `Objective: fleet showcase value ≥ SGD 10,000 (now SGD ${this._showcaseValue().toLocaleString()}).`
                                                : active.special === 'bizCount'
                                                    ? `Objective: own 3 businesses (now ${this._bizOwned?.size || 0}).`
                                                    : active.special === 'biz5'
                                                        ? `Objective: own all 5 businesses (now ${this._bizOwned?.size || 0}).`
                                                        : active.special === 'rivalWins'
                                                            ? `Objective: beat the rival ${active.need || 2} times (${Math.min(active.need || 2, (this._rivalWins || 0) - (this._missionBase || 0))}/${active.need || 2}).`
                                                            : active.special === 'showValue15'
                                                                ? `Objective: fleet showcase value ≥ SGD 15,000 (now SGD ${this._showcaseValue().toLocaleString()}).`
                                                            : active.special === 'sprints'
                                                                ? `Objective: finish ${active.need || 3} sprints (${Math.min(active.need || 3, (this._sprintsDone || 0) - (this._missionBase || 0))}/${active.need || 3}).`
                                                                : active.special === 'bizEarn'
                                                                    ? `Objective: earn SGD ${(active.need || 5000).toLocaleString()} from businesses (now SGD ${Math.max(0, (this._bizEarnings || 0) - (this._missionBase || 0)).toLocaleString()}).`
                                                                    : active.special === 'album'
                                                                        ? `Objective: snap all 6 photo spots (${this._photos?.size || 0}/6).`
                                                                        : active.special === 'legend'
                                                                            ? `Objective: all 10 Merlions (${this._collected?.size || 0}/10) + full album (${this._photos?.size || 0}/6).`
                                                                            : active.special === 'bizAllMk2'
                                                                                ? `Objective: all 5 businesses at Mk2 (${this._businessDefs().filter(b => (this._bizLevels?.[b.id] || 1) >= 2).length}/5).`
                        : `Objective: reach checkpoint ${this._missionStage + 1}/${active.points.length}${active.timed ? ` (${Math.max(0, Math.ceil((this._missionDeadline - (this._simNowMs || 0)) / 1000))}s left)` : ''}.`)
            : done >= defs.length ? 'All missions complete. Legend status.' : 'No active mission.';
        const body = `${rows}
            <div style="color:#a5b4fc;margin:4px 0">🗿 Merlions found: ${this._collected?.size || 0}/10 — hidden across the island, SGD 100 each. 📸 Photos: ${this._photos?.size || 0}/6 scenic spots.</div>
            <div style="color:#fde68a;margin:8px 0">${objective}</div>
            ${!active && done >= defs.length ? `<button data-prestige="1">⭐ Prestige — restart chain at x${2 + (this._prestigeLevel || 0)} payouts</button>` : ''}
            ${active ? '<button data-mabandon="1">🏳️ Abandon mission</button>' : done < defs.length ? '<button data-mstart="1">🎯 Start next mission</button>' : ''}
            <div style="color:#a5b4fc;margin:8px 0">🏁 Island GP — lap the island via Sentosa start line. Best: ${this._fmtRaceMs(this._raceBestMs || 0)} · Gold &lt; 1:30 (SGD 600) · Silver &lt; 2:30 (SGD 350)</div>
            ${this._race?.active ? `<button data-raceabort="1">🏁 Abandon race (stage ${this._race.stage + 1}/${this._race.points?.length || 7})</button>` : '<button data-racestart="1">🏁 Start race (be in a vehicle)</button> <button data-racerev="1">🏁 Reverse lap (best ' + this._fmtRaceMs(this._raceBestRevMs || 0) + ')</button>'}
            <div style="color:#a5b4fc;margin:4px 0">🏁 More courses: ${Object.entries(RACE_COURSES).filter(([id]) => id !== 'island').map(([id, c]) => `<button data-racecourse="${id}">${c.label}</button> gold ${this._fmtRaceMs(raceThresholds(id).goldMs)} · best ${this._fmtRaceMs(this._raceBests?.[`${id}:fwd`] || 0)}`).join(' ')}</div>
            <div style="color:#a5b4fc;margin:4px 0">⚔️ Rival race: beat the red car around the same loop for +SGD 400.</div>
            ${this._rival?.active && !this._rival.finished ? '<button data-rivalabort="1">⚔️ Quit rival race</button>' : '<button data-rivalstart="1">⚔️ Race the rival (in vehicle)</button> <button data-rivalrev="1">⚔️ Rival reverse lap</button>'}
            <div style="color:#a5b4fc;margin:4px 0">📦 Delivery contracts done: ${this._deliveriesDone || 0}${this._delivery?.active ? ` · Active: ${this._delivery.from.name} → ${this._delivery.to.name} (${Math.max(0, Math.ceil((this._delivery.deadline - (this._simNowMs || 0)) / 1000))}s left, pays SGD ${150 + Math.floor(this._delivery.dist * 0.8)})` : ''}</div>
            ${this._delivery?.active ? '<button data-delabort="1">📦 Abandon contract</button>' : '<button data-delstart="1">📦 New delivery contract (in vehicle)</button>'}
            <div style="color:#a5b4fc;margin:4px 0">🚔 Bounties claimed: ${this._bountiesDone || 0}${this._bounty?.active ? ` · Active: ${this._bounty.stage === 0 ? 'get 3+ stars!' : `escape to ${this._bounty.point.name} clean`} (${Math.max(0, Math.ceil((this._bounty.deadline - (this._simNowMs || 0)) / 1000))}s, peak ★${this._bounty.peak || 0})` : ''}</div>
            ${this._bounty?.active ? '<button data-babort="1">🚔 Abandon bounty</button>' : '<button data-bstart="1">🚔 Take a bounty (3 stars, then escape clean)</button>'}
            <div style="color:#a5b4fc;margin:4px 0">🏁 Sprints done: ${this._sprintsDone || 0}${this._sprint?.active ? ` · Active: ${this._sprint.from.name} → ${this._sprint.to.name} (${Math.max(0, Math.ceil((this._sprint.deadline - (this._simNowMs || 0)) / 1000))}s left, par ${this._fmtRaceMs(this._sprint.parMs)})` : ''}</div>
            ${this._sprint?.active ? '<button data-sabort="1">🏁 Abandon sprint</button>' : '<button data-sstart="1">🏁 New sprint (in vehicle)</button>'}
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎯 Missions', body);
        bind('[data-mstart]', () => {
            this._startMission();
            this._renderMissions('Mission started — check the objective above.');
        });
        bind('[data-prestige]', () => {
            const ok = this._prestigeChain();
            this._renderMissions(ok ? `⭐ Prestige ${this._prestigeLevel}: chain restarted at x${1 + this._prestigeLevel} payouts.` : 'Finish the chain first.');
        });
        bind('[data-mabandon]', () => {
            this._missionIdx = -1; this._missionStage = 0; this._missionDeadline = 0;
            this._save();
            this._renderMissions('Mission abandoned. It will be waiting.');
        });
        bind('[data-racestart]', () => {
            const ok = this._startRace();
            this._renderMissions(ok ? 'Race live! Head to the Sentosa start line.' : 'Be in a vehicle to start the race.');
        });
        bind('[data-racerev]', () => {
            const ok = this._startRace('rev');
            this._renderMissions(ok ? 'Reverse lap live — counter-clockwise!' : 'Be in a vehicle for the reverse lap.');
        });
        bind('[data-racecourse]', (el) => {
            const id = el.dataset.racecourse;
            const ok = this._startRace('fwd', id);
            this._renderMissions(ok ? `${RACE_COURSES[id].label} live!` : 'Be in a vehicle to start the race.');
        });
        bind('[data-raceabort]', () => {
            if (this._race) this._race.active = false;
            this._save();
            this._renderMissions('Race abandoned.');
        });
        bind('[data-rivalstart]', () => {
            const ok = this._startRivalRace();
            this._renderMissions(ok ? 'Rival on the grid — GO!' : 'Be in a vehicle to race the rival.');
        });
        bind('[data-rivalrev]', () => {
            const ok = this._startRivalRace('rev');
            this._renderMissions(ok ? 'Reverse rival race — GO!' : 'Be in a vehicle for the reverse rival race.');
        });
        bind('[data-rivalabort]', () => {
            if (this._rival) this._rival.active = false;
            this._removeRivalMesh();
            this._save();
            this._renderMissions('Rival race quit. He will pretend he won.');
        });
        bind('[data-delstart]', () => {
            const ok = this._startDelivery();
            this._renderMissions(ok ? `Contract: ${this._delivery.from.name} → ${this._delivery.to.name}. Go!` : 'Be in a vehicle to take a contract.');
        });
        bind('[data-delabort]', () => {
            if (this._delivery) this._delivery.active = false;
            this._save();
            this._renderMissions('Contract abandoned. The parcel understands.');
        });
        bind('[data-bstart]', () => {
            const ok = this._startBounty();
            this._renderMissions(ok ? 'Bounty active — earn 3 stars, then escape clean!' : 'A bounty is already running.');
        });
        bind('[data-babort]', () => {
            if (this._bounty) this._bounty.active = false;
            this._save();
            this._renderMissions('Bounty abandoned. The poster curls.');
        });
        bind('[data-sstart]', () => {
            const ok = this._startSprint();
            this._renderMissions(ok ? `Sprint: ${this._sprint.from.name} → ${this._sprint.to.name}. GO!` : 'Be in a vehicle to sprint.');
        });
        bind('[data-sabort]', () => {
            if (this._sprint) this._sprint.active = false;
            this._save();
            this._renderMissions('Sprint abandoned.');
        });
    }

    /* ---------------- collectible Merlions ---------------- */

    _collectibleDefs() {
        return COLLECTIBLE_DEFS; // v4.126: module const (was fresh array per call)
    }

    _updateCollectibles(dt) {
        const p = this.player;
        if (!p) return;
        const pos = p.isInVehicle ? (p.currentVehicle?.position || p.position) : p.position;
        if (!pos) return;
        if (!this._collected) this._collected = new Set();
        for (const c of this._collectibleDefs()) {
            if (this._collected.has(c.id)) continue;
            if (Math.hypot(pos.x - c.x, pos.z - c.z) < 6) {
                this._collected.add(c.id);
                if (p) p.money = (p.money || 0) + 100;
                try { this.game.audioManager?.playCollect?.(); } catch (e) { /* ignore */ }
                this._notify('🗿 MERLION FOUND', `${c.name} (${this._collected.size}/10) — +SGD 100.`);
                if (this._collected.size >= 10 && !this._collectBonusDone) {
                    this._collectBonusDone = true;
                    if (p) p.money = (p.money || 0) + 1000;
                    try { this.profile?.add?.(5, 'found every Merlion'); } catch (e) { /* ignore */ }
                    this._notify('🏆 ALL MERLIONS', 'Island complete! Bonus +SGD 1,000.');
                }
                this._save();
                break;
            }
        }
    }

    /* ---------------- island time-trial race ---------------- */

    _racePoints() {
        return [
            { x: 0, z: 190 }, { x: -180, z: 60 }, { x: -60, z: -180 },
            { x: 120, z: -190 }, { x: 190, z: 40 }, { x: 60, z: 170 }, { x: 0, z: 190 },
        ];
    }

    _fmtRaceMs(ms) {
        if (!ms) return '—';
        const s = ms / 1000;
        return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;
    }

    _startRace(dir = 'fwd', course = 'island') {
        const p = this.player;
        if (!p?.isInVehicle) {
            this._notify('🏁 RACE', 'Enter a vehicle first — the clock only respects drivers.');
            return false;
        }
        const points = raceCoursePoints(course, dir === 'rev');
        const label = RACE_COURSES[course]?.label || RACE_COURSES.island.label;
        this._race = { active: true, stage: 0, startedAt: (this._simNowMs || 0), dir, course, points };
        this._notify('🏁 RACE STARTED', `${label}${dir === 'rev' ? ' (reverse)' : ''} — reach each checkpoint in order. Medal by time.`);
        return true;
    }

    _updateRace(dt) {
        const r = this._race;
        if (!r?.active) return;
        const p = this.player;
        if ((this._simNowMs || 0) - r.startedAt > 240000) {
            r.active = false;
            try { this.game.audioManager?.playFailBuzz?.(); } catch (e) { /* ignore */ }
            this._notify('🏁 RACE', 'Timed out at 4:00 — the island wins this round.');
            this._save();
            return;
        }
        if (!p?.isInVehicle) return;
        const pos = p.currentVehicle?.position || p.position;
        if (!pos) return;
        const pts = r.points || this._racePoints();
        const pt = pts[r.stage];
        if (!pt) return;
        if (Math.hypot(pos.x - pt.x, pos.z - pt.z) < 8) {
            r.stage++;
            // Speedtrap: remember the fastest pass through a checkpoint.
            r.topSpeed = Math.max(Number(r.topSpeed) || 0, Math.abs(Number(p.currentVehicle?.userData?.speed) || 0));
            if (r.stage >= pts.length) {
                const ms = (this._simNowMs || 0) - r.startedAt;
                r.active = false;
                const medalTh = raceThresholds(r.course);
                const trapBonus = speedtrapBonus(r.topSpeed);
                const payout = (ms < medalTh.goldMs ? 600 : ms < medalTh.silverMs ? 350 : 150) + trapBonus;
                const medal = ms < medalTh.goldMs ? '🥇 GOLD' : ms < medalTh.silverMs ? '🥈 SILVER' : '🥉 FINISH';
                if (p) p.money = (p.money || 0) + payout;
                this._racesDone = (this._racesDone || 0) + 1;
                const raceKey = `${r.course || 'island'}:${r.dir || 'fwd'}`;
                this._raceBests = this._raceBests || {};
                if (!this._raceBests[raceKey] || ms < this._raceBests[raceKey]) this._raceBests[raceKey] = ms;
                if (r.dir === 'rev') {
                    if (!this._raceBestRevMs || ms < this._raceBestRevMs) this._raceBestRevMs = ms;
                } else if (!this._raceBestMs || ms < this._raceBestMs) this._raceBestMs = ms;
                const bestShown = this._raceBests[raceKey];
                try { this.game.audioManager?.playMissionComplete?.(); } catch (e) { /* ignore */ }
                if (this._rival?.active && !this._rival.finished) {
                    if (p) p.money = (p.money || 0) + 400;
                    this._rivalWins = (this._rivalWins || 0) + 1;
                    this._notify('🏆 RIVAL BEATEN', 'You beat the rival to the line! Bonus +SGD 400.');
                    this._rival.active = false;
                    this._removeRivalMesh();
                }
                this._notify('🏁 RACE FINISHED', `${medal} ${this._fmtRaceMs(ms)} — +SGD ${payout}. Best: ${this._fmtRaceMs(bestShown)}. Top speed ${Math.round((Number(r.topSpeed) || 0) * 3.6)} km/h${trapBonus ? ` (+SGD ${trapBonus} speedtrap)` : ''}.`);
                this._save();
            } else {
                try { this.game.audioManager?.playCheckpoint?.(); } catch (e) { /* ignore */ }
            }
        }
    }

    /* ---------------- Snapmatic photo spots ---------------- */

    _photoDefs() {
        return [
            { id: 'marina-bay', name: 'Marina Bay', x: 158, z: -160, pay: 200 },
            { id: 'flyer-view', name: 'Flyer View', x: 68, z: -220, pay: 150 },
            { id: 'sentosa-beach', name: 'Sentosa Beach', x: 8, z: 235, pay: 80 },
            { id: 'supertree-close', name: 'Supertree Close-Up', x: 198, z: -190, pay: 180 },
            { id: 'hawker-shot', name: 'Hawker Hero Shot', x: -22, z: 20, pay: 50 },
            { id: 'woodlands-lookout', name: 'Woodlands Lookout', x: -192, z: -200, pay: 120 },
        ];
    }

    _updatePhotoSpots(dt) {
        const p = this.player;
        if (!p) return;
        const pos = p.isInVehicle ? (p.currentVehicle?.position || p.position) : p.position;
        if (!pos) return;
        if (!this._photos) this._photos = new Set();
        for (const c of this._photoDefs()) {
            if (this._photos.has(c.id)) continue;
            if (Math.hypot(pos.x - c.x, pos.z - c.z) < 7) {
                this._photos.add(c.id);
                if (p) p.money = (p.money || 0) + c.pay;
                try { this.game.audioManager?.playCameraShutter?.(); } catch (e) { /* ignore */ }
                this._notify('📸 SNAPSHOT', `${c.name} snapped (${this._photos.size}/6) — +SGD ${c.pay}.`);
                if (this._photos.size >= 6 && !this._photoBonusDone) {
                    this._photoBonusDone = true;
                    if (p) p.money = (p.money || 0) + 500;
                    try { this.profile?.add?.(4, 'completed the photo hunt'); } catch (e) { /* ignore */ }
                    this._notify('📸 FULL ALBUM', 'Every scenic spot captured! Bonus +SGD 500.');
                }
                this._save();
                break;
            }
        }
    }

    /* ---------------- head-to-head rival race ---------------- */

    _removeRivalMesh() {
        if (this._rival?.mesh) {
            try { disposeOwnedVehicle(this._rival.mesh); this.scene.remove(this._rival.mesh); } catch (e) { /* ignore */ } // v4.108
            this._rival.mesh = null;
        }
    }

    _startRivalRace(dir = 'fwd') {
        const p = this.player;
        if (!p?.isInVehicle) {
            this._notify('🏁 RIVAL', 'Enter a vehicle first — rival needs a fair chase.');
            return false;
        }
        if (this._rival?.active && !this._rival.finished) return false;
        this._removeRivalMesh();
        let mesh = null;
        try {
            mesh = SingaporeVehicleFactory.createVehicle('sportsCar', new THREE.Vector3(4, 0.5, 196), 0);
            mesh.userData.type = 'Vehicle_rival';
            this.scene.add(mesh);
        } catch (e) { mesh = null; }
        const fwdPts = this._racePoints();
        const points = dir === 'rev' ? [...fwdPts].reverse() : fwdPts;
        this._rival = { active: true, stage: 1, mesh, finished: false, startedAt: (this._simNowMs || 0), dir, points };
        try { this.game.audioManager?.playStarter?.(); } catch (e) { /* ignore */ }
        if (!this._race?.active) this._startRace(dir);
        this._notify('🏁 RIVAL RACE', dir === 'rev'
            ? 'Reverse rival race! Beat the red car counter-clockwise. Bonus SGD 400.'
            : 'Beat the red rival around the island loop! Bonus SGD 400.');
        return true;
    }

    _updateRival(dt) {
        const r = this._rival;
        if (!r?.active || r.finished) return;
        if ((this._simNowMs || 0) - r.startedAt > 240000) {
            r.active = false;
            this._removeRivalMesh();
            return;
        }
        const mesh = r.mesh;
        if (!mesh) return;
        const pts = r.points || this._racePoints();
        const pt = pts[r.stage];
        if (!pt) { r.finished = true; return; }
        const pos = mesh.position;
        const dx = pt.x - pos.x, dz = pt.z - pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 7) {
            r.stage++;
            if (r.stage >= pts.length) {
                r.finished = true;
                try { this.game.audioManager?.playFailBuzz?.(); } catch (e) { /* ignore */ }
                this._notify('🏁 RIVAL', 'The rival beat you to the line! Rematch from Missions.');
                this._removeRivalMesh();
            }
            return;
        }
        const step = rivalStepSpeed(13.5, r.stage, this._race?.stage, this._race?.points?.length) * dt;
        pos.x += (dx / d) * step;
        pos.z += (dz / d) * step;
        mesh.rotation.y = Math.atan2(-dz, dx);
    }

    /* ---------------- repeatable delivery contracts ---------------- */

    _deliveryPoints() {
        return [
            { name: 'Orchard', x: -90, z: 88 },
            { name: 'Marina Sands', x: 180, z: -140 },
            { name: 'Sentosa', x: 0, z: 235 },
            { name: 'Changi', x: 230, z: -60 },
            { name: 'Woodlands', x: -200, z: -200 },
            { name: 'Jurong', x: -190, z: 40 },
            { name: 'Tampines', x: 210, z: -140 },
            { name: 'Kallang', x: 180, z: 140 },
        ];
    }

    _startDelivery() {
        const p = this.player;
        if (!p?.isInVehicle) {
            this._notify('📦 DELIVERY', 'Enter a vehicle — packages ride shotgun.');
            return false;
        }
        if (this._delivery?.active) return false;
        const pts = this._deliveryPoints();
        const i = Math.floor(Math.random() * pts.length);
        let j = Math.floor(Math.random() * (pts.length - 1));
        if (j >= i) j++;
        const from = pts[i], to = pts[j];
        const dist = Math.hypot(to.x - from.x, to.z - from.z);
        this._delivery = { active: true, stage: 0, from, to, dist, deadline: (this._simNowMs || 0) + (dist / 12) * 1000 + 30000 };
        this._notify('📦 DELIVERY', `Pick up at ${from.name}, deliver to ${to.name} (SGD ${150 + Math.floor(dist * 0.8)}).`);
        return true;
    }

    _updateDelivery(dt) {
        const d = this._delivery;
        if (!d?.active) return;
        const p = this.player;
        if ((this._simNowMs || 0) > d.deadline) {
            d.active = false;
            try { this.game.audioManager?.playFailBuzz?.(); } catch (e) { /* ignore */ }
            this._notify('📦 DELIVERY', 'Too slow — the parcel went cold. Contract void.');
            this._save();
            return;
        }
        if (!p?.isInVehicle) return;
        const pos = p.currentVehicle?.position || p.position;
        if (!pos) return;
        const pt = d.stage === 0 ? d.from : d.to;
        if (!pt || Math.hypot(pos.x - pt.x, pos.z - pt.z) >= 8) return;
        if (d.stage === 0) {
            d.stage = 1;
            try { this.game.audioManager?.playCheckpoint?.(); } catch (e) { /* ignore */ }
            this._notify('📦 DELIVERY', `Picked up at ${d.from.name} — deliver to ${d.to.name}!`);
        } else {
            d.active = false;
            this._deliveriesDone = (this._deliveriesDone || 0) + 1;
            const pay = 150 + Math.floor(d.dist * 0.8);
            if (p) p.money = (p.money || 0) + pay;
            try { this.game.audioManager?.playMissionComplete?.(); } catch (e) { /* ignore */ }
            this._notify('📦 DELIVERED', `${d.to.name} signed for it. +SGD ${pay}.`);
            this._save();
        }
    }

    /* ---------------- business ownership (passive income) ---------------- */

    _businessDefs() {
        return [
            { id: 'bbt', name: 'Koi Bubble Tea stall', cost: 5000, rate: 40, upgCost: 7500, upgRate: 70 },
            { id: 'wash', name: 'Lava Car Wash unit', cost: 8000, rate: 70, upgCost: 12000, upgRate: 120 },
            { id: 'arcade', name: 'Timezone Arcade unit', cost: 12000, rate: 110, upgCost: 18000, upgRate: 190 },
            { id: 'laundry', name: 'Spin City Laundromat', cost: 6500, rate: 55, upgCost: 9750, upgRate: 95 },
            { id: 'clinic', name: 'Guardian Clinic franchise', cost: 15000, rate: 140, upgCost: 22500, upgRate: 240 },
        ];
    }

    _bizRate(def) {
        const lvl = this._bizLevels?.[def.id] || 1;
        return lvl >= 2 ? def.upgRate : def.rate;
    }

    _updateBusiness(dt) {
        if (!this._bizOwned?.size) return;
        this._bizTimer = (this._bizTimer || 0) + dt;
        if (this._bizTimer < 60) return;
        this._bizTimer = 0;
        this._bizLastTick = Date.now();
        let sum = 0;
        for (const b of this._businessDefs()) if (this._bizOwned.has(b.id)) sum += this._bizRate(b);
        if (sum > 0 && this.player) {
            this.player.money = (this.player.money || 0) + sum;
            this._bizEarnings = (this._bizEarnings || 0) + sum;
            try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
            this._notify('💼 BUSINESS INCOME', `+SGD ${sum} from your businesses.`);
            this._save();
        }
    }

    _renderBusiness(msg = '') {
        const owned = this._bizOwned || new Set();
        const rows = this._businessDefs().map(b => {
            const has = owned.has(b.id);
            const lvl = this._bizLevels?.[b.id] || 1;
            const rate = lvl >= 2 ? b.upgRate : b.rate;
            return `<div style="margin:8px 0"><b>${b.name}</b> — SGD ${rate}/min${lvl >= 2 ? ' ⭐ Mk2' : ''}<br>
                ${has ? (lvl >= 2 ? '<span style="color:#a8ffb0">✅ Owned (Mk2)</span>' : `<span style="color:#a8ffb0">✅ Owned</span> <button data-upgbiz="${b.id}">⬆️ Upgrade — SGD ${b.upgCost.toLocaleString()} (→ SGD ${b.upgRate}/min)</button>`) : `<button data-buybiz="${b.id}">🏢 Buy — SGD ${b.cost.toLocaleString()}</button>`}</div>`;
        }).join('');
        const collLine = this._collectionTiers().map(t => {
            const done = this._collTiersDone?.has(t.n);
            return `${t.n} cars: ${done ? '✅' : 'SGD ' + t.pay}`;
        }).join(' · ');
        const body = `<div style="margin-bottom:6px">💼 Businesses earn while you play (and up to 8h offline). Total earned: <b>SGD ${Math.floor(this._bizEarnings || 0)}</b></div>
            ${rows}
            <div style="color:#a5b4fc;margin-top:8px">🚗 Collection milestones (${this.registeredVehicles?.size || 0} registered): ${collLine}</div>
            <div style="color:#a5b4fc;margin-top:4px">🏆 Showcase value: SGD ${this._showcaseValue().toLocaleString()} — tiers at 2k/5k/10k pay 500/1500/4000 (${this._showcaseTiers().map(t => this._showTiersDone?.has(t.n) ? '✅' : t.n / 1000 + 'k').join(' · ')})</div>
            <div style="color:#a5b4fc;margin-top:4px">📅 Daily streak: ${this._streakCount || 0} day(s) — next claim SGD ${Math.min(200 * ((this._streakDay === this._dayStr() ? (this._streakCount || 0) : (this._streakCount || 0) + 1)), 2000)}${this._streakDay === this._dayStr() ? ' (claimed today ✓)' : ''}</div>
            ${this._streakDay === this._dayStr() ? '' : '<button data-daily="1">📅 Claim daily bonus</button>'}
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('💼 Business Empire', body);
        bind('[data-buybiz]', (el) => {
            const def = this._businessDefs().find(b => b.id === el.dataset.buybiz);
            if (!def || this._bizOwned.has(def.id)) return this._renderBusiness();
            if (!this._payWallet(def.cost)) return this._renderBusiness(`Need SGD ${def.cost.toLocaleString()}.`);
            this._bizOwned.add(def.id);
            this._bizLastTick = Date.now();
            this._notify('🏢 BUSINESS BOUGHT', `${def.name} — +SGD ${def.rate}/min passive income.`);
            this._save();
            this._renderBusiness(`${def.name} acquired! Income ticking…`);
        });
        bind('[data-daily]', () => {
            const reward = this._claimDaily();
            this._renderBusiness(reward > 0 ? `📅 Daily bonus claimed: +SGD ${reward} (streak day ${this._streakCount}).` : 'Already claimed today — see you tomorrow.');
        });
        bind('[data-upgbiz]', (el) => {
            const def = this._businessDefs().find(b => b.id === el.dataset.upgbiz);
            if (!def || !this._bizOwned.has(def.id)) return this._renderBusiness();
            if ((this._bizLevels?.[def.id] || 1) >= 2) return this._renderBusiness('Already Mk2 — gleaming.');
            if (!this._payWallet(def.upgCost)) return this._renderBusiness(`Upgrade is SGD ${def.upgCost.toLocaleString()}.`);
            this._bizLevels = this._bizLevels || {};
            this._bizLevels[def.id] = 2;
            try { this.game.audioManager?.playMissionComplete?.(); } catch (e) { /* ignore */ }
            this._notify('⬆️ UPGRADED', `${def.name} Mk2 — now SGD ${def.upgRate}/min.`);
            this._save();
            this._renderBusiness(`${def.name} upgraded to Mk2 (SGD ${def.upgRate}/min)!`);
        });
    }

    /* ---------------- car collection milestones ---------------- */

    _collectionTiers() {
        return [
            { n: 3, pay: 500 },
            { n: 5, pay: 1500 },
            { n: 8, pay: 4000 },
        ];
    }

    _updateCollection() {
        if (!this._collTiersDone) this._collTiersDone = new Set();
        const size = this.registeredVehicles?.size || 0;
        for (const t of this._collectionTiers()) {
            if (size >= t.n && !this._collTiersDone.has(t.n)) {
                this._collTiersDone.add(t.n);
                if (this.player) this.player.money = (this.player.money || 0) + t.pay;
                try { this.game.audioManager?.playMissionComplete?.(); } catch (e) { /* ignore */ }
                this._notify('🏆 COLLECTION', `${t.n} registered vehicles owned — bonus +SGD ${t.pay}!`);
                this._save();
            }
        }
    }

    /* ---------------- Most Wanted bounties (repeatable) ---------------- */

    _startBounty() {
        if (this._bounty?.active) return false;
        const pts = this._deliveryPoints();
        const pt = pts[Math.floor(Math.random() * pts.length)];
        this._bounty = { active: true, stage: 0, point: pt, peak: 0, deadline: (this._simNowMs || 0) + 180000 };
        this._notify('🚔 BOUNTY', `Get 3+ wanted stars, then reach ${pt.name} clean. 180 seconds. Pays SGD 800 + 100/star.`);
        return true;
    }

    _updateBounty(dt) {
        const b = this._bounty;
        if (!b?.active) return;
        const p = this.player;
        if ((this._simNowMs || 0) > b.deadline) {
            b.active = false;
            try { this.game.audioManager?.playFailBuzz?.(); } catch (e) { /* ignore */ }
            this._notify('🚔 BOUNTY', 'Time died. The poster stays up.');
            this._save();
            return;
        }
        let stars = 0;
        try { stars = this._stars(); } catch (e) { /* ignore */ }
        b.peak = Math.max(b.peak || 0, stars);
        if (b.stage === 0 && stars >= 3) {
            b.stage = 1;
            try { this.game.audioManager?.playCheckpoint?.(); } catch (e) { /* ignore */ }
            this._notify('🚔 BOUNTY', `Hot! Now reach ${b.point.name} with zero stars.`);
            return;
        }
        if (b.stage === 1 && stars === 0) {
            const pos = p?.isInVehicle ? (p.currentVehicle?.position || p.position) : p?.position;
            if (pos && b.point && Math.hypot(pos.x - b.point.x, pos.z - b.point.z) < 8) {
                const payout = 800 + (b.peak || 0) * 100;
                b.active = false;
                this._bountiesDone = (this._bountiesDone || 0) + 1;
                if (p) p.money = (p.money || 0) + payout;
                try { this.game.audioManager?.playMissionComplete?.(); } catch (e) { /* ignore */ }
                this._notify('🚔 BOUNTY CLAIMED', `Clean getaway to ${b.point.name}! +SGD ${payout}.`);
                this._save();
            }
        }
    }

    /* ---------------- fleet showcase value milestones ---------------- */

    _showcaseTiers() {
        return [
            { n: 2000, pay: 500 },
            { n: 5000, pay: 1500 },
            { n: 10000, pay: 4000 },
        ];
    }

    _showcaseValue() {
        let sum = 0;
        if (this.registeredVehicles) {
            for (const v of this.registeredVehicles.values()) {
                try { sum += this._assignAttrs(v)?.value || 0; } catch (e) { /* ignore */ }
            }
        }
        return Math.floor(sum);
    }

    _updateShowcase(dt) {
        this._showTimer = (this._showTimer || 0) + dt;
        if (this._showTimer < 2) return;
        this._showTimer = 0;
        if (!this._showTiersDone) this._showTiersDone = new Set();
        const value = this._showcaseValue();
        for (const t of this._showcaseTiers()) {
            if (value >= t.n && !this._showTiersDone.has(t.n)) {
                this._showTiersDone.add(t.n);
                if (this.player) this.player.money = (this.player.money || 0) + t.pay;
                try { this.game.audioManager?.playMissionComplete?.(); } catch (e) { /* ignore */ }
                this._notify('🏆 SHOWCASE', `Fleet worth SGD ${value.toLocaleString()} — bonus +SGD ${t.pay}!`);
                this._save();
            }
        }
    }

    /* ---------------- daily login streak ---------------- */

    _dayStr(d = new Date()) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    _claimDaily(now = new Date()) {
        const today = this._dayStr(now);
        if (this._streakDay === today) return 0;
        const yesterday = this._dayStr(new Date(now.getTime() - 86400000));
        this._streakCount = (this._streakDay === yesterday) ? (this._streakCount || 0) + 1 : 1;
        this._streakDay = today;
        const reward = Math.min(200 * this._streakCount, 2000);
        if (this.player) this.player.money = (this.player.money || 0) + reward;
        try { this.game.audioManager?.playCashRegister?.(); } catch (e) { /* ignore */ }
        this._notify('📅 DAILY BONUS', `Day ${this._streakCount} streak — +SGD ${reward}.`);
        this._save();
        return reward;
    }

    /* ---------------- point-to-point sprint races ---------------- */

    _startSprint() {
        const p = this.player;
        if (!p?.isInVehicle) {
            this._notify('🏁 SPRINT', 'Enter a vehicle first — sprints are not a walking sport.');
            return false;
        }
        if (this._sprint?.active) return false;
        const pts = this._deliveryPoints();
        const i = Math.floor(Math.random() * pts.length);
        let j = Math.floor(Math.random() * (pts.length - 1));
        if (j >= i) j++;
        const from = pts[i], to = pts[j];
        const dist = Math.hypot(to.x - from.x, to.z - from.z);
        const parMs = (dist / 18) * 1000;
        this._sprint = { active: true, stage: 0, from, to, dist, parMs, startedAt: (this._simNowMs || 0), deadline: (this._simNowMs || 0) + parMs * 1.8 };
        this._notify('🏁 SPRINT', `${from.name} → ${to.name} (${Math.round(dist)} m). Beat par ${this._fmtRaceMs(parMs)} for gold.`);
        return true;
    }

    _updateSprint(dt) {
        const s = this._sprint;
        if (!s?.active) return;
        const p = this.player;
        if ((this._simNowMs || 0) > s.deadline) {
            s.active = false;
            try { this.game.audioManager?.playFailBuzz?.(); } catch (e) { /* ignore */ }
            this._notify('🏁 SPRINT', 'Out of time — the route wins this round.');
            this._save();
            return;
        }
        if (!p?.isInVehicle) return;
        const pos = p.currentVehicle?.position || p.position;
        if (!pos) return;
        const pt = s.stage === 0 ? s.from : s.to;
        if (!pt || Math.hypot(pos.x - pt.x, pos.z - pt.z) >= 8) return;
        if (s.stage === 0) {
            s.stage = 1;
            try { this.game.audioManager?.playCheckpoint?.(); } catch (e) { /* ignore */ }
            this._notify('🏁 SPRINT', `Through ${s.from.name} — flat out to ${s.to.name}!`);
            return;
        }
        const ms = (this._simNowMs || 0) - s.startedAt; // v4.173 sim-time
        const ratio = ms / Math.max(1, s.parMs);
        const payout = ratio < 1 ? 500 : ratio < 1.4 ? 300 : 150;
        const medal = ratio < 1 ? '🥇 GOLD' : ratio < 1.4 ? '🥈 SILVER' : '🥉 FINISH';
        s.active = false;
        this._sprintsDone = (this._sprintsDone || 0) + 1;
        if (p) p.money = (p.money || 0) + payout;
        try { this.game.audioManager?.playMissionComplete?.(); } catch (e) { /* ignore */ }
        this._notify('🏁 SPRINT FINISHED', `${medal} ${this._fmtRaceMs(ms)} (par ${this._fmtRaceMs(s.parMs)}) — +SGD ${payout}.`);
        this._save();
    }

    /* ---------------- prestige replay ---------------- */

    _prestigeChain() {
        if ((this._missionsDone || 0) < this._missionDefs().length) return false;
        this._missionsDone = 0;
        this._missionIdx = -1;
        this._missionStage = 0;
        this._missionDeadline = 0;
        this._prestigeLevel = (this._prestigeLevel || 0) + 1;
        this._notify('⭐ PRESTIGE', `Chain restarted at x${1 + this._prestigeLevel} payouts. Again.`);
        this._save();
        return true;
    }

    _updatePedestrians(dt) {
        if (!this.pedBodies || !this.peds) return;
        const playerPos = this._pos();
        const stars = this._stars();
        const t = performance.now() / 280;
        // v4.199 GTA7 threat: player on foot OR driving (pos + velocity)
        let threat = { x: playerPos.x, z: playerPos.z, vx: 0, vz: 0 };
        try {
            const pl = this.player;
            if (pl?.isInVehicle && pl.currentVehicle) {
                const sp = pl.currentVehicle.userData?.speed || 0;
                const ry = pl.currentVehicle.rotation?.y || 0;
                threat.vx = -Math.sin(ry) * sp; threat.vz = -Math.cos(ry) * sp;
            } else if (pl?.velocity) { threat.vx = pl.velocity.x || 0; threat.vz = pl.velocity.z || 0; }
        } catch (e) { /* ignore */ }
        const threatSpeed = Math.hypot(threat.vx, threat.vz);
        this.peds.forEach((ped, i) => {
            // S5: kick off tevy walker upgrade once per ped. (v2.44: cap
            // 6 -> 12. v2.45: ALL peds gated 120 m/70 m. v2.58: 220/110.
            // v2.61: 320/160. v2.63: 420 m load / 200 m mixer. v2.89:
            // 600/260. v3.16: 850 m load (mixer still 260 m) — at user
            // direction to close the far-ped capsule gap; GLB loads are
            // async+once-per-ped, animation cost unchanged.)
            const pdToPlayer = Math.hypot(playerPos.x - ped.state.pos.x, playerPos.z - ped.state.pos.z);
            if (!ped._gltfTried && pdToPlayer < 850 && this.game?.renderer) {
                ped._gltfTried = true;
                tryUpgradePedestrian(this.game.renderer, ped, i).then((h) => {
                    if (h) { ped._gltf = h; this.scene.add(h.group); }
                }).catch(() => {});
            }
            // v4.199 GTA7 ped life-cycle: gibbed (dead 3.5s) / shoved (1.6s) / flee / route walk
            if (ped.state.dead) {
                ped._respawnT = (ped._respawnT || 3.5) - dt;
                if (ped._respawnT <= 0) {
                    ped.state.dead = false; ped._respawnT = 0;
                    const rp = ped.route[Math.floor(Math.random() * ped.route.length)] || ped.route[0];
                    if (rp) { ped.state.pos.x = rp.x; ped.state.pos.z = rp.z; }
                }
            } else if (ped._shoveT > 0) {
                // v4.203 GTA7 updateShoved: gravity pop arc + ground friction + tumble
                ped._shoveT -= dt;
                ped._vy = (ped._vy || 0) - 18 * dt;
                ped._y = Math.max(0, (ped._y || 0) + ped._vy * dt);
                if (ped._y <= 0) { ped._vy = 0; ped._vx = (ped._vx || 0) * 0.82; ped._vz = (ped._vz || 0) * 0.82; }
                ped.state.pos.x += (ped._vx || 0) * dt;
                ped.state.pos.z += (ped._vz || 0) * dt;
                try {
                    const rr = this.game.streamedWorld?.resolveCollisions?.(ped.state.pos.x, ped.state.pos.z, 0.35);
                    if (rr) { ped.state.pos.x = rr.x; ped.state.pos.z = rr.z; }
                } catch (e) { /* ignore */ }
                ped._tumble = tumbleFor(ped._shoveT, ped._tumble || 0, dt);
                if (ped._shoveT <= 0) { ped._tumble = 0; ped._y = 0; ped._vx = 0; ped._vz = 0; }
            } else {
                const flee = pedFleeDir(ped.state.pos.x, ped.state.pos.z, threat);
                ped.scared = flee.scared;
                if (flee.scared) {
                    ped.state.pos.x += flee.fx * 5 * dt; // GTA7 FLEE_SPEED
                    ped.state.pos.z += flee.fz * 5 * dt;
                    ped.yaw = Math.atan2(flee.fx, flee.fz);
                    ped.walkPhase = (ped.walkPhase || 0) + 5 * dt * 2.4;
                } else {
                    const target = ped.route[ped.idx];
                    const dx = target.x - ped.state.pos.x;
                    const dz = target.z - ped.state.pos.z;
                    const dist = Math.hypot(dx, dz);
                    if (dist < 1.4) {
                        ped.idx = (ped.idx + 1) % ped.route.length;
                    } else {
                        let sp = ped.speed;
                        const pd = Math.hypot(playerPos.x - ped.state.pos.x, playerPos.z - ped.state.pos.z);
                        if (stars > 0 && pd < 16) sp *= 1.9; // panic hurry near police action
                        ped.state.pos.x += (dx / dist) * sp * dt;
                        ped.state.pos.z += (dz / dist) * sp * dt;
                        ped.yaw = Math.atan2(dx, dz);
                        ped.walkPhase = (ped.walkPhase || 0) + sp * dt * 2.4;
                    }
                }
            }
            // v4.201 GTA7 traffic impacts: fastest car within PED_REACH 2.4 —
            // gib >=9 m/s, shove >=2 m/s; traffic hits score no heat.
            if (!ped.state.dead) {
                let best = null;
                for (const tv of this.game.aiTrafficSystem?.vehicles || []) {
                    const tm = tv?.mesh;
                    if (!tm?.position) continue;
                    const tsp = Math.hypot(tv._vx || 0, tv._vz || 0);
                    if (tsp < 2) continue;
                    if (Math.hypot(tm.position.x - ped.state.pos.x, tm.position.z - ped.state.pos.z) < 2.4 && (!best || tsp > best.speed)) {
                        best = { speed: tsp, vx: tv._vx || 0, vz: tv._vz || 0 };
                    }
                }
                if (best && best.speed >= 9) {
                    ped.state.dead = true; ped._respawnT = 3.5; ped._shoveT = 0;
                    try { this.game.goreSystem?.createBloodSplatter?.(new THREE.Vector3(ped.state.pos.x, 1, ped.state.pos.z), best.speed, 2); } catch (e) { /* ignore */ }
                    this._debrisBurst(ped.state.pos.x, ped.state.pos.z, ped.colorHex || 0xcccccc, best.vx, best.vz); // v4.204
                } else if (best && !(ped._shoveT > 0)) {
                    ped._shoveT = 1.6; ped._vx = best.vx * 0.5; ped._vz = best.vz * 0.5; ped._vy = 2.5; ped._y = 0; ped._tumble = 0; // v4.203 GTA7 shove()
                }
            }
            // v4.199 GTA7 run-over by PLAYER vehicle: gib >=9 m/s, shove >=2 m/s
            if (!ped.state.dead && threatSpeed >= 2 && this.player?.isInVehicle) {
                const vd = Math.hypot(playerPos.x - ped.state.pos.x, playerPos.z - ped.state.pos.z);
                if (vd < 2.4) { // GTA7 PED_REACH = CAR_RADIUS 1.9 + 0.5
                    if (threatSpeed >= 9) {
                        ped.state.dead = true; ped._respawnT = 3.5; ped._shoveT = 0;
                        try { this.game.goreSystem?.createBloodSplatter?.(new THREE.Vector3(ped.state.pos.x, 1, ped.state.pos.z), threatSpeed, 2); } catch (e) { /* ignore */ }
                        this._debrisBurst(ped.state.pos.x, ped.state.pos.z, ped.colorHex || 0xcccccc, threat.vx, threat.vz); // v4.204
                        try { this.game.wantedSystem?.commitCrime?.('hit_ped', 1); } catch (e) { /* ignore */ } // GTA7 CRIME_HEAT 16
                    } else if (!(ped._shoveT > 0)) {
                        ped._shoveT = 1.6; ped._vx = threat.vx * 0.5; ped._vz = threat.vz * 0.5; ped._vy = 2.5; ped._y = 0; ped._tumble = 0; // v4.203 GTA7 shove()
                    }
                }
            }
            // S5: drive the tevy walker (if attached) from the same state;
            // its capsule instances are zero-scaled below.
            // v4.02: GLB walker visible only within 400m (mixer 260m);
            // beyond that the instanced capsule resumes (1 draw call for
            // all far peds) instead of a frozen multi-mesh GLB per ped.
            let gltfNear = false;
            if (ped._gltf) {
                const g = ped._gltf.group;
                g.position.set(ped.state.pos.x, ped._y || 0, ped.state.pos.z); // v4.203 shove arc
                g.rotation.y = ped.yaw || 0;
                g.rotation.x = ped._tumble || 0; // v4.203 tumble
                const s = ped.scaleVal || 1;
                g.scale.set(s, s, s);
                gltfNear = pdToPlayer < 400 && !ped.state.dead; // v4.199 gibbed peds hide
                g.visible = gltfNear;
                if (ped._gltf.walkAction) {
                    ped._gltf.walkAction.timeScale = THREE.MathUtils.clamp((ped.speed || 1.4) * 0.75, 0.6, 1.8);
                }
                // Distance gate: far walkers freeze (offscreen anyway).
                if (pdToPlayer < 260) {
                    try { ped._gltf.mixer?.update(dt); } catch (e) { /* ignore */ }
                }
                // v4.358 ART: evict GLB walker after 2s beyond 600m -
                // detach from scene + stop mixer so far peds cost zero
                // scene-graph / update work (capsule carries them).
                // Shared geometry/materials come from the loadPerson cache
                // and are NOT disposed; _gltfTried cleared so it re-attaches
                // on approach (cache hit - instant).
                if (pdToPlayer > 600) {
                    ped._gltfFarT = (ped._gltfFarT || 0) + dt;
                    if (ped._gltfFarT > 2) {
                        ped._gltfFarT = 0;
                        try { ped._gltf.walkAction?.stop?.(); ped._gltf.mixer?.stopAllAction?.(); } catch (e) { /* ignore */ }
                        try { this.scene.remove(g); } catch (e) { /* ignore */ }
                        ped._gltf = null;
                        ped._gltfTried = false;
                    }
                } else {
                    ped._gltfFarT = 0;
                }
            }
            const bob = Math.abs(Math.sin(t + ped.phase)) * 0.08;
            // Hide the capsule/head/arm instances while a NEARBY tevy
            // walker carries the ped (zero scale); far peds fall back to
            // the instanced capsule (v4.02) — never both, never neither.
            const capsuleScale = ped.state.dead ? 0 : (ped._gltf && gltfNear) ? 0 : (ped.scaleVal || 1); // v4.199
            this._pedDummy.rotation.set(ped._tumble || 0, ped.yaw || 0, 0); // v4.203 tumble (YXZ order set at spawn)
            this._pedDummy.scale.set(capsuleScale, capsuleScale, capsuleScale);
            const tremble = ped.scared ? Math.sin((ped.walkPhase || 0) * 9 + ped.phase) * 0.03 : 0; // v4.199 GTA7 render tremble
            this._pedDummy.position.set(ped.state.pos.x + tremble, 0.95 + bob + (ped._y || 0), ped.state.pos.z);
            this._pedDummy.updateMatrix();
            this.pedBodies.setMatrixAt(i, this._pedDummy.matrix);
            this._pedDummy.position.y = 1.82 + bob + (ped._y || 0); // v4.203
            this._pedDummy.updateMatrix();
            this.pedHeads.setMatrixAt(i, this._pedDummy.matrix);
            // Cap on the head (v2.52); zero-scaled for hatless peds and
            // for peds carried by a NEARBY tevy GLB walker (own head).
            if (this.pedHats) {
                const hatScale = (ped.hasHat && !ped.state.dead && !(ped._gltf && gltfNear)) ? (ped.scaleVal || 1) : 0; // v4.199
                this._pedDummy.position.set(ped.state.pos.x, 2.04 + bob + (ped._y || 0), ped.state.pos.z); // v4.203
                this._pedDummy.scale.set(hatScale, hatScale, hatScale);
                this._pedDummy.updateMatrix();
                this.pedHats.setMatrixAt(i, this._pedDummy.matrix);
            }
            // Swinging arms (opposite phase per side, yaw-aligned to heading)
            const yaw = ped.yaw || 0;
            const rx = Math.cos(yaw), rz = -Math.sin(yaw);
            const swing = Math.sin(ped.walkPhase || 0) * 0.5;
            for (const side of [-1, 1]) {
                this._pedDummy.position.set(
                    ped.state.pos.x + rx * 0.42 * side,
                    1.22 + bob,
                    ped.state.pos.z + rz * 0.42 * side
                );
                const armSwing = side > 0
                  ? pedIdleArmFor(ped.idleKind || (ped.phonePose ? 'phone' : 'walk'), this._simNowMs / 1000, -swing)
                  : (side < 0 ? swing : -swing);
                this._pedDummy.rotation.set(armSwing, yaw, 0);
                this._pedDummy.scale.set(capsuleScale, capsuleScale, capsuleScale);
                this._pedDummy.updateMatrix();
                this.pedArms.setMatrixAt(i * 2 + (side < 0 ? 0 : 1), this._pedDummy.matrix);
            }
            this._pedDummy.rotation.set(0, 0, 0);
        });
        this._updateDebris(dt); // v4.204 debris cubes
        this.pedBodies.instanceMatrix.needsUpdate = true;
        this.pedHeads.instanceMatrix.needsUpdate = true;
        if (this.pedArms) this.pedArms.instanceMatrix.needsUpdate = true;
        if (this.pedHats) this.pedHats.instanceMatrix.needsUpdate = true;
    }

    /* ---------------- DOM: phone + profile chip ---------------- */

    createDOM() {
        const btn = document.createElement('button');
        btn.id = 'sg-phone-btn';
        btn.className = 'sg-phone-btn';
        btn.title = 'Phone';
        btn.textContent = '📱';
        btn.style.cssText = 'position:fixed;right:calc(14px + env(safe-area-inset-right));bottom:calc(230px + env(safe-area-inset-bottom));z-index:1004;width:52px;height:52px;border-radius:50%;border:1px solid rgba(255,255,255,.28);background:linear-gradient(180deg,rgba(30,44,62,.94),rgba(8,14,24,.94));box-shadow:0 6px 18px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.16);color:#fff;font-size:24px;cursor:pointer;';
        btn.addEventListener('click', () => this._togglePhone()); // v4.186
        document.body.appendChild(btn);
        this.phoneBtn = btn;

        const panel = document.createElement('div');
        panel.id = 'sg-phone-panel';
        panel.className = 'ss-panel sg-phone-panel';
        panel.style.cssText = 'position:fixed;right:calc(14px + env(safe-area-inset-right));top:50%;transform:translateY(-50%);z-index:1005;width:min(340px,calc(100vw - 28px));max-height:84vh;overflow:auto;padding:14px;border:1px solid rgba(255,255,255,.18);border-radius:22px;background:linear-gradient(180deg,rgba(13,22,34,.97),rgba(5,9,16,.97));box-shadow:0 16px 40px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.09);color:#eef4fb;font:13px/1.5 Arial,Helvetica,sans-serif;display:none;';
        document.body.appendChild(panel);
        this.phonePanel = panel;

        const chip = document.createElement('div');
        chip.id = 'gta-vi-profile';
        chip.className = 'ss-panel';
        chip.style.cssText = 'position:fixed;left:calc(16px + env(safe-area-inset-left));top:calc(68px + env(safe-area-inset-top));z-index:1002;width:208px;padding:10px 12px;border:1px solid rgba(255,255,255,.14);border-radius:10px;background:rgba(6,12,20,.82);color:#eef4fb;font-family:Arial,Helvetica,sans-serif;pointer-events:none;';
        chip.innerHTML = `<div style="font-size:10px;letter-spacing:.04em;white-space:nowrap;color:#9fb2c8">CRIMINAL PROFILE · <span id="gta-vi-tier" style="font-weight:bold;color:#eef4fb">Hardened</span></div>
            <div style="font-size:10px;color:#f2c94c;margin-top:6px">FOCUS <span id="gta-vi-focus-pct">30%</span></div>
            <div style="height:6px;background:rgba(255,255,255,.12);border-radius:3px;overflow:hidden;margin-top:2px"><div id="gta-vi-focus" style="height:100%;width:30%;background:#f2c94c"></div></div>
            <div style="font-size:12px;margin-top:6px">👜 Loot bag: SGD <span id="gta-vi-loot">0</span></div>
            <div id="gta-vi-copscan" style="font-size:12px;color:#8fd0ff"></div>`;
        document.body.appendChild(chip);
        this.chipEl = chip;
        this.chip = {
            tier: chip.querySelector('#gta-vi-tier'),
            focus: chip.querySelector('#gta-vi-focus'),
            focusPct: chip.querySelector('#gta-vi-focus-pct'),
            loot: chip.querySelector('#gta-vi-loot'),
            copscan: chip.querySelector('#gta-vi-copscan'),
        };
    }

    _panel(title, bodyHtml) {
        this.phonePanel.innerHTML = `<div class="sg-phone-status" aria-hidden="true"><span class="sg-pips"><i></i><i></i><i></i><i></i></span><span class="sg-battery"></span></div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,.1)">
            <strong style="color:#eef4fb;font-size:16px;font-weight:800">${title}</strong>
            <span style="display:flex;gap:6px;flex:0 0 auto"><button data-back style="background:rgba(255,255,255,.06);color:#eef4fb;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer">⬅ Apps</button>
            <button data-close style="background:rgba(224,49,49,.16);color:#ffb4ac;border:1px solid rgba(255,90,82,.45);border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer">Close ✕</button></span></div>${bodyHtml}`;
        this.phonePanel.style.display = 'block';
        this.phonePanel.querySelector('[data-close]').addEventListener('click', () => { this.phonePanel.style.display = 'none'; }); // v4.186
        this.phonePanel.querySelector('[data-back]').addEventListener('click', () => this._renderPhoneHome());
        this.phonePanel.querySelectorAll('button:not([data-close]):not([data-back])').forEach(b => {
            b.style.cssText = 'display:block;width:100%;text-align:left;margin:0 0 8px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#eef4fb;cursor:pointer;font:inherit;font-size:13px;line-height:1.45;';
        });
        return (sel, fn) => this.phonePanel.querySelectorAll(sel).forEach(el => el.addEventListener('click', () => fn(el))); // v4.186
    }

    _togglePhone() {
        if (this.phonePanel.style.display === 'block') this.phonePanel.style.display = 'none';
        else this._renderPhoneHome();
    }

    _renderPhoneHome() {
        const apps = [
            ['📡 WAiNK', 'scan', 'Scan nearby vehicles'],
            ['🏦 BuckMe', 'bank', 'Banking (death-proof money)'],
            ['🚖 RydeMe', 'ride', 'Paid rides across Singapore'],
            ['🛵 Scooter Bros', 'deliver', 'Deliver your registered cars'],
            ['🏠 SG Real Estate', 'estate', 'Buy garages'],
            ['📸 Snapmatic', 'feed', 'Social feed & tips'],
            ['🚓 Cop Scanner', 'cop', this.plugins.copScanner ? (this.plugins.copScannerOn ? 'Plugin ON' : 'Plugin OFF') : 'Plugin — buy SGD 250'],
            ['🤝 Fence', 'fence', `Sell loot bag (SGD ${this.lootBag})`],
            ['📻 Radio SG', 'radio', 'Generative synth stations'],
            ['🧩 Mod Packs', 'mods', 'Data-only radio & job packs'],
            ['🇸🇬 SG 2026 Data', 'sgdata', 'Verified figures + dates'],
            ['🎨 Graphics', 'graphics', 'Classic lighting · controls · resolution'],
            ['🌦 Weather & Time', 'weather', 'Force rain · set time of day'],
            ['☁️ Cloud Save', 'cloud', 'Export / import save code'],
            ['🏋️ Fitness', 'fitness', 'Profile, Focus, strengths'],
            ['🎯 Missions', 'missions', `Story chain ${this._missionsDone || 0}/149`],
            ['🎬 Mission Studio', 'studio', 'Create & run your own jobs (DYOM-style)'],
            ['💼 Business', 'business', `Passive income · earned SGD ${Math.floor(this._bizEarnings || 0)}`],
            ['💘 Dates', 'dates', 'Girlfriends & dating'],
            ['🎡 Activities', 'act', 'Everything to do in the city'],
        ];
        const body = `<div class="sg-app-grid">${apps.map(([label, key, sub]) => `<button data-app="${key}" class="sg-app"><span class="sg-app-label">${label}</span><span class="sg-app-sub">${sub}</span></button>`).join('')}</div>`
            + `<div class="sg-phone-wallet">Wallet: SGD ${Math.floor(this.player?.money || 0)} · Bank: SGD ${this.bank.checking} · Savings: SGD ${this.bank.savings}</div>`
            + (() => {
                const t = SingaporeCurrentState.transport; // v4.255 verified 9 Dec 2026 / 12 Dec 2026
                return `<div class="sg-phone-footnote">SG 2026 · COE A SGD ${t.coe_category_a.toLocaleString('en-SG')} · B ${t.coe_category_b.toLocaleString('en-SG')} · 95 RON SGD ${t.petrol_95_per_litre.toFixed(2)}/L</div>`;
            })();
        const bind = this._panel('📱 SG Phone', body);
        bind('[data-app]', (el) => {
            const k = el.dataset.app;
            if (k === 'scan') this._renderWaink();
            else if (k === 'bank') this._renderBank();
            else if (k === 'ride') this._renderRide();
            else if (k === 'deliver') this._renderDelivery();
            else if (k === 'estate') this._renderEstate();
            else if (k === 'feed') this._renderFeed();
            else if (k === 'cop') this._renderCopScanner();
            else if (k === 'fence') this._renderFence();
            else if (k === 'radio') this._renderRadio();
            else if (k === 'mods') this._renderMods();
            else if (k === 'sgdata') this._renderSGData();
            else if (k === 'graphics') this._renderGraphics();
            else if (k === 'weather') this._renderWeather();
            else if (k === 'cloud') this._renderCloudSave();
            else if (k === 'fitness') this._renderFitness();
            else if (k === 'missions') this._renderMissions();
            else if (k === 'studio') this._renderStudio();
            else if (k === 'business') this._renderBusiness();
            else if (k === 'dates') this._renderDates();
            else if (k === 'act') this._renderActivities();
        });
    }

    _renderDates(msg = '') {
        const sys = this.game.girlfriendsSystem;
        if (!sys) return;
        const rows = GIRLFRIENDS.map((g) => {
            const aff = sys.affectionOf(g.id);
            const tier = tierFor(aff);
            const actions = Object.entries(DATE_ACTIONS).map(([key, a]) => `<button data-date="${g.id}:${key}">${a.icon} ${a.label}${a.cost ? ` · SGD ${a.cost}` : ' · free'} · +${actionGain(g.id, key)}</button>`).join('');
            return `<div style="margin-bottom:12px">
                <b>${g.icon} ${g.name}</b>${sys.isGirlfriend(g.id) ? ' 💞' : ''} · ${aff}/${AFFECTION_MAX} · likes <b>${g.likes}</b>${tier ? ` · ${tier.label}` : ''}
                <div style="height:6px;background:rgba(255,255,255,.1);border-radius:3px;overflow:hidden;margin:4px 0 6px"><div style="height:100%;width:${aff}%;background:#ec4899"></div></div>
                ${actions}
            </div>`;
        }).join('');
        const bind = this._panel('💘 Dates', `<div style="margin-bottom:8px">Gifts and dates raise affection. Every tier pays once; 100 makes it official.</div>${rows}<div style="color:#fde68a">${msg}</div>`);
        bind('[data-date]', (el) => {
            const [id, action] = el.dataset.date.split(':');
            const a = DATE_ACTIONS[action];
            const canPay = a.cost === 0 || this._payWallet(a.cost);
            const res = sys.applyAction(id, action, canPay);
            if (!res) return this._renderDates(a.cost ? 'Not enough cash.' : 'She is already smitten.');
            for (const r of res.rewards) {
                this.player.money = (this.player.money || 0) + r.cash;
                this._notify('💘 DATE MILESTONE', `${r.label} · +SGD ${r.cash}`);
            }
            this._save();
            return this._renderDates(`+${res.gain} affection.`);
        });
    }

    _renderActivities(msg = '') {
        const jobs = Object.values(SIDE_JOBS).map((j) => `${j.icon} ${j.label} <span style="color:#9fb2c8">(${j.vehicles[0]})</span>`).join('<br>');
        const school = this.game.missionSystem?.missions?.filter((m) => m.type === 'Driving School' || m.type === 'Flight School' || m.type === 'Bike School' || m.type === 'Triathlon') || [];
        const schoolRows = school.map((m) => `🎓 ${m.title}`).join('<br>') || '🎓 none';
        const gym = this.game.gymSystem;
        const gymStats = gym ? `Muscle ${Math.round(gym.stats.muscle)} · Fat ${Math.round(gym.stats.fat)} · Stamina ${Math.round(gym.stats.stamina)}` : 'gym closed';
        const gymRows = Object.entries(GYM_EXERCISES).map(([id, ex]) => {
            const cd = gym ? gym.cooldownLeft(id) : 0;
            return `<button data-gym="${id}"${cd > 0 ? ' disabled' : ''}>${ex.label}${cd > 0 ? ` (${Math.ceil(cd)}s)` : ''}</button>`;
        }).join(' ');
        const exp = this.game.carExportSystem;
        const expProg = exp ? exportProgress(exp.delivered) : null;
        const expNext = exp ? nextWanted(exp.delivered) : null;
        let breakdownOn = false;
        try { breakdownOn = typeof localStorage !== 'undefined' && localStorage.getItem('sg-perf-breakdown') === '1'; } catch (e) { /* ignore */ }
        let liveWeatherOn = false;
        try { liveWeatherOn = typeof localStorage !== 'undefined' && localStorage.getItem('sg-live-weather') === '1'; } catch (e) { /* ignore */ }
        let hudScale = 'normal';
        try { hudScale = (typeof localStorage !== 'undefined' && localStorage.getItem('sg-hud-scale')) || 'normal'; } catch (e) { /* ignore */ }
        const saveSlot = this.game.saveSystem?.saveSlot || 1;
        const attrs = this.game.attributeSystem;
        const bootStash = this.game.combatSystem?.vehicleStash?.() || null;
        const inVehicle = !!this.game.player?.currentVehicle;
        let contrastMode = 'normal';
        try { contrastMode = (typeof localStorage !== 'undefined' && localStorage.getItem('sg-contrast')) || 'normal'; } catch (e) { /* ignore */ }
        let colorblindOn = false;
        try { colorblindOn = typeof localStorage !== 'undefined' && localStorage.getItem('sg-colorblind') === '1'; } catch (e) { /* ignore */ }
        const stunts = this.game.stuntSystem;
        const stuntProg = stunts ? stuntProgress(stunts.done) : null;
        const stuntNext = stunts ? nextStunt(stunts.done) : null;
        const stadium = this.game.stadiumSystem;
        const stadiumRows = Object.entries(STADIUM_EVENTS).map(([id, ev]) => `<button data-stadium="${id}">${ev.label}</button>${stadium?.bests[id] ? ` best ${(stadium.bests[id] / 1000).toFixed(1)}s` : ''}`).join(' ');
        const cheatRows = Object.entries(CHEATS).map(([id, c]) => `<button data-cheat="${id}">${c.label}</button>`).join(' ');
        const body = `<div style="margin-bottom:10px"><b>🚗 Vehicle side jobs</b> - get into the matching vehicle:<br>${jobs}</div>
            <div style="margin-bottom:10px"><b>${schoolRows}</b><br><span style="color:#9fb2c8">Start markers glow in the city; see the Missions list.</span></div>
            <div style="margin-bottom:10px"><b>🏋️ Fitness Corner</b> - ${gymStats}<br>${gymRows}</div>
            <div style="margin-bottom:10px"><b>📦 Jurong Export Yard</b> - ${expProg ? `${expProg.done}/${expProg.total} vehicles shipped (${expProg.pct}%)${expNext ? ` · next: ${expNext.type}` : ' · all done'}` : 'closed'}<br><span style="color:#9fb2c8">Drive a wanted car into the yard ring; pay per car + list bonus.</span></div>
            <div style="margin-bottom:10px"><b>🪂 Stunt jumps</b> - ${stuntProg ? `${stuntProg.done}/${stuntProg.total} (${stuntProg.pct}%)${stuntNext ? ` · next pad: ${stuntNext.label}` : ' · all landed'}` : 'closed'}<br><span style="color:#9fb2c8">Hit the cyan pad fast in a vehicle, fly, land far.</span></div>
            <div style="margin-bottom:10px"><b>🏟️ Kallang Stadium</b> - ${stadiumRows}<br><span style="color:#9fb2c8">Bring the listed vehicle type; medal payouts by time.</span></div>
            <div style="margin-bottom:10px"><b>💾 Save file</b> - yours to keep:
                <button data-save-export="1">⬇ Export</button>
                <label style="display:inline-block;padding:6px 10px;border:1px solid rgba(255,255,255,.25);border-radius:8px;cursor:pointer">⬆ Import<input type="file" data-save-import="1" accept="application/json,.json" style="display:none"></label>
            </div>
            <div style="margin-bottom:10px"><b>🗂️ Save slot</b> - ${[1, 2, 3].map((n) => `<button data-saveslot="${n}"${n === saveSlot ? ' disabled' : ''}>${n}</button>`).join(' ')} <span style="color:#9fb2c8">(slot ${saveSlot} active; reload to apply a switch)</span></div>
            <div style="margin-bottom:10px"><b>🎮 Cheats</b> - classic codes:<br>${cheatRows}</div>
            <div style="margin-bottom:10px"><b>⚡ Perf breakdown</b> - ${breakdownOn ? 'ON' : 'off'} <button data-perfbreakdown="1">${breakdownOn ? 'Turn off' : 'Turn on'}</button><br><span style="color:#9fb2c8">?perfbreakdown=1 also works. The device report gains per-subsystem timings; reload to apply.</span></div>
            <div style="margin-bottom:10px"><b>🌦️ Live Singapore weather</b> - ${liveWeatherOn ? 'ON' : 'off'} <button data-liveweather="1">${liveWeatherOn ? 'Turn off' : 'Turn on'}</button><br><span style="color:#9fb2c8">Real rain + haze from data.gov.sg; reload to apply.</span></div>
            <div style="margin-bottom:10px"><b>🔠 HUD size</b> - ${hudScale} <button data-hudscale="1">Cycle (normal → large → huge)</button><br><span style="color:#9fb2c8">Scales every panel for readability.</span></div>
            <div style="margin-bottom:10px"><b>◐ High contrast</b> - ${contrastMode} <button data-contrast="1">Toggle</button><br><span style="color:#9fb2c8">Solid black panels, white text and borders.</span></div>
            <div style="margin-bottom:10px"><b>👁️ Colorblind-safe markers</b> - ${colorblindOn ? 'ON' : 'off'} <button data-colorblind="1">Toggle</button><br><span style="color:#9fb2c8">Snaps marker colors to the Okabe-Ito palette.</span></div>
            <div style="margin-bottom:10px"><b>🏀 Basketball court</b> <button data-hoop="1">Play</button> <span style="color:#9fb2c8">- time the meter to the ring</span></div>
            <div style="margin-bottom:10px"><b>🎳 Bowling</b> <button data-bowl="1">Play</button> <span style="color:#9fb2c8">- aim, then power</span></div>
            <div style="margin-bottom:10px"><b>🎤 Karaoke</b> <button data-karaoke="1">Play</button> <span style="color:#9fb2c8">- tap on the beat</span></div>
            <div style="margin-bottom:10px"><b>🎱 Pool</b> <button data-pool="1">Play</button> <span style="color:#9fb2c8">- aim, power, break</span></div>
            <div style="margin-bottom:10px"><b>🎖️ Attribute stocks</b> - ${attrs ? attrs.stocks : 0} to spend<br>${attrs ? ATTRIBUTES.map((a) => `<button data-attr="${a}">${ATTRIBUTE_LABELS[a]}</button> (${attrs.ranks[a]})`).join(' · ') : ''}</div>
            <div style="margin-bottom:10px"><b>🎒 Vehicle boot</b> - ${inVehicle ? (bootStash ? (bootStash.length ? bootStash.map((e) => `<button data-boot-take="${e.name}">Take ${e.name} (${e.ammo})</button>`).join(' ') : 'empty') : 'no boot data') : 'get in a vehicle first'}<br><button data-boot-store="1">Store current weapon</button> <span style="color:#9fb2c8">- bikes have no boot; vans hold 4</span></div>
            <div style="margin-bottom:10px"><b>🕵️ Disguises</b> <button data-disguise="1">Open</button> · <b>💻 Hacking</b> <button data-hacking="1">Open</button></div>
            <div style="margin-bottom:10px"><b>🏇 Turf Club SG</b> - bet on six runners<br><b>🏠 HDB Unit</b> - night burglary (noise meter)<br><b>💘 Dates</b> - three girlfriends, tiered rewards</div>
            <div style="margin-bottom:10px"><b>🚀 Jetpack</b> - beside the helipad; hold jump to fly<br><b>🔩 Hydraulics</b> - lowriders: press H or the pad button<br><b>🚔 Impound</b> - busted while driving? Your ride waits at the police lot.</div>
            <div style="margin-bottom:10px"><b>🌺🦪🧲📸 Collectibles</b> - orchids, oysters, horseshoes, snapshots</div>
            <div style="color:#fde68a">${msg}</div>`;
        const bind = this._panel('🎡 City Activities', body);
        bind('[data-gym]', (el) => {
            const res = this.game.gymSystem?.train(el.dataset.gym);
            if (!res) { this._renderActivities('Still catching your breath - wait out the cooldown.'); return; }
            this._save();
            this._renderActivities(`${GYM_EXERCISES[el.dataset.gym].label}: ${res.stat} ${Math.round(res.before)} → ${Math.round(res.after)}`);
        });
        bind('[data-stadium]', (el) => {
            const ev = STADIUM_EVENTS[el.dataset.stadium];
            const ok = this.game.stadiumSystem?.start(el.dataset.stadium);
            this._renderActivities(ok ? `${ev.label} started - reach every checkpoint!` : `${ev.label}: enter one of ${ev.vehicle.join(', ')} first.`);
        });
        bind('[data-cheat]', (el) => {
            const ok = this.game.cheatsSystem?.apply(el.dataset.cheat);
            this._renderActivities(ok ? 'Cheat applied.' : 'Nothing to apply it to.');
        });
        bind('[data-perfbreakdown]', () => {
            try {
                const on = localStorage.getItem('sg-perf-breakdown') === '1';
                localStorage.setItem('sg-perf-breakdown', on ? '0' : '1');
            } catch (e) { /* ignore */ }
            this._renderActivities('Perf breakdown toggled - reload the game to apply.');
        });
        bind('[data-liveweather]', () => {
            try {
                const on = localStorage.getItem('sg-live-weather') === '1';
                localStorage.setItem('sg-live-weather', on ? '0' : '1');
            } catch (e) { /* ignore */ }
            this._renderActivities('Live weather toggled - reload the game to apply.');
        });
        bind('[data-hudscale]', () => {
            let cur = 'normal';
            try { cur = localStorage.getItem('sg-hud-scale') || 'normal'; } catch (e) { /* ignore */ }
            const nx = nextHudScale(cur);
            try { localStorage.setItem('sg-hud-scale', nx); applyHudScale(nx); } catch (e) { /* ignore */ }
            this._renderActivities(`HUD size: ${nx}`);
        });
        bind('[data-contrast]', () => {
            let cur = 'normal';
            try { cur = localStorage.getItem('sg-contrast') || 'normal'; } catch (e) { /* ignore */ }
            const nx = nextContrast(cur);
            try { localStorage.setItem('sg-contrast', nx); applyContrast(nx); } catch (e) { /* ignore */ }
            this._renderActivities(`High contrast: ${nx}`);
        });
        bind('[data-colorblind]', () => {
            let on = false;
            try { on = localStorage.getItem('sg-colorblind') === '1'; localStorage.setItem('sg-colorblind', on ? '0' : '1'); } catch (e) { /* ignore */ }
            this._renderActivities(`Colorblind-safe markers: ${on ? 'off' : 'ON'} (markers re-color as they respawn)`);
        });
        bind('[data-hoop]', () => this._renderCourt());
        bind('[data-bowl]', () => this._renderBowling());
        bind('[data-karaoke]', () => this._renderKaraoke());
        bind('[data-pool]', () => this._renderPool());
        bind('[data-attr]', (el) => {
            const ok = this.game.attributeSystem?.assign?.(el.dataset.attr);
            this._renderActivities(ok ? `Spent a stock on ${el.dataset.attr}.` : 'No stocks to spend - finish missions to earn them.');
        });
        bind('[data-boot-store]', () => {
            const ok = this.game.combatSystem?.stashCurrentWeapon?.();
            this._renderActivities(ok ? 'Weapon stored in the boot.' : 'Nothing storable right now.');
        });
        bind('[data-boot-take]', (el) => {
            const ok = this.game.combatSystem?.withdrawWeapon?.(el.dataset.bootTake);
            this._renderActivities(ok ? `Took the ${el.dataset.bootTake} back.` : 'That gun is gone.');
        });
        bind('[data-disguise]', () => {
            this.game._lazyPending = this.game.loadDisguiseSystem?.()
                .then?.((s) => s.openMenu?.())
                .catch?.(() => {});
        });
        bind('[data-hacking]', () => {
            this.game._lazyPending = this.game.loadSmartNationHacking?.()
                .then?.((s) => s.openHackingMenu?.())
                .catch?.(() => {});
        });
        bind('[data-saveslot]', (el) => {
            const n = this.game.saveSystem?.switchSlot?.(el.dataset.saveslot);
            this._renderActivities(`Save slot ${n} selected - reload the game to apply.`);
        });
        bind('[data-save-export]', () => {
            const data = this.game.saveSystem?.exportPayload?.();
            if (!data) { this._renderActivities('Nothing saved yet.'); return; }
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = 'singapore-streets-save.json';
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            this._renderActivities('Save exported.');
        });
        if (typeof document !== 'undefined') {
            document.querySelector('[data-save-import]')?.addEventListener('change', async (e) => {
                const file = e.target?.files?.[0];
                if (!file) return;
                const ok = this.game.saveSystem?.importPayload?.(await file.text());
                this._renderActivities(ok ? 'Save imported - reload to apply.' : 'That file is not a valid save.');
            });
        }
    }

    /* ---------------- basketball court ---------------- */

    _renderCourt(msg = '') {
        const now = (this._simNowMs || 0) / 1000;
        if (!this._hoop || this._hoop.shots >= HOOP_SHOTS) this._hoop = { startedAt: now, shots: 0, score: 0 };
        const phase = hoopPhase(now - this._hoop.startedAt);
        const body = `<div style="margin-bottom:8px">🏀 Shot ${this._hoop.shots + 1}/${HOOP_SHOTS} · score ${this._hoop.score} · meter ${(phase * 100).toFixed(0)}%</div>
            <div style="position:relative;height:16px;border:1px solid rgba(255,255,255,.2);border-radius:8px;overflow:hidden;margin-bottom:8px;background:rgba(255,255,255,.05)">
                <div style="position:absolute;left:44%;width:12%;top:0;bottom:0;background:rgba(34,197,94,.35)"></div>
                <div style="position:absolute;left:calc(${(phase * 100).toFixed(1)}% - 3px);top:0;bottom:0;width:6px;background:#f2c94c"></div>
            </div>
            <button data-hoop-shoot="1">🏀 Shoot</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏀 Basketball', body);
        bind('[data-hoop-shoot]', () => {
            const ph = hoopPhase(((this._simNowMs || 0) / 1000) - this._hoop.startedAt);
            const pts = shotScoreFor(ph);
            this._hoop.shots++;
            this._hoop.score += pts;
            if (this._hoop.shots >= HOOP_SHOTS) {
                const finalScore = this._hoop.score;
                const prize = hoopPrize(finalScore);
                const grade = hoopGrade(finalScore);
                const p = this.player;
                if (p) p.money = (p.money || 0) + prize;
                this._notify('🏀 COURT RESULT', `${grade} - ${finalScore} pts, SGD ${prize}.`);
                this._save();
                this._hoop = null;
                this._renderCourt(`Final: ${grade} · ${finalScore} pts · SGD ${prize}. Tap Shoot to run it back.`);
            } else {
                this._renderCourt(`${pts === 3 ? '🏀 SWISH' : pts === 2 ? '✓ clean' : pts === 1 ? '● rim in' : '✗ brick'} +${pts} at ${(ph * 100).toFixed(0)}%`);
            }
        });
    }

    /* ---------------- bowling ---------------- */

    _renderBowling(msg = '') {
        const now = (this._simNowMs || 0) / 1000;
        if (!this._bowl || this._bowl.frames.length >= BOWLING_FRAMES) this._bowl = { startedAt: now, stage: 'aim', aim: null, frames: [] };
        const b = this._bowl;
        const phase = ((now - b.startedAt) / BOWLING_METER_SECONDS) % 1;
        const value = b.stage === 'aim' ? aimFrom(phase) : powerFrom(phase);
        const pct = (b.stage === 'aim' ? (value + 1) / 2 : value) * 100;
        const body = `<div style="margin-bottom:8px">🎳 Frame ${b.frames.length + 1}/${BOWLING_FRAMES} · total ${bowlingScore(b.frames)} · ${b.stage === 'aim' ? `aim ${(value * 100).toFixed(0)}%` : `power ${(value * 100).toFixed(0)}%`}${b.aim !== null ? ` · aim locked ${(b.aim * 100).toFixed(0)}%` : ''}</div>
            <div style="position:relative;height:16px;border:1px solid rgba(255,255,255,.2);border-radius:8px;overflow:hidden;margin-bottom:8px;background:rgba(255,255,255,.05)">
                <div style="position:absolute;left:calc(${pct.toFixed(1)}% - 3px);top:0;bottom:0;width:6px;background:#f2c94c"></div>
            </div>
            <button data-bowl-action="1">${b.stage === 'aim' ? '🎯 Set aim' : '🎳 Roll'}</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎳 Bowling', body);
        bind('[data-bowl-action]', () => {
            const now2 = (this._simNowMs || 0) / 1000;
            const ph = ((now2 - b.startedAt) / BOWLING_METER_SECONDS) % 1;
            if (b.stage === 'aim') {
                b.aim = aimFrom(ph);
                b.stage = 'power';
                b.startedAt = now2;
                this._renderBowling('Aim locked - now time the power.');
                return;
            }
            const pins = pinsFor(b.aim ?? 0, powerFrom(ph));
            b.frames.push(pins);
            b.stage = 'aim';
            b.aim = null;
            b.startedAt = now2;
            if (b.frames.length >= BOWLING_FRAMES) {
                const tot = bowlingScore(b.frames);
                const prize = bowlingPrize(tot);
                const p = this.player;
                if (p) p.money = (p.money || 0) + prize;
                this._notify('🎳 BOWLING OVER', `${tot} pins - SGD ${prize}.`);
                this._save();
                this._bowl = null;
                this._renderBowling(`Final: ${tot} pins · SGD ${prize}. Tap to play again.`);
            } else {
                this._renderBowling(pins === 10 ? '🎳 STRIKE!' : `${pins} pin${pins === 1 ? '' : 's'}`);
            }
        });
    }

    /* ---------------- karaoke ---------------- */

    _renderKaraoke(msg = '') {
        const now = (this._simNowMs || 0) / 1000;
        if (!this._karaoke) this._karaoke = { notes: karaokeNotes(16), i: 0, startedAt: now, total: 0 };
        const k = this._karaoke;
        const next = k.notes[k.i];
        const remain = next ? Math.round((next.at - (now - k.startedAt)) * 10) / 10 : 0;
        const body = `<div style="margin-bottom:8px">🎤 Note ${Math.min(k.i + 1, k.notes.length)}/${k.notes.length} · score ${k.total} · ${next ? (remain >= 0 ? `next in ${remain}s` : `late by ${-remain}s`) : 'done'}</div>
            <button data-karaoke-sing="1">🎤 Sing</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎤 Karaoke', body);
        bind('[data-karaoke-sing]', () => {
            const now2 = (this._simNowMs || 0) / 1000;
            const note = k.notes[k.i];
            if (!note) { this._karaoke = null; this._renderKaraoke('Song over - tap Sing to start again.'); return; }
            const j = judgeNote(now2 - k.startedAt - note.at);
            const total = k.total + j.points;
            const i = k.i + 1;
            if (i >= k.notes.length) {
                const prize = karaokePrize(total);
                const p = this.player;
                if (p) p.money = (p.money || 0) + prize;
                this._notify('🎤 KARAOKE', `${total} points - SGD ${prize}.`);
                this._save();
                this._karaoke = null;
                this._renderKaraoke(`Final: ${total} points · SGD ${prize}. Tap Sing to run it back.`);
            } else {
                k.total = total;
                k.i = i;
                this._renderKaraoke(`${j.grade} +${j.points}`);
            }
        });
    }

    /* ---------------- pool hall ---------------- */

    _renderPool(msg = '') {
        const now = (this._simNowMs || 0) / 1000;
        if (!this._pool) this._pool = { balls: createPoolBalls(), startedAt: now, stage: 'aim', angle: 0, shots: 0, potted: 0 };
        const p = this._pool;
        const phase = ((now - p.startedAt) / 1.2) % 1;
        const angle = p.stage === 'aim' ? phase * Math.PI * 2 : p.angle;
        const power = p.stage === 'power' ? phase : 0;
        const dots = p.balls.filter((b) => !b.potted).map((b) => `<div style="position:absolute;left:${Math.round(b.x)}px;top:${Math.round(b.z)}px;width:10px;height:10px;border-radius:50%;background:${b.id === 0 ? '#f8fafc' : '#f59e0b'};transform:translate(-50%,-50%);box-shadow:0 0 2px #000"></div>`).join('');
        const cue = p.balls[0];
        const aimLine = cue && !cue.potted ? `<div style="position:absolute;left:${Math.round(cue.x)}px;top:${Math.round(cue.z)}px;width:26px;height:1px;background:#8fd0ff;transform-origin:0 50%;transform:rotate(${Math.round((angle * 180) / Math.PI)}deg)"></div>` : '';
        const body = `<div style="margin-bottom:8px">🎱 Shot ${p.shots + 1}/${POOL_SHOTS} · potted ${p.potted} · ${p.stage === 'aim' ? `aim ${Math.round((angle * 180) / Math.PI)}°` : `power ${Math.round(power * 100)}%`}</div>
            <div style="position:relative;width:${POOL_TABLE.w}px;height:${POOL_TABLE.h}px;max-width:100%;background:rgba(16,88,52,.65);border:2px solid #6b4f2a;border-radius:12px;overflow:hidden">${dots}${aimLine}</div>
            <div style="margin-top:8px"><button data-pool-action="1">${p.stage === 'aim' ? '🎯 Lock aim' : '🎱 Break'}</button></div>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎱 Pool Hall', body);
        bind('[data-pool-action]', () => {
            const now2 = (this._simNowMs || 0) / 1000;
            const ph = ((now2 - p.startedAt) / 1.2) % 1;
            if (p.stage === 'aim') {
                p.angle = ph * Math.PI * 2;
                p.stage = 'power';
                p.startedAt = now2;
                this._renderPool('Aim locked - set the power.');
                return;
            }
            const pw = Math.max(0.1, ph);
            const cueBall = p.balls[0];
            if (cueBall && !cueBall.potted) {
                cueBall.vx = Math.cos(p.angle) * pw * 260;
                cueBall.vz = Math.sin(p.angle) * pw * 260;
            }
            const hit = simulateShot(p.balls);
            p.potted += hit.filter((id) => id !== 0).length;
            p.shots++;
            p.stage = 'aim';
            p.startedAt = now2;
            if (p.shots >= POOL_SHOTS) {
                const prize = poolPrize(p.potted);
                const pl = this.player;
                if (pl) pl.money = (pl.money || 0) + prize;
                this._notify('🎱 POOL OVER', `${p.potted} balls potted - SGD ${prize}.`);
                this._save();
                this._pool = null;
                this._renderPool(`Final: ${p.potted} potted · SGD ${prize}. Tap to rack again.`);
            } else {
                this._renderPool(hit.length ? `Potted ${hit.join(', ')}!` : 'No pot - line it up again.');
            }
        });
    }

    _renderWaink(result = '') {
        const body = `<button data-scan="1">📡 Scan nearest vehicle</button>
            <button data-cloner="1">${this.plugins.keyCloner ? '🔑 Key Cloner installed ✓' : '🔑 Buy Key Cloner plugin — SGD 800 (unlock quietly)'}</button>
            <div style="color:#fde68a;margin-top:8px;white-space:pre-wrap">${result}</div>`;
        const bind = this._panel('📡 WAiNK Scanner', body);
        bind('[data-scan]', () => {
            const found = this._nearestVehicle(20);
            if (!found) { this._renderWaink('No vehicle within 20 m.'); return; }
            const a = this._assignAttrs(found.vehicle);
            this.stats.vehiclesScanned++;
            const txt = `${a.type} — value SGD ${a.value}\n`
                + `🔒 ${a.locked ? 'Locked' : 'Unlocked'}${a.alarm ? ' · Alarm fitted' : ''}\n`
                + `📡 Tracker: ${a.registered ? 'registered (yours)' : a.tracker}\n`
                + `Distance: ${Math.round(found.distance)} m\n`
                + (a.registered ? '✓ Registered in your name.' : '');
            this._renderWaink(txt);
        });
        bind('[data-cloner]', () => {
            if (this.plugins.keyCloner) { this._renderWaink('Key Cloner already installed.'); return; }
            if (!this._payWallet(800)) { this._renderWaink('Need SGD 800 for the Key Cloner.'); return; }
            this.plugins.keyCloner = true;
            this._notify('🔑 KEY CLONER', 'Locked cars now open quietly (trackers still alert).');
            this._save();
            this._renderWaink('Key Cloner installed ✓');
        });
    }

    _renderBank(msg = '') {
        const b = this.bank;
        const p = this.player;
        const body = `<div style="margin-bottom:6px">Checking: <b>SGD ${b.checking}</b> (limit ${b.limit})<br>Family Savings: <b>SGD ${b.savings}</b> ${b.goalMet ? '· goal met ✓' : ''}<br>Wallet cash: SGD ${Math.floor(p?.money || 0)} (bank money survives WASTED)</div>
            <button data-dep="100">Deposit SGD 100 wallet → checking</button>
            <button data-dep="500">Deposit SGD 500</button>
            <button data-wd="100">Withdraw SGD 100 → wallet</button>
            <button data-save="200">Transfer SGD 200 → Family Savings (locked)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🏦 BuckMe', body);
        bind('[data-dep]', (el) => {
            const amt = Number(el.dataset.dep);
            if ((p.money || 0) < amt) return this._renderBank('Not enough wallet cash.');
            if (b.checking + amt > b.limit) return this._renderBank(`Checking limit is SGD ${b.limit}.`);
            p.money -= amt; b.checking += amt;
            this._save(); this._renderBank(`Deposited SGD ${amt}.`);
        });
        bind('[data-wd]', (el) => {
            const amt = Number(el.dataset.wd);
            if (b.checking < amt) return this._renderBank('Insufficient checking balance.');
            b.checking -= amt; p.money = (p.money || 0) + amt;
            this._save(); this._renderBank(`Withdrew SGD ${amt}.`);
        });
        bind('[data-save]', () => {
            if (b.checking < 200) return this._renderBank('Need SGD 200 in checking first.');
            b.checking -= 200; b.savings += 200;
            let extra = '';
            if (!b.goalMet && b.savings >= 5000) {
                b.goalMet = true; b.savings += 200; b.limit = 100000; b.silver = true;
                extra = ' 🎉 Savings goal met: +SGD 200 interest, Silver Checking (SGD 100k limit)!';
            }
            this._save(); this._renderBank(`Moved SGD 200 to savings.${extra}`);
        });
    }

    _renderRide(msg = '') {
        // v4.253 GTA VI RydeMe parity: booking -> in-ride screen with Talk,
        // Hurry Up (SGD 5) and Skip Journey (SGD 100), plus shared rides.
        if (this._ryde) return this._renderRideActive(msg);
        const dests = [
            ['🏠 Safehouse', -20, -20], ['🏥 Hospital', 30, -30], ['✈️ Changi Airport', 200, 0],
            ['🛍️ Orchard', -50, -50], ['🌃 Marina Bay', 0, 50],
        ];
        const rows = `<button data-taxijob="1">🚖 Drive taxi — earn fares (be in a taxi)</button>`
            + dests.map(([name, x, z], i) => {
                const dist = this._dist2D(this._pos(), { x, z });
                const fare = rideFare(dist);
                return `<button data-ride="${i}">🚖 ${name} — SGD ${fare}<br><span style="color:#94a3b8;font-size:11px">${Math.round(dist)} m · shared rides up to 25% off</span></button>`;
            }).join('');
        const bind = this._panel('🚖 RydeMe', `${rows}
            <div style="color:#fde68a;margin-top:6px">${msg || 'Book a ride, then Talk (free), Hurry Up (SGD 5) or Skip Journey (SGD 100).'}</div>
            <div style="color:#94a3b8;font-size:11px;margin-top:4px">Median transport & storage pay: SGD ${SingaporeCurrentState.economy.industry_income_2025.transport_storage.toLocaleString('en-SG')}/mo (MOM 2025)</div>`);
        bind('[data-taxijob]', () => {
            this.phonePanel.style.display = 'none';
            this.startTaxiJob();
        });
        bind('[data-ride]', (el) => this._startRide(...dests[Number(el.dataset.ride)]));
        this._rydeShowingPanel = false;
    }

    _startRide(name, x, z) {
        const dist = this._dist2D(this._pos(), { x, z });
        const shared = sharedRide(Math.random());
        const fare = rideFare(dist, { shared });
        if (!this._payWallet(fare)) return;
        const duration = rideDurationSeconds(dist);
        this._ryde = {
            name, x, z, dist, fare, total: fare, duration, remaining: duration,
            shared, passenger: shared ? pickLine(PASSENGER_LINES, Math.random()) : '',
            talkIdx: 0, panelTick: 0,
        };
        this._renderRide(`Ride booked — ${shared ? 'shared with a passenger. ' : ''}SGD ${fare} paid.`);
    }

    _renderRideActive(msg = '') {
        const r = this._ryde;
        const pct = Math.max(0, Math.min(100, Math.round((1 - r.remaining / r.duration) * 100)));
        const rows = `<div style="color:#7dd3fc;font-size:15px">🚖 To ${r.name}</div>
            <div style="color:#94a3b8;font-size:12px">${r.shared ? `Shared ride · ${r.passenger}` : 'Private ride'} · paid SGD ${r.total}</div>
            <div style="height:10px;background:#0c2a44;border:1px solid #38bdf8;border-radius:6px;margin:8px 0"><div style="height:100%;width:${pct}%;background:#38bdf8;border-radius:5px"></div></div>
            <div style="color:#a8ffb0;font-size:12px">${pct}% · ${Math.ceil(r.remaining)} s to go</div>
            <button data-talk="1">🗣️ Talk to driver — free</button>
            <button data-hurry="1">⏩ Hurry up — SGD ${HURRY_TIP}</button>
            <button data-skip="1">⏭️ Skip journey — SGD ${SKIP_SURCHARGE}</button>
            <div style="color:#fde68a;margin-top:6px">${msg || 'Talk is free; hurry speeds the driver up; skip jumps you there.'}</div>`;
        const bind = this._panel('🚖 RydeMe — in ride', rows);
        bind('[data-talk]', () => this._renderRide(pickLine(DRIVER_LINES, Math.random())));
        bind('[data-hurry]', () => this._hurryRide());
        bind('[data-skip]', () => this._skipRide());
        this._rydeShowingPanel = true;
    }

    _hurryRide() {
        if (!this._ryde) return;
        if (!this._payWallet(HURRY_TIP)) return;
        this._ryde.total += HURRY_TIP;
        this._ryde.remaining = hurryRemaining(this._ryde.remaining, this._ryde.duration);
        if (this._ryde.remaining <= 0) return this._arriveRide();
        this._renderRide(`Hurry up — SGD ${HURRY_TIP} tip. Driver weaving through traffic.`);
    }

    _skipRide() {
        if (!this._ryde) return;
        if (!this._payWallet(SKIP_SURCHARGE)) return;
        this._ryde.total += SKIP_SURCHARGE;
        this._arriveRide('skipped');
    }

    _arriveRide(via = '') {
        const r = this._ryde;
        if (!r) return;
        this._ryde = null;
        const p = this.player;
        if (p?.isInVehicle) { try { p.exitVehicle(); } catch { /* noop */ } }
        p.position.set(r.x, 1, r.z + 3);
        p.velocity?.set?.(0, 0, 0);
        if (p.mesh) p.mesh.position.copy(p.position);
        if (this._rydeShowingPanel) this.phonePanel.style.display = 'none';
        this._rydeShowingPanel = false;
        this._notify('🚖 RYDEME', `${via === 'skipped' ? 'Skipped' : 'Arrived'} at ${r.name}. Total SGD ${r.total}.${r.shared ? ' Passenger thanks you for sharing.' : ''}`);
    }

    _updateRyde(dt) {
        if (!this._ryde) return;
        this._ryde.remaining -= dt;
        if (this._ryde.remaining <= 0) return this._arriveRide();
        this._ryde.panelTick += dt;
        if (this._ryde.panelTick >= 0.5) {
            this._ryde.panelTick = 0;
            if (this._rydeShowingPanel && this.phonePanel.style.display !== 'none') this._renderRideActive();
        }
    }

    /* ---------------- taxi driver job (classic GTA side mission) ---------------- */

    _taxiDestinations() {
        return [
            { name: 'Marina Bay', x: 0, z: 50 }, { name: 'Changi Airport', x: 200, z: 0 },
            { name: 'Orchard', x: -50, z: -50 }, { name: 'Woodlands', x: -100, z: -200 },
            { name: 'Tampines', x: 150, z: -50 }, { name: 'Jurong East', x: -200, z: -100 },
            { name: 'Tengah', x: -190, z: -140 },
        ];
    }

    startTaxiJob() {
        const v = this.player?.currentVehicle;
        const type = String(v?.userData?.type || '');
        if (!this.player?.isInVehicle || !type.toLowerCase().includes('taxi')) {
            this._notify('🚖 TAXI JOB', 'Enter the yellow taxi first, then start the job.');
            return false;
        }
        this._nextTaxiDestination(0);
        return true;
    }

    _nextTaxiDestination(streak) {
        const pos = this._pos();
        const dests = this._taxiDestinations()
            .map(d => ({ ...d, dist: Math.hypot(pos.x - d.x, pos.z - d.z) }))
            .filter(d => d.dist > 70)
            .sort(() => Math.random() - 0.5);
        const dest = dests[0] || this._taxiDestinations()[0];
        const dist0 = Math.hypot(pos.x - dest.x, pos.z - dest.z);
        const fare = Math.round((30 + dist0 * 0.8) * (1 + streak * 0.1));
        this.taxiJob = { dest, fare, streak, remaining: 40 + dist0 / 6 };
        this._clearTaxiMarker();
        const g = new THREE.Group();
        const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(1.4, 1.4, 36, 12, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })
        );
        beam.position.y = 18;
        g.add(beam);
        const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(3, 3, 0.18, 20),
            new THREE.MeshStandardMaterial({ color: 0xffd54a, emissive: 0xffd54a, emissiveIntensity: 0.5 })
        );
        pad.position.y = 0.12;
        g.add(pad);
        g.position.set(dest.x, 0, dest.z);
        this.scene.add(g);
        this.taxiMarker = g;
        this._notify('🚖 TAXI JOB', `Passenger to ${dest.name} — SGD ${fare} on arrival. Beat the timer!`);
    }

    _clearTaxiMarker() {
        if (this.taxiMarker) {
            this.scene.remove(this.taxiMarker);
            this.taxiMarker.traverse((o) => { o.geometry?.dispose?.(); const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) m?.dispose?.(); }); // v4.108: materials too (fresh per marker)
            this.taxiMarker = null;
        }
    }

    _updateTaxiJob(dt) {
        const job = this.taxiJob;
        if (!job) return;
        const p = this.player;
        if (!p?.isInVehicle) return; // timer pauses on foot
        job.remaining -= dt;
        const pos = this._pos();
        const dist = Math.hypot(pos.x - job.dest.x, pos.z - job.dest.z);
        if (dist < 4.5) {
            p.money = (p.money || 0) + job.fare;
            this.stats.taxiFares++;
            this.profile.add(4, 'honest fare');
            this._notify('🚖 FARE PAID', `${job.dest.name} — +SGD ${job.fare}${job.streak > 0 ? ` (streak x${job.streak + 1})` : ''}`);
            this._save();
            this._nextTaxiDestination(job.streak + 1);
            return;
        }
        if (job.remaining <= 0) {
            this._notify('🚖 TAXI JOB', 'Passenger bailed — too slow. Job failed.');
            this.taxiJob = null;
            this._clearTaxiMarker();
        }
    }

    _renderDelivery() {
        const entries = [...this.registeredVehicles.entries()];
        const rows = entries.length
            ? entries.map(([id, v]) => {
                const a = this._assignAttrs(v);
                return `<button data-deliver="${id}">🛵 Deliver ${a.type} here</button>`;
            }).join('')
            : '<div style="color:#fde68a">No registered cars yet. Enter a car, then register it at the tuning shop (yellow pad).</div>';
        const bind = this._panel('🛵 Scooter Bros', rows);
        bind('[data-deliver]', (el) => {
            const v = this.registeredVehicles.get(el.dataset.deliver);
            if (!v) return;
            const pos = this._pos();
            const fee = 100 + Math.round(this._dist2D(pos, v.position) * 0.5);
            if (!this._payWallet(fee)) return;
            v.position.set(pos.x + 4, 0.5, pos.z + 4);
            this._notify('🛵 DELIVERED', `Your car arrived. (-SGD ${fee})`);
            this.phonePanel.style.display = 'none';
        });
    }

    _renderEstate() {
        const rows = this.garageList.map(g => {
            const owned = this.ownedGarages.has(g.id);
            return `<button data-garage="${g.id}">${owned ? '🏠' : '🏷️'} ${g.name} — ${owned ? 'OWNED' : 'SGD ' + g.price}</button>`;
        }).join('');
        const bind = this._panel('🏠 SG Real Estate', rows);
        bind('[data-garage]', (el) => {
            const g = this.garageList.find(x => x.id === el.dataset.garage);
            if (this.ownedGarages.has(g.id)) { this._renderEstate(); return; }
            if (!this._payWallet(g.price)) return;
            this.ownedGarages.add(g.id);
            this._notify('🏠 GARAGE BOUGHT', `${g.name} is yours.`);
            this._save();
            this._renderEstate();
        });
    }

    _renderFeed() {
        const collected = this.game.gtaStandard?.collectedOrchids?.size ?? 0;
        const posts = [
            ['🌺 OrchidHunter_SG', `Golden Orchids are out there — ${20 - collected} still unfound on this island…`],
            ['🚓 SPF Watch', 'ERP gantries are coming down — ERP 2 satellite charging starts 1 Jan 2027. Blue ovals on the road now.'],
            ['🚌 Tengah Town', 'New bus services 873/874 connect Tengah to Bukit Gombak & Choa Chu Kang.'],
            ['🚇 RailFan SG', 'Circle Line loop completed Jul 2026! TEL5 + Sungei Bedok interchange opens 26 Dec.'],
            ['🔧 Moses Auto', 'We register tracker-free cars cheap at the yellow tuning pad. No questions on standard ones.'],
        ];
        const body = posts.map(([who, txt]) => `<div style="border:1px solid #1e3a5f;border-radius:10px;padding:8px;margin:6px 0"><b style="color:#7dd3fc">${who}</b><br>${txt}</div>`).join('');
        this._panel('📸 Snapmatic', body);
    }

    _renderCopScanner(msg = '') {
        const body = `${this.plugins.copScanner
            ? `<div>Plugin installed. Scanner is <b>${this.plugins.copScannerOn ? 'ON' : 'OFF'}</b> — shows nearest patrol distance on your HUD chip.</div>
               <button data-toggle="1">${this.plugins.copScannerOn ? 'Turn OFF' : 'Turn ON'}</button>`
            : `<button data-buy="1">🚓 Buy Cop Scanner plugin — SGD 250</button>`}
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🚓 Cop Scanner', body);
        bind('[data-buy]', () => {
            if (!this._payWallet(250)) { this._renderCopScanner('Need SGD 250.'); return; }
            this.plugins.copScanner = true; this.plugins.copScannerOn = true;
            this._save();
            this._renderCopScanner('Installed and ON. Watch the HUD chip for patrol distance.');
        });
        bind('[data-toggle]', () => {
            this.plugins.copScannerOn = !this.plugins.copScannerOn;
            this._save();
            this._renderCopScanner('');
        });
    }

    _renderFence(msg = '') {
        const body = `<div>Loot bag value: <b>SGD ${this.lootBag}</b><br><span style="color:#a5b4fc">Ah Kow pays 60% cash, no questions.</span></div>
            <button data-sell="1" ${this.lootBag > 0 ? '' : 'disabled style="opacity:.5"'}>🤝 Sell loot — SGD ${Math.floor(this.lootBag * 0.6)}</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🤝 Fence — Ah Kow', body);
        bind('[data-sell]', () => {
            if (this.lootBag <= 0) return;
            const payout = Math.floor(this.lootBag * 0.6);
            this.lootBag = 0;
            this.player.money = (this.player.money || 0) + payout;
            this.stats.fenceSales++;
            this.profile.add(4, 'fenced quietly');
            this._save();
            this._renderFence(`Sold! +SGD ${payout} to wallet.`);
        });
    }

    _renderGraphics(msg = '') {
        const gu = this.game.graphicsUpgrade;
        const scheme = this.game.mobileGTAControls?._settings?.controlScheme || 'modern';
        let resScale = '1';
        try { resScale = localStorage.getItem('sg-res-scale') || '1'; } catch (e) { /* ignore */ }
        const body = `<button data-classic="1">🎨 Classic Lighting: ${gu?.classicLighting ? 'ON (PS2 fog/grade)' : 'OFF (modern flat)'}</button>
            <button data-scheme="modern">🎮 Controls — Modern ${scheme === 'modern' ? '✓' : ''} (auto camera)</button>
            <button data-scheme="classic">🕹️ Controls — Classic ${scheme === 'classic' ? '✓' : ''} (manual camera)</button>
            <div style="margin:8px 0 2px;color:#a5b4fc">Resolution scale: break-point ${resScale} (persists)</div>
            <button data-res="0.7">70% — fastest</button>
            <button data-res="0.85">85%</button>
            <button data-res="1">100% — sharp</button>
            <button data-res="1.25">125% — supersample</button>
            <button data-res="1.5">150% — 4K supersample (heavy)</button>
            <button data-benchmark="1">📊 Benchmark — FPS / frame time / draw calls</button>
            <button data-benchmark-export="1">📋 Copy perf JSON</button>
            <textarea data-benchmarktext readonly style="width:100%;height:120px;background:#082f49;color:#bae6fd;border:1px solid #0369a1;border-radius:8px;font-size:10px;margin:6px 0;" placeholder="Perf stats JSON appears here…"></textarea>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('🎨 Graphics & Controls', body);
        bind('[data-benchmark]', () => {
            let txt = 'No frame samples yet — play a few seconds, then reopen.';
            let json = '';
            try {
                const s = this.game.getPerfStats?.();
                if (s) {
                    txt = `FPS ~${s.fps} (avg ${s.avgMs} ms, p50 ${s.p50Ms} · p95 ${s.p95Ms} · p99 ${s.p99Ms} ms over ${s.samples} frames)\n1% low: ${s.low1Fps} fps · Worst: ${s.worstMs} ms · Hitches (>50ms): ${s.hitchCount}\nDraw calls: ${s.calls} · Triangles: ${s.tris}\nRender: ${s.renderW}x${s.renderH} @PR ${s.pixelRatio} · Shadow casters: ${s.shadowCasters}\nGPU mem: ${s.geometries} geometries · ${s.textures} textures\nQuality: ${s.quality} · Cap: ${s.fpsCap}fps · Draw: ${s.drawDistance}m · Auto-res: ${Math.round((s.autoResScale || 1) * 100)}%\nStreamed: ${s.streamedLoaded} chunks (${s.streamedPending} pending) · Authored colliders: ${s.authoredColliders} · Sim alpha: ${s.simAlpha}\nBudget guide: <500 calls low-end / ~700 Epic mobile (Tab S6)`;
                    json = JSON.stringify(s, null, 2);
                    try { localStorage.setItem('sg-benchmark-stats', json); } catch (e) { /* ignore */ }
                    postBenchStats(json); // v4.383: also report to a Termux dev listener if one is running
                }
            } catch (e) { txt = 'Benchmark unavailable: ' + (e.message || e); }
            this._renderGraphics(txt);
            const ta = this.phonePanel.querySelector('[data-benchmarktext]');
            if (ta) ta.value = json || 'Play a few seconds, then tap Benchmark.';
        });
        bind('[data-benchmark-export]', () => {
            const ta = this.phonePanel.querySelector('[data-benchmarktext]');
            const raw = (ta?.value || '').trim();
            if (!raw || raw.startsWith('Play')) return this._renderGraphics('No perf stats to export yet — play first, then tap Benchmark.');
            try { navigator.clipboard?.writeText?.(raw); } catch (e) { /* ignore */ }
            this._renderGraphics('Perf JSON copied to clipboard & saved (sg-benchmark-stats). Paste into evidence notes.');
        });
        bind('[data-classic]', () => {
            const next = !(gu?.classicLighting);
            try { gu?.setClassicLighting?.(next); } catch (e) { /* ignore */ }
            this._notify('🎨 LIGHTING', next ? 'Classic Lighting ON (PS2-style fog)' : 'Modern lighting ON');
            this._renderGraphics(next ? 'Classic Lighting ON.' : 'Modern lighting ON.');
        });
        bind('[data-scheme]', (el) => {
            try { this.game.mobileGTAControls?.setControlScheme?.(el.dataset.scheme); } catch (e) { /* ignore */ }
            this._renderGraphics(`Control scheme: ${el.dataset.scheme === 'classic' ? 'Classic' : 'Modern'}.`);
        });
        bind('[data-res]', (el) => {
            const scale = parseFloat(el.dataset.res);
            try { localStorage.setItem('sg-res-scale', String(scale)); } catch (e) { /* ignore */ }
            try {
                const base = Math.min(window.devicePixelRatio || 1, this.game.qualityManager?.get()?.dpr || 2);
                this.game.renderer?.setPixelRatio(base * scale);
                // Keep composer buffers matched (manual res changes used to
                // desync them — blurry/stretched post chain on High).
                try { this.game.realisticGraphics?.syncComposer?.(); } catch (e) { /* ignore */ }
            } catch (e) { /* ignore */ }
            this._renderGraphics(`Resolution scale ${Math.round(scale * 100)}% applied.`);
        });
    }

    _renderCloudSave(msg = '') {
        const ta = 'width:100%;height:100px;background:#082f49;color:#bae6fd;border:1px solid #0369a1;border-radius:8px;font-size:10px;margin:6px 0;';
        const body = `<div>Your save lives on this device. Export it as a code you can keep anywhere, and import it after a reinstall — no cloud account needed.</div>
            <button data-export="1">⬆️ Export save code</button>
            <textarea data-exporttext readonly style="${ta}" placeholder="Your exported save code appears here…"></textarea>
            <textarea data-importtext style="${ta}" placeholder="Paste a save code here…"></textarea>
            <button data-import="1">⬇️ Import save code (reloads game)</button>
            <div style="color:#fde68a;margin-top:6px">${msg}</div>`;
        const bind = this._panel('☁️ Cloud Save', body);
        const key = this.game.saveSystem?.saveKey || 'singapore-streets-save';
        bind('[data-export]', () => {
            try { this.game.saveSystem?.save?.(); } catch (e) { /* ignore */ }
            let raw = '';
            try { raw = localStorage.getItem(key) || ''; } catch (e) { /* ignore */ }
            const taEl = this.phonePanel.querySelector('[data-exporttext]');
            if (taEl) taEl.value = raw;
            this._renderCloudSave(raw ? 'Save code ready — copy the top box.' : 'No save data found yet.');
            const ta2 = this.phonePanel.querySelector('[data-exporttext]');
            if (raw && ta2) ta2.value = raw;
        });
        bind('[data-import]', () => {
            const taEl = this.phonePanel.querySelector('[data-importtext]');
            const raw = (taEl?.value || '').trim();
            if (!raw) return this._renderCloudSave('Paste a save code first.');
            try {
                const parsed = JSON.parse(raw);
                if (!parsed || !parsed.player) throw new Error('bad save');
                localStorage.setItem(key, raw);
            } catch (e) {
                return this._renderCloudSave('Invalid save code.');
            }
            this._notify('☁️ CLOUD SAVE', 'Importing… game reloading.');
            setTimeout(() => location.reload(), 600);
        });
    }

    _renderFitness() {
        const p = this.player;
        const body = `<div>
            🎭 Criminal Profile: <b>${this.profile.tierName}</b> (score ${this.profile.score})<br>
            ⚡ Focus: ${Math.round(this.focus)}% — press <b>V</b> for slow-mo (tier-gated gain)<br>
            💪 Strength: ${p?.strength ?? 1}/10 (train at HWANG GYM)<br>
            🏃 Stamina: ${Math.round(this.game.gtaStandard?.stamina ?? 100)}%<br>
            🔫 Weapon: ${p?.equippedWeapon || 'none'}<br>
            🚓 Robberies: ${this.stats.robberies} · Cars scanned: ${this.stats.vehiclesScanned} · Registered: ${this.stats.carsRegistered}
            </div>`;
        this._panel('🏋️ Fitness & Profile', body);
    }

    /* ---------------- shop robberies ---------------- */

    _shopBase(kind) {
        return { weapon: 800, clothes: 400, gym: 150, casino: 2500 }[kind] || 300;
    }

    robCurrentShop() {
        const kind = this.game.gtaExpansion?.insideShop;
        const p = this.player;
        if (!kind || !p) return;
        const now = performance.now();
        if (now < this._robCooldownUntil) { this._notify('🔫 ROBBERY', 'Cooldown — the register is empty for now.'); return; }
        if (!p.equippedWeapon) { this._notify('🔫 ROBBERY', 'You need a weapon — buy one at Ordnance SG first.'); return; }
        this._robCooldownUntil = now + 8000;
        this.stats.robberies++;
        const mask = this.plugins.mask;
        const hasCctv = (kind === 'weapon' || kind === 'casino') && !this._cctvDestroyed;
        const loot = Math.round(this._shopBase(kind) * (0.7 + Math.random() * 0.6));
        const roll = Math.random();
        if (roll < 0.55) {
            this.lootBag += loot;
            this.profile.add(mask ? 10 : 6, 'threatened, nobody hurt');
            this._notify('👜 ROBBERY', `Clean stick-up. Loot bag +SGD ${loot}${mask ? ' (masked)' : ''}. Sell via Fence in your phone.`);
        } else if (roll < 0.8) {
            try { this.game.gtaStandard?.damage?.(12); } catch { /* noop */ }
            this.lootBag += Math.round(loot / 2);
            this.profile.add(-15, 'scuffle with staff');
            this._notify('🥊 ROBBERY GONE WRONG', 'Staff fought back! Grabbed half the loot.');
        } else {
            this.lootBag += loot;
            if (mask && !hasCctv) {
                this.profile.add(4, 'unidentifiable');
                this._notify('👜 ROBBERY', `Silent alarm, but nobody can describe you. Loot +SGD ${loot}`);
            } else {
                this._addStars(mask ? 1 : 2);
                this.profile.add(mask ? -5 : -18, hasCctv ? 'caught on CCTV' : 'identified witness');
                this._notify('🚨 SILENT ALARM', `Police dispatched! ${hasCctv ? 'CCTV has your face.' : 'A witness described you.'}`);
            }
        }
        this._save();
    }

    destroyFootage() {
        const kind = this.game.gtaExpansion?.insideShop;
        if (kind !== 'weapon' && kind !== 'casino') return;
        if (Math.random() < 0.7) {
            this._cctvDestroyed = true;
            this.profile.add(3, 'wiped the CCTV');
            this._notify('📹 CCTV', 'Footage destroyed. No camera ID this visit.');
        } else {
            this._addStars(1);
            this.profile.add(-8, 'spotted tampering with CCTV');
            this._notify('📹 CCTV', 'Security caught you at the recorder!');
        }
    }

    _updateShopButtons() {
        const exp = this.game.gtaExpansion;
        if (!exp) return;
        const kind = exp.insideShop;
        if (kind !== this._lastShop) {
            this._lastShop = kind;
            this._cctvDestroyed = false;
        }
        if (!kind) return;
        const panel = exp.panelEl;
        if (!panel || panel.style.display === 'none') return;
        const mkBtn = (key, label, style, onclick) => {
            const b = document.createElement('button');
            b.dataset[key] = '1';
            b.textContent = label;
            b.style.cssText = style;
            b.addEventListener('click', onclick); // v4.186
            panel.appendChild(b);
        };
        if (!panel.querySelector('[data-gta-rob]')) {
            mkBtn('gtaRob', '🔫 Rob the register',
                'display:block;width:100%;text-align:left;margin:5px 0;padding:9px 10px;border-radius:8px;border:1px solid #b91c1c;background:#450a0a;color:#fecaca;cursor:pointer;font:inherit;',
                () => this.robCurrentShop());
        }
        if (kind === 'clothes' && !this.plugins.mask && !panel.querySelector('[data-gta-mask]')) {
            mkBtn('gtaMask', '🎭 Buy mask — SGD 150 (hide your face)',
                'display:block;width:100%;text-align:left;margin:5px 0;padding:9px 10px;border-radius:8px;border:1px solid #0369a1;background:#082f49;color:#fff;cursor:pointer;font:inherit;',
                () => {
                    if (!this._payWallet(150)) return;
                    this.plugins.mask = true;
                    this._notify('🎭 MASK', 'Mask bought. Robberies are harder to pin on you.');
                    this._save();
                    exp.openShop('clothes');
                });
        }
        if ((kind === 'weapon' || kind === 'casino') && !this._cctvDestroyed && !panel.querySelector('[data-gta-cctv]')) {
            mkBtn('gtaCctv', '📹 Destroy CCTV footage',
                'display:block;width:100%;text-align:left;margin:5px 0;padding:9px 10px;border-radius:8px;border:1px solid #7c2d12;background:#431407;color:#fff;cursor:pointer;font:inherit;',
                () => this.destroyFootage());
        }
    }

    /* ---------------- focus / keys ---------------- */

    bindKeys() {
        this._onKeyDown = (e) => {
            this._keys.add(e.code);
            if (e.code === 'KeyV' && !e.repeat) {
                if (this.focusActive) {
                    this.focusActive = false;
                    if (this.game) this.game._focusActive = false;
                } else if (this.focus >= 15) {
                    this.focusActive = true;
                    if (this.game) this.game._focusActive = true;
                    this._notify('⚡ FOCUS', 'Slow-motion active.');
                } else {
                    this._notify('⚡ FOCUS', 'Not enough Focus yet — earn it with profile actions.');
                }
            }
            if (e.code === 'F9' && !e.repeat) {
                this.exportInstantReplay?.();
                e.preventDefault();
            }
            if (e.code === 'F10' && !e.repeat) {
                this.toggleReplayPlayback?.();
                e.preventDefault();
            }
            if (this._replayPlayback?.active) {
                if (e.code === 'ArrowLeft') { this._replayPlayback.index = Math.max(0, (this._replayPlayback.index|0) - 1); this._replayPlayback.playing = false; this._applyReplayFrame(); this._renderReplayPlayback(); e.preventDefault(); }
                if (e.code === 'ArrowRight') { const max = Math.max(0, (this.instantReplay?.getLength?.() || 1) - 1); this._replayPlayback.index = Math.min(max, (this._replayPlayback.index|0) + 1); this._replayPlayback.playing = false; this._applyReplayFrame(); this._renderReplayPlayback(); e.preventDefault(); }
                if (e.code === 'Space') { this._replayPlayback.playing = !this._replayPlayback.playing; this._renderReplayPlayback(); e.preventDefault(); }
                if (e.code === 'KeyR') { this._replayPlayback.index = 0; this._replayPlayback.playing = true; this._applyReplayFrame(); this._renderReplayPlayback(); e.preventDefault(); }
                if (e.code === 'KeyP') { this.exportReplayStill?.(); e.preventDefault(); }
                if (e.code === 'Escape') { this.closeReplayPlayback?.(); e.preventDefault(); }
            }
        };
        this._onKeyUp = (e) => this._keys.delete(e.code);
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
    }

    exportReplayStill() {
        try {
            const canvas = this.game?.renderer?.domElement;
            if (!canvas?.toDataURL) { this._notify('🎥 REPLAY', 'No renderer canvas for screenshot.'); return false; }
            const a = document.createElement('a');
            a.href = canvas.toDataURL('image/png');
            a.download = `singapore-streets-replay-still-${Date.now()}.png`;
            document.body.appendChild(a); a.click(); a.remove();
            this._notify('🎥 REPLAY', 'Replay still exported.');
            return true;
        } catch (e) { this._notify('🎥 REPLAY', 'Still export failed.'); return false; }
    }

    exportInstantReplay() {
        try {
            const replay = this.instantReplay;
            if (!replay) { this._notify('🎥 REPLAY', 'Replay system unavailable.'); return null; }
            const payload = replay.exportJSON();
            try {
                const wanted = this.game?.wantedSystem;
                if (wanted) payload.meta = { ...(payload.meta || {}), wantedStars: wanted.getStars?.() ?? null, wantedPeak: wanted.peak ?? null, heat: Math.round(wanted.heat ?? 0) };
                const dc = this.dailyChallenges?.summary?.();
                if (dc) payload.meta = { ...(payload.meta || {}), daily: dc };
            } catch (e) { /* ignore */ }
            const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `singapore-streets-replay-${Date.now()}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            try { replay.markEvent?.('replay_export', { frames: payload.frames.length }); } catch (e) { /* ignore */ }
            this._notify('🎥 REPLAY', `Exported ${payload.frames.length} frames (${replay.getDurationSeconds().toFixed(1)}s).`);
            return payload;
        } catch (e) {
            console.warn('Replay export failed', e);
            this._notify('🎥 REPLAY', 'Replay export failed.');
            return null;
        }
    }

    toggleReplayPlayback() {
        if (this._replayPlayback?.active) return this.closeReplayPlayback();
        return this.openReplayPlayback();
    }

    openReplayPlayback() {
        const buf = this.instantReplay?.getBuffer?.() || [];
        if (buf.length < 2) { this._notify('🎥 REPLAY', 'Not enough replay frames yet.'); return false; }
        const cam = this.game?.camera;
        const camState = cam?.position ? { x: cam.position.x, y: cam.position.y, z: cam.position.z, qx: cam.quaternion?.x, qy: cam.quaternion?.y, qz: cam.quaternion?.z, qw: cam.quaternion?.w } : null;
        this._replayPlayback = { active: true, index: buf.length - 1, playing: false, camState };
        if (this.game) this.game._replayPlaybackActive = true; // OpenCity-inspired pause flag
        if (this.instantReplay) this.instantReplay.playbackActive = true;
        this._ensureReplayPlaybackUI();
        this._renderReplayPlayback();
        this._notify('🎥 REPLAY', 'Replay scrub mode (←/→ scrub, Space play/pause, R restart, P still, F10 exit).');
        return true;
    }

    closeReplayPlayback() {
        if (!this._replayPlayback) return false;
        const camState = this._replayPlayback.camState;
        const cam = this.game?.camera;
        if (camState && cam?.position) {
            cam.position.set(camState.x, camState.y, camState.z);
            if (cam.quaternion && camState.qw !== undefined) cam.quaternion.set(camState.qx, camState.qy, camState.qz, camState.qw);
            cam.updateMatrixWorld?.();
        }
        this._replayPlayback.active = false;
        if (this.game) this.game._replayPlaybackActive = false;
        if (this.instantReplay) this.instantReplay.playbackActive = false;
        if (this._replayUI?.root) this._replayUI.root.style.display = 'none';
        this._notify('🎥 REPLAY', 'Replay playback closed.');
        return true;
    }

    _ensureReplayPlaybackUI() {
        if (this._replayUI?.root) { this._replayUI.root.style.display = 'block'; return; }
        const root = document.createElement('div');
        root.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;background:rgba(0,0,0,.72);color:#fff;padding:10px 12px;border-radius:10px;font:12px/1.4 monospace;min-width:260px;max-width:90vw;';
        root.innerHTML = '<div id="rp-title" style="font-weight:700;margin-bottom:6px;">Replay Scrub</div><div id="rp-meta"></div><input id="rp-range" type="range" min="0" max="0" value="0" style="width:100%;margin:8px 0;"><div style="opacity:.8">F10 close · ←/→ step · Space play/pause · R restart · P still</div>';
        document.body.appendChild(root);
        const range = root.querySelector('#rp-range');
        range.addEventListener('input', () => {
            if (!this._replayPlayback?.active) return;
            this._replayPlayback.index = Number(range.value) || 0;
            this._replayPlayback.playing = false;
            this._applyReplayFrame();
            this._renderReplayPlayback();
        });
        this._replayUI = { root, meta: root.querySelector('#rp-meta'), range };
    }

    _applyReplayFrame() {
        const st = this._replayPlayback;
        const buf = this.instantReplay?.getBuffer?.() || [];
        if (!st?.active || !buf.length) return;
        st.index = Math.max(0, Math.min(buf.length - 1, st.index | 0));
        const frame = buf[st.index];
        const cam = this.game?.camera;
        if (frame?.camera && cam?.position) {
            cam.position.set(frame.camera.x, frame.camera.y, frame.camera.z);
            cam.updateMatrixWorld?.();
        }
        return frame;
    }

    _renderReplayPlayback() {
        const st = this._replayPlayback;
        const ui = this._replayUI;
        const buf = this.instantReplay?.getBuffer?.() || [];
        if (!st || !ui) return;
        ui.range.max = String(Math.max(0, buf.length - 1));
        ui.range.value = String(st.index | 0);
        const frame = buf[st.index] || {};
        const t = ((frame.t || 0) / 1000).toFixed(1);
        const p = frame.player || {};
        const ev = Array.isArray(frame.events) ? frame.events.map(e=>e?.name).filter(Boolean).slice(-2).join(',') : '';
        const evTxt = ev ? ` · ev:${ev}` : '';
        ui.meta.textContent = `frame ${st.index + 1}/${buf.length} · t=${t}s · player ${Math.round(p.x||0)},${Math.round(p.y||0)},${Math.round(p.z||0)}${evTxt} ${st.playing ? '▶' : '⏸'}`;
    }

    _updateReplayPlayback(dt) {
        const st = this._replayPlayback;
        if (!st?.active) return;
        const buf = this.instantReplay?.getBuffer?.() || [];
        if (!buf.length) return this.closeReplayPlayback();
        if (st.playing) {
            st._acc = (st._acc || 0) + (Number(dt) || 0);
            const step = 1 / (this.instantReplay?.hz || 10);
            while (st._acc >= step) {
                st._acc -= step;
                st.index++;
                if (st.index >= buf.length - 1) { st.index = buf.length - 1; st.playing = false; break; }
            }
        }
        this._applyReplayFrame();
        this._renderReplayPlayback();
    }

    _updateChip() {
        if (!this.chip?.tier) return;
        // Police chirp when wanted level rises (radio must be on)
        try {
            const st = this._stars();
            if (this._lastStars !== undefined && st > this._lastStars && this._radioOn && this._radioCtx) {
                const t = this._radioCtx.currentTime;
                this._radioNote(880, 'square', t, 0.12, 0.2);
                this._radioNote(659, 'square', t + 0.14, 0.12, 0.2);
            }
            this._lastStars = st;
        } catch (e) { /* ignore */ }
        // v4.101: change-guarded DOM writes (chip refreshes ~6Hz; tier/loot
        // rarely change, focus quantised to integer % steps)
        if (!this._chipCache) this._chipCache = {};
        const setText = (el, key, val) => { if (this._chipCache[key] !== val) { this._chipCache[key] = val; el.textContent = val; } };
        setText(this.chip.tier, 'tier', this.profile.tierName);
        if (this._chipCache.tierIdx !== this.profile.tierIndex) {
            this._chipCache.tierIdx = this.profile.tierIndex;
            this.chip.tier.style.color = ['#7dff8a', '#a5b4fc', '#fde68a', '#fb923c', '#f87171'][this.profile.tierIndex];
        }
        const focusRounded = Math.round(this.focus);
        if (this._chipCache.focus !== focusRounded) {
            this._chipCache.focus = focusRounded;
            this.chip.focus.style.width = focusRounded + '%';
            this.chip.focusPct.textContent = focusRounded + '%';
        }
        setText(this.chip.loot, 'loot', String(this.lootBag));
        if (this.taxiJob) {
            const pos = this._pos();
            const d = Math.round(Math.hypot(pos.x - this.taxiJob.dest.x, pos.z - this.taxiJob.dest.z));
            setText(this.chip.copscan, 'copscan', `🚖 ${this.taxiJob.dest.name} ${d}m · ${Math.max(0, Math.ceil(this.taxiJob.remaining))}s`);
            return;
        }
        if (this.plugins.copScanner && this.plugins.copScannerOn) {
            const cars = this.game.gtaStandard?.policeCars || [];
            const pos = this._pos();
            let best = Infinity;
            for (const c of cars) {
                if (c.visible) best = Math.min(best, this._dist2D(pos, c.position));
            }
            setText(this.chip.copscan, 'copscan', this._stars() > 0 && best < Infinity
                ? `🚓 Patrol ${Math.round(best)} m`
                : '🚓 Scanner: clear');
        } else {
            setText(this.chip.copscan, 'copscan', '');
        }
    }

    // v4.384: perf auto-report tick (see _autoBenchAt in the constructor).
    _postBench(json) { return postBenchStats(json); }
    _autoBenchTick(dt) {
        this._autoBenchT = (this._autoBenchT || 0) + (dt || 0);
        if (this._autoBenchT < this._autoBenchAt) return;
        this._autoBenchT = 0;
        let json = '';
        try { const s = this.game?.getPerfStats?.(); if (s) json = JSON.stringify(s); } catch (e) { /* ignore */ }
        if (!json) return;
        this._postBench(json).then((ok) => {
            if (ok) { this._autoBenchOk = true; this._autoBenchBackoff = 60; }
            else { this._autoBenchBackoff = Math.min(this._autoBenchBackoff * 2, 600); }
            this._autoBenchAt = this._autoBenchBackoff;
        });
    }

    update(dt = 1 / 60) {
        this._simNowMs = (this._simNowMs || 0) + Math.min((dt || 0) * 1000, 250); // v4.173 sim-time (pauses when hidden; was Date.now())
        this._autoBenchTick?.(dt); // v4.384: perf auto-report when a Termux listener is present
        if (!this.player) return;
        // OpenCity-inspired rolling instant replay buffer (minimal, no UI dependency).
        const replayPlaybackActive = !!this._replayPlayback?.active;
        if (this.instantReplay && !replayPlaybackActive) {
            const p = this.player?.position || this.player?.mesh?.position;
            const cam = this.game?.camera?.position;
            const veh = this.player?.isInVehicle ? this.player.currentVehicle : null;
            const wanted = this.game?.wantedSystem;
            this.instantReplay.record(dt, {
                t: this._simNowMs,
                player: p ? { x: p.x, y: p.y, z: p.z, vx: this.player?.velocity?.x || 0, vz: this.player?.velocity?.z || 0, inVehicle: !!this.player?.isInVehicle } : null,
                camera: cam ? { x: cam.x, y: cam.y, z: cam.z } : null,
                wanted: wanted ? { stars: wanted.getStars?.() ?? wanted.wantedLevel ?? 0, heat: wanted.heat ?? 0 } : null,
                vehicles: veh?.position ? [{ id: 'playerVehicle', x: veh.position.x, y: veh.position.y, z: veh.position.z }] : [],
            });
        }
        this._updateReplayPlayback?.(dt);
        if (replayPlaybackActive) return; // pause progression while scrubbing replay (OpenCity-inspired)
        // Daily challenges (deterministic, local-only).
        if (this.dailyChallenges) {
            try {
                const pos = this.player?.position || this.player?.mesh?.position;
                if (pos) {
                    if (!this._dailyLastPos) this._dailyLastPos = { x: pos.x, z: pos.z };
                    const d = Math.hypot((pos.x - this._dailyLastPos.x) || 0, (pos.z - this._dailyLastPos.z) || 0);
                    if (d > 0.05 && d < 200) this._dailyDistAcc = (this._dailyDistAcc || 0) + d;
                    this._dailyLastPos = { x: pos.x, z: pos.z };
                }
                // Best-effort progress sources for remaining challenge types.
                const money = Number(this.player?.money || 0);
                if (this._dailyMoneyLast == null) this._dailyMoneyLast = money;
                const moneyDelta = money - this._dailyMoneyLast;
                if (moneyDelta > 0) this._dailyCashAcc = (this._dailyCashAcc || 0) + moneyDelta;
                this._dailyMoneyLast = money;
                const jobsDone = (this.stats?.taxiFares || 0) + (this.stats?.fenceSales || 0) + (this.stats?.robberies || 0);
                if (this._dailyJobsLast == null) this._dailyJobsLast = jobsDone;
                const jobsDelta = jobsDone - this._dailyJobsLast;
                if (jobsDelta > 0) this._dailyJobsAcc = (this._dailyJobsAcc || 0) + jobsDelta;
                this._dailyJobsLast = jobsDone;
                const vy = Number(this.player?.velocity?.y || 0);
                if (!this.player?.onGround && Math.abs(vy) > 0.5) this._dailyAirAcc = (this._dailyAirAcc || 0) + dt;
                // Near-miss (best-effort): close pass to AI traffic while moving fast.
                try {
                    const ppos = this.player?.position || this.player?.mesh?.position;
                    const speed = Math.hypot(Number(this.player?.velocity?.x || 0), Number(this.player?.velocity?.z || 0));
                    const traffic = this.game?.aiTrafficSystem?.vehicles || [];
                    if (ppos && speed > 6 && traffic.length) {
                        this._nearMissCd = this._nearMissCd || new Map();
                        for (let i = 0; i < traffic.length; i++) {
                            const v = traffic[i];
                            const vp = v?.mesh?.position || v?.position;
                            if (!vp) continue;
                            const dx = ppos.x - vp.x, dz = (ppos.z ?? 0) - (vp.z ?? 0);
                            const dist = Math.hypot(dx, dz);
                            const key = v?.id ?? v?.mesh?.uuid ?? i;
                            const cd = this._nearMissCd.get(key) || 0;
                            if (dist < 3.2 && dist > 0.5 && cd <= 0) {
                                this._nearMissCd.set(key, 3.0);
                                this._dailyNearMissAcc = (this._dailyNearMissAcc || 0) + 1;
                                try { this.instantReplay?.markEvent?.('near_miss', { dist: +dist.toFixed(2), speed: +speed.toFixed(2) }); } catch (e) { /* ignore */ }
                            } else if (cd > 0) {
                                this._nearMissCd.set(key, Math.max(0, cd - dt));
                            }
                        }
                    }
                } catch (e) { /* ignore */ }
                this._dailyChallengeT = (this._dailyChallengeT || 0) + dt;
                if (this._dailyChallengeT >= 5) {
                    this._dailyChallengeT = 0;
                    if ((this._dailyDistAcc || 0) > 0) { this.dailyChallenges.addProgress('distance', this._dailyDistAcc); this._dailyDistAcc = 0; }
                    if ((this._dailyCashAcc || 0) > 0) { this.dailyChallenges.addProgress('cash_earned', this._dailyCashAcc); this._dailyCashAcc = 0; }
                    if ((this._dailyJobsAcc || 0) > 0) { this.dailyChallenges.addProgress('jobs', this._dailyJobsAcc); this._dailyJobsAcc = 0; }
                    if ((this._dailyAirAcc || 0) > 0) { this.dailyChallenges.addProgress('airtime', this._dailyAirAcc); this._dailyAirAcc = 0; }
                    if ((this._dailyNearMissAcc || 0) > 0) { this.dailyChallenges.addProgress('near_miss', this._dailyNearMissAcc); this._dailyNearMissAcc = 0; }
                        const wantedStars = this.game?.wantedSystem?.getStars?.() ?? this.game?.wantedSystem?.wantedLevel ?? 0;
                        for (const c of this.dailyChallenges.getChallenges()) {
                            if (c.type === 'wanted_stars' && !c.completed && wantedStars >= c.target) { c.progress = c.target; c.completed = true; this.dailyChallenges.save(); }
                        }
                        // Notify + auto-claim completed daily challenges.
                        for (const c of this.dailyChallenges.getChallenges()) {
                            if (c.completed && !c._notified) {
                                c._notified = true;
                                this._notify('📅 DAILY CHALLENGE', `${c.label} complete! +$${c.reward}`);
                            }
                        }
                        const claimed = this.dailyChallenges.claimCompleted((amt) => {
                            if (this.player) this.player.money = (this.player.money || 0) + (Number(amt) || 0);
                        });
                        if (claimed > 0) this._notify('💰 DAILY REWARD', `Claimed $${claimed} from daily challenges.`);
                    }
            } catch (e) { /* ignore */ }
        }
        if (this.focusActive) {
            this.focus = Math.max(0, this.focus - dt * 30);
            if (this.game) this.game._focusActive = true;
            if (this.focus <= 0) {
                this.focusActive = false;
                if (this.game) this.game._focusActive = false;
            }
        }
        const veh = this.player.isInVehicle ? this.player.currentVehicle : null;
        if (veh && veh !== this._prevVehicle) this._onEnterVehicle(veh);
        this._prevVehicle = veh;

        this._updatePedestrians(dt);
        this._updateTaxiJob(dt);
        this._updateSmoke(dt);
        this._updateRadio(dt);
        this._updateRyde(dt); // v4.253 RydeMe in-ride progress (sim time)
        this._updatePet(dt);
        this._updateFootsteps(dt);
        this._updateMission(dt);
        this._updateUserMissions(dt); // v4.210 Mission Studio active job
        this._updateTracers(dt); // v4.211 pooled tracer projectiles
        this._updateCollectibles(dt);
        this._updateRace(dt);
        this._updatePhotoSpots(dt);
        this._updateDelivery(dt);
        this._updateBusiness(dt);
        this._updateCollection();
        this._updateBounty(dt);
        this._updateShowcase(dt);
        this._updateSprint(dt);
        this._updateRival(dt);

        this._hudTimer += dt;
        this._pollTimer += dt;
        if (this._pollTimer >= 0.5) { this._pollTimer = 0; this._updateShopButtons(); }
        if (this._hudTimer >= 0.15) { this._hudTimer = 0; this._updateChip(); }
    }

    serialize() {
        return {
            profileScore: this.profile.serialize(),
            focus: Math.round(this.focus),
            lootBag: this.lootBag,
            bank: { ...this.bank },
            plugins: { ...this.plugins },
            ownedGarages: [...this.ownedGarages],
            registeredIds: [...this.registeredVehicles.keys()],
            missionsDone: this._missionsDone || 0,
            collected: [...(this._collected || [])],
            collectBonusDone: !!this._collectBonusDone,
            raceBestMs: this._raceBestMs || 0,
            raceBestRevMs: this._raceBestRevMs || 0,
            raceBests: this._raceBests || {},
            photos: [...(this._photos || [])],
            photoBonusDone: !!this._photoBonusDone,
            deliveriesDone: this._deliveriesDone || 0,
            bizOwned: [...(this._bizOwned || [])],
            bizLastTick: this._bizLastTick || Date.now(),
            bizEarnings: this._bizEarnings || 0,
            collTiers: [...(this._collTiersDone || [])],
            bizLevels: { ...(this._bizLevels || {}) },
            bountiesDone: this._bountiesDone || 0,
            sprintsDone: this._sprintsDone || 0,
            racesDone: this._racesDone || 0,
            rivalWins: this._rivalWins || 0,
            prestigeLevel: this._prestigeLevel || 0,
            showTiers: [...(this._showTiersDone || [])],
            streakDay: this._streakDay || '',
            streakCount: this._streakCount || 0,
            stats: { ...this.stats },
        };
    }

    restore(data = {}) {
        if (typeof data.profileScore === 'number') this.profile.restore(data.profileScore);
        if (typeof data.focus === 'number') this.focus = Math.max(0, Math.min(100, data.focus));
        if (typeof data.lootBag === 'number') this.lootBag = data.lootBag;
        if (data.bank) this.bank = { ...this.bank, ...data.bank };
        if (data.plugins) this.plugins = { ...this.plugins, ...data.plugins };
        if (Array.isArray(data.ownedGarages)) this.ownedGarages = new Set(data.ownedGarages);
        if (data.stats) this.stats = { ...this.stats, ...data.stats };
        if (typeof data.missionsDone === 'number') this._missionsDone = data.missionsDone;
        if (Array.isArray(data.collected)) this._collected = new Set(data.collected);
        if (typeof data.collectBonusDone === 'boolean') this._collectBonusDone = data.collectBonusDone;
        if (typeof data.raceBestMs === 'number') this._raceBestMs = data.raceBestMs;
        if (typeof data.raceBestRevMs === 'number') this._raceBestRevMs = data.raceBestRevMs;
        if (data.raceBests && typeof data.raceBests === 'object') this._raceBests = { ...data.raceBests };
        if (Array.isArray(data.photos)) this._photos = new Set(data.photos);
        if (typeof data.photoBonusDone === 'boolean') this._photoBonusDone = data.photoBonusDone;
        if (typeof data.deliveriesDone === 'number') this._deliveriesDone = data.deliveriesDone;
        if (Array.isArray(data.bizOwned)) this._bizOwned = new Set(data.bizOwned);
        if (data.bizLevels && typeof data.bizLevels === 'object') this._bizLevels = { ...data.bizLevels };
        if (typeof data.bizEarnings === 'number') this._bizEarnings = data.bizEarnings;
        if (data.bizLastTick && this._bizOwned?.size) {
            const mins = Math.min(480, Math.floor((Date.now() - data.bizLastTick) / 60000));
            if (mins > 0) {
                let rateSum = 0;
                for (const b of this._businessDefs()) if (this._bizOwned.has(b.id)) rateSum += this._bizRate ? this._bizRate(b) : b.rate;
                const payout = mins * rateSum;
                if (payout > 0 && this.player) {
                    this.player.money = (this.player.money || 0) + payout;
                    this._bizEarnings = (this._bizEarnings || 0) + payout;
                    this._notify('💼 BUSINESS INCOME', `While you were away: +SGD ${payout} (${mins} min).`);
                }
            }
        }
        this._bizLastTick = Date.now();
        if (Array.isArray(data.collTiers)) this._collTiersDone = new Set(data.collTiers);
        if (typeof data.bountiesDone === 'number') this._bountiesDone = data.bountiesDone;
        if (typeof data.sprintsDone === 'number') this._sprintsDone = data.sprintsDone;
        if (typeof data.racesDone === 'number') this._racesDone = data.racesDone;
        if (typeof data.rivalWins === 'number') this._rivalWins = data.rivalWins;
        if (typeof data.prestigeLevel === 'number') this._prestigeLevel = data.prestigeLevel;
        if (Array.isArray(data.showTiers)) this._showTiersDone = new Set(data.showTiers);
        if (typeof data.streakDay === 'string') this._streakDay = data.streakDay;
        if (typeof data.streakCount === 'number') this._streakCount = data.streakCount;
        // registeredIds are re-linked lazily by _assignAttrs ordering on next scans;
        // vehicle identity itself is owned by the live scene objects.
        this._updateChip();
    }

    destroy() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        this.phoneBtn?.remove();
        this.phonePanel?.remove();
        this.chipEl?.remove();
        if (this.game) {
            this.game._focusActive = false;
            if (this.game.criminalProfile === this.profile) delete this.game.criminalProfile;
        }
    }
}
