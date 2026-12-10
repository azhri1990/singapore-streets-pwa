# Verification — remove-unreferenced-modules (2026-12-10)

Premise: entry-graph BFS (src/main.js) + basename/stem reference scan over
src/, index.html, vite.config.js, sw.js. The owner's session had already
deleted 7 earlier dead files (DriveGamePhysics, main-backup,
MRTTravelSystemEnhanced, SingaporeCrimeIncidents, SingaporeInfrastructure,
SingaporeServices, SingaporeGame.js.backup — unstaged `D` in git status);
this change covers the remaining zero-reference set.

## 1.1 Deletions (818 lines total, git diff --stat)
- src/core/BackgroundSync.js, src/core/InstallPrompt.js, src/core/Renderer.js,
  src/core/Sentry.js, src/improvements/MobileControls.js,
  src/systems/MobileTuning.js
- Renderer.js carried one uncommitted line (shadowMap PCFSoft→PCF); file was
  dead regardless and remains recoverable from git history.
- KEPT: src/systems/MobileOptimization.js — never instantiated, but
  SingaporeGame.setMobileOptimization() setter ("called from main.js")
  and MasterCoordinator metrics name reference it: an intended integration
  point. Tracked as bead singapore-streets-pwa-o0s (wire or remove).

## 1.2 Gates
- Ref scan for all six names across src/index.html/vite.config.js/sw.js: empty.
- `npm test` PASS — reachable graph still 101 files (proof nothing bundled
  changed), 7/7 systems reachable, 0 unresolved imports, 17 dist refs.
- `npm run build` exit 0 — index 692.04 kB (vs 691.50 before; ±0.5 kB build
  variance, files were never in the bundle).

## 1.3 Tracking
- Bead singapore-streets-pwa-o0s created and left OPEN/ready:
  "Track MobileOptimization wire-or-remove decision".
- Remaining zero-import file on disk: only MobileOptimization.js
  (intentional exception per spec scenario).
