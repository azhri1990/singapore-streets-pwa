// Log.js — console level gate (installed once from main.js).
//
// Default: console.log is silenced (boot/agent chatter off in production);
// console.warn / console.error always pass through untouched.
// Dev mode restores logs: localStorage 'sg_dev_logs'='1' or URL ?dev=1.
// No call-site changes needed anywhere (356 existing calls keep working).
let installed = false;

export function isDevLogsEnabled() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('sg_dev_logs') === '1') return true;
  } catch { /* storage unavailable (privacy mode) */ }
  try {
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('dev') === '1') return true;
  } catch { /* no location (headless harness) */ }
  return false;
}

export function installLogGate() {
  if (installed) return false;
  installed = true;
  const origLog = console.log.bind(console);
  console.log = (...args) => { if (isDevLogsEnabled()) origLog(...args); };
  return true;
}
