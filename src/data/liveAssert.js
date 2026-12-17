// Pure verification of the dated primaries against probe evidence.
// No filesystem access here: tests/live-data.test.js supplies the fixture
// read from tests/fixtures/live/probe.json.
//
// Status semantics:
//   ok       - evidence is for the pinned period and the value matches
//   pending  - evidence is for the pinned period but the next release is
//              still outstanding (target not yet observed)
//   stale    - evidence period is older than the pinned reference, or a
//              newer release exists with an unchanged value (reference
//              should be refreshed)
//   mismatch - a newer release exists and its value differs from the
//              reference (state file needs an update) - always fails
//   missing  - no usable evidence entry for this key
import { REFERENCE } from './reference.js';

// One spec per dated primary wired into REFERENCE. Keys match the evidence
// entries written by tools/primary/probe_pending.py.
export const PRIMARY_SPEC = Object.entries(REFERENCE).map(([key, spec]) => ({ key, ...spec }));

const STATUSES = ['ok', 'pending', 'stale', 'mismatch', 'missing'];

export { STATUSES };

export function verifyPrimary(spec, fixture) {
    const evidence = (fixture?.evidence || []).find((e) => e.key === spec.key);
    if (!evidence || evidence.liveValue == null || evidence.asOf == null) {
        return { key: spec.key, status: 'missing', expected: spec.value, liveValue: null, asOf: null };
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

export function assertPrimary(spec, fixture, { strict = false } = {}) {
    const result = verifyPrimary(spec, fixture);
    const where = `${spec.key} (${spec.ref})`;
    if (result.status === 'mismatch') {
        throw new Error(
            `${where}: live value ${result.liveValue} for ${result.asOf} != reference ` +
            `${spec.value} for ${spec.asOf} - update SingaporeCurrentState.js and reference.js`
        );
    }
    if (strict && result.status !== 'ok') {
        const detail = result.asOf ? `evidence ${result.asOf}, target ${spec.target}` : 'no evidence';
        throw new Error(`${where}: ${result.status} (${detail})`);
    }
    return result;
}
