# Change: remove unreferenced modules (keep MobileOptimization tracked)

## Why
Entry-graph audit (`src/main.js` reachability + basename reference scan
over src/, index.html, vite.config.js, sw.js) finds 7 on-disk modules with
zero references. The working tree's owner session already deleted a
previous set of 7 dead files the same way (still uncommitted); this change
covers the remaining set, conservatively:

Remove (zero imports, zero instantiations, last touched in the Nov 15
bulk import commit):
- `src/core/BackgroundSync.js` — Periodic Background Sync / Share Target API
- `src/core/InstallPrompt.js` — PWA install prompt capture
- `src/core/Renderer.js` — Renderer abstraction (note: carries one
  uncommitted line, shadowMap.type PCFSoft→PCF; file is dead either way)
- `src/core/Sentry.js` — Sentry crash-reporting shim
- `src/improvements/MobileControls.js` — MobileControls/MobileUI classes
- `src/systems/MobileTuning.js` — MOBILE_TUNING constants

Keep + track:
- `src/systems/MobileOptimization.js` — never instantiated, BUT
  `SingaporeGame.setMobileOptimization()` exists ("called from main.js
  after initialization" — main.js never calls it) and MasterCoordinator
  references its name. Intent signal exists; decision (wire it or remove
  it) tracked as a follow-up bead, not silently deleted here.

All removed files remain recoverable from git history; none are bundled
today (unreachable from entry), so bundle output must not change.

## Impact
- Deleted: the 6 files above.
- Gates: `npm test` + `npm run build` pass; reachable-file count stays 101;
  zero-reference scan afterwards lists only MobileOptimization.js.
