# CDN District Chunking Plan — Singapore Streets (Phase 6, 2026-12-16)

Design-time plan only. **Not implemented**: v4.361 ships everything in
the APK (46,544,093 B, 323 entries). This document exists so the Phase 6
gate has a concrete, measured plan instead of a slogan.

## Measured Baseline (2026-12-16, `public/models/`)

| Tier | Files | Bytes | MiB | Role |
|---|---:|---:|---:|---|
| LOD0 hero | 8 | 7,828,384 | 7.47 | Player-driven cars (core) |
| LOD1 mid | 8 | 5,710,612 | 5.45 | Traffic spawns for hero bases (v4.361) |
| LOD2 traffic | 254 | 39,077,432 | 37.27 | Long-tail traffic fleet |
| Other (ped/props/transcoder) | 9 | 3,166,101 | 3.02 | Ped walker, props, KTX2 basis |
| **Total models** | **279** | **55,782,529** | **53.20** | |

Dist payload is ~61 MB on disk; APK grows from that (uncompressed
float32 GLBs + dex/resources).

## Chunking Design (when implemented)

**Split A — Core bundle (ships in APK, ~15.5 MB of models):**
LOD0 (8) + LOD1 (8) + ped/props/transcoder (9) + JS/CSS/audio/HTML.
The game must boot and be fully playable with the core bundle alone:
procedural fallback already covers any missing GLB (spawn stays
synchronous; GLB swap is async with silent failure — see
`GltfHeroVehicles.js`).

**Split B — Traffic fleet pack (CDN on-demand, 39.1 MB):**
254 LOD2 files, sharded by vehicle family into 4 packs of ~10 MB
(fleet packs named by hash of file list, versioned with app version):
- `fleet-pack-01` … `fleet-pack-04`, each a manifest JSON
  (file → SHA-256, bytes, tri class) + the GLB payloads.

**Runtime contract:**
1. Boot → core only. Missing LOD2 in cache = procedural car (today's
   failure path, unchanged).
2. Background prefetch after first frame: download packs in manifest
   order, verify SHA-256 per file, write to app cache
   (`public/models-cdn/` path served to the same loader URL space).
3. `loadModel()` already builds `-lodN` URLs — the CDN variant resolves
   `models-cdn/<file>` first, falls back to bundled `models/<file>`.
4. Player-enter LOD0 upgrade never depends on CDN (LOD0 is core).
5. Cache eviction: LRU by pack last-use; never evict the pack
   containing the base of the currently driven car.

**Hosting & integrity:**
- Static HTTPS host with immutable, content-addressed URLs
  (`/v<version>/<sha256>/<file>`) so `Cache-Control: immutable` is safe.
- Manifest signed by including its own SHA-256 in the app bundle;
  per-file hashes inside the manifest. A tampered pack fails closed to
  procedural visuals — never to a crash.
- Resume/range support via standard static hosting; packs sized so a
  dropped connection retries at sub-pack granularity (manifest lists
  per-file URLs).

**Store math (measured with a `--cdn-split` build, Dec 16):**
Full APK 46,548,254 B (324 entries) → CDN-split APK **16,171,310 B
(72 entries, 0 LOD2 files)**, hash `627d1055…87d3` (4.362/662).
Removing Split B saves 30.4 MB in-zip — the 39.1 MB on-disk fleet
compresses to ~30 MB inside the APK (the earlier 8–12 MB projection
assumed near-zero in-zip compression and was optimistic). Either way
the split base stays well under the 200 MB budget, with
the 39 MB fleet arriving post-install. Play feature-delivery (AAB
split) is the alternative/complementary route if the Play track is
used — same split point, different delivery mechanism.

## Implementation Gates (do in this order, each verifiable headless)

1. **Manifest generator** (`tools/cdn_pack_manifest.py`): emit pack
   manifests + hashes from `public/models/`; unit-test determinism.
2. **Loader resolver** (`GltfHeroVehicles.js`): URL resolution order
   CDN-cache → bundled; unit tests for both paths + missing-pack
   fallback equals today's synchronous-procedural behavior.
   ✅ DONE (Phase 6 Gate 2): `resolveModelUrl(base, lod)` routes both
   `loadModel` and `loadPerson`; CDN only for registered `*-lod2.glb`
   when armed via `setCdnModelBase`; disarmed default = pre-Gate-2 URLs
   byte-for-byte (core tiers + KTX2 ground path never CDN). Note:
   `setCdnModelBase`/`registerCdnPackFiles`/`cdnReadyCount` tree-shake
   out of the production bundle until Gate 3 imports them — the
   resolver core itself is bundled (verified in dist expansion chunk).
3. **Prefetcher** (post-first-frame, idempotent, checksum-verified);
   headless test with a local static server serving only Split B.
   ✅ DONE (Phase 6 Gate 3): `prefetchCdnPacks(cdnBase, opts)` in
   `GltfHeroVehicles.js` — fetches Gate 1 `manifest.json`, SHA-256-
   verifies every fleet file (Web Crypto), stores only verified bytes
   (Cache Storage by default; injectable store for tests), registers
   per-pack via `registerCdnPackFiles`. Never throws; idempotent
   (verified cache hits skip network). Server-only-Split-B headless
   test (127.0.0.1 static server + in-memory store): corrupt file
   rejected & never stored/registered, re-run skips cached, fixed
   server completes, missing manifest = report-only. Not yet invoked
   from game code — Gate 4 wires the post-first-frame call (so the
   exported surface still tree-shakes from dist until then).
4. **Ship-variant build** (`build-apk.sh --cdn-split` flag): APK
   excludes Split B; integration test asserts core-only boot reaches
   title + first chunk with zero failed requests except expected
   CDN-miss fallbacks.
   ✅ DONE (Phase 6 Gate 4): `--cdn-split` strips `*-lod2.glb` at APK
   staging (measured staged total 23 MB vs 60 MB dist; 0 lod2 left,
   16 core lod0/lod1 kept), generates the Gate 1 manifest into
   `assets/models-cdn/`, and injects `cdn-config.js`
   (`window.__SG_CDN__ = {base, cacheName}` from `SG_CDN_BASE`, or
   `null` when unset) ahead of the module entry. `src/main.js`
   post-first-frame (idle/timeout) invokes `prefetchCdnPacks` only
   when configured — default builds never fetch. Serving layer:
   prefetcher mints verified `blob:` URLs (Cache Storage alone cannot
   answer GLTFLoader fetches on the loopback WebView, which never
   registers a service worker); resolver prefers blob → CDN base →
   bundled. SW activate now preserves `sgstreets-cdn-fleet`. Store
   Split B hosting DONE — GitHub Pages at
   https://azhri1990.github.io/singapore-streets-pwa/models/ (CORS `*`
   verified), SG_CDN_BASE=https://azhri1990.github.io/singapore-streets-pwa/models/
   with manifest.json into public/models/manifest.json (sha256 afb43790…e649d7,
   4 packs, 254 fleet files, 39,077,432 B). `--cdn-split` without
   `SG_CDN_BASE` boots core-only with procedural fallbacks (Gate 5 on-device
   soak DONE Dec 16).
5. **On-device soak** — DONE (Dec 16, split APK 16,171,310 B on
   MTN-NX1 via `adb` self-connect): cold-boot with host down renders
   core-only degraded fallback (grey-box buildings, bare lampposts),
   no crash/hang/overlay (Leg A). With host up: manifest + 254/254
   fleet GLBs fetched HTTP 200, SHA-256-verified into Cache Storage
   `sgstreets-cdn-fleet` (Leg B, access-log proof); relaunch then
   fetches manifest only — all 254 served from cache (persistence
   proof). **Hosting prerequisite:** the pack host MUST send
   `Access-Control-Allow-Origin: *` (any host differs from the APK's
   asset-server origin); without it the browser rejects the manifest
   response and prefetch aborts before any file fetch (observed).
   Evidence: `~/gate5-evidence-20261216-094242/` (legA3/legB2.png,
   cdnserve-access2/3.log).

## Explicit Non-Goals

- No runtime code loading from CDN (CSP `eval` ban stands; packs are
  data/model payloads only).
- No district *content* streaming (buildings already stream from
  in-APK chunks; this plan covers vehicle-model payload only).
- No accounts/telemetry to coordinate pack delivery; packs are public
  static content keyed by version.
