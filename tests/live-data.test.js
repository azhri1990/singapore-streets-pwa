// Live-data assert wiring: the dated primaries (DOS CPI, LTA COE) are pinned
// in src/data/reference.js, mirrored by SingaporeCurrentState.js, and checked
// against tests/fixtures/live/probe.json (written by
// tools/primary/probe_pending.py).
//
// Failure policy:
//   - a value mismatch always fails;
//   - pending/stale/missing evidence fails only under LIVE_ASSERT=1
//     (nightly / pre-release strict mode);
//   - without a fixture the check is opinion-free unless LIVE_ASSERT=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PRIMARY_SPEC, assertPrimary, verifyAll } from '../src/data/liveAssert.js';
import { REFERENCE } from '../src/data/reference.js';
import { SingaporeCurrentState } from '../src/systems/SingaporeCurrentState.js';

const FIXTURE_URL = new URL('./fixtures/live/probe.json', import.meta.url);
const STRICT = process.env.LIVE_ASSERT === '1';
const TODAY = new Date().toISOString().slice(0, 10);

function readFixture() {
    if (!existsSync(FIXTURE_URL)) return null;
    return JSON.parse(readFileSync(FIXTURE_URL, 'utf8'));
}

test('reference values match SingaporeCurrentState', () => {
    for (const [key, ref] of Object.entries(REFERENCE)) {
        const actual = ref.statePath.reduce((node, part) => node?.[part], SingaporeCurrentState);
        assert.equal(actual, ref.value, `${key} reference (${ref.asOf}) matches state ${ref.statePath.join('.')}`);
    }
});

test('probe fixture has the documented shape', () => {
    const fixture = readFixture();
    if (!fixture) {
        if (STRICT) assert.fail(`LIVE_ASSERT=1 but ${FIXTURE_URL.pathname} is missing; run tools/primary/probe_pending.py`);
        return;
    }
    assert.equal(typeof fixture.generatedAt, 'string', 'generatedAt recorded');
    assert.equal(fixture.source, 'tools/primary/probe_pending.py', 'source recorded');
    assert.ok(Array.isArray(fixture.pending), 'pending[] present');
    assert.ok(Array.isArray(fixture.evidence), 'evidence[] present');
    assert.ok(fixture.errors == null || Array.isArray(fixture.errors), 'errors[] optional array');
    for (const entry of fixture.evidence) {
        for (const field of ['key', 'unit', 'asOf', 'ref']) {
            assert.equal(typeof entry[field], 'string', `evidence ${entry.key} has ${field}`);
        }
        assert.ok(entry.liveValue != null, `evidence ${entry.key} has liveValue`);
    }
});

test('strict pending gate only fires once the release is due', () => {
    const spec = { key: 'demo', value: 1.5, asOf: '2026-10', target: '2026-11', due: '2026-12-23', ref: 'demo primary' };
    const fixture = (liveValue, asOf) => ({ evidence: [{ key: 'demo', liveValue, unit: '%', asOf, ref: 'demo' }] });
    // Pending before the due date: strict does not throw.
    assert.equal(assertPrimary(spec, fixture(1.5, '2026-10'), { strict: true, today: '2026-12-17' }).status, 'pending');
    // Pending on/after the due date: strict throws.
    assert.throws(() => assertPrimary(spec, fixture(1.5, '2026-10'), { strict: true, today: '2026-12-23' }), /pending/);
    // Stale evidence fails strict even before the due date.
    assert.throws(() => assertPrimary(spec, fixture(1.5, '2026-09'), { strict: true, today: '2026-12-01' }), /stale/);
    // A changed value always fails, strict or not.
    assert.throws(() => assertPrimary(spec, fixture(2.0, '2026-11'), { strict: false }), /demo primary/);
    // A probe transport error is reported as unavailable and excused in strict.
    const errored = { errors: ['demo'], evidence: [] };
    assert.equal(assertPrimary(spec, errored, { strict: true, today: '2026-12-23' }).status, 'unavailable');
    assert.equal(assertPrimary(spec, { evidence: [] }, { strict: false }).status, 'missing');
});

test('dated primaries verified against probe fixture', () => {
    const fixture = readFixture();
    if (!fixture) {
        if (STRICT) assert.fail(`LIVE_ASSERT=1 but ${FIXTURE_URL.pathname} is missing; run tools/primary/probe_pending.py`);
        return;
    }
    const results = PRIMARY_SPEC.map((spec) => assertPrimary(spec, fixture, { strict: STRICT, today: TODAY }));
    if (!STRICT) {
        for (const r of verifyAll(fixture)) {
            if (r.status !== 'ok') console.log(`live-data: ${r.key} ${r.status} (evidence ${r.asOf ?? 'none'})`);
        }
    }
    assert.equal(results.length, PRIMARY_SPEC.length);
});
