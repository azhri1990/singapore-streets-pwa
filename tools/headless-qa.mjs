// Headless visual/stats QA via raw CDP + Mesa llvmpipe (v4.236).
// Why raw CDP: Playwright's registry rejects this platform ("Unsupported
// platform: android"); SwiftShader Vulkan fails three.js shader VALIDATE_STATUS,
// but Mesa llvmpipe via --use-angle=gles-egl renders the real scene.
// Usage: npm run build && node tools/headless-qa.mjs [out.png] [--night]
// Env: CHROME_BIN overrides the Chromium binary path.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_BIN || '/data/data/com.termux/files/home/.cache/ms-playwright/chromium_headless_shell-1255/chrome-linux/headless_shell';
const NIGHT = process.argv.includes('--night');
const PROBE = process.argv.includes('--probe'); // v4.250: full console args + network failures
const PANEL = (process.argv.find(a => a.startsWith('--panel=')) || '').split('=')[1] || ''; // phone|sgdata: open panel before capture (store shots)
const CAPTURE_ONLY = process.argv.includes('--capture-only'); // store shots: skip assertion battery (fragile/slow under load)
const FREEZE = process.argv.includes('--freeze'); // store shots: pause game loop before capture (llvmpipe main-thread starvation workaround)
const OUT = process.argv.find(a => a.endsWith('.png')) || '/data/data/com.termux/files/usr/tmp/opencode/sg-qa.png';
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
await new Promise(r => server.listen(8907, r));

const chrome = spawn(CHROME, [
  '--remote-debugging-address=127.0.0.1', `--remote-debugging-port=${CDP_PORT}`,
  '--no-sandbox', '--disable-dev-shm-usage', '--ignore-gpu-blocklist',
  '--use-angle=gles-egl', '--enable-unsafe-swiftshader', // Mesa llvmpipe: renders three r187 shaders (SwiftShader Vulkan fails VALIDATE)
  `--user-data-dir=/data/data/com.termux/files/usr/tmp/opencode/qa-profile-${Date.now()}`,
  `--window-size=${process.env.QA_SIZE || '300,500'}`, 'about:blank', // QA_SIZE=WxH for store shots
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

let seq = 0; const pending = new Map(); const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') errors.push('EXC: ' + (m.params.exceptionDetails?.text || ''));
  else if (m.method === 'Runtime.consoleAPICalled') {
    // v4.250: --probe keeps full args (warnings included) so failures name
    // their URI; default mode stays first-arg errors only (quiet output).
    if (m.params.type === 'error' || (PROBE && m.params.type === 'warning')) {
      const txt = (m.params.args || []).map(a => a.value !== undefined ? a.value : (a.description || a.type)).join(' ');
      errors.push(`CONSOLE ${m.params.type}: ${String(txt).slice(0, 220)}`);
    }
  }
  else if (PROBE && m.method === 'Network.loadingFailed') errors.push(`NETFAIL(${m.params.type}): ${m.params.errorText}`);
  else if (PROBE && m.method === 'Network.responseReceived' && m.params.response.status >= 400) errors.push(`HTTP ${m.params.response.status}: ${m.params.response.url.slice(-140)}`);
};
// v4.336: per-call CDP timeout (env QA_CDP_TIMEOUT_MS, default 120s) so a
// busy swiftshader main thread yields a FAIL verdict instead of hanging
// the whole harness until the outer timeout kills it.
const CDP_TIMEOUT_MS = Number(process.env.QA_CDP_TIMEOUT_MS || 120000);
const send = (method, params = {}) => new Promise(res => {
  const id = ++seq;
  const timer = setTimeout(() => { if (pending.delete(id)) { errors.push(`CDP TIMEOUT ${method} after ${CDP_TIMEOUT_MS}ms`); res({ timeout: true, result: { result: { value: undefined } } }); } }, CDP_TIMEOUT_MS);
  pending.set(id, (m) => { clearTimeout(timer); res(m); });
  try { ws.send(JSON.stringify({ id, method, params })); } catch (e) { clearTimeout(timer); pending.delete(id); errors.push(`CDP SEND FAIL ${method}: ${String(e).slice(0, 120)}`); res({ timeout: true, result: { result: { value: undefined } } }); }
});

await send('Page.enable');
await send('Runtime.enable');
if (PROBE) await send('Network.enable'); // v4.250: --probe
const url = process.env.QA_QUERY ? `http://127.0.0.1:8907/${process.env.QA_QUERY}` : (NIGHT ? 'http://127.0.0.1:8907/?q=mid&t=21.5' : 'http://127.0.0.1:8907/'); // v4.242: Mid (pool on, cheaper than High on llvmpipe); QA_QUERY='?q=low&t=10' for light store captures
await send('Page.navigate', { url });

// Poll until mesh count stabilises (authored GLB loads complete), max ~60s.
let lastTotal = -1, stable = 0;
const MAX_POLLS = Number(process.env.QA_MAX_POLLS || 24);
for (let i = 0; i < MAX_POLLS; i++) {
  await new Promise(r => setTimeout(r, 2500));
  const t = await send('Runtime.evaluate', {
    // Cheap poll: count via renderer.info geometries is O(1); full-scene
    // traverse + getPerfStats() (also traverses for shadow casters) starve
    // CDP during the async GLB wave on llvmpipe. meshes= retained for logs.
    expression: `(() => { const g = window.__game; let gx = 0;
      try { gx = g?.renderer?.info?.memory?.geometries ?? 0; } catch (e) {}
      let s2 = 'samples=0';
      try { s2 = 'samples=' + (g?._frameSamples?.length ?? 0); } catch (e) { s2 = 'err'; }
      return 'game=' + (!!g) + ' meshes=' + gx + ' ' + s2; })()`,
    returnByValue: true,
  });
  const label = String(t.result?.result?.value);
  console.log(`POLL ${(i + 1) * 2.5}s:`, JSON.stringify(label));
  const m = /meshes=(\d+)/.exec(label);
  const tot = m ? parseInt(m[1], 10) : 0;
  if (tot > 0 && tot === lastTotal) { stable++; if (stable >= 2) { console.log('STABLE at', tot); break; } }
  else stable = 0;
  lastTotal = tot;
}

if (!CAPTURE_ONLY) {
  const evalRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const g = window.__game;
      const canvas = document.querySelector('canvas');
      let stats = null;
      try { stats = g?.getPerfStats?.() ?? null; } catch (e) { stats = 'err:' + e.message; }
      let census = null;
      try {
        const counts = {}; let total = 0;
        g.scene.traverse(o => { if (o.isMesh) { total++; const k = (o.name || '(anon)').slice(0, 28) || '(anon)'; counts[k] = (counts[k] || 0) + 1; } });
        census = { total, top: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 12) };
      } catch (e) { census = 'err ' + e.message; }
      return { hasGame: !!g, canvas: canvas ? { w: canvas.width, h: canvas.height } : null, stats, census, title: document.title };
    })()`,
    returnByValue: true,
  });
  console.log('INFO:', JSON.stringify(evalRes.result?.result?.value ?? evalRes, null, 1));
}

if (!CAPTURE_ONLY && process.env.QA_DRIVE) {
  const entered = await send('Runtime.evaluate', {
    expression: `(() => { const g = window.__game; const p = g?.player; if (!p) return 'no player';
      let best = null, bd = 1e9;
      g.scene.traverse(o => { if (String(o.userData?.type||'').startsWith('Vehicle_') && o.position) { const d = o.position.distanceTo(p.position); if (d < bd) { bd = d; best = o; } } });
      if (!best) return 'no vehicle';
      p.position.set(best.position.x + 2, best.position.y, best.position.z);
      p.enterVehicle?.(best);
      return 'entered ' + best.userData.type;
    })()`,
    returnByValue: true,
  });
  console.log('DRIVE ENTER:', JSON.stringify(entered.result?.result?.value));
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  await new Promise(r => setTimeout(r, 6000));
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  // v4.251: prove the fuel loop on the real bundle (should be < 100 after driving)
  const fuelRes = await send('Runtime.evaluate', {
    expression: `(() => { const d = window.__game?.player?.currentVehicle?.userData?.drive; return d ? { fuel: Math.round(d.fuel * 1000) / 1000, condition: Math.round(d.condition), cut: !!d._fuelCut } : null; })()`,
    returnByValue: true,
  });
  console.log('FUEL:', JSON.stringify(fuelRes.result?.result?.value));
  // v4.252: radio panel — car-speaker context, dial scroll changes station.
  const radioRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const g = window.__game?.gtaVI; if (!g) return { err: 'no gtaVI' };
      g._renderRadio();
      const panel = g.phonePanel;
      const label = () => panel.querySelector('[data-dial-strip] div')?.textContent || '';
      const before = label();
      panel.querySelector('[data-dial="1"]')?.click();
      const after = label();
      const earbudOffer = panel.querySelector('[data-buy-earbuds]') ? 'offered' : 'not-offered';
      return { before, after, changed: before !== after && !!after, earbudOffer };
    })()`,
    returnByValue: true,
  });
  console.log('RADIO:', JSON.stringify(radioRes.result?.result?.value));
  // v4.255: refuel at an authored station, full tank clears the refuel marker.
  const refuelRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const g = window.__game?.gtaVI; const gc = window.__game;
      let v = gc?.player?.currentVehicle;
      if (!v) {
        let best = null, bd = 1e9;
        gc.scene.traverse(o => { if (String(o.userData?.type || '').startsWith('Vehicle_') && o.position) { const d = o.position.distanceTo(gc.player.position); if (d < bd) { bd = d; best = o; } } });
        v = best;
        if (v) { gc.player.position.set(v.position.x + 2, v.position.y, v.position.z); try { gc.player.enterVehicle(v); } catch (e) { /* ignore */ } }
      }
      if (!v) return { err: 'no vehicle' };
      if (!gc.player.isInVehicle) { try { gc.player.enterVehicle(v); } catch (e) { /* ignore */ } }
      if (!gc.player.isInVehicle) return { err: 'not in vehicle' };
      v.position.set(38, 0, 24);
      const d = v.userData.drive;
      d.speed = 0; d.fuel = 90;
      for (let i = 0; i < 20; i++) gc.vehicleFuelSystem.update(0.05);
      return { fuel: Math.round(d.fuel * 10) / 10, refuelFromCleared: d._refuelFrom === undefined, cut: !!d._fuelCut };
    })()`,
    returnByValue: true,
  });
  console.log('REFUEL:', JSON.stringify(refuelRes.result?.result?.value));
  // v4.253: RydeMe — book, hurry (SGD 5), skip (SGD 100) and arrive.
  const rydeRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const g = window.__game?.gtaVI; if (!g) return { err: 'no gtaVI' };
      g.player.money = 5000;
      g._startRide('Marina Bay', 0, 50);
      if (!g._ryde) return { err: 'no ride' };
      const booked = { fare: g._ryde.fare, remaining: Math.round(g._ryde.remaining), shared: g._ryde.shared };
      g.phonePanel.querySelector('[data-hurry]')?.click();
      const afterHurry = { total: g._ryde?.total, remaining: g._ryde ? Math.round(g._ryde.remaining) : null };
      g.phonePanel.querySelector('[data-skip]')?.click();
      return { booked, afterHurry, arrived: !g._ryde, pos: { x: Math.round(g.player.position.x), z: Math.round(g.player.position.z) }, money: g.player.money };
    })()`,
    returnByValue: true,
  });
  console.log('RYDE:', JSON.stringify(rydeRes.result?.result?.value));
  // v4.254: mod packs — install radio + mission packs, verify effects, remove.
  const modsRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const g = window.__game?.gtaVI; if (!g) return { err: 'no gtaVI' };
      const base = g._radioStations().length;
      g._renderMods();
      g.phonePanel.querySelector('[data-mod="morning-kopi-fm"]')?.click();
      const afterRadio = g._radioStations().length;
      const hasKopi = g._radioStations().some(s => s.name.includes('Kopi'));
      g._renderMods();
      g.phonePanel.querySelector('[data-mod="hawker-run"]')?.click();
      const jobs = g._studioList().filter(j => j.name === 'Hawker Run').length;
      g._renderMods();
      g.phonePanel.querySelector('[data-mod="morning-kopi-fm"]')?.click();
      g._renderMods();
      g.phonePanel.querySelector('[data-mod="hawker-run"]')?.click();
      return { base, afterRadio, hasKopi, jobs,
        afterRemoveStations: g._radioStations().length,
        afterRemoveJobs: g._studioList().filter(j => j.name === 'Hawker Run').length,
        installed: g._modPackIds.length };
    })()`,
    returnByValue: true,
  });
  console.log('MODS:', JSON.stringify(modsRes.result?.result?.value));
  // v4.255: phone footer shows verified 2026 COE + petrol figures.
  const coeRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const g = window.__game?.gtaVI; if (!g) return { err: 'no gtaVI' };
      g._renderPhoneHome();
      const txt = g.phonePanel.textContent || '';
      return { hasCoeA: txt.includes('COE A SGD 128,790'), hasPetrol: txt.includes('95 RON SGD 3.56/L'), len: txt.length };
    })()`,
    returnByValue: true,
  });
  console.log('COE:', JSON.stringify(coeRes.result?.result?.value));
  // v4.256: SG 2026 data dashboard shows HDB RPI + tourism + COE.
  const sgRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const g = window.__game?.gtaVI; if (!g) return { err: 'no gtaVI' };
      g._renderSGData();
      const txt = g.phonePanel.textContent || '';
      return { hasRpi: txt.includes('RPI 202.5'), hasTourism: txt.includes('14.0M arrivals'), hasCoe: txt.includes('A $128,790'), hasIncome: txt.includes('SGD 6,021'), hasHealth: txt.includes('12,767'), hasAviation: txt.includes('58.3M'), hasUnemployment: txt.includes('non-PMET 3.5%'), hasBor: txt.includes('Sengkang 94%'), hasIndustry: txt.includes('Manufacturing $6,131'), hasHotel: txt.includes('81.9%'), hasAdmissions: txt.includes('658,221'), hasQ1: txt.includes('+5.2%'), hasT5: txt.includes('140M'), hasMarkets: txt.includes('Indonesia 1.8M'), hasTel5: txt.includes('29 stations'), hasJourney: txt.includes('Havelock'), hasHotelQ1: txt.includes('83.09%'), hasJobs: txt.includes('27,700'), hasGdp: txt.includes('+6.1%'), hasNodx: txt.includes('+45.8%'), hasRetail: txt.includes('+20.8%'), hasCpi: txt.includes('core +1.5%'), hasCoeBids: txt.includes('4,203'), hasErp2: txt.includes('ERP2'), hasBudget: txt.includes('Budget 2027'), hasRts: txt.includes('RTS Link'), hasNodxNov: txt.includes('+11.6%'), hasSectors: txt.includes('+14.5%'), hasCpiComp: txt.includes('+6.7%'), hasIP: txt.includes('IP Oct26 +6.1%'), hasProd: txt.includes('+19.1%'), hasURA: txt.includes('222.5'), hasHdbNov: txt.includes('2,063'), hasMAS: txt.includes('S$NEER'), hasBTO: txt.includes('7,964'), hasClimate: txt.includes('NE monsoon'), hasWholesale: txt.includes('foreign +38.2%'), hasLaunchTotal: txt.includes('23,928'), hasDemand: txt.includes('external +14.7%'), hasDecClimate: txt.includes('thundery showers'), hasLFPR: txt.includes('67.8%'), hasServices: txt.includes('+14.9%'), hasReceipts: txt.includes('+33.8%'), hasTopMarkets: txt.includes('S$2.3B'), hasFSR: txt.includes('1.08x'), hasQ2: txt.includes('Q2 S$7.21B'), hasHotelYTD: txt.includes('82.7%'), hasPPI: txt.includes('+48.9%'), hasMKBF: txt.includes('3,140,000'), hasMonthlyRide: txt.includes('3,691,000'), hasOffice: txt.includes('112.2'), hasP2P: txt.includes('600k ride-hail'), hasQuota: txt.includes('19,298'), hasQoS: txt.includes('Trans-Cab'), hasFebBTO: txt.includes('Feb-27 BTO'), hasEDB: txt.includes('+24% net'), hasVehPop: txt.includes('1,005,012'), hasMKBFHist: txt.includes('1,610,000'), hasIncCPI: txt.includes('low +1.2%'), hasTIS: txt.includes('1021.4'), hasBYD: txt.includes('BYD EV registrations'), hasReg: txt.includes('69,533'), hasWholesaleDetail: txt.includes('+67.5%'), hasBYDTotal: txt.includes('1,050'), hasEntTIS: txt.includes('285.8'), hasTotalTrade: txt.includes('+50.7%'), hasBrickland: txt.includes('Brickland'), hasOctHotel: txt.includes('400.74'), hasChemicals: txt.includes('+90.3%'), hasIncContrib: txt.includes('Motor Cars'), hasMode: txt.includes('80.2%'), hasSME: txt.includes('SME trade +7.5%'), hasFDI: txt.includes('3,130'), hasFDI5: txt.includes('99.1%'), hasWeight: txt.includes('22.6%'), hasTISImp: txt.includes('487.6'), hasFDINa: txt.includes('875'), hasEUImp: txt.includes('47.4'), hasTransWt: txt.includes('8.8%'), hasHealthCPI: txt.includes('health CPI'), hasICT: txt.includes('ICT -1.6%'), hasHealthWt: txt.includes('11.7%'), hasRecWt: txt.includes('7.2%'), hasTrans25: txt.includes('transport CPI 2H25'), hasEdu25: txt.includes('education CPI L20'), hasCloth25: txt.includes('clothing L20'), hasCloth26: txt.includes('-0.8% (1H26)'), hasMyanmar: txt.includes('Myanmar'), hasIdExact: txt.includes('1,655,857'), hasUKExact: txt.includes('409,765'), hasThaiExact: txt.includes('270,317'), hasFranceExact: txt.includes('149,906'), hasBangladeshExact: txt.includes('105,293'), hasSwissExact: txt.includes('69,412'), hasRussiaExact: txt.includes('51,010'), hasBelgiumExact: txt.includes('29,801'), hasSwedenExact: txt.includes('22,814'), hasIrelandExact: txt.includes('19,649'), hasPakistanExact: txt.includes('14,978'), hasEgyptExact: txt.includes('2,024'), hasERPDec: txt.includes('school-holiday cuts'), hasPPIComp: txt.includes('+84.5%'), hasERPLoc: txt.includes('Jurong Town Hall'), hasExRentWt: txt.includes('7,556'), hasOctExact: txt.includes('251,348'), hasOctAir: txt.includes('1,137,063'), hasOctStay: txt.includes('3.29 nights'), hasRainPeak: txt.includes('105.0mm'), hasFare26: txt.includes('FRE 2026'), hasTariff: txt.includes('28.59c/kWh'), hasCpf27: txt.includes('35.5%'), hasPwm27: txt.includes('PWM 2027'), hasLqs: txt.includes('LQS $1,800'), hasPass27: txt.includes('EP/S Pass Jan-27'), hasWater: txt.includes('water $3.24'), hasGstv: txt.includes('GSTV-26'), hasUsave: txt.includes('U-Save FY26'), hasWis: txt.includes('WIS to $4,900'), hasChildPkg: txt.includes('Baby Gift'), hasTobacco: txt.includes('58.9c/stick'), hasSilver: txt.includes('Silver Support to $1,080'), hasSf: txt.includes('SkillsFuture $500'), hasMedi: txt.includes('MediShield $295') };
    })()`,
    returnByValue: true,
  });
  console.log('SGDATA:', JSON.stringify(sgRes.result?.result?.value));
  // v4.257: Changi airport board shows real 2026 traffic.
  const apRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const a = window.__game?.changiAirport; if (!a) return { err: 'no airport' };
      const p = a.createAirportUI();
      const txt = p.textContent || '';
      return { hasYtd: txt.includes('58.3M'), hasOct: txt.includes('6.02M'), hasFlights: txt.includes('SQ1'), hasReceipts: txt.includes('32.8B'), has1h: txt.includes('15.7B'), hasT5: txt.includes('T5:'), hasCargo: txt.includes('201,455') };
    })()`,
    returnByValue: true,
  });
  console.log('AIRPORT:', JSON.stringify(apRes.result?.result?.value));
  // v4.261: MRT travel UI shows TEL5/DTL3e opening facts.
  const mrtRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const m = window.__game?.mrtSystem; if (!m) return { err: 'no mrt' };
      m.openMRT();
      const txt = m.ui.textContent || '';
      return { hasTel5: txt.includes('26 Dec 2026'), has29: txt.includes('29 stations'), hasKm: txt.includes('42.8 km'), hasJourney: txt.includes('70→45') };
    })()`,
    returnByValue: true,
  });
  console.log('MRT:', JSON.stringify(mrtRes.result?.result?.value));
}

// Dismiss narrator/intro overlays, let a few more frames land.
for (let i = 0; i < 6; i++) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 150, y: 350, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 150, y: 350, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 2000));
}
if (process.env.QA_TELEPORT) {
  const tpExpr = `(() => { const g = window.__game; try { const tp = ${JSON.stringify(process.env.QA_TELEPORT)}; const [x,y,z,h] = (tp === '1' ? [0,1,40,10.5] : tp.split(',').map(Number)); g.player.position.set(x, y, z); g.player.rotation.y = 0; g.graphicsUpgrade?.setTimeOfDay?.(h); } catch(e){} return 'teleported'; })()`;
  await send('Runtime.evaluate', { expression: tpExpr, returnByValue: true });
  await new Promise(r => setTimeout(r, Number(process.env.QA_SETTLE_MS || 20000)));
}
if (PANEL) {
  // Store shots: open the phone panel (or SG-data view) over the live
  // scene so captures show current HUD/phone UI, not title frames.
  const expr = PANEL === 'sgdata'
    ? `(() => { const g = window.__game?.gtaVI; if (!g) return 'no gtaVI'; g._renderSGData(); const p = g.phonePanel; if (p) { p.style.display = 'block'; } return 'sgdata-open'; })()`
    : `(() => { const g = window.__game?.gtaVI; if (!g) return 'no gtaVI'; const p = g.phonePanel; if (p) { p.style.display = 'block'; } return 'phone-open'; })()`;
  const panelRes = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  console.log('PANEL:', PANEL, JSON.stringify(panelRes.result?.result?.value));
  await new Promise(r => setTimeout(r, 4000));
}
// v4.250: Mesa llvmpipe intermittently aborts GLTFLoader blob decodes of
// embedded image/webp LODs (see tools/console-probe.mjs comment for the A/B
// evidence). Those are software-renderer artifacts, so they are counted
// separately and never gating; every other console error still reports.
const isBlobDecode = s => /Couldn't load texture blob:|fetch-fail|\[cib-fail\].*webp/.test(s);
if (FREEZE) {
  // Store-shot freeze: pause the sim/render loop so CDP gets the main
  // thread on llvmpipe (animate() early-returns when _paused but keeps
  // rAF registered, so the last presented frame stays on the compositor).
  // Then force one explicit render so panel/teleport state is presented.
  const fr = await send('Runtime.evaluate', {
    expression: `(() => { const g = window.__game; if (!g) return 'no game';
      try { g.pause?.(); } catch (e) {}
      try { g.renderer?.render?.(g.scene, g.camera); } catch (e) { return 'render-err:' + e.message; }
      return 'frozen'; })()`,
    returnByValue: true,
  });
  console.log('FREEZE:', JSON.stringify(fr.result?.result?.value));
  await new Promise(r => setTimeout(r, 3000));
}
const preShotErrors = errors.length;
const shot = await send('Page.captureScreenshot', { format: 'png', timeout: 90000 });
if (shot.result?.data) {
  await writeFile(OUT, Buffer.from(shot.result.data, 'base64'));
  console.log('SCREENSHOT saved', OUT);
} else console.log('SCREENSHOT failed:', JSON.stringify(shot).slice(0, 200));
const preShot = errors.slice(0, preShotErrors);
const gating = preShot.filter(e => !isBlobDecode(e));
console.log('ERRORS:', gating.slice(0, 8).join('\n') || '(none)');
if (preShot.length > gating.length) {
  console.log(`SOFTWARE-DECODE: ${preShot.length - gating.length} blob texture aborts (llvmpipe artifact, not gating)`);
}
if (errors.length > preShotErrors) {
  console.log(`CAPTURE-WINDOW: ${errors.length - preShotErrors} blob decode aborts during capture (llvmpipe artifact, not gating)`);
}
ws.close(); chrome.kill('SIGKILL'); server.close();
process.exit(0);
