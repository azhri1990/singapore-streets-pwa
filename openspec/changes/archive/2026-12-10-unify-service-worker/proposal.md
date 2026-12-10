# Change: unify service worker to a single canonical source

## Why
Two divergent service workers exist:
- Root `sw.js` (2,228 B, rewritten by owner 2026-12-10 06:23, uncommitted):
  lean offline-first SW, network-first navigation with cache refresh,
  `CORE_ASSETS` precache, skipWaiting message handler.
- `public/sw.js` (5,135 B, Dec 9): older Workbox-style SW with push/sync
  handlers and `PRECACHE_ASSETS`.
`index.html` registers `./sw.js` from the served root; Vite copies
`public/` → `dist/`, and both Pages (`public/` via build) and the APK
(`dist/` copied into assets) ship the OLD public version. The new root
SW never reaches any deployment — the owner's glob-precache 404 fix is
stranded at repo root. `workbox-config.js` nominally generates
`dist/sw.js` from `public/sw.js`, but nothing runs it (no workbox dep,
script, or workflow references it).

## What Changes
- `public/sw.js` := current root `sw.js` content (byte copy).
- Delete root `sw.js` duplicate; `package.json` `"main"` repointed to
  `public/sw.js`.
- Delete abandoned `workbox-config.js` (no references anywhere).
- `tools/verify-dist-assets.mjs`: precache regex accepts
  `CORE_ASSETS|PRECACHE_ASSETS`; asserts `dist/sw.js` bytes equal
  `public/sw.js` when both exist.

## Impact
- Modified: `public/sw.js`, `package.json`, `tools/verify-dist-assets.mjs`.
- Deleted: `sw.js`, `workbox-config.js` (both git-recoverable).
- No `src/` changes. Gates: build + `npm test` pass; dist SW contains
  the new navigation handler and cache name.
