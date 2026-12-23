/**
 * GymSystem - SA-style body stats (muscle / fat / stamina).
 *
 * San Andreas trained CJ at the gym: weights grew muscle, the treadmill grew
 * stamina, and body fat slowed him down. This is the same loop for Singapore
 * Streets: the Activities app runs the exercises, muscle raises max health,
 * stamina raises run speed and fat drags both down. Exercise cooldowns run on
 * sim time from update(dt) - never wall clock - and the stats persist through
 * SaveSystem.
 *
 * Pure helpers are exported so unit tests can pin the tuning headless.
 */

export const BODY_STAT_MIN = 0;
export const BODY_STAT_MAX = 100;

export const GYM_EXERCISES = {
    weights: { stat: 'muscle', label: '🏋️ Weight Bench', delta: 4, cooldown: 25 },
    cardio: { stat: 'stamina', label: '🏃 Treadmill', delta: 3, cooldown: 20 },
    sauna: { stat: 'fat', label: '🧖 Sauna', delta: -3, cooldown: 30 },
};

export const GYM_DEFAULT_STATS = { muscle: 20, fat: 15, stamina: 25 };

/** Clamp a body stat into 0..100; non-finite input becomes the minimum. */
export function clampBodyStat(value) {
    const v = Number(value);
    if (!Number.isFinite(v)) return BODY_STAT_MIN;
    return Math.max(BODY_STAT_MIN, Math.min(BODY_STAT_MAX, v));
}

/** Diminishing returns: the higher the stat, the smaller each session. */
export function trainingGain(delta, current) {
    const d = Number(delta) || 0;
    if (d === 0) return 0;
    const c = clampBodyStat(current);
    const scale = Math.max(0.15, 1 - c / 120); // 1.0 at 0, ~0.17 at 100
    return Math.sign(d) * Math.max(1, Math.round(Math.abs(d) * scale));
}

/** Gameplay effects derived from the three body stats. */
export function bodyStatEffects(stats = {}) {
    const muscle = clampBodyStat(stats.muscle);
    const fat = clampBodyStat(stats.fat);
    const stamina = clampBodyStat(stats.stamina);
    return {
        runMultiplier: Math.max(0.85, Math.min(1.25, 1 + stamina / 500 - fat / 800)),
        maxHealthBonus: Math.round(muscle / 4), // up to +25 HP
        staminaRegen: 1 + stamina / 200, // up to 1.5x
    };
}

export class GymSystem {
    constructor(game) {
        this.game = game;
        this.stats = { ...GYM_DEFAULT_STATS };
        this.cooldowns = {}; // exerciseId -> seconds left (sim time)
        this.totalSessions = 0;
        this._baseRunSpeed = 0;
        this._baseMaxHealth = 0;
        this._applied = null;
    }

    update(delta) {
        const dt = Math.max(0, Number(delta) || 0);
        for (const id of Object.keys(this.cooldowns)) {
            const left = this.cooldowns[id] - dt;
            if (left <= 0) delete this.cooldowns[id];
            else this.cooldowns[id] = left;
        }
        // The player may be created after this system; apply once it exists.
        if (!this._applied && this.game?.player) this.applyEffects();
    }

    ready(id) { return !(this.cooldowns[id] > 0); }

    cooldownLeft(id) { return this.cooldowns[id] || 0; }

    /** Run one exercise; returns { stat, before, after } or null when blocked. */
    train(id) {
        const ex = GYM_EXERCISES[id];
        if (!ex || !this.ready(id)) return null;
        const before = this.stats[ex.stat];
        this.stats[ex.stat] = clampBodyStat(before + trainingGain(ex.delta, before));
        this.cooldowns[id] = ex.cooldown;
        this.totalSessions++;
        this.applyEffects();
        return { stat: ex.stat, before, after: this.stats[ex.stat] };
    }

    effects() { return bodyStatEffects(this.stats); }

    applyEffects() {
        const player = this.game?.player;
        if (!player) return;
        if (!this._baseRunSpeed) this._baseRunSpeed = Number(player.runSpeed) || 9;
        if (!this._baseMaxHealth) this._baseMaxHealth = Number(player.maxHealth) || 100;
        const fx = this.effects();
        player.runSpeed = this._baseRunSpeed * fx.runMultiplier;
        player.maxHealth = (this._baseMaxHealth + fx.maxHealthBonus) * (this.game?.ageSystem?.healthMultiplier?.() ?? 1); // aging shrinks the ceiling
        this._applied = fx;
    }

    serialize() {
        return { stats: { ...this.stats }, totalSessions: this.totalSessions };
    }

    restore(data) {
        if (!data || typeof data !== 'object') return false;
        const stats = data.stats || {};
        for (const key of Object.keys(GYM_DEFAULT_STATS)) {
            if (Number.isFinite(Number(stats[key]))) this.stats[key] = clampBodyStat(stats[key]);
        }
        this.totalSessions = Math.max(0, Math.floor(Number(data.totalSessions) || 0));
        this.applyEffects();
        return true;
    }
}
