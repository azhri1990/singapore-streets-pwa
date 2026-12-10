# code-hygiene — delta spec

## MODIFIED Requirements

### Requirement: Declared dependencies are used
Every package in `dependencies` SHALL be referenced by at least one real
import (static or dynamic) in `src/`, `index.html`, or build config.
`optimizeDeps.include` SHALL list only packages in `dependencies` that are
actually imported. A dependency with zero references outside
`package.json` anywhere in the repo corpus (src/, index.html,
vite.config.js, android-app/, tools/, .github/, test scripts) SHALL fail
`npm test`.

#### Scenario: Unused physics/animation deps pruned
- **WHEN** `cannon-es` and `gsap` are removed from package.json and
  optimizeDeps
- **THEN** grep for both names in src/, public/, index.html, and
  vite.config.js finds no imports (comment mentions in src/ may remain)
- **AND** `npm test` and `npm run build` pass unchanged

#### Scenario: Unused build/tooling deps pruned and guarded
- **WHEN** `apk-builder-web`, `node-apk-builder`, and
  `three-gpu-pathtracer` are removed from package.json
- **THEN** each remaining dependency has at least one reference outside
  package.json in the repo corpus, enforced by `npm test`
- **AND** `npm test` and `npm run build` pass unchanged
