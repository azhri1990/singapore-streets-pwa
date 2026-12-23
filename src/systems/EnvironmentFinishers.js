/**
 * Environmental finishers - Sleeping Dogs style.
 *
 * Grabbing an enemy and slamming them into a glowing environmental object is
 * that game's signature. Our melee targets can be downed near traffic, so the
 * hazard is a vehicle: a downed target within reach of one is finished into
 * it for a cash bonus, once. Pure so unit tests pin the tuning headless.
 */

export const ENV_FINISH_RADIUS = 4;
export const ENV_FINISH_BONUS = 150;

/** Nearest vehicle within radius of a point, with the finisher bonus. */
export function nearestHazard(targetX, targetZ, vehicles = [], radius = ENV_FINISH_RADIUS) {
    const tx = Number(targetX) || 0;
    const tz = Number(targetZ) || 0;
    const r = Math.max(0, Number(radius) || ENV_FINISH_RADIUS);
    let best = null;
    let bestD = Infinity;
    for (const v of vehicles || []) {
        const p = v?.mesh?.position || v?.position;
        if (!p || !Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.z))) continue;
        const d = Math.hypot(Number(p.x) - tx, Number(p.z) - tz);
        if (d <= r && d < bestD) { bestD = d; best = v; }
    }
    return best ? { vehicle: best, distance: bestD, bonus: ENV_FINISH_BONUS } : null;
}
