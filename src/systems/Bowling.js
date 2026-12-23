/**
 * Bowling - two-stage timing minigame (aim, then power).
 *
 * A sweeping meter sets the aim, then a sawtooth sets the power; the pin
 * count comes from how close the aim is to the pocket and the power to its
 * sweet spot. Five frames per session, cash by pin total.
 *
 * Pure helpers are exported so unit tests can pin the tuning headless.
 */

export const BOWLING_FRAMES = 5;
export const BOWLING_METER_SECONDS = 1.2;

/** Linear aim sweep -1..1 for a meter phase 0..1 (0 is dead centre at 0.5). */
export function aimFrom(phase) {
    const p = Math.abs(Number(phase) || 0) % 1;
    return Math.round((p * 2 - 1) * 100) / 100;
}

/** Sawtooth 0..1 power for a meter phase 0..1. */
export function powerFrom(phase) {
    const p = Math.abs(Number(phase) || 0) % 1;
    return Math.round(p * 100) / 100;
}

/** Pins knocked for an aim offset (-1..1) and power (0..1); 0.72 power is the pocket. */
export function pinsFor(aimOffset, power) {
    const off = Math.abs(Number(aimOffset) || 0);
    const pw = Math.max(0, Math.min(1, Number(power) || 0));
    if (pw < 0.15) return 0; // gutter ball
    const aimPenalty = off * 12;
    const powerPenalty = Math.abs(pw - 0.72) * 18;
    return Math.max(0, Math.min(10, Math.round(10 - aimPenalty - powerPenalty)));
}

/** Total pins across frames (simple total; no strike-chain scoring). */
export function bowlingScore(frames = []) {
    return (frames || []).reduce((sum, n) => sum + Math.max(0, Math.min(10, Number(n) || 0)), 0);
}

/** Cash for the session total (max 50 pins -> SGD 600). */
export function bowlingPrize(score) {
    return Math.round(Math.max(0, Number(score) || 0) * 12);
}
