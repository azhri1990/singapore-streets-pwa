#!/usr/bin/env node
// Device benchmark harness - collect real hardware FPS numbers with no adb.
//
// Why this works: on Android every app shares the loopback interface, so the
// phone's own Chrome (hardware GPU) can open http://127.0.0.1:<port> served by
// Termux. We serve dist/ and inject a tiny watcher into index.html: whenever
// the game writes 'sg-benchmark-stats' to localStorage (the Graphics ->
// Benchmark button already does that), the JSON is POSTed back here and saved.
//
// Usage: node tools/device-bench.mjs [--port=8766] [--no-open]
// Then on the phone: open the printed URL, play, tap Benchmark in
// phone -> Graphics, and the stats land in tools/device-bench-result.json.

import http from 'node:http';
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const args = process.argv.slice(2);
const outFile = join(root, 'tools', args.find((a) => a.startsWith('--out='))?.split('=')[1] || 'device-bench-result.json');
const port = Number((args.find((a) => a.startsWith('--port=')) || '--port=8766').split('=')[1]);
const shouldOpen = !args.includes('--no-open');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm',
};

// Watcher: reports every new benchmark JSON to the Termux server. Keeps working
// if the page is reloaded (the game restores its saved stats too).
// With ?autobench=1 it also runs the benchmark by itself: dismisses the age
// gate, waits for the game, drives forward for ~25 s with synthetic key events,
// then posts getPerfStats(). Every stage is posted so Termux can trace it.
// Served as an EXTERNAL script because the page's CSP (script-src 'self')
// blocks inline scripts.
const WATCHER_JS = `(function () {
  var last = '';
  function send(v, tag) {
    if (!v || v === last) return;
    last = v;
    fetch('/bench', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: v })
      .then(function (r) { return r.text(); })
      .then(function (t) { console.log('[device-bench]', tag || 'sent', t); })
      .catch(function (e) { console.log('[device-bench] send failed:', e && e.message); });
  }
  setInterval(function () {
    try { send(localStorage.getItem('sg-benchmark-stats'), 'localStorage'); } catch (e) {}
  }, 1000);
  function stage(name, extra) {
    try { fetch('/bench', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ stage: name }, extra || {})) }); } catch (e) {}
  }
  if (/[?&]autobench=1/.test(location.search)) {
    stage('armed', { ua: navigator.userAgent });
    var wakeLock = null;
    function keepAwake() {
      try {
        if (navigator.wakeLock && !wakeLock) {
          navigator.wakeLock.request('screen').then(function (w) {
            wakeLock = w; stage('wake-lock');
            w.addEventListener('release', function () { wakeLock = null; });
          }).catch(function (e) { stage('wake-lock-failed', { error: String(e && e.message || e) }); });
        }
      } catch (e) {}
    }
    keepAwake();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') keepAwake();
    });
    var t0 = Date.now();
    var gateClicked = false;
    (function tick() {
      var gate = document.getElementById('confirm-18');
      if (!gateClicked && gate) { try { gate.click(); gateClicked = true; stage('age-gate-dismissed'); } catch (e) {} }
      var g = window.__game;
      if (!g || !g.getPerfStats) {
        if (Date.now() - t0 > 180000) { stage('timeout-no-game'); return; }
        return setTimeout(tick, 1000);
      }
      stage('game-found', { quality: g.qualityManager && g.qualityManager.quality });
      try { if (g.player && !g.player.isInVehicle) { g.player.tryEnterVehicle(); stage('vehicle-attempt', { inVehicle: !!(g.player && g.player.isInVehicle) }); } } catch (e) {}
      var kd = function (code) { window.dispatchEvent(new KeyboardEvent('keydown', { code: code, key: code.replace('Key','').toLowerCase(), bubbles: true })); };
      var ku = function (code) { window.dispatchEvent(new KeyboardEvent('keyup', { code: code, key: code.replace('Key','').toLowerCase(), bubbles: true })); };
      // Chrome throttles rAF for hidden tabs / sleeping screens. Wait until the
      // page is visible AND the frame times are real (not a throttle plateau)
      // before measuring; give up and report rather than lie.
      var settleT0 = Date.now();
      var lastStage = 0;
      (function waitSettled() {
        keepAwake();
        var hidden = document.visibilityState !== 'visible';
        var s = null;
        try { s = g.getPerfStats(); } catch (e) {}
        var throttled = !s || s.samples < 20 || (s.fps || 0) < 15 || (s.p50Ms || 0) > 100;
        if (hidden || throttled) {
          if (Date.now() - settleT0 > 600000) { stage('settle-timeout', { hidden: hidden, samples: s && s.samples, p50: s && s.p50Ms, fps: s && s.fps, wake: !!wakeLock }); return; }
          if (Date.now() - lastStage > 10000) { lastStage = Date.now(); stage('waiting-settled', { hidden: hidden, samples: s && s.samples, p50: s && s.p50Ms, fps: s && s.fps, wake: !!wakeLock }); }
          return setTimeout(waitSettled, 2500);
        }
        stage('settled', { p50: s.p50Ms, fps: s.fps, wake: !!wakeLock });
        // Drive 25 s (throttle + gentle steering), then sample.
        kd('KeyW'); stage('driving');
        var steer = setInterval(function () { kd(Math.random() < 0.5 ? 'KeyA' : 'KeyD'); setTimeout(function () { ku('KeyA'); ku('KeyD'); }, 900); }, 2500);
        setTimeout(function () {
          clearInterval(steer); ku('KeyW'); ku('KeyA'); ku('KeyD');
          setTimeout(function () {
            try {
              var s2 = g.getPerfStats();
              s2.visibility = document.visibilityState;
              s2.wakeLock = !!wakeLock;
              s2.ua = navigator.userAgent;
              send(JSON.stringify(s2), 'autobench');
              stage('done', { fps: s2.fps, calls: s2.calls, p50: s2.p50Ms, wake: !!wakeLock });
            } catch (e) { stage('stats-failed', { error: String(e && e.message || e) }); }
          }, 800);
        }, 25000);
      })();
    })();
  }
  console.log('[device-bench] watcher armed - tap Benchmark in Graphics to report');
})();
`;

const server = http.createServer((req, res) => {
  // The game page (browser or APK WebView) posts from a different origin.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  if (req.method === 'POST' && req.url === '/bench') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 64 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body); // validate before saving
        if (parsed.stage) {
          console.log(`STAGE ${parsed.stage}${parsed.fps !== undefined ? ` fps=${parsed.fps} calls=${parsed.calls}` : ''}${parsed.error ? ` error=${parsed.error}` : ''}`);
        } else {
          const record = { receivedAt: new Date().toISOString(), ...parsed };
          writeFileSync(outFile, JSON.stringify(record, null, 2));
          // Append-only history: thermal throttling shows as fps falling and
          // hitch counts rising across successive reports from one play session.
          appendFileSync(outFile.replace(/\.json$/, '.history.jsonl'), JSON.stringify(record) + '\n');
          console.log(`BENCH RECEIVED ${record.receivedAt} fps=${parsed.fps} avg=${parsed.avgMs}ms p95=${parsed.p95Ms}ms calls=${parsed.calls} quality=${parsed.quality}`);
        }
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end(parsed.stage ? 'stage noted' : 'saved to ' + outFile);
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end('bad JSON');
      }
    });
    return;
  }
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/__device-bench.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    res.end(WATCHER_JS);
    return;
  }
  let file = join(dist, urlPath === '/' ? 'index.html' : urlPath);
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
  let data = readFileSync(file);
  if (file.endsWith('index.html')) data = Buffer.from(data.toString('utf8').replace('</body>', '<script src="/__device-bench.js"></script></body>'));
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(data);
});

server.listen(port, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${port}/index.html`;
  console.log(`device-bench: serving dist/ at ${url}`);
  console.log(`watching for benchmark POSTs -> ${outFile}`);
  if (shouldOpen) {
    execFile('termux-open-url', [url], (e) => {
      if (e) console.log('could not open browser automatically:', e.message);
      else console.log('opened in the phone browser');
    });
  }
  console.log('on the phone: play, then tap Benchmark (phone -> Graphics). Ctrl-C here when done.');
});
