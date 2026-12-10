#!/usr/bin/env node
// Verify Digital Asset Links against the built APK, for BOTH repo copies
// (.well-known/assetlinks.json and public/.well-known/assetlinks.json —
// deployment may serve either: Pages root vs vite public/ -> dist/).
// Each copy must list:
//   - the current APK signer SHA-256 digest (apksigner, when APK present)
//   - the CI persisted-key fingerprint (CI keystore secret, alias androidkeyalias;
//     update this constant if that key is ever rotated)
//   - package_name equal to the APK package (aapt2 badging)
// Exit 0 + SKIP note when no APK is present (fresh clone: *.apk is gitignored).
// Usage: node tools/verify-twa-links.mjs [apkPath] [assetlinksPath]
// With an explicit assetlinksPath, only that copy is checked.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apk = process.argv[2] ? resolve(process.argv[2]) : join(repo, 'singapore-streets.apk');
const override = process.argv[3] ? resolve(process.argv[3]) : null;
const targets = override
  ? [{ path: override, label: override }]
  : [
      { path: join(repo, '.well-known/assetlinks.json'), label: '.well-known/assetlinks.json' },
      { path: join(repo, 'public/.well-known/assetlinks.json'), label: 'public/.well-known/assetlinks.json' },
    ];
// CI persisted keystore (GitHub secret KEYSTORE_BASE64, alias androidkeyalias) —
// fingerprint recorded in the repo assetlinks before fleet split to local sg key.
const CI_FINGERPRINT = '4AF5B0A572D7A656D0B1F17C47A02461E05B84B5237A7B99820370B889E9096E';

// Version single-source guard (runs even without an APK): the CI workflow
// must derive its TWA version from android-app/build-apk.sh, never hardcode
// a versionName literal or a bare run_number code. Optional 4th arg: workflow path.
{
  const workflowPath = process.argv[4] ? resolve(process.argv[4]) : join(repo, '.github/workflows/apk-build.yml');
  if (existsSync(workflowPath)) {
    const wf = readFileSync(workflowPath, 'utf8');
    if (/APP_VERSION_NAME\s*=\s*"[0-9]/.test(wf)) {
      console.error('FAIL version drift: apk-build.yml hardcodes APP_VERSION_NAME literal (must derive from build-apk.sh)');
      process.exit(1);
    }
    if (/APP_VERSION_CODE\s*=\s*"\$\{\{\s*github\.run_number/.test(wf) || /"appVersionCode":\s*"\$\{\{/.test(wf)) {
      console.error('FAIL version drift: apk-build.yml uses bare github.run_number as appVersionCode');
      process.exit(1);
    }
    if (!wf.includes('LOCAL_CODE') || !wf.includes('build-apk.sh')) {
      console.error('FAIL version drift: apk-build.yml does not derive version from build-apk.sh (LOCAL_CODE)');
      process.exit(1);
    }
  }
}

if (!existsSync(apk)) {
  console.log(`SKIP: no APK at ${apk} (assetlinks cannot be verified without a build)`);
  process.exit(0);
}

const failures = [];
const norm = (s) => s.replace(/:/g, '').toUpperCase();
const colon = (hex) => hex.toUpperCase().match(/../g).join(':');

const signer = spawnSync('apksigner', ['verify', '--print-certs', apk], { encoding: 'utf8' });
const digest = (signer.stdout || '').match(/SHA-256 digest:\s*([0-9a-fA-F]+)/)?.[1];
if (!digest) failures.push(`apksigner gave no SHA-256 digest (exit ${signer.status})`);

const badging = spawnSync('aapt2', ['dump', 'badging', apk], { encoding: 'utf8' });
const pkgName = (badging.stdout || '').match(/package: name='([^']+)'/)?.[1];
if (!pkgName) failures.push(`aapt2 gave no package name (exit ${badging.status})`);

for (const { path, label } of targets) {
  let links;
  try { links = JSON.parse(readFileSync(path, 'utf8')); }
  catch (e) { failures.push(`${label}: unreadable (${e.message})`); continue; }
  const entry = (Array.isArray(links) ? links : []).find((l) => l.target?.namespace === 'android_app') || links?.[0];
  if (!entry) { failures.push(`${label}: no android_app entry`); continue; }
  const fps = (entry.target.sha256_cert_fingerprints || []).map(norm);
  if (digest && !fps.includes(norm(digest))) failures.push(`${label}: missing current APK signer ${colon(digest)}`);
  if (!fps.includes(CI_FINGERPRINT)) failures.push(`${label}: missing CI persisted fingerprint ${colon(CI_FINGERPRINT)}`);
  if (pkgName && entry.target.package_name !== pkgName) failures.push(`${label}: package mismatch assetlinks=${entry.target.package_name} apk=${pkgName}`);
}

if (failures.length) {
  console.error(`TWA link verification FAILED (${apk}):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`OK: ${targets.map((t) => t.label).join(' + ')} match APK signer ${colon(digest)} + CI fingerprint, package=${pkgName}`);
