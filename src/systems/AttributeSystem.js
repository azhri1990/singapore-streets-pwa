/**
 * AttributeSystem - Yakuza-style four-attribute progression.
 *
 * Missions grant "stocks" of experience; the player assigns each stock to one
 * of four attributes (mined from Yakuza's Soul/Body/Technique/Essence):
 *   soul      -> flow gain in melee combat
 *   body      -> armour ceiling
 *   technique -> melee damage
 *   essence   -> extra flow refund on style finishers
 *
 * Effects are written onto the player as plain multipliers so they compose
 * with the gym/aging systems instead of overwriting them.
 *
 * Pure helpers are exported so unit tests can pin the curve headless.
 */

export const ATTRIBUTES = ['soul', 'body', 'technique', 'essence'];
export const ATTRIBUTE_LABELS = {
    soul: '🧠 Soul - flow gain',
    body: '💪 Body - armour',
    technique: '🥋 Technique - melee damage',
    essence: '✨ Essence - finisher refund',
};

/** Effects for the current attribute ranks. */
export function attributeEffects(ranks = {}) {
    const r = (k) => Math.max(0, Math.floor(Number(ranks[k]) || 0));
    return {
        flowGainMul: 1 + r('soul') * 0.05,
        armorBonus: r('body') * 10,
        meleeDamageMul: 1 + r('technique') * 0.04,
        finisherRefund: r('essence') * 2,
    };
}

export class AttributeSystem {
    constructor(game) {
        this.game = game;
        this.stocks = 0;
        this.ranks = { soul: 0, body: 0, technique: 0, essence: 0 };
    }

    grantStock(n = 1) {
        this.stocks += Math.max(0, Math.floor(Number(n) || 0));
        return this.stocks;
    }

    /** Spend one stock on an attribute; returns true when it was assigned. */
    assign(attr) {
        if (!ATTRIBUTES.includes(String(attr)) || this.stocks <= 0) return false;
        this.stocks--;
        this.ranks[attr]++;
        this.applyToPlayer();
        try { this.game?.saveSystem?.save?.(); } catch (e) { /* ignore */ }
        return true;
    }

    effects() { return attributeEffects(this.ranks); }

    applyToPlayer() {
        const p = this.game?.player;
        if (!p) return;
        const fx = this.effects();
        p.attrFlowMul = fx.flowGainMul;
        p.attrMeleeMul = fx.meleeDamageMul;
        p.finisherRefund = fx.finisherRefund;
        p.maxArmor = 100 + fx.armorBonus;
    }

    serialize() { return { stocks: this.stocks, ranks: { ...this.ranks } }; }

    restore(data) {
        if (!data || typeof data !== 'object') return false;
        this.stocks = Math.max(0, Math.floor(Number(data.stocks) || 0));
        for (const k of ATTRIBUTES) this.ranks[k] = Math.max(0, Math.floor(Number(data.ranks?.[k]) || 0));
        this.applyToPlayer();
        return true;
    }
}
