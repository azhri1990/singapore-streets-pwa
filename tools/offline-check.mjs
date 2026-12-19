// Offline regression check for Singapore Streets: proves the PWA boots
// from its service-worker cache with the network cut. Load-bearing since
// iOS is PWA-only (no App Store wrapper), so offline is the only iOS
// distribution guarantee.
//
// Flow: serve dist/ -> boot online -> reload online once (so every asset
// request is intercepted and runtime-cached by the SW) -> assert the SW is
// controlling -> disable the HTTP cache -> emulate offline -> reload ->
// assert the game boots, responses came from the SW, and nothing failed.
//
// Usage: npm run build && node tools/offline-check.mjs [url] [--boot-timeout=150]
// Env: CHROME_BIN overrides the Chromium binary path.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_BIN || '/data/data/com.termux/files/home/.cache/ms-playwright/chromium_headless_shell-1255/chrome-linux/headless_shell';
const URL_ARG = process.argv.find(a => a.startsWith('http')) || `http://127.0.0.1:${process.env.PROBE_PORT || '8907'}/`;
const BOOT_TIMEOUT = parseInt((process.argv.find(a => a.startsWith('--boot-timeout=')) || '').split('=')[1] || '150', 10);
const CDP_PORT = 10000 + (Date.now() % 20000);
const PROFILE_DIR = `/data/data/com.termux/files/usr/tmp/opencode/offline-profile-${Date.now()}`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.webp': 'image/webp' };

const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const file = path.join(ROOT, 'dist', p);
    if (!existsSync(file)) { res.writeHead(404); return res.end('nf'); }
    const data = await readFile(file);
    // The app intentionally skips SW registration on localhost (dev cache
    // protection) and this check must run on localhost to be a secure
    // context over plain HTTP. Neutralize only that guard in the served
    // copy; everything else is the shipped pwa.js.
    if (p === '/pwa.js') {
      const src = String(data);
      const guard = /location\.hostname !== '127\.0\.0\.1' && location\.hostname !== 'localhost'/;
      if (!guard.test(src)) {
        console.error('FAIL: pwa.js localhost guard text changed - update tools/offline-check.mjs');
        res.writeHead(500);
        return res.end('pwa guard moved');
      }
      res.writeHead(200, { 'Content-Type': MIME['.js'] });
      return res.end(src.replace(guard, 'true'));
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
const PROBE_PORT = parseInt(process.env.PROBE_PORT || '8907', 10);
// Loopback only: never expose repo files to the LAN while the check runs.
await new Promise(r => server.listen(PROBE_PORT, '127.0.0.1', r));

const chrome = spawn(CHROME, [
  '--remote-debugging-address=127.0.0.1', `--remote-debugging-port=${CDP_PORT}`,
  '--no-sandbox', '--disable-dev-shm-usage', '--ignore-gpu-blocklist',
  '--use-angle=gles-egl', '--enable-unsafe-swiftshader',
  `--user-data-dir=${PROFILE_DIR}`,
  '--window-size=300,500', 'about:blank',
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

let seq = 0; const pending = new Map(); const exceptions = [];
let phase = 'online';
let offlineNetFails = 0;
let offlineSwServed = 0;
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    exceptions.push(String(d?.exception?.description || d?.text || '').slice(0, 200));
  } else if (m.method === 'Network.loadingFailed' && phase === 'offline') {
    offlineNetFails++;
  } else if (m.method === 'Network.responseReceived' && phase === 'offline' && m.params.response.fromServiceWorker) {
    offlineSwServed++;
  }
};
const send = (method, params = {}) => new Promise(res => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');

async function evaluate(expression, awaitPromise = false) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
  return res.result?.result?.value;
}

// Ready means the game hid #loading (SingaporeGame does that after setup),
// not merely that window.__game exists (assigned in the constructor).
async function waitForBoot(label) {
  const deadline = Date.now() + BOOT_TIMEOUT * 1000;
  while (Date.now() < deadline) {
    const v = await evaluate(`(() => ({
      game: !!window.__game,
      loadingHidden: document.getElementById('loading')?.style.display === 'none',
      title: document.title,
    }))()`);
    if (v && v.game && v.loadingHidden) return v;
    await new Promise(r => setTimeout(r, 2000));
  }
  console.error(`FAIL: ${label} did not boot within ${BOOT_TIMEOUT}s`);
  return null;
}

let ok = true;
// The watchdog covers three boots (online x2 + offline). Scale it with the
// boot timeout instead of a fixed 9 min so a loaded device that is merely
// slow is not reported as an offline regression.
const watchdog = setTimeout(() => {
  console.error('FAIL: overall timeout');
  chrome.kill();
  server.close();
  process.exit(2);
}, BOOT_TIMEOUT * 3 * 1000 + 60000);
watchdog.unref?.();

function cleanup() {
  try { chrome.kill(); } catch (e) { /* ignore */ }
  try { server.close(); } catch (e) { /* ignore */ }
  try { rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}

await send('Page.navigate', { url: URL_ARG });
const first = await waitForBoot('first online load');
console.log('online boot 1:', first ? JSON.stringify(first) : 'TIMEOUT');
if (!first) ok = false;

// Poll instead of awaiting serviceWorker.ready: ready never resolves when
// no registration exists, and this page is already very busy under llvmpipe.
let sw = 'none';
const swDeadline = Date.now() + 60000;
while (Date.now() < swDeadline) {
  const regs = await evaluate(`navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(r => r.length) : Promise.resolve(-1)`, true);
  const active = await evaluate(`!!navigator.serviceWorker.controller`);
  if (regs > 0 && active) { sw = `registered(${regs}) controller=yes`; break; }
  sw = `registered(${regs ?? '?'}) controller=${active ? 'yes' : 'no'}`;
  await new Promise(r => setTimeout(r, 2000));
}
console.log('service worker:', sw);

// Reload online so every asset request is controlled by the SW and cached.
await send('Page.reload');
const second = await waitForBoot('second online load');
console.log('online boot 2:', second ? JSON.stringify(second) : 'TIMEOUT');
if (!second) ok = false;

const controller = await evaluate(`!!navigator.serviceWorker.controller`);
if (!controller) { console.log('FAIL: service worker is not controlling the page'); ok = false; }

// Bypass the HTTP cache so the offline reload can only be served by the SW.
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
phase = 'offline';
console.log('network cut; reloading...');
await send('Page.reload');
const offline = await waitForBoot('offline load');
console.log('offline boot:', offline ? JSON.stringify(offline) : 'TIMEOUT');
if (!offline) ok = false;

console.log(`offline: ${offlineSwServed} responses from the service worker, ${offlineNetFails} failed requests`);
if (offlineSwServed === 0) { console.log('FAIL: no response came from the service worker'); ok = false; }
if (offlineNetFails > 0) { console.log('FAIL: requests failed during the offline phase'); ok = false; }
if (exceptions.length) {
  console.log('runtime exceptions:', exceptions.length);
  for (const e of exceptions.slice(0, 5)) console.log('  -', e);
}

console.log(ok && !exceptions.length ? 'PASS: PWA boots offline from the service worker cache' : 'FAIL: offline boot regression');
clearTimeout(watchdog);
cleanup();
process.exit(ok && !exceptions.length ? 0 : 1);
