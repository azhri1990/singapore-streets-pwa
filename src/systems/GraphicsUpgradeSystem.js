import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { UltraHDRLoader } from 'three/addons/loaders/UltraHDRLoader.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { CSM } from 'three/addons/csm/CSM.js';
import { ProceduralTextures } from './ProceduralTextures.js';
import { cicadaGainForPos, trafficGainFor, cricketGainFor, windBedGainFor, forestGainFor, footstepSurfaceFor, cityNightGainFor, desertWindGainFor } from '../improvements/AudioManager.js';
import { districtAt, districtTrafficBonus } from '../world/World.js';

// Volumetric Fog Shader — screen-space raymarch for height fog + light shafts
// Runs on High+ presets (postProcessing enabled). Mobile-friendly: 16 steps max.
const VolumetricFogShader = {
    uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        cameraNear: { value: 0.1 },
        cameraFar: { value: 1000 },
        cameraProjectionMatrix: { value: new THREE.Matrix4() },
        cameraInverseProjectionMatrix: { value: new THREE.Matrix4() },
        lightDirection: { value: new THREE.Vector3(-0.5, -1, -0.5) },
        lightColor: { value: new THREE.Color(0xfff5e6) },
        lightIntensity: { value: 1.0 },
        fogDensity: { value: 0.002 },
        fogColor: { value: new THREE.Color(0xcfe6f2) },
        fogHeightFalloff: { value: 0.1 },
        fogHeightOffset: { value: 0.0 },
        phaseG: { value: 0.6 }, // Henyey-Greenstein phase function
        maxSteps: { value: 16 },
        stepSize: { value: 4.0 },
        noiseScale: { value: 0.001 },
        time: { value: 0 },
        sunIntensity: { value: 1.0 },
        cameraPosition: { value: new THREE.Vector3() },
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform float cameraNear;
        uniform float cameraFar;
        uniform mat4 cameraProjectionMatrix;
        uniform mat4 cameraInverseProjectionMatrix;
        uniform vec3 lightDirection;
        uniform vec3 lightColor;
        uniform float lightIntensity;
        uniform float fogDensity;
        uniform vec3 fogColor;
        uniform float fogHeightFalloff;
        uniform float fogHeightOffset;
        uniform float phaseG;
        uniform int maxSteps;
        uniform float stepSize;
        uniform float noiseScale;
        uniform float time;
        uniform float sunIntensity;
        uniform vec3 cameraPosition;

        varying vec2 vUv;

        #include <common>
        #include <packing>

        float getDepth(vec2 uv) {
            float depth = texture2D(tDepth, uv).r;
            return cameraNear * cameraFar / (cameraFar - depth * (cameraFar - cameraNear));
        }

        vec3 getWorldPos(vec2 uv, float depth) {
            vec4 clipPos = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
            vec4 worldPos = cameraInverseProjectionMatrix * clipPos;
            return worldPos.xyz / worldPos.w;
        }

        // Henyey-Greenstein phase function
        float phaseHG(float cosTheta, float g) {
            float g2 = g * g;
            float denom = 1.0 + g2 - 2.0 * g * cosTheta;
            return (1.0 - g2) / (denom * sqrt(denom)) * (1.0 / (4.0 * 3.14159));
        }

        // Simple 3D noise for fog variation
        float hash(vec3 p) {
            p = fract(p * 0.3183099 + time * 0.01);
            p += dot(p, p.yzx + 19.19);
            return fract((p.x + p.y) * p.z);
        }

        float noise(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
                mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                    mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                    mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }

        void main() {
            vec4 baseColor = texture2D(tDiffuse, vUv);
            float depth = getDepth(vUv);
            vec3 worldPos = getWorldPos(vUv, depth);

            // View ray from camera to fragment
            vec3 viewRay = normalize(worldPos - cameraPosition);
            float viewDist = length(worldPos - cameraPosition);

            // Ray march from camera towards fragment
            vec3 currentPos = cameraPosition;
            float currentDist = 0.0;
            vec3 scatteredLight = vec3(0.0);
            float transmittance = 1.0;

            float stepDist = stepSize;
            float maxDist = viewDist;

            for (int i = 0; i < 32; i++) {
                if (i >= maxSteps) break;
                if (currentDist >= maxDist) break;

                // Height-based density
                float height = currentPos.y + fogHeightOffset;
                float density = fogDensity * exp(-height * fogHeightFalloff);

                // Noise variation
                float n = noise(currentPos * noiseScale);
                density *= 0.5 + n * 0.5;

                // Phase function (light scattering)
                float cosTheta = dot(normalize(viewRay), normalize(lightDirection));
                float phase = phaseHG(cosTheta, phaseG);

                // Scattered light contribution
                float scatter = density * phase * lightIntensity * sunIntensity * 0.1;
                scatteredLight += lightColor * scatter * transmittance * stepDist;

                // Transmittance (Beer-Lambert law)
                transmittance *= exp(-density * stepDist);

                currentPos += viewRay * stepDist;
                currentDist += stepDist;
            }

            // Fog color blending
            vec3 fogFinalColor = mix(fogColor, scatteredLight, 0.3);
            vec3 result = mix(baseColor.rgb, fogFinalColor, 1.0 - transmittance);

            // Add sun glare near sun direction
            float sunDot = max(dot(viewRay, normalize(lightDirection)), 0.0);
            float sunGlare = pow(sunDot, 32.0) * sunIntensity * 0.15 * transmittance;
            result += vec3(1.0, 0.9, 0.7) * sunGlare;

            gl_FragColor = vec4(result, baseColor.a);
        }
    `
};

/**
 * GraphicsUpgradeSystem — visual overhaul on top of RealisticGraphics:
 *  - Gradient sky dome (follows camera) + drifting instanced clouds
 *  - Real PMREM environment (RoomEnvironment) for PBR reflections
 *  - Dedupes the double lighting rig (RealisticGraphics + Atmosphere both added lights)
 *  - Player-following shadow camera at quality-preset resolution (was fixed 8192px)
 *  - Slow tropical day cycle: sun orbit, sky tint, fog colour, hemisphere intensity
 *  - Animated expansion water textures
 */
// Dynamic-res governor floor (v4.04: 0.35x; v4.20: raised to 0.55x —
// user directive: no pixelated look. The governor sheds draw distance
// and effects first; resolution never drops into the blocky zone).
export const AUTO_RES_FLOOR = 0.55;

// v4.39: fog pull-in factor by quality tier (SA-mobile Low-preset pattern
// from web-gta research: on weak presets the timecycle fog is drawn in so
// cull pop-in hides beyond the fog wall). Pure, unit-tested.
export function fogDensityFactorFor(quality) {
    return quality === 'low' ? 1.35 : quality === 'mid' ? 1.15 : 1;
}

// v4.364: snap the shadow frustum centre to whole shadow-map texels instead
// of a coarse 4m grid: removes residual shadow swimming while the player
// moves, at no extra re-render cost (the 100ms floor still gates updates).
// Pure/tested. span is the full shadow ortho width (2 * the 45m half-extent).
export function snapToShadowTexel(value, mapSize, span = 90) {
    const texel = span / Math.max(1, mapSize || 1024);
    return Math.round(value / texel) * texel;
}

// v4.204 GTA7-exact linear fog range (Scene.ts: Fog(color, extent*0.18,
// extent*0.7) — near/far ratio 0.18/0.7 preserved). Far base replaces the
// old FogExp2 densities (0.0022 clear / 0.0065 classic) at matching
// visibility; rain and weak presets pull the far wall in. When the player
// lowers the draw-distance slider, the far wall follows at the same ratio so
// cull pop-in stays behind it (200 = default, look unchanged). Pure/tested.
export function linearFogRangeFor(quality, classic = false, raining = false, drawDistance = null) {
    const baseFar = classic ? 260 : 650;
    let far = (baseFar * (raining ? 0.55 : 1)) / fogDensityFactorFor(quality);
    if (drawDistance) far *= Math.min(1, Math.max(0.25, drawDistance / 200));
    return { near: far * (0.18 / 0.7), far };
}

// v4.109: cloud drift offset — triangle wave in [-450, 450] instead of a
// sawtooth that teleported the whole cloud field 900m at every wrap
// (~409s). Pure, unit-tested. nowMs is performance.now().
export function cloudDriftOffset(nowMs) {
    const ph = (nowMs * 0.0022) % 1800;
    const tri = ph < 900 ? ph : 1800 - ph;
    return tri - 450;
}

// Hour-of-day -> day-cycle phase (pure; 6h sunrise, 12h noon, 18h sunset).
export function timePhaseForHour(hour) {
    const h = ((hour % 24) + 24) % 24;
    return h / 24;
}

// Visible bird flocks (v3.07, S69): the daytime birdsong (v2.46) finally
// has birds to match. Two flocks circle thermal points; poses are pure
// functions of (t, i) so the whole flock is deterministic headless.
export const BIRD_COUNT = 24;
export const BIRD_FLOCKS = [
    { cx: 80, cy: 46, cz: -60, r: 55, speed: 0.045 },
    { cx: -120, cy: 38, cz: 90, r: 40, speed: -0.06 },
];
export function birdPose(tSec, i) {
    const t = tSec || 0;
    const flock = BIRD_FLOCKS[Math.abs(i || 0) % BIRD_FLOCKS.length];
    const idx = Math.floor(Math.abs(i || 0) / BIRD_FLOCKS.length);
    const a = t * flock.speed + idx * 0.85 + (i % 2) * 0.35;
    const r = flock.r + Math.sin(t * 0.23 + i * 1.7) * 6;
    return {
        x: flock.cx + Math.cos(a) * r,
        y: flock.cy + Math.sin(t * 0.7 + i * 2.1) * 3,
        z: flock.cz + Math.sin(a) * r,
        flap: Math.sin(t * 9 + i * 1.9) * 0.55,
    };
}
export function birdHeading(tSec, i) {
    const p0 = birdPose(tSec, i);
    const p1 = birdPose((tSec || 0) + 0.12, i);
    return Math.atan2(p1.x - p0.x, p1.z - p0.z);
}
// v4.190: nearest-N streetlight indices for the pooled PointLights
// (gta7 lighting-budget pattern: ~6 real lights hop to nearest lamps).
export function nearestStreetlightIndices(positions, px, pz, count) {
    if (!positions?.length) return [];
    const scored = positions.map((p, i) => ({ i, d: (p.x - px) ** 2 + (p.z - pz) ** 2 }));
    scored.sort((a, b) => a.d - b.d);
    return scored.slice(0, Math.max(0, count)).map(s => s.i);
}

// v4.193: SA 2dFX-style blob shadow state (per-model Shadow flag in IDE):
// stronger when the real shadow map is off (Low preset), fading + swelling
// as the actor leaves the ground. Pure/unit-tested.
export function blobShadowState(height, shadowsEnabled, dayF = 1) {
    const h = Math.max(0, height || 0);
    const base = shadowsEnabled ? 0.22 : 0.45;
    const dayMul = 0.35 + 0.65 * Math.max(0, Math.min(1, dayF));
    const heightFade = Math.max(0.25, 1 - h * 0.15);
    return {
        opacity: base * dayMul * heightFade,
        scaleMul: 1 + Math.min(h, 6) * 0.08,
    };
}

export function birdsVisibleFor(dayF, raining) {
    return !raining && (dayF || 0) > 0.05;
}

export class GraphicsUpgradeSystem {
    constructor(game) {
        this.game = game;
        this.scene = game.scene;
        this._time = 0;
        // Definitive-style "Classic Lighting" toggle (PS2-era fog/colour palettes).
        // v4.348: default MODERN (full GTA7-tier look) - SA flat lighting was
        // the silent default before, making High/Mid look a tier down.
        // Saved choice ('1'/'0') always wins; unset = modern.
        try { this.classicLighting = localStorage.getItem('sg-classic-lighting') === '1'; }
        catch (e) { this.classicLighting = false; }
        // v4.27: day length (gta7 options pattern; default 720s = shipped 12-min cycle)
        try { const dl = parseFloat(localStorage.getItem('sg-day-length')); this._dayLengthMs = (dl >= 60 && dl <= 1800) ? dl * 1000 : 720000; }
        catch (e) { this._dayLengthMs = 720000; }
        // v4.232: ?t=<hour> URL override (like QM ?q=) — applies on first update
        try { const th = parseFloat(new URLSearchParams(location.search).get('t')); if (Number.isFinite(th)) this._pendingHour = ((th % 24) + 24) % 24; } catch (e) { /* ignore */ }
        this.waterTextures = [];
        this.sky = null;
        this.clouds = null;
        this.sun = null;
        this.hemi = null;
        this._autoResScale = 1;
        this._fpsFrames = 0;
        this._fpsTime = 0;
        this._lastResChangeAt = 0;
        this._hlLights = [];
        this._hlVehicle = null;
        this._weatherTimer = 50;
        this._thunderTimer = 9;
        this._birdTimer = 5;
        this._lightningT = 0;
        this._isRaining = false;
        this.rainFx = null;
        // Hyper-real surface pass state (normal maps, anisotropy, wet sheen)
        this._hyperQueue = [];
        this._hyperSeen = new Set();
        this._wetMats = new Set();
        this._nightGlowMats = new Set();
        this._lastHyperAt = 0;
        this._lastDiscoverAt = 0;
        this._maxAniso = 16;
        // Volumetric fog pass (created lazily when postProcessing is enabled)
        this._volumetricFogPass = null;
        this._volumetricFogEnabled = false;

        try { this._setupEnvironment(); } catch (e) { console.warn('[GraphicsUpgrade] env failed:', e); }
        try { this._setupSkyAndClouds(); } catch (e) { console.warn('[GraphicsUpgrade] sky failed:', e); }
        try { this._normalizeLights(); } catch (e) { console.warn('[GraphicsUpgrade] lights failed:', e); }
        try { this._tagWaterTextures(); } catch (e) { console.warn('[GraphicsUpgrade] water failed:', e); }
        try { this._polishRenderer(); } catch (e) { console.warn('[GraphicsUpgrade] renderer failed:', e); }
        try { this._optimizeShadowCasters(); } catch (e) { console.warn('[GraphicsUpgrade] shadow opt failed:', e); }
        try { this._setupSmogLayer(); } catch (e) { console.warn('[GraphicsUpgrade] smog failed:', e); }
        try {
            this.scene.traverse((o) => { if (o.name === 'SingaporeFlyerWheel') this.flyerWheel = o; });
        } catch (e) { /* ignore */ }
    }

    // Definitive-style Classic Lighting: denser coloured fog + warmer grade
    // (PS2-era palettes) vs modern flat look. Persisted to localStorage.
    // v4.204: apply GTA7 linear fog range (falls back to legacy density if
    // some other system installed an Exp2 fog object).
    _applyFogRange() {
        const fog = this.scene.fog;
        if (!fog) return;
        // Only an explicit player override pulls the fog wall in; tier
        // defaults (low 50 / mid 100) must keep the established look.
        let drawDistance = null;
        try { drawDistance = parseInt(localStorage.getItem('sg-draw-distance'), 10) || null; } catch (e) { /* ignore */ }
        const fr = linearFogRangeFor(this.game.qualityManager?.quality, this.classicLighting, this._isRaining, drawDistance);
        if (fog.isFog) { fog.near = fr.near; fog.far = fr.far; }
        else if (fog.density !== undefined) {
            fog.density = (this.classicLighting ? 0.0065 : 0.0022) * (this._isRaining ? 1.7 : 1) * fogDensityFactorFor(this.game.qualityManager?.quality);
        }
    }

    setClassicLighting(on) {
        this.classicLighting = !!on;
        try { localStorage.setItem('sg-classic-lighting', on ? '1' : '0'); } catch (e) { /* ignore */ }
        this._applyFogRange(); // v4.204 GTA7 linear fog
        this._applyCanvasGrade();
    }

    // v4.36: canvas CSS filter REMOVED. It forced a full-screen compositor
    // filter pass every presented frame (real mobile GPU cost — part of the
    // on-device lag report). The classic look now comes from fog density/
    // colour + ACES exposure only, which are already in the 3D pass.
    _applyCanvasGrade() {
        try {
            const c = this.game.renderer?.domElement;
            if (c && c.style.filter !== 'none') c.style.filter = 'none';
        } catch (e) { /* ignore */ }
    }

    // v4.58: Low-lying smog/haze plane near the ground — GTA SA DE classic
    // lighting signature (smog close to camera, obscuring distant detail).
    // Follows the camera so it always sits just above the horizon.
    _setupSmogLayer() {
        if (typeof document === 'undefined') return;
        try {
            const geo = new THREE.PlaneGeometry(2000, 2000, 16, 16);
            geo.rotateX(-Math.PI / 2);
            const mat = new THREE.MeshBasicMaterial({
                color: 0xd48c4a,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            this.smogLayer = new THREE.Mesh(geo, mat);
            this.smogLayer.position.y = 0.5;
            this.smogLayer.frustumCulled = false;
            this.smogLayer.renderOrder = 999;
            this.scene.add(this.smogLayer);
        } catch (e) { /* ignore */ }
    }

    // Synthetic sky env scene for PMREM image-based lighting (vertex-color
    // gradient dome + bright sun ball so standard materials pick up sky
    // reflections and hemisphere-style ambient response).
    _buildEnvScene() {
        const scene = new THREE.Scene();
        const geo = new THREE.SphereGeometry(50, 24, 16);
        const pos = geo.getAttribute('position');
        const colors = new Float32Array(pos.count * 3);
        const top = new THREE.Color(0x5f97c8);
        const mid = new THREE.Color(0xcfe0ea);
        const bot = new THREE.Color(0x3c4148);
        const c = new THREE.Color();
        for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i) / 50;
            if (y > 0) c.lerpColors(mid, top, Math.min(1, y * 1.6));
            else c.lerpColors(mid, bot, Math.min(1, -y * 2));
            colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
        scene.add(dome);
        const sunBall = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8),
            new THREE.MeshBasicMaterial({ color: 0xfff1cf }));
        sunBall.position.set(26, 34, 12);
        scene.add(sunBall);
        return scene;
    }

    _envIntensityFor(dayF, raining = false) {
        const base = 0.06 + Math.max(0, Math.min(1, dayF)) * 0.5;
        return Math.min(0.9, base * (raining ? 1.5 : 1)); // wet surfaces reflect more
    }

    // Visible sun disc sprite placed along the sun direction each frame.
    _ensureSunSprite() {
        if (this.sunSprite) return this.sunSprite;
        if (typeof document === 'undefined') return null;
        try {
            const cv = document.createElement('canvas');
            cv.width = 128; cv.height = 128;
            const c2d = cv.getContext('2d');
            const grd = c2d.createRadialGradient(64, 64, 2, 64, 64, 62);
            grd.addColorStop(0, 'rgba(255,250,230,1)');
            grd.addColorStop(0.25, 'rgba(255,240,200,0.85)');
            grd.addColorStop(1, 'rgba(255,240,200,0)');
            c2d.fillStyle = grd;
            c2d.fillRect(0, 0, 128, 128);
            const tex = new THREE.CanvasTexture(cv);
            const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
            this.sunSprite = new THREE.Sprite(mat);
            this.sunSprite.scale.set(190, 190, 1);
            this.sunSprite.frustumCulled = false;
            this.scene.add(this.sunSprite);
        } catch (e) { return null; }
        return this.sunSprite;
    }

    _ensureEnvironment() {
        if (this._envDone) return;
        this._envDone = true;
        try {
            const r = this.game?.renderer;
            if (!r || !this.scene) return;
            const pmrem = new THREE.PMREMGenerator(r);
            const rt = pmrem.fromScene(this._buildEnvScene(), 0.06);
            this.scene.environment = rt.texture;
            pmrem.dispose();
        } catch (e) { /* ignore */ }
    }

    _polishRenderer() {
        const r = this.game.renderer;
        if (!r) return;
        r.toneMapping = THREE.ACESFilmicToneMapping;
        r.toneMappingExposure = 1.15; // v4.198 GTA7-exact (per-frame day grading still applies below)
        // Final word on shadow filtering. v4.136: PCFSoftShadowMap was
        // removed in three r187 (WebGLShadowMap falls back to PCFShadowMap
        // with a warning; PCF is soft now) — set PCF explicitly.
        if (r.shadowMap) r.shadowMap.type = THREE.PCFShadowMap;
        try { this._maxAniso = Math.min(this.game.qualityManager?.get?.()?.aniso || 8, r.capabilities.getMaxAnisotropy?.() || 8); } catch (e) { this._maxAniso = 8; } // v4.36: preset-scaled anisotropy (16x sampling on every ground texel was a lag source)
        // Context-loss recovery: without this, a GPU process restart (phone
        // driver reset, thermal kill) leaves a permanent white screen.
        try {
            const cvs = r.domElement;
            if (cvs && !this._ctxHandlerBound) {
                this._ctxHandlerBound = true;
                cvs.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this._ctxLost = true; this._ctxLostAt = performance.now(); });
                cvs.addEventListener('webglcontextrestored', () => {
                    this._ctxLost = false;
                    try {
                        if (r.shadowMap) r.shadowMap.needsUpdate = true;
                        // v4.144: no blanket material.needsUpdate traverse — three
                        // r187 initGLContext() recreates properties/attributes/
                        // textures caches on restore and recompiles lazily per
                        // draw; forcing every program at once caused a multi-
                        // second hitch exactly during thermal recovery.
                    } catch (err) { /* ignore */ }
                });
            }
        } catch (e) { /* ignore */ }
        if (r.outputColorSpace !== undefined) r.outputColorSpace = THREE.SRGBColorSpace;
        // Shadow maps re-render on demand only (sun snapped to a 4-unit grid in
        // update()) instead of every frame — big mobile GPU saving.
        if (r.shadowMap) r.shadowMap.autoUpdate = false;
        this._ensureEnvironment();
        this._applyCanvasGrade();
        // Persisted resolution scale (Graphics app) — applied every boot.
        // v4.94: route through _applyResScale (applies the 1600/1920px
        // internal-width cap + composer sync; the inline formula was uncapped).
        this._applyResScale();
    }

    // Volumetric fog pass setup — adds screen-space raymarched height fog
    // with light shafts (god rays). Enabled on High+ presets (postProcessing).
    setupVolumetricFog(enable) {
        if (this._volumetricFogEnabled === enable) return;
        this._volumetricFogEnabled = enable;

        if (!enable) {
            if (this._volumetricFogPass) {
                try {
                    this.game.realisticGraphics?.composer?.removePass(this._volumetricFogPass);
                } catch (e) { /* ignore */ }
                this._volumetricFogPass = null;
            }
            return;
        }

        try {
            const composer = this.game.realisticGraphics?.composer;
            if (!composer) return;

            this._volumetricFogPass = new ShaderPass(VolumetricFogShader);
            this._volumetricFogPass.uniforms.tDepth.value = composer.renderTarget2.depthTexture;
            this._volumetricFogPass.uniforms.cameraNear.value = this.game.camera.near;
            this._volumetricFogPass.uniforms.cameraFar.value = this.game.camera.far;
            this._volumetricFogPass.uniforms.cameraProjectionMatrix.value.copy(this.game.camera.projectionMatrix);
            this._volumetricFogPass.uniforms.cameraInverseProjectionMatrix.value.getInverse(this.game.camera.projectionMatrix);
            this._volumetricFogPass.uniforms.fogDensity.value = this.classicLighting ? 0.0065 : 0.0022;
            this._volumetricFogPass.uniforms.fogColor.value.setHex(this.classicLighting ? 0xf0b27a : 0xcfe6f2);
            this._volumetricFogPass.uniforms.fogHeightFalloff.value = 0.15;
            this._volumetricFogPass.uniforms.fogHeightOffset.value = 0.0;
            this._volumetricFogPass.uniforms.phaseG.value = 0.6;
            this._volumetricFogPass.uniforms.maxSteps.value = 16;
            this._volumetricFogPass.uniforms.stepSize.value = 4.0;
            this._volumetricFogPass.uniforms.noiseScale.value = 0.001;
            this._volumetricFogPass.uniforms.time.value = 0;

            // Insert before OutputPass (it must stay last for tonemapping).
            // v4.67: public insertPass API instead of direct passes.splice
            // with a fragile instanceof-constructor search.
            const passes = composer.passes;
            const outputPassIndex = passes.length - 1;
            if (outputPassIndex > 0) {
                composer.insertPass(this._volumetricFogPass, outputPassIndex);
            } else {
                composer.addPass(this._volumetricFogPass);
            }
        } catch (e) {
            console.warn('[GraphicsUpgrade] Volumetric fog setup failed:', e);
            this._volumetricFogEnabled = false;
        }
    }

    // Small detail meshes (HDB windows, balconies, props) cost a draw call each
    // in the shadow pass but cast invisible shadows — disable their casting.
    // v4.56: GTA SA DE mobile parity — dynamic objects (vehicles, peds) only
    // cast shadows within ~30m of player (shadow pull-in). Static buildings
    // cast shadows at full distance.
    _optimizeShadowCasters() {
        let disabled = 0;
        const box = new THREE.Box3();
        const size = new THREE.Vector3();
        const isMobile = this.game.qualityManager?.quality !== 'ultra';
        const shadowPullInDist = isMobile ? 30 : 100; // Mobile: 30m, Desktop: 100m
        this.scene.traverse((o) => {
            if (!o.isMesh || !o.castShadow || o.isInstancedMesh) return;
            try {
                o.geometry?.computeBoundingBox?.();
                if (!o.geometry?.boundingBox) return;
                box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
                box.getSize(size);
                // v4.09: trim small meshes
                if (Math.max(size.x, size.y, size.z) < 2.5 || (size.x < 0.3 && size.z < 0.3)) { o.castShadow = false; disabled++; }
                // v4.56: Shadow pull-in for dynamic objects (vehicles, peds)
                // Check if object is likely dynamic (has userData.isDynamic or is vehicle/ped)
                const isDynamic = o.userData?.isDynamic || o.userData?.isVehicle || o.userData?.isPed;
                if (isDynamic) {
                    const cam = this.game?.camera;
                    if (cam) {
                        const dist = o.position.distanceTo(cam.position);
                        if (dist > shadowPullInDist) {
                            o.castShadow = false;
                            disabled++;
                        }
                    }
                }
            } catch (e) { /* ignore */ }
        });
        if (disabled) console.log(`[GraphicsUpgrade] shadow casters trimmed: ${disabled} small/distant meshes`);
        this._shadowDisabledCount = disabled;
    }

    // S2 (GTA-fidelity plan): real HDR sky panoramas (tevy CC0) feed the
    // PMREM environment — reflections get a real sky instead of our
    // synthetic gradient dome. The shader sky still draws and tints by
    // time-of-day; the HDR env is IBL only. Ultra preset picks golden-hour.
    _pickSkyFile() {
        try {
            return this.game.qualityManager?.get()?.ssao ? 'golden-hour.jpg' : 'clear-noon.jpg';
        } catch (e) { return 'clear-noon.jpg'; }
    }

    _setupEnvironment() {
        const pmrem = new THREE.PMREMGenerator(this.game.renderer);
        // Async HIDR upgrade: procedural env applies immediately; the tevy
        // panorama replaces it when loaded (failure keeps procedural).
        try {
            const url = `${import.meta.env?.BASE_URL || './'}models/${this._pickSkyFile()}`;
            new UltraHDRLoader().loadAsync(url).then((tex) => {
                try {
                    tex.mapping = THREE.EquirectangularReflectionMapping;
                    const rt = pmrem.fromEquirectangular(tex);
                    if (rt?.texture) {
                        this.scene.environment = rt.texture;
                        tex.dispose?.();
                    }
                } catch (e) { /* keep procedural env */ }
            }).catch(() => { /* keep procedural env */ });
        } catch (e) { /* keep procedural env */ }
        // Outdoor IBL from our own sky dome + ground + sun disc (PMREM), so PBR
        // reflections match the visible sky instead of a studio room.
        let envTex = null;
        try {
            const envScene = new THREE.Scene();
            const sky = new THREE.Mesh(
                new THREE.SphereGeometry(50, 24, 14),
                new THREE.MeshBasicMaterial({ map: ProceduralTextures.sky(), side: THREE.BackSide })
            );
            envScene.add(sky);
            const ground = new THREE.Mesh(
                new THREE.CircleGeometry(48, 20),
                new THREE.MeshBasicMaterial({ color: 0x4d6d30 })
            );
            ground.rotation.x = -Math.PI / 2;
            ground.position.y = -3;
            envScene.add(ground);
            const sunBall = new THREE.Mesh(
                new THREE.SphereGeometry(3, 10, 8),
                new THREE.MeshBasicMaterial({ color: 0xfff2cc })
            );
            sunBall.position.set(22, 32, 12);
            envScene.add(sunBall);
            envTex = pmrem.fromScene(envScene, 0.04).texture;
        } catch (e) {
            envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        }
        this.scene.environment = envTex;
        this.scene.environmentIntensity = 0.35;
        pmrem.dispose();
        this._envDone = true; // skip the second PMREM in _polishRenderer
    }

    // Physical-gradient sky: zenith/horizon mix by sun elevation, sunset
    // warmth around the sun azimuth, sun disc + halo, moonlit night.
    // v4.58: Enhanced GTA SA DE classic lighting — sepia haze, orange sunset
    // band, smog gradient near horizon, moon glow.
    _buildSkyMaterial() {
        return new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            fog: false,
            toneMapped: false,
            uniforms: {
                uSunDir: { value: new THREE.Vector3(0, 1, 0) },
                uDayF: { value: 1 },
                uNightF: { value: 0 },
                uRain: { value: 0 },
            },
            vertexShader: `
                varying vec3 vDir;
                void main() {
                    vDir = position;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }`,
            fragmentShader: `
                varying vec3 vDir;
                uniform vec3 uSunDir;
                uniform float uDayF;
                uniform float uNightF;
                uniform float uRain;
                void main() {
                    vec3 d = normalize(vDir);
                    float h = pow(clamp(d.y, 0.0, 1.0), 0.55);
                    // v4.58: warmer zenith/horizon for classic GTA SA DE look
                    vec3 zen = mix(vec3(0.015, 0.025, 0.060), vec3(0.180, 0.380, 0.720), uDayF);
                    vec3 hor = mix(vec3(0.045, 0.065, 0.120), vec3(0.780, 0.860, 0.920), uDayF);
                    // Sepia haze at dusk (GTA SA DE classic lighting)
                    vec3 haze = mix(hor, vec3(0.850, 0.650, 0.450), uDayF * 0.35);
                    vec3 col = mix(haze, zen, h);
                    float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
                    // Stronger orange sunset band for classic look
                    float sunsetBand = pow(sunAmt, 2.5) * (1.0 - abs(d.y));
                    col += vec3(1.0, 0.45, 0.18) * sunsetBand * (1.0 - uDayF * 0.45) * step(-0.08, uSunDir.y);
                    // Night: deep blue-purple with moon glow
                    col += vec3(0.08, 0.10, 0.18) * uNightF * 0.6;
                    float disc = smoothstep(0.99930, 0.99965, sunAmt);
                    float halo = pow(sunAmt, 20.0) * 0.35 + pow(sunAmt, 400.0) * 0.60;
                    float sunVis = uDayF * (1.0 - uRain * 0.85);
                    col += (vec3(1.0, 0.96, 0.88) * disc * 3.5 + vec3(1.0, 0.82, 0.55) * halo) * sunVis;
                    col += vec3(0.30, 0.40, 0.65) * pow(sunAmt, 48.0) * uNightF * 0.25;
                    col = mix(col, col * vec3(0.75, 0.82, 0.88), uRain * 0.5);
                    gl_FragColor = vec4(col, 1.0);
                }`,
        });
    }

    // --- Hyper-real surface pass -------------------------------------------
    // Rolling discovery (scene is built incrementally): every ~300ms process
    // a small batch — attach Sobel normal maps to textured standard
    // materials, max anisotropy on diffuse maps, env boost for paint/glass,
    // and cache dry roughness for the rain-wet toggle.
    _discoverHyperMaterials() {
        const found = [];
        try {
            this.scene.traverse((o) => {
                const m = o.material;
                if (!m) return;
                const mats = Array.isArray(m) ? m : [m];
                for (const mat of mats) {
                    if (mat?.isMeshStandardMaterial && !this._hyperSeen.has(mat.uuid)) found.push(mat);
                }
            });
        } catch (e) { /* ignore */ }
        this._lastDiscoverAt = performance.now();
        return found;
    }

    _processHyperBatch(queue, budget = 8) {
        let n = 0;
        const rest = [];
        for (const mat of queue) {
            if (n >= budget) { rest.push(mat); continue; }
            n++;
            this._hyperSeen.add(mat.uuid);
            try {
                if (mat.map) mat.map.anisotropy = this._maxAniso || 16;
                if (mat.emissiveMap) mat.emissiveMap.anisotropy = this._maxAniso || 16;
                const isWater = mat.map && this.waterTextures.some((t) => t === mat.map);
                if (!isWater && mat.map && !mat.normalMap) {
                    const nt = ProceduralTextures.normalFromTexture(mat.map, 1.0);
                    if (nt) {
                        mat.normalMap = nt;
                        const s = mat.metalness >= 0.6 ? 0.30 : 0.50;
                        mat.normalScale.set(s, s);
                        mat.needsUpdate = true;
                    }
                }
                if (mat.metalness >= 0.6 && mat.roughness <= 0.5) mat.envMapIntensity = 1.4;
                if (mat.userData.nightGlow) this._nightGlowMats.add(mat);
                if (mat.userData._dryRough === undefined) mat.userData._dryRough = mat.roughness;
                this._wetMats.add(mat);
            } catch (e) { /* ignore */ }
        }
        return rest;
    }

    _setWet(on) {
        try {
            for (const mat of this._wetMats) {
                const dry = mat.userData._dryRough;
                if (dry === undefined || !mat.map || mat.metalness >= 0.4) continue;
                // v4.58: wet surfaces reflect neon — lower roughness + slight
                // emissive boost for ground/street materials at night
                mat.roughness = on ? Math.max(0.06, dry * 0.30) : dry;
                if (on && mat.userData.nightGlow) {
                    mat.emissiveIntensity = Math.min(2.0, (mat.emissiveIntensity || 0) * 1.3);
                }
            }
        } catch (e) { /* ignore */ }
    }

    _setupSkyAndClouds() {
        const skyMat = this._buildSkyMaterial();
        this.sky = new THREE.Mesh(new THREE.SphereGeometry(850, 32, 16), skyMat);
        this.sky.renderOrder = -10;
        this.sky.frustumCulled = false;
        this.scene.add(this.sky);

        // Instanced clouds: flattened puffs in clusters
        const count = 130;
        const geo = new THREE.SphereGeometry(1, 10, 8);
        const mat = new THREE.MeshStandardMaterial({
            color: 0xffffff, roughness: 1, metalness: 0,
            transparent: true, opacity: 0.88, fog: false,
            emissive: 0xffffff, emissiveIntensity: 0.32,
        });
        const clouds = new THREE.InstancedMesh(geo, mat, count);
        clouds.instanceMatrix.setUsage(THREE.StaticDrawUsage);
        const dummy = new THREE.Object3D();
        let seed = 1234;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        let idx = 0;
        for (let cluster = 0; cluster < 18 && idx < count; cluster++) {
            const cx = (rnd() - 0.5) * 800, cz = (rnd() - 0.5) * 800, cy = 130 + rnd() * 45;
            const puffs = 5 + Math.floor(rnd() * 4);
            for (let p = 0; p < puffs && idx < count; p++, idx++) {
                dummy.position.set(
                    cx + (rnd() - 0.5) * 46,
                    cy + (rnd() - 0.5) * 5,
                    cz + (rnd() - 0.5) * 24
                );
                dummy.scale.set(11 + rnd() * 20, 2 + rnd() * 2.4, 6 + rnd() * 9);
                dummy.rotation.set(0, rnd() * Math.PI, 0);
                dummy.updateMatrix();
                clouds.setMatrixAt(idx, dummy.matrix);
            }
        }
        clouds.count = idx;
        clouds.instanceMatrix.needsUpdate = true;
        clouds.frustumCulled = false;
        this.clouds = clouds;
        this.scene.add(clouds);
    }

    // v4.79: re-read preset anisotropy cap on preset switches (was
    // construction-time only). Applies to textures discovered later by
    // the hyper-material batch; already-created textures keep theirs.
    refreshAnisotropyCap() {
        try { this._maxAniso = Math.min(this.game.qualityManager?.get?.()?.aniso || 8, this.game.renderer?.capabilities.getMaxAnisotropy?.() || 8); } catch (e) { this._maxAniso = 8; }
    }

    _normalizeLights() {
        const lights = [];
        this.scene.traverse((o) => { if (o.isLight) lights.push(o); });
        let sun = null, hemiSeen = 0, ambientSeen = 0;
        const toRemove = [];
        // v4.31: single-sun lighting. Two-pass: pick the shadow-casting
        // directional (else the first directional) as THE sun, remove
        // every other DirectionalLight. Extra directionals cost light
        // uniforms in every material program and caused silent
        // VALIDATE_STATUS shader failures under SwiftShader/ANGLE
        // (CDP probe: hiding the 2 extras took shader errors 23 -> 0).
        // Fill now comes from hemisphere + ambient + PMREM environment.
        const dirs = lights.filter(l => l.type === 'DirectionalLight');
        sun = dirs.find(l => l.castShadow) || dirs[0] || null;
        for (const l of dirs) {
            if (l === sun) continue;
            l.castShadow = false;
            toRemove.push(l);
        }
        for (const l of lights) {
            const type = l.type;
            if (type === 'HemisphereLight') {
                hemiSeen++;
                if (hemiSeen === 1) this.hemi = l; else toRemove.push(l);
            }
            if (type === 'AmbientLight') {
                ambientSeen++;
                if (ambientSeen > 1) toRemove.push(l);
            }
        }
        for (const l of toRemove) this.scene.remove(l);
        if (!sun) return;
        this.sun = sun;
        const size = this.game.qualityManager?.get()?.shadowMapSize || 2048;
        const capped = Math.min(Math.max(size, 1024), 4096); // 8192 was a mobile GPU killer; Ultra preset opts into 4096
        if (sun.shadow.mapSize.x !== capped) {
            sun.shadow.mapSize.set(capped, capped);
            if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
        }
        // Tighter 90m span (was 190m -> 150m -> 120m): sharper texels +
        // fewer casters in the shadow frustum (DE-mobile pulls shadow
        // draw in hard — DF measured dynamic casters only metres from
        // the player; coral-cruise ships 22-34m extents). 90m span is
        // our SA-mobile equivalent; near/far fitted below (v4.157).
        sun.shadow.camera.left = -45;
        sun.shadow.camera.right = 45;
        sun.shadow.camera.top = 45;
        sun.shadow.camera.bottom = -45;
        // v4.157: sun sits 220 units from the snapped centre, so casters in
        // the ±45 box live ~156-340+ units from the light. far=260 clipped
        // corner/tall casters (light leaks); near=20 wasted depth range.
        sun.shadow.camera.near = 50;
        sun.shadow.camera.far = 400;
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.bias = -0.0004;
        sun.shadow.normalBias = 0.03;
        sun.intensity = 2.6;
        if (sun.target && !sun.target.parent) this.scene.add(sun.target);
        if (this.hemi) this.hemi.intensity = 0.55;
        this._maybeSetupCSM();
    }

    // Experimental cascaded shadow maps via the official three.js CSM addon,
    // behind ?csm=1 / sg-csm=1. Flagged because it patches every material and
    // replaces the single 90m shadow box with 3 cascades out to maxFar.
    _maybeSetupCSM(on = null) {
        if (on === null) {
            try {
                on = new URLSearchParams(location.search).get('csm') === '1' || localStorage.getItem('sg-csm') === '1';
            } catch (e) { on = false; }
        }
        if (!on || !this.sun) return;
        try {
            const dir = new THREE.Vector3().subVectors(
                this.sun.target?.position || new THREE.Vector3(), this.sun.position).normalize();
            this.csm = new CSM({
                maxFar: 200,
                cascades: 3,
                mode: 'practical',
                parent: this.game.scene,
                shadowMapSize: Math.min(this.game.qualityManager?.preset?.shadowMapSize || 1024, 2048),
                camera: this.game.camera,
                lightDirection: dir,
                lightIntensity: this.sun.intensity
            });
            this.csm.fade = true;
            this.sun.castShadow = false; // the CSM cascade lights own the shadow maps now
            this._csmPatched = false;
            console.log('[GraphicsUpgrade] CSM enabled:', this.csm.lights.length, 'cascades');
        } catch (e) {
            console.warn('[GraphicsUpgrade] CSM failed:', e);
            this.csm = null;
        }
    }

    _patchCSMMaterials() {
        const seen = new Set();
        this.game?.scene?.traverse?.((obj) => {
            if (!obj.isMesh || !obj.material) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
                if (!m || seen.has(m.uuid)) continue;
                seen.add(m.uuid);
                try { this.csm.setupMaterial(m); } catch (e) { /* ignore */ }
            }
        });
    }

    _syncCSM(dirX, dirY, dirZ) {
        this.csm.lightDirection.set(-dirX, -dirY, -dirZ);
        for (const light of this.csm.lights) {
            if (this.sun) {
                light.color.copy(this.sun.color);
                light.intensity = this.sun.intensity;
            }
        }
        this.csm.update();
        // Shadow maps re-render on the same 10Hz cadence as the legacy path.
        const nowMs = performance.now();
        if (nowMs - (this._lastCsmAt || 0) >= 100) {
            this._lastCsmAt = nowMs;
            const r = this.game.renderer;
            if (r?.shadowMap) r.shadowMap.needsUpdate = true;
        }
    }

    // v4.17: dynamic-res governor step, target-relative. GTA SA Definitive
    // mobile locks 30 FPS (the fpsCap SG now follows on mobile presets);
    // thresholds scale with the cap so a 30-locked game is not asked for
    // 50+ FPS it can never reach. At target=60 this reproduces the v4.04
    // tuning exactly (30 / 49.8 / 57).
    _resGovernorStep(fps, target = 60) {
        const t = target || 60;
        // v4.335 perf: shed earlier (below 95% of target) so the governor
        // reacts before the 25fps jank zone on a 30fps-locked mobile cap.
        if (fps < t * 0.6) return -0.2;
        if (fps < t * 0.95) return -0.1;
        if (fps > t * 0.98) return 0.05;
        return 0;
    }

    _applyResScale() {
        try {
            const user = parseFloat(localStorage.getItem('sg-res-scale') || '1');
            const base = Math.min(window.devicePixelRatio || 1, this.game.qualityManager?.get()?.dpr || 2);
            // v4.00: mobile render budget — cap internal width (mobile-class
            // fill rate). v4.18 briefly followed SA DE mobile's ~600p load
            // budget (1024 cap); v4.20 user directive "no pixel or Roblox
            // look" restores full fidelity: 1600px on mobile presets,
            // 1920px on the desktop-class ultra preset (ssao). Beats the
            // high-preset DPR raise to 3.25 on 520dpi screens.
            const cssW = window.innerWidth || 1280;
            // v4.344: tiered caps (see QualityManager.applyPreset) - a flat
            // 1600px cap made high render identically to mid on phones.
            const _qm = this.game.qualityManager;
            const _tier = _qm?.quality || ((_qm?.get?.()?.dpr || 1) >= 2 ? 'high' : (_qm?.get?.()?.dpr || 1) >= 1.25 ? 'mid' : 'low');
            const capPx = (_tier === 'high' || _tier === 'ultra') ? 2560 : _tier === 'mid' ? 1600 : 1024;
            const cap = capPx / cssW;
            const pr = Math.min(base * (isNaN(user) ? 1 : user) * (this._autoResScale || 1), cap);
            this.game.renderer?.setPixelRatio(Math.max(pr, 0.5));
            // Keep composer buffers matched or the hyper-real chain blurs/stretches.
            try { this.game.realisticGraphics?.syncComposer?.(); } catch (e) { /* ignore */ }
        } catch (e) { /* ignore */ }
    }

    _ensureHeadlights(vehicle) {
        if (this._hlVehicle === vehicle && (vehicle === null || this._hlLights.length)) return;
        for (const l of this._hlLights) {
            try { l.parent?.remove(l); l.target?.parent?.remove(l.target); } catch (e) { /* ignore */ }
        }
        for (const cone of this._hlCones || []) {
            try { cone.parent?.remove(cone); cone.geometry?.dispose(); cone.material?.dispose(); } catch (e) { /* ignore */ }
        }
        this._hlLights = [];
        this._hlCones = [];
        this._hlVehicle = vehicle;
        if (!vehicle) return;
        for (const dz of [-0.55, 0.55]) {
            const spot = new THREE.SpotLight(0xfff2cc, 0, 48, 0.55, 0.5, 1.2);
            spot.position.set(2.4, 0.95, dz);
            const tgt = new THREE.Object3D();
            tgt.position.set(15, 0.1, dz * 2.2);
            vehicle.add(tgt);
            spot.target = tgt;
            vehicle.add(spot);
            this._hlLights.push(spot);
            // Volumetric-feel beam cone (additive, apex at the lamp)
            const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7, 9, 18, 1, true),
                new THREE.MeshBasicMaterial({ color: 0xfff2cc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
            cone.rotation.z = Math.PI / 2; // apex toward -X (lamp), base forward +X
            cone.position.set(2.4 + 4.5, 0.95, dz);
            cone.renderOrder = 5;
            vehicle.add(cone);
            this._hlCones.push(cone);
        }
    }

    // v4.190: pooled streetlight PointLights (gta7 lighting-budget pattern):
    // a fixed pool of 6 shadowless lights hops to the nearest lamp heads;
    // never one light per streetlight. High/Ultra presets only.
    _updateStreetlightPool(pp, nightF) {
        const q = this.game.qualityManager?.quality;
        const enabled = q !== 'low'; // v4.233 GTA7 budget applies at all tiers (off only on Low)
        if (!this._lampPool) {
            if (!enabled) return;
            this._lampPool = [];
            for (let i = 0; i < 6; i++) {
                const l = new THREE.PointLight(0xffc978, 0, 22, 1.8);
                this.scene.add(l);
                this._lampPool.push(l);
            }
            this._lampPoolAt = null;
        }
        const intensity = enabled ? nightF * 26 : 0;
        const positions = this.game.world?.streetlightPositions;
        const moved = !this._lampPoolAt || Math.hypot(pp.x - this._lampPoolAt.x, pp.z - this._lampPoolAt.z) > 6;
        if (moved && positions?.length) {
            this._lampPoolAt = { x: pp.x, z: pp.z };
            const idx = nearestStreetlightIndices(positions, pp.x, pp.z, this._lampPool.length);
            this._lampPool.forEach((l, i) => {
                const p = positions[idx[i]];
                if (p) l.position.set(p.x, p.y, p.z);
            });
        }
        for (const l of this._lampPool) {
            l.visible = enabled;
            l.intensity = intensity;
        }
    }

    // v4.193: SA-style blob shadows (2dFX per-model Shadow flag, RE'd from
    // SA Mobile): one InstancedMesh of soft dark ellipses grounds the
    // player, their vehicle and AI traffic — crucial on Low where the
    // shadow map is off and vehicles/peds visually float.
    _updateBlobShadows(pp, dayF) {
        if (!this._blobShadows) {
            if (typeof document === 'undefined') return;
            const cv = document.createElement('canvas');
            cv.width = cv.height = 128;
            const c2d = cv.getContext('2d');
            const grd = c2d.createRadialGradient(64, 64, 4, 64, 64, 62);
            grd.addColorStop(0, 'rgba(0,0,0,0.85)');
            grd.addColorStop(0.6, 'rgba(0,0,0,0.45)');
            grd.addColorStop(1, 'rgba(0,0,0,0)');
            c2d.fillStyle = grd;
            c2d.fillRect(0, 0, 128, 128);
            const tex = new THREE.CanvasTexture(cv);
            const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.4 });
            this._blobShadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, 80);
            this._blobShadows.name = 'BlobShadows';
            this._blobShadows.frustumCulled = false;
            this._blobShadows.renderOrder = 2;
            this.scene.add(this._blobShadows);
            this._blobDummy = new THREE.Object3D();
            this._blobQY = new THREE.Quaternion();
            this._blobQX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
            this._blobY = new THREE.Vector3(0, 1, 0);
        }
        const shadowsEnabled = !!this.game.renderer?.shadowMap?.enabled;
        this._blobShadows.material.opacity = blobShadowState(0, shadowsEnabled, dayF).opacity;
        const dummy = this._blobDummy, qY = this._blobQY, Y = this._blobY;
        let n = 0;
        const place = (obj, width, len, groundLift = 0) => {
            if (!obj?.position || n >= 80) return;
            const dx = obj.position.x - pp.x, dz = obj.position.z - pp.z;
            if (dx * dx + dz * dz > 14400) return; // 120m cull
            const h = Math.max(0, (obj.position.y || 0) - groundLift);
            const { scaleMul } = blobShadowState(h, shadowsEnabled, dayF);
            qY.setFromAxisAngle(Y, obj.rotation?.y || 0);
            dummy.quaternion.multiplyQuaternions(qY, this._blobQX);
            dummy.position.set(obj.position.x, 0.04, obj.position.z);
            dummy.scale.set(width * scaleMul, len * scaleMul, 1);
            dummy.updateMatrix();
            this._blobShadows.setMatrixAt(n++, dummy.matrix);
        };
        const player = this.game.player;
        const veh = player?.isInVehicle ? player.currentVehicle : null;
        if (veh) place(veh, 2.3, 4.7, 0.5);
        else if (player) place(player.mesh || player, 0.95, 0.95, 0);
        for (const v of this.game.aiTrafficSystem?.vehicles || []) {
            if (v?.mesh && v.mesh !== veh) place(v.mesh, 2.3, 4.7, 0.5);
        }
        this._blobShadows.count = n;
        this._blobShadows.instanceMatrix.needsUpdate = true;
    }

    _tagWaterTextures() {
        const seen = new Set();
        this.scene.traverse((o) => {
            if (o.name === 'ExpansionWater' && o.material?.map && !seen.has(o.material.map.uuid)) {
                seen.add(o.material.map.uuid);
                this.waterTextures.push(o.material.map);
            }
        });
    }

    _playerPos(out) {
        const p = this.game.player;
        const src = (p?.isInVehicle && p.currentVehicle) ? p.currentVehicle.position : p?.position;
        if (src) out.copy(src); else out.set(0, 0, 0);
        return out;
    }

    _tmp = new THREE.Vector3();
    _warm = new THREE.Color(1, 0.86, 0.66);
    _noon = new THREE.Color(1, 1, 1);
    _fogWarm = new THREE.Color(0xf2ddba);
    _fogNoon = new THREE.Color(0xcfe6f2);
    _nightSky = new THREE.Color(0.22, 0.3, 0.52);
    _fogNight = new THREE.Color(0x2a3550);
    _moonCol = new THREE.Color(0x9db8e8);
    _col = new THREE.Color();

    // Night stars: upper-hemisphere point dome that follows the camera and
    // fades in with the night factor (created lazily, shared forever).
    _ensureStars() {
        if (this.stars) return this.stars;
        try {
            const N = 420;
            const pos = new Float32Array(N * 3);
            let seed = 1234567;
            const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
            for (let i = 0; i < N; i++) {
                const th = rnd() * Math.PI * 2;
                const y = 0.08 + rnd() * 0.92;
                const r = Math.sqrt(Math.max(0, 1 - y * y)) * 800;
                pos[i * 3] = Math.cos(th) * r;
                pos[i * 3 + 1] = y * 800;
                pos[i * 3 + 2] = Math.sin(th) * r;
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false });
            this.stars = new THREE.Points(geo, mat);
            this.stars.frustumCulled = false;
            this.scene.add(this.stars);
        } catch (e) { return null; }
        return this.stars;
    }

    _buildBirds() {
        const nose = [0, 0, 0.7], tail = [0, 0.06, -0.55];
        const lw = [-1.15, 0, -0.05], rw = [1.15, 0, -0.05], belly = [0, -0.14, 0.05];
        const tris = [nose, lw, belly, nose, belly, rw, nose, tail, lw, nose, rw, tail];
        const pos = new Float32Array(tris.flat());
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.MeshBasicMaterial({ color: 0x223044, side: THREE.DoubleSide });
        const mesh = new THREE.InstancedMesh(geo, mat, BIRD_COUNT);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // v4.137: poses rewritten per step
        mesh.name = 'BirdFlock';
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        this._birds = mesh;
        return mesh;
    }

    _updateBirds(dayF) {
        if (!this._birds) this._buildBirds();
        const vis = birdsVisibleFor(dayF, this._isRaining);
        this._birds.visible = vis;
        if (!vis) return 0;
        if (!this._birdM) {
            this._birdM = new THREE.Matrix4();
            this._birdQ = new THREE.Quaternion();
            this._birdE = new THREE.Euler(0, 0, 0, 'YXZ');
            this._birdV = new THREE.Vector3();
            this._birdS = new THREE.Vector3(1.6, 1.6, 1.6);
        }
        for (let i = 0; i < BIRD_COUNT; i++) {
            const p = birdPose(this._time, i);
            this._birdE.set(0, birdHeading(this._time, i), p.flap);
            this._birdQ.setFromEuler(this._birdE);
            this._birdV.set(p.x, p.y, p.z);
            this._birdM.compose(this._birdV, this._birdQ, this._birdS);
            this._birds.setMatrixAt(i, this._birdM);
        }
        this._birds.instanceMatrix.needsUpdate = true;
        return BIRD_COUNT;
    }

    // v4.95: dynamic resolution governor on REAL frame dt (extracted from
    // update(); 1s windows, 1.5s cooldown, proportional steps, floor 0.55).
    updateGovernor(realDt) {
        if (!realDt || realDt <= 0) return;
        this._fpsFrames++;
        this._fpsTime += realDt;
        if (this._fpsTime >= 1) {
            const fps = this._fpsFrames / this._fpsTime;
            this._fpsFrames = 0;
            this._fpsTime = 0;
            const nowMs = performance.now();
            if (nowMs - this._lastResChangeAt > 1500) {
                // Thresholds follow the preset FPS cap (30-locked on mobile
                // presets, GTA SA DE mobile parity; 60 on ultra).
                const targetFps = this.game.qualityManager?.get?.()?.fpsCap || 60;
                const step = this._resGovernorStep(fps, targetFps);
                if (step < 0 && this._autoResScale > AUTO_RES_FLOOR) {
                    this._autoResScale = Math.max(AUTO_RES_FLOOR, this._autoResScale + step);
                    this._lastResChangeAt = nowMs;
                    this._applyResScale();
                } else if (step > 0 && this._autoResScale < 1) {
                    this._autoResScale = Math.min(1, this._autoResScale + step);
                    this._lastResChangeAt = nowMs;
                    this._applyResScale();
                }
                // v4.353 ENG#5: pinned at the res floor with fps still below
                // target -> shed shadows (halve map, then off) before the
                // QM tier-drop threshold; restore once scale recovers.
                try {
                    if (step < 0 && this._autoResScale <= AUTO_RES_FLOOR + 1e-6) {
                        this._govFloorStreak = (this._govFloorStreak || 0) + 1;
                        if (this._govFloorStreak >= 3 && (this._govShadowLevel || 0) < 2) {
                            this._govShadowLevel = (this._govShadowLevel || 0) + 1;
                            this._govFloorStreak = 0;
                            this._lastResChangeAt = nowMs;
                            this._applyGovernorShadowShed(this._govShadowLevel);
                        }
                    } else if (step > 0) {
                        this._govFloorStreak = 0;
                        if ((this._govShadowLevel || 0) > 0 && this._autoResScale >= 0.95) {
                            this._applyGovernorShadowShed(0);
                            this._govShadowLevel = 0;
                        }
                    }
                } catch (e) { /* ignore */ }
            }
        }
    }

    // v4.353 ENG#5: level 0 = restored, 1 = shadow map halved, 2 = sun.castShadow off.
    // Uses castShadow (not shadowMap.enabled) for level 2: toggling the
    // light's castShadow needs no per-material needsUpdate traverse
    // (v4.144 invariant) - three recomputes lights state itself.
    _applyGovernorShadowShed(level) {
        if (this.csm) return; // CSM cascade lights own the shadow maps
        const renderer = this.game?.renderer;
        const sun = this.sun;
        if (!renderer) return;
        const presetSize = this.game?.qualityManager?.preset?.shadowMapSize || 1024;
        try {
            if (level <= 0) {
                if (sun) sun.castShadow = true;
                if (sun?.shadow) { sun.shadow.mapSize.set(presetSize, presetSize); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
            } else if (level === 1) {
                if (sun?.shadow) { const s = Math.max(256, Math.floor(presetSize / 2)); sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
            } else {
                if (sun) sun.castShadow = false;
            }
        } catch (e) { /* ignore */ }
    }

    update(dt = 1 / 60) {
        if (this._pendingHour !== undefined) { try { this.setTimeOfDay(this._pendingHour); } catch (e) { /* ignore */ } this._pendingHour = undefined; } // v4.232 ?t= override
        this._time += dt;
        const now = performance.now();
        // Retry context restore every ~3s while lost (driver resets recover).
        if (this._ctxLost && now - (this._ctxLostAt || 0) > 3000) {
            this._ctxLostAt = now;
            try { this.game.renderer?.forceContextRestore?.(); } catch (e) { /* ignore */ }
        }

        // Full day cycle (default 12 minutes, configurable 60-1800s v4.27):
        // sunrise -> noon -> sunset -> night -> sunrise.
        // GTA-style: sun dips below horizon, moonlight/lamps/headlights take over.
        const phase = ((now + (this._timeOffset || 0)) / (this._dayLengthMs || 720000)) % 1;
        const az = phase * Math.PI * 2;
        const elevSin = Math.sin(az - Math.PI / 2);
        const elev = 0.12 + elevSin * 0.75;                                // -0.63..0.87 rad
        const dayF = Math.max(0, Math.min(1, elevSin * 1.6));              // 0 at/below horizon
        const nightF = Math.max(0, Math.min(1, -elevSin * 2));             // 1 deep night
        this._lastNightF = nightF; // v4.373: read by burglary (night-only entry)
        const dirX = Math.cos(az) * Math.cos(elev);
        const dirZ = Math.sin(az) * Math.cos(elev);
        const dirY = Math.sin(elev);

        const pp = this._playerPos(this._tmp);
        if (this.sun) {
            // Snap the shadow frustum centre to whole shadow-map texels: keeps
            // the texel phase consistent between renders (reduces swimming).
            // The re-render rate is unchanged - the 100ms floor below dominates.
            const shadowMapSize = this.sun.shadow?.mapSize?.x || 1024;
            const shadowCam = this.sun.shadow?.camera;
            const span = shadowCam ? shadowCam.right - shadowCam.left : 90;
            const snapX = snapToShadowTexel(pp.x, shadowMapSize, span);
            const snapZ = snapToShadowTexel(pp.z, shadowMapSize, span);
            const azBucket = Math.round(az * 20);
            const snapKey = `${snapX},${snapZ},${azBucket}`;
            this.sun.position.set(snapX + dirX * 220, pp.y + dirY * 220, snapZ + dirZ * 220);
            if (this.sun.target) {
                this.sun.target.position.set(snapX, pp.y, snapZ);
                this.sun.target.updateMatrixWorld();
            }
            // v4.156: snap triggers alone left moving casters' shadows frozen
            // while the player stands still (azimuth bucket spans ~36s of the
            // day cycle; AI traffic keeps moving). 100ms floor keeps shadows
            // tracking at 1/3 the cost of per-frame shadow renders.
            const nowMs = performance.now();
            if (snapKey !== this._lastSnapKey || nowMs - (this._lastShadowAt || 0) >= 100) {
                this._lastSnapKey = snapKey;
                this._lastShadowAt = nowMs;
                const r = this.game.renderer;
                if (r?.shadowMap) r.shadowMap.needsUpdate = true;
            }
            this.sun.intensity = elev > 0.02 ? 2.6 + dayF * 0.6 : 0.35;
            this.sun.color.setHex(0xfff5e6).lerp(this._warm, (1 - dayF) * 0.6);
            if (nightF > 0) this.sun.color.lerp(this._moonCol, Math.min(1, nightF * 1.4));
        }
        if (this.hemi) this.hemi.intensity = (0.3 + dayF * 0.5) * (this.classicLighting ? 0.75 : 1);
        if (this.csm) {
            if (!this._csmPatched) {
                this._csmPatched = true;
                this._patchCSMMaterials();
            }
            this._syncCSM(dirX, dirY, dirZ);
        }
        try {
            if (this.scene.environmentIntensity !== undefined) this.scene.environmentIntensity = this._envIntensityFor(dayF, this._isRaining);
        } catch (e) { /* ignore */ }

        // Volumetric fog pass uniform updates
        if (this._volumetricFogPass && this._volumetricFogEnabled) {
            try {
                const u = this._volumetricFogPass.uniforms;
                const cam = this.game.camera;
                u.time.value = this._time;
                u.cameraPosition.value.copy(cam.position);
                u.cameraProjectionMatrix.value.copy(cam.projectionMatrix);
                u.cameraInverseProjectionMatrix.value.getInverse(cam.projectionMatrix);
                u.cameraNear.value = cam.near;
                u.cameraFar.value = cam.far;

                if (this.sun) {
                    const lightDir = (this._lightDir ||= new THREE.Vector3()) // v4.134 scratch (was alloc/step)
                        .subVectors(this.sun.target?.position || (this._zeroVec ||= new THREE.Vector3()), this.sun.position)
                        .normalize();
                    u.lightDirection.value.copy(lightDir);
                    u.lightColor.value.copy(this.sun.color);
                    u.lightIntensity.value = this.sun.intensity;
                    u.sunIntensity.value = Math.max(0, elevSin) * this.sun.intensity;
                }

                // Fog density follows classic lighting setting and weather
                // v4.58: GTA SA DE classic lighting parity — dense orange/sepia
                // haze at dusk, smog layer near ground, thicker fog overall.
                const baseDensity = this.classicLighting ? 0.0065 : 0.0022;
                const weatherMult = this._isRaining ? 2.0 : 1;
                const qualityMult = fogDensityFactorFor(this.game.qualityManager?.quality);
                u.fogDensity.value = baseDensity * weatherMult * qualityMult;

                // Fog color by time of day — v4.58: enhanced GTA SA DE palette
                if (this.classicLighting) {
                    this._fogClassicNoon = this._fogClassicNoon || new THREE.Color(0xa8c8e0);
                    this._fogClassicWarm = this._fogClassicWarm || new THREE.Color(0xe6a56e);
                    this._fogClassicDusk = this._fogClassicDusk || new THREE.Color(0xd48c4a);
                    this._fogClassicNight = this._fogClassicNight || new THREE.Color(0x1e2a3a);
                    // Noon→dusk→night progression with warm sepia haze
                    const duskFactor = dayF < 0.5 ? dayF * 2 : 1;
                    const fogDayCol = this._col.lerpColors(this._fogClassicWarm, this._fogClassicNoon, dayF);
                    const fogDuskCol = this._col.lerpColors(this._fogClassicDusk, this._fogClassicNight, dayF < 0.5 ? 0 : (dayF - 0.5) * 2);
                    const fogCol = dayF > 0.5 ? this._col.lerpColors(fogDayCol, fogDuskCol, (dayF - 0.5) * 2) : fogDayCol;
                    u.fogColor.value.copy(fogCol);
                    // v4.58: smog/haze layer near ground — denser fog at low altitudes
                    if (this._volumetricFogPass && this._volumetricFogEnabled) {
                        u.fogHeightFalloff.value = this.classicLighting ? 0.08 : 0.15;
                        u.fogHeightOffset.value = this.classicLighting ? -2.0 : 0.0;
                    }
                } else {
                    this._fogWarm = this._fogWarm || new THREE.Color(0xefb95a);
                    this._fogNoon = this._fogNoon || new THREE.Color(0xa8c8e0);
                    u.fogColor.value.copy(this._col.lerpColors(this._fogWarm, this._fogNoon, dayF));
                }
                if (nightF > 0) {
                    const fogNight = this.classicLighting ? 0x1e2a3a : 0x2a3550;
                    this._fogNight = this._fogNight || new THREE.Color(fogNight);
                    u.fogColor.value.lerp(this._fogNight, Math.min(1, nightF * 1.3));
                }

                // Height fog parameters
                u.fogHeightFalloff.value = 0.15;
                u.fogHeightOffset.value = 0.0;
            } catch (e) { /* ignore */ }
        }

        // v4.95: dynamic-res governor moved to updateGovernor(realDt) below,
        // called once per rendered frame with REAL frame dt. In here it
        // measured fixed sim dt (1/30) — pinned at ~30fps by construction.

        // Dusk vehicle headlights (attach to whatever vehicle the player is in)
        try {
            const veh = this.game.player?.isInVehicle ? this.game.player.currentVehicle : null;
            this._ensureHeadlights(veh || null);
            const dusk = Math.max(0, (0.55 - dayF)) / 0.55;
            for (const l of this._hlLights) l.intensity = dusk * 140;
            for (const cone of this._hlCones || []) cone.material.opacity = dusk * 0.16 * (this._isRaining ? 1.6 : 1);
        } catch (e) { /* ignore */ }

        if (this.sky) {
            const cam = this.game.camera;
            if (cam) this.sky.position.copy(cam.position);
            const u = this.sky.material.uniforms;
            if (u) {
                u.uSunDir.value.set(dirX, dirY, dirZ);
                u.uDayF.value = dayF;
                u.uNightF.value = nightF;
                u.uRain.value = this._isRaining ? 1 : 0;
            }
            if (cam) {
                const stars = this._ensureStars();
                if (stars) {
                    stars.position.copy(cam.position);
                    stars.material.opacity = nightF * 0.9;
                }
                const sunSpr = this._ensureSunSprite();
                if (sunSpr) {
                    sunSpr.position.set(cam.position.x + dirX * 780, cam.position.y + dirY * 780, cam.position.z + dirZ * 780);
                    sunSpr.material.opacity = Math.max(0, elevSin) * (this._isRaining ? 0.25 : 0.95);
                }
            }
        }
        if (this.clouds) {
            const drift = cloudDriftOffset(now);
            this.clouds.position.set(drift + pp.x * 0, 0, pp.z * 0);
            // keep clouds centred roughly on the playfield while drifting in +x
            this.clouds.position.z = 0;
            try {
                this.clouds.material.opacity = 0.45 + dayF * 0.4 * (this._isRaining ? 1.15 : 1);
                this.clouds.material.emissiveIntensity = 0.04 + dayF * 0.28;
            } catch (e) { /* ignore */ }
        }
        // v4.58: Smog layer follows camera, brightens at dusk/night
        if (this.smogLayer && this.smogLayer.position) {
            try {
                const cam = this.game.camera;
                if (cam) this.smogLayer.position.set(cam.position.x, 0.5, cam.position.z);
                // Smog visible at dusk/night, fades in day
                const smogOpacity = this.classicLighting ? Math.max(0, (1 - dayF) * 0.35) : 0;
                this.smogLayer.material.opacity = smogOpacity;
            } catch (e) { /* ignore */ }
        }
        // Night windows: emissive facades fade in with nightF (bloom picks
        // them up on the High composer chain; direct path still glows softly).
        // v4.58: Enhanced Singapore night city — brighter neon glow for
        // HDB blocks and shophouses at night (classic GTA SA DE night look).
        try { for (const m of this._nightGlowMats) m.emissiveIntensity = nightF * 1.6; } catch (e) { /* ignore */ }
        // Streetlights: dim heads by day, brighten + glow halo at night.
        try {
            if (!this._lampMatsFound) {
                const hObj = this.scene.getObjectByName('StreetlightHeads');
                const gObj = this.scene.getObjectByName('StreetlightGlow');
                if (hObj?.material) this._lampHeadMat = hObj.material;
                if (gObj?.material) this._lampGlowMat = gObj.material;
                if (this._lampHeadMat || this._lampGlowMat) this._lampMatsFound = true;
            }
            if (this._lampHeadMat) this._lampHeadMat.emissiveIntensity = 0.12 + nightF * 1.9;
            if (this._lampGlowMat) this._lampGlowMat.opacity = nightF * 0.5;
        } catch (e) { /* ignore */ }
        try { this._updateStreetlightPool(pp, nightF); } catch (e) { /* ignore */ } // v4.190 pooled real lights
        try { this._updateBlobShadows(pp, dayF); } catch (e) { /* ignore */ } // v4.193 SA 2dFX blob shadows
        // Dynamic exposure: brighter at noon, moodier at dusk/night/rain
        // (multiplied by the user's Graphics-app brightness).
        try {
            const r = this.game.renderer;
            if (this._lightningT > 0) this._lightningT = Math.max(0, this._lightningT - dt);
            if (r) r.toneMappingExposure = (0.98 + dayF * 0.18) * (this._isRaining ? 0.94 : 1) * (this.game.qualityManager?.brightness || 1) + this._lightningT * 2.2;
        } catch (e) { /* ignore */ }
        // Hyper-real surface pass: rolling batches after load, then periodic
        // rediscovery for late-spawned objects (traffic, props).
        if (this._time > 0.4 && now - this._lastHyperAt > 300) {
            this._lastHyperAt = now;
            if (!this._hyperQueue.length && now - this._lastDiscoverAt > 20000) {
                this._hyperQueue = this._discoverHyperMaterials();
            }
            if (this._hyperQueue.length) {
                this._hyperQueue = this._processHyperBatch(this._hyperQueue, 8);
                if (!this._hyperQueue.length && this._isRaining) this._setWet(true);
            }
        }
        if (this.scene.fog) {
            this._applyFogRange(); // v4.204 GTA7 linear fog range (near/far)
            if (this.classicLighting) {
                // Classic PS2-style fog: bluish noon -> amber haze at low sun
                this._fogClassicNoon = this._fogClassicNoon || new THREE.Color(0xa8c8e0);
                this._fogClassicWarm = this._fogClassicWarm || new THREE.Color(0xf0b27a);
                this.scene.fog.color.copy(this._col.lerpColors(this._fogClassicWarm, this._fogClassicNoon, dayF));
            } else {
                this.scene.fog.color.copy(this._col.lerpColors(this._fogWarm, this._fogNoon, dayF));
            }
            if (nightF > 0) this.scene.fog.color.lerp(this._fogNight, Math.min(1, nightF * 1.3));
        }
        // Weather cycle (v4.189 unified): World WeatherSystem is the source
        // of truth for rain (physics grip reads it too); GU auto-cycle is
        // only a fallback when World is absent. Phone-app manual overrides
        // hold for 120 sim-seconds before re-syncing.
        this._weatherTimer -= dt;
        const worldRaining = this.game.world?.weather?.isRaining;
        if (worldRaining !== undefined && worldRaining !== this._isRaining && (this._time || 0) >= (this._weatherManualUntil || 0)) {
            this.setWeather(worldRaining);
        } else if (worldRaining === undefined && this._weatherTimer <= 0) {
            this.setWeather(!this._isRaining);
        }
        // Daytime birdsong (v2.46): sparse generative chirps when dry+bright.
        if (!this._isRaining && dayF > 0.4) {
            this._birdTimer -= dt;
            if (this._birdTimer <= 0) {
                this._birdTimer = 6 + Math.random() * 10;
                try { this.game.audioManager?.playBirdsong?.(0.35 + dayF * 0.6); } catch (e) { /* ignore */ }
            }
        }
        // Visible bird flocks (v3.07): instanced silhouettes circling by
        // day, hidden at night/in rain (same gates as the birdsong).
        try { this._updateBirds(dayF); } catch (e) { /* ignore */ }
        // Cicada chorus on the grass edges (v3.09): dry + daylight only,
        // scaled by dayF so it fades out at dusk. Player position only.
        try {
            const cp = this.game.player?.position;
            const cg = (!this._isRaining && cp)
                ? cicadaGainForPos(cp.x, cp.z, this.game.gtaExpansion?.insideShop) * Math.min(1, dayF * 2)
                : 0;
            this.game.audioManager?.setCicadaIntensity?.(cg);
        } catch (e) { /* ignore */ }
        // City traffic bed (v3.20): recorded CC0 loop follows daylight.
        try {
            const dz = districtAt(pp.x, pp.z);
            this.game.audioManager?.setTrafficIntensity?.(trafficGainFor(dayF, this._isRaining) + districtTrafficBonus(dz?.name));
        } catch (e) { /* ignore */ }
        // Night crickets (v3.22): recorded CC0 bed, dusk-faded, dry/outdoor only.
        try { this.game.audioManager?.setCricketIntensity?.(cricketGainFor(dayF, this._isRaining, this.game.gtaExpansion?.insideShop)); } catch (e) { /* ignore */ }
        // Ambient wind bed (v3.24): recorded CC0 loop, storm-louder in rain.
        try { this.game.audioManager?.setWindBedIntensity?.(windBedGainFor(this._isRaining, this.game.gtaExpansion?.insideShop)); } catch (e) { /* ignore */ }
        // Forest bed (v3.33): recorded CC0 loop on grass by day, dry only.
        try {
            const fp = this.game.player?.position;
            const surf = fp ? footstepSurfaceFor(fp.x, fp.z, this.game.gtaExpansion?.insideShop) : null;
            this.game.audioManager?.setForestIntensity?.(forestGainFor(dayF, this._isRaining, this.game.gtaExpansion?.insideShop, surf));
            this.game.audioManager?.setDesertWindIntensity?.(desertWindGainFor(dayF, this._isRaining, this.game.gtaExpansion?.insideShop, surf));
        } catch (e) { /* ignore */ }
        // City-at-night bed (v3.36): recorded CC0 loop, night-weighted.
        try { this.game.audioManager?.setCityNightIntensity?.(cityNightGainFor(dayF, this._isRaining, this.game.gtaExpansion?.insideShop)); } catch (e) { /* ignore */ }
        // Rush-hour traffic bulletins via device TTS (v2.60).
        {
            const hrNow = new Date().getHours();
            if ((hrNow >= 7 && hrNow < 9) || (hrNow >= 17 && hrNow < 20)) {
                this._bulletinTimer = (this._bulletinTimer ?? 45) - dt;
                if (this._bulletinTimer <= 0) {
                    this._bulletinTimer = 75 + Math.random() * 45;
                    try { this.game.audioManager?.playTrafficBulletin?.(hrNow); } catch (e) { /* ignore */ }
                }
            }
        }
        // Thunder + lightning flash while raining (v2.45).
        if (this._isRaining) {
            this._thunderTimer -= dt;
            if (this._thunderTimer <= 0) {
                this._thunderTimer = 7 + Math.random() * 14;
                this._lightningT = 0.14;
                try { this.game.audioManager?.playThunder?.(0.5 + Math.random() * 0.5); } catch (e) { /* ignore */ }
            }
        }
        if (this._isRaining && this.rainFx) {
            try {
                this.rainFx.update(dt);
                if (this.rainFx.points) this.rainFx.points.position.set(pp.x, 0, pp.z);
            } catch (e) { /* ignore */ }
        }

        for (const tex of this.waterTextures) {
            tex.offset.y -= dt * 0.03;
            tex.offset.x += dt * 0.008;
        }
        if (this.flyerWheel) this.flyerWheel.rotation.z += dt * 0.07;
    }

    // Manual weather control (v2.59, phone Weather app): applies the full
    // weather state change — rain FX, canvas grade, wet surfaces, rain
    // audio — and restarts the auto-cycle timer from now.
    setWeather(raining, manual = false) {
        this._isRaining = !!raining;
        if (manual) this._weatherManualUntil = (this._time || 0) + 120; // v4.189: hold override vs World sync
        this._weatherTimer = this._isRaining ? 25 : 70 + Math.random() * 60;
        if (this._isRaining && !this.rainFx) {
            try { this.rainFx = this.game.atmosphere?.createRainEffect?.(0.6); } catch (e) { this.rainFx = null; }
        }
        try { this._applyCanvasGrade(); } catch (e) { /* ignore */ }
        try { this._setWet(this._isRaining); } catch (e) { /* ignore */ }
        try { this.game.audioManager?.setRainIntensity?.(this._isRaining ? 0.7 : 0); } catch (e) { /* ignore */ }
        if (this._isRaining) this._thunderTimer = Math.min(this._thunderTimer ?? 9, 3);
        return this._isRaining;
    }

    // Manual time-of-day (v2.60, phone Weather & Time app): shifts the
    // 12-minute day cycle so the sun phase matches the requested hour
    // (hour/24: 6h sunrise, 12h noon, 18h sunset, 0h midnight).
    // v4.27: set full day-cycle length in seconds (clamped 60-1800,
    // persisted). Changing length re-anchors phase via _timeOffset math
    // in setTimeOfDay/update using the same _dayLengthMs divisor.
    setDayLength(seconds) {
        const s = Math.max(60, Math.min(1800, Math.round(seconds || 720)));
        this._dayLengthMs = s * 1000;
        try { localStorage.setItem('sg-day-length', String(s)); } catch (e) { /* ignore */ }
        return this._dayLengthMs;
    }

    setTimeOfDay(hour) {
        const phase = timePhaseForHour(hour);
        const now = performance.now();
        const len = this._dayLengthMs || 720000;
        this._timeOffset = phase * len - (now % len);
        this._timeOfDayHour = ((hour % 24) + 24) % 24;
        return phase;
    }

    serialize() { return {}; }
    restore() { return; }
    destroy() {
        this.sky?.geometry.dispose();
        this.sky?.material.dispose();
        this.clouds?.geometry.dispose();
        this.clouds?.material.dispose();
        this.smogLayer?.geometry.dispose();
        this.smogLayer?.material.dispose();
    }
}
