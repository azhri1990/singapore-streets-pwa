import * as THREE from 'three';
import { consumeFixedSteps, simAlpha, interpAngle, consumeCullGate, frameCostStats, phaseAverages, perfBreakdownEnabled } from '../core/GameLoop.js';
import { isBuildingColliderBox } from '../systems/ChunkManager.js';
import { RealisticGraphics } from '../systems/RealisticGraphics.js';
import { QualityManager } from '../systems/QualityManager.js';
import { SingaporeCurrentState, getCurrentNews, getCurrentEvents } from '../systems/SingaporeCurrentState.js';
import { SingaporeMapData, findNearestLocation, getRoadAt, getERPAt, getNearestMRT } from '../world/SingaporeMap.js';
import { World } from '../world/World.js';
import { SingaporeDetails } from '../world/SingaporeDetails.js';
import { RoadSigns } from '../world/RoadSigns.js';
import { Player } from '../entities/Player.js';
import { VehicleManager } from '../entities/VehicleManager.js';
import { SingaporeVehicleFactory } from '../improvements/SingaporeVehicles.js';
import { maybeUpgradeVehicle, updateLandmarkSpinners, cullAuthoredByDistance, cullPropsByDistance, cullScaleForLod, AUTHORED_CULL_RADIUS, PROP_CULL_RADIUS, tryUpgradePlayer } from '../improvements/GltfHeroVehicles.js';
import { HDBBuildingGenerator } from '../improvements/HDBBuildings.js';
import { SingaporeAtmosphere } from '../improvements/SingaporeAtmosphere.js';
import { ProceduralCBD } from '../improvements/ProceduralCBD.js';
import { MobileGTAControls, isMobileDevice } from '../improvements/MobileGTAControls.js';
import { SettingsOverlay } from '../ui/SettingsOverlay.js';
import { ControllerSupport } from '../improvements/ControllerSupport.js';
import { SpotifyIntegration } from '../systems/SpotifyIntegration.js';
import { SingaporeFoodSystem } from '../systems/SingaporeFoodSystem.js';
import { MRTTravelSystem } from '../systems/MRTTravelSystem.js';
import { PhoneNotificationMirror } from '../systems/PhoneNotificationMirror.js';
// Lazy-loaded systems (removed from static imports)
// import { DisguiseStealthSystem } from '../systems/DisguiseStealthSystem.js';
// import { CombatStylesSystem } from '../systems/CombatStylesSystem.js';
// import { SmartNationHackingSystem } from '../systems/SmartNationHackingSystem.js';
// import { NPCLivingWorldSystem } from '../systems/NPCLivingWorldSystem.js';
import { ProgressionSystem } from '../systems/ProgressionSystem.js';
import { AIGameMaster, AITrafficSystem, AIMissionDirector } from '../improvements/AIFeatures.js';
import { AIChatUI } from '../improvements/AIChatUI.js';
import { EnhancedVehiclePhysics } from '../improvements/EnhancedVehiclePhysics.js';
import { BehaviorTrees } from '../improvements/BehaviorTree.js';
import { AudioManager } from '../improvements/AudioManager.js';
import { ParticleEffectsSystem } from '../improvements/ParticleEffects.js';
import { CharacterController } from '../entities/CharacterController.js';
import { DesktopControls } from '../controls/DesktopControls.js';
import { EnhancedWantedSystem } from '../systems/EnhancedWantedSystem.js';
import { CombatSystem } from '../combat/CombatSystem.js';
import { VehicleTheft } from '../systems/VehicleTheft.js';
import { SaveSystem } from '../systems/SaveSystem.js';
import { ConsequenceSystem } from '../systems/ConsequenceSystem.js';
import { RandomEventsSystem } from '../systems/RandomEventsSystem.js';
import { CharacterCustomization } from '../systems/CharacterCustomization.js';
import { SexualContentSystem } from '../systems/SexualContentSystem.js';
import { GoreSystem } from '../systems/GoreSystem.js';
import { PhoneCallSystem } from '../systems/PhoneCallSystem.js';
import { PropertySystem } from '../systems/PropertySystem.js';
import { SingaporeGangSystem } from '../systems/SingaporeGangSystem.js';
import { SingaporeGovCommsSystem } from '../systems/SingaporeGovCommsSystem.js';
import { SingaporeJobsSystem } from '../systems/SingaporeJobsSystem.js';
import { SingaporeCrimesSystem } from '../systems/SingaporeCrimesSystem.js';
import { GangAISystem } from '../systems/GangAISystem.js';
import { SingaporeCultureSystem } from '../systems/SingaporeCultureSystem.js';
import { DrugEffectsSystem } from '../systems/DrugEffectsSystem.js';
import { RagdollSystem } from '../systems/RagdollSystem.js';
import { SingaporeAttractionsSystem } from '../systems/SingaporeAttractionsSystem.js';
import { ChangiAirportSystem } from '../systems/ChangiAirportSystem.js';
import { SingaporeAuthoritiesSystem } from '../systems/SingaporeAuthoritiesSystem.js';
import { SingaporeTrafficSystem } from '../systems/SingaporeTrafficSystem.js';
import { SingaporeNightlifeSystem } from '../systems/SingaporeNightlifeSystem.js';
import { SingaporeRealismSystem } from '../systems/SingaporeRealismSystem.js';
import { HawkerFoodSystem } from '../systems/HawkerFoodSystem.js';
import { SingaporeRidesSystem } from '../systems/SingaporeRidesSystem.js';
import { MissionSystem } from '../systems/MissionSystem.js';
import { InteractionSystem } from '../systems/InteractionSystem.js';
import { DrivingSettings } from '../systems/DrivingSettings.js';
import { ActionInput } from '../systems/ActionInput.js';
import { ArcadeVehicleController } from '../systems/ArcadeVehicleController.js';
import { DrivingHUD } from '../systems/DrivingHUD.js';
import { VehicleFuelSystem } from '../systems/VehicleFuelSystem.js';
import { SideJobsSystem } from '../systems/SideJobsSystem.js';
import { ImpoundSystem } from '../systems/ImpoundSystem.js';
import { GirlfriendsSystem } from '../systems/GirlfriendsSystem.js';
import { GymSystem } from '../systems/GymSystem.js';
import { CarExportSystem } from '../systems/CarExportSystem.js';
import { StadiumSystem } from '../systems/StadiumSystem.js';
import { CheatsSystem } from '../systems/CheatsSystem.js';
import { PhotoModeSystem } from '../systems/PhotoModeSystem.js';
import { WakeLockSystem } from '../systems/WakeLockSystem.js';
import { DriftSystem } from '../systems/DriftSystem.js';
import { MobileRebuildSystem } from '../systems/MobileRebuildSystem.js'; // cross-genre mobile rebuild (MINING-LOG)
import { AgeSystem } from '../systems/AgeSystem.js';
import { AttributeSystem } from '../systems/AttributeSystem.js';
import { LiveWeatherSystem, liveWeatherEnabled } from '../systems/LiveWeather.js';
import { StuntSystem } from '../systems/StuntSystem.js';
import { applyHudScale } from '../ui/HudScale.js';
import { applyContrast } from '../ui/Contrast.js';
import { GTAStandardSystem } from '../systems/GTAStandardSystem.js';
import { GTAExpansionSystem } from '../systems/GTAExpansionSystem.js';
import { GTAVISystems } from '../systems/GTAVISystems.js';
import { GraphicsUpgradeSystem } from '../systems/GraphicsUpgradeSystem.js';
import { createStreamedWorldIntegration } from '../systems/StreamedWorldIntegration.js';

export class SingaporeGame {
    constructor(fdx) {
        console.log('[SingaporeGame] Starting initialization...');
        this.fdx = fdx;  // Explicit runtime root (libfdx pattern)
        this.scene = fdx?.scene()?.scene || new THREE.Scene();  // Use Fdx-owned scene, fallback for backward compat
        this.scene.background = new THREE.Color(0x87CEEB);
        console.log('[SingaporeGame] Scene created');
        
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 5, 10); // Ensure camera has valid position
        console.log('[SingaporeGame] Camera created at', this.camera.position.toArray());
        
        try {
            // v4.135 (WebView WebGL playbook): alpha/stencil off — scene bg
            // is opaque, so the compositor need not blend the GL layer.
            // v4.335 perf: canvas MSAA off on mobile UAs (tile-GPU resolve
            // cost); high-DPR rendering covers edges. Desktop keeps MSAA.
            const _isMobileUA = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
            this.renderer = new THREE.WebGLRenderer({ antialias: !_isMobileUA, powerPreference: 'high-performance', alpha: false, stencil: false });
            console.log('[SingaporeGame] WebGL renderer created');
            console.log('[SingaporeGame] Renderer size:', window.innerWidth, window.innerHeight);
        } catch (error) {
            console.error('[SingaporeGame] WebGL renderer failed:', error);
            this.showWebGLFallback(error);
            return;
        }
        this.renderer.info.autoReset = false; // v4.96: frame-accumulated stats (reset per presented frame in animate)
        this.renderer.setAnimationLoop(null); // Use requestAnimationFrame instead
        this._boundAnimate = this.animate.bind(this); // v4.135: pre-bound rAF callback (was arrow closure per frame)
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap; // v4.136: PCFSoftShadowMap removed in r187 (falls back w/ warn)
        document.body.appendChild(this.renderer.domElement);
        console.log('[SingaporeGame] Renderer attached to DOM');
        
        // Add debug overlay for renderer
        const debugOverlay = document.createElement('div');
        debugOverlay.id = 'debug-info';
        debugOverlay.style.cssText = 'position: fixed; top: 10px; left: 10px; color: white; font-family: monospace; z-index: 10000; background: rgba(0,0,0,0.5); padding: 5px 10px;';
        debugOverlay.innerHTML = 'Scene: OK | Renderer: OK | FPS: N/A';
        // v4.130: hidden unless sg-debug=1 (same convention as the console.log
        // gate in index.html) — was permanently visible over gameplay.
        this._debugOverlayEl = debugOverlay;
        this._debugOverlayText = debugOverlay.innerHTML;
        try { this._debugOverlayOn = localStorage.getItem('sg-debug') === '1'; } catch (e) { this._debugOverlayOn = false; }
        if (!this._debugOverlayOn) debugOverlay.style.display = 'none';
        document.body.appendChild(debugOverlay);
        
        // Initialize lazy systems container
        this._lazySystems = {
            disguiseSystem: null,
            combatStyles: null,
            smartNationHacking: null,
            npcLivingWorld: null
        };
        
        this.atmosphere = new SingaporeAtmosphere(this.scene);
        this.qualityManager = new QualityManager(this);
        // v4.350 (DESIGN audit): explicit pause on hide (was incidental via
        // rAF starvation while setInterval systems kept running). Flag
        // distinguishes visibility-pause from Settings pause so showing
        // the tab never unpauses behind an open menu.
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                if (!this._paused) { this._visPaused = true; this.pause(); }
            } else if (this._visPaused) {
                this._visPaused = false; this.resume();
            }
        });
        this.realisticGraphics = new RealisticGraphics(this);
        this.progression = new ProgressionSystem(this); // v4.129: was constructed twice (first instance leaked)
        try { this.progression.load(); } catch (e) { /* ignore */ } // v4.197: save blob was never loaded
        this.audioManager = new AudioManager();
        this.audioManager.setGame(this);
        console.log('[SingaporeGame] AudioManager initialized');
        // v4.169: EventBus removed (zero subscribers/emitters in src/)
        // v4.142: TUNING table removed (assigned here + window.tuning, read nowhere)
        // v4.132: AudioDSP not constructed — its playback APIs
        // (triggerEvent/playAmbienceLayer/updateMusic) have zero callers,
        // yet construction spun up a second AudioContext and init()
        // synchronously generated 12 convolver impulse buffers
        // (~2.8M-sample loop) every boot. improvements/AudioDSP.js deleted.
        
        // v4.133: ModelLODManager not constructed (zero consumers; actual
        // LOD path is RealisticGraphics.optimizeStaticBuildings + preset
        // culling). improvements/ModelLODManager.js deleted.
        
        // Initialize particle effects system (atmosphere, gameplay)
        this.particleEffects = new ParticleEffectsSystem(this.scene);
        this.particleEffects.setEnabled(this.qualityManager.get().particles !== false); // v4.79: initial preset gate
        
        // Debug API for automated testing (Playwright). v4.185:
        // window.qualityManager/renderer/scene globals removed (zero readers).
        window.__game = this;
        window.__game.pump = (dt) => this.pump(dt);
        // Optional mature-content controls stay disabled by default and are not
        // exposed during normal play. This keeps the default release family-safe.
        this.desktopControls = new DesktopControls(this);
        this.aiGameMaster = new AIGameMaster(this);
        this.aiChatUI = new AIChatUI(this.aiGameMaster);
        this.aiTrafficSystem = new AITrafficSystem();
        this.aiMissionDirector = new AIMissionDirector(this.aiGameMaster);
        
        try {
            this.setupGame();
        } catch (e) {
            console.error('[SingaporeGame] Setup failed:', e);
            this.showErrorOverlay(e);
        }

    }

    // Lazy system loaders - load heavy systems on demand
    async loadDisguiseSystem() {
        if (!this._lazySystems.disguiseSystem) {
            const { DisguiseStealthSystem } = await import('../systems/DisguiseStealthSystem.js');
            this._lazySystems.disguiseSystem = new DisguiseStealthSystem(this);
        }
        return this._lazySystems.disguiseSystem;
    }

    async loadCombatStyles() {
        if (!this._lazySystems.combatStyles) {
            const { CombatStylesSystem } = await import('../systems/CombatStylesSystem.js');
            this._lazySystems.combatStyles = new CombatStylesSystem(this);
        }
        return this._lazySystems.combatStyles;
    }

    async loadSmartNationHacking() {
        if (!this._lazySystems.smartNationHacking) {
            const { SmartNationHackingSystem } = await import('../systems/SmartNationHackingSystem.js');
            this._lazySystems.smartNationHacking = new SmartNationHackingSystem(this);
        }
        return this._lazySystems.smartNationHacking;
    }

    async loadNPCLivingWorld() {
        if (!this._lazySystems.npcLivingWorld) {
            const { NPCLivingWorldSystem } = await import('../systems/NPCLivingWorldSystem.js');
            this._lazySystems.npcLivingWorld = new NPCLivingWorldSystem(this);
            this._lazySystems.npcLivingWorld.maxNPCs = 8; // measured cap: keep the mobile frame budget
        }
        return this._lazySystems.npcLivingWorld;
    }

    // Synchronous accessors (returns null if not yet loaded)
    get disguiseSystem() { return this._lazySystems.disguiseSystem; }
    get combatStyles() { return this._lazySystems.combatStyles; }
    get smartNationHacking() { return this._lazySystems.smartNationHacking; }
    get npcLivingWorld() { return this._lazySystems.npcLivingWorld; }

    showWebGLFallback(error) {
        const loading = document.getElementById('loading');
        if (loading) loading.style.display = 'none';
        const overlay = document.createElement('div');
        overlay.id = 'webgl-fallback';
        overlay.style.cssText = 'position:fixed;inset:0;background:linear-gradient(180deg,#08111d,#040a12);color:#eef4fb;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:10001;padding:24px;text-align:center;font-family:Arial,Helvetica,sans-serif;';
        overlay.innerHTML = `<h1 style="color:#eef4fb;font-size:26px">Singapore Streets needs 3D graphics</h1><p style="max-width:520px;line-height:1.55;color:#9fb2c8">This device or browser could not start WebGL, the technology used to render the city. Try updating your browser, enabling hardware acceleration, closing other graphics-heavy apps, or using a newer device.</p><button style="margin-top:16px;padding:12px 22px;border:1px solid rgba(255,255,255,.25);border-radius:8px;background:#e8eef6;color:#06121f;font-weight:800;cursor:pointer">Try again</button>`;
        overlay.querySelector('button').addEventListener('click', () => location.reload()); // v4.186
        document.body.appendChild(overlay);
        console.warn('[SingaporeGame] WebGL unavailable:', error);
    }

    showErrorOverlay(error) {
        const overlay = document.createElement('div');
        overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(4,10,18,0.92);color:#ffb4ac;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:10000;font-family:monospace;padding:20px;text-align:center;';
        overlay.innerHTML = `<h2>Game Initialization Failed</h2><pre style="max-height:300px;overflow:auto;"></pre><button style="margin-top:20px;padding:10px 20px;font-size:16px;background:#ff4444;color:white;border:none;border-radius:4px;cursor:pointer;">Reload</button>`;
        // v4.179: error text via textContent (was innerHTML interpolation);
        // reload via listener (was inline onclick)
        overlay.querySelector('pre').textContent = String(error.stack || error);
        overlay.querySelector('button').addEventListener('click', () => location.reload());
        document.body.appendChild(overlay);
    }

    setupGame() {
        this._setLoadingProgress(5);
        // Setup lighting
        this.atmosphere.setupLighting();
        this.atmosphere.createHumidityHaze();
        
        // Create world
        this.world = new World(this.scene, this.renderer);
        this._setLoadingProgress(15);
        
        // Initialize chunk-streamed world (v4.56: gta7 R007 parity)
        this.streamedWorld = createStreamedWorldIntegration(this.scene, this.renderer, this.qualityManager, this);
        this._setLoadingProgress(25);
        
        // v4.146: spatial-hash populate loop removed (grid was never
        // queried anywhere; real collision uses ChunkManager/SpatialGrid).
        this._setLoadingProgress(35);
        
        // Also populate from streamed world collision grid
        this.updateStreamedWorldCollisions();
        this._setLoadingProgress(40);
        
        // Add Singapore details
        this.singaporeDetails = new SingaporeDetails(this.scene);
        this.roadSigns = new RoadSigns(this.scene);
        this._setLoadingProgress(45);
        
        // Create neighborhoods
        this.createHDBNeighborhoods();
        this._setLoadingProgress(55);
        
        // Create CBD skyline
        this.createCBD();
        this._setLoadingProgress(60);
        
        // Add character controller (replaces simple player)
        this.player = new CharacterController(this.scene, this.camera);
        this.player.game = this; // player-side systems (mantle, car push-out) read game
        this._setLoadingProgress(65);
        
        // Add GTA systems
        this.wantedSystem = new EnhancedWantedSystem(this);
        // v4.133: SingaporeLawSystem not constructed (zero consumers in
        // src/; pure data tables). systems/SingaporeLawSystem.js deleted.
        this.combatSystem = new CombatSystem(this);
        this.vehicleTheft = new VehicleTheft(this);
        this.saveSystem = new SaveSystem(this);
        this.jobsSystem = new SingaporeJobsSystem(this);
        this.gangSystem = new SingaporeGangSystem(this);
        this.govComms = new SingaporeGovCommsSystem(this);
        this.consequenceSystem = new ConsequenceSystem(this);
        this.randomEvents = new RandomEventsSystem(this);
        this.charCustom = new CharacterCustomization(this);
        try { if (this.charCustom.loadCharacter()) this.charCustom.applyCharacterToMesh?.(this.player?.mesh); } catch (e) { /* ignore */ } // v4.197: saved appearance was never restored at boot
        // v4.411: swap the visible hero to the skinned walker (procedural
        // mesh stays as the fallback and keeps the customization data).
        tryUpgradePlayer(this.renderer, this.player).then((h) => { if (h) this.charCustom?.renderUI?.(); }).catch(() => {});
        this.goreSystem = new GoreSystem(this);
        this.sexualContent = new SexualContentSystem(this);
        this.singaporeRealism = new SingaporeRealismSystem(this);
        this.singaporeCrimes = new SingaporeCrimesSystem(this);
        this.gangAI = new GangAISystem(this);
        this.hawkerFood = new HawkerFoodSystem(this);
        this.singaporeCulture = new SingaporeCultureSystem(this);
        this.drugEffects = new DrugEffectsSystem(this);
        this.ragdoll = new RagdollSystem(this);
        this.attractions = new SingaporeAttractionsSystem(this);
        this.changiAirport = new ChangiAirportSystem(this);
        this.rides = new SingaporeRidesSystem(this);
        this.authorities = new SingaporeAuthoritiesSystem(this);
        this.singaporeTraffic = new SingaporeTrafficSystem(this, {
            onLaneViolation: (vehicle) => this.showNotification('Traffic', 'Keep left unless overtaking'),
            onVehicleRecycled: (vehicle) => { /* traffic recycled near player */ },
        });
        this.singaporeNightlife = new SingaporeNightlifeSystem(this);
        this.phoneSystem = new PhoneCallSystem(this);
        this.propertySystem = new PropertySystem(this);
        this.missionSystem = new MissionSystem(this);
        this.gtaStandard = new GTAStandardSystem(this);
        this.gtaExpansion = new GTAExpansionSystem(this);
        this.gtaVI = new GTAVISystems(this);
        this.girlfriendsSystem = new GirlfriendsSystem(this); // v4.374 dating
        this.gymSystem = new GymSystem(this); // SA body stats: muscle/fat/stamina
        this.carExportSystem = new CarExportSystem(this); // SA import/export list
        this.stadiumSystem = new StadiumSystem(this); // SA stadium events
        this.cheatsSystem = new CheatsSystem(this); // SA cheat list
        this.photoModeSystem = new PhotoModeSystem(this); // free camera + capture
        this.wakeLockSystem = new WakeLockSystem(this); // keep the screen on while playing
        this.wakeLockSystem.request();
        this.driftSystem = new DriftSystem(this); // drift combo scoring
        this.mobileRebuild = new MobileRebuildSystem(this); // unified mobile action bar (all mined genres)
        this.ageSystem = new AgeSystem(this); // Sifu-style aging on death
        this.attributeSystem = new AttributeSystem(this); // Yakuza-style attribute stocks
        let liveWeatherStored = null;
        try { liveWeatherStored = typeof localStorage !== 'undefined' ? localStorage.getItem('sg-live-weather') : null; } catch (e) { /* ignore */ }
        this.liveWeatherSystem = new LiveWeatherSystem(this, { enabled: liveWeatherEnabled(typeof location !== 'undefined' ? location.search : '', liveWeatherStored) });
        if (this.liveWeatherSystem.enabled) this.liveWeatherSystem.refresh(); // real Singapore weather, opt-in
        this.stuntSystem = new StuntSystem(this); // SA unique stunt jumps
        try { applyHudScale((typeof localStorage !== 'undefined' && localStorage.getItem('sg-hud-scale')) || 'normal'); } catch (e) { /* ignore */ }
        try { applyContrast((typeof localStorage !== 'undefined' && localStorage.getItem('sg-contrast')) || 'normal'); } catch (e) { /* ignore */ }
        this.graphicsUpgrade = new GraphicsUpgradeSystem(this);
        // Wire quality manager preset changes to graphics upgrade (volumetric fog, etc.)
        this.qualityManager.setPresetChangeCallback((preset) => {
            this.graphicsUpgrade?.setupVolumetricFog?.(preset.postProcessing === true);
            this.graphicsUpgrade?.refreshAnisotropyCap?.(); // v4.79
        });
        this.interactionSystem = new InteractionSystem(this);
        this.drivingSettings = new DrivingSettings(this);
        this.actionInput = new ActionInput(this);
        this.arcadeVehicleController = new ArcadeVehicleController(this);
        this.drivingHUD = new DrivingHUD(this);
        this.vehicleFuelSystem = new VehicleFuelSystem(this); // v4.251 GTA VI fuel gauge
        this.sideJobsSystem = new SideJobsSystem(this); // v4.366 GTA SA-style vehicle side jobs
        this.impoundSystem = new ImpoundSystem(this); // v4.367 police impound lot
        this.enhancedVehiclePhysics = new EnhancedVehiclePhysics(this.world);
        // v4.133: NPCPathfinding not constructed (zero consumers; its
        // 100x100 grid graph of 10k nodes was built every boot for
        // nothing). improvements/NPCPathfinding.js deleted.
        this.behaviorTrees = BehaviorTrees;
        this.behaviorTree = BehaviorTrees.traffic_driving();
        this.behaviorTreeNPC = BehaviorTrees.hawker_cooking();
        // v4.185: window.game global removed (zero readers after inline-handler
        // sweeps; window.__game below is the documented debug API)
        
        // Add vehicles
        this.createSingaporeVehicles();
        
        // Add vegetation
        this.atmosphere.createGreenery();
        
        // Initialize attractions, airport, rides
        this.attractions.initAttractions();
        this.changiAirport.initAirport();
        this.rides.initRides();
        
        // ERP 2 charge zones (Dec 2026: physical gantries being removed; satellite
        // charging with blue oval markings takes over from 1 Jan 2027)
        this.singaporeRealism.createERP2Zone(new THREE.Vector3(0, 0, 50), 'cbd');
        this.singaporeRealism.createERP2Zone(new THREE.Vector3(100, 0, 0), 'orchard');
        
        // v4.72: authored-building colliders FIRST (originals still present)
        this._registerAuthoredColliders();

        // v4.51: BatchedMesh optimization for static buildings (draw call reduction)
        // Run after all world geometry is created, before animation starts.
        try { this.realisticGraphics?.optimizeStaticBuildings?.(); } catch (e) { console.warn('[SingaporeGame] Building batching failed:', e); }
        this._setLoadingProgress(75);
        
        // Create red light district
        if (this.sexualContent.nsfwEnabled) {
            this.sexualContent.createRedLightDistrict(new THREE.Vector3(200, 0, -100));
        }
        
        // Mobile controls (primary input method)
        this.mobileGTAControls = new MobileGTAControls(this);
        this.controllerSupport = new ControllerSupport(this);
        this.spotify = new SpotifyIntegration(this);
        this.phoneNotifications = new PhoneNotificationMirror(this);
        this.foodSystem = new SingaporeFoodSystem(this);
        this.mrtSystem = new MRTTravelSystem(this);
        this.settingsOverlay = new SettingsOverlay(this); // v4.48: was instantiated twice (duplicate DOM/listeners)
        this.particleEffects?.setUserEnabled?.(this.settingsOverlay.settings?.graphics?.particles !== false); // v4.80: initial persisted toggle
        { const _invY = !!this.settingsOverlay.settings?.controls?.invertY; // v4.82: initial invertY sync
          if (this.player) this.player.invertY = _invY;
          if (this.player?.thirdPersonCamera) this.player.thirdPersonCamera.invertY = _invY;
          if (this.controllerSupport) this.controllerSupport.invertY = _invY; }
        { const _remap = { ...(this.settingsOverlay.settings?.controls?.keyboardRemap || {}) }; // v4.84: initial remap sync
          if (this.player) this.player.keyRemap = _remap;
          if (this.desktopControls) this.desktopControls.keyRemap = _remap; }
        this._setLoadingProgress(80);
        
        // Lazy loaded systems (initialized on first use)
        this._lazySystems = {
            disguiseSystem: null,
            combatStyles: null,
            smartNationHacking: null,
            npcLivingWorld: null
        };
        
        this.controllerSupport.createStatusIndicator();
        this.mobileGTAControls.createAIButtons();
        this.mobileGTAControls.createMobileHUD();
        this._setLoadingProgress(85);
        
        // Setup controls
        this.setupControls();
        this._setLoadingProgress(90);
        
        // Start AI loops
        this.startAILoops();
        this._setLoadingProgress(93);
        
        // Load save if exists
        if (this.saveSystem.hasSave()) {
            this.saveSystem.load();
        }
        this._setLoadingProgress(95);
        
        // Show GTA help
        this.showGTAHelp();
        
        // Create minimap
        this.createMinimap();
        
        this._setLoadingProgress(100);
        this.animate();
    }

    /** Streamed collision sync (v4.71): the SpatialGrid is maintained by
     *  load/unload hooks; per-step push-out against it happens in
     *  animateStep via streamedWorld.resolveCollisions(). This setup-time
     *  call intentionally does nothing (no chunks loaded yet). */
    updateStreamedWorldCollisions() {
        // Intentionally empty — see above. Kept for the setupGame call site.
    }

    /** v4.72: register authored-building AABBs into the streamed SpatialGrid
     *  (persistent inserts, never removed) so animateStep push-out covers
     *  World/HDB/CBD buildings too. Must run BEFORE optimizeStaticBuildings
     *  replaces the originals with BatchedMeshes. Heuristic: grounded,
     *  tall, sane-footprint meshes only (isBuildingColliderBox); vehicles
     *  (<7m), floating canopies (minY>1) and district-size groups excluded. */
    _registerAuthoredColliders() {
        try {
            const grid = this.streamedWorld?.streamedWorld?.grid;
            if (!grid || !this.scene) return;
            this.scene.updateMatrixWorld(true);
            const box = new THREE.Box3();
            const size = new THREE.Vector3();
            let added = 0;
            this.scene.traverse((o) => {
                if (added >= 2000 || !o.isMesh || !o.geometry) return;
                box.setFromObject(o);
                size.subVectors(box.max, box.min);
                if (!isBuildingColliderBox(box.min.y, size.x, size.y, size.z)) return;
                grid.insert({ minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z });
                added++;
            });
            this._authoredColliderCount = added;
        } catch (e) { /* ignore */ }
    }

    createHDBNeighborhoods() {
        const positions = [
            [-80, -80], [80, -80], [-80, 80], [80, 80],
            [-40, -40], [40, -40], [-40, 40], [40, 40]
        ];
        
        positions.forEach(([x, z]) => {
            const hdb = HDBBuildingGenerator.createHDBBlock({
                height: 15 + Math.random() * 25,
                width: 12 + Math.random() * 6,
                depth: 12 + Math.random() * 6
            });
            hdb.position.set(x, 0, z);
            this.scene.add(hdb);
        });
    }

    createCBD() {
        const cbd = ProceduralCBD.createMarinaBaySkyline(new THREE.Vector3(0, 0, 200), 30);
        this.scene.add(cbd);
        
        const supertrees = ProceduralCBD.createSupertrees(new THREE.Vector3(200, 0, 150));
        this.scene.add(supertrees);
    }

    createSingaporeVehicles() {
        // Also create Three.js meshes for visual representation
        const vehicleSpecs = {
            'singaporeTaxi': { mass: 1450, maxSpeed: 80, color: 0x3a7c },
            'cityBus': { mass: 12000, maxSpeed: 60, color: 0xff9900 },
            'mpv': { mass: 1800, maxSpeed: 95, color: 0xff6600 },
            'singaporePolice': { mass: 1600, maxSpeed: 90, color: 0x0055ff },
            'compact': { mass: 1100, maxSpeed: 88, color: 0x888888 },
            'singaporeMotorcycle': { mass: 220, maxSpeed: 105, color: 0x222222 },
            'singaporeAmbulance': { mass: 2600, maxSpeed: 78, color: 0xffffff },
            'limousine': { mass: 2400, maxSpeed: 72, color: 0x111827 },
            'pickup': { mass: 1900, maxSpeed: 80, color: 0x7f1d1d },
            'sportsCar': { mass: 1250, maxSpeed: 115, color: 0xdc2626 },
            'truck': { mass: 4200, maxSpeed: 62, color: 0xd6d3d1 },
            'convertible': { mass: 1350, maxSpeed: 102, color: 0xf8fafc },
            'van': { mass: 2100, maxSpeed: 68, color: 0xf8fafc },
            'hatchback': { mass: 1150, maxSpeed: 92, color: 0xf97316 },
            'schoolBus': { mass: 9000, maxSpeed: 55, color: 0xfacc15 },
            'jeep': { mass: 1900, maxSpeed: 84, color: 0x365314 },
            'doubleDecker': { mass: 11000, maxSpeed: 58, color: 0xdc2626 },
            'iceCreamTruck': { mass: 2400, maxSpeed: 66, color: 0xfbcfe8 },
            'tourBus': { mass: 9500, maxSpeed: 62, color: 0xf8fafc },
            'smartCar': { mass: 800, maxSpeed: 98, color: 0xef4444 },
            'fireTruck': { mass: 6000, maxSpeed: 70, color: 0xdc2626 },
            'scooter': { mass: 180, maxSpeed: 80, color: 0xfbcfe8 },
            'garbageTruck': { mass: 8000, maxSpeed: 60, color: 0x16a34a },
            'roadster': { mass: 1100, maxSpeed: 118, color: 0xfacc15 },
            'policeVan': { mass: 2300, maxSpeed: 72, color: 0xf8fafc },
            'tukTuk': { mass: 700, maxSpeed: 74, color: 0x2563eb },
            'camperVan': { mass: 2200, maxSpeed: 66, color: 0xfef3c7 },
            'motorcycleCourier': { mass: 200, maxSpeed: 88, color: 0x22c55e },
            'vintageCar': { mass: 1300, maxSpeed: 80, color: 0xf5f0e1 },
            'safariTruck': { mass: 2900, maxSpeed: 68, color: 0x365314 },
            'towTruck': { mass: 5200, maxSpeed: 66, color: 0xfacc15 },
            'pedicab': { mass: 160, maxSpeed: 48, color: 0xef4444 },
            'monsterTruck': { mass: 3800, maxSpeed: 74, color: 0x111827 },
            'tractor': { mass: 3400, maxSpeed: 52, color: 0x16a34a },
            'minibus': { mass: 3200, maxSpeed: 70, color: 0x14b8a6 },
            'panelTruck': { mass: 4600, maxSpeed: 66, color: 0xf8fafc },
            'armoredTruck': { mass: 7000, maxSpeed: 64, color: 0x374151 },
            'golfCart': { mass: 450, maxSpeed: 50, color: 0xf8fafc },
            'retroVan': { mass: 1750, maxSpeed: 72, color: 0xf5f0e1 },
            'duneBuggy': { mass: 900, maxSpeed: 96, color: 0xf97316 },
            'crossover': { mass: 1750, maxSpeed: 84, color: 0x94a3b8 },
            'iceCreamCart': { mass: 150, maxSpeed: 42, color: 0xfbcfe8 },
            'keiTruck': { mass: 850, maxSpeed: 80, color: 0xf8fafc },
            'safariJeep': { mass: 2000, maxSpeed: 80, color: 0xf59e0b },
            'lowrider': { mass: 1550, maxSpeed: 88, color: 0xa855f7 },
            'bmx': { mass: 80, maxSpeed: 40, color: 0xef4444 },
            'camperTruck': { mass: 4800, maxSpeed: 64, color: 0xf8fafc },
            'rallyCar': { mass: 1250, maxSpeed: 106, color: 0x2563eb },
            'convertiblePickup': { mass: 1900, maxSpeed: 86, color: 0x0f766e },
            'retroRoadster': { mass: 1150, maxSpeed: 94, color: 0xa7f3d0 },
            'cargoTrike': { mass: 220, maxSpeed: 58, color: 0xf8fafc },
            'tankerTruck': { mass: 6500, maxSpeed: 62, color: 0xf8fafc },
            'jeepPickup': { mass: 2050, maxSpeed: 84, color: 0x365314 },
            'limoVan': { mass: 2600, maxSpeed: 76, color: 0x111827 },
            'sidecarBike': { mass: 260, maxSpeed: 84, color: 0xdc2626 },
            'fireJeep': { mass: 2100, maxSpeed: 86, color: 0xdc2626 },
            'electricScooter': { mass: 140, maxSpeed: 64, color: 0x14b8a6 },
            'safariVan': { mass: 2450, maxSpeed: 72, color: 0x365314 },
            'sportsBike': { mass: 210, maxSpeed: 104, color: 0x22d3ee },
            'microVan': { mass: 1050, maxSpeed: 78, color: 0xf8fafc },
            'rallyTruck': { mass: 2300, maxSpeed: 90, color: 0x2563eb },
            'convertibleVan': { mass: 2300, maxSpeed: 78, color: 0xf5f0e1 },
            'microHatch': { mass: 950, maxSpeed: 86, color: 0xdc2626 },
            'vanPickup': { mass: 2100, maxSpeed: 82, color: 0x0ea5e9 },
            'classicJeep': { mass: 1850, maxSpeed: 80, color: 0xf5f0e1 },
            'microBus': { mass: 2900, maxSpeed: 74, color: 0xf97316 },
            'fireBike': { mass: 220, maxSpeed: 100, color: 0xdc2626 },
            'retroTruck': { mass: 2000, maxSpeed: 82, color: 0xf5f0e1 },
            'sportsVan': { mass: 2300, maxSpeed: 86, color: 0x111827 },
            'boxJeep': { mass: 1950, maxSpeed: 82, color: 0x365314 },
            'miniBike': { mass: 130, maxSpeed: 70, color: 0xa7f3d0 },
            'vanJeep': { mass: 2150, maxSpeed: 84, color: 0x365314 },
            'retroBike': { mass: 190, maxSpeed: 96, color: 0xf5f0e1 },
            'fireCoupe': { mass: 1350, maxSpeed: 112, color: 0xdc2626 },
            'cargoJeep': { mass: 2150, maxSpeed: 82, color: 0x365314 },
            'luxuryJeepVan': { mass: 2400, maxSpeed: 88, color: 0x111827 },
            'camperJeep': { mass: 2250, maxSpeed: 84, color: 0x365314 },
            'sidecarJeep': { mass: 2050, maxSpeed: 86, color: 0xdc2626 },
            'cargoVanMini': { mass: 1750, maxSpeed: 80, color: 0xf8fafc },
            'vanCoupe': { mass: 2100, maxSpeed: 92, color: 0xc0c0c0 },
            'retroVanLux': { mass: 2350, maxSpeed: 84, color: 0xf5f0e1 },
            'stretchCoupe': { mass: 1600, maxSpeed: 118, color: 0x111827 },
            'cargoJeepLux': { mass: 2400, maxSpeed: 88, color: 0x111827 },
            'stretchVanLux': { mass: 2700, maxSpeed: 84, color: 0x111827 },
            'cargoBikeLux': { mass: 230, maxSpeed: 72, color: 0x111827 },
            'stretchTruckLux': { mass: 2500, maxSpeed: 90, color: 0x111827 },
            'cargoCoupeLux': { mass: 1650, maxSpeed: 92, color: 0x111827 },
            'stretchTruckMini': { mass: 1750, maxSpeed: 84, color: 0x365314 },
            'microBikeLux': { mass: 165, maxSpeed: 86, color: 0xd4af37 },
            'stretchJeepLux': { mass: 2450, maxSpeed: 94, color: 0x111827 },
            'microVanLux': { mass: 1450, maxSpeed: 82, color: 0x111827 },
            'stretchVanMini': { mass: 1950, maxSpeed: 80, color: 0x2563eb },
            'microTruckLux': { mass: 1650, maxSpeed: 84, color: 0x111827 },
            'stretchBikeLux': { mass: 240, maxSpeed: 96, color: 0x111827 },
            'cargoJeepMini': { mass: 1850, maxSpeed: 80, color: 0xf97316 },
            'stretchCoupeLux': { mass: 1650, maxSpeed: 121, color: 0x111827 },
            'microCoupeLux': { mass: 1050, maxSpeed: 86, color: 0x111827 },
            'stretchHatchLux': { mass: 1550, maxSpeed: 96, color: 0x111827 },
            'cargoVanLux': { mass: 2550, maxSpeed: 86, color: 0x111827 },
            'microHatchLux': { mass: 1000, maxSpeed: 88, color: 0x111827 },
            'stretchSedanLux': { mass: 1700, maxSpeed: 105, color: 0x111827 },
            'stretchJeepMini': { mass: 1950, maxSpeed: 82, color: 0x365314 },
            'cargoTruckMini': { mass: 2250, maxSpeed: 80, color: 0xf8fafc },
            'microBikeMini': { mass: 150, maxSpeed: 74, color: 0x38bdf8 },
            'cargoCoupeMini': { mass: 1450, maxSpeed: 84, color: 0x7c3aed },
            'cargoHatchLux': { mass: 1600, maxSpeed: 90, color: 0x111827 },
            'microJeepLux': { mass: 1750, maxSpeed: 84, color: 0x111827 },
            'microTruckMini': { mass: 1550, maxSpeed: 80, color: 0xfacc15 },
            'stretchHatchMini': { mass: 1500, maxSpeed: 90, color: 0x0ea5e9 },
            'microSedanLux': { mass: 1250, maxSpeed: 92, color: 0x111827 },
            'cargoBikeMini': { mass: 210, maxSpeed: 68, color: 0x0ea5e9 },
            'microVanMini': { mass: 1350, maxSpeed: 78, color: 0x0ea5e9 },
            'stretchBikeMini': { mass: 220, maxSpeed: 88, color: 0xef4444 },
            'cargoSedanLux': { mass: 1750, maxSpeed: 100, color: 0x111827 },
            'stretchCoupeMini': { mass: 1550, maxSpeed: 100, color: 0x7c3aed },
            'microCoupeMini': { mass: 1000, maxSpeed: 84, color: 0x0ea5e9 },
            'cargoHatchMini': { mass: 1500, maxSpeed: 88, color: 0xef4444 },
            'cargoSedanMini': { mass: 1550, maxSpeed: 94, color: 0x0ea5e9 },
            'microJeepMini': { mass: 1600, maxSpeed: 80, color: 0xf97316 },
            'microSedanMini': { mass: 1200, maxSpeed: 88, color: 0xf97316 },
            'stretchSedanMini': { mass: 1600, maxSpeed: 98, color: 0x365314 },
            'microHatchMini': { mass: 980, maxSpeed: 84, color: 0x22c55e },
            'miniSedanLux': { mass: 1400, maxSpeed: 96, color: 0x111827 },
            'miniBikeLux': { mass: 190, maxSpeed: 92, color: 0x111827 },
            'miniTruckLux': { mass: 1850, maxSpeed: 90, color: 0x111827 },
            'miniJeepLux': { mass: 2000, maxSpeed: 92, color: 0x111827 },
            'miniCoupeLux': { mass: 1500, maxSpeed: 104, color: 0x111827 },
            'miniVanLux': { mass: 2600, maxSpeed: 88, color: 0x111827 },
            'miniHatchLux': { mass: 1500, maxSpeed: 96, color: 0x111827 },
            'miniCoupeMini': { mass: 1450, maxSpeed: 98, color: 0x7c3aed },
            'miniJeepMini': { mass: 1650, maxSpeed: 82, color: 0xf97316 },
            'miniBikeMini': { mass: 140, maxSpeed: 72, color: 0x14b8a6 },
            'miniTruckMini': { mass: 1750, maxSpeed: 78, color: 0xef4444 },
            'miniBuggyMini': { mass: 1100, maxSpeed: 80, color: 0x14b8a6 },
            'stretchBuggyLux': { mass: 1600, maxSpeed: 92, color: 0xf97316 },
            'microBuggyLux': { mass: 1250, maxSpeed: 96, color: 0xd4af37 },
            'cargoBuggyMini': { mass: 1400, maxSpeed: 84, color: 0x14b8a6 },
            'cargoBuggyLux': { mass: 1500, maxSpeed: 90, color: 0xd4af37 },
            'microBuggyMini': { mass: 1150, maxSpeed: 90, color: 0xef4444 },
            'stretchBuggyMini': { mass: 1500, maxSpeed: 88, color: 0x14b8a6 },
            'microPolarisLux': { mass: 1350, maxSpeed: 94, color: 0xd4af37 },
            'cargoPolarisLux': { mass: 1700, maxSpeed: 90, color: 0xd4af37 },
            'stretchPolarisMini': { mass: 1500, maxSpeed: 88, color: 0x14b8a6 },
            'cargoPolarisMini': { mass: 1600, maxSpeed: 86, color: 0x14b8a6 },
            'microPolarisMini': { mass: 1250, maxSpeed: 90, color: 0xef4444 },
            'stretchPolarisLux': { mass: 1650, maxSpeed: 92, color: 0xd4af37 },
            'miniPolarisLux': { mass: 1450, maxSpeed: 94, color: 0x111827 },
            'polarisMaxMini': { mass: 1550, maxSpeed: 97, color: 0x111827 },
            'buggyMaxLux': { mass: 1500, maxSpeed: 96, color: 0xd4af37 },
            'polarisMaxLux': { mass: 1700, maxSpeed: 100, color: 0xd4af37 },
            'buggyMaxMini': { mass: 1400, maxSpeed: 92, color: 0x7c3aed },
            'buggyMaxMini2': { mass: 1450, maxSpeed: 95, color: 0x14b8a6 },
            'polarisMaxLux2': { mass: 1750, maxSpeed: 104, color: 0xd4af37 },
            'buggyMaxLux2': { mass: 1600, maxSpeed: 99, color: 0xd4af37 },
            'polarisMaxMidi2': { mass: 1550, maxSpeed: 97, color: 0x7c1d1d },
            'buggyMaxMidi': { mass: 1500, maxSpeed: 94, color: 0x0ea5e9 },
            'buggyMaxMidi2': { mass: 1550, maxSpeed: 97, color: 0xd4af37 },
            'buggyMaxMidi3': { mass: 1550, maxSpeed: 97, color: 0x7c1d1d },
            'polarisMaxMidi3': { mass: 1550, maxSpeed: 97, color: 0x7c3aed },
            'buggyMaxLux3': { mass: 1650, maxSpeed: 101, color: 0x7c1d1d },
            'buggyMaxMidi4': { mass: 1550, maxSpeed: 97, color: 0x0ea5e9 },
            'polarisMaxMidi4': { mass: 1550, maxSpeed: 97, color: 0x14b8a6 },
            'buggyMaxMidi5': { mass: 1550, maxSpeed: 97, color: 0x7c3aed },
            'polarisMaxMidi5': { mass: 1550, maxSpeed: 97, color: 0x0ea5e9 },
            'buggyMaxMidi6': { mass: 1550, maxSpeed: 97, color: 0x7c1d1d },
            'polarisMaxMidi6': { mass: 1550, maxSpeed: 97, color: 0xf97316 },
            'polarisMaxLux3': { mass: 1750, maxSpeed: 106, color: 0xd4af37 },
            'polarisMaxMini2': { mass: 1450, maxSpeed: 96, color: 0x7c3aed },
            'miniPolarisMaxLux': { mass: 1550, maxSpeed: 98, color: 0xd4af37 },
            'miniVanMini': { mass: 2050, maxSpeed: 82, color: 0x2563eb },
            'miniHatchMini': { mass: 1350, maxSpeed: 84, color: 0xf97316 },
            'miniSedanMini': { mass: 1400, maxSpeed: 90, color: 0x64748b },
            'miniBuggyLux': { mass: 1200, maxSpeed: 84, color: 0xf97316 },
            'sportsJeep': { mass: 2000, maxSpeed: 92, color: 0xdc2626 },
            'retroCoupe': { mass: 1300, maxSpeed: 98, color: 0xf5f0e1 },
            'luxuryVan': { mass: 2550, maxSpeed: 80, color: 0x111827 },
            'sportsTruck': { mass: 2100, maxSpeed: 94, color: 0xf97316 },
            'luxuryJeep': { mass: 2250, maxSpeed: 90, color: 0x111827 },
            'sportsHatch': { mass: 1250, maxSpeed: 108, color: 0x22d3ee },
            'jeepVan': { mass: 2300, maxSpeed: 86, color: 0x365314 },
            'tractorTrailer': { mass: 7200, maxSpeed: 68, color: 0x16a34a },
            'luxuryTruck': { mass: 2400, maxSpeed: 92, color: 0x111827 },
            'cargoHatch': { mass: 1400, maxSpeed: 90, color: 0xf8fafc },
            'towVan': { mass: 2500, maxSpeed: 78, color: 0xfacc15 },
            'luxuryBike': { mass: 240, maxSpeed: 108, color: 0x111827 },
            'jeepHatch': { mass: 2050, maxSpeed: 88, color: 0x365314 },
            'towBike': { mass: 215, maxSpeed: 92, color: 0xfacc15 },
            'towJeep': { mass: 2150, maxSpeed: 86, color: 0xfacc15 },
            'miniLimo': { mass: 1700, maxSpeed: 90, color: 0x111827 },
            'luxuryVanMini': { mass: 1900, maxSpeed: 82, color: 0x111827 },
            'retroJeep': { mass: 1850, maxSpeed: 82, color: 0xf5f0e1 },
            'jeepLimo': { mass: 2400, maxSpeed: 88, color: 0x111827 },
            'towTruckMini': { mass: 3400, maxSpeed: 74, color: 0xfacc15 },
            'stretchJeep': { mass: 2300, maxSpeed: 86, color: 0x111827 },
            'microCoupe': { mass: 1050, maxSpeed: 94, color: 0xfacc15 },
            'stretchBike': { mass: 240, maxSpeed: 100, color: 0x111827 },
            'cargoCoupe': { mass: 1500, maxSpeed: 88, color: 0xf8fafc },
            'luxuryTruckMini': { mass: 1650, maxSpeed: 86, color: 0x111827 },
            'fireTruckMini': { mass: 3800, maxSpeed: 72, color: 0xdc2626 },
            'cargoTruckLux': { mass: 5600, maxSpeed: 70, color: 0x111827 },
            'sportsVanLux': { mass: 2500, maxSpeed: 90, color: 0xc0c0c0 },
            'luxuryCoupe': { mass: 1500, maxSpeed: 116, color: 0x111827 },
            'fireHatch': { mass: 1400, maxSpeed: 100, color: 0xdc2626 },
            'luxuryHatch': { mass: 1350, maxSpeed: 102, color: 0x111827 },
            'cargoBike': { mass: 180, maxSpeed: 62, color: 0xf97316 },
            'fireVan': { mass: 2600, maxSpeed: 78, color: 0xdc2626 },
            'miniCoupe': { mass: 1000, maxSpeed: 90, color: 0xfacc15 },
            'miniJeep': { mass: 1200, maxSpeed: 78, color: 0xdc2626 },
            'policeBike': { mass: 230, maxSpeed: 102, color: 0x2563eb }
        };

        const vehicles = [
            { pos: [5, 0.5, 5], type: 'singaporeTaxi', specKey: 'singaporeTaxi' },
            { pos: [-10, 0.5, -5], type: 'singaporePolice', specKey: 'singaporePolice' },
            { pos: [15, 0.5, -15], type: 'cityBus', specKey: 'cityBus' },
            { pos: [25, 0.5, 10], type: 'mpv', specKey: 'mpv' },
            { pos: [40, 0.5, -30], type: 'compact', specKey: 'compact' },
            { pos: [-35, 0.5, 25], type: 'compact', specKey: 'compact' },
            { pos: [0, 0.5, 60], type: 'singaporeMotorcycle', specKey: 'singaporeMotorcycle' },
            { pos: [60, 0.5, 40], type: 'singaporeAmbulance', specKey: 'singaporeAmbulance' },
            { pos: [-70, 0.5, -40], type: 'mpv', specKey: 'mpv' },
            { pos: [85, 0.5, -70], type: 'cityBus', specKey: 'cityBus' },
            { pos: [-120, 0.5, 60], type: 'singaporeTaxi', specKey: 'singaporeTaxi' },
            { pos: [130, 0.5, 90], type: 'compact', specKey: 'compact' },
            { pos: [-90, 0.5, -90], type: 'limousine', specKey: 'limousine' },
            { pos: [150, 0.5, 30], type: 'pickup', specKey: 'pickup' },
            { pos: [-20, 0.5, 110], type: 'sportsCar', specKey: 'sportsCar' },
            { pos: [190, 0.5, -40], type: 'truck', specKey: 'truck' },
            { pos: [30, 0.5, -110], type: 'convertible', specKey: 'convertible' },
            { pos: [-150, 0.5, -20], type: 'convertible', specKey: 'convertible' },
            { pos: [110, 0.5, 150], type: 'singaporeTaxi', specKey: 'singaporeTaxi' },
            { pos: [-60, 0.5, 130], type: 'compact', specKey: 'compact' },
            { pos: [170, 0.5, -180], type: 'cityBus', specKey: 'cityBus' },
            { pos: [-140, 0.5, -60], type: 'van', specKey: 'van' },
            { pos: [80, 0.5, 170], type: 'van', specKey: 'van' },
            { pos: [-40, 0.5, -170], type: 'hatchback', specKey: 'hatchback' },
            { pos: [200, 0.5, 60], type: 'hatchback', specKey: 'hatchback' },
            { pos: [-160, 0.5, 40], type: 'schoolBus', specKey: 'schoolBus' },
            { pos: [45, 0.5, -80], type: 'jeep', specKey: 'jeep' },
            { pos: [-95, 0.5, 155], type: 'jeep', specKey: 'jeep' },
            { pos: [120, 0.5, -140], type: 'doubleDecker', specKey: 'doubleDecker' },
            { pos: [-60, 0.5, 60], type: 'doubleDecker', specKey: 'doubleDecker' },
            { pos: [10, 0.5, 200], type: 'iceCreamTruck', specKey: 'iceCreamTruck' },
            { pos: [-180, 0.5, -20], type: 'tourBus', specKey: 'tourBus' },
            { pos: [55, 0.5, 95], type: 'smartCar', specKey: 'smartCar' },
            { pos: [-25, 0.5, -135], type: 'smartCar', specKey: 'smartCar' },
            { pos: [150, 0.5, -90], type: 'fireTruck', specKey: 'fireTruck' },
            { pos: [85, 0.5, -25], type: 'scooter', specKey: 'scooter' },
            { pos: [-70, 0.5, 95], type: 'scooter', specKey: 'scooter' },
            { pos: [-110, 0.5, -110], type: 'garbageTruck', specKey: 'garbageTruck' },
            { pos: [20, 0.5, -60], type: 'roadster', specKey: 'roadster' },
            { pos: [160, 0.5, 110], type: 'roadster', specKey: 'roadster' },
            { pos: [-150, 0.5, -170], type: 'policeVan', specKey: 'policeVan' },
            { pos: [35, 0.5, 120], type: 'tukTuk', specKey: 'tukTuk' },
            { pos: [-180, 0.5, 180], type: 'tukTuk', specKey: 'tukTuk' },
            { pos: [90, 0.5, -60], type: 'camperVan', specKey: 'camperVan' },
            { pos: [-35, 0.5, 45], type: 'motorcycleCourier', specKey: 'motorcycleCourier' },
            { pos: [140, 0.5, 30], type: 'motorcycleCourier', specKey: 'motorcycleCourier' },
            { pos: [-45, 0.5, -55], type: 'vintageCar', specKey: 'vintageCar' },
            { pos: [175, 0.5, -30], type: 'vintageCar', specKey: 'vintageCar' },
            { pos: [-112, 0.5, 60], type: 'safariTruck', specKey: 'safariTruck' },
            { pos: [65, 0.5, -45], type: 'towTruck', specKey: 'towTruck' },
            { pos: [-15, 0.5, 75], type: 'pedicab', specKey: 'pedicab' },
            { pos: [105, 0.5, 145], type: 'pedicab', specKey: 'pedicab' },
            { pos: [190, 0.5, 170], type: 'monsterTruck', specKey: 'monsterTruck' },
            { pos: [-60, 0.5, -190], type: 'tractor', specKey: 'tractor' },
            { pos: [140, 0.5, -190], type: 'tractor', specKey: 'tractor' },
            { pos: [-85, 0.5, -25], type: 'minibus', specKey: 'minibus' },
            { pos: [45, 0.5, 185], type: 'minibus', specKey: 'minibus' },
            { pos: [-155, 0.5, 25], type: 'panelTruck', specKey: 'panelTruck' },
            { pos: [70, 0.5, -35], type: 'armoredTruck', specKey: 'armoredTruck' },
            { pos: [0, 0.5, 215], type: 'golfCart', specKey: 'golfCart' },
            { pos: [-100, 0.5, 120], type: 'golfCart', specKey: 'golfCart' },
            { pos: [30, 0.5, 160], type: 'retroVan', specKey: 'retroVan' },
            { pos: [-70, 0.5, 230], type: 'duneBuggy', specKey: 'duneBuggy' },
            { pos: [150, 0.5, 220], type: 'duneBuggy', specKey: 'duneBuggy' },
            { pos: [-25, 0.5, -70], type: 'crossover', specKey: 'crossover' },
            { pos: [115, 0.5, 85], type: 'crossover', specKey: 'crossover' },
            { pos: [-50, 0.5, 205], type: 'iceCreamCart', specKey: 'iceCreamCart' },
            { pos: [25, 0.5, -150], type: 'keiTruck', specKey: 'keiTruck' },
            { pos: [-140, 0.5, 190], type: 'safariJeep', specKey: 'safariJeep' },
            { pos: [185, 0.5, -95], type: 'safariJeep', specKey: 'safariJeep' },
            { pos: [-20, 0.5, 140], type: 'lowrider', specKey: 'lowrider' },
            { pos: [70, 0.5, 24], type: 'bmx', specKey: 'bmx' },
            { pos: [130, 0.5, -160], type: 'lowrider', specKey: 'lowrider' },
            { pos: [-170, 0.5, -60], type: 'camperTruck', specKey: 'camperTruck' },
            { pos: [-55, 0.5, 95], type: 'rallyCar', specKey: 'rallyCar' },
            { pos: [95, 0.5, -125], type: 'rallyCar', specKey: 'rallyCar' },
            { pos: [15, 0.5, 60], type: 'convertiblePickup', specKey: 'convertiblePickup' },
            { pos: [100, 0.5, -50], type: 'retroRoadster', specKey: 'retroRoadster' },
            { pos: [-45, 0.5, 160], type: 'cargoTrike', specKey: 'cargoTrike' },
            { pos: [155, 0.5, 55], type: 'cargoTrike', specKey: 'cargoTrike' },
            { pos: [185, 0.5, 120], type: 'tankerTruck', specKey: 'tankerTruck' },
            { pos: [-35, 0.5, -120], type: 'jeepPickup', specKey: 'jeepPickup' },
            { pos: [90, 0.5, 165], type: 'jeepPickup', specKey: 'jeepPickup' },
            { pos: [-60, 0.5, -140], type: 'limoVan', specKey: 'limoVan' },
            { pos: [40, 0.5, -20], type: 'sidecarBike', specKey: 'sidecarBike' },
            { pos: [-130, 0.5, 105], type: 'sidecarBike', specKey: 'sidecarBike' },
            { pos: [160, 0.5, -60], type: 'fireJeep', specKey: 'fireJeep' },
            { pos: [20, 0.5, 110], type: 'electricScooter', specKey: 'electricScooter' },
            { pos: [-85, 0.5, 175], type: 'electricScooter', specKey: 'electricScooter' },
            { pos: [-25, 0.5, -105], type: 'safariVan', specKey: 'safariVan' },
            { pos: [150, 0.5, 180], type: 'sportsBike', specKey: 'sportsBike' },
            { pos: [-95, 0.5, 45], type: 'sportsBike', specKey: 'sportsBike' },
            { pos: [60, 0.5, -95], type: 'microVan', specKey: 'microVan' },
            { pos: [-145, 0.5, -45], type: 'microVan', specKey: 'microVan' },
            { pos: [175, 0.5, 95], type: 'rallyTruck', specKey: 'rallyTruck' },
            { pos: [-30, 0.5, 185], type: 'convertibleVan', specKey: 'convertibleVan' },
            { pos: [85, 0.5, -175], type: 'microHatch', specKey: 'microHatch' },
            { pos: [-160, 0.5, -95], type: 'microHatch', specKey: 'microHatch' },
            { pos: [70, 0.5, 45], type: 'vanPickup', specKey: 'vanPickup' },
            { pos: [-115, 0.5, -155], type: 'classicJeep', specKey: 'classicJeep' },
            { pos: [195, 0.5, -75], type: 'classicJeep', specKey: 'classicJeep' },
            { pos: [-95, 0.5, -145], type: 'luxuryJeepVan', specKey: 'luxuryJeepVan' },
            { pos: [135, 0.5, 175], type: 'camperJeep', specKey: 'camperJeep' },
            { pos: [-215, 0.5, 165], type: 'camperJeep', specKey: 'camperJeep' },
            { pos: [155, 0.5, -205], type: 'sidecarJeep', specKey: 'sidecarJeep' },
            { pos: [-45, 0.5, 225], type: 'cargoVanMini', specKey: 'cargoVanMini' },
            { pos: [215, 0.5, 85], type: 'cargoVanMini', specKey: 'cargoVanMini' },
            { pos: [-125, 0.5, 215], type: 'stretchJeep', specKey: 'stretchJeep' },
            { pos: [85, 0.5, -215], type: 'microCoupe', specKey: 'microCoupe' },
            { pos: [-45, 0.5, 245], type: 'stretchBike', specKey: 'stretchBike' },
            { pos: [145, 0.5, -195], type: 'cargoCoupe', specKey: 'cargoCoupe' },
            { pos: [-215, 0.5, -175], type: 'cargoCoupe', specKey: 'cargoCoupe' },
            { pos: [-215, 0.5, -45], type: 'microCoupe', specKey: 'microCoupe' },
            { pos: [-105, 0.5, -235], type: 'luxuryTruckMini', specKey: 'luxuryTruckMini' },
            { pos: [65, 0.5, -85], type: 'fireTruckMini', specKey: 'fireTruckMini' },
            { pos: [-195, 0.5, 195], type: 'fireTruckMini', specKey: 'fireTruckMini' },
            { pos: [75, 0.5, -225], type: 'cargoTruckLux', specKey: 'cargoTruckLux' },
            { pos: [-145, 0.5, -65], type: 'sportsVanLux', specKey: 'sportsVanLux' },
            { pos: [215, 0.5, 165], type: 'sportsVanLux', specKey: 'sportsVanLux' },
            { pos: [-35, 0.5, 235], type: 'vanCoupe', specKey: 'vanCoupe' },
            { pos: [145, 0.5, -215], type: 'retroVanLux', specKey: 'retroVanLux' },
            { pos: [-235, 0.5, -95], type: 'retroVanLux', specKey: 'retroVanLux' },
            { pos: [-45, 0.5, -175], type: 'microBus', specKey: 'microBus' },
            { pos: [165, 0.5, -125], type: 'fireBike', specKey: 'fireBike' },
            { pos: [-155, 0.5, 145], type: 'fireBike', specKey: 'fireBike' },
            { pos: [85, 0.5, -195], type: 'sportsJeep', specKey: 'sportsJeep' },
            { pos: [-205, 0.5, -75], type: 'retroCoupe', specKey: 'retroCoupe' },
            { pos: [175, 0.5, 145], type: 'retroCoupe', specKey: 'retroCoupe' },
            { pos: [-85, 0.5, -195], type: 'luxuryHatch', specKey: 'luxuryHatch' },
            { pos: [65, 0.5, 135], type: 'cargoBike', specKey: 'cargoBike' },
            { pos: [-165, 0.5, 115], type: 'cargoBike', specKey: 'cargoBike' },
            { pos: [-15, 0.5, -185], type: 'luxuryVan', specKey: 'luxuryVan' },
            { pos: [125, 0.5, 115], type: 'sportsTruck', specKey: 'sportsTruck' },
            { pos: [-195, 0.5, -115], type: 'sportsTruck', specKey: 'sportsTruck' },
            { pos: [-35, 0.5, -90], type: 'fireVan', specKey: 'fireVan' },
            { pos: [115, 0.5, -15], type: 'miniCoupe', specKey: 'miniCoupe' },
            { pos: [-145, 0.5, 65], type: 'miniCoupe', specKey: 'miniCoupe' },
            { pos: [55, 0.5, -165], type: 'retroTruck', specKey: 'retroTruck' },
            { pos: [-65, 0.5, 95], type: 'sportsVan', specKey: 'sportsVan' },
            { pos: [165, 0.5, 145], type: 'sportsVan', specKey: 'sportsVan' },
            { pos: [-105, 0.5, -85], type: 'luxuryJeep', specKey: 'luxuryJeep' },
            { pos: [35, 0.5, -135], type: 'sportsHatch', specKey: 'sportsHatch' },
            { pos: [-175, 0.5, 155], type: 'sportsHatch', specKey: 'sportsHatch' },
            { pos: [45, 0.5, -105], type: 'jeepVan', specKey: 'jeepVan' },
            { pos: [-135, 0.5, -185], type: 'tractorTrailer', specKey: 'tractorTrailer' },
            { pos: [185, 0.5, 65], type: 'tractorTrailer', specKey: 'tractorTrailer' },
            { pos: [-75, 0.5, -225], type: 'luxuryTruck', specKey: 'luxuryTruck' },
            { pos: [115, 0.5, -65], type: 'cargoHatch', specKey: 'cargoHatch' },
            { pos: [-205, 0.5, 135], type: 'cargoHatch', specKey: 'cargoHatch' },
            { pos: [85, 0.5, 185], type: 'towVan', specKey: 'towVan' },
            { pos: [-35, 0.5, -25], type: 'luxuryBike', specKey: 'luxuryBike' },
            { pos: [155, 0.5, -185], type: 'luxuryBike', specKey: 'luxuryBike' },
            { pos: [-115, 0.5, -235], type: 'jeepHatch', specKey: 'jeepHatch' },
            { pos: [25, 0.5, 205], type: 'towBike', specKey: 'towBike' },
            { pos: [-185, 0.5, -165], type: 'towBike', specKey: 'towBike' },
            { pos: [95, 0.5, -95], type: 'towJeep', specKey: 'towJeep' },
            { pos: [-55, 0.5, 215], type: 'miniLimo', specKey: 'miniLimo' },
            { pos: [205, 0.5, 35], type: 'miniLimo', specKey: 'miniLimo' },
            { pos: [-125, 0.5, -225], type: 'luxuryVanMini', specKey: 'luxuryVanMini' },
            { pos: [55, 0.5, 225], type: 'retroJeep', specKey: 'retroJeep' },
            { pos: [-225, 0.5, 55], type: 'retroJeep', specKey: 'retroJeep' },
            { pos: [115, 0.5, 195], type: 'jeepLimo', specKey: 'jeepLimo' },
            { pos: [-65, 0.5, -155], type: 'towTruckMini', specKey: 'towTruckMini' },
            { pos: [195, 0.5, -25], type: 'towTruckMini', specKey: 'towTruckMini' },
            { pos: [105, 0.5, -205], type: 'luxuryCoupe', specKey: 'luxuryCoupe' },
            { pos: [-25, 0.5, 155], type: 'fireHatch', specKey: 'fireHatch' },
            { pos: [185, 0.5, -155], type: 'fireHatch', specKey: 'fireHatch' },
            { pos: [-85, 0.5, -215], type: 'boxJeep', specKey: 'boxJeep' },
            { pos: [45, 0.5, 195], type: 'miniBike', specKey: 'miniBike' },
            { pos: [-175, 0.5, 85], type: 'miniBike', specKey: 'miniBike' },
            { pos: [75, 0.5, -185], type: 'vanJeep', specKey: 'vanJeep' },
            { pos: [-45, 0.5, 125], type: 'retroBike', specKey: 'retroBike' },
            { pos: [145, 0.5, 205], type: 'retroBike', specKey: 'retroBike' },
            { pos: [-55, 0.5, -205], type: 'fireCoupe', specKey: 'fireCoupe' },
            { pos: [125, 0.5, -85], type: 'cargoJeep', specKey: 'cargoJeep' },
            { pos: [-185, 0.5, -15], type: 'cargoJeep', specKey: 'cargoJeep' },
            { pos: [65, 0.5, -255], type: 'stretchTruckMini', specKey: 'stretchTruckMini' },
            { pos: [-145, 0.5, 245], type: 'microBikeLux', specKey: 'microBikeLux' },
            { pos: [245, 0.5, 155], type: 'microBikeLux', specKey: 'microBikeLux' },
            { pos: [-175, 0.5, -235], type: 'stretchJeepLux', specKey: 'stretchJeepLux' },
            { pos: [123, 0.5, 195], type: 'microVanLux', specKey: 'microVanLux' },
            { pos: [-55, 0.5, -255], type: 'stretchJeepLux', specKey: 'stretchJeepLux' },
            { pos: [185, 0.5, 85], type: 'stretchVanMini', specKey: 'stretchVanMini' },
            { pos: [-205, 0.5, 165], type: 'microTruckLux', specKey: 'microTruckLux' },
            { pos: [35, 0.5, -265], type: 'microTruckLux', specKey: 'microTruckLux' },
            { pos: [-95, 0.5, 255], type: 'stretchBikeLux', specKey: 'stretchBikeLux' },
            { pos: [215, 0.5, -65], type: 'cargoJeepMini', specKey: 'cargoJeepMini' },
            { pos: [-255, 0.5, 45], type: 'cargoJeepMini', specKey: 'cargoJeepMini' },
            { pos: [145, 0.5, -235], type: 'stretchCoupeLux', specKey: 'stretchCoupeLux' },
            { pos: [-65, 0.5, 185], type: 'microCoupeLux', specKey: 'microCoupeLux' },
            { pos: [255, 0.5, -145], type: 'microCoupeLux', specKey: 'microCoupeLux' },
            { pos: [-135, 0.5, -215], type: 'stretchHatchLux', specKey: 'stretchHatchLux' },
            { pos: [75, 0.5, 225], type: 'cargoVanLux', specKey: 'cargoVanLux' },
            { pos: [-245, 0.5, -75], type: 'cargoVanLux', specKey: 'cargoVanLux' },
            { pos: [195, 0.5, 155], type: 'microHatchLux', specKey: 'microHatchLux' },
            { pos: [-185, 0.5, -245], type: 'stretchSedanLux', specKey: 'stretchSedanLux' },
            { pos: [45, 0.5, 265], type: 'stretchSedanLux', specKey: 'stretchSedanLux' },
            { pos: [-105, 0.5, -165], type: 'stretchJeepMini', specKey: 'stretchJeepMini' },
            { pos: [225, 0.5, 65], type: 'cargoTruckMini', specKey: 'cargoTruckMini' },
            { pos: [-235, 0.5, 205], type: 'cargoTruckMini', specKey: 'cargoTruckMini' },
            { pos: [115, 0.5, -195], type: 'microBikeMini', specKey: 'microBikeMini' },
            { pos: [-165, 0.5, 85], type: 'cargoCoupeMini', specKey: 'cargoCoupeMini' },
            { pos: [265, 0.5, 195], type: 'cargoCoupeMini', specKey: 'cargoCoupeMini' },
            { pos: [-75, 0.5, -255], type: 'cargoHatchLux', specKey: 'cargoHatchLux' },
            { pos: [185, 0.5, -85], type: 'microJeepLux', specKey: 'microJeepLux' },
            { pos: [-205, 0.5, 255], type: 'microJeepLux', specKey: 'microJeepLux' },
            { pos: [95, 0.5, -235], type: 'microTruckMini', specKey: 'microTruckMini' },
            { pos: [-145, 0.5, -95], type: 'stretchHatchMini', specKey: 'stretchHatchMini' },
            { pos: [235, 0.5, 245], type: 'stretchHatchMini', specKey: 'stretchHatchMini' },
            { pos: [-45, 0.5, -275], type: 'microSedanLux', specKey: 'microSedanLux' },
            { pos: [165, 0.5, 115], type: 'cargoBikeMini', specKey: 'cargoBikeMini' },
            { pos: [-255, 0.5, -165], type: 'cargoBikeMini', specKey: 'cargoBikeMini' },
            { pos: [55, 0.5, 245], type: 'microVanMini', specKey: 'microVanMini' },
            { pos: [-185, 0.5, -205], type: 'stretchBikeMini', specKey: 'stretchBikeMini' },
            { pos: [245, 0.5, -35], type: 'stretchBikeMini', specKey: 'stretchBikeMini' },
            { pos: [-115, 0.5, 215], type: 'cargoSedanLux', specKey: 'cargoSedanLux' },
            { pos: [175, 0.5, -155], type: 'stretchCoupeMini', specKey: 'stretchCoupeMini' },
            { pos: [-235, 0.5, 75], type: 'stretchCoupeMini', specKey: 'stretchCoupeMini' },
            { pos: [85, 0.5, -185], type: 'microCoupeMini', specKey: 'microCoupeMini' },
            { pos: [-155, 0.5, 175], type: 'cargoHatchMini', specKey: 'cargoHatchMini' },
            { pos: [255, 0.5, 105], type: 'cargoHatchMini', specKey: 'cargoHatchMini' },
            { pos: [-65, 0.5, -245], type: 'cargoSedanMini', specKey: 'cargoSedanMini' },
            { pos: [135, 0.5, 185], type: 'microJeepMini', specKey: 'microJeepMini' },
            { pos: [-207, 0.5, -45], type: 'microJeepMini', specKey: 'microJeepMini' },
            { pos: [25, 0.5, -265], type: 'microSedanMini', specKey: 'microSedanMini' },
            { pos: [-125, 0.5, 235], type: 'stretchSedanMini', specKey: 'stretchSedanMini' },
            { pos: [205, 0.5, -125], type: 'stretchSedanMini', specKey: 'stretchSedanMini' },
            { pos: [-45, 0.5, 255], type: 'microHatchMini', specKey: 'microHatchMini' },
            { pos: [115, 0.5, -215], type: 'miniSedanLux', specKey: 'miniSedanLux' },
            { pos: [-185, 0.5, 125], type: 'miniSedanLux', specKey: 'miniSedanLux' },
            { pos: [73, 0.5, -255], type: 'miniBikeLux', specKey: 'miniBikeLux' },
            { pos: [-225, 0.5, 155], type: 'miniTruckLux', specKey: 'miniTruckLux' },
            { pos: [255, 0.5, -55], type: 'miniTruckLux', specKey: 'miniTruckLux' },
            { pos: [-95, 0.5, -235], type: 'miniJeepLux', specKey: 'miniJeepLux' },
            { pos: [165, 0.5, 135], type: 'miniCoupeLux', specKey: 'miniCoupeLux' },
            { pos: [-245, 0.5, -115], type: 'miniCoupeLux', specKey: 'miniCoupeLux' },
            { pos: [53, 0.5, 265], type: 'miniVanLux', specKey: 'miniVanLux' },
            { pos: [-175, 0.5, -175], type: 'miniHatchLux', specKey: 'miniHatchLux' },
            { pos: [215, 0.5, 75], type: 'miniHatchLux', specKey: 'miniHatchLux' },
            { pos: [-35, 0.5, -255], type: 'miniCoupeMini', specKey: 'miniCoupeMini' },
            { pos: [155, 0.5, 225], type: 'miniJeepMini', specKey: 'miniJeepMini' },
            { pos: [-255, 0.5, -125], type: 'miniJeepMini', specKey: 'miniJeepMini' },
            { pos: [35, 0.5, -275], type: 'miniBikeMini', specKey: 'miniBikeMini' },
            { pos: [-175, 0.5, 195], type: 'miniTruckMini', specKey: 'miniTruckMini' },
            { pos: [245, 0.5, -65], type: 'miniTruckMini', specKey: 'miniTruckMini' },
            { pos: [-57, 0.5, 235], type: 'miniBuggyMini', specKey: 'miniBuggyMini' },
            { pos: [185, 0.5, -195], type: 'stretchBuggyLux', specKey: 'stretchBuggyLux' },
            { pos: [-225, 0.5, -35], type: 'stretchBuggyLux', specKey: 'stretchBuggyLux' },
            { pos: [-85, 0.5, 245], type: 'microBuggyLux', specKey: 'microBuggyLux' },
            { pos: [195, 0.5, -235], type: 'microBuggyLux', specKey: 'microBuggyLux' },
            { pos: [75, 0.5, 175], type: 'cargoBuggyMini', specKey: 'cargoBuggyMini' },
            { pos: [-95, 0.5, 205], type: 'cargoBuggyLux', specKey: 'cargoBuggyLux' },
            { pos: [205, 0.5, -245], type: 'microBuggyMini', specKey: 'microBuggyMini' },
            { pos: [85, 0.5, 235], type: 'microBuggyMini', specKey: 'microBuggyMini' },
            { pos: [-105, 0.5, -225], type: 'stretchBuggyMini', specKey: 'stretchBuggyMini' },
            { pos: [215, 0.5, 95], type: 'microPolarisLux', specKey: 'microPolarisLux' },
            { pos: [65, 0.5, 255], type: 'microPolarisLux', specKey: 'microPolarisLux' },
            { pos: [-115, 0.5, 185], type: 'cargoPolarisLux', specKey: 'cargoPolarisLux' },
            { pos: [225, 0.5, -205], type: 'stretchPolarisMini', specKey: 'stretchPolarisMini' },
            { pos: [55, 0.5, 265], type: 'stretchPolarisMini', specKey: 'stretchPolarisMini' },
            { pos: [-125, 0.5, 225], type: 'cargoPolarisMini', specKey: 'cargoPolarisMini' },
            { pos: [235, 0.5, -215], type: 'microPolarisMini', specKey: 'microPolarisMini' },
            { pos: [45, 0.5, -265], type: 'microPolarisMini', specKey: 'microPolarisMini' },
            { pos: [-135, 0.5, 215], type: 'stretchPolarisLux', specKey: 'stretchPolarisLux' },
            { pos: [245, 0.5, -225], type: 'miniPolarisLux', specKey: 'miniPolarisLux' },
            { pos: [15, 0.5, -275], type: 'miniPolarisLux', specKey: 'miniPolarisLux' },
            { pos: [-145, 0.5, -235], type: 'polarisMaxMini', specKey: 'polarisMaxMini' },
            { pos: [255, 0.5, -115], type: 'buggyMaxLux', specKey: 'buggyMaxLux' },
            { pos: [25, 0.5, 275], type: 'buggyMaxLux', specKey: 'buggyMaxLux' },
            { pos: [-155, 0.5, -245], type: 'polarisMaxLux', specKey: 'polarisMaxLux' },
            { pos: [265, 0.5, -125], type: 'buggyMaxMini', specKey: 'buggyMaxMini' },
            { pos: [15, 0.5, -285], type: 'buggyMaxMini', specKey: 'buggyMaxMini' },
            { pos: [-175, 0.5, -265], type: 'buggyMaxMini2', specKey: 'buggyMaxMini2' },
            { pos: [275, 0.5, -145], type: 'polarisMaxLux2', specKey: 'polarisMaxLux2' },
            { pos: [-15, 0.5, -305], type: 'polarisMaxLux2', specKey: 'polarisMaxLux2' },
            { pos: [-185, 0.5, -275], type: 'buggyMaxLux2', specKey: 'buggyMaxLux2' },
            { pos: [275, 0.5, -155], type: 'polarisMaxMidi2', specKey: 'polarisMaxMidi2' },
            { pos: [5, 0.5, -315], type: 'polarisMaxMidi2', specKey: 'polarisMaxMidi2' },
            { pos: [-195, 0.5, -285], type: 'buggyMaxMidi', specKey: 'buggyMaxMidi' },
            { pos: [285, 0.5, -165], type: 'buggyMaxMidi2', specKey: 'buggyMaxMidi2' },
            { pos: [-5, 0.5, -325], type: 'buggyMaxMidi2', specKey: 'buggyMaxMidi2' },
            { pos: [-205, 0.5, -295], type: 'buggyMaxMidi3', specKey: 'buggyMaxMidi3' },
            { pos: [285, 0.5, -175], type: 'polarisMaxMidi3', specKey: 'polarisMaxMidi3' },
            { pos: [-25, 0.5, -335], type: 'polarisMaxMidi3', specKey: 'polarisMaxMidi3' },
            { pos: [-215, 0.5, -305], type: 'buggyMaxLux3', specKey: 'buggyMaxLux3' },
            { pos: [-225, 0.5, -315], type: 'buggyMaxMidi4', specKey: 'buggyMaxMidi4' },
            { pos: [295, 0.5, -195], type: 'polarisMaxMidi4', specKey: 'polarisMaxMidi4' },
            { pos: [-45, 0.5, -355], type: 'polarisMaxMidi4', specKey: 'polarisMaxMidi4' },
            { pos: [-235, 0.5, -325], type: 'buggyMaxMidi5', specKey: 'buggyMaxMidi5' },
            { pos: [295, 0.5, -205], type: 'polarisMaxMidi5', specKey: 'polarisMaxMidi5' },
            { pos: [-55, 0.5, -365], type: 'polarisMaxMidi5', specKey: 'polarisMaxMidi5' },
            { pos: [-245, 0.5, -335], type: 'buggyMaxMidi6', specKey: 'buggyMaxMidi6' },
            { pos: [205, 0.5, 255], type: 'polarisMaxMidi6', specKey: 'polarisMaxMidi6' },
            { pos: [-15, 0.5, -375], type: 'polarisMaxMidi6', specKey: 'polarisMaxMidi6' },
            { pos: [295, 0.5, -185], type: 'polarisMaxLux3', specKey: 'polarisMaxLux3' },
            { pos: [-35, 0.5, -345], type: 'polarisMaxLux3', specKey: 'polarisMaxLux3' },
            { pos: [-165, 0.5, -255], type: 'polarisMaxMini2', specKey: 'polarisMaxMini2' },
            { pos: [255, 0.5, -135], type: 'miniPolarisMaxLux', specKey: 'miniPolarisMaxLux' },
            { pos: [5, 0.5, -295], type: 'miniPolarisMaxLux', specKey: 'miniPolarisMaxLux' },
            { pos: [-55, 0.5, 255], type: 'miniVanMini', specKey: 'miniVanMini' },
            { pos: [135, 0.5, -225], type: 'miniHatchMini', specKey: 'miniHatchMini' },
            { pos: [-205, 0.5, 85], type: 'miniHatchMini', specKey: 'miniHatchMini' },
            { pos: [15, 0.5, 265], type: 'miniSedanMini', specKey: 'miniSedanMini' },
            { pos: [-165, 0.5, -185], type: 'miniBuggyLux', specKey: 'miniBuggyLux' },
            { pos: [225, 0.5, 155], type: 'miniBuggyLux', specKey: 'miniBuggyLux' },
            { pos: [133, 0.5, -85], type: 'stretchCoupe', specKey: 'stretchCoupe' },
            { pos: [-65, 0.5, 235], type: 'cargoJeepLux', specKey: 'cargoJeepLux' },
            { pos: [205, 0.5, -185], type: 'cargoJeepLux', specKey: 'cargoJeepLux' },
            { pos: [-165, 0.5, 205], type: 'stretchVanLux', specKey: 'stretchVanLux' },
            { pos: [95, 0.5, 245], type: 'cargoBikeLux', specKey: 'cargoBikeLux' },
            { pos: [-225, 0.5, -125], type: 'cargoBikeLux', specKey: 'cargoBikeLux' },
            { pos: [55, 0.5, -245], type: 'stretchTruckLux', specKey: 'stretchTruckLux' },
            { pos: [-157, 0.5, 205], type: 'cargoCoupeLux', specKey: 'cargoCoupeLux' },
            { pos: [225, 0.5, 125], type: 'cargoCoupeLux', specKey: 'cargoCoupeLux' },
            { pos: [-75, 0.5, -60], type: 'miniJeep', specKey: 'miniJeep' },
            { pos: [135, 0.5, 75], type: 'policeBike', specKey: 'policeBike' },
            { pos: [-195, 0.5, -145], type: 'policeBike', specKey: 'policeBike' }
        ];
        
        vehicles.forEach(v => {
            // v4.349 perf (ENG audit): traffic no longer creates
            // EnhancedVehiclePhysics bodies - they stepped at 240Hz x316
            // with zero input and mesh never linked (pure waste). Traffic
            // drives on route/IDM; the player car uses ArcadeVehicleController.
            const spec = vehicleSpecs[v.specKey];
            const physicsVehicle = null;
            
            // Create Three.js visual mesh
            const vehicle = SingaporeVehicleFactory.createVehicle(v.type);
            // S1 (v2.41): async-swap hero types to tevy GLBs; procedural
            // car stays on any failure (physics/userData untouched).
            try { maybeUpgradeVehicle(this.renderer, vehicle, v.type, spec); } catch (e) { /* ignore */ }
            vehicle.position.set(...v.pos);
            vehicle.userData.type = 'Vehicle_' + v.type;
            vehicle.userData.health = 100;
            vehicle.userData.spec = spec;
            vehicle.userData.physicsId = null; // v4.349: no EVP body for traffic (see above)
            this.scene.add(vehicle);
            
            // Add to traffic system (with a driving loop route around its block)
            this.aiTrafficSystem.vehicles.push({
                ...vehicle.userData,
                mesh: vehicle,
                type: v.type,
                maxSpeed: spec.maxSpeed,
                physicsId: null, // v4.349 (horn key falls back to 't')
                route: [
                    { x: v.pos[0] - 28, z: v.pos[2] - 28 },
                    { x: v.pos[0] + 28, z: v.pos[2] - 28 },
                    { x: v.pos[0] + 28, z: v.pos[2] + 28 },
                    { x: v.pos[0] - 28, z: v.pos[2] + 28 },
                ],
                routeIdx: Math.floor(Math.random() * 4),
            });
        });
    }

    setupControls() {
        this.boundResize = () => {
            if (this._inResize) return; // reentrancy guard: window + visualViewport can nest via resize()
            this._inResize = true;
            try {
                const w = window.innerWidth, h = window.innerHeight;
                if (!(w > 0 && h > 0)) return; // v4.141: transient 0-size during rotation → NaN aspect poison
                this.camera.aspect = w / h;
                this.camera.updateProjectionMatrix();
                this.renderer.setSize(w, h);
                if (this.realisticGraphics && this.realisticGraphics.resize) {
                    this.realisticGraphics.resize();
                }
            } finally { this._inResize = false; }
        };
        window.addEventListener('resize', this.boundResize);
        // v4.148: game-level long-press/contextmenu suppression (was only
        // inside CombatSystem.setupControls; ownership belongs here).
        this.boundContextMenu = (e) => e.preventDefault();
        window.addEventListener('contextmenu', this.boundContextMenu);
        // v4.141: visualViewport resize covers mobile URL-bar/pinch paths
        // where window resize lags or doesn't fire (MDN visualViewport).
        try { window.visualViewport?.addEventListener('resize', this.boundResize); } catch (e) { /* ignore */ }
        
        this.boundKeyDown = (e) => {
            if (e.repeat) return; // v4.147: all actions below are edge-triggered toggles (held key machine-gunned them + Escape saves)
            if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey && !e.target.matches('input, textarea')) {
                this.aiChatUI.toggle();
            }
            if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.target.matches('input, textarea')) {
                this.generateQuickMission();
            }
            if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.target.matches('input, textarea')) {
                this.toggleRadio();
            }
            if (e.code === 'Escape') {
                if (this.settingsOverlay && !this.settingsOverlay.isOpen) this.settingsOverlay.open();
                this.saveSystem?.save();
            }
            if (e.code === 'KeyJ') {
                this.toggleJobsPanel();
            }
            if (e.code === 'KeyG') {
                this.toggleActivitiesPanel();
            }
            if (e.code === 'KeyB') {
                this.toggleGangPanel();
            }
            if (e.code === 'KeyL') {
                if (this.govComms) this.govComms.toggleDispatchLog();
            }
            if (e.code === 'KeyP') {
                if (this.govComms) this.govComms.toggleResponsePanel();
            }
            if (e.code === 'KeyU') {
                if (this.charCustom) this.charCustom.openCustomization();
            }
            if (e.code === 'KeyH') {
                if (this.propertySystem) this.propertySystem.toggleUI();
            }
            if (e.code === 'KeyY') {
                if (this.consequenceSystem) this.consequenceSystem.toggleUI();
            }
            if (e.code === 'KeyV') {
                this.toggleVoice();
            }
            if (e.code === 'KeyS') {
                if (this.spotify) this.spotify.toggleUI();
            }
            if (e.code === 'KeyN') {
                if (this.phoneNotifications) this.phoneNotifications.toggle();
            }
            if (e.code === 'KeyO') {
                if (this.foodSystem) this.foodSystem.toggleUI();
            }
            if (e.code === 'KeyT') {
                if (this.mrtSystem) this.mrtSystem.toggleUI();
            }
            if (e.code === 'KeyK' && !e.ctrlKey && !e.metaKey && !e.target.matches('input, textarea')) {
                this.missionSystem?.start(this.missionSystem.missions[0].id);
            }
        };
        window.addEventListener('keydown', this.boundKeyDown);
    }

    showGTAHelp() {
        const help = document.createElement('div');
        help.id = 'gta-help';
        help.className = 'ss-panel';
        help.style.cssText = `
            position: fixed;
            top: 186px;
            right: calc(16px + env(safe-area-inset-right));
            background: rgba(6, 12, 20, 0.88);
            color: #c4d4e6;
            padding: 14px 16px;
            border-radius: 10px;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 12px;
            z-index: 1000;
            border: 1px solid rgba(255, 255, 255, 0.16);
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.38);
            line-height: 1.7;
            max-width: 280px;
            max-height: calc(100dvh - 210px);
            overflow-y: auto;
        `;
        help.innerHTML = `
            <strong style="color:#eef4fb">🎮 SINGAPORE STREETS - GTA MODE</strong><br>
            <hr style="border-color: rgba(255,255,255,.16); margin: 8px 0;">
            <strong>MOVEMENT</strong><br>
            WASD - Walk/Drive<br>
            Mouse - Look around<br>
            Space - Jump<br>
            Shift - Run/Sprint<br>
            E - Enter/Steal Vehicle<br>
            F - Exit Vehicle | O - Food<br>
            <br>
            <strong>COMBAT</strong><br>
            Left Click - Attack/Shoot<br>
            Right Click - Aim<br>
            Q/E - Switch Weapon<br>
            R - Reload<br>
            <br>
            <strong>GAME</strong><br>
            C - 🤖 AI Game Master<br>
            M - 🎯 Quick Mission | K - City Mission<br>
            R - 📻 Radio DJ<br>
            Esc - 💾 Save Game<br>
            <br>
            <span style="color: #8fd0ff;">Mobile: Touch + on-screen buttons</span><br>
            <br>
            <strong style="color: #ff9d9d;">⚖️ SINGAPORE LAW APPLIES</strong><br>
            <span style="font-size: 11px;color:#9fb2c8;">Left-hand driving, ERP gantries, strict penalties<br>
            Drugs: Death penalty | Vandalism: Caning | Littering: SGD 300 fine</span>
        `;
        document.body.appendChild(help);
        
        setTimeout(() => {
            help.style.opacity = '0';
            help.style.transition = 'opacity 1s';
            setTimeout(() => help.remove(), 1000);
        }, 15000);
    }

    async generateQuickMission() {
        const mission = await this.aiGameMaster.generateMission({
            playerLevel: 1,
            location: this.player.position ? 'Marina Bay' : 'Marina Bay',
            vehicle: this.player.currentVehicle?.type,
            time: new Date().getHours(),
            weather: this.player.currentWeather || 'clear'
        });
        
        this.showNotification(`🎯 NEW MISSION: ${mission.title}`, mission.description);
        
        mission.id = Date.now().toString();
        this.aiMissionDirector.activeMissions.push(mission);
    }

    async toggleRadio() {
        const stations = this.audioManager ? Object.keys(this.audioManager.radioStations) : [];
        if (!stations.length) return;

        let current = this.audioManager ? this.audioManager.currentStation : null;
        let nextIdx = stations.indexOf(current);

        // Cycle to next station
        nextIdx = (nextIdx + 1) % stations.length;
        const stationId = stations[nextIdx];

        const station = this.audioManager.playRadioStation(stationId);
        this.showNotification('📻 RADIO', `Tuned to ${station.name} (${station.frequency})`);
    }

    showNotification(title, message) {
        const notif = document.createElement('div');
        notif.className = 'ss-panel ss-notif';
        notif.setAttribute('role', 'status'); // announce to screen readers
        notif.setAttribute('aria-live', 'polite');
        notif.style.cssText = `
            position: fixed;
            top: 80px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(6, 12, 20, 0.9);
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-top: 3px solid #8fd0ff;
            border-radius: 10px;
            padding: 14px 18px;
            color: #eef4fb;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 13px;
            line-height: 1.5;
            z-index: 10000;
            max-width: min(500px, calc(100vw - 32px));
            box-shadow: 0 12px 32px rgba(0, 0, 0, 0.42);
            animation: slideDown 0.5s ease;
        `;
        notif.innerHTML = `<strong>${title}</strong><br><br>${message}`;
        document.body.appendChild(notif);
        
        setTimeout(() => {
            notif.style.animation = 'slideUp 0.5s ease forwards';
            setTimeout(() => notif.remove(), 500);
        }, 8000);
    }

    startAILoops() {
        this._aiLoopIds = []; // v4.102: tracked for destroy() cleanup
        // AI world events every minute
        this._aiLoopIds.push(setInterval(async () => {
            if (Math.random() < 0.05) {
                const event = await this.aiGameMaster.generateWorldEvent({
                    playerLocation: 'Marina Bay',
                    time: new Date().getHours(),
                    activeMissions: this.aiMissionDirector.activeMissions.length
                });
                this.showNotification(`🌍 WORLD EVENT: ${event.type.replace('_', ' ').toUpperCase()}`, event.description);
            }
        }, 60000));
        
        this._aiLoopIds.push(setInterval(async () => {
            if (Math.random() < 0.1) {
                const commentary = await this.aiGameMaster.generateRadioCommentary({
                    location: 'Marina Bay',
                    time: new Date().getHours()
                });
                const radioEl = document.getElementById('radio-display');
                if (radioEl) radioEl.textContent = commentary.substring(0, 100) + '...';
            }
        }, 120000));
    }

    toggleJobsPanel() {
        if (!this.jobsPanel) {
            this.createJobsPanel();
        }
        this.jobsPanel.style.display = this.jobsPanel.style.display === 'none' ? 'block' : 'none';
    }

    createJobsPanel() {
        this.jobsPanel = document.createElement('div');
        this.jobsPanel.id = 'jobs-panel';
        this.jobsPanel.className = 'ss-panel';
        this.jobsPanel.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: min(400px, calc(100vw - 32px));
            max-height: min(500px, calc(100dvh - 32px));
            overflow-y: auto;
            background: rgba(6, 12, 20, 0.96);
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-top: 3px solid #8fd0ff;
            border-radius: 10px;
            padding: 18px;
            color: #eef4fb;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 13px;
            z-index: 10000;
            box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
        `;

        let html = '<h2 style="color: #eef4fb; font-size: 18px; margin-bottom: 6px;">💼 SINGAPORE JOBS</h2>';
        html += '<div style="margin-bottom: 12px; color: #6e8299; font-size: 12px;">Press J to close</div>';
        
        const jobs = {
            'hawker_assistant': 'Hawker Assistant',
            'food_delivery': 'Food Delivery Rider',
            'taxi_driver': 'Taxi Driver',
            'bus_driver': 'Bus Driver',
            'grab_driver': 'Grab Driver',
            'retail_assistant': 'Retail Assistant',
            'convenience_store': 'Convenience Store',
            'office_admin': 'Office Admin',
            'it_support': 'IT Support',
            'construction_worker': 'Construction',
            'cleaner': 'Cleaner',
            'nurse': 'Nurse',
            'tuition_teacher': 'Tuition Teacher',
            'dj': 'Club DJ',
            'postman': 'Postman'
        };
        
        for (const [key, name] of Object.entries(jobs)) {
            html += `<button data-job-id="${key}" style="
                display: block; width: 100%; padding: 10px 12px; margin-bottom: 6px;
                background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12);
                color: #eef4fb; border-radius: 8px; cursor: pointer; text-align: left; font: inherit;
            ">${name}</button>`;
        }
        
        this.jobsPanel.innerHTML = html;
        document.body.appendChild(this.jobsPanel);
        // v4.179: delegated pointerdown (was inline onclick -> window.game.*)
        this.jobsPanel.addEventListener('pointerdown', (e) => {
            const btn = e.target.closest?.('[data-job-id]');
            if (!btn) return;
            e.preventDefault();
            this.jobsSystem?.startJob(btn.dataset.jobId);
        });
    }

    toggleActivitiesPanel() {
        if (!this.activitiesPanel) {
            this.createActivitiesPanel();
        }
        this.activitiesPanel.style.display = this.activitiesPanel.style.display === 'none' ? 'block' : 'none';
    }

    createActivitiesPanel() {
        this.activitiesPanel = document.createElement('div');
        this.activitiesPanel.id = 'activities-panel';
        this.activitiesPanel.className = 'ss-panel';
        this.activitiesPanel.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: min(400px, calc(100vw - 32px));
            max-height: min(500px, calc(100dvh - 32px));
            overflow-y: auto;
            background: rgba(6, 12, 20, 0.96);
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-top: 3px solid #8fd0ff;
            border-radius: 10px;
            padding: 18px;
            color: #eef4fb;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 13px;
            z-index: 10000;
            box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
        `;

        let html = '<h2 style="color: #eef4fb; font-size: 18px; margin-bottom: 6px;">🎯 SINGAPORE ACTIVITIES</h2>';
        html += '<div style="margin-bottom: 12px; color: #6e8299; font-size: 12px;">Press G to close</div>';
        
        const activities = {
            'hawker_eating': 'Eat at Hawker Centre',
            'shopping': 'Shopping',
            'gym': 'Gym Session',
            'park_visit': 'Visit Park',
            'movie': 'Watch Movie',
            'karaoke': 'Karaoke',
            'bubble_tea': 'Bubble Tea',
            'beer': 'Drink Beer',
            'mrt_ride': 'Take MRT',
            'bus_ride': 'Take Bus',
            'taxi_ride': 'Take Taxi'
        };
        
        for (const [key, name] of Object.entries(activities)) {
            html += `<button data-activity-id="${key}" style="
                display: block; width: 100%; padding: 10px 12px; margin-bottom: 6px;
                background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12);
                color: #eef4fb; border-radius: 8px; cursor: pointer; text-align: left; font: inherit;
            ">${name}</button>`;
        }
        
        this.activitiesPanel.innerHTML = html;
        document.body.appendChild(this.activitiesPanel);
        // v4.179: delegated pointerdown (was inline onclick)
        this.activitiesPanel.addEventListener('pointerdown', (e) => {
            const btn = e.target.closest?.('[data-activity-id]');
            if (!btn) return;
            e.preventDefault();
            this.jobsSystem?.startActivity(btn.dataset.activityId);
        });
    }

    toggleVoice() {
        window.voiceEnabled = !window.voiceEnabled;
        if (this.showNotification) {
            this.showNotification('🔊 VOICE', window.voiceEnabled ? 'Voice enabled' : 'Voice disabled');
        }
    }

    toggleGangPanel() {
        if (!this.gangPanel) {
            this.createGangPanel();
        }
        this.gangPanel.style.display = this.gangPanel.style.display === 'none' ? 'block' : 'none';
    }

    createGangPanel() {
        this.gangPanel = document.createElement('div');
        this.gangPanel.id = 'gang-panel';
        this.gangPanel.className = 'ss-panel';
        this.gangPanel.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: min(450px, calc(100vw - 32px));
            max-height: min(600px, calc(100dvh - 32px));
            overflow-y: auto;
            background: rgba(6, 12, 20, 0.96);
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-top: 3px solid #e03131;
            border-radius: 10px;
            padding: 18px;
            color: #eef4fb;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 13px;
            z-index: 10000;
            box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
        `;
        
        const gangs = {
            'salakau': 'Salakau (369) - Geylang',
            'sio_kun_tong': 'Sio Kun Tong (SKT) - Toa Payoh',
            'sio_lian_tong': 'Sio Lian Tong (SLT) - Jurong',
            'ang_soon_tong': 'Ang Soon Tong (AST) - Chinatown',
            'gang_36': 'Gang 36 - Woodlands',
            'gang_24': 'Gang 24 - Tampines',
            'omega': 'Omega - Orchard',
            'sakai': 'Sakai - Geylang (Malay)',
            'indian_gang': 'Indian Gang - Little India'
        };
        
        let html = '<h2 style="color: #eef4fb; font-size: 18px; margin-bottom: 6px;">🚫 SINGAPORE GANGS</h2>';
        html += '<div style="margin-bottom: 12px; color: #6e8299; font-size: 12px;">Press B to close</div>';

        for (const [key, name] of Object.entries(gangs)) {
            html += `<button data-gang-id="${key}" style="
                display: block; width: 100%; padding: 10px 12px; margin-bottom: 6px;
                background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12);
                color: #eef4fb; border-radius: 8px; cursor: pointer; text-align: left; font: inherit;
            ">${name}</button>`;
        }
        
        this.gangPanel.innerHTML = html;
        document.body.appendChild(this.gangPanel);
        // v4.179: delegated pointerdown (was inline onclick)
        this.gangPanel.addEventListener('pointerdown', (e) => {
            const btn = e.target.closest?.('[data-gang-id]');
            if (!btn) return;
            e.preventDefault();
            this.gangSystem?.showGangUI(btn.dataset.gangId);
        });
    }

    createMinimap() {
        this.minimap = document.createElement('canvas');
        this.minimap.id = 'minimap';
        this.minimap.className = 'ss-minimap';
        this.minimap.width = 200;
        this.minimap.height = 200;
        this.minimap.style.cssText = `
            position: fixed;
            bottom: calc(16px + env(safe-area-inset-bottom));
            left: calc(16px + env(safe-area-inset-left));
            width: min(176px, 38vw);
            height: auto;
            aspect-ratio: 1;
            background: rgba(4, 10, 18, 0.85);
            border: 1px solid rgba(255, 255, 255, 0.22);
            border-radius: 50%;
            box-shadow: 0 0 0 4px rgba(4, 10, 18, 0.45), 0 12px 30px rgba(0, 0, 0, 0.45);
            z-index: 1000;
            overflow: hidden;
            pointer-events: none;
        `;
        // v4.35: draw on the DISPLAYED canvas itself — the old code drew to
        // a child canvas nested inside this canvas (never rendered: black box).
        this.minimapCanvas = this.minimap;
        document.body.appendChild(this.minimap);

        this.minimapCtx = this.minimap.getContext('2d');
        // v4.98: prerender static minimap layer once
        try {
            this._minimapStatic = document.createElement('canvas');
            this._minimapStatic.width = 200; this._minimapStatic.height = 200;
            const _sctx = this._minimapStatic.getContext('2d');
            if (_sctx) this._renderMinimapStatic(_sctx);
        } catch (e) { this._minimapStatic = null; }
    }


    // v4.98: static minimap layer (bg + districts + roads + MRT), rendered
    // once into an offscreen canvas instead of every sim step.
    _renderMinimapStatic(sctx) {
        const scale = 0.2;
        // Clear
        sctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        sctx.fillRect(0, 0, 200, 200);
        
        // Draw districts
        for (const district of SingaporeMapData.districts) {
            const x = 100 + district.x * scale;
            const y = 100 + district.z * scale;
            const radius = district.radius * scale;
            
            sctx.beginPath();
            sctx.arc(x, y, radius, 0, Math.PI * 2);
            sctx.fillStyle = district.color + '40';
            sctx.fill();
            sctx.strokeStyle = district.color;
            sctx.stroke();
        }
        
        // Draw roads
        sctx.strokeStyle = '#808080';
        sctx.lineWidth = 1;
        for (const road of [...SingaporeMapData.expressways, ...SingaporeMapData.majorRoads]) {
            sctx.beginPath();
            for (let i = 0; i < road.path.length; i++) {
                const [x, z] = road.path[i];
                const px = 100 + x * scale;
                const py = 100 + z * scale;
                if (i === 0) sctx.moveTo(px, py);
                else sctx.lineTo(px, py);
            }
            sctx.stroke();
        }
        // Draw MRT stations
        sctx.fillStyle = '#ff0000';
        for (const station of SingaporeMapData.mrtStations) {
            const sx = 100 + station.x * scale;
            const sy = 100 + station.z * scale;
            sctx.fillRect(sx - 2, sy - 2, 4, 4);
        }
    }

    updateMinimap() {
        const ctx = this.minimapCtx;
        const scale = 0.2;
        
        // v4.98: static layer (bg/districts/roads) prerendered once —
        // per-step cost is one drawImage + dynamic elements only.
        if (this._minimapStatic) ctx.drawImage(this._minimapStatic, 0, 0);
        else this._renderMinimapStatic(ctx);

        // GPS route to the active mission checkpoint (Definitive-style route line)
        const px = 100 + this.player.position.x * scale;
        const py = 100 + this.player.position.z * scale;
        const _mission = this.missionSystem?.activeMission;
        const _target = _mission?.checkpoints?.[_mission.checkpointIndex];
        if (_target) {
            const tx = 100 + _target.x * scale;
            const ty = 100 + _target.z * scale;
            ctx.strokeStyle = '#00e5ff';
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(tx, ty);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(tx, ty, 6, 0, Math.PI * 2);
            ctx.fillStyle = '#ffd54a';
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
            const distM = Math.round(this.player.position.distanceTo(_target));
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 11px Arial';
            ctx.fillText(distM + 'm', tx + 8, ty - 6);
        }

        // Draw player
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#00ff00';
        ctx.fill();
        
        // Draw direction
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.sin(this.player.rotation.y) * 10, py + Math.cos(this.player.rotation.y) * 10);
        ctx.strokeStyle = '#00ff00';
        ctx.lineWidth = 2;
        ctx.stroke();
        
    }

    animate() {
        // Per-subsystem profiling is opt-in (?perfbreakdown=1 in the URL, or the
        // Activities toggle stored in localStorage for the installed APK).
        if (this.debugBreakdown === undefined) {
            let stored = null;
            try { stored = typeof localStorage !== 'undefined' ? localStorage.getItem('sg-perf-breakdown') : null; } catch (e) { /* ignore */ }
            this.debugBreakdown = perfBreakdownEnabled(typeof location !== 'undefined' ? location.search : '', stored);
        }
        if (this.debugBreakdown && !this._instrumented) this.setPerfBreakdown(true);
        // Lazy systems load from an interaction task: initiating the dynamic
        // import inside the rAF callback hangs (observed), outside it resolves.
        if (!this._npcWorldRequested) {
            this._npcWorldRequested = true;
            const kick = () => {
                if (this._npcWorldPromise) return;
                this._npcWorldPromise = this.loadNPCLivingWorld?.().catch?.((e) => {
                    this._npcWorldError = String((e && e.message) || e);
                });
            };
            if (typeof document !== 'undefined') {
                document.addEventListener('pointerdown', kick, { once: true, passive: true });
                document.addEventListener('keydown', kick, { once: true });
            }
        }
        if (this.destroyed) return;
        this.animationFrameId = requestAnimationFrame(this._boundAnimate);
        if (this._paused) { this.lastFrameTime = performance.now(); return; }

        // FPS cap based on quality preset. v4.140: vsync off (Settings)
        // presents at display refresh — rAF is vsync-tied, so the toggle
        // lifts the fpsCap render throttle; sim stays fixed-step 30 Hz.
        const fpsCap = this.qualityManager?.get()?.fpsCap || 60;
        const vsyncOff = this.qualityManager?.get()?.vsync === false;
        const frameInterval = 1000 / fpsCap;

        const now = performance.now();
        if (!this.lastFrameTime) this.lastFrameTime = now;
        const elapsed = now - this.lastFrameTime;

        // Skip frame if under cap (vsync on only)
        if (!vsyncOff && elapsed < frameInterval) return;
        this.lastFrameTime = now - (elapsed % frameInterval);

        // v4.95: REAL frame dt — benchmark samples, debug FPS overlay, the
        // GU resolution governor and QM adaptive downgrade all measure this.
        // (Previously fed fixed sim dt 1/30: every measurement pinned at
        // ~30fps by construction, and ultra auto-degraded toward floor.)
        this._realDt = Math.min(elapsed / 1000, 0.1);
        this._updateMs = 0; // v4.406: accumulate over every fixed step of this frame (was last-step only)
        this._renderMs = 0;
        this._frameSamples = this._frameSamples || [];
        this._frameSamples.push(Math.min(elapsed, 500)); // v4.192: was 100ms clamp hiding hitch severity in p99/worst
        if (this._frameSamples.length > 300) this._frameSamples.shift();
        this._realFpsFrames = (this._realFpsFrames || 0) + 1;
        this._realFpsTime = (this._realFpsTime || 0) + this._realDt;
        if (this._realFpsTime >= 0.5) {
            const fps = Math.round(this._realFpsFrames / this._realFpsTime);
            this.fps = fps; // v4.97: was never assigned (indicator N/A, particle budget NaN)
            this._realFpsFrames = 0;
            this._realFpsTime = 0;
            // v4.130: cached element + change-guarded write; skipped entirely unless sg-debug
            const el = this._debugOverlayEl;
            if (el && this._debugOverlayOn) {
                let calls = '?';
                try { calls = this.renderer.info.render.calls; } catch (e) { /* ignore */ }
                const text = `Scene: OK | Renderer: OK | FPS: ${fps} | Calls: ${calls}`;
                if (text !== this._debugOverlayText) { this._debugOverlayText = text; el.textContent = text; }
            }
        }
        try { this.graphicsUpgrade?.updateGovernor?.(this._realDt); } catch (e) { /* ignore */ }
        // v4.96: reset frame stats AFTER the overlay read above, before this
        // frame renders — benchmark counts now total the whole frame
        // (shadow + post internal renders), not just the last pass.
        try { this.renderer.info.reset(); } catch (e) { /* ignore */ }

        // v4.18: fixed 30 Hz simulation (SA mobile speed lock), render on
        // the last consumed step only; a zero-step frame (60-cap slider)
        // still renders once with dt=0 so presentation cadence is kept.
        const delta = Math.min(elapsed / 1000, 0.1);

        try {
            const steps = this._consumeFixedSteps(elapsed);
            if (steps === 0) {
                this.animateStep(0);
            } else {
                // v4.25: render-alpha interpolation for the player vehicle
                // (gta7 pattern): run the last step unrendered, pose the
                // vehicle at lerp(prev, curr, simAlpha), render, restore.
                // v4.26: interpolate the on-foot player mesh too (vehicle wins when driving)
                // v4.28: same treatment for visible AI traffic vehicles
                // (scratch _prevPos/_currPos reused — zero steady-state allocs).
                const pv = this.player?.currentVehicle || (this.player && !this.player.isInVehicle ? this.player.mesh : null);
                let renderedInterp = false;
                for (let s = 0; s < steps; s++) {
                    const last = s === steps - 1;
                    if (last) {
                        // v4.64: scratch arrays reused across frames (zero steady-state allocs)
                        const trafficSaved = this._trafficSavedScratch || (this._trafficSavedScratch = []);
                        trafficSaved.length = 0;
                        const traffic = this.aiTrafficSystem?.vehicles;
                        if (Array.isArray(traffic)) {
                            for (const e of traffic) {
                                const m = e?.mesh;
                                if (m?.visible && m.position) {
                                    if (!e._prevPos) { e._prevPos = m.position.clone(); e._currPos = m.position.clone(); }
                                    e._prevPos.copy(m.position);
                                    e._prevRotY = m.rotation.y;
                                    trafficSaved.push(e);
                                }
                            }
                        }
                        // v4.49: police chase units interpolate too (same entry shape)
                        const policeList = this.wantedSystem?.policeUnits;
                        if (Array.isArray(policeList)) {
                            for (const e of policeList) {
                                const m = e?.mesh;
                                if (m?.visible && m.position) {
                                    if (!e._prevPos) { e._prevPos = m.position.clone(); e._currPos = m.position.clone(); }
                                    e._prevPos.copy(m.position);
                                    e._prevRotY = m.rotation.y;
                                    trafficSaved.push(e);
                                }
                            }
                        }
                        // v4.30: pedestrians too — snapshot logical pos/yaw
                        // (instanced capsules + GLB walkers re-pose from these).
                        const pedSaved = this._pedSavedScratch || (this._pedSavedScratch = []);
                        pedSaved.length = 0;
                        const pedList = this.gtaVI?.peds;
                        if (Array.isArray(pedList)) {
                            for (const ped of pedList) {
                                const st = ped?.state;
                                if (st?.pos && !st.dead) {
                                    ped._pvx = st.pos.x; ped._pvz = st.pos.z; ped._pvyaw = ped.yaw || 0;
                                    pedSaved.push(ped);
                                }
                            }
                        }
                        const beforePos = pv?.position
                            ? (this._interpBeforePos || (this._interpBeforePos = pv.position.clone())).copy(pv.position)
                            : null;
                        const beforeRotY = pv ? pv.rotation.y : 0;
                        this.animateStep(1 / 30, false);
                        const a = simAlpha(this);
                        let afterPos = null, afterRotY = 0;
                        if (pv && beforePos) {
                            afterPos = (this._interpAfterPos || (this._interpAfterPos = pv.position.clone())).copy(pv.position);
                            afterRotY = pv.rotation.y;
                            pv.position.lerpVectors(beforePos, afterPos, a);
                            pv.rotation.y = interpAngle(beforeRotY, afterRotY, a);
                        }
                        for (const e of trafficSaved) {
                            const m = e.mesh;
                            e._currPos.copy(m.position);
                            e._currRotY = m.rotation.y;
                            m.position.lerpVectors(e._prevPos, e._currPos, a);
                            m.rotation.y = interpAngle(e._prevRotY, e._currRotY, a);
                        }
                        if (pedSaved.length) {
                            for (const ped of pedSaved) {
                                const st = ped.state;
                                ped._cvx = st.pos.x; ped._cvz = st.pos.z; ped._cyaw = ped.yaw || 0;
                                st.pos.x = ped._pvx + (ped._cvx - ped._pvx) * a;
                                st.pos.z = ped._pvz + (ped._cvz - ped._pvz) * a;
                                ped.yaw = interpAngle(ped._pvyaw, ped._cyaw, a);
                            }
                            this.gtaVI._updatePedestrians(0); // re-pose instances/GLB at lerped pos
                        }
                        this._renderFrame();
                        if (pv && beforePos) {
                            pv.position.copy(afterPos);
                            pv.rotation.y = afterRotY;
                        }
                        for (const e of trafficSaved) {
                            e.mesh.position.copy(e._currPos);
                            e.mesh.rotation.y = e._currRotY;
                        }
                        for (const ped of pedSaved) {
                            ped.state.pos.x = ped._cvx;
                            ped.state.pos.z = ped._cvz;
                            ped.yaw = ped._cyaw;
                        }
                        renderedInterp = true;
                    } else {
                        this.animateStep(1 / 30, false);
                    }
                }
                if (!renderedInterp) this._renderFrame();
            }
        } catch (e) {
            // A throwing system update must not freeze the frame forever:
            // log once (with stack, surfaced by the boot overlay) and render raw.
            if (!this._stepErrorLogged) {
                this._stepErrorLogged = e;
                console.error('[SingaporeGame] animateStep failed:', e);
            }
            try { this.renderer.render(this.scene, this.camera); } catch (e2) { /* ignore */ }
        }

        // v4.410: keep the per-frame cost split in the same 300-frame window
        // as _frameSamples so the device report shows steady-state averages.
        this._updateSamples = this._updateSamples || [];
        this._renderSamples = this._renderSamples || [];
        this._updateSamples.push(this._updateMs || 0);
        this._renderSamples.push(this._renderMs || 0);
        if (this._updateSamples.length > 300) this._updateSamples.shift();
        if (this._renderSamples.length > 300) this._renderSamples.shift();

        // v4.95: frame samples + debug FPS now measured in animate() from
        // real elapsed time (was sim dt here — pinned at ~30fps).
    }

    // Battery scaling / performance-throttle hooks.
    // (MobileOptimization cluster removed 2026-12-10: dormant wiring never
    // landed; kept as no-op compat stubs for guarded external callers.)
    applyBatteryScaling(budget, mode) {
    }

    onPerformanceThrottle(factor) {
    }
    
    // v4.48: real pause (gta7 freeze pattern) — SettingsOverlay already
    // called game.pause()/resume() behind guards; neither existed, so the
    // sim ran behind every menu. Frozen presentation stays on screen.
    pause() { this._paused = true; }
    resume() { this._paused = false; this.lastFrameTime = performance.now(); this._simAcc = 0; }
    isPaused() { return !!this._paused; }

    // Deterministic step for automated testing/recording
    pump(dt) {
        this.animateStep(dt || 1/60);
    }

    // v4.18: fixed 30 Hz simulation step (GTA SA mobile game-speed parity —
    // SA's simulation is tuned/locked at 30 Hz; variable render rates must
    // not change game speed). Accumulates real elapsed time, consumes whole
    // 1/30 steps (max 4/frame, backlog dropped past that spiral guard).
    _consumeFixedSteps(elapsedMs) {
        return consumeFixedSteps(this, elapsedMs);
    }

    // v4.58: Loading progress bar — GTA SA Mobile style
    _setLoadingProgress(pct) {
        try {
            const bar = document.getElementById('loading-progress');
            if (bar) bar.style.width = Math.min(100, Math.max(0, pct)) + '%';
        } catch (e) { /* ignore */ }
    }

    // v4.25: single render entry (composer post chain when the preset
    // enables it, raw renderer otherwise) — shared by animateStep and
    // the interpolated presentation path in animate().
    _renderFrame() {
        const _r0 = (typeof performance !== 'undefined') ? performance.now() : 0; // v4.403: render cost for the device report
        const quality = this.qualityManager?.get?.() || {};
        if (quality.postProcessing && this.realisticGraphics?.composer) {
            this.realisticGraphics.composer.render();
        } else {
            this.renderer.render(this.scene, this.camera);
        }
        this._renderMs = (this._renderMs || 0) + (((typeof performance !== 'undefined') ? performance.now() : 0) - _r0); // v4.406: accumulate
        // v4.220: snapshot totals before next frame's info.reset() — the
        // benchmark tap otherwise reads 0 between frames (headless-probed).
        try {
            this._lastFrameStats = {
                calls: this.renderer.info.render.calls,
                tris: this.renderer.info.render.triangles,
            };
        } catch (e) { /* ignore */ }
    }

    animateStep(delta, renderFrame = true) {
        const _stepStart = (typeof performance !== 'undefined') ? performance.now() : 0; // v4.403: update/render split for the device report
        // v4.411/v4.415: a boot path detaches the hero's arms/legs while
        // keeping the references. Keep repairing until the walker upgrade
        // settles (success or failure) - a one-shot could miss a later detach.
        if (this.player && !this.player._walkerSettled) {
            try { this.player.ensureLimbs?.(); } catch (e) { /* ignore */ }
        }
        const cappedDelta = Math.min(delta, 0.1) * (this._focusActive ? 0.35 : 1); // Cap delta (Focus slow-mo)

        // S61 (v2.99): spin authored landmark rotors (Ferris wheel, turbine).
        this._spinnerT = (this._spinnerT || 0) + cappedDelta;
        try { updateLandmarkSpinners(this._spinnerT); } catch (e) { /* ignore */ }
        try { 
            const pp = this.player?.position; 
            if (pp) { 
                const lodScale = cullScaleForLod(this.qualityManager?.get()?.lodDistance);
                const lodDistance = this.qualityManager?.get()?.lodDistance || 200;
                // v4.63: movement-gated recull (>=3m move / lodScale change / 30 calls)
                if (consumeCullGate(this, pp.x, pp.z, lodScale)) {
                    cullAuthoredByDistance(pp.x, pp.z, AUTHORED_CULL_RADIUS * lodScale);
                    cullPropsByDistance(pp.x, pp.z, PROP_CULL_RADIUS * lodScale);
                }
                
                // v4.56: Update chunk-streamed world (gta7 R007 parity)
                this.streamedWorld?.update(pp.x, pp.z, lodDistance);
            } 
        } catch (e) { /* ignore */ } // v4.01/v4.03 + v4.19 draw-distance scale


        // Update player and its arcade vehicle, if occupied.
        if (this.player && this.player.mesh) {
            this.player.update(cappedDelta);
        }
        if (this.arcadeVehicleController) {
            this.arcadeVehicleController.update(cappedDelta);
        }

        if (this.stuntSystem) {
            this.stuntSystem.update(cappedDelta);
        }
        if (this.mobileRebuild) {
            this.mobileRebuild.update(cappedDelta);
        }
        if (this.enhancedVehiclePhysics) {
            this.enhancedVehiclePhysics.update(cappedDelta);
        }

        // v4.71: streamed-world collision push-out. Streamed chunk meshes
        // and colliders share identical deterministic generation (same
        // per-block seeds/formulas in StreamedWorld.generateChunk and
        // StreamedWorldIntegration.generateChunkMeshes), so the grid
        // AABBs match the visible streamed buildings exactly. Authored
        // World buildings still have no collision (separate gap).
        try {
            const sw = this.streamedWorld;
            if (sw) {
                const pv = this.player?.currentVehicle;
                let ent = null, rad = 0.45;
                if (pv?.position) { ent = pv.position; rad = 1.1; }
                else if (this.player && !this.player.isInVehicle && this.player.position) { ent = this.player.position; }
                if (ent) {
                    const r = sw.resolveCollisions(ent.x, ent.z, rad);
                    if (r && (r.x !== ent.x || r.z !== ent.z)) { ent.x = r.x; ent.z = r.z; }
                }
            }
        } catch (e) { /* ignore */ }

        if (this.drivingHUD) {
            this.drivingHUD.update();
        }
        if (this.vehicleFuelSystem) {
            this.vehicleFuelSystem.update(cappedDelta);
        }
        if (this.sideJobsSystem) {
            this.sideJobsSystem.update(cappedDelta);
        }
        if (this.impoundSystem) {
            this.impoundSystem.update(cappedDelta);
        }

        // Update desktop controls
        if (this.desktopControls) {
            this.desktopControls.update(cappedDelta);
        }
        
        // Update mobile controls
        if (this.mobileGTAControls) {
            this.mobileGTAControls.update(cappedDelta);
            this.mobileGTAControls.updateHUD();
        }
        
        if (this.controllerSupport) {
            this.controllerSupport.update(cappedDelta);
        }
        
        // Update GTA systems
        if (this.interactionSystem) {
            this.interactionSystem.update();
        }
        if (this.missionSystem) {
            this.missionSystem.update(cappedDelta);
        }
        if (this.wantedSystem) {
            this.wantedSystem.update(cappedDelta);
        }
        if (this.gtaStandard) {
            this.gtaStandard.update(cappedDelta);
        }
        if (this.gtaExpansion) {
            this.gtaExpansion.update(cappedDelta);
        }
        if (this.gtaVI) {
            this.gtaVI.update(cappedDelta);
        }
        if (this.graphicsUpgrade) {
            this.graphicsUpgrade.update(cappedDelta);
        }

        // v4.188: systems whose update() was never called (audit):
        // RG contact-shadow light direction, World weather (hour-gated:
        // WeatherSystem re-rolls rain per call), food drain (S346 fix).
        if (this.realisticGraphics) {
            this.realisticGraphics.update(cappedDelta, this.camera);
        }
        if (this.world) {
            const hr = new Date().getHours();
            if (hr !== this._lastWeatherHour) { this._lastWeatherHour = hr; this.world.update(cappedDelta); }
        }
        if (this.foodSystem) {
            this.foodSystem.update(cappedDelta);
        }

        if (this.combatSystem) {
            this.combatSystem.update(cappedDelta);
        }
        
        if (this.vehicleTheft) {
            this.vehicleTheft.update(cappedDelta);
        }
        
        if (this.jobsSystem) {
            this.jobsSystem.update(cappedDelta);
        }
        
        if (this.gangSystem) {
            this.gangSystem.update(cappedDelta);
        }

        if (this.gymSystem) {
            this.gymSystem.update(cappedDelta);
        }

        if (this.carExportSystem) {
            this.carExportSystem.update(cappedDelta);
        }

        if (this.stadiumSystem) {
            this.stadiumSystem.update(cappedDelta);
        }

        if (this.liveWeatherSystem) {
            this.liveWeatherSystem.update(cappedDelta);
        }

        if (this.npcLivingWorld) {
            this.npcLivingWorld.update(cappedDelta);
        }
        
        if (this.govComms) {
            this.govComms.update(cappedDelta);
        }
        
        if (this.randomEvents) {
            this.randomEvents.update(cappedDelta);
        }
        
        if (this.goreSystem) {
            this.goreSystem.update(cappedDelta);
        }
        
        if (this.singaporeCrimes) {
            this.singaporeCrimes.update(cappedDelta);
        }
        
        if (this.gangAI) {
            this.gangAI.update(cappedDelta);
        }
        
        if (this.singaporeCulture) {
            this.singaporeCulture.update(cappedDelta);
        }
        
        if (this.drugEffects) {
            this.drugEffects.update(cappedDelta);
        }
        
        if (this.ragdoll) {
            this.ragdoll.update(cappedDelta);
        }
        
        if (this.attractions) {
            this.attractions.update(cappedDelta);
        }
        
        if (this.changiAirport) {
            this.changiAirport.update(cappedDelta);
        }
        
        if (this.rides) {
            this.rides.update(cappedDelta);
        }
        
        if (this.authorities) {
            this.authorities.update(cappedDelta);
        }
        
        if (this.singaporeTraffic) {
            this.singaporeTraffic.update(cappedDelta);
        }
        
        if (this.singaporeNightlife) {
            this.singaporeNightlife.update(cappedDelta);
        }
        
        if (this.singaporeRealism) {
            this.singaporeRealism.update(cappedDelta);
        }
        
        if (this.sexualContent) {
            this.sexualContent.update(cappedDelta);
        }
        
        if (this.phoneSystem) {
            this.phoneSystem.update(delta);
        }
        
        // Update particle effects (atmosphere, weather, gameplay particles)
        if (this.particleEffects) {
            this.particleEffects.setGameQuality?.(this.qualityManager.get()); // v4.97: was never wired (target fpsCap)
            this.particleEffects.updateFPS(this.fps);
            if (this.atmosphere?.rain !== undefined) {
                const rainIntensity = this.atmosphere.rain ? this.atmosphere.intensity : 0;
                if (rainIntensity > 0) {
                    this.particleEffects.triggerRain(rainIntensity, 5);
                } else if (!this.particleEffects.rainSystem.visible) {
                    this.particleEffects.triggerRain(0, 0); // Hide rain
                }
            }
        }
        
        // Update adaptive particle budgets based on quality
        if (this.qualityManager) {
            this.qualityManager.update(this._realDt ?? cappedDelta); // v4.95: real frame dt (was sim dt, pinned ~30fps)
        }
        
        // Update AI traffic
        if (this.aiTrafficSystem && this.player) {
            this.aiTrafficSystem.update(cappedDelta, {
                player: this.player,
                time: new Date().getHours(),
                weather: this.player.currentWeather,
                audioManager: this.audioManager,
                traffic: this.singaporeTraffic, // v4.195: signal phase for AI stop-at-red
                streamedWorld: this.streamedWorld // v4.201: traffic building push-out
            });
        }
        
        // Photo mode overrides the follow cam, so it runs last in the frame.
        if (this.photoModeSystem) {
            this.photoModeSystem.update();
        }
        
        // Update AI mission director
        if (this.aiMissionDirector && this.player) {
            this.aiMissionDirector.checkAndGenerateMissions(this.player);
        }
        
        // Update spatial audio listener position (camera/player)
        if (this.audioManager?.spatialAudio && this.player) {
            const pos = this.player.position;
            const forward = new THREE.Vector3();
            this.camera.getWorldDirection(forward);
            this.audioManager.spatialAudio.updateListener(
                [pos.x, pos.y, pos.z],
                [forward.x, forward.y, forward.z]
            );
        }

        // Update audio based on wanted level
        if (this.wantedSystem && this.audioManager) {
            const stars = this.wantedSystem.getStars();
            if (stars >= 1) {
                const playerPos = this.player?.position;
                if (playerPos) {
                    this.audioManager.playPoliceSiren([playerPos.x, playerPos.y, playerPos.z]);
                }
            }
        }
        
        this.updateMinimap();
        
        // v4.130: dead #fps-indicator path removed (element never existed in
        // markup; lookup ran on every fps change). FPS readout lives in the
        // sg-debug-gated #debug-info overlay updated in animate().
        
        // Render the scene (with post-processing if quality preset enables it).
        // v4.18: intermediate fixed steps skip rendering (renderFrame=false).
        if (renderFrame) {
            this._updateMs += ((typeof performance !== 'undefined') ? performance.now() : 0) - _stepStart; // v4.406: accumulate across steps
            this._renderFrame();
        } else {
            this._updateMs += ((typeof performance !== 'undefined') ? performance.now() : 0) - _stepStart; // v4.406: accumulate across steps
        }
    }

    // ?perfbreakdown=1: wrap update() of the named systems once so
    // getPerfStats().breakdown reports per-subsystem cost. Names that are not
    // live systems are skipped, so the list can outlive renames.
    setPerfBreakdown(on) {
        this.debugBreakdown = !!on;
        if (!this.debugBreakdown || this._instrumented) return;
        this._instrumented = true;
        this._phaseSamples = this._phaseSamples || {};
        const names = ['player', 'vehicleFuelSystem', 'sideJobsSystem', 'impoundSystem', 'missionSystem', 'wantedSystem', 'foodSystem', 'combatSystem', 'jobsSystem', 'gangSystem', 'goreSystem', 'aiTrafficSystem', 'phoneSystem', 'chunkManager', 'npcLivingWorld', 'streamedWorldIntegration', 'vehicleManager', 'graphicsUpgrade', 'realisticGraphics', 'particleEffects', 'weatherSystem', 'policeSystem', 'trafficSystem', 'atmosphere'];
        for (const name of names) {
            const sys = this[name];
            if (!sys || typeof sys.update !== 'function') continue;
            const original = sys.update.bind(sys);
            const samples = this._phaseSamples;
            sys.update = function (...args) {
                const t0 = (typeof performance !== 'undefined') ? performance.now() : 0;
                try { return original(...args); }
                finally {
                    if (t0) {
                        const arr = samples[name] || (samples[name] = []);
                        arr.push(performance.now() - t0);
                        if (arr.length > 300) arr.shift();
                    }
                }
            };
        }
    }

    // Benchmark stats for the phone Graphics app (avg/p50/p95/p99 + 1% low over last ~300 frames, v4.192)
    getPerfStats() {
        const samples = [...(this._frameSamples || [])].sort((a, b) => a - b);
        const avg = samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : 0;
        const at = (q) => samples.length ? samples[Math.min(samples.length - 1, Math.floor(samples.length * q))] : 0;
        const p50 = at(0.5), p95 = at(0.95), p99 = at(0.99);
        const cost = frameCostStats(this._updateSamples, this._renderSamples); // v4.410: 300-frame averages
        const worstMs = samples.length ? samples[samples.length - 1] : 0;
        const hitchCount = samples.filter(s => s > 50).length;
        const worstN = Math.max(1, Math.floor(samples.length * 0.01));
        const low1Avg = samples.length ? samples.slice(-worstN).reduce((a, b) => a + b, 0) / worstN : 0;
        let calls = '?', tris = '?', pixelRatio = '?', renderW = '?', renderH = '?', shadowCasters = '?';
        let geometries = '?', textures = '?';
        try {
            calls = this.renderer.info.render.calls; tris = this.renderer.info.render.triangles;
            if (!calls && this._lastFrameStats) { calls = this._lastFrameStats.calls; tris = this._lastFrameStats.tris; } // v4.220 between-frame reads
            geometries = this.renderer.info.memory?.geometries ?? '?'; textures = this.renderer.info.memory?.textures ?? '?';
        } catch (e) { /* ignore */ }
        try {
            pixelRatio = Math.round(this.renderer.getPixelRatio() * 100) / 100;
            renderW = this.renderer.domElement?.width ?? '?';
            renderH = this.renderer.domElement?.height ?? '?';
        } catch (e) { /* ignore */ }
        try { // v4.11: live shadow-caster census (tap-only cost, not per-frame)
            let n = 0;
            this.scene?.traverse(o => { if (o.isMesh && o.castShadow) n++; });
            shadowCasters = n;
        } catch (e) { /* ignore */ }
        return {
            build: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '?', // v4.414: report self-identifies
            fps: avg > 0 ? Math.round(1000 / avg) : 0,
            avgMs: Math.round(avg * 10) / 10,
            p50Ms: Math.round(p50 * 10) / 10,
            p95Ms: Math.round(p95 * 10) / 10,
            p99Ms: Math.round(p99 * 10) / 10,
            low1Fps: low1Avg > 0 ? Math.round(1000 / low1Avg) : 0,
            worstMs: Math.round(worstMs * 10) / 10,
            hitchCount,
            calls, tris, geometries, textures, pixelRatio, renderW, renderH, shadowCasters,
            quality: this.qualityManager?.quality || 'unknown',
            fpsCap: this.qualityManager?.get?.()?.fpsCap ?? '?',
            drawDistance: this.qualityManager?.get?.()?.lodDistance ?? '?',
            streamedLoaded: this.streamedWorld?.loadedChunkCount?.() ?? '?',
            streamedPending: this.streamedWorld?.streamedWorld?.chunkManager?.pendingCount?.() ?? '?', // v4.62: load-budget queue depth
            authoredColliders: this._authoredColliderCount ?? '?', // v4.72: static authored-building AABBs in grid
            autoResScale: this.graphicsUpgrade?._autoResScale ?? 1,
            updateMs: cost.updateMs, // v4.410: JS update split, averaged (was last-frame snapshot)
            renderMs: cost.renderMs, // v4.410: GPU/present split, averaged
            ...(this.debugBreakdown ? { breakdown: phaseAverages(this._phaseSamples) } : {}), // ?perfbreakdown=1: per-subsystem update cost
            glRenderer: (() => { // v4.405: which GL backend the WebView actually uses
                try {
                    const gl = this.renderer.getContext();
                    const ext = gl.getExtension('WEBGL_debug_renderer_info');
                    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)).slice(0, 90) : String(gl.getParameter(gl.RENDERER)).slice(0, 90);
                } catch (e) { return '?'; }
            })(),
            simAlpha: Math.round(Math.max(0, Math.min(1, (this._simAcc || 0) / (1000 / 60))) * 100) / 100, // v4.202 GTA7 60Hz step = GameLoop.simAlpha(this)
            samples: samples.length,
        };
    }

    // v4.41: really wire the settings/agent quality calls (they were
    // guarded no-ops — setGraphicsQuality/setRenderScale existed nowhere).
    setGraphicsQuality(level) {
        const map = { low: 'low', medium: 'mid', mid: 'mid', high: 'high', ultra: 'ultra' };
        const mapped = map[level];
        if (mapped && this.qualityManager?.setQuality) { this.qualityManager.setQuality(mapped); return true; }
        return false;
    }

    setRenderScale(scale) {
        const s = Math.max(0.5, Math.min(1.5, Number(scale) || 1));
        try { localStorage.setItem('sg-res-scale', String(s)); } catch (e) { /* ignore */ }
        try { this.graphicsUpgrade?._applyResScale?.(); } catch (e) { /* ignore */ }
        return s;
    }

    destroy() {
        this.destroyed = true;
        if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);
        // v4.102: stop long-lived intervals (AI loops + save autosave kept
        // firing on the destroyed game otherwise)
        if (this._aiLoopIds) { for (const id of this._aiLoopIds) clearInterval(id); this._aiLoopIds = []; }
        try { this.saveSystem?.save?.(); } catch (e) { /* ignore */ } // v4.160: final flush on orderly destroy (was lost)
        try { this.saveSystem?.stopAutoSave?.(); } catch (e) { /* ignore */ }

        // Remove event listeners
        if (this.boundContextMenu) window.removeEventListener('contextmenu', this.boundContextMenu); // v4.148
        if (this.boundResize) {
            window.removeEventListener('resize', this.boundResize);
            try { window.visualViewport?.removeEventListener('resize', this.boundResize); } catch (e) { /* ignore */ } // v4.141
        }
        if (this.boundKeyDown) {
            window.removeEventListener('keydown', this.boundKeyDown);
        }
        
        // Destroy all systems that have destroy method
        const systems = [
            'player', 'world', 'atmosphere', 'qualityManager', 'realisticGraphics',
            'desktopControls', 'aiGameMaster', 'aiChatUI', 'aiTrafficSystem', 'aiMissionDirector',
            'mobileGTAControls', 'controllerSupport', 'spotify', 'phoneNotifications',
            'foodSystem', 'mrtSystem', 'disguiseSystem', 'combatStylesSystem',
            'randomEvents', 'charCustom', 'goreSystem', 'phoneSystem', 'propertySystem',
            'npcLivingWorld', 'trafficSystem', 'policeSystem', 'jobsSystem', 'gangSystem',
            'dialogueSystem', 'relationshipSystem', 'factionSystem', 'economySystem',
            'weatherSystem', 'timeSystem', 'hackingSystem', 'vehicleSystem',
            'wantedSystem', 'combatSystem', 'vehicleTheft', 'govComms', 'spotify', 'mobileRebuild',
            'aiTrafficSystem', 'aiMissionDirector', 'aiGameMaster', 'aiChatUI',
            'sexualContent', 'singaporeRealism', 'singaporeCrimes', 'gangAI', 'hawkerFood',
            'singaporeCulture', 'drugEffects', 'ragdoll', 'singaporeTraffic', 'singaporeNightlife',
            'attractions', 'changiAirport', 'rides', 'authorities', 'missionSystem', 'interactionSystem', 'drivingSettings',
            'actionInput', 'arcadeVehicleController', 'drivingHUD'
        ];
        
        for (const sysName of systems) {
            if (this[sysName] && typeof this[sysName].destroy === 'function') {
                try { this[sysName].destroy(); } catch(e) { console.warn('Destroy error:', sysName, e); }
            }
        }
        
        // Clean up renderer
        if (this.renderer) {
            this.renderer.dispose();
            if (this.renderer.domElement.parentNode) {
                this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
            }
        }
        
        // Remove global references (v4.185: window.game/qualityManager gone)
        delete window.__game;
    }
}

// v4.104: DOM-guarded (module must import headless; was the import crash)
if (typeof document !== 'undefined') {
    const style = document.createElement('style');
    style.textContent = `
@keyframes slideDown {
    from { opacity: 0; transform: translateX(-50%) translateY(-20px); }
    to { opacity: 1; transform: translateX(-50%) translateY(0); }
}
@keyframes slideUp {
    from { opacity: 1; transform: translateX(-50%) translateY(0); }
    to { opacity: 0; transform: translateX(-50%) translateY(-20px); }
}
`;
    document.head.appendChild(style);
}
