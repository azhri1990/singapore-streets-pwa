# Change: record MobileOptimization dormant-cluster decision (defer to owner)

## Why
Bead `singapore-streets-pwa-o0s` tracked wire-or-remove for
`src/systems/MobileOptimization.js`. Investigation (2026-12-10) shows it
heads a dormant 32-file cluster: MobileOptimization plus 31 files
reachable ONLY through it (verified by entry-graph BFS diff; zero
references from any outside file). Wiring it (2 lines in main.js) would:
- pull 31 new files into the bundle/graph (101 → 132 reachable),
- construct NEW AgentCoordinator/MobileSupervisor instances with `(game)`
  while main.js already creates both with `(fdx)` — duplicate coordinators,
  probable API drift,
- auto-start 25+ subsystems/agents from the constructor (async init,
  supervisor integration, self-heal loops) with battery/CPU cost —
  untestable here (headless WebGL wedged per DIAGNOSTICS.md).
`src/game/SingaporeGame.js` is under active editing by the owning session
today (mtime 2026-12-10 02:57), and DIAGNOSTICS.md (v2.01) records the
owner's stance of leaving referenced dormant modules "in place (possible
future/user work)". Deleting or wiring their subsystem mid-flight from
this pattern process would be wrong; the decision is therefore recorded
and deferred to the owner with full inventory.

## What Changes
- No source files deleted or wired in this change.
- Decision + inventory recorded (`decision.md` in this change folder).
- Follow-up bead created for the owner: wire cluster in main.js, or
  remove cluster (incl. the SingaporeGame setter) cleanly, at their
  integration point. Default if still undecided at next cleanup: remove.

## Impact
- Modified: `openspec/specs/code-hygiene/spec.md` (scenario added).
- Gates: `npm test` + `npm run build` unchanged (no src/ edits).
