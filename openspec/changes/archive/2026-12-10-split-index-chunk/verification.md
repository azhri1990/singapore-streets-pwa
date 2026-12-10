# Verification — split-index-chunk (2026-12-10)

Candidate measurement (before formalizing; each variant built for real,
config restored between):
- Baseline: index 1,017.91 kB (warning), no expansion chunk.
- V1 expansion-only: index 691.50 kB, expansion 341.22 kB, no warnings.
- V2 world+ui: index 974.25 kB — rejected (fragile ~26 kB headroom).

## 1.1 Config
- `vite.config.js` manualChunks += `expansion: ['./src/systems/GTAExpansionSystem.js']`.

## 1.2 Build
- `npm run build` exit 0. Chunks: index 691.50 kB (gzip 212.71),
  expansion 341.22 kB (gzip 81.83), three 582.57, systems 56.84,
  bvh 48.97, combat 20.72, controls 12.16, core 5.34.
- No >1000 kB warning; no circular-dependency warnings in build log.
- Chunk graph check: expansion chunk imports ONLY from `./three-*.js`
  (acyclic — it does not import back from index).

## 1.3 Serving
- `npm test` PASS (dist refs now 17: the expansion chunk joined
  index.html's refs automatically).
- `vite preview` on 127.0.0.1:4174: `/` 200 (8,016 B);
  all 8 chunk URLs referenced by index.html returned 200 with byte sizes
  matching the build listing. Preview stopped after the check.

## Residual risk (recorded honestly)
No browser-execution test: headless WebGL in this environment is wedged
(per DIAGNOSTICS.md since v1.96), so runtime behavior is verified by
static chunk-graph inspection (acyclic, expansion ← three only) plus
serving checks, not by launching the game. On-device WebView check
remains the owner's smoke step, as with previous versions.
