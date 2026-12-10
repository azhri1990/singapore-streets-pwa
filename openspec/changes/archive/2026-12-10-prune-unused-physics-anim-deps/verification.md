# Verification — prune-unused-physics-anim-deps (2026-12-10)

Premise sweep (before any edit):
- `gsap`: string occurred ONLY in vite.config.js optimizeDeps.include.
- `cannon-es`: two comments (EnhancedVehiclePhysics.js:7,
  RagdollSystem.js:4), one joke string ("Soap cannon deployed"), config line.
  Zero static/dynamic imports, zero HTML usage (grep over src/, public/,
  index.html, vite.config.js, sw.js).

## 1.1 optimizeDeps
- `vite.config.js`: include now `['three', 'three-mesh-bvh']`.

## 1.2 package.json + lockfile
- Dependencies now 5: apk-builder-web, node-apk-builder, three,
  three-gpu-pathtracer, three-mesh-bvh.
- `npm install --package-lock-only --ignore-scripts` exit 0; lock diff
  removes both `node_modules/cannon-es` and `node_modules/gsap` entries
  cleanly (also adds previously-missing `xatlas-web` peer entry — lock was
  stale there). No mass churn (21-line diff vs HEAD).
- node_modules untouched (pruned on next full install).

## 1.3 Gates
- Refs after: `gsap` 0 hits in src/public/index.html/vite.config.js/package.json;
  `cannon-es` only the two pre-existing comments.
- `npm test` PASS (101-file graph, 5 deps, 16 dist refs OK).
- `npm run build` exit 0 in 8.70s (pre-existing chunk-size warning only).
