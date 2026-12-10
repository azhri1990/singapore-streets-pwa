# Change: permanent duplicate-method guard

## Why
Shadowed duplicate methods have bitten this codebase twice
(`EnhancedWantedSystem.getStars` recursive-shadowing stack overflow,
`MobileTouchSystem.handleTouchStart` dead first body — both removed in
`remove-shadowed-duplicates`). A proper AST audit (acorn, kind+static
aware) of the 101-file entry graph on 2026-12-10 found 0 remaining
duplicate groups and 0 parse failures — but nothing stops regressions.

## What Changes
- Add `acorn` as a devDependency (pure-JS parser, no install scripts).
- New `tools/check-duplicate-methods.mjs`: walks the reachable graph
  from `src/main.js`, parses each file, reports any class defining the
  same (kind, static, name) method more than once; exit 1 listing
  file/class/method/lines, else exit 0 with counts.
- `test-integration.js` spawns the checker as check 6, so `npm test`
  fails on new shadowed duplicates.
- Optional entry-path argument lets the checker be negative-tested
  against a fixture graph outside the repo.

## Impact
- Modified: `package.json`, `package-lock.json`, `test-integration.js`.
- New: `tools/check-duplicate-methods.mjs`.
- No `src/` changes. Gates: `npm test` + `npm run build` pass; checker
  exits 1 on a synthetic duplicate-method fixture.
