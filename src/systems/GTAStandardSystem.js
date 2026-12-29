import * as THREE from 'three';
import { placePropAt, placeExteriorDressing } from '../improvements/GltfHeroVehicles.js';

/**
 * v4.372: GTA SA's collectible sets, generalized from the single orchid
 * set. Each set spawns `count` spinning pickups on a deterministic
 * scatter; collecting pays `reward` and bumps the city reputation.
 */
export const COLLECTIBLE_SETS = [
    { id: 'orchid', icon: '🌺', label: 'Golden Orchid', count: 20, color: 0xffc107, emissive: 0xff9800, reward: 25, geo: () => new THREE.OctahedronGeometry(0.65) },
    { id: 'oyster', icon: '🦪', label: 'Oyster', count: 12, color: 0xe2e8f0, emissive: 0x64748b, reward: 40, geo: () => new THREE.SphereGeometry(0.5, 10, 8) },
    { id: 'horseshoe', icon: '🧲', label: 'Horseshoe', count: 10, color: 0xf2c94c, emissive: 0xb45309, reward: 50, geo: () => new THREE.TorusGeometry(0.5, 0.16, 8, 16) },
    { id: 'snapshot', icon: '📸', label: 'Snapshot', count: 8, color: 0x38bdf8, emissive: 0x0369a1, reward: 60, geo: () => new THREE.PlaneGeometry(0.9, 0.7) },
];

/**
 * GTAStandardSystem — the classic GTA gameplay loop that was missing:
 *  - Health / armor / stamina (SA-style bars) + cash & Singapore clock HUD
 *  - Fall damage, crash damage
 *  - WASTED (hospital respawn + bill) and BUSTED (police station + fine) states
 *  - Police pursuit cars that scale with wanted stars (lose them to escape)
 *  - Pay'n Spray garages: repair + respray + clear wanted for SGD 50
 *  - Safehouse with a real enterable interior, garage vehicle storage, heal + save
 *  - Hospital heal ($50), police-station surrender (fine, clears wanted)
 *  - 20 Golden Orchid collectibles plus Oyster, Horseshoe and Snapshot sets hidden around Singapore
 */
export class GTAStandardSystem {
    constructor(game) {
        this.game = game;
        this.scene = game.scene;
        this.player = game.player;

        // Player economy / stats (GTA defaults)
        if (this.player) {
            this.player.money = this.player.money ?? 500;
            this.player.health = this.player.health ?? 100;
            this.player.maxHealth = this.player.maxHealth || 100;
            this.player.armor = this.player.armor ?? 0;
            this.player.maxArmor = this.player.maxArmor || 100;
        }
        this.stamina = 100;
        this.maxStamina = 100;
        this._baseRunSpeed = this.player?.runSpeed || 9;

        this.stats = { wasted: 0, busted: 0, sprayCount: 0, safehouseVisits: 0, orchids: 0, oysters: 0, horseshoes: 0, snapshots: 0, crimesDodged: 0, evades: 0 };
        this.collectedOrchids = new Set();
        this.insideSafehouse = false;
        this.storedVehicle = null;
        this._overlayState = null; // 'wasted' | 'busted'
        this._overlayTimer = 0;
        this._bustTimer = 0;
        this._airborne = false;
        this._fallVelocity = 0;
        this._hudTimer = 0;
        this._activePolice = 0;
        this._promptAction = null;
        this._crashCooldown = 0;

        this.locations = {
            safehouse: new THREE.Vector3(-20, 0, -20),
            hospital: new THREE.Vector3(30, 0, -30),
            policeStation: new THREE.Vector3(-40, 0, 30),
            spray: [new THREE.Vector3(60, 0, 60), new THREE.Vector3(-80, 0, 80), new THREE.Vector3(120, 0, -80)],
        };
        this.interiorCenter = new THREE.Vector3(800, 0, 800);

        this.createHUD();
        this.createLocations();
        this.createSafehouseInterior();
        this.createPolicePool();
        this.createCollectibles();
        this.bindKeys();
    }

    /* ---------------- HUD / overlays ---------------- */

    createHUD() {
        const hud = document.createElement('div');
        hud.id = 'gta-standard-hud';
        hud.className = 'ss-panel ss-hud-stats';
        hud.style.cssText = 'position:fixed;top:calc(14px + env(safe-area-inset-top));right:calc(14px + env(safe-area-inset-right));z-index:1002;width:min(210px,calc(100vw - 28px));padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:linear-gradient(180deg,rgba(10,18,28,.88),rgba(5,9,16,.88));box-shadow:0 10px 28px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.07);color:#eef4fb;font-family:Arial,Helvetica,sans-serif;pointer-events:none;';
        hud.innerHTML = `
            <div style="text-align:right;font-size:22px;font-weight:800;letter-spacing:.02em;font-variant-numeric:tabular-nums;color:#9fe8b1" id="gta-cash">$0000500</div>
            <div style="text-align:right;font-size:12px;color:#9fb2c8;letter-spacing:.06em;font-variant-numeric:tabular-nums;margin-bottom:8px" id="gta-clock">--:-- SGT</div>
            <div style="font-size:9px;font-weight:700;letter-spacing:.14em;color:#f2b0b0;margin-bottom:2px">HEALTH</div><div style="height:8px;background:rgba(255,255,255,.1);border-radius:3px;overflow:hidden;margin-bottom:6px"><div id="gta-health" style="height:100%;width:100%;background:#e5484d"></div></div>
            <div style="font-size:9px;font-weight:700;letter-spacing:.14em;color:#a9c8ff;margin-bottom:2px">ARMOR</div><div style="height:6px;background:rgba(255,255,255,.1);border-radius:3px;overflow:hidden;margin-bottom:6px"><div id="gta-armor" style="height:100%;width:0%;background:#5ea8ff"></div></div>
            <div style="font-size:9px;font-weight:700;letter-spacing:.14em;color:#f2d492;margin-bottom:2px">STAMINA</div><div style="height:6px;background:rgba(255,255,255,.1);border-radius:3px;overflow:hidden;margin-bottom:8px"><div id="gta-stamina" style="height:100%;width:100%;background:#f2c94c"></div></div>
            <div style="font-size:12px;color:#cfe0ef">${COLLECTIBLE_SETS.map((s) => `${s.icon} <span id="gta-col-${s.id}">0</span>/${s.count}`).join(' · ')}</div>`;
        document.body.appendChild(hud);
        this.hud = hud;
        this.el = {
            cash: hud.querySelector('#gta-cash'),
            clock: hud.querySelector('#gta-clock'),
            health: hud.querySelector('#gta-health'),
            armor: hud.querySelector('#gta-armor'),
            stamina: hud.querySelector('#gta-stamina'),
            col: Object.fromEntries(COLLECTIBLE_SETS.map((s) => [s.id, hud.querySelector(`#gta-col-${s.id}`)])),
        };

        const prompt = document.createElement('button');
        prompt.id = 'gta-prompt';
        prompt.style.cssText = 'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:1003;padding:10px 18px;border:1px solid rgba(242,201,76,.55);border-radius:999px;background:rgba(6,12,20,.92);color:#f2d492;font:bold 13px Arial,Helvetica,sans-serif;display:none;cursor:pointer;box-shadow:0 8px 22px rgba(0,0,0,.4);';
        prompt.addEventListener('click', () => this.interact()); // v4.186
        document.body.appendChild(prompt);
        this.promptEl = prompt;

        const overlay = document.createElement('div');
        overlay.id = 'gta-state-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:10060;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.55);pointer-events:none;';
        overlay.innerHTML = '<div id="gta-state-text" style="font-weight:900;font-size:72px;font-family:Arial,Helvetica,sans-serif;letter-spacing:12px;color:#e8eef6;text-shadow:0 3px 0 rgba(0,0,0,.6),0 12px 32px rgba(0,0,0,.7)">WASTED</div>';
        document.body.appendChild(overlay);
        this.overlayEl = overlay;
        this.overlayTextEl = overlay.querySelector('#gta-state-text');
    }

    /* ---------------- World locations ---------------- */

    _beam(color, pos, radius = 1.1) {
        const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, radius, 40, 12, 1, true),
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })
        );
        beam.position.set(pos.x, 20, pos.z);
        this.scene.add(beam);
        return beam;
    }

    _building(pos, w, h, d, color, beamColor) {
        const g = new THREE.Group();
        const main = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
        main.position.y = h / 2;
        main.castShadow = true; main.receiveShadow = true;
        g.add(main);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, 0.5, d * 1.08), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 }));
        roof.position.y = h + 0.25;
        roof.castShadow = true;
        g.add(roof);
        g.position.copy(pos);
        this.scene.add(g);
        this._beam(beamColor, pos);
        return g;
    }

    createLocations() {
        const L = this.locations;
        // Safehouse (yellow) — home sweet home + garage
        this._building(L.safehouse, 9, 5, 7, 0xfde68a, 0xffd54a);
        this._pad(new THREE.Vector3(L.safehouse.x, 0, L.safehouse.z + 5.5), 0xffd54a);
        // Hospital (white) with red cross
        const hosp = this._building(L.hospital, 10, 7, 8, 0xf8fafc, 0xffffff);
        const crossMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.8 });
        const cv = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 0.2), crossMat); cv.position.set(0, 5, 4.1); hosp.add(cv);
        const ch = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 0.2), crossMat); ch.position.set(0, 5, 4.1); hosp.add(ch);
        this._pad(new THREE.Vector3(L.hospital.x, 0, L.hospital.z + 6), 0xffffff);
        // Police station (blue)
        this._building(L.policeStation, 10, 6, 8, 0x1d4ed8, 0x3b82f6);
        this._pad(new THREE.Vector3(L.policeStation.x, 0, L.policeStation.z + 6), 0x3b82f6);
        // S58 (v2.96): authored bench+bin at the core-location entrances
        // (same instanced pass as the 224 shopfronts, S57), async + fallback.
        try {
            const coreDoors = [
                { x: L.safehouse.x, z: L.safehouse.z + 5.5 },
                { x: L.hospital.x, z: L.hospital.z + 6 },
                { x: L.policeStation.x, z: L.policeStation.z + 6 },
                // S59 (v2.97): Pay'n Spray pads join the same pass, 5.5 m
                // in front of the pillar line (clear of the 4.5 m pad).
                ...L.spray.map(p => ({ x: p.x, z: p.z + 5.5 })),
            ];
            placeExteriorDressing(this.game?.renderer, this.scene, coreDoors).catch(() => {});
        } catch (e) { /* optional dressing */ }
        // Pay'n Spray garages (orange)
        for (const pos of L.spray) {
            const g = new THREE.Group();
            const pillarMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.7 });
            for (const dx of [-3.4, 3.4]) {
                const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.2, 0.6), pillarMat);
                p.position.set(dx, 2.1, 0); p.castShadow = true; g.add(p);
            }
            const top = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.7, 0.8),
                new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, emissiveIntensity: 0.7 }));
            top.position.y = 4.4; top.castShadow = true; g.add(top);
            g.position.copy(pos);
            this.scene.add(g);
            this._pad(pos, 0xf97316, 4.5);
            this._beam(0xf97316, pos, 1.4);
        }
    }

    _pad(pos, color, r = 3) {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.15, 24),
            new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.6 }));
        pad.position.set(pos.x, 0.1, pos.z);
        pad.receiveShadow = true;
        this.scene.add(pad);
        return pad;
    }

    createSafehouseInterior() {
        const c = this.interiorCenter;
        const g = new THREE.Group();
        const floor = new THREE.Mesh(new THREE.BoxGeometry(24, 0.2, 24), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));
        floor.position.set(c.x, -0.1, c.z); floor.receiveShadow = true; g.add(floor);
        const wallMat = new THREE.MeshStandardMaterial({ color: 0xd6c7a8, roughness: 0.9 });
        const mkWall = (x, z, w, d) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, 4, d), wallMat);
            m.position.set(x, 2, z); m.castShadow = true; m.receiveShadow = true; g.add(m);
        };
        mkWall(c.x, c.z - 12, 24, 0.4);            // north
        mkWall(c.x - 12, c.z, 0.4, 24);            // west
        mkWall(c.x + 12, c.z, 0.4, 24);            // east
        mkWall(c.x - 7, c.z + 12, 10, 0.4);        // south-left (door gap in middle)
        mkWall(c.x + 7, c.z + 12, 10, 0.4);        // south-right
        // Sofa + TV + table + bed
        const sofa = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 1.4), new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.9 }));
        sofa.position.set(c.x, 0.5, c.z + 3); g.add(sofa);
        const tv = new THREE.Mesh(new THREE.BoxGeometry(4, 2.2, 0.15), new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0x2563eb, emissiveIntensity: 1.2 }));
        tv.position.set(c.x, 1.8, c.z - 11.6); g.add(tv);
        const table = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 1.2), new THREE.MeshStandardMaterial({ color: 0x78350f }));
        table.position.set(c.x, 0.65, c.z + 1); g.add(table);
        const bed = new THREE.Mesh(new THREE.BoxGeometry(2, 0.6, 3.4), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.9 }));
        bed.position.set(c.x - 8, 0.3, c.z - 6); g.add(bed);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.4, 10), new THREE.MeshStandardMaterial({ color: 0xffd54a, emissive: 0xffd54a, emissiveIntensity: 1.4 }));
        lamp.position.set(c.x + 8, 0.7, c.z - 6); g.add(lamp);
        const light = new THREE.PointLight(0xffe3b3, 60, 40, 1.6);
        light.position.set(c.x, 3.4, c.z); g.add(light);
        this.scene.add(g);
        this.interiorSpawn = new THREE.Vector3(c.x, 1, c.z + 9);
        this.interiorExit = new THREE.Vector3(c.x, 1, c.z + 11);
        this._pad(this.interiorExit, 0xffd54a, 2);
        // S52 (v2.90): authored furniture in the safehouse (it sits outside
        // the shops-dict dressing pass at (800,800)).
        try {
            const R = this.game?.renderer;
            if (R) {
                for (const dx of [-1.7, 1.7]) placePropAt(R, g, 'sofa', c.x + dx, 0, c.z + 3, Math.PI);
                placePropAt(R, g, 'coffee-table', c.x, 0.35, c.z + 1, 0);
                placePropAt(R, g, 'double-bed', c.x - 8, 0.3, c.z - 6, 0);
                placePropAt(R, g, 'floor-lamp', c.x + 3.4, 0, c.z + 3, 0);
                placePropAt(R, g, 'bookshelf', c.x + 11.3, 0, c.z + 2, -Math.PI / 2);
                placePropAt(R, g, 'wardrobe', c.x - 11.4, 0, c.z + 6, Math.PI / 2);
            }
        } catch (e) { /* procedural safehouse kit stays */ }
    }

    /* ---------------- Police pursuit ---------------- */

    _makePoliceCar() {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.1, 1.95), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.3 }));
        body.position.y = 0.75; body.castShadow = true; g.add(body);
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 1.7), new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.2, metalness: 0.4 }));
        cabin.position.y = 1.6; cabin.castShadow = true; g.add(cabin);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.35, 1.98), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 }));
        stripe.position.y = 0.85; g.add(stripe);
        this._sirenMats = this._sirenMats || [];
        const redMat = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 2 });
        const blueMat = new THREE.MeshStandardMaterial({ color: 0x0044ff, emissive: 0x0044ff, emissiveIntensity: 2 });
        this._sirenMats.push({ redMat, blueMat });
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 1.1), redMat); bar.position.set(-0.25, 2.12, 0); g.add(bar);
        const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 1.1), blueMat); bar2.position.set(0.25, 2.12, 0); g.add(bar2);
        const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 12);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
        for (const [x, z] of [[-1.5, 0.95], [1.5, 0.95], [-1.5, -0.95], [1.5, -0.95]]) {
            const w = new THREE.Mesh(wheelGeo, wheelMat);
            w.rotation.x = Math.PI / 2; w.position.set(x, 0.35, z); g.add(w);
        }
        g.userData = { type: 'Vehicle_singaporePolice', isPoliceCar: true, spec: { maxSpeed: 34 } };
        g.visible = false;
        this.scene.add(g);
        return g;
    }

    createPolicePool() {
        this.policeCars = [];
        for (let i = 0; i < 6; i++) this.policeCars.push(this._makePoliceCar());
    }

    /* ---------------- Collectibles ---------------- */

    createCollectibles() {
        this.collectibles = {}; // set id -> [meshes]
        this.collected = {};    // set id -> Set of indices
        COLLECTIBLE_SETS.forEach((set, setIndex) => {
            const mat = new THREE.MeshStandardMaterial({ color: set.color, emissive: set.emissive, emissiveIntensity: 1.6, roughness: 0.3 });
            const geo = set.geo();
            const list = [];
            for (let i = 0; i < set.count; i++) {
                // Seeded scatter unique per set (the orchid formula, offset).
                const seed = setIndex * 1000 + i;
                const x = Math.round(Math.sin(seed * 12.9898) * 190);
                const z = Math.round(Math.cos(seed * 78.233) * 190);
                const m = new THREE.Mesh(geo, mat);
                m.position.set(x, 1.3, z);
                m.castShadow = true;
                m.userData.collectibleSet = set.id;
                m.userData.collectibleIndex = i;
                this.scene.add(m);
                list.push(m);
            }
            this.collectibles[set.id] = list;
            this.collected[set.id] = new Set();
        });
        // Legacy aliases (older code/saves refer to the orchid set directly).
        this.orchids = this.collectibles.orchid;
        this.collectedOrchids = this.collected.orchid;
    }

    /* ---------------- Helpers ---------------- */

    _dist2D(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

    _pos() {
        const p = this.player;
        if (!p) return new THREE.Vector3();
        return (p.isInVehicle && p.currentVehicle) ? p.currentVehicle.position : p.position;
    }

    _playerSpeed() {
        try {
            if (this.player.isInVehicle) return Math.abs(this.player.currentVehicle?.userData?.drive?.speed || 0);
            const v = this.player.velocity;
            return v ? Math.hypot(v.x, v.z) : 0;
        } catch { return 0; }
    }

    _stars() {
        try { return this.game.wantedSystem?.getStars?.() || 0; } catch { return 0; }
    }

    _clearWanted(opts = {}) {
        try {
            const w = this.game.wantedSystem;
            if (w?.clearWanted) w.clearWanted(opts);
            else if (w?.setWanted) w.setWanted(0, opts);
            else if (w) { w.heat = 0; w.updateUI?.(); }
        } catch { /* noop */ }
    }

    _notify(title, msg) {
        try { this.game.showNotification?.(title, msg); } catch { /* noop */ }
    }

    _addMoney(n) {
        if (this.player) this.player.money = Math.max(0, (this.player.money || 0) + n);
    }

    damage(amount) {
        const p = this.player;
        if (!p || this._overlayState) return;
        let amt = amount;
        if ((p.armor || 0) > 0) {
            const absorbed = Math.min(p.armor, amt * 0.66);
            p.armor -= absorbed;
            amt -= absorbed;
        }
        p.health = Math.max(0, (p.health ?? 100) - amt);
        if (p.health <= 0) this._wasted();
    }

    heal(amount = Infinity) {
        const p = this.player;
        if (!p) return;
        p.health = amount === Infinity ? (p.maxHealth || 100) : Math.min(p.maxHealth || 100, (p.health || 0) + amount);
    }

    _teleport(pos, yaw = 0) {
        const p = this.player;
        if (!p) return;
        if (p.isInVehicle) { try { p.exitVehicle(); } catch { /* noop */ } }
        p.position.copy(pos);
        p.velocity?.set?.(0, 0, 0);
        if (p.rotation) p.rotation.y = yaw;
        if (p.mesh) p.mesh.position.copy(p.position);
        this._bustTimer = 0;
        this._airborne = false;
    }

    _showOverlay(kind) {
        this._overlayState = kind;
        this._overlayTimer = 0;
        this.overlayTextEl.textContent = kind === 'wasted' ? 'WASTED' : 'BUSTED';
        this.overlayTextEl.style.color = kind === 'wasted' ? '#9ca3af' : '#7dd3fc';
        this.overlayEl.style.display = 'flex';
        try {
            const c = this.game.renderer?.domElement;
            if (c) c.style.filter = kind === 'wasted' ? 'grayscale(1) brightness(0.55)' : 'saturate(1.6) brightness(0.75)';
        } catch { /* noop */ }
    }

    _hideOverlay() {
        this._overlayState = null;
        this.overlayEl.style.display = 'none';
        try { const c = this.game.renderer?.domElement; if (c) c.style.filter = ''; } catch { /* noop */ }
    }

    _wasted() {
        if (this._overlayState) return;
        this.stats.wasted++;
        const bill = Math.min(this.player.money || 0, 100);
        this._addMoney(-bill);
        this._clearWanted({ silent: true });
        this._showOverlay('wasted');
        try { this.game.missionSystem?.fail?.('WASTED'); } catch (e) { /* never block respawn */ }
        try { this.game.ageSystem?.registerDeath?.(); } catch (e) { /* never block respawn */ }
        try { this.game.gtaSystems?.instantReplay?.markEvent?.('wasted', { bill }); } catch (e) { /* ignore */ }
        this._notify('🏥 HOSPITAL', `You were rushed to hospital. Bill: SGD ${bill}`);
    }

    _busted() {
        if (this._overlayState) return;
        try { this.game.impoundSystem?.impoundCurrentVehicle?.(); } catch (e) { /* impound is best-effort */ }
        this.stats.busted++;
        const fine = Math.max(0, Math.floor((this.player.money || 0) * 0.1));
        this._addMoney(-fine);
        this._clearWanted({ silent: true });
        this._showOverlay('busted');
        try { this.game.missionSystem?.fail?.('BUSTED'); } catch (e) { /* never block respawn */ }
        try { this.game.gtaSystems?.instantReplay?.markEvent?.('busted', { fine }); } catch (e) { /* ignore */ }
        this._notify('🚔 BUSTED', `Released after paying SGD ${fine} fine.`);
    }

    _respawnFromOverlay() {
        const kind = this._overlayState;
        this._hideOverlay();
        if (kind === 'wasted') {
            this.heal();
            if (this.player) this.player.armor = 0;
            this._teleport(new THREE.Vector3(this.locations.hospital.x, 1, this.locations.hospital.z + 10));
        } else {
            this.heal(50);
            this._teleport(new THREE.Vector3(this.locations.policeStation.x, 1, this.locations.policeStation.z + 10), Math.PI);
        }
        try { this.game.saveSystem?.save?.(); } catch { /* noop */ }
    }

    /* ---------------- Interactions (E / prompt button) ---------------- */

    bindKeys() {
        this._onKeyDown = (e) => { if (!e.repeat && e.code === 'KeyE') this.interact(); }; // v4.147
        window.addEventListener('keydown', this._onKeyDown);
    }

    _findInteractable() {
        const pos = this._pos();
        const L = this.locations;
        if (this.insideSafehouse) {
            if (this._dist2D(pos, this.interiorExit) < 3.5) return { action: 'exitSafehouse', label: 'E — Exit Safehouse' };
            return null;
        }
        if (this.player?.isInVehicle) {
            for (const s of L.spray) {
                if (this._dist2D(pos, s) < 6) return { action: 'spray', label: 'E — Pay\'n Spray: repair + respray + clear wanted (SGD 50)' };
            }
        }
        if (this._dist2D(pos, L.safehouse) < 7) {
            return { action: 'enterSafehouse', label: this.player?.isInVehicle ? 'E — Enter Safehouse (garage stores your vehicle)' : 'E — Enter Safehouse' };
        }
        if (this._dist2D(pos, L.hospital) < 7) return { action: 'hospital', label: 'E — Hospital: full heal (SGD 50)' };
        if (this._dist2D(pos, L.policeStation) < 7 && this._stars() > 0) return { action: 'surrender', label: 'E — Surrender to SPF (pay fine, clear wanted)' };
        return null;
    }

    interact() {
        const found = this._findInteractable();
        if (!found || this._overlayState) return;
        const p = this.player;
        switch (found.action) {
            case 'enterSafehouse': {
                this.stats.safehouseVisits++;
                if (p?.isInVehicle && p.currentVehicle) {
                    this.storedVehicle = p.currentVehicle;
                    try { p.exitVehicle(); } catch { /* noop */ }
                    this.storedVehicle.position.set(this.locations.safehouse.x + 8, 0.5, this.locations.safehouse.z + 6);
                    this.storedVehicle.rotation.y = Math.PI / 2;
                }
                this.insideSafehouse = true;
                this._teleport(this.interiorSpawn.clone(), Math.PI);
                this.heal(25);
                try { this.game.saveSystem?.save?.(); } catch { /* noop */ }
                this._notify('🏠 SAFEHOUSE', 'Home sweet home. Health restored, game saved.');
                break;
            }
            case 'exitSafehouse': {
                this.insideSafehouse = false;
                this._teleport(new THREE.Vector3(this.locations.safehouse.x, 1, this.locations.safehouse.z + 8), Math.PI);
                this._notify('🏠 SAFEHOUSE', 'Back on the streets of Singapore.');
                break;
            }
            case 'spray': {
                const v = p.currentVehicle;
                if ((p.money || 0) < 50) { this._notify('🔧 PAY\'N SPRAY', 'Not enough cash — need SGD 50.'); break; }
                this._addMoney(-50);
                if (v?.userData) {
                    v.userData.drive = v.userData.drive || {};
                    v.userData.drive.condition = 100;
                    const colors = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7, 0xec4899, 0x14b8a6, 0xf8fafc];
                    const col = colors[Math.floor(Math.random() * colors.length)];
                    v.traverse((o) => {
                        if (o.isMesh && o.geometry?.type === 'BoxGeometry' && o.geometry.parameters?.width > 1.4 && o.geometry.parameters?.height >= 1) {
                            o.material = o.material.clone();
                            o.material.color.setHex(col);
                        }
                    });
                }
                this._clearWanted();
                this.stats.sprayCount++;
                this._notify('🔧 PAY\'N SPRAY', 'Repaired, resprayed and heat cleared. SGD 50');
                break;
            }
            case 'hospital': {
                if ((p.health || 100) >= (p.maxHealth || 100)) { this._notify('🏥 HOSPITAL', 'You are already at full health.'); break; }
                if ((p.money || 0) < 50) { this._notify('🏥 HOSPITAL', 'Treatment costs SGD 50.'); break; }
                this._addMoney(-50);
                this.heal();
                this._notify('🏥 HOSPITAL', 'Fully healed. SGD 50');
                break;
            }
            case 'surrender': {
                // GTA VI rule: Psycho/Irredeemable profiles cannot surrender
                if ((this.game.criminalProfile?.tierIndex ?? 0) >= 3) {
                    this._notify('🚔 SPF', 'You will not surrender. Not like this.');
                    break;
                }
                this._busted();
                this._respawnFromOverlay();
                break;
            }
            default: break;
        }
    }

    /* ---------------- Per-frame update ---------------- */

    _updateStamina(dt) {
        const p = this.player;
        if (!p) return;
        const moving = this._playerSpeed() > 0.6;
        const running = (p.isRunning || p.externalRunning) && moving && !p.isInVehicle;
        if (running && this.stamina > 0) this.stamina = Math.max(0, this.stamina - dt * 16);
        else this.stamina = Math.min(this.maxStamina, this.stamina + dt * 20);
        const factor = this.stamina <= 0 ? 0.55 : this.stamina < 30 ? 0.8 : 1;
        p.runSpeed = this._baseRunSpeed * factor;
    }

    _updateFallDamage() {
        const p = this.player;
        if (!p || p.isInVehicle) { this._airborne = false; return; }
        if (!p.onGround) {
            this._airborne = true;
            this._fallVelocity = p.velocity?.y ?? 0;
        } else if (this._airborne) {
            if (this._fallVelocity < -16) this.damage(Math.round((-this._fallVelocity - 16) * 4));
            this._airborne = false;
        }
    }

    _updatePolice(dt) {
        const stars = (this.insideSafehouse || this._playerInInterior) ? 0 : this._stars();
        const pos = this._pos();
        const speed = 13 + stars * 2.1;
        const t = performance.now() / 200;
        for (let i = 0; i < this.policeCars.length; i++) {
            const car = this.policeCars[i];
            const active = i < stars;
            if (!active) { car.visible = false; continue; }
            if (!car.visible) {
                car.visible = true;
                const a = (i / 6) * Math.PI * 2 + Math.random();
                car.position.set(pos.x + Math.cos(a) * 45, 0.4, pos.z + Math.sin(a) * 45);
            }
            // Siren flash
            const mats = this._sirenMats?.[i];
            if (mats) {
                const on = Math.floor(t + i) % 2 === 0;
                mats.redMat.emissiveIntensity = on ? 3 : 0.15;
                mats.blueMat.emissiveIntensity = on ? 0.15 : 3;
            }
            const dx = pos.x - car.position.x;
            const dz = pos.z - car.position.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 3.2) {
                const vx = (dx / dist) * speed * dt;
                const vz = (dz / dist) * speed * dt;
                car.position.x += vx;
                car.position.z += vz;
                car.rotation.y = Math.atan2(-dz, dx);
            }
            // Ram the player's vehicle
            if (this.player?.isInVehicle && dist < 3.4 && this._crashCooldown <= 0) {
                this._crashCooldown = 1.2;
                this.damage(6);
                car.position.x -= dx * 0.12;
                car.position.z -= dz * 0.12;
                this._notify('🚓 CRASH', 'Police rammed you! Lose them or visit Pay\'n Spray.');
            }
        }
        this._activePolice = stars;

        // BUSTED: police pinned you and you are stopped / on foot
        const nearest = this.policeCars.slice(0, stars).reduce((min, c) => (c.visible ? Math.min(min, this._dist2D(pos, c.position)) : min), Infinity);
        if (stars > 0 && nearest < 5 && this._playerSpeed() < 2.5) {
            this._bustTimer += dt;
            // Psycho/Irredeemable profiles get pinned faster (police fire on sight)
            const bustNeeded = (this.game.criminalProfile?.tierIndex ?? 0) >= 3 ? 1.2 : 2.5;
            if (this._bustTimer >= bustNeeded) { this._busted(); this._bustTimer = 0; }
        } else {
            this._bustTimer = Math.max(0, this._bustTimer - dt * 2);
        }
    }

    _updateCollectibles() {
        const pos = this._pos();
        for (const set of COLLECTIBLE_SETS) {
            const list = this.collectibles?.[set.id];
            const got = this.collected?.[set.id];
            if (!list || !got) continue;
            for (const m of list) {
                if (!m.visible) continue;
                m.rotation.y += 0.04;
                m.position.y = 1.3 + Math.sin(performance.now() / 400 + m.userData.collectibleIndex) * 0.25;
                if (this._dist2D(pos, m.position) < 2.2) {
                    m.visible = false;
                    got.add(m.userData.collectibleIndex);
                    this.stats[set.id === 'orchid' ? 'orchids' : set.id] = got.size;
                    this._addMoney(set.reward);
                    if (this.game.missionSystem) this.game.missionSystem.reputation = (this.game.missionSystem.reputation || 0) + 1;
                    const complete = got.size >= set.count;
                    this._notify(`${set.icon} ${set.label.toUpperCase()}`, `${got.size}/${set.count} found · +SGD ${set.reward}${complete ? ' · SET COMPLETE!' : ''}`);
                    try { this.game.saveSystem?.save?.(); } catch { /* noop */ }
                }
            }
        }
    }

    _updatePrompt() {
        if (this._overlayState) { this.promptEl.style.display = 'none'; this._promptAction = null; return; }
        const found = this._findInteractable();
        if (found) {
            this._promptAction = found.action;
            this.promptEl.textContent = found.label;
            this.promptEl.style.display = 'block';
        } else {
            this._promptAction = null;
            this.promptEl.style.display = 'none';
        }
    }

    _updateHUD() {
        const p = this.player;
        if (!p || !this.el.cash) return;
        this.el.cash.textContent = '$' + String(Math.max(0, Math.floor(p.money || 0))).padStart(6, '0');
        const hp = Math.max(0, (p.health ?? 100) / (p.maxHealth || 100) * 100);
        this.el.health.style.width = hp + '%';
        this.el.health.style.background = hp > 50 ? '#e5484d' : hp > 25 ? '#f08c3c' : '#e03131';
        this.el.armor.style.width = Math.max(0, (p.armor || 0) / (p.maxArmor || 100) * 100) + '%';
        this.el.stamina.style.width = this.stamina + '%';
        for (const set of COLLECTIBLE_SETS) {
            const el = this.el.col?.[set.id];
            if (el) el.textContent = String(this.collected?.[set.id]?.size || 0);
        }
        try {
            this.el.clock.textContent = new Intl.DateTimeFormat('en-SG', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Singapore' }).format(new Date()) + ' SGT · ' + this._stars() + '★';
        } catch { /* noop */ }
    }

    update(dt = 1 / 60) {
        if (!this.player) return;
        if (this._overlayState) {
            this._overlayTimer += dt;
            this._updateHUD();
            if (this._overlayTimer >= 2.2) this._respawnFromOverlay();
            return;
        }
        this._crashCooldown = Math.max(0, this._crashCooldown - dt);
        this._updateStamina(dt);
        this._updateFallDamage();
        this._updatePolice(dt);
        this._updateCollectibles();
        this._updatePrompt();
        this._hudTimer += dt;
        if (this._hudTimer > 0.15) { this._hudTimer = 0; this._updateHUD(); }
    }

    serialize() {
        return {
            money: this.player?.money || 0,
            health: this.player?.health ?? 100,
            armor: this.player?.armor || 0,
            staminaMax: this.maxStamina,
            stats: { ...this.stats },
            collectiblesCollected: Object.fromEntries(COLLECTIBLE_SETS.map((s) => [s.id, [...(this.collected?.[s.id] || [])]])),
            orchidsCollected: [...(this.collected?.orchid || [])],
        };
    }

    restore(data = {}) {
        if (this.player) {
            if (typeof data.money === 'number') this.player.money = data.money;
            if (typeof data.health === 'number') this.player.health = data.health;
            if (typeof data.armor === 'number') this.player.armor = data.armor;
        }
        if (data.stats) this.stats = { ...this.stats, ...data.stats };
        if (data.collectiblesCollected && typeof data.collectiblesCollected === 'object') {
            for (const set of COLLECTIBLE_SETS) {
                const arr = data.collectiblesCollected[set.id];
                if (!Array.isArray(arr)) continue;
                this.collected[set.id] = new Set(arr);
                for (const m of this.collectibles[set.id] || []) if (this.collected[set.id].has(m.userData.collectibleIndex)) m.visible = false;
            }
        } else if (Array.isArray(data.orchidsCollected)) {
            // Legacy saves: orchids only.
            this.collected.orchid = new Set(data.orchidsCollected);
            for (const m of this.collectibles.orchid || []) if (this.collected.orchid.has(m.userData.collectibleIndex)) m.visible = false;
        }
        for (const set of COLLECTIBLE_SETS) this.stats[set.id === 'orchid' ? 'orchids' : set.id] = this.collected[set.id]?.size || 0;
        this.collectedOrchids = this.collected.orchid;
        this._updateHUD();
    }

    destroy() {
        window.removeEventListener('keydown', this._onKeyDown);
        this.hud?.remove();
        this.promptEl?.remove();
        this.overlayEl?.remove();
        for (const c of this.policeCars || []) this.scene.remove(c);
        for (const list of Object.values(this.collectibles || { orchid: this.orchids || [] })) for (const m of list) this.scene.remove(m);
    }
}
