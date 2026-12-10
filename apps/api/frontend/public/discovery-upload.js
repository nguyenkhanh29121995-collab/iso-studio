/* API Discovery uploads only what changed (V69).
 *
 * Before a scan, every file of the selection gets a SHA-256 of its content (jars: of their base64);
 * /api/engineering/discovery/cache/check says which ones the server already has from an earlier scan,
 * and those are sent as {path, hash} only. A rescan of an unchanged 1 000-file project now uploads a
 * few kilobytes of hashes instead of the whole project (plus every jar) again.
 * AEWDiscoveryUpload.last() reports what the last scan sent.
 */
(function () {
  'use strict';
  if (window.AEWDiscoveryUpload) return;
  let last = null;
  async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function prepare(files) {
    if (!window.crypto || !crypto.subtle) return files;
    const hashed = await Promise.all(files.map(async f => ({ f, h: await sha256(f.binary ? f.binary : (f.content || '')) })));
    let known = new Set();
    try {
      const r = await fetch('/api/engineering/discovery/cache/check', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hashes: hashed.map(x => x.h) }) });
      const d = await r.json(); if (d && Array.isArray(d.known)) known = new Set(d.known);
    } catch (_) { return files; }
    let full = 0, sent = 0, reused = 0;
    const out = hashed.map(({ f, h }) => {
      const size = String(f.binary || f.content || '').length; full += size;
      if (known.has(h)) { reused++; return { path: f.path, hash: h }; }
      sent += size; return Object.assign({}, f, { hash: h });
    });
    last = { files: files.length, reused, uploaded: files.length - reused, bytes: sent, fullBytes: full };
    return out;
  }
  window.AEWDiscoveryUpload = { prepare, sha256, last: () => last };
})();
