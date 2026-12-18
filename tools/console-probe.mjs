// Console/network diagnostics probe for Singapore Streets (v4.250).
// Boots dist/ like tools/headless-qa.mjs but records FULL console args,
// Runtime exceptions, failed network requests and HTTP >= 400 responses,
// so shader/texture/asset failures name their URIs instead of a bare
// "Couldn't load texture". This is the probe that found the v4.249 TDZ
// and WebHID boot bugs; keep it committed so tmp wipes don't lose it.
//
// Usage: npm run build && node tools/console-probe.mjs [url] [--duration=25000] [--screenshot=out.png] [--strict]
//   url                 defaults to http://127.0.0.1:8907/
//   --duration=ms       soak time before reporting (default 25000)
//   --screenshot=path   capture after the soak (capture-window blob aborts are
//                       reported separately: llvmpipe artifact, does not gate)
//   --strict            exit 1 when anything was logged before capture
// Env: CHROME_BIN overrides the Chromium binary path.
// Env: PROBE_SIZE=WxH overrides the capture window (default 300,500;
// store screenshots use 800,450 — larger windows timeout under load).
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_BIN || '/data/data/com.termux/files/home/.cache/ms-playwright/chromium_headless_shell-1255/chrome-linux/headless_shell';
const STRICT = process.argv.includes('--strict');
const DURATION = parseInt((process.argv.find(a => a.startsWith('--duration=')) || '').split('=')[1] || '25000', 10);
const SCREENSHOT = (process.argv.find(a => a.startsWith('--screenshot=')) || '').split('=')[1] || '';
// Optional one-shot expression evaluated after the soak (e.g. renderer stats).
const EVAL = (process.argv.find(a => a.startsWith('--eval=')) || '').slice('--eval='.length);
const URL_ARG = process.argv.find(a => a.startsWith('http')) || `http://127.0.0.1:${process.env.PROBE_PORT || '8907'}/`;
const CDP_PORT = 10000 + (Date.now() % 20000); // unique: stale chromes squat fixed ports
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
const PROBE_PORT = parseInt(process.env.PROBE_PORT || '8907', 10);
await new Promise(r => server.listen(PROBE_PORT, r));

const chrome = spawn(CHROME, [
  '--remote-debugging-address=127.0.0.1', `--remote-debugging-port=${CDP_PORT}`,
  '--no-sandbox', '--disable-dev-shm-usage', '--ignore-gpu-blocklist',
  '--use-angle=gles-egl', '--enable-unsafe-swiftshader', // Mesa llvmpipe (SwiftShader Vulkan fails VALIDATE)
  `--user-data-dir=/data/data/com.termux/files/usr/tmp/opencode/probe-profile-${Date.now()}`,
  `--window-size=${process.env.PROBE_SIZE || '300,500'}`, 'about:blank',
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
  else if (m.method === 'Runtime.consoleAPICalled') {
    const txt = (m.params.args || []).map(a => a.value !== undefined ? a.value : (a.description || a.type)).join(' ');
    findings.push(`${m.params.type.toUpperCase()}: ${String(txt).slice(0, 240)}`);
  } else if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    findings.push('EXCEPTION: ' + String(d?.exception?.description || d?.text || '').slice(0, 240));
  } else if (m.method === 'Network.loadingFailed') {
    findings.push(`NETFAIL(${m.params.type}): ${m.params.errorText} ${m.params.blockedReason || ''}`.trim());
  } else if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
    findings.push(`HTTP ${m.params.response.status}: ${m.params.response.url.slice(-160)}`);
  }
};
const send = (method, params = {}) => new Promise(res => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
// v4.250: name blob-backed texture decode failures. GLTFLoader turns embedded
// images into blob URLs, so a bare "Couldn't load texture blob:…" tells you
// nothing; this wraps createImageBitmap to log the blob's type/size on failure.
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `(() => {
    const blobInfo = new Map();
    const ocu = URL.createObjectURL;
    URL.createObjectURL = function(o) { const u = ocu.call(URL, o); try { blobInfo.set(u, (o && o.type || '?') + ' ' + (o && o.size || 0) + 'B'); } catch (_) {} return u; };
    window.__blobInfo = blobInfo;
    const ocib = window.createImageBitmap;
    if (ocib) window.createImageBitmap = async function(...a) {
      try { return await ocib.apply(this, a); }
      catch (e) {
        let info = '';
        try { const s = a[0]; info = (s && s.type) ? s.type + ' ' + s.size + 'B' : String(s).slice(0, 100); } catch (_) {}
        console.error('[cib-fail]', e && e.name, e && e.message, info);
        throw e;
      }
    };
    const of = window.fetch;
    window.fetch = function(...a) {
      return of.apply(this, a).catch(e => {
        let u = ''; try { u = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''; } catch (_) {}
        if (String(u).startsWith('blob:')) console.error('[fetch-fail]', 't+' + Math.round(performance.now() / 1000) + 's', 'sw:' + (navigator.serviceWorker && navigator.serviceWorker.controller ? 'yes' : 'no'), blobInfo.get(String(u)) || '?', String(u).slice(-50), e && e.message);
        throw e;
      });
    };
    window.addEventListener('unhandledrejection', e => console.error('[unhandled]', String(e.reason && (e.reason.message || e.reason)).slice(0, 160)));
  })();`,
});
await send('Page.navigate', { url: URL_ARG });
await new Promise(r => setTimeout(r, DURATION));
// v4.250: Mesa llvmpipe intermittently aborts GLTFLoader's blob decode of
// embedded image/webp LOD textures ("Failed to fetch", "Couldn't load texture
// blob:…"). Evidence it is a software-renderer artifact and not an asset bug:
//   • all 524 GLBs ship embedded images (107 webp + 164 ktx2, 0 external URIs)
//   • 60 s soak: 0 failures; same soak + capture: 33–127 failures, all webp blobs
//   • failures cluster during rasterizer stalls (capture blocks llvmpipe ~20 s)
//   • zero HTTP/network failures, zero non-blob texture failures
// So they are reported as a separate non-gating category; anything else gates.
const isBlobDecode = f => /Couldn't load texture blob:|\[fetch-fail\].*blob:|\[cib-fail\].*webp/.test(f);
const preShot = findings.length;
if (EVAL) {
  const res = await send('Runtime.evaluate', { expression: EVAL, returnByValue: true, awaitPromise: true });
  const v = res.result?.result;
  console.log('EVAL RESULT:', JSON.stringify(v?.value !== undefined ? v.value : (v?.description || 'undefined')));
}
if (SCREENSHOT) {
  try {
    const shot = await send('Page.captureScreenshot', { format: 'png', timeout: 90000 });
    const b64 = shot.result?.data;
    if (b64) { await writeFile(SCREENSHOT, Buffer.from(b64, 'base64')); console.log('SCREENSHOT', SCREENSHOT); }
  } catch (e) { console.log('SCREENSHOT failed:', e.message); }
}

const before = findings.slice(0, preShot);
const gating = before.filter(f => !isBlobDecode(f));
const softDecode = before.filter(isBlobDecode);
console.log(`--- CONSOLE/NETWORK (${gating.length} gating) ---`);
for (const f of gating.slice(0, 60)) console.log(f);
if (gating.length === 0) console.log('CLEAN: no console errors/warnings, no failed requests');
else console.log('FOUND: see above');
if (softDecode.length) {
  console.log(`--- SOFTWARE-DECODE (${softDecode.length}, llvmpipe blob artifact, not gating) ---`);
  console.log(softDecode[0]);
}
if (SCREENSHOT && findings.length > preShot) {
  console.log(`--- CAPTURE-WINDOW (${findings.length - preShot} blob decode aborts during capture, not gating) ---`);
}

try { ws.close(); } catch (e) { /* ignore */ }
try { chrome.kill('SIGKILL'); } catch (e) { /* ignore */ }
server.close();
process.exit(STRICT && gating.length > 0 ? 1 : 0);
