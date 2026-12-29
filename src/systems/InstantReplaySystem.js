/**
 * InstantReplaySystem — minimal rolling gameplay snapshot buffer (OpenCity-inspired).
 * Records lightweight state snapshots for recent replay/debug/telemetry use.
 * No UI/main-loop hard dependency: callers feed snapshots when available.
 */
export function cloneReplaySnapshot(frame) {
    if (!frame || typeof frame !== 'object') return null;
    const out = { t: Number(frame.t) || 0 };
    if (frame.player) {
        const p = frame.player;
        out.player = {
            x: +((p.x ?? 0).toFixed?.(2) ?? p.x ?? 0),
            y: +((p.y ?? 0).toFixed?.(2) ?? p.y ?? 0),
            z: +((p.z ?? 0).toFixed?.(2) ?? p.z ?? 0),
            vx: +((p.vx ?? 0).toFixed?.(2) ?? p.vx ?? 0),
            vz: +((p.vz ?? 0).toFixed?.(2) ?? p.vz ?? 0),
            inVehicle: !!p.inVehicle,
        };
    }
    if (frame.camera) {
        const c = frame.camera;
        out.camera = {
            x: +((c.x ?? 0).toFixed?.(2) ?? c.x ?? 0),
            y: +((c.y ?? 0).toFixed?.(2) ?? c.y ?? 0),
            z: +((c.z ?? 0).toFixed?.(2) ?? c.z ?? 0),
        };
    }
    if (frame.wanted) {
        out.wanted = { stars: Number(frame.wanted.stars) || 0, heat: Number(frame.wanted.heat) || 0 };
    }
    if (Array.isArray(frame.vehicles)) {
        out.vehicles = frame.vehicles.slice(0, 8).map(v => ({
            id: v?.id ?? null,
            x: +((v?.x ?? 0).toFixed?.(2) ?? v?.x ?? 0),
            y: +((v?.y ?? 0).toFixed?.(2) ?? v?.y ?? 0),
            z: +((v?.z ?? 0).toFixed?.(2) ?? v?.z ?? 0),
        }));
    }
    return out;
}

export class InstantReplaySystem {
    constructor({ seconds = 20, hz = 10 } = {}) {
        this.seconds = Math.max(1, Number(seconds) || 20);
        this.hz = Math.max(1, Number(hz) || 10);
        this.maxFrames = Math.floor(this.seconds * this.hz);
        this.buffer = [];
        this.accum = 0;
        this.enabled = true;
        this.totalRecorded = 0;
        this.playbackActive = false; // OpenCity-inspired state flag
    }

    clear() {
        this.buffer = [];
        this.accum = 0;
        this.totalRecorded = 0;
    }

    record(dt, frame) {
        if (!this.enabled || this.playbackActive || !frame) return false;
        this.accum += Math.max(0, Number(dt) || 0);
        const step = 1 / this.hz;
        let recorded = false;
        while (this.accum >= step) {
            this.accum -= step;
            const snap = cloneReplaySnapshot(frame);
            if (!snap) break;
            this.buffer.push(snap);
            this.totalRecorded++;
            recorded = true;
            if (this.buffer.length > this.maxFrames) this.buffer.shift();
        }
        return recorded;
    }

    getLength() { return this.buffer.length; }
    getDurationSeconds() { return this.buffer.length / this.hz; }
    getLatest() { return this.buffer.length ? this.buffer[this.buffer.length - 1] : null; }
    getBuffer() { return this.buffer.slice(); }

    markEvent(name, data = {}) {
        const last = this.getLatest();
        if (!last) return false;
        last.events = last.events || [];
        if (last.events.length < 12) last.events.push({ name: String(name || 'event'), data });
        return true;
    }

    exportJSON() {
        const frames = this.getBuffer();
        const eventCount = frames.reduce((n, f) => n + (Array.isArray(f.events) ? f.events.length : 0), 0);
        return {
            format: 'singapore-streets-replay-v1',
            exportedAt: Date.now(),
            hz: this.hz,
            seconds: this.seconds,
            frameCount: frames.length,
            eventCount,
            frames,
        };
    }
}
