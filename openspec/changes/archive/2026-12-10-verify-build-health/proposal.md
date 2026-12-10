# Change: verify build health with real checks

## Why
`DIAGNOSTICS.md` tracks build health by hand each version, and
`test-integration.js` only prints hardcoded success strings — it imports
nothing and asserts nothing. The Lauren Tan workflow pattern (spec → ready
tasks → verification gates) is adopted here to make the gates real:
a task is done only when a command proves it.

## What Changes
- `npm run build` must pass (dist/ is gitignored build output).
- New `tools/verify-dist-assets.mjs`: every `src`/`href` in `dist/index.html`,
  both manifest icons, and service-worker precache entries must resolve to a
  real file — exits nonzero listing any missing asset.
- Verification results recorded in this change folder (`verification.md`),
  not appended to `DIAGNOSTICS.md` by this change.
- Follow-up (separate task): replace print-only `test-integration.js`
  assertions with checks that exercise the built assets/systems.

## Impact
- New: `tools/verify-dist-assets.mjs`, this change folder.
- No `src/` changes. No changes to the active v2.05 worktree files.
