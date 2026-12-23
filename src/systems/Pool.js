/**
 * Pool - turn-based 2D physics minigame (SA had pool halls).
 *
 * A tiny deterministic billiards simulation: friction, wall bounces, elastic
 * ball-ball collisions and corner/middle pockets. A shot is simulated to rest
 * in one call, then the table is re-rendered - no real-time loop needed, which
 * keeps it fully unit-testable headless.
 */

export const POOL_TABLE = { w: 300, h: 160, pocketR: 12, ballR: 5 };
export const POOL_SHOTS = 5;

/** Fresh rack: cue ball on the left, eight object balls racked on the right. */
export function createPoolBalls() {
    const balls = [{ id: 0, x: 80, z: 80, vx: 0, vz: 0, potted: false }];
    const rack = [[210, 80], [222, 72], [222, 88], [234, 64], [234, 80], [234, 96], [246, 74], [246, 86]];
    rack.forEach(([x, z], i) => balls.push({ id: i + 1, x, z, vx: 0, vz: 0, potted: false }));
    return balls;
}

export function pocketCentres(table = POOL_TABLE) {
    return [[0, 0], [table.w / 2, 0], [table.w, 0], [0, table.h], [table.w / 2, table.h], [table.w, table.h]];
}

export function isPotted(b, table = POOL_TABLE) {
    return pocketCentres(table).some(([cx, cz]) => Math.hypot(b.x - cx, b.z - cz) < table.pocketR);
}

/** One physics step (mutates the balls, returns them). */
export function stepPool(balls, dt = 1 / 60, table = POOL_TABLE) {
    const r = table.ballR;
    for (const b of balls) {
        if (b.potted) continue;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        const damp = Math.exp(-1.4 * dt);
        b.vx *= damp;
        b.vz *= damp;
        if (Math.abs(b.vx) < 0.5) b.vx = 0;
        if (Math.abs(b.vz) < 0.5) b.vz = 0;
        if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx); }
        if (b.x > table.w - r) { b.x = table.w - r; b.vx = -Math.abs(b.vx); }
        if (b.z < r) { b.z = r; b.vz = Math.abs(b.vz); }
        if (b.z > table.h - r) { b.z = table.h - r; b.vz = -Math.abs(b.vz); }
        if (isPotted(b, table)) { b.potted = true; b.vx = 0; b.vz = 0; }
    }
    for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (a.potted) continue;
        for (let j = i + 1; j < balls.length; j++) {
            const b = balls[j];
            if (b.potted) continue;
            const dx = b.x - a.x, dz = b.z - a.z;
            const d = Math.hypot(dx, dz);
            if (d === 0 || d >= r * 2) continue;
            const nx = dx / d, nz = dz / d;
            const overlap = r * 2 - d;
            a.x -= (nx * overlap) / 2; a.z -= (nz * overlap) / 2;
            b.x += (nx * overlap) / 2; b.z += (nz * overlap) / 2;
            const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
            if (rel < 0) {
                const imp = -rel * 0.95;
                a.vx -= imp * nx; a.vz -= imp * nz;
                b.vx += imp * nx; b.vz += imp * nz;
            }
        }
    }
    return balls;
}

export function allStopped(balls) {
    return (balls || []).every((b) => b.potted || Math.abs(b.vx) + Math.abs(b.vz) < 0.5);
}

/** Run the shot to rest (bounded) and return the potted ids. */
export function simulateShot(balls, maxSteps = 900) {
    const potted = [];
    const collect = () => { for (const b of balls) if (b.potted && !potted.includes(b.id)) potted.push(b.id); };
    for (let i = 0; i < maxSteps && !allStopped(balls); i++) {
        stepPool(balls, 1 / 60);
        collect();
    }
    collect();
    return potted;
}

/** Cash for the session's potted balls. */
export function poolPrize(pottedCount) {
    return Math.round(Math.max(0, Number(pottedCount) || 0) * 25);
}
