/**
 * Burglary - GTA SA-style night break-ins (v4.373, pure core).
 *
 * SA had burglary missions: sneak into houses at night, grab valuables
 * without tripping the noise meter, bail out, fence the goods. This
 * module is the headless core: the loot table, the noise model and the
 * seeded item order. The panel UI lives in GTAExpansionSystem and the
 * payout goes through the existing loot bag -> pawnshop fence chain.
 *
 * Pure helpers are exported so unit tests can pin the risk/reward math.
 */
import { turfRng } from './TurfClub.js';

export const BURGLARY_ITEMS = [
    { id: 'cash', icon: '💵', label: 'Cash stash', value: 150, noise: 12 },
    { id: 'tv', icon: '📺', label: 'Flat-screen TV', value: 120, noise: 18 },
    { id: 'watch', icon: '⌚', label: 'Gold watch', value: 280, noise: 20 },
    { id: 'laptop', icon: '💻', label: 'Laptop', value: 260, noise: 22 },
    { id: 'vase', icon: '🏺', label: 'Antique vase', value: 200, noise: 30 },
    { id: 'jewellery', icon: '💍', label: 'Jewellery box', value: 340, noise: 40 },
];

export const NOISE_LIMIT = 100;

/** Noise after grabbing an item (capped just past the limit). */
export function noiseAfter(noise, item) {
    const n = Math.max(0, Number(noise) || 0);
    const add = Math.max(0, Number(item?.noise) || 0);
    return Math.min(NOISE_LIMIT + 1, n + add);
}

/** Whether the homeowner is now awake (noise went over the limit). */
export function isCaught(noise) {
    return (Number(noise) || 0) > NOISE_LIMIT;
}

/** Total value of the items in the bag. */
export function lootValue(items) {
    return (items || []).reduce((sum, i) => sum + (Number(i?.value) || 0), 0);
}

/** Seeded order of the loot table for one break-in (deterministic per seed). */
export function burglaryOrder(seed, items = BURGLARY_ITEMS) {
    const rng = turfRng(seed);
    return items
        .map((item, i) => ({ item, i, k: rng() }))
        .sort((a, b) => a.k - b.k)
        .map((e) => e.i);
}

/** The best item index in the current run for a "grab the most valuable" hint. */
export function bestItemIndex(order, grabbed, items = BURGLARY_ITEMS) {
    let best = -1;
    let bestValue = -1;
    for (const i of order || []) {
        if (grabbed?.has?.(i)) continue;
        const v = Number(items[i]?.value) || 0;
        if (v > bestValue) { bestValue = v; best = i; }
    }
    return best;
}
