// Visibility-cycle repro: boots the built game headless, polls __gameReady,
// then fires hidden->visible visibilitychange cycles and prints the first
// exception stacks. Diagnostic for the on-device RangeError flood seen
// after HOME->refocus (Dec 16 Gate 5 v3 window). Usage: node tools/visibility-repro.mjs
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml' };
const CHROME = process.env.CHROME_BIN || '/data/data/com.termux/files/home/.cache/ms-playwright/chromium_headless_shell-1255/chrome-linux/headless_shell';
const CDP_PORT = 10000 + (Date.now() % 20000);
const HTTP_PORT = parseInt(process.env.PROBE_PORT || '8917', 10);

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
  `--user-data-dir=/data/data/com.termux/files/usr/tmp/opencode/vis-profile-${Date.now()}`,
  '--window-size=800,450', 'about:blank',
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
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    const frames = (d?.stackTrace?.callFrames || []).map(f =>
      `${f.functionName || '(anon)'} @ ${(f.url || '').split('/').pop()}:${f.lineNumber + 1}:${f.columnNumber + 1}`);
    exceptions.push({ text: String(d?.exception?.description || d?.text || '').split('\n')[0], frames });
  }
};
const send = (method, params = {}) => new Promise(res => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true });
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: `http://127.0.0.1:${HTTP_PORT}/?q=low` });

let ready = false;
for (let i = 0; i < 90 && !ready; i++) {
  ready = await evaluate(`window.__gameReady === true`).catch(() => false);
  if (!ready) await sleep(1000);
}
console.log(`gameReady=${ready} after poll, exceptionsBefore=${exceptions.length}`);

const cycle = `(() => {
  const setVis = (h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  setVis(true);
  return document.hidden;
})()`;
const show = `(() => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  document.dispatchEvent(new Event('visibilitychange'));
  return document.hidden;
})()`;

for (let round = 1; round <= 2; round++) {
  const before = exceptions.length;
  await evaluate(cycle);
  await sleep(2500);
  await evaluate(show);
  await sleep(4000);
  console.log(`round ${round}: exceptions ${before} -> ${exceptions.length}`);
}

// Resize cycles: boundResize -> RealisticGraphics.resize() -> dispatch('resize') recursion probe.
for (let round = 1; round <= 3; round++) {
  const before = exceptions.length;
  await evaluate(`window.dispatchEvent(new Event('resize'))`);
  await sleep(2000);
  console.log(`resize round ${round}: exceptions ${before} -> ${exceptions.length}`);
}

const bootErrLen = await evaluate(`(window.__bootErrors || []).length`);
console.log(`__bootErrors.length=${bootErrLen}`);
const seen = new Set();
let shown = 0;
for (const ex of exceptions) {
  const key = ex.frames.slice(0, 4).join('|');
  if (seen.has(key)) continue;
  seen.add(key);
  console.log(`--- EXCEPTION: ${ex.text}`);
  for (const f of ex.frames.slice(0, 40)) console.log(`    ${f}`);
  if (++shown >= 3) break;
}
console.log(`totalExceptions=${exceptions.length} distinctStacksShown=${shown}`);
try { ws.close(); } catch (e) { /* ignore */ }
try { chrome.kill(); } catch (e) { /* ignore */ }
server.close();
process.exit(0);
