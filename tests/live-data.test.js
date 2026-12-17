// Live-data assert wiring: the dated primaries (DOS CPI, LTA COE) are pinned
// in src/data/reference.js, mirrored by SingaporeCurrentState.js, and checked
// against tests/fixtures/live/probe.json (written by
// tools/primary/probe_pending.py).
//
// Failure policy:
//   - a value mismatch always fails;
//   - pending/stale/missing evidence fails only under LIVE_ASSERT=1
//     (nightly / pre-release strict mode), and pending is excused until
//     the day after its due date;
//   - a probe transport error is 'unavailable' and is excused;
//   - without a fixture the check is opinion-free unless LIVE_ASSERT=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PRIMARY_SPEC, assertPrimary, todayInSingapore, verifyAll, verifyPrimary } from '../src/data/liveAssert.js';
import { REFERENCE } from '../src/data/reference.js';
import { SingaporeCurrentState } from '../src/systems/SingaporeCurrentState.js';

const FIXTURE_URL = new URL('./fixtures/live/probe.json', import.meta.url);
const STRICT = process.env.LIVE_ASSERT === '1';
const TODAY = todayInSingapore();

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

test('reference specs keep target ahead of asOf', () => {
    for (const spec of PRIMARY_SPEC) {
        assert.ok(spec.asOf < spec.target, `${spec.key}: target ${spec.target} is a future period`);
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
    const keys = fixture.evidence.map((e) => e.key);
    assert.equal(new Set(keys).size, keys.length, 'evidence keys unique');
    for (const entry of fixture.evidence) {
        for (const field of ['key', 'unit', 'asOf', 'ref']) {
            assert.equal(typeof entry[field], 'string', `evidence ${entry.key} has ${field}`);
        }
        assert.match(entry.asOf, /^\d{4}-\d{2}(-\d{2})?$/, `evidence ${entry.key} asOf is ISO`);
        assert.ok(entry.liveValue != null, `evidence ${entry.key} has liveValue`);
    }
});

test('strict pending gate only fires once the release is due', () => {
    const spec = { key: 'demo', value: 1.5, asOf: '2026-10', target: '2026-11', due: '2026-12-23', ref: 'demo primary' };
    const fixture = (liveValue, asOf) => ({ evidence: [{ key: 'demo', liveValue, unit: '%', asOf, ref: 'demo' }] });
    // Pending before (and on) the due date: strict does not throw.
    assert.equal(assertPrimary(spec, fixture(1.5, '2026-10'), { strict: true, today: '2026-12-17' }).status, 'pending');
    assert.equal(assertPrimary(spec, fixture(1.5, '2026-10'), { strict: true, today: '2026-12-23' }).status, 'pending');
    // Pending after the due date: strict throws.
    assert.throws(() => assertPrimary(spec, fixture(1.5, '2026-10'), { strict: true, today: '2026-12-24' }), /pending/);
    // Stale evidence fails strict even before the due date.
    assert.throws(() => assertPrimary(spec, fixture(1.5, '2026-09'), { strict: true, today: '2026-12-01' }), /stale/);
    // Missing evidence fails strict.
    assert.throws(() => assertPrimary(spec, { evidence: [] }, { strict: true, today: '2026-12-17' }), /missing/);
    // Non-strict never throws for pending/stale/missing.
    assert.equal(assertPrimary(spec, fixture(1.5, '2026-10'), { strict: false }).status, 'pending');
    assert.equal(assertPrimary(spec, fixture(1.5, '2026-09'), { strict: false }).status, 'stale');
    assert.equal(assertPrimary(spec, { evidence: [] }, { strict: false }).status, 'missing');
    // A changed value always fails, strict or not, for equal and newer periods.
    assert.throws(() => assertPrimary(spec, fixture(2.0, '2026-10'), { strict: false }), /demo primary/);
    assert.throws(() => assertPrimary(spec, fixture(2.0, '2026-11'), { strict: false }), /demo primary/);
    // A newer period with an unchanged value is stale (strict only).
    assert.equal(verifyPrimary(spec, fixture(1.5, '2026-11')).status, 'stale');
    // ok when the pinned period is the target.
    assert.equal(verifyPrimary({ ...spec, target: '2026-10' }, fixture(1.5, '2026-10')).status, 'ok');
    // A probe transport error is reported as unavailable and excused in strict.
    assert.equal(assertPrimary(spec, { errors: ['demo'], evidence: [] }, { strict: true, today: '2026-12-24' }).status, 'unavailable');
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
    assert.deepEqual(results.map((r) => r.key).sort(), PRIMARY_SPEC.map((s) => s.key).sort(), 'one result per wired primary');
});
