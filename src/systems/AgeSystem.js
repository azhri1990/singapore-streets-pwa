/**
 * AgeSystem - Sifu-style aging.
 *
 * Dying costs years: each WASTED ages the character, and every decade past 20
 * breaks a pendant coin - hits get stronger but the body takes less. The
 * health effect composes with the gym's max-health bonus instead of
 * overwriting it, and the damage multiplier is read once by combat.
 *
 * Pure helpers are exported so unit tests can pin the curve headless.
 */

export const AGE_START = 20;
export const AGE_DECADE = 10;

/** Years added by the Nth death (1-based): 1, 2, 3... capped at 5. */
export function yearsForDeath(deaths) {
    const n = Math.max(1, Math.floor(Number(deaths) || 1));
    return Math.min(5, n);
}

/** Multipliers from age: damage rises, max health falls, per decade. */
export function ageEffects(age) {
    const a = Math.max(AGE_START, Number(age) || AGE_START);
    const decades = Math.floor((a - AGE_START) / AGE_DECADE);
    return {
        healthMultiplier: Math.max(0.5, 1 - decades * 0.1),
        damageMultiplier: 1 + decades * 0.15,
    };
}

export class AgeSystem {
    constructor(game) {
        this.game = game;
        this.age = AGE_START;
        this.deaths = 0;
    }

    registerDeath() {
        this.deaths++;
        const before = this.age;
        this.age += yearsForDeath(this.deaths);
        this.applyToPlayer();
        const fx = ageEffects(this.age);
        try {
            this.game?.showNotification?.('⏳ AGED', `${before} → ${this.age}: +${Math.round((fx.damageMultiplier - 1) * 100)}% damage, ${Math.round((1 - fx.healthMultiplier) * 100)}% less max health.`);
        } catch (e) { /* ignore */ }
        try { this.game?.saveSystem?.save?.(); } catch (e) { /* ignore */ }
        return this.age;
    }

    healthMultiplier() { return ageEffects(this.age).healthMultiplier; }

    applyToPlayer() {
        const p = this.game?.player;
        if (!p) return;
        p.ageDamageMul = ageEffects(this.age).damageMultiplier;
        // The max-health ceiling is composed by the gym (base + muscle, x age),
        // so refresh it whenever the age changes instead of leaving it stale.
        try { this.game?.gymSystem?.applyEffects?.(); } catch (e) { /* ignore */ }
    }

    serialize() { return { age: this.age, deaths: this.deaths }; }

    restore(data) {
        if (!data || typeof data !== 'object') return false;
        this.age = Math.max(AGE_START, Number(data.age) || AGE_START);
        this.deaths = Math.max(0, Math.floor(Number(data.deaths) || 0));
        this.applyToPlayer();
        return true;
    }
}
