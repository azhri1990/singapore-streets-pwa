# Verification — guard-duplicate-methods (2026-12-10)

Preliminary audit (tmp copy of the checker, repo acorn installed after):
101 reachable files, 0 duplicate groups, 0 parse failures — beyond the
two already-fixed shadowing sites, no other reachable class duplicates
a (kind, static, name) method. Regex-based scans (DIAGNOSTICS era)
over-report (`if`/`for`/multi-class constructors); the AST audit is exact.

## 1.1 Tool + dependency
- `acorn` added as devDependency (`npm install -D acorn --ignore-scripts`).
- `tools/check-duplicate-methods.mjs`: reachable-graph BFS from
  `src/main.js` (optional entry arg), acorn parse with locations,
  per-class grouping by (kind, static, name); exit 1 lists
  file/class/key/lines; parse failures also fail.
- Standalone run: `101 reachable files … OK: 0 duplicate groups`, exit 0.

## 1.2 npm test wiring
- `test-integration.js` check 6 spawns the checker; failure propagates
  into the FAIL list. `npm test` PASS incl.
  `duplicate methods: audit: 101 reachable, 0 duplicate groups`.

## 1.3 Negative fixture
Fixture (tmp): class Dup { foo()×2, bar() instance + static bar(), get x()×2 }
- Exit 1, flagged: `foo lines=2,3`, `get x lines=6,7`.
- Instance `bar` + `static bar` distinct keys — correctly NOT flagged.
- Real graph in parallel: exit 0. `npm run build` exit 0 (index 694.18 kB,
  normal hash/size drift).
