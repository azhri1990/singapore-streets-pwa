# build-health — delta spec

## MODIFIED Requirements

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
