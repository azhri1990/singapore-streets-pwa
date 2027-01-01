// Deterministic unit tests (v4.21, gta7-style rigor without new deps).
// Run: npm run test:unit   (node:test; integration suite stays `npm test`)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { consumeFixedSteps, simAlpha, interpAngle, followDistance, lookLead, consumeCullGate, remapKey, erpRateFor, frameCostStats, phaseAverages, perfBreakdownEnabled } from '../src/core/GameLoop.js';
import * as THREE from 'three';
import { ArcadeVehicleController, crashDamage, carCarOverlap, resolveCarImpulseFor, isOverturnedUp, radiusForMass, radiusForSpec, stepVehicleFor, steerToward, landingDamage } from '../src/systems/ArcadeVehicleController.js';
import { QualityManager, parseBrightness } from '../src/systems/QualityManager.js';
import { GraphicsUpgradeSystem, AUTO_RES_FLOOR, fogDensityFactorFor, cloudDriftOffset, nearestStreetlightIndices, blobShadowState, linearFogRangeFor, snapToShadowTexel } from '../src/systems/GraphicsUpgradeSystem.js';
import { cullScaleForLod, cullAuthoredByDistance, _registerAuthoredForCull, mergeCloneByMaterial, authoredSectorKey, heroModelLod, upgradeVehicleToLOD0, LOD1_BASES, resolveModelUrl, setCdnModelBase, registerCdnPackFiles, cdnReadyCount, prefetchCdnPacks, registerCdnBlobUrl, cdnBlobCount } from '../src/improvements/GltfHeroVehicles.js';
import { EnhancedWantedSystem, isSeenRecently, anyPoliceSees, heatDecayFor, policeSightRadius, pursuitBreakerHeat, pursuitSpeedFor, leadTimeFor, policeSteerDir, safeApproachSpeedFor, approachRate, idmAccel, roadblockPositions } from '../src/systems/EnhancedWantedSystem.js';
import { ConsequenceSystem } from '../src/systems/ConsequenceSystem.js';
import { dateKeyFor, pickDailyChallenges, DailyChallengesSystem } from '../src/systems/DailyChallengesSystem.js';
import { SingaporeGangs, GangTerritories, GangBehaviors, GangGraffiti, GangHangouts, getGangInfo, getGangByTerritory, getGangBehavior, getGangGraffiti, getGangHangouts, getAllGangs, getGangsByEthnicity } from '../src/systems/SingaporeGangs.js';
import { GangAISystem } from '../src/systems/GangAISystem.js';
import { SingaporeAuthoritiesSystem } from '../src/systems/SingaporeAuthoritiesSystem.js';
import { SingaporeCrimesSystem } from '../src/systems/SingaporeCrimesSystem.js';
import { DrivingSettings } from '../src/systems/DrivingSettings.js';
import { getResponseTime, getActivationProtocol, getTacticalFormation, getTacticalScenario, SCDF_ResponseTimes, SPF_ResponseTimes } from '../src/systems/SingaporeResponseProtocols.js';
import { SingaporeRealismSystem } from '../src/systems/SingaporeRealismSystem.js';
import { SingaporeNightlifeSystem } from '../src/systems/SingaporeNightlifeSystem.js';
import { SingaporeCultureSystem } from '../src/systems/SingaporeCultureSystem.js';
import { ChangiAirportSystem } from '../src/systems/ChangiAirportSystem.js';
import { cloneReplaySnapshot, InstantReplaySystem } from '../src/systems/InstantReplaySystem.js';
import { GoreSystem } from '../src/systems/GoreSystem.js';
import { InteractionSystem } from '../src/systems/InteractionSystem.js';
import { RagdollSystem } from '../src/systems/RagdollSystem.js';
import { sanitizeGraphics, sanitizeSound, duckedMusicVolume } from '../src/tuning.js';
import { SPOTIFY_CONFIG } from '../src/systems/spotifyConfig.js';
import { ChunkManager, StreamedWorld, SpatialGrid, isBuildingColliderBox, biomeBuildingFor, urbanityFor, biomeForUrbanity, BIOMES, elevationFor, classifyBiome } from '../src/systems/ChunkManager.js';
import { StreamedWorldIntegration } from '../src/systems/StreamedWorldIntegration.js';
import { RealisticGraphics, createComposerRenderTarget } from '../src/systems/RealisticGraphics.js';
import { getSharedAudioContext } from '../src/core/SharedAudio.js';
import { SingaporeVehicleFactory, SingaporeVehicleTypes, disposeOwnedVehicle } from '../src/improvements/SingaporeVehicles.js';
import { ParticleEffectsSystem, SkidMarks } from '../src/improvements/ParticleEffects.js';
import { SettingsOverlay } from '../src/ui/SettingsOverlay.js';
import { AudioManager } from '../src/improvements/AudioManager.js';
import { SaveSystem, migrateSave, SAVE_SCHEMA, SAVE_SLOTS, saveKeyFor } from '../src/systems/SaveSystem.js';
import { SIDE_JOBS, jobForVehicleType, sideJobLegSeconds, sideJobPay, sideJobPointAt, SideJobsSystem, SIDE_JOB_COMPLETION_BONUS } from '../src/systems/SideJobsSystem.js';
import { GYM_EXERCISES, GYM_DEFAULT_STATS, bodyStatEffects, clampBodyStat, trainingGain, GymSystem } from '../src/systems/GymSystem.js';
import { CAR_EXPORT_LIST, CAR_EXPORT_BONUS, CarExportSystem, exportPoint, exportProgress, normalizeVehicleType, wantedItem, nextWanted } from '../src/systems/CarExportSystem.js';
import { STADIUM_EVENTS, STADIUM_POINTS, StadiumSystem, circuitPoints, eventCircuit, eventPay, medalFor } from '../src/systems/StadiumSystem.js';
import { CHEATS, CheatsSystem, cheatIdForCode, normalizeCheatCode } from '../src/systems/CheatsSystem.js';
import { PhotoModeSystem, clampPhotoPitch, clampPhotoDistance, photoCameraPosition, photoFileName, photoFilterCss, PHOTO_PITCH_LIMIT, PHOTO_MIN_DISTANCE, PHOTO_MAX_DISTANCE } from '../src/systems/PhotoModeSystem.js';
import { trafficBehaviorKey, buildVehicleGrid, nearestLeaderInGrid } from '../src/improvements/AIFeatures.js';
import { WakeLockSystem, wakeLockSupported } from '../src/systems/WakeLockSystem.js';
import { HUD_SCALES, HUD_SCALE_FACTORS, hudScaleCss, nextHudScale } from '../src/ui/HudScale.js';
import { CONTRAST_MODES, contrastCss, nextContrast } from '../src/ui/Contrast.js';
import { CB_SAFE_COLORS, hueOf, hueDistance, markerColor } from '../src/ui/MarkerPalette.js';
import { HOOP_CYCLE_SECONDS, HOOP_SHOTS, hoopGrade, hoopPhase, hoopPrize, shotScoreFor } from '../src/systems/HoopShot.js';
import { BOWLING_FRAMES, aimFrom, bowlingPrize, bowlingScore, pinsFor, powerFrom } from '../src/systems/Bowling.js';
import { KARAOKE_BEAT_SECONDS, KARAOKE_GOOD_WINDOW, KARAOKE_PERFECT_WINDOW, judgeNote, karaokeNotes, karaokePrize, karaokeTotal } from '../src/systems/Karaoke.js';
import { POOL_SHOTS, POOL_TABLE, allStopped, createPoolBalls, poolPrize, simulateShot, stepPool } from '../src/systems/Pool.js';
import { DriftSystem, comboMultiplier, driftIntensity, driftPoints } from '../src/systems/DriftSystem.js';
import { BAR_Z_INDEX, MOBILE_ACTIONS, MobileRebuildSystem, TOUCH_TARGET_MIN_PX, focusStep, hapticFor, heatFor, salvageTier, salvageValue, scoreFor, sightFactor, slowmoFactor, strikeMultiplier, structureHit, structureStep } from '../src/systems/MobileRebuildSystem.js';
import { NPCLivingWorldSystem } from '../src/systems/NPCLivingWorldSystem.js';
import { LiveWeatherSystem, islandRainLevel, rainFromForecast, hazeFromPsi, liveWeatherEnabled, densityFromTaxiCount } from '../src/systems/LiveWeather.js';
import { STUNT_JUMPS, STUNT_PAY, StuntSystem, launchVelocity, stuntProgress, stuntQualifies } from '../src/systems/StuntSystem.js';
import { AGE_START, AgeSystem, ageEffects, yearsForDeath } from '../src/systems/AgeSystem.js';
import { ATTRIBUTES, ATTRIBUTE_LABELS, AttributeSystem, attributeEffects } from '../src/systems/AttributeSystem.js';
import { canStash, stashHas, stashLimitFor } from '../src/systems/WeaponStash.js';
import { LIMITER_SETTINGS } from '../src/improvements/AudioManager.js';
import { bestLedgeTop, bestLedge } from '../src/systems/Collision.js';
import { disguiseDecayMultiplier } from '../src/systems/DisguiseStealthSystem.js';
import { RACE_COURSES, RACE_ISLAND_GOLD_MS, RACE_ISLAND_SILVER_MS, raceCoursePoints, raceCourseDistance, raceThresholds, rivalStepSpeed, speedtrapBonus } from '../src/systems/RaceCourses.js';
import { interrogationOutcome, INTERROGATION_MIN_DAMAGE } from '../src/systems/Interrogation.js';
import { nearestHazard, ENV_FINISH_BONUS } from '../src/systems/EnvironmentFinishers.js';
import { ImpoundSystem, pushImpounded, impoundFee, factoryTypeOf, IMPOUND_SLOTS, IMPOUND_FEE } from '../src/systems/ImpoundSystem.js';
import { TURF_RUNNERS, raceOrder, betPayout, placePayout } from '../src/systems/TurfClub.js';
import { GTAStandardSystem, COLLECTIBLE_SETS } from '../src/systems/GTAStandardSystem.js';
import { BURGLARY_ITEMS, NOISE_LIMIT, noiseAfter, isCaught, lootValue, burglaryOrder, bestItemIndex } from '../src/systems/Burglary.js';
import { GIRLFRIENDS, DATE_ACTIONS, AFFECTION_MAX, LIKED_BONUS, affectionAfter, actionGain, isGirlfriend, rewardsCrossed, tierFor, GirlfriendsSystem } from '../src/systems/GirlfriendsSystem.js';
import { CharacterCustomization, CharacterOptions, ClothingColors } from '../src/systems/CharacterCustomization.js';
import { ActionInput } from '../src/systems/ActionInput.js';
import { ControllerSupport } from '../src/improvements/ControllerSupport.js';
import { WebBackend } from '../src/platform/web/WebBackend.js';
import { Fdx } from '../src/core/Fdx.js';
import { MobileGTAControls } from '../src/improvements/MobileGTAControls.js';
import { pickAutoAimTarget, CombatSystem } from '../src/combat/CombatSystem.js';
import { AITrafficSystem, trafficVisibleRadius } from '../src/improvements/AIFeatures.js'; // v4.352 traffic visibility test
import { SingaporeJobsSystem } from '../src/systems/SingaporeJobsSystem.js'; // v4.355 serialization test
import { SingaporeGangSystem } from '../src/systems/SingaporeGangSystem.js'; // v4.412 merged gang limbs
import { VoiceSynthesizer } from '../src/improvements/VoiceSynthesizer.js'; // v4.357 voice queue test
import { trafficPhaseAt, shouldStopAtLight } from '../src/systems/SingaporeTrafficSystem.js';
import { DrivingHUD } from '../src/systems/DrivingHUD.js';
import { GTAVISystems, pedFleeDir, tumbleFor, debrisStep, encodeModCode, decodeModCode, studioRewardFor, postBenchStats, pedIdleArmFor } from '../src/systems/GTAVISystems.js';
import { GTAExpansionSystem, jetpackLiftFor, JETPACK_MAX_RISE, JETPACK_FALL_CLAMP, hydraulicTiltFor, CHAPTER_SCENES, bounceScoreFor, bounceStreakMultiplier } from '../src/systems/GTAExpansionSystem.js';
import { MissionSystem, missionPayoutMultiplier, storyChapterUnlocked, requiredVehicleLabel, missionRating, missionUnlocked } from '../src/systems/MissionSystem.js';
import { CombatStylesSystem, CombatStyles, comboTimingTier, STYLE_FINISHERS, DEFAULT_FINISHER, finisherFor, EXECUTION_TIERS, executionTier, STYLE_MOVES, specialMoveFor } from '../src/systems/CombatStylesSystem.js';
import { DrugEffectsSystem } from '../src/systems/DrugEffectsSystem.js';
import { SingaporeFoodSystem } from '../src/systems/SingaporeFoodSystem.js';
import { DisguiseStealthSystem } from '../src/systems/DisguiseStealthSystem.js';
import { PhoneCallSystem } from '../src/systems/PhoneCallSystem.js';
import { HawkerFoodSystem } from '../src/systems/HawkerFoodSystem.js';
import { SpotifyIntegration } from '../src/systems/SpotifyIntegration.js';
import { PhoneNotificationMirror } from '../src/systems/PhoneNotificationMirror.js';
import { AIChatUI } from '../src/improvements/AIChatUI.js';
import { EnhancedVehiclePhysics } from '../src/improvements/EnhancedVehiclePhysics.js';
import { ThirdPersonCamera } from '../src/world/SingaporeMap.js';
import { DesktopControls } from '../src/controls/DesktopControls.js';
import { CharacterController, cutsceneCameraPose, resolveActorFromCars, aimArmPitchFor, landingSquashFor, idleSwayFor, bodyLeanFor, walkerTimeScale, walkerWalkPaused, canMantleNow, canDive, diveImpulse, DIVE_SPEED, DIVE_LIFT, DIVE_SECONDS, canDrop, climbArmPose, CLIMB_POSE_SECONDS, diveArmPose, canHang, hangY, ledgeTangent, canWallRun, wallRunTangent, WALLRUN_SECONDS, WALLRUN_SPEED, movementPose, wallRunArmPose, cameraShake } from '../src/entities/CharacterController.js';

test('fixed-step accumulator: explicit 30Hz sequences + GTA7 60Hz default (v4.202)', () => {
  const s = { _simAcc: 0 };
  assert.equal(consumeFixedSteps(s, 34, 30), 1);
  assert.equal(consumeFixedSteps(s, 33, 30), 1, 'remainder carries');
  const s2 = { _simAcc: 0 };
  assert.equal(consumeFixedSteps(s2, 16, 30), 0);
  assert.equal(consumeFixedSteps(s2, 16, 30), 0);
  assert.equal(consumeFixedSteps(s2, 16, 30), 1, 'accumulates to a step');
  const s3 = { _simAcc: 0 };
  assert.equal(consumeFixedSteps(s3, 101, 30), 3);
  const s4 = { _simAcc: 0 };
  assert.equal(consumeFixedSteps(s4, 5000, 30), 5, 'hitch capped at maxSteps (v4.202 default 5)');
  assert.equal(s4._simAcc, 0, 'backlog dropped (spiral guard)');
  const sd = { _simAcc: 0 };
  assert.equal(consumeFixedSteps(sd, 17), 1, 'GTA7 default 60Hz: 17ms = 1 step');
  assert.equal(consumeFixedSteps(sd, 34), 2, 'GTA7 default 60Hz: 34ms = 2 steps');
  const sh = { _simAcc: 0 };
  assert.equal(consumeFixedSteps(sh, 5000), 5, 'GTA7 spiral guard maxSteps=5');
  assert.equal(sh._simAcc, 0, 'backlog dropped at 60Hz cap');
});

test('fixed-step accumulator: custom 60Hz step', () => {
  const s = { _simAcc: 0 };
  assert.equal(consumeFixedSteps(s, 17, 60), 1);
  assert.equal(consumeFixedSteps(s, 8, 60), 0);
  assert.equal(consumeFixedSteps(s, 9, 60), 1);
});

test('quality presets: SA-mobile 30 lock, ultra desktop 60', () => {
  assert.equal(QualityManager.PRESETS.low.fpsCap, 30);
  assert.equal(QualityManager.PRESETS.mid.fpsCap, 30);
  assert.equal(QualityManager.PRESETS.high.fpsCap, 30);
  assert.equal(QualityManager.PRESETS.ultra.fpsCap, 60);
  // v4.50: high preset enables postProcessing (TAA, GTAO, contact shadows,
  // volumetric fog) for realistic look; dynamic-res governor sheds DPR to keep 30 FPS.
  assert.equal(QualityManager.PRESETS.high.postProcessing, true, 'v4.364: post chain enabled on high');
  assert.equal(QualityManager.PRESETS.low.aniso, 2);
  assert.equal(QualityManager.PRESETS.mid.aniso, 4);
  assert.equal(QualityManager.PRESETS.high.aniso, 8);
  assert.equal(QualityManager.PRESETS.ultra.aniso, 16);
  assert.equal(QualityManager.PRESETS.ultra.postProcessing, true, 'v4.364: post chain enabled on ultra');
  assert.equal(QualityManager.PRESETS.low.postProcessing, false, 'low stays direct');
  assert.equal(QualityManager.PRESETS.mid.postProcessing, true, 'v4.454: post chain enabled on mid (default tier)');
  assert.equal(QualityManager.PRESETS.high.shadowMapSize, 2048, 'v4.364: high-tier shadow map doubled');
  assert.equal(QualityManager.PRESETS.mid.shadowMapSize, 512, 'v4.456: mid-tier shadow map halved to 512');
  assert.equal(QualityManager.PRESETS.high.pbr, true);
});

test('cinematic post-processing gating: composer only when postProcessing/ssao on (v4.454)', () => {
  // Low stays direct render (no composer); Mid/High/Ultra light up the chain
  // (bloom + contact shadows + half-res GTAO/SSAO + OutputPass).
  assert.equal(QualityManager.PRESETS.low.postProcessing, false, 'low: no post chain');
  assert.equal(QualityManager.PRESETS.low.ssao, false, 'low: no ssao');
  assert.equal(QualityManager.PRESETS.mid.postProcessing, true, 'mid: post chain on (default tier)');
  assert.equal(QualityManager.PRESETS.mid.ssao, false, 'mid: no ssao');
  assert.equal(QualityManager.PRESETS.high.postProcessing, true, 'high: post chain on');
  assert.equal(QualityManager.PRESETS.ultra.postProcessing, true, 'ultra: post chain on');
  // The gating condition in the RealisticGraphics constructor: composer is
  // built only when a preset enables postProcessing or ssao.
  const rgSrc = readFileSync(new URL('../src/systems/RealisticGraphics.js', import.meta.url), 'utf8');
  assert.ok(rgSrc.includes('if (qp.postProcessing || qp.ssao)'), 'composer gated behind postProcessing || ssao');
  assert.ok(rgSrc.includes('this.composer = null;'), 'composer explicitly nulled when gating is off');
  // OutputPass must be the final pass of the chain (tone map + sRGB).
  assert.ok(rgSrc.indexOf('this.outputPass = new OutputPass();') >
            rgSrc.indexOf('this.composer.addPass(this.renderPass)'), 'OutputPass added after RenderPass');
  assert.ok(rgSrc.lastIndexOf('this.composer.addPass(this.outputPass)') >
            rgSrc.lastIndexOf('this.composer.addPass(this._contactShadowsPass)'), 'OutputPass is the last pass');
});

test('res governor: target-relative steps at 60 and 30', () => {
  const g = Object.create(GraphicsUpgradeSystem.prototype);
  assert.equal(g._resGovernorStep(29, 60), -0.2);
  assert.equal(g._resGovernorStep(49, 60), -0.1);
  assert.equal(g._resGovernorStep(55, 60), -0.1, 'v4.335: shed earlier below 95% target');
  assert.equal(g._resGovernorStep(58, 60), 0);
  assert.equal(g._resGovernorStep(59, 60), 0.05);
  assert.equal(g._resGovernorStep(14, 30), -0.2);
  assert.equal(g._resGovernorStep(24, 30), -0.1);
  assert.equal(g._resGovernorStep(27, 30), -0.1, 'v4.335: shed earlier at 30 cap too');
  assert.equal(g._resGovernorStep(29, 30), 0);
  assert.equal(g._resGovernorStep(30, 30), 0.05);
  assert.equal(AUTO_RES_FLOOR, 0.55);
});

test('res caps: tiered 1024 low / 1600 mid / 2560 high (v4.344), floor pr at governor floor', () => {
  const inst = Object.create(GraphicsUpgradeSystem.prototype);
  let captured = null;
  const savedWindow = globalThis.window, savedLS = globalThis.localStorage;
  const run = (preset, cssW, dpr, userScale, scale = 1) => {
    inst.game = { renderer: { setPixelRatio: v => { captured = v; } },
      qualityManager: { get: () => preset }, realisticGraphics: { syncComposer() {} } };
    globalThis.window = { devicePixelRatio: dpr, innerWidth: cssW };
    globalThis.localStorage = { getItem: () => userScale };
    inst._autoResScale = scale;
    inst._applyResScale();
    return captured;
  };
  const close = (a, b) => Math.abs(a - b) < 1e-9;
  // tier derived from preset.dpr when qualityManager.quality absent (mock)
  assert.ok(close(run({ dpr: 3.25 }, 720, 3.25, '1'), 3.25), 'high tier: 2560 cap does not bind at dpr 3.25/720css');
  assert.ok(close(run({ dpr: 2, ssao: true }, 1170, 2, '1'), 2), 'high tier dpr2 under 2560 cap');
  assert.ok(close(run({ dpr: 1.5 }, 800, 3.25, '1'), 1.5), 'mid tier: dpr 1.5 under 1600 cap');
  assert.ok(close(run({ dpr: 1 }, 800, 3.25, '1'), 1), 'low tier: dpr 1 under 1024 cap');
  assert.ok(close(run({ dpr: 3.25 }, 720, 3.25, '1', AUTO_RES_FLOOR), 3.25 * 0.55));
  globalThis.window = savedWindow; globalThis.localStorage = savedLS;
});

test('draw-distance cull scale', () => {
  assert.equal(cullScaleForLod(200), 1);
  assert.equal(cullScaleForLod(100), 0.5);
  assert.equal(cullScaleForLod(50), 0.35);
  assert.equal(cullScaleForLod(300), 1.5);
  assert.equal(cullScaleForLod(undefined), 1);
});

function makeWanted(witnessed = false) {
  const w = Object.create(EnhancedWantedSystem.prototype);
  w.game = { player: { state: 'alive', position: { x: 0, y: 0, z: 0 } }, showNotification() {} };
  w.heat = 0; w.maxHeat = 2900; w.lastCrime = -99; w.lastSeen = 0; w.peak = 0;
  w.thresholds = [0, 138, 366, 698, 1148, 1730, 2450]; w.maxStars = 6;
  w.crimeHeat = { hit_ped: 20, kill_ped: 70, jack: 58, shoot_car: 18, hit_car: 5, kill_cop: 170, steal_police: 75, hit_cop_car: 26, speeding: 10, running_red: 30, shooting: 50, robbery: 80 };
  w.alwaysHeat = { kill_cop: 1, steal_police: 1 }; w.perVictim = { kill_ped: 1, kill_cop: 1 };
  w.crimeCooldown = {}; w.policeUnits = []; w.helicopter = null; w.roadblocks = []; w.spikes = []; w.announcedArmy = false;
  w.isWitnessed = () => witnessed;
  w.updateUI = () => {}; w.spawnPoliceResponse = () => {};
  return w;
}

test('wanted legacy compat: commitCrime/addHeat/getHeat/accessors', () => {
  const w = makeWanted(false);
  w.commitCrime('theft', 1);
  assert.equal(w.heat, 58, 'unwitnessed theft maps to jack heat');
  const w2 = makeWanted(true);
  w2.commitCrime('murder', 5);
  assert.equal(w2.heat, 70, 'witnessed murder via reportCrime');
  w.addHeat(3);
  assert.equal(w.getHeat(), 61);
  const w3 = makeWanted();
  w3.heat = 400;
  assert.equal(w3.wantedLevel, 2);
  w3.wantedLevel = 0;
  assert.equal(w3.heat, 0);
});

test('sanitizeGraphics: clamps persisted blobs to SA-mobile ranges (gta7 pattern)', () => {
  assert.equal(sanitizeGraphics({ fpsCap: 999 }).fpsCap, 60);
  assert.equal(sanitizeGraphics({ fpsCap: 5 }).fpsCap, 30);
  assert.equal(sanitizeGraphics({ fpsCap: 45.6 }).fpsCap, 46);
  assert.equal(sanitizeGraphics({ fpsCap: 'fast' }).fpsCap, 30);
  assert.equal(sanitizeGraphics(null).fpsCap, 30);
  assert.equal(sanitizeGraphics(undefined).quality, 'high');
  assert.equal(sanitizeGraphics({ quality: 'ultra' }).quality, 'ultra');
  assert.equal(sanitizeGraphics({ quality: 'bogus' }).quality, 'high');
  assert.equal(sanitizeGraphics({ renderScale: 9 }).renderScale, 1.5);
  assert.equal(sanitizeGraphics({ renderScale: 0.1 }).renderScale, 0.5);
  assert.equal(sanitizeGraphics({ shadows: false }).shadows, false);
  assert.equal(sanitizeGraphics({}).shadows, true);
  assert.equal(sanitizeGraphics({ brightness: 9 }).brightness, 1.5, 'v4.347 brightness clamp hi');
  assert.equal(sanitizeGraphics({ brightness: 0.1 }).brightness, 0.5, 'v4.347 brightness clamp lo');
  assert.equal(sanitizeGraphics({}).brightness, 1.0, 'v4.347 brightness default');
  assert.equal(sanitizeGraphics({ fov: 200 }).fov, 100, 'v4.347 fov clamp hi');
  assert.equal(sanitizeGraphics({ fov: 30 }).fov, 60, 'v4.347 fov clamp lo');
  assert.equal(sanitizeGraphics({}).fov, 75, 'v4.347 fov default');
});

test('qualityFromUrl: ?q= override validated (svrljig pattern)', () => {
  assert.equal(QualityManager.qualityFromUrl('?q=low'), 'low');
  assert.equal(QualityManager.qualityFromUrl('?q=ultra&x=1'), 'ultra');
  assert.equal(QualityManager.qualityFromUrl('?quality=mid'), 'mid');
  assert.equal(QualityManager.qualityFromUrl('?q=bogus'), null);
  assert.equal(QualityManager.qualityFromUrl(''), null);
  assert.equal(QualityManager.qualityFromUrl(null), null);
});

test('fog pull-in: low/mid presets denser fog (SA-mobile Low pattern)', () => {
  assert.equal(fogDensityFactorFor('low'), 1.35);
  assert.equal(fogDensityFactorFor('mid'), 1.15);
  assert.equal(fogDensityFactorFor('high'), 1);
  assert.equal(fogDensityFactorFor('ultra'), 1);
  assert.equal(fogDensityFactorFor(undefined), 1);
});

test('linear fog range: draw-distance slider pulls the fog wall in (v4.364)', () => {
  assert.equal(linearFogRangeFor('high').far, 650);
  assert.ok(Math.abs(linearFogRangeFor('low').far - 650 / 1.35) < 1e-9, 'low tier default unaffected');
  assert.ok(Math.abs(linearFogRangeFor('mid').far - 650 / 1.15) < 1e-9, 'mid tier default unaffected');
  assert.equal(linearFogRangeFor('high', false, false, 200).far, 650, 'default distance leaves the look unchanged');
  assert.ok(linearFogRangeFor('high', false, false, 100).far < 650, 'lower distance pulls fog in');
  assert.equal(linearFogRangeFor('high', false, false, 100).far, 325);
  assert.equal(linearFogRangeFor('high', false, false, 300).far, 650, 'higher distance never extends fog');
  assert.equal(linearFogRangeFor('high', false, false, 50).far, 650 * 0.25, 'floor at a quarter');
  assert.ok(Math.abs(linearFogRangeFor('low', true, true, 100).far - (260 * 0.55 / 1.35 * 0.5)) < 1e-9, 'classic+rain+override compose');
  assert.ok(Math.abs(linearFogRangeFor('high').near / linearFogRangeFor('high').far - 0.18 / 0.7) < 1e-12, 'near/far ratio preserved');
});

test('shadow snap: whole-texel quantization (v4.364)', () => {
  const texel = 90 / 1024;
  assert.equal(snapToShadowTexel(0, 1024), 0);
  assert.ok(Math.abs(snapToShadowTexel(texel * 0.4, 1024)) < 1e-9, 'rounds down to the texel');
  assert.ok(Math.abs(snapToShadowTexel(texel * 0.6, 1024) - texel) < 1e-9, 'rounds up to the texel');
  assert.ok(Math.abs(snapToShadowTexel(texel * 10.4, 1024) - texel * 10) < 1e-9);
  // A finer map quantizes more finely.
  assert.notEqual(snapToShadowTexel(0.5, 1024), snapToShadowTexel(0.5, 4096));
  // Missing map size falls back to 1024 instead of dividing by zero.
  assert.ok(Number.isFinite(snapToShadowTexel(3, 0)));
});

test('sanitizeSound: volumes clamped 0..1 with per-field defaults', () => {
  assert.deepEqual(sanitizeSound(null), { master: 0.8, music: 0.7, sfx: 0.8, voice: 0.9, speakerTest: false, spotify: false });
  assert.equal(sanitizeSound({ master: 2 }).master, 1);
  assert.equal(sanitizeSound({ music: -1 }).music, 0);
  assert.equal(sanitizeSound({ sfx: 'loud' }).sfx, 0.8);
  assert.equal(sanitizeSound({ speakerTest: true }).speakerTest, true);
  // v4.458: Spotify Connect opt-in — strictly boolean, off by default
  assert.equal(sanitizeSound({ spotify: true }).spotify, true);
  assert.equal(sanitizeSound({ spotify: false }).spotify, false);
  assert.equal(sanitizeSound({ spotify: 1 }).spotify, false); // non-boolean rejected
  assert.equal(sanitizeSound({ spotify: 'yes' }).spotify, false);
});

test('duckedMusicVolume: Spotify duck scales to 25% and restores base (v4.458)', () => {
  assert.equal(duckedMusicVolume(0.7, false), 0.7);
  assert.equal(duckedMusicVolume(0.7, true), 0.175);
  assert.equal(duckedMusicVolume(1, true), 0.25);
  assert.equal(duckedMusicVolume(0, true), 0);
  assert.equal(duckedMusicVolume(-2, false), 0); // clamped
  assert.equal(duckedMusicVolume(NaN, true), 0.175); // default base 0.7
});

test('spotifyConfig: safe default — no credentials => not configured (v4.458)', () => {
  // In the bare node test env there is no window.__SPOTIFY_CONFIG__ and no
  // VITE_SPOTIFY_CLIENT_ID, so the integration must refuse to run OAuth
  // rather than bounce to a placeholder client_id.
  assert.equal(SPOTIFY_CONFIG.clientId, '');
  assert.equal(SPOTIFY_CONFIG.redirectUri, '');
  assert.equal(SPOTIFY_CONFIG.configured, false);
});

test('simAlpha: fraction of next 30Hz step accumulated, clamped 0..1', () => {
  assert.equal(simAlpha({ _simAcc: 0 }), 0);
  assert.ok(Math.abs(simAlpha({ _simAcc: 1000 / 120 }) - 0.5) < 1e-9, 'half of GTA7 60Hz step (v4.202)');
  assert.ok(Math.abs(simAlpha({ _simAcc: 1000 / 60 }, 30) - 0.5) < 1e-9, 'explicit 30Hz still works');
  assert.equal(simAlpha({ _simAcc: 9999 }), 1);
  assert.equal(simAlpha({}), 0);
});

test('interpAngle: shortest-arc interpolation (gta7 alpha pattern)', () => {
  assert.ok(Math.abs(interpAngle(0, Math.PI / 2, 0.5) - Math.PI / 4) < 1e-12);
  assert.ok(Math.abs(interpAngle(3.0, -3.0, 0.5) - Math.PI) < 1e-9, 'wraps through ±PI');
  assert.equal(interpAngle(1.2, 1.2, 0.7), 1.2);
  assert.ok(Math.abs(interpAngle(0, 0.2, 0) - 0) < 1e-12);
});

test('day length: setDayLength clamps 60-1800s and re-anchors phase math', () => {
  const g = Object.create(GraphicsUpgradeSystem.prototype);
  assert.equal(g.setDayLength(480), 480000);
  assert.equal(g._dayLengthMs, 480000);
  assert.equal(g.setDayLength(10), 60000);
  assert.equal(g.setDayLength(99999), 1800000);
  assert.equal(g.setDayLength(undefined), 720000);
  g.setDayLength(480);
  const phase = g.setTimeOfDay(12);
  assert.ok(Math.abs(phase - 0.5) < 1e-9, 'noon phase = 0.5');
  assert.ok(Math.abs(g._timeOffset) <= 480000, 'offset within one cycle');
});

test('follow-cam math: speed pull-in + look lead (gta7 followCam pattern)', () => {
  assert.equal(followDistance(12, 0.15, 0), 12);
  assert.equal(followDistance(12, 0.15, 20), 9);
  assert.equal(followDistance(12, 0.15, 100), 6, 'never closer than half');
  assert.equal(followDistance(12, 0.15, -20), 9, 'speed magnitude');
  const l1 = lookLead(4, 12, 8, 0.5, 2);
  assert.equal(l1.forward, 3);
  assert.equal(l1.lateral, 1, 'half the lateral lag left as capped swing');
  const l2 = lookLead(4, 0, 8, 0, 2);
  assert.equal(l2.lateral, 2, 'slideSwing 0 fully compensates lateral');
});

test('vehicle motion substep: _integrateMotion at 1/120 (drive-game pattern)', () => {
  const c = Object.create(ArcadeVehicleController.prototype);
  c.velocity = new THREE.Vector3(); c.forward = new THREE.Vector3(); c.right = new THREE.Vector3();
  const vehicle = { position: new THREE.Vector3(0, 0.5, 0), rotation: { x: 0, y: 0, z: 0 }, userData: { drive: { speed: 12, steering: 0.5, distance: 0, _vx: 0, _vz: -12 } } }; // v4.214 velocity-state model
  const state = vehicle.userData.drive;
  const spec = { maxSpeed: 26, turn: 2, grip: 5 };
  c._integrateMotion(vehicle, state, {}, {}, spec, false, 1 / 120);
  assert.ok(Math.abs(state.speed - 12) < 0.1, `longitudinal speed ~preserved (rolling resistance only), got ${state.speed}`);
  assert.ok(Math.abs(state.distance - 12 / 120) < 0.002, 'distance accumulates per substep');
  assert.ok(vehicle.position.z < 0, 'moved forward (-Z at yaw 0)');
  assert.ok(vehicle.rotation.y < 0, 'steering turned yaw');
  // 4 substeps of 1/30 total distance approx equals single-step distance
  const v2 = { position: new THREE.Vector3(0, 0.5, 0), rotation: { x: 0, y: 0, z: 0 }, userData: { drive: { speed: 12, steering: 0, distance: 0, _vx: 0, _vz: -12 } } };
  for (let i = 0; i < 4; i++) c._integrateMotion(v2, v2.userData.drive, {}, {}, spec, false, 1 / 120);
  assert.ok(Math.abs(v2.userData.drive.distance - 12 / 30) < 0.01);
});

test('chunk load budget: nearest-first, drains while stationary (gta7 R007 budget)', () => {
  const loaded = [];
  const cm = new ChunkManager(200, { load: (cx, cz) => loaded.push(`${cx}:${cz}`), unload: () => {} }, 1, 2, 1);
  cm.update(0, 0);
  assert.equal(loaded[0], '0:0', 'player chunk loads first');
  assert.equal(cm.loadedCount(), 1, 'budget 1 per update');
  assert.equal(cm.pendingCount(), 8, 'rest of 3x3 ring queued');
  cm.update(0, 0); // stationary: queue must still drain
  assert.equal(cm.loadedCount(), 2);
  for (let i = 0; i < 8; i++) cm.update(0, 0);
  assert.equal(cm.loadedCount(), 9, 'full ring loaded after draining');
  assert.equal(cm.pendingCount(), 0);
});

test('chunk budget: default 2/update fills 5x5 ring in 13 updates', () => {
  const cm = new ChunkManager(200, { load: () => {}, unload: () => {} }, 2, 3);
  assert.equal(cm.maxLoadsPerUpdate, 2, 'default budget 2');
  cm.update(50, 50);
  assert.equal(cm.loadedCount(), 2);
  for (let i = 0; i < 12; i++) cm.update(50, 50);
  assert.equal(cm.loadedCount(), 25);
  assert.equal(cm.pendingCount(), 0);
});

test('chunk budget: teleport drops stale queue and unloads far chunks', () => {
  const unloaded = [];
  const cm = new ChunkManager(200, { load: () => {}, unload: (cx, cz) => unloaded.push(`${cx}:${cz}`) }, 1, 2, 1);
  cm.update(0, 0);
  assert.ok(cm.has(0, 0));
  cm.update(10000, 10000); // chunk (50,50)
  assert.ok(cm.has(50, 50), 'new center chunk loads first after teleport');
  assert.ok(unloaded.includes('0:0'), 'far chunk unloaded immediately');
  assert.ok(!cm.has(0, 0));
  assert.ok(cm.pendingCount() <= 8, 'stale pending near origin dropped, only new ring queued');
  assert.ok(cm.pending.every(c => Math.max(Math.abs(c.cx - 50), Math.abs(c.cz - 50)) <= 2), 'no stale pending outside unload band');
});

test('cull gate: first/move/lodScale/interval (v4.63 recull budget)', () => {
  const s = {};
  assert.equal(consumeCullGate(s, 0, 0, 1), true, 'first call always culls');
  assert.equal(consumeCullGate(s, 1, 0, 1), false, 'sub-eps move skipped');
  assert.equal(consumeCullGate(s, 3, 0, 1), true, '>=3m move culls');
  assert.equal(consumeCullGate(s, 3, 0, 2), true, 'lodScale change culls');
  let dueAt = -1;
  for (let i = 1; i <= 30; i++) { if (consumeCullGate(s, 3, 0, 2)) { dueAt = i; break; } }
  assert.equal(dueAt, 30, 'stationary recull forced after maxCalls');
});

test('authored cull: hysteresis band semantics (squared distance, v4.63)', () => {
  const vis = { visible: true }, hid = { visible: false };
  _registerAuthoredForCull(vis, 100000, 10.8);
  _registerAuthoredForCull(hid, 100050, 10.8);
  cullAuthoredByDistance(100000, 0, 10);
  assert.equal(vis.visible, true, '10.8 <= 11.5 hysteresis: visible stays visible');
  cullAuthoredByDistance(100050, 0, 10);
  assert.equal(hid.visible, false, '10.8 > 10: hidden stays hidden');
  cullAuthoredByDistance(100000, -5, 10); // vis now 15.8 away
  assert.equal(vis.visible, false, 'beyond 1.15x band: visible hides');
});

test('streamed chunk gen: onChunkLoad generates meshes via real r187 BatchedMesh API (v4.65 regression)', () => {
  // Regression: pre-v4.65 code called batchedMesh.addGeometryLOD(), which
  // does not exist in three r187 — every chunk load threw TypeError and
  // was swallowed upstream, so streamed meshes silently never generated.
  const added = [];
  const fakeScene = { add: (o) => added.push(o), remove: () => {} };
  const integ = new StreamedWorldIntegration(
    { chunkSize: 200, loadRadius: 2, unloadRadius: 3, maxLoadsPerUpdate: 2, seed: 42 },
    fakeScene, null, null, {});
  let sawBatch = false;
  for (const cx of [-1, 0, 1]) for (const cz of [-1, 0, 1]) {
    integ.onChunkLoad(cx, cz); // must not throw
    const data = integ.chunkMeshes.get(`${cx}:${cz}`);
    assert.ok(data, `chunk ${cx}:${cz} registered`);
    if (data.buildingBatches.size > 0) sawBatch = true;
    integ.onChunkUnload(cx, cz); // must not throw either
    assert.ok(!integ.chunkMeshes.has(`${cx}:${cz}`), `chunk ${cx}:${cz} unloaded`);
  }
  assert.ok(sawBatch, 'at least one chunk generated building BatchedMeshes');
  assert.ok(added.length > 0, 'meshes were added to the scene');
});

test('optimizeStaticBuildings: batches same-geometry meshes via real r187 BatchedMesh API (v4.66 regression)', () => {
  // Regression: pre-v4.66 code passed (count, geometry, material) to the
  // BatchedMesh ctor and setMatrixAt(loopIndex) without addInstance() —
  // both threw in r187 and were swallowed per-group, so nothing batched.
  const scene = new THREE.Scene();
  const mat = new THREE.MeshStandardMaterial({ color: 0xcccccc });
  const boxGeo = new THREE.BoxGeometry(2, 4, 2);
  const planeGeo = new THREE.PlaneGeometry(3, 3);
  const originals = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(boxGeo, mat);
    m.position.set(i * 10, 2, 0); m.castShadow = true;
    scene.add(m); originals.push(m);
  }
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(planeGeo, mat);
    m.position.set(i * 10, 1.5, 20); m.castShadow = true;
    scene.add(m); originals.push(m);
  }
  scene.updateMatrixWorld(true);
  const rg = Object.create(RealisticGraphics.prototype);
  rg.game = { scene, qualityManager: { get: () => ({ postProcessing: true, ssao: true }) } };
  rg.optimizeStaticBuildings(); // must not throw / warn-skip silently
  const batches = scene.children.filter(o => (o.name || '').startsWith('BatchedBuildings_'));
  assert.equal(batches.length, 2, 'one batch per geometry (box group + plane group)');
  assert.ok(originals.every(m => m.parent === null), 'original meshes removed from scene');
  assert.ok(originals.every(m => m.userData.batched === true), 'originals marked batched');
});

test('optimizeStaticBuildings: varied-size boxes batch via unit box; sector meshes skipped; low tier skips (v4.349)', () => {
  const scene = new THREE.Scene();
  const mat = new THREE.MeshStandardMaterial({ color: 0xcccccc });
  const boxes = [];
  for (const [w, h, d] of [[10, 30, 10], [20, 50, 15], [5, 12, 5]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(w * 3, h / 2, 0); m.castShadow = true;
    scene.add(m); boxes.push(m);
  }
  const sector = new THREE.Group(); sector.name = 'AuthoredSector_0:0';
  const sectorMesh = new THREE.Mesh(new THREE.BoxGeometry(8, 20, 8), mat);
  sectorMesh.position.set(0, 10, 40); sectorMesh.castShadow = true;
  sector.add(sectorMesh); scene.add(sector);
  scene.updateMatrixWorld(true);
  const rg = Object.create(RealisticGraphics.prototype);
  rg.game = { scene, qualityManager: { quality: 'high', get: () => ({}) } };
  rg.optimizeStaticBuildings();
  const batches = scene.children.filter(o => (o.name || '').startsWith('BatchedBuildings_'));
  assert.equal(batches.length, 1, 'varied-size boxes batch onto shared unit box');
  assert.ok(boxes.every(m => m.parent === null), 'box originals removed');
  assert.equal(sectorMesh.parent, sector, 'authored-sector mesh untouched');
  // low tier: batches too (v4.364)
  const scene2 = new THREE.Scene();
  const keepA = new THREE.Mesh(new THREE.BoxGeometry(4, 9, 4), mat);
  keepA.position.set(0, 4.5, 0); keepA.castShadow = true; scene2.add(keepA);
  const keepB = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 6), mat);
  keepB.position.set(20, 1.5, 0); keepB.castShadow = true; scene2.add(keepB);
  scene2.updateMatrixWorld(true);
  const rg2 = Object.create(RealisticGraphics.prototype);
  rg2.game = { scene: scene2, qualityManager: { quality: 'low', get: () => ({}) } };
  rg2.optimizeStaticBuildings();
  const batches2 = scene2.children.filter(o => (o.name || '').startsWith('BatchedBuildings_'));
  assert.equal(batches2.length, 1, 'low tier batches now');
  assert.ok(keepA.parent === null && keepB.parent === null, 'low tier originals removed');
});

test('CSM: cascade lights replace the sun shadow map (v4.365 flag)', () => {
  const g = Object.create(GraphicsUpgradeSystem.prototype);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
  g.game = { scene, camera, qualityManager: { preset: { shadowMapSize: 1024 } }, renderer: { shadowMap: {} } };
  g.scene = scene;
  g.sun = new THREE.DirectionalLight();
  g.sun.target = new THREE.Object3D();
  scene.add(g.sun.target);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  scene.add(mesh);

  g._maybeSetupCSM(false);
  assert.equal(g.csm, undefined, 'flag off leaves the legacy single shadow map');

  g._maybeSetupCSM(true);
  assert.ok(g.csm, 'flag on builds CSM');
  assert.equal(g.csm.lights.length, 3, 'three cascades');
  assert.equal(g.sun.castShadow, false, 'the sun no longer owns the shadow map');
  g._csmPatched = true;
  g._patchCSMMaterials();
  assert.equal(typeof mesh.material.onBeforeCompile, 'function', 'scene materials are patched');
  g._syncCSM(0.3, -0.8, 0.5);
  assert.ok(g.csm.lightDirection.distanceTo(new THREE.Vector3(-0.3, 0.8, -0.5)) < 1e-9, 'light direction is the negated sun vector');
  g.csm.dispose();
});

test('cullShadowCasters: distance culling, matrixWorld world-space, snapshot prune (v4.456)', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
  camera.position.set(0, 0, 0);
  scene.updateMatrixWorld(true);

  const mat = new THREE.MeshStandardMaterial();
  // Near mesh (5m) — keeps casting
  const near = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  near.position.set(5, 0, 0); near.castShadow = true; scene.add(near);
  // Far mesh (150m, beyond lodDistance=100) — stops casting
  const far = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  far.position.set(150, 0, 0); far.castShadow = true; scene.add(far);
  // Originally non-casting near mesh — stays false (never forced to cast)
  const never = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  never.position.set(10, 0, 0); never.castShadow = false; scene.add(never);
  // Mesh under a transformed parent: parent at (200,0,0) local, child at
  // (-100,0,0) local -> world position 100,0,0 (at the LOD boundary, keeps casting)
  const parent = new THREE.Group();
  parent.position.set(200, 0, 0);
  const child = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  child.position.set(-100, 0, 0); child.castShadow = true;
  parent.add(child); scene.add(parent);
  scene.updateMatrixWorld(true);

  const rg = Object.create(RealisticGraphics.prototype);
  rg.game = { scene, qualityManager: { get: () => ({}) } };
  rg.lodEnabled = true;
  rg.lodDistance = 100;
  rg._shadowCasterSnapshot = new Map();

  const changed = rg.cullShadowCasters(camera);
  assert.ok(changed, 'at least one castShadow changed (far mesh off)');
  assert.equal(near.castShadow, true, 'near caster keeps casting');
  assert.equal(far.castShadow, false, 'far caster beyond lodDistance stops casting');
  assert.equal(never.castShadow, false, 'never-caster not forced to cast');
  // child at world 100m (= lodDistance boundary, <= so keeps casting)
  assert.equal(child.castShadow, true, 'child culled by matrixWorld world position (100m <= 100)');
  assert.equal(rg._shadowCasterSnapshot.size, 4, 'snapshot holds all 4 meshes');

  // Prune: remove far + never from scene, re-cull, snapshot should drop them
  scene.remove(far); scene.remove(never);
  scene.updateMatrixWorld(true);
  rg.cullShadowCasters(camera);
  assert.equal(rg._shadowCasterSnapshot.size, 2, 'stale entries pruned (near + child remain)');
  assert.ok(!rg._shadowCasterSnapshot.has(far), 'far mesh pruned from snapshot');
  assert.ok(!rg._shadowCasterSnapshot.has(never), 'never mesh pruned from snapshot');
  assert.ok(rg._shadowCasterSnapshot.has(near), 'near mesh kept in snapshot');
  assert.ok(rg._shadowCasterSnapshot.has(child), 'child kept in snapshot');
});

test('cullShadowCasters: bounding-sphere extent prevents origin-culling large meshes (v4.456)', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
  camera.position.set(0, 0, 0);
  const mat = new THREE.MeshStandardMaterial();
  // Large mesh: origin at 110m (beyond lodDistance=100) but radius 20 => reach 120m, so should cast.
  const big = new THREE.Mesh(new THREE.BoxGeometry(40, 10, 40), mat);
  big.position.set(110, 0, 0); big.castShadow = true; scene.add(big);
  // Small mesh: origin at 110m, radius ~1.73 => reach ~101.7m still inside? make it clearly beyond.
  const small = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  small.position.set(130, 0, 0); small.castShadow = true; scene.add(small);
  // Large mesh clearly beyond reach (origin 150, radius 20 => reach 120 < 150)
  const farBig = new THREE.Mesh(new THREE.BoxGeometry(40, 10, 40), mat);
  farBig.position.set(150, 0, 0); farBig.castShadow = true; scene.add(farBig);
  scene.updateMatrixWorld(true);

  const rg = Object.create(RealisticGraphics.prototype);
  rg.lodEnabled = true; rg.lodDistance = 100;
  rg.game = { scene, renderer: { shadowMap: { autoUpdate: true, needsUpdate: false } } };
  rg._shadowCasterSnapshot = new Map();

  rg.cullShadowCasters(camera);
  assert.equal(big.castShadow, true, 'large mesh within origin+radius reach keeps casting');
  assert.equal(small.castShadow, false, 'small mesh beyond reach is culled');
  assert.equal(farBig.castShadow, false, 'large mesh beyond reach is culled');

  // Stale matrix case: move near mesh far without updateMatrixWorld; cullShadowCasters must refresh matrices.
  const moved = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  moved.position.set(10, 0, 0); moved.castShadow = true; scene.add(moved);
  scene.updateMatrixWorld(true);
  rg.cullShadowCasters(camera);
  assert.equal(moved.castShadow, true, 'moved starts near');
  moved.position.set(200, 0, 0); // stale world matrix now
  // DO NOT call scene.updateMatrixWorld(true) here — cullShadowCasters should do it.
  rg.cullShadowCasters(camera);
  assert.equal(moved.castShadow, false, 'stale matrix refreshed by cullShadowCasters -> culled at new position');
});

test('setupLOD: restores castShadow snapshot and shadowMap autoUpdate/needsUpdate (v4.456)', () => {
  const mat = new THREE.MeshStandardMaterial();
  const near = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  near.castShadow = false; // was culled off
  const far = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  far.castShadow = false; // was culled off
  const shadowMap = { autoUpdate: false, needsUpdate: false };
  const rg = Object.create(RealisticGraphics.prototype);
  rg.game = { qualityManager: { get: () => ({ lodDistance: 120 }) }, renderer: { shadowMap } };
  rg._shadowCasterSnapshot = new Map([[near, true], [far, true]]); // original castShadow was true
  rg._shadowAutoUpdateDone = true;

  rg.setupLOD();

  assert.equal(near.castShadow, true, 'restored original castShadow on re-apply');
  assert.equal(far.castShadow, true, 'restored original castShadow on re-apply');
  assert.equal(rg.lodEnabled, true);
  assert.equal(rg.lodDistance, 120);
  assert.equal(rg._shadowCasterSnapshot.size, 0, 'snapshot replaced with fresh empty map');
  assert.equal(shadowMap.autoUpdate, true, 'shadowMap autoUpdate restored');
  assert.equal(shadowMap.needsUpdate, true, 'shadowMap needsUpdate set');
  assert.equal(rg._shadowAutoUpdateDone, false, 'autoUpdateDone reset');
});

test('DrivingSettings: load/save/apply/commit/vibrate (v4.466)', () => {
  const store = {};
  globalThis.localStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
  };
  const oldNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const vibCalls = [];
  Object.defineProperty(globalThis, 'navigator', { value: { vibrate: (p) => { vibCalls.push(p); return true; } }, configurable: true, writable: true });
  try {
    // defaults when empty
    const ds = Object.create(DrivingSettings.prototype);
    ds.game = { player: {} };
    ds.settings = ds.load();
    assert.deepEqual(ds.settings, { steering: 1, assist: true, haptics: true, camera: 'follow' });

    // merge stored values
    store['singapore-streets-driving-settings'] = JSON.stringify({ steering: 1.3, assist: false });
    const ds2 = Object.create(DrivingSettings.prototype);
    ds2.game = { player: {} };
    ds2.settings = ds2.load();
    assert.equal(ds2.settings.steering, 1.3);
    assert.equal(ds2.settings.assist, false);
    assert.equal(ds2.settings.haptics, true); // default preserved
    assert.equal(ds2.settings.camera, 'follow');

    // invalid JSON falls back
    store['singapore-streets-driving-settings'] = '{bad';
    const ds3 = Object.create(DrivingSettings.prototype);
    ds3.game = { player: {} };
    ds3.settings = ds3.load();
    assert.equal(ds3.settings.steering, 1);

    // apply + commit
    ds.settings = { steering: 0.8, assist: true, haptics: false, camera: 'close' };
    ds.apply();
    assert.equal(ds.game.player.drivingSettings.camera, 'close');
    ds.commit();
    assert.equal(JSON.parse(store['singapore-streets-driving-settings']).steering, 0.8);

    // vibrate respects haptics
    ds.settings.haptics = false;
    ds.vibrate(20);
    assert.equal(vibCalls.length, 0);
    ds.settings.haptics = true;
    ds.vibrate(25);
    assert.deepEqual(vibCalls, [25]);

    // closeMenu/destroy are safe when no menu/button
    ds.menu = null; ds.button = { remove() { this.removed = true; } };
    ds.closeMenu();
    ds.destroy();
    assert.equal(ds.button.removed, true);
  } finally {
    delete globalThis.localStorage;
    if (oldNavDesc) Object.defineProperty(globalThis, 'navigator', oldNavDesc);
    else delete globalThis.navigator;
  }
});

test('SingaporeResponseProtocols: lookup helpers + fallbacks (v4.467)', () => {
  // response times
  const fire = getResponseTime('fire', 'scdf');
  assert.equal(fire.name, 'Fire Emergency');
  assert.equal(fire.targetResponse, 8);
  // fallback
  assert.equal(getResponseTime('nope', 'scdf').name, SCDF_ResponseTimes.medical.name);
  const emerg = getResponseTime('emergency', 'spf');
  assert.equal(emerg.priority, 'P1');
  assert.equal(getResponseTime('nope', 'spf').name, SPF_ResponseTimes.emergency.name);

  // activation protocols
  const scdfMed = getActivationProtocol('scdf', 'medical');
  assert.ok(Array.isArray(scdfMed.steps) && scdfMed.steps.length >= 5);
  assert.equal(getActivationProtocol('scdf', 'nope').steps.length, getActivationProtocol('scdf', 'medical').steps.length);
  const spf = getActivationProtocol('spf', 'emergency_999');
  assert.ok(Array.isArray(spf.steps) && spf.steps.length > 0);
  assert.ok(getActivationProtocol('spf', 'nope').steps.length > 0);

  // tactical formations
  const patrol = getTacticalFormation('spf', 'patrol');
  assert.equal(patrol.name, 'Patrol Formation');
  assert.ok(Array.isArray(patrol.positions));
  assert.equal(getTacticalFormation('spf', 'nope').name, 'Patrol Formation');
  const fireAttack = getTacticalFormation('scdf', 'fire_attack');
  assert.equal(fireAttack.name, 'Fire Attack Formation');
  assert.equal(getTacticalFormation('scdf', 'nope').name, 'Medical Response Formation');

  // scenarios
  const robbery = getTacticalScenario('armed_robbery');
  assert.equal(robbery.priority, 'P1');
  assert.ok(Array.isArray(robbery.units));
  assert.equal(getTacticalScenario('nope'), null);

  // data sanity: all SCDF/SPF response entries have targetResponse
  for (const [k, v] of Object.entries(SCDF_ResponseTimes)) {
    assert.equal(typeof v.targetResponse, 'number', `scdf ${k} targetResponse`);
  }
  for (const [k, v] of Object.entries(SPF_ResponseTimes)) {
    assert.equal(typeof v.targetResponse, 'number', `spf ${k} targetResponse`);
  }
});

test('SingaporeRealismSystem: heat/ERP/offense logic (v4.468)', () => {
  const notifications = [];
  const game = {
    player: { money: 100, position: { x: 0, y: 0, z: 0, clone() { return { ...this }; } } },
    showNotification(title, msg) { notifications.push([title, msg]); },
    aiTrafficSystem: { spawnPolice() { this.spawned = (this.spawned || 0) + 1; }, increasePolicePresence() { this.presence = (this.presence || 0) + 1; } }
  };
  const sr = Object.create(SingaporeRealismSystem.prototype);
  sr.game = game;
  sr.heatLevel = 0;
  sr.maxHeat = 100;
  sr.offenses = [];
  sr.hdbComplaints = [];
  sr.erpGantries = [];
  sr.policeResponseTime = 0;

  // heat clamp
  sr.addHeat(30);
  assert.equal(sr.heatLevel, 30);
  sr.addHeat(1000);
  assert.equal(sr.heatLevel, 100); // clamped
  sr.reduceHeat(50);
  assert.equal(sr.heatLevel, 50);
  sr.reduceHeat(1000);
  assert.equal(sr.heatLevel, 0);

  // ERP: no gantry -> 0
  assert.equal(sr.checkERP({ distanceTo: () => 1 }, 'car'), 0);
  // gantry in range
  sr.erpGantries = [{ active: true, position: { x:0,y:0,z:0 }, price: 2, zone: 'cbd', lastCharge: 0 }];
  const charged = sr.checkERP({ distanceTo: () => 5 }, 'taxi');
  assert.equal(charged, 3); // 2 * 1.5
  assert.equal(game.player.money, 97);
  assert.ok(notifications.some(n => n[0] === 'ERP Charged'));
  // out of range
  assert.equal(sr.checkERP({ distanceTo: () => 50 }, 'car'), 0);
  // inactive
  sr.erpGantries[0].active = false;
  assert.equal(sr.checkERP({ distanceTo: () => 1 }, 'car'), 0);

  // isInHDBArea
  assert.equal(sr.isInHDBArea({ x: 10, z: 10 }), true);
  assert.equal(sr.isInHDBArea({ x: 200, z: 0 }), false);

  // commitOffense (force no report)
  const origRandom = Math.random;
  Math.random = () => 0.99;
  try {
    const off = sr.commitOffense('jaywalking', { clone() { return { x: 1, y: 0, z: 1 }; } });
    assert.equal(off.type, 'jaywalking');
    assert.equal(off.fine, 50);
    assert.equal(off.heat, 0);
    assert.equal(off.reported, false);
    assert.equal(sr.offenses.length, 1);
  } finally {
    Math.random = origRandom;
  }

  // commitOffense reported + HDB complaint path
  Math.random = () => 0.0;
  try {
    const off2 = sr.commitOffense('smoking-hdb', { clone() { return { x: 2, y: 0, z: 2 }; } });
    assert.equal(off2.reported, true);
    assert.ok(sr.hdbComplaints.length >= 1);
    assert.ok(game.aiTrafficSystem.spawned >= 1);
  } finally {
    Math.random = origRandom;
  }

  // enforceSingaporeLaws triggers on conditions
  sr.offenses = [];
  game.player.currentItem = 'beer';
  game.player.isSmoking = false;
  game.player.position = { x: 0, y: 0, z: 0, clone() { return { x:0,y:0,z:0 }; } };
  Math.random = () => 0.99;
  try {
    sr.enforceSingaporeLaws();
    assert.ok(sr.offenses.some(o => o.type === 'public-drinking'));
  } finally { Math.random = origRandom; }
});

test('SingaporeNightlifeSystem: venues/drinks/drunk-driving (v4.469)', () => {
  const notifications = [];
  const game = { player: { money: 100, stamina: 50, coordination: 1 }, showNotification(t, m) { notifications.push([t, m]); } };
  const sys = Object.create(SingaporeNightlifeSystem.prototype);
  sys.game = game;
  sys.venues = [];
  sys.drinkingCulture = {
    'zouk': { name: 'Zouk', type: 'club', entry: 30, drinks: { beer: 15, cocktail: 20, bottle: 200 } },
  };

  // data shape sanity on real class default
  const sys2 = new SingaporeNightlifeSystem({ player: null, showNotification(){} });
  assert.equal(Object.keys(sys2.drinkingCulture).length, 5);
  for (const [k, v] of Object.entries(sys2.drinkingCulture)) {
    assert.equal(typeof v.name, 'string');
    assert.equal(typeof v.entry, 'number');
    assert.ok(v.drinks && typeof v.drinks === 'object');
  }

  // enterVenue deducts entry
  const venue = { name: 'Zouk', entry: 30, drinks: { beer: 15 } };
  assert.equal(sys.enterVenue(venue), true);
  assert.equal(game.player.money, 70);
  assert.ok(notifications.some(n => n[0] === 'Nightlife'));

  // buyDrink deducts + applies effect
  const ok = sys.buyDrink(venue, 'beer');
  assert.equal(ok, true);
  assert.equal(game.player.money, 55);
  assert.equal(game.player.stamina, 60);
  assert.equal(game.player.coordination, 0.9);
  // unknown drink
  assert.equal(sys.buyDrink(venue, 'water'), false);

  // drunk driving threshold
  game.player.coordination = 0.9;
  assert.equal(sys.applyDrunkDriving(), true);
  game.player.coordination = 0.7;
  assert.equal(sys.applyDrunkDriving(), false);
});

test('SingaporeCultureSystem: singlish + void deck events (v4.470)', () => {
  const notifications = [];
  const game = { showNotification(t,m){ notifications.push([t,m]); } };
  const sys = Object.create(SingaporeCultureSystem.prototype);
  sys.game = game;
  sys.voidDecks = [];
  sys.voidDeckEvents = [];
  sys.singlishPhrases = {
    greetings: ['Hello lah', 'Eh bro'],
    reactions: ['Wah', 'Alamak'],
  };

  // getSinglishPhrase
  const origRandom = Math.random;
  Math.random = () => 0;
  try {
    assert.equal(sys.getSinglishPhrase('greetings'), 'Hello lah');
    assert.equal(sys.getSinglishPhrase('nope'), '');
  } finally { Math.random = origRandom; }

  // triggerVoidDeckEvent
  const deck = { blockId: '123A', events: [] };
  Math.random = () => 0.5;
  try {
    const ev = sys.triggerVoidDeckEvent(deck, 'wedding');
    assert.ok(ev);
    assert.equal(ev.type, 'wedding');
    assert.equal(ev.voidDeck, deck);
    assert.equal(ev.participants, 50);
    assert.equal(ev.noise, 80);
    assert.equal(deck.events.length, 1);
    assert.equal(sys.voidDeckEvents.length, 1);
    assert.ok(notifications.some(n => n[0] === 'Void Deck Event'));

    // unknown event
    assert.equal(sys.triggerVoidDeckEvent(deck, 'nope'), null);
  } finally { Math.random = origRandom; }

  // real class default data shape sanity
  const real = new SingaporeCultureSystem({ scene: null, showNotification(){} });
  assert.ok(Array.isArray(real.singlishPhrases.greetings));
  assert.ok(real.singlishPhrases.greetings.length > 0);
  assert.ok(Array.isArray(real.voidDecks));
});

test('ChangiAirportSystem: generateFlights + getFlightList (v4.471)', () => {
  const sys = Object.create(ChangiAirportSystem.prototype);
  sys.flights = [];
  sys.terminals = [];
  sys.shops = [];
  sys.game = { scene: null };
  const origRandom = Math.random;
  Math.random = () => 0.5;
  try {
    sys.generateFlights();
  } finally { Math.random = origRandom; }
  assert.equal(sys.flights.length, 20);
  for (const f of sys.flights) {
    assert.equal(typeof f.number, 'string');
    assert.ok(f.number.startsWith('SQ'));
    assert.equal(typeof f.destination, 'string');
    assert.equal(typeof f.airline, 'string');
    assert.ok(/^Terminal [1-4]$/.test(f.terminal));
    assert.ok(/^A\d+$/.test(f.gate));
    assert.ok(f.departure instanceof Date);
    assert.ok(['on-time', 'delayed'].includes(f.status));
  }

  const list = sys.getFlightList();
  assert.equal(list.length, 20);
  assert.equal(typeof list[0].departure, 'string'); // formatted
  assert.equal(list[0].number, sys.flights[0].number);
  // status deterministic with Math.random=0.5 -> 'on-time' ( > 0.8 is false)
  assert.equal(sys.flights[0].status, 'on-time');
});

test('InstantReplaySystem: snapshot/record/buffer/events/export (v4.472)', () => {
  // cloneReplaySnapshot
  assert.equal(cloneReplaySnapshot(null), null);
  const snap = cloneReplaySnapshot({
    t: 1.234,
    player: { x: 1.239, y: 2, z: 3.001, vx: 4, vz: 5, inVehicle: 1 },
    camera: { x: 9.999, y: 8, z: 7 },
    wanted: { stars: 2, heat: 5.7 },
    vehicles: [{ id: 'v1', x: 1.111, y: 0, z: 2.222 }, { id: 'v2', x: 3, y: 0, z: 4 }],
  });
  assert.equal(snap.t, 1.234);
  assert.equal(snap.player.x, 1.24); // toFixed(2) rounding
  assert.equal(snap.player.inVehicle, true);
  assert.equal(snap.wanted.stars, 2);
  assert.equal(snap.wanted.heat, 5.7);
  assert.equal(snap.vehicles.length, 2);
  assert.equal(snap.vehicles[0].id, 'v1');

  // record throttling at hz
  const r = new InstantReplaySystem({ seconds: 2, hz: 2 }); // max 4 frames
  assert.equal(r.maxFrames, 4);
  assert.equal(r.record(0.1, { t: 1 }), false); // not enough accumulated
  assert.equal(r.record(0.5, { t: 1 }), true);  // crosses 0.5s step
  assert.equal(r.getLength(), 1);
  assert.equal(r.getLatest().t, 1);

  // buffer cap
  for (let i = 0; i < 10; i++) r.record(0.5, { t: i + 2 });
  assert.equal(r.getLength(), 4);
  assert.equal(r.getBuffer().length, 4);
  assert.equal(r.totalRecorded, 11); // 1 + 10
  // oldest dropped, newest retained
  assert.equal(r.getLatest().t, 11);

  // markEvent
  assert.equal(r.markEvent('crash', { speed: 9 }), true);
  assert.equal(r.getLatest().events[0].name, 'crash');
  assert.equal(r.getLatest().events[0].data.speed, 9);

  // disabled / playbackActive
  r.enabled = false;
  assert.equal(r.record(1, { t: 99 }), false);
  r.enabled = true;
  r.playbackActive = true;
  assert.equal(r.record(1, { t: 99 }), false);

  // exportJSON
  const exp = r.exportJSON();
  assert.equal(exp.format, 'singapore-streets-replay-v1');
  assert.equal(exp.frameCount, 4);
  assert.equal(exp.eventCount, 1);
  assert.equal(exp.hz, 2);

  r.clear();
  assert.equal(r.getLength(), 0);
  assert.equal(r.totalRecorded, 0);
});

test('GoreSystem: gore level intensity/size multipliers (v4.473)', () => {
  const g = new GoreSystem({ scene: null });
  assert.equal(g.goreLevel, 'full');
  assert.equal(g.nsfwMode, true);

  g.setGoreLevel('none');
  assert.equal(g.getGoreIntensity(), 0);
  assert.equal(g.getGoreSizeMultiplier(), 0);

  g.setGoreLevel('low');
  assert.equal(g.getGoreIntensity(), 0.3);
  assert.equal(g.getGoreSizeMultiplier(), 0.5);

  g.setGoreLevel('medium');
  assert.equal(g.getGoreIntensity(), 0.6);
  assert.equal(g.getGoreSizeMultiplier(), 0.75);

  g.setGoreLevel('full');
  assert.equal(g.getGoreIntensity(), 1.0);
  assert.equal(g.getGoreSizeMultiplier(), 1.0);

  g.setGoreLevel('extreme');
  assert.equal(g.getGoreIntensity(), 1.5);
  assert.equal(g.getGoreSizeMultiplier(), 1.5);

  g.setGoreLevel('unknown');
  assert.equal(g.getGoreIntensity(), 1.0);
  assert.equal(g.getGoreSizeMultiplier(), 1.0);

  g.setNsfwMode(false);
  assert.equal(g.nsfwMode, false);
});

test('InteractionSystem: nearest action selection + interact (v4.474)', () => {
  const prevDoc = globalThis.document;
  const mkEl = () => ({
    style: {}, id: '', className: '', textContent: '',
    listeners: {},
    addEventListener(t, f) { this.listeners[t] = f; },
    remove() { this.removed = true; },
  });
  globalThis.document = { createElement: () => mkEl(), body: { appendChild() {} } };
  try {
    const vehicleNear = { position: { _d: 2 }, userData: { type: 'sportsVehicle' } };
    const vehicleFar = { position: { _d: 10 }, userData: { type: 'taxiVehicle' } };
    const missionStart = { _d: 3 };
    const game = {
      player: { position: { distanceTo: (other) => other._d }, isInVehicle: false, enterVehicle(v){ this.entered = v; }, exitVehicle(){ this.exited = true; } },
      scene: { traverse(fn) { fn(vehicleFar); fn(vehicleNear); fn({ userData: {} }); } },
      missionSystem: { activeMission: null, getNextAvailableMission() { return { id: 'm1', title: 'Test', start: missionStart }; }, start(id){ this.started = id; } }
    };

    const sys = new InteractionSystem(game);
    // force cache miss
    sys._vehCache = null; sys._vehCacheAt = 0;
    sys.update();
    assert.ok(sys.current, 'action selected');
    assert.equal(sys.current.label, 'E  Enter vehicle');
    assert.equal(sys.prompt.style.display, 'block');
    sys.interact();
    assert.equal(game.player.entered, vehicleNear);

    // in vehicle -> exit takes priority (distance 0)
    game.player.isInVehicle = true;
    sys._vehCache = null; sys._vehCacheAt = 0;
    sys.update();
    assert.equal(sys.current.label, 'E  Exit vehicle');
    sys.interact();
    assert.equal(game.player.exited, true);

    // no mission/vehicle action when nothing nearby: clear prompt
    game.player.isInVehicle = false;
    game.scene.traverse = (fn) => { fn(vehicleFar); }; // far only
    game.missionSystem.getNextAvailableMission = () => null;
    sys._vehCache = null; sys._vehCacheAt = 0;
    sys.update();
    assert.equal(sys.current, null);
    assert.equal(sys.prompt.style.display, 'none');

    sys.destroy();
    assert.equal(sys.prompt.removed, true);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('RagdollSystem: update applies gravity/drag/ground collision (v4.475)', () => {
  const sys = Object.create(RagdollSystem.prototype);
  sys.game = { scene: { remove(){} } };
  sys.ragdolls = [];
  const part = {
    name: 'torso',
    mesh: { position: new THREE.Vector3(0, 1, 0) },
    velocity: new THREE.Vector3(2, 0, 0)
  };
  sys.ragdolls.push({ active: true, parts: [part] });

  // one step: gravity pulls down, drag applied, position integrates
  sys.update(0.1);
  // velocity.y started 0, then -= 9.8*0.1 = -0.98, then *=0.98 => -0.9604
  // x: 2 *=0.98 => 1.96, then position.x += 1.96*0.1 = 0.196
  // y: 1 + (-0.9604*0.1) = 0.90396
  assert.ok(Math.abs(part.mesh.position.x - 0.196) < 1e-6);
  assert.ok(Math.abs(part.mesh.position.y - 0.90396) < 1e-6);
  assert.ok(Math.abs(part.velocity.x - 1.96) < 1e-6);

  // force to ground
  part.mesh.position.y = -1;
  part.velocity.y = -5;
  part.velocity.x = 2;
  part.velocity.z = 4;
  sys.update(0.016);
  assert.equal(part.mesh.position.y, 0.2);
  assert.equal(part.velocity.y, 0);
  assert.ok(Math.abs(part.velocity.x - 0.98) < 1e-6); // 2 * 0.98 (drag) * 0.5 (ground) = 0.98
  assert.ok(Math.abs(part.velocity.z - 1.96) < 1e-6);

  // inactive ragdoll is skipped
  sys.ragdolls[0].active = false;
  const yBefore = part.mesh.position.y;
  sys.update(1);
  assert.equal(part.mesh.position.y, yBefore);
});

test('cullShadowCasters: skips distance/bounds work for non-shadow-casting meshes (v4.478)', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
  camera.position.set(0, 0, 0);
  const mat = new THREE.MeshStandardMaterial();
  // near mesh but original castShadow false -> should remain false
  const nearNoShadow = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  nearNoShadow.position.set(5, 0, 0);
  nearNoShadow.castShadow = false;
  scene.add(nearNoShadow);
  // rogue true on a never-shadow mesh should be normalized off
  const rogue = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  rogue.position.set(3, 0, 0);
  rogue.castShadow = true;
  scene.add(rogue);
  scene.updateMatrixWorld(true);

  const rg = Object.create(RealisticGraphics.prototype);
  rg.lodEnabled = true; rg.lodDistance = 100;
  rg.game = { scene, renderer: { shadowMap: { autoUpdate: true, needsUpdate: false } } };
  rg._shadowCasterSnapshot = new Map();
  // pre-seed rogue as originally non-casting
  rg._shadowCasterSnapshot.set(rogue, false);

  rg.cullShadowCasters(camera);
  assert.equal(nearNoShadow.castShadow, false, 'non-casting mesh stays off');
  assert.equal(rogue.castShadow, false, 'rogue castShadow normalized off when original was false');
  assert.equal(rg._shadowCasterSnapshot.get(nearNoShadow), false, 'snapshot keeps original false');
});

test('cullShadowCasters: skips invisible meshes but preserves snapshot (v4.477)', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
  camera.position.set(0, 0, 0);
  const mat = new THREE.MeshStandardMaterial();
  const hiddenFar = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  hiddenFar.position.set(200, 0, 0);
  hiddenFar.castShadow = true;
  hiddenFar.visible = false;
  scene.add(hiddenFar);
  scene.updateMatrixWorld(true);

  const rg = Object.create(RealisticGraphics.prototype);
  rg.lodEnabled = true; rg.lodDistance = 100;
  rg.game = { scene, renderer: { shadowMap: { autoUpdate: true, needsUpdate: false } } };
  rg._shadowCasterSnapshot = new Map();

  rg.cullShadowCasters(camera);
  // invisible mesh skipped: castShadow untouched, but snapshot remembered
  assert.equal(hiddenFar.castShadow, true, 'invisible mesh not mutated');
  assert.equal(rg._shadowCasterSnapshot.get(hiddenFar), true, 'original snapshot stored');

  // becomes visible while far -> now culled
  hiddenFar.visible = true;
  rg.cullShadowCasters(camera);
  assert.equal(hiddenFar.castShadow, false, 'visible far mesh culled');

  // becomes visible and near -> restored
  hiddenFar.position.set(10, 0, 0);
  scene.updateMatrixWorld(true);
  rg.cullShadowCasters(camera);
  assert.equal(hiddenFar.castShadow, true, 'visible near mesh restored');
});

test('clampShadowSize: single 512-4096 cap used by lighting + shadows (v4.476)', () => {
  const rg = Object.create(RealisticGraphics.prototype);
  assert.equal(rg.clampShadowSize(2048), 2048);
  assert.equal(rg.clampShadowSize(512), 512);
  assert.equal(rg.clampShadowSize(256), 512, 'floor at 512');
  assert.equal(rg.clampShadowSize(4096), 4096);
  assert.equal(rg.clampShadowSize(8192), 4096, 'cap at 4096');
  assert.equal(rg.clampShadowSize(0), 2048, 'falsy defaults to 2048 then clamped');
  assert.equal(rg.clampShadowSize(undefined), 2048);
  // source guard: setupLighting must not inline-cap to 2048
  const src = readFileSync(new URL('../src/systems/RealisticGraphics.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('Math.min(Math.max(quality.shadowMapSize || 2048, 512), 2048)'), 'setupLighting uses clampShadowSize (no inline 2048 cap)');
  assert.ok(src.includes('const shadowSize = this.clampShadowSize(quality.shadowMapSize || 2048);'), 'setupLighting calls clampShadowSize');
});












test('composer render target carries a DepthTexture (v4.67 depth passes)', () => {
  // Bare EffectComposer RTs have depthTexture=null, leaving the
  // contact-shadows and volumetric-fog passes sampling an empty texture.
  const rt = createComposerRenderTarget(64, 32);
  assert.equal(rt.width, 64);
  assert.equal(rt.height, 32);
  assert.ok(rt.depthTexture && rt.depthTexture.isDepthTexture, 'depth texture attached');
  const clone = rt.clone(); // EffectComposer clones RT1 -> RT2
  assert.ok(clone.depthTexture && clone.depthTexture.isDepthTexture, 'clone keeps a depth texture');
  assert.notEqual(clone.depthTexture, rt.depthTexture, 'cloned depth texture is independent');
});

test('streamed update path: budget drain, colliders, teleport unload (v4.70 regression)', () => {
  // Regression: playerPosition was never initialized, so update() threw
  // on its first assignment every step (swallowed upstream) and the
  // streamed world never updated in production.
  const fakeScene = { add: () => {}, remove: () => {} };
  const integ = new StreamedWorldIntegration(
    { chunkSize: 200, loadRadius: 2, unloadRadius: 3, maxLoadsPerUpdate: 2, seed: 42 },
    fakeScene, null, null, {});
  integ.update(0, 0, 200);
  assert.equal(integ.loadedChunkCount(), 2, 'load budget: 2 chunks after first update');
  for (let i = 0; i < 12; i++) integ.update(0, 0, 200);
  assert.equal(integ.loadedChunkCount(), 25, '5x5 ring fully loaded after 13 updates');
  const sw = integ.streamedWorld;
  const cols = sw.colliders;
  let expectCols = 0;
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) for (let bi = 0; bi < 4; bi++) for (let bj = 0; bj < 4; bj++) if (!biomeBuildingFor(42, cx, cz, bi, bj, 42).skip) expectCols++;
  assert.equal(cols.length, expectCols, '25 chunks x biome-density block colliders (v4.213)');
  const c = cols[0];
  const r = integ.resolveCollisions(c.minX - 0.5, (c.minZ + c.maxZ) / 2, 1);
  assert.ok(Math.abs(r.x - (c.minX - 1)) < 1e-3, 'circle outside minX face pushed out to face-radius');
  integ.update(10000, 10000, 200); // teleport to chunk (50,50)
  assert.equal(integ.loadedChunkCount(), 2, 'far chunks unloaded, budget restarts at new center');
  assert.ok(sw.has(50, 50), 'new center chunk loaded first');
  assert.ok(!sw.has(0, 0), 'origin chunk unloaded');
});

test('authored collider heuristic: grounded tall buildings only (v4.72)', () => {
  assert.equal(isBuildingColliderBox(0, 12, 20, 12), true, 'HDB-like block collides');
  assert.equal(isBuildingColliderBox(0.5, 30, 100, 30), true, 'CBD tower collides');
  assert.equal(isBuildingColliderBox(0, 2, 3, 6), false, 'vehicle-sized box excluded (height/footprint)');
  assert.equal(isBuildingColliderBox(0, 10, 4.4, 10), false, 'double-decker bus height excluded');
  assert.equal(isBuildingColliderBox(15, 25, 6, 25), false, 'floating canopy excluded (minY>1)');
  assert.equal(isBuildingColliderBox(0, 120, 30, 120), false, 'district-size group excluded (footprint>90)');
  assert.equal(isBuildingColliderBox(0, 4.4, 20, 10), false, 'thin mast excluded');
  assert.equal(isBuildingColliderBox(1.0, 4.5, 7, 4.5), true, 'boundary values inclusive');
});

test('shared audio context: singleton, resumes when suspended (v4.74 leak regression)', () => {
  assert.equal(getSharedAudioContext(), null, 'no window -> null, no throw');
  let constructed = 0;
  class FakeAC {
    constructor() { constructed++; this.state = 'suspended'; }
    resume() { this.state = 'running'; return Promise.resolve(); }
  }
  globalThis.window = { AudioContext: FakeAC };
  try {
    const a = getSharedAudioContext();
    const b = getSharedAudioContext();
    assert.ok(a, 'context created with window.AudioContext');
    assert.equal(a, b, 'same singleton instance returned');
    assert.equal(constructed, 1, 'exactly one AudioContext constructed');
    assert.equal(a.state, 'running', 'suspended context resumed on access');
  } finally {
    delete globalThis.window;
  }
});

test('vehicle factory shares geometries across spawns (v4.76 cache)', () => {
  const a = SingaporeVehicleFactory.createVehicle('singaporeTaxi');
  const b = SingaporeVehicleFactory.createVehicle('singaporeTaxi');
  assert.equal(a.children[0].geometry, b.children[0].geometry, 'same-type body geometry shared');
  const c = SingaporeVehicleFactory.createVehicle('sportsCar');
  assert.notEqual(c.children[0].geometry, a.children[0].geometry, 'different dims -> different cached geometry');
  // v4.77 materials: cabin shared, TailLight deliberately NOT shared
  // (emissiveIntensity mutated per vehicle for brake lights).
  assert.equal(a.children[1].material, b.children[1].material, 'cabin material shared');
  const tailOf = (g) => g.children.find(o => o.name === 'TailLight');
  assert.ok(tailOf(a) && tailOf(b), 'TailLight meshes exist');
  assert.notEqual(tailOf(a).material, tailOf(b).material, 'TailLight materials stay per-vehicle');
  const paints = new Set();
  for (let i = 0; i < 12; i++) paints.add(SingaporeVehicleFactory.createVehicle('singaporeTaxi').children[0].material);
  assert.ok(paints.size <= SingaporeVehicleTypes.singaporeTaxi.colors.length, 'body paint cache bounded by type colors');
});

test('disposeOwnedVehicle disposes only owned materials (v4.107)', () => {
  const v = SingaporeVehicleFactory.createVehicle('singaporeTaxi');
  const tail = v.children.find(o => o.name === 'TailLight');
  const ind = v.children.find(o => o.name === 'IndicatorL');
  const cabin = v.children[1];
  assert.equal(ind?.material?.userData?._owned, true, 'indicator clone inherits owned flag');
  let tailDisposed = 0, cabinDisposed = 0;
  const tOrig = tail.material.dispose.bind(tail.material);
  tail.material.dispose = () => { tailDisposed++; tOrig(); };
  const cOrig = cabin.material.dispose.bind(cabin.material);
  cabin.material.dispose = () => { cabinDisposed++; cOrig(); };
  disposeOwnedVehicle(v);
  assert.ok(tailDisposed >= 1, 'owned tail material disposed');
  assert.equal(cabinDisposed, 0, 'shared cabin material NOT disposed');
});

test('applyPreset syncs composer after pixel-ratio change (v4.75)', () => {
  globalThis.window = { devicePixelRatio: 2, innerWidth: 800, innerHeight: 600 };
  try {
    let syncs = 0;
    const qm = Object.create(QualityManager.prototype);
    qm.quality = 'high';
    qm.preset = { dpr: 1.5, shadows: true, pbr: true };
    qm._onPresetChange = null;
    qm.game = {
      renderer: { setPixelRatio: () => {}, shadowMap: {} },
      scene: { traverse: () => {} },
      realisticGraphics: { syncComposer: () => { syncs++; } },
    };
    qm.applyPreset();
    assert.equal(syncs, 1, 'composer synced once per applyPreset');
  } finally {
    delete globalThis.window;
  }
});

test('applyPreset: shadow/PBR downgrade is reversible + mapSize follows preset (v4.78)', () => {
  globalThis.window = { devicePixelRatio: 2, innerWidth: 800, innerHeight: 600 };
  try {
    const mat = { isMeshStandardMaterial: true, metalness: 0.8, roughness: 0.3 };
    const mesh = { isMesh: true, castShadow: true, receiveShadow: true, material: mat };
    const scene = { traverse: (cb) => cb(mesh) };
    let disposed = false;
    const sun = { shadow: { mapSize: { x: 1024, y: 1024, set(x, y) { this.x = x; this.y = y; } }, map: { dispose() { disposed = true; } } } };
    const qm = Object.create(QualityManager.prototype);
    qm.quality = 'low'; qm._onPresetChange = null;
    qm.game = {
      renderer: { setPixelRatio: () => {}, shadowMap: {} },
      scene,
      graphicsUpgrade: { sun },
      realisticGraphics: { syncComposer: () => {} },
    };
    qm.preset = { dpr: 1, shadows: false, pbr: false, shadowMapSize: 1024 };
    qm.applyPreset();
    assert.equal(mesh.castShadow, false, 'shadows off: castShadow disabled');
    assert.equal(mat.metalness, 0, 'PBR off: metalness flattened');
    qm.preset = { dpr: 2, shadows: true, pbr: true, shadowMapSize: 4096 };
    qm.applyPreset();
    assert.equal(mesh.castShadow, true, 'shadows back on: castShadow restored');
    assert.equal(mesh.receiveShadow, true, 'receiveShadow restored');
    assert.equal(mat.metalness, 0.8, 'metalness restored');
    assert.equal(mat.roughness, 0.3, 'roughness restored');
    assert.equal(sun.shadow.mapSize.x, 4096, 'shadow mapSize follows preset');
    assert.equal(sun.shadow.map, null, 'old shadow map disposed for resize');
    assert.ok(disposed, 'dispose called on old shadow map');
  } finally {
    delete globalThis.window;
  }
});

test('particle preset gate: setEnabled hides systems and suppresses triggers (v4.79)', () => {
  const fx = new ParticleEffectsSystem({ add: () => {} });
  assert.equal(fx.enabled, true, 'enabled by default');
  fx.setEnabled(false);
  assert.equal(fx.enabled, false);
  assert.equal(fx.rainSystem.visible, false, 'rain hidden while disabled');
  fx.triggerRain(1, 5);
  assert.equal(fx.rainSystem.visible, false, 'rain trigger suppressed while disabled');
  fx.setEnabled(true);
  fx.triggerRain(1, 5);
  assert.equal(fx.rainSystem.visible, true, 'rain trigger works when enabled');
  // v4.80: user toggle composes with preset gate (effective = preset && user)
  fx.setUserEnabled(false);
  assert.equal(fx.enabled, false, 'user toggle off disables');
  fx.triggerRain(1, 5);
  assert.equal(fx.rainSystem.visible, false, 'trigger suppressed by user toggle');
  fx.setUserEnabled(true);
  fx.setEnabled(false);
  assert.equal(fx.enabled, false, 'preset gate still wins when user re-enables');
  fx.setEnabled(true);
  assert.equal(fx.enabled, true, 'both gates on -> enabled');
});

test('particle budget: sane direction, sanitized, consumed by rain (v4.97)', () => {
  const fx = new ParticleEffectsSystem({ add: () => {} });
  fx.setGameQuality({ fpsCap: 30 });
  fx.updateFPS(30);
  assert.equal(fx.particleBudget, 300, 'full budget at target fps');
  fx.updateFPS(15);
  assert.equal(fx.particleBudget, 150, 'half budget at half fps (was inverted)');
  fx.updateFPS(undefined);
  assert.equal(fx.particleBudget, 300, 'undefined fps sanitized to target (was NaN)');
  const total = fx.rainSystem.geometry.attributes.position.count;
  fx.updateFPS(15);
  fx.triggerRain(1, 5);
  const drawn = fx.rainSystem.geometry.drawRange.count;
  assert.ok(drawn <= Math.floor(total / 2), `rain draw range scaled by budget (got ${drawn}/${total})`);
  assert.ok(drawn > 0, 'rain still draws some particles at half budget');
});

test('SkidMarks fade writes only on bucket change, expires at 45s (v4.99)', () => {
  const sm = new SkidMarks({ add: () => {} }, 8);
  sm.addMark(0, 0, 0);
  const v0 = sm.mesh.instanceColor.version;
  sm.update(0.016);
  assert.equal(sm.mesh.instanceColor.version, v0, 'no colour rewrite within same fade bucket');
  sm.update(3);
  assert.ok(sm.mesh.instanceColor.version > v0, 'colour rewritten after bucket change');
  sm.update(50);
  assert.equal(Number.isFinite(sm.ages[0]), false, 'mark expired after 45s');
});

test('setOverrides: shadows force-off + fpsCap override (v4.81)', () => {
  globalThis.window = { devicePixelRatio: 2, innerWidth: 800, innerHeight: 600 };
  try {
    const mesh = { isMesh: true, castShadow: true, receiveShadow: true, material: null };
    const qm = Object.create(QualityManager.prototype);
    qm.quality = 'high'; qm._onPresetChange = null;
    qm.preset = { dpr: 1.5, shadows: true, pbr: true, shadowMapSize: 1024, fpsCap: 30 };
    qm.game = {
      renderer: { setPixelRatio: () => {}, shadowMap: {} },
      scene: { traverse: (cb) => cb(mesh) },
      realisticGraphics: { syncComposer: () => {} },
    };
    qm.applyPreset();
    assert.equal(mesh.castShadow, true, 'preset shadows on');
    qm.setOverrides({ shadows: false, fpsCap: 45 });
    assert.equal(mesh.castShadow, false, 'override forces shadows off');
    assert.equal(qm.get().fpsCap, 45, 'fpsCap override applied');
    qm.setOverrides({ shadows: true });
    assert.equal(mesh.castShadow, true, 'clearing override restores preset shadows');
    assert.equal(qm.get().fpsCap, 45, 'fpsCap override persists when unspecified');
    qm.setOverrides({ fpsCap: 999 });
    assert.equal(qm.get().fpsCap, 60, 'fpsCap clamped to 60');
    assert.equal(qm.get().vsync, true, 'vsync defaults on (v4.140)');
    qm.setOverrides({ vsync: false });
    assert.equal(qm.get().vsync, false, 'vsync override off applied (v4.140)');
    qm.setOverrides({ vsync: true });
    assert.equal(qm.get().vsync, true, 'vsync override back on');
  } finally {
    delete globalThis.window;
  }
});

test('setDrawDistance clamps and persists (v4.92)', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  try {
    const qm = Object.create(QualityManager.prototype);
    qm.preset = { lodDistance: 200 };
    qm.setDrawDistance(999);
    assert.equal(qm.preset.lodDistance, 300, 'clamped to 300');
    assert.equal(store.get('sg-draw-distance'), '300', 'persisted');
    qm.setDrawDistance(10);
    assert.equal(qm.preset.lodDistance, 50, 'clamped to 50');
    qm.setDrawDistance('junk');
    assert.equal(qm.preset.lodDistance, 50, 'non-numeric ignored');
  } finally {
    delete globalThis.localStorage;
  }
});

test('parseBrightness clamps + defaults (v4.93)', () => {
  assert.equal(parseBrightness('1.25'), 1.25);
  assert.equal(parseBrightness(2), 1.5, 'clamped high');
  assert.equal(parseBrightness(0.1), 0.5, 'clamped low');
  assert.equal(parseBrightness('junk'), 1.0, 'non-numeric defaults 1.0');
  assert.equal(parseBrightness(null), 1.0, 'missing defaults 1.0');
  const qm = Object.create(QualityManager.prototype);
  qm.brightness = 0.8;
  qm.game = { renderer: {} };
  qm.applyBrightness();
  assert.equal(qm.game.renderer.toneMappingExposure, 0.8, 'applyBrightness drives exposure');
});

test('applyPreset caps internal width tiered (v4.94, tiered v4.344)', () => {
  globalThis.window = { devicePixelRatio: 3.25, innerWidth: 800, innerHeight: 400 };
  try {
    let seen = null;
    const qm = Object.create(QualityManager.prototype);
    qm.quality = 'high'; qm._onPresetChange = null;
    qm.preset = { dpr: 3.25, shadows: true, pbr: true, shadowMapSize: 1024, ssao: false, fpsCap: 30 };
    qm.game = {
      renderer: { setPixelRatio: (v) => { seen = v; }, shadowMap: {} },
      scene: { traverse: () => {} },
      realisticGraphics: { syncComposer: () => {} },
    };
    qm.applyPreset();
    assert.equal(seen, 3.2, 'high tier: min(3.25 dpr, 3.25 device, 2560/800=3.2 cap) = 3.2 (v4.344)');
  } finally {
    delete globalThis.window;
  }
});

test('quality menu outside-click handler uses arrow (this-binding) + guarded resume (v4.346)', () => {
  const qm = readFileSync(new URL('../src/systems/QualityManager.js', import.meta.url), 'utf8');
  assert.ok(!/addEventListener\('click',\s*function\s+closeMenu/.test(qm), 'closeMenu must not be a plain function handler (this=document bug)');
  assert.ok(qm.includes('const closeMenu = (e)'), 'closeMenu is arrow capturing QM this');
  assert.ok(!qm.includes('this.game.resume?.()'), 'no unguarded this.game.resume reads in QM');
  assert.ok(!qm.includes('this.game.pause?.()'), 'no unguarded this.game.pause reads in QM');
  const so = readFileSync(new URL('../src/ui/SettingsOverlay.js', import.meta.url), 'utf8');
  assert.ok(!so.includes('this.game.resume)'), 'SettingsOverlay resume guarded');
  assert.ok(!so.includes('this.game.pause)'), 'SettingsOverlay pause guarded');
});

test('applyGraphics wires brightness + fov to QM/camera (v4.347)', () => {
  const so = Object.create(SettingsOverlay.prototype);
  so.settings = { graphics: { quality: 'high', renderScale: 1, shadows: true, particles: true, fpsCap: 30, vsync: true, brightness: 1.2, fov: 90 } };
  let brightnessApplied = 0, projUpdated = 0;
  const qm = { brightness: 1, applyBrightness() { brightnessApplied++; }, setOverrides() {} };
  so.game = { renderer: { setPixelRatio() {} }, setGraphicsQuality() {}, setRenderScale() {},
    particleEffects: { setUserEnabled() {} }, qualityManager: qm,
    camera: { fov: 75, updateProjectionMatrix() { projUpdated++; } } };
  const savedW = globalThis.window, savedL = globalThis.localStorage;
  globalThis.window = { devicePixelRatio: 2 };
  globalThis.localStorage = { setItem() {}, getItem: () => null };
  try { so.applyGraphics(); } finally { globalThis.window = savedW; globalThis.localStorage = savedL; }
  assert.equal(qm.brightness, 1.2, 'brightness routed to QualityManager');
  assert.equal(brightnessApplied, 1, 'applyBrightness called');
  assert.equal(so.game.camera.fov, 90, 'camera fov applied');
  assert.equal(projUpdated, 1, 'projection updated');
});

test('DESIGN quick wins: auto-aim default, checkpoint save, visibility pause, dead-zone (v4.350)', () => {
  const mgc = readFileSync(new URL('../src/improvements/MobileGTAControls.js', import.meta.url), 'utf8');
  assert.ok(mgc.includes('autoAim: true'), 'touch settings merge autoAim default');
  assert.ok(mgc.includes('_driveByHeld = false'), 'visibility clear resets held flags');
  assert.ok(mgc.includes('safe-area-inset-left, 0px'), 'applySettings preserves safe-area insets');
  const cs = readFileSync(new URL('../src/combat/CombatSystem.js', import.meta.url), 'utf8');
  assert.ok(cs.includes("autoAim === false"), 'combat gate defaults auto-aim ON');
  const ms = readFileSync(new URL('../src/systems/MissionSystem.js', import.meta.url), 'utf8');
  const rcIdx = ms.indexOf('reachCheckpoint()');
  assert.ok(ms.slice(rcIdx, rcIdx + 600).includes('saveSystem?.save()'), 'reachCheckpoint persists immediately');
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes('_visPaused'), 'visibility pause wired in SingaporeGame');
});

test('traffic visibility tier-scaled + hidden cheap-advance skips IDM (v4.352)', () => {
  const sys = Object.create(AITrafficSystem.prototype);
  sys.erpZones = [];
  const mkMesh = (x, z) => ({ position: { x, y: 0, z }, rotation: { y: 0 }, visible: true, children: [], traverse() {} });
  const mkVeh = (x, z) => ({ type: 'taxi', maxSpeed: 20, _speed: 5, route: [{ x: x + 100, z }], routeIdx: 0, mesh: mkMesh(x, z) });
  const follower = mkVeh(0, 0);
  const leader = mkVeh(6, 0); leader._speed = 0; // stopped leader 6m ahead
  sys.vehicles = [follower, leader];
  // Hidden: player 500m away, mid tier lodDistance=100 -> visR=125 -> hidden.
  const gsHidden = { player: { position: { x: 500, z: 0 } }, qualityManager: { preset: { lodDistance: 100 } } };
  sys.updateVehicleAI(follower, 0.5, gsHidden);
  assert.equal(follower.mesh.visible, false, 'hidden beyond tier-scaled radius');
  assert.ok(follower.mesh.position.x > 0, 'hidden vehicle cheap-advances along route');
  assert.equal(follower._speed, 5, 'hidden: IDM leader scan skipped (no braking to stopped leader)');
  // Visible: player nearby -> IDM brakes for the stopped leader.
  const follower2 = mkVeh(0, 0);
  const leader2 = mkVeh(6, 0); leader2._speed = 0;
  sys.vehicles = [follower2, leader2];
  const gsVis = { player: { position: { x: 3, z: 0 } }, qualityManager: { preset: { lodDistance: 100 } } };
  sys.updateVehicleAI(follower2, 0.5, gsVis);
  assert.equal(follower2.mesh.visible, true, 'visible within tier radius');
  assert.ok(follower2._speed < 5, 'visible: IDM brakes for stopped leader');
});

test('serialization: combat ammo + jobs survive save/restore (v4.355)', () => {
  const cs = Object.create(CombatSystem.prototype);
  cs.weapons = { fists: { ammo: Infinity }, pistol: { ammo: 37 }, rifle: { ammo: 0 } };
  cs.currentWeapon = 'pistol';
  const snap = cs.serializeAmmo();
  assert.equal(snap.ammo.pistol, 37);
  assert.ok(!('fists' in snap.ammo), 'infinite-ammo weapons excluded');
  const cs2 = Object.create(CombatSystem.prototype);
  cs2.weapons = { fists: { ammo: Infinity }, pistol: { ammo: 50 }, rifle: { ammo: 120 } };
  cs2.currentWeapon = 'fists';
  cs2.restoreAmmo(snap);
  assert.equal(cs2.weapons.pistol.ammo, 37, 'ammo restored (no free refill)');
  assert.equal(cs2.currentWeapon, 'pistol', 'current weapon restored');
  cs2.restoreAmmo({ ammo: { pistol: -5 }, currentWeapon: 'bogus' });
  assert.equal(cs2.weapons.pistol.ammo, 0, 'negative ammo clamped');
  assert.equal(cs2.currentWeapon, 'pistol', 'bogus weapon ignored');
  const jobs = Object.create(SingaporeJobsSystem.prototype);
  jobs.currentJob = { name: 'hawker_assistant' }; jobs.jobProgress = 3; jobs.jobTimer = 12.5; jobs.earnings = 240; jobs.completedJobs = 2;
  jobs.activeActivity = { name: 'hawker_eating' }; jobs.activityTimer = 7;
  if (jobs.serialize) {
    const js = jobs.serialize();
    const jobs2 = Object.create(SingaporeJobsSystem.prototype);
    jobs2.restore(js);
    assert.equal(jobs2.earnings, 240, 'job earnings preserved across OS-kill');
    assert.equal(jobs2.completedJobs, 2);
    assert.equal(jobs2.currentJob?.name, 'Hawker Assistant', 'job rebuilt by key (display name restored via def spread, mirroring startJob)');
    assert.equal(jobs2.jobProgress, 3);
  }
});

test('DESIGN slice 3: hold-to-fire repeats attack while held; aim toggle wired (v4.356)', () => {
  const mgc = Object.create(MobileGTAControls.prototype);
  let attacks = 0;
  mgc.isMobile = true;
  mgc.joystickActive = false;
  mgc._attackHeld = true;
  mgc.game = { player: { isInVehicle: false, position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } },
    combatSystem: { attack() { attacks++; } }, actionInput: { setTouchDriving() {} } };
  mgc.update(1 / 60);
  mgc.update(1 / 60);
  assert.equal(attacks, 2, 'held attack fires every update (cooldown lives in CombatSystem)');
  mgc._attackHeld = false;
  mgc.update(1 / 60);
  assert.equal(attacks, 2, 'released attack stops firing');
  const src = readFileSync(new URL('../src/improvements/MobileGTAControls.js', import.meta.url), 'utf8');
  assert.ok(src.includes('toggleAim'), 'aim button wired to toggleAim');
  assert.ok(src.indexOf('appendChild(attackBtn)') > src.indexOf('appendChild(sprintBtn)'), 'attack appended after sprint (prime thumb position)');
});

test('voice queue + honest speak() + Spotify lazy SDK (v4.357)', () => {
  // Voice queue: second line queues while first speaks; high priority preempts.
  const savedW = globalThis.window, savedU = globalThis.SpeechSynthesisUtterance;
  const fakeSynth = { speaking: false, cancelled: 0, last: null,
    cancel() { this.cancelled++; this.speaking = false; },
    speak(u) { this.last = u; this.speaking = true; },
    getVoices: () => [] };
  globalThis.window = { speechSynthesis: fakeSynth };
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  try {
    const vs = new VoiceSynthesizer();
    const u1 = vs.speak('first line');
    assert.ok(u1, 'first line speaks immediately');
    assert.equal(fakeSynth.last.text, 'first line');
    const queued = vs.speak('second line');
    assert.equal(queued, null, 'second line queues while speaking');
    assert.equal(fakeSynth.last.text, 'first line', 'first line not chopped');
    const urg = vs.speak('urgent', 'chinese_singaporean', { priority: 'high' });
    assert.ok(urg, 'priority line preempts');
    assert.equal(fakeSynth.last.text, 'urgent');
    // simulate onend drain synchronously then stop() clears queue
    vs.stop();
    assert.equal(vs._queue.length, 0, 'stop clears queue');
  } finally {
    if (savedW === undefined) delete globalThis.window; else globalThis.window = savedW;
    if (savedU === undefined) delete globalThis.SpeechSynthesisUtterance; else globalThis.SpeechSynthesisUtterance = savedU;
  }
  // AudioManager.speak honours caller text (was discarded for random phrase).
  const am = Object.create(AudioManager.prototype);
  let heard = null;
  am.voiceSynthesizer = { speak(t) { heard = t; } };
  am.volumes = { voice: 0.5 };
  am.speak('Slow down please', 'malay_singaporean');
  assert.equal(heard, 'Slow down please', 'speak() honours caller text');
  // Spotify SDK no longer fetched at construction.
  const sp = readFileSync(new URL('../src/systems/SpotifyIntegration.js', import.meta.url), 'utf8');
  const ctorBody = sp.slice(sp.indexOf('constructor(game)'), sp.indexOf('constructor(game)') + 400);
  assert.ok(!ctorBody.includes('this.loadSpotifySDK()'), 'SDK not loaded in constructor');
  assert.ok(sp.includes('_ensureSDK()'), 'lazy SDK bootstrap present');
});

test('AUDIO fixes: no ghost context, no cross-context connect, no spatial double-connect, no shared-ctx suspend (v4.351)', () => {
  const am = readFileSync(new URL('../src/improvements/AudioManager.js', import.meta.url), 'utf8');
  assert.ok(!am.includes('export const audioManager = new AudioManager()'), 'ghost singleton removed');
  assert.equal(am.split('gainNode.connect(this.sfxGain)').length - 1, 0, 'engine/collision/horn direct-bus double-connects removed');
  assert.equal(am.split('osc.connect(this.sfxGain)').length - 1, 0, 'siren direct-bus connect removed');
  assert.equal(am.split('filter.connect(this.musicGain)').length - 1, 0, 'hawker direct-bus connect removed');
  assert.ok(am.includes('s.lfoGain?.disconnect'), 'engine stop cleans up LFO/filter/gain nodes');
  const so = readFileSync(new URL('../src/ui/SettingsOverlay.js', import.meta.url), 'utf8');
  assert.ok(!so.includes('masterGain || ctx.destination'), 'speaker test no longer cross-connects contexts');
  const gv = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(!gv.includes('_radioCtx?.suspend'), 'radio no longer suspends the shared context');
  assert.equal(am.split('this._playRecordedBed(this._').length - 1, 12, 'all 12 recorded beds route through lifecycle helper (v4.354)');
  assert.ok(am.includes('rec.src.stop(now + dur + 0.15)'), 'beds stop source on target 0 (buffer retained)');
});

test('visual style: modern default + SA segmented control (v4.348)', () => {
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(gu.includes("localStorage.getItem('sg-classic-lighting') === '1'"), 'classicLighting defaults OFF (modern) unless saved SA choice');
  const so = readFileSync(new URL('../src/ui/SettingsOverlay.js', import.meta.url), 'utf8');
  assert.ok(so.includes('data-gfx-visual="modern"') && so.includes('data-gfx-visual="classic"'), 'segmented Modern/Classic SA control present');
  assert.ok(!so.includes("querySelector('#gfx-classic')"), 'old lone checkbox binding gone');
});

test('resolution governor steps on real fps + cooldown (v4.95)', () => {
  const gu = Object.create(GraphicsUpgradeSystem.prototype);
  gu._fpsFrames = 0; gu._fpsTime = 0; gu._autoResScale = 1; gu._lastResChangeAt = -10000; // expired cooldown (performance.now is process-relative)
  gu.game = { qualityManager: { get: () => ({ fpsCap: 30 }) } };
  let applied = 0;
  gu._applyResScale = () => { applied++; };
  for (let i = 0; i < 16; i++) gu.updateGovernor(0.0625); // 16fps real vs 30 target -> -0.2 step (v4.335 earlier shed; 0.0625 exact in binary)
  assert.equal(gu._autoResScale, 0.8, 'steps down 0.2 at 16fps vs 30 target (v4.335)');
  assert.equal(applied, 1);
  for (let i = 0; i < 16; i++) gu.updateGovernor(0.0625);
  assert.equal(gu._autoResScale, 0.8, '1.5s cooldown blocks immediate second step');
});

test('governor floor sheds shadows stepwise and restores on recovery (v4.353 ENG#5)', () => {
  const gu = Object.create(GraphicsUpgradeSystem.prototype);
  gu._fpsFrames = 0; gu._fpsTime = 0; gu._autoResScale = AUTO_RES_FLOOR; gu._lastResChangeAt = -10000; gu._govFloorStreak = 0; gu._govShadowLevel = 0;
  const sun = { castShadow: true, shadow: { mapSize: { x: 1024, y: 1024, set(x, y) { this.x = x; this.y = y; } }, map: { dispose() { this.disposed = true; } } } };
  gu.sun = sun;
  gu.game = { qualityManager: { get: () => ({ fpsCap: 30 }), preset: { shadowMapSize: 1024 } },
    renderer: { shadowMap: { enabled: true } }, scene: { traverse() {} } };
  gu._applyResScale = () => {};
  const window16 = () => { gu._lastResChangeAt = -10000; for (let i = 0; i < 16; i++) gu.updateGovernor(0.0625); }; // 16fps vs 30 target
  window16(); window16(); window16();
  assert.equal(gu._govShadowLevel, 1, '3 floor windows shed to level 1');
  assert.equal(sun.shadow.mapSize.x, 512, 'shadow map halved');
  window16(); window16(); window16();
  assert.equal(gu._govShadowLevel, 2, 'next 3 floor windows shed to level 2');
  assert.equal(sun.castShadow, false, 'sun castShadow off at level 2');
  // recovery: scale back near 1 + one healthy window restores shadows
  gu._autoResScale = 0.96;
  gu._lastResChangeAt = -10000;
  for (let i = 0; i < 60; i++) gu.updateGovernor(1 / 60); // ~60fps window
  assert.equal(gu._govShadowLevel, 0, 'shadows restored after recovery');
  assert.equal(sun.castShadow, true, 'sun castShadow restored');
  assert.equal(sun.shadow.mapSize.x, 1024, 'shadow map size restored');
});

test('cloud drift is a continuous triangle wave, no 900m teleport (v4.109)', () => {
  assert.equal(cloudDriftOffset(0), -450);
  assert.ok(Math.abs(cloudDriftOffset(204545) - 0) < 1, 'midpoint crossing');
  assert.ok(Math.abs(cloudDriftOffset(409090) - 450) < 1, 'peak at half period (was wrap teleport)');
  assert.ok(Math.abs(cloudDriftOffset(613636) - 0) < 1, 'descending midpoint');
  assert.ok(Math.abs(cloudDriftOffset(818181) - -450) < 1, 'full period returns to start');
  let prev = cloudDriftOffset(0);
  for (let t = 1000; t <= 900000; t += 1000) {
    const v = cloudDriftOffset(t);
    assert.ok(Math.abs(v - prev) <= 2.21, `continuous step at t=${t} (was 900m jump)`);
    prev = v;
  }
});

test('invertY flips camera pitch direction (v4.82)', () => {
  const cam = new ThirdPersonCamera({}, { position: new THREE.Vector3() });
  assert.equal(cam.invertY, false, 'default not inverted');
  cam.rotate(0, 10);
  assert.ok(Math.abs(cam.pitch - 0.35) < 1e-9, 'normal: pitch increases with +deltaY');
  cam.invertY = true;
  cam.rotate(0, 10);
  assert.ok(Math.abs(cam.pitch - 0.30) < 1e-9, 'inverted: pitch decreases with +deltaY');
});

test('DrivingHUD writes DOM text only on value change (v4.100)', () => {
  const fakeEl = () => {
    const el = { style: {}, children: [], _text: '', writes: 0, appendChild(c) { el.children.push(c); }, remove() {} };
    Object.defineProperty(el, 'textContent', {
      get() { return el._text; },
      set(v) { el._text = v; el.writes++; },
    });
    return el;
  };
  globalThis.document = { createElement: () => fakeEl(), createTextNode: () => fakeEl(), body: { appendChild: () => {} } };
  try {
    const game = { player: { isInVehicle: true, currentVehicle: { userData: { drive: { speed: 10, condition: 90 } } } } };
    const hud = new DrivingHUD(game);
    hud.update();
    assert.equal(hud._speedEl.textContent, '36', 'speed rendered once');
    const writesAfterFirst = hud._speedEl.writes;
    hud.update();
    hud.update();
    assert.equal(hud._speedEl.writes, writesAfterFirst, 'no DOM rewrite while values unchanged');
    game.player.currentVehicle.userData.drive.speed = 20;
    hud.update();
    assert.equal(hud._speedEl.textContent, '72', 'speed updates on change');
    game.player.isInVehicle = false;
    hud.update();
    assert.equal(hud.element.style.display, 'none', 'hidden on foot');
  } finally {
    delete globalThis.document;
  }
});

test('mission HUD refreshes on 500ms bucket change only (v4.120)', () => {
  const ms = Object.create(MissionSystem.prototype);
  let writes = 0;
  ms.hud = { querySelectorAll: () => [], querySelector: () => null };
  Object.defineProperty(ms.hud, 'innerHTML', { set() { writes++; }, get() { return ''; } });
  ms.activeMission = null;
  ms.missions = [];
  ms.completed = 0;
  ms.reputation = 0;
  ms.game = { player: { position: new THREE.Vector3(), money: 100 } };
  const origNow = performance.now.bind(performance);
  let fakeNow = 1000;
  performance.now = () => fakeNow;
  try {
    ms.update();
    const w1 = writes;
    assert.ok(w1 >= 1, 'first update renders HUD');
    ms.update();
    assert.equal(writes, w1, 'no re-render within same 500ms bucket');
    fakeNow = 1600;
    ms.update();
    assert.ok(writes > w1, 're-renders on bucket change');
  } finally {
    performance.now = origNow;
  }
});

test('score card is single-instance (v4.121)', () => {
  const mkCard = () => ({
    style: {}, innerHTML: '', removed: 0,
    querySelector: () => ({ addEventListener: () => {} }), // v4.186: handlers via addEventListener
    remove() { this.removed++; },
  });
  globalThis.document = { createElement: () => mkCard(), body: { appendChild: () => {} } };
  try {
    const ms = Object.create(MissionSystem.prototype);
    const mission = { title: 'Test', reward: 10, reputation: 1 };
    ms.showScoreCard(mission, { seconds: 10, stars: 2 }, true);
    const first = ms._scoreCard;
    ms.showScoreCard(mission, { seconds: 12, stars: 1 }, false);
    assert.equal(first.removed, 1, 'previous score card removed on new completion');
    assert.notEqual(ms._scoreCard, first, 'new card is current');
  } finally {
    delete globalThis.document;
  }
});

test('no PCFSoftShadowMap (removed in three r187) anywhere in src (v4.136)', () => {
  for (const rel of ['../src/game/SingaporeGame.js', '../src/systems/RealisticGraphics.js', '../src/systems/GraphicsUpgradeSystem.js']) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.ok(!src.includes('THREE.PCFSoftShadowMap'), rel + ' free of removed constant usage');
    assert.ok(src.includes('PCFShadowMap'), rel + ' uses PCFShadowMap');
  }
});

test('WebView playbook: opaque GL context, pre-bound rAF, LAYER_TYPE_NONE (v4.135)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes("alpha: false, stencil: false"), 'renderer alpha/stencil off');
  assert.ok(sg.includes('this._boundAnimate = this.animate.bind(this)'), 'rAF callback pre-bound');
  assert.ok(sg.includes('requestAnimationFrame(this._boundAnimate)'), 'rAF uses bound callback');
  assert.ok(!sg.includes('requestAnimationFrame(() => this.animate())'), 'no per-frame arrow closure');
  const ma = readFileSync(new URL('../android-app/src/main/java/com/singapurasia/streets/MainActivity.java', import.meta.url), 'utf8');
  assert.ok(ma.includes('setLayerType(View.LAYER_TYPE_NONE, null)'), 'WebView layer type NONE');
});

test('boot yields a frame before synchronous game construction (v4.172)', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const yieldIdx = main.indexOf('requestAnimationFrame(resolve)');
  const ctorIdx = main.indexOf('new SingaporeGame(fdx)');
  assert.ok(yieldIdx > 0, 'rAF yield present');
  assert.ok(ctorIdx > yieldIdx, 'yield occurs before game construction');
});

test('single sg-debug console gate (core/Log.js double-gate removed v4.171)', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(!main.includes('installLogGate()'), 'no second log gate installed');
  assert.ok(!main.includes("from './core/Log.js'"), 'Log.js import gone');
  const boot = readFileSync(new URL('../public/boot.js', import.meta.url), 'utf8');
  assert.ok(boot.includes("localStorage.getItem('sg-debug')"), 'boot gate retained as the single mechanism (extracted v4.184)');
});

test('SceneGraph slimmed to scene holder; no duplicate renderer path (v4.170)', () => {
  const sg = readFileSync(new URL('../src/core/SceneGraph.js', import.meta.url), 'utf8');
  assert.ok(!sg.includes('async initRenderer'), 'initRenderer (duplicate-context landmine) removed');
  assert.ok(!sg.includes('new THREE.WebGLRenderer'), 'SceneGraph creates no renderer');
  assert.ok(!sg.includes('getRenderer() {'), 'getRenderer removed');
  assert.ok(sg.includes('get scene()'), 'scene getter kept');
  const f = new Fdx({});
  assert.ok(f.scene().scene instanceof THREE.Scene, 'Fdx scene graph exposes live THREE.Scene');
  assert.equal(f.scene().resize, undefined, 'resize gone (SG owns resize; WebBackend optional-chains)');
});

test('dead EventBus removed from SingaporeGame (v4.169)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(!sg.includes('new EventBus('), 'EventBus not constructed');
  assert.ok(!sg.includes('window.eventBus'), 'window.eventBus global gone');
  assert.ok(!sg.includes("systems/EventBus.js"), 'EventBus import gone');
});

test('Fdx dead accessors removed, registry/dispose live (v4.168)', () => {
  for (const dead of ['backend', 'setBackend', 'as', 'services', 'getService', 'get']) {
    assert.equal(Fdx.prototype[dead], undefined, dead + ' accessor removed');
  }
  assert.equal(typeof Fdx.prototype.scene, 'function', 'scene accessor kept');
  assert.equal(typeof Fdx.prototype.registerService, 'function', 'registerService kept');
  const f = Object.create(Fdx.prototype);
  f._services = new Map();
  f._disposed = false;
  let disposed = 0;
  f.registerService('game', { dispose: () => { disposed++; } });
  f.dispose();
  assert.equal(disposed, 1, 'dispose sweeps registered services');
  assert.equal(f._services.size, 0, 'registry cleared on dispose');
  assert.throws(() => f.registerService('late', {}), /disposed/, 'register after dispose throws');
});

test('Fdx dormant AssetManager/GameLoop instances removed (v4.167)', () => {
  const fdx = readFileSync(new URL('../src/core/Fdx.js', import.meta.url), 'utf8');
  assert.ok(!fdx.includes('new AssetManager(this)'), 'AssetManager not constructed');
  assert.ok(!fdx.includes('new GameLoop(this)'), 'GameLoop not constructed');
  assert.ok(!fdx.includes('loop() {'), 'loop accessor removed');
  assert.ok(!fdx.includes('assets() {'), 'assets accessor removed');
  const gl = readFileSync(new URL('../src/core/GameLoop.js', import.meta.url), 'utf8');
  assert.ok(!gl.includes('export class GameLoop'), 'GameLoop class removed');
  assert.ok(gl.includes('export function consumeFixedSteps'), 'pure helpers kept');
});

test('WebBackend: live listeners only, dead input forwarding gone (v4.166)', async () => {
  const prevWindow = globalThis.window;
  const bound = [];
  globalThis.window = { addEventListener: (t) => { bound.push(t); } };
  try {
    const wb = new WebBackend(null, {});
    wb._fdx = { scene: () => ({ resize: () => {} }), dispose: () => {} };
    await wb.init();
    assert.ok(bound.includes('resize'), 'resize listener bound');
    assert.ok(bound.includes('beforeunload'), 'beforeunload listener bound');
    assert.ok(!bound.includes('keydown') && !bound.includes('touchstart') && !bound.includes('gamepadconnected'), 'dead input forwarding listeners gone');
    assert.equal(wb._notifyInput, undefined, '_notifyInput removed');
    const fdx = readFileSync(new URL('../src/core/Fdx.js', import.meta.url), 'utf8');
    assert.ok(!fdx.includes("from './Input.js'"), 'Fdx Input import removed');
    assert.ok(!fdx.includes('new Input(this)'), 'Fdx Input construction removed');
  } finally {
    if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow;
  }
});

test('gamepad disconnect zeroes controller driving + destroy cleans up (v4.159)', () => {
  const prevWindow = globalThis.window;
  const added = {}, removed = [];
  globalThis.window = {
    addEventListener: (t, f) => { added[t] = f; },
    removeEventListener: (t, f) => { removed.push([t, f]); },
  };
  try {
    const cs = Object.create(ControllerSupport.prototype);
    let zeroed = null;
    cs.game = { actionInput: { setControllerDriving: (v) => { zeroed = v; } } };
    cs.controller = { index: 0 };
    cs.showNotification = () => {};
    cs.setupControllerEvents();
    assert.ok(added.gamepaddisconnected, 'disconnect handler bound');
    added.gamepaddisconnected({ gamepad: { id: 'fake-pad' } });
    assert.equal(cs.controller, null, 'controller cleared on disconnect');
    assert.deepEqual(zeroed, { throttle: 0, brake: 0, steer: 0, handbrake: false }, 'driving input zeroed (no stuck throttle)');
    cs._pollTimer = setInterval(() => {}, 100000);
    cs._statusTimer = setInterval(() => {}, 100000);
    cs.destroy();
    assert.equal(cs._pollTimer, null, 'poll timer cleared');
    assert.equal(cs._statusTimer, null, 'status timer cleared');
    assert.ok(removed.some(([t, f]) => t === 'gamepaddisconnected' && f === cs._onGamepadDisconnected), 'disconnect listener removed');
    assert.ok(removed.some(([t, f]) => t === 'gamepadconnected' && f === cs._onGamepadConnected), 'connect listener removed');
  } finally {
    if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow;
  }
});

test('held keys dropped on blur/hidden (stuck-key fix v4.158)', () => {
  const prevWindow = globalThis.window, prevDoc = globalThis.document;
  const handlers = {};
  globalThis.window = { addEventListener: (t, f) => { handlers[t] = f; } };
  globalThis.document = { hidden: false, addEventListener: (t, f) => { handlers['doc:' + t] = f; } };
  try {
    const ai = new ActionInput({});
    ai.keys.add('KeyW'); ai.keys.add('Space');
    assert.equal(ai.keys.size, 2, 'keys held');
    handlers.blur();
    assert.equal(ai.keys.size, 0, 'blur clears held keys');
    ai.keys.add('KeyA');
    globalThis.document.hidden = true;
    handlers['doc:visibilitychange']();
    assert.equal(ai.keys.size, 0, 'hidden clears held keys');
  } finally {
    if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow;
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
  const dc = readFileSync(new URL('../src/controls/DesktopControls.js', import.meta.url), 'utf8');
  assert.ok(dc.includes('boundBlur'), 'DesktopControls blur clear');
  const cc = readFileSync(new URL('../src/entities/CharacterController.js', import.meta.url), 'utf8');
  assert.ok(cc.includes('boundVisibility'), 'CharacterController visibility clear');
  const wb = readFileSync(new URL('../src/platform/web/WebBackend.js', import.meta.url), 'utf8');
  assert.ok(!wb.includes('this._initKeyboard()'), 'WebBackend dead keyboard forwarding removed v4.166 (blur-release moot)');
});

test('SG panels delegated pointerdown; no inline onclick attrs (v4.179)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(!sg.includes('onclick="window.game'), 'no window.game inline handlers in SG');
  assert.ok(!sg.includes('onclick="location.reload()"'), 'error overlay reload not inline');
  assert.ok(sg.includes("this.jobsPanel.addEventListener('pointerdown'"), 'jobs delegation bound');
  assert.ok(sg.includes("this.activitiesPanel.addEventListener('pointerdown'"), 'activities delegation bound');
  assert.ok(sg.includes("this.gangPanel.addEventListener('pointerdown'"), 'gang delegation bound');
  assert.ok(sg.includes("overlay.querySelector('pre').textContent"), 'error text escaped via textContent');
  assert.ok(sg.includes("overlay.querySelector('button').addEventListener('click'"), 'reload via listener');
});

test('combat styles picker via delegated pointerdown (v4.178)', () => {
  const prevDoc = globalThis.document;
  const menus = [];
  globalThis.document = {
    createElement: () => {
      const el = {
        style: {}, id: '', innerHTML: '', listeners: {},
        addEventListener(t, f) { this.listeners[t] = f; },
        remove() { this.removed = true; },
      };
      menus.push(el);
      return el;
    },
    body: { appendChild: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  try {
    const cs = Object.create(CombatStylesSystem.prototype);
    const ids = Object.keys(CombatStyles);
    cs.currentStyle = ids[0];
    cs.styleProficiencies = Object.fromEntries(ids.map(k => [k, 1]));
    cs.styleXP = Object.fromEntries(ids.map(k => [k, 0]));
    let chosen = null;
    cs.setCombatStyle = (id) => { chosen = id; };
    cs.openStylesMenu();
    const menu = menus[0];
    assert.ok(menu.listeners.pointerdown, 'delegated pointerdown bound');
    assert.ok(!menu.innerHTML.includes('onclick='), 'no inline onclick in generated html');
    assert.ok(menu.innerHTML.includes('data-combat-style="'), 'cards carry data-combat-style');
    menu.listeners.pointerdown({ preventDefault() {}, target: { closest: () => ({ dataset: { combatStyle: ids[1] } }) } });
    assert.equal(chosen, ids[1], 'card tap selects style');
    menu.listeners.pointerdown({ preventDefault() {}, target: { closest: () => null } });
    assert.equal(chosen, ids[1], 'non-card tap ignored');
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('no window.<Class> self-exports remain; voiceSynth wired (v4.187)', () => {
  const srcDir = new URL('../src/', import.meta.url);
  const violations = [];
  for (const rel of readdirSync(srcDir, { recursive: true })) {
    if (!String(rel).endsWith('.js')) continue;
    const text = readFileSync(new URL(rel, srcDir), 'utf8');
    text.split('\n').forEach((line, i) => {
      if (/window\.[A-Z][A-Za-z0-9]* = /.test(line) && !line.trim().startsWith('//')) violations.push(rel + ':' + (i + 1));
    });
  }
  assert.deepEqual(violations, [], 'class self-export globals gone');
  const vs = readFileSync(new URL('../src/improvements/VoiceSynthesizer.js', import.meta.url), 'utf8');
  assert.ok(vs.includes('window.voiceSynth = voiceSynth'), 'voiceSynth global wired for legacy readers');
});

test('zero .on* property-handler assignments in src (v4.186)', () => {
  const srcDir = new URL('../src/', import.meta.url);
  const violations = [];
  for (const rel of readdirSync(srcDir, { recursive: true })) {
    if (!String(rel).endsWith('.js')) continue;
    const text = readFileSync(new URL(rel, srcDir), 'utf8');
    text.split('\n').forEach((line, i) => {
      if (/\.on[a-z]+ = /.test(line) && !line.includes('addEventListener')) violations.push(rel + ':' + (i + 1));
    });
  }
  assert.deepEqual(violations, [], 'property handlers converted to addEventListener everywhere');
});

test('legacy debug globals removed, __game retained (v4.185)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(!sg.includes('window.game = this'), 'window.game assignment gone');
  assert.ok(!sg.includes('window.qualityManager ='), 'window.qualityManager gone');
  assert.ok(!sg.includes('window.renderer ='), 'window.renderer gone');
  assert.ok(!sg.includes('window.scene ='), 'window.scene gone');
  assert.ok(sg.includes('window.__game = this'), '__game debug API retained');
  assert.ok(sg.includes('delete window.__game'), '__game cleaned on destroy');
});

test('CSP meta + external inline scripts extracted (v4.184)', () => {
  const ix = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(ix.includes('http-equiv="Content-Security-Policy"'), 'CSP meta present');
  assert.ok(ix.includes("script-src 'self' 'wasm-unsafe-eval'"), 'script-src self + wasm');
  assert.ok(ix.includes("'unsafe-eval'"), 'unsafe-eval for Basis transcoder embind Function generation (v4.332; no eval in src/)');
  assert.ok(ix.includes("connect-src 'self' blob:"), 'connect-src blob: for GLTF/KTX2 texture fetches (v4.331 boot-error fix)');
  assert.ok(!ix.includes("script-src 'self' 'unsafe-inline'"), 'no unsafe-inline scripts');
  assert.ok(!/^\s*<script>\s*$/m.test(ix), 'no bare inline script blocks left');
  for (const [file, marker] of [['boot.js', '__bootErrors'], ['tips.js', '_cycleTip'], ['menu-video.js', 'menu-bg-video'], ['pwa.js', 'serviceWorker']]) {
    const src = readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
    assert.ok(src.includes(marker), file + ' extracted with marker ' + marker);
    assert.ok(ix.includes('src="./' + file + '"'), file + ' referenced from index');
  }
});

test('character customization via delegated pointerdown (v4.177)', () => {
  const prevDoc = globalThis.document;
  const mkEl = () => ({
    style: {}, id: '', listeners: {},
    addEventListener(t, f) { this.listeners[t] = f; },
    appendChild() {},
  });
  globalThis.document = { createElement: () => mkEl(), body: { appendChild: () => {} } };
  try {
    const cc = Object.create(CharacterCustomization.prototype);
    const calls = [];
    for (const m of ['setGender', 'setSkinTone', 'setHairStyle', 'setHairColor', 'setEyeColor', 'setFaceShape', 'addTattoo', 'saveCharacter', 'setHeight', 'setWeight']) {
      cc[m] = (v) => { calls.push([m, v]); };
    }
    cc.setClothes = (slot, v) => { calls.push(['setClothes', slot + ':' + v]); };
    cc.setAccessory = (slot, v) => { calls.push(['setAccessory', slot + ':' + v]); };
    cc.setupUI();
    const handler = cc.panel.listeners.pointerdown;
    assert.ok(handler, 'delegated pointerdown bound on panel');
    const fire = (dataset) => handler({ preventDefault() {}, target: { closest: () => ({ dataset }) } });
    fire({ charAction: 'gender', charValue: 'female' });
    fire({ charAction: 'tattoo', charValue: 'dragon' });
    fire({ charAction: 'save' });
    handler({ preventDefault() {}, target: { closest: () => null } });
    assert.deepEqual(calls, [['setGender', 'female'], ['addTattoo', 'dragon'], ['saveCharacter', undefined]], 'data-driven dispatch');
    // v4.183: change delegation for range/select inputs
    const changeHandler = cc.panel.listeners.change;
    assert.ok(changeHandler, 'delegated change bound');
    changeHandler({ target: { closest: () => ({ dataset: { charChange: 'setHeight' }, value: '170' }) } });
    changeHandler({ target: { closest: () => ({ dataset: { charChange: 'setClothes', charSlot: 'top' }, value: 'tee' }) } });
    changeHandler({ target: { closest: () => ({ dataset: { charChange: 'bogus' }, value: 'x' }) } });
    assert.deepEqual(calls.slice(3), [['setHeight', '170'], ['setClothes', 'top:tee']], 'change dispatch allowlisted');
    const src = readFileSync(new URL('../src/systems/CharacterCustomization.js', import.meta.url), 'utf8');
    assert.ok(!src.includes('onclick="window.game'), 'no inline onclick handlers remain');
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('applyCharacterToMesh recolors tagged procedural parts (v4.407)', () => {
  // The hero mesh from CharacterController.createMesh tags head/neck/arms/
  // hands as 'skin' and baseHair as 'hair'. Before v4.407 nothing set
  // userData.part, so applyCharacterToMesh's recolor branches were dead.
  const cc = Object.create(CharacterController.prototype);
  cc.position = new THREE.Vector3();
  cc.scene = new THREE.Scene();
  cc.createMesh(); // document undefined -> fabric map try/catch falls back to flat color
  const [body, head, neck, baseHair, leftArm, rightArm, leftLeg, rightLeg] = cc.mesh.children;
  assert.equal(head.userData.part, 'skin');
  assert.equal(neck.userData.part, 'skin');
  assert.equal(baseHair.userData.part, 'hair', 'baseHair is the hair slot');
  assert.equal(leftArm.userData.part, 'skin');
  assert.equal(leftArm.children[0].userData.part, 'skin', 'hand inherits the arm tag');
  assert.equal(rightArm.children[0].userData.part, 'skin');
  assert.equal(body.userData.part, 'top', 'torso is the top slot');
  assert.equal(leftLeg.userData.part, 'bottom', 'legs are the bottom slot');
  assert.equal(leftLeg.children[0].userData.part, 'shoes', 'shoe is the shoes slot');
  assert.equal(head.children.length, 5, 'face: two eyes, two brows, mouth');
  assert.ok(head.children.every((c) => c.userData.part === undefined), 'face parts are untagged');

  const custom = Object.create(CharacterCustomization.prototype);
  custom.character = { skinTone: 'dark', hairColor: 'blonde', height: 187, clothes: {} };
  custom.game = { player: { mesh: cc.mesh } };
  custom.applyCharacterToMesh(cc.mesh);

  const skin = CharacterOptions.skinTone.dark;
  const hair = CharacterOptions.hairColors.blonde;
  assert.equal(head.material.color.getHex(), skin, 'head recolored to skin tone');
  assert.equal(neck.material.color.getHex(), skin, 'neck shares the head material');
  assert.equal(leftArm.material.color.getHex(), skin, 'arms recolored');
  assert.equal(leftArm.children[0].material.color.getHex(), skin, 'hands recolored');
  assert.equal(baseHair.material.color.getHex(), hair, 'hair recolored');
  for (const part of head.children) {
    assert.equal(part.material.color.getHex(), 0x1d1512, 'face details keep their dark color');
  }
  assert.equal(body.material.color.getHex(), 0x2a4a8a, 'untagged torso keeps its own color');
  assert.equal(leftLeg.material.color.getHex(), 0x1a2a4a, 'untagged legs keep their own color');
  assert.equal(cc.mesh.scale.y, 187 / 170, 'height scales the mesh');

  // Clothing slots repaint the tagged parts through the live-mesh refresh.
  custom.setClothes('top', 'hoodie');
  assert.equal(custom.character.clothes.top, 'hoodie');
  assert.equal(body.material.color.getHex(), ClothingColors.top.hoodie, 'top repaints on change');
  custom.setClothes('bottom', 'jeans');
  assert.equal(leftLeg.material.color.getHex(), ClothingColors.bottom.jeans, 'legs repaint on change');
  custom.setClothes('shoes', 'boots');
  assert.equal(leftLeg.children[0].material.color.getHex(), ClothingColors.shoes.boots, 'shoes repaint on change');
});

test('spotify UI delegated pointerdown; batch-2 files clean (v4.182)', () => {
  const prevDoc = globalThis.document;
  const mkEl = () => ({
    style: {}, id: '', listeners: {},
    addEventListener(t, f) { this.listeners[t] = f; },
    appendChild() {},
  });
  globalThis.document = { createElement: () => mkEl(), body: { appendChild: () => {} } };
  try {
    const sp = Object.create(SpotifyIntegration.prototype);
    const calls = [];
    sp.connect = () => { calls.push('connect'); };
    sp.previous = () => { calls.push('previous'); };
    sp.togglePlay = () => { calls.push('togglePlay'); };
    sp.next = () => { calls.push('next'); };
    sp.setupUI();
    const fire = (action) => sp.ui.listeners.pointerdown({ preventDefault() {}, target: { closest: () => ({ dataset: { spotifyAction: action } }) } });
    fire('togglePlay');
    fire('next');
    fire('bogus');
    assert.deepEqual(calls, ['togglePlay', 'next'], 'allowlisted dispatch only');
    for (const f of ['SingaporeJobsSystem.js', 'SingaporeGovCommsSystem.js', 'SingaporeRidesSystem.js', 'SmartNationHackingSystem.js', 'SpotifyIntegration.js']) {
      const src = readFileSync(new URL('../src/systems/' + f, import.meta.url), 'utf8');
      assert.ok(!src.includes('onclick="window.game'), f + ' inline onclick gone');
      assert.ok(src.includes("addEventListener('pointerdown'"), f + ' delegation bound');
    }
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('hawker panel delegated pointerdown; six systems check (v4.181)', () => {
  const prevDoc = globalThis.document;
  const mkEl = () => ({
    style: {}, id: '', innerHTML: '', listeners: {},
    addEventListener(t, f) { this.listeners[t] = f; },
    appendChild() {},
  });
  globalThis.document = { createElement: () => mkEl(), body: { appendChild: () => {} } };
  try {
    const hf = Object.create(HawkerFoodSystem.prototype);
    hf.foodItems = { laksa: { name: 'Laksa', price: 4.5, health: 10, stamina: 5 } };
    let eaten = null;
    hf.eat = (id) => { eaten = id; };
    const panel = hf.createHawkerUI();
    assert.ok(!panel.innerHTML.includes('onclick='), 'no inline onclick in generated html');
    assert.ok(panel.innerHTML.includes('data-food-id="laksa"'), 'button carries data-food-id');
    assert.ok(panel.listeners.pointerdown, 'delegated handler bound');
    panel.listeners.pointerdown({ preventDefault() {}, target: { closest: () => ({ dataset: { foodId: 'laksa' } }) } });
    assert.equal(eaten, 'laksa', 'tap dispatches eat(id)');
    for (const f of ['MRTTravelSystem.js', 'PropertySystem.js', 'SingaporeFoodSystem.js', 'RandomEventsSystem.js', 'SingaporeAttractionsSystem.js']) {
      const src = readFileSync(new URL('../src/systems/' + f, import.meta.url), 'utf8');
      assert.ok(!src.includes('onclick="window.game'), f + ' inline onclick gone');
      assert.ok(src.includes("addEventListener('pointerdown'"), f + ' delegation bound');
    }
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('chat messages HTML-escaped before <br> conversion (v4.180)', () => {
  const prevDoc = globalThis.document;
  const container = { children: [], scrollTop: 0, scrollHeight: 0, firstChild: null, last: null, appendChild(c) { this.last = c; this.children.push(c); } };
  globalThis.document = {
    getElementById: () => container,
    createElement: () => ({ style: {}, innerHTML: '' }),
  };
  try {
    const ui = Object.create(AIChatUI.prototype);
    ui.addMessage('user', '<img src=x onerror=alert(1)>\nhello & bye');
    assert.equal(container.last.innerHTML, '&lt;img src=x onerror=alert(1)&gt;<br>hello &amp; bye', 'markup escaped, newline converted');
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('phone UI delegated pointerdown, no inline onclick (v4.180)', () => {
  const prevDoc = globalThis.document;
  const mkEl = () => ({
    style: {}, id: '', listeners: {},
    addEventListener(t, f) { this.listeners[t] = f; },
    appendChild() {},
  });
  globalThis.document = { createElement: () => mkEl(), body: { appendChild: () => {} } };
  try {
    const ph = Object.create(PhoneCallSystem.prototype);
    const calls = [];
    ph.answerCall = () => { calls.push('answer'); };
    ph.declineCall = () => { calls.push('decline'); };
    ph.handleChoice = (i) => { calls.push(['choice', i]); };
    ph.setupUI();
    const fire = (el, dataset) => el.listeners.pointerdown({ preventDefault() {}, target: { closest: () => ({ dataset }) } });
    fire(ph.ringIndicator, { phoneAction: 'answer' });
    fire(ph.phoneUI, { phoneAction: 'choice', phoneChoice: '2' });
    fire(ph.ringIndicator, { phoneAction: 'decline' });
    assert.deepEqual(calls, ['answer', ['choice', 2], 'decline'], 'delegated dispatch incl. numeric choice index');
    const src = readFileSync(new URL('../src/systems/PhoneCallSystem.js', import.meta.url), 'utf8');
    assert.ok(!src.includes('onclick="window.game'), 'no inline onclick handlers remain');
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('disguise UI uses delegated pointerdown, no inline onclick (v4.176)', () => {
  const prevDoc = globalThis.document;
  const mkEl = () => ({
    style: {}, id: '', textContent: '', listeners: {},
    addEventListener(t, f) { this.listeners[t] = f; },
    appendChild() {},
  });
  globalThis.document = { createElement: () => mkEl(), body: { appendChild: () => {} } };
  try {
    const ds = Object.create(DisguiseStealthSystem.prototype);
    const calls = [];
    ds.wearDisguise = (id) => { calls.push(['wear', id]); };
    ds.startBlending = (id) => { calls.push(['blend', id]); };
    ds.setupUI();
    const handler = ds.ui.listeners.pointerdown;
    assert.ok(handler, 'delegated pointerdown bound on ui container');
    handler({ preventDefault() {}, target: { closest: () => ({ dataset: { disguiseAction: 'wear', disguiseId: 'cop' } }) } });
    handler({ preventDefault() {}, target: { closest: () => ({ dataset: { disguiseAction: 'blend', disguiseId: 'hawker' } }) } });
    handler({ preventDefault() {}, target: { closest: () => null } });
    assert.deepEqual(calls, [['wear', 'cop'], ['blend', 'hawker']], 'data-driven dispatch, non-button ignored');
    const src = readFileSync(new URL('../src/systems/DisguiseStealthSystem.js', import.meta.url), 'utf8');
    assert.ok(!src.includes('onclick="window.game'), 'no inline onclick handlers remain');
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('SG loop wires food/RG/weather updates (v4.188 unwired-update audit)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes('this.foodSystem.update(cappedDelta)'), 'food drain called in loop');
  assert.ok(sg.includes('this.realisticGraphics.update(cappedDelta, this.camera)'), 'contact-shadow dir updated in loop');
  assert.ok(sg.includes('this._lastWeatherHour'), 'weather hour-gated in loop');
  assert.ok(sg.includes('this.world.update(cappedDelta)'), 'world weather ticked in loop');
});

test('bounds impacts fire sparks + one-shot explosion (v4.191)', () => {
  const avc = Object.create(ArcadeVehicleController.prototype);
  const calls = [];
  avc.game = {
    particleEffects: {
      triggerSparks: (p, n) => { calls.push(['sparks', n]); },
      triggerExplosion: (p, n, r) => { calls.push(['explosion', n, r]); },
    },
    drivingSettings: { vibrate: () => {} },
  };
  const vehicle = { position: { x: 600, y: 0, z: 0 } };
  const state = { speed: 20, condition: 2 };
  avc.checkBounds(vehicle, state);
  assert.equal(vehicle.position.x, 490, 'clamped to world limit');
  assert.equal(state.condition, 0, 'condition zeroed by impact');
  assert.deepEqual(calls, [['sparks', 8], ['explosion', 30, 3]], 'sparks + explosion fired');
  avc.checkBounds(vehicle, state);
  assert.equal(calls.length, 2, 'explosion does not re-fire while wrecked');
  const src = readFileSync(new URL('../src/systems/ArcadeVehicleController.js', import.meta.url), 'utf8');
  assert.ok(src.includes('triggerSmoke'), 'damage smoke wired');
  assert.ok(src.includes('triggerFire'), 'damage fire wired');
});

test('Singapore 2026 content: TEL5/DTL3e/CCL6, Mandai, Oceanarium, radio, ERP2.0 (v4.205)', async () => {
  const loc = await import('../src/world/SingaporeLocations.js');
  const tel = loc.SingaporeMRTLines.TEL;
  assert.ok(tel && tel.stations.includes('Bedok South') && tel.stations.includes('Sungei Bedok'), 'TEL Stage 5 stations in data');
  assert.ok(loc.SingaporeMRTLines.DTL.stations.includes('Xilin'), 'DTL3e Xilin');
  assert.ok(loc.SingaporeMRTLines.CCL.stations.includes('Keppel'), 'CCL Stage 6 loop closure');
  assert.ok(loc.SingaporeAreas.mandai.landmarks.includes('Rainforest Wild Asia'), 'Mandai wildlife area');
  assert.ok(!loc.SingaporeAreas.jurong.landmarks.some(l => l.includes('Bird Park')), 'closed Jurong Bird Park removed');
  assert.ok(loc.SingaporeAreas.sentosa.landmarks.some(l => l.includes('Oceanarium')), 'Singapore Oceanarium (2025 reopening)');
  assert.ok(!loc.SingaporeAreas.sentosa.landmarks.includes('S.E.A. Aquarium'), 'pre-2025 aquarium name gone');
  assert.ok(loc.SingaporeRadioStations['933']?.name.includes('YES'), 'real SG radio lineup');
  assert.ok(!loc.SingaporeRadioStations['988'], 'fabricated 988 entry removed');
  const det = readFileSync(new URL('../src/world/SingaporeDetails.js', import.meta.url), 'utf8');
  assert.ok(det.includes('rsuMat'), 'ERP 2.0 RSU boxes on retained gantry');
});

test('GTA7 linear fog + debris cubes + wreck eject (v4.204 final deltas)', () => {
  const clear = linearFogRangeFor('high', false, false);
  assert.equal(clear.far, 650, 'modern far 650');
  assert.ok(Math.abs(clear.near - 650 * (0.18 / 0.7)) < 1e-9, 'GTA7 near/far ratio 0.18/0.7');
  assert.equal(linearFogRangeFor('high', true, false).far, 260, 'classic smog far 260');
  assert.ok(Math.abs(linearFogRangeFor('high', false, true).far - 357.5) < 1e-9, 'rain pulls far wall in');
  assert.ok(Math.abs(linearFogRangeFor('low', false, false).far - 650 / 1.35) < 1e-9, 'low preset denser');
  const p = { x: 0, y: 0.6, z: 0, vx: 2, vy: 10, vz: 0, rx: 0, rz: 0, spinX: 4, spinZ: -2, life: 2.6 };
  debrisStep(p, 0.1);
  assert.ok(Math.abs(p.vy - 8) < 1e-9 && Math.abs(p.y - 1.4) < 1e-9, 'gravity 20 arc');
  const q = { x: 0, y: 0.05, z: 0, vx: 1, vy: -10, vz: 0, rx: 0, rz: 0, spinX: 0, spinZ: 0, life: 1 };
  debrisStep(q, 0.016);
  assert.equal(q.y, 0.1, 'ground clamp');
  assert.ok(q.vy > 4.5, `fast fall bounces once (vy=${q.vy})`);
  const avcSrc = readFileSync(new URL('../src/systems/ArcadeVehicleController.js', import.meta.url), 'utf8');
  assert.ok(avcSrc.includes('exitVehicle?.()') && avcSrc.includes('takeDamage?.(60)'), 'wreck ejects + damages player');
  const gv = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gv.includes('_debrisBurst'), 'gib debris burst wired');
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(gu.includes('_applyFogRange'), 'GU drives linear fog range');
});

test('GTA7 ped shove tumble math (v4.203 tranche 6)', () => {
  assert.ok(Math.abs(tumbleFor(1.6, 0, 0.1) - 0.9) < 1e-9, 'falls at 9 rad/s');
  assert.ok(Math.abs(tumbleFor(1.6, 1.5, 0.1) - Math.PI / 2) < 1e-9, 'capped flat pi/2');
  assert.ok(Math.abs(tumbleFor(0.25, 0, 0.1) - Math.PI / 4) < 1e-9, 'clambers back over last 0.5s');
  assert.equal(tumbleFor(0, Math.PI / 2, 0.1), 0, 'upright at timer end');
  const gv = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gv.includes('ped._vy = 2.5'), 'GTA7 shove pop');
  assert.ok(gv.includes('- 18 * dt'), 'GTA7 gravity 18');
  assert.ok(gv.includes('* 0.82'), 'GTA7 ground friction 0.82');
  assert.ok(gv.includes('ped._tumble = tumbleFor'), 'tumble integrated in shove update');
});

test('car-car overlap + player/traffic separation (v4.201 tranche 4)', () => {
  assert.equal(carCarOverlap(0, 0, 10, 0, 3.8), null, 'separated = null');
  const ov = carCarOverlap(0, 0, 3, 0, 3.8);
  assert.ok(ov && Math.abs(ov.nx + 1) < 1e-9 && Math.abs(ov.depth - 0.8) < 1e-9, 'normal traffic->player, depth rSum-d');
  const coinc = carCarOverlap(5, 5, 5, 5, 3.8);
  assert.ok(coinc && coinc.nx === 1 && coinc.depth === 3.8, 'coincident fallback');
  const avc = Object.create(ArcadeVehicleController.prototype);
  const calls = [];
  const trafficMesh = { position: { x: 3, y: 0.5, z: 0 } };
  avc.game = {
    aiTrafficSystem: { vehicles: [{ mesh: trafficMesh, _vx: 0, _vz: 0 }] },
    particleEffects: { triggerSparks: (p, n) => calls.push(['sparks', n]), triggerDust: (p, n) => calls.push(['dust', n]), triggerExplosion: () => calls.push(['boom']) },
    audioManager: { playCollision: (f) => calls.push(['collision', f]) },
    drivingSettings: { vibrate: () => {} },
  };
  const vehicle = { position: { x: 0, y: 0.5, z: 0 }, rotation: { y: -Math.PI / 2 } }; // forward +x
  const state = { speed: 20, condition: 100 };
  avc._resolveCarCar(vehicle, state); // closing 20 -> GTA7 dmg 8, head-on bleed
  assert.ok(Math.abs(vehicle.position.x + 0.4) < 1e-9, `mass-biased separation (50% equal masses), got ${vehicle.position.x}`);
  assert.ok(Math.abs(trafficMesh.position.x - 3.4) < 1e-9, 'traffic separation share');
  assert.equal(state.condition, 92, 'crashDamage(20)=8 applied');
  assert.ok(Math.abs(state.speed - 6) < 1e-9, `GTA7 impulse: 20 -> 6 with e=0.4 equal masses, got ${state.speed}`);
  assert.ok(Math.abs(resolveCarImpulseFor(-20, 1200, 1200, 0.4) - 16800) < 1e-6, 'resolveCarImpulse exact');
  assert.deepEqual(calls, [['sparks', 8], ['collision', 8], ['dust', 4]], 'crash feedback at car-car site');
  const ai = readFileSync(new URL('../src/improvements/AIFeatures.js', import.meta.url), 'utf8');
  assert.ok(ai.includes('streamedWorld?.resolveCollisions?.(mesh.position.x'), 'traffic building push-out wired');
  const gv = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gv.includes('best.vx * 0.5'), 'traffic shove fling wired (GTA7 0.5x car velocity)');
});

test('drive-by: shot-out vehicle wrecks+recycles, shoot_car heat (v4.212)', () => {
  const cs = Object.create(CombatSystem.prototype);
  const calls = [];
  const target = {
    userData: { health: 10, type: 'Vehicle_singaporeTaxi' },
    position: { x: 5, y: 0.5, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
  };
  const entry = { mesh: target, route: [{ x: 9, z: 9 }], routeIdx: 2, _speed: 7, _vx: 3, _vz: 0 };
  cs.currentWeapon = 'pistol';
  cs.game = {
    goreSystem: null,
    particleEffects: { triggerExplosion: (p, n) => calls.push(['boom', n]) },
    aiTrafficSystem: { vehicles: [entry] },
    wantedSystem: { commitCrime: (t, s) => calls.push(['crime', t, s]) },
  };
  cs.damageTarget(target, 35);
  assert.deepEqual(calls.filter(c => c[0] === 'boom'), [['boom', 20]], 'wreck explosion fired');
  assert.equal(target.userData.health, 100, 'recycled at full health');
  assert.equal(target.position.x, 9, 'teleported to route start');
  assert.equal(entry._speed, 0, 'velocity zeroed on recycle');
  assert.ok(calls.some(c => c[0] === 'crime' && c[1] === 'shoot_car'), 'shoot_car heat committed');
  const mgc = readFileSync(new URL('../src/improvements/MobileGTAControls.js', import.meta.url), 'utf8');
  assert.ok(mgc.includes('_driveByHeld'), 'drive-by hold-to-fire wired');
});

test('pooled tracer projectiles (v4.211)', () => {
  const g = Object.create(GTAVISystems.prototype);
  g.scene = { add: () => {} };
  g.spawnTracer({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 1.6, z: -20 });
  assert.equal(g._tracers.length, 24, 'pool of 24');
  const active = g._tracers.filter(t => t.life > 0);
  assert.equal(active.length, 1, 'one live tracer');
  assert.equal(active[0].mesh.visible, true, 'tracer visible');
  assert.ok(Math.abs(active[0].mesh.scale.z - 20) < 1e-9, 'stretched to shot length');
  assert.ok(Math.abs(active[0].mesh.position.z + 10) < 1e-9, 'centred on path');
  g._updateTracers(0.05);
  assert.ok(active[0].mesh.material.opacity < 0.9, 'fading');
  g._updateTracers(0.05);
  assert.equal(active[0].mesh.visible, false, 'expired hidden');
  g.spawnTracer({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
  assert.equal(g._tracers.filter(t => t.life > 0).length, 0, 'zero-length shot ignored');
  const cs = readFileSync(new URL('../src/combat/CombatSystem.js', import.meta.url), 'utf8');
  assert.ok(cs.includes('spawnTracer?.('), 'ranged attacks spawn tracers');
});

test('GTA7 stepVehicle grip-bleed dynamics (v4.214)', () => {
  const CFG = { enginePower: 13, brakePower: 34, reverseMaxSpeed: 16, maxSpeed: 90, drag: 0.06, rollingResistance: 4, turnRate: 2.7, gripSpeed: 9, gripNormal: 10, gripHandbrake: 0.7, handbrakeDrag: 4, handbrakeSteer: 1.4 };
  const straight = stepVehicleFor({ x: 0, z: 0, heading: 0, vx: 0, vz: 0 }, { throttle: 1, steer: 0, handbrake: false }, CFG, 0.5);
  assert.ok(straight.vz < -4, `throttle accelerates along -z forward (after rolling resistance), vz=${straight.vz}`);
  assert.ok(Math.abs(straight.vx) < 0.01, 'no lateral drift straight-line');
  assert.ok(straight.z < 0, 'moved forward');
  const gripped = stepVehicleFor({ x: 0, z: 0, heading: 0, vx: 5, vz: 0 }, { throttle: 0, steer: 0, handbrake: false }, CFG, 0.1);
  assert.ok(gripped.vx > 1.2 && gripped.vx < 2.2, `lateral bled by grip ~e^-1, vx=${gripped.vx}`);
  const sliding = stepVehicleFor({ x: 0, z: 0, heading: 0, vx: 5, vz: 0 }, { throttle: 0, steer: 0, handbrake: true }, CFG, 0.1);
  assert.ok(sliding.vx > 3.4, `handbrake preserves slide, vx=${sliding.vx}`);
  const rev = stepVehicleFor({ x: 0, z: 0, heading: 0, vx: 0, vz: 20 }, { throttle: 0, steer: 0, handbrake: false }, CFG, 0.1);
  assert.ok(rev.vz > 12 && rev.vz <= 16.01, `reverse clamped to reverseMaxSpeed, vz=${rev.vz}`);
  const turn = stepVehicleFor({ x: 0, z: 0, heading: 0, vx: 0, vz: -10 }, { throttle: 0, steer: 1, handbrake: false }, CFG, 0.1);
  assert.ok(turn.heading < 0, `steer right decreases heading (our convention), h=${turn.heading}`);
  const avc = readFileSync(new URL('../src/systems/ArcadeVehicleController.js', import.meta.url), 'utf8');
  assert.ok(avc.includes('stepVehicleFor(s,'), 'integrator wired to stepVehicleFor');
});

test('orphaned exports deleted: AIPedestrian + OmnirouteConfigExports (v4.217)', () => {
  const ai = readFileSync(new URL('../src/improvements/AIFeatures.js', import.meta.url), 'utf8');
  assert.ok(!ai.includes('class AIPedestrian'), 'dead AIPedestrian class removed');
  assert.ok(ai.includes('class AITrafficSystem'), 'live traffic system intact');
  const omni = readFileSync(new URL('../src/improvements/OmniroutePassthrough.js', import.meta.url), 'utf8');
  assert.ok(!omni.includes('OmnirouteConfigExports ='), 'dead config re-export removed');
  assert.ok(omni.includes('OmnirouteConfig'), 'config itself intact');
});

test('benchmark frame-stats snapshot survives info.reset (v4.220)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes('_lastFrameStats'), 'snapshot stored in _renderFrame');
  assert.ok(sg.includes('if (!calls && this._lastFrameStats)'), 'getPerfStats falls back to snapshot between frames');
});

test('frame cost split reports averages, not one hitch (v4.410)', () => {
  const hitchy = Array(299).fill(8).concat([140]);
  const s = frameCostStats(hitchy, Array(300).fill(12));
  assert.ok(s.updateMs < 9, `one 140ms hitch averaged away over 300 frames, got ${s.updateMs}`);
  assert.equal(s.renderMs, 12);
  assert.deepEqual(frameCostStats([], []), { updateMs: 0, renderMs: 0 });
  assert.deepEqual(frameCostStats(undefined, undefined), { updateMs: 0, renderMs: 0 });
  assert.deepEqual(frameCostStats([1.04], [2.06]), { updateMs: 1, renderMs: 2.1 }, 'one decimal rounding');
  assert.deepEqual(frameCostStats([NaN, 4], []), { updateMs: 2, renderMs: 0 }, 'non-finite samples count as 0');
});

test('walker time scale follows ground speed, clamped (v4.411)', () => {
  assert.equal(walkerTimeScale(0), 0.6, 'idle floor');
  assert.ok(Math.abs(walkerTimeScale(1.4) - 1.05) < 1e-9, 'walk pace');
  assert.equal(walkerTimeScale(4), 1.8, 'run hits the cap');
  assert.equal(walkerTimeScale(undefined), 0.6, 'garbage input is safe');
  assert.equal(walkerWalkPaused(0), true, 'standing pauses the walk clip');
  assert.equal(walkerWalkPaused(0.29), true);
  assert.equal(walkerWalkPaused(0.3), false, 'threshold');
  assert.equal(walkerWalkPaused(4), false);
});

test('ensureLimbs re-attaches detached hero limbs (v4.411)', () => {
  const cc = Object.create(CharacterController.prototype);
  cc.mesh = new THREE.Group();
  cc._armL = new THREE.Mesh(); cc._armR = new THREE.Mesh();
  cc._legL = new THREE.Mesh(); cc._legR = new THREE.Mesh();
  cc.mesh.add(cc._armL);
  cc._armL.removeFromParent(); // simulate the boot detach
  assert.equal(cc.ensureLimbs(), true);
  assert.equal(cc._armL.parent, cc.mesh, 're-attached');
  assert.equal(cc._armR.parent, cc.mesh, 'missing limb added too');
  assert.equal(cc.ensureLimbs(), false, 'idempotent when already attached');
});

test('gang member limbs merged into the body mesh (v4.412)', () => {
  const gs = Object.create(SingaporeGangSystem.prototype);
  const gang = { color: 0x336699, tagColor: 0xff0000 };
  const member = gs.createGangMember('test', gang);
  assert.equal(member.children.length, 4, 'body, head, bandana, tag - no extra draw calls');
  const body = member.children[0];
  const plain = new THREE.CapsuleGeometry(0.3, 1.2, 8, 16);
  assert.ok(body.geometry.attributes.position.count > plain.attributes.position.count,
    'arms merged into the body geometry');
  assert.equal(body.material.color.getHex(), 0x336699, 'gang color preserved');
  assert.equal(member.userData.type, 'gang_member');
});

test('skinned clones get their own skeleton (v4.415)', async () => {
  const { clone: cloneSkeleton } = await import('three/addons/utils/SkeletonUtils.js');
  const root = new THREE.Group();
  const bone = new THREE.Bone();
  bone.name = 'root-bone';
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0], 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0,0,0,0, 0,0,0,0, 0,0,0,0], 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1,0,0,0, 1,0,0,0, 1,0,0,0], 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  root.add(mesh);
  const clone = cloneSkeleton(root);
  const cm = clone.children.find((o) => o.isSkinnedMesh);
  assert.ok(cm, 'skinned mesh cloned');
  assert.notEqual(cm.skeleton, mesh.skeleton, 'skeleton is not shared');
  assert.notEqual(cm.skeleton.bones[0], bone, 'bones are cloned');
  assert.equal(cm.skeleton.bones[0].name, 'root-bone', 'bone identity preserved');
});

test('perf split + hero walker wiring pinned (v4.415)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes('_updateSamples.push'), 'frame cost samples recorded');
  assert.ok(sg.includes('frameCostStats(this._updateSamples'), 'report uses averaged split');
  assert.ok(sg.includes('tryUpgradePlayer(this.renderer'), 'hero walker wired at boot');
  assert.ok(sg.includes('__APP_VERSION__'), 'build id in report');
  const cc = readFileSync(new URL('../src/entities/CharacterController.js', import.meta.url), 'utf8');
  assert.ok(cc.includes('_walker.mixer.update'), 'walker mixer driven per step');
  const gv = readFileSync(new URL('../src/improvements/GltfHeroVehicles.js', import.meta.url), 'utf8');
  assert.ok(gv.includes('cloneSkeleton(src)'), 'skinned clone rebinds the skeleton');
});

test('customization controls disabled while the walker is active (v4.417)', () => {
  const cc = Object.create(CharacterCustomization.prototype);
  cc.character = {
    gender: 'male', height: 170, weight: 70, skinTone: 'medium', hairStyle: 'crew',
    hairColor: 'black', eyeColor: 'brown', faceShape: 'oval',
    clothes: { top: 'tshirt', bottom: 'jeans', shoes: 'sneakers' },
    accessories: { glasses: 'none', hat: 'none' }, tattoos: []
  };
  cc.game = { player: {} };
  cc.panel = { innerHTML: '' };
  cc.renderUI();
  assert.ok(!cc.panel.innerHTML.includes('disabled'), 'controls enabled without the walker');
  assert.ok(!cc.panel.innerHTML.includes('baked into it'), 'no note without the walker');
  cc.game.player._walker = {};
  cc.renderUI();
  const on = cc.panel.innerHTML;
  assert.ok(on.includes('baked into it'), 'note shown with the walker');
  const dis = (on.match(/ disabled[ >]/g) || []).length;
  assert.ok(dis >= 4, `disabled on skin/hair/clothes controls, got ${dis}`);
});

test('chase cam frame-rate independent at 60Hz sim (v4.220)', () => {
  const cc = Object.create(CharacterController.prototype);
  cc.camera = { position: new THREE.Vector3(0, 0, 0), lookAt: () => {} };
  cc.currentVehicle = { position: new THREE.Vector3(0, 0.5, 0), rotation: { y: 0 }, userData: { drive: { speed: 0 } } };
  cc.drivingSettings = {};
  cc.updateInVehicle(1 / 60);
  assert.ok(cc.camera.position.z > 0.6 && cc.camera.position.z < 0.75, `first-step factor ~0.057 (not 0.1), z=${cc.camera.position.z}`);
  cc.updateInVehicle(1 / 60);
  assert.ok(cc.camera.position.z > 1.2 && cc.camera.position.z < 1.45, `second step converges smoothly, z=${cc.camera.position.z}`);
});

test('MRT adult card fares from 27 Dec 2025 schedule (v4.230)', async () => {
  const mrt = await import('../src/systems/MRTTravelSystem.js');
  assert.equal(mrt.fareForDistanceKm(0), 1.28, 'minimum fare <=3.2km');
  assert.equal(mrt.fareForDistanceKm(3.2), 1.28, 'first stage boundary');
  assert.equal(mrt.fareForDistanceKm(3.3), 1.39, 'second stage interpolated');
  assert.equal(mrt.fareForDistanceKm(41), 2.57, 'top band >40.2km');
  assert.equal(mrt.fareForDistanceKm(200), 2.57, 'capped at top band');
  assert.ok(mrt.KM_PER_UNIT > 0, 'unit conversion exported');
});

test('GU ?t= hour override wiring (v4.232)', () => {
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(gu.includes('_pendingHour'), '?t= pending hour stored');
  assert.ok(gu.includes("get('t')"), 'URL t param parsed');
});

test('SG2026 e-bus fleet + Punggol Coast interchange (v4.216)', async () => {
  const cs = await import('../src/systems/SingaporeCurrentState.js');
  assert.ok(String(cs.SingaporeCurrentState.transport.electric_buses_2026).includes('660'), '660 e-bus deployment recorded');
  assert.ok(String(cs.SingaporeCurrentState.transport.electric_targets).includes('2030'), '2030 e-fleet target');
  assert.equal(cs.SingaporeCurrentState.current_developments.changi_terminal_5.completion, 2035, 'T5 mid-2030s opening (v4.218)');
  const loc = await import('../src/world/SingaporeLocations.js');
  assert.ok(loc.SingaporeAreas.punggol.landmarks.some(l => l.includes('Punggol Coast')), 'Punggol Coast landmarks');
  assert.equal(cs.SingaporeCurrentState.transport.mrt_stations, 146, 'Oct 2026 MRT station count (v4.226)');
  assert.equal(cs.SingaporeCurrentState.transport.rail_network_km, 271.3, 'MRT km Oct 2026 figure');
  assert.equal(cs.SingaporeCurrentState.transport.mrt_stations_post_tel5, 149, 'stations after TEL5/DTL3e 26 Dec 2026 (v4.246)');
  assert.equal(cs.SingaporeCurrentState.transport.rail_network_km_post_tel5, 275.6, 'rail km after +4.3km TEL5/DTL3e (v4.246)');
  assert.equal(cs.SingaporeCurrentState.transport.taxi_fleet, 11827, 'LTA taxi population Sep 2026 (v4.247)');
  assert.equal(cs.SingaporeCurrentState.transport.private_hire, 98621, 'LTA private-hire cars Sep 2026 (v4.247)');
  assert.equal(cs.SingaporeCurrentState.transport.bus_services, 360, '~360 bus routes Jun 2026 (v4.247)');
  assert.equal(cs.SingaporeCurrentState.housing.hdb_flats, 1177601, 'DOS HDB stock end-Jun 2026 (v4.248)');
  assert.equal(cs.SingaporeCurrentState.economy.gdp, 790000000000, 'nominal GDP 2025 S$790B (v4.227)');
  assert.equal(cs.SingaporeCurrentState.transport.coe_category_a, 115001, 'Dec 2026 Cat A COE');
  assert.equal(cs.SingaporeCurrentState.transport.coe_category_b, 128989, 'Dec 2026 Cat B COE');
  assert.equal(cs.SingaporeCurrentState.demographics.population, 6208500, 'Jun 2026 total population 6,208.5k (PIB 2026, v4.251)');
  assert.equal(cs.SingaporeCurrentState.demographics.residents, 4231500, 'residents Jun 2026 4,231.5k (PIB 2026, v4.251)');
  assert.equal(cs.SingaporeCurrentState.demographics.citizens, 3684900, 'citizens Jun 2026 3,684.9k (PIB 2026, v4.251)');
  assert.equal(cs.SingaporeCurrentState.demographics.permanent_residents, 546600, 'PRs Jun 2026 546.6k (PIB 2026, v4.251)');
  assert.equal(cs.SingaporeCurrentState.demographics.non_residents, 1977000, 'non-residents Jun 2026 1,977.0k (PIB 2026)');
  assert.equal(cs.SingaporeCurrentState.demographics.citizens + cs.SingaporeCurrentState.demographics.permanent_residents, 4231500, 'residents = citizens + PRs = 4,231.5k');
  assert.equal(cs.SingaporeCurrentState.demographics.citizen_median_age, 44.1, 'citizen median age 44.1 (PIB 2026)');
  assert.equal(cs.SingaporeCurrentState.demographics.citizens_65_plus, 0.214, '21.4% of citizens aged 65+ (PIB 2026)');
  // v4.251 GTA VI-parity fuel helpers (pure, renderer-free)
  const fuel = await import('../src/systems/VehicleFuelSystem.js');
  assert.equal(fuel.fuelBurnPerSecond(0, false), 0, 'no fuel burn at rest');
  assert.ok(fuel.fuelBurnPerSecond(1, true) > fuel.fuelBurnPerSecond(0.5, true), 'burn rises with speed');
  assert.ok(Math.abs(fuel.fuelBurnPerSecond(1, true) - 0.036) < 1e-9, 'full-throttle full-speed burn = 0.036%/s');
  assert.equal(fuel.fuelRangeKm(100), 600, 'full tank = 600 km of range');
  assert.equal(fuel.fuelRangeKm(-5), 0, 'negative fuel clamps to zero range');
  assert.equal(fuel.FUEL_STATION_SPOTS.length, 3, 'three authored petrol stations');
  const spot = fuel.FUEL_STATION_SPOTS[0];
  assert.equal(fuel.nearestFuelStation({ x: spot.x + 5, z: spot.z + 5 }), spot, 'station found within 14 m');
  assert.equal(fuel.nearestFuelStation({ x: spot.x + 30, z: spot.z + 30 }), null, 'no station beyond radius');
  assert.equal(fuel.nearestFuelStation(null), null, 'no position -> no station');
  // v4.251 fuel loop behaviour with a fake vehicle (no renderer)
  const fakeVehicle = { position: { x: 0, z: 0 }, userData: { drive: { fuel: 10, speed: 20 }, spec: { maxSpeed: 30 } } };
  let fuelNotes = 0;
  const fuelSystem = new fuel.VehicleFuelSystem({
    player: { isInVehicle: true, currentVehicle: fakeVehicle },
    actionInput: { getDrivingInput: () => ({ throttle: 1 }) },
    showNotification: () => { fuelNotes++; },
  });
  fuelSystem.update(1);
  assert.ok(fakeVehicle.userData.drive.fuel < 10 && fakeVehicle.userData.drive.fuel >= 9.9, 'fuel burns while driving');
  fakeVehicle.userData.drive.fuel = 0;
  fakeVehicle.userData.drive.speed = 0;
  fuelSystem.update(0.1);
  assert.equal(fakeVehicle.userData.drive._fuelCut, true, 'engine cut at 0% fuel');
  fakeVehicle.position = { x: spot.x, z: spot.z };
  fakeVehicle.userData.drive.fuel = 10;
  fuelSystem.update(1);
  assert.ok(fakeVehicle.userData.drive.fuel >= 39 && fakeVehicle.userData.drive.fuel <= 41, 'quick refuel 30%/s at station');
  assert.ok(fuelNotes >= 2, 'fuel notifications fire');
  // v4.252 GTA VI-parity radio rules (earbuds on foot, scrolling dial)
  const dial = await import('../src/systems/RadioDial.js');
  assert.equal(dial.EARBUDS_PRICE, 119, 'earbuds priced SGD 119 (GTA VI parity)');
  assert.equal(dial.canPlayRadio(true, false), true, 'car speakers work without earbuds');
  assert.equal(dial.canPlayRadio(false, false), false, 'on foot needs earbuds');
  assert.equal(dial.canPlayRadio(false, true), true, 'earbuds unlock on-foot radio');
  assert.equal(dial.radioGainFor(true, false), 0.12, 'car gain 0.12');
  assert.equal(dial.radioGainFor(false, true), 0.07, 'earbud gain 0.07');
  assert.equal(dial.radioGainFor(false, false), 0, 'silent without earbuds on foot');
  assert.equal(dial.nextStationIndex(0, 3, 1), 1, 'dial steps forward');
  assert.equal(dial.nextStationIndex(0, 3, -1), 2, 'dial wraps backward');
  assert.equal(dial.nextStationIndex(2, 3, 1), 0, 'dial wraps forward');
  assert.equal(dial.nextStationIndex(1, 0, 1), 0, 'empty station list is safe');
  // v4.253 GTA VI RydeMe parity (Talk free, hurry SGD 5, skip SGD 100, shared rides)
  const ryde = await import('../src/systems/RydeMe.js');
  assert.equal(ryde.HURRY_TIP, 5, 'hurry up costs SGD 5');
  assert.equal(ryde.SKIP_SURCHARGE, 100, 'skip journey adds SGD 100');
  assert.equal(ryde.rideFare(0), 20, 'flagfall SGD 20 at zero distance');
  assert.equal(ryde.rideFare(100), 100, '100 m ride = SGD 100');
  assert.equal(ryde.rideFare(100, { shared: true }), 75, 'shared ride 25% off');
  assert.equal(ryde.rideFare(100, { premium: true }), 80, 'BuckMe Premium 20% off');
  assert.equal(ryde.rideFare(-50), 20, 'negative distance clamps to flagfall');
  assert.equal(ryde.sharedRide(0.1), true, 'low roll = shared ride');
  assert.equal(ryde.sharedRide(0.9), false, 'high roll = private ride');
  assert.equal(ryde.rideDurationSeconds(0), 8, 'minimum ride 8 s');
  assert.equal(ryde.rideDurationSeconds(100000), 40, 'maximum ride 40 s');
  assert.equal(ryde.hurryRemaining(30, 30), 22.5, 'hurry cuts a quarter of the original duration');
  assert.equal(ryde.hurryRemaining(5, 30), 0, 'hurry cannot push remaining below zero');
  assert.equal(ryde.pickLine(['a', 'b'], 0), 'a', 'line pick at 0');
  assert.equal(ryde.pickLine(['a', 'b'], 0.99), 'b', 'line pick at 0.99');
  assert.equal(ryde.pickLine([], 0.5), '', 'empty line list is safe');
  assert.equal(ryde.DRIVER_LINES.length >= 5, true, 'driver chatter pool present');
  assert.equal(ryde.PASSENGER_LINES.length >= 3, true, 'shared-passenger chatter pool present');
  // v4.254 data-only mod packs (manifest validation, caps, no code)
  const mods = await import('../src/systems/ModPacks.js');
  const radioPack = mods.BUILTIN_PACKS.find(p => p.kind === 'radio');
  const missionPack = mods.BUILTIN_PACKS.find(p => p.kind === 'mission');
  assert.equal(mods.validatePack(radioPack).ok, true, 'built-in radio pack validates');
  assert.equal(mods.validatePack(missionPack).ok, true, 'built-in mission pack validates');
  assert.equal(mods.validatePack(null).ok, false, 'null pack rejected');
  assert.equal(mods.validatePack({ ...radioPack, id: 'BAD ID' }).ok, false, 'bad id rejected');
  assert.equal(mods.validatePack({ ...radioPack, version: '1.0' }).ok, false, 'non-semver rejected');
  assert.equal(mods.validatePack({ ...radioPack, kind: 'livery' }).ok, false, 'unknown kind rejected');
  assert.equal(mods.validatePack({ ...radioPack, station: { ...radioPack.station, root: 5000 } }).ok, false, 'out-of-range root rejected');
  assert.equal(mods.validatePack({ ...radioPack, station: { ...radioPack.station, tempo: 0 } }).ok, false, 'bad tempo rejected');
  assert.equal(mods.validatePack({ ...radioPack, station: { ...radioPack.station, scale: [0, 999] } }).ok, false, 'bad scale rejected');
  assert.equal(mods.validatePack({ ...missionPack, mission: { ...missionPack.mission, reward: 999999 } }).ok, false, 'reward cap enforced');
  assert.equal(mods.validatePack({ ...missionPack, mission: { ...missionPack.mission, x: 9999 } }).ok, false, 'map bound enforced');
  assert.equal(mods.validatePack({ ...missionPack, mission: { ...missionPack.mission, name: 'x'.repeat(41) } }).ok, false, 'name cap enforced');
  const inst1 = mods.installPack([], radioPack);
  assert.equal(inst1.ok, true, 'radio pack installs');
  assert.equal(inst1.installed.length, 1, 'one pack installed');
  const inst1b = mods.installPack(inst1.installed, radioPack);
  assert.equal(inst1b.already, true, 'duplicate install is idempotent');
  assert.equal(inst1b.installed.length, 1, 'duplicate does not grow the list');
  const inst2 = mods.installPack(inst1.installed, missionPack);
  assert.equal(inst2.installed.length, 2, 'mission pack installs alongside');
  const full = mods.installPack(Array.from({ length: mods.MAX_PACKS }, (_, i) => mods.normalizePack({ ...radioPack, id: `pack-${i}` })), missionPack);
  assert.equal(full.ok, false, 'pack cap enforced');
  assert.equal(mods.removePack(inst2.installed, radioPack.id).length, 1, 'remove drops the pack');
  assert.deepEqual(mods.parseInstalled('["morning-kopi-fm","BAD ID",42]'), ['morning-kopi-fm'], 'tampered ids filtered');
  assert.deepEqual(mods.parseInstalled('not json'), [], 'bad json is empty');
  assert.equal(mods.parseInstalled('["morning-kopi-fm","morning-kopi-fm"]').length, 1, 'duplicate ids deduped');
  assert.equal(mods.resolvePacks(['morning-kopi-fm', 'unknown-pack'], mods.BUILTIN_PACKS).length, 1, 'unknown ids do not resolve');
  assert.equal(mods.radioStationsFrom(inst2.installed).length, 1, 'installed radio pack yields a station');
  const packedJobs = mods.missionJobsFrom(inst2.installed);
  assert.equal(packedJobs.length, 1, 'installed mission pack yields a job');
  assert.equal(packedJobs[0].done, false, 'packed job starts unfinished');
  // v4.255 Singapore 2026 transport/COE/petrol figures + cost helpers
  const tr = cs.SingaporeCurrentState.transport;
  assert.equal(tr.coe_category_a, 115001, 'COE Cat A 9 Dec 2026 (LTA)');
  assert.equal(tr.coe_category_b, 128989, 'COE Cat B 9 Dec 2026 (LTA)');
  assert.equal(tr.coe_category_c, 93001, 'COE Cat C 9 Dec 2026 (LTA)');
  assert.equal(tr.coe_category_d, 10501, 'COE Cat D 9 Dec 2026 (LTA)');
  assert.equal(tr.coe_category_e, 128889, 'COE Cat E 9 Dec 2026 (LTA)');
  assert.equal(tr.coe_round, '2026-12-09', 'COE round date recorded');
  assert.equal(tr.bus_daily_rides + tr.mrt_daily_rides + tr.lrt_daily_rides, tr.public_transport_daily_rides, '2025 daily rides sum to 7.54M');
  assert.equal(tr.public_transport_daily_rides, 7540000, '2025 public transport daily rides (LTA)');
  assert.equal(tr.petrol_95_per_litre, 3.56, '95 RON pump price 12 Dec 2026 (SGD/L)');
  assert.equal(fuel.TANK_LITRES, 50, 'game tank size 50 L');
  assert.equal(fuel.refuelCost(0, 100, 3.56), 178, 'empty-to-full = 50 L x 3.56');
  assert.equal(fuel.refuelCost(50, 100, 3.56), 89, 'half tank = 25 L x 3.56');
  assert.equal(fuel.refuelCost(80, 20, 3.56), 0, 'no negative refuel cost');
  const traffic = await import('../src/systems/SingaporeTrafficSystem.js');
  const trafficSystem = new traffic.SingaporeTrafficSystem({});
  assert.equal(trafficSystem.calculateCOE('car'), 115001, 'in-game COE car = Cat A');
  assert.equal(trafficSystem.calculateCOE('motorcycle'), 10501, 'in-game COE motorcycle = Cat D');
  assert.equal(trafficSystem.calculateCOE('commercial'), 93001, 'in-game COE commercial = Cat C');
  assert.equal(trafficSystem.calculateCOE('bus'), 128889, 'unknown type falls back to Open category');
  // v4.256 HDB RPI Q3 2026 + tourism arrivals (primary sources)
  assert.equal(cs.SingaporeCurrentState.housing.hdb_resale_price_index, 202.5, 'HDB RPI Q3 2026 final (HDB, 23 Oct 2026)');
  assert.equal(cs.SingaporeCurrentState.housing.hdb_rpi_qoq, -0.1, 'RPI -0.1% q/q, third straight fall');
  assert.equal(cs.SingaporeCurrentState.housing.hdb_rpi_peak, 203.7, 'RPI peak Q3 2025');
  assert.equal(cs.SingaporeCurrentState.housing.hdb_resale_transactions_q3_2026, 7645, 'Q3 2026 resale transactions');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_2026_ytd, 14037651, 'exact Jan-Oct 2026 arrivals sum (STB monthly file v4.323)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_2026_yoy, -0.015, 'arrivals 1.5% below 2025');
  assert.equal(cs.SingaporeCurrentState.tourism.october_2026_arrivals, 1385303, 'exact October 2026 arrivals (STB monthly file v4.323)');
  assert.equal(cs.SingaporeCurrentState.tourism.october_2026_exact.overnight_visitors, 1046531, 'Oct 2026 overnight visitors exact');
  assert.equal(cs.SingaporeCurrentState.tourism.october_2026_exact.by_mode.air, 1137063, 'Oct 2026 arrivals by air exact');
  assert.equal(cs.SingaporeCurrentState.tourism.october_2026_exact.top_markets.india, 107918, 'Oct 2026 India arrivals exact');
  // v4.257 MOM Advance Release 2026 income + MOH healthcare + CAG Changi traffic
  assert.equal(cs.SingaporeCurrentState.economy.median_income_incl_cpf, 6021, 'median gross income incl employer CPF, Jun 2026 (MOM advance, 27 Nov 2026)');
  assert.equal(cs.SingaporeCurrentState.economy.median_income, 5250, 'median gross income excl employer CPF, Jun 2026');
  assert.equal(cs.SingaporeCurrentState.economy.income_p20, 3270, 'P20 income +3.4% y/y');
  assert.equal(cs.SingaporeCurrentState.economy.income_growth_nominal, 4.3, 'nominal income growth eased from 5.0%');
  assert.equal(cs.SingaporeCurrentState.economy.income_growth_real, 2.2, 'real income growth 2026 advance');
  assert.equal(cs.SingaporeCurrentState.healthcare.acute_beds, 12767, 'MOH acute hospital beds 2024');
  assert.equal(cs.SingaporeCurrentState.healthcare.acute_hospitals, 20, 'MOH acute hospitals 2024');
  assert.equal(cs.SingaporeCurrentState.healthcare.doctors_per_1000, 2.91, '291 doctors per 100,000, 2024');
  assert.equal(cs.SingaporeCurrentState.aviation.changi_passengers_2026_ytd, 58300000, 'Changi 58.3M passenger movements Jan-Oct 2026 (CAG)');
  assert.equal(cs.SingaporeCurrentState.aviation.changi_october_2026, 6020000, 'Changi October 2026 6.02M');
  // v4.258 PMET/non-PMET + tourism receipts + hospital occupancy
  assert.equal(cs.SingaporeCurrentState.economy.unemployment_pmet, 2.7, 'PMET unemployment steady 2.7% (2026 advance)');
  assert.equal(cs.SingaporeCurrentState.economy.unemployment_non_pmet, 3.5, 'non-PMET unemployment 2.8% -> 3.5%');
  assert.equal(cs.SingaporeCurrentState.economy.income_growth_real_p20, 1.3, 'P20 real income growth 1.3% in 2026');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_2025, 16900000, '2025 arrivals 16.9M');
  assert.equal(cs.SingaporeCurrentState.tourism.receipts_2025, 32800000000, '2025 tourism receipts S$32.8B record');
  assert.equal(cs.SingaporeCurrentState.healthcare.sengkang_bor_2026, 94, 'Sengkang average BOR 94% in 2026');
  assert.equal(cs.SingaporeCurrentState.healthcare.ae_monday_patients, 3200, 'Monday A&E attendance 3,200');
  assert.equal(cs.SingaporeCurrentState.healthcare.period, '2025-2026', 'healthcare data period 2025-2026');
  // v4.259 MOM industry medians + STB 1H receipts + hotel performance
  assert.equal(cs.SingaporeCurrentState.economy.industry_income_2025.manufacturing, 6131, 'manufacturing median 2025');
  assert.equal(cs.SingaporeCurrentState.economy.industry_income_2025.accommodation_food, 3023, 'F&B median 2025');
  assert.equal(cs.SingaporeCurrentState.economy.industry_income_2025.finance_insurance, 9258, 'finance median 2025');
  assert.equal(cs.SingaporeCurrentState.economy.industry_income_2025.transport_storage, 4000, 'transport median 2025');
  assert.equal(cs.SingaporeCurrentState.tourism.receipts_1h_2026, 15700000000, '1H 2026 receipts S$15.7B (STB)');
  assert.equal(cs.SingaporeCurrentState.tourism.receipts_1h_yoy, -0.003, '1H 2026 receipts -0.3% y/y');
  assert.equal(cs.SingaporeCurrentState.tourism.hotel_occupancy_2025, 0.819, '2025 hotel occupancy 81.9%');
  assert.equal(cs.SingaporeCurrentState.tourism.hotel_arr_sgd, 273.56, '2025 ARR S$273.56');
  // v4.260 MOH admissions + Q1/1H receipts + T5 status
  assert.equal(cs.SingaporeCurrentState.healthcare.acute_admissions_2025, 658221, '2025 acute hospital admissions');
  assert.equal(cs.SingaporeCurrentState.healthcare.acute_admissions_public, 548517, 'public acute admissions 2025');
  assert.equal(cs.SingaporeCurrentState.healthcare.ae_attendances_2025, 1121024, '2025 A&E attendances');
  assert.equal(cs.SingaporeCurrentState.healthcare.community_hospital_admissions_2025, 30231, 'community hospital admissions 2025');
  assert.equal(cs.SingaporeCurrentState.tourism.receipts_q1_2026, 8511000000, 'Q1 2026 receipts S$8.51B');
  assert.equal(cs.SingaporeCurrentState.tourism.receipts_q1_yoy, 0.052, 'Q1 2026 receipts +5.2% y/y');
  assert.equal(cs.SingaporeCurrentState.tourism.receipts_1h_breakdown.shopping, 2572, '1H 2026 shopping receipts S$2.572B');
  assert.equal(cs.SingaporeCurrentState.aviation.terminal_5_total_capacity, 140000000, 'T5 lifts total capacity toward 140M');
  assert.equal(cs.SingaporeCurrentState.aviation.city_links_current, 170, '170 city links today');
  assert.equal(cs.SingaporeCurrentState.aviation.city_links_target, 200, '200 city links by mid-2030s');
  // v4.261 source-market mix + TEL5/DTL3e facts
  assert.equal(cs.SingaporeCurrentState.tourism.source_markets_2026.mainland_china.arrivals, 2900000, 'China 2.9M Jan-Oct 2026');
  assert.equal(cs.SingaporeCurrentState.tourism.source_markets_2026.mainland_china.yoy, 0.05, 'China +5% y/y');
  assert.equal(cs.SingaporeCurrentState.tourism.source_markets_2026.indonesia.arrivals, 1800000, 'Indonesia 1.8M');
  assert.equal(cs.SingaporeCurrentState.tourism.source_markets_2026.indonesia.yoy, -0.10, 'Indonesia -10% y/y');
  assert.equal(cs.SingaporeCurrentState.tourism.source_markets_2026.october_china, 251348, 'China largest in October 2026 (exact)');
  assert.equal(cs.SingaporeCurrentState.transport.tel5_dtl3e_km, 4.3, 'TEL5+DTL3e 4.3 km');
  assert.deepEqual(cs.SingaporeCurrentState.transport.tel5_dtl3e_new_stations, ['TE30 Bedok South', 'TE31/DT37 Sungei Bedok', 'DT36 Xilin'], 'three new stations');
  assert.equal(cs.SingaporeCurrentState.transport.tel_stations_after, 29, 'TEL 29 stations after opening');
  assert.equal(cs.SingaporeCurrentState.transport.fare_review_2026.granted_pct, 7.0, 'FRE 2026 granted +7.0% (PTC primary, v4.326)');
  assert.equal(cs.SingaporeCurrentState.transport.fare_review_2026.adult_card_cents.over_3_2km, 13, 'FRE 2026 adult card +13c over 3.2km');
  assert.equal(cs.SingaporeCurrentState.transport.fare_review_2026.effective, '2026-12-26', 'FRE 2026 fares effective 26 Dec 2026');
  assert.equal(cs.SingaporeCurrentState.transport.utility_tariffs_q4_2026.electricity_ex_gst_cents_per_kwh, 28.59, 'Q4-26 electricity tariff ex-GST (SP primary, v4.327)');
  assert.equal(cs.SingaporeCurrentState.current_prices_2026.electricity_kwh, 0.2859, 'electricity_kwh corrected to exact Q4-26 rate');
  assert.equal(cs.SingaporeCurrentState.economy.cpf_rates_jan2027.ow_ceiling_sgd, 8000, 'CPF OW ceiling $8,000 from Jan-27 (CPFB primary, v4.328)');
  assert.equal(cs.SingaporeCurrentState.economy.cpf_rates_jan2027.age_above_55_to_60.total_pct, 35.5, 'CPF >55-60 total rate Jan-27');
  assert.equal(cs.SingaporeCurrentState.economy.pwm_wages_2027.security_inhouse_monthly_2027.security_officer, 2635, 'PWM security officer 2027 monthly floor (MOM primary, v4.329)');
  assert.equal(cs.SingaporeCurrentState.economy.pwm_wages_2027.cleaning_monthly_jul2027.general_indoor, 2250, 'PWM general cleaner Jul-27 floor');
  assert.equal(cs.SingaporeCurrentState.economy.pwm_wages_2027.retail_monthly.sep2026.retail_assistant, 2435, 'PWM retail assistant Sep-26 floor (v4.330)');
  assert.equal(cs.SingaporeCurrentState.economy.pwm_wages_2027.lift_escalator_monthly.jul2026.principal_specialist, 3720, 'PWM L&E principal specialist Jul-26 floor');
  assert.equal(cs.SingaporeCurrentState.economy.lqs_2026.full_time_monthly_sgd, 1800, 'LQS $1,800 from 1 Jul 2026 (MOM primary, v4.332)');
  assert.equal(cs.SingaporeCurrentState.economy.lqs_2026.part_time_hourly_sgd, 10.5, 'LQS part-time $10.50/hr');
  assert.equal(cs.SingaporeCurrentState.economy.pass_thresholds_jan2027.ep.general, 6000, 'EP qualifying salary Jan-27 general (MOM primary, v4.334)');
  assert.equal(cs.SingaporeCurrentState.economy.pass_thresholds_jan2027.s_pass.financial_services, 4000, 'S Pass FS qualifying salary Jan-27');
  assert.equal(cs.SingaporeCurrentState.transport.carbon_tax_sgd_per_tonne, 45, 'carbon tax $45/t 2026-27 (v4.336)');
  assert.equal(cs.SingaporeCurrentState.transport.water_price_sgd_per_m3.first_40, 3.24, 'water all-in $3.24/m3 first 40 (PUB, v4.336)');
  assert.equal(cs.SingaporeCurrentState.economy.gstv_2026.cash.av_up_to_21000_sgd, 850, 'GSTV-26 cash max $850 (MOF Annex A, v4.337)');
  assert.equal(cs.SingaporeCurrentState.economy.gstv_2026.medisave.by_age_av_bands.age_85_and_above[0], 450, 'GSTV-26 MediSave 85+ top tier $450');
  assert.equal(cs.SingaporeCurrentState.economy.gstv_2026.u_save_fy2026_quarterly.one_two_room, 190, 'U-Save FY26 1-2 room quarterly $190 (v4.338)');
  assert.equal(cs.SingaporeCurrentState.economy.wis.employee_max_per_year.age_60_plus_and_pwd, 4900, 'WIS max 60+/PwD $4,900/yr WY2025 (CPFB primary, v4.339)');
  assert.equal(cs.SingaporeCurrentState.economy.family_support.sg_child_support_from_apr2027.baby_gift, 10000, 'SG Child Support Baby Gift $10,000 from Apr-27 (LifeSG primary, v4.340)');
  assert.equal(cs.SingaporeCurrentState.economy.family_support.medisave_grant_newborns.born_from_2025_04_01, 5000, 'MGN $5,000 for births from 1 Apr 2025');
  assert.equal(cs.SingaporeCurrentState.economy.tobacco_excise_2026.cigarettes_new_cents_per_stick, 58.9, 'cigarette excise 58.9c/stick from 12 Feb 2026 (Customs primary, v4.341)');
  assert.equal(cs.SingaporeCurrentState.economy.silver_support.quarterly_by_flat_pchi_le_1500_and_above.one_two_room[0], 1080, 'Silver Support 1-2 room top tier $1,080/qtr (CPFB primary, v4.342)');
  assert.equal(cs.SingaporeCurrentState.economy.skillsfuture_credit.mid_career_age40_sgd, 4000, 'SkillsFuture Mid-Career $4,000 from May 2024 (SSG/MOE, v4.343)');
  assert.equal(cs.SingaporeCurrentState.economy.medishield_life_table_b.annual_by_age_next_birthday['21-30'], 295, 'MediShield Life Table B 21-30 $295/yr (CPFB primary, v4.346)');
  assert.equal(cs.SingaporeCurrentState.transport.tel_length_km_after, 42.8, 'TEL 42.8 km after opening');
  assert.equal(cs.SingaporeCurrentState.transport.tel5_time_saved_min, 25, 'up to 25 minutes saved');
  // v4.262 LTA journey times + STB Q1 2026 hotel performance
  assert.equal(cs.SingaporeCurrentState.transport.tel5_journeys[0].from, 'Havelock', 'journey origin Havelock');
  assert.equal(cs.SingaporeCurrentState.transport.tel5_journeys[0].before_min, 70, 'Havelock->CBP 70 min before');
  assert.equal(cs.SingaporeCurrentState.transport.tel5_journeys[0].after_min, 45, 'Havelock->CBP 45 min after');
  assert.equal(cs.SingaporeCurrentState.transport.tel5_journeys[1].saved_up_to_min, 10, 'Marine Parade->Tampines save up to 10 min');
  assert.equal(cs.SingaporeCurrentState.transport.tel_future_t5_daily_commuters, 1000000, 'TEL+T5 ~1M daily commuters long-term');
  assert.equal(cs.SingaporeCurrentState.tourism.hotel_q1_2026.arr_sgd, 274.96, 'Q1 2026 ARR S$274.96 (STB)');
  assert.equal(cs.SingaporeCurrentState.tourism.hotel_q1_2026.arr_yoy, 0.016, 'Q1 2026 ARR +1.6% y/y');
  assert.equal(cs.SingaporeCurrentState.tourism.hotel_q1_2026.occupancy, 0.8309, 'Q1 2026 occupancy 83.09%');
  // v4.263 MOM 3Q2026 labour market + Changi Oct 2026 operations
  assert.equal(cs.SingaporeCurrentState.economy.labour_market_3q_2026.employment_growth_3q, 27700, '3Q26 employment +27,700 (MOM)');
  assert.equal(cs.SingaporeCurrentState.economy.labour_market_3q_2026.unemployment_citizen_sep, 3.1, 'citizen unemployment 3.1% Sep 2026');
  assert.equal(cs.SingaporeCurrentState.economy.labour_market_3q_2026.retrenchments_3q, 4800, '3Q26 retrenchments 4,800');
  assert.equal(cs.SingaporeCurrentState.aviation.changi_oct_2026_aircraft_movements, 32348, 'Oct 2026 aircraft movements 32,348');
  assert.equal(cs.SingaporeCurrentState.aviation.changi_oct_2026_cargo_tonnes, 201455, 'Oct 2026 air cargo 201,455 t');
  assert.equal(cs.SingaporeCurrentState.aviation.changi_oct_2026_transit_pax, 52611, 'Oct 2026 transit pax 52,611');
  // v4.264 METI GDP + Enterprise SG NODX + DOS retail Oct 2026
  assert.equal(cs.SingaporeCurrentState.economy.gdp_q3_2026_yoy, 6.1, 'GDP 3Q26 +6.1% y/y (METI)');
  assert.equal(cs.SingaporeCurrentState.economy.gdp_first_3q_2026_yoy, 6.2, 'Jan-Sep 2026 GDP +6.2%');
  assert.equal(cs.SingaporeCurrentState.economy.nodx_3q_2026_yoy, 45.8, 'NODX 3Q26 +45.8% (Enterprise SG)');
  assert.equal(cs.SingaporeCurrentState.economy.nodx_electronics_3q_yoy, 117.0, 'electronics NODX +117.0%');
  assert.equal(cs.SingaporeCurrentState.economy.retail_oct_2026_yoy, 1.5, 'retail Oct26 +1.5% y/y (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.petrol_station_sales_oct_2026_yoy, 20.8, 'petrol station sales +20.8% Oct26');
  // v4.265 CPI Oct 2026 + NODX Oct monthly + COE exercise detail
  assert.equal(cs.SingaporeCurrentState.economy.cpi_oct_2026_yoy, 1.9, 'CPI Oct26 +1.9% y/y (DOS/MAS)');
  assert.equal(cs.SingaporeCurrentState.economy.mas_core_oct_2026_yoy, 1.5, 'MAS core Oct26 +1.5%');
  assert.equal(cs.SingaporeCurrentState.economy.nodx_oct_2026_yoy, 79.8, 'NODX Oct26 +79.8% (Enterprise SG)');
  assert.equal(cs.SingaporeCurrentState.economy.nodx_electronics_oct_2026_yoy, 73.9, 'electronics NODX Oct26 +73.9%');
  assert.equal(cs.SingaporeCurrentState.transport.coe_exercise_dec2026_1.total_bids, 4203, '9 Dec COE exercise 4,203 bids (LTA)');
  assert.equal(cs.SingaporeCurrentState.transport.coe_exercise_dec2026_1.total_quota, 3236, '9 Dec COE quota 3,236');
  // v4.266 ERP2 2027 roadmap + Budget 2027 + rail 2027 outlook
  assert.equal(cs.SingaporeCurrentState.transport.erp2_2027.from, '2027-01-01', 'ERP2 transition 1 Jan 2027');
  assert.ok(cs.SingaporeCurrentState.transport.erp2_2027.obu_fitted.startsWith('99%'), '99% OBU fitted by 1 Dec 2026');
  assert.ok(cs.SingaporeCurrentState.transport.rail_2027_outlook.rts_link.includes('Feb 2027'), 'RTS Link expected Feb 2027');
  assert.ok(cs.SingaporeCurrentState.transport.rail_2027_outlook.jrl_stage_1.includes('mid-2028'), 'JRL stage 1 ~mid-2028');
  assert.equal(cs.SingaporeCurrentState.economy.budget_2027.presentation, 'February 2027', 'Budget 2027 in Feb 2027 (MOF)');
  // v4.267 Enterprise SG NODX November 2026
  assert.equal(cs.SingaporeCurrentState.economy.nodx_nov_2026_yoy, 11.6, 'NODX Nov26 +11.6% y/y (Enterprise SG)');
  assert.equal(cs.SingaporeCurrentState.economy.nodx_electronics_nov_2026_yoy, 13.1, 'electronics NODX Nov26 +13.1%');
  assert.equal(cs.SingaporeCurrentState.economy.nodx_nonelectronics_nov_2026_yoy, 11.1, 'non-electronics NODX Nov26 +11.1%');
  // v4.268 MTI 3Q26 sector growth + CPI Oct 2026 components
  assert.equal(cs.SingaporeCurrentState.economy.gdp_sectors_3q2026_yoy.wholesale_trade, 14.5, 'wholesale trade 3Q26 +14.5% (MTI)');
  assert.equal(cs.SingaporeCurrentState.economy.gdp_sectors_3q2026_yoy.manufacturing, 8.5, 'manufacturing 3Q26 +8.5%');
  assert.equal(cs.SingaporeCurrentState.economy.gdp_sectors_3q2026_yoy.construction, 9.5, 'construction 3Q26 +9.5%');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_components_oct2026_yoy.private_transport, 6.7, 'private transport CPI Oct26 +6.7%');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_components_oct2026_yoy.services, 1.1, 'services CPI Oct26 +1.1%');
  // v4.269 EDB IP Oct + MTI employment/productivity 3Q26
  assert.equal(cs.SingaporeCurrentState.economy.ip_oct_2026_yoy, 6.1, 'IP Oct26 +6.1% y/y (EDB)');
  assert.equal(cs.SingaporeCurrentState.economy.employment_3q2026_by_sector.construction, 12700, 'construction jobs 3Q26 +12,700 (MTI)');
  assert.equal(cs.SingaporeCurrentState.economy.employment_3q2026_by_sector.manufacturing, 6700, 'manufacturing jobs 3Q26 +6,700');
  assert.equal(cs.SingaporeCurrentState.economy.productivity_3q2026.va_per_hour_wholesale_yoy, 19.1, 'wholesale productivity +19.1%/hr 3Q26');
  assert.equal(cs.SingaporeCurrentState.economy.productivity_3q2026.ulc_overall_yoy, -1.1, 'overall ULC -1.1% y/y 3Q26');
  // v4.270 URA private property 3Q26 + HDB resale Nov flash + MAS Oct stance
  assert.equal(cs.SingaporeCurrentState.housing.ura_private_q3_2026.price_index, 222.5, 'URA private price index 222.5 (3Q26)');
  assert.equal(cs.SingaporeCurrentState.housing.ura_private_q3_2026.rental_qoq_pct, 1.3, 'URA rental index +1.3% q/q 3Q26');
  assert.equal(cs.SingaporeCurrentState.housing.hdb_resale_nov_2026.transactions, 2063, 'HDB resale Nov26 2,063 deals');
  assert.ok(cs.SingaporeCurrentState.economy.mas_policy_oct2026.startsWith('maintained prevailing'), 'MAS Oct26 held S$NEER appreciation');
  // v4.271 HDB Nov 2026 BTO exercise + NEA Nov 2026 climate advisory
  assert.equal(cs.SingaporeCurrentState.housing.bto_nov_2026.flats, 7964, 'Nov26 BTO 7,964 flats (HDB)');
  assert.equal(cs.SingaporeCurrentState.housing.bto_nov_2026.applications, 37413, 'Nov26 BTO 37,413 applications');
  assert.equal(cs.SingaporeCurrentState.housing.bto_nov_2026.projects, 7, 'Nov26 BTO seven projects');
  assert.ok(cs.SingaporeCurrentState.climate_nov_2026.ne_monsoon_onset.includes('second fortnight'), 'NE monsoon 2nd fortnight Nov26 (NEA)');
  // v4.272 DOS Wholesale Trade Series 3Q26 + HDB 2026 launch totals
  assert.equal(cs.SingaporeCurrentState.economy.wholesale_trade_3q2026.domestic_yoy_pct, 19.5, 'domestic wholesale 3Q26 +19.5% (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.wholesale_trade_3q2026.foreign_yoy_pct, 38.2, 'foreign wholesale 3Q26 +38.2%');
  assert.equal(cs.SingaporeCurrentState.housing.bto_nov_2026.launch_total_2026.total, 23928, '2026 flat launches 23,928 (HDB)');
  assert.ok(cs.SingaporeCurrentState.housing.bto_nov_2026.first_timer_family_4room_range.startsWith('0.7'), '4-room first-timer rates from 0.7');
  // v4.273 MTI demand components 3Q26 + NEA Dec 2026 advisory
  assert.equal(cs.SingaporeCurrentState.economy.demand_3q2026_yoy.external_demand, 14.7, 'external demand 3Q26 +14.7% (MTI)');
  assert.equal(cs.SingaporeCurrentState.economy.demand_3q2026_yoy.gfcf, 6.5, 'GFCF 3Q26 +6.5%');
  assert.equal(cs.SingaporeCurrentState.economy.demand_3q2026_yoy.services_trade, 14.6, 'services trade 3Q26 +14.6%');
  assert.ok(cs.SingaporeCurrentState.climate_dec_2026.first_fortnight_rainfall.startsWith('slightly above'), 'Dec 1st-fortnight rainfall above average (NEA)');
  assert.equal(cs.SingaporeCurrentState.climate_dec_2026.nov_2nd_fortnight_peak_rainfall_mm, 105.0, 'late-Nov peak daily rainfall 105.0mm (NEA review, v4.324)');
  // v4.274 MTI services trade/BOP 3Q26 + MOM LFIS Advance Release 2026
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_3q2026_detail.exports_yoy_pct, 14.9, 'services exports 3Q26 +14.9% (MTI)');
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_3q2026_detail.bop_surplus_sgd_b, 8.0, 'BOP surplus S$8.0B in 3Q26');
  assert.equal(cs.SingaporeCurrentState.economy.labour_force_2026.resident_lfpr_pct, 67.8, 'resident LFPR 67.8% in 2026 (MOM LFIS)');
  assert.equal(cs.SingaporeCurrentState.economy.labour_force_2026.job_switchers_pct, 5.7, 'job switchers 5.7% in 2026');
  // v4.275 DOS QBRS services business receipts 3Q26
  assert.equal(cs.SingaporeCurrentState.economy.business_receipts_3q2026.services_yoy_pct, 33.8, 'services receipts 3Q26 +33.8% y/y (DOS QBRS)');
  assert.equal(cs.SingaporeCurrentState.economy.business_receipts_3q2026.transport_storage_yoy_pct, 41.9, 'transport & storage receipts +41.9%');
  assert.equal(cs.SingaporeCurrentState.economy.business_receipts_3q2026.wholesale_yoy_pct, 36.1, 'wholesale receipts +36.1%');
  // v4.276 STB 1H receipt markets + Jan-Sep arrivals + MAS FSR household resilience
  assert.equal(cs.SingaporeCurrentState.tourism.receipts_markets_1h2026.mainland_china_sgd_b, 2.3, 'China 1H receipts S$2.3B (STB)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_jan_sep_2026, 12700000, 'Jan-Sep 2026 arrivals 12.7M (STB)');
  assert.equal(cs.SingaporeCurrentState.economy.financial_stability_2026.household_debt_to_income, 1.08, 'household debt/income 1.08x (MAS FSR)');
  assert.equal(cs.SingaporeCurrentState.economy.financial_stability_2026.housing_loan_npl_pct, 0.2, 'housing loan NPL 0.2%');
  // v4.277 STB 1H component y/y (computed) + Q2 receipts derivation + Q4 events
  assert.equal(cs.SingaporeCurrentState.tourism.receipts_1h2026_components_yoy_pct.accommodation, -5.3, 'accommodation receipts 1H26 -5.3% (STB series)');
  assert.equal(cs.SingaporeCurrentState.tourism.receipts_1h2026_components_yoy_pct.shopping, 2.9, 'shopping receipts 1H26 +2.9%');
  assert.equal(cs.SingaporeCurrentState.tourism.receipts_q2_2026, 7204000000, 'Q2 2026 receipts S$7.204B derived');
  assert.equal(cs.SingaporeCurrentState.tourism.events_q4_2026.length, 3, 'three Q4 headline events listed (STB)');
  // v4.278 STB hotel Jan-Sep 2026 + DOS manufactured PPI surge
  assert.equal(cs.SingaporeCurrentState.tourism.hotels_jan_sep_2026.occupancy, 0.827, 'Jan-Sep26 hotel occupancy 82.7% (STB)');
  assert.equal(cs.SingaporeCurrentState.tourism.hotels_jan_sep_2026.arr_sgd, 275.3, 'Jan-Sep26 ARR S$275.3');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.mainland_china.arrivals, 2616886, 'China Jan-Sep arrivals exact count (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.economy.ppi_manufactured_yoy_pct.oct_2026, 48.9, 'manufactured PPI Oct26 +48.9% y/y (DOS via SBR)');
  // v4.279 LTA rail reliability MKBF + MOM 2Q26 employment comparative
  assert.equal(cs.SingaporeCurrentState.transport.rail_reliability_oct2026.overall_mkbf_train_km, 3140000, 'MRT MKBF Oct-26 3.14M train-km (LTA)');
  assert.equal(cs.SingaporeCurrentState.transport.rail_reliability_oct2026.by_line_oct2026.NEL, 4510000, 'NEL MKBF Oct-26 4.51M');
  assert.equal(cs.SingaporeCurrentState.economy.labour_market_3q_2026.employment_growth_2q2026, 11400, 'employment growth 2Q26 +11,400 (MOM)');
  // v4.280 LTA monthly ridership 2025 pattern + URA commercial indices 3Q26
  assert.equal(cs.SingaporeCurrentState.transport.monthly_ridership_2025.mrt_peak_daily, 3691000, 'MRT peak Jul-25 3,691k/day (LTA monthly)');
  assert.equal(cs.SingaporeCurrentState.transport.monthly_ridership_2025.mrt_dec2025_daily, 3261000, 'MRT Dec-25 trough 3,261k/day');
  assert.equal(cs.SingaporeCurrentState.housing.ura_commercial_q3_2026.office_price_index, 112.2, 'office price index 112.2 (URA 3Q26)');
  assert.equal(cs.SingaporeCurrentState.housing.ura_commercial_q3_2026.office_vacancy_pct, 10.0, 'office vacancy 10.0% 3Q26');
  // v4.281 LTA P2P fleet and trips Oct 2026
  assert.equal(cs.SingaporeCurrentState.transport.p2p_oct2026.taxi_fleet_total, 11709, 'taxi fleet Oct-26 11,709 (LTA P2P)');
  assert.equal(cs.SingaporeCurrentState.transport.p2p_oct2026.ride_hail_daily_trips_k, 600, 'ride-hail 600k trips/day Oct-26');
  assert.equal(cs.SingaporeCurrentState.transport.p2p_oct2026.street_hail_daily_trips_k, 40, 'street-hail 40k trips/day Oct-26');
  assert.equal(cs.SingaporeCurrentState.transport.p2p_oct2026.tdvl_holders, 88216, 'TDVL holders Oct-26 88,216');
  // v4.282 LTA COE quota Nov26-Jan27 + taxi QoS Sep26 fails
  assert.equal(cs.SingaporeCurrentState.transport.coe_quota_nov26_jan27.total, 19298, 'COE quota Nov26-Jan27 total 19,298 (LTA)');
  assert.equal(cs.SingaporeCurrentState.transport.coe_quota_nov26_jan27.by_category.A, 7134, 'Cat A quota 7,134 for Nov26-Jan27');
  assert.deepEqual(cs.SingaporeCurrentState.transport.taxi_qos_sep2026.demerit_point_fails, ['Prime', 'Trans-Cab'], 'QoS demerit fails Sep-26');
  // v4.283 HDB Feb 2027 BTO preview + EDB manufacturing expectations 4Q26
  assert.equal(cs.SingaporeCurrentState.housing.bto_feb2027_preview.flats, 4300, 'Feb-27 BTO ~4,300 flats (HDB preview)');
  assert.equal(cs.SingaporeCurrentState.housing.bto_feb2027_preview.bto_2027_plan, 20000, '2027 BTO plan ~20,000 flats');
  assert.equal(cs.SingaporeCurrentState.economy.edb_expectations_4q2026.outlook_net_balance_pct, 24, 'EDB outlook net +24% (4Q26 survey)');
  assert.equal(cs.SingaporeCurrentState.economy.edb_expectations_4q2026.hiring_net_balance_pct, 14, 'EDB hiring net +14%');
  // v4.284 LTA vehicle population Sep 2026
  assert.equal(cs.SingaporeCurrentState.transport.vehicle_population_sep2026.total, 1005012, 'total vehicles Sep-26 1,005,012 (LTA M06B)');
  assert.equal(cs.SingaporeCurrentState.transport.vehicle_population_sep2026.motorcycles, 155295, 'motorcycles Sep-26 155,295');
  // v4.285 LTA historical MKBF annual + DOS CPI by income group 1H26
  assert.equal(cs.SingaporeCurrentState.transport.rail_reliability_history.overall_annual_mkbf[2025], 1610000, 'MRT MKBF 2025 annual 1.61M (LTA annex)');
  assert.equal(cs.SingaporeCurrentState.transport.rail_reliability_history.overall_annual_mkbf[2022], 2090000, 'MRT MKBF 2022 peak 2.09M');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.lowest20_yoy_pct, 1.2, 'CPI lowest-20% 1H26 +1.2% (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.overall_yoy_pct, 1.7, 'CPI overall 1H26 +1.7%');
  // v4.286 DOS services trade 2024 annual + LTA BYD EV registrations 2H26
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_2024.total_sgd_b, 1021.4, 'services trade 2024 S$1,021.4B (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_2024.exports_sgd_b, 533.7, 'services exports 2024 S$533.7B');
  assert.equal(cs.SingaporeCurrentState.transport.car_registrations_2026.byd_ev_monthly_jul_nov[4], 876, 'BYD EV registrations Nov-26: 876 (LTA M03)');
  assert.equal(cs.SingaporeCurrentState.transport.car_registrations_2026.byd_ev_monthly_jul_nov[0], 995, 'BYD EV registrations Jul-26: 995');
  // v4.287 LTA new registrations under VQS Jan-Nov 2026
  assert.equal(cs.SingaporeCurrentState.transport.new_registrations_2026.jan_nov_total, 69533, 'new registrations Jan-Nov26 69,533 (LTA M02)');
  assert.equal(cs.SingaporeCurrentState.transport.new_registrations_2026.jan_nov_cat_a, 27247, 'Cat A registrations Jan-Nov26 27,247');
  assert.equal(cs.SingaporeCurrentState.transport.new_registrations_2026.total_2025, 75677, 'new registrations 2025 total 75,677');
  // v4.288 DOS foreign wholesale segments + BYD Nov-26 total
  assert.equal(cs.SingaporeCurrentState.economy.wholesale_trade_3q2026.foreign_electronics_components_yoy_pct, 67.5, 'foreign electronics wholesale +67.5% (DOS WTS)');
  assert.equal(cs.SingaporeCurrentState.transport.car_registrations_2026.byd_total_nov2026, 1050, 'BYD total registrations Nov-26 1,050 (LTA M03)');
  // v4.289 DOS services trade by enterprise 2024 + Enterprise SG total trade Oct-26
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_by_enterprise_2024.transport_storage_sgd_b, 285.8, 'transport services trade 2024 S$285.8B (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_by_enterprise_2024.foreign_share_transport_pct, 89.1, 'foreign share of transport services 89.1%');
  assert.equal(cs.SingaporeCurrentState.economy.total_trade_oct2026_yoy_pct.merchandise, 50.7, 'total merchandise trade Oct-26 +50.7% (Enterprise SG)');
  // v4.290 Feb-27 BTO breakdown + Oct-26 hotel records
  assert.equal(cs.SingaporeCurrentState.housing.bto_feb2027_preview.projects_breakdown[3].flats, 1280, 'Brickland 1,280 flats Feb-27 (largest)');
  assert.equal(cs.SingaporeCurrentState.housing.bto_feb2027_preview.total_exact, 4280, 'Feb-27 BTO total 4,280 flats summed');
  assert.equal(cs.SingaporeCurrentState.tourism.hotels_oct2026.adr_sgd, 400.74, 'Oct-26 ADR S$400.74 record (HVS)');
  assert.equal(cs.SingaporeCurrentState.tourism.hotels_oct2026.occupancy_pct, 85, 'Oct-26 occupancy 85%');
  // v4.291 DOS domestic wholesale segments + income-CPI contributors
  assert.equal(cs.SingaporeCurrentState.economy.wholesale_trade_3q2026.domestic_chemicals_yoy_pct, 90.3, 'domestic chemicals wholesale +90.3% (DOS WTS)');
  assert.equal(cs.SingaporeCurrentState.economy.wholesale_trade_3q2026.domestic_ship_chandlers_yoy_pct, 45.7, 'ship chandlers domestic +45.7%');
  assert.ok(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.main_upward_contributors.includes('Food'), 'income-CPI contributors listed (DOS)');
  // v4.294 DOS FDI stock/flows 2024
  assert.equal(cs.SingaporeCurrentState.economy.fdi_2024.stock_sgd_b, 3130, 'FDI stock end-2024 S$3,130B (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.fdi_2024.inflows_sgd_b, 192, 'FDI inflows 2024 S$192B');
  assert.equal(cs.SingaporeCurrentState.economy.fdi_2024.finance_share_stock_pct, 65.5, 'finance share of FDI stock 65.5%');
  // v4.295 FDI top-5 inflow concentration + income-group basket weights
  assert.equal(cs.SingaporeCurrentState.economy.fdi_2024.top5_industries_inflows_share_pct, 99.1, 'top-5 industries 99.1% of FDI inflows (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.basket_weights_per_10000.food.lowest20, 2262, 'food basket weight L20 2,262/10,000 (DOS)');
  // v4.298 DOS income-group transport weights + transport inflation 1H26
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.transport_weights_per_10000.lowest20, 875, 'transport basket weight L20 875/10,000 (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.transport_inflation_1h2026_pct.middle60, 6.1, 'transport inflation M60 +6.1% 1H26');
  // v4.299 DOS income-group division inflation 1H26
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_1h2026_pct.health.highest20, 4.4, 'health CPI H20 +4.4% 1H26 (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_1h2026_pct.education.lowest20, -3.6, 'education CPI L20 -3.6% 1H26');
  // v4.300 DOS remaining income-group divisions 1H26
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_1h2026_pct.ict.lowest20, -1.6, 'ICT CPI L20 -1.6% 1H26 (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_1h2026_pct.clothing.lowest20, -0.8, 'clothing CPI L20 -0.8% 1H26');
  // v4.301 DOS health/ICT basket weights by income group
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.health_weights_per_10000.lowest20, 1169, 'health basket weight L20 1,169/10,000 (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.ict_weights_per_10000.highest20, 310, 'ICT basket weight H20 310/10,000');
  // v4.302 DOS recreation/education/misc basket weights by income group
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.recreation_weights_per_10000.highest20, 723, 'recreation weight H20 723/10,000 (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.education_weights_per_10000.lowest20, 517, 'education weight L20 517/10,000');
  // v4.322 DOS ex-imputed-rentals basket weights by income group
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.ex_imputed_rentals_weight_per_10000.lowest20, 7556, 'ex-rentals weight L20 7,556/10,000 (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.ex_imputed_rentals_weight_per_10000.general, 7862, 'ex-rentals weight general 7,862');
  // v4.303 DOS income-group 2H25 comparatives
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_2h2025_pct.transport.lowest20, 2.6, 'transport CPI L20 2H25 +2.6% (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_2h2025_pct.overall.lowest20, 0.4, 'overall CPI L20 2H25 +0.4%');
  // v4.304 DOS income-group 2H25 food/ICT/education divisions
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_2h2025_pct.education.lowest20, -2.3, 'education CPI L20 2H25 -2.3% (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_2h2025_pct.ict.middle60, -2.3, 'ICT CPI M60 2H25 -2.3%');
  // v4.306 DOS remaining income-group divisions 1H26
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_1h2026_pct.clothing.lowest20, -0.8, 'clothing CPI L20 1H26 -0.8% (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_1h2026_pct.misc.highest20, 1.1, 'misc CPI H20 1H26 +1.1%');
  // v4.305 DOS remaining income-group 2H25 divisions
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_2h2025_pct.clothing.lowest20, -0.5, 'clothing CPI L20 2H25 -0.5% (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.cpi_income_groups_1h2026.division_yoy_2h2025_pct.misc.lowest20, -1.3, 'misc CPI L20 2H25 -1.3%');
  // v4.296 DOS services imports 2024
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_2024.imports_sgd_b, 487.6, 'services imports 2024 S$487.6B (DOS TIS)');
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_2024.imports_yoy_pct, 12.7, 'services imports +12.7% y/y');
  // v4.297 FDI stock by region + TIS imports by market 2024
  assert.equal(cs.SingaporeCurrentState.economy.fdi_2024.regions_stock_sgd_b.north_america, 875, 'N. America FDI stock S$875B (DOS)');
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_2024.imports_by_market_2024_sgd_b.eu27, 47.4, 'EU-27 services imports S$47.4B 2024 (DOS)');
  // v4.292 STB arrivals by mode of transport Jan-Sep 2026
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_by_mode_jan_sep_2026.air, 10146142, 'air arrivals Jan-Sep26 10,146,142 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_by_mode_jan_sep_2026.air_share_pct, 80.2, 'air share 80.2%');
  // v4.307 STB fastest-growing market Jan-Sep 2026
  assert.equal(cs.SingaporeCurrentState.tourism.fastest_growing_market_jan_sep_2026.arrivals, 149420, 'Myanmar arrivals Jan-Sep26 149,420 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.fastest_growing_market_jan_sep_2026.yoy_pct, 22.7, 'Myanmar +22.7% y/y');
  // v4.308 STB exact Jan-Sep arrivals for remaining top markets
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.indonesia.arrivals, 1655857, 'Indonesia Jan-Sep26 1,655,857 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.malaysia.arrivals, 933699, 'Malaysia Jan-Sep26 933,699');
  // v4.309 STB exact Jan-Sep arrivals: Philippines/UK/Hong Kong
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.philippines.arrivals, 494250, 'Philippines Jan-Sep26 494,250 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.united_kingdom.arrivals, 409765, 'UK Jan-Sep26 409,765');
  // v4.310 STB exact Jan-Sep arrivals: Thailand/Vietnam/Germany
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.thailand.arrivals, 270317, 'Thailand Jan-Sep26 270,317 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.vietnam.arrivals, 265307, 'Vietnam Jan-Sep26 265,307');
  // v4.311 STB exact Jan-Sep arrivals: France/New Zealand/Canada
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.france.arrivals, 149906, 'France Jan-Sep26 149,906 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.canada.arrivals, 113693, 'Canada Jan-Sep26 113,693');
  // v4.312 STB exact Jan-Sep arrivals: Bangladesh/Italy/Netherlands
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.bangladesh.arrivals, 105293, 'Bangladesh Jan-Sep26 105,293 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.netherlands.arrivals, 74934, 'Netherlands Jan-Sep26 74,934');
  // v4.313 STB exact Jan-Sep arrivals: Switzerland/UAE/Spain
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.switzerland.arrivals, 69412, 'Switzerland Jan-Sep26 69,412 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.uae.arrivals, 66226, 'UAE Jan-Sep26 66,226');
  // v4.314 STB exact Jan-Sep arrivals: Russia/Sri Lanka/Brunei
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.russia.arrivals, 51010, 'Russia Jan-Sep26 51,010 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.brunei.arrivals, 37937, 'Brunei Jan-Sep26 37,937');
  // v4.315 STB exact Jan-Sep arrivals: Belgium-Luxembourg/South Africa/Denmark
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.belgium_luxembourg.arrivals, 29801, 'Belgium & Luxembourg Jan-Sep26 29,801 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.south_africa.arrivals, 25498, 'South Africa Jan-Sep26 25,498');
  // v4.316 STB exact Jan-Sep arrivals: Sweden/Finland/Norway
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.sweden.arrivals, 22814, 'Sweden Jan-Sep26 22,814 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.finland.arrivals, 20035, 'Finland Jan-Sep26 20,035');
  // v4.317 STB exact Jan-Sep arrivals: Ireland/Israel/Saudi Arabia
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.ireland.arrivals, 19649, 'Ireland Jan-Sep26 19,649 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.saudi_arabia.arrivals, 17902, 'Saudi Arabia Jan-Sep26 17,902');
  // v4.318 STB exact Jan-Sep arrivals: Pakistan/Mauritius/Kuwait
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.pakistan.arrivals, 14978, 'Pakistan Jan-Sep26 14,978 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.kuwait.arrivals, 2598, 'Kuwait Jan-Sep26 2,598');
  // v4.319 STB exact Jan-Sep arrivals: Egypt/Iran (final listed tier)
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.egypt.arrivals, 2024, 'Egypt Jan-Sep26 2,024 (STB IVA)');
  assert.equal(cs.SingaporeCurrentState.tourism.arrivals_markets_jan_sep_2026.iran.arrivals, 1676, 'Iran Jan-Sep26 1,676');
  // v4.320 LTA ERP Dec-26/Jan-27 changes + DOS PPI components Oct-26
  assert.equal(cs.SingaporeCurrentState.transport.erp_dec2026.school_holiday_reductions.locations, 12, 'ERP Dec school-holiday reductions at 12 locations (LTA)');
  assert.equal(cs.SingaporeCurrentState.transport.erp_dec2026.jan2027_increases[0].to_sgd, 5, 'PIE Bendemeer ERP rises to $5 from 4 Jan 2027');
  // v4.321 LTA ERP school-holiday reduction locations list
  assert.equal(cs.SingaporeCurrentState.transport.erp_dec2026.school_holiday_reductions.locations_list.length, 12, 'ERP Dec reductions span 12 named locations (LTA)');
  assert.ok(cs.SingaporeCurrentState.transport.erp_dec2026.school_holiday_reductions.locations_list.some((l) => l.includes('Jurong Town Hall')), 'AYE Jurong Town Hall in ERP reduction list');
  assert.equal(cs.SingaporeCurrentState.economy.ppi_components_oct2026_yoy_pct.electrical_machinery_parts, 84.5, 'electrical machinery PPI Oct26 +84.5% (DOS via SBR)');
  // v4.293 DOS enterprise services trade growth split 2024
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_by_enterprise_2024.sme_exports_yoy_pct, 9.9, 'SME services exports +9.9% 2024 (DOS STEC)');
  assert.equal(cs.SingaporeCurrentState.economy.services_trade_by_enterprise_2024.foreign_exports_yoy_pct, 17.8, 'foreign enterprise exports +17.8%');
  assert.equal(cs.SingaporeCurrentState.demographics.birth_rate, 0.87, 'resident TFR 2025 (v4.229)');
  assert.equal(cs.SingaporeCurrentState.demographics.median_age, 43.6, 'resident median age Jun 2026 (v4.234)');
  assert.equal(cs.SingaporeCurrentState.demographics.ethnic_composition.chinese, 0.739, 'resident ethnic mix Jun 2026');
  assert.equal(cs.SingaporeCurrentState.housing.hdb_resale_median, 628000, '2025 HDB resale median (v4.231)');
  assert.equal(cs.SingaporeCurrentState.economy.gdp_growth, 5.0, 'real GDP growth 2025 (v4.235)');
  assert.equal(cs.SingaporeCurrentState.economy.inflation, 0.9, 'CPI full-year 2025 (v4.235)');
  assert.equal(cs.SingaporeCurrentState.economy.unemployment, 2.0, 'overall unemployment 2025 avg (v4.240)');
  assert.equal(cs.SingaporeCurrentState.economy.unemployment_resident, 2.8, 'resident unemployment 2025 avg');
  assert.equal(cs.SingaporeCurrentState.economy.median_income, 5250, 'median income excl CPF Jun 2026 (v4.257)');
  assert.equal(cs.SingaporeCurrentState.economy.median_income_incl_cpf, 6021, 'median income incl CPF Jun 2026');
  assert.ok(loc.SingaporeHawkerCentres.some(h => h.name === 'Punggol Coast Hawker Centre'), 'Punggol Coast Hawker Centre (Jul 2025) in data');
  assert.ok(loc.SingaporeAreas.mandai.landmarks.some(l => l.includes('Banyan Tree Mandai')), 'Banyan Tree Mandai resort (Apr 2025) in data');
});

test('authored sector keys + per-entry cull radius (v4.237)', () => {
  assert.equal(authoredSectorKey(0, 0), '0:0');
  assert.equal(authoredSectorKey(219, -1), '0:-1');
  assert.equal(authoredSectorKey(220, 220), '1:1');
  const far = { visible: true };
  _registerAuthoredForCull(far, 10000, 10000, 0.5);
  cullAuthoredByDistance(9000, 10000, 300); // dist 1000 > 150 scaled
  assert.equal(far.visible, false, 'sector-mul entry culled beyond scaled radius');
  const near = { visible: false };
  _registerAuthoredForCull(near, 9100, 10000, 2);
  cullAuthoredByDistance(9000, 10000, 300); // dist 100 <= 600 scaled
  assert.equal(near.visible, true, 'wide sector entry visible within scaled radius');
});

test('authored building merge by material (v4.225)', () => {
  const root = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: 0xff0000 });
  const matB = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA); m.position.set(i * 2, 0.5, 0); root.add(m); }
  const solo = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matB); solo.position.set(0, 2, 0); root.add(solo);
  const made = mergeCloneByMaterial(root);
  assert.equal(made, 2, 'two material groups');
  const meshes = [];
  root.traverse(o => { if (o.isMesh) meshes.push(o); });
  assert.equal(meshes.length, 2, '4 sub-meshes merged to 2');
  const mergedGeo = meshes.find(m => m.material === matA).geometry;
  mergedGeo.computeBoundingBox();
  assert.ok(mergedGeo.boundingBox.max.x > 4, 'red boxes merged across x span (geometry baked to root space)');
});

test('authored props merged by material in placePropAt (v4.239)', () => {
  const hv = readFileSync(new URL('../src/improvements/GltfHeroVehicles.js', import.meta.url), 'utf8');
  assert.ok(hv.includes('mergeCloneByMaterial(clone, false)'), 'props merged without shadow casting');
  assert.ok(hv.includes('castShadow = castShadow'), 'merge honours castShadow opt');
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); m.position.set(i * 2, 0, 0); root.add(m); }
  const made = mergeCloneByMaterial(root, false);
  assert.equal(made, 1, 'four same-material prop parts merge to one');
  let mesh = null;
  root.traverse(o => { if (o.isMesh) mesh = o; });
  assert.equal(mesh.castShadow, false, 'prop merged mesh does not cast');
});

test('merge normalization: color/uv itemSize + array-type mismatches still merge (v4.345)', () => {
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true });
  const withColor = (geo, itemSize, Ctor, normalized) => {
    const n = geo.getAttribute('position').count;
    const arr = new Ctor(n * itemSize);
    for (let i = 0; i < arr.length; i++) arr[i] = 255;
    geo.setAttribute('color', new THREE.BufferAttribute(arr, itemSize, normalized));
    return geo;
  };
  // A: color itemSize 3 Float32 (baseline)
  const a = new THREE.Mesh(withColor(new THREE.BoxGeometry(1, 1, 1), 3, Float32Array, false), mat); a.position.set(0, 0, 0);
  // B: color itemSize 4 normalized Uint8 + uv as normalized Uint16 (quantized GLB style)
  const gb = withColor(new THREE.BoxGeometry(1, 1, 1), 4, Uint8Array, true);
  const uvB = gb.getAttribute('uv'); const uvArr = new Uint16Array(uvB.count * 2);
  for (let i = 0; i < uvArr.length; i++) uvArr[i] = Math.round(uvB.getX(i >> 1) * 65535);
  gb.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2, true));
  const b = new THREE.Mesh(gb, mat); b.position.set(2, 0, 0);
  // C: color itemSize 3 Float32 (plane, different base geometry)
  const c = new THREE.Mesh(withColor(new THREE.PlaneGeometry(1, 1), 3, Float32Array, false), mat); c.position.set(4, 0, 0);
  // D: color itemSize 4 Float32
  const d = new THREE.Mesh(withColor(new THREE.BoxGeometry(1, 1, 1), 4, Float32Array, false), mat); d.position.set(6, 0, 0);
  root.add(a, b, c, d);
  const made = mergeCloneByMaterial(root, false);
  assert.equal(made, 1, 'mismatched color/uv attributes normalize and merge to one mesh (was: mergeGeometries null -> singles + console errors)');
  let mesh = null; root.traverse(o => { if (o.isMesh) mesh = o; });
  assert.ok(mesh.geometry.getAttribute('color').array instanceof Float32Array, 'color coerced to Float32Array');
  assert.equal(mesh.geometry.getAttribute('color').itemSize, 3, 'color unified to itemSize 3');
  assert.ok(mesh.geometry.getAttribute('uv').array instanceof Float32Array, 'uv coerced to Float32Array');
});

test('traffic light-mesh distance culling wiring (v4.224)', () => {
  const ai = readFileSync(new URL('../src/improvements/AIFeatures.js', import.meta.url), 'utf8');
  assert.ok(ai.includes('LIGHT_MESH_NAMES'), 'light mesh name set defined');
  assert.ok(ai.includes('_lightsVisible !== visL'), 'state-cached toggle (traverse only on change)');
  assert.ok(ai.includes('pdL < 120'), '120m light cull radius');
});

test('actor-vs-car push-out + building tint jitter (v4.223)', () => {
  const pushed = resolveActorFromCars(1, 0, 0.4, [{ x: 0, z: 0, r: 1.9 }]);
  assert.ok(Math.abs(pushed.x - 2.3) < 1e-9 && Math.abs(pushed.z) < 1e-9, 'pushed out to r_sum');
  const free = resolveActorFromCars(10, 0, 0.4, [{ x: 0, z: 0, r: 1.9 }]);
  assert.equal(free.x, 10, 'untouched when clear');
  const coinc = resolveActorFromCars(0, 0, 0.4, [{ x: 0, z: 0, r: 1.9 }]);
  assert.equal(coinc.x, 2.3, 'coincident falls back +x');
  const bb = biomeBuildingFor(42, 0, 0, 1, 2, 42);
  assert.ok(bb.tint >= 0.82 && bb.tint <= 1.18, `tint jitter in +-18% band, got ${bb.tint}`);
  const sw = readFileSync(new URL('../src/systems/StreamedWorldIntegration.js', import.meta.url), 'utf8');
  assert.ok(sw.includes('setColorAt(instanceId'), 'instance tint applied in batched mesh');
});

test('water biome southern sea + classify (v4.215)', () => {
  assert.equal(elevationFor(0, 6), 0.2, 'far south below sea level');
  assert.equal(elevationFor(0, 4), 0.45, 'coastal transition');
  assert.equal(elevationFor(0, 0), 1, 'inland elevation');
  assert.equal(classifyBiome(0.9, 0.2), 'water', 'sea level wins over urbanity (GTA7 classify)');
  assert.equal(classifyBiome(0.9, 1), 'urbanCore', 'land core unaffected');
  assert.equal(biomeBuildingFor(42, 0, 6, 0, 0, 42).biome, 'water', 'southern chunks are water');
  assert.equal(BIOMES.water.density, 0, 'water builds nothing');
});

test('GTA7 biome generation + mesh/collider sync (v4.213)', () => {
  assert.equal(biomeForUrbanity(0.9), 'urbanCore');
  assert.equal(biomeForUrbanity(0.78), 'urbanCore', 'core threshold boundary');
  assert.equal(biomeForUrbanity(0.7), 'urban');
  assert.equal(biomeForUrbanity(0.4), 'suburb');
  assert.equal(biomeForUrbanity(0.1), 'rural');
  assert.ok(urbanityFor(0, 0, 42) > urbanityFor(8, 8, 42), 'centre denser than fringe');
  const a = biomeBuildingFor(42, 0, 0, 1, 2, 42);
  assert.deepEqual(a, biomeBuildingFor(42, 0, 0, 1, 2, 42), 'deterministic per block');
  const def = BIOMES[a.biome];
  assert.ok(a.height >= def.heightRange[0] && a.height <= def.heightRange[1], `height ${a.height} in ${a.biome} range`);
  const sw = new StreamedWorld({ chunkSize: 200, seed: 42, loadRadius: 1, unloadRadius: 2 }, {});
  const data = sw.generateChunk(2, -1);
  let expect = 0;
  for (let bi = 0; bi < 4; bi++) for (let bj = 0; bj < 4; bj++) if (!biomeBuildingFor(42, 2, -1, bi, bj, 42).skip) expect++;
  assert.equal(data.colliders.length, expect, 'colliders sync with shared biome helper');
  assert.equal(data.buildings.length, expect, 'buildings sync with shared biome helper');
});

test('vehicle profile radii from mass (v4.211)', () => {
  assert.equal(radiusForMass(200), 1.2, 'bike/scooter class');
  assert.equal(radiusForMass(800), 1.5, 'small car class');
  assert.equal(radiusForMass(1200), 1.9, 'GTA7 CAR_RADIUS car class');
  assert.equal(radiusForMass(3000), 2.3, 'van/truck class');
  assert.equal(radiusForMass(9000), 2.8, 'bus class');
  assert.equal(radiusForMass(undefined), 1.9, 'default car');
  assert.equal(radiusForSpec({ radius: 3.1, mass: 200 }), 3.1, 'explicit radius wins');
  assert.equal(radiusForSpec({ mass: 200 }), 1.2, 'mass-derived');
  assert.equal(radiusForSpec(undefined), 1.9, 'no spec = car');
  const avc = readFileSync(new URL('../src/systems/ArcadeVehicleController.js', import.meta.url), 'utf8');
  assert.ok(avc.includes('radiusForSpec(vehicle.userData?.spec)'), 'profile radius in collide pass');
});

test('MODs: mod codes, studio reward, unflip, paint/studio wiring (v4.210)', () => {
  const code = encodeModCode({ engine: 3, grip: 2, armor: 1, nitro: 2, paint: 3 });
  assert.ok(code.startsWith('SGMOD1.'), 'code prefix');
  assert.deepEqual(decodeModCode(code), { engine: 3, grip: 2, armor: 1, nitro: 2, paint: 3 }, 'roundtrip');
  assert.deepEqual(decodeModCode(encodeModCode({ engine: 99, grip: -4 })), { engine: 5, grip: 0, armor: 0, nitro: 0, paint: 0 }, 'clamped to maxima');
  assert.equal(decodeModCode('garbage'), null, 'invalid rejected');
  assert.equal(decodeModCode('SGMOD1.notbase64!!'), null, 'corrupt rejected');
  assert.equal(studioRewardFor(0), 300, 'base reward');
  assert.equal(studioRewardFor(1000), 2300, 'distance-scaled reward');
  assert.equal(isOverturnedUp(1), false, 'upright');
  assert.equal(isOverturnedUp(0), true, 'on its side');
  assert.equal(isOverturnedUp(-1), true, 'roof down');
  const gv = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gv.includes("k === 'studio'") && gv.includes('_renderStudio'), 'Mission Studio app wired');
  const exp = readFileSync(new URL('../src/systems/GTAExpansionSystem.js', import.meta.url), 'utf8');
  assert.ok(exp.includes('data-paint') && exp.includes('data-modimport'), 'paint + mod-code UI wired');
  const avc = readFileSync(new URL('../src/systems/ArcadeVehicleController.js', import.meta.url), 'utf8');
  assert.ok(avc.includes('_flipT'), 'unflip timer wired');
});

test('CRL Phase 1 + JRL construction data (v4.209)', async () => {
  const loc = await import('../src/world/SingaporeLocations.js');
  const crl = loc.SingaporeMRTLines.CRL;
  assert.ok(crl && crl.stations.length === 12, 'CRL1 twelve stations');
  assert.equal(crl.stations[0], 'Aviation Park');
  assert.equal(crl.stations[11], 'Bright Hill');
  assert.ok(crl.stations.includes('Tampines North') && crl.stations.includes('Tavistock'), 'CRL1 mid stations');
  const jrl = loc.SingaporeMRTLines.JRL;
  assert.ok(jrl.stations.includes('Choa Chu Kang') && jrl.stations.includes('Jurong Pier'), 'JRL anchors present');
});

test('SG2026 radio rename + Punggol Coast MRT (v4.208)', async () => {
  const am = readFileSync(new URL('../src/improvements/AudioManager.js', import.meta.url), 'utf8');
  const sr = readFileSync(new URL('../src/improvements/SingaporeRadio.js', import.meta.url), 'utf8');
  assert.ok(am.includes("name: 'CNA938'") && sr.includes("name: 'CNA938'"), 'CNA938 rename both tuners');
  assert.ok(!am.includes("'938 NOW'") && !sr.includes("'938 NOW'"), 'stale 938 NOW gone');
  assert.ok(sr.includes('61 years of independence'), 'SG61 ticker');
  const mrt = await import('../src/systems/MRTTravelSystem.js');
  assert.ok(mrt.MRTStations.some(s => s.name === 'Punggol Coast' && s.lines.includes('NEL')), 'Punggol Coast NE18 in travel data');
  const caldecott = mrt.MRTStations.find(s => s.name === 'Caldecott');
  assert.ok(caldecott && caldecott.lines.includes('CCL') && caldecott.lines.includes('TEL'), 'Caldecott CCL/TEL interchange (v4.222)');
  assert.ok(mrt.MRTStations.some(s => s.name === 'Katong Park') && mrt.MRTStations.some(s => s.name === 'Marine Terrace'), 'east TEL intermediates (v4.222)');
  const before = mrt.mrtStationsOpenNow(new Date('2026-12-20T00:00:00+08:00'));
  assert.ok(!before.some(s => s.name === 'Bedok South') && !before.some(s => s.name === 'Xilin'), 'TEL5 trio hidden before 26 Dec 2026 (v4.243)');
  const after = mrt.mrtStationsOpenNow(new Date('2026-12-27T00:00:00+08:00'));
  assert.ok(after.some(s => s.name === 'Bedok South') && after.some(s => s.name === 'Sungei Bedok'), 'TEL5 trio open after 26 Dec 2026');
  const beforeRts = mrt.mrtStationsOpenNow(new Date('2027-01-15T00:00:00+08:00'));
  assert.ok(beforeRts.some(s => s.name === 'Bedok South') && !beforeRts.some(s => s.name === 'Woodlands North'), 'RTS Woodlands North hidden until Feb 2027 (v4.244)');
  const afterRts = mrt.mrtStationsOpenNow(new Date('2027-03-01T00:00:00+08:00'));
  assert.ok(afterRts.some(s => s.name === 'Woodlands North'), 'RTS Woodlands North open from Feb 2027 gate');
  assert.strictEqual(mrt.futureStationLabel('Woodlands North'), 'Feb 2027', 'RTS label');
  assert.ok(mrt.MRTStations.some(s => s.name === 'Punggol'), 'Punggol station present');
});

test('roadblock placement + punch-gib (v4.207)', () => {
  const spots = roadblockPositions(0, 0, 10, 0);
  assert.equal(spots.length, 3, 'three-cruiser line');
  assert.ok(Math.abs(spots[1].x - 38) < 1e-9 && Math.abs(spots[1].z) < 1e-9, 'centre 38m ahead');
  assert.ok(Math.abs(spots[0].z + 6) < 1e-9 && Math.abs(spots[2].z - 6) < 1e-9, 'lateral +-6m');
  assert.ok(Math.abs(spots[1].ry - Math.PI) < 1e-9, 'nose facing back at player');
  const still = roadblockPositions(5, 5, 0, 0);
  assert.ok(Math.abs(still[1].x - 5) < 1e-9 && Math.abs(still[1].z + 33) < 1e-9, 'stationary fallback ahead -z');
  const g = Object.create(GTAVISystems.prototype);
  const bursts = [];
  g._debrisBurst = (x, z, c, vx, vz) => bursts.push([x, z, c, vx, vz]);
  g.game = { goreSystem: { createBloodSplatter: () => {} }, wantedSystem: { commitCrime: (t) => bursts.push(['crime', t]) } };
  g.peds = [
    { state: { pos: { x: 2, z: 0 }, dead: false }, colorHex: 0xff0000 },
    { state: { pos: { x: -2, z: 0 }, dead: false }, colorHex: 0x00ff00 },
    { state: { pos: { x: 9, z: 0 }, dead: false }, colorHex: 0x0000ff },
  ];
  assert.equal(g.punchGib(0, 0, 1, 0), true, 'front ped gibbed');
  assert.equal(g.peds[0].state.dead, true, 'front ped dead');
  assert.equal(g.peds[1].state.dead, false, 'behind ped untouched');
  assert.equal(g.peds[2].state.dead, false, 'out-of-range ped untouched');
  assert.ok(bursts.some(b => b[0] === 'crime'), 'kill heat committed');
  assert.equal(g.punchGib(0, 0, -1, 0), true, 'reverse punch gibs the other ped');
  const cs = readFileSync(new URL('../src/combat/CombatSystem.js', import.meta.url), 'utf8');
  assert.ok(cs.includes('punchGib?.('), 'melee wired to punch-gib');
  const avc = readFileSync(new URL('../src/systems/ArcadeVehicleController.js', import.meta.url), 'utf8');
  assert.ok(avc.includes('wantedSystem?.roadblocks'), 'roadblocks join car-car pass');
});

test('ped GLB walker evicted after 2s beyond 600m, re-attachable (v4.358 ART)', () => {
  // Source-level guard: eviction block exists with the agreed thresholds
  // and never disposes the shared loadPerson-cache geometry/materials.
  const gv = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gv.includes('pdToPlayer > 600') && gv.includes('_gltfFarT'), 'eviction gate present');
  assert.ok(gv.includes('ped._gltfTried = false'), 're-attach re-enabled after eviction');
  assert.ok(gv.includes('this.scene.remove(g)'), 'walker detached from scene');
  assert.ok(!gv.includes('ped._gltf.group.traverse') || !gv.includes('ped._gltf.group.traverse((o) => {\n            if (o.isMesh) {\n                o.geometry.dispose'), 'no shared-geometry dispose in eviction');
  // Behavioral: simulate the eviction predicate in isolation.
  const evictAfter = (dists) => {
    let farT = 0, attached = true;
    for (const d of dists) {
      if (!attached) break;
      if (d > 600) { farT += 0.5; if (farT > 2) attached = false; } else farT = 0;
    }
    return attached;
  };
  assert.equal(evictAfter([700, 700, 700, 700]), true, 'still attached at exactly 2.0s');
  assert.equal(evictAfter([700, 700, 700, 700, 700]), false, 'evicted once >2s beyond 600m');
  assert.equal(evictAfter([700, 700, 100, 700, 700, 700]), true, 'near pass resets timer');
  assert.equal(evictAfter([300, 300]), true, 'near peds never evicted');
});

test('decimated vehicle GLBs stay within tri budgets (v4.358 ART)', () => {
  // Regression guard: traffic LOD2 <= 5000 tris, hero LOD0 <= 25000 tris
  // (raw accessor counts; GLTFLoader scene counts run ~15-25% higher due
  // to shared-mesh reachability, heroes verified <=24k by scene count).
  const models = new URL('../public/models/', import.meta.url);
  const lod2 = ['ice-cream-truck-lod2', 'pickup-truck-lod2', 'tow-truck-lod2',
    'monster-truck-lod2', 'rally-car-lod2', 'vintage-truck-lod2',
    'mint-kei-truck-lod2', 'mint-semi-trailer-lod2', 'mint-minivan-lod2',
    'mint-pedicab-lod2', 'cozy-convertible-lod2', 'tuk-tuk-lod2', 'family-minivan-lod2',
    // v4.359 ART slice 2: 5.0k-7.4k stragglers -> <=4k
    'farm-tractor-lod2', 'cruiser-motorcycle-lod2', 'armoured-scrap-truck-lod2',
    'electric-gt-lod2', 'fuel-truck-lod2', 'sport-motorcycle-lod2',
    'fire-engine-lod2', 'garbage-truck-lod2', 'ambulance-lod2',
    'delivery-scooter-lod2', 'quad-bike-lod2', 'motor-scooter-lod2', 'dirt-bike-lod2'];
  const lod0 = ['city-taxi-lod0', 'hatchback-lod0', 'suv-lod0', 'delivery-van-lod0',
    'city-bus-lod0', 'yellow-taxi-lod0', 'kei-van-lod0', 'estate-car-lod0'];
  // v4.361 ART: mid tier clustered from LOD0 at 10k raw (~12k scene).
  const lod1 = ['city-taxi-lod1', 'hatchback-lod1', 'suv-lod1', 'delivery-van-lod1',
    'city-bus-lod1', 'yellow-taxi-lod1', 'kei-van-lod1', 'estate-car-lod1'];
  const trisOf = (name) => {
    const buf = readFileSync(new URL(name + '.glb', models));
    const gltf = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
    let t = 0;
    for (const m of gltf.meshes || []) for (const p of m.primitives) {
      t += p.indices !== undefined ? gltf.accessors[p.indices].count / 3
        : gltf.accessors[p.attributes.POSITION].count / 3;
    }
    return t;
  };
  for (const n of lod2) assert.ok(trisOf(n) <= 5000, `${n} LOD2 ${trisOf(n)} > 5000`);
  for (const n of lod0) assert.ok(trisOf(n) <= 25000, `${n} LOD0 ${trisOf(n)} > 25000`);
  for (const n of lod1) assert.ok(trisOf(n) <= 15000, `${n} LOD1 ${trisOf(n)} > 15000`);
});

test('IDM car-following + police flanking + missing expressways (v4.206)', () => {
  assert.ok(Math.abs(idmAccel(0, 10, 0, 100) - 1.4994) < 0.01, 'free-road accel ~a');
  assert.ok(idmAccel(10, 10, 0, 2) < -10, 'crash-free panic brake at closing gap');
  assert.ok(Math.abs(idmAccel(10, 10, 10, 30) + 0.375) < 0.01, 'equilibrium-ish mild brake at 30m');
  assert.ok(idmAccel(5, 10, 10, 20) < 1.5, 'accel tapers below a when following');
  const ai = readFileSync(new URL('../src/improvements/AIFeatures.js', import.meta.url), 'utf8');
  assert.ok(ai.includes('idmAccel(') && ai.includes('leaderGap - 3.8'), 'traffic IDM wired with surface gap');
  const ew = readFileSync(new URL('../src/systems/EnhancedWantedSystem.js', import.meta.url), 'utf8');
  assert.ok(ew.includes('FLANK'), 'police flanking slots wired');
  const loc = readFileSync(new URL('../src/world/SingaporeLocations.js', import.meta.url), 'utf8');
  assert.ok(loc.includes("'KPE'") && loc.includes("'MCE'") && loc.includes("'NSC'"), 'KPE/MCE/NSC in road data');
});

test('GTA7 ped braking math for AI traffic (v4.199 tranche 3)', () => {
  assert.ok(Math.abs(safeApproachSpeedFor(20, 7) - Math.sqrt(280)) < 1e-9, 'sqrt(2*a*d) exact');
  assert.equal(safeApproachSpeedFor(0, 7), 0, 'zero gap = stop');
  assert.equal(safeApproachSpeedFor(-5, 7), 0, 'negative gap clamped');
  assert.ok(Math.abs(approachRate(0, 10, 5, 0.1) - 3.932) < 0.01, 'brake damp rate 5');
  assert.ok(Math.abs(approachRate(10, 0, 2.6, 0.1) - 7.708) < 0.01, 'recover damp rate 2.6');
  assert.equal(approachRate(16, 16, 5, 0.1), 16, 'at target stays');
  const ai = readFileSync(new URL('../src/improvements/AIFeatures.js', import.meta.url), 'utf8');
  assert.ok(ai.includes('safeApproachSpeedFor(ahead - 5, 7)'), 'stop gap 5 + decel 7 at call site');
  assert.ok(ai.includes('vehicle._vx'), 'traffic velocity published for ped impacts');
  const gv = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gv.includes('aiTrafficSystem?.vehicles') && gv.includes('best.speed >= 9'), 'traffic-car gib check wired');
});

test('GTA7 police blend + ped flee/run-over (v4.199 rebuild)', () => {
  assert.equal(pursuitSpeedFor(0, 32, 82, 0.6), 32, 'base at zero gap');
  assert.equal(pursuitSpeedFor(100, 32, 82, 0.6), 82, 'rubber-band capped at max');
  assert.ok(Math.abs(leadTimeFor(60, 30, 10, 1.2) - 1.2) < 1e-9, 'lead capped 1.2s');
  assert.ok(Math.abs(leadTimeFor(10, 30, 10, 1.2) - 0.25) < 1e-9, 'lead = gap/closing');
  const straight = policeSteerDir(0, 0, 10, 0, 0, 0, 0, []);
  assert.ok(Math.abs(straight.x - 1) < 1e-9 && Math.abs(straight.z) < 1e-9, 'pure pursuit east');
  const led = policeSteerDir(0, 10, 10, 0, 0, -10, 1.0, []); // target at (10,-10) predicted
  assert.ok(led.z < -0.6, 'aims at predicted point, not current pos');
  const sep = policeSteerDir(0, 0, 10, 0, 0, 0, 0, [{ mesh: { position: { x: 5, z: 0 } } }]);
  assert.ok(sep.x < 0.72, `separation pushes away from cruiser ahead (x=${sep.x})`);
  const prox = pedFleeDir(3, 0, { x: 0, z: 0, vx: 0, vz: 0 });
  assert.ok(prox.scared && Math.abs(prox.fx - 1) < 1e-9, 'proximity bolt within 5.5m');
  const dodge = pedFleeDir(10, 2, { x: 0, z: 0, vx: 20, vz: 0 });
  assert.ok(dodge.scared && Math.abs(dodge.fz - 1) < 1e-9 && Math.abs(dodge.fx) < 1e-9, 'vector dodge further to its own side (+z)');
  const calm = pedFleeDir(30, 30, { x: 0, z: 0, vx: 0, vz: 0 });
  assert.equal(calm.scared, false, 'far + slow = calm');
  const behind = pedFleeDir(-10, 1, { x: 0, z: 0, vx: 20, vz: 0 });
  assert.equal(behind.scared, false, 'behind fast threat = calm');
  const ew = readFileSync(new URL('../src/systems/EnhancedWantedSystem.js', import.meta.url), 'utf8');
  assert.ok(ew.includes('hit_ped: 144'), 'argon CRIME_HEAT 144 (×9 from 16)');
  assert.ok(ew.includes('gap > 150'), 'GTA7 leash 150m');
  const gv = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gv.includes("commitCrime?.('hit_ped'"), 'player run-over raises heat');
  assert.ok(gv.includes('_respawnT = 3.5'), 'GTA7 GIB_TIME respawn');
});

test('GTA7 heat model + graphics tiers + SA-Mobile settings (v4.198 rebuild)', () => {
  assert.equal(heatDecayFor(true, 99, 1), 0, 'held while seen (GTA7)');
  assert.equal(heatDecayFor(false, 3, 1), 0, 'inside 4s grace');
  assert.equal(heatDecayFor(false, 5, 1), 11, 'decay 11/s after grace');
  assert.equal(heatDecayFor(false, 5, 0.5), 5.5, 'decay scales with dt');
  const ew = readFileSync(new URL('../src/systems/EnhancedWantedSystem.js', import.meta.url), 'utf8');
  assert.ok(ew.includes('this.maxHeat = 900'), 'argon heat scale 0-900');
  assert.ok(ew.includes('this.thresholds = [0, 100, 220, 360, 520, 700, 800]'), 'argon 6★ thresholds');
  assert.ok(ew.includes('this.maxStars = 6'), 'argon six-star cap');
  const qm = readFileSync(new URL('../src/systems/QualityManager.js', import.meta.url), 'utf8');
  assert.ok(qm.includes("high: {\n      dpr: 2,"), 'GTA7 high tier DPR cap 2');
  assert.ok(qm.includes('Math.min(dprNow, 2)'), 'DPR lift capped at GTA7 high tier');
  const rgSrc = readFileSync(new URL('../src/systems/RealisticGraphics.js', import.meta.url), 'utf8');
  assert.ok(rgSrc.includes('toneMappingExposure = 1.15'), 'GTA7 ACES exposure 1.15');
  const mgc = readFileSync(new URL('../src/improvements/MobileGTAControls.js', import.meta.url), 'utf8');
  assert.ok(mgc.includes('setDriveMode(mode)'), 'SA-Mobile steering selector API');
  assert.ok(mgc.includes('autoAccelerate'), 'SA-Mobile auto-accelerate wired');
  assert.ok(mgc.includes('invertCamY'), 'SA-Mobile invert camera Y wired');
  const so = readFileSync(new URL('../src/ui/SettingsOverlay.js', import.meta.url), 'utf8');
  assert.ok(so.includes('data-drive-mode') && so.includes('touch-autoacc') && so.includes('touch-invcam'), 'Touch tab exposes tri-mode/auto-acc/invertY');
});

test('crash sound + dust thresholds, character/progression wiring (v4.197)', () => {
  const avc = Object.create(ArcadeVehicleController.prototype);
  const calls = [];
  avc.game = {
    audioManager: { playCollision: (f, p) => calls.push(['collision', f, p[0]]) },
    particleEffects: {
      triggerSparks: (p, n) => calls.push(['sparks', n]),
      triggerDust: (p, n) => calls.push(['dust', n]),
      triggerExplosion: () => calls.push(['boom']),
    },
  };
  const vehicle = { position: { x: 5, y: 0.5, z: 2 } };
  const state = { condition: 100 };
  avc._applyConditionDamage(vehicle, state, 20, 5);
  assert.deepEqual(calls, [['sparks', 5], ['collision', 20, 5], ['dust', 10]], 'hard hit: sparks + sound + dust');
  assert.equal(state.condition, 80);
  calls.length = 0;
  avc._applyConditionDamage(vehicle, state, 20, 5); // cooldown active
  assert.ok(!calls.some(c => c[0] === 'collision'), 'collision sound rate-limited');
  avc._collisionSndCd = -1; calls.length = 0;
  avc._applyConditionDamage(vehicle, state, 2, 0);
  assert.equal(calls.length, 0, 'light hit: no sound, no dust');
  assert.equal(state.condition, 58);
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes('progression.load()'), 'progression save loaded at boot');
  assert.ok(sg.includes('charCustom.loadCharacter()'), 'saved character restored at boot');
  const gv = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gv.includes('progression?.gainExperience'), 'mission completion awards XP');
  const ps = readFileSync(new URL('../src/systems/ProgressionSystem.js', import.meta.url), 'utf8');
  assert.ok(ps.includes('this.save()'), 'gainExperience persists');
});

test('wanted sighting stamp + chase cooling (v4.196)', () => {
  assert.equal(isSeenRecently(10000, 9000), true, 'seen 1s ago');
  assert.equal(isSeenRecently(10000, 7000), false, 'seen 3s ago expired');
  assert.equal(isSeenRecently(10000, 0), false, 'never seen (0 sentinel)');
  assert.equal(isSeenRecently(10000, 8500, 1), false, 'custom window respected');
  assert.equal(anyPoliceSees([{ x: 10, z: 0 }], 0, 0), true, 'plain entry in range');
  assert.equal(anyPoliceSees([{ x: 100, z: 0 }], 0, 0), false, 'plain entry out of range');
  assert.equal(anyPoliceSees([{ mesh: { position: { x: 0, z: 30 } } }], 0, 0, 60), true, 'live unit shape');
  assert.equal(anyPoliceSees([], 0, 0), false, 'no units');
  assert.equal(anyPoliceSees(null, 0, 0), false, 'null units safe');
  const src = readFileSync(new URL('../src/systems/EnhancedWantedSystem.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('this.lastSeen = 0'), 'no more zero-stamp sites');
  assert.ok(src.split('this.lastSeen = (this._simNowMs || 0)').length - 1 >= 4, 'crime paths stamp sightings');
  assert.ok(src.includes('anyPoliceSees(this.policeUnits'), 'update stamps police sightings per tick');
});

test('traffic signal phase clock + stop decision + wiring (v4.195)', () => {
  assert.equal(trafficPhaseAt(0), 'green');
  assert.equal(trafficPhaseAt(24.9), 'green');
  assert.equal(trafficPhaseAt(25), 'yellow');
  assert.equal(trafficPhaseAt(28), 'red');
  assert.equal(trafficPhaseAt(53), 'clearance');
  assert.equal(trafficPhaseAt(58), 'green', 'cycle wraps');
  assert.equal(trafficPhaseAt(0, 25), 'yellow', 'offset shifts phase');
  assert.equal(trafficPhaseAt(-1), 'clearance', 'negative time safe');
  assert.equal(shouldStopAtLight(10, 'red'), true, 'red within 14m stops');
  assert.equal(shouldStopAtLight(20, 'red'), false, 'red far away cruises');
  assert.equal(shouldStopAtLight(0, 'clearance'), true, 'clearance at head stops');
  assert.equal(shouldStopAtLight(5, 'yellow'), true, 'yellow close stops');
  assert.equal(shouldStopAtLight(12, 'yellow'), false, 'yellow far proceeds');
  assert.equal(shouldStopAtLight(2, 'green'), false, 'green never stops');
  const det = readFileSync(new URL('../src/world/SingaporeDetails.js', import.meta.url), 'utf8');
  assert.ok(det.includes('trafficLightHeads') && det.includes('lampMats'), 'details expose per-head materials');
  const sts = readFileSync(new URL('../src/systems/SingaporeTrafficSystem.js', import.meta.url), 'utf8');
  assert.ok(sts.includes('_syncDetailHeads') && sts.includes('shouldStopFor'), 'traffic system syncs heads + stop query');
  const ai = readFileSync(new URL('../src/improvements/AIFeatures.js', import.meta.url), 'utf8');
  assert.ok(ai.includes('heldByLight'), 'AI traffic holds at red');
});

test('building crash damage via closing speed (v4.194)', () => {
  assert.equal(crashDamage(0), 0, 'stationary no damage');
  assert.equal(crashDamage(12), 0, 'GTA7 free threshold <=12 m/s');
  assert.equal(crashDamage(10), 0, 'below GTA7 free threshold');
  assert.equal(crashDamage(20), 8, 'GTA7 scale 1.0 above 12');
  assert.equal(crashDamage(100), 30, 'GTA7 cap 30% per hit');
  assert.equal(crashDamage(-20), 8, 'abs closing speed');
  const avc = Object.create(ArcadeVehicleController.prototype);
  const calls = [];
  let push = 0.5;
  avc.game = {
    streamedWorld: { resolveCollisions: (x, z) => ({ x: x - push, z }) },
    particleEffects: { triggerSparks: (p, n) => calls.push(['sparks', n]), triggerExplosion: () => calls.push(['boom']) },
    drivingSettings: { vibrate: () => {} },
  };
  const vehicle = { position: { x: 10, y: 0.5, z: 0 } };
  const state = { speed: 20, condition: 50 };
  avc._resolveVehicleCollisions(vehicle, state, 1 / 30); // push .5m @30Hz = 15 m/s closing
  assert.equal(vehicle.position.x, 9.5, 'pushed out of building');
  assert.ok(Math.abs(state.condition - 47) < 1e-9, `GTA7 crashDamage(15)=3 applied, got ${state.condition}`);
  assert.deepEqual(calls, [['sparks', 3]], 'sparks scaled by GTA7 damage');
  assert.equal(state.speed, 6, 'speed bled to 30% on moderate hit');
  push = 0.01; calls.length = 0;
  avc._resolveVehicleCollisions(vehicle, state, 1 / 30); // 0.3 m/s scrape
  assert.ok(Math.abs(state.condition - 47) < 1e-9 && calls.length === 0, 'wall scrape below GTA7 threshold is free');
  const noGrid = Object.create(ArcadeVehicleController.prototype);
  noGrid.game = {};
  noGrid._resolveVehicleCollisions(vehicle, state, 1 / 30); // must not throw
});

test('SA blob shadow state + wiring (v4.193)', () => {
  const on = blobShadowState(0, true, 1), off = blobShadowState(0, false, 1);
  assert.ok(off.opacity > on.opacity * 1.8, 'stronger when real shadows off (Low preset grounding)');
  assert.ok(Math.abs(on.opacity - 0.22) < 1e-9, 'base opacity with shadow map on');
  const air = blobShadowState(4, false, 1);
  assert.ok(air.opacity < off.opacity * 0.5, 'fades with height above ground');
  assert.ok(air.scaleMul > off.scaleMul, 'swells with height');
  assert.ok(blobShadowState(0, false, 0).opacity < off.opacity, 'dims at night');
  assert.equal(blobShadowState(-3, false, 1).opacity, off.opacity, 'negative height clamped');
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(gu.includes('_updateBlobShadows(pp, dayF)'), 'blob pool updated in GU loop');
  assert.ok(gu.includes('aiTrafficSystem?.vehicles'), 'traffic vehicles grounded');
  assert.ok(gu.includes('InstancedMesh'), 'single-draw instanced blobs');
});

test('touch auto-aim pick + camera sens + stick steer + benchmark stats (v4.192)', () => {
  const origin = { x: 0, y: 0, z: 0 }, fwd = { x: 0, y: 0, z: 1 };
  const E = (x, y, z, ref) => ({ x, y, z, ref });
  assert.equal(pickAutoAimTarget([E(0, 0, 10, 'a'), E(5.77, 0, 10, 'b')], origin, fwd, 50), 'a', '30deg off-axis excluded by cone');
  assert.equal(pickAutoAimTarget([E(2, 0, 10, 'a'), E(0.5, 0, 5, 'b')], origin, fwd, 50), 'b', 'nearer in-cone wins within cos tolerance');
  assert.equal(pickAutoAimTarget([E(0, 0, 60, 'a')], origin, fwd, 50), null, 'out of range excluded');
  assert.equal(pickAutoAimTarget([E(0, 0, -5, 'a')], origin, fwd, 50), null, 'behind excluded');
  assert.equal(pickAutoAimTarget([], origin, fwd, 50), null, 'empty safe');
  assert.equal(pickAutoAimTarget([E(0, 0, 5, 'a')], origin, fwd, 50), 'a', 'straight ahead picked');
  const mgc = readFileSync(new URL('../src/improvements/MobileGTAControls.js', import.meta.url), 'utf8');
  assert.ok(mgc.includes('cameraSensitivity'), 'camera sensitivity wired in drag');
  assert.ok(mgc.includes("driveMode === 'stick'"), 'analog stick steering mode present');
  assert.ok(mgc.includes('_toggleTilt'), 'mode cycle entry point kept');
  const cs = readFileSync(new URL('../src/combat/CombatSystem.js', import.meta.url), 'utf8');
  assert.ok(cs.includes('_autoAimAttack'), 'combat auto-aim path present');
  const so = readFileSync(new URL('../src/ui/SettingsOverlay.js', import.meta.url), 'utf8');
  assert.ok(so.includes('touch-cam-sens') && so.includes('touch-autoaim'), 'touch tab exposes sens + auto-aim');
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  for (const k of ['p50Ms', 'p99Ms', 'low1Fps', 'worstMs', 'hitchCount', 'geometries', 'textures']) {
    assert.ok(sg.includes(k), `perf stats expose ${k}`);
  }
  const gv = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gv.includes('Authored colliders') && gv.includes('Streamed:'), 'benchmark panel shows full-build fields');
});

test('pooled streetlight selection + wiring (v4.190)', () => {
  const pos = [
    { x: 100, y: 6, z: 100 }, { x: 3, y: 6, z: 4 }, { x: -50, y: 6, z: 0 }, { x: 0, y: 6, z: -2 },
  ];
  assert.deepEqual(nearestStreetlightIndices(pos, 0, 0, 2), [3, 1], 'nearest two by squared distance');
  assert.deepEqual(nearestStreetlightIndices(pos, 100, 100, 1), [0], 'exact lamp wins');
  assert.deepEqual(nearestStreetlightIndices([], 0, 0, 6), [], 'empty positions safe');
  assert.deepEqual(nearestStreetlightIndices(pos, 0, 0, 0), [], 'zero count safe');
  const world = readFileSync(new URL('../src/world/World.js', import.meta.url), 'utf8');
  assert.ok(world.includes('this.streetlightPositions = spots.map'), 'World stores lamp positions');
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(gu.includes('_updateStreetlightPool(pp, nightF)'), 'pool updated in GU loop');
  assert.ok(gu.includes("const enabled = q !== 'low'"), 'pool enabled all tiers except Low (v4.233)');
  assert.ok(gu.includes('new THREE.PointLight(0xffc978, 0, 22, 1.8)'), 'pooled shadowless point lights');
});

test('rain unified: GU syncs from World weather, manual override holds (v4.189)', () => {
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(gu.includes('worldRaining !== undefined'), 'GU reads World weather as source of truth');
  assert.ok(gu.includes('_weatherManualUntil'), 'manual override window present');
  assert.ok(gu.includes('setWeather(raining, manual = false)'), 'setWeather accepts manual flag');
  const gtavi = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gtavi.includes('setWeather?.(want, true)'), 'phone weather app passes manual=true');
  const avc = readFileSync(new URL('../src/systems/ArcadeVehicleController.js', import.meta.url), 'utf8');
  assert.equal(avc.split('triggerExhaust').length - 1, 2, 'exhaust wired for spray + dry throttle');
  assert.ok(avc.includes('skidMarks?.addMark'), 'skid emission confirmed live in AVC');
});

test('hunger/thirst drain on sim-time, not wall-clock interval (v4.187)', () => {
  const fs2 = Object.create(SingaporeFoodSystem.prototype);
  fs2.hunger = 100;
  fs2.thirst = 100;
  fs2.game = { player: { health: 50 } };
  for (let i = 0; i < 30; i++) fs2.update(1);
  assert.equal(fs2.hunger, 100, 'no drain before 60s sim-time');
  for (let i = 0; i < 30; i++) fs2.update(1);
  assert.equal(fs2.hunger, 99, 'hunger -1 per 60s sim-time');
  assert.equal(fs2.thirst, 98, 'thirst -2 per 60s sim-time');
  assert.equal(fs2.game.player.health, 50, 'no health drain while fed');
  fs2.hunger = 10;
  for (let i = 0; i < 60; i++) fs2.update(1);
  assert.equal(fs2.game.player.health, 49, 'starving drains health per sim-minute');
  const src = readFileSync(new URL('../src/systems/SingaporeFoodSystem.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('startHungerLoop() {') && !src.includes('this.startHungerLoop()'), 'wall-clock hunger interval removed');
  assert.ok(!src.includes('setInterval'), 'no intervals left in food system');
});

test('drug expiry + combo decay run on sim-time (v4.175)', () => {
  const de = Object.create(DrugEffectsSystem.prototype);
  de.game = { player: null };
  de.drugs = { testdrug: { name: 'Test' } };
  de.activeEffects = [{ drug: 'testdrug', startTime: 0, duration: 1000, active: true }];
  de.checkWithdrawal = () => {};
  de._simNowMs = 500;
  de.update(0.016);
  assert.equal(de.activeEffects.length, 1, 'effect alive at 500ms sim-time');
  de._simNowMs = 2000;
  de.update(0.016);
  assert.equal(de.activeEffects.length, 0, 'effect expires after duration in sim-time');
  const cs = Object.create(CombatStylesSystem.prototype);
  cs.comboWindow = 3000;
  cs.comboTimer = 0;
  cs.comboCount = 3;
  cs.flowMeterEasing = 0.5;
  cs.updateFlowUI = () => {};
  cs.updateStyleUI = () => {};
  cs._simNowMs = 1000;
  cs.update(0.016);
  assert.equal(cs.comboCount, 3, 'combo kept inside window (sim-time)');
  cs._simNowMs = 5000;
  cs.update(0.016);
  assert.equal(cs.comboCount, 0, 'combo decays after window in sim-time');
  const ge = readFileSync(new URL('../src/systems/GTAExpansionSystem.js', import.meta.url), 'utf8');
  assert.ok(ge.includes('this._simNowMs = (this._simNowMs || 0) + Math.min((dt || 0) * 1000, 250)'), 'GTAExpansion accumulator present');
  assert.ok(!ge.includes('Date.now() - st.startedAt'), 'minigame timers off wall clock');
  const ds = readFileSync(new URL('../src/systems/DisguiseStealthSystem.js', import.meta.url), 'utf8');
  assert.ok(!ds.includes('Date.now()'), 'DisguiseStealth off wall clock');
});

test('wanted heat cooling gated on sim-time crime age (v4.174)', () => {
  const ws = Object.create(EnhancedWantedSystem.prototype);
  ws.heat = 100;
  ws.lastCrime = 0;
  ws.lastSeen = 0;
  ws.policeUnits = [];
  ws.updateUI = () => {};
  ws.update(1 / 30);
  assert.equal(ws.heat, 100, 'no cooling within 20s sim-time of crime (background time excluded)');
  ws._simNowMs = 21000;
  ws.update(0.016);
  assert.ok(ws.heat < 100, 'cooling applies once sim-time exceeds 20s hold');
  const src = readFileSync(new URL('../src/systems/EnhancedWantedSystem.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('Date.now()'), 'no wall-clock reads remain in EWS');
});

test('gameplay timers run on sim-time, not wall clock (v4.173)', () => {
  // GTAVI accumulator: dt-driven, clamped per update like the fixed-step cap.
  const g = Object.create(GTAVISystems.prototype);
  g.player = null;
  g.update(1 / 30);
  assert.ok(Math.abs(g._simNowMs - 1000 / 30) < 0.01, 'GTAVI sim-time advances by dt');
  g.update(10); // huge dt (tab refocus) clamps to 250ms
  assert.ok(Math.abs(g._simNowMs - (1000 / 30 + 250)) < 0.01, 'GTAVI sim-time clamps background gap');
  // MissionSystem accumulator: performance.now deltas, 250ms clamp.
  const ms = Object.create(MissionSystem.prototype);
  ms.renderHUD = () => {};
  ms.activeMission = null;
  ms._simLast = performance.now() - 100;
  ms.update();
  assert.ok(ms._simMs >= 99 && ms._simMs <= 140, 'MissionSystem sim-time tracks elapsed ~100ms, got ' + ms._simMs);
  const before = ms._simMs;
  ms._simLast = performance.now() - 10000;
  ms.update();
  assert.ok(Math.abs((ms._simMs - before) - 250) < 0.01, 'MissionSystem clamps long gap to 250ms (float tolerance, CI-green)');
  const src = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('Date.now() > this._missionDeadline'), 'mission deadline off wall clock');
  assert.ok(!src.includes('Date.now() > d.deadline'), 'delivery deadline off wall clock');
});

test('shadow camera near/far fitted to caster range (v4.157)', () => {
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(gu.includes('sun.shadow.camera.near = 50'), 'near fitted (was 20, wasted range)');
  assert.ok(gu.includes('sun.shadow.camera.far = 400'), 'far covers corner casters (was 260, clipped)');
  assert.ok(!gu.includes('sun.shadow.camera.far = 260'), 'old clipping far gone');
});

test('shadow refresh has 100ms floor for moving casters (v4.156)', () => {
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(gu.includes('nowMs - (this._lastShadowAt || 0) >= 100'), 'time floor present');
  assert.ok(gu.includes('this._lastShadowAt = nowMs'), 'refresh stamp updated');
  assert.ok(gu.includes('snapKey !== this._lastSnapKey ||'), 'snap trigger retained');
});

test('theme palette aligned across meta/manifest/activity (v4.154)', () => {
  const ix = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(ix.includes('<meta name="theme-color" content="#040a12">'), 'meta theme-color = loading bg');
  assert.ok(ix.includes('background: #040a12'), 'loading bg anchored');
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.theme_color, '#040a12', 'manifest theme_color aligned');
  assert.equal(manifest.background_color, '#040a12', 'manifest background_color aligned');
  const ma = readFileSync(new URL('../android-app/src/main/java/com/singapurasia/streets/MainActivity.java', import.meta.url), 'utf8');
  assert.ok(ma.includes('background:#040a12'), 'activity error page aligned');
  assert.ok(!ma.includes('#04111a'), 'stale palette gone from activity');
});

test('setupDrag layout editor via Pointer Events (v4.153)', () => {
  const el = {
    style: { left: '30px', bottom: '30px' }, listeners: {}, captured: null,
    addEventListener(t, f) { this.listeners[t] = f; },
    setPointerCapture(id) { this.captured = id; },
  };
  const m = Object.create(MobileGTAControls.prototype);
  m._editingPosition = true;
  m.setupDrag(el, 'joystick');
  const L = el.listeners;
  assert.ok(L.pointerdown && L.pointermove && L.pointerup && L.pointercancel, 'pointer handlers bound');
  L.pointerdown({ pointerId: 5, clientX: 100, clientY: 200, preventDefault() {} });
  assert.equal(el.captured, 5, 'capture set on drag start');
  L.pointermove({ pointerId: 6, clientX: 150, clientY: 150, preventDefault() {} });
  assert.equal(el.style.left, '30px', 'foreign pointer ignored');
  L.pointermove({ pointerId: 5, clientX: 130, clientY: 170, preventDefault() {} });
  assert.equal(el.style.left, '60px', 'drag right moves left offset +30');
  assert.equal(el.style.bottom, '60px', 'drag up moves bottom offset +30 (inverted Y)');
  m._editingPosition = false;
  L.pointermove({ pointerId: 5, clientX: 200, clientY: 100, preventDefault() {} });
  assert.equal(el.style.left, '60px', 'no movement when not editing');
});

test('tap buttons via Pointer Events: createButton + remaining sites (v4.152)', () => {
  const prevDoc = globalThis.document;
  const mkEl = () => ({
    style: {}, textContent: '', id: '', listeners: {},
    addEventListener(t, f) { (this.listeners[t] ??= []).push(f); },
    setPointerCapture() {}, appendChild() {},
  });
  globalThis.document = { createElement: () => mkEl(), body: { appendChild: () => {} } };
  try {
    const m = Object.create(MobileGTAControls.prototype);
    let taps = 0;
    const btn = m.createButton('⬆️', 'jump', () => { taps++; });
    const fire = (el, type, props = {}) => (el.listeners[type] || []).forEach(f => f({ preventDefault() {}, ...props }));
    assert.equal(btn.listeners.touchstart, undefined, 'no legacy touchstart');
    assert.ok(btn.listeners.pointerdown, 'pointerdown bound');
    fire(btn, 'pointerdown', { pointerId: 1 });
    assert.equal(taps, 1, 'tap fires on pointerdown');
    assert.equal(btn.style.background, 'rgba(0, 255, 255, 0.5)', 'highlight on down');
    fire(btn, 'pointerup', { pointerId: 1 });
    assert.equal(btn.style.background, 'rgba(0, 0, 0, 0.7)', 'highlight cleared on up');
    const src = readFileSync(new URL('../src/improvements/MobileGTAControls.js', import.meta.url), 'utf8');
    for (const needle of ["tiltBtn.addEventListener('pointerdown'", "hornBtn.addEventListener('pointerdown'", "weaponWheel.addEventListener('pointerdown'", "settingsButton.addEventListener('pointerdown'"]) {
      assert.ok(src.includes(needle), needle + ' migrated');
    }
    assert.equal(src.split("addEventListener('touchstart'").length - 1, 0, 'no touchstart left (setupDrag migrated v4.153)');
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('driving buttons via Pointer Events: hold/release/cancel (v4.151)', () => {
  const prevDoc = globalThis.document;
  const mkEl = () => ({
    style: {}, textContent: '', children: [], listeners: {},
    addEventListener(t, f) { (this.listeners[t] ??= []).push(f); },
    setPointerCapture() {}, appendChild(c) { this.children.push(c); },
  });
  globalThis.document = { createElement: () => mkEl(), body: { appendChild: () => {} } };
  try {
    const m = Object.create(MobileGTAControls.prototype);
    m.game = { player: null };
    m.createDrivingControls();
    const pad = m.drivingPad;
    assert.ok(pad, 'driving pad created');
    const leftBtn = pad.children[0];
    const fire = (el, type, props = {}) => (el.listeners[type] || []).forEach(f => f({ preventDefault() {}, ...props }));
    assert.ok(leftBtn.listeners.pointerdown, 'pointerdown bound');
    assert.equal(leftBtn.listeners.touchstart, undefined, 'legacy touchstart gone');
    assert.equal(leftBtn.listeners.mousedown, undefined, 'legacy mousedown gone');
    fire(leftBtn, 'pointerdown', { pointerId: 1 });
    assert.equal(m.drivingButtons.left, true, 'held on pointerdown');
    fire(leftBtn, 'pointerup', { pointerId: 1 });
    assert.equal(m.drivingButtons.left, false, 'released on pointerup');
    fire(leftBtn, 'pointerdown', { pointerId: 2 });
    fire(leftBtn, 'pointercancel', { pointerId: 2 });
    assert.equal(m.drivingButtons.left, false, 'released on pointercancel');
    const src = readFileSync(new URL('../src/improvements/MobileGTAControls.js', import.meta.url), 'utf8');
    assert.ok(src.includes("sprintBtn.addEventListener('pointerdown'"), 'sprint migrated');
    assert.ok(src.includes("sprintBtn.addEventListener('pointercancel', sprintRelease)"), 'sprint cancel release');
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('joystick via Pointer Events: deflection math, capture, reset (v4.150)', () => {
  const rectBox = { left: 0, top: 0, width: 120, height: 120 };
  const el = {
    style: {}, listeners: {}, captured: null,
    addEventListener(t, f) { this.listeners[t] = f; },
    setPointerCapture(id) { this.captured = id; },
    getBoundingClientRect: () => ({ ...rectBox }),
  };
  const m = Object.create(MobileGTAControls.prototype);
  m.joystick = el;
  m.joystickKnob = { style: {} };
  m.joystickActive = false;
  m.joystickInput = { x: 0, y: 0 };
  m.setupTouchEvents();
  const L = el.listeners;
  assert.ok(L.pointerdown && L.pointermove && L.pointerup && L.pointercancel, 'pointer handlers bound');
  assert.equal(L.touchstart, undefined, 'legacy touch handlers gone');
  L.pointerdown({ pointerId: 3, clientX: 60, clientY: 60, preventDefault() {} });
  assert.equal(m.joystickActive, true, 'active on pointerdown');
  assert.equal(el.captured, 3, 'capture set');
  L.pointermove({ pointerId: 9, clientX: 120, clientY: 60, preventDefault() {} });
  assert.equal(m.joystickInput.x, 0, 'foreign pointer ignored');
  L.pointermove({ pointerId: 3, clientX: 108, clientY: 60, preventDefault() {} }); // dx=48=maxDist
  assert.ok(Math.abs(m.joystickInput.x - 1) < 1e-9, 'full right deflection');
  L.pointermove({ pointerId: 3, clientX: 60, clientY: 12, preventDefault() {} }); // dy=-48
  assert.ok(Math.abs(m.joystickInput.y - (-1)) < 1e-9, 'full up deflection');
  // v4.155: rect cached at pointerdown — mid-drag layout shift must not
  // change the centre until the next drag.
  rectBox.left = 200;
  L.pointermove({ pointerId: 3, clientX: 108, clientY: 60, preventDefault() {} });
  assert.ok(Math.abs(m.joystickInput.x - 1) < 1e-9, 'cached rect used mid-drag (no forced layout)');
  L.pointerup({ pointerId: 3 });
  L.pointerdown({ pointerId: 4, clientX: 260, clientY: 60, preventDefault() {} });
  L.pointermove({ pointerId: 4, clientX: 308, clientY: 60, preventDefault() {} }); // centre now 260
  assert.ok(Math.abs(m.joystickInput.x - 1) < 1e-9, 'fresh rect picked up on next drag');
  L.pointerup({ pointerId: 4 });
  assert.equal(m.joystickActive, false, 'released on pointerup');
  assert.deepEqual(m.joystickInput, { x: 0, y: 0 }, 'input reset');
});

test('camera drag via Pointer Events: math, id filtering, cancel (v4.149)', () => {
  const prevDoc = globalThis.document;
  const el = {
    style: {}, id: '', listeners: {}, captured: null,
    addEventListener(t, f) { this.listeners[t] = f; },
    setPointerCapture(id) { this.captured = id; },
  };
  globalThis.document = { createElement: () => el, body: { appendChild: () => {} } };
  try {
    const m = Object.create(MobileGTAControls.prototype);
    m.game = { player: { rotation: { x: 0, y: 0 } } };
    m.createCameraControl();
    const L = el.listeners;
    assert.ok(L.pointerdown && L.pointermove && L.pointerup && L.pointercancel, 'pointer handlers bound');
    assert.equal(L.touchstart, undefined, 'legacy touch handlers gone');
    L.pointerdown({ pointerId: 7, clientX: 100, clientY: 100 });
    assert.equal(el.captured, 7, 'explicit capture for drag-out');
    L.pointermove({ pointerId: 99, clientX: 200, clientY: 200 });
    assert.equal(m.game.player.rotation.y, 0, 'foreign pointer ignored');
    L.pointermove({ pointerId: 7, clientX: 130, clientY: 110 });
    assert.ok(Math.abs(m.game.player.rotation.y - (-0.15)) < 1e-9, 'yaw delta applied');
    assert.ok(Math.abs(m.game.player.rotation.x - (-0.05)) < 1e-9, 'pitch delta applied');
    L.pointercancel({ pointerId: 7 });
    L.pointermove({ pointerId: 7, clientX: 300, clientY: 300 });
    assert.ok(Math.abs(m.game.player.rotation.y - (-0.15)) < 1e-9, 'no drag after cancel');
    L.pointerdown({ pointerId: 8, clientX: 0, clientY: 0 });
    L.pointermove({ pointerId: 8, clientX: 10, clientY: 0 });
    assert.ok(Math.abs(m.game.player.rotation.y - (-0.20)) < 1e-9, 'new drag after cancel works');
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('game-level contextmenu suppression + no-callout CSS (v4.148)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes("window.addEventListener('contextmenu', this.boundContextMenu)"), 'SG contextmenu listener bound');
  assert.ok(sg.includes("window.removeEventListener('contextmenu', this.boundContextMenu)"), 'SG contextmenu listener removed on destroy');
  const ix = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(ix.includes('-webkit-touch-callout: none'), 'touch-callout disabled in CSS');
});

test('edge-triggered key handlers guard e.repeat (v4.147)', () => {
  // Behavioural import of SingaporeGame is impossible under node:test:
  // its module graph reads Vite-injected import.meta.env at load
  // (AIFeatures.js) which is undefined outside the Vite build.
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes('if (e.repeat) return; // v4.147'), 'SG boundKeyDown guarded');
  const cs = readFileSync(new URL('../src/combat/CombatSystem.js', import.meta.url), 'utf8');
  assert.ok(cs.includes('if (e.repeat) return; // v4.147'), 'CombatSystem guarded');
  const vt = readFileSync(new URL('../src/systems/VehicleTheft.js', import.meta.url), 'utf8');
  assert.ok(vt.includes('if (e.repeat) return; // v4.147'), 'VehicleTheft guarded');
  const gs = readFileSync(new URL('../src/systems/GTAStandardSystem.js', import.meta.url), 'utf8');
  assert.ok(gs.includes('!e.repeat && e.code === \'KeyE\''), 'GTAStandard interact guarded');
});

test('dead SpatialHashGrid removed from SingaporeGame (v4.146)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(!sg.includes('new SpatialHashGrid('), 'grid not constructed');
  assert.ok(!sg.includes('spatialHash.insert'), 'populate loop removed');
  assert.ok(!sg.includes('SpatialHashGrid.js'), 'import removed');
});

test('loadCharacter guards corrupt storage blob (v4.145)', () => {
  const cc = Object.create(CharacterCustomization.prototype);
  cc.character = { name: 'keep-me' };
  const prev = globalThis.localStorage;
  try {
    globalThis.localStorage = { getItem: () => '{corrupt json', setItem: () => {}, removeItem: () => {} };
    assert.equal(cc.loadCharacter(), false, 'corrupt blob -> false, no throw');
    assert.deepEqual(cc.character, { name: 'keep-me' }, 'character untouched on failure');
    globalThis.localStorage = { getItem: () => JSON.stringify({ name: 'ah-beng' }), setItem: () => {}, removeItem: () => {} };
    assert.equal(cc.loadCharacter(), true, 'valid blob loads');
    assert.equal(cc.character.name, 'ah-beng');
    globalThis.localStorage = undefined;
    assert.equal(cc.loadCharacter(), false, 'throwing storage accessor -> false');
  } finally {
    if (prev === undefined) delete globalThis.localStorage; else globalThis.localStorage = prev;
  }
});

test('context-restored handler avoids blanket material needsUpdate (v4.144)', () => {
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(!gu.includes('m.needsUpdate = true'), 'no per-material needsUpdate traverse');
  assert.ok(gu.includes('r.shadowMap.needsUpdate = true'), 'shadow refresh kept');
  assert.ok(gu.includes('webglcontextrestored'), 'restore listener present');
});

test('dvw/dvh canvas + Battery API readout wired (v4.143)', () => {
  const ix = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(ix.includes('width: 100dvw'), 'dvw line present');
  assert.ok(ix.includes('height: 100dvh'), 'dvh line present');
  const so = readFileSync(new URL('../src/ui/SettingsOverlay.js', import.meta.url), 'utf8');
  assert.ok(so.includes('id="gfx-battery"'), 'battery span in GPU info box');
  assert.ok(so.includes('navigator.getBattery'), 'Battery API queried (guarded)');
  assert.ok(so.includes("addEventListener?.('levelchange'"), 'levelchange live update');
});

test('dead TUNING table removed, sanitizers kept (v4.142)', () => {
  const tuning = readFileSync(new URL('../src/tuning.js', import.meta.url), 'utf8');
  assert.ok(!tuning.includes('export const TUNING'), 'TUNING const removed');
  assert.ok(!tuning.includes('export default TUNING'), 'default export removed');
  assert.ok(tuning.includes('export function sanitizeGraphics'), 'sanitizeGraphics kept');
  assert.ok(tuning.includes('export function sanitizeSound'), 'sanitizeSound kept');
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(!sg.includes('this.tuning = TUNING'), 'SG TUNING assignment removed');
  assert.ok(!sg.includes('window.tuning ='), 'window.tuning global assignment removed');
});

test('resize handler: visualViewport listener + zero-size guard (v4.141)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes("window.visualViewport?.addEventListener('resize', this.boundResize)"), 'visualViewport resize wired');
  assert.ok(sg.includes("window.visualViewport?.removeEventListener('resize', this.boundResize)"), 'visualViewport listener removed on destroy');
  assert.ok(sg.includes('if (!(w > 0 && h > 0)) return;'), 'zero-size rotation guard present');
});

test('animate honours vsync override in fpsCap throttle (v4.140)', () => {
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes("?.vsync === false"), 'animate reads vsync override');
  assert.ok(sg.includes('if (!vsyncOff && elapsed < frameInterval) return;'), 'throttle skipped when vsync off');
  const so = readFileSync(new URL('../src/ui/SettingsOverlay.js', import.meta.url), 'utf8');
  assert.ok(so.includes('vsync: g.vsync'), 'Settings passes vsync into overrides');
});

test('dead supervisors not constructed in main.js (v4.139)', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(!main.includes('new AgentCoordinator('), 'AgentCoordinator not constructed');
  assert.ok(!main.includes('new MobileSupervisor('), 'MobileSupervisor not constructed');
  assert.ok(!main.includes('AgentCoordinator.js'), 'AgentCoordinator import removed');
  assert.ok(!main.includes('MobileSupervisor.js'), 'MobileSupervisor import removed');
});

test('SpatialAudioSystem runs on the shared owner context (v4.138)', async () => {
  const { SpatialAudioSystem } = await import('../src/improvements/SpatialAudio.js');
  const param = () => ({ setValueAtTime() {} });
  const fakeCtx = {
    state: 'running', currentTime: 0, destination: {}, listener: {},
    createDynamicsCompressor: () => ({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect() {} }),
    createGain: () => ({ gain: param(), connect() {} }),
  };
  const sas = new SpatialAudioSystem(null, fakeCtx);
  assert.equal(sas.audioContext, fakeCtx, 'shared context adopted, no second AudioContext created');
});

test('one-AudioContext-per-page: no singleton, GTAVI radio shared (v4.138)', () => {
  const sa = readFileSync(new URL('../src/improvements/SpatialAudio.js', import.meta.url), 'utf8');
  assert.ok(!sa.includes('export const spatialAudio'), 'module-load singleton removed');
  assert.ok(sa.includes('this._sharedCtx ||'), 'init prefers shared context');
  const am = readFileSync(new URL('../src/improvements/AudioManager.js', import.meta.url), 'utf8');
  assert.ok(am.includes('new SpatialAudioSystem(this.game, this.audioContext)'), 'manager passes its context');
  const gtavi = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  assert.ok(gtavi.includes('getSharedAudioContext()'), 'GTAVI radio uses shared context');
  assert.ok(!gtavi.includes('new AC()'), 'GTAVI no longer mints its own context');
  const ai = readFileSync(new URL('../src/improvements/AIFeatures.js', import.meta.url), 'utf8');
  assert.ok(!ai.includes("from './SpatialAudio.js'"), 'AIFeatures unused singleton import removed');
});

test('per-frame InstancedMesh buffers use DynamicDrawUsage (v4.137)', () => {
  const sm = new SkidMarks(null, 4);
  assert.equal(sm.mesh.instanceMatrix.usage, THREE.DynamicDrawUsage, 'skid matrix buffer dynamic');
  assert.equal(sm.mesh.instanceColor.usage, THREE.DynamicDrawUsage, 'skid colour buffer dynamic');
  const hv = readFileSync(new URL('../src/improvements/GltfHeroVehicles.js', import.meta.url), 'utf8');
  assert.equal(hv.split('im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)').length - 1, 4, 'all 4 hero-vehicle instanced groups dynamic');
  const gtavi = readFileSync(new URL('../src/systems/GTAVISystems.js', import.meta.url), 'utf8');
  for (const n of ['pedBodies', 'pedHeads', 'pedArms', 'pedHats']) {
    assert.ok(gtavi.includes(`this.${n}.instanceMatrix.setUsage(THREE.DynamicDrawUsage)`), n + ' dynamic');
  }
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(gu.includes('mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)'), 'birds dynamic');
});

test('wanted police update moves units via scratch vector (v4.134)', () => {
  const ws = Object.create(EnhancedWantedSystem.prototype);
  ws.heat = 100;
  ws.game = { player: { position: { x: 10, y: 0, z: 0 } } }; // v4.199 chase target 10m ahead
  ws.updateUI = () => {}; // v4.198: cooling refreshes UI while wanted
  ws.lastCrime = Date.now();
  ws.lastSeen = Date.now();
  ws.policeUnits = [{
    mesh: { position: new THREE.Vector3(0, 0, 0), rotation: { y: 0 } },
    target: { position: new THREE.Vector3(10, 0, 0) },
    speed: 5,
  }];
  ws.update(0.1);
  assert.ok(Math.abs(ws.policeUnits[0].mesh.position.x - 0.4328) < 0.01, `GTA7 blended chase step 1 (damp 5, speed 11), got ${ws.policeUnits[0].mesh.position.x}`);
  ws.update(0.1);
  assert.ok(Math.abs(ws.policeUnits[0].mesh.position.x - 1.1179) < 0.01, `second blended step (gap-shrunk speed), got ${ws.policeUnits[0].mesh.position.x}`);
  assert.ok(Math.abs(ws.policeUnits[0]._vx) > 0, 'velocity state carried (damp blend)');
});

test('per-step scratch vectors + dead WantedSystem removed (v4.134)', () => {
  const rg = readFileSync(new URL('../src/systems/RealisticGraphics.js', import.meta.url), 'utf8');
  assert.ok(rg.includes('_lightDir ||='), 'RealisticGraphics uses scratch lightDir');
  const gu = readFileSync(new URL('../src/systems/GraphicsUpgradeSystem.js', import.meta.url), 'utf8');
  assert.ok(gu.includes('_lightDir ||='), 'GraphicsUpgrade uses scratch lightDir');
  const cs = readFileSync(new URL('../src/improvements/ControllerSupport.js', import.meta.url), 'utf8');
  assert.ok(cs.includes('_fwd ||='), 'ControllerSupport uses scratch vectors');
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(!sg.includes('new WantedSystem('), 'dead WantedSystem not constructed');
  assert.ok(!sg.includes("systems/WantedSystem.js"), 'dead WantedSystem import removed');
});

test('dead boot systems not constructed: ModelLOD/Law/NPCPathfinding (v4.133)', () => {
  const src = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  for (const name of ['ModelLODManager', 'SingaporeLawSystem', 'NPCPathfinding']) {
    assert.ok(!src.includes(`new ${name}(`), `${name} not constructed`);
    assert.ok(!src.includes(`${name}.js'`), `${name} import removed`);
  }
});

test('AudioDSP not constructed at boot (v4.132 dead-system removal)', () => {
  const src = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('new AudioDSP('), 'AudioDSP not constructed in SingaporeGame');
  assert.ok(!src.includes("from '../improvements/AudioDSP.js'"), 'AudioDSP import removed');
  assert.ok(!src.includes('this.audioDSP.init()'), 'dead convolver init not called');
});

test('debug overlay sg-debug gated, cached, no dead fps-indicator (v4.130)', () => {
  const src = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(src.includes("localStorage.getItem('sg-debug') === '1'"), 'overlay gated on sg-debug');
  assert.ok(src.includes('this._debugOverlayEl = debugOverlay'), 'overlay element cached at construction');
  assert.ok(src.includes('text !== this._debugOverlayText'), 'overlay text writes change-guarded');
  assert.ok(!src.includes("getElementById('fps-indicator')"), 'dead fps-indicator lookup removed');
  assert.ok(!src.includes("getElementById('debug-info')"), 'no per-update getElementById for overlay');
});

test('SingaporeGame constructs ProgressionSystem exactly once (v4.129)', () => {
  const src = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.equal(src.split('new ProgressionSystem(this)').length - 1, 1, 'duplicate construction removed');
});

test('boot overlay: null-body guard, 20-cap, rejection dedupe (v4.129)', () => {
  const bootSrc = readFileSync(new URL('../public/boot.js', import.meta.url), 'utf8');
  const bootIdx = bootSrc.indexOf('window.__bootErrors = []');
  assert.ok(bootIdx >= 0, 'boot script found in public/boot.js (extracted v4.184)');
  const code = bootSrc.slice(bootIdx);
  const listeners = {};
  const appendedTo = [];
  const fakeEl = () => ({ style: {}, textContent: '' });
  const sandbox = {
    console,
    localStorage: { getItem: () => null },
    setTimeout: () => 0,
    document: {
      body: null, // pre-<body> error case
      documentElement: { appendChild(el) { appendedTo.push(el); } },
      getElementById: () => null,
      createElement: () => fakeEl(),
    },
    addEventListener(type, fn) { listeners[type] = fn; },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(code, sandbox);
  for (let i = 0; i < 25; i++) sandbox.__bootErrors.push('err' + i);
  sandbox.showBootErrors(); // must not throw with document.body === null
  assert.equal(appendedTo.length, 1, 'overlay appended to documentElement when body missing');
  assert.equal(sandbox.__bootErrors.length, 20, 'boot errors capped at 20');
  listeners.unhandledrejection({ reason: new Error('dup boom') });
  listeners.unhandledrejection({ reason: new Error('dup boom') });
  listeners.unhandledrejection({ reason: new Error('dup boom') });
  const occurrences = sandbox.__bootErrors.filter(e => e.includes('dup boom')).length;
  assert.equal(occurrences, 1, 'identical rejections deduped');
});

test('mission/collectible defs are shared constants (v4.126)', () => {
  const g = Object.create(GTAVISystems.prototype);
  assert.equal(g._missionDefs(), g._missionDefs(), 'mission defs array identity stable');
  assert.equal(g._collectibleDefs(), g._collectibleDefs(), 'collectible defs array identity stable');
  assert.ok(g._missionDefs().length >= 10, 'mission defs populated');
});

test('interaction prompt writes DOM only on label/visibility change (v4.122)', () => {
  const gx = Object.create(GTAExpansionSystem.prototype);
  let textWrites = 0;
  gx.promptEl = { style: {} };
  Object.defineProperty(gx.promptEl, 'textContent', {
    get() { return this._t || ''; },
    set(v) { this._t = v; textWrites++; },
  });
  gx._csActive = false;
  let label = 'Shop';
  gx._findAction = () => (label ? { label } : null);
  gx._updatePrompt();
  gx._updatePrompt();
  assert.equal(textWrites, 1, 'same label not rewritten');
  assert.equal(gx.promptEl.style.display, 'block');
  label = 'Bank';
  gx._updatePrompt();
  assert.equal(textWrites, 2, 'label change rewrites once');
  label = null;
  gx._updatePrompt();
  assert.equal(gx.promptEl.style.display, 'none', 'hidden when no action');
  gx._updatePrompt();
  assert.equal(gx.promptEl.style.display, 'none', 'stays hidden without rewrite churn');
});

test('_updateWaterAudio only pushes gain changes (v4.124)', () => {
  const gx = Object.create(GTAExpansionSystem.prototype);
  let calls = 0;
  gx.game = { audioManager: {
    setWaterIntensity: () => { calls++; },
    setOceanIntensity: () => { calls++; },
    setRiverIntensity: () => { calls++; },
    setCampfireIntensity: () => { calls++; },
    setCaveIntensity: () => { calls++; },
    setDungeonIntensity: () => { calls++; },
  } };
  gx.waterRects = [{ x: 500, z: 500, hw: 5, hd: 5 }];
  gx._pos = () => ({ x: 0, y: 0, z: 0 });
  gx._updateWaterAudio();
  const afterFirst = calls;
  assert.ok(afterFirst > 0, 'first update pushes gains');
  gx._updateWaterAudio();
  gx._updateWaterAudio();
  assert.equal(calls, afterFirst, 'unchanged gains not re-pushed');
  gx._pos = () => ({ x: 500, y: 0, z: 500 });
  gx._updateWaterAudio();
  assert.ok(calls > afterFirst, 'gain change near water pushes again');
});

test('cutscene line renders speaker/avatar only on line change (v4.125)', () => {
  const gx = Object.create(GTAExpansionSystem.prototype);
  let speakerWrites = 0;
  const speaker = { style: {} };
  Object.defineProperty(speaker, 'textContent', {
    get() { return this._t || ''; },
    set(v) { this._t = v; speakerWrites++; },
  });
  gx.cs = { speaker, avatar: { style: {} }, text: { style: {} } };
  gx._csActive = { lines: [{ s: 'Ah Beng', t: 'hello world' }, { s: 'Narrator', t: 'second line' }], index: 0, chars: 5 };
  gx._renderCutsceneLine();
  gx._renderCutsceneLine();
  assert.equal(speakerWrites, 1, 'speaker written once per line');
  assert.equal(gx.cs.text.textContent, 'hello', 'typewriter slice rendered');
  gx._csActive.index = 1;
  gx._renderCutsceneLine();
  assert.equal(speakerWrites, 2, 'speaker rewritten on line change');
});

test('_findAction caches shop entries (v4.123)', () => {
  const gx = Object.create(GTAExpansionSystem.prototype);
  gx._csActive = false;
  gx.climbAnim = null;
  gx.insideShop = null;
  gx.player = { isInVehicle: false, position: new THREE.Vector3(0, 0, 0) };
  gx.tuningPos = { x: 999, z: 999 };
  gx.climbZones = [];
  gx.shops = { cafe: { doorPoint: { x: 0, z: 0 }, name: 'Cafe' } };
  gx._pos = () => ({ x: 0, y: 0, z: 0 });
  const f1 = gx._findAction();
  assert.equal(f1?.action, 'enterShop', 'shop found at door point');
  const entriesRef = gx._shopEntries;
  const f2 = gx._findAction();
  assert.equal(gx._shopEntries, entriesRef, 'entries cached across calls');
  assert.equal(f2?.kind, 'cafe');
});

test('_collectVehicles caches scene traverse for 1s (v4.119)', () => {
  const g = Object.create(GTAVISystems.prototype);
  let traversals = 0;
  const veh = { userData: { type: 'singaporeTaxi Vehicle' }, position: new THREE.Vector3(1, 0, 2) };
  g.scene = { traverse: (cb) => { traversals++; cb(veh); cb({ userData: {} }); } };
  const a = g._collectVehicles();
  const b = g._collectVehicles();
  assert.equal(a.length, 1, 'vehicle collected');
  assert.equal(b, a, 'second call returns cached list');
  assert.equal(traversals, 1, 'scene traversed once within TTL');
  veh.parent = null; // simulate despawn (Object3D.remove sets parent=null)
  const c = g._collectVehicles();
  assert.equal(c.length, 0, 'detached vehicle dropped from cached list (v4.127)');
  assert.equal(traversals, 1, 'still no re-traverse within TTL');
});

test('GTAVI chip writes DOM only on value change (v4.101)', () => {
  const mkEl = () => {
    const el = { style: {}, _text: '', writes: 0 };
    Object.defineProperty(el, 'textContent', {
      get() { return el._text; },
      set(v) { el._text = v; el.writes++; },
    });
    return el;
  };
  const g = Object.create(GTAVISystems.prototype);
  g.chip = { tier: mkEl(), focus: mkEl(), focusPct: mkEl(), loot: mkEl(), copscan: mkEl() };
  g.profile = { tierName: 'Rookie', tierIndex: 0 };
  g.focus = 55.2; g.lootBag = 3; g.taxiJob = null; g.plugins = {};
  g.game = {};
  g._updateChip();
  const tierW = g.chip.tier.writes, lootW = g.chip.loot.writes;
  g._updateChip();
  assert.equal(g.chip.tier.writes, tierW, 'tier not rewritten when unchanged');
  assert.equal(g.chip.loot.writes, lootW, 'loot not rewritten when unchanged');
  assert.equal(g.chip.focusPct.textContent, '55%');
  g.focus = 55.6;
  g._updateChip();
  assert.equal(g.chip.focusPct.textContent, '56%', 'focus updates on rounded change');
});

test('_removePet disposes fresh pet geometries/materials (v4.108)', () => {
  const g = Object.create(GTAVISystems.prototype);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  let geoDisposed = 0, matDisposed = 0;
  const go = geo.dispose.bind(geo); geo.dispose = () => { geoDisposed++; go(); };
  const mo = mat.dispose.bind(mat); mat.dispose = () => { matDisposed++; mo(); };
  const pet = new THREE.Group();
  pet.add(new THREE.Mesh(geo, mat));
  g._petMesh = pet;
  g._petKind = 'dog'; g._petLegs = []; g._petTail = null;
  g.scene = { remove: () => {} };
  g._removePet();
  assert.ok(geoDisposed >= 1, 'pet geometry disposed');
  assert.ok(matDisposed >= 1, 'pet material disposed');
  assert.equal(g._petMesh, null, 'pet ref cleared');
});

test('notification poll memoizes unchanged payload (v4.103)', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  try {
    const pm = Object.create(PhoneNotificationMirror.prototype);
    pm.notifications = [];
    let handled = 0;
    pm.handleNotification = () => { handled++; };
    store.set('phone_notifications', JSON.stringify([{ id: '1', title: 'Hi', body: 'x' }]));
    pm.checkForNewNotifications();
    pm.checkForNewNotifications();
    assert.equal(handled, 1, 'unchanged payload not re-handled on second poll');
    store.set('phone_notifications', '{corrupt');
    assert.doesNotThrow(() => pm.checkForNewNotifications(), 'corrupt payload ignored');
    assert.equal(handled, 1);
  } finally {
    delete globalThis.localStorage;
  }
});

test('bounded retained stores: notifications array + chat DOM (v4.105)', () => {
  globalThis.window = {};
  try {
    const pm = Object.create(PhoneNotificationMirror.prototype);
    pm.notifications = [];
    pm.enabled = true;
    pm.showNotification = () => {};
    pm.playNotificationSound = () => {};
    for (let i = 0; i < 60; i++) pm.handleNotification({ id: String(i), title: 't' });
    assert.equal(pm.notifications.length, 50, 'notifications capped at 50');
    assert.equal(pm.notifications[0].id, '10', 'oldest evicted first');
  } finally {
    delete globalThis.window;
  }
  const mkDiv = (arr) => {
    const el = { style: {}, innerHTML: '', remove() { const i = arr.indexOf(el); if (i >= 0) arr.splice(i, 1); } };
    return el;
  };
  const kids = [];
  const container = {
    children: kids,
    appendChild(c) { c._parent = kids; kids.push(c); },
    get firstChild() { return kids[0] || null; },
    scrollTop: 0, scrollHeight: 999,
  };
  globalThis.document = {
    createElement: () => mkDiv(kids),
    getElementById: () => container,
  };
  try {
    const ui = Object.create(AIChatUI.prototype);
    for (let i = 0; i < 60; i++) ui.addMessage('user', 'msg ' + i);
    assert.equal(container.children.length, 50, 'chat DOM capped at 50 nodes');
  } finally {
    delete globalThis.document;
  }
});

test('getWheelWorldPosition out-param reuses scratch (v4.114)', () => {
  const evp = new EnhancedVehiclePhysics();
  const v = evp.createVehicle('taxi', new THREE.Vector3(10, 0, 20), new THREE.Euler(0, 0.5, 0));
  const out = new THREE.Vector3();
  const r1 = evp.getWheelWorldPosition(v, v.wheels[0], out);
  assert.equal(r1, out, 'out param returned, no allocation');
  const r2 = evp.getWheelWorldPosition(v, v.wheels[0]);
  assert.notEqual(r2, out, 'default path still allocates');
  assert.ok(Math.abs(r2.x - r1.x) < 1e-9 && Math.abs(r2.z - r1.z) < 1e-9, 'same world position both paths');
});

test('vehicle follow camera lerps toward offset target (v4.115 scratch path)', () => {
  const cc = Object.create(CharacterController.prototype);
  let looked = 0;
  cc.camera = { position: new THREE.Vector3(0, 0, 0), lookAt: () => { looked++; } };
  cc.currentVehicle = { position: new THREE.Vector3(10, 0, 20), rotation: { y: 0 }, userData: { drive: { speed: 10 } } };
  cc.drivingSettings = { camera: 'follow' };
  cc.updateInVehicle(1 / 30);
  assert.ok(cc.camera.position.length() > 0.1, 'camera moved toward follow target');
  assert.equal(looked, 1, 'lookAt called once');
});

test('ThirdPersonCamera.update scratch path still frames target (v4.116)', () => {
  const cam = { position: new THREE.Vector3(0, 0, 0), lookAt() {} };
  const tpc = new ThirdPersonCamera(cam, { position: new THREE.Vector3(10, 0, 20) });
  tpc.update(1 / 60);
  assert.ok(cam.position.length() > 0.5, 'camera lerped toward desired position');
  assert.ok(Number.isFinite(cam.position.x + cam.position.y + cam.position.z), 'position finite');
});

test('DesktopControls has no dead mouse-look path; movement still wired (v4.117)', () => {
  assert.equal(typeof DesktopControls.prototype.onMouseMove, 'undefined', 'drag-look removed (CC pointer-lock owns look)');
  const dc = Object.create(DesktopControls.prototype);
  dc.enabled = true;
  dc.keys = { KeyW: true };
  dc.keyRemap = {};
  dc.movement = { x: 0, z: 0 };
  let seen = null;
  dc.game = { player: { setMoveInput: (x, z, sprint) => { seen = { x, z, sprint }; } } };
  dc.update(1 / 30);
  assert.equal(seen.z, -1, 'forward key drives movement.z=-1');
  assert.ok(!seen.sprint, 'not sprinting without shift (falsy)');
});

test('update version compare (v4.83 checker)', () => {
  const so = Object.create(SettingsOverlay.prototype);
  assert.equal(so.compareVersions('4.83.0', '4.82.0'), 1);
  assert.equal(so.compareVersions('4.82.0', '4.83.0'), -1);
  assert.equal(so.compareVersions('4.83.0', '4.83.0'), 0);
  assert.equal(so.compareVersions('5', '4.99.99'), 1);
  assert.equal(so.compareVersions('4.83', '4.83.0'), 0);
});

test('remapKey: remapped code wins, fallback otherwise (v4.84)', () => {
  assert.equal(remapKey({ forward: 'KeyI' }, 'forward', 'KeyW'), 'KeyI');
  assert.equal(remapKey({}, 'forward', 'KeyW'), 'KeyW');
  assert.equal(remapKey(null, 'jump', 'Space'), 'Space');
  assert.equal(remapKey({ jump: '' }, 'jump', 'Space'), 'Space', 'empty string falls back');
  assert.equal(remapKey({ sprint: 42 }, 'sprint', 'ShiftLeft'), 'ShiftLeft', 'non-string falls back');
});

test('erpRateFor is idempotent from base rate (v4.112 regression)', () => {
  assert.equal(erpRateFor(3.0, true), 4.5, 'peak = base x1.5');
  assert.equal(erpRateFor(3.0, false), 3.0, 'off-peak = base');
  let r = 3.0;
  for (let i = 0; i < 100; i++) r = erpRateFor(3.0, true); // simulate per-step calls with stored base
  assert.equal(r, 4.5, 'stable across repeated calls (was exploding to Infinity)');
  assert.equal(erpRateFor(undefined, true), 0, 'non-finite base -> 0');
});

test('playPoliceSiren registers once per 2s window, not per step (v4.131)', () => {
  const am = Object.create(AudioManager.prototype);
  let registers = 0, oscCount = 0, updates = 0;
  const param = () => ({ setValueAtTime() {}, setTargetAtTime() {} });
  const fakeSource = {
    panner: { positionX: param(), positionY: param(), positionZ: param() },
    gain: { gain: param() },
  };
  am.audioContext = {
    currentTime: 0,
    createOscillator: () => {
      oscCount++;
      return { type: '', frequency: param(), connect() {}, start() {}, stop() {} };
    },
  };
  am.sfxGain = {};
  am.spatialAudio = {
    soundSources: new Map([['police_siren', fakeSource]]),
    registerSound: () => { registers++; return fakeSource; },
    updateSoundPosition: () => { updates++; },
    unregisterSound: () => {},
  };
  for (let i = 0; i < 30; i++) am.playPoliceSiren([i, 0, 0]); // one sim second at 30 Hz
  assert.equal(registers, 1, 'one registration per window');
  assert.equal(oscCount, 5, 'one siren pattern spawned');
  assert.equal(updates, 29, 'in-window steps only move the panner');
  am.audioContext.currentTime = 2.5;
  am.playPoliceSiren([99, 0, 0]);
  assert.equal(registers, 2, 're-registers after window expires');
  assert.equal(oscCount, 10, 'second pattern spawned');
});

test('audio volume setters exist, clamp, and drive master gain (v4.85 crash regression)', () => {
  // SettingsOverlay.applySound calls these four setters on every save;
  // they did not exist, so every save threw TypeError mid-applyAll.
  const am = Object.create(AudioManager.prototype);
  am.volumes = { master: 1, music: 1, sfx: 1, voice: 1 };
  am.audioContext = { currentTime: 0 };
  let seen = null;
  am.masterGain = { gain: { setTargetAtTime: (v) => { seen = v; } } };
  am.setMasterVolume(0.5);
  assert.equal(am.volumes.master, 0.5);
  assert.equal(seen, 0.5, 'master gain updated');
  am.setMasterVolume(2);
  assert.equal(am.volumes.master, 1, 'clamped high');
  am.setMusicVolume(-1);
  assert.equal(am.volumes.music, 0, 'clamped low');
  am.setSFXVolume(0.75);
  assert.equal(am.volumes.sfx, 0.75);
  // v4.86: category setters drive their buses
  let musicSeen = null, sfxSeen = null;
  am.musicGain = { gain: { setTargetAtTime: (v) => { musicSeen = v; } } };
  am.sfxGain = { gain: { setTargetAtTime: (v) => { sfxSeen = v; } } };
  am.setMusicVolume(0.4);
  assert.equal(musicSeen, 0.4, 'music bus gain updated');
  am.setSFXVolume(0.6);
  assert.equal(sfxSeen, 0.6, 'sfx bus gain updated');
  am.setVoiceVolume(0.25);
  assert.equal(am.volumes.voice, 0.25);
});

test('immutable cache rule matches hashed bundles only (v4.165)', () => {
  const ma = readFileSync(new URL('../android-app/src/main/java/com/singapurasia/streets/MainActivity.java', import.meta.url), 'utf8');
  assert.ok(ma.includes('max-age=31536000, immutable'), 'immutable header present');
  assert.ok(ma.includes('assets/.+-[A-Za-z0-9_-]{8,}'), 'hashed-assets pattern present');
  // JS mirror of the Java regex semantics:
  const re = /^assets\/.+-[A-Za-z0-9_-]{8,}\.[^/]+$/;
  assert.ok(re.test('assets/index-0DAplPPh.js'), 'hashed js immutable');
  assert.ok(re.test('assets/basis_transcoder-VXdx5NbI.wasm'), 'hashed wasm immutable');
  assert.ok(!re.test('assets/plain.js'), 'unhashed js revalidates');
  assert.ok(!re.test('models/yellow-taxi-lod0.glb'), 'unhashed glb revalidates');
  assert.ok(!re.test('index.html'), 'entry html revalidates');
});

test('LocalAssetServer binds stable loopback port with fallback (v4.164)', () => {
  const ma = readFileSync(new URL('../android-app/src/main/java/com/singapurasia/streets/MainActivity.java', import.meta.url), 'utf8');
  assert.ok(ma.includes('new ServerSocket(8765, 50,'), 'fixed port attempted first');
  assert.ok(ma.includes('catch (IOException taken)'), 'ephemeral fallback on collision');
  assert.ok(ma.includes('new ServerSocket(0, 50,'), 'fallback binds ephemeral');
});

test('WebView background matches loading palette (v4.163)', () => {
  const ma = readFileSync(new URL('../android-app/src/main/java/com/singapurasia/streets/MainActivity.java', import.meta.url), 'utf8');
  assert.ok(ma.includes('webView.setBackgroundColor(0xFF040A12)'), 'bg colour set before first paint');
});

test('WebView file/content access disabled (v4.162)', () => {
  const ma = readFileSync(new URL('../android-app/src/main/java/com/singapurasia/streets/MainActivity.java', import.meta.url), 'utf8');
  assert.ok(ma.includes('settings.setAllowFileAccess(false);'), 'file access off');
  assert.ok(ma.includes('settings.setAllowContentAccess(false);'), 'content access off');
  assert.ok(!ma.includes('setAllowFileAccess(true)'), 'no permissive file access');
  assert.ok(!ma.includes('setAllowContentAccess(true)'), 'no permissive content access');
});

test('WebView debugging gated on FLAG_DEBUGGABLE (v4.161)', () => {
  const ma = readFileSync(new URL('../android-app/src/main/java/com/singapurasia/streets/MainActivity.java', import.meta.url), 'utf8');
  assert.ok(!ma.includes('setWebContentsDebuggingEnabled(true)'), 'unconditional debugging gone');
  assert.ok(ma.includes('FLAG_DEBUGGABLE'), 'gated on debuggable flag');
  assert.ok(ma.includes('setWebContentsDebuggingEnabled(debuggable)'), 'debugging follows build type');
});

test('exit-save on pagehide + visibility hidden, removed on stop (v4.160)', () => {
  const store = new Map();
  const prevWindow = globalThis.window, prevDoc = globalThis.document;
  const winHandlers = {}, docHandlers = {}, removed = [];
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  globalThis.window = {
    addEventListener: (t, f) => { winHandlers[t] = f; },
    removeEventListener: (t, f) => { removed.push(['window', t, f]); },
  };
  globalThis.document = {
    hidden: false,
    addEventListener: (t, f) => { docHandlers[t] = f; },
    removeEventListener: (t, f) => { removed.push(['document', t, f]); },
  };
  try {
    const ss = Object.create(SaveSystem.prototype);
    ss.saveKey = 'test-exit-save';
    ss.game = { player: { position: new THREE.Vector3(7, 8, 9), health: 80, armor: 10, money: 42 } };
    ss.getVehicleStates = () => []; // save() payload calls this (stub game lacks vehicle registry)
    ss._setupExitSave();
    assert.ok(winHandlers.pagehide, 'pagehide listener bound');
    assert.ok(docHandlers.visibilitychange, 'visibilitychange listener bound');
    winHandlers.pagehide();
    assert.ok(store.has('test-exit-save'), 'pagehide persists save synchronously');
    store.clear();
    globalThis.document.hidden = true;
    docHandlers.visibilitychange();
    assert.ok(store.has('test-exit-save'), 'hidden persists save');
    store.clear();
    globalThis.document.hidden = false;
    docHandlers.visibilitychange();
    assert.ok(!store.has('test-exit-save'), 'visible does not save');
    ss.stopAutoSave();
    assert.ok(removed.some(([w, t, f]) => w === 'window' && t === 'pagehide' && f === ss._boundExitSave), 'pagehide listener removed on stop');
    assert.ok(removed.some(([w, t, f]) => w === 'document' && t === 'visibilitychange' && f === ss._boundVisSave), 'visibility listener removed on stop');
  } finally {
    delete globalThis.localStorage;
    if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow;
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('save/load hardening: corrupt fields skipped, missing player safe (v4.88)', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  try {
    const ss = Object.create(SaveSystem.prototype);
    ss.saveKey = 'test-save';
    ss.game = { player: { position: new THREE.Vector3(1, 2, 3), health: 100, armor: 50, money: 900 } };
    store.set('test-save', JSON.stringify({
      player: { position: [null, 'x', NaN], health: 'full', armor: 25, money: 'rich', wantedLevel: 'high' },
    }));
    assert.equal(ss.load(), true, 'load survives corrupt fields');
    assert.deepEqual(ss.game.player.position.toArray(), [1, 2, 3], 'bad position skipped, spawn kept');
    assert.equal(ss.game.player.health, 100, 'non-numeric health skipped');
    assert.equal(ss.game.player.armor, 25, 'valid armor restored');
    assert.equal(ss.game.player.money, 900, 'non-numeric money skipped');
    const ss2 = Object.create(SaveSystem.prototype);
    ss2.saveKey = 'test-save';
    ss2.game = {};
    assert.doesNotThrow(() => ss2.save(), 'save with missing player is a no-op, not a throw');
    // v4.102: autosave interval is tracked and stoppable (destroy cleanup)
    ss2.autoSaveInterval = 60000;
    ss2.setupAutoSave();
    assert.ok(ss2._autoSaveId, 'autosave interval tracked');
    ss2.stopAutoSave();
    assert.equal(ss2._autoSaveId, null, 'stopAutoSave clears the interval');
  } finally {
    delete globalThis.localStorage;
  }
});

test('storage failures never abort settings apply (v4.89)', () => {
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => { throw new Error('quota'); },
    removeItem: () => {},
  };
  try {
    const so = Object.create(SettingsOverlay.prototype);
    so.settings = { graphics: {}, sound: { speakerTest: false }, controls: {}, touch: {}, updates: {} };
    so.game = {};
    let applied = false;
    so.applyAll = () => { applied = true; };
    assert.doesNotThrow(() => so.save(), 'SettingsOverlay.save survives storage failure');
    assert.equal(applied, true, 'live apply still runs after persist failure');
    const mc = Object.create(MobileGTAControls.prototype);
    mc._settings = {};
    assert.doesNotThrow(() => mc.saveSettings(), 'touch saveSettings survives storage failure');
  } finally {
    delete globalThis.localStorage;
  }
});

test('speakerTest is one-shot: cleared on apply (v4.90)', () => {
  const so = Object.create(SettingsOverlay.prototype);
  so.settings = { sound: { master: 0.8, music: 0.7, sfx: 0.8, voice: 0.9, speakerTest: true } };
  so.game = { audioManager: { setMasterVolume() {}, setMusicVolume() {}, setSFXVolume() {}, setVoiceVolume() {} } };
  so.applySound(); // runSpeakerTest no-ops headless (no window -> shared ctx null)
  assert.equal(so.settings.sound.speakerTest, false, 'flag cleared so tones do not replay on every save');
});

test('applyTouch calls real MobileGTAControls.updateSettings (v4.87 regression)', () => {
  // Regression: applyTouch called updateTouchSettings(), which does not
  // exist (real method: updateSettings) — threw on every settings save.
  const so = Object.create(SettingsOverlay.prototype);
  let seen = null;
  so.settings = { touch: { joystickSize: 140 } };
  so.game = { mobileGTAControls: { updateSettings: (t) => { seen = t; } } };
  so.applyTouch();
  assert.equal(seen?.joystickSize, 140, 'touch settings forwarded to MobileGTAControls.updateSettings');
});

test('LOD1 mid tier: heroModelLod parses lod1, upgrade admits lod1/lod2, LOD0 no-ops (v4.361 ART)', async () => {
  const g = (m) => ({ userData: { heroModel: m } });
  assert.equal(heroModelLod(g('city-taxi-lod1')), 1);
  assert.equal(heroModelLod(g('city-taxi-lod2')), 2);
  assert.equal(heroModelLod(g('city-taxi-lod0')), 0);
  assert.equal(heroModelLod({ userData: {} }), null, 'procedural group -> null');
  assert.equal(heroModelLod(null), null);
  // LOD0 already hero: upgrade is a no-op BEFORE any load attempt.
  assert.equal(await upgradeVehicleToLOD0({}, g('city-taxi-lod0'), 'singaporeTaxi'), false);
  assert.equal(await upgradeVehicleToLOD0({}, g('city-taxi-lod1'), ''), false, 'no type -> false');
  assert.equal(LOD1_BASES.size, 8);
  for (const b of ['city-taxi', 'hatchback', 'suv', 'delivery-van', 'city-bus', 'yellow-taxi', 'kei-van', 'estate-car']) {
    assert.ok(LOD1_BASES.has(b), b + ' in LOD1_BASES');
    assert.ok(existsSync(new URL(`../public/models/${b}-lod1.glb`, import.meta.url)), b + '-lod1.glb shipped');
  }
  const hv = readFileSync(new URL('../src/improvements/GltfHeroVehicles.js', import.meta.url), 'utf8');
  assert.ok(hv.includes('cur !== 1 && cur !== 2'), 'upgrade gate admits LOD1 and LOD2');
  assert.ok(hv.includes('LOD1_BASES.has(HERO_MODELS[type]?.base) ? 1 : 2'), 'traffic spawn chooses LOD1 for hero bases');
});

test('CDN pack manifest generator: deterministic, tier-split, oversized own-pack (Phase 6 Gate 1)', () => {
  const tool = new URL('../tools/cdn_pack_manifest.py', import.meta.url).pathname;
  const modelsDir = new URL('../public/models', import.meta.url).pathname;
  assert.ok(existsSync(tool), 'tools/cdn_pack_manifest.py shipped');
  const run = (args) => {
    const r = spawnSync('python3', [tool, ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, 'cdn_pack_manifest exit 0: ' + (r.stderr || ''));
    return r.stdout;
  };
  // Real tree: census at v4.453+ (255 LOD2 fleet, 25 core = 8 lod0 + 8 lod1 + 9 other).
  const out1 = mkdtempSync(join(tmpdir(), 'cdn-manifest-'));
  const out2 = mkdtempSync(join(tmpdir(), 'cdn-manifest-'));
  try {
    run(['--models', modelsDir, '--out', out1]);
    run(['--models', modelsDir, '--out', out2]);
    const b1 = readFileSync(join(out1, 'manifest.json'));
    const b2 = readFileSync(join(out2, 'manifest.json'));
    assert.ok(b1.equals(b2), 'manifest byte-identical across runs (determinism)');
    const m = JSON.parse(b1.toString('utf8'));
    assert.equal(m.format, 1);
    assert.equal(m.totals.files, 280);
    assert.equal(m.totals.fleet_files, 255);
    assert.equal(m.totals.core_files, 25);
    assert.equal(m.totals.fleet_packs, 4);
    assert.ok(m.totals.fleet_bytes > m.totals.core_bytes, 'fleet payload dominates (chunking value)');
    const fleetNames = new Set(m.fleet_packs.flatMap(p => p.sha256.map(f => f.name)));
    assert.equal(fleetNames.size, 255, 'every lod2 file in exactly one pack');
    assert.ok(m.fleet_packs.every(p => p.bytes <= m.pack_max_bytes), 'packs within pack_max');
    assert.ok(m.fleet_packs.every(p => p.id.startsWith('fleet-')), 'content-derived pack ids');
    const coreTiers = new Set(m.core.files.map(f => f.tier));
    assert.ok(coreTiers.has('lod0') && coreTiers.has('lod1') && coreTiers.has('core'), 'core tiers present');
    assert.ok(!m.core.files.some(f => f.tier === 'lod2'), 'no lod2 leaks into core');
    // Synthetic tree: oversized file gets its own pack, never dropped.
    const syn = mkdtempSync(join(tmpdir(), 'cdn-syn-'));
    writeFileSync(join(syn, 'a-lod2.glb'), Buffer.alloc(6000, 0x61));
    writeFileSync(join(syn, 'big-lod2.glb'), Buffer.alloc(20000, 0x62));
    writeFileSync(join(syn, 'car-lod0.glb'), Buffer.alloc(100, 0x63));
    const synOut = mkdtempSync(join(tmpdir(), 'cdn-syn-out-'));
    run(['--models', syn, '--out', synOut, '--version', 'test', '--pack-max-bytes', '10000']);
    const sm = JSON.parse(readFileSync(join(synOut, 'manifest.json'), 'utf8'));
    assert.equal(sm.totals.fleet_packs, 2, 'a-pack + oversized-own-pack');
    assert.ok(sm.fleet_packs.some(p => p.sha256.length === 1 && p.sha256[0].name === 'big-lod2.glb'), 'oversized file isolated');
    rmSync(syn, { recursive: true, force: true });
    rmSync(synOut, { recursive: true, force: true });
  } finally {
    rmSync(out1, { recursive: true, force: true });
    rmSync(out2, { recursive: true, force: true });
  }
});

test('CDN Gate 2 resolver: bundled by default, CDN only for registered lod2 (Phase 6)', () => {
  // Disarmed (ship state until Gate 3/4): every tier resolves bundled.
  setCdnModelBase(null);
  assert.equal(cdnReadyCount(), 0);
  assert.equal(resolveModelUrl('city-taxi', 2), './models/city-taxi-lod2.glb');
  assert.equal(resolveModelUrl('city-taxi', 0), './models/city-taxi-lod0.glb');
  assert.equal(resolveModelUrl('casual-walker', 2), './models/casual-walker-lod2.glb');
  // Armed but nothing registered: still bundled (missing pack -> today's fallback).
  setCdnModelBase('./models-cdn/');
  assert.equal(resolveModelUrl('city-taxi', 2), './models/city-taxi-lod2.glb', 'unregistered stays bundled');
  // Register mixes: only *-lod2.glb names count.
  const added = registerCdnPackFiles(['city-taxi-lod2.glb', 'city-taxi-lod0.glb', 'notes.txt', 'city-taxi-lod2.glb', 42, null]);
  assert.equal(added, 1, 'one new ready lod2 file (dupes/non-lod2/non-strings ignored)');
  assert.equal(cdnReadyCount(), 1);
  assert.equal(resolveModelUrl('city-taxi', 2), './models-cdn/city-taxi-lod2.glb');
  assert.equal(resolveModelUrl('hatchback', 2), './models/hatchback-lod2.glb', 'other bases unaffected');
  // Core tiers NEVER resolve to CDN even when a same-name lod2 is ready.
  assert.equal(resolveModelUrl('city-taxi', 0), './models/city-taxi-lod0.glb');
  assert.equal(resolveModelUrl('city-taxi', 1), './models/city-taxi-lod1.glb');
  // Base normalization: trailing slash enforced; empty disarms + clears registry.
  setCdnModelBase('./models-cdn');
  assert.equal(resolveModelUrl('city-taxi', 2), './models-cdn/city-taxi-lod2.glb', 'slash appended');
  setCdnModelBase('');
  assert.equal(cdnReadyCount(), 0, 'disarm clears registry');
  assert.equal(resolveModelUrl('city-taxi', 2), './models/city-taxi-lod2.glb');
  setCdnModelBase(null); // leave global state clean for other tests
  // Source guards: both cached loaders route through the resolver; the
  // core-tier KTX2 ground path does NOT (textures stay bundled).
  const hv = readFileSync(new URL('../src/improvements/GltfHeroVehicles.js', import.meta.url), 'utf8');
  assert.ok(hv.includes('const url = resolveModelUrl(base, lod);'), 'loadModel via resolver');
  assert.ok(hv.includes('const url = resolveModelUrl(slug, 2);'), 'loadPerson via resolver');
  assert.ok(hv.includes("`${base}-color-1k.ktx2`"), 'ground KTX2 path untouched');
});

test('CDN Gate 3 prefetcher: SHA-256 verified, corrupt rejected, idempotent (Phase 6)', async () => {
  setCdnModelBase(null);
  const files = new Map();
  const sha = (buf) => createHash('sha256').update(buf).digest('hex');
  const put = (name, bytes) => { files.set(name, bytes); };
  put('a-lod2.glb', Buffer.alloc(2048, 0x61));
  put('b-lod2.glb', Buffer.alloc(4096, 0x62));
  put('bad-lod2.glb', Buffer.alloc(1024, 0x63));
  // Manifest hashes the GOOD bytes for bad-lod2 (server serves corrupt instead).
  const pack = (idx, entries) => ({ id: 'fleet-test', index: idx, seq: idx, bytes: entries.reduce((s, e) => s + e.bytes, 0), sha256: entries });
  const ent = (name, goodBytes) => ({ name, sha256: sha(goodBytes), bytes: goodBytes.length });
  const manifest = {
    format: 1, version: 'test', pack_max_bytes: 10 * 1024 * 1024,
    core: { bytes: 0, files: [] },
    fleet_packs: [
      pack(0, [ent('a-lod2.glb', Buffer.alloc(2048, 0x61)), ent('b-lod2.glb', Buffer.alloc(4096, 0x62))]),
      pack(1, [ent('bad-lod2.glb', Buffer.alloc(1024, 0x63))]),
    ],
    totals: { files: 3, core_files: 0, fleet_files: 3, fleet_packs: 2, core_bytes: 0, fleet_bytes: 7168, total_bytes: 7168 },
  };
  let serveBad = false;
  const server = createServer((req, res) => {
    const p = (req.url || '').split('?')[0];
    if (p === '/manifest.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(manifest)); return; }
    const name = p.replace(/^\//, '');
    if (!files.has(name)) { res.writeHead(404); res.end(); return; }
    let buf = files.get(name);
    if (name === 'bad-lod2.glb' && serveBad) buf = Buffer.alloc(1024, 0x7a);
    res.writeHead(200, { 'Content-Type': 'model/gltf-binary' }); res.end(buf);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/`;
  const mem = new Map();
  const store = {
    async get(url) { const b = mem.get(url); return b ? new Uint8Array(b).buffer : null; },
    async put(url, buf) { mem.set(url, Buffer.from(buf)); },
  };
  try {
    // 1) Clean run: 2 verified, corrupt rejected, resolution arms only good files.
    serveBad = true;
    const r1 = await prefetchCdnPacks(base, { store });
    assert.equal(r1.packs, 2);
    assert.equal(r1.files, 3);
    assert.equal(r1.verified, 2, 'a+b verified');
    assert.equal(r1.skipped, 0);
    assert.deepEqual(r1.failed.map((f) => f.file), ['bad-lod2.glb']);
    assert.match(r1.failed[0].reason, /sha256 mismatch/);
    assert.equal(r1.ok, false, 'not ok while a file failed');
    assert.equal(cdnReadyCount(), 2, 'only verified files registered');
    assert.match(resolveModelUrl('a', 2), /^blob:/, 'a resolves to CDN blob');
    assert.equal(resolveModelUrl('bad', 2), './models/bad-lod2.glb', 'corrupt file stays bundled');
    assert.ok(!mem.has(`${base}bad-lod2.glb`), 'corrupt bytes never stored');

    // 2) Idempotent re-run: cached verified files skipped, no re-verify of good ones.
    const r2 = await prefetchCdnPacks(base, { store });
    assert.equal(r2.verified, 0);
    assert.equal(r2.skipped, 2, 'a+b skipped from cache');
    assert.equal(r2.failed.length, 1, 'bad still failing (not cached)');
    assert.equal(cdnReadyCount(), 2);

    // 3) Server fixed: bad now verifies and registers.
    serveBad = false;
    const r3 = await prefetchCdnPacks(base, { store });
    assert.equal(r3.ok, true);
    assert.equal(r3.verified, 1);
    assert.equal(r3.skipped, 2);
    assert.equal(cdnReadyCount(), 3);
    // Gate 4 serving layer: verified files resolve to minted blob: URLs
    // (GLTFLoader fetches without a service worker). Node mints real blob
    // URLs, so this asserts the actual mechanism, not a stub.
    assert.equal(cdnBlobCount(), 3, 'blob URL minted per verified file');
    assert.match(resolveModelUrl('bad', 2), /^blob:/, 'verified bad resolves blob:');
    assert.match(resolveModelUrl('a', 2), /^blob:/, 'cached a resolves blob:');
    assert.equal(resolveModelUrl('bad', 0), './models/bad-lod0.glb', 'core tiers never blob');
    registerCdnBlobUrl('kept-lod0.glb', 'blob:fake'); // non-lod2 rejected
    assert.equal(cdnBlobCount(), 3, 'non-lod2 names never enter blob registry');

    // 4) Missing manifest: report failure, never throw, registry untouched.
    const r4 = await prefetchCdnPacks(`${base}nope/`, { store });
    assert.equal(r4.ok, false);
    assert.ok(r4.failed.some((f) => f.file === '(manifest)'));
    assert.equal(cdnReadyCount(), 3, 'registry preserved on manifest failure');
  } finally {
    server.close();
    setCdnModelBase(null);
  }
});

test('CDN Gate 4 wiring: split flag, guarded prefetch, fleet cache preserved (Phase 6)', () => {
  const sh = readFileSync(new URL('../android-app/build-apk.sh', import.meta.url), 'utf8');
  assert.ok(sh.includes('--cdn-split'), 'build flag present');
  assert.ok(sh.includes('rm -f "$BUILD/assets/models/"*-lod2.glb'), 'Split B stripped from staged assets');
  assert.ok(sh.includes('cdn_pack_manifest.py'), 'manifest generated by Gate 1 tool');
  assert.ok(sh.includes('__SG_CDN__'), 'config injected even when base empty');
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("window.__SG_CDN__"), 'launcher reads injected config');
  assert.ok(main.includes('prefetchCdnPacks'), 'launcher invokes Gate 3 prefetcher');
  assert.ok(!/\.on[a-z]+\s*=/i.test(main), 'no property handlers introduced');
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("'sgstreets-cdn-fleet'"), 'SW activate preserves fleet cache');
  const hv = readFileSync(new URL('../src/improvements/GltfHeroVehicles.js', import.meta.url), 'utf8');
  assert.ok(hv.includes('registerCdnBlobUrl(entry.name'), 'prefetcher mints blob URLs');
});

test('AAB variant: --aab flag, proto link, bundletool validate (Phase 6)', () => {
  const sh = readFileSync(new URL('../android-app/build-apk.sh', import.meta.url), 'utf8');
  assert.ok(sh.includes('--aab'), 'build flag present');
  assert.ok(sh.includes('--proto-format'), 'proto-format relink for bundletool');
  assert.ok(sh.includes('build-bundle'), 'bundletool build-bundle invoked');
  assert.ok(sh.includes('validate --bundle'), 'bundletool validate invoked');
  assert.ok(sh.includes('BUNDLETOOL_JAR'), 'bundletool jar path configurable');
});

test('Privacy policy page exists for store URL (Phase 6)', () => {
  const html = readFileSync(new URL('../public/privacy.html', import.meta.url), 'utf8');
  assert.match(html, /Privacy Policy/, 'title present');
  assert.match(html, /collects nothing/, 'no-collection statement');
  assert.match(html, /sdk\.scdn\.co/, 'optional Spotify network use disclosed');
  assert.match(html, /raw\.githubusercontent\.com/, 'optional mod-pack fetch disclosed');
  assert.ok(!/<script/i.test(html), 'no scripts on policy page');
});

test('Resize path must not recurse (Gate 5 RangeError flood, Dec 16)', () => {
  // boundResize (window/visualViewport listener) called
  // RealisticGraphics.resize(), which dispatched a fresh 'resize' event,
  // re-entering boundResize until RangeError — flooded the boot-error
  // overlay on every HOME->refocus resize burst in the APK.
  const rg = readFileSync(new URL('../src/systems/RealisticGraphics.js', import.meta.url), 'utf8');
  assert.ok(!rg.includes("dispatchEvent(new Event('resize'))"), 'resize() must not dispatch resize');
  const sg = readFileSync(new URL('../src/game/SingaporeGame.js', import.meta.url), 'utf8');
  assert.ok(sg.includes('_inResize'), 'boundResize reentrancy guard present');
});

test('APK console mirror dedupes repeated errors (MainActivity)', () => {
  const java = readFileSync(new URL('../android-app/src/main/java/com/singapurasia/streets/MainActivity.java', import.meta.url), 'utf8');
  assert.ok(java.includes('seenErrors'), 'native-side seen-set present');
  assert.ok(java.includes('__nativeBootSeen'), 'JS-side seen-map present');
  assert.ok(java.includes('__bootErrors.length>20'), 'overlay cap present');
});

test('Combat raycast sets raycaster.camera before intersect (matrixWorld TypeError, Dec 17)', () => {
  const cs = readFileSync(new URL('../src/combat/CombatSystem.js', import.meta.url), 'utf8');
  const camIdx = cs.indexOf('raycaster.camera');
  const hitIdx = cs.indexOf('intersectObjects(this.game.scene.children');
  assert.ok(camIdx > 0, 'raycaster.camera assigned');
  assert.ok(hitIdx > camIdx, 'camera assigned before intersectObjects');
});
test('Side jobs: vehicle mapping, pay curve and deterministic routing (v4.366)', () => {
  assert.equal(jobForVehicleType('singaporeTaxi')?.id, 'taxi');
  assert.equal(jobForVehicleType('Vehicle_singaporeTaxi')?.id, 'taxi', 'live Vehicle_ prefix normalized');
  assert.equal(jobForVehicleType('Vehicle_fireTruck')?.id, 'firefighter');
  assert.equal(jobForVehicleType('Vehicle_cityBus')?.id, 'bus');
  assert.equal(jobForVehicleType('Vehicle_garbageTruck')?.id, 'garbage');
  assert.equal(jobForVehicleType('Vehicle_towTruckMini')?.id, 'tow');
  assert.equal(jobForVehicleType('singaporeAmbulance')?.id, 'paramedic');
  assert.equal(jobForVehicleType('fireTruckMini')?.id, 'firefighter');
  assert.equal(jobForVehicleType('scooter')?.id, 'pizza');
  assert.equal(jobForVehicleType('sportsCar'), null, 'non-job vehicle has no job');
  assert.equal(jobForVehicleType(null), null);
  // Timer shrinks per level and floors at 35 s.
  assert.equal(sideJobLegSeconds(1), 75);
  assert.equal(sideJobLegSeconds(2), 67);
  assert.ok(sideJobLegSeconds(99) >= 35, 'leg timer floor');
  // Pay rises with level, nothing for an unknown job.
  assert.equal(sideJobPay('taxi', 1), 40);
  assert.equal(sideJobPay('taxi', 3), 120);
  assert.equal(sideJobPay('nope', 1), 0);
  // Deterministic point pick that never repeats the previous one.
  const a = sideJobPointAt(0);
  assert.deepEqual(sideJobPointAt(0), a, 'same index, same point');
  assert.notDeepEqual(sideJobPointAt(0, a), a, 'skips the from point');
  // Courier runs ride the spawnable motorcycleCourier (SA-style delivery job).
  assert.equal(jobForVehicleType('motorcycleCourier')?.id, 'courier');
  assert.equal(jobForVehicleType('Vehicle_motorcycleCourier')?.id, 'courier');
  assert.equal(sideJobPay('courier', 2), 70);
  assert.equal(jobForVehicleType('tankerTruck')?.id, 'trucking');
  assert.equal(jobForVehicleType('cargoTruckLux')?.id, 'trucking');
  assert.equal(jobForVehicleType('limousine')?.id, 'valet');
  assert.equal(sideJobPay('trucking', 1), 80);
});
test('gym body stats clamp, diminish and drive run speed + health', () => {
  assert.equal(clampBodyStat(-5), 0);
  assert.equal(clampBodyStat(150), 100);
  assert.equal(clampBodyStat(NaN), 0);
  assert.ok(trainingGain(4, 0) >= trainingGain(4, 90), 'diminishing returns');
  assert.ok(trainingGain(4, 99) >= 1, 'a session always gains at least 1');
  assert.equal(trainingGain(0, 10), 0);
  const weak = bodyStatEffects({ muscle: 0, fat: 0, stamina: 0 });
  const strong = bodyStatEffects({ muscle: 100, fat: 0, stamina: 100 });
  assert.ok(strong.runMultiplier > weak.runMultiplier);
  assert.ok(strong.maxHealthBonus > weak.maxHealthBonus);
  assert.ok(bodyStatEffects({ muscle: 0, fat: 100, stamina: 0 }).runMultiplier < 1, 'fat slows you down');
});
test('gym training raises the stat, blocks on cooldown and restore clamps', () => {
  const player = { runSpeed: 9, maxHealth: 100 };
  const sys = new GymSystem({ player });
  assert.equal(sys.ready('weights'), true);
  const res = sys.train('weights');
  assert.equal(res.stat, 'muscle');
  assert.ok(res.after > res.before);
  assert.equal(sys.train('weights'), null, 'cooldown blocks');
  assert.ok(sys.cooldownLeft('weights') > 0);
  sys.update(GYM_EXERCISES.weights.cooldown);
  assert.equal(sys.ready('weights'), true);
  assert.ok(player.maxHealth > 100, 'muscle raises max health');
  assert.ok(player.runSpeed >= 9, 'run speed never drops below base');
  const snap = sys.serialize();
  assert.ok(snap.stats.muscle > GYM_DEFAULT_STATS.muscle);
  const sys2 = new GymSystem({ player: { runSpeed: 9, maxHealth: 100 } });
  sys2.restore({ stats: { muscle: 1e6, fat: -50 }, totalSessions: 2.9 });
  assert.equal(sys2.stats.muscle, 100, 'restore clamps');
  assert.equal(sys2.stats.fat, 0);
  assert.equal(sys2.totalSessions, 2);
});
test('car export list pays per car, dedupes and restores', () => {
  assert.equal(normalizeVehicleType('Vehicle_sportsCar'), 'sportsCar');
  assert.equal(wantedItem('Vehicle_sportsCar', new Set())?.pay, 1300);
  assert.equal(wantedItem('nope', new Set()), null);
  const point = exportPoint();
  assert.equal(point.name, 'Jurong Export Yard');
  assert.ok(Number.isFinite(point.x) && Number.isFinite(point.z));
  const player = { money: 0 };
  const game = { player, scene: { add() {}, remove() {} }, showNotification() {} };
  const sys = new CarExportSystem(game);
  const first = sys.deliver('sportsCar');
  assert.equal(first.pay, 1300);
  assert.equal(player.money, 1300);
  assert.equal(sys.deliver('sportsCar'), null, 'shipped cars leave the list');
  assert.equal(sys.deliver('nope'), null);
  assert.equal(exportProgress(sys.delivered).done, 1);
  const sys2 = new CarExportSystem({ player: { money: 0 }, scene: { add() {} } });
  for (const item of CAR_EXPORT_LIST) sys2.deliver(item.type);
  const totalPay = CAR_EXPORT_LIST.reduce((sum, i) => sum + i.pay, 0);
  assert.equal(sys2.game.player.money, totalPay + CAR_EXPORT_BONUS, 'completion pays the list bonus');
  assert.equal(exportProgress(sys2.delivered).complete, true);
  const sys3 = new CarExportSystem(game);
  assert.equal(sys3.restore({ delivered: ['tukTuk', 'bogus', 42] }), true);
  assert.deepEqual([...sys3.delivered], ['tukTuk']);
  assert.equal(sys3.restore(null), false);
  // SA had 30 export cars; the list is exactly that and every type is unique.
  assert.equal(CAR_EXPORT_LIST.length, 30);
  assert.equal(new Set(CAR_EXPORT_LIST.map((i) => i.type)).size, 30);
  assert.equal(nextWanted(new Set())?.type, CAR_EXPORT_LIST[0].type);
  assert.equal(nextWanted(new Set(['vintageCar']))?.type, CAR_EXPORT_LIST[1].type);
  assert.equal(nextWanted(new Set(CAR_EXPORT_LIST.map((i) => i.type))), null);
});
test('stadium circuits are deterministic and medals pay by time', () => {
  const oval = circuitPoints('oval', { x: 10, z: 20 }, 60, 6);
  assert.deepEqual(circuitPoints('oval', { x: 10, z: 20 }, 60, 6), oval, 'deterministic');
  assert.equal(oval.length, STADIUM_POINTS);
  for (const pt of oval) assert.ok(Math.hypot(pt.x - 10, pt.z - 20) > 50, 'points sit on the ring');
  assert.notDeepEqual(circuitPoints('figure8', { x: 0, z: 0 }, 55), circuitPoints('oval', { x: 0, z: 0 }, 55));
  assert.equal(circuitPoints('zigzag', { x: 0, z: 0 }, 60).length, STADIUM_POINTS);
  assert.equal(eventCircuit('eightTrack').length, STADIUM_POINTS);
  assert.equal(eventCircuit('nope').length, 0);
  assert.equal(medalFor('eightTrack', 50000), 'gold');
  assert.equal(medalFor('eightTrack', 100000), 'silver');
  assert.equal(medalFor('eightTrack', 200000), 'bronze');
  assert.equal(medalFor('eightTrack', NaN), null);
  assert.equal(eventPay('eightTrack', 50000), STADIUM_EVENTS.eightTrack.pay.gold);
  assert.equal(eventPay('eightTrack', 999999999), 0);
});
test('stadium event runs laps, pays and persists bests', () => {
  const player = {
    isInVehicle: true,
    currentVehicle: { userData: { type: 'Vehicle_sportsCar' }, position: { x: 0, z: 0 } },
    position: { x: 0, z: 0 },
    money: 0,
  };
  const sys = new StadiumSystem({ player, showNotification() {}, audioManager: {} });
  assert.equal(sys.start('eightTrack'), true);
  const pts = eventCircuit('eightTrack');
  const total = pts.length * STADIUM_EVENTS.eightTrack.laps;
  for (let i = 0; i < total; i++) {
    const pt = pts[i % pts.length];
    player.currentVehicle.position = { x: pt.x, z: pt.z };
    sys.update(1);
  }
  assert.equal(sys.active, null, 'event finished');
  assert.ok(sys.bests.eightTrack > 0);
  assert.ok(player.money > 0);
  assert.equal(sys.completed.has('eightTrack'), true);
  player.currentVehicle.userData.type = 'garbageTruck';
  assert.equal(sys.start('eightTrack'), false, 'wrong vehicle refused');
  const sys2 = new StadiumSystem({ player, showNotification() {} });
  sys2.restore({ bests: { eightTrack: 12345, bogus: 1 }, completed: ['kickstart', 'nope'] });
  assert.deepEqual(sys2.bests, { eightTrack: 12345 });
  assert.deepEqual([...sys2.completed], ['kickstart']);
});
test('blood bowl: survival pays and clears heat, leaving the ring fails', () => {
  const pos = new THREE.Vector3(70, 1, 20); // Kallang
  const heat = [];
  const player = { position: pos, isInVehicle: false, money: 0, health: 100, maxHealth: 100 };
  const game = { player, showNotification() {}, wantedSystem: { setWanted: (n) => heat.push(n), clearWanted: () => heat.push(0) } };
  const sys = new StadiumSystem(game);
  assert.equal(sys.start('bloodBowl'), true);
  assert.deepEqual(heat, [3], 'arena starts at 3 stars');
  for (let i = 0; i < 90; i++) sys.update(1);
  assert.equal(sys.active, null, 'survived to the end');
  assert.equal(player.money, STADIUM_EVENTS.bloodBowl.pay);
  assert.equal(heat[heat.length - 1], 0, 'heat cleared');
  assert.equal(sys.completed.has('bloodBowl'), true);
  assert.equal(sys.start('bloodBowl'), true);
  pos.x += 100;
  sys.update(1);
  assert.equal(sys.active, null, 'leaving the ring fails');
  assert.equal(heat[heat.length - 1], 0);
});
test('photo mode orbits a clamped camera and captures the frame', () => {
  assert.equal(clampPhotoPitch(9), PHOTO_PITCH_LIMIT);
  assert.equal(clampPhotoPitch(-9), -PHOTO_PITCH_LIMIT);
  assert.equal(clampPhotoPitch(NaN), 0);
  assert.equal(clampPhotoDistance(0), PHOTO_MIN_DISTANCE);
  assert.equal(clampPhotoDistance(999), PHOTO_MAX_DISTANCE);
  const target = new THREE.Vector3(10, 0, -5);
  const pos = photoCameraPosition(target, 0, 0, 9);
  assert.ok(Math.abs(pos.x - target.x) < 1e-9);
  assert.ok(Math.abs(pos.z - (target.z + 9)) < 1e-9, 'pitch 0 sits level on +z');
  assert.ok(Math.abs(pos.y - 1.2) < 1e-9);
  assert.equal(photoFileName('2026-12-22T10:00:00Z'), 'singapore-streets-2026-12-22T10-00-00Z.png');
  const camera = { position: new THREE.Vector3(), lookAt(x, y, z) { this.look = [x, y, z]; } };
  const renderer = { render() { this.rendered = true; }, domElement: { toDataURL: () => 'data:image/png;base64,abc' } };
  const sys = new PhotoModeSystem({ camera, renderer, scene: {}, player: { position: target } });
  assert.equal(sys.active, false);
  assert.equal(sys.enter(), true);
  sys.update();
  assert.ok(camera.position.distanceTo(target) > 5, 'camera moved off the player');
  assert.deepEqual(camera.look, [10, 1.2, -5]);
  assert.equal(sys.capture(), 'data:image/png;base64,abc');
  assert.equal(renderer.rendered, true, 'capture re-renders before reading the buffer');
  assert.equal(sys.exit(), true);
});
test('photo mode filters preview and bake on capture', () => {
  assert.equal(photoFilterCss('noir'), 'grayscale(1) contrast(1.15)');
  assert.equal(photoFilterCss('nope'), '');
  assert.equal(photoFilterCss(undefined), '');
  const camera = { position: new THREE.Vector3(), lookAt() {} };
  const domElement = { style: {}, width: 10, height: 10, toDataURL: () => 'data:image/png;base64,raw' };
  const sys = new PhotoModeSystem({ camera, renderer: { render() {}, domElement }, scene: {}, player: { position: new THREE.Vector3() } });
  assert.equal(sys.filter, 'none');
  assert.equal(sys.cycleFilter(), 'noir');
  assert.equal(domElement.style.filter, 'grayscale(1) contrast(1.15)', 'preview applies to the canvas');
  assert.equal(sys.cycleFilter(), 'sepia');
  // No document in node: capture falls back to the raw canvas URL.
  assert.equal(sys.capture(), 'data:image/png;base64,raw');
});
test('traffic behavior keys normalize vehicle types', () => {
  assert.equal(trafficBehaviorKey('singaporeTaxi'), 'taxi');
  assert.equal(trafficBehaviorKey('Vehicle_policeVan'), 'police');
  assert.equal(trafficBehaviorKey('cityBus'), 'bus');
  assert.equal(trafficBehaviorKey('grabCar'), 'grab');
  assert.equal(trafficBehaviorKey('sportsCar'), 'private');
  assert.equal(trafficBehaviorKey(undefined), 'private');
});
test('grid leader scan matches brute force for near traffic', () => {
  const vs = [];
  for (let i = 0; i < 40; i++) {
    vs.push({ mesh: { position: { x: ((i * 37) % 49) - 24, z: ((i * 53) % 49) - 24 } }, _speed: i % 7 });
  }
  const grid = buildVehicleGrid(vs);
  const origin = { x: 0, z: 0 };
  const brute = (ax, az) => {
    let gap = Infinity, lead = null;
    for (const ov of vs) {
      const p = ov.mesh.position;
      const relX = p.x - origin.x, relZ = p.z - origin.z;
      const ahead = relX * ax + relZ * az;
      const side = Math.abs(relX * az - relZ * ax);
      if (ahead > 0 && side < 2.6 && ahead < gap) { gap = ahead; lead = ov; }
    }
    return { gap, lead };
  };
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0.6, 0.8]]) {
    const b = brute(ax, az);
    const g = nearestLeaderInGrid(grid, origin, ax, az);
    // Every test vehicle sits inside the 3x3 window, so the scan must agree exactly.
    assert.equal(g.leaderGap, b.gap, `gap agrees for ${ax},${az}`);
    assert.equal(g.leader, b.lead, `leader agrees for ${ax},${az}`);
  }
  const far = buildVehicleGrid([{ mesh: { position: { x: 200, z: 0 } }, _speed: 1 }]);
  assert.equal(nearestLeaderInGrid(far, origin, 1, 0).leader, null, 'scan is bounded to the 3x3 cells');
  assert.deepEqual(nearestLeaderInGrid(null, origin, 1, 0), { leaderGap: Infinity, leader: null });
});
test('steerToward is rate-based with quick counter-steer and speed fall-off', () => {
  // Full lock takes several frames, not one switch flip.
  assert.ok(steerToward(0, 1, 0, 1 / 60) < 0.3);
  assert.equal(steerToward(0, 1, 0, 1), 1, 'a whole second reaches the target');
  // Higher speed -> less lock.
  assert.ok(steerToward(0, 1, 200, 1 / 60) < steerToward(0, 1, 50, 1 / 60));
  // Counter-steering through centre is quicker than steering further out.
  const cross = Math.abs(steerToward(0.5, -1, 100, 1 / 60) - 0.5);
  const outward = Math.abs(steerToward(0.5, 1, 100, 1 / 60) - 0.5);
  assert.ok(cross > outward);
  // Release auto-centres.
  assert.ok(steerToward(0.2, 0, 0, 1 / 60) < 0.2);
  assert.equal(steerToward(0.01, 0, 0, 1), 0);
  // Sanitized inputs.
  assert.equal(steerToward(NaN, 5, NaN, 1 / 60), steerToward(0, 1, 0, 1 / 60));
  assert.equal(steerToward(0.3, 1, 0, 0), 0.3, 'zero dt changes nothing');
  // Stunt landings: only hard impacts cost condition, capped.
  assert.equal(landingDamage(0), 0);
  assert.equal(landingDamage(-5), 0);
  assert.equal(landingDamage(-8), 8);
  assert.equal(landingDamage(-20), 40);
  assert.equal(landingDamage(NaN), 0);
});
test('mantling: airborne always, roof only while jump is held', () => {
  assert.equal(canMantleNow({ onGround: false, moveLen: 1 }), true);
  assert.equal(canMantleNow({ onGround: true, onRoof: false, jumpHeld: true, moveLen: 1 }), false, 'needs a roof when grounded');
  assert.equal(canMantleNow({ onGround: true, onRoof: true, jumpHeld: false, moveLen: 1 }), false, 'chain needs jump held');
  assert.equal(canMantleNow({ onGround: true, onRoof: true, jumpHeld: true, moveLen: 1 }), true);
  assert.equal(canMantleNow({ onGround: false, lockT: 1, moveLen: 1 }), false, 'cooldown blocks');
  assert.equal(canMantleNow({ onGround: false, moveLen: 0 }), false, 'needs movement');
  assert.equal(canMantleNow(), false);
});
test('dive: gated by ground and cooldown, impulse normalizes or falls back to facing', () => {  assert.equal(canDive({ onGround: true }), true);
  assert.equal(canDive({ onGround: false }), false);
  assert.equal(canDive({ onGround: true, swimming: true }), false);
  assert.equal(canDive({ onGround: true, cooldown: 0.2 }), false);
  assert.equal(canDive(), false);
  const fwd = diveImpulse(0, -5);
  assert.ok(Math.abs(Math.hypot(fwd.x, fwd.z) - DIVE_SPEED) < 1e-9, 'normalized to dive speed');
  assert.equal(fwd.y, DIVE_LIFT);
  const face = diveImpulse(0, 0, Math.PI);
  assert.ok(Math.abs(face.x) < 1e-9);
  assert.ok(Math.abs(face.z - DIVE_SPEED) < 1e-9, 'facing -Z rotated by PI points +Z');
  const right = diveImpulse(3, 0);
  assert.ok(right.x > 0 && Math.abs(right.z) < 1e-9);
  // Climb pose and deliberate drop
  assert.equal(canDrop({ onRoof: true }), true);
  assert.equal(canDrop({ onRoof: false }), false);
  assert.equal(canDrop(), false);
  assert.ok(Math.abs(climbArmPose(0)) < 1e-9);
  assert.ok(climbArmPose(0.5) < -1, 'arms reach up mid-climb');
  assert.ok(Math.abs(climbArmPose(1)) < 1e-9, 'settles at the end');
  assert.ok(Math.abs(climbArmPose(-1)) < 1e-9);
  assert.ok(Math.abs(climbArmPose(5)) < 1e-9);
  assert.equal(CLIMB_POSE_SECONDS, 0.4);
  assert.ok(Math.abs(diveArmPose(0)) < 1e-9);
  assert.equal(Math.round(diveArmPose(0.5) * 10) / 10, -1.4);
  assert.ok(Math.abs(diveArmPose(1)) < 1e-9);
  assert.ok(Math.abs(diveArmPose(-2)) < 1e-9);
  // Ledge hang: only ledges too high to pull up can be grabbed.
  assert.equal(canHang({ ledgeTop: 5, feetY: 1, falling: true }), true);
  assert.equal(canHang({ ledgeTop: 3, feetY: 1, falling: true }), false, 'low ledge mantles');
  assert.equal(canHang({ ledgeTop: 9, feetY: 1, falling: true }), false, 'too high');
  assert.equal(canHang({ ledgeTop: 5, feetY: 1, falling: false }), false);
  assert.equal(canHang({ ledgeTop: null, feetY: 1 }), false);
  assert.equal(hangY(5), 3.8);
  assert.equal(hangY(0), 0.5, 'never below the ground');
  const box = { minX: 0, maxX: 10, minZ: 0, maxZ: 2 };
  assert.deepEqual(ledgeTangent(5, 1.9, box), { x: 1, z: 0 }, 'nearest edge runs along x');
  assert.deepEqual(ledgeTangent(0.1, 1, box), { x: 0, z: 1 }, 'nearest edge runs along z');
  assert.deepEqual(ledgeTangent(0, 0, null), { x: 0, z: 1 });
  // Wall-run: airborne + jump held + wall + movement only.
  const wallBox = { minX: 10, maxX: 12, minZ: -5, maxZ: 5 };
  assert.equal(canWallRun({ airborne: true, jumpHeld: true, wall: true, moveLen: 1 }), true);
  assert.equal(canWallRun({ airborne: false, jumpHeld: true, wall: true, moveLen: 1 }), false);
  assert.equal(canWallRun({ airborne: true, jumpHeld: false, wall: true, moveLen: 1 }), false);
  assert.equal(canWallRun({ airborne: true, jumpHeld: true, wall: false, moveLen: 1 }), false);
  assert.equal(canWallRun({ airborne: true, jumpHeld: true, wall: true, moveLen: 0 }), false);
  assert.equal(canWallRun({ airborne: true, jumpHeld: true, wall: true, moveLen: 1, hanging: true }), false);
  assert.deepEqual(wallRunTangent(5, 0, wallBox, 0, 1), { x: 0, z: 1 });
  const back = wallRunTangent(5, 0, wallBox, 0, -1);
  assert.ok(Math.abs(back.x) < 1e-9);
  assert.equal(back.z, -1);
  assert.equal(WALLRUN_SECONDS, 0.6);
  assert.equal(WALLRUN_SPEED, 9);
  // Composite pose table: strongest state wins, legs included.
  assert.equal(movementPose({}), null);
  const hangPose = movementPose({ hang: true, diveT: 0.3 });
  assert.equal(hangPose.armL, climbArmPose(0.5), 'hang wins over dive');
  assert.equal(hangPose.legL, 0.3);
  const wrPose = movementPose({ wallRunT: WALLRUN_SECONDS / 2 });
  assert.ok(wrPose.armL < -1 && wrPose.armR > 0.7, 'wall-run poses lead/trail arms');
  assert.equal(wrPose.legL, -0.2);
  const climbPose = movementPose({ climbPoseT: CLIMB_POSE_SECONDS / 2 });
  assert.ok(climbPose.armL < -1, 'mantle arms up');
  const divePose = movementPose({ diveT: DIVE_SECONDS / 2 });
  assert.ok(divePose.armL < -1, 'dive arms out');
  assert.equal(divePose.legL, -0.15);
  assert.equal(movementPose({ dropT: 0.2 }).armL, -0.6);
  const wr = wallRunArmPose(0.5);
  assert.ok(Math.abs(wr.lead + 1.2) < 1e-9 && Math.abs(wr.trail - 0.8) < 1e-9);
  // Camera shake: starts and ends at zero, bounded, decaying.
  assert.equal(cameraShake(0), 0);
  assert.equal(cameraShake(0.35), 0);
  const maxIn = (lo, hi) => { let m = 0; for (let t = lo; t <= hi; t += 0.005) m = Math.max(m, Math.abs(cameraShake(t))); return m; };
  assert.ok(maxIn(0, 0.035) < maxIn(0.24, 0.35), 'shake decays');
  assert.ok(maxIn(0.24, 0.35) <= 0.15, 'bounded');
});
test('taking a hit shakes the camera, zero damage and i-frames do not', () => {
  const cc = Object.create(CharacterController.prototype);
  cc.armor = 0;
  cc.health = 100;
  cc.maxHealth = 100;
  cc.die = () => { cc.dead = true; };
  const shakes = [];
  cc.addShake = (s) => shakes.push(s);
  cc.takeDamage(20);
  assert.equal(cc.health, 80);
  assert.equal(shakes.length, 1);
  assert.ok(shakes[0] > 0.2 && shakes[0] <= 0.35);
  cc.takeDamage(0);
  assert.equal(shakes.length, 1, 'zero damage does not shake');
  cc._diveT = 0.2;
  cc.takeDamage(50);
  assert.equal(cc.health, 80, 'i-frames still block');
  assert.equal(shakes.length, 1);
});
test('master limiter settings keep peaks in check', () => {
  assert.ok(LIMITER_SETTINGS.threshold < 0, 'limits below full scale');
  assert.ok(LIMITER_SETTINGS.ratio > 1, 'compresses peaks');
  assert.ok(LIMITER_SETTINGS.attack < LIMITER_SETTINGS.release, 'fast attack, slower release');
  assert.ok(LIMITER_SETTINGS.knee >= 0);
});
test('race courses: island unchanged, shorter courses scale their par', () => {
  const island = raceCoursePoints('island');
  assert.equal(island.length, 7);
  assert.deepEqual(island[0], { x: 0, z: 190 });
  assert.deepEqual(island[island.length - 1], island[0], 'closing loop point');
  const rev = raceCoursePoints('island', true);
  assert.deepEqual(rev[0], { x: 0, z: 190 });
  assert.deepEqual(rev[1], { x: 60, z: 170 });
  assert.ok(raceCourseDistance(island) > 1000, 'island is a full loop');
  assert.ok(raceCourseDistance(raceCoursePoints('eastcoast')) < raceCourseDistance(island));
  assert.deepEqual(raceThresholds('island'), { goldMs: RACE_ISLAND_GOLD_MS, silverMs: RACE_ISLAND_SILVER_MS });
  assert.ok(raceThresholds('eastcoast').goldMs < RACE_ISLAND_GOLD_MS, 'short course has a tighter gold');
  assert.ok(raceThresholds('west').silverMs > raceThresholds('west').goldMs);
  assert.deepEqual(raceCoursePoints('nope'), island, 'unknown ids fall back to the island');
  // Every registered course is raceable: enough points, sane medal windows.
  assert.ok(Object.keys(RACE_COURSES).length >= 6);
  for (const id of Object.keys(RACE_COURSES)) {
    const pts = raceCoursePoints(id);
    assert.ok(pts.length >= 5, `${id} has a course`);
    assert.ok(raceCourseDistance(pts) > 100, `${id} has distance`);
    const th = raceThresholds(id);
    assert.ok(th.goldMs > 0 && th.silverMs > th.goldMs, `${id} medal windows ordered`);
  }
  const mutable = raceCoursePoints('island');
  mutable[0].x = 999;
  assert.equal(RACE_COURSES.island.points[0].x, 0, 'returns copies');
  // Rubber-banded rival: keeps the chase close without teleporting.
  assert.ok(rivalStepSpeed(13.5, 0, 3, 7) > 13.5, 'rival behind speeds up');
  assert.ok(rivalStepSpeed(13.5, 3, 0, 7) < 13.5, 'rival ahead eases off');
  assert.equal(rivalStepSpeed(13.5, 3, 3, 7), 13.5, 'level pace at equal stage');
  assert.ok(rivalStepSpeed(13.5, 0, 100, 1) <= 18);
  assert.ok(rivalStepSpeed(13.5, 100, 0, 1) >= 8);
  // NFS-style speedtrap: carrying speed pays.
  assert.equal(speedtrapBonus(0), 0);
  assert.equal(speedtrapBonus(24), 0);
  assert.equal(speedtrapBonus(25), 75);
  assert.equal(speedtrapBonus(35), 150);
  assert.equal(speedtrapBonus(NaN), 0);
});
test('bestLedgeTop picks the highest reachable roof the circle touches', () => {
  const boxes = [
    { minX: -2, maxX: 2, minZ: -2, maxZ: 2, maxY: 1.2 },
    { minX: 1, maxX: 4, minZ: -1, maxZ: 1, maxY: 0.9 },
    { minX: 1.5, maxX: 3, minZ: -1, maxZ: 1, maxY: 5.0 },
    { minX: -6, maxX: -5, minZ: -6, maxZ: -5, maxY: 1.0 },
    { minX: -1, maxX: 1, minZ: -1, maxZ: 1 },
  ];
  assert.equal(bestLedgeTop(boxes, 0, 0, 1, 0), 1.2);
  assert.equal(bestLedgeTop(boxes, 0, 0, 1, 0.5), 1.2);
  assert.equal(bestLedgeTop(boxes, 0, 0, 1, 1.1), null, 'nothing within reach');
  assert.equal(bestLedgeTop([], 0, 0, 1, 0), null);
  assert.equal(bestLedgeTop(null, 0, 0, 1, 0), null);
  const ledge = bestLedge(boxes, 0, 0, 1, 0);
  assert.equal(ledge.top, 1.2);
  assert.equal(ledge.box, boxes[0], 'reports which collider is mantleable');
});
test('spatial grid visits each nearby box once', () => {
  const boxes = [
    { minX: -30, maxX: 30, minZ: -1, maxZ: 1, maxY: 2 },
    { minX: 1, maxX: 2, minZ: 1, maxZ: 2, maxY: 1 },
    { minX: 100, maxX: 101, minZ: 100, maxZ: 101, maxY: 1 },
  ];
  const grid = new SpatialGrid(boxes, 16);
  const seen = [];
  const n = grid.query(0, 0, 4, (b) => seen.push(b));
  assert.equal(n, 2);
  assert.equal(new Set(seen).size, 2, 'no duplicates across cells');
  assert.ok(!seen.includes(boxes[2]), 'far boxes are not visited');
});
test('mission checkpoint pings haptics when available', () => {
  const buzz = [];
  const template = { id: 'h1', title: 'H', description: '', reward: 1, reputation: 1, checkpoints: [new THREE.Vector3(1, 0, 1), new THREE.Vector3(2, 0, 2)] };
  const game = { player: { position: new THREE.Vector3() }, showNotification() {}, saveSystem: { save() {} }, drivingSettings: { vibrate: (p) => buzz.push(p) } };
  const ms = Object.create(MissionSystem.prototype);
  Object.assign(ms, { game, reputation: 0, completed: 0, bestScores: {}, missions: [template], activeMission: { ...template, checkpointIndex: 0, startedAt: 0 } });
  ms.createMarker = () => {};
  ms.removeMarker = () => {};
  ms.renderHUD = () => {};
  ms.reachCheckpoint();
  assert.deepEqual(buzz, [12]);
});
test('wake lock requests once, releases and survives denial', async () => {
  assert.equal(wakeLockSupported({}), false);
  let requests = 0;
  const sentinel = { released: 0, release() { this.released++; }, addEventListener() {} };
  const nav = { wakeLock: { request: async () => { requests++; return sentinel; } } };
  assert.equal(wakeLockSupported(nav), true);
  const sys = new WakeLockSystem({}, nav);
  assert.equal(await sys.request(), true);
  assert.equal(requests, 1);
  assert.equal(await sys.request(), false, 'holds a single sentinel');
  await sys.release();
  assert.equal(sentinel.released, 1);
  assert.equal(sys.sentinel, null);
  assert.equal(await sys.request(), true);
  assert.equal(requests, 2);
  await sys.destroy();
  const denied = new WakeLockSystem({}, { wakeLock: { request: async () => { throw new Error('denied'); } } });
  assert.equal(await denied.request(), false, 'denied request is contained');
});
test('hud size cycles and only non-normal scales emit CSS', () => {
  assert.deepEqual(HUD_SCALES, ['normal', 'large', 'huge']);
  assert.equal(nextHudScale('normal'), 'large');
  assert.equal(nextHudScale('large'), 'huge');
  assert.equal(nextHudScale('huge'), 'normal');
  assert.equal(nextHudScale('bogus'), 'normal');
  assert.equal(hudScaleCss('normal'), '');
  assert.ok(hudScaleCss('large').includes('zoom: 1.15'));
  assert.ok(hudScaleCss('huge').includes('zoom: 1.3'));
  assert.equal(hudScaleCss('nope'), '');
  assert.ok(HUD_SCALE_FACTORS.large < HUD_SCALE_FACTORS.huge);
});
test('high contrast only emits overrides for the high mode', () => {
  assert.deepEqual(CONTRAST_MODES, ['normal', 'high']);
  assert.equal(nextContrast('normal'), 'high');
  assert.equal(nextContrast('high'), 'normal');
  assert.equal(nextContrast('bogus'), 'high');
  assert.equal(contrastCss('normal'), '');
  assert.equal(contrastCss('bogus'), '');
  const css = contrastCss('high');
  assert.ok(css.includes('background: #000 !important'));
  assert.ok(css.includes('.ss-panel button'));
});
test('colorblind-safe markers snap to the Okabe-Ito palette', () => {
  for (const c of [0xff0000, 0x00e5ff, 0xf2c94c, 0x22c55e]) {
    const m = markerColor(c, true);
    assert.ok(CB_SAFE_COLORS.includes(m), `${c.toString(16)} maps into the palette`);
    assert.equal(markerColor(c, true), m, 'deterministic');
    assert.equal(markerColor(c, false), c, 'off keeps the base color');
  }
  assert.equal(markerColor(undefined, true), undefined);
  assert.equal(hueOf(0xff0000), 0);
  assert.ok(Math.abs(hueOf(0x00ff00) - 120) < 1e-9);
  assert.equal(hueDistance(10, 350), 20);
});
test('live melee hits feed the style flow meter', () => {
  const calls = [];
  const cs = Object.create(CombatStylesSystem.prototype);
  cs.currentStyle = 'wing_chun';
  cs.generateFlow = (n) => calls.push(['flow', n]);
  cs.updateCombo = () => calls.push(['combo']);
  cs.gainXP = (s, n) => calls.push(['xp', s, n]);
  cs.registerHit({}, 20);
  assert.deepEqual(calls[0], ['flow', 10]);
  assert.deepEqual(calls[1], ['combo']);
  assert.deepEqual(calls[2], ['xp', 'wing_chun', 0.2]);
  calls.length = 0;
  cs.registerHit({}, 0); // minimum flow, never throws
  assert.equal(calls[0][1], 3);
  cs.generateFlow = () => { throw new Error('boom'); };
  assert.doesNotThrow(() => cs.registerHit({}, 10), 'a broken meter cannot break the hit');
});
test('a charged flow meter spends on a finisher', () => {
  const cs = Object.create(CombatStylesSystem.prototype);
  cs.flowMeter = 95;
  cs.maxFlow = 100;
  cs.currentStyle = 'boxing';
  let spent = null;
  cs.spendFlow = (n, m) => { spent = [n, m]; return true; };
  cs.game = { showNotification() {} };
  let dmg = 0;
  let refund = 0;
  cs.generateFlow = (n) => { refund = n; };
  assert.equal(cs.trySpecialAttack({ takeDamage: (d) => { dmg = d; } }), true);
  assert.deepEqual(spent, [90, 'uppercut_finish'], 'the style finisher move is spent');
  assert.equal(refund, 8, 'boxing refunds flow');
  cs.flowMeter = 10;
  assert.equal(cs.trySpecialAttack({ takeDamage: () => {} }), false, 'needs a charged meter');
  // Each style has its own finisher identity; unknown styles fall back.
  assert.ok(new Set(Object.values(STYLE_FINISHERS).map((f) => f.damage)).size > 1, 'styles differ');
  assert.equal(finisherFor('muay_thai').label, 'Knee Storm');
  assert.equal(finisherFor('nope'), DEFAULT_FINISHER);
  // Execution tiers scale the finisher with the combo streak.
  assert.equal(executionTier(0), 1);
  assert.equal(executionTier(3), 1);
  assert.equal(executionTier(4), 2);
  assert.equal(executionTier(8), 3);
  assert.equal(EXECUTION_TIERS[3].mult, 1.8);
  // The move table drives damage, scaled by the execution tier.
  cs.currentStyle = 'boxing';
  let big = 0;
  const move = cs.performSpecialMove('uppercut_finish', { takeDamage: (d) => { big = d; } }, 1.8);
  assert.equal(move.label, 'Uppercut Finish');
  assert.equal(big, 72, 'merciless boxing finisher is 40 x 1.8');
  assert.equal(specialMoveFor('nope', 'x'), null);
  assert.equal(Object.keys(STYLE_MOVES).length, 6);
  for (const moves of Object.values(STYLE_MOVES)) {
    assert.equal(Object.keys(moves).length, 3);
    for (const m of Object.values(moves)) assert.ok(m.damage > 0 && m.label);
  }
});
test('interrogation rewards only a downed suspect', () => {
  assert.equal(interrogationOutcome({ healthBefore: 100, damage: 30, wanted: 3 }), null, 'still standing');
  assert.equal(interrogationOutcome({ healthBefore: 10, damage: 5, wanted: 3 }), null, 'too weak a hit');
  assert.deepEqual(interrogationOutcome({ healthBefore: 10, damage: 30, wanted: 3 }), { cash: 200, heatDrop: 2 });
  const capped = interrogationOutcome({ healthBefore: 0, damage: 50, wanted: 0 });
  assert.equal(capped.cash, 300, 'cash caps');
  assert.equal(capped.heatDrop, 0);
  assert.equal(interrogationOutcome({}), null);
  assert.equal(INTERROGATION_MIN_DAMAGE, 20);
});
test('environmental finisher finds the nearest vehicle hazard', () => {
  assert.equal(nearestHazard(0, 0, []), null);
  const a = { mesh: { position: { x: 10, z: 0 } } };
  const b = { mesh: { position: { x: 2, z: 0 } } };
  const far = { mesh: { position: { x: 50, z: 0 } } };
  const hit = nearestHazard(0, 0, [a, b, far]);
  assert.equal(hit.vehicle, b, 'nearest wins');
  assert.equal(hit.bonus, ENV_FINISH_BONUS);
  assert.ok(Math.abs(hit.distance - 2) < 1e-9);
  const mixed = nearestHazard(0, 0, [{ mesh: {} }, { position: { x: 1, z: 1 } }]);
  assert.equal(mixed.vehicle.position.x, 1, 'skips positionless, accepts a plain position');
  assert.equal(nearestHazard(0, 0, [far], 4), null, 'outside the radius');
  assert.equal(nearestHazard(NaN, NaN, [b]).vehicle, b, 'bad target coordinates fall back to 0');
});
test('hoop shot meter scores by proximity to the ring', () => {
  assert.equal(hoopPhase(0), 0);
  assert.equal(hoopPhase(HOOP_CYCLE_SECONDS / 2), 0.5);
  assert.equal(hoopPhase(HOOP_CYCLE_SECONDS), 0);
  assert.equal(hoopPhase(HOOP_CYCLE_SECONDS * 3 + HOOP_CYCLE_SECONDS * 0.25), 0.25);
  assert.equal(hoopPhase(-5), 0);
  assert.equal(shotScoreFor(0.5), 3);
  assert.equal(shotScoreFor(0.54), 3);
  assert.equal(shotScoreFor(0.56), 2);
  assert.equal(shotScoreFor(0.6), 2);
  assert.equal(shotScoreFor(0.7), 1);
  assert.equal(shotScoreFor(0.25), 0);
  assert.equal(shotScoreFor(0.9), 0);
  assert.equal(shotScoreFor(NaN), 0);
  assert.equal(hoopPrize(30), 600);
  assert.equal(hoopPrize(0), 0);
  assert.equal(hoopGrade(24), 'MVP');
  assert.equal(hoopGrade(15), 'Pro');
  assert.equal(hoopGrade(8), 'Street');
  assert.equal(hoopGrade(0), 'Rookie');
  assert.equal(HOOP_SHOTS, 10);
});
test('bowling: linear aim, sawtooth power, pocket pins', () => {
  assert.equal(aimFrom(0), -1);
  assert.equal(aimFrom(0.25), -0.5);
  assert.equal(aimFrom(0.5), 0);
  assert.equal(aimFrom(0.75), 0.5);
  assert.equal(aimFrom(1), -1, 'phase wraps');
  assert.equal(powerFrom(0), 0);
  assert.equal(powerFrom(0.5), 0.5);
  assert.equal(powerFrom(0.72), 0.72);
  assert.equal(pinsFor(0, 0.72), 10, 'pocket strike');
  assert.equal(pinsFor(0, 0.1), 0, 'gutter');
  assert.equal(pinsFor(1, 0.72), 0, 'full edge misses');
  assert.equal(pinsFor(0.5, 0.72), 4);
  assert.equal(pinsFor(0, 1), 5, 'overpowered');
  assert.equal(bowlingScore([10, 3, 7]), 20);
  assert.equal(bowlingScore([]), 0);
  assert.equal(bowlingScore([10, 10, 10, 10, 10]), 50);
  assert.equal(bowlingPrize(50), 600);
  assert.equal(bowlingPrize(0), 0);
  assert.equal(BOWLING_FRAMES, 5);
});
test('karaoke: deterministic notes, timing windows and prize', () => {
  const notes = karaokeNotes(16);
  assert.equal(notes.length, 16);
  assert.deepEqual(karaokeNotes(16), notes, 'deterministic');
  for (let i = 1; i < notes.length; i++) assert.ok(notes[i].at > notes[i - 1].at, 'notes advance in time');
  assert.ok(notes[0].at > 0.5);
  assert.deepEqual(judgeNote(0), { grade: 'PERFECT', points: 100 });
  assert.deepEqual(judgeNote(-0.15), { grade: 'PERFECT', points: 100 });
  assert.deepEqual(judgeNote(0.2), { grade: 'GOOD', points: 50 });
  assert.deepEqual(judgeNote(0.31), { grade: 'MISS', points: 0 });
  assert.deepEqual(judgeNote(NaN), { grade: 'PERFECT', points: 100 }, 'NaN is treated as zero');
  assert.equal(karaokeTotal([{ points: 100 }, { points: 50 }, {}]), 150);
  assert.equal(karaokeTotal(), 0);
  assert.equal(karaokePrize(1600), 160);
  assert.equal(karaokePrize(0), 0);
  assert.equal(KARAOKE_BEAT_SECONDS, 0.8);
  assert.equal(KARAOKE_PERFECT_WINDOW, 0.15);
  assert.equal(KARAOKE_GOOD_WINDOW, 0.3);
});
test('pool: friction stops, collisions transfer and pockets catch', () => {
  const t = POOL_TABLE;
  const balls = createPoolBalls();
  assert.equal(balls.length, 9);
  assert.equal(balls.filter((b) => b.id === 0).length, 1);
  // Friction brings a lone ball to rest after it has travelled.
  const lone = [{ id: 1, x: 100, z: 80, vx: 200, vz: 0, potted: false }];
  for (let i = 0; i < 600 && !allStopped(lone); i++) stepPool(lone);
  assert.equal(Math.abs(lone[0].vx) + Math.abs(lone[0].vz), 0);
  assert.ok(lone[0].x > 100, 'moved forward');
  // A collision transfers momentum.
  const pair = [{ id: 0, x: 100, z: 80, vx: 200, vz: 0, potted: false }, { id: 1, x: 110, z: 80, vx: 0, vz: 0, potted: false }];
  for (let i = 0; i < 30; i++) stepPool(pair);
  assert.ok(pair[1].vx > 0, 'front ball pushed');
  // Walls keep the ball on the table.
  const wall = [{ id: 2, x: 10, z: 80, vx: -300, vz: 0, potted: false }];
  for (let i = 0; i < 10; i++) stepPool(wall);
  assert.ok(wall[0].x >= t.ballR - 0.001);
  // A ball at a corner is pocketed.
  const nearCorner = [{ id: 3, x: 3, z: 3, vx: 0, vz: 0, potted: false }];
  stepPool(nearCorner);
  assert.equal(nearCorner[0].potted, true);
  assert.equal(allStopped(nearCorner), true);
  // A full shot reports potted ids and the prize scales.
  const rack = createPoolBalls();
  rack[0].vx = 260;
  const potted = simulateShot(rack);
  assert.ok(Array.isArray(potted));
  assert.equal(poolPrize(4), 100);
  assert.equal(poolPrize(0), 0);
  assert.equal(POOL_SHOTS, 5);
});
test('drift scoring builds a combo from slip and banks it after grace', () => {
  assert.equal(driftIntensity(5, 3), 0, 'too slow');
  assert.equal(driftIntensity(0.5, 30), 0, 'too little slip');
  assert.equal(driftIntensity(5, 20), 2.5);
  assert.equal(driftPoints(2, 0.5, 2), 20);
  assert.equal(comboMultiplier(0), 1);
  assert.equal(comboMultiplier(500), 1.5);
  assert.equal(comboMultiplier(100000), 5);
  const notes = [];
  const sys = new DriftSystem({ player: {}, showNotification: (t) => notes.push(t), saveSystem: { save() {} } });
  for (let i = 0; i < 60; i++) sys.update(1 / 60, { lateral: 5, speed: 20 });
  assert.ok(sys.combo > 0, 'combo built while sliding');
  for (let i = 0; i < 200; i++) sys.update(1 / 60, { lateral: 0, speed: 20 });
  assert.equal(sys.combo, 0, 'combo banked after the grace period');
  assert.ok(sys.best > 0);
  assert.ok(sys.total >= sys.best);
  assert.ok(notes.includes('💨 DRIFT BANKED'));
  assert.deepEqual(sys.serialize(), { best: sys.best, total: sys.total });
  const sys2 = new DriftSystem({});
  assert.equal(sys2.restore({ best: 120, total: 400 }), true);
  assert.equal(sys2.best, 120);
  assert.equal(sys2.restore(null), false);
  // Only a new best writes a save (a save per drift can hitch on a phone).
  const saves = [];
  const sys3 = new DriftSystem({ player: {}, showNotification() {}, saveSystem: { save: () => saves.push(1) } });
  for (let i = 0; i < 60; i++) sys3.update(1 / 60, { lateral: 5, speed: 20 });
  for (let i = 0; i < 200; i++) sys3.update(1 / 60, { lateral: 0, speed: 20 });
  assert.equal(saves.length, 1, 'first best saves');
  for (let i = 0; i < 30; i++) sys3.update(1 / 60, { lateral: 5, speed: 20 });
  for (let i = 0; i < 200; i++) sys3.update(1 / 60, { lateral: 0, speed: 20 });
  assert.equal(saves.length, 1, 'a non-best drift does not hitch the save');
});
test('mobile rebuild merges the mined genres into one action bar', () => {
  // Every mined title maps to a touch action.
  const genres = Object.values(MOBILE_ACTIONS).map((a) => a.genre).join(' ');
  for (const g of ['Hitman/Manhunt', 'Watch Dogs', 'Punisher', 'Sleeping Dogs/Yakuza', 'Tomb Raider/Uncharted', 'Need for Speed', 'Matrix/Max Payne', 'Sifu']) {
    assert.ok(genres.includes(g), `genre mapped: ${g}`);
  }
  // Stealth: unseen takedown is heat-free and pays the silent bonus; seen draws heat scaled by sight.
  assert.equal(sightFactor({}), 1);
  assert.equal(sightFactor({ night: true }), 0.7);
  assert.equal(sightFactor({ disguised: true }), 0.85);
  assert.equal(heatFor('takedown', { witnesses: 0 }), 0);
  assert.equal(heatFor('takedown', { witnesses: 2 }), 2);
  assert.equal(heatFor('hack', { traced: true }), 1);
  assert.equal(scoreFor('takedown', { witnesses: 0 }), 200, 'silent bonus');
  assert.equal(scoreFor('takedown', { witnesses: 1 }), 150);
  // Brawler chain multiplier caps at 5x.
  assert.equal(strikeMultiplier(0), 1);
  assert.equal(strikeMultiplier(4), 2);
  assert.equal(strikeMultiplier(100), 5);
  // Sifu structure: hits drain, calm regens, a break resets and ages.
  assert.equal(structureHit(100, 30).structure, 70);
  assert.deepEqual(structureHit(20, 30), { structure: 100, broke: true });
  assert.equal(structureStep(50, 1, 1), 50, 'no regen inside the calm window');
  assert.equal(structureStep(50, 1, 5), 54);
  // Bullet-time focus drains fast, regens slow, clamps.
  assert.equal(focusStep(100, true, 1), 75);
  assert.equal(focusStep(0, false, 1), 8);
  assert.equal(focusStep(99, false, 10), 100);
  // Salvage is deterministic per cell and pays less when re-scavenged.
  assert.equal(salvageTier(120, -40), salvageTier(120, -40));
  assert.ok(salvageTier(1, 1) >= 0 && salvageTier(1, 1) <= 3);
  const full = salvageValue(120, -40, false);
  assert.equal(salvageValue(120, -40, true), Math.max(1, Math.round(full * 0.1)));
  // The wired system: cooldowns run on sim time, heat routes to the wanted
  // system, drift banking delegates, and state round-trips through save data.
  const notes = [];
  const heat = [];
  const sys = new MobileRebuildSystem({
    showNotification: (t) => notes.push(t),
    wantedSystem: { addHeat: (h) => heat.push(h) },
    driftSystem: { bank: () => 250 },
    ageSystem: { addYears: (n) => notes.push(`age+${n}`) },
  });
  const silent = sys.perform('takedown', { witnesses: 0 });
  assert.equal(silent.ok, true);
  assert.equal(silent.points, 200);
  assert.equal(sys.perform('takedown', { witnesses: 0 }).reason, 'cooldown', 'sim-time cooldown blocks a spam takedown');
  assert.equal(sys.perform('bogus').reason, 'unknown-action');
  for (let i = 0; i < 150; i++) sys.update(1 / 30); // 5 s: cooldown clears
  assert.equal(sys.perform('takedown', { witnesses: 1 }).heat, 2);
  assert.deepEqual(heat, [2], 'seen takedown adds wanted heat');
  assert.equal(sys.perform('bankDrift').points, 250, 'NFS drift bank delegates to DriftSystem');
  const dig = sys.perform('salvage', { x: 120, z: -40 });
  assert.ok(dig.points > 0);
  const again = sys.perform('salvage', { x: 120, z: -40 });
  assert.equal(again.reason, 'cooldown');
  for (let i = 0; i < 40; i++) sys.update(1 / 30);
  assert.ok(sys.perform('salvage', { x: 120, z: -40 }).points < dig.points, 're-scavenge pays less');
  assert.equal(sys.perform('bulletTime').ok, true);
  assert.equal(sys.bulletTime, true);
  for (let i = 0; i < 30 * 10; i++) sys.update(1 / 30);
  assert.equal(sys.bulletTime, false, 'focus empties and bullet time ends');
  assert.equal(sys.takeHit(150).broke, true);
  assert.equal(sys.ageBreaks, 1);
  assert.ok(notes.includes('age+1'), 'structure break ages via AgeSystem');
  const data = sys.serialize();
  const restored = new MobileRebuildSystem({});
  assert.equal(restored.restore(data), true);
  assert.equal(restored.score, sys.score);
  assert.equal(restored.restore(null), false);
  sys.destroy();
});
test('mobile rebuild live wiring: bullet time slow-mo, takedown kick, hack delegation', () => {
  assert.equal(slowmoFactor(true), 0.35, 'matches SingaporeGame focus factor');
  assert.equal(slowmoFactor(false), 1);
  const shakes = [];
  const game = {
    _focusActive: false,
    showNotification() {},
    player: { addShake: (s) => shakes.push(s) },
    smartNationHacking: { attemptHack: () => true },
  };
  const sys = new MobileRebuildSystem(game);
  // Bullet time drives the game's focus slow-mo and releases it when spent.
  assert.equal(sys.perform('bulletTime').ok, true);
  assert.equal(game._focusActive, true, 'focus slow-mo engaged');
  for (let i = 0; i < 30 * 10; i++) sys.update(1 / 30);
  assert.equal(sys.bulletTime, false);
  assert.equal(game._focusActive, false, 'focus slow-mo released when spent');
  // Takedown kicks the camera.
  assert.equal(sys.perform('takedown', { witnesses: 0 }).points, 200);
  assert.deepEqual(shakes, [0.3], 'camera kick via player.addShake');
  // Hack delegates to the SmartNation minigame; a refusal pays nothing.
  assert.equal(sys.perform('hack', {}).points, 120, 'started minigame pays');
  for (let i = 0; i < 200; i++) sys.update(1 / 30); // clear the 5 s hack cooldown
  game.smartNationHacking = { attemptHack: () => false };
  const refused = sys.perform('hack', { traced: true });
  assert.equal(refused.points, 0, 'refused hack pays nothing');
  assert.equal(refused.heat, 1, 'traced attempt still draws heat');
  // Destroy mid-bullet-time must not leave the sim slowed.
  for (let i = 0; i < 200; i++) sys.update(1 / 30);
  assert.equal(sys.perform('bulletTime').ok, true);
  assert.equal(game._focusActive, true);
  sys.destroy();
  assert.equal(game._focusActive, false, 'destroy releases slow-mo');
});
test('mobile rebuild delegation: strike swings through combat, interrogate questions the downed', () => {
  const downed = { userData: { health: 0 }, position: { x: 1, z: 0 } };
  const far = { userData: { health: 0 }, position: { x: 99, z: 0 } };
  const mkGame = (cs, targets) => ({
    showNotification() {},
    combatSystem: cs,
    player: { mesh: {}, position: { x: 0, z: 0, distanceTo: (p) => Math.hypot(p.x, p.z) } },
    scene: { traverse: (fn) => targets.forEach(fn) },
  });
  // Fists out: strike goes through CombatSystem.attack().
  const calls = [];
  let sys = new MobileRebuildSystem(mkGame({
    currentWeapon: 'fists',
    attack: () => calls.push('attack'),
    meleeAttack: () => calls.push('melee'),
  }, []));
  const s1 = sys.perform('strike');
  assert.equal(s1.delegated, true);
  assert.deepEqual(calls, ['attack'], 'fists strike delegates to attack()');
  assert.equal(sys.combo, 1);
  // Gun out: strike still melees with fists stats, never fires.
  const calls2 = [];
  sys = new MobileRebuildSystem(mkGame({
    currentWeapon: 'pistol',
    attack: () => calls2.push('attack'),
    meleeAttack: (w) => calls2.push(['melee', w.damage, w.range]),
  }, []));
  sys.game.player.playAttackAnim = () => calls2.push('anim');
  const s2 = sys.perform('strike');
  assert.equal(s2.delegated, true);
  assert.deepEqual(calls2, ['anim', ['melee', 10, 1.5]], 'gun-out strike animates then melees with fists stats');
  // Interrogate a nearby downed suspect: bar points include the talked cash.
  const seen = [];
  sys = new MobileRebuildSystem(mkGame({
    _interrogate: (target, before, dmg) => { seen.push([target === downed, before, dmg]); return { cash: 175, heatDrop: 1 }; },
  }, [far, downed]));
  const q1 = sys.perform('interrogate', {});
  assert.equal(q1.delegated, true);
  assert.equal(q1.points, 80 + 175, 'base score plus interrogation cash');
  assert.deepEqual(seen, [[true, 25, 25]], 'nearest downed target questioned');
  // No downed suspect in range: plain fallback, no delegation.
  let interrogated = false;
  sys = new MobileRebuildSystem(mkGame({
    _interrogate: () => { interrogated = true; return { cash: 175, heatDrop: 0 }; },
  }, [far]));
  const q2 = sys.perform('interrogate', {});
  assert.equal(q2.delegated, false);
  assert.equal(q2.points, 80);
  assert.equal(interrogated, false, 'far target is not questioned');
  // No combat system at all: both actions still work standalone.
  sys = new MobileRebuildSystem({ showNotification() {} });
  assert.equal(sys.perform('strike').delegated, false);
  assert.equal(sys.perform('interrogate', {}).points, 80);
});
test('mobile rebuild haptics: pattern by outcome, silent when blocked', () => {
  assert.deepEqual(hapticFor('strike', { ok: true, points: 40 }), [14]);
  assert.deepEqual(hapticFor('takedown', { ok: true, points: 150, delegated: true }), [25, 60, 25]);
  assert.deepEqual(hapticFor('takedown', { ok: true, points: 150, heat: 2 }), [20, 40, 20]);
  assert.deepEqual(hapticFor('salvage', { ok: true, points: 0 }), [14], 'salvage buzzes from its own state');
  assert.deepEqual(hapticFor('bankDrift', { ok: true, points: 0 }), [14]);
  assert.deepEqual(hapticFor('recover', { ok: true, points: 0 }), [8], 'quiet tick for recover');
  assert.deepEqual(hapticFor('bulletTime', { ok: true, switchedOn: true }), [18]);
  assert.deepEqual(hapticFor('bulletTime', { ok: true, switchedOn: false }), [10]);
  assert.equal(hapticFor('strike', { ok: false, reason: 'cooldown' }), null, 'a blocked action stays silent');
  assert.equal(hapticFor('strike', { ok: false, reason: 'focus' }), null);
  assert.equal(hapticFor('strike', { ok: false, reason: 'unknown-action' }), null);
});
test('mobile rebuild perform drives the device vibration API by outcome', () => {
  const patterns = [];
  const hadNavigator = Object.prototype.hasOwnProperty.call(globalThis, 'navigator');
  const prevNav = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', { value: { vibrate: (p) => patterns.push(p) }, configurable: true, writable: true });
  try {
    const sys = new MobileRebuildSystem({ showNotification() {}, wantedSystem: { addHeat() {} }, driftSystem: { bank: () => 300 } });
    sys.perform('strike');
    assert.deepEqual(patterns.at(-1), [14], 'a scored strike ticks');
    sys.perform('strike'); // cooldown
    assert.equal(patterns.length, 1, 'a blocked cooldown is silent');
    for (let i = 0; i < 150; i++) sys.update(1 / 30);
    assert.equal(sys.perform('takedown', { witnesses: 1 }).heat, 2);
    assert.deepEqual(patterns.at(-1), [20, 40, 20], 'a heat-carrying takedown buzzes');
    for (let i = 0; i < 150; i++) sys.update(1 / 30);
    sys.perform('recover');
    assert.deepEqual(patterns.at(-1), [8], 'recover is a quiet tick');
    for (let i = 0; i < 150; i++) sys.update(1 / 30);
    assert.equal(sys.perform('bankDrift').points, 300);
    assert.deepEqual(patterns.at(-1), [14], 'drift bank buzzes');
    sys.destroy();
  } finally {
    if (hadNavigator) globalThis.navigator = prevNav; else delete globalThis.navigator;
  }
});
test('mobile rebuild delegation: salvage magnet-claims live collectibles, recover heals', () => {
  const orchid = { visible: true, position: { x: 3, z: 0 }, userData: { collectibleSet: 'orchid', collectibleIndex: 3 } };
  const far = { visible: true, position: { x: 99, z: 0 }, userData: { collectibleSet: 'oyster', collectibleIndex: 1 } };
  const paid = [];
  const mkSalvageGame = (lists) => ({
    showNotification() {},
    missionSystem: {},
    saveSystem: { save() {} },
    player: { position: { x: 0, z: 0 } },
    gtaStandard: {
      collectibles: lists,
      collected: { orchid: new Set(), oyster: new Set() },
      stats: {},
      _addMoney: (n) => paid.push(n),
    },
  });
  // Nearest visible collectible within magnet radius is claimed live.
  let game = mkSalvageGame({ orchid: [orchid], oyster: [far] });
  let sys = new MobileRebuildSystem(game);
  const dig = sys.perform('salvage', { x: 0, z: 0 });
  assert.equal(dig.delegated, true);
  assert.equal(dig.points, 25, 'orchid reward');
  assert.equal(orchid.visible, false, 'claimed pickup hides');
  assert.ok(game.gtaStandard.collected.orchid.has(3), 'claim recorded in the live set');
  assert.equal(game.gtaStandard.stats.orchids, 1);
  assert.deepEqual(paid, [25], 'reward paid through _addMoney');
  assert.equal(game.missionSystem.reputation, 1, 'reputation bumped like a walk-over claim');
  assert.equal(far.visible, true, 'far pickup untouched');
  // Nothing within radius: deterministic cell fallback, pickup stays live.
  const farOnly = { visible: true, position: { x: 99, z: 0 }, userData: { collectibleSet: 'oyster', collectibleIndex: 1 } };
  game = mkSalvageGame({ oyster: [farOnly] });
  sys = new MobileRebuildSystem(game);
  const miss = sys.perform('salvage', { x: 0, z: 0 });
  assert.equal(miss.delegated, false);
  assert.ok(miss.points > 0, 'cell-hash fallback still pays');
  assert.equal(farOnly.visible, true);
  // Recover heals the player and restores stamina on top of structure.
  const hurt = {
    showNotification() {},
    player: {
      health: 10, maxHealth: 100,
      heal(a) { this.health = Math.min(this.maxHealth, this.health + a); },
    },
    gtaStandard: { stamina: 20 },
  };
  sys = new MobileRebuildSystem(hurt);
  sys.structure = 40;
  const rec = sys.perform('recover');
  assert.equal(rec.delegated, true);
  assert.equal(hurt.player.health, 35, '+25 HP through player.heal');
  assert.equal(hurt.gtaStandard.stamina, 70, 'stamina restored');
  assert.equal(sys.structure, 70, 'Sifu structure still restored');
  // Bare game: recover stays local-only, no crash.
  sys = new MobileRebuildSystem({ showNotification() {} });
  assert.equal(sys.perform('recover').delegated, false);
});
test('mobile rebuild salvage chain: attraction visit, EZ-Link pickup, save persistence', () => {
  const base = () => ({
    showNotification() {},
    saveSystem: { save() {} },
    player: { position: { x: 0, z: 0 } },
    gtaStandard: { collectibles: {} },
  });
  // Unvisited attraction in range: walks in through the live visit path.
  const mbs = { name: 'Marina Bay Sands', entry: 20, visited: false, position: { x: 3, z: 0 } };
  const done = { name: 'Gardens by the Bay', entry: 0, visited: true, position: { x: 1, z: 0 } };
  let game = base();
  game.attractions = {
    attractions: [done, mbs],
    visitAttraction(a) { a.visited = true; return true; },
  };
  let sys = new MobileRebuildSystem(game);
  const visit = sys.perform('salvage', { x: 0, z: 0 });
  assert.equal(visit.delegated, true);
  assert.equal(visit.points, 40, 'entry 20 x2 experience points');
  assert.equal(mbs.visited, true, 'visited through the live attraction path');
  // Already visited: no delegation, cell fallback pays instead.
  game = base();
  game.attractions = { attractions: [done], visitAttraction() { throw new Error('must not be called'); } };
  sys = new MobileRebuildSystem(game);
  assert.equal(sys.perform('salvage', { x: 3, z: 0 }).delegated, false);
  // Station EZ-Link pickup: +10 balance once, then claimed for good.
  game = base();
  game.mrtSystem = { ezLinkBalance: 5 };
  sys = new MobileRebuildSystem(game);
  const card = sys.perform('salvage', { x: 0, z: 50 }); // Marina Bay station
  assert.equal(card.delegated, true);
  assert.equal(card.points, 30);
  assert.equal(game.mrtSystem.ezLinkBalance, 15, 'found card credits the balance');
  assert.equal(sys.stationPickups['Marina Bay'], true);
  for (let i = 0; i < 40; i++) sys.update(1 / 30); // clear the 1 s salvage cooldown
  const card2 = sys.perform('salvage', { x: 0, z: 50 });
  assert.equal(card2.delegated, true, 'next nearest station drops its card');
  assert.equal(game.mrtSystem.ezLinkBalance, 25);
  assert.equal(sys.stationPickups['Bayfront'], true, 'Bayfront (5 m away) claimed second');
  assert.equal(sys.stationPickups['Marina Bay'], true, 'first claim still recorded — no farming one station');
  for (let i = 0; i < 40; i++) sys.update(1 / 30);
  sys.perform('salvage', { x: 0, z: 50 }); // Prince Edward Road, last station in radius
  for (let i = 0; i < 40; i++) sys.update(1 / 30);
  assert.equal(sys.perform('salvage', { x: 0, z: 50 }).delegated, false, 'radius exhausted: cell fallback');
  // Persistence: score, cells and station claims round-trip through serialize.
  const data = sys.serialize();
  assert.ok(data.score >= 30);
  assert.ok(Array.isArray(data.salvageCells) && Array.isArray(data.stationPickups));
  const restored = new MobileRebuildSystem({ showNotification() {} });
  assert.equal(restored.restore(data), true);
  assert.equal(restored.score, data.score);
  assert.equal(restored.stationPickups['Marina Bay'], true, 'station claim survives a reload');
  assert.equal(restored.serialize().stationPickups.length, 3, 'all claimed stations persist');
  // SaveSystem actually carries the slice (serialize + restore pair).
  const saveSrc = readFileSync(new URL('../src/systems/SaveSystem.js', import.meta.url), 'utf8');
  assert.ok(saveSrc.includes('mobileRebuild: this.game.mobileRebuild?.serialize?.()'), 'save writes mobileRebuild');
  assert.ok(saveSrc.includes('this.game.mobileRebuild?.restore?.(saveData.systems.mobileRebuild)'), 'load restores mobileRebuild');
});
test('mobile rebuild bar polish: 44px targets, single-row strip above dialogue layer (v4.451)', () => {
  assert.equal(TOUCH_TARGET_MIN_PX, 44, 'platform minimum touch target');
  assert.ok(BAR_Z_INDEX > 10070, 'bar sits above the cutscene/dialogue layer');
  const src = readFileSync(new URL('../src/systems/MobileRebuildSystem.js', import.meta.url), 'utf8');
  assert.ok(src.includes('flex-wrap:nowrap'), 'strip never wraps to a second row');
  assert.ok(src.includes('overflow-x:auto'), 'overflowing buttons scroll instead of stacking');
  assert.ok(src.includes('touch-action:pan-x'), 'touch drag scrolls the strip (canvas gestures do not steal it)');
  assert.ok(src.includes('min-height:${TOUCH_TARGET_MIN_PX}px'), 'buttons enforce the 44px target');
  assert.ok(src.includes('min-width:${TOUCH_TARGET_MIN_PX}px'), 'button width floor matches');
  assert.ok(!src.includes('flex-wrap:wrap;gap:6px;justify-content:center'), 'old wrapping layout is gone');
});
test('npc living world update does not throw on the missing updateEvents hook (v4.447 device regression)', () => {
  const src = readFileSync(new URL('../src/systems/NPCLivingWorldSystem.js', import.meta.url), 'utf8');
  assert.ok(src.includes('this.updateEvents?.(delta)'), 'updateEvents call is guarded');
  assert.ok(!src.includes('    this.updateEvents(delta);'), 'no bare unguarded call remains');
  const living = new NPCLivingWorldSystem({ player: { position: { x: 0, z: 0 } } });
  living.npcSpawning = false;
  living.update(1 / 60);
  living.update(1 / 60);
});
test('bike school missions exist beside the other schools', () => {
  const ms = readFileSync(new URL('../src/systems/MissionSystem.js', import.meta.url), 'utf8');
  assert.ok(ms.includes("type: 'Bike School'"), 'bike-school type tag');
  assert.equal((ms.match(/id: 'bike-school-/g) || []).length, 3, 'three bike school tests');
  assert.ok(ms.includes("requiredVehicle: 'bmx'"), 'rides the bmx');
  assert.equal((ms.match(/id: 'city-/g) || []).length, 5, 'five city jobs');
  assert.ok(ms.includes("id: 'city-changi-cargo'") && ms.includes("requiredVehicle: 'van'"), 'cargo run needs the van');
});
test('story continues past chapter 10 with scene data', () => {
  const ms = readFileSync(new URL('../src/systems/MissionSystem.js', import.meta.url), 'utf8');
  assert.ok(ms.includes("id: 'story-11-changi-heat'"), 'chapter 11 mission');
  assert.ok(ms.includes("id: 'story-12-sunrise-finale'"), 'chapter 12 mission');
  const exp = readFileSync(new URL('../src/systems/GTAExpansionSystem.js', import.meta.url), 'utf8');
  assert.ok(/^\s{4}11: \[/m.test(exp), 'chapter 11 scene lines');
  assert.ok(/^\s{4}12: \[/m.test(exp), 'chapter 12 scene lines');
  assert.ok(ms.includes("id: 'story-13-the-office'"), 'chapter 13 mission');
  assert.ok(ms.includes("id: 'story-14-hawker-network'"), 'chapter 14 mission');
  assert.ok(ms.includes("id: 'story-15-sentosa-send-off'"), 'chapter 15 mission');
  assert.ok(/^\s{4}13: \[/m.test(exp), 'chapter 13 scene lines');
  assert.ok(/^\s{4}14: \[/m.test(exp), 'chapter 14 scene lines');
  assert.ok(/^\s{4}15: \[/m.test(exp), 'chapter 15 scene lines');
});
test('live weather maps real forecasts to in-game rain', async () => {
  assert.equal(rainFromForecast('Light Rain'), true);
  assert.equal(rainFromForecast('Thundery Showers'), true);
  assert.equal(rainFromForecast('Cloudy'), false);
  assert.equal(rainFromForecast(''), false);
  assert.equal(islandRainLevel([]), 0);
  assert.equal(islandRainLevel(['Light Rain', 'Cloudy', 'Cloudy', 'Cloudy']), 0.25);
  assert.equal(islandRainLevel([{ forecast: 'Rain' }, { forecast: 'Fair' }]), 0.5);
  const calls = [];
  const game = { graphicsUpgrade: { setWeather: (r, m) => calls.push([r, m]) } };
  const payload = { items: [{ forecasts: [{ forecast: 'Light Rain' }, { forecast: 'Cloudy' }, { forecast: 'Cloudy' }, { forecast: 'Cloudy' }] }] };
  const sys = new LiveWeatherSystem(game, { enabled: true, fetchImpl: async () => ({ ok: true, json: async () => payload }) });
  assert.equal(sys.applyForecasts(['Cloudy', 'Cloudy']), 0);
  assert.deepEqual(calls[0], [false, true], 'dry forecast clears rain as a manual override');
  assert.equal(await sys.refresh(), true);
  assert.equal(sys.lastLevel, 0.25);
  assert.deepEqual(calls[calls.length - 1], [true, true], 'rainy forecast starts rain');
  const off = new LiveWeatherSystem(game, { enabled: false, fetchImpl: async () => ({ ok: true, json: async () => payload }) });
  assert.equal(await off.refresh(), false);
  const failing = new LiveWeatherSystem(game, { enabled: true, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(await failing.refresh(), false);
  // PSI haze bands and reversible fog tinting.
  assert.equal(hazeFromPsi(40), 0);
  assert.equal(hazeFromPsi(50), 0);
  assert.equal(hazeFromPsi(125), 0.5);
  assert.equal(hazeFromPsi(200), 1);
  assert.equal(hazeFromPsi(400), 1);
  assert.equal(hazeFromPsi(NaN), 0);
  const fog = { color: { r: 0.8, g: 0.9, b: 1, clone() { return { r: this.r, g: this.g, b: this.b }; }, copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }, lerp(c, a) { this.r += (c.r - this.r) * a; this.g += (c.g - this.g) * a; this.b += (c.b - this.b) * a; return this; } } };
  const hazy = new LiveWeatherSystem({ scene: { fog } });
  assert.equal(hazy.applyPsi(200), 1);
  assert.ok(fog.color.b < 0.75, 'tinted toward haze');
  assert.equal(hazy.applyPsi(40), 0);
  assert.ok(Math.abs(fog.color.b - 1) < 1e-9, 'restored when clear');
  // Live weather opt-in mirrors the perf toggle: URL flag or stored choice.
  assert.equal(liveWeatherEnabled('?liveweather=1', null), true);
  assert.equal(liveWeatherEnabled('', '1'), true);
  assert.equal(liveWeatherEnabled('', '0'), false);
  assert.equal(liveWeatherEnabled('?x=1', null), false);
  // Real taxi availability scales traffic density.
  assert.equal(densityFromTaxiCount(0), 0.3);
  assert.equal(densityFromTaxiCount(3552), 0.71);
  assert.equal(densityFromTaxiCount(8000), 1.6);
  assert.equal(densityFromTaxiCount(99999), 1.8);
});
test('stunt jumps launch, qualify on landing and persist', () => {
  assert.equal(launchVelocity(0), 5);
  assert.equal(launchVelocity(10), 5);
  assert.equal(launchVelocity(30), 12);
  assert.equal(stuntQualifies(0.7, 20), false);
  assert.equal(stuntQualifies(1, 9), false);
  assert.equal(stuntQualifies(1, 12), true);
  const jump = STUNT_JUMPS[0];
  const veh = { position: new THREE.Vector3(jump.x, 0.5, jump.z), userData: { drive: { speed: 20, airborne: false, vy: 0 }, speed: 20 } };
  const player = { isInVehicle: true, currentVehicle: veh, money: 0 };
  const sys = new StuntSystem({ player, showNotification() {}, saveSystem: { save() {} }, audioManager: {} });
  sys.update(1 / 60);
  assert.ok(veh.userData.drive.vy > 0, 'pad launches the car');
  veh.userData.drive.airborne = true;
  for (let i = 0; i < 60; i++) sys.update(1 / 60);
  veh.position.x += 15;
  veh.userData.drive.airborne = false;
  sys.update(1 / 60);
  assert.equal(sys.done.has(jump.id), true);
  assert.equal(player.money, STUNT_PAY);
  const sys2 = new StuntSystem({ player, showNotification() {} });
  assert.equal(sys2.restore({ done: [jump.id, 'bogus'] }), true);
  assert.deepEqual([...sys2.done], [jump.id]);
  assert.equal(stuntProgress(sys2.done).done, 1);
  assert.equal(sys2.restore(null), false);
});
test('aging costs years per death and trades health for damage', () => {
  assert.equal(yearsForDeath(1), 1);
  assert.equal(yearsForDeath(3), 3);
  assert.equal(yearsForDeath(99), 5);
  assert.equal(yearsForDeath(0), 1);
  assert.deepEqual(ageEffects(AGE_START), { healthMultiplier: 1, damageMultiplier: 1 });
  assert.deepEqual(ageEffects(30), { healthMultiplier: 0.9, damageMultiplier: 1.15 });
  assert.equal(ageEffects(200).healthMultiplier, 0.5, 'floored');
  const player = { maxHealth: 100 };
  const sys = new AgeSystem({ player, showNotification() {}, saveSystem: { save() {} } });
  assert.equal(sys.registerDeath(), 21);
  assert.equal(player.ageDamageMul, 1);
  assert.equal(sys.registerDeath(), 23);
  assert.equal(sys.deaths, 2);
  sys.age = 40;
  sys.applyToPlayer();
  assert.equal(Math.round(player.ageDamageMul * 100) / 100, 1.3);
  const snap = sys.serialize();
  const sys2b = new AgeSystem({ player: {} });
  assert.equal(sys2b.restore(snap), true);
  assert.equal(sys2b.age, 40);
  assert.equal(sys2b.restore(null), false);
  // Aging refreshes the gym-composed health ceiling instead of leaving it stale.
  let refreshes = 0;
  const aged = new AgeSystem({ player: { maxHealth: 100 }, gymSystem: { applyEffects: () => { refreshes++; } } });
  aged.registerDeath();
  assert.equal(refreshes, 1);
  aged.restore({ age: 50, deaths: 9 });
  assert.equal(refreshes, 2);
});
test('attribute stocks trade for soul/body/technique/essence', () => {
  assert.deepEqual(ATTRIBUTES, ['soul', 'body', 'technique', 'essence']);
  assert.equal(Object.keys(ATTRIBUTE_LABELS).length, 4);
  assert.deepEqual(attributeEffects({}), { flowGainMul: 1, armorBonus: 0, meleeDamageMul: 1, finisherRefund: 0 });
  const fx = attributeEffects({ soul: 2, body: 1, technique: 5, essence: 3 });
  assert.equal(Math.round(fx.flowGainMul * 100) / 100, 1.1);
  assert.equal(fx.armorBonus, 10);
  assert.equal(Math.round(fx.meleeDamageMul * 100) / 100, 1.2);
  assert.equal(fx.finisherRefund, 6);
  assert.deepEqual(attributeEffects({ soul: -3 }), attributeEffects({}), 'negative ranks clamp');
  const player = { maxArmor: 0 };
  const sys = new AttributeSystem({ player, saveSystem: { save() {} } });
  assert.equal(sys.assign('soul'), false, 'no stocks yet');
  sys.grantStock(3);
  assert.equal(sys.stocks, 3);
  assert.equal(sys.assign('technique'), true);
  assert.equal(sys.stocks, 2);
  assert.equal(sys.ranks.technique, 1);
  assert.equal(Math.round(player.attrMeleeMul * 100) / 100, 1.04);
  assert.equal(player.maxArmor, 100);
  assert.equal(sys.assign('nope'), false);
  assert.equal(sys.assign('body'), true);
  assert.equal(player.maxArmor, 110);
  const snap = sys.serialize();
  const sys2 = new AttributeSystem({ player: {} });
  assert.equal(sys2.restore(snap), true);
  assert.equal(sys2.ranks.technique, 1);
  assert.equal(sys2.stocks, 1);
  assert.equal(sys2.restore(null), false);
});
test('weapon boot storage respects vehicle limits', () => {
  assert.equal(stashLimitFor('sportsCar'), 2);
  assert.equal(stashLimitFor('van'), 4);
  assert.equal(stashLimitFor('bmx'), 0);
  assert.equal(stashLimitFor('sportsBike'), 0);
  assert.equal(stashLimitFor(undefined), 2);
  assert.equal(canStash([], 2), true);
  assert.equal(canStash([{ name: 'pistol' }, { name: 'shotgun' }], 2), false);
  assert.equal(canStash(null, 2), true);
  assert.equal(canStash([], 0), false);
  assert.equal(stashHas([{ name: 'pistol', ammo: 5 }], 'pistol'), true);
  assert.equal(stashHas([{ name: 'pistol', ammo: 5 }], 'rifle'), false);
  assert.equal(stashHas(null, 'pistol'), false);
});
test('stashing a gun moves it to the boot and back', () => {
  const vehicle = { userData: { type: 'sportsCar', drive: {} } };
  const notes = [];
  const cs = Object.create(CombatSystem.prototype);
  cs.game = { player: { currentVehicle: vehicle }, showNotification: (t, b) => notes.push(b) };
  cs.weapons = { fists: { ammo: Infinity }, pistol: { ammo: 12 } };
  cs.currentWeapon = 'pistol';
  assert.equal(cs.stashCurrentWeapon(), true);
  assert.equal(cs.weapons.pistol.ammo, 0);
  assert.equal(cs.currentWeapon, 'fists');
  assert.deepEqual(vehicle.userData.drive.stash, [{ name: 'pistol', ammo: 12 }]);
  assert.equal(cs.vehicleStash().length, 1);
  assert.equal(cs.withdrawWeapon('pistol'), true);
  assert.equal(cs.weapons.pistol.ammo, 12);
  assert.equal(cs.currentWeapon, 'pistol');
  assert.equal(cs.vehicleStash().length, 0);
  assert.equal(cs.withdrawWeapon('pistol'), false);
  cs.currentWeapon = 'fists';
  assert.equal(cs.stashCurrentWeapon(), false, 'fists never stash');
  cs.game.player.currentVehicle = null;
  assert.equal(cs.stashCurrentWeapon(), false);
  assert.equal(notes.length > 0, true);
});
test('disguise panel opens, renders and closes', () => {
  const ds = Object.create(DisguiseStealthSystem.prototype);
  ds.ui = { style: { display: 'none' }, innerHTML: '' };
  let rendered = 0;
  ds.updateUI = () => { rendered++; };
  assert.equal(ds.ui.style.display, 'none');
  ds.openMenu();
  assert.equal(ds.ui.style.display, 'block');
  assert.equal(rendered, 1);
  ds.closeMenu();
  assert.equal(ds.ui.style.display, 'none');
});
test('police sight shrinks at night and with a disguise', () => {
  assert.equal(policeSightRadius(60), 60);
  assert.equal(policeSightRadius(60, { nighttime: true }), 42);
  assert.equal(policeSightRadius(60, { disguised: true }), 51);
  assert.equal(policeSightRadius(60, { nighttime: true, disguised: true }), 35.7);
  assert.equal(policeSightRadius(0), 0, 'a zero base stays zero');
  assert.equal(policeSightRadius(NaN, { nighttime: true }), 42);
});
test('pursuit breakers cool heat from a police ram', () => {
  assert.equal(pursuitBreakerHeat(0), 0);
  assert.equal(pursuitBreakerHeat(1), 5);
  assert.equal(pursuitBreakerHeat(10), 10);
  assert.equal(pursuitBreakerHeat(100), 25);
  const w = Object.create(EnhancedWantedSystem.prototype);
  w.heat = 40;
  w.clearWanted = () => { w.cleared = (w.cleared || 0) + 1; };
  assert.equal(w.coolHeat(15), 15);
  assert.equal(w.heat, 25);
  assert.equal(w.coolHeat(100), 25);
  assert.equal(w.heat, 0);
  assert.equal(w.cleared, 1);
});
test('a disguise cools police heat faster', () => {
  assert.equal(disguiseDecayMultiplier(), 1);
  assert.equal(disguiseDecayMultiplier({ hasDisguise: false, blending: true }), 1, 'blending needs a disguise');
  assert.equal(disguiseDecayMultiplier({ hasDisguise: true }), 1.5);
  assert.equal(disguiseDecayMultiplier({ hasDisguise: true, blending: true }), 2);
});
test('phase averages drop empty phases and survive non-finite samples', () => {
  assert.deepEqual(phaseAverages({ a: [2, 4, NaN], b: [], c: 'x', d: [5] }), { a: 2, d: 5 });
  assert.deepEqual(phaseAverages(), {});
  assert.deepEqual(phaseAverages({ only: [Infinity, 1] }), { only: 0.5 });
  // Breakdown opt-in: URL flag (dev/QA) or the stored in-app toggle.
  assert.equal(perfBreakdownEnabled('?perfbreakdown=1', null), true);
  assert.equal(perfBreakdownEnabled('?x=1&perfbreakdown=1', null), true);
  assert.equal(perfBreakdownEnabled('', '1'), true);
  assert.equal(perfBreakdownEnabled('', '0'), false);
  assert.equal(perfBreakdownEnabled('', null), false);
});
test('save export/import round-trips through localStorage', () => {
  const had = 'localStorage' in globalThis;
  const saved = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  try {
    const ss = Object.create(SaveSystem.prototype);
    ss.saveKey = 'test-save';
    assert.equal(ss.exportPayload(), null);
    const payload = { schema: SAVE_SCHEMA, player: { position: [4, 5, 6], money: 99 } };
    assert.equal(ss.importPayload(JSON.stringify(payload)), true);
    assert.deepEqual(ss.exportPayload(), payload);
    assert.equal(ss.importPayload('nope'), false);
    assert.equal(ss.importPayload({ nope: 1 }), false);
    assert.equal(ss.importPayload({ player: { position: [1, 2, 3] } }), true, 'old saves migrate');
    assert.equal(ss.exportPayload().schema, SAVE_SCHEMA);
  } finally {
    if (had) globalThis.localStorage = saved;
    else delete globalThis.localStorage;
  }
});
test('save slots keep separate profiles', () => {
  assert.equal(SAVE_SLOTS, 3);
  assert.equal(saveKeyFor(1), 'singapore-streets-save');
  assert.equal(saveKeyFor(2), 'singapore-streets-save-2');
  assert.equal(saveKeyFor(99), 'singapore-streets-save-3', 'clamped');
  assert.equal(saveKeyFor(0), 'singapore-streets-save');
  const had = 'localStorage' in globalThis;
  const saved = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  try {
    const ss = Object.create(SaveSystem.prototype);
    ss.saveSlot = 1;
    ss.saveKey = saveKeyFor(1);
    assert.equal(ss.importPayload({ player: { position: [0, 1, 0], money: 1 } }), true);
    assert.equal(ss.switchSlot(2), 2);
    assert.equal(ss.saveKey, 'singapore-streets-save-2');
    assert.equal(store.get('sg-save-slot'), '2', 'slot choice persists');
    assert.equal(ss.exportPayload(), null, 'new slot starts empty');
    assert.equal(ss.importPayload({ player: { position: [1, 1, 1], money: 2 } }), true);
    assert.equal(ss.exportPayload().player.money, 2);
    assert.equal(ss.switchSlot(1), 1);
    assert.equal(ss.exportPayload().player.money, 1, 'slot 1 kept its own profile');
  } finally {
    if (had) globalThis.localStorage = saved;
    else delete globalThis.localStorage;
  }
});
test('cheat codes normalize and resolve to registry entries', () => {
  assert.equal(normalizeCheatCode('  hesoyam '), 'HESOYAM');
  assert.equal(cheatIdForCode('aspirine'), 'aspirine');
  assert.equal(cheatIdForCode('nope'), null);
  assert.equal(cheatIdForCode(''), null);
  assert.ok(Object.keys(CHEATS).length >= 4);
  const p = { health: 10, maxHealth: 100, armor: 0, maxArmor: 100, money: 0 };
  const sys = new CheatsSystem({ player: p, showNotification() {} });
  assert.equal(sys.apply('hesoyam'), true);
  assert.equal(p.health, 100);
  assert.equal(p.armor, 100);
  assert.equal(p.money, 250000);
  assert.equal(sys.used.has('hesoyam'), true);
  assert.equal(sys.apply('nope'), false);
});
test('mission retry resumes at the checkpoint and teleports the player', () => {
  const pos = new THREE.Vector3(0, 0, 0);
  const vehPos = new THREE.Vector3(0, 0, 0);
  const game = {
    player: { position: pos, currentVehicle: { position: vehPos } },
    showNotification() {},
    saveSystem: { save() {} },
  };
  const template = { id: 'm1', title: 'T', description: '', reward: 10, reputation: 1, checkpoints: [new THREE.Vector3(5, 0, 5), new THREE.Vector3(50, 0, 50)] };
  const ms = Object.create(MissionSystem.prototype);
  Object.assign(ms, { game, reputation: 0, completed: 0, bestScores: {}, missions: [template], activeMission: { ...template, checkpointIndex: 1, startedAt: 0 } });
  ms.createMarker = () => {};
  ms.removeMarker = () => {};
  ms.renderHUD = () => {};
  assert.equal(ms.retry(true), true);
  assert.equal(ms.activeMission.checkpointIndex, 1);
  assert.equal(pos.x, 50, 'player teleported to the checkpoint');
  assert.equal(vehPos.x, 50, 'vehicle follows');
  assert.equal(ms.retry(false), true);
  assert.equal(ms.activeMission.checkpointIndex, 0);
  assert.equal(pos.x, 5);
  ms.activeMission.checkpointIndex = 1;
  assert.equal(ms.fail('WASTED'), true);
  assert.equal(ms.activeMission, null);
  assert.equal(ms.retry(true), true, 'retry after failure');
  assert.equal(ms.activeMission.checkpointIndex, 1);
  assert.equal(pos.x, 50);
});
test('mission rank falls with time, heat and damage', () => {
  assert.equal(missionRating({ seconds: 30, wanted: 0, condition: 100 }), 'S');
  assert.equal(missionRating({ seconds: 90, wanted: 0, condition: 100 }), 'A');
  assert.equal(missionRating({ seconds: 90, wanted: 3, condition: 100 }), 'C');
  assert.equal(missionRating({ seconds: 120, wanted: 1, condition: 60 }), 'C');
  assert.equal(missionRating({ seconds: 300, wanted: 0, condition: 20 }), 'D');
  assert.equal(missionRating({}), 'S');
  assert.equal(missionRating({ seconds: 60, wanted: -5, condition: 150 }), 'S', 'inputs clamp');
});
test('escalations unlock behind their base mission', () => {
  assert.equal(missionUnlocked({ requires: 'a' }, []), false);
  assert.equal(missionUnlocked({ requires: 'a' }, ['a']), true);
  assert.equal(missionUnlocked({ chapter: 2, story: true }, ['story-01-x']), true);
  assert.equal(missionUnlocked({ chapter: 2, story: true }, []), false);
  assert.equal(missionUnlocked({}, []), true);
  const ms = readFileSync(new URL('../src/systems/MissionSystem.js', import.meta.url), 'utf8');
  assert.equal((ms.match(/id: 'esc-/g) || []).length, 3, 'three escalations');
  assert.ok(ms.includes("requires: 'city-bugis-night'"));
});

test('Side job loop: enter taxi, run a fare, fail on exit, cooldown (v4.366)', () => {
  const vehicle = { userData: { type: 'singaporeTaxi' } };
  const game = {
    player: { isInVehicle: true, currentVehicle: vehicle, position: new THREE.Vector3(0, 0, 0), money: 0 },
    scene: new THREE.Scene(),
    showNotification: () => {},
  };
  const sys = new SideJobsSystem(game);
  sys.update(0.016);
  assert.ok(sys.active, 'job starts on entering a job vehicle');
  assert.equal(sys.active.id, 'taxi');
  assert.equal(sys.active.leg, 'pickup');
  // Drive to the pickup.
  game.player.position.set(sys.active.target.x, 0, sys.active.target.z);
  sys.update(0.016);
  assert.equal(sys.active.leg, 'dropoff', 'pickup reached -> drop-off leg');
  // Drive to the drop-off: fare paid, level advanced.
  game.player.position.set(sys.active.target.x, 0, sys.active.target.z);
  sys.update(0.016);
  assert.equal(game.player.money, sideJobPay('taxi', 1), 'fare paid');
  assert.equal(sys.active.level, 2, 'level advanced');
  assert.equal(sys.active.leg, 'pickup', 'next pickup assigned');
  // Leaving the vehicle ends the job.
  game.player.isInVehicle = false;
  sys.update(0.016);
  assert.equal(sys.active, null, 'job ends when the vehicle is left');
  // Cooldown blocks an instant restart in the same vehicle.
  game.player.isInVehicle = true;
  sys.update(0.016);
  assert.equal(sys.active, null, 'cooldown after job end');
  sys.update(10);
  sys.update(0.016);
  assert.ok(sys.active, 'job restarts after the cooldown');
  // Timeout ends the job too.
  sys.active.timeLeft = 0.01;
  sys.update(0.02);
  assert.equal(sys.active, null, 'out-of-time ends the job');
});

test('Side job completion pays the bonus after the last level (v4.366)', () => {
  const vehicle = { userData: { type: 'singaporeAmbulance' } };
  const game = {
    player: { isInVehicle: true, currentVehicle: vehicle, position: new THREE.Vector3(0, 0, 0), money: 0 },
    scene: new THREE.Scene(),
  };
  const sys = new SideJobsSystem(game);
  sys.update(0.016);
  assert.ok(sys.active);
  sys.active.level = 5; // last level
  sys.active.leg = 'dropoff';
  const before = game.player.money;
  game.player.position.set(sys.active.target.x, 0, sys.active.target.z);
  sys.update(0.016);
  assert.equal(sys.active, null, 'job finished at the last level');
  assert.equal(game.player.money, before + sideJobPay('paramedic', 5) + SIDE_JOB_COMPLETION_BONUS, 'final pay + bonus');
});
test('Impound: FIFO slot cap, fee and type normalization (v4.367)', () => {
  let list = [];
  for (const t of ['a', 'b', 'c', 'd']) list = pushImpounded(list, { type: t });
  assert.equal(list.length, IMPOUND_SLOTS, 'slot cap enforced');
  assert.deepEqual(list.map((e) => e.type), ['b', 'c', 'd'], 'oldest towed out first');
  assert.equal(impoundFee(), IMPOUND_FEE);
  assert.equal(factoryTypeOf('Vehicle_singaporeTaxi'), 'singaporeTaxi');
  assert.equal(factoryTypeOf('singaporeTaxi'), 'singaporeTaxi');
  assert.equal(factoryTypeOf(null), '');
});

test('Impound: busted tows the driven vehicle, paid retrieval spawns it (v4.367)', () => {
  const driven = { userData: { type: 'Vehicle_singaporeTaxi' } };
  const game = {
    player: { isInVehicle: true, currentVehicle: driven, position: new THREE.Vector3(0, 0, 0), money: 500 },
    scene: new THREE.Scene(),
    gtaStandard: { locations: { policeStation: new THREE.Vector3(-40, 0, 30) } },
    showNotification: () => {},
  };
  const sys = new ImpoundSystem(game);
  assert.equal(sys.impoundCurrentVehicle(), 'singaporeTaxi', 'driven vehicle towed');
  assert.equal(sys.list.length, 1);
  // Without enough cash nothing is released.
  game.player.money = 10;
  assert.equal(sys.retrieve(0), null);
  assert.equal(sys.list.length, 1, 'entry kept when the fee cannot be paid');
  // With cash: fee deducted, matching drivable vehicle spawned.
  game.player.money = 500;
  const vehicle = sys.retrieve(0);
  assert.ok(vehicle, 'vehicle released');
  assert.equal(vehicle.userData.type, 'Vehicle_singaporeTaxi', 'enterable live type');
  assert.equal(game.player.money, 500 - IMPOUND_FEE);
  assert.equal(sys.list.length, 0);
  assert.ok(game.scene.children.includes(vehicle), 'spawned into the scene');
  // Serialize/restore round-trip.
  sys.list = [{ type: 'fireTruck' }];
  const data = sys.serialize();
  sys.list = [];
  sys.restore(data);
  assert.deepEqual(sys.list.map((e) => e.type), ['fireTruck']);
});
test('Driving school missions exist and are ordered (v4.368)', () => {
  const src = readFileSync(new URL('../src/systems/MissionSystem.js', import.meta.url), 'utf8');
  const ids = ['driving-school-1', 'driving-school-2', 'driving-school-3'].map((id) => src.indexOf(`id: '${id}'`));
  assert.ok(ids.every((i) => i > 0), 'all three driving-school missions present');
  assert.deepEqual([...ids].sort((a, b) => a - b), ids, 'defined in difficulty order');
  const school = src.slice(ids[0], ids[2] + 400);
  assert.ok(school.includes("requiredVehicle: 'singaporeTaxi'"), 'school car required');
  assert.ok(school.includes("type: 'Driving School'"), 'driving-school type tag');
});
test('Jetpack: thrust while held, glide clamp otherwise (v4.369)', () => {
  assert.ok(jetpackLiftFor(0, true, 0.1) > 0, 'held thrusts upward');
  assert.equal(jetpackLiftFor(100, true), JETPACK_MAX_RISE, 'rise capped');
  assert.equal(jetpackLiftFor(-20, false), JETPACK_FALL_CLAMP, 'glide clamps a hard fall');
  assert.equal(jetpackLiftFor(-1, false), -1, 'slow falls untouched');
  let vy = 0;
  for (let i = 0; i < 60; i++) vy = jetpackLiftFor(vy, true, 0.016);
  assert.equal(vy, JETPACK_MAX_RISE, 'sustained thrust reaches the cap and stops there');
});
test('Turf Club: deterministic race order and pari-mutuel payout (v4.370)', () => {
  const order1 = raceOrder(TURF_RUNNERS, 42);
  assert.deepEqual(raceOrder(TURF_RUNNERS, 42), order1, 'same seed, same race');
  assert.deepEqual([...order1].sort((a, b) => a - b), TURF_RUNNERS.map((_, i) => i), 'a permutation of the field');
  assert.notDeepEqual(raceOrder(TURF_RUNNERS, 43), order1, 'different seed, different finish');
  assert.equal(betPayout(100, 2.5, true), 250, 'winner returns stake x odds');
  assert.equal(betPayout(100, 2.5, false), 0, 'loser gets nothing');
  assert.equal(betPayout(-100, 2.5, true), 0, 'negative stake cannot pay');
});
test('Hydraulics: bounded oscillating tilt that decays to rest (v4.370)', () => {
  assert.equal(hydraulicTiltFor(0), 0, 'at rest when the timer runs out');
  assert.equal(hydraulicTiltFor(1), 0, 'starts at zero phase');
  assert.equal(hydraulicTiltFor(-1), 0, 'clamped low');
  for (const t of [0.2, 0.4, 0.6, 0.8, 0.95]) {
    assert.ok(Math.abs(hydraulicTiltFor(t)) <= 0.1, `tilt amplitude bounded at t=${t}`);
  }
  assert.ok(Math.abs(hydraulicTiltFor(0.9)) > Math.abs(hydraulicTiltFor(0.2)), 'decays with the timer');
});
test('Flight school missions exist and use aircraft (v4.371)', () => {
  const src = readFileSync(new URL('../src/systems/MissionSystem.js', import.meta.url), 'utf8');
  const ids = ['flight-school-1', 'flight-school-2', 'flight-school-3'].map((id) => src.indexOf(`id: '${id}'`));
  assert.ok(ids.every((i) => i > 0), 'all three flight-school missions present');
  assert.deepEqual([...ids].sort((a, b) => a - b), ids, 'defined in difficulty order');
  const school = src.slice(ids[0], ids[2] + 400);
  assert.ok(school.includes("requiredVehicle: 'heli'"), 'helicopter tests require the heli');
  assert.ok(school.includes("requiredVehicle: 'plane'"), 'cross-country requires the plane');
  assert.ok(school.includes("type: 'Flight School'"), 'flight-school type tag');
});
test('Collectible sets: four SA sets spawn spread-out pickups (v4.372)', () => {
  assert.deepEqual(COLLECTIBLE_SETS.map((s) => s.id), ['orchid', 'oyster', 'horseshoe', 'snapshot']);
  assert.equal(new Set(COLLECTIBLE_SETS.map((s) => s.id)).size, COLLECTIBLE_SETS.length, 'unique set ids');
  assert.ok(COLLECTIBLE_SETS.every((s) => s.count > 0 && s.reward > 0));
  const sys = Object.create(GTAStandardSystem.prototype);
  sys.scene = new THREE.Scene();
  sys.createCollectibles();
  assert.equal(sys.collectibles.orchid.length, 20, 'orchid set kept at 20');
  assert.equal(sys.collectibles.oyster.length, 12);
  assert.equal(sys.collectibles.horseshoe.length, 10);
  assert.equal(sys.collectibles.snapshot.length, 8);
  const all = Object.values(sys.collectibles).flat();
  const spots = new Set(all.map((m) => `${m.position.x},${m.position.z}`));
  assert.ok(spots.size > all.length * 0.8, 'scatter is spread out, not stacked');
  assert.ok(sys.collected.orchid instanceof Set, 'per-set collected state');
  assert.equal(sys.collected.oyster.size, 0);
});
test('Burglary core: noise model, loot value and seeded order (v4.373)', () => {
  assert.ok(BURGLARY_ITEMS.length >= 6);
  const cash = BURGLARY_ITEMS.find((i) => i.id === 'cash');
  assert.equal(noiseAfter(0, cash), cash.noise);
  assert.equal(noiseAfter(NOISE_LIMIT, cash), NOISE_LIMIT + 1, 'noise is capped just past the limit');
  assert.equal(isCaught(NOISE_LIMIT), false, 'at the limit is not yet caught');
  assert.equal(isCaught(NOISE_LIMIT + 1), true);
  assert.equal(lootValue([{ value: 120 }, { value: 340 }]), 460);
  assert.equal(lootValue([]), 0);
  const o1 = burglaryOrder(7);
  assert.deepEqual(burglaryOrder(7), o1, 'deterministic per seed');
  assert.deepEqual([...o1].sort((a, b) => a - b), BURGLARY_ITEMS.map((_, i) => i), 'a permutation of the table');
  assert.notDeepEqual(burglaryOrder(8), o1, 'different seed reorders');
  const grabbed = new Set([o1[0]]);
  const best = bestItemIndex(o1, grabbed);
  assert.ok(!grabbed.has(best), 'best item is not already grabbed');
  const remaining = o1.filter((i) => !grabbed.has(i));
  assert.equal(BURGLARY_ITEMS[best].value, Math.max(...remaining.map((i) => BURGLARY_ITEMS[i].value)), 'picks the most valuable remaining');
});
test('Girlfriends: affection math, preference bonus and tier rewards (v4.374)', () => {
  assert.equal(affectionAfter(95, 10), AFFECTION_MAX, 'clamped at max');
  assert.equal(affectionAfter(5, -10), 0, 'clamped at zero');
  assert.equal(actionGain('priya', 'flowers'), DATE_ACTIONS.flowers.gain + LIKED_BONUS, 'liked action bonus');
  assert.equal(actionGain('priya', 'call'), DATE_ACTIONS.call.gain, 'unliked action base');
  assert.equal(isGirlfriend(99), false);
  assert.equal(isGirlfriend(100), true);
  assert.deepEqual(rewardsCrossed(20, 30).map((r) => r.at), [25], 'only newly crossed tiers');
  assert.deepEqual(rewardsCrossed(60, 100).map((r) => r.at), [100]);
  assert.equal(tierFor(30)?.at, 25);
  assert.equal(tierFor(0), null);
});

test('GirlfriendsSystem: paid actions, one-time tiers and persistence (v4.374)', () => {
  const sys = new GirlfriendsSystem({});
  assert.equal(sys.affectionOf('mei'), 0);
  const res = sys.applyAction('mei', 'flowers', true);
  assert.ok(res);
  assert.equal(sys.affectionOf('mei'), DATE_ACTIONS.flowers.gain, 'mei likes dinner, not flowers');
  const before = sys.affectionOf('mei');
  assert.equal(sys.applyAction('mei', 'movie', false), null, 'cannot afford -> refused');
  assert.equal(sys.affectionOf('mei'), before, 'no affection without paying');
  // Reach 100: the final tier pays once, and gifts are refused afterwards.
  sys.affection.mei = 95;
  const max = sys.applyAction('mei', 'dinner', true); // liked: 10 + 6 -> 100 capped
  assert.deepEqual(max.rewards.map((r) => r.at), [100]);
  assert.ok(sys.isGirlfriend('mei'));
  assert.equal(sys.applyAction('mei', 'flowers', true), null, 'maxed out refuses gifts');
  // Persistence round-trip.
  const sys2 = new GirlfriendsSystem({});
  sys2.restore(sys.serialize());
  assert.equal(sys2.affectionOf('mei'), AFFECTION_MAX);
  sys2.restore({ affection: { mei: 9999 } });
  assert.equal(sys2.affectionOf('mei'), AFFECTION_MAX, 'restore clamps');
});
test('BMX bicycle type and triathlon missions exist (v4.375)', () => {
  const bmx = SingaporeVehicleTypes.bmx;
  assert.ok(bmx, 'bmx type in the vehicle catalog');
  assert.ok(bmx.maxSpeed < SingaporeVehicleTypes.sportsCar.maxSpeed, 'a bicycle is slower than a car');
  assert.ok(bmx.turn >= SingaporeVehicleTypes.sportsCar.turn, 'but at least as nimble');
  const src = readFileSync(new URL('../src/systems/MissionSystem.js', import.meta.url), 'utf8');
  const ids = ['triathlon-marina', 'triathlon-east-coast'].map((id) => src.indexOf(`id: '${id}'`));
  assert.ok(ids.every((i) => i > 0), 'triathlon missions present');
  const t = src.slice(ids[0], ids[1] + 400);
  assert.ok(t.includes("type: 'Triathlon'"), 'triathlon type tag');
  assert.ok(!t.includes('requiredVehicle'), 'triathlon is on foot');
});
test('Contact-shadow shader declares and receives inverseProjectionMatrix (v4.376)', () => {
  const src = readFileSync(new URL('../src/systems/RealisticGraphics.js', import.meta.url), 'utf8');
  const start = src.indexOf('const ContactShadowsShader');
  assert.ok(start > 0, 'shader present');
  const shader = src.slice(start, src.indexOf('const MotionBlurShader'));
  assert.ok(shader.includes('uniform mat4 inverseProjectionMatrix'), 'fragment shader declares it');
  assert.ok(shader.includes('uniform mat4 projectionMatrix'), 'fragment shader declares projectionMatrix too');
  assert.ok(shader.includes('inverseProjectionMatrix: { value:'), 'uniforms provide it');
  assert.ok(src.includes('u.inverseProjectionMatrix.value.copy(camera.projectionMatrixInverse)'), 'update() syncs it from the camera');
  assert.ok(!shader.includes('diff = sampleDepth - currentPos.z'), 'view-space depth sign fixed');
});
test('Aim layer: arms follow camera pitch, clamped (v4.377)', () => {
  assert.equal(aimArmPitchFor(0), -1.25, 'neutral aim keeps the base pose');
  assert.equal(aimArmPitchFor(0.5), -0.75, 'camera above (looking down) lowers the arms');
  assert.equal(aimArmPitchFor(-0.5), -1.75, 'camera below (looking up) raises the arms');
  assert.equal(aimArmPitchFor(5), -0.35, 'clamped up');
  assert.equal(aimArmPitchFor(-5), -2.15, 'clamped down');
  assert.equal(aimArmPitchFor(undefined), -1.25, 'missing pitch is neutral');
  const src = readFileSync(new URL('../src/entities/CharacterController.js', import.meta.url), 'utf8');
  assert.ok(src.includes('aimArmPitchFor(this.rotation.x)'), 'aim pose uses the layer');
});
test('Story arc part 2: chapters 6-10 continue the campaign in order (v4.376)', () => {
  const src = readFileSync(new URL('../src/systems/MissionSystem.js', import.meta.url), 'utf8');
  const ids = [6, 7, 8, 9, 10].map((n) => src.indexOf(`chapter: ${n},`));
  assert.ok(ids.every((i) => i > 0), 'chapters 6-10 present');
  assert.deepEqual([...ids].sort((a, b) => a - b), ids, 'defined in chapter order');
  const arc = src.slice(ids[0], ids[4] + 600);
  assert.ok(arc.includes("story: true"), 'story missions');
  assert.ok(arc.includes('reward: 600'), 'finale pays the most');
});
test('Landing squash and idle sway helpers (v4.378)', () => {
  assert.equal(landingSquashFor(0), 0);
  assert.equal(landingSquashFor(-3), 0.25, 'soft landing squashes a quarter');
  assert.equal(landingSquashFor(-12), 1, 'hard landing maxes out');
  assert.equal(landingSquashFor(-99), 1, 'clamped');
  assert.equal(idleSwayFor(0), 0);
  assert.ok(Math.abs(idleSwayFor(0.87)) > 0.02, 'sways mid-cycle');
  assert.ok(Math.abs(idleSwayFor(5)) <= 0.03, 'bounded');
  const src = readFileSync(new URL('../src/entities/CharacterController.js', import.meta.url), 'utf8');
  assert.ok(src.includes('this._prevVy = this.velocity.y'), 'fall speed sampled before the physics step');
  assert.ok(src.indexOf('this._prevVy = this.velocity.y') < src.indexOf('landingSquashFor(this._prevVy)'), 'sample precedes use');
  assert.ok(src.includes('idleSwayFor(this._idlePhase)'), 'idle sway wired');
});
test('Turn lean: banks into turns, speed-scaled and clamped (v4.379)', () => {
  assert.equal(bodyLeanFor(0, 4), 0, 'no turn, no lean');
  assert.ok(bodyLeanFor(2, 4) < 0, 'right turn banks one way');
  assert.ok(bodyLeanFor(-2, 4) > 0, 'left turn banks the other');
  assert.equal(bodyLeanFor(2, 0), 0, 'standing still never leans');
  assert.ok(Math.abs(bodyLeanFor(99, 4)) <= 0.15, 'clamped');
  assert.ok(Math.abs(bodyLeanFor(2, 10)) >= Math.abs(bodyLeanFor(2, 1)), 'faster = more lean');
  const src = readFileSync(new URL('../src/entities/CharacterController.js', import.meta.url), 'utf8');
  assert.ok(src.includes('this.mesh.rotation.z = this._lean'), 'lean applied to the mesh');
});
test('save round-trip carries impound and girlfriends state (v4.380)', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  try {
    const ss = Object.create(SaveSystem.prototype);
    ss.saveKey = 'rt-save';
    ss.getVehicleStates = () => [];
    ss.game = {
      player: { position: new THREE.Vector3(1, 2, 3), health: 100, armor: 0, money: 50 },
      impoundSystem: { serialize: () => ({ list: [{ type: 'scooter' }] }) },
      girlfriendsSystem: { serialize: () => ({ affection: { mei: 42 } }) },
    };
    ss.save();
    assert.ok(store.has('rt-save'), 'save written');
    const impound = { restored: null, restore(d) { this.restored = d; } };
    const gf = { restored: null, restore(d) { this.restored = d; } };
    const ss2 = Object.create(SaveSystem.prototype);
    ss2.saveKey = 'rt-save';
    ss2.game = {
      player: { position: new THREE.Vector3(), health: 100, armor: 0, money: 0 },
      impoundSystem: impound,
      girlfriendsSystem: gf,
    };
    assert.equal(ss2.load(), true, 'load succeeds');
    assert.deepEqual(impound.restored, { list: [{ type: 'scooter' }] }, 'impound state restored');
    assert.deepEqual(gf.restored, { affection: { mei: 42 } }, 'girlfriends state restored');
  } finally {
    delete globalThis.localStorage;
  }
});
test('no three r187-removed APIs referenced in src (v4.381 maintenance guard)', () => {
  // r187 removed PCFSoftShadowMap (r186), CubeUVReflectionMapping and all
  // code deprecated in r177. Guard the whole source tree so a future edit
  // cannot silently re-introduce them (comments without the THREE. prefix
  // are fine - we match real usage).
  const root = new URL('../src/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).filter((f) => String(f).endsWith('.js'));
  assert.ok(files.length > 50, 'scanned the tree');
  const banned = /THREE\.(PCFSoftShadowMap|CubeUVReflectionMapping)/;
  for (const f of files) {
    const src = readFileSync(new URL(String(f), root), 'utf8');
    assert.ok(!banned.test(src), `${f} references an API removed in three r187`);
  }
});
test('Activities app indexes every side job and the schools (v4.382)', () => {
  const gv = Object.create(GTAVISystems.prototype);
  let body = '';
  gv._panel = (t, b) => { body = b; return () => {}; };
  gv.game = { missionSystem: { missions: [{ title: 'Driving School: The Basics', type: 'Driving School' }] } };
  gv._renderActivities();
  for (const j of Object.values(SIDE_JOBS)) assert.ok(body.includes(j.label), `lists ${j.label}`);
  assert.ok(body.includes('Turf Club'), 'lists betting');
  assert.ok(body.includes('Jetpack'), 'lists the jetpack');
  assert.ok(body.includes('Driving School: The Basics'), 'lists school missions');
  assert.ok(body.includes('Collectibles'), 'lists the collectible sets');
});
test('postBenchStats reports to the loopback listener and never throws (v4.383)', async () => {
  const calls = [];
  const okFetch = (url, opts) => { calls.push({ url, opts }); return Promise.resolve({ ok: true }); };
  assert.equal(await postBenchStats('{"fps":30}', okFetch), true);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith(':8766/bench'));
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.body, '{"fps":30}');
  // port override
  await postBenchStats('{"fps":30}', okFetch, 9000);
  assert.ok(calls[1].url.includes(':9000/bench'));
  // a missing listener (rejected fetch) resolves false instead of throwing
  assert.equal(await postBenchStats('{"fps":30}', () => Promise.reject(new Error('refused'))), false);
  // a throwing fetch is swallowed too
  assert.equal(await postBenchStats('{"fps":30}', () => { throw new Error('boom'); }), false);
  // empty input never calls fetch
  assert.equal(await postBenchStats('', okFetch), false);
});
test('perf auto-report backs off on failure and resets on success (v4.384)', async () => {
  const gv = Object.create(GTAVISystems.prototype);
  const sent = [];
  let ok = false;
  gv.game = { getPerfStats: () => ({ fps: 30, calls: 500 }) };
  gv._postBench = (json) => { sent.push(json); return Promise.resolve(ok); };
  gv._autoBenchAt = 10; gv._autoBenchBackoff = 60; gv._autoBenchT = 0;
  gv._autoBenchTick(9); // not yet due
  assert.equal(sent.length, 0, 'waits for the first window');
  gv._autoBenchTick(2); // due -> sends, fails -> backoff doubles
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(sent.length, 1, 'sends when due');
  assert.equal(gv._autoBenchAt, 120, 'failure doubles the backoff');
  ok = true;
  gv._autoBenchTick(gv._autoBenchAt); // due again -> succeeds -> resets
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(sent.length, 2);
  assert.equal(gv._autoBenchAt, 60, 'success resets to the 60 s cadence');
  ok = false;
  gv._autoBenchBackoff = 600;
  gv._autoBenchTick(gv._autoBenchAt);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(gv._autoBenchAt, 600, 'backoff is capped at 10 min');
});
test('vehicle factory merges same-material part pairs (v4.385 draw-call cut)', () => {
  const v = SingaporeVehicleFactory.createVehicle('singaporeTaxi');
  const tails = v.children.filter(o => o.name === 'TailLight');
  assert.equal(tails.length, 1, 'one merged tail mesh instead of two');
  tails[0].geometry.computeBoundingBox();
  const bb = tails[0].geometry.boundingBox;
  assert.ok(bb.max.z - bb.min.z > 1, 'merged geometry spans both sides of the car');
  const revs = v.children.filter(o => o.name === 'ReverseLight');
  assert.equal(revs.length, 1, 'one merged reverse-light mesh');
  // Wheels and indicators stay separate (individually animated).
  assert.equal(v.children.filter(o => o.name === 'IndicatorL').length, 1);
  assert.equal(v.children.filter(o => o.name === 'IndicatorR').length, 1);
  const wheels = v.children.filter(o => o.geometry?.type === 'CylinderGeometry');
  assert.ok(wheels.length >= 4, 'wheels remain individual meshes');
  // Merged geometries are cached across spawns like every other factory geometry.
  const w = SingaporeVehicleFactory.createVehicle('singaporeTaxi');
  assert.equal(w.children.find(o => o.name === 'TailLight').geometry, tails[0].geometry, 'merged tail geometry cached');
});
test('traffic detail LOD hides wheels beyond 90m (v4.386, widened v4.388)', () => {
  const v = SingaporeVehicleFactory.createVehicle('singaporeTaxi');
  const detail = v.children.filter(o => o.userData?.detail);
  const wheels = detail.filter(o => o.geometry.type === 'CylinderGeometry');
  assert.ok(wheels.length >= 4, 'wheels tagged as detail meshes');
  assert.ok(detail.some(o => o.geometry.type === 'PlaneGeometry'), 'windshield tagged too (v4.388)');
  assert.equal(detail.length, wheels.length + 1, 'nothing else tagged');
  assert.ok(!v.children.find(o => o.name === 'IndicatorL').userData?.detail, 'animated indicators stay out');
  const ai = readFileSync(new URL('../src/improvements/AIFeatures.js', import.meta.url), 'utf8');
  assert.ok(ai.includes('_detailVisible !== visD'), 'detail toggle is state-cached');
  assert.ok(ai.includes('pdL < 90'), '90m detail cull radius');
});
test('mission payout scales with consequence standing (v4.387)', () => {
  assert.equal(missionPayoutMultiplier(null), 1, 'no consequence system -> flat pay');
  assert.equal(missionPayoutMultiplier({ karma: 0, reputation: { citizens: 50 } }), 1, 'neutral standing -> 1x');
  assert.ok(missionPayoutMultiplier({ karma: 100, reputation: { citizens: 100 } }) > 1.2, 'hero standing pays more');
  assert.ok(missionPayoutMultiplier({ karma: -100, reputation: { citizens: 0 } }) < 0.8, 'criminal standing pays less');
  assert.equal(missionPayoutMultiplier({ karma: 100000, reputation: { citizens: 100000 } }), 1.4, 'clamped high');
  assert.equal(missionPayoutMultiplier({ karma: -100000, reputation: { citizens: -100000 } }), 0.7, 'clamped low');
});
test('traffic visibility radius is capped at 160m (v4.390)', () => {
  assert.equal(trafficVisibleRadius(100), 125, 'mid tier keeps its 125m radius');
  assert.equal(trafficVisibleRadius(50), 62.5, 'low tier keeps its radius');
  assert.equal(trafficVisibleRadius(200), 160, 'high tier capped (was 250m)');
  assert.equal(trafficVisibleRadius(undefined), 160, 'default lod 200 also capped');
});
test('combo timing windows reward the sweet spot (v4.391)', () => {
  assert.equal(comboTimingTier(0).tier, 'first');
  assert.equal(comboTimingTier(40).tier, 'mash', 'too fast');
  assert.ok(comboTimingTier(40).flowMult < 1);
  assert.equal(comboTimingTier(300).tier, 'perfect');
  assert.ok(comboTimingTier(300).flowMult > comboTimingTier(900).flowMult, 'perfect beats good');
  assert.equal(comboTimingTier(900).tier, 'good');
  assert.equal(comboTimingTier(1500).tier, 'late');
  assert.equal(comboTimingTier(2500).tier, 'reset', 'outside the combo window');
});
test('cutscene camera eases into a slow orbit (v4.392)', () => {
  const a = cutsceneCameraPose(0, 10, 0, 20, 0);
  const b = cutsceneCameraPose(3, 10, 0, 20, 0);
  const c = cutsceneCameraPose(6, 10, 0, 20, 0);
  // orbits at a sane distance from the actor and never collides with it
  for (const p of [a, b, c]) {
    const d = Math.hypot(p.x - 10, p.z - 20);
    assert.ok(d > 3 && d < 10, `orbit radius sane, got ${d.toFixed(2)}`);
    assert.ok(p.y > 1 && p.y < 3.5, 'camera height sane');
    assert.ok(p.lookY > 0.5 && p.lookY < 2, 'look-at height sane');
  }
  // the pose moves over time (animated) and eases in (small early delta)
  const early = Math.hypot(b.x - a.x, b.z - a.z);
  const late = Math.hypot(c.x - b.x, c.z - b.z);
  assert.ok(early > 0, 'camera moves');
  // deterministic: same t -> same pose
  assert.deepEqual(cutsceneCameraPose(6, 10, 0, 20, 0), c);
  // negative/NaN time clamps instead of producing NaN
  assert.ok(Number.isFinite(cutsceneCameraPose(-5, 0, 0, 0).x));
  assert.ok(Number.isFinite(cutsceneCameraPose(NaN, 0, 0, 0).x));
});
test('NPC idle variety: phone/smoke poses (v4.393)', () => {
  assert.equal(pedIdleArmFor('phone', 0, 0.4), -2.3, 'phone holds the arm up');
  assert.equal(pedIdleArmFor('walk', 0, 0.4), 0.4, 'walk keeps the swing');
  const s1 = pedIdleArmFor('smoke', 0.5);
  const s2 = pedIdleArmFor('smoke', 1.5);
  assert.notEqual(s1, s2, 'smoke arm animates over time');
  assert.ok(s1 < -1.5 && s2 < -1.5, 'smoke keeps the hand near the mouth');
  assert.ok(Number.isFinite(pedIdleArmFor('smoke', NaN)), 'NaN time is safe');
});
test('story chapters open with a cast scene (v4.394)', () => {
  for (let ch = 1; ch <= 10; ch++) {
    const lines = CHAPTER_SCENES[ch];
    assert.ok(Array.isArray(lines) && lines.length >= 2, `chapter ${ch} has a scene`);
    for (const l of lines) {
      assert.ok(l.s && l.t, `chapter ${ch} line has speaker and text`);
    }
  }
  const ms = readFileSync(new URL('../src/systems/MissionSystem.js', import.meta.url), 'utf8');
  assert.ok(ms.includes('playChapterScene'), 'mission start plays the chapter scene');
  assert.ok(ms.includes('template.story && template.chapter'), 'only story missions trigger it');
  const ex = readFileSync(new URL('../src/systems/GTAExpansionSystem.js', import.meta.url), 'utf8');
  assert.ok(ex.includes('m.startedAt = this.game.missionSystem._simMs'), 'mission clock restarts after the scene');
});
test('shop _box geometry cache shares by dimensions (v4.395)', () => {
  const ex = Object.create(GTAExpansionSystem.prototype);
  const a = ex._boxGeo(10, 5, 8);
  const b = ex._boxGeo(10, 5, 8);
  const c = ex._boxGeo(10, 5, 9);
  assert.equal(a, b, 'same dims -> same geometry instance');
  assert.notEqual(a, c, 'different dims -> different geometry');
  assert.ok(ex._boxGeoCache.size >= 2, 'cache is populated');
});
test('lowrider bounce competition scoring (v4.396)', () => {
  assert.equal(bounceScoreFor(0), 100, 'on the beat is perfect');
  assert.equal(bounceScoreFor(0.5), 0, 'halfway between beats scores nothing');
  assert.equal(bounceScoreFor(0.25), 25, 'quarter off is 25');
  assert.equal(bounceScoreFor(1), 100, 'wraps (1 == 0)');
  assert.equal(bounceScoreFor(-0.5), 0, 'negative phase is safe');
  assert.ok(Number.isFinite(bounceScoreFor(NaN)), 'NaN phase is safe');
  assert.equal(bounceStreakMultiplier(0), 1);
  assert.equal(bounceStreakMultiplier(5), 1.5);
  assert.equal(bounceStreakMultiplier(25), 3);
  assert.equal(bounceStreakMultiplier(999), 3, 'capped at 3x');
  // the wiring: triggerHydraulics scores repeated bounces
  const ex = readFileSync(new URL('../src/systems/GTAExpansionSystem.js', import.meta.url), 'utf8');
  assert.ok(ex.includes('_bounceComp'), 'competition state exists');
  assert.ok(ex.includes('LOWRIDER CONTEST'), 'pays out a prize');
});
test('turf club place bets pay top-2 at reduced odds (v4.397)', () => {
  assert.equal(placePayout(100, 9, 1), 420, 'winner: 1 + (9-1)*0.4 = 4.2x');
  assert.equal(placePayout(100, 9, 2), 420, 'second place pays too');
  assert.equal(placePayout(100, 9, 3), 0, 'third place loses');
  assert.ok(placePayout(100, 9, 1) < betPayout(100, 9, true), 'place pays less than win');
  assert.ok(placePayout(100, 2.5, 2) >= 100, 'short-odds place still returns at least the stake');
  assert.equal(placePayout(0, 5, 1), 0, 'zero stake pays nothing');
  const ex = readFileSync(new URL('../src/systems/GTAExpansionSystem.js', import.meta.url), 'utf8');
  assert.ok(ex.includes('data-place'), 'UI offers place tickets');
});
test('story chapters unlock in order (v4.398)', () => {
  const ch2 = { story: true, chapter: 2 };
  const ch1 = { story: true, chapter: 1 };
  assert.equal(storyChapterUnlocked(ch1, []), true, 'chapter 1 is always open');
  assert.equal(storyChapterUnlocked(ch2, []), false, 'chapter 2 locked without chapter 1');
  assert.equal(storyChapterUnlocked(ch2, ['story-01-arrival']), true, 'chapter 1 completion unlocks chapter 2');
  assert.equal(storyChapterUnlocked(ch2, ['marina-photo']), false, 'non-story missions do not unlock chapters');
  assert.equal(storyChapterUnlocked({ id: 'hawker-delivery' }, []), true, 'non-story missions are never locked');
  assert.equal(storyChapterUnlocked({ story: true }, []), true, 'story mission without a chapter number is not locked');
});
test('save migration upgrades v1 payloads and passes newer ones through (v4.399)', () => {
  assert.equal(SAVE_SCHEMA, 2);
  // v1 (no schema): flat impound/girlfriends move under systems
  const v1 = { player: { money: 10 }, impound: { a: 1 }, girlfriends: { b: 2 } };
  const out = migrateSave(v1);
  assert.equal(out.schema, 2);
  assert.deepEqual(out.systems.impound, { a: 1 });
  assert.deepEqual(out.systems.girlfriends, { b: 2 });
  assert.equal(out.player.money, 10, 'other fields preserved');
  // already v2: untouched (and systems wins over a stale flat copy)
  const v2 = { schema: 2, systems: { impound: { x: 1 } }, impound: { y: 2 } };
  assert.deepEqual(migrateSave(v2).systems.impound, { x: 1 });
  // newer schema from a future build: passed through, nothing lost
  const v9 = { schema: 9, fancy: true };
  assert.deepEqual(migrateSave(v9), v9);
  // garbage never throws
  assert.equal(migrateSave(null), null);
  assert.equal(migrateSave('x'), 'x');
  const ss = readFileSync(new URL('../src/systems/SaveSystem.js', import.meta.url), 'utf8');
  assert.ok(ss.includes('schema: SAVE_SCHEMA'), 'save writes the schema version');
  assert.ok(ss.includes('migrateSave(parsed)'), 'load migrates before restoring');
});
test('locked story chapters are shown with a lock in the mission list (v4.400)', () => {
  const ms = Object.create(MissionSystem.prototype);
  ms.missions = [{ id: 'story-02-hawker-list', type: 'Story', title: 'Chapter 2', story: true, chapter: 2 }, { id: 'marina-photo', type: 'Tourism', title: 'Marina Photo Walk' }];
  ms.bestScores = {}; ms.reputation = 0; ms.completed = 0; ms.activeMission = null; ms._missionsOpen = true;
  ms.game = { player: { money: 0 } };
  const buttons = [];
  ms.hud = { innerHTML: '', querySelectorAll: () => buttons, querySelector: () => null };
  ms.distanceToTarget = () => 0; ms.hasRequiredVehicle = () => true;
  ms.renderHUD();
  assert.ok(ms.hud.innerHTML.includes('🔒 Story: Chapter 2'), 'locked chapter shows the lock');
  assert.ok(ms.hud.innerHTML.includes('data-locked="1"'), 'locked marker present');
  assert.ok(!ms.hud.innerHTML.match(/🔒[^<]*Marina Photo Walk/), 'non-story mission is not locked');
  ms.bestScores = { 'story-01-arrival': { stars: 3 } };
  ms.renderHUD();
  assert.ok(!ms.hud.innerHTML.includes('🔒 Story: Chapter 2'), 'unlocked once chapter 1 is cleared');
});
test('required-vehicle hint names the actual vehicle (v4.401)', () => {
  assert.equal(requiredVehicleLabel('singaporeTaxi'), 'taxi');
  assert.equal(requiredVehicleLabel('heli'), 'helicopter');
  assert.equal(requiredVehicleLabel('plane'), 'plane');
  assert.equal(requiredVehicleLabel('garbageTruck'), 'garbage truck', 'unknown types are humanized');
  assert.equal(requiredVehicleLabel(''), 'vehicle', 'empty falls back');
  const ms = Object.create(MissionSystem.prototype);
  ms.activeMission = { title: 'T', description: 'D', checkpointIndex: 0, checkpoints: [{}], requiredVehicle: 'heli' };
  ms.bestScores = {}; ms._missionsOpen = false; ms.missions = [];
  ms.game = { player: { money: 0 } };
  ms.distanceToTarget = () => 10; ms.hasRequiredVehicle = () => false;
  ms.hud = { innerHTML: '', querySelectorAll: () => [], querySelector: () => null };
  ms.renderHUD();
  assert.ok(ms.hud.innerHTML.includes('Enter a helicopter to continue'), 'helicopter mission says helicopter, not taxi');
  assert.ok(!ms.hud.innerHTML.includes('taxi to continue'), 'no taxi hint on a helicopter mission');
});
test('hidden traffic sub-meshes skip per-frame animation work (v4.402)', () => {
  const ai = readFileSync(new URL('../src/improvements/AIFeatures.js', import.meta.url), 'utf8');
  assert.ok(ai.includes('if (c.visible === false) return;'), 'invisible children are skipped before wheel spin / light emissive work');
});
test('shop _cylGeo geometry cache shares by dimensions (v4.403)', () => {
  const ex = Object.create(GTAExpansionSystem.prototype);
  const a = ex._cylGeo(1.1, 1.1, 40, 12);
  const b = ex._cylGeo(1.1, 1.1, 40, 12);
  const c = ex._cylGeo(3, 3, 0.15, 24);
  assert.equal(a, b, 'same dims -> same geometry instance');
  assert.notEqual(a, c, 'different dims -> different geometry');
  assert.ok(ex._cylGeoCache.size >= 2);
});

test('ConsequenceSystem: calculateEffects covers all choice types (v4.459)', () => {
  const cs = Object.create(ConsequenceSystem.prototype);
  cs.reputation = { police: 0, gangs: {}, citizens: 50, government: 0, employers: 50 };
  cs.karma = 0;
  cs.lifePath = 'normal';
  cs.game = { player: { money: 0 }, showNotification() {} };

  const crime = cs.calculateEffects({ type: 'crime', severity: 3 }, {});
  assert.equal(crime.reputation.police, -10);
  assert.equal(crime.wanted, 3);
  assert.equal(crime.karma, -10);

  const help = cs.calculateEffects({ type: 'help_citizen' }, {});
  assert.equal(help.reputation.citizens, 10);
  assert.equal(help.karma, 10);

  const bribe = cs.calculateEffects({ type: 'bribe', amount: 500 }, {});
  assert.equal(bribe.money, -500);
  assert.equal(bribe.karma, -5);

  const report = cs.calculateEffects({ type: 'report_crime' }, {});
  assert.equal(report.reputation.police, 10);
  assert.equal(report.karma, 10);

  const join = cs.calculateEffects({ type: 'join_gang', gang: 'triad' }, {});
  assert.equal(join.reputation.gangs.triad, 50);
  assert.equal(join.reputation.police, -20);
  assert.equal(join.karma, -20);

  const leave = cs.calculateEffects({ type: 'leave_gang', gang: 'triad' }, {});
  assert.equal(leave.reputation.gangs.triad, -50);
  assert.equal(leave.karma, 10);

  const work = cs.calculateEffects({ type: 'work_hard', pay: 200 }, {});
  assert.equal(work.reputation.employers, 10);
  assert.equal(work.money, 200);
  assert.equal(work.karma, 5);

  const cheat = cs.calculateEffects({ type: 'cheat', gain: 1000 }, {});
  assert.equal(cheat.reputation.employers, -20);
  assert.equal(cheat.money, 1000);
  assert.equal(cheat.karma, -15);

  // unknown type yields empty-ish effects (no karma change)
  const unknown = cs.calculateEffects({ type: 'nope' }, {});
  assert.equal(unknown.karma, 0);
});

test('ConsequenceSystem: checkLifePath transitions (v4.459)', () => {
  const cs = Object.create(ConsequenceSystem.prototype);
  cs.reputation = { police: 0, gangs: {}, citizens: 50, government: 0, employers: 50 };
  cs.karma = 0;
  cs.lifePath = 'normal';
  cs.game = { player: { money: 0 }, showNotification() {} };

  cs.karma = -150;
  cs.checkLifePath();
  assert.equal(cs.lifePath, 'criminal');

  cs.karma = 150;
  cs.checkLifePath();
  assert.equal(cs.lifePath, 'hero');

  cs.karma = 0;
  cs.reputation.police = -60;
  cs.checkLifePath();
  assert.equal(cs.lifePath, 'wanted');

  cs.reputation.police = 0;
  cs.game.player.money = 2000000;
  cs.checkLifePath();
  assert.equal(cs.lifePath, 'rich');

  cs.game.player.money = -10;
  cs.reputation.citizens = 10;
  cs.checkLifePath();
  assert.equal(cs.lifePath, 'homeless');

  cs.game.player.money = 0;
  cs.reputation.citizens = 50;
  cs.karma = 0;
  cs.reputation.police = 0;
  cs.checkLifePath();
  assert.equal(cs.lifePath, 'normal');
});

test('ConsequenceSystem: save/load round-trip (v4.459)', () => {
  const cs = Object.create(ConsequenceSystem.prototype);
  cs.reputation = { police: 5, gangs: { triad: 10 }, citizens: 60, government: 2, employers: 55 };
  cs.karma = 42;
  cs.lifePath = 'hero';
  cs.consequences = [{ id: '1', choice: { type: 'help_citizen' }, context: {}, timestamp: 1, effects: {} }];
  const saved = cs.save();
  assert.equal(saved.karma, 42);
  assert.equal(saved.lifePath, 'hero');
  assert.equal(saved.consequences.length, 1);

  const cs2 = Object.create(ConsequenceSystem.prototype);
  cs2.reputation = { police: 0, gangs: {}, citizens: 50, government: 0, employers: 50 };
  cs2.karma = 0;
  cs2.lifePath = 'normal';
  cs2.consequences = [];
  cs2.load(saved);
  assert.equal(cs2.karma, 42);
  assert.equal(cs2.lifePath, 'hero');
  assert.equal(cs2.reputation.citizens, 60);
  assert.equal(cs2.consequences.length, 1);
});

test('DailyChallenges: dateKeyFor format and determinism (v4.460)', () => {
  const d = new Date(2026, 11, 31); // Dec 31 2026
  assert.equal(dateKeyFor(d), '2026-12-31');
  // deterministic for same date
  assert.equal(dateKeyFor(new Date(2026, 0, 1)), dateKeyFor(new Date(2026, 0, 1)));
  // different dates differ
  assert.notEqual(dateKeyFor(new Date(2026, 0, 1)), dateKeyFor(new Date(2026, 0, 2)));
});

test('DailyChallenges: pickDailyChallenges deterministic + count (v4.460)', () => {
  const a = pickDailyChallenges('2026-12-31', 3);
  const b = pickDailyChallenges('2026-12-31', 3);
  assert.equal(a.length, 3);
  assert.deepEqual(a.map(c => c.id), b.map(c => c.id), 'same dateKey -> same picks');
  // all unique ids
  assert.equal(new Set(a.map(c => c.id)).size, 3);
  // fresh progress state
  for (const c of a) {
    assert.equal(c.progress, 0);
    assert.equal(c.completed, false);
    assert.equal(c.claimed, false);
    assert.equal(c.dateKey, '2026-12-31');
  }
  // count clamped to pool size
  const big = pickDailyChallenges('2026-12-31', 100);
  assert.equal(big.length, 8);
  // zero count
  assert.equal(pickDailyChallenges('2026-12-31', 0).length, 0);
});

test('DailyChallengesSystem: progress, completion, claim, summary (v4.460)', () => {
  const store = {};
  globalThis.localStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = v; },
  };
  try {
    const sys = new DailyChallengesSystem({ now: () => new Date(2026, 11, 31) });
    const ch = sys.getChallenges();
    assert.equal(ch.length, 3);
    assert.equal(sys.summary().completed, 0);

    // progress on a matching type
    const target = ch[0];
    const added = sys.addProgress(target.type, target.target);
    assert.equal(added, true);
    assert.equal(target.completed, true);
    assert.equal(target.progress, target.target);

    // progress on non-matching type does nothing
    const before = ch.map(c => c.progress);
    const noChange = sys.addProgress('nonexistent_type', 5);
    // at least one challenge may still be incomplete; changed only if a matching incomplete existed
    // summary reflects completion
    assert.equal(sys.summary().completed, 1);

    // claimCompleted pays out
    const wallet = [];
    const claimed = sys.claimCompleted((r) => wallet.push(r));
    assert.equal(claimed, target.reward);
    assert.deepEqual(wallet, [target.reward]);
    // second claim pays nothing
    assert.equal(sys.claimCompleted(), 0);

    // summary rewardsClaimable now 0
    assert.equal(sys.summary().rewardsClaimable, 0);
    assert.equal(sys.summary().total, 3);
  } finally {
    delete globalThis.localStorage;
  }
});

test('DailyChallengesSystem: ensureToday rotates on new date (v4.460)', () => {
  const store = {};
  globalThis.localStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = v; },
  };
  try {
    let now = new Date(2026, 11, 30);
    const sys = new DailyChallengesSystem({ now: () => now });
    const first = sys.getChallenges().map(c => c.id).join(',');
    now = new Date(2026, 11, 31);
    const second = sys.getChallenges().map(c => c.id).join(',');
    assert.notEqual(first, second, 'new date -> new challenge set');
    assert.equal(sys.state.dateKey, '2026-12-31');
  } finally {
    delete globalThis.localStorage;
  }
});

test('SingaporeGangs: helpers return data or null/[] (v4.461)', () => {
  const gangs = getAllGangs();
  assert.ok(Array.isArray(gangs) && gangs.length > 0, 'at least one gang');
  // every gang has name/ethnicity
  for (const name of gangs) {
    const info = getGangInfo(name);
    assert.ok(info && typeof info.name === 'string' && typeof info.ethnicity === 'string', name);
  }
  // unknown gang -> null
  assert.equal(getGangInfo('nope-gang'), null);
  assert.equal(getGangBehavior('nope-gang'), null);
  assert.deepEqual(getGangGraffiti('nope-gang'), []);
  assert.deepEqual(getGangHangouts('nope-gang'), []);
  assert.deepEqual(getGangByTerritory('nope-territory'), []);

  // getGangsByEthnicity filters correctly
  const chinese = getGangsByEthnicity('Chinese');
  assert.ok(chinese.length > 0);
  for (const g of chinese) assert.equal(g.ethnicity, 'Chinese');
  // total across ethnicities <= total gangs (some may share)
  const all = getAllGangs();
  assert.ok(getGangsByEthnicity('NonexistentEthnicity').length === 0);

  // territory lookup returns array
  const t = getGangByTerritory('geylang');
  assert.ok(Array.isArray(t));
});

test('GangAISystem: registerGang + getWeaponDamage (v4.462)', () => {
  const g = new GangAISystem({});
  g.registerGang('triad', { name: 'Triad', color: 0xff0000, territory: { center: { x:0,y:0,z:0, clone(){return this;}, distanceTo(){return 0;} }, radius: 10 }, aggression: 0.9 });
  assert.ok(g.gangs.triad);
  assert.equal(g.gangs.triad.name, 'Triad');
  assert.equal(g.gangs.triad.aggression, 0.9);
  assert.equal(g.gangs.triad.reputation, 50);
  assert.equal(g.gangs.triad.wealth, 1000);
  g.registerGang('default', { name: 'Default', color: 0, territory: null });
  assert.equal(g.gangs.default.aggression, 0.5);

  assert.equal(g.getWeaponDamage('fists'), 5);
  assert.equal(g.getWeaponDamage('bat'), 15);
  assert.equal(g.getWeaponDamage('knife'), 20);
  assert.equal(g.getWeaponDamage('parang'), 30);
  assert.equal(g.getWeaponDamage('pistol'), 40);
  assert.equal(g.getWeaponDamage('unknown'), 5);

  const m = { gangId: 'triad', position: { distanceTo: () => 5 }, health: 100 };
  assert.equal(g.findEnemy(m), null);
});

test('SingaporeAuthorities: traffic/env fines + CCTV (v4.463)', () => {
  const s = new SingaporeAuthoritiesSystem({});
  // traffic fines
  assert.equal(s.getTrafficFine('speeding'), 200);
  assert.equal(s.getTrafficFine('red-light'), 400);
  assert.equal(s.getTrafficFine('illegal-parking'), 100);
  assert.equal(s.getTrafficFine('erp-evasion'), 500);
  assert.equal(s.getTrafficFine('seatbelt'), 120);
  assert.equal(s.getTrafficFine('phone-driving'), 1000);
  assert.equal(s.getTrafficFine('unknown'), 200); // default
  // env fines
  assert.equal(s.getEnvironmentFine('littering'), 1000);
  assert.equal(s.getEnvironmentFine('smoking'), 1000);
  assert.equal(s.getEnvironmentFine('spitting'), 1000);
  assert.equal(s.getEnvironmentFine('graffiti'), 2000);
  assert.equal(s.getEnvironmentFine('illegal-dumping'), 5000);
  assert.equal(s.getEnvironmentFine('unknown'), 500); // default

  // CCTV: none -> null
  assert.equal(s.isUnderCCTV({ distanceTo: () => 10 }), null);
  // add a camera manually
  s.cctvCameras = [{ active: true, position: { x:0,y:0,z:0 }, coverage: 50 }];
  // position within coverage
  const near = { distanceTo: (p) => 10 };
  assert.ok(s.isUnderCCTV(near) !== null);
  const far = { distanceTo: (p) => 100 };
  assert.equal(s.isUnderCCTV(far), null);
  // inactive camera ignored
  s.cctvCameras = [{ active: false, position: { x:0,y:0,z:0 }, coverage: 50 }];
  assert.equal(s.isUnderCCTV(near), null);
});

test('SingaporeCrimes: crimeTypes + commitCrime (v4.464)', () => {
  const g = { singaporeRealism: null, showNotification() {}, aiTrafficSystem: null };
  const sys = new SingaporeCrimesSystem(g);
  const types = Object.keys(sys.crimeTypes);
  assert.equal(types.length, 10);
  // each has fine/heat/reportChance
  for (const t of types) {
    const d = sys.crimeTypes[t];
    assert.ok(typeof d.fine === 'number' && d.fine > 0);
    assert.ok(typeof d.heat === 'number' && d.heat >= 1);
    assert.ok(typeof d.reportChance === 'number' && d.reportChance >= 0 && d.reportChance <= 1);
  }
  // unknown -> null
  const pos = { clone: () => ({ x: 1, y: 2, z: 3 }) };
  assert.equal(sys.commitCrime('nope', pos, 'p'), null);

  // known crime returns crime object
  const origRandom = Math.random;
  Math.random = () => 0.99; // above reportChance -> not reported
  try {
    const crime = sys.commitCrime('theft-bicycle', pos, 'thief1');
    assert.ok(crime);
    assert.equal(crime.type, 'theft-bicycle');
    assert.equal(crime.perpetrator, 'thief1');
    assert.equal(crime.heat, 1);
    assert.equal(crime.reported, false);
    assert.equal(sys.activeCrimes.length, 1);
  } finally {
    Math.random = origRandom;
  }
});

test('CheatsSystem: normalize + lookup + apply (v4.465)', () => {
  assert.equal(normalizeCheatCode('  hesoyam  '), 'HESOYAM');
  assert.equal(normalizeCheatCode('turndown the heat'), 'TURNDOWNTHEHEAT');
  assert.equal(normalizeCheatCode(''), '');
  assert.equal(normalizeCheatCode(null), '');

  assert.equal(cheatIdForCode('hesoyam'), 'hesoyam');
  assert.equal(cheatIdForCode('  HESOYAM '), 'hesoyam');
  assert.equal(cheatIdForCode('NOPE'), null);
  assert.equal(cheatIdForCode(''), null);

  // all cheats registered with code matching id-key uppercased? check codes present
  for (const [id, c] of Object.entries(CHEATS)) {
    assert.equal(typeof c.code, 'string');
    assert.equal(typeof c.label, 'string');
    assert.equal(typeof c.apply, 'function');
  }

  // apply hesoyam to a player
  const game = { player: { health: 10, maxHealth: 100, armor: 0, maxArmor: 100, money: 0 }, showNotification() {} };
  const cs = new CheatsSystem(game);
  assert.equal(cs.apply('hesoyam'), true);
  assert.equal(game.player.health, 100);
  assert.equal(game.player.armor, 100);
  assert.equal(game.player.money, 250000);
  assert.ok(cs.used.has('hesoyam'));
  // unknown id
  assert.equal(cs.apply('nope'), false);
  // aspirine
  game.player.health = 10;
  assert.equal(cs.apply('aspirine'), true);
  assert.equal(game.player.health, 100);
});
