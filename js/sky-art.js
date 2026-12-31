'use strict';
/* Draws what sky.js describes: rain, snow, mist, blowing sand, falling leaves, the light of the hour, lamps, fireflies and stars on the water.
   view.js calls it in this order: weather() over the finished scene, light() to tint all of it, glow() for lit windows and lanterns, sparks() last.
   E is what the view knows: { k: the sky, sim, W, H (canvas pixels), S (canvas pixels for each map pixel), OX, OY (where the map's origin is), dpr, t (seconds), q (0..1 picture quality), x0, y0, x1, y1 (map pixels in view) }.
   All of it is for the eye only, so Math.random and Math.sin are fine here. */
(function (root) {
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mod = (a, n) => ((a % n) + n) % n;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const hash = (a, b) => root.SKY.hash(a, b, 9), H = []; for (let i = 0; i < 6; i++) { H[i] = new Float32Array(1024); }
  let ready = false; function seedAll() { if (ready) return; ready = true; for (let i = 0; i < 6; i++) for (let j = 0; j < 1024; j++) H[i][j] = hash(j, i + 70); }

  /* ---------- soft textures, made once ---------- */
  const tex = {};
  function blob(rgb) { const k = 'b' + rgb; if (tex[k]) return tex[k]; const c = mk(96, 96), g = c.getContext('2d'), r = g.createRadialGradient(48, 48, 0, 48, 48, 48); for (let i = 0; i <= 8; i++) { const t = i / 8, a = (1 - t) * (1 - t) * (1 + 2 * t); r.addColorStop(t, `rgba(${rgb},${a})`); } g.fillStyle = r; g.fillRect(0, 0, 96, 96); return tex[k] = c; }
  function drift(rgb, seed) { // a sheet of haze that repeats without a seam
    const k = 'd' + rgb + seed; if (tex[k]) return tex[k]; const w = 512, h = 256, c = mk(w, h), g = c.getContext('2d'), b = blob(rgb);
    for (let i = 0; i < 46; i++) { const x = hash(i, seed) * w, y = hash(i, seed + 1) * h, r = 34 + hash(i, seed + 2) * 78; g.globalAlpha = .07 + hash(i, seed + 3) * .16; for (const a of [-w, 0, w]) for (const e of [-h, 0, h]) if (x + a + r * 1.7 > 0 && x + a - r * 1.7 < w && y + e + r * .6 > 0 && y + e - r * .6 < h) g.drawImage(b, x + a - r * 1.7, y + e - r * .6, r * 3.4, r * 1.2); }
    return tex[k] = c;
  }

  /* ---------- weather ---------- */
  const place = (E, i, k, dx, dy, w, h) => [mod(H[0][i] * w + E.OX * k + dx, w) - 40 * E.dpr, mod(H[1][i] * h + E.OY * k + dy, h) - 40 * E.dpr]; // tied to the map, so that nothing slides when it is moved
  function haze(ctx, E, rgb, a, speed, tall) {
    ctx.setTransform(E.S, 0, 0, E.S, E.OX, E.OY); ctx.imageSmoothingEnabled = true;
    for (let l = 0; l < (E.q < .8 ? 1 : 2); l++) {
      const w = (l ? 1500 : 1100), h = w * tall, dx = E.t * speed * (l ? 1 : .6) + l * 400, dy = Math.sin(E.t * .05 + l * 2) * 40, t = drift(rgb, 3 + l * 7); ctx.globalAlpha = a * (l ? .8 : 1);
      for (let y = Math.floor((E.y0 - dy) / h); y <= Math.floor((E.y1 - dy) / h); y++) for (let x = Math.floor((E.x0 - dx) / w); x <= Math.floor((E.x1 - dx) / w); x++) ctx.drawImage(t, x * w + dx, y * h + dy, w, h);
    }
    ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function weather(ctx, E) {
    seedAll(); const K = E.k, d = E.dpr, w = E.W + 80 * d, h = E.H + 80 * d, area = E.W * E.H / (d * d), many = n => Math.min(1024, Math.round(area / n * (E.q < .8 ? .6 : 1))), t = E.t;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.lineCap = 'round';
    if (K.mist > .02) haze(ctx, E, '236,240,246', K.mist * .92, 9, .5);
    if (K.rain > .02) {
      haze(ctx, E, '150,166,190', K.rain * .34, 26, .5);
      for (const [l, n, len, v, a, lw] of [[0, 3600, 13, 780, .34, 1], [1, 6400, 21, 1080, .46, 1.35]]) { // two depths of rain
        ctx.strokeStyle = `rgba(214,228,246,${a})`; ctx.lineWidth = lw * d; ctx.beginPath(); const c = many(n) * K.rain, sl = -.2;
        for (let i = 0; i < c; i++) { const j = (i + l * 400) & 1023, s = v * (.85 + H[2][j] * .3) * d, p = place(E, j, 1, t * s * sl, t * s, w, h), q = len * d * (.8 + H[3][j] * .5); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + q * sl, p[1] + q); } ctx.stroke();
      }
      ctx.setTransform(E.S, 0, 0, E.S, E.OX, E.OY); ctx.strokeStyle = 'rgba(222,234,250,.5)'; ctx.lineWidth = .8; const pw = E.x1 - E.x0, ph = E.y1 - E.y0; // drops landing
      for (let i = 0, c = many(15000) * K.rain; i < c; i++) { const q = t * 1.7 + H[2][i], n = Math.floor(q), f = q - n, x = E.x0 + mod(hash(i, n) * pw - E.x0, pw), y = E.y0 + mod(hash(n, i + 500) * ph - E.y0, ph); if (f > .55) continue; ctx.globalAlpha = 1 - f / .55; ctx.beginPath(); ctx.ellipse(x, y, 1.5 + f * 9, .8 + f * 4.5, 0, 0, TAU); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (K.snow > .02) for (const [l, n, r, v, a] of [[0, 3600, 1.1, 38, .75], [1, 5200, 1.7, 58, .9], [2, 11000, 2.7, 84, .95]]) {
      const c = many(n) * K.snow, P = []; for (let i = 0; i < c; i++) { const j = (i + l * 300) & 1023, p = place(E, j, 1, (t * v * -.35 + Math.sin(t * (.5 + H[4][j]) + H[2][j] * 9) * 16) * d, t * v * d * (.8 + H[2][j] * .4), w, h); P.push(p[0], p[1], r * d * (.7 + H[3][j] * .6)); }
      for (const [o, col] of [[.7 * d, `rgba(70,92,132,${a * .3})`], [0, `rgba(255,255,255,${a})`]]) { if (o && !l) continue; ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < P.length; i += 3) { ctx.moveTo(P[i] + o + P[i + 2], P[i + 1] + o); ctx.arc(P[i] + o, P[i + 1] + o, P[i + 2], 0, TAU); } ctx.fill(); } // a faint blue edge, or they would be lost over snowy ground
    }
    if (K.dust > .02) {
      haze(ctx, E, '226,190,132', K.dust * .8, 60, .4); ctx.strokeStyle = 'rgba(255,232,186,.5)'; ctx.lineWidth = d; ctx.beginPath();
      for (let i = 0, c = many(9000) * K.dust; i < c; i++) { const p = place(E, i, 1, t * 330 * d * (.7 + H[2][i] * .6), Math.sin(t * 2 + H[3][i] * 9) * 14 * d, w, h), q = (10 + H[3][i] * 20) * d; ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + q, p[1] + q * .06); } ctx.stroke();
    }
    const L = K.look, leaf = L && !K.rain && (E.sim.map === 'green' || E.sim.map === 'amber') ? (K.season === 2 ? ['#c9702c', '#dba23a', '#a8462a', '#e0b650'] : K.season === 0 ? ['#f8d8dc', '#f2b8c4', '#fff2ee'] : null) : null;
    if (leaf) for (let i = 0, c = Math.min(60, many(26000)); i < c; i++) { // leaves or petals on the wind, now and then
      const lull = Math.sin(t * .11 + H[4][i] * 1.4); if (lull < .1) continue; const p = place(E, i, 1, t * 34 * d * (.7 + H[2][i] * .7), (t * 21 * (.7 + H[3][i] * .6) + Math.sin(t * 1.4 + i) * 12) * d, w, h), s = (K.season ? 2.5 : 1.8) * d, a = t * (1 + H[3][i]) + i; ctx.globalAlpha = Math.min(1, (lull - .1) * 4); ctx.fillStyle = leaf[i % leaf.length]; ctx.beginPath(); ctx.ellipse(p[0], p[1], s, s * (.25 + .4 * Math.abs(Math.sin(a * 1.3))), a, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- the light of the hour ---------- */
  // A small picture of how much light falls where, multiplied over the scene: the colour of the hour, shadows of clouds, pools of lamplight.
  let lc = null, lg; const DOWN = 5;
  function light(ctx, E, lamps, clouds) {
    const K = E.k, fair = clouds ? .30 * (1 - K.grey) * (1 - K.dark * .7) : 0, [r, g, b] = K.amb; if (r > .995 && g > .995 && b > .995 && fair < .02 && !lamps.length) return;
    const w = Math.ceil(E.W / DOWN), h = Math.ceil(E.H / DOWN); if (!lc || lc.width !== w || lc.height !== h) { lc = mk(w, h); lg = lc.getContext('2d', { alpha: false }); }
    const c = lg; c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = `rgb(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0})`; c.fillRect(0, 0, w, h); c.setTransform(E.S / DOWN, 0, 0, E.S / DOWN, E.OX / DOWN, E.OY / DOWN);
    if (fair > .02) { // clouds crossing the sun
      const pw = 2900, ph = 1700, dx = E.t * 15, dy = E.t * 4.5, t = blob('58,62,104');
      for (let y = Math.floor((E.y0 - dy) / ph) - 1; y <= Math.floor((E.y1 - dy) / ph); y++) for (let x = Math.floor((E.x0 - dx) / pw) - 1; x <= Math.floor((E.x1 - dx) / pw); x++) for (let i = 0; i < 3; i++) {
        const X = (x + hash(x * 7 + i, y)) * pw + dx, Y = (y + hash(x, y * 7 + i + 50)) * ph + dy, q = 230 + hash(x + i, y + 90) * 260; c.globalAlpha = fair; for (let j = 0; j < 4; j++) { const a = q * (.62 + hash(i + j, x + y) * .5), ox = (j - 1.5) * q * .62, oy = (hash(j, i + x) - .5) * q * .4; c.drawImage(t, X + ox - a, Y + oy - a * .55, a * 2, a * 1.1); }
      }
    }
    if (E.sim.map === 'frost' && K.dark > .3 && K.grey < .6) { // northern lights over the snowfields
      c.globalCompositeOperation = 'lighter'; const w = E.x1 - E.x0, h = E.y1 - E.y0; for (let i = 0; i < 7; i++) { const x = E.x0 + w * (.5 + .55 * Math.sin(E.t * .045 + i * 1.9)), y = E.y0 + h * (.3 + .28 * Math.sin(E.t * .06 + i * 1.3)); c.globalAlpha = K.dark * (1 - K.grey) * (.17 + .09 * Math.sin(E.t * .3 + i * 2)); c.drawImage(blob(i % 3 === 2 ? '150,90,255' : '40,255,150'), x - w * .3, y - h * .22, w * .6, h * .44); }
    }
    if (lamps.length) { c.globalCompositeOperation = 'lighter'; for (const l of lamps) { c.globalAlpha = clamp(l.a, 0, 1); c.drawImage(blob(l.c || '255,176,92'), l.x - l.r, l.y - l.r * .62, l.r * 2, l.r * 1.24); } }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingEnabled = true; ctx.drawImage(lc, 0, 0, w * DOWN, h * DOWN); ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- lit windows ---------- */
  let gc = null, gg, bc, bg;
  // order: the things in view from back to front, each { s: sprite, x, y } and, where it shines, gl: { c, x, y, w, h } and ga: how brightly. Whatever stands in front hides a light.
  function glow(ctx, E, order) {
    if (!order.some(it => it.ga > 0)) return; const w = Math.ceil(E.W / 2), h = Math.ceil(E.H / 2);
    if (!gc || gc.width !== w || gc.height !== h) { gc = mk(w, h); gg = gc.getContext('2d'); bc = mk(w / 5, h / 5); bg = bc.getContext('2d'); }
    const g = gg, L = []; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h); g.setTransform(E.S / 2, 0, 0, E.S / 2, E.OX / 2, E.OY / 2);
    for (const it of order) {
      const s = it.s, k = it.k === 'f' ? it.e.k : 1, x0 = it.x - s.ax * k, y0 = it.y - s.ay * k, x1 = x0 + s.w * k, y1 = y0 + s.h * k;
      const flip = it.k === 'b' && it.e.flip;
      if (flip) { g.save(); g.translate(2 * it.x, 0); g.scale(-1, 1); }
      if (L.some(r => x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1])) { g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.drawImage(s.c, x0, y0, s.w * k, s.h * k); }
      if (it.ga > 0) {
        const q = it.gl, X = it.x + q.x, Y = it.y + q.y, left = flip ? it.x - q.x - q.w : X;
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, it.ga); g.drawImage(q.c, X, Y, q.w, q.h); L.push([left, Y, left + q.w, Y + q.h]);
      }
      if (flip) g.restore();
    }
    bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, bc.width, bc.height); bg.imageSmoothingQuality = 'high'; bg.drawImage(gc, 0, 0, bc.width, bc.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .9; ctx.drawImage(gc, 0, 0, w * 2, h * 2); ctx.globalAlpha = .55; ctx.drawImage(bc, 0, 0, w * 2, h * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; // once sharp, once as a soft halo
  }
  let spot = null; // the flame of a lantern
  function flame() { if (spot) return spot; const c = mk(40, 40), g = c.getContext('2d'); g.drawImage(blob('255,170,70'), 0, 0, 40, 40); g.drawImage(blob('255,240,190'), 11, 11, 18, 18); return spot = c; }

  /* ---------- small lights of the night ---------- */
  function sparks(ctx, E) {
    const K = E.k, sim = E.sim, W = sim.W; if (K.dark < .2) return; seedAll(); ctx.setTransform(E.S, 0, 0, E.S, E.OX, E.OY); ctx.globalCompositeOperation = 'lighter';
    const clear = K.dark * (1 - K.grey * .9); // stars on the water
    if (clear > .15) for (let s = Math.max(1, Math.floor(E.y0 / 16) - 1), sHi = Math.min(2 * W, Math.ceil(E.y1 / 16) + 1); s <= sHi; s++) for (let e = Math.max(Math.floor(E.x0 / 32) - 1, -s, s - 2 * W + 2), eHi = Math.min(Math.ceil(E.x1 / 32) + 1, s, 2 * W - 2 - s); e <= eHi; e++) {
      if ((s + e) & 1) continue; const x = (s + e) / 2, y = (s - e) / 2; if (sim.terr[y * W + x] !== 4) continue; const h = hash(x, y); if (h > .42) continue; const a = clear * (.35 + .65 * Math.abs(Math.sin(E.t * (.5 + h * 2) + h * 90))), X = (x - y) * 32 + (h * 97 % 1 - .5) * 40, Y = (x + y + 1) * 16 + (h * 31 % 1 - .5) * 18, r = h < .06 ? 1.5 : .85;
      ctx.globalAlpha = a; ctx.fillStyle = h < .2 ? '#cfe0ff' : '#fff3d6'; ctx.fillRect(X - r, Y - r * .5, r * 2, r); if (r > 1) { ctx.globalAlpha = a * .5; ctx.fillRect(X - 4, Y - .3, 8, .6); }
    }
    const warm = sim.map !== 'frost' && K.grey < .3 && (K.look ? K.season === 1 || (K.season === 0 && sim.map !== 'dune') : sim.map === 'green'); // fireflies
    if (warm) { const w = 760, h = 520, f = flame(); for (let y = Math.floor(E.y0 / h); y <= Math.floor(E.y1 / h); y++) for (let x = Math.floor(E.x0 / w); x <= Math.floor(E.x1 / w); x++) for (let i = 0; i < 9; i++) {
      const p = hash(x * 13 + i, y), q = hash(x, y * 13 + i), a = Math.sin(E.t * (1.1 + p) + q * 40); if (a < 0) continue; const X = (x + p) * w + Math.sin(E.t * .5 + q * 9) * 26, Y = (y + q) * h + Math.sin(E.t * .7 + p * 9) * 14, tx = X / 64 + Y / 32 | 0, ty = Y / 32 - X / 64 | 0; if (tx < 0 || ty < 0 || tx >= W || ty >= W || sim.terr[ty * W + tx] === 4) continue; ctx.globalAlpha = a * K.dark; ctx.drawImage(f, X - 5, Y - 12, 10, 10); } }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  root.ART_SKY = { weather, light, glow, sparks, flame };
})(window);
