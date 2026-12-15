# Store Compliance Checklist — Singapore Streets (Phase 6 prep)

_Generated 2026-12-15 from repo facts (android-app/AndroidManifest.xml,
android-app/build-apk.sh, public/manifest.json). Update on each release._

## Build facts (verified)

| Item | Value | Source |
|---|---|---|
| Package | `com.singapurasia.streets` | AndroidManifest.xml |
| Version | 4.348 (build 648) | package.json / build-apk.sh |
| minSdk / targetSdk / compileSdk | 24 / 35 / 35 (Android 7 → 15) | build-apk.sh (`--min-sdk-version 24 --target-sdk-version 35`) |
| APK size | ~44.7 MB (budget < 200 MB ✓) | singapore-streets.apk |
| Permissions | `INTERNET`, `ACCESS_NETWORK_STATE` only | AndroidManifest.xml |
| OpenGL ES feature | `glEsVersion 0x00020000`, not required | AndroidManifest.xml |
| Backup | `allowBackup=false` | AndroidManifest.xml |
| Orientation | Landscape, singleTask activity | AndroidManifest.xml |
| Signing | `android-app/sg-streets.keystore` (local, not in repo) | build-apk.sh |

## Google Play — Data safety (self-assessment)

- **Data collected off-device:** None by default. No accounts, no analytics,
  no ads SDKs. Game saves/settings are on-device (`localStorage`).
- **Optional network use (user-initiated only):**
  - Spotify Web Playback SDK (`sdk.scdn.co`) — only if the user connects
    Spotify; access token stays in on-device localStorage.
  - Community mod packs fetched from `raw.githubusercontent.com` — only
    when the user installs a pack in-game.
- **Data shared:** None. **Tracking:** None. **Ads:** None.
- Encryption in transit: HTTPS/WSS only for the above (CSP-enforced).

## Google Play — Listing assets

- [x] App icon 512×512 (`public/icon-512.png`, maskable) + 192×192
- [x] Feature graphic 1024×500 (`store-assets/feature-graphic-1024x500.png`)
- [x] Screenshots 1280×720 ×4 (`store-assets/screenshots/`) — refresh after intro era
- [ ] Short description (≤80 chars) — draft: "Open-world Singapore streets action in your browser. Drive, work, explore."
- [ ] Full description — draft from COMPARISON.md feature list
- [ ] Content rating questionnaire (expected: cartoon/action violence, mild language via NPC dialogue; no gambling, no user-generated uncontrolled chat)
- [ ] Target audience: 13+ (not Families program — contains police-chase combat)

## iOS (App Store) — gaps

- [ ] No iOS build exists (Android APK + PWA only). iOS path = PWA add-to-home
      or a future Capacitor/wrapped build; App Privacy labels would mirror
      the Play data-safety above (no collection).
- [ ] WebGL/WebView perf on iOS Safari untested — device-matrix item for Phase 5.

## Update & live-ops delivery plan

- APK sideload + Play via signed AAB (keystore above; uploads manual)
- PWA updates via service-worker cache version (`public/sw.js` CACHE_NAME per release)
- CDN asset chunking: NOT implemented — models (47.6 MB) ship inside the APK;
  chunked on-demand district packs are a Phase 6+ option if size grows

## Known compliance notes

- `audio`/`video` autoplay: audio contexts resume on user gesture only.
- CSP forbids eval except documented exceptions (`wasm-unsafe-eval`,
  Basis transcoder `unsafe-eval`, blob: fetches for KTX2/GLTF).
- No in-app purchases, no ads — no billing/UM policy exposure.
