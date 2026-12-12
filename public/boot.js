// Boot diagnostics + console gate (extracted from index.html v4.184 for CSP). Runs before the module script.
// Silence chatty console.log in production builds (set localStorage sg-debug=1 to re-enable).
// console.warn/error stay live — the boot overlay and APK error mirror rely on them.
try { if (!localStorage.getItem('sg-debug')) console.log = function () {}; } catch (e) { console.log = function () {}; }
// Boot diagnostics: surface JS/module errors on-screen (visible in the Android APK)
window.__bootErrors = [];
window.showBootErrors = function () {
  var d = document.getElementById('boot-errors');
  if (!d) {
    d = document.createElement('div');
    d.id = 'boot-errors';
    d.style.cssText = 'position:fixed;left:8px;top:8px;z-index:2147483647;max-width:92vw;max-height:60vh;overflow:auto;background:rgba(0,0,0,.88);color:#fca5a5;font:12px monospace;padding:10px;border:2px solid #f00;white-space:pre-wrap;';
    (document.body || document.documentElement).appendChild(d); // v4.129: pre-<body> errors must not throw here
  }
  if (window.__bootErrors.length > 20) window.__bootErrors.splice(0, window.__bootErrors.length - 20); // v4.129: cap (error loops rebuilt the whole text O(n^2))
  d.textContent = 'BOOT ERRORS:\n' + window.__bootErrors.join('\n');
};
window.addEventListener('error', function (e) {
  var target = e.target && e.target.src ? ' RESOURCE: ' + e.target.src : '';
  var firstLine = 'Error: ' + (e.message || 'script/resource error') + target + ' ' + (e.filename || '') + ':' + (e.lineno || '');
  window.__bootSeen = window.__bootSeen || {};
  if (window.__bootSeen[firstLine]) { window.__bootSeen[firstLine]++; return; }
  window.__bootSeen[firstLine] = 1;
  var extra = '';
  try {
    var st = e.error && e.error.stack ? String(e.error.stack).split('\n').slice(0, 5).join('\n') : '';
    if (st) extra = '\n' + st;
  } catch (err) { /* ignore */ }
  window.__bootErrors.push(firstLine + extra);
  window.showBootErrors();
}, true);
window.addEventListener('unhandledrejection', function (e) {
  var msg = String((e.reason && e.reason.message) || e.reason);
  // Chromium-internal WebView rejections (pointer-lock/audio) are non-fatal noise.
  if (msg.indexOf('report this bug to chromium') !== -1 || msg.indexOf('UnknownError') !== -1) return;
  window.__bootSeen = window.__bootSeen || {}; // v4.129: dedupe rejections like the error handler (was unbounded)
  var rkey = 'Rejection: ' + msg;
  if (window.__bootSeen[rkey]) { window.__bootSeen[rkey]++; return; }
  window.__bootSeen[rkey] = 1;
  window.__bootErrors.push('Unhandled rejection: ' + msg);
  window.showBootErrors();
});
window.__bootWatchdog = setTimeout(function () {
  if (!window.__gameReady) {
    window.__bootErrors.push('Watchdog: game did not finish init within 15s (module failed or hung). Captured errors: ' + window.__bootErrors.length);
    window.showBootErrors();
  }
}, 15000);
