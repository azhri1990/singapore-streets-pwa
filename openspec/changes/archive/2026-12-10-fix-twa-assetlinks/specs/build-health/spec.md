# build-health — delta spec

## ADDED Requirements

### Requirement: TWA asset links match the APK signer
When `singapore-streets.apk` is present, `.well-known/assetlinks.json`
SHALL list the APK's signing-certificate SHA-256 fingerprint and its
package name SHALL equal the APK package from `aapt2 dump badging`.
`tools/verify-twa-links.mjs` SHALL enforce this and be wired into
`npm test`; when the APK is absent it SHALL report SKIP and exit 0.

#### Scenario: Links verified against the built APK
- **WHEN** `node tools/verify-twa-links.mjs` runs with the current APK
- **THEN** it exits 0 only if assetlinks contains the apksigner SHA-256
  digest and the aapt2 package name
- **AND** a tampered assetlinks copy (wrong fingerprint) exits 1
- **AND** `npm test` and `npm run build` pass
