/**
 * GameLoop.js - Fixed timestep game loop
 * No steady-state allocation - reuse objects per frame
 */

// v4.21: pure fixed-step accumulator core (gta7-architecture pass — the
// loop math lives in a DOM-free, unit-testable function; SingaporeGame's
// _consumeFixedSteps delegates here). Semantics identical to v4.18:
// accumulate real elapsed ms (capped 250ms), consume whole steps at
// stepHz, at most maxSteps per call, backlog dropped at the cap.
export function consumeFixedSteps(state, elapsedMs, stepHz = 30, maxSteps = 4) {
    const STEP_MS = 1000 / (stepHz || 30);
    state._simAcc = Math.min((state._simAcc || 0) + Math.max(0, elapsedMs || 0), 250);
    let steps = 0;
    while (state._simAcc >= STEP_MS && steps < maxSteps) { state._simAcc -= STEP_MS; steps++; }
    if (steps === maxSteps) state._simAcc = 0;
    return steps;
}

// v4.23: render-interpolation alpha foundation (gta7 GameLoop passes alpha
// to render; SG exposes it in benchmark stats — interpolation of entity
// transforms is future work, the fraction itself is exact today).
export function simAlpha(state, stepHz = 30) {
    const STEP_MS = 1000 / (stepHz || 30);
    return Math.max(0, Math.min(1, (state?._simAcc || 0) / STEP_MS));
}

// v4.63: movement-gated recull (gta7 R007 budget pattern) — authored/prop
// distance culling sweeps every registry each sim step, but visibility
// radii are >=75m with a 15% hysteresis band, so re-running the sweep
// only after the player moves >=3m (or lodScale changes, or 30 calls
// pass as a safety net) is visually equivalent and far cheaper. Pure
// stateful helper like consumeFixedSteps; unit-tested.
export function consumeCullGate(state, x, z, lodScale, moveEps = 3, maxCalls = 30) {
    state._cullCalls = (state._cullCalls || 0) + 1;
    const dx = x - (state._cullX ?? x);
    const dz = z - (state._cullZ ?? z);
    const moved = state._cullX !== undefined && (dx * dx + dz * dz >= moveEps * moveEps);
    const due = state._cullX === undefined || state._cullLodScale !== lodScale || moved || state._cullCalls >= maxCalls;
    if (due) {
        state._cullX = x;
        state._cullZ = z;
        state._cullLodScale = lodScale;
        state._cullCalls = 0;
    }
    return due;
}

// v4.112: ERP toll rate from base rate (idempotent). The previous
// inline form multiplied rate by 1.5 EVERY sim step during peak
// hours — exponential explosion to Infinity within seconds.
export function erpRateFor(baseRate, active) {
    const b = Number.isFinite(baseRate) ? baseRate : 0;
    return active ? b * 1.5 : b;
}

// v4.84: keyboard-remap lookup (SettingsOverlay Controls tab). Pure:
// returns the remapped KeyboardEvent.code for an action, or fallback.
export function remapKey(remap, action, fallback) {
    const v = remap?.[action];
    return (typeof v === 'string' && v.length > 0) ? v : fallback;
}

// v4.25: shortest-arc angle interpolation for render-alpha visuals
// (gta7 GameLoop passes alpha to render; SG applies it to the player
// vehicle transform between sim steps). Pure, unit-tested.
// v4.37: chase-camera framing (gta7 followCam pattern, pure/unit-tested).
// followDistance: camera trails closer as speed rises (eye-lag comp),
// never closer than half the resting distance.
export function followDistance(distance, speedPull, speed) {
    return Math.max(distance * 0.5, distance - Math.abs(speed || 0) * (speedPull || 0));
}
// lookLead: full forward lead (cancels speed lag), partial lateral lead
// (slideSwing fraction left as bounded swing, capped by maxSwing).
export function lookLead(stiffness, vForward, vLateral, slideSwing = 0, maxSwing = Infinity) {
    const k = stiffness || 1;
    const fullLateral = vLateral / k;
    const swing = Math.max(-maxSwing, Math.min(maxSwing, fullLateral * (slideSwing || 0)));
    return { forward: vForward / k, lateral: fullLateral - swing };
}

export function interpAngle(a, b, t) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
}

export class GameLoop {
    constructor(fdx, options = {}) {
        this._fdx = fdx;
        this._fpsCap = options.fpsCap || 60;
        this._maxDelta = 0.1; // Cap delta
        this._fixedTimestep = 1 / 60;
        this._running = false;
        this._animationFrameId = null;
        this._lastFrameTime = 0;
        this._accumulator = 0;
        this._state = null; // Will hold game state

        // Performance metrics
        this._frameCount = 0;
        this._frameTimes = [];
    }

    get fdx() { return this._fdx; }
    get fpsCap() { return this._fpsCap; }
    get running() { return this._running; }

    start() {
        if (this._running) return;
        this._running = true;
        this._animationFrameId = requestAnimationFrame((time) => this.tick(time));
    }

    stop() {
        this._running = false;
        if (this._animationFrameId) {
            cancelAnimationFrame(this._animationFrameId);
            this._animationFrameId = null;
        }
    }

    tick = (time) => {
        if (!this._running) return;
        this._animationFrameId = requestAnimationFrame((t) => this.tick(t));

        const now = time || performance.now();
        const elapsed = now - this._lastFrameTime;
        this._lastFrameTime = now;

        // FPS cap
        const frameInterval = 1000 / this._fpsCap;
        if (elapsed < frameInterval) return;
        this._lastFrameTime = now - (elapsed % frameInterval);

        // Fixed timestep
        this._accumulator = Math.min(this._accumulator + Math.min(elapsed, 100) / 1000, this._maxDelta);
        let delta = this._accumulator; // v3.97: let (decremented in fixed-step loop)
        let steps = 0;
        while (delta > 0 && steps < 4) {
            this._step(this._fixedTimestep);
            delta -= this._fixedTimestep;
            steps++;
        }

        // Render
        this._render();
    };

    _step(dt) {
        if (this._state) {
            this._state.update(dt);
        }
    }

    _render() {
        // Delegate rendering to backend/state
        if (this._state) {
            this._state.render();
        }
    }

    getStats() {
        return {
            frameCount: this._frameCount,
            averageFrameTime: this._frameTimes.length > 0 ? this._frameTimes.reduce((a, b) => a + b, 0) / this._frameTimes.length : 0
        };
    }
}