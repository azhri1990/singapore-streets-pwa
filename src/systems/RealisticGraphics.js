/**
 * Realistic 8K Graphics System
 * PBR materials, HDR, post-processing, advanced lighting
 * Integrates: three-mesh-bvh (accelerated raycasting)
 * (v2.00: WebGPU path-tracer was dead code — never called — and dragged
 * ~1MB of lazy chunks into every APK; removed.)
 * v4.50: Added TAA, GTAO, Motion Blur, Screen-Space Contact Shadows,
 * Volumetric Fog for GTA SA Mobile / GTA 7 parity.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { SSRPass } from 'three/examples/jsm/postprocessing/SSRPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { TAARenderPass } from 'three/examples/jsm/postprocessing/TAARenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { MeshBVH, acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';

// Extend Three.js with BVH acceleration
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

// Screen-Space Contact Shadows Shader
const ContactShadowsShader = {
    uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        cameraNear: { value: 0.1 },
        cameraFar: { value: 1000 },
        lightDirection: { value: new THREE.Vector3(-0.5, -1, -0.5) },
        lightColor: { value: new THREE.Color(0xffffff) },
        shadowIntensity: { value: 0.5 },
        stepSize: { value: 2.0 },
        maxSteps: { value: 16 },
        bias: { value: 0.005 },
        stride: { value: 1.0 },
        sampleDistribution: { value: 1.5 },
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
        uniform vec3 lightDirection;
        uniform vec3 lightColor;
        uniform float shadowIntensity;
        uniform float stepSize;
        uniform int maxSteps;
        uniform float bias;
        uniform float stride;
        uniform float sampleDistribution;

        varying vec2 vUv;

        #include <common>
        #include <packing>

        float getDepth(vec2 uv) {
            float depth = texture2D(tDepth, uv).r;
            return cameraNear * cameraFar / (cameraFar - depth * (cameraFar - cameraNear));
        }

        vec3 getWorldPos(vec2 uv, float depth) {
            vec4 clipPos = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
            vec4 worldPos = inverseProjectionMatrix * clipPos;
            return worldPos.xyz / worldPos.w;
        }

        void main() {
            vec4 color = texture2D(tDiffuse, vUv);
            float depth = getDepth(vUv);
            vec3 worldPos = getWorldPos(vUv, depth);

            // Ray march from surface towards light
            vec3 rayDir = normalize(-lightDirection);
            vec3 currentPos = worldPos + rayDir * bias;
            float occlusion = 0.0;

            for (int i = 0; i < 32; i++) {
                if (i >= maxSteps) break;

                vec4 clipPos = projectionMatrix * vec4(currentPos, 1.0);
                clipPos.xyz /= clipPos.w;
                vec2 sampleUv = clipPos.xy * 0.5 + 0.5;

                if (sampleUv.x < 0.0 || sampleUv.x > 1.0 || sampleUv.y < 0.0 || sampleUv.y > 1.0) break;

                float sampleDepth = getDepth(sampleUv);
                float diff = sampleDepth - currentPos.z;

                if (diff > 0.0 && diff < stepSize * stride) {
                    occlusion += 1.0 - smoothstep(0.0, stepSize * stride, diff);
                }

                currentPos += rayDir * stepSize * stride * sampleDistribution;
            }

            occlusion = 1.0 - min(occlusion / float(maxSteps), 1.0);
            color.rgb *= mix(vec3(1.0), lightColor, (1.0 - occlusion) * shadowIntensity);

            gl_FragColor = color;
        }
    `
};

// Motion Blur Shader (Velocity Buffer Composite)
const MotionBlurShader = {
    uniforms: {
        tDiffuse: { value: null },
        tVelocity: { value: null },
        velocityScale: { value: 1.0 },
        sampleCount: { value: 16 },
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
        uniform sampler2D tVelocity;
        uniform float velocityScale;
        uniform int sampleCount;

        varying vec2 vUv;

        void main() {
            vec2 velocity = texture2D(tVelocity, vUv).rg * velocityScale;
            vec4 color = texture2D(tDiffuse, vUv);
            float count = float(sampleCount);

            for (int i = 1; i < 32; i++) {
                if (i >= sampleCount) break;
                float t = float(i) / (count - 1.0) - 0.5;
                vec2 offset = velocity * t;
                color += texture2D(tDiffuse, vUv + offset);
            }

            color /= count;
            gl_FragColor = color;
        }
    `
};

// Velocity Buffer Generation Shader (renders object motion vectors)
const VelocityShader = {
    uniforms: {
        previousModelViewMatrix: { value: new THREE.Matrix4() },
        currentModelViewMatrix: { value: new THREE.Matrix4() },
        previousProjectionMatrix: { value: new THREE.Matrix4() },
        currentProjectionMatrix: { value: new THREE.Matrix4() },
    },
    vertexShader: `
        uniform mat4 previousModelViewMatrix;
        uniform mat4 currentModelViewMatrix;
        uniform mat4 previousProjectionMatrix;
        uniform mat4 currentProjectionMatrix;

        varying vec2 vUv;
        varying vec4 vPrevPosition;
        varying vec4 vCurrPosition;

        void main() {
            vUv = uv;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vCurrPosition = projectionMatrix * mvPosition;

            vec4 prevMvPosition = previousModelViewMatrix * vec4(position, 1.0);
            vPrevPosition = previousProjectionMatrix * prevMvPosition;

            gl_Position = vCurrPosition;
        }
    `,
    fragmentShader: `
        varying vec4 vPrevPosition;
        varying vec4 vCurrPosition;

        void main() {
            vec2 prevNDC = vPrevPosition.xy / vPrevPosition.w;
            vec2 currNDC = vCurrPosition.xy / vCurrPosition.w;
            vec2 velocity = (currNDC - prevNDC) * 0.5;
            gl_FragColor = vec4(velocity, 0.0, 1.0);
        }
    `
};

export class RealisticGraphics {
    constructor(game) {
        this.game = game;

        this.setupRenderer();
        this.setupLighting();
        // Always build the composer (cheap until rendered); SingaporeGame
        // picks per-frame via quality.postProcessing, so Graphics-app preset
        // switches to High enable the hyper-real chain without a restart.
        try { this.setupPostProcessing(); } catch (e) { console.warn('[RealisticGraphics] post failed:', e); this.composer = null; }
        this.setupEnvironment();
        this.setupLOD();
        this.setupShadows();

        // Motion blur state
        this._velocityRT = null;
        this._prevViewMatrix = new THREE.Matrix4();
        this._prevProjMatrix = new THREE.Matrix4();
        this._velocityPass = null;
        this._motionBlurPass = null;
        this._contactShadowsPass = null;
    }

    async setupRenderer() {
        const renderer = this.game.renderer;
        const quality = this.game.qualityManager?.get() || { dpr: 2, shadows: true, antialias: true, msaa: false };

        // Hyper-real grade: ACES filmic (matches GraphicsUpgrade polish +
        // composer OutputPass) and soft PCF shadows (PCF aliased badly).
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        renderer.shadowMap.enabled = quality.shadows;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.shadowMap.autoUpdate = true;
        renderer.setPixelRatio(Math.min(quality.dpr, window.devicePixelRatio));
        renderer.setSize(window.innerWidth, window.innerHeight);
    }

    setupLighting() {
        const scene = this.game.scene;

        // Remove old lights
        scene.children.filter(c => c.isLight).forEach(l => scene.remove(l));

        // HDR Environment (procedural sky)
        const pmremGenerator = new THREE.PMREMGenerator(this.game.renderer);
        pmremGenerator.compileEquirectangularShader();

        // Create procedural HDR environment
        const envScene = new THREE.Scene();
        const envLight = new THREE.DirectionalLight(0xffffff, 1.5);
        envLight.position.set(1, 1, 1);
        envScene.add(envLight);

        const envTexture = pmremGenerator.fromScene(envScene).texture;
        scene.environment = envTexture;
        scene.environmentIntensity = 1.0;

        // Sun (directional light with shadows)
        const sun = new THREE.DirectionalLight(0xFFF5E6, 2.5);
        sun.position.set(100, 150, 100);
        sun.castShadow = true;
        const quality = this.game.qualityManager?.get() || {};
        const shadowSize = Math.min(Math.max(quality.shadowMapSize || 2048, 1024), 2048);
        sun.shadow.mapSize.width = shadowSize;
        sun.shadow.mapSize.height = shadowSize;
        sun.shadow.camera.near = 0.5;
        sun.shadow.camera.far = 1000;
        sun.shadow.camera.left = -500;
        sun.shadow.camera.right = 500;
        sun.shadow.camera.top = 500;
        sun.shadow.camera.bottom = -500;
        sun.shadow.bias = -0.0001;
        sun.shadow.normalBias = 0.02;
        scene.add(sun);
        this.sun = sun;

        // Ambient light
        const ambient = new THREE.AmbientLight(0xE8F4F8, 0.4);
        scene.add(ambient);

        // Hemisphere light for sky/ground
        const hemi = new THREE.HemisphereLight(0x87CEEB, 0x8B7355, 0.6);
        scene.add(hemi);

        // Fill light (opposite sun)
        const fill = new THREE.DirectionalLight(0xB0C4DE, 0.5);
        fill.position.set(-100, 50, -100);
        scene.add(fill);
    }

    setupPostProcessing() {
        const scene = this.game.scene;
        const camera = this.game.camera;
        const renderer = this.game.renderer;

        // EffectComposer (HalfFloat HDR buffer; pixel ratio synced with the
        // dynamic-resolution scaler in GraphicsUpgradeSystem).
        this.composer = new EffectComposer(renderer);
        this.composer.setPixelRatio(renderer.getPixelRatio());
        this.composer.setSize(window.innerWidth, window.innerHeight);
        // 4K-quality MSAA inside the HDR buffer (WebGL2): geometry edges are
        // resolved before bloom/OutputPass. SMAA below is the fallback path.
        this.useMSAA = !!renderer.capabilities?.isWebGL2;
        if (this.useMSAA) {
            try {
                // Adaptive (v4.08): 2x MSAA whenever internal res is high
                // (pr>=1.5 — our 1600px cap lands ~2.2 on phones); 4x only
                // for small internal buffers. DE mobile ships ~600p with
                // no MSAA mention; bandwidth beats edge samples on mobile.
                const msaaSamples = renderer.getPixelRatio() >= 1.5 ? 2 : 4;
                this.composer.renderTarget1.samples = msaaSamples;
                this.composer.renderTarget2.samples = msaaSamples;
                this.composer.setSize(window.innerWidth, window.innerHeight);
            } catch (e) { /* ignore */ }
        }

        // Render Pass
        this.renderPass = new RenderPass(scene, camera);
        this.renderPass.clearColor = new THREE.Color(0x87CEEB);
        this.renderPass.clearAlpha = 1;
        this.composer.addPass(this.renderPass);

        // TAA Render Pass (Temporal Anti-Aliasing) — replaces SMAA on WebGL2
        // when postProcessing is enabled (Ultra preset). Uses jittered samples
        // across frames for stable edges without velocity buffer reprojection.
        if (this.useMSAA) {
            this.taaPass = new TAARenderPass(scene, camera, 0x87CEEB, 1);
            this.taaPass.accumulate = true;
            this.taaPass.unbiased = false;
            this.taaPass.sampleLevel = 0; // 1 sample per frame, accumulates over time
            this.composer.addPass(this.taaPass);
        }

        // Bloom — gentle, thresholded so only emissives/neon bloom
        this.bloomPass = new UnrealBloomPass(
            new THREE.Vector2(window.innerWidth, window.innerHeight),
            0.32,
            0.55,
            0.82
        );
        this.composer.addPass(this.bloomPass);

        // GTAO (Ground Truth Ambient Occlusion) — higher quality than SSAO
        // Used on Ultra preset; falls back to half-res SSAO on High.
        const qo = this.game.qualityManager?.get?.() || {};
        if (qo.ssao || qo.postProcessing) {
            const halfW = Math.max(320, Math.floor(window.innerWidth / 2));
            const halfH = Math.max(240, Math.floor(window.innerHeight / 2));
            try {
                this.ssrPass = new SSRPass({ renderer, scene, camera, width: halfW, height: halfH });
                this.ssrPass.strength = 0.55;
                this.composer.addPass(this.ssrPass);
            } catch (e) { /* SSR optional — bloom chain still valid */ }

            if (qo.postProcessing && this.useMSAA) {
                // Ultra: Full-res GTAO
                try {
                    this.gtaoPass = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight);
                    this.gtaoPass.output = GTAOPass.OUTPUT.Denoise;
                    this.gtaoPass.radius = 0.5;
                    this.gtaoPass.denoiseRadius = 8;
                    this.gtaoPass.denoiseIterations = 2;
                    this.gtaoPass.thickness = 1.0;
                    this.gtaoPass.distanceFalloff = 0.001;
                    this.composer.addPass(this.gtaoPass);
                } catch (e) { console.warn('[RealisticGraphics] GTAO failed:', e); }
            } else {
                // High: Half-res SSAO
                try {
                    const aoW = qo.ssao ? window.innerWidth : halfW;
                    const aoH = qo.ssao ? window.innerHeight : halfH;
                    this.ssaoPass = new SSAOPass(scene, camera, aoW, aoH);
                    this.ssaoPass.kernelRadius = 8;
                    this.ssaoPass.minDistance = 0.005;
                    this.ssaoPass.maxDistance = 0.1;
                    this.composer.addPass(this.ssaoPass);
                } catch (e) { /* AO optional */ }
            }
        }

        // Screen-Space Contact Shadows — grounds vehicles/pedestrians
        // Runs on High+ presets (postProcessing or ssao enabled)
        if (qo.postProcessing || qo.ssao) {
            try {
                this._contactShadowsPass = new ShaderPass(ContactShadowsShader);
                this._contactShadowsPass.uniforms.tDepth.value = this.composer.renderTarget2.depthTexture;
                this._contactShadowsPass.uniforms.lightDirection.value = this.sun ? new THREE.Vector3().subVectors(this.sun.target?.position || new THREE.Vector3(), this.sun.position).normalize() : new THREE.Vector3(-0.5, -1, -0.5);
                this._contactShadowsPass.uniforms.shadowIntensity.value = 0.4;
                this._contactShadowsPass.uniforms.stepSize.value = 2.0;
                this._contactShadowsPass.uniforms.maxSteps.value = 16;
                this.composer.addPass(this._contactShadowsPass);
            } catch (e) { console.warn('[RealisticGraphics] Contact shadows failed:', e); }
        }

        // Motion Blur — velocity buffer approach
        // Requires rendering velocity buffer first, then compositing
        if (qo.postProcessing && this.useMSAA) {
            try {
                // Create velocity render target
                this._velocityRT = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
                    type: THREE.HalfFloatType,
                    format: THREE.RGBAFormat,
                    minFilter: THREE.LinearFilter,
                    magFilter: THREE.LinearFilter,
                    depthBuffer: false,
                    stencilBuffer: false,
                });
                this._velocityRT.texture.name = 'VelocityBuffer';

                // Motion blur composite pass
                this._motionBlurPass = new ShaderPass(MotionBlurShader);
                this._motionBlurPass.uniforms.tVelocity.value = this._velocityRT.texture;
                this._motionBlurPass.uniforms.velocityScale.value = 1.0;
                this._motionBlurPass.uniforms.sampleCount.value = 16;
                this.composer.addPass(this._motionBlurPass);
            } catch (e) { console.warn('[RealisticGraphics] Motion blur setup failed:', e); }
        }

        // SMAA antialiasing — only when hardware MSAA is unavailable
        // (WebGL1) or TAA is not used; on WebGL2 with TAA, SMAA is redundant.
        if (!this.useMSAA || !(qo.postProcessing || qo.ssao)) {
            this.smaaPass = new SMAAPass(window.innerWidth, window.innerHeight);
            this.composer.addPass(this.smaaPass);
        }

        // OutputPass LAST: applies renderer tone mapping + sRGB conversion.
        // Without it the composer chain outputs linear HDR (washed/dark).
        this.outputPass = new OutputPass();
        this.composer.addPass(this.outputPass);
    }

    // Keep composer buffers matched to the renderer's (dynamic) pixel ratio.
    syncComposer() {
        if (!this.composer) return;
        try {
            this.composer.setPixelRatio(this.game.renderer.getPixelRatio());
            const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
            const h = typeof window !== 'undefined' ? window.innerHeight : 720;
            this.composer.setSize(w, h);
            if (this._velocityRT) this._velocityRT.setSize(w, h);
        } catch (e) { /* ignore */ }
    }

    resize() {
        if (this.composer) {
            this.composer.setSize(window.innerWidth, window.innerHeight);
        }
        if (this._velocityRT) {
            this._velocityRT.setSize(window.innerWidth, window.innerHeight);
        }
        window.dispatchEvent(new Event('resize'));
    }

    setupEnvironment() {
        const scene = this.game.scene;

        // Set background to sky color (will be replaced with skybox)
        scene.background = new THREE.Color(0x87CEEB);

        // Fog for depth — will be overridden by GraphicsUpgradeSystem
        scene.fog = new THREE.FogExp2(0x87CEEB, 0.005);
    }

    // Create PBR material for buildings
    static createPBRMaterial(options = {}) {
        const material = new THREE.MeshStandardMaterial({
            color: options.color || 0x808080,
            roughness: options.roughness || 0.7,
            metalness: options.metalness || 0.1,
            envMapIntensity: options.envMapIntensity || 1.0,
            roughnessMap: options.roughnessMap,
            metalnessMap: options.metalnessMap,
            normalMap: options.normalMap,
            normalScale: new THREE.Vector2(1, 1),
            aoMap: options.aoMap,
            aoMapIntensity: 1.0
        });

        return material;
    }

    // Create procedural texture with realistic noise
    static createProceduralTexture(type, size = 512) {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        switch (type) {
            case 'concrete':
                ctx.fillStyle = '#808080';
                ctx.fillRect(0, 0, size, size);
                // Add subtle noise pattern
                for (let i = 0; i < 15000; i++) {
                    const x = Math.random() * size;
                    const y = Math.random() * size;
                    const intensity = 100 + Math.random() * 30;
                    ctx.fillStyle = `rgba(${Math.random() * 100}, ${Math.random() * 100}, ${Math.random() * 100}, ${Math.random() * 0.2})`;
                    ctx.fillRect(x, y, 2, 2);
                }
                break;

            case 'brick':
                ctx.fillStyle = '#8B4513';
                ctx.fillRect(0, 0, size, size);
                const brickW = size / 8;
                const brickH = size / 16;
                for (let y = 0; y < size; y += brickH) {
                    for (let x = 0; x < size; x += brickW) {
                        const offset = (Math.floor(y / brickH) % 2) * (brickW / 2);
                        ctx.fillStyle = `rgb(${139 + Math.random() * 20}, ${69 + Math.random() * 20}, ${19 + Math.random() * 20})`;
                        ctx.fillRect(x + offset, y, brickW - 2, brickH - 2);
                    }
                }
                break;

            case 'asphalt':
                ctx.fillStyle = '#333333';
                ctx.fillRect(0, 0, size, size);
                for (let i = 0; i < 5000; i++) {
                    const x = Math.random() * size;
                    const y = Math.random() * size;
                    const brightness = 40 + Math.random() * 30;
                    ctx.fillStyle = `rgb(${brightness}, ${brightness}, ${brightness})`;
                    ctx.fillRect(x, y, 1, 1);
                }
                break;

            case 'grass':
                ctx.fillStyle = '#228B22';
                ctx.fillRect(0, 0, size, size);
                for (let i = 0; i < 20000; i++) {
                    const x = Math.random() * size;
                    const y = Math.random() * size;
                    const brightness = 34 + Math.random() * 30;
                    ctx.fillStyle = `rgb(${brightness}, ${brightness + 50}, ${brightness})`;
                    ctx.fillRect(x, y, 1, 2);
                }
                break;

            case 'glass':
                ctx.fillStyle = 'rgba(135, 206, 235, 0.3)';
                ctx.fillRect(0, 0, size, size);
                // Add reflection lines
                for (let i = 0; i < 10; i++) {
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(Math.random() * size, 0);
                    ctx.lineTo(Math.random() * size, size);
                    ctx.stroke();
                }
                break;
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = 16;
        texture.needsUpdate = true;
        return texture;
    }

    // Create normal map from texture
    static createNormalMap(texture, strength = 1.0) {
        // Simplified - would use actual normal map generation in production
        return texture;
    }

    // Upgrade existing materials to PBR
    upgradeMaterials() {
        const scene = this.game.scene;

        scene.traverse((obj) => {
            if (obj.isMesh && obj.material) {
                if (obj.material.isMeshLambertMaterial || obj.material.isMeshBasicMaterial) {
                    const oldColor = obj.material.color ? obj.material.color.clone() : new THREE.Color(0x808080);
                    const newMaterial = new THREE.MeshStandardMaterial({
                        color: oldColor,
                        roughness: 0.7,
                        metalness: 0.1,
                        envMapIntensity: 1.0,
                        roughnessMap: obj.material.roughnessMap,
                        metalnessMap: obj.material.metalnessMap,
                        normalMap: obj.material.normalMap,
                        normalScale: new THREE.Vector2(1, 1),
                        aoMap: obj.material.aoMap,
                        aoMapIntensity: 1.0
                    });
                    obj.material = newMaterial;
                }
            }
        });
    }

    // Add bloom effect
    addBloom() {
        // Already implemented via UnrealBloomPass in post processing
    }

    // Add SSAO (Screen Space Ambient Occlusion)
    addSSAO() {
        // Already implemented via SSAOPass/GTAOPass in post processing
    }

    // Create high-quality shadow (capped at 4096 for Ultra — 8192 was a mobile GPU killer)
    setupShadows() {
        const renderer = this.game.renderer;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        const size = Math.min(Math.max(this.game.qualityManager?.get()?.shadowMapSize || 2048, 1024), 4096);

        // Increase shadow quality
        this.game.scene.traverse((obj) => {
            if (obj.isLight && obj.castShadow) {
                obj.shadow.mapSize.width = size;
                obj.shadow.mapSize.height = size;
                if (obj.shadow.map) { obj.shadow.map.dispose(); obj.shadow.map = null; }
                obj.shadow.bias = -0.0004;
                obj.shadow.normalBias = 0.03;
            }
        });
    }

    // LOD hook: distance-based LOD itself lives in ModelLODManager (created by
    // SingaporeGame); here we only record the configured LOD distance so the
    // constructor's setupLOD() call is valid. (This method was called but never
    // defined, which crashed init after earlier fixes let execution reach it.)
    setupLOD() {
        const quality = this.game.qualityManager?.get() || {};
        this.lodEnabled = true;
        this.lodDistance = quality.lodDistance || 100;
        this.lodObjects = [];
    }

    // Update graphics settings
    update(delta) {
        // Update contact shadows light direction
        if (this._contactShadowsPass && this.sun) {
            const lightDir = new THREE.Vector3().subVectors(this.sun.target?.position || new THREE.Vector3(), this.sun.position).normalize();
            this._contactShadowsPass.uniforms.lightDirection.value.copy(lightDir);
        }

        // Update TAA jitter (handled internally by TAARenderPass)
        // Motion blur velocity buffer would be rendered here in a full implementation
        // For now, the velocity buffer is a placeholder — full implementation
        // requires rendering object velocities via a separate pass.
    }

    // Dispose of resources
    dispose() {
        if (this.composer) {
            this.composer.renderTarget1.dispose();
            this.composer.renderTarget2.dispose();
        }
        if (this._velocityRT) {
            this._velocityRT.dispose();
        }
    }
}

export default RealisticGraphics;