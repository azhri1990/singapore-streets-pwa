# Verification — prune-unused-build-deps (2026-12-10)

Premise (corpus grep over src/, index.html, vite.config.js, android-app/,
tools/, .github/, package.json, test-integration.js):
- apk-builder-web: 1 hit (package.json only)
- node-apk-builder: 1 hit (package.json only)
- three-gpu-pathtracer: 1 hit (package.json only); chunks already removed
  as dead code per DIAGNOSTICS.md:112, declaration left behind
- three: 84 hits · three-mesh-bvh: import + chunk config — genuinely used
- Declared vs installed versions matched for all 5 before pruning.

## 1.1 Removal
- Deps now exactly 2: three ^0.187.0, three-mesh-bvh ^0.9.18.
- Lock regenerated (exit 0): the two apk-builder packages' large
  transitive subtree dropped — lock entries 62 total (incl. acorn+vite
  devDeps), verified no leftover apk-builder/pathtracer/bubblewrap entries.
- `npm ci --dry-run --ignore-scripts` succeeds against the new lock
  (would remove 327 stale packages from the current node_modules).

## 1.2 Gate strengthening
- test-integration.js check 4 now also fails any dep with zero references
  outside package.json across the repo corpus (excl. node_modules/, dist/,
  openspec/, lockfile). This catches tooling deps, not just imports.

## 1.3 Gates
- `npm test` PASS: "dependencies: 2 declared, all referenced".
- `npm run build` exit 0. Reachable graph unchanged (101).
