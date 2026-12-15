// Visual regression gate: captures title / HUD / phone / SG-data shots
// from the built game (dist/) via headless Chromium (CDP), asserts each
// shot is non-blank, and diffs a 32x18 grid-averaged luminance signature
// against committed baselines in tools/visual-baselines/.
//
// Usage:
//   npm run build && node tools/visual-regression.mjs            (compare)
//   node tools/visual-regression.mjs --update                    (re-baseline)
//   VISUAL_THRESHOLD=25 node tools/visual-regression.mjs         (loosen)
//
// Exit 0 = all shots present, non-blank, within threshold. Exit 1 otherwise.
// Full-frame pixel compare on a live 3D scene is intentionally NOT used;
// grid-averaged signature + threshold catches layout/style regressions
// without flaking on ambient scene motion. Current captures are also
// kept at $TMPDIR/opencode/visual-current/ for eyeballing.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_BIN || '/data/data/com.termux/files/home/.cache/ms-playwright/chromium_headless_shell-1255/chrome-linux/headless_shell';
const BASE_DIR = path.join(ROOT, 'tools', 'visual-baselines');
const CUR_DIR = '/data/data/com.termux/files/usr/tmp/opencode/visual-current';
const UPDATE = process.argv.includes('--update');
const THRESHOLD = Number(process.env.VISUAL_THRESHOLD || 18);
// Animated/live shots (menu video, live 3D HUD) legitimately vary frame
// to frame; static UI shots (phone, SGData) keep the strict threshold.
const SHOT_THRESHOLDS = { title: 30, hud: 30, phone: THRESHOLD, sgdata: THRESHOLD };
// HUD gates only on non-blank + dimensions: its full-frame signature is
// dominated by the live 3D scene (traffic/peds/time), which is
// non-deterministic between runs (observed meanDiff 55). The signature
// is still computed and logged for eyeballing drift.
const DIFF_GATED = new Set(['title', 'phone', 'sgdata']);
const SERVER_PORT = 10000 + (Date.now() % 20000);
const CDP_PORT = 20000 + (Date.now() % 20000);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.css': 'text/css' };

const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  let file = path.join(ROOT, 'dist', p);
  if (!existsSync(file)) { file = path.join(ROOT, p); if (!existsSync(file)) { res.writeHead(404); return res.end('nf'); } }
  try { const data = await readFile(file); res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }); res.end(data); }
  catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise(r => server.listen(SERVER_PORT, r));
await mkdir(BASE_DIR, { recursive: true });
await mkdir(CUR_DIR, { recursive: true });

const WIN_W = process.env.VISUAL_W || 1280;
const WIN_H = process.env.VISUAL_H || 720;
const chrome = spawn(CHROME, ['--remote-debugging-address=127.0.0.1', `--remote-debugging-port=${CDP_PORT}`, '--no-sandbox', '--disable-dev-shm-usage', '--ignore-gpu-blocklist', '--use-angle=gles-egl', '--enable-unsafe-swiftshader', `--user-data-dir=/data/data/com.termux/files/usr/tmp/opencode/vr-profile-${Date.now()}`, `--window-size=${WIN_W},${WIN_H}`, 'about:blank'], { stdio: 'ignore' });
async function waitJson(url, tries = 40) { for (let i = 0; i < tries; i++) { try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) {} await new Promise(r => setTimeout(r, 500)); } throw new Error(url); }
const targets = await waitJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
const page = targets.find(t => t.type === 'page') || targets[0];
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map();
ws.onmessage = (evm) => { const m = JSON.parse(evm.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const CDP_TIMEOUT = Number(process.env.VISUAL_CDP_TIMEOUT || 120000);
const send = (method, params = {}, timeoutMs = CDP_TIMEOUT) => new Promise((res, rej) => {
  const id = ++seq; pending.set(id, res);
  const t = setTimeout(() => { pending.delete(id); rej(new Error(`CDP timeout ${method} after ${timeoutMs}ms`)); }, timeoutMs);
  const orig = pending.get(id);
  pending.set(id, (m) => { clearTimeout(t); orig(m); });
  ws.send(JSON.stringify({ id, method, params }));
});
await send('Page.enable'); await send('Runtime.enable');
const ev = (expression, awaitPromise = false) => send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
const evFast = (expression) => send('Runtime.evaluate', { expression, returnByValue: true }, Number(process.env.VISUAL_POLL_TIMEOUT || 15000));

async function shot(name) {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  if (!s.result?.data) throw new Error(`screenshot failed: ${name}`);
  const buf = Buffer.from(s.result.data, 'base64');
  await writeFile(path.join(CUR_DIR, `${name}.png`), buf);
  return buf;
}

// 32x18 grid-averaged luminance signature + variance (blankness check),
// computed in-page by drawing the PNG to a canvas.
async function signature(pngBuf) {
  const dataUrl = 'data:image/png;base64,' + pngBuf.toString('base64');
  const r = await ev(`(async () => {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = ${JSON.stringify(dataUrl)}; });
    const W = 32, H = 18;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    const grid = []; let sum = 0;
    for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i+1] + d[i+2]) / 3; grid.push(Math.round(l)); sum += l; }
    const mean = sum / grid.length;
    let variance = 0; for (const g of grid) variance += (g - mean) ** 2;
    return { w: img.naturalWidth, h: img.naturalHeight, grid, variance: variance / grid.length };
  })()`, true);
  const v = r.result?.result?.value;
  if (!v) throw new Error('signature evaluate failed');
  return v;
}

const shots = [];
let failures = 0;
try {
  await send('Page.navigate', { url: `http://127.0.0.1:${SERVER_PORT}/` });
  for (let i = 0; i < 10; i++) {
    await new Promise(r => setTimeout(r, 700));
    const st = await evFast(`(() => { const l = document.getElementById('loading'); return l ? getComputedStyle(l).display : 'gone'; })()`).catch(() => null);
    if (st?.result?.result?.value === 'none') break;
  }
  // v4.348: settle the title intro first (skip via pointerdown on #loading,
  // then poll for .intro-done) so the title baseline is the resting frame,
  // not a mid-animation frame that flake-compares later.
  try { await evFast(`(() => { const l = document.getElementById('loading'); if (l) l.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return 'skipped'; })()`); } catch (e) {}
  for (let i = 0; i < 24; i++) {
    const r = await evFast(`(() => document.querySelector('.intro-done') ? 'done' : 'wait')()`).catch(() => null);
    if (r?.result?.result?.value === 'done') break;
    await new Promise(r2 => setTimeout(r2, 250));
  }
  // Pausing the menu video unblocks headless surface capture (swiftshader
  // video presentation can stall Page.captureScreenshot indefinitely).
  try { await evFast(`(() => { document.querySelectorAll('video').forEach(v => { try { v.pause(); } catch (e) {} }); return 'paused'; })()`); } catch (e) {}
  for (let attempt = 1; attempt <= 2; attempt++) {
    try { shots.push(['title', await shot('title')]); break; }
    catch (e) { console.log(`capture title attempt ${attempt} failed: ${String(e).slice(0, 100)}`); if (attempt === 2) failures++; }
  }
  for (let i = 0; i < 24; i++) {
    await new Promise(r => setTimeout(r, 2500));
    const r = await evFast(`(() => window.__gameReady ? 'ready' : 'wait')()`).catch(() => null);
    if (r?.result?.result?.value === 'ready') break;
  }
  await new Promise(r => setTimeout(r, 3000));
  const tryShot = async (name) => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try { shots.push([name, await shot(name)]); return; }
      catch (e) { console.log(`capture ${name} attempt ${attempt} failed: ${String(e).slice(0, 100)}`); if (attempt === 2) failures++; }
    }
  };
  await tryShot('hud');
  try { await ev(`(() => { try { window.__game?.gtaVI?._renderPhoneHome(); } catch (e) {} return 'ok'; })()`); } catch {}
  await new Promise(r => setTimeout(r, 800));
  await tryShot('phone');
  try { await ev(`(() => { try { window.__game?.gtaVI?._renderSGData(); } catch (e) {} return 'ok'; })()`); } catch {}
  await new Promise(r => setTimeout(r, 800));
  await tryShot('sgdata');
  for (const need of ['title', 'hud', 'phone', 'sgdata']) {
    if (!shots.some(([n]) => n === need)) { console.log(`FAIL ${need}: missing capture`); failures++; }
  }

  for (const [name, buf] of shots) {
    let sig;
    try { sig = await signature(buf); } catch (e) { console.log(`FAIL ${name}: signature error ${String(e).slice(0, 120)}`); failures++; continue; }
    const blank = sig.variance < 1;
    const basePath = path.join(BASE_DIR, `${name}.png`);
    if (UPDATE || !existsSync(basePath)) {
      await writeFile(basePath, buf);
      console.log(`${UPDATE ? 'BASELINE' : 'BOOTSTRAP'} ${name}: ${sig.w}x${sig.h}, ${buf.length} B, variance=${sig.variance.toFixed(1)}`);
      if (blank) { console.log(`FAIL ${name}: blank shot`); failures++; }
      continue;
    }
    const baseBuf = await readFile(basePath);
    const baseSig = await signature(baseBuf);
    let diffSum = 0;
    for (let i = 0; i < sig.grid.length; i++) diffSum += Math.abs(sig.grid[i] - baseSig.grid[i]);
    const meanDiff = diffSum / sig.grid.length;
    const shotThreshold = SHOT_THRESHOLDS[name] ?? THRESHOLD;
    const gated = DIFF_GATED.has(name);
    const pass = !blank && sig.w === baseSig.w && sig.h === baseSig.h && (!gated || meanDiff <= shotThreshold);
    console.log(`${pass ? 'PASS' : 'FAIL'} ${name}: ${sig.w}x${sig.h}, variance=${sig.variance.toFixed(1)}, meanDiff=${meanDiff.toFixed(2)} (${gated ? `threshold ${shotThreshold}` : 'info-only, non-blank+dims gate'})`);
    if (!pass) failures++;
  }
} catch (e) {
  console.log('VISUAL ERROR:', String(e).slice(0, 300));
  failures++;
} finally {
  try { ws.close(); } catch {}
  chrome.kill('SIGKILL'); server.close();
}
console.log(failures === 0 ? 'VISUAL: PASS' : `VISUAL: FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
