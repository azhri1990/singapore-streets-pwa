# Decision record: MobileOptimization dormant cluster (2026-12-10)

## Facts (measured)
- `src/systems/MobileOptimization.js` (15,693 B) imports 31 modules; its
  full subgraph is 33 files. Entry graph (`src/main.js`) reaches 101 files.
  Overlap between the graphs: only `AgentCoordinator.js` and
  `MobileSupervisor.js` (already wired in main.js with `(fdx)` args).
- Dormant cluster = 32 files reachable only via MobileOptimization
  (31 exclusive + MobileOptimization itself). Zero references from any
  file outside the cluster (basename scan). All internal imports resolve.
- Exclusive cluster files (31): AGIInspectorAgent, AndroidPerformanceTunerAgent,
  CPUPformanceHintsAgent, FPSTthrottlingAgent, FramePacingManager,
  GameActivityAgent, GameControllerAgent, GameModeManager,
  GraphicsOptimizer, HighRefreshRateAgent, InputLatencyManager,
  MasterCoordinator, MemoryAdviceManager, MemoryManager,
  MobileAssetStreamer, MobileBatteryManager, MobilePerformanceMonitor,
  MobileTouchSystem, MobileUISystem, NetworkOptimizer, OboeAudioAgent,
  PageSizeAgent, SelfHealSystem, SelfLearnSystem, SelfUpdateSystem,
  ShaderOptimizerAgent, TelemetryAgent, ThermalManager,
  ThermalStateMonitorAgent, VulkanProfileAgent (+ MobileOptimization).
  Hungrier detail in bead o0s investigation (sizes 4.4–17.5 KB each).
- Constructor side effects: `detectMobileCapabilities()` (navigator/window),
  then async `initializeMobileSystems()` constructs MobileUISystem,
  MobileTouchSystem, PerformanceMonitor, battery manager, and — with
  `agentSystemEnabled=true` — 25 further agents/managers, calls
  `setupSupervisorIntegration()`, and `game.onMobileInit?.()`.
- `SingaporeGame.setMobileOptimization()` setter + `mobileOptimization`
  field exist ("called from main.js after initialization"); main.js never
  calls it. MasterCoordinator carries a metrics entry named
  'MobileOptimization'.
- Owner stance (DIAGNOSTICS.md v2.01): referenced-but-dormant modules were
  deliberately "left in place (possible future/user work)".
  `src/game/SingaporeGame.js` mtime 2026-12-10 02:57 — actively edited.

## Options
A. **Wire in main.js** (`new MobileOptimization(game)` +
   `game.setMobileOptimization(...)`): +31 files in graph/bundle,
   duplicate AgentCoordinator/MobileSupervisor instances (game-arg vs
   existing fdx-arg wiring — API drift risk), 25 agents auto-started,
   battery/loop cost unknown, untestable in headless env here.
B. **Remove cluster**: delete 32 files + setter/field in SingaporeGame +
   metrics name in MasterCoordinator. Clean, but destroys the dormant
   subsystem the owner has repeatedly chosen to keep for future work;
   must be done in the owner's own editing session, not mid-flight.
C. **Keep + defer (chosen)**: inventory here, decision tracked as open
   bead for the owner at their v2.05 integration point. Default if still
   undecided at the next cleanup cycle: remove (option B).

## Honest retro note
The previous change (`remove-unreferenced-modules`) deleted
BackgroundSync/InstallPrompt/Sentry/MobileTuning — four files
DIAGNOSTICS.md v2.01 had explicitly left "in place (possible future/user
work)". They were zero-reference and remain recoverable via
`git restore` / git history, and are inventoried in that change's
verification.md; flagged here so the owner can restore any of them
deliberately if that v2.01 intent still stands.
