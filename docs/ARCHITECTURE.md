# Singapore Streets — architecture & wiring

How the build is wired, in the order it runs. Every claim here maps to a
file you can open; line-level detail lives in `COMPARISON.md` (versioned
parity notes) and `DIAGNOSTICS.md` (device reports).

## Boot path

1. `index.html` — loading template (menu-bg video/photo backdrop, logo,
   age gate, bottom bar + tip, rating box). Two inline boot scripts:
   console silencing (unless `sg-debug=1`) and the on-screen boot-error
   overlay that mirrors errors in the Android WebView.
2. `src/main.js` — age-gate dismissal is triple-bound (direct,
   DOMContentLoaded retry, delegated pointerdown) and auto-dismisses on
   init success, so a missed tap can never soft-lock (v2.39/v2.40 fixes).
   Builds the Fdx service registry, then `SingaporeGame`.
3. `src/game/SingaporeGame.js` — owns the renderer, scene, camera,
   minimap (drawn on the displayed canvas), and `animate()`.

## Frame pipeline (per rendered frame)

1. **FPS cap gate** — `animate()` skips presentation until the preset
   `fpsCap` interval elapses (30 on mobile presets, SA-DE parity).
2. **Fixed-step sim** — `GameLoop.consumeFixedSteps()` (pure, in
   `src/core/GameLoop.js`) accumulates real elapsed time and consumes
   whole 1/30 s steps (max 4, backlog dropped). Game speed is therefore
   locked to real time independent of render rate — the SA-mobile rule.
3. **`animateStep(dt)`** — spinners/culls, player, vehicles (motion
   substepped at 120 Hz inside `ArcadeVehicleController`), traffic,
   pedestrians, missions, audio. Intermediate steps pass
   `renderFrame=false`.
4. **Render interpolation** — before the render, the player vehicle /
   on-foot mesh / visible traffic / pedestrians are posed at
   `lerp(prev, curr, simAlpha)` (shortest-arc for yaw), rendered via
   `_renderFrame()` (composer post chain only on ultra; direct render
   otherwise), then restored to exact sim transforms.
5. **Benchmark** — `getPerfStats()` reports FPS/avg/p95, calls, tris,
   render size/PR, live shadow-caster census, quality, fpsCap,
   drawDistance, auto-res scale, simAlpha (phone Graphics → Benchmark).

## Rendering & quality tiers

- `QualityManager` — presets low/mid/high (mobile, 30 FPS lock) and
  ultra (desktop-class, 60 FPS, post chain). Persisted choice in
  `singapore-streets-quality`; `?q=` URL override wins; adaptive
  downgrade when sustained FPS < 55% of cap (once per 5 s). Draw
  distance and day length persist separately (`sg-draw-distance`,
  `sg-day-length`), both clamped on load.
- `GraphicsUpgradeSystem` — ACES tonemapping + dynamic exposure,
  single-sun lighting normalization (one directional + hemi + ambient
  + PMREM IBL; extras caused shader-validation failures), 90 m shadow
  span, preset-scaled texture anisotropy, dynamic-resolution governor
  (target-relative steps, 0.55 floor), fog pull-in on low/mid presets.
- `RealisticGraphics` — composer post chain (bloom/SMAA/SSR on ultra),
  HDRI sky IBL, procedural PBR texture sets (sRGB diffuse, linear
  data maps, Sobel normals, ≤16× anisotropy).

## Simulation systems (each reachable from the entry graph — enforced)

Integration test (`test-integration.js`) proves the claimed systems
exist and are reachable from `src/main.js`, every relative import
resolves, deps are installed+referenced, dist assets validate, no
duplicate methods, and TWA assetlinks match the APK signer.

Key groups: vehicles & GLB swap (`GltfHeroVehicles`, CC0 tevy/Grab3D
assets, meshopt+KTX2, mesh-joined builds), traffic & wanted
(`AITrafficSystem`, `EnhancedWantedSystem` + legacy-compat shim),
missions/story (`MissionSystem`, `GTAExpansionSystem` interiors),
audio (`AudioManager` — context resumed on first gesture; TTS voice
guarded off in WebView, dialogue is subtitled), saves
(`SaveSystem`, export/import codes).

## Settings & persistence safety

All persisted blobs are untrusted input: `tuning.sanitizeGraphics` /
`sanitizeSound` clamp every field per-field (fpsCap 30–60, volumes
0–1, quality enum), QualityManager validates its tier string and
clamps draw distance/day length on load. Keys in use:
`singaporeStreetsProgress`, `singapore-streets-quality`,
`sg-res-scale`, `sg-draw-distance`, `sg-day-length`,
`sg-classic-lighting`, `sg-graphics`, `sg-sound`, `sg-controls`,
`sg-touch`, `sg-touch-layout`, `sg-updates`, `singapore-streets-character`.

## Build & test pipeline

- Web: `npm run build` (Vite/Rolldown, base `./` — works on GitHub
  Pages subpath and inside the APK WebView).
- Tests: `npm test` (integration), `npm run test:unit` (node:test
  deterministic units: fixed-step, governor, caps, culls, wanted
  compat, sanitizers, day length, follow-cam), plus the versioned
  smoke sweep in the dev tmp dir (v241→current, rebuilt `*.bundle.mjs`
  via esbuild when executed code changes shape).
- Android: `android-app/build-apk.sh` — Vite build → stage dist →
  aapt2 compile/link (versionCode/Name in-script) → javac wrapper →
  R8 dex → zipalign → apksigner with the persistent local keystore
  (outside the build dir so updates keep one signer). Output:
  `singapore-streets.apk`, copied byte-identical to
  `~/storage/shared/Download/SingaporeStreets.apk`.

## Reference builds this architecture was reconciled against

GTA SA Mobile (Original War Drum + Definitive/Video Games Deluxe):
30 FPS lock, 30 Hz sim, draw-distance slider, shadow pull-in,
classic-lighting default, resolution slider. Open-source gta7
slice: pure fixed-step core + render alpha, sanitized options,
chunk hysteresis, follow-cam math, deterministic unit tests.
Details and versioned deltas: `COMPARISON.md`.
