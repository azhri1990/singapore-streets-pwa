// Pinned reference values for the dated primaries that feed the Singapore
// 2026 state. Kept independent of SingaporeCurrentState.js on purpose:
// tests/live-data.test.js asserts that (a) the state file still agrees with
// this reference and (b) the latest probe evidence (tests/fixtures/live/
// probe.json, written by tools/primary/probe_pending.py) agrees with it.
//
// `asOf` is the data period the value belongs to, in ISO form so plain string
// comparison orders correctly. `target` is the next release we expect; once
// the probe observes it, a differing value fails CI (a matching value is
// reported stale until this reference is refreshed).
//
// Update this file together with SingaporeCurrentState.js when a new
// release lands.
export const REFERENCE = {
    'dos.cpi': {
        statePath: ['economy', 'cpi_nov_2026_yoy'],
        value: 2.3,
        unit: '% y/y',
        asOf: '2026-11',
        target: '2026-12',
        due: '2027-01-23',
        ref: 'DOS CPI-All Items Nov 2026 (probe 31 Dec 2026)'
    },
    'lta.coe': {
        statePath: ['transport', 'coe_category_a'],
        value: 115001,
        unit: 'SGD',
        // Month granularity: the official dataset is keyed by exercise month
        // (data.gov.sg), not by exercise date.
        asOf: '2026-12',
        target: '2027-01',
        due: '2027-01-23',
        ref: 'LTA COE Category A, Dec 2026 2nd exercise (data.gov.sg)'
    }
};
