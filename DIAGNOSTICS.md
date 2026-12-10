# Singapore Streets — Build Diagnostics (2026-12-09, v1.18)

## Build health
- `npm run build`: **PASS** — 274 modules transformed, 20.15 s.
  - `index` 616 KB (195 KB gzip), `three` 748 KB (190 KB), `three.webgpu` 743 KB,
    `webgpu` 287 KB, `bvh` 52 KB, `systems` 57 KB, rest < 25 KB each.
  - Warnings: empty `physics`/`animation` chunks — `manualChunks` still lists
    `cannon-es`/`gsap`, which are barely/never imported. **Fix:** drop those two
    manualChunk entries (cosmetic, no runtime effect beyond 0-byte files).
- Preview server: `GET /` → **HTTP 200**.
- Dist asset validation: every `src`/`href` in `dist/index.html`, both manifest
  icons, and all 6 service-worker precache entries resolve to real files. **0 missing.**

## Static analysis (all of `src/`)
- **Missing imports:** none real (4 hits are false positives: `Uint8Array`,
  `Float32Array` ×2 builtins, dynamically-imported `WebGPURenderer`).
- **Duplicate methods:** `EnhancedWantedSystem.getStars` ×2 (both now correct —
  second copy is dead but harmless), `MobileTouchSystem.handleTouchStart` ×2
  (first definition unreachable), `GTAVISystems` serialize/restore ×2 is two
  different classes (CriminalProfile + system) — legitimate.
- **Per-frame calls:** every `this.<system>.update(...)` (and
  `mobileGTAControls.updateHUD`, `qualityManager.update`) now exists. **0 missing.**
- **Dead files (0 references anywhere):** `improvements/DriveGamePhysics.js`,
  `improvements/main-backup.js` (also has 8 broken relative imports),
  `systems/MRTTravelSystemEnhanced.js`, `systems/SingaporeCrimeIncidents.js`,
  `systems/SingaporeInfrastructure.js`, `systems/SingaporeServices.js`,
  `game/SingaporeGame.js.backup`.
- **Committed build artifacts:** `dist_backup/` + `dist_assets_backup/`
  (54 files, 3.4 MB) are still in the repo from before `.gitignore` covered them.
  **Fix:** `git rm -r --cached dist_backup dist_assets_backup` + delete.
- **`console.log`:** 306 in `src/` — harmless, minor GC/CPU cost. Boot overlay
  now filters fatal-only.

## Runtime harness (jsdom + real THREE, 120 update frames each)
| System | Result |
|---|---|
| EnhancedWantedSystem | PASS |
| MissionSystem | PASS |
| GTAStandardSystem | PASS |
| GTAExpansionSystem | PASS in browsers — harness-only fail: jsdom canvas has no 2D context (real WebView/Chrome fine) |
| GTAVISystems (profile/phone/robberies) | PASS |
| MobileGTAControls (+createMobileHUD/updateHUD) | PASS |
| CharacterController | PASS |
| NPCPathfinding 100×100 A* | PASS |
| VoiceSynthesizer (no speechSynthesis) | PASS |

8/9 pass; the one failure is a jsdom limitation, not a game bug.

## APK audit (`singapore-streets.apk`, v1.18)
- Package `com.singapurasia.streets`, versionCode 19 / versionName 1.18, minSdk 24, targetSdk 35, landscape.
- Signature: **v2 + v3 verified** (`apksigner verify`), local sideload key.
- 25 zip entries; `classes.dex` + `assets/index.html` present (self-contained offline build).
- Alignment: `resources.arsc` stored uncompressed and 4-byte aligned ✓. Only the
  3 compressed `META-INF/*` signature files are unaligned — normal (apksigner adds
  them after zipalign in the official toolchain too).
- Size 764,017 bytes.

## Known non-fatal noise
- Chromium “report this bug” UnknownError rejections from WebAudio/pointer-lock
  promises inside Android WebView — caught/filtered, no gameplay effect.
- OmniRoute health-probe fetch CORS failures when the local gateway is absent —
  caught in code; filtered from the boot overlay.

## Pending verification (needs the physical phone)
- FPS / draw-call numbers from the debug overlay (top-left) in a busy area.
- 15-minute thermal session (frame time at start vs end).
- Driving layout + joystick feel at your screen size; driving-pad positions.

## Recommended next cleanups (not yet applied)
1. Remove `dist_backup/` + `dist_assets_backup/` from git tracking.
2. Delete dead files listed above (6 files + `.backup`).
3. Drop empty `physics`/`animation` manualChunks from `vite.config.js`.
4. Strip/guard `console.log` in systems hot paths.
5. Commit the accumulated changes (repo currently has ~30 modified/new files
   uncommitted; `gh` is not logged in on this device, so push needs your login).

## Recheck (2026-12-09, after v1.19 cleanup)
- Items 1–4 above: **applied** (artifacts git-rm'd + ignored, dead files deleted,
  empty chunks dropped, `console.log` guarded in `index.html` boot script).
  Item 5 still pending (no `gh` login on device).
- Fresh APK build: v1.19 (versionCode 20) PASS, signatures v2+v3 verify,
  23 entries, `resources.arsc` stored + 4-byte aligned, preview HTTP 200,
  dist has no empty chunk files.
- Static rescans: missing imports = false positives only; per-frame missing
  methods = **none**; duplicate methods unchanged (all benign/dead as noted).
- Runtime harness v2 (jsdom + THREE, 120 frames/system): **9/10 PASS**
  (EnhancedWanted, Mission, GTAStandard, GTAVI+robbery logic, GraphicsUpgrade
  incl. Classic Lighting toggle, MobileGTAControls incl. scheme switch,
  CharacterController, NPCPathfinding A*, VoiceSynthesizer).
  Sole FAIL is GTAExpansionSystem under jsdom only — jsdom canvas returns null
  2D context for ProceduralTextures; works in real browsers/WebView.
- Dist links: 0 missing (index refs, manifest icons, SW precache all OK).

## Recheck 2 (same day, fresh rebuild)
- Source timestamps < APK timestamp (18:09 src vs 18:22 APK) — APK was current;
  rebuilt anyway: 274 modules, preview HTTP 200, APK SHA-256
  `721b0f43dec42d1fa5adcdf6a9277176d62c90e2e7aaed16abd20d370f8d2c30`
  (size unchanged 763,853 B; hash differs only by zip timestamps).
- Static rescans identical: import false-positives only, per-frame methods all
  present, duplicates benign as before.
- Runtime harness v3 (focused 9 systems incl. robbery + Classic toggle):
  **9/9 PASS**. Dist links 0 missing; APK v2+v3 signatures verify.

## v2.00 ultra hyper-real diagnostics (full-build audit)

- **Source**: 139 JS files, 50,767 LOC, 2.4 MB src. TODO/FIXME scan: 1 hit
  (false positive — a phone-number mask string). `console.log` sites: 306
  (mostly guarded/boot logs; dominated by SingaporeGTA debug overlay paths).
- **Build**: vite ✓ 180 modules (was 276), 7.89s. dist 1.8 MB / 7 assets:
  index 1,009,334 B, three 582,565 B (was 747,829), bvh 48,970, systems
  57,049, combat 20,746, controls 12,166, core 5,335.
- **Dead-code removal (biggest audit win)**: `initWebGPUPathTracer` /
  `renderWebGPU` had zero callers (grep-verified) yet dragged
  `three-webgpu` (742,836 B) + `webgpu` (286,620 B) + `pathtracer`
  (15,966 B) lazy chunks into every APK. Removed the code + the vite
  manualChunk → APK **858,057 → 517,845 B (−40%)**, entries 23 → 20,
  uncompressed payload 3,000,581 → 1,785,786 B.
- **APK audit**: versionCode 101 / versionName 2.00, minSdk 24 / targetSdk 35,
  20 entries, signed v2+v3 (unchanged keystore), SHA-256
  `4b2a58863e13f213352a78084075bb7d2d377a2f782a3751ca32f4820a44f993`
  (both copies identical). Preview HTTP 200.
- **Runtime harnesses (esbuild-bundled Node)**: smoke_v200 (ultra: dead-code
  absence, clearcoat==1 physical paint, cabin metalness 0.9, 512px texture
  source checks, facade emissive wiring, fog densities, nightGlow batch +
  intensity) **PASS**; smoke_v196 (hyper-real pipeline) **ALL PASS**;
  smoke_v199 (87-mission content regression) **ALL PASS**.
- **Visual verification status**: headless Chrome GPU process wedged during
  the v1.96 audit (`BindToCurrentSequence failed`, context creation refused
  on fresh pages; no shader errors on the new load). On-device screenshot +
  FPS/Calls on the High preset remain the outstanding check.
- **Known residual risks**: (1) composer cost on real phone GPUs unmeasured
  (dynamic-res scaler sheds DPR <50fps; context-loss recovery mitigates
  driver resets); (2) 512px fBm textures raise GPU memory ~+3 MB — fine;
  (3) clearcoat physical paint adds fragment cost on bodywork only.

## v2.01 deep diagnostics + ultra round 2

- **Static audit (executed)**: largest files — GTAExpansionSystem.js 7,290
  lines, GTAVISystems 2,349, SingaporeVehicles 2,126, SingaporeGame 1,673.
  `console.log` hotspots: AgentCoordinator 21, GraphicsOptimizer 17,
  NetworkOptimizer/InputLatencyManager 13 each (boot/agent chatter, not
  per-frame). Duplicate-key scans: vehicle factory 146 keys / 146 unique /
  0 dups; interior defs 0 dups. Reachability scan: 4 files referenced
  nowhere (core/BackgroundSync, core/InstallPrompt, core/Sentry,
  systems/MobileTuning) — repo clutter only, vite never bundles them
  (dist asset list confirms); left in place (possible future/user work).
  MobileOptimization/MobileControls/UI are referenced (8/1/44 files).
- **Bundle**: gzip sizes — index 289,316 B, three 143,274 B, systems
  17,532 B, bvh 16,093 B, combat 7,081 B, controls 3,682 B, core 1,840 B.
  Index chunk is the largest single payload (game systems inlined).
- **APK audit**: apksigner verify — v2 **true**, v3 **true**, v1/v4 false
  (expected: --v4-signing-enabled false in build script); aapt badging
  versionCode 102 / versionName 2.01, compileSdk 35. SHA-256
  `98d5e83c56e40086900047ef88ed34777c03a58307e5a7d68827d25860eb5a16`,
  517,849 B (both copies identical). Preview HTTP 200.
- **Ultra round 2**: shadow span 190m→150m (texel 9.3cm→7.3cm @2048),
  shadow cap preset-driven to 4096 (Ultra preset opts in; High/mobile stay
  2048), asphalt roughness 0.95→0.82 + sidewalks 0.88 (dry sheen),
  roof texture 512px, headlight beam cones ×1.6 opacity in rain.
- **Runtime harnesses**: smoke_v201 (ultra round-2 asserts + regressions)
  **ALL PASS**; smoke_v200, smoke_v196, smoke_v199 re-run **ALL PASS**.
- **Visual verification**: headless Chrome WebGL context creation still
  refused (`BindToCurrentSequence failed`, GPU process wedged since the
  v1.96 audit; no shader errors on fresh loads). On-device screenshot +
  FPS/Calls remains the outstanding check.

## v2.02 deep diagnostics + ultra round 3

- **Re-audit (executed)**: 50,838 LOC (+71 vs v2.01). Per-frame allocation
  scan: only 1 `.clone()` and 7 `new THREE.Vector3` sites across
  SingaporeGame + ArcadeVehicleController + SingaporeVehicles — no hot
  allocation path found. Duplicate-key rescan clean (146/146 vehicles,
  0 dup interiors). Unreferenced-file rescan: same 4 files, still never
  bundled (dist asset list confirms 7 chunks).
- **Bundle/APK**: gzip — index 289,937 B, three 143,274 B, systems 17,533 B,
  bvh 16,093 B, combat 7,081 B, controls 3,682 B, core 1,843 B. APK
  517,843 B, 20 entries, 1,787,622 B uncompressed; apksigner v2 ✓ v3 ✓;
  badging versionCode 103 / versionName 2.02. SHA-256
  `e2d3e0a568f3acc8535733122837bbb17715a0f6b82ee9598656058600a2362f`.
- **Ultra round 3**: glass-curtain emissive companions (lit offices only,
  same RNG sequence as diffuse) wired on World CBD glass, MBS tower, and
  ProceduralCBD towers — all `nightGlow`-tagged, so glass towers now glow
  office-by-office at night alongside facade buckets. Streetlights:
  instanced heads now night-driven (0.12 day → 2.02 night emissive, was a
  constant 1.6 glowing at noon) plus a single-draw-call additive glow
  Points halo over all ±140m expressway lamps (opacity = nightF × 0.5).
  Tail-light emissive 1.1 → 1.8 (crosses bloom threshold on High chain).
- **Runtime harnesses**: smoke_v202 (glass emissive wiring, lamp drive,
  tail bloom pickup, regressions) **ALL PASS**; smoke_v201 + smoke_v200 +
  smoke_v196 re-run **ALL PASS**.
- **Visual verification**: headless WebGL still refused (context creation
  fails on a bare test canvas — browser GPU process wedged since v1.96).
  On-device screenshot + FPS/Calls on High remains outstanding.

## v2.03 deep diagnostics + ultra round 3

- **Render-cost inventory (static, executed)**: 379 `new THREE.Mesh`
  creation sites, 12 InstancedMesh sites (peds 36×3 instanced, vegetation,
  streetlights, CBD merged towers), 124 `castShadow = true` sites.
  MeshBasicMaterial: only 14 sites repo-wide, all intentional glows/markers
  (headlight cones, taxi beam, sun sprite, sandbox env) — no lit world
  geometry on unlit materials. Pedestrians verified instanced
  MeshStandardMaterial (bodies rough 0.85, heads 0.7, instance colors) —
  no flat-shaded crowd. Per-frame allocation rescan unchanged (clean).
- **Ultra round 3**: Singapore Flyer rim gets its own cyan-emissive
  material (tagged `nightGlow`, intensity = nightF × 1.15 via the existing
  hyper-batch collection); gondola capsules glow in their own colors at
  night; MBS skypark gets a thin cyan light strip under the slab
  (silhouette line from Marina Bay). All three ride the v2.00 nightGlow
  pipeline — zero per-frame cost beyond 13 material writes.
- **Bundle/APK**: 180 modules, build 8.21s; index gzip 289,985 B.
  APK 517,843 B, 20 entries, 1,787,998 B uncompressed; apksigner v2 ✓ v3 ✓;
  badging versionCode 104 / versionName 2.03. SHA-256
  `1ca7c8ca017d7b3100da49fa500cdb381a3f38369f0be8f8602fecb4e455d559`.
  Source now 50,858 LOC (+20 vs v2.02).
- **Runtime harnesses**: smoke_v203 (Flyer/MBS nightGlow wiring + batch
  collection + regressions) **ALL PASS**; smoke_v202 + smoke_v201 +
  smoke_v200 re-run **ALL PASS**.
- **Visual verification**: bare-canvas WebGL2 creation still refused in
  headless Chrome (GPU process wedged since v1.96). On-device screenshot +
  FPS/Calls on High remains the outstanding check — v2.03 night shots
  (Flyer rim, skypark strip, lamp halos, glowing towers) are the target.

## v2.04 deep diagnostics + 4K ultra pipeline

- **Resolution audit (executed, honest math)**: internal buffer =
  CSS size × min(devicePixelRatio, preset dpr) × user res-scale ×
  auto-scale. Composer render targets defaulted to **0 MSAA samples**
  (three r187 `RenderTarget.samples` default 0, grep-verified in
  node_modules) — the post chain relied on SMAA alone. Res-scale UI
  capped at 100% (0.7/0.85/1.0 buttons): no supersampling path existed,
  so on a 1080p-class phone the High preset rendered *below* native res.
  "4K" in this build therefore means: framebuffer follows the display
  (a true 3840×2160 buffer on a 4K desktop at DPR 1), and on phones an
  opt-in **150% supersample** (2.25× effective on High) downscaled by the
  compositor — not literal 4K pixels on a 1080p screen.
- **4K changes**: composer HDR targets now `samples = 4` on WebGL2
  (geometry edges resolved in HDR before bloom/OutputPass; SMAA kept
  only as the WebGL1 fallback); Graphics app res scale gains 125% and
  **150% (4K supersample)** options; manual res changes and the boot
  persisted-scale path now call `syncComposer()` (previously desynced
  buffers → blurry/stretched post output); emissive maps join diffuse
  maps at max anisotropy in the hyper batch.
- **Dead config removed**: QualityManager `textures:` preset field had
  zero readers repo-wide (grep-verified) — 4 lines deleted, presets
  otherwise intact (High post on, Ultra 4096 shadows).
- **Humans/grounding**: pedestrian instanced meshes now
  `receiveShadow = true` (bodies/heads/arms) so crowd figures sit in
  the shadow map instead of floating over lit ground.
- **Bundle/APK**: 180 modules, build 11.12s; gzip — index 290,128 B,
  three 143,274 B, systems 17,533 B, bvh 16,093 B. APK 517,841 B,
  20 entries, 1,788,565 B uncompressed; apksigner v2 ✓ v3 ✓; badging
  versionCode 105 / versionName 2.04. SHA-256
  `1cabd4dd843bae9a5484c5a703d14acb2cce87b1ecb7034ab898ce5d0af9225b`.
  Source 50,878 LOC (+20 vs v2.03).
- **Runtime harnesses**: smoke_v204 (MSAA wiring, supersample UI,
  composer sync sites, ped shadows, dead-field absence, regressions)
  **ALL PASS**; smoke_v203 + smoke_v200 re-run **ALL PASS**.
- **Visual verification**: headless bare-canvas WebGL2 test still
  refused (GPU process wedged since v1.96). On-device check now also
  covers: High preset + 150% supersample FPS cost (MSAA-4 bandwidth on
  the phone GPU is the main unknown; dynamic-res scaler remains the
  safety valve).

## v2.05 deep diagnostics + 4K-mobile native-res lift

- **Device audit (executed on this phone)**: model MTN-NX1
  (Honor-family, device HNMTN-Q1), Android 17, display density 520 dpi
  (devicePixelRatio ≈ 3.25), MemTotal 11,720,888 kB (~11 GB), 8 cores.
  `wm size/density` not permitted from Termux shell; panel pixel size
  itself not readable — DPR math uses the density property only.
- **Resolution math, before vs after**: buffer = CSS × PR where
  PR = min(devicePixelRatio, preset dpr) × user res-scale × auto-scale.
  Before: High preset capped PR at 1.5 → **46% of native width/axis**
  (1.5/3.25), ~21% of native pixels — visibly soft on this panel.
  After (this version): capable devices (DPR ≥ 2.5, ≥6 cores, High
  preset) lift the cap to min(DPR, 3.25) → **native panel pixels by
  default**; the 150% supersample option reaches 4.875 effective before
  the auto-scaler (floor 0.6× → ≥2.93). Honest framing: this panel is
  not 3840x2160, so "4K mobile" = every physical pixel rendered +
  opt-in supersampling — the ceiling this hardware allows.
- **MSAA adaptivity**: composer samples now 2 when initial PR ≥ 2.25
  (native-res path), else 4 — bandwidth guard for the lifted DPR.
  (smoke_v204's literal `samples = 4` assertion updated to the adaptive
  form; behavior superseded intentionally, see v2.05.)
- **Humans**: pedestrian heads get per-instance skin tones (5 tones,
  material color whitened so instance colors carry tone) + castShadow;
  player skin roughness 0.9→0.55 with env 0.7, cloth 0.7→0.82/0.85.
  Pedestrians already instanced PBRStandard (v2.03 audit) — tones are
  the remaining close-range tell, now varied.
- **Bundle/APK**: 180 modules, build 8.24s; gzip — index 290,299 B,
  three 143,274 B, systems 17,533 B, bvh 16,093 B. APK 517,843 B,
  20 entries, 1,788,999 B uncompressed; apksigner v2 ✓ v3 ✓; badging
  versionCode 106 / versionName 2.05. SHA-256
  `95f04cb15704207a5c04c4e07d6c2ecf553e05096427908ef9bb9df80907acee`.
  Source 50,900 LOC (+42 vs v2.04).
- **Runtime harnesses**: smoke_v205 (DPR lift wiring, adaptive MSAA,
  ped skin tones + shadow flags, player materials, regressions)
  **ALL PASS**; smoke_v204 (assertion updated for adaptive MSAA) +
  smoke_v203 re-run **ALL PASS**.
- **Visual verification**: bare-canvas WebGL2 creation still refused
  in headless Chrome (GPU process wedged since v1.96). The on-device
  check now measures the native-res lift directly: Benchmark FPS at
  default (native) vs 150% supersample on this MTN-NX1 panel.

## v2.19 full-build audit + fixes

- **Coverage cross-checks (executed)**: interiors — 188 shop defs, all with
  decor + render dispatch (weapon included via `if` branches); missions —
  all 19 specials handled, 0 unhandled; vehicles — factory 172/172 unique,
  roster 262/262 type+specKey cross-matched, 0 orphan specs. Duplicate
  mission names remain (Rival Emperor, Courier Mythic II, Courier Dynasty
  ×2 each) — harmless: the chain is index-sequential, never name-keyed.
- **BUG 1 fixed — unreachable shop**: Bungee Tower and Night Safari shared
  exterior (-255, 0, -60); interaction picks one trigger, so the other
  venue was unreachable. Night Safari moved to (-265, 0, -60) (verified
  free). Post-fix scan: 0 duplicate exteriors.
- **BUG 2 fixed — per-frame full-scene traverse**: InteractionSystem.
  update() traversed the entire scene every frame on foot searching
  Vehicle userData (10k+ objects). Now cached with 1s refresh via
  _getVehicles() (live object references; spawns appear ≤1s late).
  GTAVISystems._collectVehicles / GTAExpansionSystem._nearestVehicleTo
  also traverse but only on demand (interactions/services) — left as-is.
- **BUG 3 fixed — service-worker precache**: sw.js precached glob URLs
  ('./assets/index-*.js') which CacheStorage does not expand — every
  precache entry 404'd (silently caught), and half the listed chunk names
  (world/ui/entities/gangs/comms/jobs) no longer exist. Precache is now
  core shell only (CACHE_NAME v4); hashed assets populate via the
  runtime cache-first handler after first online load, as before.
- **Count correction**: brace-matched shops object = 188 defs; plus the
  separate safehouse = **189 enterable venues** (COMPARISON.md claimed
  185 — incremental +2 bookkeeping had drifted −4). Corrected.
- **Clean scans**: secret patterns 0 hits; TODO/FIXME 0; dist index.html
  references all resolve (8 current chunks incl. expansion split).
- **Bundle/APK**: 180 modules, build 7.93s; gzip — index 212,945 B,
  three 143,271 B, expansion 84,983 B, systems 17,529 B, bvh 16,094 B,
  combat 7,081 B, controls 3,683 B, core 1,846 B. APK 526,114 B,
  21 entries, 1,843,871 B uncompressed; apksigner v2 ✓ v3 ✓; badging
  versionCode 120 / versionName 2.19. SHA-256
  `514b70aeb31f30e348127dfb558b541cbf72d4cc642c86fd60aca63396894237`.
  Source 51,469 LOC.
- **Runtime harnesses**: smoke_v219 (dup-exterior scan, interaction cache
  functional traverse counts, SW source asserts, regressions) **ALL PASS**
  (2 initial failures were test-side: node performance.now() < 1000ms at
  start, and the SW comment literally quoting the old glob — both fixed
  in the test); smoke_v218 + smoke_v205 (count assertions superseded to
  172/113) re-run **ALL PASS**.

## v2.20 second-pass audit + fixes

- **Roster spawn collisions (executed scan)**: 262 roster positions held
  **7 duplicate pairs** (safariTruck, microVanLux, microJeepMini,
  miniBikeLux, miniVanLux, stretchCoupe, cargoCoupeLux) — second vehicle
  spawned interpenetrating the first. All seven second occurrences
  moved +8m on x to verified-free coordinates; post-fix scan: 262
  positions, 0 duplicates.
- **Save/restore symmetry verified**: GTAVISystems serialize() writes 26
  fields; restore() consumes all of them except `registeredIds`, which
  is intentionally lazy (comment in code: vehicle identity is owned by
  live scene objects, re-linked on next scans). No data-loss asymmetry.
  All mission counters (deliveries/bounties/sprints/races/rivalWins/
  bizEarnings/prestige) round-trip.
- **Mission defs verified**: 113 total — 0 hollow (every def has a
  special or checkpoints), 0 missing rewards, 5 checkpoint missions,
  108 delta/special missions across 19 handled specials.
- **Interior coordinates**: 188 unique, 0 collisions (v2.19 fixed the one
  exterior collision; interiors were already clean).
- **Audio resume hardening**: SpatialAudio resumed the AudioContext on
  body click only; added pointerdown (touch drags in WebView can start
  without a preceding click). AudioManager creates the context at boot
  (suspended until first gesture) — age-gate tap/click covers most
  paths; pointerdown closes the remaining gap.
- **Bundle/APK**: 180 modules, build 8.00s; gzip — index 212,951 B,
  three 143,271 B, expansion 84,983 B, systems 17,529 B, bvh 16,094 B,
  combat 7,081 B, controls 3,683 B, core 1,846 B. APK 526,115 B,
  21 entries, 1,843,945 B uncompressed; apksigner v2 ✓ v3 ✓; badging
  versionCode 121 / versionName 2.20. SHA-256
  `ec0dc0b4eee8e7f1acfceec76b1c11d15d0e2a954c6d7cf72238a1877a806bc6`.
  Source 51,471 LOC (+2 vs v2.19).
- **Runtime harnesses**: smoke_v220 (dup-spawn scan, interaction-cache
  regression, audio source assert, content regressions) **ALL PASS**;
  smoke_v219 + smoke_v218 re-run **ALL PASS**.
- **Visual verification**: unchanged — headless WebGL refused (GPU
  process wedged since v1.96); on-device screenshot + FPS/Calls on the
  native-res default remains the outstanding check.

## Graphics realism research (2026-12-10) — is it Roblox or better than GTA?

Verdict up front: **today it reads as stylized low-poly (Roblox-adjacent)**.
The lighting stack (ACES, PMREM IBL, bloom, PCFSoft shadows, Sobel normals,
512px fBm) is modern, but the *geometry* is the ceiling: vehicles are a box
body + box cabin + emissive light boxes (~200 tris), pedestrians are
instanced capsules, buildings are textured boxes. GTA's look comes from
authored meshes (20-60k tris/vehicle), real PBR texture sets, skeletal
characters, and dense set dressing — none of which post-processing can fake.

### The path found (researched + verified on-device)

Source: **tevy.dev** — CC0 1.0 (public domain, commercial use, no
attribution), no account/API key, CORS-open. 1,760 models; **104 road
vehicles** with 3 LOD tiers each, meshopt-compressed geometry + KTX2
textures, glTF PBR with clearcoat paint / transmission glass, named wheel
pivots (`wheel_FL` etc.), some with door/steering parts. Verified against
the live index + downloaded SHA-256/size checks (16/16 match, tmp dir):

| Model | LOD0 | LOD2 | Use |
|---|---|---|---|
| city-taxi | 641 KB / 41,250 tris | 113 KB / 4,215 tris | SG taxi hero |
| yellow-taxi | 695 KB / 39,690 | 77 KB / 3,408 | taxi variant |
| hatchback | 697 KB / 46,170 | 77 KB / 4,086 | player car |
| suv | 735 KB / 44,605 | 73 KB / 3,581 | traffic |
| estate-car | 649 KB / 44,776 | 72 KB / 3,560 | traffic |
| delivery-van | 607 KB / 38,486 | 67 KB / 3,253 | van |
| kei-van | 620 KB / 35,228 | 112 KB / 4,050 | kei van |
| city-bus | 641 KB / 34,909 | 96 KB / 4,036 | bus |

Three.js 0.187 here already ships GLTFLoader + KTX2Loader +
meshopt_decoder + basis transcoder (516 KB wasm, must be **bundled** for
offline APK use — the jsdelivr transcoder URL points online-only).
LOD strategy from the 3D-Asset field guide (336-vehicle test): THREE.LOD
only switches prepared levels; prewarm with compileAsync/initTexture or
the first switch hitches 280-310ms; hysteresis prevents flicker at
thresholds. LOD2 (~4k tris) matches our current visual density, LOD0 for
the player's car / near traffic.

### Honest costs

- **APK growth**: hero set of 8 cars at LOD0+LOD2 ≈ 5.8 MB compressed →
  APK 530 KB → ~6.3 MB. Still ~400x smaller than the GTA SA repack.
- **50x triangles on hero cars** (200 → 40k) — fine for a handful of
  near vehicles; traffic keeps LOD2/box bodies (draw-call math unchanged:
  ~6-10 meshes/car either way).
- **Integration work**: GLTF loader wiring, KTX2 transcoder bundling,
  wheel-pivot animation hookup (replace current rolling-wheel code),
  paint-color slot mapping (`Paint` material), scale/orientation
  normalization (+Z front vs our +X), collision unchanged (box colliders
  already match approx dims).
- **What it does NOT fix**: characters (capsule peds), buildings
  (textured boxes), interiors (box rooms). Tevy also has people
  (55-joint skeleton, idle/walk clips) and props/buildings — a full
  pass is a multi-version program, not one diff.

### Plan (staged, not yet implemented)

1. Bundle basis transcoder; add GLTF/KTX2 loader path in
   SingaporeVehicles (feature-flagged, procedural fallback intact).
2. Swap 3 hero types first (city-taxi, hatchback, suv) at LOD0 near /
   LOD2 far via THREE.LOD + prewarm; keep all other 200+ types procedural.
3. Measure on-device (Benchmark panel) before expanding the swap set.
4. Later: tevy people for peds, tevy materials (KTX2 PBR sets) for
   roads/ground, HDR sky panoramas for scene.environment.

Rejected from the same research sweep: Unreal-ecosystem repos from the
Kensei post (unreal-mcp, GASShooter, Cesium-Unreal, etc. — wrong engine),
Mint/Cosmo asset packs (worse LOD story than tevy), Streamline/DLSS
(native-only; our dyn-res + supersample is the web equivalent), Tracy
(native profiler; Benchmark panel is ours).

## GTA VI fidelity gap analysis (2026-12-10) — what "better than GTA VI" actually requires

Digital Foundry + Rockstar tech interviews (Researched 2026-12-10):
GTA VI targets **locked 30 fps** at **1440p internal, spatially upscaled**
(no temporal upscaler on PS5 per DF), deliberately trading frame rate and
image sharpness for density + material quality. Its stack:

1. **RT global illumination** (hardware RT on console, denoised, per-pixel
   gather at reduced res) — bounce light, colour bleeding, characters
   lighting nearby surfaces. DF: "arguably where RT is most indispensable."
2. **RT reflections** (all consoles) + **RT shadows** (PS5 Pro only/augmented).
   Refined shadow MAPS still carry most shadow work (variable penumbra).
3. **Strand-based hair on basically every character** (physics-driven,
   wet-clumping, specular sheen) — a primary reason 60fps was off the table.
4. **Skin SSS pass** (separable blur, dual-specular BRDF) — ears glow,
   sweat/makeup sheen.
5. **Physically-calibrated PBR material library** + film-modeled imaging
   pipeline (HDR tone mapping chain). Rockstar: light sources calibrated
   to real-world physical properties.
6. **Density**: authored meshes, set dressing, animation nuance
   (months on one door-open). VFX verdict: "materials, light placement,
   atmosphere, model detail and above all ANIMATION" make it real —
   shaders alone don't.

### Our stack vs theirs (honest matrix)

| Area | GTA VI | Singapore Streets today | Gap |
|---|---|---|---|
| GI | RT hardware, denoised | PMREM IBL (static env) + hemi/dir | **Big** — no bounce, no occlusion beyond shadows |
| Reflections | RT (chars in reflections) | PMREM env only; no SSR/planar | **Big** — wet roads reflect sky, not the city |
| Shadows | refined maps (+RT on Pro) | PCFSoft maps, 150m span, <=4096 | Parity-ish (the one area we're genuinely close) |
| Resolution | 1440p spatial upscale, 30fps | native panel (<=3.25 DPR lift) or 150% supersample, 60 target | **We win on fps + sharpness** |
| Vehicles | authored 20-60k tri, damage | boxes ~200 tris (208 types) | **Big** — tevy GLB path researched (v2.42 note below) |
| Characters | strand hair, SSS skin, mocap | capsule rigs, instanced PBR peds | **Biggest** — no path on web/mobile in 2026 |
| Materials | physical library, wet PBR | procedural canvas + Sobel normals | Medium — tevy KTX2 sets close ground/roads |
| Sky/env | HDR sky + RT | shader sky + synthetic PMREM | Medium — tevy HDR skies (42-120 KB) close it |
| AO/contact | RTGI occlusion | SSAO pass exists but OFF on mobile presets | Small-medium — enable at High with half-res? |

### What "better than GTA VI" can honestly mean on this device

NOT photoreal parity: no WebGL2 phone does RTGI + strand hair at 60fps,
and WebGPU path tracing on mobile (2025-26 research: MobileRC, NRC,
Mobile3DGS) is room-scale demos, not an open city. DF itself notes GTA VI
pays for its look with 30fps + soft 1440p upscale + RT noise. The winnable
axes, in order:

1. **Frame rate + native sharpness** (already ours: 60fps target, native
   panel res, supersample option vs their locked 30 + spatial upscale).
2. **Hero vehicles** (tevy plan below) — the single biggest visual delta
   per byte; cars fill the screen in a driving game.
3. **Environment reflections** — SSRPass (three addons, exists unused in
   our tree) or planar Reflector for wet roads/water: city reflections
   instead of sky-only. GTA VI does this via RT; SSR is the web-feasible
   80% version at low res.
4. **Mobile SSAO** — our SSAOPass is Ultra-only today; a half-res GTAO
   pass at High closes the contact-shadow gap cheaply (DF: GI/contact
   shadowing is where GTA VI reads most "real").
5. **Tevy skies + materials** — real HDR environment (better IBL than our
   synthetic dome) for 42-120 KB; KTX2 asphalt (306 KB @1K) + concrete
   (318 KB @1K) replace 512px canvas fBm on the ground plane.
6. **Characters** — tevy people (55-joint skeleton, idle/walk clips) for
   hero NPCs near the player; crowd stays instanced capsules. Strand
   hair: not feasible; card hair is the ceiling.

### Staged plan (each stage separately measurable on-device)

S1. Tevy hero cars (city-taxi/hatchback/suv LOD0 near + LOD2 far,
    THREE.LOD + prewarm, bundled basis transcoder). APK ~6 MB.
S2. Tevy sky (clear-noon 42 KB + dusk 97 KB) as scene.environment,
    keep shader sky for day-cycle tinting.
S3. SSR at half-res on High preset (wet-road city reflections).
S4. GTAO/AO at half-res on High (contact shadows).
S5. Tevy people for near NPCs; KTX2 ground materials.
S6. Re-measure FPS at every stage (Benchmark panel); revert any stage
    that costs >5fps at native res.

Rejected for this device: WebGPU path tracing (three-gpu-pathtracer was
removed in v2.00 as dead weight — mobile WebGPU path tracing remains
room-scale research), neural supersampling (NPU-dependent, no stable
WebGL path), 3DGS city capture (WebSplatter-class viewers exist but
authoring a splat city isn't available to us), DLSS/Streamline (native).

## v3.62 full analysis & diagnostics vs 2026 GTA (2026-12-10)

Executed this round (not copied): fresh-bundle sweep, wiring grep audit,
rect audits, APK zip inventory. Supersession patches: smoke v328 (18
signs), v329 (zone centres), v359 (plane-tree x3) — expectations updated,
never silently weakened; pairwise/physical gates unchanged.

### Wiring audit (executed, grep over src/)
- All 22 `place*` exports in GltfHeroVehicles.js are called: 19 from
  World._placeAuthoredBuildings chain (buildings, campfires, shophouse
  rows, district dressing, plaza/path/corners, gateway plazas+links,
  playground, gateway furniture, greenery, dressing wave 3, street
  life, icon dressing, glass tower, void decks), placeInteriorDressing
  + placeExteriorDressing from GTAExpansionSystem (224 shops; exterior
  also GTAStandardSystem core doors), placePropAt shared everywhere.
- Audio: 12 recorded loops shipped (city-rain, traffic, crickets, wind,
  ocean, river, campfire, forest, city-night, cave, desert-wind,
  dungeon) with drivers — GraphicsUpgradeSystem: traffic/crickets/wind
  bed/forest/city-night/desert-wind/rain (setRainIntensity);
  GTAExpansionSystem._updateWaterAudio: ocean/river/campfire/cave/
  dungeon. Rain gain helper is used inside AudioManager.setRainIntensity.
- Entry: src/main.js -> src/game/SingaporeGame.js (1,822 lines);
  animateStep error handler present (console.error only, no crash path).

### Asset / APK audit (executed)
- public/models -> dist: 259 GLBs + 6 KTX2 in APK (305 zip entries);
  12/12 audio loops in APK assets/audio; index.html present.
- Counts: 208/208 GLB vehicle types (~316 spawns), 141 authored lots
  pairwise min-clear, 224 interiors dressed, 139->141 lots this round.

### Comparison vs 2026 GTA — honest axes
GTA VI is console-only with an encrypted binary: no public byte-level
RE is possible; VI rows below are black-box/public-spec only and marked
unverifiable where they matter. GTA SA Original + Netflix Definitive
1.86 were RE'd byte-level (see REVERSE_ENGINEERING_REPORT.md) and are
the measurable baseline.

| Axis | Singapore Streets v3.62 (measured) | GTA VI (2026, black-box) | SA Definitive (measured RE) |
|---|---|---|---|
| Graphics | WebGL2 three.js, HDR sky shader, SSR/SSAO drives, LOD2 GLBs (259 in APK) | RT-grade console rendering — unverifiable on-device here | Mobile port, flat lighting |
| Audio | Generative synth/TTS + 12 CC0 recorded loops, district/traffic beds | Licensed score + recorded city audio — cannot ship (copyright) | Licensed radio (removed on Netflix) |
| Gameplay | 149-mission chain + prestige, businesses, races, collectibles, MRTTravel | Full campaign/content — ahead on content volume | Story + side content, no persistent economy chain like ours |
| World/SG detail | 141 authored lots, 18 signs (12 street + 6 district), MRT totems, Geylang/Hawker/Chinatown pads, void decks, 2 footbridges | Fictional Vice City-scale map — not Singapore | San Andreas, not SG |
| Performance | UNKNOWN — zero on-device Benchmark FPS/Calls in any version | 30/60 console targets (spec) | Runs on device (2.6 GB APK) |

Verdict unchanged: GTA VI superiority is **unproven**; on content,
presentation and audio VI is ahead. Our measurable wins are Singapore-
exact dressing depth per APK byte and 208/208 GLB fleet coverage.

### Still blocked on user device evidence
Install v3.62 from Download; report Benchmark FPS/Calls at native +
150% supersample (📱 -> Graphics -> 📊 Benchmark) plus day/night
screenshots (plaza, Geylang neon, glass-tower floor joints, temple
gate walk-through). Headless Chrome GPU is wedged in this environment
(WebGL2 refused), so no in-tool FPS/screenshot evidence can exist.

### Singapore-accuracy ledger (smallest-detail pass, v3.62–v3.63)

FOUND + FIXED (executed):
- 4 district sign boards inside building footprints since S90 -> moved
  2-8 m to nearest rect-clear spots; zone centres followed (v329).
- Eu Tong Sen St blade 60 m adrift of Chinatown -> pad east edge (16 m).
- Geylang lorong naming was a lone blade -> 12/14/16 sequence, even
  parity, collinear uniform spacing (map-scale compressed, documented).

PROXY (documented approximations, not claimed exact):
- HDB slabs 30.24x17.3 m authored lots vs real block dimensions;
  void-deck lounges sit on front aprons (slab meshes are solid, no
  hollow ground floor to furnish).
- Rain trees: tevy plane-tree 19.9 m canopy vs real 20-30 m crowns.
- Lorong spacing 12 m at map scale vs ~100 m+ real spacing.

REJECTED (searched, no honest fit/source):
- Covered wooden bridge (no watercourse), frontier street set
  (off-theme), temperate trees (cherry/ginkgo/apple — wrong climate),
  child-on-swing/jogger/cyclist figures (frozen-motion poses),
  bowling approach module (pierces ball-return counter by design).
- MRT totem entrance letters (v3.64): REJECTED — MRTStations has no
  entrance-letter data; inventing letters would be false detail.
- Mosque/pagoda/cathedral standalones (v3.65 index search): NONE
  in tevy CC0 index beyond stone-chapel + jungle-temple kit
  fragments — documented reject, not faked. Chapel lot first
  sited (26,218) collided north campfire/plaza (twelfth catch),
  relocated to (44,-216) with assemblies as obstacles.
- Void-deck chess/carrom tables (v3.66): REJECTED — tevy CC0 index
  has zero chess/carrom/mahjong assets; shipped poker-table is a
  saloon card table and mislabelling it would be false detail.
- Covered wooden bridge / steel truss bridge / water tower
  (v3.76 fit search): only corridor-centre fits (x~0), duplicating
  shipped footbridge spans or violating off-corridor lot rule —
  documented rejects, not shipped.

### Device perf report (2026-12-11, handset) + v3.96 fix
- Report: Scene OK | Renderer OK | FPS 10 | Calls 10794. The
  MAX_FRAGMENT_UNIFORM_VECTORS shader error from the previous
  boot log is GONE -> v3.72 shared-light fix confirmed on device.
- 10,794 calls @10FPS traced to 224 always-visible shop interior
  rooms. v3.96 hides inactive rooms (per-frame sync toggles).
- Re-measure requested: Benchmark FPS/Calls native + 150%;
  remaining call sources if still >~3000: GLB prop placements,
  sign boards (133 groups), ped GLBs — tackle by measurement.

### Latest-top-2026 audit (2026-12-11, executed checks)
Dependencies vs npm registry (queried live):
- three 0.187.0 == latest 0.187.0 (already top).
- vite ^5.4.10 vs latest 8.4.2 -> upgrade in v3.97 (config is plain
  defineConfig + manualChunks; Node v26 on device satisfies Vite 8).
- three-mesh-bvh ^0.9.18 vs latest 0.10.1 -> upgrade in v3.97
  (single import site: RealisticGraphics accelerated raycasting).

GTA VI launch facts (verified via Rockstar/Take-Two/PS/Xbox listings):
- Released November 19, 2026; PS5 (incl. PS5 Pro Enhanced) and
  Xbox Series X|S only at launch; no PS4, no PC/Android at launch.
- Standard $79.99, Ultimate Edition $99.99 (digital-only extras);
  pre-orders from June 25, 2026; preload/physical code-in-box Nov 12.
- Single-player Leonida (Jason + Lucia), "Plays Best On PS5".
- Still console-encrypted: no public binary exists, so byte-level RE
  remains impossible; all VI comparisons stay black-box. Our Android/
  WebView niche (sideload APK, offline, SG-exact) is uncontested by VI.

### GTA mobile benchmark research (2026-12-11) + follow targets
- DF iPhone 15 Pro (Trilogy DE Netflix): 30 FPS cap, pacing 16/33ms
  mix dips 50ms+, ~600p max render; GPU-bound (100% GPU reports).
- Epic mobile guidance: ~700 draw calls (Galaxy Tab S6), <500
  low-end. re3 RenderWare measured ~660 calls/frame (RenderDoc).
- War Drum originals: SA mobile 25 FPS lock (XDA), DF Shield:
  30 target w/ >60ms hitches; car reflections the biggest cost.
- Follow plan: v3.96 interiors hidden, v3.98 sign planes
  973->425 calls, v3.99 exteriors culled >150m. Next by
  measurement: GLB lot clones + ped GLBs if calls stay >1500.

### PC-standard -> mobile conversion matrix (v4.00, 2026-12-11)
PC technique (2026 top) -> our mobile equivalent (executed/shipped):
- Lumen GI -> SSR half-res + HDR IBL sky (tevy equirects 42-120KB) + SSAO.
- RT reflections -> SSR pass (half-res) + envmap car paint.
- DLSS/FSR upscaling -> dynamic res cap: internal width <=1600px
  (_applyResScale, v4.00), quality presets 1.0-2.0 DPR, auto-res governor.
- Virtual shadow maps -> PCFSoft, 150m span, 1024-4096 by preset.
- Nanite -> meshopt-compressed GLBs + LOD2 shipping (LOD0 hero bases),
  three-mesh-bvh raycast acceleration, instanced dressing batches.
- Uncompressed textures -> KTX2 (tevy/basis), WebP (Grab/Mint re-encode),
  quantized glTF (3DAssets); loose JPGs are only 42-120KB sky equirects.
- Draw-call budgets -> Epic mobile ~700 / <500 low-end; classic GTA
  ~660/frame measured (re3). Our cuts: interiors hidden (v3.96), sign
  planes 973->425 (v3.98), exteriors culled >150m (v3.99).
Not feasible on this device class (documented): hardware RT, path
tracing, WebGPU compute passes at console fidelity — WebGL2 + the above
is the 2026 mobile ceiling we ship; re-measure FPS/calls per round.
- v4.04 governor v2: floor 0.35, 1s windows, 1.5s cooldown,
  proportional steps; shadow span 120m/far350 (DE-mobile refs).

### WebGPU evaluation (2026-12-11 research) — decision: STAY WebGLRenderer
- three.js manual: WebGLRenderer remains recommended for pure WebGL2
  apps; WebGPURenderer still experimental, missing features possible.
- Nov 2026 measured devlog (three r186, iPhone 15 Pro Max + M1/RTX):
  WebGPU GPU time better but CPU 1.5-2.4x classic, startup to first
  frame 6-13s (fallback up to 27s) vs 0.5-3.3s classic; draw counts
  ballooned (57k worst vs 489 classic) until meshes merged; fallback
  path slowest of all. Forum/GitHub #30560: per-object uniform buffers.
- Our scene is exactly the bad case: many objects, phone target,
  custom ShaderMaterials (sky) + onBeforeCompile-free but composer
  passes (SSR/SSAO/Bloom) that would need TSL rewrites.
- Decision: stay on WebGLRenderer (three 0.187.0 latest). Revisit when
  phone CPU/startup numbers catch classic (per devlog authors' plan).
