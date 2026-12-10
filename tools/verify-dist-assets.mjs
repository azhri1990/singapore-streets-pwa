#!/usr/bin/env node
// Verify every asset referenced by dist/ resolves to a real file.
// Checks: index.html src/href refs, manifest.json icons, sw.js PRECACHE_ASSETS.
// Exit 1 (listing each missing path) if anything is absent, else 0.
// Usage: node tools/verify-dist-assets.mjs [distDir]
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dist = resolve(process.argv[2] || 'dist');
const missing = [];
const checked = [];

function isExternal(u) {
  return /^(https?:)?\/\//.test(u) || u.startsWith('data:') || u.startsWith('#') || u.startsWith('mailto:');
}
function check(ref, baseDir, origin) {
  const clean = ref.split(/[?#]/)[0];
  if (!clean || isExternal(clean)) return;
  const target = clean === './' || clean === '/'
    ? join(baseDir, 'index.html')
    : join(baseDir, clean.replace(/^\.\//, ''));
  checked.push(`${origin}: ${ref}`);
  if (!existsSync(target)) missing.push(`${origin}: ${ref} (expected ${target})`);
}

// 1. index.html refs
const html = readFileSync(join(dist, 'index.html'), 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) check(m[1], dist, 'index.html');

// 2. manifest icons
const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));
for (const icon of manifest.icons || []) check(icon.src, dist, 'manifest.json icon');

// 3. service worker precache list (PRECACHE_ASSETS or CORE_ASSETS naming)
const sw = readFileSync(join(dist, 'sw.js'), 'utf8');
const precache = sw.match(/(?:PRECACHE_ASSETS|CORE_ASSETS)\s*=\s*\[([\s\S]*?)\]/);
if (precache) {
  for (const m of precache[1].matchAll(/'([^']+)'/g)) check(m[1], dist, 'sw.js precache');
}

// 4. dist SW must be the canonical public/sw.js (single-source guard)
const pubSw = join(resolve(dist, '..'), 'public/sw.js');
if (existsSync(pubSw) && readFileSync(pubSw, 'utf8') !== sw) {
  missing.push('dist/sw.js differs from canonical public/sw.js');
  checked.push('sw.js source-of-truth: public/sw.js');
}

console.log(`checked ${checked.length} asset refs in ${dist}`);
if (missing.length) {
  console.error(`MISSING ${missing.length} asset(s):`);
  for (const m of missing) console.error(`  - ${m}`);
  process.exit(1);
}
console.log('OK: 0 missing assets');
