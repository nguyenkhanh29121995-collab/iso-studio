/* V113: helper scripts for screens that are not open when the page starts (Engineering Center views, help, compare,
   settings extras…) are declared as <script type="aew/idle" src="…"> — the page does not run them — and loaded here
   once the workspace is usable: downloaded in parallel, run in their original order. The first screen no longer
   waits for them. window.AEWIdle.ready() resolves when they have all run. */
(function () {
  'use strict';
  if (window.AEWIdle) return;
  var done = false, waiters = [];
  function finish() { done = true; window.__AEW_IDLE_DONE = true; waiters.splice(0).forEach(function (f) { try { f(); } catch (_) { } }); try { document.dispatchEvent(new Event('aew:idle-scripts')); } catch (_) { } }
  function start() {
    var tags = Array.prototype.slice.call(document.querySelectorAll('script[type="aew/idle"]'));
    if (!tags.length) { finish(); return; }
    var left = tags.length;
    tags.forEach(function (t) {
      var s = document.createElement('script');
      s.src = t.getAttribute('src'); s.async = false;            // parallel download, ordered execution
      s.onload = s.onerror = function () { if (--left === 0) finish(); };
      t.parentNode.replaceChild(s, t);
    });
  }
  var tries = 0;
  (function wait() {
    var a = window.__AEW;
    if ((a && a.state) || ++tries > 120) {                       // usable (or 6 s at the latest)
      var go = function () { start(); };
      if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 600 }); else setTimeout(go, 50);
      return;
    }
    setTimeout(wait, 50);
  })();
  window.AEWIdle = { ready: function () { return new Promise(function (r) { if (done) r(); else waiters.push(r); }); }, done: function () { return done; } };
})();
