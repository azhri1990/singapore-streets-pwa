# build-health — delta spec

## ADDED Requirements

### Requirement: Single canonical service worker
There SHALL be exactly one service-worker source, `public/sw.js`; no
`sw.js` SHALL exist at the repository root. The built `dist/sw.js` SHALL
be byte-identical to `public/sw.js` (Vite public-dir copy), enforced by
`tools/verify-dist-assets.mjs` under `npm test`.

#### Scenario: Unified SW ships in dist
- **WHEN** `npm run build` runs after unification
- **THEN** `dist/sw.js` equals `public/sw.js`, contains the network-first
  navigation handler and `singapore-streets-v4-offline` cache name, and
  `npm test` passes with all dist refs resolving
