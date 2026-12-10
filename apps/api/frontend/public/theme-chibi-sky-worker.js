/* V61 — Chibi sky constellation renderer (runs in a Web Worker on an OffscreenCanvas).
 *
 * Drawing happens entirely off the main thread, so the network can animate at the display's
 * refresh rate without taking time from clicks, typing or drags. Motion is time-based (px per
 * second), so it looks identical at 30, 60 or 120 fps. If a frame takes too long the renderer
 * drops to 30 fps by itself; the main thread pauses it while the user drags/scrolls, while a
 * dialog is open, when the tab is hidden or when the theme is switched off.
 */
'use strict';
let ctx = null, W = 0, H = 0, nodes = [];
let running = false, last = 0, frameMin = 0, slowFrames = 0, frames = 0, statT = 0;
const raf = typeof self.requestAnimationFrame === 'function'
  ? cb => self.requestAnimationFrame(cb)
  : cb => setTimeout(() => cb(performance.now()), 16);

const LINK = 150, LINK2 = LINK * LINK;
const SPEED = 38 / 1000;           // V76: keep the constellation alive while JS drives the rest of the sky continuously

function seed(want) {
  while (nodes.length < want) {
    nodes.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .18 * SPEED, vy: (Math.random() - .5) * .18 * SPEED, r: Math.random() * 1.2 + .5, warm: Math.random() < .3 });
  }
  nodes.length = want;
}
function resize(w, h) {
  W = Math.max(1, Math.round(w)); H = Math.max(1, Math.round(h));
  if (ctx) { ctx.canvas.width = W; ctx.canvas.height = H; }
  seed(Math.min(70, Math.round(W * H / 26000)));
}
function step(dt) {
  for (const n of nodes) {
    n.x += n.vx * dt; n.y += n.vy * dt;
    if (n.x < -20) n.x = W + 20; else if (n.x > W + 20) n.x = -20;
    if (n.y < -20) n.y = H + 20; else if (n.y > H + 20) n.y = -20;
  }
}
function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.lineWidth = .7;
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
      if (d2 < LINK2) {
        const al = (1 - d2 / LINK2) * .22;
        ctx.strokeStyle = a.warm || b.warm ? 'rgba(255,145,196,' + al.toFixed(3) + ')' : 'rgba(135,198,255,' + al.toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    ctx.fillStyle = a.warm ? 'rgba(255,184,218,.78)' : 'rgba(174,217,255,.76)';
    ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 6.2832); ctx.fill();
  }
}
function frame(t) {
  if (!running) return;
  raf(frame);
  if (frameMin && t - last < frameMin) return;          // 30 fps mode
  const dt = Math.min(64, Math.max(0, t - last)); last = t;
  const t0 = performance.now();
  step(dt); draw();
  const cost = performance.now() - t0;
  // adaptive: if drawing keeps costing more than ~9 ms, halve the rate (and try full rate again later)
  if (cost > 9) { if (++slowFrames > 20) { frameMin = 1000 / 31; slowFrames = 0; } } else if (slowFrames > 0) slowFrames--;
  frames++;
  if (t - statT > 1000) {
    self.postMessage({ type: 'stat', fps: Math.round(frames * 1000 / (t - statT)), w: W, h: H, mode: frameMin ? 30 : 60 });
    frames = 0; statT = t;
    if (frameMin && cost < 4) frameMin = 0;
  }
}
self.onmessage = e => {
  const m = e.data || {};
  if (m.type === 'init') { ctx = m.canvas.getContext('2d'); resize(m.w, m.h); }
  else if (m.type === 'resize') resize(m.w, m.h);
  else if (m.type === 'run') {
    if (m.on && !running && ctx) { running = true; last = performance.now(); statT = last; frames = 0; raf(frame); }
    else if (!m.on && running) { running = false; self.postMessage({ type: 'stat', fps: 0, w: W, h: H, mode: 'paused' }); }
  }
};
