#!/usr/bin/env node
// Integration test — REAL assertions (replaces the old print-only version,
// which hardcoded success strings and imported nothing).
//
// Checks:
//  1. Each claimed system file exists under src/improvements/.
//  2. Each claimed system is REACHABLE from the entry graph (src/main.js
//     following relative imports) — dead/unwired systems fail here.
//  3. Every relative import in the reachable graph resolves to a real file.
//  4. Every dependency in package.json is installed in node_modules/.
//  5. Built assets validate (tools/verify-dist-assets.mjs exits 0).
//  6. No shadowed duplicate class methods in the reachable graph
//     (tools/check-duplicate-methods.mjs exits 0).
//  7. TWA assetlinks match the APK signer (tools/verify-twa-links.mjs;
//     SKIP-ok when no APK is present).
// Exit 1 with a failure list if anything fails; never prints success it
// did not measure. Usage: node test-integration.js [distDir]
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const failures = [];
const notes = [];

export const systems = [
  'BehaviorTree.js',
  'SpatialAudio.js',
  'OmniroutePassthrough.js',
  'EnhancedVehiclePhysics.js',
  // v4.132: AudioDSP.js deleted (dead). v4.133: NPCPathfinding.js +
  // ModelLODManager.js deleted (zero consumers; see COMPARISON S292).
];

// 1. Claimed files exist
for (const name of systems) {
  const p = join(root, 'src/improvements', name);
  if (!existsSync(p)) failures.push(`missing system file: src/improvements/${name}`);
}

// 2+3. Entry-graph reachability + import resolution (BFS from src/main.js)
function resolveImport(fromFile, spec) {
  const base = resolve(dirname(fromFile), spec);
  for (const cand of [base, `${base}.js`, `${base}.mjs`, join(base, 'index.js')]) {
    if (existsSync(cand)) return cand;
  }
  return null;
}
const reachable = new Set();
const queue = [join(root, 'src/main.js')];
const broken = [];
while (queue.length) {
  const file = queue.pop();
  if (reachable.has(file)) continue;
  reachable.add(file);
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/(?:import|export)[^'"]*from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]/g)) {
    const spec = m[1] || m[2];
    if (!spec.startsWith('.')) continue; // bare specifier: checked via deps below
    const target = resolveImport(file, spec);
    if (!target) broken.push(`${file.replace(root + '/', '')} -> '${spec}'`);
    else if (!reachable.has(target)) queue.push(target);
  }
}
for (const b of broken) failures.push(`unresolved import: ${b}`);
for (const name of systems) {
  const p = join(root, 'src/improvements', name);
  if (existsSync(p) && !reachable.has(p)) {
    failures.push(`system not reachable from src/main.js: ${name}`);
  }
}
notes.push(`entry graph: ${reachable.size} files reachable from src/main.js`);

// 4. Dependencies installed AND referenced somewhere outside package.json
//    (zero-reference = declared-but-dead; prune or wire it — caught
//    apk-builder-web/node-apk-builder/three-gpu-pathtracer 2026-12-10).
import { readdirSync, statSync } from 'node:fs';
function collectCorpus(dir, skip) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (skip.has(p) || e.name === 'node_modules' || e.name === '.git' || e.name === 'dist') continue;
    if (e.isDirectory()) out.push(...collectCorpus(p, skip));
    else if (e.isFile() && /\.(js|mjs|html|json|yml|yaml|sh|md)$/.test(e.name)) out.push(p);
  }
  return out;
}
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const deps = Object.keys(pkg.dependencies || {});
{
  const skip = new Set([join(root, 'package.json'), join(root, 'package-lock.json')]);
  const corpus = collectCorpus(root, skip)
    .filter((p) => !p.includes(`${join(root, 'openspec')}/`))
    .map((p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } })
    .join('\n');
  for (const d of deps) {
    if (!existsSync(join(root, 'node_modules', d, 'package.json'))) {
      failures.push(`dependency not installed: ${d}`);
    } else if (!corpus.includes(d)) {
      failures.push(`dependency declared but unreferenced anywhere outside package.json: ${d} (prune or wire it)`);
    }
  }
}
notes.push(`dependencies: ${deps.length} declared, all referenced`);

// 5. Built assets validate
const distDir = process.argv[2] || process.env.DIST_DIR || join(root, 'dist');
const v = spawnSync('node', [join(root, 'tools/verify-dist-assets.mjs'), distDir], { encoding: 'utf8' });
if (v.status !== 0) failures.push(`dist asset validation failed (exit ${v.status}):\n${(v.stdout || '')}${(v.stderr || '')}`.trim());
else notes.push(`dist assets: ${(v.stdout.match(/checked \d+/) || ['ok'])[0]}`);

// 6. Duplicate-method guard
const dupCheck = spawnSync('node', [join(root, 'tools/check-duplicate-methods.mjs')], { encoding: 'utf8' });
if (dupCheck.status !== 0) failures.push(`duplicate-method audit failed (exit ${dupCheck.status}):\n${(dupCheck.stdout || '')}${(dupCheck.stderr || '')}`.trim());
else notes.push(`duplicate methods: ${(dupCheck.stdout.match(/audit: \d+ reachable/) || ['ok'])[0]}, 0 duplicate groups`);

// 7. TWA asset links vs APK signer
const twaCheck = spawnSync('node', [join(root, 'tools/verify-twa-links.mjs')], { encoding: 'utf8' });
if (twaCheck.status !== 0) failures.push(`TWA link verification failed (exit ${twaCheck.status}):\n${(twaCheck.stdout || '')}${(twaCheck.stderr || '')}`.trim());
else notes.push(`twa links: ${(twaCheck.stdout.match(/OK: [^\n]*/) || twaCheck.stdout.match(/SKIP:[^\n]*/) || ['ok'])[0]}`);

// 8. Version sync across the release files (package.json, public/version.json,
// build-apk.sh --version-code/--version-name, sw.js cache name, COMPARISON
// header). Catches missed bumps (e.g. package.json left at previous minor).
try {
  const versionJson = JSON.parse(readFileSync(join(root, 'public/version.json'), 'utf8'));
  const buildSh = readFileSync(join(root, 'android-app/build-apk.sh'), 'utf8');
  const m = buildSh.match(/--version-code\s+(\d+)\s+--version-name\s+"([^"]+)"/);
  const sw = readFileSync(join(root, 'public/sw.js'), 'utf8');
  const cmp = readFileSync(join(root, 'COMPARISON.md'), 'utf8');
  const problems = [];
  if (!m) {
    problems.push('build-apk.sh --version-code/--version-name not found');
  } else {
    const verName = m[2];
    const minor = Number(verName.split('.')[1]);
    if (pkg.version !== versionJson.version) problems.push(`package.json ${pkg.version} != version.json ${versionJson.version}`);
    if (versionJson.version !== `${verName}.0`) problems.push(`version.json ${versionJson.version} != build-apk.sh ${verName}.0`);
    if (Number(m[1]) !== 300 + minor) problems.push(`version-code ${m[1]} != 300+minor(${minor})`);
    if (!sw.includes(`v${verName}-offline`)) problems.push(`sw.js cache name missing v${verName}-offline`);
    if (!cmp.includes(`v${verName} local build`)) problems.push(`COMPARISON header missing "v${verName} local build"`);
    if (!problems.length) notes.push(`version sync: ${verName} (code ${m[1]}) across package/version.json/build-apk/sw/COMPARISON`);
  }
  if (problems.length) failures.push(`version sync failed:\n  - ${problems.join('\n  - ')}`);
} catch (e) {
  failures.push(`version sync check crashed: ${e.message}`);
}

export const testResults = {
  systems: systems.length,
  reachableFiles: reachable.size,
  unresolvedImports: broken.length,
  dependencies: deps.length,
  failures: failures.length,
};

export function runQuickTest() {
  console.log('Singapore Streets — integration checks (measured, not printed):');
  for (const n of notes) console.log(`  - ${n}`);
  if (failures.length) {
    console.error(`FAIL (${failures.length}):`);
    for (const f of failures) console.error(`  - ${f}`);
    return false;
  }
  console.log(`PASS: ${systems.length} systems exist + reachable, 0 unresolved imports, deps installed, dist assets OK`);
  return true;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(runQuickTest() ? 0 : 1);
}
