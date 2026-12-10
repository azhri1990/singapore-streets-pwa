# Tasks

- [x] 1.0 Root-cause: preserve current keystore outside `rm -rf $BUILD`; point `KEYSTORE` at `android-app/sg-streets.keystore` in build-apk.sh
- [x] 1.1 Set both assetlinks copies to [local sg fingerprint, CI persisted fingerprint]
- [x] 1.2 Extend checker: default verifies BOTH copies contain current APK digest + CI fingerprint constant + package match
- [x] 1.3 Verify: checker pass; tampered public copy exit 1; `npm test` + build pass (depends on 1.1, 1.2)
