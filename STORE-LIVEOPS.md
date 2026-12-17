# Live-Ops Event Schedule — Singapore Streets (Phase 6, 2026-12-16)

Live-ops here means **dated, in-game content keyed to real Singapore
primaries** — no server, no accounts, no telemetry. Events ship as
versioned data (the existing `SingaporeCurrentState.js` pattern):
each entry carries its primary source + release date, and the in-game
"SG 2026 Data" dashboard / Changi board surface it. Cadence decided
by the producer: **wire each primary as it lands** (not batched).

## Release Mechanics

- Version bump per release: `package.json`, `public/version.json`,
  `index.html`, `public/sw.js` cache name, `android-app/build-apk.sh`
  version-code/name — the integration test asserts sync.
- Every ship: `npm run test:unit` + `npm test` + build + APK +
  SHA-256 into COMPARISON.md + push + remote-HEAD verify.
- Primary probes: `tools/primary/probe_pending.py` (DOS CPI, LTA COE,
  CAAS Changi, NEA fortnight) — run on/after each expected release
  date; a primary is only wired from its own release page, never
  from search snippets. The probe writes `tests/fixtures/live/probe.json`
  (atomic) and `tests/live-data.test.js` asserts it against the pinned
  values in `src/data/reference.js`: a value mismatch always fails;
  pending/stale/missing evidence fails only with `LIVE_ASSERT=1`
  (nightly / pre-release strict gate). The nightly gate is
  `.github/workflows/live-assert.yml` (probe → strict tests → fixture
  artifact); pending evidence is excused until the day after its `due`
  date in `src/data/reference.js`, stale/missing is never excused, and
  a probe transport error (recorded in `errors[]`, reported as
  `unavailable`) is excused too — check the fixture artifact for
  `errors[]` before trusting a green nightly.

## Dated Event Pipeline (pending at last probe, 2026-12-17)

| Date (expected) | Event | Primary | Probe state 17 Dec |
|---|---|---|---|
| 23 Dec 2026 | DOS November CPI release | DOS CPI release page | pending (latest Oct-26) |
| 23 Dec 2026 | LTA COE exercise (2nd Dec bidding) | LTA COE results | pending (latest 09/12/2026) |
| ~27 Dec 2026 | CAAS Changi November traffic | CAAS air-traffic statistics | pending (through Sep 2026) |
| 26 Dec 2026 | TEL5 activation (Thomson-East Coast Line Stage 5) | LTA activation notice | scheduled |
| Feb 2027 | Budget 2027 | MOF Budget statement | future |

Each lands as its own dated entry in `SingaporeCurrentState.js` with
unit/harness asserts, then rides the next regular release. If a date
slips, the probe evidence line records what the primary actually
said (e.g. CAAS "next update expected Nov 2026" with data through
Sep — the slip itself is the finding, not a blocker).

## Recurring Live-Ops Cadence (steady state)

| Cadence | Hook | Implementation |
|---|---|---|
| Monthly | CPI (DOS, ~23rd), COE (LTA, 2 exercises/mo), Changi pax/cargo (CAAS, ~27th) | Probe → wire → ship per pipeline above |
| Fortnightly | NEA weather outlook (1st/2nd fortnight advisories) | Probe → wire advisory text + in-game weather hookup |
| Annual | Budget (Feb), CPF hikes (Jan), PWM wage steps (Jan 2027), SP tariffs, GSTV/U-Save tranches | Wire from primary budget/announcement documents |
| Per-release | Store assets refresh (screenshots post-intro), COMPARISON.md metric row | Headless capture or device capture; never ship stale metrics |

## Event Calendar 2027 (concrete dated hooks)

Date source: MOM "Public Holidays for 2027" press release (18 Jun 2026,
mom.gov.sg) - 11 gazetted holidays, five long weekends. There is no
server, so an "event" is dated content shipped in the next regular
release: release 1-2 weeks before the date and it stays available
afterwards (no timed unlocks, no FOMO, no accounts).

| Date | Event | In-game hook | Content vehicle | Target release |
|---|---|---|---|---|
| 25 Dec 2026 | Christmas | Christmas radio station, dashboard line | radio pack | next release |
| 1 Jan 2027 | New Year / annual rollover | Dashboard renamed "SG 2027 Data"; 2026 entries archived under a dated section | code + data | Jan 2027 |
| 6-8 Feb 2027 | Chinese New Year | "Reunion Dinner Run" hawker mission; CNY radio pack; dashboard entry | mission + radio packs | late Jan 2027 |
| 10 Mar 2027 | Hari Raya Puasa | "Raya Bazaar Drop-off" mission; Raya radio pack | mission + radio | late Feb 2027 |
| 26 Mar 2027 | Good Friday | dashboard entry only | data | Mar 2027 |
| 1 May 2027 | Labour Day | dashboard entry only | data | Apr 2027 |
| 17 May 2027 | Hari Raya Haji | dashboard entry; mosque landmark note | data | May 2027 |
| 20 May 2027 | Vesak Day | dashboard entry | data | May 2027 |
| 9 Aug 2027 | National Day | "NDP Marina Bay Run" mission; NDP radio pack; store screenshot refresh | mission + radio + store | late Jul 2027 |
| 28 Oct 2027 | Deepavali | "Little India Lights" mission; Deepavali radio pack | mission + radio | mid Oct 2027 |
| 25 Dec 2027 | Christmas | Christmas radio pack | radio | Dec 2027 |

Event content is data-only (pack manifests + dated state entries), so it
rides the existing `resolvePacks`/dashboard paths with no new code. Every
entry keeps its period/source label (e.g. "CNY 2027: 6-7 Feb, MOM").
Dates are re-checked against the MOM page each year; a single-day shift
means re-probe, not assume.

## Event Content Rules

- **Facts only, dated in-game.** Every figure shows its period
  (e.g. "Nov 2026 CPI") so players see provenance, matching the
  existing SG-Data dashboard pattern.
- **No server-side switches.** No remote config, no feature flags
  fetched at runtime; the CDN plan (`STORE-CDN-PLAN.md`) covers
  model payload only, never code or event data.
- **Adult tab stays PIN-gated** and outside all event surfaces;
  nothing in live-ops touches it.
- **Rollback = previous APK.** Sideload users revert by reinstalling
  the prior build; PWA users by the prior service-worker cache.
  No data migration exists to undo (saves are version-tolerant).

## KPI / Health Signals (manual, no telemetry)

- CI green per push (GitHub Actions verify job).
- Console probe CLEAN per release (`tools/console-probe.mjs`).
- Producer-reported on-device feel (FPS/smoothness/heat) per major
  release — the one signal that cannot be automated headless.
- Primary-probe freshness: `all_pending: true` older than a release
  date means re-probe, not assume.
