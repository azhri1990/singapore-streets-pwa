# Verification — single-version-source (2026-12-10)

## 1.1 CI derivation
- apk-build.yml heredoc now: LOCAL_CODE + APP_VERSION_NAME sed-derived
  from android-app/build-apk.sh; APP_VERSION_CODE = LOCAL*1000 + run%1000.
- Local shell proof: run 41 -> name 3.36, code 237041.
- CI proof (run 48512091265 @ f194a0e): generated twa-manifest shows
  `"appVersionCode": 237181` (local 237, run 181) — derivation live.

## 1.2 Root manifest + guard
- Root twa-manifest.json deleted (consumerless; CI writes twa/ copy).
- verify-twa-links.mjs guard: hardcoded APP_VERSION_NAME literal,
  bare run_number code, or missing LOCAL_CODE derivation all exit 1.
  Tampered-workflow negative verified exit 1.

## 1.3 Gates
- Checker real pass exit 0; npm test PASS; npm run build exit 0.
- CI Build APK run 48512091265 completed/success (watch exit 0).
