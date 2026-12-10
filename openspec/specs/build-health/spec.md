# build-health Specification

## Purpose

TBD - created by archiving change verify-build-health. Update Purpose after archive.

## Requirements

### Requirement: Build passes
The project SHALL build successfully with `npm run build`.

#### Scenario: Clean build
- **WHEN** `npm run build` runs
- **THEN** it exits 0 and produces `dist/index.html`

### Requirement: Dist assets resolve
Every asset referenced by the built output SHALL exist on disk.

#### Scenario: Missing asset is caught
- **WHEN** `node tools/verify-dist-assets.mjs` runs against `dist/`
- **THEN** it exits 0 only if all `index.html` src/href refs, manifest icons,
  and service-worker precache entries resolve; otherwise it exits 1 listing
  each missing path

### Requirement: Verification is recorded, not remembered
Results SHALL be written to `verification.md` in this change folder with the
exact commands, exit codes, and counts.

#### Scenario: Results recorded after checks run
- **WHEN** the build and asset checks have run
- **THEN** `verification.md` exists in the change folder listing each
  command, its exit code, and the asset-ref count

### Requirement: Entry chunk under warning limit
The built entry chunk SHALL be under 1000 kB (no chunk-size warning), by
placing `src/systems/GTAExpansionSystem.js` in its own manual chunk named
`expansion`. No chunk SHALL exceed the limit, and the build SHALL NOT emit
circular-dependency warnings between chunks.

#### Scenario: Split build is clean
- **WHEN** `npm run build` runs with the expansion manual chunk
- **THEN** exit is 0, an `expansion-*.js` chunk exists, the `index-*.js`
  chunk is under 1000 kB, and no >1000 kB or circular warnings appear

#### Scenario: Split output still serves and validates
- **WHEN** `npm test` runs and the preview server serves the build
- **THEN** dist asset validation passes (16 refs) and `/` plus every
  emitted chunk URL return HTTP 200

### Requirement: TWA asset links match the APK signer
`tools/verify-twa-links.mjs` (wired into `npm test`, SKIP-exit-0 with no
APK) SHALL verify both repo assetlinks copies list the current APK
signer digest, the CI persisted fingerprint, and the matching package.

#### Scenario: Links verified against the built APK
- **WHEN** `node tools/verify-twa-links.mjs` runs with the current APK
- **THEN** it exits 0 only if assetlinks contains the apksigner SHA-256
  digest and the aapt2 package name
- **AND** a tampered assetlinks copy (wrong fingerprint) exits 1
- **AND** `npm test` and `npm run build` pass

#### Scenario: Both copies list both fingerprints
- **WHEN** the checker runs with default paths and a present APK
- **THEN** each of the root and public assetlinks copies contains the
  current APK signer digest AND the CI persisted fingerprint
- **AND** a tampered public copy (missing either fingerprint) exits 1

### Requirement: Single canonical service worker
There SHALL be exactly one service-worker source, `public/sw.js`; no
`sw.js` SHALL exist at the repository root. The built `dist/sw.js` SHALL
be byte-identical to `public/sw.js` (Vite public-dir copy), enforced by
`tools/verify-dist-assets.mjs` under `npm test`.

#### Scenario: Unified SW ships in dist
- **WHEN** `npm run build` runs after unification
- **THEN** `dist/sw.js` equals `public/sw.js`, contains the network-first
  navigation handler and `singapore-streets-v4-offline` cache name, and
  `npm test` passes with all dist refs resolving

### Requirement: Workflow actions on supported runtimes
Workflow action pins in `.github/workflows/*.yml` SHALL NOT use versions
targeting the deprecated Node.js 20 runtime. In particular
`actions/upload-artifact` SHALL be v7 or newer.

#### Scenario: No Node 20 deprecation annotation
- **WHEN** the Build Singapore Streets APK workflow runs on a push to main
- **THEN** it completes successfully
- **AND** its annotations contain no Node.js 20 deprecation warning for
  upload-artifact

### Requirement: Single version source across build lines
The versionName SHALL be derived from exactly one source:
`android-app/build-apk.sh` `--version-name`. CI SHALL NOT hardcode a
versionName literal nor use a bare `github.run_number` as
appVersionCode; its code SHALL be `local_code * 1000 + (run_number %
1000)` so CI builds always exceed the local build of the same release.
`tools/verify-twa-links.mjs` SHALL fail on drift from this rule.

#### Scenario: CI derives version from build-apk.sh
- **WHEN** `node tools/verify-twa-links.mjs` runs
- **THEN** it exits 0 only if apk-build.yml reads versionName from
  build-apk.sh and computes code as local*1000 + run%1000
- **AND** a workflow copy with hardcoded versionName/integer code exits 1
- **AND** `npm test` and `npm run build` pass
