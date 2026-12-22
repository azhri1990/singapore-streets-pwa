# Upgrade Roadmap (2026-12-19)

## Delivered log (this session)

- **P0**: contact-shadow shader fixed (never compiled - undeclared uniforms, view-space depth sign, world-space light dir) in 4.376; QA battery adopted as a gate.
- **P2 animation**: upper-body aim layer (arms track camera pitch) in 4.376; idle breathing + landing squash in 4.377.
- **P3 storyline**: chapters 6-10 added in 4.376 (10-chapter arc).
- **P4 trailer/snippets**: `tools/snippet.sh` (stills -> MP4 + GIF, `XFADE=1` trailer mode) and `store-shot --panel=turfclub|burglary|dates` in 4.378.
- **P5 content**: side jobs extended to seven vehicles (bus, garbage, tow) in 4.378.
- **P2 animation (cont.)**: turn lean in 4.379 - the test caught a float-clamp overflow and negative zero on the way.
- **P6 hardening**: save round-trip test proving impound/girlfriends survive an update (4.380); 120 s headless soak CLEAN - 69 MB JS heap (limit 2,995), 660 draw calls / 205,710 tris, 404 geometries, 265 textures, no console errors.
- **Web checks (all cross-checked against the build)**: three.js mobile guidance (DPR cap, instancing, LOD, compressed textures, Stats-first profiling) - already implemented; three r187 removals (PCFSoftShadowMap, CubeUVReflectionMapping, r177-deprecated code) - already clean, now guarded by a unit test (4.381); touch-UX guidance (safe areas, 48 px targets, thumb zones) - already followed by the mobile controls.
- **Device-bench harness (4.383)**: `tools/device-bench.mjs` serves `dist/` from Termux over `127.0.0.1` and the phone's own browser opens it (Android apps share loopback, so no adb/root is needed). With `?autobench=1` the injected watcher dismisses the age gate, drives for 25 s with synthetic key events, then POSTs `getPerfStats()` back to Termux, where it is saved to `tools/device-bench-result.json` - real hardware FPS/draw-call numbers from the phone's GPU without a manual screenshot round-trip. The in-game Benchmark button also POSTs its JSON to the listener (4.383), so the installed APK can report numbers too. The harness refuses throttled frames (hidden tab / screen off): it waits for a visible page with p50 < 100 ms before measuring.
- **Vehicle part merge (4.385)**: same-material part pairs of every vehicle are merged into single meshes (`_mergedPairGeo`, cached): bumpers 2->1, headlights 2->1, taillights 2->1, reverse lights 2->1 draw calls each. With 317 traffic vehicles that is ~1,268 fewer meshes, each previously drawn in the main and shadow passes. Wheels and indicators stay separate (individually animated). Unit test pins the merged structure and geometry caching.
- **Detail LOD (4.386)**: traffic wheels are tagged `userData.detail` and hidden beyond 90 m by the same state-cached distance check that culls light meshes at 120 m - at that distance they are a few pixels but still cost a draw call per vehicle.
- **Consequence continuity (4.387)**: P3 roadmap item 2 - `missionPayoutMultiplier` (pure, clamped 0.7x-1.4x) scales mission money and reputation by the karma and citizen standing that ConsequenceSystem already records, and the score card shows the multiplier when it is not neutral.
- **Traffic radius cap (4.390)**: `trafficVisibleRadius` (pure, tested) caps the traffic visibility radius at 160 m. Each visible vehicle draws ~15 meshes and the count scales with radius squared - the high tier's 250 m kept nearly the whole 317-car fleet on screen; low/mid (62.5 m / 125 m) are unchanged.
- **Combo timing windows (4.391)**: `comboTimingTier` (pure, tested) scores the gap between melee hits - mashing (<140 ms) gains half flow, 140-650 ms is perfect (1.5x), 650-1,200 good (1.1x), late 0.8x, past the 2 s window resets. `updateCombo` scales its flow bonus by the tier.
- **Cutscene camera (4.392)**: `cutsceneCameraPose` (pure, tested) drives a slow eased orbit with a gentle push-in and breathing height while a dialogue scene locks input; the camera lerps onto it frame-rate independently and returns to the normal follow cam afterwards.
- **NPC idle variety (4.393)**: `pedIdleArmFor` (pure, tested) gives idle peds distinct arm poses - phone held at the ear, and a new smoke pose that slowly raises the hand to the mouth and back; `idleKind` is assigned per pedestrian and read by the instanced arm matrices (no extra draw calls).
- **Trailer (4.388 docs)**: `SingaporeStreets-trailer.mp4` + `.gif` (14.5 s, 800x450, crossfaded) cut by `tools/snippet.sh` from four captured stills (day driving, night driving, Turf Club, Activities) and delivered to Download. Captures come from `tools/console-probe.mjs --screenshot` (store-shot times out under load); real device footage would replace them when captured on the phone.
- **Story chapter scenes (4.394)**: starting a story chapter plays a two-line cast scene (`CHAPTER_SCENES` 1-10, SPEAKERS cast) through the existing cutscene machinery; the mission clock restarts when the scene ends so dialogue time never counts against the player's time.
- **Cinematic trailer (4.394 docs)**: `SingaporeStreets-trailer-cinematic.mp4` (14.5 s, 800x450 h264, 1.4 MB) - same four stills but with per-shot Ken Burns push-ins (zoompan on a 1600x900 crop) and 0.5 s crossfades, rendered by ffmpeg and delivered to Download. A first attempt fed each still as a 4 s looped video so zoompan's d=120 multiplied it into a 410 s file; the correct form feeds each still once and lets zoompan generate its 120 frames.
- **Lowrider bounce competition (4.396)**: the hydraulic bounce becomes a beat-timed contest - 12 bounces scored by proximity to a 0.5 s beat (`bounceScoreFor`, pure), streak multiplier 1x-3x (`bounceStreakMultiplier`, pure), final score pays a cash prize. 234/234 unit tests.
- **Turf Club place bets (4.397)**: `placePayout` (pure, tested) pays top-2 finishes at `1 + (odds-1)*0.4` - shorter than the win price because the place pool is shared - and the panel renders a place button under each runner.
- **Chapter progression (4.398)**: `storyChapterUnlocked` (pure, tested) gates story chapter N on chapter N-1 being completed (id-prefix match against bestScores); `start()` refuses locked chapters with a notification while every non-story mission stays open.
- **Save schema (4.399)**: saves carry `schema: 2` and load runs `migrateSave` (pure, tested) first - v1 payloads move flat impound/girlfriends under `systems`, a payload from a newer build passes through untouched so an older APK can never destroy a newer save, and garbage input never throws.
- **In-game verification (4.399 probe)**: a live console probe confirmed the wiring of the recent slices - `missionSystem.start("story-02-hawker-list")` refused while chapter 1 was uncleared, the lowrider contest scored 12 bounces and paid SGD 438, and the Turf Club panel rendered place tickets; console CLEAN.
- **5-minute leak soak (4.403 docs)**: heap sampled every 50 s stayed flat at 169 MB (t=50..300 s) while geometries 397->1166 and textures 278->454 grew with chunk streaming - streaming growth, not a leak - and draw calls peaked at 1,340 then settled at 1,224, inside the 1,000-1,500 budget. Console CLEAN.

- **REAL PHONE NUMBERS (2026-12-20, first hardware data)**: the installed 4.402 APK auto-reported through the loopback listener while playing in WebView: sample 1 (20 s) fps 12 / p50 56.7 ms / 42 calls / quality low; sample 2 (60 s) fps 15 / p50 52.6 ms / p95 161 ms / 174 hitches / 90 calls / quality mid / render 1432x651 @ DPR 1.5 / autoResScale pinned at the 0.55 floor / 1,388 shadow casters / 30 chunks. Read: draw calls are NOT the phone bottleneck (90 calls vs the 1,000-1,500 budget) - the frame cost is elsewhere (shadow pass over 1,388 casters, fixed-step simulation, GC hitches). Next tuning: low-end detection should shed shadows harder before the res floor, and the hitch spikes (worst 500 ms) point at streaming/GC.
- **Phone numbers caveat (important)**: every phone report so far was collected while this device sat at load average 15-20 (another project's Gradle build). The 12-15 fps figures are therefore a worst-case floor, not a fair benchmark; the GL renderer was confirmed as a real GPU (Adreno 810), and update 2.6 ms + render 16.4 ms leaves most of the 50-66 ms frame outside our JS (GPU present/vsync wait under contention). Re-measure when idle before tuning further.
- **Split accumulation fix (4.406)**: updateMs kept only the last fixed step; at 15 fps (2-4 steps/frame) the JS cost was under-reported. Both counters now reset per frame and accumulate every step - loaded-llvmpipe probe: update 163 ms vs render 64 ms.
- **Character recolor path (4.407)**: `CharacterController.createMesh` tags head/neck/arms/hands `userData.part='skin'` and baseHair `'hair'`, so `CharacterCustomization.applyCharacterToMesh` finally reaches the procedural hero (before this, nothing set those tags and both recolor branches were dead). `GTAExpansionSystem._applyOutfit` also fixed its arm/leg mapping - parts[4][5] are the top, [6][7] the legs - so clothing recolors the right limbs. Pinned by a unit test that builds the real hero mesh and asserts the tags, colors and height scale.
- **Hero face (4.408)**: the head was a blank sphere - the main "bean" tell at close range. Eyes, brows and mouth are head children sharing one dark material, so they inherit head motion; they carry no `userData.part`, so the skin recolor leaves them dark. Five small meshes on the player model only.
- **Clothing slots on the mesh (4.409)**: body/legs/shoes are tagged top/bottom/shoes and `ClothingColors` maps item names to tints; `applyCharacterToMesh` now covers clothing as well as skin/hair, and setClothes/setHeight/setSkinTone/setHairColor refresh the live player mesh so the customization UI is visible immediately (previously it changed only the data model).
- **Averaged cost split (4.410)**: the device report's updateMs/renderMs were the last frame only - one 500 ms hitch reported updateMs 142.6 next to a 43.8 ms average frame. `frameCostStats` (pure, tested) averages the split over the same 300-frame window, so a hitch cannot pose as steady-state cost.
- **Hero walker + limb repair (4.411)**: `tryUpgradePlayer` attaches the S5 tevy skinned walker to the hero (procedural mesh stays as the fallback and keeps the customization data), `walkerTimeScale` drives the walk clip from ground speed, and `ensureLimbs` re-attaches arms/legs observed detached at runtime (one-time boot detach, 8 children restored and held over a 30 s soak).
- **Gang limbs merged (4.412)**: two arm capsules merged into the gang body geometry with the same material - human silhouette with no extra draw call on a render-bound phone.
- **HUD/menu refresh (4.413)**: UI planner pass over SettingsOverlay and the shared panel chrome - night-rail accent, pill-segmented tabs, unified color tokens, 44-48 px touch targets, static gradients only (no blur); ids, data attributes, text and wiring unchanged.
- **Build-identifying reports (4.414)**: Vite bakes `package.json`'s version in as `__APP_VERSION__` and `getPerfStats()` includes it as `build`, so a phone report names the exact release it came from.
- **Oracle review fixes (4.415)**: skinned walker clones rebind their skeleton via `SkeletonUtils` (plain clone shared the source skeleton, so the mixer never deformed rendered bones); limb repair hides limbs by reference and runs until the walker upgrade settles; the walk clip pauses below 0.3 m/s; rejected person loads are evicted from the cache; merged gang limb sources are disposed; non-finite cost samples cannot poison the averaged split; wiring pinned by tests.
- **Reduced-motion coverage (4.416)**: `.sg-phone-panel button` added to the `prefers-reduced-motion` reset alongside `.ss-panel` and `#settings-overlay`.
- **Customization gating (4.417)**: the walker GLB has a single material, so skin/hair/clothing choices cannot show on it. While the walker is active those controls render disabled with an explanatory note (height still applies); the panel re-renders when the walker attaches.
- **4.418 mining batch**: courier runs on the motorcycleCourier, trucking/valet jobs, SA-style gym body stats (muscle/fat/stamina with real run-speed/max-health effects, Activities training, save persistence) and the Jurong export yard (10-car list, per-car payouts, completion bonus). Shipped as 4.418/718 with CI green; last used versionCode is 718.
- **Stadium events**: 8-Track, Kickstart and Dirt Track checkpoint races at Kallang Stadium driven by `StadiumSystem` (sim-time clocks, per-event bests, payouts, saves); the SA combat events (Blood Bowl) stay open.
- **Live Singapore data (4.420+)**: opt-in live weather (2-hour forecast), PSI haze tinting and taxi-availability traffic density from data.gov.sg, all toggled from the Activities app; in-app perf-breakdown toggle; master audio limiter; landing impact for stunt physics.
- **Releases 4.420-4.423**: 4.420/720 (live weather, bike school, 30-car export, story 11-12, perf toggle), 4.421/721 (stunt jumps, PSI haze, live-weather toggle), 4.422/722 (landing impact, limiter, live traffic), 4.423/723 (post-finale arc, race courses, rubber-banded rival). Last used versionCode: 723.
- **Update channel live (v4.402 release)**: the signed APK is published as a GitHub release asset (`v4.402`, `SingaporeStreets.apk`, 46,585,199 B, HTTP 200 on the download URL), so Obtainium or any release-following updater can track it with no app store. The in-app checker keeps reading `public/version.json` from main; the same signer cert makes every release update in place.
- **Visual gate under load (environmental)**: `tools/visual-regression.mjs` failed with 8 CDP screenshot timeouts (120 s each) across three attempts on a loaded device while console probes in the same windows were CLEAN - load, not a rendering regression. Re-run when the device is quiet.
- **Draw-call finding (resolved for steady state)**: a driving soak measured 486 calls / 297,520 tris at the forced high tier (quality=high, 30 chunks, shadow casters 663) and 552 calls / 201,796 tris at mid - both inside the 1,000-1,500 budget. The earlier 2,424-2,870 numbers came from a soak that sampled during chunk streaming churn, and the traffic radius cap (160 m) plus the vehicle-part merge and detail LOD brought the steady state down. Shadow pass remains the biggest multiplier (260 calls of 667 at the low tier).
- **Perf auto-report (4.384)**: the game posts `getPerfStats()` JSON to `127.0.0.1:8766` when a Termux device-bench listener is running (first attempt 20 s after boot, then every 60 s; exponential backoff to 10 min when nothing listens, so normal installs pay one refused fetch). This makes real device numbers collect automatically during normal play on the phone.
- **Open-source FPS-meter exploration**: every open-source Android frame-rate overlay (TakoStats, FPS Meter on F-Droid, FrameScope, FrameX, DroidPerf, ONYX) reads frame stats via Shizuku (wireless ADB), root or `dumpsys SurfaceFlinger` - none of which this device has (no adb, no root). Confirms the in-app Benchmark plus the loopback auto-report is the only no-adb path to real numbers, and the in-app measurement is what GTA SA DE mobile itself reports.
- **Android 16 (API 36) readiness check**: at targetSdk 36 edge-to-edge enforcement cannot be opted out and `onBackPressed` is no longer called (predictive back defaults on). The APK today targets 35, which still opts out. Future-proofing plan: register an `OnBackInvokedCallback` (SDK 33+) that keeps the existing Back behavior (close panel/exit game) before any targetSdk bump, then raise targetSdk to 36 and re-test insets on a real device.
- **adb route to device numbers (needs one user step)**: `adb` exists in Termux and `getprop service.adb.tcp.port` is 5555, but nothing listens until wireless debugging is enabled. If you turn on Settings -> Developer options -> Wireless debugging, `tools/gate5-soak.sh <pairport> <code> <connport>` collects install verdict, gfxinfo FPS, meminfo, battery/thermal and screencaps automatically; the loopback auto-report meanwhile needs no adb at all.
- **F-Droid exploration (Komi Store / zed.rainxch.githubstore)**: a GitHub-release-backed Android app store (Apache-2.0) that catalogs releases from GitHub, Codeberg, Forgejo, Gitea and self-hosted forges; installs hand APKs to the system installer (Shizuku/Dhizuku/root optional), track installed apps for updates with notifications, and import/export Obtainium configs. Relevant pattern for this project is the update channel - the game already has an in-app update checker (Settings -> Updates) reading `public/version.json` from the repo's main branch, so no new dependency is warranted.

The producer asked for a wide, deep rebuild "similar with all GTA games", with
animation, storyline, trailer and snippets, maximum upgrades, and an APK that
"won't give any problems in the future" while staying smooth on mobile.

Two honest constraints shape this plan:

1. **Clean-room.** This project is original work inspired by the genre. GTA
   assets, code, writing and audio are never copied - only public,
   genre-level design patterns are used as reference.
2. **No APK is problem-free forever.** What can be done is raise the floor: a
   signed release with unit + integration + console probe + offline boot +
   nightly live-data gates on every version, and bugs fixed as they are found.

## Ground state (v4.376)

- 61 systems + 19 improvement modules, 224 enterable shops, ~230 vehicle
  types, 215 unit tests, integration suite, strict console probe, offline
  boot check, nightly live-data gate, signed APK/AAB per release.
- All mapped SA-parity gaps are closed (v4.375): side jobs, impound, driving
  school, jetpack, betting, hydraulics, flight school, collectible sets,
  burglary, girlfriends, BMX/triathlon.
- Measured: draw calls low 421 / mid 524 / high 981 (budget 1,000-1,500);
  APK 46.5 MB; on-device PSS 185-601 MB (budget 2.0 GB).

## P0 - Stability (do first, verifiable here)

| Item | State |
|---|---|
| Contact-shadow shader never compiled (missing `inverseProjectionMatrix`, view-space depth sign, world-space light dir) | **Fixed v4.376**, verified by re-running the QA battery that found it |
| Headless QA battery (`tools/headless-qa.mjs --probe`) as a routine gate | Adopted this session |
| Console-error sweep on every new system | Every slice since v4.366 |
| Save-schema migrations (guarded restore for old saves) | Impound, girlfriends, collectibles already guarded |
| Service-worker cache versioning per release | Every release |
| Resize/visibility/blur re-entrancy and stuck-input guards | Already present; keep regression tests |

## P1 - Efficiency (measurable, mobile budgets)

1. **Interior draw calls**: only the active shop room is visible already; next
   is sharing materials/geometries across rooms and measuring the worst frame.
2. **Texture reuse**: procedural textures are cached per material; audit
   duplicates in the shop shells (`shellMats` already dedupes by colour).
3. **Adaptive resolution**: governor exists; the missing piece is real device
   numbers (needs the phone).
4. **60 FPS proof**: cannot be produced on this device - needs flagship
   hardware and the Benchmark panel.

## P2 - Animation

Current: walk/run cycles, ragdoll, wheel spin, rotor/prop, jetpack flame,
hydraulic pitch, parachute fall clamp.

Delivered this session:
1. Upper-body aim layer while moving (4.376).
2. Melee combo timing windows tied to `CombatStylesSystem` (4.391).
3. NPC idle variety - phone and smoke poses (4.393).
4. Cutscene camera easing in the dialogue scenes (4.392).

Next ideas: bench-sitting idle (needs bench positions from the streamed
chunks), vehicle suspension squash over kerbs, ped umbrella in rain.

## P3 - Storyline

Current: 5 story chapters in `MissionSystem` + 13 missions, 35 interior kinds,
dialogue scenes with speakers.

Next:
1. Chapters 6-10 arc (data-only missions, following the existing template).
2. Consequence continuity: choices recorded by `ConsequenceSystem` alter later
   mission briefs/rewards.
3. Character continuity across chapters (Ah Beng's rise), reusing the
   `SPEAKERS` cast.

## P4 - Trailer & snippets

Current: menu intro video (`public/menu-bg.mp4` + `menu-video.js` with
letter reveal and replay).

Next:
1. A 30-60 s trailer cut from in-game capture (headless capture works; real
   device footage is better).
2. Short "snippet" cards (GIF/MP4 under 10 s) per feature for store listings.
   **Done (v4.376): `tools/snippet.sh`** stitches captured stills into MP4 + GIF
   (verified: 800x450 h264 7.5 s + GIF from two QA captures). Capture stays on
   `tools/store-shot.mjs` / `tools/headless-qa.mjs`.
3. The store shot pipeline (`tools/store-shot.mjs`) already captures panels -
   extend it to the new activities (Turf Club, burglary, Dates, jetpack).

## P5 - Content breadth ("similar with all GTA games")

Every mapped SA feature is closed. The next sweep should re-run the keyword
sweep against the current tree and add new rows for anything found. Natural
extensions that reuse existing machinery:
- More side jobs: bus driver, garbage truck, tow truck (vehicles exist).
- Lowrider competition using the hydraulics.
- Off-track betting on the MRT map.
- More aircraft activities (heli tours).

## P6 - Platform hardening

- Keep APK update continuity: same signer cert (`fa2a9b2a…e0de`), increasing
  versionCode.
- Keep `dist` in sync with `public` (integration test enforces it).
- Add a smoke install step on the phone when the producer runs it (Gate 5).

## What needs the producer

- On-device install + 20-minute benchmark (Gate 5, thermal/battery proof).
  The no-adb path is ready: run `node tools/device-bench.mjs` here, install
  `SingaporeStreets.apk` from Download, play - numbers POST back by
  themselves. Alternatively enable Wireless debugging and we run
  `tools/gate5-soak.sh` for gfxinfo/thermal/screencaps.
- Screen recording of real gameplay for the final trailer (headless stills
  stand in meanwhile).
- Store console access (if ever wanted - currently "no apps store").
- Art/audio production for the production-scale gaps (see GAP-AUDIT).
- The 23 Dec DOS/LTA primary data release.
