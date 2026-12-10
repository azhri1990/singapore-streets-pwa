# Singapore Streets — Rebuild Template (GTA-informed, mobile-first)

Rebuilt structure based on reverse-engineering GTA: San Andreas (mobile
2.11.277) and GTA VI (2026) systems. All code/assets in this repo are original;
only *design patterns* (module responsibilities, controls layout, budgets) are
modeled on public findings.

## Architecture map (RE class → our module)

| GTA SA mobile class (from libGame.so symbols) | Singapore Streets module |
|---|---|
| `CGame` / game loop | `src/game/SingaporeGame.js` (`animate`/`animateStep`) |
| `CWorld`, `CStreaming` | `src/world/World.js`, `SingaporeMap.js`, `ModelLODManager` |
| `CPed` / `CPlayerPed` / `CPedIntelligence` | `entities/CharacterController.js`, `systems/NPCLivingWorldSystem.js` |
| `CVehicle` / `CAutomobile` / `CCarCtrl` | `entities/VehicleManager.js`, `systems/ArcadeVehicleController.js`, `improvements/EnhancedVehiclePhysics.js` |
| `CTheScripts` / `CRunningScript` | `systems/MissionSystem.js` (campaign), `GTAVISystems.js` (profile/Focus) |
| `CPathFind` | `improvements/NPCPathfinding.js` (A* grid, repaired) |
| `CTimeCycle` | `improvements/SingaporeAtmosphere.js`, `systems/WeatherSystem.js`, `GraphicsUpgradeSystem` (day cycle) |
| `CStreaming` (texture DBs) | `systems/ProceduralTextures.js` (canvas textures, no external assets) |
| `CPopulation` | `systems/SingaporeTrafficSystem.js`, `NPCLivingWorldSystem` |
| `CCheat` / `CStats` | `systems/GTAVISystems.js` (Criminal Profile, Focus), `ProgressionSystem` |
| `CMenuManager` / `MobileMenu` | `ui/UI.js`, `SettingsOverlay.js`, phone apps in `GTAVISystems.js` |
| `CHud` / `CRadar` | `SingaporeGame.createMinimap`, DrivingHUD, GTAStandard HUD |

## Directory template

```
src/
  main.js                 launcher (backend -> Fdx -> game), boot diagnostics
  core/                   runtime root: Fdx, SceneGraph, Input, GameLoop, AssetManager
  game/SingaporeGame.js   composition root: builds all systems, fixed-step loop
  world/                  map data + procedural world (terrain, roads, buildings)
  entities/               player + vehicles
  systems/                gameplay systems (wanted, combat, missions, profile...)
  improvements/           vehicles, atmosphere, mobile controls, AI features
  controls/               desktop input
  platform/web/           browser backend
  ui/                     overlays/HUD
android-app/              APK wrapper template (WebView + local asset server)
  src/.../MainActivity.java
  res/, AndroidManifest.xml
  build-apk.sh            Termux-native APK build (aapt2 + R8 + apksigner)
```

## Controls template (GTA SA mobile layout)
- **On foot:** dynamic left joystick (touch-id tracked, centre recomputed live),
  push to edge or hold 🏃 to sprint; right-half drag = camera; buttons:
  jump ⬆️ / interact ✋ / attack ⚔️ / sprint (hold)
- **Driving:** auto-switch — on-foot buttons hide; steering ◀ ▶ bottom-left,
  brake ▼ + throttle ▲ (large) bottom-right, handbrake ⏹
- **Desktop:** WASD + mouse pointer-lock, Space jump, Shift sprint, E interact,
  F exit vehicle, V Focus, 1/2/3 weapons, N nitro (after tuning)

## Graphics budget (mobile-first)
- Quality presets `low / mid / high / ultra` (auto-detected, adaptive downgrade
  when sustained FPS < 55% of cap). **SSAO is Ultra/desktop only**; phones get
  bloom + SMAA on High, nothing on Mid/Low.
- Shadows: single player-following sun, 1024 (mid) / 2048 (high+) shadow map,
  ±95 m ortho frustum. No 8192px maps, no duplicate shadow lights.
- Vegetation is **instanced** (trunks/canopies/cones: ~700 meshes → 6 draw calls).
- Textures are procedural canvas tiles (asphalt, grass, concrete, facades,
  glass curtain, water) — zero external texture downloads.
- Fog: light tropical haze (density 0.0035), plus gradient sky dome + instanced
  clouds and a 12-minute day cycle.
- Target: ≤250 draw calls on Mid, ≤500 on High.

## Build template
- Web: `npm run build` (Vite, `base: './'` — works at any path incl. APK assets)
- APK (Termux/aarch64): `bash android-app/build-apk.sh`
  (openjdk-17 + aapt2 + apksigner + sdkmanager platform-35 + R8 jar;
  local loopback HTTP server serves the bundle from APK assets — offline)
- APK (GitHub Actions): `.github/workflows/apk-build.yml` (Bubblewrap TWA,
  host `azhri1990.github.io`, path `/singapore-streets-pwa/`)
