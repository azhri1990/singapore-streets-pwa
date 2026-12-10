# build-health — delta spec

## ADDED Requirements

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
