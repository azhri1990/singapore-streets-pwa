# Change: single version source for local + CI builds

## Why
Version truth is split (bead 96z):
- Local `android-app/build-apk.sh:36`: manually bumped
  `--version-code 237 --version-name "3.36"` (owner bumps every release).
- CI `.github/workflows/apk-build.yml` heredoc: `appVersionCode =
  github.run_number`, `appVersionName` hardcoded `"1.0"`.
Disjoint spaces: a CI build can carry a LOWER versionCode than an
installed local build (Android rejects as downgrade on update), and
CI versionName never advances. TSC: root `twa-manifest.json` is an
untracked generated artifact, permanently stale (last synced 117/2.16).

## What Changes
- CI heredoc derives both values from build-apk.sh:
  - `APP_VERSION_NAME` = the `--version-name` string in build-apk.sh
  - `APP_VERSION_CODE` = `local_code * 1000 + (run_number % 1000)`
    (monotonically above the local code of the same release)
- Delete root `twa-manifest.json` (generated artifact; CI and
  Bubblewrap regenerate it; nothing in-repo consumes the root copy —
  verified by grep).
- `tools/verify-twa-links.mjs`: fail if the CI heredoc still contains a
  hardcoded versionName literal or bare `github.run_number` code
  (regression guard).

## Impact
- Modified: `.github/workflows/apk-build.yml`,
  `tools/verify-twa-links.mjs`.
- Deleted: `twa-manifest.json` (untracked; nothing to recover — regen
  on demand).
- Gates: checker pass (incl. new drift guard), tampered-workflow
  negative exit 1, `npm test` + build pass, CI Build APK success.
