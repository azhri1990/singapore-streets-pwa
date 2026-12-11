import * as THREE from 'three';

/**
 * ProceduralTextures — canvas-generated PBR-friendly textures (no external assets).
 * All textures are deterministic (seeded), sRGB, repeat-wrapped, anisotropy 8.
 */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export class ProceduralTextures {
    static _make(size, draw, { repeat = [1, 1], seed = 1, upscale = 1, detail = null } = {}) {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const rng = mulberry32(seed);
        draw(ctx, size, rng);
        // v4.47: ground-class textures render at 2x via smoothed upscale +
        // hi-res speckle detail — close-up texel density without paying
        // 4x per-pixel fBm generation at boot (load stays fast).
        let srcCanvas = canvas;
        if (upscale > 1) {
            const hi = document.createElement('canvas');
            hi.width = hi.height = size * upscale;
            const hctx = hi.getContext('2d');
            hctx.imageSmoothingEnabled = true;
            hctx.drawImage(canvas, 0, 0, hi.width, hi.height);
            if (detail) this._speckle(hctx, hi.width, rng, detail.count, detail.colors, detail.min, detail.max);
            srcCanvas = hi;
        }
        const tex = new THREE.CanvasTexture(srcCanvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeat[0], repeat[1]);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 16;
        tex.needsUpdate = true;
        return tex;
    }

    // Sobel height->normal conversion (wrap-sampled so tiling stays seamless).
    // Cached per source texture; material.normalScale does the strength work.
    static _normalCache = new Map();
    static normalFromTexture(tex, strength = 1.0) {
        if (typeof document === 'undefined' || !tex?.image) return null;
        const key = tex.uuid + ':' + strength;
        if (this._normalCache.has(key)) return this._normalCache.get(key);
        let out = null;
        try {
            const img = tex.image;
            const w = img.width, h = img.height;
            if (!w || !h || w > 1024 || h > 1024) return null;
            const src = document.createElement('canvas');
            src.width = w; src.height = h;
            const sctx = src.getContext('2d');
            sctx.drawImage(img, 0, 0);
            const data = sctx.getImageData(0, 0, w, h).data;
            const heightAt = (x, y) => {
                const xx = ((x % w) + w) % w, yy = ((y % h) + h) % h;
                const i = (yy * w + xx) * 4;
                return (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
            };
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d');
            const imgOut = ctx.createImageData(w, h);
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const dx = (heightAt(x + 1, y) - heightAt(x - 1, y)) * strength;
                    const dy = (heightAt(x, y + 1) - heightAt(x, y - 1)) * strength;
                    let nx = -dx, ny = dy, nz = 1;
                    const len = Math.hypot(nx, ny, nz) || 1;
                    nx /= len; ny /= len; nz /= len;
                    const i = (y * w + x) * 4;
                    imgOut.data[i] = (nx * 0.5 + 0.5) * 255;
                    imgOut.data[i + 1] = (ny * 0.5 + 0.5) * 255;
                    imgOut.data[i + 2] = (nz * 0.5 + 0.5) * 255;
                    imgOut.data[i + 3] = 255;
                }
            }
            ctx.putImageData(imgOut, 0, 0);
            out = new THREE.CanvasTexture(canvas);
            out.wrapS = tex.wrapS; out.wrapT = tex.wrapT;
            out.repeat.copy(tex.repeat);
            out.anisotropy = tex.anisotropy || 16;
            out.colorSpace = THREE.NoColorSpace;
            out.needsUpdate = true;
        } catch (e) { out = null; }
        this._normalCache.set(key, out);
        return out;
    }

    static _speckle(ctx, size, rng, count, colors, w = 2, h = 2) {
        for (let i = 0; i < count; i++) {
            ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
            ctx.fillRect(rng() * size, rng() * size, w, h);
        }
    }

    static asphalt(seed = 11) {
        return this._make(256, (ctx, s, rng) => {
            ctx.fillStyle = '#34373c'; ctx.fillRect(0, 0, s, s);
            // patched repair rectangles
            for (let i = 0; i < 6; i++) {
                ctx.fillStyle = `rgba(20,22,26,${0.10 + rng() * 0.14})`;
                ctx.fillRect(rng() * s, rng() * s, 30 + rng() * 60, 20 + rng() * 40);
            }
            this._speckle(ctx, s, rng, 5200, ['#3d4046', '#2b2e33', '#484c52', '#55585e'], 2, 2);
            // hairline cracks
            ctx.strokeStyle = 'rgba(18,20,24,0.55)'; ctx.lineWidth = 1;
            for (let i = 0; i < 4; i++) {
                ctx.beginPath();
                let x = rng() * s, y = rng() * s;
                ctx.moveTo(x, y);
                for (let j = 0; j < 6; j++) { x += (rng() - 0.5) * 46; y += (rng() - 0.5) * 46; ctx.lineTo(x, y); }
                ctx.stroke();
            }
        }, { seed });
    }

    static road(seed = 23) {
        // Tileable road strip: centre dashes along U, edge lines top/bottom.
        return this._make(256, (ctx, s, rng) => {
            ctx.fillStyle = '#33363b'; ctx.fillRect(0, 0, s, s);
            this._speckle(ctx, s, rng, 4500, ['#3c3f45', '#2a2d31', '#46494f'], 2, 2);
            for (let i = 0; i < 5; i++) {
                ctx.fillStyle = `rgba(15,17,20,${0.10 + rng() * 0.12})`;
                ctx.fillRect(rng() * s, rng() * s, 26 + rng() * 50, 16 + rng() * 30);
            }
            // edge lines
            ctx.fillStyle = 'rgba(240,244,248,0.55)';
            ctx.fillRect(0, 10, s, 5); ctx.fillRect(0, s - 15, s, 5);
            // worn centre dashes (two per tile, gap at seam)
            ctx.fillStyle = 'rgba(247,209,23,0.85)';
            ctx.fillRect(18, s / 2 - 4, 72, 8);
            ctx.fillRect(154, s / 2 - 4, 72, 8);
            // wear: knock out speckles over paint
            ctx.fillStyle = '#33363b';
            for (let i = 0; i < 260; i++) {
                const y = rng() < 0.72 ? s / 2 - 4 + rng() * 8 : (rng() < 0.5 ? 10 + rng() * 5 : s - 15 + rng() * 5);
                ctx.fillRect(rng() * s, y, 2, 2);
            }
        }, { seed });
    }

    // Tileable fractal value noise (FastNoise2-style fBm, periodic lattice so
    // the texture wraps seamlessly at any repeat count).
    static _vnoise(grid, period, x, y) {
        const xi = Math.floor(x), yi = Math.floor(y);
        const xf = x - xi, yf = y - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const at = (xx, yy) => grid[(((yy % period) + period) % period) * period + (((xx % period) + period) % period)];
        const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }

    static _fbm(octaves, x, y) {
        let amp = 0.55, sum = 0, norm = 0;
        for (const o of octaves) {
            sum += amp * this._vnoise(o.grid, o.period, x * o.freq, y * o.freq);
            norm += amp;
            amp *= 0.55;
        }
        return sum / norm;
    }

    static _makeOctaves(rng, periods, size = 256) {
        return periods.map(period => {
            const grid = new Array(period * period);
            for (let i = 0; i < grid.length; i++) grid[i] = rng();
            return { grid, period, freq: period / size };
        });
    }

    // Fractal-noise terrain: olive -> dry-patch ramp driven by 4-octave fBm.
    static terrainNoise(seed = 37) {
        if (typeof document === 'undefined') return this.grass(seed);
        return this._make(512, (ctx, s, rng) => {
            const oct = this._makeOctaves(rng, [4, 8, 16, 32], s);
            const img = ctx.createImageData(s, s);
            const lo = [64, 92, 40], hi = [128, 126, 68], mid = [96, 118, 58];
            for (let y = 0; y < s; y++) {
                for (let x = 0; x < s; x++) {
                    const n = this._fbm(oct, x, y);
                    const grain = (rng() - 0.5) * 14;
                    let r, g, b;
                    if (n < 0.5) {
                        const t = n * 2;
                        r = lo[0] + (mid[0] - lo[0]) * t;
                        g = lo[1] + (mid[1] - lo[1]) * t;
                        b = lo[2] + (mid[2] - lo[2]) * t;
                    } else {
                        const t = (n - 0.5) * 2;
                        r = mid[0] + (hi[0] - mid[0]) * t;
                        g = mid[1] + (hi[1] - mid[1]) * t;
                        b = mid[2] + (hi[2] - mid[2]) * t;
                    }
                    const i = (y * s + x) * 4;
                    img.data[i] = Math.max(0, Math.min(255, r + grain));
                    img.data[i + 1] = Math.max(0, Math.min(255, g + grain));
                    img.data[i + 2] = Math.max(0, Math.min(255, b + grain));
                    img.data[i + 3] = 255;
                }
            }
            ctx.putImageData(img, 0, 0);
            this._speckle(ctx, s, rng, 1600, ['#6d8f3a', '#87a03f', '#4d6d30'], 1, 2);
        }, { seed, upscale: 2, detail: { count: 2600, colors: ['#6d8f3a', '#87a03f', '#4d6d30'], min: 1, max: 2 } });
    }

    // Fractal-noise concrete: grey fBm mottling + expansion joints (tileable).
    static concreteNoise(seed = 43) {
        if (typeof document === 'undefined') return this.concrete(seed);
        return this._make(512, (ctx, s, rng) => {
            const oct = this._makeOctaves(rng, [4, 8, 16, 32], s);
            const img = ctx.createImageData(s, s);
            for (let y = 0; y < s; y++) {
                for (let x = 0; x < s; x++) {
                    const n = this._fbm(oct, x, y);
                    const grain = (rng() - 0.5) * 12;
                    const base = 168 + n * 42 + grain;
                    const i = (y * s + x) * 4;
                    img.data[i] = Math.max(0, Math.min(255, base));
                    img.data[i + 1] = Math.max(0, Math.min(255, base + 3));
                    img.data[i + 2] = Math.max(0, Math.min(255, base + 7));
                    img.data[i + 3] = 255;
                }
            }
            ctx.putImageData(img, 0, 0);
            this._speckle(ctx, s, rng, 2200, ['rgba(90,94,100,0.5)', 'rgba(220,224,228,0.5)'], 2, 2);
            ctx.strokeStyle = 'rgba(90,94,100,0.65)'; ctx.lineWidth = 2;
            for (let p = 0; p <= s; p += 64) {
                ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, s); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(s, p); ctx.stroke();
            }
        }, { seed, upscale: 2, detail: { count: 2600, colors: ['rgba(90,94,100,0.5)', 'rgba(220,224,228,0.5)'], min: 1, max: 2 } });
    }

    // Fractal-noise road: fBm asphalt base with the usual markings drawn over.
    static roadNoise(seed = 47) {
        if (typeof document === 'undefined') return this.road(seed);
        return this._make(512, (ctx, s, rng) => {
            const oct = this._makeOctaves(rng, [8, 16, 32, 64], s);
            const img = ctx.createImageData(s, s);
            for (let y = 0; y < s; y++) {
                for (let x = 0; x < s; x++) {
                    const n = this._fbm(oct, x, y);
                    const grain = (rng() - 0.5) * 10;
                    const base = 46 + n * 20 + grain;
                    const i = (y * s + x) * 4;
                    img.data[i] = Math.max(0, Math.min(255, base));
                    img.data[i + 1] = Math.max(0, Math.min(255, base + 2));
                    img.data[i + 2] = Math.max(0, Math.min(255, base + 5));
                    img.data[i + 3] = 255;
                }
            }
            ctx.putImageData(img, 0, 0);
            this._speckle(ctx, s, rng, 3200, ['#3c3f45', '#2a2d31', '#46494f'], 2, 2);
            for (let i2 = 0; i2 < 5; i2++) {
                ctx.fillStyle = `rgba(15,17,20,${0.10 + rng() * 0.12})`;
                ctx.fillRect(rng() * s, rng() * s, 26 + rng() * 50, 16 + rng() * 30);
            }
            ctx.fillStyle = 'rgba(240,244,248,0.55)';
            ctx.fillRect(0, 10, s, 5); ctx.fillRect(0, s - 15, s, 5);
            ctx.fillStyle = 'rgba(247,209,23,0.85)';
            ctx.fillRect(18, s / 2 - 4, 72, 8);
            ctx.fillRect(154, s / 2 - 4, 72, 8);
            ctx.fillStyle = '#33363b';
            for (let i2 = 0; i2 < 260; i2++) {
                const y = rng() < 0.72 ? s / 2 - 4 + rng() * 8 : (rng() < 0.5 ? 10 + rng() * 5 : s - 15 + rng() * 5);
                ctx.fillRect(rng() * s, y, 2, 2);
            }
        }, { seed, upscale: 2, detail: { count: 2600, colors: ['#3c3f45', '#2a2d31', '#46494f'], min: 1, max: 2 } });
    }

    // Fractal-noise sand: warm fBm drift over speckle (tileable).
    static sandNoise(seed = 67) {
        if (typeof document === 'undefined') return this.sand(seed);
        return this._make(512, (ctx, s, rng) => {
            const oct = this._makeOctaves(rng, [4, 8, 16, 32], s);
            const img = ctx.createImageData(s, s);
            for (let y = 0; y < s; y++) {
                for (let x = 0; x < s; x++) {
                    const n = this._fbm(oct, x, y);
                    const grain = (rng() - 0.5) * 12;
                    const i = (y * s + x) * 4;
                    img.data[i] = Math.max(0, Math.min(255, 208 + n * 34 + grain));
                    img.data[i + 1] = Math.max(0, Math.min(255, 178 + n * 30 + grain));
                    img.data[i + 2] = Math.max(0, Math.min(255, 112 + n * 34 + grain));
                    img.data[i + 3] = 255;
                }
            }
            ctx.putImageData(img, 0, 0);
            this._speckle(ctx, s, rng, 2600, ['#efd39b', '#d3af6d', '#f4e3b2', '#c6a15c'], 2, 2);
        }, { seed });
    }

    static grass(seed = 31) {
        return this._make(256, (ctx, s, rng) => {
            // Muted olive/dry palette (GTA countryside feel, not toy-bright green)
            ctx.fillStyle = '#4d6d30'; ctx.fillRect(0, 0, s, s);
            for (let i = 0; i < 26; i++) {
                ctx.fillStyle = `rgba(${58 + rng() * 36 | 0},${84 + rng() * 40 | 0},${34 + rng() * 22 | 0},0.35)`;
                ctx.beginPath();
                ctx.ellipse(rng() * s, rng() * s, 14 + rng() * 34, 10 + rng() * 22, rng() * 3, 0, 7);
                ctx.fill();
            }
            // blades
            for (let i = 0; i < 6000; i++) {
                const g = 90 + rng() * 90;
                ctx.fillStyle = `rgb(${g * 0.62 | 0},${g * 0.82 | 0},${g * 0.38 | 0})`;
                ctx.fillRect(rng() * s, rng() * s, 1, 2 + rng() * 2);
            }
            this._speckle(ctx, s, rng, 260, ['#6d8f3a', '#87a03f'], 2, 2);
        }, { seed });
    }

    static concrete(seed = 41) {
        return this._make(256, (ctx, s, rng) => {
            ctx.fillStyle = '#b7bbc0'; ctx.fillRect(0, 0, s, s);
            this._speckle(ctx, s, rng, 3800, ['#c3c7cb', '#a9adb3', '#9ea3a9', '#cfd3d7'], 2, 2);
            for (let i = 0; i < 8; i++) {
                ctx.fillStyle = `rgba(105,108,112,${0.08 + rng() * 0.12})`;
                ctx.beginPath();
                ctx.ellipse(rng() * s, rng() * s, 16 + rng() * 40, 10 + rng() * 24, rng() * 3, 0, 7);
                ctx.fill();
            }
            // pavement expansion joints every 64px
            ctx.strokeStyle = 'rgba(90,94,100,0.65)'; ctx.lineWidth = 2;
            for (let p = 0; p <= s; p += 64) {
                ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, s); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(s, p); ctx.stroke();
            }
        }, { seed });
    }

    static roof(seed = 53) {
        return this._make(512, (ctx, s, rng) => {
            ctx.fillStyle = '#565b61'; ctx.fillRect(0, 0, s, s);
            this._speckle(ctx, s, rng, 3600, ['#60656c', '#4c5056', '#6a6f76'], 2, 2);
            for (let i = 0; i < 10; i++) {
                ctx.fillStyle = `rgba(38,40,44,${0.12 + rng() * 0.15})`;
                ctx.beginPath();
                ctx.ellipse(rng() * s, rng() * s, 12 + rng() * 30, 8 + rng() * 18, rng() * 3, 0, 7);
                ctx.fill();
            }
            ctx.strokeStyle = 'rgba(30,32,36,0.5)'; ctx.lineWidth = 3;
            ctx.strokeRect(4, 4, s - 8, s - 8);
        }, { seed });
    }

    static sand(seed = 61) {
        return this._make(256, (ctx, s, rng) => {
            ctx.fillStyle = '#e3c184'; ctx.fillRect(0, 0, s, s);
            this._speckle(ctx, s, rng, 5200, ['#efd39b', '#d3af6d', '#f4e3b2', '#c6a15c'], 2, 2);
        }, { seed });
    }

    static water(seed = 71) {
        return this._make(256, (ctx, s, rng) => {
            const grad = ctx.createLinearGradient(0, 0, 0, s);
            grad.addColorStop(0, '#2d84ba'); grad.addColorStop(1, '#1d669c');
            ctx.fillStyle = grad; ctx.fillRect(0, 0, s, s);
            // wave lines
            for (let i = 0; i < 34; i++) {
                const y = rng() * s;
                ctx.strokeStyle = `rgba(190,230,255,${0.10 + rng() * 0.22})`;
                ctx.lineWidth = 1 + rng() * 2;
                ctx.beginPath();
                for (let x = 0; x <= s; x += 16) {
                    const yy = y + Math.sin((x / s) * 6.28 * 2 + i) * 3;
                    x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
                }
                ctx.stroke();
            }
            this._speckle(ctx, s, rng, 700, ['rgba(220,245,255,0.5)', 'rgba(140,210,245,0.5)'], 2, 1);
        }, { seed });
    }

    static facade({ base = '#cfc8b8', floors = 14, cols = 8, litRatio = 0.16, seed = 7 } = {}) {
        // Companion emissive canvas: ONLY lit windows (black elsewhere), so
        // materials can glow windows at night without the walls glowing too.
        let emissiveTex = null;
        const tex = this._make(512, (ctx, s, rng) => {
            const eCanvas = document.createElement('canvas');
            eCanvas.width = s; eCanvas.height = s;
            const ectx = eCanvas.getContext('2d');
            ectx.fillStyle = '#000'; ectx.fillRect(0, 0, s, s);
            ctx.fillStyle = base; ctx.fillRect(0, 0, s, s);
            // weather streaks
            for (let i = 0; i < 40; i++) {
                ctx.fillStyle = `rgba(60,58,52,${0.03 + rng() * 0.06})`;
                const x = rng() * s;
                ctx.fillRect(x, rng() * s * 0.4, 2 + rng() * 5, 40 + rng() * 160);
            }
            this._speckle(ctx, s, rng, 2200, ['rgba(0,0,0,0.06)', 'rgba(255,255,255,0.08)'], 2, 2);
            const padX = s * 0.05, padY = s * 0.04;
            const cw = (s - padX * 2) / cols, ch = (s - padY * 2) / floors;
            const darkGlass = ['#182734', '#22384a', '#2c4b61', '#101c26'];
            for (let f = 0; f < floors; f++) {
                for (let cxi = 0; cxi < cols; cxi++) {
                    const x = padX + cxi * cw + cw * 0.18;
                    const y = padY + f * ch + ch * 0.18;
                    const w = cw * 0.64, h = ch * 0.6;
                    if (rng() < litRatio) {
                        const litCol = `rgba(255,${190 + rng() * 40 | 0},110,${0.75 + rng() * 0.25})`;
                        ctx.fillStyle = litCol;
                        ectx.fillStyle = litCol;
                        ectx.fillRect(x, y, w, h);
                    } else {
                        ctx.fillStyle = darkGlass[Math.floor(rng() * darkGlass.length)];
                    }
                    ctx.fillRect(x, y, w, h);
                    // glass highlight diagonal
                    ctx.fillStyle = 'rgba(255,255,255,0.10)';
                    ctx.fillRect(x, y, w, h * 0.3);
                    // occasional AC unit under window
                    if (rng() < 0.16) {
                        ctx.fillStyle = '#d7dbe0';
                        ctx.fillRect(x + w * 0.2, y + h + 2, w * 0.5, 5);
                    }
                }
                // floor slab line
                ctx.fillStyle = 'rgba(0,0,0,0.18)';
                ctx.fillRect(0, padY + (f + 1) * ch - 2, s, 2);
            }
            // ground floor band + entrance
            ctx.fillStyle = 'rgba(0,0,0,0.22)';
            ctx.fillRect(0, s - ch * 1.05, s, ch * 1.05);
            ctx.fillStyle = '#2b3b4a';
            ctx.fillRect(s / 2 - cw * 0.55, s - ch * 1.0, cw * 1.1, ch);
            emissiveTex = new THREE.CanvasTexture(eCanvas);
            emissiveTex.wrapS = THREE.RepeatWrapping;
            emissiveTex.wrapT = THREE.RepeatWrapping;
            emissiveTex.colorSpace = THREE.SRGBColorSpace;
            emissiveTex.anisotropy = 16;
            emissiveTex.needsUpdate = true;
        }, { seed });
        if (emissiveTex) tex.emissiveCanvasTex = emissiveTex;
        return tex;
    }

    static glassCurtain(seed = 97) {
        // Companion emissive canvas: only the lit offices (see facade()).
        let emissiveTex = null;
        const tex = this._make(512, (ctx, s, rng) => {
            const eCanvas = document.createElement('canvas');
            eCanvas.width = s; eCanvas.height = s;
            const ectx = eCanvas.getContext('2d');
            ectx.fillStyle = '#000'; ectx.fillRect(0, 0, s, s);
            const grad = ctx.createLinearGradient(0, 0, 0, s);
            grad.addColorStop(0, '#a8d4ec'); grad.addColorStop(0.5, '#6fa8c8'); grad.addColorStop(1, '#4f83a8');
            ctx.fillStyle = grad; ctx.fillRect(0, 0, s, s);
            // diagonal sky reflections
            ctx.save();
            ctx.translate(s / 2, s / 2); ctx.rotate(-0.5);
            for (let i = 0; i < 14; i++) {
                ctx.fillStyle = `rgba(255,255,255,${0.05 + rng() * 0.10})`;
                ctx.fillRect(-s + rng() * s * 2, -s + rng() * s * 2, 14 + rng() * 40, s * 2);
            }
            ctx.restore();
            // mullions
            ctx.strokeStyle = 'rgba(20,34,46,0.75)'; ctx.lineWidth = 3;
            for (let p = 0; p <= s; p += 42) {
                ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, s); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(s, p); ctx.stroke();
            }
            // a few lit offices
            for (let i = 0; i < 26; i++) {
                const litCol = `rgba(255,214,140,${0.5 + rng() * 0.5})`;
                ctx.fillStyle = litCol;
                const lx = (rng() * 12 | 0) * 42 + 3, ly = (rng() * 12 | 0) * 42 + 3;
                ctx.fillRect(lx, ly, 36, 36);
                ectx.fillStyle = litCol;
                ectx.fillRect(lx, ly, 36, 36);
            }
            emissiveTex = new THREE.CanvasTexture(eCanvas);
            emissiveTex.wrapS = THREE.RepeatWrapping;
            emissiveTex.wrapT = THREE.RepeatWrapping;
            emissiveTex.colorSpace = THREE.SRGBColorSpace;
            emissiveTex.anisotropy = 16;
            emissiveTex.needsUpdate = true;
        }, { seed });
        if (emissiveTex) tex.emissiveCanvasTex = emissiveTex;
        return tex;
    }

    static sky() {
        const canvas = document.createElement('canvas');
        canvas.width = 1024; canvas.height = 512;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, '#245fa8');
        grad.addColorStop(0.42, '#5f9fd2');
        grad.addColorStop(0.68, '#a9d3ec');
        grad.addColorStop(0.86, '#dceef5');
        grad.addColorStop(1, '#f2e3bb');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 1024, 512);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        return tex;
    }
}
