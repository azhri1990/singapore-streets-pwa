# Store Compliance Checklist — Singapore Streets (Phase 6, 2026-12-16)

Status basis: v4.361 APK (46,544,093 B, 323 entries, versionCode 661,
minSdk 24 / targetSdk 35) + knowledge of the current tree. Items marked
`[verify]` need a fresh check at submission time (store policies drift).

## Producer Sign-Off (Phase Gate Record)

- **Phase 4 (Alpha) → Phase 5 (Beta):** feature-lock posture held
  through the v4.349–v4.361 slice work (ENG/ART/DESIGN/AUDIO audits);
  advances before 2026-12-16 were inferred from continuation.
- **Phase 5 (Beta) → Phase 6 — EXPLICITLY SIGNED OFF by the producer
  on 2026-12-16** (questionnaire answer: "Sign off Phase 5").
  Basis: v4.361 shipped + verified headless (unit 182/182, build +
  APK exit 0, integration PASS 4.361/code 661, console probe CLEAN,
  4/4 CI success, remote HEAD `bb042f3` verified, APK SHA-256
  `fa48e95c…e5b` hash-matched to `~/storage/shared/Download/`; refreshed same day to `d1dbe80e…7695` to include `privacy.html` in-app — same version 4.361/661, same signer cert); superseded by 4.364/664 `48d94443…e180` (graphics improvements + offline boot check, same signer), then 4.365/665 `de87318e…5166`, then 4.366/666 `2e8b843f…5432` (side jobs), then 4.367/667 `1ca6f0b1…74b2` (impound), then 4.368/668 `68653bd9…67f6` (driving school), then 4.369/669 `612d91e0…3741` (jetpack), then 4.370/670 `3b22e660…f088` (Turf Club + hydraulics), then 4.371/671 `d3179940…888f` (flight school), then 4.372/672 `93bcfc59…7bf2` (collectible sets), then 4.373/673 `8a6967c3…a47a` (burglary), then 4.374/674 `d89bbd56…4963` (girlfriends), then 4.375/675 `a6ea51c4…f61f` (BMX + triathlon), then 4.376/676 `bf4cc73f…38d3` (contact-shadow shader fix, aim layer, story 6-10), then 4.377/677 `ff6a3dde…bc42` (idle breathing + landing squash), then 4.378/678 `f1fdf0fd…8fec` (bus/garbage/tow side jobs), then 4.379/679 `06f88e8e…5a07` (turn lean), then 4.380/680 `90759766…8600` (save round-trip hardening), then 4.381/681 `796114bb…62c9` (r187 API guard), then 4.382/682 `8e93f66f…44ec` (Activities app), then 4.383/683 `7f768f85…8d3b` (device-bench reporting), then 4.384/684 `d21558fa…384a` (perf auto-report), then 4.385/685 `d981a661…038e` (vehicle-part merge), then 4.389/689 `9b7a9e00…1391` (detail LOD + consequence continuity + back-invoked callback), then 4.391/691 `6f04b902…07a3` (traffic radius cap + combo timing), then 4.393/693 `ddc8d71a…73a9` (cutscene camera + NPC idle variety), then 4.394/694 `d0feed11…646e` (story chapter scenes), then 4.395/695 `1627a7bd…f1f7` (shared shop geometries), then 4.396/696 `657f9574…33a6` (lowrider bounce competition), then 4.398/698 `fd1a058d…6609` (place bets + chapter progression), then 4.399/699 `655340d2…72f2` (save-schema migration), then 4.402/702 `48f9e164…99f6` (chapter lock UI, vehicle hint, hidden-mesh skip), then 4.404/704 `55bb433c…c95b` (update/render split), then 4.405/705 `2709b7e1…f0ba` (GL renderer), then 4.406/706 `63cd9557…90ac` (split accumulation fix; same signer), then 4.408/708 `01b2cb76…570c` (character recolor path + hero face; same signer), then 4.410/710 `4a26799e…d25c` (clothing-mesh path + averaged cost split; same signer), then 4.413/713 `254bfb8f…d1d7` (hero walker + limb repair, gang limbs, HUD refresh; same signer), then 4.417/717 `749107aa…8c31` (build-identifying reports, Oracle review fixes, customization gating; same signer), then 4.418/718 `9dd243b0…5db6` (courier job, gym stats, car export yard, trucking/valet; same signer), then 4.419/719 `8168f958…3eb1` (stadium events + Blood Bowl, photo mode + filters, saves/cheats/drift, wake lock + haptics, traffic perf; same signer), then 4.420/720 `058c9a40…6d3c` (live Singapore weather, bike school, 30-car export, story 11-12, perf-breakdown toggle; same signer), then 4.421/721 `e03c622c…8c3e` (stunt jumps + vehicle air physics, PSI haze, in-app live-weather toggle; same signer), then 4.422/722 `81ac7fed…d25f` (landing impact, master audio limiter, live traffic density; same signer), then 4.423/723 `c22cc32c…5208` (post-finale story arc, multiple race courses, rubber-banded rival; same signer), then 4.424/724 `936994c0…75ca` (drift save hitch fix, adjustable HUD size, five city jobs; same signer), then 4.425/725 `d1908d3c…bc92` (basketball court, six race courses, mission rank, speedtrap, limiter tune; same signer), then 4.426/726 `9b042d60…ee70` (escalations, collider heights + ledge queries, merge audit; same signer), then 4.427/727 `00250577…9a0a` (roof mantle + player.game fix, Sifu aging, high-contrast HUD; same signer), then 4.428/728 `68b15560…521f` (colorblind markers, combat styles/flow finisher, living world, disguise/hacking panels, chained climbing, interrogations; same signer), then 4.429/729 `e9372556…b87d` (execution tiers, per-style move table, environmental finishers; same signer), then 4.430/730 `1c3ab695…f151` (evasive dive, climb/descend state; same signer), then 4.431/731 `2f0d6c98…9e07` (procedural dive pose; same signer), then 4.432/732 `1059175c…9fec` (a11y live-region notifications, PWA update prompt; same signer), then 4.433/733 `fa56692e…75b1` (ledge hang + shimmy; same signer), then 4.434/734 `653b4668…9a66` (wall-run; same signer), then 4.435/735 `2af0799d…0f3a` (one finisher per takedown; same signer), then 4.436/736 `77a85850…3136` (three save slots; same signer), then 4.437/737 `eb98bf5f…88c3` (composite movement pose; same signer), then 4.438/738 `8b09186c…afa4` (four-attribute progression; same signer), then 4.439/739 `8d8f7a9b…2a00` (disguise heat decay; same signer), then 4.440/740 `7e250afc…1819` (vehicle weapon storage; same signer), then 4.441/741 `7afddbcd…14ee` (bowling minigame; same signer), then 4.442/742 `ca312ffd…2dcc` (aging health-ceiling fix; same signer), then 4.443/743 `e8fbd627…bbb8` (impact camera shake; same signer), then 4.444/744 `1d3fa3f8…9bf8` (hit shake + karaoke minigame; same signer), then 4.445/745 `ef93cd59…dfff` (concealment + pursuit breakers; same signer), then 4.446/746 `feed61de…f395` (pool hall minigame; same signer).
- **Primaries cadence (same sign-off):** wire dated Singapore
  primaries as they land (DOS Nov CPI 23 Dec, LTA COE 23 Dec, CAAS
  Changi ~27 Dec, TEL5 26 Dec) — see `STORE-LIVEOPS.md`.
- **Still open (not waived by sign-off):** 60 FPS flagship proof on
  flagship-class hardware + driving-state measurement (Dec 16
  attempts invalidated by on-device tooling instability — Gate 5 row);
  iOS spike decision. (CDN manifest, AAB packaging, privacy URL,
  adb self-connect, 20-min soak stability, and resolution-setting
  mapping below all closed 2026-12-16.)

### Resolution / quality mapping (closed Dec 16)

In-game Settings → GRAPHICS "Render Scale" (0.50–1.50×, step 0.05)
caps the pixel ratio directly (`min(panel DPR, slider)` when applied
from Settings); tiers come from
`QualityManager.PRESETS` + `detectQuality()` (precedence: `?q=` URL
override > saved choice > auto-detect):

| Tier | Auto-select rule | Preset DPR | Internal-width cap | FPS cap | LOD dist | Shadows/AA/PBR/particles |
|---|---|---|---|---|---|---|
| low | no WebGL2, or deviceMemory < 2 GB | 1.0 | 1024 px | 30 | 50 | off/off/off/off |
| mid | low-end (RAM<3 GB, ≤4 cores, or mobile DPR<2); any non-flagship phone | 1.5 | 1600 px | 30 | 100 | on/on/on/on |
| high | desktop-class, or phone with ≥8 cores + ≥8 GB RAM | 2.0 | 2560 px | 30 | 200 | on/on/on/on |
| ultra | manual/`?q=` only (never auto on mobile) | 2.0 | 2560 px | 60 | 200 | on (4096 maps)/on/on/on |

All tiers direct-render (no post chain); the dynamic-res governor
sheds DPR first to hold the cap. Preset pixel ratio =
`min(preset DPR, panel DPR, width-cap ratio)` in
`QualityManager.applyPreset` (floor 0.5).
Observed on MTN-NX1 (Gate 5 device): auto-tier **low** (LOW badge).

## Google Play (primary target)

| Requirement | Status | Evidence |
|---|---|---|
| Target API 35 (Android 15) | OK | `aapt2 dump badging`: targetSdkVersion 35 |
| 64-bit native libs | N/A | Pure WebView shell; no native `.so` — Play requires 64-bit only when native code is shipped `[verify: policy still N/A for pure-WebView]` |
| Permissions declared & justified | OK (3 only) | INTERNET, ACCESS_NETWORK_STATE, VIBRATE (haptic feedback on crashes, checkpoints, payouts); no others |
| Data safety section | DRAFT READY | `STORE-LISTING.md` holds the console-ready answers: data collected = none; data shared = none; encrypted in transit = HTTPS; user-initiated fetches (public stats, optional Spotify SDK, optional mod packs, CDN models SHA-256-verified). Paste into Play Console / App Store privacy labels at submission |
| Privacy policy URL | OK (published) | `public/privacy.html` ships in `dist/` via the Pages workflow; live at `https://azhri1990.github.io/singapore-streets-pwa/privacy.html` (verified HTTP 200 after deploy). Covers: no collection/accounts/analytics, HTTPS public-stats fetches, optional Spotify SDK + mod-pack fetches (user-initiated), on-device saves/PIN, the 3 permissions |
| Content rating (IARC) | TODO | Open-world driving, mild violence (wanted/police systems), no gambling content. Expect PEGI 12 / ESRB Teen territory `[verify questionnaire at submission]` |
| Ads declaration | N/A | No ads SDK linked |
| Families policy | N/A | Not targeting children (rated content) |
| Signing | OK | R8 release build, signer cert MD5 `c0cfd967e1ab05531a4eec3ad469280e` (SHA-256 `fa2a9b2a…c3e0de`; corrected 2026-12-16 — earlier `53a04916…` pin was stale, cert verified identical on shipped + fresh APKs); keystore `android-app/sg-streets.keystore` gitignored (`*.keystore`), persistent since 2026-12-10 so update continuity holds; Play App Signing enrollment at submission |
| On-device Gate 5 evidence | PARTIAL PASS | 2026-12-16 via same-device `adb connect 127.0.0.1:5555` (pre-authorized keypair, shell uid): fresh 4.361/661 APK `pm install -r` Success. 2.5-min run: PSS 185 MB → 240 MB, p50 14 ms. **20-min soak (09:49–10:09, 19 samples):** PSS stable 490–500 MB ×10 min (no leak), ended 601 MB in-soak / 686 MB final (budget <2.0 GB PASS); CPU frame p50 26–27 ms sustained (~37 FPS median, clears 30 FPS low/mid budget) with GPU p50 8–11 ms (GPU not bottleneck) — 60 FPS flagship claim NOT proven on this device under load/attract-HUD; battery 59%→55%, 41–44 °C, skin 40.0 °C, no thermal shutdown. Evidence `~/gate5-evidence-20261216-094242/SUMMARY.md` (+`soak20.log`), runner `tools/gate5-soak.sh`. **Post-fix 4.362 (resize-recursion RangeError flood fixed — `boundResize`↔`RealisticGraphics.resize()` dispatch cycle; v3 windows INVALID for this reason):** HOME→refocus verified clean on-device (no overlay; pre-fix flooded); walking window (foreground ITER1–8, LOW tier): CPU p50 40 ms (~25 FPS median walking), GPU p50 sentinel invalid (late system-overlay intrusion + camera-in-foliage), PSS 361 MB, thermals clean. 60 FPS flagship claim remains NOT proven (device auto-tier LOW — flagship proof needs flagship hardware); driving-state measurement still owed (blind vehicle entry not achieved). AAB `99510cae…9dfa` validate clean. **Driving-state attempts (Dec 16 night, debuggable test build + CDP, pinned high+60):** authentic vehicle entry proven (vehicle HUD evidence in SUMMARY dir), but no valid FPS window — CDP screenshot stall, DevTools/evaluate hangs under keyguard/visibility churn, repeated process restarts (v2–v4, logs in SUMMARY). Driving FPS remains unmeasured (needs a human-driven session); flagship proof needs flagship hardware (mobile tiers cap 30 by design; adaptive governor sheds tier when FPS <55% of cap). Zero-frame pinned windows root-caused Dec 17: secure-keyguard auto-lock (~1 min unattended) visibility-pauses the game — swipe/`wm dismiss-keyguard` cannot unlock a secure lock; measurement needs device unlocked+awake with a human present. Human-driven window Dec 17 went unused (Termux foreground in all captures); headless CDP driving also starved (llvmpipe streaming wave) — active-harness driving closed as non-viable here |
| AAB for Play | OK (built) | `build-apk.sh --aab` emits `base.aab` (44 MB) via bundletool 1.18.3: proto-format relink (`aapt2 link --proto-format`, bundle-layout single base module) + `build-bundle` + `validate` clean, manifest 661/4.361 verified via `dump manifest`. Local `.apks` generation is blocked on-device (bundletool's embedded glibc aapt2 cannot run on Termux) — Play App Signing generates split APKs server-side at upload, which is the store path. Keystore password stays out of the bundle (AAB uploaded unsigned, signed by Play) |
| Feature graphic 1024×500 | OK | `store-assets/feature-graphic-1024x500.png` |
| Screenshots (min 2 phone) | OK | 4 store screenshots, all refreshed 2026-12-16 post-intro via passive headless capture (`tools/store-shot.mjs`: navigate → silent wait → one evaluate → settle → pause → capture; active harness starves on llvmpipe). 1280×720 `?q=mid` daytime: HUD (CBD vantage, σ41.1 vs stale 17.9), phone + SGData panels verified rendered (right-third diff vs HUD 48.2/84.2). Fog/skywall frames rejected during vetting. Title shot refreshed same day earlier |
| App icon 512×512 | OK | 512² + 192² adaptive/maskable icons shipped |
| Short + full description | DRAFT READY | `STORE-LISTING.md`: short (≤80 chars) + full descriptions from COMPARISON.md positioning (mobile-first SG open world, no sign-in, no ads) plus IARC rating basis |
| Release notes | TODO per release | COMPARISON.md changelog is the source |

## Apple App Store (not submitted - decided 2026-12-18: iOS is PWA-only)

Decision: no App Store listing. iOS ships as the installable PWA (Safari
"Add to Home Screen"); see `IOS-DISTRIBUTION.md`. The rows below are kept
for the record in case this is ever revisited.

| Requirement | Status | Evidence |
|---|---|---|
| iOS build (Capacitor/Xcode) | NOT PLANNED | Decision 2026-12-18: PWA only, no wrapper |
| App Store Connect metadata | N/A | No App Store submission |
| Guideline 4.2 (minimum functionality) | N/A | Would apply only to a wrapper; the PWA is not listed. Background in `IOS-DISTRIBUTION.md` |
| Guideline 5.2.3 (web content) | OK by design | Game content is bundled; no hot-loaded executable code (CSP forbids eval; mod packs are data-only). Online statistics endpoints are content, not code |
| Export compliance (ITSAppUsesNonExemptEncryption) | TODO | Declare exempt if only standard HTTPS — set at build time |

## Privacy & Security Posture (both stores)

- No accounts, no sign-in anywhere; the only credential in-app is the
  user-set Adult PIN (local, hashed) — nothing leaves the device.
- All hardcoded endpoints are HTTPS; cleartext HTTP is permitted only
  for user-selected playlist streams (documented v0.91 playback fix).
- CSP in `index.html` forbids inline scripts and JS `eval` (KTX2 Basis
  transcoder allowed via `wasm-unsafe-eval`); mod packs are validated
  data manifests — no code execution path.
- No analytics/ads SDKs linked; no device identifiers requested;
  permissions limited to INTERNET + ACCESS_NETWORK_STATE + VIBRATE (haptics).

## Submission Blockers (in order)

1. **AAB packaging** for Play (`build-apk.sh` variant) — small, do first.
2. ~~**Privacy policy URL**~~ ✅ published (GitHub Pages `/privacy.html`,
   verified live); data-safety / privacy-label declarations remain for
   the submission console.
3. **Refreshed screenshots** post-intro (`tools/store-shot.mjs` passive path; promote only vetted frames over the Dec-15 HUD/phone/SGData set).
4. **IARC/age-rating questionnaires** + descriptions.
5. **iOS spike decision** (Capacitor wrap) — separate gate, needs explicit go.
6. **CDN district chunking** — plan in `STORE-CDN-PLAN.md`, Gates 1–5
   DONE (split APK measured 16,171,310 B; on-device soak PASS incl.
   cache persistence; host must send CORS `*`); remaining: host Split
   B packs + set `SG_CDN_BASE` if the split variant ships.
   Live-ops cadence (release mechanics, dated primaries pipeline,
   rollback) in `STORE-LIVEOPS.md`.

## Addendum — facts from docs/STORE_COMPLIANCE.md (kept, Phase 6 prep 2026-12-15)

The older `docs/STORE_COMPLIANCE.md` remains the build-facts source of
truth; this checklist is the submission-facing view. Facts recorded
there that must survive into the store declarations:

- Build facts: package `com.singapurasia.streets`, landscape
  singleTask activity, `allowBackup=false`, `glEsVersion 0x00020000`
  not required, minSdk 24 / targetSdk 35 / compileSdk 35.
- **Optional network use (data-safety relevant):** Spotify Web
  Playback SDK (`sdk.scdn.co`) only if the user connects Spotify
  (token stays on-device); community mod packs fetched from
  `raw.githubusercontent.com` only when the user installs a pack
  in-game. Declare both as user-initiated; still "no data shared".
- Listing drafts: short description "Open-world Singapore streets
  action in your browser. Drive, work, explore."; target audience
  13+ (not Families — police-chase combat); expected rating basis:
  cartoon/action violence, mild language via NPC dialogue, no
  gambling, no uncontrolled user chat.
- Update channels: APK sideload + Play via signed AAB (manual
  uploads); PWA via service-worker cache version in `public/sw.js`;
  CDN chunking per `STORE-CDN-PLAN.md` (supersedes the older
  "models ship in APK" note with a measured split — LOD2 fleet
  39.1 MB of the 55.8 MB model total).
- Compliance notes: audio contexts resume on user gesture only; CSP
  forbids eval except documented exceptions (`wasm-unsafe-eval`,
  Basis transcoder, blob: fetches for KTX2/GLTF); no IAP/ads — no
  billing policy exposure.

## Pre-Submission Gate (must all hold)

- `npm run test:unit` 309/309 (includes the strict live-data suite), `npm test` integration PASS, `npm run build` OK.
- APK/AAB signer MD5 unchanged; `aapt2 dump badging` shows code/name/min/target
  as intended; SHA-256 recorded in this file (COMPARISON.md covers older builds).
  Re-verified 2026-12-24 for the 4.451 release: APK 46,613,844 B,
  SHA-256 `26d0829155e9e2f41885c9df8bf19aec17c49425881221f49fda02c7c7582b5b`,
  versionCode 751 / versionName 4.451, minSdk 24 / targetSdk 35, signer cert
  SHA-256 `fa2a9b2a…e0de` (unchanged from 4.413); AAB `base.aab` 46,078,871 B,
  SHA-256 `8648b0c079f73abaa1fd77d10b3681338bd803d52c109c11da00b57e43866f58`
  (unsigned bundle, Play App Signing signs at upload; supersedes the 4.446
  APK/AAB hashes recorded in COMPARISON.md history).
  Re-verified 2026-12-24 for the 4.452 release: APK 46,613,844 B,
  SHA-256 `e4b9008df6f46d94d6219186a9734a8c71f48018d7e28fe9a29e846155f1991c`,
  versionCode 752 / versionName 4.452, minSdk 24 / targetSdk 35, signer cert
  SHA-256 `fa2a9b2a…e0de` (unchanged from 4.413); AAB `base.aab` 46,078,878 B,
  SHA-256 `6bbc2d8e0e3d7e303e68bb31a0181e580255fe9183cda69bee3b427543ceb2b2`
  (unsigned bundle, Play App Signing signs at upload; supersedes the 4.451
  APK/AAB hashes recorded above).
  Re-verified 2026-12-24 for the 4.453 release: APK 46,617,939 B,
  SHA-256 `dc9ef6b2c95993a7b64f495716278622f4a810fd6c5d187439d0407cea742980`,
  versionCode 753 / versionName 4.453, minSdk 24 / targetSdk 35, signer cert
  SHA-256 `fa2a9b2a…e0de` (unchanged from 4.413); AAB `base.aab` 46,079,046 B,
  SHA-256 `6756371e7b650bdb6d84879fc83f56fe460f469ac56af3925aae234d4483c193`
  (unsigned bundle, Play App Signing signs at upload; supersedes the 4.452
  APK/AAB hashes recorded above).
- Console probe CLEAN (`tools/console-probe.mjs --strict`, re-run 2026-12-17:
  0 gating console/network findings).
- PWA boots offline after one controlled load (`tools/offline-check.mjs` →
  PASS, 2026-12-18: SW registered+controlling, network cut, reload boots).
  Required since iOS is PWA-only (no App Store wrapper).
- On-device smoke on at least one real phone (Phase 5 follow-up).
