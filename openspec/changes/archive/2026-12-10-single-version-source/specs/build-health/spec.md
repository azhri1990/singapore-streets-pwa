# build-health — delta spec

## ADDED Requirements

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
