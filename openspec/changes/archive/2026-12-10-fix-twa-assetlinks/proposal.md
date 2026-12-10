# Change: fix TWA assetlinks fingerprint + guard it

## Why
Digital Asset Links verification would fail for the current APK:
- `.well-known/assetlinks.json` fingerprint (untouched since 2026-12-09):
  `4A:F5:B0:A5:…:09:6E`
- Actual APK signer SHA-256 (`apksigner verify --print-certs` on
  `singapore-streets.apk` v2.16/code 117, built 2026-12-10 06:11):
  `10:3E:DB:AE:…:AB:40`
Cause: `android-app/build-apk.sh` auto-generated a NEW keystore
(`android-app/build/sg-streets.keystore`, created 06:11:35 today, alias
`sg`) during today's build; assetlinks still lists the previous key.
`twa-manifest.json` is likewise stale (version 1.0/code 1, signingKey
pointing at a nonexistent `android-keystore`).

## What Changes
- Update assetlinks `sha256_cert_fingerprints` to the current APK signer
  digest (package_name already matches: com.singapurasia.streets).
- Sync `twa-manifest.json`: appVersionCode/appVersion from APK badging,
  signingKey path/alias to the build script's keystore.
- New `tools/verify-twa-links.mjs`: compares assetlinks fingerprint +
  package against `apksigner`/`aapt2` output for the APK
  (SKIP-exit-0 when no APK present). Wired into `npm test` as check 7.

## Impact
- Modified: `.well-known/assetlinks.json`, `twa-manifest.json`,
  `test-integration.js`. New: `tools/verify-twa-links.mjs`.
- No `src/` changes. Gates: checker pass, tampered-assetlinks negative
  exit 1, `npm test` + `npm run build` pass.
