# Tasks

- [x] 1.1 Update assetlinks fingerprint to current APK signer; sync twa-manifest.json version + signingKey to build script reality
- [x] 1.2 Add `tools/verify-twa-links.mjs` (apksigner + aapt2 compare, SKIP when APK absent, optional path args)
- [x] 1.3 Wire into `npm test` (check 7); verify pass + tampered-assetlinks negative exit 1 (depends on 1.1, 1.2)
