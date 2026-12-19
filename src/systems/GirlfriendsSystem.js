/**
 * GirlfriendsSystem - GTA SA-style dating (v4.374).
 *
 * SA had girlfriends you met, gifted and dated, with rewards at high
 * relationship levels. This is the headless core: the girlfriend roster,
 * affection math, gift preferences and the one-time rewards per tier.
 * The Dates phone app (GTAVISystems._renderDates) renders it, and the
 * state is saved with the city save.
 *
 * Pure helpers are exported so unit tests can pin the relationship math.
 */

export const GIRLFRIENDS = [
    { id: 'mei', name: 'Auntie Mei', icon: '👩‍🍳', likes: 'dinner', meet: 'Maxwell Food Centre' },
    { id: 'priya', name: 'Priya', icon: '👩🏽‍🎤', likes: 'flowers', meet: 'Little India' },
    { id: 'sora', name: 'Sora', icon: '👩🏻‍🎬', likes: 'movie', meet: 'Cathay Cineleisure' },
];

export const AFFECTION_MAX = 100;
/** Actions: affection gained, and the cash cost (0 = free). */
export const DATE_ACTIONS = {
    call: { label: 'Call', icon: '💬', gain: 3, cost: 0 },
    flowers: { label: 'Flowers', icon: '🌺', gain: 12, cost: 80 },
    dinner: { label: 'Dinner', icon: '🍜', gain: 10, cost: 60 },
    movie: { label: 'Movie', icon: '🎬', gain: 14, cost: 100 },
};
/** Extra affection when the action matches her preference. */
export const LIKED_BONUS = 6;
/** One-time rewards at affection tiers (cash paid once each). */
export const AFFECTION_REWARDS = [
    { at: 25, cash: 100, label: 'She pays for kopi' },
    { at: 50, cash: 250, label: 'She lends you her car fund' },
    { at: 100, cash: 500, label: 'Girlfriend - she moves you up' },
];

/** Clamp affection into 0..AFFECTION_MAX. */
export function affectionAfter(current, delta) {
    return Math.max(0, Math.min(AFFECTION_MAX, (Number(current) || 0) + (Number(delta) || 0)));
}

/** Gain for an action on a girlfriend (preference bonus included). */
export function actionGain(girlfriendId, action) {
    const a = DATE_ACTIONS[action];
    if (!a) return 0;
    const gf = GIRLFRIENDS.find((g) => g.id === girlfriendId);
    return a.gain + (gf && gf.likes === action ? LIKED_BONUS : 0);
}

/** Whether affection has reached the girlfriend level. */
export function isGirlfriend(affection) {
    return (Number(affection) || 0) >= AFFECTION_MAX;
}

/** Tier rewards newly crossed going from `before` to `after`. */
export function rewardsCrossed(before, after) {
    const b = Number(before) || 0;
    const a = Number(after) || 0;
    return AFFECTION_REWARDS.filter((r) => a >= r.at && b < r.at);
}

/** Current tier for an affection value (last reward at or below it). */
export function tierFor(affection) {
    const a = Number(affection) || 0;
    let tier = null;
    for (const r of AFFECTION_REWARDS) if (a >= r.at) tier = r;
    return tier;
}

export class GirlfriendsSystem {
    constructor(game) {
        this.game = game;
        this.affection = Object.fromEntries(GIRLFRIENDS.map((g) => [g.id, 0]));
    }

    affectionOf(id) { return this.affection[id] || 0; }

    isGirlfriend(id) { return isGirlfriend(this.affectionOf(id)); }

    /**
     * Apply one action. Returns { gain, rewards } or null when the player
     * cannot afford it or the girlfriend is already maxed out.
     */
    applyAction(id, action, canPay) {
        const a = DATE_ACTIONS[action];
        if (!a) return null;
        const before = this.affectionOf(id);
        if (before >= AFFECTION_MAX && action !== 'call') return null;
        if (a.cost > 0 && !canPay) return null;
        const after = affectionAfter(before, actionGain(id, action));
        this.affection[id] = after;
        const rewards = rewardsCrossed(before, after);
        return { gain: after - before, rewards };
    }

    serialize() { return { affection: { ...this.affection } }; }

    restore(data = {}) {
        for (const g of GIRLFRIENDS) {
            const v = Number(data.affection?.[g.id]);
            this.affection[g.id] = Number.isFinite(v) ? Math.max(0, Math.min(AFFECTION_MAX, v)) : 0;
        }
    }
}
