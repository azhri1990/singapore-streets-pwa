/**
 * HoopShot - timing minigame helpers for the basketball court.
 *
 * A shot meter sweeps 0..1 on a fixed cycle; the shot scores by how close it
 * lands to the ring at 0.5. Mirrors the lowrider bounce competition pattern
 * (sim-time phase, pure scoring, streak-free). Pure so tests pin the tuning.
 */

export const HOOP_CYCLE_SECONDS = 1.2;
export const HOOP_SHOTS = 10;

/** Meter position 0..1 for elapsed seconds (wraps every cycle). */
export function hoopPhase(elapsed) {
    const t = Math.max(0, Number(elapsed) || 0);
    const p = (t % HOOP_CYCLE_SECONDS) / HOOP_CYCLE_SECONDS;
    return Math.round(p * 1000) / 1000;
}

/** Points for a shot at a meter phase: 3 swish, 2 clean, 1 rim, 0 brick. */
export function shotScoreFor(phase) {
    const p = Math.abs(Number(phase) || 0) % 1;
    const off = Math.abs(p - 0.5);
    if (off <= 0.05) return 3;
    if (off <= 0.12) return 2;
    if (off <= 0.22) return 1;
    return 0;
}

/** Cash prize for the session score (max 30 points -> SGD 600). */
export function hoopPrize(score) {
    return Math.round(Math.max(0, Number(score) || 0) * 20);
}

export function hoopGrade(score) {
    const s = Number(score) || 0;
    return s >= 24 ? 'MVP' : s >= 15 ? 'Pro' : s >= 8 ? 'Street' : 'Rookie';
}
