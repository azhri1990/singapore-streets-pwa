/**
 * CheatsSystem - SA-style cheat list.
 *
 * San Andreas shipped iconic cheat codes (HESOYAM, ASPIRINE, ...). Mining
 * open-source GTA-likes (neon-mayhem) showed the same pattern: a cheats menu
 * that applies effects to the live game. This registry keeps the effects
 * small and explicit, applied from the Activities app on a phone.
 *
 * Pure helpers are exported so unit tests can pin code lookup headless.
 */
import * as THREE from 'three';
import { SingaporeVehicleFactory } from '../improvements/SingaporeVehicles.js';

/** Classic codes are case-insensitive and ignore spaces. */
export function normalizeCheatCode(code) {
    return String(code || '').trim().toUpperCase().replace(/\s+/g, '');
}

/** Registry id for a typed code, or null. */
export function cheatIdForCode(code) {
    const norm = normalizeCheatCode(code);
    if (!norm) return null;
    for (const [id, c] of Object.entries(CHEATS)) if (c.code === norm) return id;
    return null;
}

function spawnVehicle(game, type) {
    const p = game?.player;
    if (!p?.position) return false;
    try {
        const v = SingaporeVehicleFactory.createVehicle(type, new THREE.Vector3((p.position.x || 0) + 4, 0.5, (p.position.z || 0) + 2), 0);
        game.scene?.add(v);
        return true;
    } catch (e) { return false; }
}

export const CHEATS = {
    hesoyam: {
        code: 'HESOYAM', label: '💊 HESOYAM - health, armour, cash',
        apply: (g) => {
            const p = g?.player;
            if (!p) return false;
            p.health = p.maxHealth || 100;
            p.armor = p.maxArmor || 100;
            p.money = (p.money || 0) + 250000;
            return true;
        },
    },
    aspirine: {
        code: 'ASPIRINE', label: '❤️ ASPIRINE - full health',
        apply: (g) => { if (!g?.player) return false; g.player.health = g.player.maxHealth || 100; return true; },
    },
    turndown: {
        code: 'TURNDOWNTHEHEAT', label: '🚔 Clear wanted level',
        apply: (g) => { if (!g?.wantedSystem) return false; g.wantedSystem.clearWanted?.(); return true; },
    },
    comet: {
        code: 'COMET', label: '🚗 Spawn sports car',
        apply: (g) => spawnVehicle(g, 'sportsCar'),
    },
    rain: {
        code: 'RAIN', label: '🌧️ Rain',
        apply: (g) => { if (!g?.graphicsUpgrade?.setWeather) return false; g.graphicsUpgrade.setWeather(true, true); return true; },
    },
    sunshine: {
        code: 'SUNNY', label: '☀️ Clear sky',
        apply: (g) => { if (!g?.graphicsUpgrade?.setWeather) return false; g.graphicsUpgrade.setWeather(false, true); return true; },
    },
};

export class CheatsSystem {
    constructor(game) {
        this.game = game;
        this.used = new Set();
    }

    /** Apply a cheat by id; returns true when its effect landed. */
    apply(id) {
        const cheat = CHEATS[id];
        if (!cheat) return false;
        const ok = cheat.apply(this.game) !== false;
        if (ok) this.used.add(id);
        try { this.game?.showNotification?.(cheat.label, ok ? 'Cheat applied.' : 'Nothing to apply it to.'); } catch (e) { /* ignore */ }
        return ok;
    }
}
