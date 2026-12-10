# Verification — align-assetlinks-copies (2026-12-10)

## Root cause found during this change (build-script keystore bug)
`android-app/build-apk.sh` line 23 does `rm -rf "$BUILD"` every run, and
the keystore lived at `$BUILD/sg-streets.keystore` — so the
`if [ ! -f "$KEYSTORE" ]` guard always regenerated a NEW keypair.
Evidence: APK signer digest changed between the 06:11 build
(`10:3E:DB:AE:…`, keystore created 06:11:35) and the 06:28 build
(`FA:2A:9B:2A:…`, keystore recreated 06:28:02). Beyond assetlinks, this
also breaks update installs between local builds (signer continuity).

Fix:
- Preserved the then-current key by copying
  `android-app/build/sg-streets.keystore` → `android-app/sg-streets.keystore`
  (gitignored) BEFORE the owner's next wipe could destroy it.
- `KEYSTORE="$SCRIPT_DIR/sg-streets.keystore"` in build-apk.sh (+ comment);
  `bash -n` OK. Full APK build deliberately NOT run by me (owner session
  actively building in this tree — shared BUILD dir races). Next owner
  build reuses the preserved key: signer stays `FA:2A:…:E0:DE`.
- twa-manifest.json signingKey path updated to the new location.

## 1.1 Assetlinks alignment
- Both `.well-known/assetlinks.json` and `public/.well-known/assetlinks.json`
  now list `[FA:2A:…:E0:DE (local stable key), 4A:F5:…:09:6E (CI persisted
  androidkeyalias)]`. Both fingerprints derived programmatically
  (apksigner digest; CI value read from the still-old public copy) —
  this also fixed a byte transposition (`E05B`→`5E0B`) in my first
  hand-typed checker constant.
- Assumption recorded: `4A:F5:…` is the CI secret keystore's fingerprint
  (CI regenerates its workspace copy from that key; secret inaccessible
  here). Listing an extra fingerprint is harmless if retired.

## 1.2 Checker
- Default run verifies BOTH copies (each: current digest + CI constant +
  package). Pre-fix dual run reproduced both failures exit 1;
  post-fix exit 0 naming both files.
- `npm test` check 7 PASS; tampered public copy (CI fp removed) exit 1;
  `npm run build` exit 0.
