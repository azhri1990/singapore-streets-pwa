# Change: remove dormant MobileOptimization cluster (decision default)

## Why
Bead `5ql` carried the wire-or-remove decision with checklists and a
recorded default: remove if undecided at next cleanup. Owner said
"all" (2026-12-10) — executing the default. Re-probe at execution:
- Cluster still dormant: `MobileOptimization.js` not in the 102-file
  entry graph; never instantiated (setter hook only).
- Cluster = 32 files (itself + 31 reachable only through it; overlap
  with live graph: AgentCoordinator, MobileSupervisor).
- Wiring incompatibility confirmed: cluster constructs
  `new AgentCoordinator(game)` / `new MobileSupervisor(game)` and both
  constructors call init immediately — main.js already runs
  `(fdx)` instances of both; wiring would double-instantiate with
  signature drift, plus auto-start 25 agents (untestable headless).
- Guarded call-sites in SingaporeGame (applyBatteryScaling /
  onPerformanceThrottle / update) are all null-safe no-ops while
  unwired — removal preserves behavior exactly.

## What Changes
- Delete the 32 cluster files.
- SingaporeGame: delete `mobileOptimization` field init (line 169),
  `setMobileOptimization` (173–175), and the 3 guarded call-sites
  (applyBatteryScaling, onPerformanceThrottle bodies kept as empty
  compat stubs? No — delete method bodies' mobile calls, keep method
  signatures as no-ops for any external callers) and the animateStep
  mobile update block.
- MasterCoordinator: remove the 'MobileOptimization' metrics entry
  (check surrounding structure first).

## Impact
- Deleted: 32 files (git-recoverable). Modified: SingaporeGame.js,
  MasterCoordinator.js.
- Gates: reachable count stays 102, `npm test` + build pass, zero
  remaining MobileOptimization references in src/.
