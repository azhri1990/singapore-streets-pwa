import { COLLECTIBLE_SETS } from './GTAStandardSystem.js';
import { MRTStations } from './MRTTravelSystem.js';

/**
 * MobileRebuildSystem - unified cross-genre layer for the mobile rebuild.
 *
 * Merges the mined reference games (MINING-LOG.md) into one touch-first
 * action bar driving the existing systems: Hitman/Manhunt stealth takedowns,
 * Watch Dogs grid hacks, Punisher interrogations, Sleeping Dogs/Yakuza
 * brawler combos, Sifu structure/aging, Tomb Raider/Uncharted salvage,
 * NFS drift banking, Matrix/Max Payne bullet-time focus. Live wiring:
 * bullet time drives game._focusActive (0.35x slow-mo), takedowns kick the
 * camera via player.addShake, hacks delegate to
 * SmartNationHackingSystem.attemptHack when that lazy system is loaded,
 * strikes swing through CombatSystem, interrogations question the nearest
 * downed suspect via CombatSystem._interrogate, salvage magnet-claims live
 * pickups (collectibles, then attraction visits, then station EZ-Link
 * cards), recover heals the player and restores stamina. Score, cells and
 * station pickups persist through SaveSystem (systems.mobileRebuild).
 *
 * Pure helpers are exported for headless unit tests; the class only touches
 * the game through guarded optional calls, and every timer runs on sim dt
 * (accumulated in update), never the wall clock.
 */

export const MOBILE_ACTIONS = {
    takedown:    { label: '🎯 Takedown',   genre: 'Hitman/Manhunt',      cooldown: 2,   score: 150 },
    hack:        { label: '📡 Hack',       genre: 'Watch Dogs',          cooldown: 5,   score: 120 },
    interrogate: { label: '❓ Interrogate', genre: 'Punisher',           cooldown: 3,   score: 80 },
    strike:      { label: '👊 Strike',     genre: 'Sleeping Dogs/Yakuza', cooldown: 0.35, score: 40 },
    salvage:     { label: '💎 Salvage',    genre: 'Tomb Raider/Uncharted', cooldown: 1,  score: 0 },
    bankDrift:   { label: '💨 Bank Drift', genre: 'Need for Speed',      cooldown: 1,   score: 0 },
    bulletTime:  { label: '⏱ Focus',      genre: 'Matrix/Max Payne',    cooldown: 0.5, score: 0 },
    recover:     { label: '🧘 Recover',    genre: 'Sifu',                cooldown: 8,   score: 0 },
};
export const TOUCH_ACTIONS = Object.keys(MOBILE_ACTIONS);

export const FOCUS_MAX = 100;
export const FOCUS_DRAIN = 25; // per second in bullet time
export const FOCUS_REGEN = 8;  // per second out of bullet time
export const FOCUS_START_COST = 20;
export const STRUCTURE_MAX = 100;
export const STRUCTURE_REGEN = 4; // per second after the calm window
export const STRUCTURE_CALM = 3;  // seconds since last hit before regen
export const COMBO_WINDOW = 2.5;  // seconds to keep a strike chain alive
export const SALVAGE_TIERS = [25, 60, 120, 250];
export const SALVAGE_RADIUS = 6; // metres: salvage-magnet claim radius (walk-over is 2.2)
export const SALVAGE_ATTRACTION_RADIUS = 8;
export const SALVAGE_MRT_RADIUS = 8;
export const EZLINK_PICKUP_BALANCE = 10; // SGD credited to the found card
export const EZLINK_PICKUP_POINTS = 30;
export const BAR_Z_INDEX = 10080; // above the cutscene/dialogue layer (10070)
export const TOUCH_TARGET_MIN_PX = 44; // platform minimum touch target

/** Police sight multiplier: night shrinks vision, a disguise shrinks it more. */
export function sightFactor(ctx = {}) {
    const night = ctx.night ? 0.7 : 1;
    const disguised = ctx.disguised ? 0.85 : 1;
    return night * disguised;
}

/** Wanted heat for an action. Stealth only stays heat-free when unseen. */
export function heatFor(actionId, ctx = {}) {
    const seen = Math.max(0, Number(ctx.witnesses) || 0) > 0;
    switch (actionId) {
        case 'takedown': return seen ? Math.round(2 * sightFactor(ctx)) || 1 : 0;
        case 'hack': return ctx.traced ? 1 : 0;
        case 'interrogate': return seen ? 1 : 0;
        case 'strike': return seen && ctx.combo >= 5 ? 1 : 0;
        default: return 0;
    }
}

/** Brawler chain multiplier: +1x per 4 chained strikes, capped at 5x. */
export function strikeMultiplier(chain) {
    return Math.min(5, 1 + Math.floor(Math.max(0, Number(chain) || 0) / 4));
}

/** Points for an action; salvage/bankDrift score comes from their own state. */
export function scoreFor(actionId, ctx = {}) {
    const def = MOBILE_ACTIONS[actionId];
    if (!def) return 0;
    if (actionId === 'strike') return def.score * strikeMultiplier(ctx.combo || 0);
    if (actionId === 'takedown' && !(Number(ctx.witnesses) > 0)) return def.score + 50; // silent bonus
    return def.score;
}

/** Deterministic salvage tier (0-3) for a world cell, from a position hash. */
export function salvageTier(x, z) {
    let h = (Math.floor(Number(x) || 0) * 374761393 + Math.floor(Number(z) || 0) * 668265263) >>> 0;
    h = ((h ^ (h >> 13)) * 1274126177) >>> 0;
    return ((h ^ (h >> 16)) >>> 0) % SALVAGE_TIERS.length;
}

export function salvageCellKey(x, z) {
    return `${Math.floor((Number(x) || 0) / 5)},${Math.floor((Number(z) || 0) / 5)}`;
}

/** Salvage payout: full first dig in a cell, 10% when scavenged again. */
export function salvageValue(x, z, alreadyCollected) {
    const full = SALVAGE_TIERS[salvageTier(x, z)];
    return alreadyCollected ? Math.max(1, Math.round(full * 0.1)) : full;
}

/** Sim slow-mo factor while bullet time is on (mirrors SingaporeGame's focus factor). */
export function slowmoFactor(bulletTime) {
    return bulletTime ? 0.35 : 1;
}

/** Vibration pattern for an action outcome (pure: pattern or null).
 *  Rewards carry a tick; heat carried by an action buzzes so the player
 *  feels the escalation; a delegated melee takedown gets a heavier double
 *  tick; salvage/drift pay from their own state, so they buzz at 0 points. */
export function hapticFor(actionId, outcome = {}) {
    if (!outcome.ok) return null;
    if (actionId === 'bulletTime') return outcome.switchedOn ? [18] : [10];
    if (actionId === 'takedown' && outcome.delegated) return [25, 60, 25];
    if (outcome.points > 0 || actionId === 'salvage' || actionId === 'bankDrift') {
        return outcome.heat > 0 ? [20, 40, 20] : [14];
    }
    return [8]; // recover / focus tick: quiet heartbeat
}

/** One sim step of the focus meter (Matrix/Max Payne bullet time). */
export function focusStep(focus, bulletTime, dt) {
    const d = Math.max(0, Number(dt) || 0);
    const next = (Number(focus) || 0) + (bulletTime ? -FOCUS_DRAIN * d : FOCUS_REGEN * d);
    return Math.max(0, Math.min(FOCUS_MAX, next));
}

/** One sim step of Sifu structure; regen only after the calm window. */
export function structureStep(structure, dt, secondsSinceHit) {
    const base = Math.max(0, Math.min(STRUCTURE_MAX, Number(structure) || 0));
    if ((Number(secondsSinceHit) || 0) < STRUCTURE_CALM) return base;
    return Math.min(STRUCTURE_MAX, base + STRUCTURE_REGEN * Math.max(0, Number(dt) || 0));
}

/** Apply damage to structure; a break ages the fighter and resets the meter. */
export function structureHit(structure, damage) {
    const next = (Number(structure) || 0) - Math.max(0, Number(damage) || 0);
    if (next <= 0) return { structure: STRUCTURE_MAX, broke: true };
    return { structure: next, broke: false };
}

export class MobileRebuildSystem {
    constructor(game) {
        this.game = game;
        this.simNow = 0;
        this.focus = FOCUS_MAX;
        this.bulletTime = false;
        this.structure = STRUCTURE_MAX;
        this.lastHitAt = -Infinity;
        this.combo = 0;
        this.comboTtl = 0;
        this.bestCombo = 0;
        this.score = 0;
        this.genreScore = {};
        this.takedowns = 0;
        this.hacks = 0;
        this.ageBreaks = 0;
        this.readyAt = {};
        this.collected = {};
        this.stationPickups = {};
        this.bar = null;
        this._status = null;
        this._onPointerDown = null;
        this._buildBar();
    }

    _cooling(actionId) {
        return this.simNow < (this.readyAt[actionId] || 0);
    }

    _notify(title, body) {
        try { this.game?.showNotification?.(title, body); } catch (e) { /* ignore */ }
    }

    _addWanted(heat) {
        if (heat > 0) { try { this.game?.wantedSystem?.addHeat?.(heat); } catch (e) { /* ignore */ } }
    }

    /** Best-effort device vibration: a game-provided hook when present, else
     *  the web Vibration API (Android Chrome, which the PWA targets). A
     *  missing API or a throw never affects the action itself. */
    _haptic(pattern) {
        if (!Array.isArray(pattern) || pattern.length === 0) return;
        try {
            if (typeof this.game?.haptic === 'function') { this.game.haptic(pattern); return; }
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
        } catch (e) { /* ignore: haptics are best-effort */ }
    }

    /** Nearest downed suspect (health spent) within interrogation range, or null. */
    _nearestDownedTarget() {
        try {
            const scene = this.game?.scene;
            const p = this.game?.player;
            const pp = p?.position;
            if (!scene || !pp || typeof scene.traverse !== 'function') return null;
            let best = null;
            let bestD = Infinity;
            scene.traverse((obj) => {
                const h = obj?.userData?.health;
                if (h === undefined || h > 0 || obj === p.mesh || !obj.position) return;
                const d = typeof pp.distanceTo === 'function'
                    ? pp.distanceTo(obj.position)
                    : Math.hypot((obj.position.x || 0) - (pp.x || 0), (obj.position.z || 0) - (pp.z || 0));
                if (d < bestD) { bestD = d; best = obj; }
            });
            return bestD <= 4 ? best : null;
        } catch (e) { return null; }
    }

    /** Strike delegation: swing through CombatSystem (melee even with a gun out). */
    _delegateStrike() {
        try {
            const cs = this.game?.combatSystem;
            if (!cs) return false;
            if (cs.currentWeapon === 'fists' || cs.currentWeapon === 'bat') {
                if (typeof cs.attack !== 'function') return false;
                cs.attack();
            } else {
                if (typeof cs.meleeAttack !== 'function') return false;
                try { this.game?.player?.playAttackAnim?.(); } catch (e) { /* ignore */ }
                cs.meleeAttack({ damage: 10, range: 1.5 }); // fists stats
            }
            return true;
        } catch (e) { return false; }
    }

    /** Interrogate delegation: question the nearest downed suspect once. */
    _delegateInterrogate() {
        try {
            const cs = this.game?.combatSystem;
            if (!cs || typeof cs._interrogate !== 'function') return null;
            const target = this._nearestDownedTarget();
            if (!target) return null;
            // The bar assumes your last strike downed them: a 25-damage hit on
            // 25 pre-hit health satisfies interrogationOutcome's downing rule.
            return cs._interrogate(target, 25, 25) || null;
        } catch (e) { return null; }
    }

    /** Salvage delegation: nearest live pickup wins — collectible, then an
     *  unvisited attraction, then an unclaimed station EZ-Link card. */
    _delegateSalvage(ctx = {}) {
        try {
            const pp = this.game?.player?.position;
            const px = Number(ctx.x ?? pp?.x) || 0;
            const pz = Number(ctx.z ?? pp?.z) || 0;
            const dist = (p) => Math.hypot((p?.x || 0) - px, (p?.z || 0) - pz);

            // 1) Live collectible (GTAStandardSystem sets)
            const gs = this.game?.gtaStandard;
            if (gs?.collectibles) {
                let best = null;
                let bestD = Infinity;
                for (const list of Object.values(gs.collectibles)) {
                    for (const m of list || []) {
                        if (!m?.visible || !m.position) continue;
                        const d = dist(m.position);
                        if (d < bestD) { bestD = d; best = m; }
                    }
                }
                if (best && bestD <= SALVAGE_RADIUS) {
                    const setId = best.userData?.collectibleSet;
                    const set = COLLECTIBLE_SETS.find((s) => s.id === setId);
                    if (set) {
                        // Mirror _updateCollectibles' claim effects at magnet radius.
                        best.visible = false;
                        const got = gs.collected?.[setId];
                        got?.add(best.userData.collectibleIndex);
                        gs.stats = gs.stats || {};
                        gs.stats[setId === 'orchid' ? 'orchids' : setId] = got ? got.size : 0;
                        try { gs._addMoney?.(set.reward); } catch (e) { /* ignore */ }
                        try {
                            const ms = this.game?.missionSystem;
                            if (ms) ms.reputation = (ms.reputation || 0) + 1;
                        } catch (e) { /* ignore */ }
                        this._notify(`${set.icon} ${set.label.toUpperCase()}`, `+SGD ${set.reward} · salvage magnet`);
                        try { this.game?.saveSystem?.save?.(); } catch (e) { /* ignore */ }
                        return { points: set.reward, kind: 'collectible' };
                    }
                }
            }

            // 2) Unvisited attraction: walk in through the live visit path.
            const attSys = this.game?.attractions;
            if (attSys && Array.isArray(attSys.attractions) && typeof attSys.visitAttraction === 'function') {
                let bestA = null;
                let bestAD = Infinity;
                for (const a of attSys.attractions) {
                    if (!a || a.visited || !a.position) continue;
                    const d = dist(a.position);
                    if (d < bestAD) { bestAD = d; bestA = a; }
                }
                if (bestA && bestAD <= SALVAGE_ATTRACTION_RADIUS && attSys.visitAttraction(bestA)) {
                    return { points: Math.max(20, (Number(bestA.entry) || 0) * 2), kind: 'attraction' };
                }
            }

            // 3) Dropped EZ-Link card near a station (once per station).
            const mrt = this.game?.mrtSystem;
            if (mrt) {
                let bestS = null;
                let bestSD = Infinity;
                for (const s of MRTStations) {
                    if (this.stationPickups[s.name]) continue;
                    const d = dist(s);
                    if (d < bestSD) { bestSD = d; bestS = s; }
                }
                if (bestS && bestSD <= SALVAGE_MRT_RADIUS) {
                    this.stationPickups[bestS.name] = true;
                    mrt.ezLinkBalance = (Number(mrt.ezLinkBalance) || 0) + EZLINK_PICKUP_BALANCE;
                    this._notify('💳 FOUND EZ-LINK', `+$${EZLINK_PICKUP_BALANCE} balance near ${bestS.name}`);
                    try { this.game?.saveSystem?.save?.(); } catch (e) { /* ignore */ }
                    return { points: EZLINK_PICKUP_POINTS, kind: 'mrt' };
                }
            }
            return null;
        } catch (e) { return null; }
    }

    /** Recover delegation: heal +25 HP and restore stamina (live stat bars). */
    _delegateRecover() {
        let delegated = false;
        try {
            const p = this.game?.player;
            if (p && typeof p.heal === 'function') { p.heal(25); delegated = true; }
        } catch (e) { /* ignore */ }
        try {
            const gs = this.game?.gtaStandard;
            if (gs && typeof gs.stamina === 'number') {
                gs.stamina = Math.min(100, gs.stamina + 50);
                delegated = true;
            }
        } catch (e) { /* ignore */ }
        return delegated;
    }

    _bank(genre, points) {
        if (points > 0) {
            this.score += points;
            this.genreScore[genre] = (this.genreScore[genre] || 0) + points;
        }
        return points;
    }

    /** Sifu damage intake: a structure break ages the fighter. */
    takeHit(damage) {
        const result = structureHit(this.structure, damage);
        this.structure = result.structure;
        this.lastHitAt = this.simNow;
        if (result.broke) {
            this.ageBreaks++;
            try { this.game?.ageSystem?.addYears?.(1); } catch (e) { /* ignore */ }
            this._notify('🧘 STRUCTURE BROKEN', 'Age +1 — Sifu rules');
        }
        return result;
    }

    /** Mirror bullet time onto the game's focus slow-mo (cappedDelta 0.35x). */
    _setFocusActive() {
        try { if (this.game) this.game._focusActive = this.bulletTime; } catch (e) { /* ignore */ }
    }

    /** Toggle bullet time; needs a minimum focus charge to enter. */
    toggleBulletTime() {
        if (!this.bulletTime && this.focus < FOCUS_START_COST) {
            this._notify('⏱ FOCUS TOO LOW', `Need ${FOCUS_START_COST} focus`);
            return false;
        }
        this.bulletTime = !this.bulletTime;
        this._setFocusActive();
        this._notify(this.bulletTime ? '⏱ BULLET TIME' : '⏱ FOCUS OFF', this.bulletTime ? 'Matrix/Max Payne focus' : '');
        return true;
    }

    perform(actionId, ctx = {}) {
        const def = MOBILE_ACTIONS[actionId];
        if (!def) return { ok: false, reason: 'unknown-action' };
        if (this._cooling(actionId)) {
            return { ok: false, reason: 'cooldown', remaining: Math.round(((this.readyAt[actionId] || 0) - this.simNow) * 10) / 10 };
        }
        let points = 0;
        let heat = 0;
        let delegated = false;
        let switchedOn = false;
        if (actionId === 'bulletTime') {
            switchedOn = this.toggleBulletTime();
            if (!switchedOn) return { ok: false, reason: 'focus' };
        } else if (actionId === 'bankDrift') {
            let banked = 0;
            try { banked = Number(this.game?.driftSystem?.bank?.()) || 0; } catch (e) { /* ignore */ }
            points = this._bank(def.genre, banked);
            if (!banked) this._notify('💨 NO DRIFT', 'Nothing to bank — slide first');
        } else if (actionId === 'salvage') {
            const found = this._delegateSalvage(ctx);
            if (found) {
                delegated = true;
                points = this._bank(def.genre, found.points);
            } else {
                const x = Number(ctx.x) || 0;
                const z = Number(ctx.z) || 0;
                const key = salvageCellKey(x, z);
                const again = !!this.collected[key];
                this.collected[key] = true;
                points = this._bank(def.genre, salvageValue(x, z, again));
                this._notify(again ? '💎 SCAVENGED' : '💎 SALVAGE', `+${points} (Tomb Raider/Uncharted)`);
            }
        } else if (actionId === 'strike') {
            heat = heatFor(actionId, { ...ctx, combo: this.combo });
            points = this._bank(def.genre, scoreFor(actionId, { combo: this.combo }));
            this.combo++;
            this.comboTtl = COMBO_WINDOW;
            this.bestCombo = Math.max(this.bestCombo, this.combo);
            delegated = this._delegateStrike();
        } else if (actionId === 'recover') {
            this.structure = Math.min(STRUCTURE_MAX, this.structure + 30);
            delegated = this._delegateRecover();
            const hp = this.game?.player?.health;
            this._notify('🧘 RECOVERED', `Structure ${Math.round(this.structure)}${hp !== undefined ? ` · HP ${Math.round(hp)}` : ''}`);
        } else {
            heat = heatFor(actionId, ctx);
            let earned = scoreFor(actionId, ctx);
            if (actionId === 'hack') {
                // Live delegation: start the SmartNation hacking minigame when
                // that lazy system is loaded; its refusal (wrong location,
                // skill, cooldown) already notified why, so no points then.
                try {
                    const hackSys = this.game?.smartNationHacking;
                    if (hackSys && typeof hackSys.attemptHack === 'function') {
                        if (!hackSys.attemptHack('MRT_Signaling', 'delay_trains')) earned = 0;
                    }
                } catch (e) { /* ignore */ }
            }
            if (actionId === 'interrogate') {
                const out = this._delegateInterrogate();
                if (out) { delegated = true; earned += Number(out.cash) || 0; }
            }
            points = this._bank(def.genre, earned);
            if (actionId === 'takedown') {
                this.takedowns++;
                try { this.game?.player?.addShake?.(0.3); } catch (e) { /* ignore */ } // impact camera kick
            }
            if (actionId === 'hack') this.hacks++;
            const silent = actionId === 'takedown' && !(Number(ctx.witnesses) > 0);
            this._notify(silent ? '🎯 SILENT TAKEDOWN' : `${def.label} +${points}`, `+${points} (${def.genre})${heat ? ` · heat +${heat}` : ''}`);
        }
        this._addWanted(heat);
        this._haptic(hapticFor(actionId, { ok: true, points, heat, delegated, switchedOn }));
        this.readyAt[actionId] = this.simNow + def.cooldown;
        this._renderBar();
        return { ok: true, action: actionId, points, heat, delegated, switchedOn };
    }

    update(dt) {
        const d = Math.max(0, Number(dt) || 0);
        this.simNow += d;
        this.focus = focusStep(this.focus, this.bulletTime, d);
        if (this.bulletTime && this.focus <= 0) {
            this.bulletTime = false;
            this._setFocusActive();
            this._notify('⏱ FOCUS SPENT', 'Bullet time ended');
        }
        this.structure = structureStep(this.structure, d, this.simNow - this.lastHitAt);
        if (this.combo > 0) {
            this.comboTtl -= d;
            if (this.comboTtl <= 0) this.combo = 0;
        }
        this._renderBar();
    }

    serialize() {
        return {
            score: this.score,
            genreScore: { ...this.genreScore },
            focus: Math.round(this.focus),
            structure: Math.round(this.structure),
            takedowns: this.takedowns,
            hacks: this.hacks,
            ageBreaks: this.ageBreaks,
            bestCombo: this.bestCombo,
            salvageCells: Object.keys(this.collected),
            stationPickups: Object.keys(this.stationPickups),
        };
    }

    restore(data) {
        if (!data || typeof data !== 'object') return false;
        this.score = Math.max(0, Number(data.score) || 0);
        this.genreScore = (data.genreScore && typeof data.genreScore === 'object') ? { ...data.genreScore } : {};
        this.focus = Math.max(0, Math.min(FOCUS_MAX, Number(data.focus) || 0));
        this.structure = Math.max(0, Math.min(STRUCTURE_MAX, Number(data.structure) || 0));
        this.takedowns = Math.max(0, Number(data.takedowns) || 0);
        this.hacks = Math.max(0, Number(data.hacks) || 0);
        this.ageBreaks = Math.max(0, Number(data.ageBreaks) || 0);
        this.bestCombo = Math.max(0, Number(data.bestCombo) || 0);
        this.collected = {};
        for (const k of Array.isArray(data.salvageCells) ? data.salvageCells : []) this.collected[String(k)] = true;
        this.stationPickups = {};
        for (const k of Array.isArray(data.stationPickups) ? data.stationPickups : []) this.stationPickups[String(k)] = true;
        return true;
    }

    _buildBar() {
        if (typeof document === 'undefined' || !document.body) return;
        try {
            // v4.451 polish: single-row scrollable strip (never wraps taller
            // on narrow screens), 44px touch targets, z-index above the
            // cutscene/dialogue layer so buttons stay tappable mid-dialogue.
            // The container stays pointer-events:none; only buttons take taps.
            const bar = document.createElement('div');
            bar.id = 'mobile-rebuild-bar';
            bar.style.cssText = `position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + 4px);z-index:${BAR_Z_INDEX};display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;`;
            const status = document.createElement('div');
            status.style.cssText = 'color:#eef4fb;font:700 11px Arial,Helvetica,sans-serif;text-shadow:0 1px 3px #000;white-space:nowrap;';
            bar.appendChild(status);
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto;max-width:100vw;padding:2px 8px;box-sizing:border-box;pointer-events:none;scrollbar-width:none;touch-action:pan-x;';
            bar.appendChild(row);
            for (const id of TOUCH_ACTIONS) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.dataset.action = id;
                btn.textContent = MOBILE_ACTIONS[id].label;
                btn.style.cssText = `pointer-events:auto;flex:0 0 auto;min-width:${TOUCH_TARGET_MIN_PX}px;min-height:${TOUCH_TARGET_MIN_PX}px;padding:10px 14px;border:1px solid rgba(255,255,255,.25);border-radius:999px;background:rgba(8,14,24,.85);color:#eef4fb;font:700 13px Arial,Helvetica,sans-serif;`;
                row.appendChild(btn);
            }
            // One delegated listener dispatching on data-action (Pointer Events only).
            this._onPointerDown = (e) => {
                const btn = e.target?.closest?.('[data-action]');
                if (!btn) return;
                const pos = this.game?.player?.position || {};
                this.perform(btn.dataset.action, { x: pos.x, z: pos.z });
            };
            bar.addEventListener('pointerdown', this._onPointerDown);
            document.body.appendChild(bar);
            this.bar = bar;
            this._status = status;
        } catch (e) { /* headless or blocked DOM: the pure layer still works */ }
    }

    _renderBar() {
        if (!this._status) return;
        const cool = TOUCH_ACTIONS.filter((id) => this._cooling(id)).length;
        const text = `⚡ ${this.score} pts · ⏱ ${Math.round(this.focus)}${this.bulletTime ? ' BULLET' : ''} · 🧘 ${Math.round(this.structure)} · 👊 x${this.combo}${cool ? ` · ${cool} cooling` : ''}`;
        if (this._status.textContent !== text) this._status.textContent = text;
    }

    destroy() {
        if (this.bulletTime) {
            this.bulletTime = false;
            this._setFocusActive();
        }
        if (this.bar) {
            if (this._onPointerDown) this.bar.removeEventListener('pointerdown', this._onPointerDown);
            this.bar.remove();
            this.bar = null;
            this._status = null;
            this._onPointerDown = null;
        }
    }
}
