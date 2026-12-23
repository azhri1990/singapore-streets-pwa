/**
 * Interrogation rewards - Punisher-style questioning of a downed suspect.
 *
 * When a melee hit downs an opponent (health reaches 0), the suspect can be
 * questioned once: cash and a wanted-level reduction are the reward. Pure so
 * unit tests can pin the tuning headless.
 */

export const INTERROGATION_MIN_DAMAGE = 20;

/** Reward for downing a suspect, or null when nothing is there to question.
 *  Inputs are the pre-hit health, the hit damage and the current wanted level. */
export function interrogationOutcome({ healthBefore = 0, damage = 0, wanted = 0 } = {}) {
    const before = Math.max(0, Number(healthBefore) || 0);
    const dmg = Math.max(0, Number(damage) || 0);
    if (dmg < INTERROGATION_MIN_DAMAGE) return null;
    if (before - dmg > 0) return null; // target still standing
    const stars = Math.max(0, Math.floor(Number(wanted) || 0));
    return {
        cash: Math.min(300, 50 + Math.floor(dmg) * 5),
        heatDrop: Math.min(2, stars),
    };
}
