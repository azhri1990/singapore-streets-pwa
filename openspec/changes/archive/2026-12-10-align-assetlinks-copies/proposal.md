# Change: align both assetlinks copies with both signing fingerprints

## Why
Two signing lines exist and produce APKs users may install:
1. **Local** `android-app/build-apk.sh` — keystore
   `android-app/build/sg-streets.keystore` (alias `sg`, created
   2026-12-10), fingerprint `10:3E:DB:AE:…:AB:40`.
2. **CI** `.github/workflows/apk-build.yml` (Bubblewrap) — persisted
   secret keystore `twa/android-keystore` (alias `androidkeyalias`),
   fingerprint `4A:F5:B0:A5:…:09:6E` (the value previously in both repo
   assetlinks copies; CI regenerates its workspace copy from this key
   at runtime). If the secret is absent CI generates an ephemeral key
   whose APKs cannot verify against any static list — already warned
   in-workflow.

The previous change updated only the root `.well-known/assetlinks.json`
to the local fingerprint, leaving `public/.well-known/assetlinks.json`
with only the CI fingerprint. Deployment sources differ (Pages root vs
vite `public/` → `dist/.well-known/` in release.yml), so either copy
may be the served one — and each single-fingerprint copy fails the
other signing line. Digital Asset Links allows multiple fingerprints;
listing both in both copies verifies both lines.

## What Changes
- Root and public assetlinks: `sha256_cert_fingerprints` =
  [local sg `10:3E:…`, CI persisted `4A:F5:…`] (order immaterial).
- `tools/verify-twa-links.mjs`: by default verifies BOTH repo copies —
  each must contain the current APK signer digest, the CI fingerprint
  constant, and the matching package name. Single-file arg override
  retained for negative tests. SKIP-exit-0 when APK absent (unchanged).

## Impact
- Modified: `.well-known/assetlinks.json`,
  `public/.well-known/assetlinks.json`, `tools/verify-twa-links.mjs`.
- Assumption recorded: `4A:F5:…` is the CI persisted key's fingerprint
  (strong circumstantial evidence; secret itself is inaccessible here).
  Listing an extra fingerprint is harmless if that key is retired.
- Gates: checker pass, tampered-public-copy negative exit 1,
  `npm test` + build pass.

> **Correction during execution (2026-12-10):** the local fingerprint
> above (`10:3E:…`, 06:11 build) was already stale by execution time —
> the build script wiped its own keystore dir each run, generating a
> new key at 06:28 (`FA:2A:…`). Root-cause fix + key preservation in
> `verification.md`; final assetlinks list `[FA:2A:…, 4A:F5:…]`.
