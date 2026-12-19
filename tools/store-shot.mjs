// Passsive store-shot capture for Singapore Streets (Phase 6 Gate 5).
// Why passive: tools/headless-qa.mjs stalls on this device after its
// poll battery — the renderer saturates llvmpipe during the async GLB
// load wave and CDP evaluates/input sends time out silently. The proven
// pattern (console-probe.mjs 45s capture) is: navigate, wait with NO
// evaluates, then one captureScreenshot. Gameplay runs behind the title
// overlay (SingaporeGame hides #loading when ready), so one cheap DOM
// evaluate after the wait reveals the HUD, opens a panel if asked, and
// the shot is taken immediately.
// Usage: npm run build && node tools/store-shot.mjs [--out=png] [--query='?q=low&t=10.5']
//   [--wait=45000] [--size=800,450] [--panel=phone|sgdata|turfclub|burglary|dates|activities] [--teleport=x,y,z,h]
// Env: PROBE_PORT (server, default 8907), CHROME_BIN.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_BIN || '/data/data/com.termux/files/home/.cache/ms-playwright/chromium_headless_shell-1255/chrome-linux/headless_shell';
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const OUT = arg('out', '/data/data/com.termux/files/usr/tmp/opencode/store-shot.png');
const QUERY = arg('query', '?q=low&t=10.5');
const WAIT = parseInt(arg('wait', '45000'), 10);
const SIZE = arg('size', '800,450');
const PANEL = arg('panel', '');
const TELEPORT = arg('teleport', '');
const CDP_PORT = 10000 + (Date.now() % 20000);
const HTTP_PORT = parseInt(process.env.PROBE_PORT || '8907', 10);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.webp': 'image/webp' };

const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    let file = path.join(ROOT, 'dist', p);
    if (!existsSync(file)) {
      const alt = path.join(ROOT, p);
      if (existsSync(alt)) file = alt; else { res.writeHead(404); return res.end('nf'); }
    }
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise(r => server.listen(HTTP_PORT, r));

const chrome = spawn(CHROME, [
  '--remote-debugging-address=127.0.0.1', `--remote-debugging-port=${CDP_PORT}`,
  '--no-sandbox', '--disable-dev-shm-usage', '--ignore-gpu-blocklist',
  '--use-angle=gles-egl', '--enable-unsafe-swiftshader',
  `--user-data-dir=/data/data/com.termux/files/usr/tmp/opencode/store-shot-profile-${Date.now()}`,
  `--window-size=${SIZE}`, 'about:blank',
], { stdio: 'ignore' });

async function waitJson(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) { /* retry */ }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('CDP endpoint never came up: ' + url);
}
const targets = await waitJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
const page = targets.find(t => t.type === 'page') || targets[0];
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let seq = 0; const pending = new Map(); const findings = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.consoleAPICalled' || m.method === 'Runtime.exceptionThrown') findings.push(m.method);
};
const send = (method, params = {}) => new Promise(res => {
  const id = ++seq;
  const timer = setTimeout(() => { if (pending.delete(id)) res({ timeout: true }); }, 60000);
  pending.set(id, (m) => { clearTimeout(timer); res(m); });
  ws.send(JSON.stringify({ id, method, params }));
});

await send('Page.enable');
await send('Runtime.enable');
const url = `http://127.0.0.1:${HTTP_PORT}/${QUERY}`;
console.log('NAV', url, 'wait', WAIT);
await send('Page.navigate', { url });
await new Promise(r => setTimeout(r, WAIT));

// One cheap evaluate: reveal gameplay (title overlay hides itself when
// the game is ready; force it), apply optional teleport/panel, pause
// so the renderer releases the main thread for the capture.
const evalExpr = `(() => { const g = window.__game; const notes = [];
  try { const l = document.getElementById('loading'); if (l) { l.classList.add('intro-done'); l.style.display = 'none'; } notes.push('title-hidden'); } catch (e) {}
  if (!g) return 'no-game ' + notes.join(',');
  ${TELEPORT ? `try { const [x,y,z,h,yaw] = ${JSON.stringify(TELEPORT)}.split(',').map(Number); g.player.position.set(x,y,z); g.player.rotation.y = (yaw === undefined ? 0 : yaw); g.graphicsUpgrade?.setTimeOfDay?.(h); g.scene?.updateMatrixWorld?.(true); notes.push('teleported'); } catch (e) { notes.push('tp-err:'+e.message); }` : ''}
  ${PANEL === 'sgdata' ? `try { const v = window.__game?.gtaVI; if (v) { v._renderSGData(); if (v.phonePanel) v.phonePanel.style.display = 'block'; notes.push('sgdata-open'); } } catch (e) { notes.push('sg-err:'+e.message); }` : ''}
  ${PANEL === 'phone' ? `try { const v = window.__game?.gtaVI; if (v?.phonePanel) { v.phonePanel.style.display = 'block'; notes.push('phone-open'); } } catch (e) { notes.push('ph-err:'+e.message); }` : ''}
  ${PANEL === 'turfclub' ? `try { const x = window.__game?.gtaExpansion; if (x) { x.enterShop('turfclub'); notes.push('turfclub-open'); } } catch (e) { notes.push('tc-err:'+e.message); }` : ''}
  ${PANEL === 'burglary' ? `try { const g = window.__game; const x = g?.gtaExpansion; if (g && x) { if (g.graphicsUpgrade) g.graphicsUpgrade._lastNightF = 1; x.enterShop('burglary'); notes.push('burglary-open'); } } catch (e) { notes.push('bg-err:'+e.message); }` : ''}
  ${PANEL === 'dates' ? `try { const v = window.__game?.gtaVI; if (v) { v._renderDates(); notes.push('dates-open'); } } catch (e) { notes.push('dt-err:'+e.message); }` : ''}
  ${PANEL === 'activities' ? `try { const v = window.__game?.gtaVI; if (v) { v._renderActivities(); if (v.phonePanel) v.phonePanel.style.display = 'block'; notes.push('activities-open'); } } catch (e) { notes.push('ac-err:'+e.message); }` : ''}
  return 'ok ' + notes.join(','); })()`;
const ev = await send('Runtime.evaluate', { expression: evalExpr, returnByValue: true });
console.log('EVAL:', JSON.stringify(ev.result?.result?.value ?? ev).slice(0, 300));
// Teleport needs the loop alive ~1s for the camera lerp (rate 3.5/s in
// CharacterController.updateCamera) to settle; pause only after settle
// so captureScreenshot gets the settled frame on a quiet main thread.
await new Promise(r => setTimeout(r, TELEPORT ? 4000 : 1200));
const pev = await send('Runtime.evaluate', {
  expression: `(() => { const g = window.__game; try { g?.pause?.(); return 'paused'; } catch (e) { return 'pause-err:' + e.message; } })()`,
  returnByValue: true,
});
console.log('PAUSE:', JSON.stringify(pev.result?.result?.value ?? pev).slice(0, 120));
await new Promise(r => setTimeout(r, 1200));

const shot = await send('Page.captureScreenshot', { format: 'png', timeout: 90000 });
if (shot.result?.data) {
  await writeFile(OUT, Buffer.from(shot.result.data, 'base64'));
  console.log('SCREENSHOT saved', OUT);
} else console.log('SCREENSHOT failed:', JSON.stringify(shot).slice(0, 200));
ws.close(); chrome.kill('SIGKILL'); server.close();
process.exit(0);
