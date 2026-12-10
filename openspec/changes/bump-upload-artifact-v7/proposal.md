# Change: bump actions/upload-artifact v4 -> v7

## Why
CI on the merged Dependabot tree warns: "Node.js 20 is deprecated. The
following actions target Node.js 20 but are being forced to run on
Node.js 24: actions/upload-artifact@v4". v4 is the last workflow action
still on the deprecated runtime (all others bumped in the Dependabot
clearance). v7.0.2 release notes: ESM upgrade + opt-in direct uploads;
existing inputs unchanged (archive defaults to zip), so `name`/`path`/
`if-no-files-found`/`retention-days` usages are drop-in compatible.

## What Changes
- `.github/workflows/apk-build.yml`: both `actions/upload-artifact@v4`
  pins -> `@v7` (APK upload + first-run keystore export).

## Impact
- Modified: `.github/workflows/apk-build.yml` only (local owner edits to
  this file preserved — two-line change).
- Gates: push triggers Build APK run; must succeed with no Node20
  deprecation annotation for upload-artifact.
