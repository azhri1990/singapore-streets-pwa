# Change: split GTAExpansionSystem into its own chunk

## Why
The entry chunk `index` builds at 1,017.91 kB, exceeding the configured
1000 kB chunk-size warning limit. Measurement (reachable-graph, raw):
`src/systems/GTAExpansionSystem.js` alone is 470.4 KiB of raw source —
the largest single file — currently bundled into `index`.

Candidate splits measured against the real build (2026-12-10):
- V1 `expansion: [GTAExpansionSystem.js]`: index 691.50 kB,
  expansion chunk 341.22 kB, no circular-dependency warnings.
- V2 `world` + `ui` chunks: index 974.25 kB — under the limit but with
  only ~26 kB headroom; rejected as fragile.

## What Changes
- `vite.config.js`: add `expansion: ['./src/systems/GTAExpansionSystem.js']`
  to `rollupOptions.output.manualChunks`.
- No source changes.

## Impact
- Modified: `vite.config.js` only (plus dist/ output, gitignored).
- Gates: build emits no >1000 kB chunk warning and no circular-chunk
  warnings; `npm test` passes; preview serves index + all chunks 200.
