/**
 * ModPacks — data-only mod packs for the PWA (v4.254).
 *
 * Research base: GTA:SA mobile mods ride on CLEO/AndroidModLoader native
 * `.so` plugins (AML interface registry, CLEO5 opcode table). A web build
 * cannot load native code, so the clean-room equivalent here is a
 * manifest-validated, data-only pack: no functions, no eval (the CSP
 * forbids it), bounded sizes, and only two capability kinds — an extra
 * generative radio station and a Mission Studio job template.
 *
 * The validator is pure so the caps are unit-testable, and packs are
 * stored by id in localStorage, so a tampered store can only name a
 * built-in pack, never inject code or unbounded data.
 */

export const PACK_KINDS = ['radio', 'mission'];
export const MAX_PACKS = 8;
export const MAX_NAME = 40;

const ID_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
const VERSION_RE = /^\d+\.\d+\.\d+$/;
const WAVES = ['sine', 'square', 'sawtooth', 'triangle'];

/** Validate a pack manifest. Returns {ok, errors} or {ok, pack}. */
export function validatePack(pack) {
    const errors = [];
    if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
        return { ok: false, errors: ['pack must be an object'] };
    }
    if (typeof pack.id !== 'string' || !ID_RE.test(pack.id)) {
        errors.push('id: 1-32 lowercase letters, digits or hyphens');
    }
    const name = typeof pack.name === 'string' ? pack.name.trim() : '';
    if (!name || name.length > MAX_NAME) errors.push(`name: 1-${MAX_NAME} characters`);
    if (typeof pack.version !== 'string' || !VERSION_RE.test(pack.version)) {
        errors.push('version: must be x.y.z');
    }
    if (!PACK_KINDS.includes(pack.kind)) errors.push('kind: radio or mission');

    if (pack.kind === 'radio') {
        const st = pack.station;
        if (!st || typeof st !== 'object' || Array.isArray(st)) {
            errors.push('station: required for radio packs');
        } else {
            const sname = typeof st.name === 'string' ? st.name.trim() : '';
            if (!sname || sname.length > MAX_NAME) errors.push(`station.name: 1-${MAX_NAME} characters`);
            const root = Number(st.root);
            if (!Number.isFinite(root) || root < 55 || root > 880) errors.push('station.root: 55-880 Hz');
            const tempo = Number(st.tempo);
            if (!Number.isFinite(tempo) || tempo < 0.1 || tempo > 1) errors.push('station.tempo: 0.1-1 s');
            if (!WAVES.includes(st.wave)) errors.push('station.wave: sine/square/sawtooth/triangle');
            if (!Array.isArray(st.scale) || st.scale.length < 5 || st.scale.length > 7
                || st.scale.some(n => !Number.isInteger(n) || Math.abs(n) > 12)) {
                errors.push('station.scale: 5-7 semitone integers');
            }
            if (!Array.isArray(st.melody) || st.melody.length < 4 || st.melody.length > 16
                || st.melody.some(n => !Number.isInteger(n) || Math.abs(n) > 36)) {
                errors.push('station.melody: 4-16 integers');
            }
        }
    }

    if (pack.kind === 'mission') {
        const m = pack.mission;
        if (!m || typeof m !== 'object' || Array.isArray(m)) {
            errors.push('mission: required for mission packs');
        } else {
            const mname = typeof m.name === 'string' ? m.name.trim() : '';
            if (!mname || mname.length > MAX_NAME) errors.push(`mission.name: 1-${MAX_NAME} characters`);
            const to = typeof m.to === 'string' ? m.to.trim() : '';
            if (!to || to.length > 24) errors.push('mission.to: 1-24 characters');
            const x = Number(m.x);
            const z = Number(m.z);
            if (!Number.isFinite(x) || Math.abs(x) > 250) errors.push('mission.x: within ±250');
            if (!Number.isFinite(z) || Math.abs(z) > 250) errors.push('mission.z: within ±250');
            const reward = Number(m.reward);
            if (!Number.isFinite(reward) || reward < 10 || reward > 5000) errors.push('mission.reward: 10-5000');
        }
    }

    return errors.length ? { ok: false, errors } : { ok: true, pack };
}

/** Strip unknown fields and coerce validated numbers to a plain manifest. */
export function normalizePack(pack) {
    const base = {
        id: pack.id,
        name: String(pack.name).trim(),
        version: pack.version,
        kind: pack.kind,
    };
    if (pack.kind === 'radio') {
        base.station = {
            name: String(pack.station.name).trim(),
            root: Number(pack.station.root),
            tempo: Number(pack.station.tempo),
            wave: pack.station.wave,
            scale: pack.station.scale.slice(),
            melody: pack.station.melody.slice(),
        };
    } else if (pack.kind === 'mission') {
        base.mission = {
            name: String(pack.mission.name).trim(),
            to: String(pack.mission.to).trim(),
            x: Number(pack.mission.x),
            z: Number(pack.mission.z),
            reward: Number(pack.mission.reward),
        };
    }
    return base;
}

/** Install by id list; idempotent, capped, validates every manifest. */
export function installPack(installed, pack) {
    const res = validatePack(pack);
    if (!res.ok) return { ok: false, errors: res.errors, installed };
    const list = Array.isArray(installed) ? installed : [];
    if (list.some(p => p.id === pack.id)) return { ok: true, installed: list, already: true };
    if (list.length >= MAX_PACKS) return { ok: false, errors: [`max ${MAX_PACKS} packs installed`], installed: list };
    return { ok: true, installed: [...list, normalizePack(pack)] };
}

/** Remove a pack by id. */
export function removePack(installed, id) {
    return (Array.isArray(installed) ? installed : []).filter(p => p.id !== id);
}

/** Parse a persisted id list, keeping only strings that match the id rule. */
export function parseInstalled(raw) {
    try {
        const list = JSON.parse(raw || '[]');
        if (!Array.isArray(list)) return [];
        return [...new Set(list.filter(id => typeof id === 'string' && ID_RE.test(id)))].slice(0, MAX_PACKS);
    } catch (e) { return []; }
}

/** Resolve persisted ids against the built-in catalog (tamper-safe). */
export function resolvePacks(ids, catalog) {
    const byId = new Map((catalog || []).map(p => [p.id, p]));
    const out = [];
    for (const id of Array.isArray(ids) ? ids : []) {
        const p = byId.get(id);
        if (p && !out.some(x => x.id === p.id)) out.push(p);
    }
    return out;
}

/** Radio station payloads from installed packs. */
export function radioStationsFrom(installed) {
    return (installed || []).filter(p => p.kind === 'radio' && p.station).map(p => ({ ...p.station }));
}

/** Mission Studio job templates from installed packs. */
export function missionJobsFrom(installed) {
    return (installed || []).filter(p => p.kind === 'mission' && p.mission)
        .map(p => ({ ...p.mission, done: false }));
}

/** Built-in, data-only packs. No functions — JSON-shaped objects only. */
export const BUILTIN_PACKS = [
    {
        id: 'morning-kopi-fm',
        name: 'Morning Kopi FM',
        version: '1.0.0',
        kind: 'radio',
        station: {
            name: 'Morning Kopi FM — Chill',
            root: 246.94,
            tempo: 0.42,
            wave: 'sine',
            scale: [0, 2, 4, 7, 9],
            melody: [0, 4, 7, 9, 12, 9, 7, 4],
        },
    },
    {
        id: 'hawker-run',
        name: 'Hawker Run',
        version: '1.0.0',
        kind: 'mission',
        mission: { name: 'Hawker Run', to: 'Maxwell Food Centre', x: -34, z: 8, reward: 120 },
    },
];
