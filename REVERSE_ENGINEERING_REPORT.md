# Reverse Engineering Report — GTA: San Andreas (ziurmods repack) + GTA VI references

Date: 2026-12-09 · Analyst build: v1.16 Singapore Streets consumer
Scope/legal: structure/metadata analysis of an APK installed on the analyst's own
device. No game assets/code were extracted into this repository. Key-file hashes
below are identifiers for comparison only.

## 1. Artifact identity (ziurmods repack)

| Item | Value |
|---|---|
| Path | `/data/app/~~cs9BvuSu3Gfspfqt7dwlGg==/com.ziurmods.gtasa-sciAS9FBqOgJkir6aZZoPA==/base.apk` |
| Size | 2,646,568,938 bytes (2.65 GB) |
| Whole-APK SHA-256 | `14d08c494b524fbffe65b14be1bc082a55f79ea1c2e3b8403224dbb12c787b38` |
| Package | `com.ziurmods.gtasa` (NOT Rockstar's `com.rockstargames.gtasa`) |
| versionName / versionCode | `2.11.277` / `3782367` (official latest: 2.11.311) |
| minSdk / targetSdk / compileSdk | 24 / 29 / 34 |
| Signature | v1 JAR only (`ANDROID.RSA`), signer = public AOSP test key, cert SHA-256 `a40da80a59d170caa950cf15c18c454d47a39b26989d8b640ecd745ba71bf5dc` |
| Entries | 1,294 files, 2.49 GB uncompressed |

Key entry hashes (SHA-256, first 16 hex shown in chat; full manifest generated during analysis):

| Entry | Size | SHA-256 (prefix) |
|---|---|---|
| `AndroidManifest.xml` | 21,284 | `3f10c385cb08d89f…` |
| `classes.dex` | 7,692,064 | `6bbb636368438d63…` |
| `classes2.dex` | 5,477,616 | `d5c109693a7213c8…` |
| `classes3.dex` | 284,388 | `3eec93f338100ece…` |
| `lib/arm64-v8a/libGame.so` | 8,863,264 | `f8f169add68200a2…` |
| `lib/arm64-v8a/libZIUR_SIMPLE.so` | 1,060,168 | `6d200020d8b308f3…` |
| `assets/texdb/gta3.img` | 283,521,024 | `103902ea06b479b1…` |
| `assets/data/gta.dat` | 3,630 | `f4e88bae7e42ff46…` |
| `assets/data/handling.cfg` | 64,016 | `a5ef88e13ae32fa3…` |

### Port lineage (public record)

- GTA SA Mobile was ported by War Drum Studios (later Grove Street Games) on
  RenderWare: iOS 12 Dec 2013, Android 19 Dec 2013, Windows UWP 2014.
- The Xbox 360 "HD" release was in turn a port of that mobile version
  (Digital Foundry), which is why mobile-era assets look familiar elsewhere.
- The Definitive Edition (2021+) is a separate UE4 rebuild (see the appendix).

These public facts are consistent with everything measured in sections 1-5:
RenderWare data pipeline, mobile texture DBs and the thin platform glue.

## 2. Manifest (aapt2 xmltree)

- Launcher chain: `com.rockstargames.gtasa.GameActivity` (10-line Kotlin stub) →
  `GameActivityBase` (306 lines decompiled; `oswrapper_release`, Kotlin metadata mv 1.9),
  plus `rockstarmobile.ui.FlutterScreenHost` / `BrowserScreen` (Flutter UI layer).
- Activities (8): GameActivity, AppCompatActivity stub, FlutterScreenHost, BrowserScreen,
  2× Billing proxy, GMS, Play-Core dialog.
- Services (10): `uk.lgl.modmenu.FloatingModMenuService` (mod overlay), Firebase messaging,
  Play AssetPack extraction, Sentry.
- Providers (4): `rockstarmobile.Provider`, AndroidX startup, 2× Sentry.
- Notable permissions: `SYSTEM_ALERT_WINDOW` (mod overlay), `READ_MEDIA_AUDIO`,
  `FOREGROUND_SERVICE_DATA_SYNC`, `CHECK_LICENSE` + `BILLING` (inherited Rockstar code),
  `POST_NOTIFICATIONS`, AD_ID.

## 3. DEX decompilation (jadx 1.5.7, Java 21)

| Dex | Classes | Java files out | Jadx errors |
|---|---|---|---|
| `classes.dex` | 2,466 | 4,168 (incl. inner/synthetic) | 13 |
| `classes2.dex` | 1,746 | 2,493 | 70 |
| `classes3.dex` | 4 | 9 | 0 |

- `classes.dex`: official glue — `com.rockstargames.oswrapper` (39 files: GameView/Input/
  Movie/Playlist/Splash handlers, services interfaces), `System.loadLibrary("Game")`.
- `classes2.dex`: Flutter bridge + `rockstarmobile` (268 classes: GCConfig, GCAudioLogic…).
- `classes3.dex`: injected mod menu only — `uk.lgl.MainActivity` (`System.loadLibrary("ZIUR_SIMPLE")`),
  `FloatingModMenuService` (1,512 lines decompiled; `native String[] getFeatureList()` —
  feature labels are built in native code, not present as plain strings).

## 4. Native libraries

### `libGame.so` (ziurmods build) vs official `libGTASA.so`
| | Official (per gtasa-android-matching `orig/originals.txt` + `docs/binaries.md`) | This repack |
|---|---|---|
| arm64 size | 49,784,160 bytes, SHA-256 `12527bfd…` | 8,863,264 bytes, SHA-256 `f8f169ad…` |
| armv7 size | 62,578,488 bytes, SHA-256 `798751ae…` | none (arm64 only) |
| Compiler | Android Clang 5.0.300080, NDK r15c (NVIDIA NVPACK), GCC 4.9 binutils, system libstdc++ | Android Clang **12.0.8** / LLD 12.0.8 (`.comment`), kernel API note = 28 |
| Debug info | DWARF v4 complete (715 CUs: 537 game + 174 RWMBR + 4 glue; ~540k subprogram DIEs) | **No DWARF sections** (0 `.debug_*`), no `.symtab` |
| Symbols | unstripped `.symtab` + `.dynsym` | `.dynsym` only: **22,259 defined exports**, 15,935 demangled containing `::` |
| Deps | libSCAnd (Social Club), libOpenAL64 (18 MB), libOpenSLES, libstdc++ | libopenal.so, libVendor_mpg123.so, libEGL/GLESv2/android/log/dl/m/c |
| Build ID | — | `5ea50358b6ef88a72385e557f4f5fd5852baf90f` |

Conclusion: the repack's engine is a **recompiled, DWARF-stripped rebuild**
(Clang 12, Social Club removed, libraries renamed) — functionally the same
RenderWare Mobile (RWMBR/OpenGL ES 2) engine, **not** a byte-identical copy of
Rockstar's binary. Size delta (≈49.8 MB → 8.9 MB) is consistent with removing
~40 MB of DWARF + separate OpenAL/Social-Club libs.

Top symbol classes in `libGame.so` (demangled, defined exports):
CVehicle 225 · CTheScripts 168 · CPed 160 · CStreaming 159 · CPostEffects 146 ·
CCarCtrl 138 · CCamera 135 · CAEVehicleAudioEntity 120 · CAutomobile 119 ·
CPad 118 · CWorld 106 · CCheat 106 · CVisibilityPlugins 105 · CPopulation 102 ·
CTimeCycle 93 · CStats 92 · CVehicleModelInfo 90 · CPathFind 88 · CAudioEngine 88 ·
CWaterLevel 83 · CPlayerPed 79 · CRadar 75 · CCutsceneMgr 76 · CHud 68 · CTouchInterface 66.

### `libZIUR_SIMPLE.so` (1.01 MB)
LGL-team floating mod menu. JNI: `FloatingModMenuService_{getFeatureList, isGameLibLoaded,
setHeadingText, setTitleText, Icon, IconWebViewData}`, `Preferences_Changes`.
Trainer dir: `/sdcard/ZiurTrainer/SA` (`customskin.txt`). DT_NEEDED: log/android/GLESv2/c/m/dl
(no direct libGame dependency — hooks at runtime).

## 5. Data pipeline (how the world is assembled)

`assets/data/gta.dat` is the load manifest; its own comment states the order:
**“Load IDEs first, then the models and after that the IPLs.”**

1. IMG archives: `carrec.img` (vehicle path recording), `script.img` (SCM bytecode;
   `scriptps3.img`/`scriptv1.img` variants, same size, different CRCs), `cutscene.img`
2. IDEs (object definitions) by zone: generic → `la/*` (Los Santos) → `sf/*` (San Fierro)
   → `vegas/*` → `country/*` → `interior/*` (incl. `savehous`)
3. IPLs (placements), collision (`vehicles.col`, `weapons.col`), occlusion/cull files,
   `paths4.ipl`, track files

Text configs inherited from PC (headers intact): `handling.cfg` (516 lines, vehicle
physics, “Bill Henderson, 1999”), `weapon.dat` (171 lines), `popcycle.dat` (126 KB
pedestrian populations), `timecyc.dat` (weather/lighting), `pedstats.dat`,
`shopping.dat`, `clothes.dat`, `carmods.dat`, AI decision trees
(`decision/allowed/*.ped`: cop, gangmbr, m_plyr, m_norm…).

Model ID ranges (`default.ide`): peds 0–129, vehicles 400–799, weapons 830–869,
cutscene heads 870–874.

**Textures:** per-database bundles in `assets/texdb/` — `gta3` (468 MB),
`gta_int` (122 MB), menu/mobile/player/cutscene/txd. Each holds `.txt`
(texture property list; `gta3.txt` = 12,448 entries), `.toc` (offset table),
`.dat` payloads **in three encodings simultaneously** (`.etc.`, `.dxt.`, `.pvr.`),
`.tmb` thumbnails. Official builds deliver these via OBBs; this repack embeds
everything in the base APK.

**Audio:** `.osw` banks + `.idx` indexes. SFX: `spc_ga` 342 MB, `spc_na` 133 MB,
`spc_pa`, `spc_ea`, `spc_fa`, `script.osw` 95 MB, `genrl`, `feet`, `pain_a`.
Streams: 15 station/cutscene banks (`aa, adverts, ambience, beats, ch, co, cr,
cutscene, ds, hc, mh, mr, nj, re, rg, tk`).

**Animations:** `anim.img` (10 MB, IFP), `cuts.img` (258 MB cutscene anims).

## 6. GTA VI (black-box only — no binary exists publicly)

Console-only (PS5/Xbox Series, released 19 Nov 2026). Public reverse-engineering
sources: Digital Foundry capture analysis (Aug–Nov 2026), Rockstar/newsroom docs,
community mapping (GTADB). Findings used as design reference only:
- Evolved RAGE; locked 30 fps; RT GI + RT reflections (all platforms), RT shadows
  (PS5 Pro only); 1440p internal (spatial upscale / PSSR); strand hair on all NPCs;
  volumetric clouds + localized weather; first full PBR materials; accessible interiors.
- Leonida: 6 regions / 5 counties, ~83–125 km² land (community-measured, Rockstar
  says “twice GTA V”), fog-of-war map cleared by flying.
- Systems: dual protagonists Jason/Lucia with switching, Criminal Profile
  (Professional→Irredeemable), witness/heat-based wanted (6 stars + description
  heat; Pay 'n' Spray only clears the vehicle clue), limited loadout
  (2 handguns + 2 long guns, trunk storage), phone economy (BuckMe/WAiNK/RydeMe/
  Scooter Bros/Real Estate), staged robbery progression by chapter.

## 7. Mapping to Singapore Streets

| GTA concept | Our implementation |
|---|---|
| CTheScripts / SCM missions | `MissionSystem` campaign + 5 story chapters |
| Heat/witness wanted (VI) | `EnhancedWantedSystem` (heat + witnessing) + police pursuit cars |
| Criminal Profile (VI) | `GTAVISystems.CriminalProfile` (tier-gated Focus, surrender/bust rules) |
| WAiNK car scan (VI) | phone WAiNK app: locks/alarms/trackers/value |
| BuckMe / Scooter Bros / Real Estate (VI) | phone apps in `GTAVISystems` |
| Shop robberies (VI) | expansion shops + rob/mask/CCTV outcomes |
| CStreaming / texture DBs (SA) | `ProceduralTextures` (canvas tiles, no downloads) |
| CPathFind | `NPCPathfinding` A* (bounds + axis + 0-score bugs fixed) |
| CTimeCycle | atmosphere + GraphicsUpgrade day cycle + Classic Lighting toggle |
| Mobile touch widgets (SA) | `MobileGTAControls` (dynamic joystick, split driving layout) |
| Definitive: GPS route / weapon wheel / resolution slider / cloud save | minimap GPS line, radial wheel, res-scale persistence, save export/import |

*Method note:* analysis was static/metadata-level (zip inventory, aapt2 manifest,
jadx decompile, readelf/nm on extracted-to-tmp libs). No code or assets from either
game were copied into this repository; Singapore Streets' texture/model/codebase
remains original.

## Appendix: GTA SA Definitive Edition (UE4) — public RE corpus findings

Source: `RAZORRZR0/GTASA-DE-Android-ModLoader` (MIT), `docs/` (2,090 lines),
derived from the real `com.rockstargames.gtasa.de` **1.87.0** binary. The binary
itself is not on this device (paid Play app, not installed); these are the
published resolved facts:

- Engine: **Unreal Engine 4** (project `Gameface`), main lib `libUE4.so` (~193 MB),
  Flutter launcher shell (`libflutter`/`libapp`) like the original port; Netflix SKU
  (`com.netflix.NGP.GTASanAndreasDefinitiveEdition`) ships base 183 MB + `obbassets`
  split 983 MB. Data lives in private `/files/UE4Game/Gameface/…` with
  `Engine/Content/Paks/~mods/` mount point for pak mods.
- **No byte signatures needed** (arm64_map.md): all 15 probed functions are exported
  in `libUE4.so` dynsym. Resolved vaddrs include `UObject::ProcessEvent` 0x67a758c
  (vtable +0x220), `UClass::FindFunctionByName` 0x6605cb0, `CObject::SetIsStatic`
  0x5586f64, `CEntity::UpdateRwMatrix` 0x5437e68 (×100.0f RW→UE scale),
  `CPhysical::ProcessCollision` 0x5479c24, `CModelInfo::GetColModel` 0x556c7bc
  (`ms_modelInfoPtrs` at 0xad272a8), `FName::GetEntry` 0x64f4510 (NamePoolData at
  0xaf39800), `GUObjectArray` 0xaf558e8. 38/44 offset/vtable rows resolved.
- Injection model (for reference): AML loader + `Boot.start()` called from
  `GameActivity` static init right after `loadLibrary("UE4")`; mods in
  `assets/gtade/mods/`, copied to app data on first start. PC↔Android share logic
  but separate compiles (MSVC x64 vs clang arm64) — no byte signatures carry over.
- MP/anti-tamper note: sideloaded repacks observed with injected
  `libNotnolib.so`/`libaaaaaaaa.so` (likely signature-kill/license bypass) —
  caution: only trust Play-installed copies for analysis.
- UE reflection layout (from disassembly): `UStruct.SuperStruct` +0x40,
  `Children` +0x48, `ChildProperties` +0x50, `PropertiesSize` +0x58;
  `FField.Next` +0x20, `NamePrivate` +0x28; `FProperty.Offset_Internal` +0x4C,
  sizeof(FProperty)=0x78. `UStruct::FindPropertyByName` exported @0x670b530.
- Morphe patch ecosystem for DE 1.87.0 (public): AML mod loader, CLEO Android
  (CLEO 2.0.1 port, touch opcodes), pakloader (mounts user `.pak` from
  `Android/data/<pkg>/paks/` above game paks), PropFix (RW-style prop physics),
  ProjectPropsDE, loading-music port; classic SA gets loader+60 FPS unlock packs.
- Free legitimate install route: the **Netflix SKU**
  (`com.netflix.NGP.GTASanAndreasDefinitiveEdition`, base 183 MB + `obbassets`
  split 983 MB, arm64-only, minSdk 30) — installable at no extra cost with an
  active Netflix subscription (Netflix app is installed on this device).
  After any Play/Netflix install, `tools/re_apk.sh <package>` runs the full
  byte pipeline (hash manifest, jadx, nm/readelf) on the genuine binary.


## Appendix: Definitive Edition UE SDK class inventory

Source: `LemonHaze420/GTA-TDE-UE4-SDK` (`sa_sdk_lib/SDK`, 1,242 generated files
across ~310 UE modules) — GTA-specific classes extracted by name:

`AGTAAOSkeletalProxy`, `AGTAActor`, `AGTABlendableSKActor`, `AGTABloodPool`, `AGTABloodyFootprints`, `AGTAClutterActor`, `AGTACustomEntity`, `AGTACustomEntitySM`, `AGTADecalHelper`, `AGTAEnvEffect`, `AGTAEnvLightingVolumeGrid`, `AGTAExplosion`, `AGTAFire`, `AGTAGameMode`, `AGTAGrassExcluder`, `AGTAGrassProxy`, `AGTAHUD`, `AGTAHeightFog`, `AGTAJetpack`, `AGTALevelScriptActor`, `AGTALightBase`, `AGTALightTriggerVolume`, `AGTALightingProbe`, `AGTAMarkerActor`, `AGTAPathfindVisualization`, `AGTAPathfindVizRaw`, `AGTAPlayerActor`, `AGTAPlayerController`, `AGTAPointLight`, `AGTAPostLightReplacer`, `AGTAPostProcessVolume`, `AGTARTCapture`, `AGTARTCaptureBase`, `AGTARadar`, `AGTARectLight`, `AGTARoadSign`, `AGTARopes`, `AGTASKActor`, `AGTASKProxyActor`, `AGTASMActor`, `AGTAScalability`, `AGTASkidmarks`, `AGTASkyOcclusionOverride`, `AGTASpotLight`, `AGTAStaticMeshActor`, `AGTATargetHalo`, `AGTATimeOfDay`, `AGTAUpgradePart`, `AGTAVehicle`, `AGTAVehicleCinematic`, `AGTAVertexLightSphere`, `AGTAVertexSettingsOverride`, `AGTAVolumetricCloud`, `AGTAWater`, `AGTAWeapon`, `AGTAWindowLight`, `AGTAWindowLights`, `AGTAWorldBoundsExtender`, `AGTAWorldSettings`, `UGTAActivityManager`, `UGTAAssetProcessor`, `UGTAAudioComponent`, `UGTABounceFloor`, `UGTACarRecordings`, `UGTACheatManager`, `UGTACinematicDB`, `UGTAClothingTable`, `UGTAClutterGrassType`, `UGTACollisionCache`, `UGTACollisionData`, `UGTACollisionDataCollection`, `UGTAColorScale`, `UGTACoronaComponent`, `UGTAEffectLibrary`, `UGTAFidelityOption`, `UGTAFireTopology`, `UGTAFixToWaterPlane`, `UGTAFollowTerrainVelocity`, `UGTAGameEngine`, `UGTAHaptics`, `UGTAIFPFileContainer`, `UGTAImageDecorator`, `UGTAImageDecorator_Base_C`, `UGTALegalImageDecorator_C`, `UGTALightingProbeComponent`, `UGTAMainMenuUITemplate`, `UGTAMaterialData`, `UGTAOptionsList`, `UGTAParticleAddColor`, `UGTAParticleInitialLocationScale`, `UGTAParticleRotationOverLife`, `UGTAParticleWind`, `UGTAPathfindNodes`, `UGTAPerParticleSpawn`, `UGTAPoseableComponent`, `UGTAPoseableMeshComponent_BlendTarget`, `UGTARadioStream`, `UGTAScalableRichTextBlock`, `UGTASceneCaptureComponent2D`, `UGTASceneCaptureComponentCube`, `UGTASceneProbeListing`, `UGTASingleton`, `UGTASkeletalComponent`, `UGTASkeletalUserData`, `UGTASocialClub`, `UGTASoundBank`, `UGTASoundPak`, `UGTASoundWaveProcedural`, `UGTATerrainDB`, `UGTATexLookup`, `UGTATrafficLightCache`, `UGTAUE4MapCache`, `UGTAVehicleColorDB`, `UGTAVehicleUserData`, `UGTAViewportClient`, `UGTAWorldComposition`

## Appendix 2: Definitive Edition — measured from the genuine Netflix SKU binary (1.86)

Obtained via APKMirror (signature-verified): base APK 216,691,176 bytes bundle
760,098,000 bytes total. Signer `CN=PPD Builder, O=Netflix, Inc.`
SHA-256 `363863596ea99241eb71b1a985553aa604de3ea3c5f0c546742390e682164e6b`
(+ Google source stamp `3257d599…`). Package `com.netflix.NGP.GTASanAndreasDefinitiveEdition`,
version `1.86.44544238`, minSdk 30 / targetSdk 33, arm64-v8a only, ASTC.

Base APK (943 entries, 208 MB): `libUE4.so` 172.14 MB (ELF64, **282,359 dynsym
exports**, no DWARF; `.comment`: main objects Clang 14.0.6/LLD 14 + older
Clang 9/6/3.8 third-party objects), `libsqlcipher.so`, `libcrashpad_handler.so`,
`libbacktrace-native.so`, `libc++_shared.so`, `libplaycore.so`,
`libtry-alloc-lib.so`; 3 dex (8.4 + 7.1 + 6.5 MB) jadx-decompiled to
3,327 + 4,758 + 2,776 Java files. DT_NEEDED of libUE4: GLESv3, EGL, OpenSLES,
playcore, c++_shared, z/log/dl/m/c/android.

Measured symbol addresses in this build (vs public 1.87.0 map — all present,
shifted): GUObjectArray 0xb210658, ProcessEvent 0x6a44f64,
FindFunctionByName 0x68a38d0, FindPropertyByName 0x69a9108,
FName::GetEntry 0x6791d24, CEntity::UpdateRwMatrix 0x56a983c,
CObject::SetIsStatic 0x57f9460, CObject::ObjectDamage 0x57f6eb8,
CPhysical::ProcessCollision 0x56eb5f8, CModelInfo::GetColModel 0x57decb8.

Asset-pack split (`split_obbassets.apk`, 763 MB) contains a single disguised
OBB (`assets/main.obb.png`, 763,010,418 bytes) holding:
- `Gameface/Content/Paks/pakchunk0-Android_ASTC.pak` (612,492,740 B) and
  `pakchunk1-Android_ASTC.pak` (23,387,354 B) — **UE pak version 11**
  (footer magic 0x5A6F12E1 found 204 bytes from EOF; index hash present)
- `GooglePAD-Manifest.txt` listing 45 chunk segment entries (`pakchunk0_s1…s45`)
- Credits movie `GTA_SA_CREDITS_FINAL_1920x1080.mp4` (119 MB) + Rockstar stinger
- RAGE bridge metadata: `rageunreal/{gta3,gtasa,gtavc}/metadata.dat` (~2 MB each)

Note: only the Netflix 1.86 build was measured; Rockstar's 1.87.0 Play build
(addresses in the public corpus above) differs in layout/version. No game
assets were copied into this repository — inventory/metadata only.
