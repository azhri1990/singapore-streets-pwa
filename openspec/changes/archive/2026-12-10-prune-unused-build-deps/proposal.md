# Change: prune unused build/tooling dependencies

## Why
Declared-deps audit (2026-12-10) over src/, index.html, vite.config.js,
android-app/, tools/, .github/, package.json, test-integration.js:
- `apk-builder-web`: ONLY hit is package.json itself. No code, shell,
  workflow, or doc references it (APK builds use build-apk.sh aapt2/
  apksigner and CI Bubblewrap — neither invokes it).
- `node-apk-builder`: same — package.json only.
- `three-gpu-pathtracer`: package.json only. Its bundle chunks were
  already removed as dead code (DIAGNOSTICS.md:112 — "biggest audit
  win", APK 858KB→518KB) but the dependency declaration was left behind.
`three` (84 hits) and `three-mesh-bvh` (import + chunks) are genuinely used.

## What Changes
- Remove the 3 unused deps from package.json; regenerate lockfile.
- Strengthen the existing "Declared dependencies are used" gate in
  `test-integration.js`: additionally fail if a dep has ZERO references
  outside package.json across the scanned corpus (catches tooling deps
  this time; spec scenario already named imports — extend audit corpus
  in the check).

## Impact
- Modified: `package.json`, `package-lock.json`, `test-integration.js`.
- No `src/` changes. Gates: `npm test` + build pass; deps = 2 (three,
  three-mesh-bvh).
