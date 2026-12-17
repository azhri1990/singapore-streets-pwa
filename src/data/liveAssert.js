// Pure verification of the dated primaries against probe evidence.
// No filesystem access here: tests/live-data.test.js supplies the fixture
// read from tests/fixtures/live/probe.json.
//
// Status semantics:
//   ok          - evidence is for the pinned period and the value matches
//   pending     - evidence is for the pinned period but the next release is
//                 still outstanding (target not yet observed)
//   stale       - evidence period is older than the pinned reference, or a
//                 newer release exists with an unchanged value (reference
//                 should be refreshed)
//   mismatch    - a newer release exists and its value differs from the
//                 reference (state file needs an update) - always fails
//   missing     - no usable evidence entry for this key
//   unavailable - the probe could not reach the primary (transport error
//                 recorded in the fixture's errors[]): an unknown, not a
//                 data verdict, so strict mode does not fail it
import { REFERENCE } from './reference.js';

// One spec per dated primary wired into REFERENCE. Keys match the evidence
// entries written by tools/primary/probe_pending.py.
export const PRIMARY_SPEC = Object.entries(REFERENCE).map(([key, spec]) => ({ key, ...spec }));

const STATUSES = ['ok', 'pending', 'stale', 'mismatch', 'missing', 'unavailable'];

export { STATUSES };

/** Today's date (YYYY-MM-DD) in Singapore, where the release dates apply. */
export function todayInSingapore(now = new Date()) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(now);
}

export function verifyPrimary(spec, fixture) {
    const evidence = (fixture?.evidence || []).find((e) => e.key === spec.key);
    if (!evidence || evidence.liveValue == null || evidence.asOf == null) {
        // A probe transport error (e.g. a primary blocking the CI runner)
        // is an unknown, not a data verdict: report it distinctly.
        const unavailable = (fixture?.errors || []).includes(spec.key) ? 'unavailable' : 'missing';
        return { key: spec.key, status: unavailable, expected: spec.value, liveValue: null, asOf: null };
    }
    const live = Number(evidence.liveValue);
    const base = {
        key: spec.key,
        expected: spec.value,
        liveValue: live,
        asOf: evidence.asOf,
        target: spec.target
    };
    if (evidence.asOf < spec.asOf) return { ...base, status: 'stale' };
    if (evidence.asOf > spec.asOf) {
        return { ...base, status: live === spec.value ? 'stale' : 'mismatch' };
    }
    if (live !== spec.value) return { ...base, status: 'mismatch' };
    if (evidence.asOf < spec.target) return { ...base, status: 'pending' };
    return { ...base, status: 'ok' };
}

export function verifyAll(fixture) {
    return PRIMARY_SPEC.map((spec) => verifyPrimary(spec, fixture));
}

export function assertPrimary(spec, fixture, { strict = false, today = null } = {}) {
    const result = verifyPrimary(spec, fixture);
    const where = `${spec.key} (${spec.ref})`;
    if (result.status === 'mismatch') {
        throw new Error(
            `${where}: live value ${result.liveValue} for ${result.asOf} != reference ` +
            `${spec.value} for ${spec.asOf} - update SingaporeCurrentState.js and reference.js`
        );
    }
    // Pending evidence is expected until the release is due: strict only
    // fails it from the day after spec.due (releases land during the day).
    // "unavailable" (probe could not reach the primary) is excused: it
    // carries no data verdict. Stale/missing always fail strict.
    const todayStr = today ?? todayInSingapore();
    const notDue = result.status === 'pending' && spec.due != null && todayStr <= spec.due;
    const excused = notDue || result.status === 'unavailable';
    if (strict && result.status !== 'ok' && !excused) {
        const detail = result.asOf ? `evidence ${result.asOf}, target ${spec.target}` : 'no evidence';
        throw new Error(`${where}: ${result.status} (${detail})`);
    }
    return result;
}
