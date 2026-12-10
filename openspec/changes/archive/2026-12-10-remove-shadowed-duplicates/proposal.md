# Change: remove shadowed duplicate methods

## Why
DIAGNOSTICS.md (v1.18) flagged two duplicate method definitions. In a JS
class the later definition wins, so the first copies are dead code that
misleads readers (and tooling):
- `EnhancedWantedSystem.getStars` — defined twice with identical logic
  (lines 86 and 331). The line-331 copy carries a note that a recursive
  duplicate there was already replaced in the working tree.
- `MobileTouchSystem.handleTouchStart` — defined twice with DIFFERENT
  bodies (lines 242 and 315). The live body (315) handles zone buttons;
  the shadowed body (242) holds dpad-swipe logic and even recurses into
  itself. Removing the shadowed copy preserves current behavior exactly;
  its dpad logic is recorded in verification.md in case it is ever
  deliberately revived.

## What Changes
- Delete the first (shadowed) `getStars` definition.
- Delete the first (shadowed) `handleTouchStart` definition.
- No behavior change: live definitions untouched.

## Impact
- Modified: `src/systems/EnhancedWantedSystem.js`,
  `src/systems/MobileTouchSystem.js`.
- Gates: `npm test` and `npm run build` must pass after removal.
