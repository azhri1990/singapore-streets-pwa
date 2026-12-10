# code-hygiene — delta spec

## ADDED Requirements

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
