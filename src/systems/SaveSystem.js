/**
 * GTA-Style Save System
 * localStorage persistence
 */

// v4.399: save-schema version. Bump when a save field changes meaning and add
// a step to migrateSave. Old saves (no schema field) are treated as v1.
export const SAVE_SCHEMA = 2;

export const SAVE_SLOTS = 3;

/** localStorage key for a slot (slot 1 keeps the original key). */
export function saveKeyFor(slot) {
    const n = Math.max(1, Math.min(SAVE_SLOTS, Math.floor(Number(slot) || 1)));
    return n === 1 ? 'singapore-streets-save' : `singapore-streets-save-${n}`;
}

/** Pure: upgrade an old save payload to the current schema.
 *  Never throws on odd input; unknown/newer schemas pass through untouched
 *  (a newer save opened by an older build must not lose data). */
export function migrateSave(data) {
    if (!data || typeof data !== 'object') return data;
    const from = Number(data.schema) || 1;
    let out = data;
    if (from < 2) {
        // v1 -> v2: the GTA VI pass moved impound/girlfriends under `systems`
        // and added the classicLighting flag; older payloads kept them flat.
        const systems = { ...(out.systems || {}) };
        if (out.impound && !systems.impound) systems.impound = out.impound;
        if (out.girlfriends && !systems.girlfriends) systems.girlfriends = out.girlfriends;
        out = { ...out, systems, schema: 2 };
    }
    return out;
}

export class SaveSystem {
    constructor(game) {
        this.game = game;
        this.saveSlot = 1;
        try { this.saveSlot = Math.max(1, Math.min(SAVE_SLOTS, Number(globalThis.localStorage?.getItem('sg-save-slot')) || 1)); } catch (e) { /* ignore */ }
        this.saveKey = saveKeyFor(this.saveSlot);
        this.autoSaveInterval = 60000; // 1 minute
        
        this.setupAutoSave();
        this._setupExitSave(); // v4.160
    }

    setupAutoSave() {
        this._autoSaveId = setInterval(() => {
            this.save();
        }, this.autoSaveInterval);
    }

    // v4.160 (Page Lifecycle): persist on hide/pagehide — beforeunload is
    // unreliable (never fires on iOS Safari; WebView process kills skip
    // it). visibilitychange->hidden is the earliest reliable signal on
    // mobile (home-button/tab switch); pagehide covers navigation/close.
    // localStorage writes are synchronous, so both complete in-handler.
    _setupExitSave() {
        this._boundExitSave = () => { try { this.save(); } catch (e) { /* ignore */ } };
        this._boundVisSave = () => { if (typeof document === 'undefined' || document.hidden) this._boundExitSave(); };
        try {
            window.addEventListener('pagehide', this._boundExitSave);
            document.addEventListener('visibilitychange', this._boundVisSave);
        } catch (e) { /* headless/no-DOM environments */ }
    }

    // v4.102: called from SingaporeGame.destroy() (interval was never cleared)
    // v4.160: also removes exit-save listeners.
    stopAutoSave() {
        if (this._autoSaveId) { clearInterval(this._autoSaveId); this._autoSaveId = null; }
        try {
            if (this._boundExitSave) window.removeEventListener('pagehide', this._boundExitSave);
            if (this._boundVisSave) document.removeEventListener('visibilitychange', this._boundVisSave);
        } catch (e) { /* ignore */ }
    }
    
    /** Switch the active save slot (the game reloads to apply it). */
    switchSlot(slot) {
        const next = Math.max(1, Math.min(SAVE_SLOTS, Math.floor(Number(slot) || 1)));
        this.saveSlot = next;
        this.saveKey = saveKeyFor(next);
        try { globalThis.localStorage?.setItem('sg-save-slot', String(next)); } catch (e) { /* ignore */ }
        return next;
    }

    /** Portable save: the stored payload as a plain object (null when empty). */
    exportPayload() {        try {
            const raw = globalThis.localStorage?.getItem(this.saveKey);
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }

    /** Import a save JSON (string or object). Returns true when it was stored. */
    importPayload(data) {
        try {
            const parsed = typeof data === 'string' ? JSON.parse(data) : data;
            if (!parsed || typeof parsed !== 'object' || !parsed.player) return false;
            const migrated = migrateSave(parsed);
            globalThis.localStorage?.setItem(this.saveKey, JSON.stringify(migrated));
            return true;
        } catch (e) { return false; }
    }

    save() {
        try {
        // v4.88: whole payload build is guarded (previously outside the
        // try — a missing player threw uncaught in every autosave tick).
        const pl = this.game.player;
        if (!pl?.position) return;
        const saveData = {
            schema: SAVE_SCHEMA, // v4.399: migrateSave upgrades older payloads on load
            timestamp: Date.now(),
            player: {
                position: pl.position.toArray(),
                health: pl.health,
                armor: pl.armor,
                money: pl.money || 0,
                tattoos: pl.tattoos || [],
                currentTattoo: pl.currentTattoo || null,
                hairStyle: pl.hairStyle || 'bald',
                hairStyles: pl.hairStyles || ['bald'],
                wantedLevel: this.game.wantedSystem ? this.game.wantedSystem.wantedLevel : 0
            },
            vehicles: this.getVehicleStates(),
            missions: {
                active: this.game.aiMissionDirector ? this.game.aiMissionDirector.activeMissions : [],
                completed: this.game.aiMissionDirector ? this.game.aiMissionDirector.completedMissions : [],
                city: this.game.missionSystem ? this.game.missionSystem.serialize() : null
            },
            // v4.355 DESIGN slice 2: jobs/property/ammo persistence
            jobs: this.game.jobsSystem?.serialize?.() || null,
            property: this.game.propertySystem?.save?.() || null,
            combat: this.game.combatSystem?.serializeAmmo?.() || null,
            // Extended systems (GTA VI pass) — cloud-save export includes these too
            systems: {
                gtaVI: this.game.gtaVI?.serialize?.() || null,
                gtaStandard: this.game.gtaStandard?.serialize?.() || null,
                gtaExpansion: this.game.gtaExpansion?.serialize?.() || null,
                impound: this.game.impoundSystem?.serialize?.() || null,
                girlfriends: this.game.girlfriendsSystem?.serialize?.() || null,
                gym: this.game.gymSystem?.serialize?.() || null,
                carExport: this.game.carExportSystem?.serialize?.() || null,
                stadium: this.game.stadiumSystem?.serialize?.() || null,
                drift: this.game.driftSystem?.serialize?.() || null,
                stunt: this.game.stuntSystem?.serialize?.() || null,
                age: this.game.ageSystem?.serialize?.() || null,
                attributes: this.game.attributeSystem?.serialize?.() || null,
                mobileRebuild: this.game.mobileRebuild?.serialize?.() || null,
                classicLighting: this.game.graphicsUpgrade?.classicLighting ?? null,
            },
            settings: {
                volume: this.game.audioManager ? 1 : 1,
                controls: 'default'
            }
        };
        
            localStorage.setItem(this.saveKey, JSON.stringify(saveData));
            console.log('Game saved');
        } catch (e) {
            console.error('Save failed:', e);
        }
    }
    
    load() {
        try {
            const data = localStorage.getItem(this.saveKey);
            if (!data) return false;
            
            const parsed = JSON.parse(data);
            const saveData = migrateSave(parsed); // v4.399: old saves upgrade in place
            
            // Restore player (v4.88: validate shapes — corrupt/hand-edited
            // saves must not poison position/stats with NaN/null)
            if (saveData.player) {
                const p = saveData.player;
                const finite = (v) => typeof v === 'number' && Number.isFinite(v);
                if (Array.isArray(p.position) && p.position.length >= 3 && p.position.slice(0, 3).every(finite)) {
                    this.game.player.position.fromArray(p.position);
                }
                if (finite(p.health)) this.game.player.health = p.health;
                if (finite(p.armor)) this.game.player.armor = p.armor;
                if (finite(p.money)) this.game.player.money = p.money;
                if (Array.isArray(saveData.player.tattoos)) this.game.player.tattoos = saveData.player.tattoos;
                if (saveData.player.currentTattoo) this.game.player.currentTattoo = saveData.player.currentTattoo;
                if (saveData.player.hairStyle) this.game.player.hairStyle = saveData.player.hairStyle;
                if (Array.isArray(saveData.player.hairStyles)) this.game.player.hairStyles = saveData.player.hairStyles;
                try {
                    if (this.game.player.currentTattoo) this.game.gtaExpansion?._applyTattooMesh?.(this.game.player.currentTattoo);
                    if (this.game.player.hairStyle) this.game.gtaExpansion?._applyHair?.(this.game.player.hairStyle);
                } catch (e) { /* cosmetics are best-effort */ }
                
                if (this.game.wantedSystem) {
                    const lvl = finite(p.wantedLevel) ? p.wantedLevel : 0;
                    if (typeof this.game.wantedSystem.setWanted === 'function') this.game.wantedSystem.setWanted(lvl);
                    else this.game.wantedSystem.wantedLevel = lvl;
                    this.game.wantedSystem.updateUI?.();
                }
            }
            
            // Restore missions
            if (saveData.missions && this.game.aiMissionDirector) {
                this.game.aiMissionDirector.activeMissions = saveData.missions.active || [];
                this.game.aiMissionDirector.completedMissions = saveData.missions.completed || [];
            }
            if (saveData.missions?.city && this.game.missionSystem) {
                this.game.missionSystem.restore(saveData.missions.city);
            }
            // v4.355 DESIGN slice 2 restore (guarded; old saves lack keys)
            try {
                if (saveData.jobs) this.game.jobsSystem?.restore?.(saveData.jobs);
                if (saveData.property) this.game.propertySystem?.load?.(saveData.property);
                if (saveData.combat) this.game.combatSystem?.restoreAmmo?.(saveData.combat);
                if (saveData.systems?.impound) this.game.impoundSystem?.restore?.(saveData.systems.impound);
                if (saveData.systems?.girlfriends) this.game.girlfriendsSystem?.restore?.(saveData.systems.girlfriends);
                if (saveData.systems?.gym) this.game.gymSystem?.restore?.(saveData.systems.gym);
                if (saveData.systems?.carExport) this.game.carExportSystem?.restore?.(saveData.systems.carExport);
                if (saveData.systems?.stadium) this.game.stadiumSystem?.restore?.(saveData.systems.stadium);
                if (saveData.systems?.drift) this.game.driftSystem?.restore?.(saveData.systems.drift);
                if (saveData.systems?.stunt) this.game.stuntSystem?.restore?.(saveData.systems.stunt);
                if (saveData.systems?.age) this.game.ageSystem?.restore?.(saveData.systems.age);
                if (saveData.systems?.attributes) this.game.attributeSystem?.restore?.(saveData.systems.attributes);
                if (saveData.systems?.mobileRebuild) this.game.mobileRebuild?.restore?.(saveData.systems.mobileRebuild);
            } catch (e) { console.warn('Slice-2 restore failed:', e); }

            // Restore extended systems (profile/bank/weapons/graphics mode)
            try {
                const s = saveData.systems || {};
                if (s.gtaStandard?.restore) this.game.gtaStandard?.restore?.(s.gtaStandard);
                if (s.gtaExpansion?.restore) this.game.gtaExpansion?.restore?.(s.gtaExpansion);
                if (s.gtaVI?.restore) this.game.gtaVI?.restore?.(s.gtaVI);
                if (typeof s.classicLighting === 'boolean') this.game.graphicsUpgrade?.setClassicLighting?.(s.classicLighting);
            } catch (e) { console.warn('Extended restore failed:', e); }
            
            if (this.game.showNotification) {
                this.game.showNotification('💾 LOADED', 'Game loaded successfully');
            }
            
            return true;
        } catch (e) {
            console.error('Load failed:', e);
            return false;
        }
    }
    
    getVehicleStates() {
        const states = [];
        this.game?.scene?.traverse?.((obj) => {
            if (obj.userData && obj.userData.type && obj.userData.type.includes('Vehicle')) {
                states.push({
                    type: obj.userData.type,
                    position: obj.position.toArray(),
                    rotation: obj.rotation.y
                });
            }
        });
        return states;
    }
    
    hasSave() {
        return localStorage.getItem(this.saveKey) !== null;
    }
    
    deleteSave() {
        localStorage.removeItem(this.saveKey);
        if (this.game.showNotification) {
            this.game.showNotification('🗑️ DELETED', 'Save file deleted');
        }
    }
}
