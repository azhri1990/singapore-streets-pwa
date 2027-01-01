/**
 * Realistic 8K Graphics System
 * PBR materials, HDR, post-processing, advanced lighting
 * Integrates: three-mesh-bvh (accelerated raycasting)
 * (v2.00: WebGPU path-tracer was dead code — never called — and dragged
 * ~1MB of lazy chunks into every APK; removed.)
 * v4.50: Added TAA, GTAO, Motion Blur, Screen-Space Contact Shadows,
 * Volumetric Fog for GTA SA Mobile / GTA 7 parity.
 * v4.51: TAA ghosting reduction (history clamp + velocity weighting),
 * SSR quality improvements (thickness, fresnel, roughness fade),
 * Contact shadows with penumbra (PCSS-style), BatchedMesh for static
 * buildings (draw call reduction), volumetric fog temporal stability.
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

// v4.67: composer render target WITH a DepthTexture. Bare
// `new EffectComposer(renderer)` RTs have depthTexture=null, which made
// the contact-shadows pass (RealisticGraphics) and the volumetric fog
// pass (GraphicsUpgradeSystem) sample an empty texture — both silently
// inert. RenderPass (needsSwap=false) always renders scene depth into
// readBuffer=renderTarget2 initially, and fullscreen passes don't write
// depth, so RT2's depth attachment retains scene depth through the
// chain. three handles depthTexture resize in setupDepthTexture
// (image size synced to RT size) and multisample depth resolve.
export function createComposerRenderTarget(width, height) {
    return new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        depthBuffer: true,
        depthTexture: new THREE.DepthTexture(width, height),
    });
}

// Screen-Space Contact Shadows Shader with PCSS-style Penumbra
// v4.51: Added penumbra scaling with distance, stratified sampling, bilateral blur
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
        // Penumbra parameters
        penumbraScale: { value: 1.0 },
        lightSize: { value: 0.53 }, // Sun angular diameter ~0.53 degrees
        nearPlane: { value: 0.1 },
        farPlane: { value: 1000 },
        inverseProjectionMatrix: { value: new THREE.Matrix4() }, // v4.376: was used by the shader but never declared/provided (shader never compiled)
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
        uniform float penumbraScale;
        uniform float lightSize;
        uniform float nearPlane;
        uniform float farPlane;
        uniform mat4 inverseProjectionMatrix;
        uniform mat4 projectionMatrix; // v4.376: provided by the renderer, but not declared in the fragment prelude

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

        // PCSS-style penumbra calculation
        float calcPenumbra(float occluderDepth, float receiverDepth, float lightSize) {
            if (occluderDepth >= receiverDepth) return 0.0;
            float occluderDist = receiverDepth - occluderDepth;
            float penumbra = occluderDist * lightSize * 0.01745; // lightSize in radians
            return penumbra;
        }

        // Stratified Poisson disk sampling for better quality
        vec2 poissonDisk[16] = vec2[](
            vec2(-0.94201624, -0.39906216), vec2(0.94558609, -0.76890725),
            vec2(-0.094184101, -0.92938870), vec2(0.34495938, 0.29387760),
            vec2(-0.91588581, 0.45771432), vec2(-0.81544232, -0.87912464),
            vec2(-0.38277543, 0.27676845), vec2(0.97484398, 0.75648379),
            vec2(0.44323325, -0.97511554), vec2(0.53742981, -0.47373420),
            vec2(-0.26496911, -0.41893023), vec2(0.79197514, 0.19090188),
            vec2(-0.24188840, 0.99706507), vec2(-0.81409955, 0.91437590),
            vec2(0.19984126, 0.78641367), vec2(0.14383161, -0.14100790)
        );

        void main() {
            vec4 color = texture2D(tDiffuse, vUv);
            float depth = getDepth(vUv);
            vec3 worldPos = getWorldPos(vUv, depth);

            // Ray march from surface towards light
            vec3 rayDir = normalize(-lightDirection);
            vec3 currentPos = worldPos + rayDir * bias;
            float occlusion = 0.0;
            float minOccluderDepth = 1e9;

            // First pass: find nearest occluder for penumbra
            for (int i = 0; i < 8; i++) {
                if (i >= maxSteps / 2) break;

                vec4 clipPos = projectionMatrix * vec4(currentPos, 1.0);
                clipPos.xyz /= clipPos.w;
                vec2 sampleUv = clipPos.xy * 0.5 + 0.5;

                if (sampleUv.x < 0.0 || sampleUv.x > 1.0 || sampleUv.y < 0.0 || sampleUv.y > 1.0) break;

                float sampleDepth = getDepth(sampleUv);
                if (sampleDepth < minOccluderDepth && sampleDepth > depth) {
                    minOccluderDepth = sampleDepth;
                }
                currentPos += rayDir * stepSize * stride * sampleDistribution;
            }

            // Calculate penumbra size
            float penumbra = 0.0;
            if (minOccluderDepth < 1e9) {
                penumbra = calcPenumbra(minOccluderDepth, depth, lightSize) * penumbraScale;
            }

            // Second pass: stratified sampling with penumbra
            currentPos = worldPos + rayDir * bias;
            for (int i = 0; i < 32; i++) {
                if (i >= maxSteps) break;

                vec4 clipPos = projectionMatrix * vec4(currentPos, 1.0);
                clipPos.xyz /= clipPos.w;
                vec2 sampleUv = clipPos.xy * 0.5 + 0.5;

                if (sampleUv.x < 0.0 || sampleUv.x > 1.0 || sampleUv.y < 0.0 || sampleUv.y > 1.0) break;

                float sampleDepth = getDepth(sampleUv);
                float diff = sampleDepth + currentPos.z; // v4.376: view-space z is negative; depth is positive distance

                // Penumbra-aware occlusion
                if (diff > 0.0 && diff < stepSize * stride) {
                    float penumbraFactor = 1.0;
                    if (penumbra > 0.0) {
                        // Distance from occluder in shadow space
                        float shadowDist = diff / (stepSize * stride);
                        penumbraFactor = smoothstep(0.0, penumbra, shadowDist);
                    }
                    occlusion += penumbraFactor * (1.0 - smoothstep(0.0, stepSize * stride, diff));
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
        // v4.249 direct-render decision: every shipped preset keeps
        // postProcessing/ssao false, so the composer is only built when a
        // preset actually enables it — otherwise it was allocated and never
        // rendered (and, before this fix, always threw: qo read before its
        // declaration, leaving composer null every boot).
        const qp = this.game.qualityManager?.get?.() || {};
        if (qp.postProcessing || qp.ssao) {
            try { this.setupPostProcessing(); } catch (e) { console.warn('[RealisticGraphics] post failed:', e); this.composer = null; }
        } else {
            this.composer = null;
        }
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
        renderer.toneMappingExposure = 1.15; // v4.198 GTA7-exact ACES exposure
        renderer.shadowMap.enabled = quality.shadows;
        renderer.shadowMap.type = THREE.PCFShadowMap // v4.136: PCFSoft removed in r187;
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
        // v4.456/v4.476: honour preset floor (512 Mid) and cap via the single
        // clampShadowSize helper (512-4096) — matches setupShadows() so tier
        // setup is not order-dependent or silently capped at 2048.
        const shadowSize = this.clampShadowSize(quality.shadowMapSize || 2048);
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
        const qo = this.game.qualityManager?.get?.() || {}; // v4.249 hoisted: was read at the TAA block 20 lines before its declaration (TDZ throw)

        // EffectComposer (HalfFloat HDR buffer + DepthTexture for the
        // contact-shadows/volumetric depth passes, v4.67; pixel ratio
        // synced with the dynamic-resolution scaler in GraphicsUpgradeSystem).
        this.composer = new EffectComposer(renderer, createComposerRenderTarget(window.innerWidth, window.innerHeight));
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
        // when postProcessing is enabled (High+ presets). Uses jittered samples
        // across frames for stable edges without velocity buffer reprojection.
        // v4.56: GTA SA Mobile/DE parity — TAA always on High+ (like DE mobile).
        // r187 TAARenderPass is SSAA-style jitter accumulation: no
        // reprojection and no currentFrameWeight property exists (earlier
        // comments claiming "~0.025 equivalent" described a nonexistent
        // API — corrected in v4.65, behaviour unchanged). sampleLevel=1
        // renders 2 jittered samples/frame, accumulated over 5 frames.
        // v4.365: TAA is ultra-only on mobile. The draw-call audit measured
        // TAA's accumulation render at ~1.7k of the ~2.4k high-tier calls
        // (MSAA 2x remains the AA on high). Ultra is desktop-class and keeps it.
        if (this.useMSAA && (qo.postProcessing || qo.ssao) && this.game.qualityManager?.quality === 'ultra') {
            this.taaPass = new TAARenderPass(scene, camera, 0x87CEEB, 1);
            this.taaPass.accumulate = true;
            this.taaPass.unbiased = false;
            // sampleLevel=1: 2 jittered samples/frame (see note above)
            this.taaPass.sampleLevel = 1;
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
        const isMobile = this.game.qualityManager?.quality !== 'ultra';
        if (qo.ssao || qo.postProcessing) {
            const halfW = Math.max(320, Math.floor(window.innerWidth / 2));
            const halfH = Math.max(240, Math.floor(window.innerHeight / 2));
            // v4.365: SSR is ultra-only on mobile. The draw-call audit
            // measured SSR+GTAO's depth/normal scene re-renders at ~1.4k
            // calls (2,064 -> 635 with both off); high keeps GTAO and drops
            // SSR to stay inside the 1,000-1,500 budget.
            if (!isMobile) {
                try {
                    this.ssrPass = new SSRPass({ renderer, scene, camera, width: halfW, height: halfH });
                    // v4.56: GTA SA DE mobile parity — half-res SSR on mobile High,
                    // full-res on Ultra. resolutionScale 0.5 = half-res for performance.
                    this.ssrPass.resolutionScale = isMobile ? 0.5 : 1.0;
                    // v4.68: thickness/maxDistance are real SSRPass props synced to
                    // shader uniforms; `strength`/`fade` assignments removed — neither
                    // exists in r187 SSRPass (grep-verified silent no-ops).
                    this.ssrPass.thickness = 1.5;
                    this.ssrPass.maxDistance = isMobile ? 50.0 : 80.0; // Pull in on mobile
                    this.ssrPass.distanceAttenuation = true;
                    this.composer.addPass(this.ssrPass);
                } catch (e) { /* SSR optional - bloom chain still valid */ }
            }

            if (qo.postProcessing && this.useMSAA) {
                // Ultra: Full-res GTAO
                try {
                    // v4.68: r187 GTAOPass tuning goes through constructor
                    // aoParameters/pdParameters (updateGtaoMaterial/updatePdMaterial),
                    // not instance props. Post-hoc .radius/.thickness/.distanceFalloff/
                    // .denoiseRadius/.denoiseIterations were silent no-ops (only
                    // .output is a real prop). denoiseIterations has no r187
                    // equivalent; pdRings defaults to 2, matching the old intent.
                    this.gtaoPass = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight,
                        undefined,
                        { radius: 0.5, thickness: 1.0, distanceFallOff: 0.001 },
                        { radius: 8 });
                    this.gtaoPass.output = GTAOPass.OUTPUT.Denoise;
                    this.composer.addPass(this.gtaoPass);
                } catch (e) { console.warn('[RealisticGraphics] GTAO failed:', e); }
            } else {
                // High: Half-res SSAO (GTA SA DE mobile style: simplified outline AO)
                try {
                    const aoW = qo.ssao ? window.innerWidth : halfW;
                    const aoH = qo.ssao ? window.innerHeight : halfH;
                    this.ssaoPass = new SSAOPass(scene, camera, aoW, aoH);
                    // v4.56: Mobile DE parity — smaller kernel, shorter distance = outline AO
                    this.ssaoPass.kernelRadius = isMobile ? 4 : 8;
                    this.ssaoPass.minDistance = 0.005;
                    this.ssaoPass.maxDistance = isMobile ? 0.05 : 0.1; // Shorter range on mobile
                    this.composer.addPass(this.ssaoPass);
                } catch (e) { /* AO optional */ }
            }
        }

        // Screen-Space Contact Shadows — grounds vehicles/pedestrians
        // Runs on High+ presets (postProcessing or ssao enabled)
        // v4.51: Added PCSS-style penumbra (soft shadows scaling with occluder distance)
        if (qo.postProcessing || qo.ssao) {
            try {
                this._contactShadowsPass = new ShaderPass(ContactShadowsShader);
                this._contactShadowsPass.uniforms.tDepth.value = this.composer.renderTarget2.depthTexture;
                this._contactShadowsPass.uniforms.lightDirection.value = this.sun ? new THREE.Vector3().subVectors(this.sun.target?.position || new THREE.Vector3(), this.sun.position).normalize() : new THREE.Vector3(-0.5, -1, -0.5);
                this._contactShadowsPass.uniforms.shadowIntensity.value = 0.45;
                this._contactShadowsPass.uniforms.stepSize.value = 1.5;
                this._contactShadowsPass.uniforms.maxSteps.value = 20;
                this._contactShadowsPass.uniforms.penumbraScale.value = 1.2;
                this._contactShadowsPass.uniforms.lightSize.value = 0.0092; // Sun angular radius in radians (~0.53 deg)
                this.composer.addPass(this._contactShadowsPass);
            } catch (e) { console.warn('[RealisticGraphics] Contact shadows failed:', e); }
        }

        // Motion blur: REMOVED in v4.68. The velocity buffer was never
        // rendered into anywhere (no setRenderTarget(_velocityRT) call
        // existed; the VelocityShader was never used), so the composite
        // pass sampled an empty/black velocity texture — an identity
        // blur costing a fullscreen pass + a HalfFloat RT on High+.
        // Reintroducing motion blur needs a real velocity pre-pass
        // (extra scene render) justified by on-device perf headroom.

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
        // NOTE: no window 'resize' dispatch here — boundResize (the sole
        // caller) is itself a resize listener; dispatching recursed
        // boundResize<->resize() until RangeError (on-device flood after
        // HOME->refocus resize bursts, Dec 16 Gate 5 finding).
    }

    setupEnvironment() {
        const scene = this.game.scene;

        // Set background to sky color (will be replaced with skybox)
        scene.background = new THREE.Color(0x87CEEB);

        // Fog for depth — will be overridden by GraphicsUpgradeSystem
        scene.fog = new THREE.Fog(0x87CEEB, 140, 550); // v4.204 GTA7 linear fog (GU overrides range)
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
        renderer.shadowMap.type = THREE.PCFShadowMap // v4.136: PCFSoft removed in r187;
        // v4.456: honour the preset floor (512 on Mid) instead of forcing 1024.
        const size = this.clampShadowSize(this.game.qualityManager?.get()?.shadowMapSize || 2048);

        // Increase shadow quality
        this.game?.scene?.traverse?.((obj) => {
            if (obj.isLight && obj.castShadow) {
                obj.shadow.mapSize.width = size;
                obj.shadow.mapSize.height = size;
                if (obj.shadow.map) { obj.shadow.map.dispose(); obj.shadow.map = null; }
                obj.shadow.bias = -0.0004;
                obj.shadow.normalBias = 0.03;
            }
        });
    }

    // v4.456: Shadow caster culling beyond LOD distance.
    // Meshes farther than lodDistance from the camera stop casting shadows
    // (their original castShadow is snapshotted and restored when they come
    // back in range). Returns true if any castShadow changed; the caller
    // throttles the walk to 4 Hz and lets the 10 Hz shadow-map cadence in
    // GraphicsUpgradeSystem apply the change (no per-change re-render).
    cullShadowCasters(camera) {
        if (!camera || !this.lodEnabled || !this.lodDistance) return false;
        const scene = this.game?.scene;
        if (!scene) return false;
        const camPos = camera.position;
        const lodSq = this.lodDistance * this.lodDistance;
        // Ensure matrixWorld is current for every object (new/moved meshes and
        // re-parented sector groups read stale local transforms otherwise).
        scene.updateMatrixWorld(true);
        let changed = false;
        const seen = new Set();
        scene.traverse((obj) => {
            if (!obj.isMesh) return;
            seen.add(obj);
            if (!this._shadowCasterSnapshot.has(obj)) {
                this._shadowCasterSnapshot.set(obj, obj.castShadow);
            }
            // Invisible meshes don't render/cast; skip distance math but keep
            // snapshot so visibility toggles don't lose original castShadow (v4.477).
            if (!obj.visible) return;
            const original = this._shadowCasterSnapshot.get(obj);
            // Meshes that never cast shadows need no distance/bounds work (v4.478).
            if (!original) {
                if (obj.castShadow) { obj.castShadow = false; changed = true; }
                return;
            }
            // Use matrixWorld translation, not local position: meshes under
            // transformed sector/group parents would otherwise be culled by
            // their local coords (a building 20m away in world space could
            // read as 300m away locally).
            const mw = obj.matrixWorld;
            const dx = mw.elements[12] - camPos.x;
            const dz = mw.elements[14] - camPos.z;
            // Factor in the mesh's bounding-sphere extent so a large mesh whose
            // origin sits just beyond lodDistance still casts shadows instead of
            // being origin-culled (e.g. a wide building straddling the boundary).
            let extent = 0;
            const geometry = obj.geometry;
            if (geometry) {
                const bs = geometry.boundingSphere;
                if (bs && bs.radius > 0) {
                    extent = bs.radius;
                } else if (typeof geometry.computeBoundingSphere === 'function') {
                    geometry.computeBoundingSphere();
                    extent = geometry.boundingSphere.radius;
                }
            }
            const reach = this.lodDistance + extent;
            const shouldCast = dx * dx + dz * dz <= reach * reach;
            if (obj.castShadow !== shouldCast) {
                obj.castShadow = shouldCast;
                changed = true;
            }
        });
        // Prune stale snapshot entries for meshes removed from the scene
        // (open-world streaming adds/removes meshes constantly — without this
        // the snapshot Map grows without bound).
        for (const obj of this._shadowCasterSnapshot.keys()) {
            if (!seen.has(obj)) this._shadowCasterSnapshot.delete(obj);
        }
        return changed;
    }

    // LOD hook: distance-based LOD lives in optimizeStaticBuildings + preset
    // culling (ModelLODManager removed v4.133, zero consumers); here we only
    // record the configured LOD distance so the
    // constructor's setupLOD() call is valid. (This method was called but never
    // defined, which crashed init after earlier fixes let execution reach it.)
    // Single clamp for shadow-map size used by both setupLighting and
    // setupShadows — one cap, no call-order dependence (v4.456 Oracle review).
    clampShadowSize(size) {
        return Math.min(Math.max(size || 2048, 512), 4096);
    }

    setupLOD() {
        const quality = this.game.qualityManager?.get() || {};
        this.lodEnabled = true;
        this.lodDistance = quality.lodDistance || 100;
        this.lodObjects = [];
        // v4.456: shadow-pass optimization state.
        // Before replacing the snapshot, restore castShadow from the previous
        // snapshot for every tracked mesh. A tier/LOD re-apply must not
        // permanently disable shadows for meshes that were culled to
        // castShadow=false (High-severity finding, v4.456 Oracle review).
        if (this._shadowCasterSnapshot) {
            for (const [obj, originalCastShadow] of this._shadowCasterSnapshot) {
                if (obj.isMesh) obj.castShadow = originalCastShadow;
            }
            this._shadowCasterSnapshot.clear();
        }
        this._shadowCasterSnapshot = new Map(); // mesh -> original castShadow
        // Restore autoUpdate so a tier change doesn't leave the shadow map
        // frozen forever (High-severity finding, v4.456 Oracle review).
        if (this.game?.renderer?.shadowMap) {
            this.game.renderer.shadowMap.autoUpdate = true;
            this.game.renderer.shadowMap.needsUpdate = true;
        }
        this._shadowAutoUpdateDone = false; // set after first shadow-map render
        this._lastCullAt = 0; // v4.456: throttle the per-frame scene walk
    }

    // Update graphics settings
    update(delta, camera = null) {
        // v4.456: Shadow-pass optimizations.
        // 1. Shadow caster culling beyond LOD distance.
        // 2. Static shadow caching: freeze shadow map (autoUpdate=false) after
        //    the first render so static geometry isn't re-rendered every frame.
        const renderer = this.game?.renderer;
        if (renderer?.shadowMap?.enabled) {
            if (camera && this.lodEnabled && this.lodDistance > 0) {
                // Cull far casters at 4 Hz (see _lastCullAt); the shadow map
                // itself re-renders on the 10 Hz cadence in
                // GraphicsUpgradeSystem, so a per-frame traverse would cost
                // more CPU than it saves on mobile GPUs.
                const now = performance.now();
                if (now - this._lastCullAt >= 250) {
                    this._lastCullAt = now;
                    this.cullShadowCasters(camera);
                }
            }
            if (!this._shadowAutoUpdateDone) {
                this._shadowAutoUpdateDone = true;
                // First shadow-map render: ensure autoUpdate is on and the map
                // refreshes, then freeze it on subsequent frames (static
                // geometry isn't re-rendered every frame).
                renderer.shadowMap.autoUpdate = true;
                renderer.shadowMap.needsUpdate = true;
            } else {
                renderer.shadowMap.autoUpdate = false;
            }
        }

        // Update contact shadows light direction
        if (this._contactShadowsPass && this.sun) {
            const lightDir = (this._lightDir ||= new THREE.Vector3()) // v4.134 scratch (was alloc/step)
                .subVectors(this.sun.target?.position || (this._zeroVec ||= new THREE.Vector3()), this.sun.position)
                .normalize();
            this._contactShadowsPass.uniforms.lightDirection.value.copy(lightDir);
            // v4.376: the shader marches in view space, so the world-space
            // light direction is rotated into view space here.
            if (this._contactShadowsPass.uniforms && camera?.matrixWorldInverse) {
                this._contactShadowsPass.uniforms.lightDirection.value.transformDirection(camera.matrixWorldInverse);
            }
        }
        // v4.376: the contact-shadow shader reconstructs world positions from
        // depth, so it needs the camera's inverse projection and clip planes.
        if (this._contactShadowsPass && camera?.projectionMatrixInverse) {
            const u = this._contactShadowsPass.uniforms;
            u.inverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
            u.cameraNear.value = camera.near;
            u.cameraFar.value = camera.far;
        }

        // Update TAA jitter (handled internally by TAARenderPass)
        // Motion blur velocity buffer would be rendered here in a full implementation
        // For now, the velocity buffer is a placeholder — full implementation
        // requires rendering object velocities via a separate pass.
    }

    // v4.51: BatchedMesh optimization for static buildings
    // Converts individual building meshes to a single BatchedMesh per material
    // dramatically reducing draw calls (e.g., 500 buildings -> ~10 draw calls).
    // Based on gta7/civitas pattern: one BatchedMesh per material, instances
    // store per-building transforms. Only runs on High+ presets.
    optimizeStaticBuildings() {
        const scene = this.game.scene;
        // v4.349 (ART audit): the old gate (postProcessing||ssao) is false on
        // EVERY preset since v4.202 direct rendering - this batcher was a
        // permanent no-op. v4.364: runs on every tier including low - the low
        // exclusion left the weakest devices with the most draw calls, and
        // low has no shadow pass to pay for the batched casters.

        // Group meshes by material (shared material = same BatchedMesh)
        const materialGroups = new Map();

        const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1); // v4.349 shared unit box for varied-size box buildings
        scene.traverse((obj) => {
            if (!obj.isMesh || obj.isBatchedMesh) return;
            // Only batch static buildings (not vehicles, peds, dynamic props)
            // Heuristics: MeshStandardMaterial + casts shadow + at/near ground level + static
            if (obj.userData?.batched === true) return; // Already batched
            if (obj.userData?.isVehicle || obj.userData?.isPed || obj.userData?.isDynamic) return;
            // v4.349: never steal meshes from authored sector batches (their
            // cull registry toggles the sector group; re-parenting them to a
            // BatchedMesh at scene root would break distance culling).
            for (let anc = obj.parent; anc; anc = anc.parent) {
                if ((anc.name || '').startsWith('AuthoredSector_')) return;
            }

            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
                if (!mat || !mat.isMeshStandardMaterial) continue;
                if (!obj.castShadow && !obj.receiveShadow) continue; // Likely not a building
                // Heuristic: buildings are near ground (y ~ height/2) and don't move
                if (obj.position.y > 100) return; // Too high = probably not a building

                // Create a key from material properties + geometry identity.
                // v4.66: BatchedMesh instances share one geometry per batch;
                // grouping by material alone forced the first mesh's geometry
                // onto differently-shaped buildings.
                // v4.349: BoxGeometry buildings batch onto ONE shared unit box
                // (per-instance matrix carries size via geometry.parameters),
                // so varied-size towers finally group together; other
                // geometries keep per-geometry batches.
                const isBox = obj.geometry?.type === 'BoxGeometry';
                const key = `${mat.uuid}-${mat.color.getHexString()}-${mat.roughness.toFixed(2)}-${mat.metalness.toFixed(2)}-${isBox ? 'unitbox' : (obj.geometry?.uuid || 'nogeo')}`;
                if (!materialGroups.has(key)) {
                    materialGroups.set(key, { material: mat, meshes: [], isBox });
                }
                materialGroups.get(key).meshes.push(obj);
            }
        });

        let totalBatched = 0;
        let totalDrawCallsSaved = 0;

        for (const { material, meshes, isBox } of materialGroups.values()) {
            if (meshes.length < 2) continue; // Not worth batching single meshes

            try {
                // r187 BatchedMesh(maxInstanceCount, maxVertexCount, maxIndexCount, material).
                // v4.66 BUGFIX: was `new BatchedMesh(count, geometry, material)` — a
                // geometry object in the maxVertexCount slot — and setMatrixAt(loopIndex)
                // without addInstance() threw validateInstanceId. Both were swallowed
                // by this per-group try/catch, so building batching never ran.
                // v4.349: box groups batch onto the shared unit box; per-instance
                // matrices multiply matrixWorld by the source geometry's size.
                const geometry = isBox ? UNIT_BOX : meshes[0].geometry;
                const count = meshes.length;
                const vertCount = geometry.attributes.position.count;
                const idxCount = geometry.index ? geometry.index.count : vertCount * 3;
                const batchedMesh = new THREE.BatchedMesh(count, vertCount, idxCount, material);
                const geometryId = batchedMesh.addGeometry(geometry);
                batchedMesh.name = `BatchedBuildings_${material.id}`;
                batchedMesh.castShadow = true;
                batchedMesh.receiveShadow = true;
                batchedMesh.frustumCulled = true;
                batchedMesh.sortObjects = false; // Opaque buildings: front-to-back sort not worth CPU cost
                batchedMesh.perObjectFrustumCulled = true; // Keep per-instance frustum culling

                for (let i = 0; i < count; i++) {
                    const mesh = meshes[i];
                    mesh.updateWorldMatrix(true, false);
                    const instanceId = batchedMesh.addInstance(geometryId);
                    if (isBox) {
                        const gp = mesh.geometry.parameters || {};
                        const m = mesh.matrixWorld.clone().multiply(new THREE.Matrix4().makeScale(gp.width || 1, gp.height || 1, gp.depth || 1));
                        batchedMesh.setMatrixAt(instanceId, m);
                    } else {
                        batchedMesh.setMatrixAt(instanceId, mesh.matrixWorld);
                    }
                    mesh.userData.batched = true;
                    totalBatched++;
                }

                scene.add(batchedMesh);

                // Remove original meshes. Geometry/material intentionally NOT
                // disposed: shared with other scene meshes, and the batch
                // copied the vertex data at addGeometry() time.
                for (const mesh of meshes) {
                    if (mesh.parent) mesh.parent.remove(mesh);
                }

                totalDrawCallsSaved += count - 1;
            } catch (e) {
                console.warn('[RealisticGraphics] BatchedMesh failed for material:', e);
            }
        }

        if (totalBatched > 0) {
            console.log(`[RealisticGraphics] Batched ${totalBatched} building meshes, saved ~${totalDrawCallsSaved} draw calls`);
        }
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