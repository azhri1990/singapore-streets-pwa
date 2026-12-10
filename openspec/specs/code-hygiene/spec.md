# code-hygiene Specification

## Purpose

TBD - created by archiving change remove-shadowed-duplicates. Update Purpose after archive.

## Requirements

### Requirement: No shadowed duplicate methods in touched classes
`EnhancedWantedSystem` SHALL define `getStars` exactly once, and
`MobileTouchSystem` SHALL define `handleTouchStart` exactly once — the
surviving definitions being the ones live today (the later definitions).

#### Scenario: Duplicates removed, live behavior preserved
- **WHEN** the shadowed first definitions are deleted
- **THEN** each class contains exactly one definition of the method
- **AND** `npm test` and `npm run build` pass unchanged

#### Scenario: Shadowed dpad logic is not silently lost
- **WHEN** the dead first `handleTouchStart` is removed
- **THEN** `verification.md` for this change records that its dpad-swipe
  logic was shadowed/abandoned, for possible deliberate revival later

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

### Requirement: No silently-dead modules
Every file under `src/` SHALL be either reachable from the entry graph or
explicitly inventoried (in verification docs / tracker) as an intentional
not-yet-wired integration. Unreferenced modules with no such record SHALL
be removed.

#### Scenario: Orphaned modules removed, intentional exception tracked
- **WHEN** the six unreferenced modules (BackgroundSync, InstallPrompt,
  Renderer, Sentry, MobileControls, MobileTuning) are deleted
- **THEN** a basename reference scan finds zero remaining refs to them
- **AND** the only zero-import file left on disk is MobileOptimization.js,
  recorded with a tracked wire-or-remove decision
- **AND** `npm test` and `npm run build` pass with the reachable-file
  count unchanged at 101

#### Scenario: Dormant MobileOptimization cluster inventoried, owner-decided
- **WHEN** the MobileOptimization wire-or-remove decision is evaluated
- **THEN** the full dormant cluster (MobileOptimization.js plus the 31
  files reachable only through it) is inventoried in the change's
  decision.md with wire-cost facts
- **AND** no cluster file is deleted or wired by that evaluation change;
  the decision stays tracked as an open follow-up bead for the owner

#### Scenario: Dormant cluster removed after decision default triggers
- **WHEN** the owner authorizes executing the recorded default (remove)
- **THEN** the 32 cluster files and every MobileOptimization reference
  in src/ are gone
- **AND** `npm test` and `npm run build` pass with the reachable-file
  count unchanged (102)

### Requirement: No shadowed duplicate methods in reachable graph
No class in any file reachable from `src/main.js` SHALL define the same
(kind, static, name) method more than once. The guard SHALL be enforced
by `tools/check-duplicate-methods.mjs` (acorn AST audit) wired into
`npm test`; a duplicate SHALL fail the test with file, class, method,
and both definition line numbers.

#### Scenario: Guard passes on the current graph and catches a fixture
- **WHEN** `node tools/check-duplicate-methods.mjs` runs on this repo
- **THEN** it exits 0 reporting 101 reachable files and 0 duplicate groups
- **AND** pointed at a fixture entry whose class defines a method twice,
  it exits 1 naming the file, class, method, and both lines
- **AND** `npm test` and `npm run build` pass

### Requirement: Console chatter gated at entry
`console.log` SHALL be suppressed by default at runtime via the Log
gate installed from `src/main.js`; `console.warn` and `console.error`
SHALL always pass through. Dev mode (`localStorage sg_dev_logs=1` or
`?dev=1` in the URL) SHALL restore log output. No existing call-site
shall be required to change.

#### Scenario: Gate behavior verified headlessly
- **WHEN** `installLogGate()` runs in a stubbed-global harness
- **THEN** `console.log` is a no-op by default and passes through in dev
  mode, while `console.warn`/`console.error` always pass through
- **AND** `npm test` and `npm run build` pass
