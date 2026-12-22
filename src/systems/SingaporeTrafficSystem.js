import * as THREE from 'three';
import { SingaporeCurrentState } from './SingaporeCurrentState.js'; // v4.255 live COE premiums
/**
 * Singapore Traffic System
 * Realistic Singapore traffic: ERP, traffic lights, lane discipline, COE
 */

// v4.195: shared signal phase clock (58s cycle: green 25 / yellow 3 /
// red 25 / all-red clearance 5), per-intersection offset. Pure/unit-tested.
export function trafficPhaseAt(tSec, offset = 0) {
    const c = ((tSec + offset) % 58 + 58) % 58;
    if (c < 25) return 'green';
    if (c < 28) return 'yellow';
    if (c < 53) return 'red';
    return 'clearance';
}

// Stop-line decision for AI (and reusable by player systems): hold on
// red/clearance within 14m of the head centre; on yellow only when close
// enough to stop comfortably (<=8m). Green never stops.
export function shouldStopAtLight(distToHead, phase) {
    if (phase === 'red' || phase === 'clearance') return distToHead >= 0 && distToHead < 14;
    if (phase === 'yellow') return distToHead >= 0 && distToHead <= 8;
    return false;
}

export class SingaporeTrafficSystem {
    constructor(game) {
        this.game = game;
        this.trafficLights = [];
        this.vehicles = [];
        this.erpGantries = [];
        this.trafficDensity = 1.0;
        this.timeOfDay = 12;
        this._elapsed = 0; // v4.195 phase clock (sim seconds via update(delta))
        this._syncT = 0;
    }

    // v4.195: nearest visible signal head + its phase (AI stop decision).
    shouldStopFor(pos) {
        try {
            const heads = this.game?.singaporeDetails?.trafficLightHeads;
            if (!heads?.length || !pos) return false;
            let best = null, bestD = Infinity;
            heads.forEach((h, i) => {
                const d = Math.hypot(h.x - pos.x, h.z - pos.z);
                if (d < bestD) { bestD = d; best = i; }
            });
            if (best === null) return false;
            return shouldStopAtLight(bestD, trafficPhaseAt(this._elapsed || 0, best * 7));
        } catch (e) { return false; }
    }

    // v4.195: drive SingaporeDetails lamp materials from the phase clock
    // (throttled; only emissiveIntensity flips, no per-frame material churn).
    _syncDetailHeads() {
        const heads = this.game?.singaporeDetails?.trafficLightHeads;
        if (!heads?.length) return;
        heads.forEach((h, i) => {
            const phase = trafficPhaseAt(this._elapsed || 0, i * 7);
            h.red.emissiveIntensity = (phase === 'red' || phase === 'clearance') ? 2.2 : 0.05;
            h.yellow.emissiveIntensity = phase === 'yellow' ? 2.2 : 0.05;
            h.green.emissiveIntensity = phase === 'green' ? 2.2 : 0.05;
        });
    }

    // Traffic light states
    createTrafficLight(position) {
        const light = {
            position: position.clone(),
            state: 'green', // green, yellow, red
            timer: 0,
            greenDuration: 30,
            yellowDuration: 3,
            redDuration: 25
        };

        // Create visual
        const poleGeo = new THREE.CylinderGeometry(0.1, 0.1, 4, 8);
        const poleMat = new THREE.MeshStandardMaterial({ 
            color: 0x333333, 
            roughness: 0.8, 
            metalness: 0.2 
        });
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.copy(position);
        pole.position.y += 2;
        pole.castShadow = true;
        pole.receiveShadow = true;
        this.game.scene.add(pole);

        const lightGeo = new THREE.SphereGeometry(0.3, 8, 8);
        const lightMat = new THREE.MeshStandardMaterial({ 
            color: 0x00FF00, 
            roughness: 0.5, 
            metalness: 0.0,
            emissive: 0x00FF00,
            emissiveIntensity: 0.5
        });
        const mesh = new THREE.Mesh(lightGeo, lightMat);
        mesh.position.copy(position);
        mesh.position.y += 4;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.game.scene.add(mesh);
        light.mesh = mesh;

        this.trafficLights.push(light);
        return light;
    }

    updateTrafficLight(light, delta) {
        light.timer += delta;

        const duration = light.state === 'green' ? light.greenDuration :
                        light.state === 'yellow' ? light.yellowDuration :
                        light.redDuration;

        if (light.timer >= duration) {
            light.timer = 0;
            if (light.state === 'green') light.state = 'yellow';
            else if (light.state === 'yellow') light.state = 'red';
            else light.state = 'green';

            // Update visual (v4.195: emissive too — color alone washed out at night)
            const colors = { green: 0x00FF00, yellow: 0xFFFF00, red: 0xFF0000 };
            light.mesh.material.color.setHex(colors[light.state]);
            light.mesh.material.emissive?.setHex?.(colors[light.state]);
        }
    }

    // COE (Certificate of Entitlement) system — 9 Dec 2026 LTA premiums.
    calculateCOE(vehicleType) {
        const t = SingaporeCurrentState.transport;
        const byType = {
            car: t.coe_category_a,
            motorcycle: t.coe_category_d,
            commercial: t.coe_category_c,
            open: t.coe_category_e,
        };
        return byType[vehicleType] || t.coe_category_e;
    }

    // Traffic density by time of day
    updateTrafficDensity() {
        const hour = new Date().getHours();
        if (hour >= 7 && hour <= 9) this.trafficDensity = 1.5; // Morning rush
        else if (hour >= 17 && hour <= 19) this.trafficDensity = 1.5; // Evening rush
        else if (hour >= 22 || hour <= 5) this.trafficDensity = 0.3; // Night
        else this.trafficDensity = 1.0;
        if (this._liveDensity) this.trafficDensity *= this._liveDensity; // real taxi availability
    }

    // Lane discipline
    enforceLaneDiscipline(vehicle) {
        // Singapore: keep left, no undertaking
        if (vehicle.lane === 'right' && vehicle.speed > 60) {
            // Flash warning
            this.game.showNotification('Traffic', 'Keep left unless overtaking');
        }
    }

    update(delta) {
        this._elapsed = (this._elapsed || 0) + delta; // v4.195
        this._syncT = (this._syncT || 0) - delta;
        if (this._syncT <= 0) { this._syncT = 0.2; this._syncDetailHeads(); }
        for (const light of this.trafficLights) {
            this.updateTrafficLight(light, delta);
        }
        this.updateTrafficDensity();
    }

    destroy() {
        this.trafficLights = [];
        this.vehicles = [];
    }
}

if (typeof window !== 'undefined') {
}