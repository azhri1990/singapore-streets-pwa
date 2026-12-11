/**
 * Particle Effects System for Singapore Streets
 * Advanced particle generation for atmosphere, weather, and gameplay effects
 * Based on: three-gpu-particles / smoke sim patterns, realistic exhaust, rain
 * Includes: Rain particles, smoke particles, fire particles, explosion particles,
 *       exhaust fumes, dust, ambient sparks, performance adaptive pools
 */
import * as THREE from 'three';

/**
 * Persistent skid marks (v2.50): ring-buffer InstancedMesh of tyre quads.
 * Marks fade from near-black to asphalt grey over ~45 s, then recycle.
 */
export class SkidMarks {
    constructor(scene, capacity = 384) {
        this.capacity = capacity;
        this.head = 0;
        this.count = 0;
        const geo = new THREE.PlaneGeometry(0.3, 0.55);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
        this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // v4.137: rewritten per step
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 2;
        this.ages = new Float32Array(capacity).fill(Infinity);
        const zero = new THREE.Matrix4().makeScale(0, 0, 0);
        const col = new THREE.Color(0x141414);
        for (let i = 0; i < capacity; i++) {
            this.mesh.setMatrixAt(i, zero);
            this.mesh.setColorAt(i, col);
        }
        this.mesh.instanceMatrix.needsUpdate = true;
        if (this.mesh.instanceColor) { this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); this.mesh.instanceColor.needsUpdate = true; } // v4.137
        this._buckets = new Int16Array(capacity).fill(-1); // v4.99: fade colour quantised to 1/16 steps
        if (scene) scene.add(this.mesh);
        this._m = new THREE.Matrix4();
        this._q = new THREE.Quaternion();
        this._e = new THREE.Euler();
        this._v = new THREE.Vector3();
        this._s = new THREE.Vector3(1, 1, 1);
        this._c = new THREE.Color();
    }

    addMark(x, z, yaw, y = 0.03) {
        const i = this.head;
        this.head = (this.head + 1) % this.capacity;
        this.count = Math.min(this.capacity, this.count + 1);
        this._e.set(0, yaw, 0);
        this._q.setFromEuler(this._e);
        this._v.set(x, y, z);
        this._m.compose(this._v, this._q, this._s);
        this.mesh.setMatrixAt(i, this._m);
        this.mesh.instanceMatrix.needsUpdate = true;
        this.ages[i] = 0;
        this._c.setHex(0x141414);
        this.mesh.setColorAt(i, this._c);
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
        this._buckets[i] = 0; // v4.99: age-0 fade bucket already written by addMark
        return i;
    }

    update(dt) {
        let dirty = false;
        for (let i = 0; i < this.capacity; i++) {
            if (!Number.isFinite(this.ages[i])) continue;
            this.ages[i] += dt;
            const a = this.ages[i];
            if (a > 45) {
                this.ages[i] = Infinity;
                this._buckets[i] = -1;
                this._m.makeScale(0, 0, 0);
                this.mesh.setMatrixAt(i, this._m);
                dirty = true;
                continue;
            }
            // v4.99: quantise fade to 1/16 steps — colour buffer rewritten
            // only on bucket change (was every frame while any mark lived,
            // re-uploading instanceColor + instanceMatrix each frame).
            const t = Math.min(1, a / 45);
            const q = Math.round(t * 16);
            if (q === this._buckets[i]) continue;
            this._buckets[i] = q;
            const g = 0.08 + 0.32 * (q / 16); // near-black -> asphalt grey
            this._c.setRGB(g, g, g);
            this.mesh.setColorAt(i, this._c);
            dirty = true;
        }
        if (dirty) {
            this.mesh.instanceMatrix.needsUpdate = true;
            if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
        }
    }
}

export class ParticleEffectsSystem {
    constructor(scene) {
        this.scene = scene;
        this.enabled = true; // v4.79+: effective gate = preset && user (see setEnabled/setUserEnabled)
        this._presetEnabled = true;
        this._userEnabled = true;
        this.particlePool = new Map();
        this.activeParticles = new Set();
        this.maxParticles = 500;
        this.currentCount = 0;
        this.rainSystem = null;
        this.exhaustSystem = null;
        this.smokeSystem = null;
        this.fireSystem = null;
        this.explosionSystem = null;
        this.dustSystem = null;
        this.sparksSystem = null;
        this.initSystems();
        this.initRainPool();
        this.initSmokePool();
        this.initFirePool();
        this.initExplosionPool();
        this.initExhaustPool();
        this.initDustPool();
        this.initSparksPool();
        this.skidMarks = new SkidMarks(scene, 384);
    }
    
    initSystems() {
        // Performance tracking
        this.fps = 60;
        this.lastFPSUpdate = performance.now();
        this.fpsCount = 0;
        this.fpsAccum = 0;
        this.lastFrameTime = performance.now();
        
        // Adaptive particle budget based on performance
        this.particleBudget = 300;
    }
    
    initRainPool() {
        this.rainSystem = new THREE.Points(this.createRainGeometry(), {
            size: 0.05,
            transparent: true,
            opacity: 0.6,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.scene.add(this.rainSystem);
        this.rainSystem.visible = false;
        this.activeParticles.add('rain');
        this.rainMesh = this.rainSystem;
    }
    
    initSmokePool() {
        this.smokeSystem = new THREE.Points(this.createSmokeGeometry(), {
            size: 0.1,
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.scene.add(this.smokeSystem);
        this.smokeSystem.visible = false;
        this.smokeMesh = this.smokeSystem;
    }
    
    initFirePool() {
        this.fireSystem = new THREE.Points(this.createFireGeometry(), {
            size: 0.08,
            transparent: true,
            opacity: 0.8,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.scene.add(this.fireSystem);
        this.fireSystem.visible = false;
        this.fireMesh = this.fireSystem;
    }
    
    initExplosionPool() {
        this.explosionSystem = new THREE.Points(this.createExplosionGeometry(), {
            size: 0.2,
            transparent: true,
            opacity: 0.7,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.scene.add(this.explosionSystem);
        this.explosionSystem.visible = false;
        this.explosionMesh = this.explosionSystem;
    }
    
    initExhaustPool() {
        this.exhaustSystem = new THREE.Points(this.createExhaustGeometry(), {
            size: 0.05,
            transparent: true,
            opacity: 0.3,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.scene.add(this.exhaustSystem);
        this.exhaustSystem.visible = false;
        this.exhaustMesh = this.exhaustSystem;
    }
    
    initDustPool() {
        this.dustSystem = new THREE.Points(this.createDustGeometry(), {
            size: 0.05,
            transparent: true,
            opacity: 0.4,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.scene.add(this.dustSystem);
        this.dustSystem.visible = false;
        this.dustMesh = this.dustSystem;
    }
    
    initSparksPool() {
        this.sparksSystem = new THREE.Points(this.createSparksGeometry(), {
            size: 0.04,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.scene.add(this.sparksSystem);
        this.sparksSystem.visible = false;
        this.sparksMesh = this.sparksSystem;
    }
    
    createRainGeometry() {
        // Rain: thousands of small thin lines/points falling fast
        const positions = new Float32Array(100000 * 3);
        for (let i = 0; i < 100000; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 100;
            positions[i * 3 + 1] = (Math.random() - 0.5) * 100;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 100;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        return geometry;
    }
    
    createSmokeGeometry() {
        const positions = new Float32Array(20000 * 3);
        for (let i = 0; i < 20000; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 20;
            positions[i * 3 + 1] = (Math.random() * 2);
            positions[i * 3 + 2] = (Math.random() - 0.5) * 20;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        return geometry;
    }
    
    createFireGeometry() {
        const positions = new Float32Array(2000 * 3);
        for (let i = 0; i < 2000; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 2;
            positions[i * 3 + 1] = (Math.random() * 2);
            positions[i * 3 + 2] = (Math.random() - 0.5) * 2;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        return geometry;
    }
    
    createExplosionGeometry() {
        const positions = new Float32Array(2000 * 3);
        for (let i = 0; i < 2000; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 4;
            positions[i * 3 + 1] = (Math.random() * 1);
            positions[i * 3 + 2] = (Math.random() - 0.5) * 4;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        return geometry;
    }
    
    createExhaustGeometry() {
        const positions = new Float32Array(500 * 3);
        for (let i = 0; i < 500; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 0.1;
            positions[i * 3 + 1] = (Math.random() * 0.2);
            positions[i * 3 + 2] = (Math.random() - 0.5) * 0.1;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        return geometry;
    }
    
    createDustGeometry() {
        const positions = new Float32Array(500 * 3);
        for (let i = 0; i < 500; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 0.5;
            positions[i * 3 + 1] = (Math.random() * 0.1);
            positions[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        return geometry;
    }
    
    createSparksGeometry() {
        const positions = new Float32Array(500 * 3);
        for (let i = 0; i < 500; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 0.05;
            positions[i * 3 + 1] = (Math.random() * 0.05);
            positions[i * 3 + 2] = (Math.random() - 0.5) * 0.05;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        return geometry;
    }
    
    // v4.79: preset.particles gate (declared per quality preset but
    // previously never consumed — Low still spawned rain/smoke/etc).
    setEnabled(on) {
        this._presetEnabled = !!on; // quality preset gate (QualityManager.applyPreset)
        this._refreshEnabled();
    }

    // v4.80: user-settings gate (SettingsOverlay particles toggle was a
    // dead checkbox — saved but never applied). Effective = preset && user.
    setUserEnabled(on) {
        this._userEnabled = !!on;
        this._refreshEnabled();
    }

    _refreshEnabled() {
        this.enabled = this._presetEnabled !== false && this._userEnabled !== false;
        if (!this.enabled) {
            for (const s of [this.rainSystem, this.smokeSystem, this.fireSystem, this.explosionSystem, this.exhaustSystem, this.dustSystem, this.sparksSystem]) {
                if (s) s.visible = false;
            }
        }
    }

    // Trigger effects
    triggerRain(intensity = 1.0, duration = 5) {
        if (this.enabled === false) return this.rainSystem;
        this.rainSystem.visible = true;
        this.updateRainPositions(intensity, duration);
        return this.rainSystem;
    }
    
    triggerSmoke(position = new THREE.Vector3(), count = 20) {
        if (this.enabled === false) return this.smokeSystem;
        this.smokeSystem.visible = true;
        this.smokeSystem.position.copy(position);
        this.updateSmokeParticles(position, count);
        return this.smokeSystem;
    }
    
    triggerFire(position = new THREE.Vector3(), count = 10) {
        if (this.enabled === false) return this.fireSystem;
        this.fireSystem.visible = true;
        this.fireSystem.position.copy(position);
        this.updateFireParticles(position, count);
        return this.fireSystem;
    }
    
    triggerExplosion(position = new THREE.Vector3(), count = 30, radius = 3) {
        if (this.enabled === false) return this.explosionSystem;
        this.explosionSystem.visible = true;
        this.explosionSystem.position.copy(position);
        this.updateExplosionParticles(position, count, radius);
        return this.explosionSystem;
    }
    
    triggerExhaust(position = new THREE.Vector3(), count = 5) {
        if (this.enabled === false) return this.exhaustSystem;
        this.exhaustSystem.visible = true;
        this.exhaustSystem.position.copy(position);
        this.updateExhaustParticles(position, count);
        return this.exhaustSystem;
    }
    
    triggerDust(position = new THREE.Vector3(), count = 5) {
        if (this.enabled === false) return this.dustSystem;
        this.dustSystem.visible = true;
        this.dustSystem.position.copy(position);
        this.updateDustParticles(position, count);
        return this.dustSystem;
    }
    
    triggerSparks(position = new THREE.Vector3(), count = 5) {
        if (this.enabled === false) return this.sparksSystem;
        this.sparksSystem.visible = true;
        this.sparksSystem.position.copy(position);
        this.updateSparksParticles(position, count);
        return this.sparksSystem;
    }
    
    updateRainPositions(intensity = 1.0, duration = 5) {
        // Rain: fast falling particles. v4.97: active count scales with
        // intensity AND the adaptive budget (was: every vertex updated
        // every call; budget was computed then never read).
        const positions = this.rainSystem.geometry.attributes.position;
        const budgetScale = Math.min(1, (this.particleBudget || 300) / 300);
        const active = Math.max(0, Math.min(positions.count, Math.floor(positions.count * Math.min(1, Math.max(0, intensity)) * budgetScale)));
        this.rainSystem.geometry.setDrawRange(0, active);
        const velocity = new THREE.Vector3(0, -20, 0);
        for (let i = 0; i < active; i++) {
            const pos = positions.getX(i);
            const posY = positions.getY(i);
            const posZ = positions.getZ(i);
            positions.setXYZ(i, pos, posY - velocity.y * 0.016, posZ);
        }
        positions.needsUpdate = true;
        this.rainSystem.material.opacity = 0.6 * intensity;
    }
    
    updateSmokeParticles(position, count) {
        const particles = this.smokeSystem.geometry.attributes.position;
        for (let i = 0; i < count; i++) {
            particles.setXYZ(
                i,
                position.x + (Math.random() - 0.5) * 1,
                position.y + Math.random() * 2,
                position.z + (Math.random() - 0.5) * 1
            );
        }
        particles.needsUpdate = true;
    }
    
    updateFireParticles(position, count) {
        const particles = this.fireSystem.geometry.attributes.position;
        for (let i = 0; i < count; i++) {
            particles.setXYZ(
                i,
                position.x + (Math.random() - 0.5) * 2,
                position.y + Math.random() * 3,
                position.z + (Math.random() - 0.5) * 2
            );
        }
        particles.needsUpdate = true;
    }
    
    updateExplosionParticles(position, count, radius) {
        const particles = this.explosionSystem.geometry.attributes.position;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const height = Math.random() * radius;
            particles.setXYZ(
                i,
                position.x + Math.cos(angle) * radius * Math.random(),
                position.y + height,
                position.z + Math.sin(angle) * radius * Math.random()
            );
        }
        particles.needsUpdate = true;
    }
    
    updateExhaustParticles(position, count) {
        const particles = this.exhaustSystem.geometry.attributes.position;
        for (let i = 0; i < count; i++) {
            particles.setXYZ(
                i,
                position.x + (Math.random() - 0.5) * 0.05,
                position.y + Math.random() * 0.2,
                position.z + (Math.random() - 0.5) * 0.05
            );
        }
        particles.needsUpdate = true;
    }
    
    updateDustParticles(position, count) {
        const particles = this.dustSystem.geometry.attributes.position;
        for (let i = 0; i < count; i++) {
            particles.setXYZ(
                i,
                position.x + (Math.random() - 0.5) * 0.5,
                position.y + Math.random() * 0.1,
                position.z + (Math.random() - 0.5) * 0.5
            );
        }
        particles.needsUpdate = true;
    }
    
    updateSparksParticles(position, count) {
        const particles = this.sparksSystem.geometry.attributes.position;
        for (let i = 0; i < count; i++) {
            particles.setXYZ(
                i,
                position.x + (Math.random() - 0.5) * 0.05,
                position.y + Math.random() * 0.05,
                position.z + (Math.random() - 0.5) * 0.05
            );
        }
        particles.needsUpdate = true;
    }
    
    // Performance-based adaptive particles
    updateFPS(currentFps) {
        // v4.97: sanitize input (callers passed undefined -> NaN budget
        // forever) and fix direction: budget scales DOWN when fps is
        // below target (was inverted: struggling raised the budget).
        const targetFps = this.gameQuality?.fpsCap || this.gameQuality?.fps || 60;
        const fps = (typeof currentFps === 'number' && Number.isFinite(currentFps) && currentFps > 0) ? currentFps : targetFps;
        this.fps = fps;
        const efficiency = Math.max(0.34, Math.min(1, fps / targetFps));
        this.particleBudget = Math.max(100, Math.min(300, Math.floor(300 * efficiency)));
    }
    
    setGameQuality(quality) {
        this.gameQuality = quality;
        this.updateFPS(quality.fps || 60);
    }
    
    dispose() {
        // Cleanup all systems
        for (const [key, sys] of Object.entries({
            rain: this.rainSystem,
            smoke: this.smokeSystem,
            fire: this.fireSystem,
            explosion: this.explosionSystem,
            exhaust: this.exhaustSystem,
            dust: this.dustSystem,
            sparks: this.sparksSystem
        })) {
            if (sys && sys.geometry) sys.geometry.dispose();
        }
    }
}

export default ParticleEffectsSystem;
