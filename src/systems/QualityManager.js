// Quality Manager for Singapore Streets
// Auto-detects device capability and applies low/mid/high presets

const STORAGE_KEY = 'singapore-streets-quality';

// v4.93: pure brightness parse (persisted sg-brightness; slider range 0.5..1.5)
export function parseBrightness(v) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? Math.max(0.5, Math.min(1.5, n)) : 1.0;
}

export class QualityManager {
  static PRESETS = {
    // v4.17: mobile presets lock 30 FPS following GTA: San Andreas —
    // Definitive Edition mobile (Video Games Deluxe caps at 30 with
    // dynamic internal resolution). Ultra stays 60 (desktop-class);
    // the FPS slider (30-60) optionally raises the cap, like the
    // classic mobile port's frame-limiter-off 60.
    low: {
      dpr: 1,
      shadows: false,
      shadowMapSize: 1024,
      antialias: false,
      pbr: false,
      particles: false,
      postProcessing: false,
      ssao: false,
      fog: true,
      fpsCap: 30,
      aniso: 2,
      lodDistance: 50,
      systems: ['core','world','player'],
      maxDrawCalls: 100
    },
    mid: {
      dpr: 1.5,
      shadows: true,
      shadowMapSize: 512, // v4.456: Mid tier shadow map 1024 -> 512 to cut shadow-pass cost (was 1024)
      antialias: true,
      pbr: true,
      particles: true,
      // v4.454: cinematic post-processing on Mid (the default auto-detected
      // tier for most phones) — bloom + contact shadows + half-res GTAO give
      // a visible console-grade quality jump to the majority of players.
      // All passes are try/catch-wrapped and degrade gracefully; users who
      // need max perf can drop to Low. SSR stays off on mobile (see
      // RealisticGraphics.setupPostProcessing line ~461).
      postProcessing: true,
      ssao: false,
      fog: true,
      fpsCap: 30,
      aniso: 4,
      lodDistance: 100,
      systems: ['core','world','player','jobs','combat'],
      maxDrawCalls: 250
    },
    high: {
      dpr: 2, // v4.198 GTA7-exact quality tiers: low 1 / medium 1.5 / high 2
      shadows: true,
      shadowMapSize: 2048, // v4.364: 1024 -> 2048 (4.4cm texels in the 90m box); governor sheds it back if a device pins at the res floor
      antialias: true,
      pbr: true,
      particles: true,
      // v4.202 GTA7-exact graphics: direct rendering, NO post chain on any
      // tier (GTA7 has no EffectComposer). Dynamic-res governor still sheds
      // DPR first to maintain 30 FPS.
      // v4.364: producer decision to light up the already-implemented chain
      // (bloom, SSR, GTAO, contact shadows, TAA, volumetric fog) on high/ultra
      // for a visible quality jump; low/mid stay direct. Dropping back to mid
      // is the user-facing way to disable it.
      postProcessing: true,
      ssao: false,
      fog: true,
      fpsCap: 30,
      aniso: 8,
      lodDistance: 200,
      systems: 'all',
      maxDrawCalls: 500
    },
    // Desktop-class preset (never auto-selected on mobile): 4K shadows.
    // v4.202: direct-rendered like every GTA7 tier (no post chain).
    // v4.364: post chain enabled (see the high-tier note).
    ultra: {
      dpr: 2,
      shadows: true,
      shadowMapSize: 4096,
      antialias: true,
      pbr: true,
      particles: true,
      postProcessing: true,
      ssao: false,
      fog: true,
      fpsCap: 60,
      aniso: 16,
      lodDistance: 200,
      systems: 'all',
      maxDrawCalls: 500
    }
  };

  constructor(game) {
    this.game = game;
    this._onPresetChange = null; // Callback for post-preset-apply hooks (e.g., volumetric fog)
    this._shadowsOverride = null; // v4.81: SettingsOverlay shadows force-off (null = preset wins)
    this._fpsCapOverride = null; // v4.81: SettingsOverlay fps cap override (null = preset wins)
    this._vsyncOverride = null; // v4.140: SettingsOverlay vsync override (null = on)
    const saved = this.loadQuality();
    // v4.24: ?q=low|mid|high|ultra URL override (svrljig-style quick quality
    // switch for weak devices/testing) wins over the persisted choice.
    let urlQ = null;
    try { urlQ = QualityManager.qualityFromUrl(window.location?.search || ''); } catch (e) { /* ignore */ }
    this.quality = urlQ || (saved ? saved : this.detectQuality());
    this.preset = { ...QualityManager.PRESETS[this.quality] };
    // 4K-mobile lift: on high-DPR (>=2.5) 6+ core phones, render at (near)
    // native panel resolution instead of the 1.5x cap (which rendered at
    // ~46% of native width/axis on 520-dpi panels). The dynamic-res scaler
    // in GraphicsUpgradeSystem sheds DPR if fps drops below 50.
    try {
      const dprNow = window.devicePixelRatio || 1;
      if (this.quality === 'high' && dprNow >= 2.5 && (navigator.hardwareConcurrency || 4) >= 6) {
        this.preset.dpr = Math.min(dprNow, 2); // v4.198 GTA7 high-tier cap is 2 (governor still sheds under load)
      }
    } catch (e) { /* ignore */ }
    this._loadDrawDistance();
    try { this.brightness = parseBrightness(localStorage.getItem('sg-brightness')); } catch (e) { this.brightness = 1.0; } // v4.93 persisted
    this.applyPreset();
    this.createUI();
  }

  // v4.19: persisted Draw Distance (SA mobile setting parity). Applied
  // over the preset clone in constructor and on every setQuality().
  _loadDrawDistance() {
    try {
      const dd = parseFloat(localStorage.getItem('sg-draw-distance'));
      if (dd >= 50 && dd <= 300) this.preset.lodDistance = dd;
    } catch (e) { /* ignore */ }
  }

  // Pure: extract a validated quality tier from a query string (?q= / ?quality=).
  static qualityFromUrl(search) {
    try {
      const q = new URLSearchParams(search || '').get('q') || new URLSearchParams(search || '').get('quality');
      return QualityManager.PRESETS[q] ? q : null;
    } catch (e) { return null; }
  }

  loadQuality() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && QualityManager.PRESETS[saved]) {
        console.log('[QualityManager] Loaded quality from localStorage:', saved);
        return saved;
      }
    } catch (e) {
      console.warn('[QualityManager] localStorage unavailable:', e);
    }
    return null;
  }

  saveQuality(level) {
    try {
      localStorage.setItem(STORAGE_KEY, level);
      console.log('[QualityManager] Saved quality to localStorage:', level);
    } catch (e) {
      console.warn('[QualityManager] Failed to save quality:', e);
    }
  }

  detectQuality() {
    const hasMemory = typeof navigator.deviceMemory === 'number';
    const ram = hasMemory ? navigator.deviceMemory : 4;
    const cores = navigator.hardwareConcurrency || 4;
    const dpr = window.devicePixelRatio || 1;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isLowEnd = ram < 3 || cores <= 4 || (isMobile && dpr < 2);

    // WebGL capabilities
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    const supportsWebGL2 = !!gl;

    if (!supportsWebGL2 || ram < 2) return 'low';
    if (isLowEnd) return 'mid';
    // v4.335 perf: phones default to 'mid' (DPR 1.5, LOD 100) unless clearly
    // flagship-class - 'high' (DPR 2, LOD 200) measured ~1.4k draw calls at
    // spawn and janks on midrange GPUs sharing the device with other apps.
    // Manual Settings choice / ?q= override still wins (constructor order).
    if (isMobile && !(cores >= 8 && ram >= 8)) return 'mid';
    return 'high';
  }

  applyPreset() {
    const preset = this.preset;
    const renderer = this.game.renderer;

    // Pixel ratio. v4.94: capped at 1600px internal width (1920px on
    // ssao/ultra), mirroring GraphicsUpgradeSystem._applyResScale —
    // previously the cap only applied inside the governor, so boot and
    // preset switches ran uncapped (e.g. DPR-lifted 3.25) until it stepped.
    {
      // v4.344: tiered width caps - the old flat 1600px cap collapsed
      // mid (DPR 1.5) and high (DPR 2) to the same effective resolution
      // on typical phones (~1.48x), so High looked like Mid and Mid
      // like Low once the governor shed. Caps now scale with tier.
      const capPx = (this.quality === 'high' || this.quality === 'ultra') ? 2560 : this.quality === 'mid' ? 1600 : 1024;
      const cap = capPx / (window.innerWidth || 1280);
      renderer.setPixelRatio(Math.max(0.5, Math.min(preset.dpr, window.devicePixelRatio, cap)));
    }

    // v4.75: keep post-processing buffers matched to the new pixel ratio.
    // Without this, composer RTs kept the previous preset's size until
    // the auto-res governor next ticked (stretched/blurry post output
    // after a preset switch on High+). Guarded: during QM construction
    // realisticGraphics does not exist yet.
    try { this.game?.realisticGraphics?.syncComposer?.(); } catch (e) { /* ignore */ }

    // v4.81: fps cap override (SettingsOverlay slider was saved but never
    // applied; animate() reads get().fpsCap). Always re-derive from tier
    // so clearing the override restores the preset value.
    preset.fpsCap = this._fpsCapOverride != null ? this._fpsCapOverride : (QualityManager.PRESETS[this.quality]?.fpsCap ?? preset.fpsCap);
    // v4.140: vsync override (animate() reads get().vsync; off = present at
    // display refresh, sim stays fixed-step). Default on for all tiers.
    preset.vsync = this._vsyncOverride != null ? this._vsyncOverride : true;

    // Shadows. v4.78: snapshot cast/receive flags before disabling so a
    // later shadows-on preset can restore them (previously the traverse
    // disable was permanent — shadows never came back without restart).
    const effectiveShadows = this._shadowsOverride !== null && this._shadowsOverride !== undefined ? this._shadowsOverride : preset.shadows;
    renderer.shadowMap.enabled = effectiveShadows;
    if (!effectiveShadows) {
      if (!this._shadowFlags) this._shadowFlags = new Map();
      this.game?.scene?.traverse?.(obj => {
        if (obj.isMesh && (obj.castShadow || obj.receiveShadow) && !this._shadowFlags.has(obj)) {
          this._shadowFlags.set(obj, { cast: !!obj.castShadow, recv: !!obj.receiveShadow });
        }
        if (obj.castShadow) obj.castShadow = false;
        if (obj.receiveShadow) obj.receiveShadow = false;
      });
    } else if (this._shadowFlags) {
      for (const [obj, f] of this._shadowFlags) { obj.castShadow = f.cast; obj.receiveShadow = f.recv; }
    }

    // Shadow map size follows the preset (was construction-time only in
    // GraphicsUpgradeSystem._normalizeLights).
    try {
      const sun = this.game?.graphicsUpgrade?.sun;
      const size = preset.shadowMapSize;
      if (sun?.shadow && size && (sun.shadow.mapSize.x !== size || sun.shadow.mapSize.y !== size)) {
        sun.shadow.mapSize.set(size, size);
        if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      }
    } catch (e) { /* ignore */ }

    // PBR materials. v4.78: snapshot metalness/roughness before the
    // downgrade so returning to a PBR preset restores them (previously
    // permanent one-way flattening of every standard material).
    if (!preset.pbr) {
      if (!this._pbrSnapshot) this._pbrSnapshot = new Map();
      this.game?.scene?.traverse?.(obj => {
        if (obj.material && obj.material.isMeshStandardMaterial) {
          if (!this._pbrSnapshot.has(obj.material)) {
            this._pbrSnapshot.set(obj.material, { metalness: obj.material.metalness, roughness: obj.material.roughness });
          }
          obj.material.metalness = 0;
          obj.material.roughness = 0.9;
        }
      });
    } else if (this._pbrSnapshot) {
      for (const [mat, v] of this._pbrSnapshot) { mat.metalness = v.metalness; mat.roughness = v.roughness; }
    }

    // v4.79: preset.particles gates the particle systems (declared per
    // preset but previously never consumed). Guarded: particleEffects
    // does not exist during QM construction (SingaporeGame applies the
    // initial preset right after creating the system).
    try { this.game?.particleEffects?.setEnabled?.(!!preset.particles); } catch (e) { /* ignore */ }

    // Callback for post-preset-apply hooks (e.g., volumetric fog setup)
    if (this._onPresetChange) {
      try { this._onPresetChange(preset); } catch (e) { console.warn('[QualityManager] onPresetChange callback failed:', e); }
    }

    console.log('[QualityManager] Applied preset:', this.quality, preset);
  }

  setPresetChangeCallback(cb) {
    this._onPresetChange = cb;
  }

  // v4.81: SettingsOverlay overrides. shadows: only force-off is honoured
  // (persisted default true is indistinguishable from explicit-on, so
  // true clears the override and the preset wins). fpsCap: clamped 30..60.
  // v4.92: shared draw-distance setter (QM pill menu + SettingsOverlay).
  setDrawDistance(val) {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return;
    const clamped = Math.max(50, Math.min(300, n));
    this.preset.lodDistance = clamped;
    try { localStorage.setItem('sg-draw-distance', String(clamped)); } catch (err) { /* ignore */ }
  }

  setOverrides(overrides = {}) {
    if ('shadows' in overrides) this._shadowsOverride = overrides.shadows === false ? false : null;
    if ('fpsCap' in overrides) {
      const n = Math.round(Number(overrides.fpsCap));
      this._fpsCapOverride = Number.isFinite(n) ? Math.max(30, Math.min(60, n)) : null;
    }
    if ('vsync' in overrides) this._vsyncOverride = !!overrides.vsync; // v4.140
    this.applyPreset();
  }

  applyBrightness() {
    if (this.game && this.game.renderer) {
      this.game.renderer.toneMappingExposure = this.brightness;
    }
  }

  createUI() {
    // v4.43: single pill toggle (label = current tier) left of the stats
    // HUD — measured overlap audit: the old 32px round button sat ON the
    // separate indicator text, both over the stats panel (900x400 rects).
    const btn = document.createElement('button');
    btn.id = 'quality-toggle';
    btn.textContent = `⚙ ${this.quality.toUpperCase()}`;
    btn.style.cssText = `
      position: fixed; top: calc(14px + env(safe-area-inset-top)); right: calc(232px + env(safe-area-inset-right)); z-index: 1000;
      background: linear-gradient(180deg, rgba(30,44,62,.92), rgba(8,14,24,.92)); color: #eef4fb; border: 1px solid rgba(255,255,255,.24); box-shadow: 0 6px 18px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,255,255,.12);
      min-height: 48px; padding: 0 14px; border-radius: 10px;
      font-size: 13px; font-weight: 700; cursor: pointer;
    `;
    btn.addEventListener('click', () => this.showMenu()); // v4.186
    document.body.appendChild(btn);
  }

  showMenu() {
    let menu = document.getElementById('quality-menu');
    if (menu) { menu.remove(); this.game?.resume?.(); return; }

    menu = document.createElement('div');
    menu.id = 'quality-menu';
    menu.className = 'ss-panel';
    menu.style.cssText = `
      position: fixed; top: 50px; right: 10px; z-index: 1001;
      background: rgba(6,12,20,0.96); color: #eef4fb; padding: 16px;
      border: 1px solid rgba(255,255,255,.18); border-top: 3px solid #8fd0ff;
      border-radius: 10px; box-shadow: 0 16px 40px rgba(0,0,0,0.5);
      font-family: Arial, Helvetica, sans-serif; font-size: 13px; min-width: 220px;
    `;

    const auto = this.detectQuality();
    const daySec = Math.round((this.game.graphicsUpgrade?._dayLengthMs || 720000) / 1000);
    let resPct = 100;
    try { const rs = parseFloat(localStorage.getItem('sg-res-scale')); if (rs >= 0.5 && rs <= 1.5) resPct = Math.round(rs * 100); } catch (e) { /* ignore */ }
    menu.innerHTML = `
      <div style="font-weight: bold; margin-bottom: 8px;">Graphics Quality</div>
      <button data-quality="low" style="width:100%; margin:2px 0; padding:10px 12px; background:${this.quality==='low'?'#8fd0ff':'rgba(255,255,255,.06)'}; color:${this.quality==='low'?'#06121f':'#eef4fb'}; font-weight:${this.quality==='low'?'800':'600'}; border:1px solid rgba(255,255,255,.14); border-radius:8px; cursor:pointer">Low</button>
      <button data-quality="mid" style="width:100%; margin:2px 0; padding:10px 12px; background:${this.quality==='mid'?'#8fd0ff':'rgba(255,255,255,.06)'}; color:${this.quality==='mid'?'#06121f':'#eef4fb'}; font-weight:${this.quality==='mid'?'800':'600'}; border:1px solid rgba(255,255,255,.14); border-radius:8px; cursor:pointer">Medium</button>
      <button data-quality="high" style="width:100%; margin:2px 0; padding:10px 12px; background:${this.quality==='high'?'#8fd0ff':'rgba(255,255,255,.06)'}; color:${this.quality==='high'?'#06121f':'#eef4fb'}; font-weight:${this.quality==='high'?'800':'600'}; border:1px solid rgba(255,255,255,.14); border-radius:8px; cursor:pointer">High</button>
      <div style="margin:10px 0 4px; font-size:12px;">Brightness</div>
      <input id="quality-brightness" type="range" min="0.5" max="1.5" step="0.05" value="${this.brightness||1}" style="width:100%">
      <div style="margin:10px 0 4px; font-size:12px;">FPS Cap <span id="fps-value">${this.preset.fpsCap}</span></div>
      <input id="quality-fps" type="range" min="30" max="60" step="5" value="${this.preset.fpsCap}" style="width:100%">
      <div style="margin:10px 0 4px; font-size:12px;">Draw Distance <span id="draw-value">${this.preset.lodDistance||200}m</span></div>
      <input id="quality-draw" type="range" min="50" max="300" step="10" value="${this.preset.lodDistance||200}" style="width:100%">
      <div style="margin:10px 0 4px; font-size:12px;">Day Length <span id="day-value">${daySec}s</span></div>
      <input id="quality-day" type="range" min="60" max="1800" step="60" value="${daySec}" style="width:100%">
      <div style="margin:10px 0 4px; font-size:12px;">Resolution <span id="res-value">${resPct}%</span></div>
      <input id="quality-res" type="range" min="50" max="150" step="5" value="${resPct}" style="width:100%">
      <button id="quality-auto-reset" style="width:100%; margin:8px 0 2px; padding:10px 12px; background:rgba(255,255,255,.1); color:#eef4fb; border:1px solid rgba(255,255,255,.16); border-radius:8px; cursor:pointer">Reset to Auto</button>
      <div style="font-size:11px; margin-top:8px; opacity:0.7;">Auto-detected: ${auto}</div>
    `;

    menu.querySelectorAll('button[data-quality]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setQuality(btn.dataset.quality);
        menu.remove(); this.game?.resume?.();
      });
    });

    const brightnessInput = menu.querySelector('#quality-brightness');
    brightnessInput.addEventListener('input', (e) => { // v4.186
      this.brightness = parseBrightness(e.target.value);
      this.applyBrightness();
      try { localStorage.setItem('sg-brightness', String(this.brightness)); } catch (err) { /* ignore */ } // v4.93 persist
    });

    const fpsInput = menu.querySelector('#quality-fps');
    const fpsValue = menu.querySelector('#fps-value');
    let _fpsDebounce = null;
    fpsInput.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      fpsValue.textContent = val;
      // v4.92: route through setOverrides (direct preset.fpsCap writes were
      // clobbered by applyPreset re-derive and lost on restart)
      clearTimeout(_fpsDebounce);
      _fpsDebounce = setTimeout(() => this.setOverrides({ fpsCap: val }), 150);
    });

    // v4.19: Draw Distance slider (SA mobile setting) — live-scales the
    // authored/prop streaming cull radii via preset.lodDistance.
    const drawInput = menu.querySelector('#quality-draw');
    if (drawInput) {
      drawInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value);
        this.setDrawDistance(val); // v4.92: shared with SettingsOverlay slider
        const dv = menu.querySelector('#draw-value');
        if (dv) dv.textContent = val + 'm';
      });
    }

    // v4.27: Day Length slider (gta7 options pattern) -> GraphicsUpgrade.setDayLength
    const dayInput = menu.querySelector('#quality-day');
    if (dayInput) {
      let _dayDebounce = null;
      dayInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value);
        const dv = menu.querySelector('#day-value');
        if (dv) dv.textContent = val + 's';
        clearTimeout(_dayDebounce);
        _dayDebounce = setTimeout(() => this.game.graphicsUpgrade?.setDayLength?.(val), 150); // v4.92 debounce (was per-tick persist)
      });
    }

    // v4.45: Resolution slider (SA-mobile settings parity) -> persisted render scale
    const resInput = menu.querySelector('#quality-res');
    if (resInput) {
      let _resDebounce = null;
      resInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value);
        const rv = menu.querySelector('#res-value');
        if (rv) rv.textContent = val + '%';
        clearTimeout(_resDebounce);
        _resDebounce = setTimeout(() => this.game.setRenderScale?.(val / 100), 150); // v4.92 debounce (was per-tick composer resize)
      });
    }

    menu.querySelector('#quality-auto-reset').addEventListener('click', () => { // v4.186
      try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem('sg-draw-distance'); localStorage.removeItem('sg-brightness'); } catch(e){}
      this.quality = this.detectQuality();
      this.preset = { ...QualityManager.PRESETS[this.quality] };
      this._shadowsOverride = null; this._fpsCapOverride = null; // v4.92: auto-reset clears overrides too
      this.brightness = 1.0; // v4.93: auto-reset clears persisted brightness too
      this.applyPreset();
      this.updateIndicator();
      menu.remove(); this.game?.resume?.();
    });

    // Close on outside click
    // v4.346 fix: ARROW handler (was `function closeMenu` - `this` bound to
    // document, so this.game.resume threw on every click and, throwing
    // before removeEventListener, repeated forever). Arrow keeps QM `this`.
    setTimeout(() => {
      const closeMenu = (e) => {
        if (!menu.contains(e.target) && e.target.id !== 'quality-toggle') {
          menu.remove(); this.game?.resume?.();
          document.removeEventListener('click', closeMenu);
        }
      };
      document.addEventListener('click', closeMenu);
    }, 0);

    this.game?.pause?.();
    document.body.appendChild(menu);
  }

  get() {
    return this.preset;
  }

  setQuality(level) {
    if (!QualityManager.PRESETS[level]) return;
    this.quality = level;
    // Clone the preset so per-user changes never mutate the shared defaults.
    this.preset = { ...QualityManager.PRESETS[level] };
    this._loadDrawDistance();
    this.applyPreset();
    this.saveQuality(level);
    this.updateIndicator();
  }

  // Per-frame hook called by SingaporeGame.animateStep. This method did not
  // exist, so every frame threw "update is not a function" before render.
  // Adaptive: if sustained FPS is well below the preset cap, step quality down
  // a level (at most once every 5s, never below 'low'). Never auto-upgrades.
  update(delta) {
    if (!delta || delta <= 0) return;
    this._fpsFrames = (this._fpsFrames || 0) + 1;
    this._fpsTime = (this._fpsTime || 0) + delta;
    if (this._fpsTime < 2) return;
    const fps = this._fpsFrames / this._fpsTime;
    this._fpsFrames = 0;
    this._fpsTime = 0;
    this._lastFps = fps;
    const now = performance.now();
    if (this._lastDowngradeAt && now - this._lastDowngradeAt < 5000) return;
    const target = this.preset?.fpsCap || 60;
    if (fps >= target * 0.55) return;
    const order = ['low', 'mid', 'high', 'ultra'];
    const idx = order.indexOf(this.quality);
    if (idx > 0) {
      this._lastDowngradeAt = now;
      try { this.setQuality(order[idx - 1]); } catch (e) { console.warn('[QualityManager] adaptive downgrade failed:', e); }
    }
  }

  destroy() {
    document.getElementById('quality-toggle')?.remove();
    document.getElementById('quality-toggle')?.remove();
    document.getElementById('quality-menu')?.remove();
  }

  updateIndicator() {
    const btn = document.getElementById('quality-toggle');
    if (btn) btn.textContent = `⚙ ${this.quality.toUpperCase()}`;
  }
}
