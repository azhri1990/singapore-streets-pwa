# Verification — fix-twa-assetlinks (2026-12-10)

Bug (found by premise check, not assumed): assetlinks fingerprint
`4A:F5:B0:A5:…:09:6E` ≠ APK signer `10:3E:DB:AE:…:AB:40`. Cause:
`android-app/build-apk.sh` auto-generated a new keystore
(`android-app/build/sg-streets.keystore`, created 2026-12-10 06:11:35,
alias `sg`) for the v2.16/code-117 APK built 06:11:36; assetlinks
untouched since 2026-12-09 carried the previous key. TWA verification
would have failed for this APK. twa-manifest.json also stale
(1.0/code 1, nonexistent `android-keystore` signing path).

## 1.1 Fix applied
- assetlinks fingerprint → `10:3E:DB:AE:83:3A:40:AC:98:54:18:77:E2:DF:3B:AE:8C:77:2A:6E:E4:F1:9A:46:D4:D9:98:3C:F2:E1:AB:40`
  (from `apksigner verify --print-certs`; package already matched).
- twa-manifest.json synced: appVersionCode 117, appVersion "2.16",
  signingKey `android-app/build/sg-streets.keystore` alias `sg`
  (matches build-apk.sh; file remains untracked as before).

## 1.2 Checker
- `tools/verify-twa-links.mjs`: apksigner digest + aapt2 package vs
  assetlinks; optional [apk] [assetlinks] args; SKIP+exit0 if APK absent.
- Pre-fix run reproduced the bug: exit 1 fingerprint mismatch.
  Post-fix: exit 0 `OK: assetlinks matches APK signer … package=com.singapurasia.streets`.

## 1.3 Gates
- Wired as `npm test` check 7 → PASS (`twa links: OK …`).
- Negative: tampered assetlinks copy (`00:11:22:33`) → exit 1 naming mismatch.
- Missing-APK arg → `SKIP`, exit 0.
- `npm run build` exit 0.

Deployment note: assetlinks only takes effect once the updated
`.well-known/assetlinks.json` is deployed to the hosting origin
(and the APK/keystore lifecycle stays: script reuses the existing
keystore, so the fingerprint is stable across rebuilds).
