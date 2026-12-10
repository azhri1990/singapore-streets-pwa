# code-hygiene — delta spec

## MODIFIED Requirements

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
