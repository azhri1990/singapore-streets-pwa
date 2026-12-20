/**
 * Turf Club SG - GTA SA-style horse betting (v4.370).
 *
 * GTA SA's Inside Track betting shop is one of the few SA features this
 * project lacked (the casino only has slots + blackjack). Six runners with
 * fixed odds; a seeded race decides the winner, so a race is reproducible
 * and unit-testable without a renderer. Payout is the classic pari-mutuel
 * shape: a winning ticket returns stake x odds, a losing ticket returns 0.
 */
export const TURF_RUNNERS = [
    { name: 'Marina Mirage', odds: 2.5 },
    { name: 'Orchard Flash', odds: 3.2 },
    { name: 'Kallang Comet', odds: 4.0 },
    { name: 'Sentosa Star', odds: 5.5 },
    { name: 'Jurong Thunder', odds: 7.0 },
    { name: 'Geylang Wildcard', odds: 9.0 },
];

/** mulberry32: tiny deterministic PRNG (same seed, same race). */
export function turfRng(seed) {
    let a = (Number(seed) || 0) >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Finishing order (runner indices, winner first) for a seed. */
export function raceOrder(runners, seed) {
    const rng = turfRng(seed);
    return runners
        .map((r, i) => ({ i, score: (1 / Math.max(1.01, Number(r.odds) || 9)) * (0.55 + rng() * 0.9) }))
        .sort((a, b) => b.score - a.score)
        .map((e) => e.i);
}

/** Cash returned on a ticket: stake x odds when it wins, else 0. */
export function betPayout(stake, odds, won) {
    if (!won) return 0;
    const s = Math.max(0, Number(stake) || 0);
    return Math.round(s * Math.max(1, Number(odds) || 1));
}

/** v4.397 place bet: pays at a fraction of the win odds when the runner
 *  finishes in the top two (position is 1-based; the classic place pool
 *  pays less than win because more tickets share it). */
export function placePayout(stake, odds, position) {
    const pos = Math.max(1, Math.round(Number(position) || 99));
    if (pos > 2) return 0;
    const s = Math.max(0, Number(stake) || 0);
    const o = Math.max(1, Number(odds) || 1);
    return Math.round(s * Math.max(1, 1 + (o - 1) * 0.4));
}
