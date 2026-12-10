# code-hygiene — delta spec

## ADDED Requirements

### Requirement: Declared dependencies are used
Every package in `dependencies` SHALL be referenced by at least one real
import (static or dynamic) in `src/`, `index.html`, or build config.
`optimizeDeps.include` SHALL list only packages in `dependencies` that are
actually imported.

#### Scenario: Unused physics/animation deps pruned
- **WHEN** `cannon-es` and `gsap` are removed from package.json and
  optimizeDeps
- **THEN** grep for both names in src/, public/, index.html, and
  vite.config.js finds no imports (comment mentions in src/ may remain)
- **AND** `npm test` and `npm run build` pass unchanged
