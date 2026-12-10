# Verification — unify-service-worker (2026-12-10)

Premise: root `sw.js` (owner rewrite, today 06:23, uncommitted) diverged
from deployed `public/sw.js` (Dec 9). Registration serves `./sw.js` from
the served root; Vite ships `public/` → `dist/`, and the APK builder
copies `dist/` — so deployments ran the OLD sw (Workbox-style, stale
precached shell, no navigation cache-refresh) while the new SW sat at
repo root unused. `workbox-config.js` (its nominal generator) is
referenced by nothing: no workbox dep/script/workflow.

## 1.1 Canonicalization
- `cp sw.js public/sw.js` (byte copy, 2,228 B, md5 93d4757e…): navigate
  network-first + cache-put, static cache-first runtime fill,
  skipWaiting message handler, cache `singapore-streets-v4-offline`.
- Deleted root `sw.js` duplicate and `workbox-config.js` (git-recoverable).
- `package.json` `"main"`: `sw.js` → `public/sw.js`.

## 1.2 Checker
- Precacheregex now `(PRECACHE_ASSETS|CORE_ASSETS)`.
- New assertion: `dist/sw.js` bytes must equal `public/sw.js` (skipped
  when no canonical file exists, e.g. tmp-dir negative tests).

## 1.3 Gates
- `npm run build` exit 0; `diff public/sw.js dist/sw.js` identical;
  dist SW contains `singapore-streets-v4-offline`, zero old markers
  (`PRECACHE_ASSETS`, `sg-streets-v1.0.0`).
- `npm test` PASS — dist refs now 14 (new CORE_ASSETS has 3 shell entries
  vs old 6; icons still covered via manifest section).
