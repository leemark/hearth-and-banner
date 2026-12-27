'use strict';
/* Procedural isometric building sprites. Local tile space: +x runs down-right, +y down-left, z up.
   The +y face (screen left, "L") is lit; the +x face (screen right, "R") is in shade. */
(function (root) {
  const SS = 2, TW = 32, TH = 16, ZH = 26, R2 = Math.SQRT2;
  const INK = 'rgba(40,22,14,.62)', GOLD = [222, 170, 66];
  let g, rnd, A, T, bare; // current context, random source, age, team colour (rgb), roof half finished
  // The same building can be painted under snow, or with its windows dark. Neither may use rnd(), so that every beam stays where it is.
  let SNOW = false, DARK = false; const WHITE = [234, 240, 247], NOLIGHT = '#2a1a1c', snowed = (c, k) => (SNOW && Array.isArray(c) ? mix(c, WHITE, k == null ? .82 : k) : c);

  /* ---------- small helpers ---------- */
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = (a, b) => { let h = Math.imul(a + 91, 374761393) + Math.imul(b + 17, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const strHash = s => { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return h; };
  const hex = h => { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, a) => { const f = v => Math.max(0, Math.min(255, v | 0)); return a === undefined ? `rgb(${f(c[0])},${f(c[1])},${f(c[2])})` : `rgba(${f(c[0])},${f(c[1])},${f(c[2])},${a})`; };
  const rr = (a, b) => a + rnd() * (b - a);
  const jit = (c, a) => mul(c, 1 + (rnd() - .5) * 2 * a);
  const P = (x, y, z) => [(x - y) * TW, (x + y) * TH - (z || 0) * ZH];

  function path(pts) { g.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1], p[2]); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); }
  function poly(pts, fill, ink) { path(pts); if (fill) { g.fillStyle = Array.isArray(fill) ? css(fill) : fill; g.fill(); } if (ink !== 0) { g.strokeStyle = ink || INK; g.lineWidth = .8; g.lineJoin = 'round'; g.stroke(); } }
  function line(pts, col, w) { g.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1], p[2]); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.strokeStyle = Array.isArray(col) ? css(col) : col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
  function beam(a, b, col, w) { line([a, b], INK, w + 1.1); line([a, b], col, w); const o = w * .22; g.save(); g.translate(-o, -o * .6); line([a, b], css([255, 236, 190], .28), w * .35); g.restore(); }
  const at = (x, y, z, fn) => { const p = P(x, y, z); g.save(); g.translate(p[0], p[1]); fn(); g.restore(); };
  const onL = (x, y, z, fn) => { const p = P(x, y, z); g.save(); g.transform(1, .5, 0, 1, p[0], p[1]); fn(); g.restore(); };
  const onR = (x, y, z, fn) => { const p = P(x, y, z); g.save(); g.transform(1, -.5, 0, 1, p[0], p[1]); fn(); g.restore(); };
  const rect = (x, y, w, h, c) => { g.fillStyle = Array.isArray(c) ? css(c) : c; g.fillRect(x, y, w, h); };
  const disc = (x, y, rx, ry, c, ink) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fillStyle = Array.isArray(c) ? css(c) : c; g.fill(); if (ink) { g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); } };
  const shape = (pts, c, ink) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = Array.isArray(c) ? css(c) : c; g.fill(); if (ink !== 0) { g.strokeStyle = INK; g.lineWidth = .8; g.lineJoin = 'round'; g.stroke(); } };
  const seg = (x0, y0, x1, y1, c, w) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = Array.isArray(c) ? css(c) : c; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); };

  // Affine texture mapping onto any flat 3D polygon.
  function surf(pts, o, u, v, W, H, tex, shade, ink) {
    const q = P(o[0], o[1], o[2]), a = P(u[0], u[1], u[2]), b = P(v[0], v[1], v[2]);
    g.save(); path(pts); g.clip(); g.transform(a[0], a[1], b[0], b[1], q[0], q[1]); tex(W, H); g.restore();
    if (shade) { path(pts); g.fillStyle = `rgba(38,18,52,${shade})`; g.fill(); }
    if (ink !== 0) { path(pts); g.strokeStyle = INK; g.lineWidth = .9; g.lineJoin = 'round'; g.stroke(); }
  }
  const SHR = .34;
  function ao(W, H, k) {
    let q = g.createLinearGradient(0, H * .45, 0, H); q.addColorStop(0, 'rgba(50,26,20,0)'); q.addColorStop(1, `rgba(50,26,20,${k || .3})`); g.fillStyle = q; g.fillRect(0, 0, W, H);
    q = g.createLinearGradient(0, 0, 0, Math.min(9, H * .5)); q.addColorStop(0, 'rgba(40,20,20,.34)'); q.addColorStop(1, 'rgba(40,20,20,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  }
  function wallL(x0, x1, y, z0, z1, tex, deco, o) {
    o = o || {}; surf([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [x0, y, z1], [1 / 32, 0, 0], [0, 0, -1 / ZH], (x1 - x0) * 32, (z1 - z0) * ZH, (W, H) => { tex(W, H); if (o.ao !== 0) ao(W, H, o.ao); deco && deco(W, H); }, 0, o.ink);
  }
  function wallR(y0, y1, x, z0, z1, tex, deco, o) {
    o = o || {}; surf([[x, y1, z0], [x, y0, z0], [x, y0, z1], [x, y1, z1]], [x, y1, z1], [0, -1 / 32, 0], [0, 0, -1 / ZH], (y1 - y0) * 32, (z1 - z0) * ZH, (W, H) => { tex(W, H); if (o.ao !== 0) ao(W, H, o.ao); deco && deco(W, H); }, o.sh === undefined ? SHR : o.sh, o.ink);
  }
  function box(x0, y0, x1, y1, z0, z1, tex, top, dl, dr, o) {
    wallL(x0, x1, y1, z0, z1, tex, dl, o); wallR(y0, y1, x1, z0, z1, tex, dr, o);
    if (top) poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], snowed(top));
  }

  /* Heavy textures are painted once onto a sheet, then blitted: far cheaper than hundreds of paths per wall. */
  const SHW = 208, SHH = 100, sheets = new Map();
  const sheet = (key, tex) => (W, H) => {
    let c = sheets.get(key); if (!c) { const kg = g, kr = rnd; c = document.createElement('canvas'); c.width = SHW * SS; c.height = SHH * SS; g = c.getContext('2d'); g.scale(SS, SS); rnd = rng(strHash(key)); tex(SHW, SHH); g = kg; rnd = kr; sheets.set(key, c); }
    const o = Math.floor(rnd() * Math.max(0, SHW - W)); for (let y = 0; y < H; y += SHH) for (let x = 0; x < W; x += SHW) { const w = Math.min(SHW, W - x), h = Math.min(SHH, H - y); g.drawImage(c, (W > SHW ? 0 : o) * SS, 0, w * SS, h * SS, x, y, w, h); }
  };
  // Repeated parts (castle towers, minarets) are painted once per sprite and stamped.
  let stamps = {};
  function stamp(key, x, y, z, hw, up, dn, fn) { let c = stamps[key]; if (!c) { const kg = g; c = stamps[key] = document.createElement('canvas'); c.width = hw * 2 * SS; c.height = (up + dn) * SS; g = c.getContext('2d'); g.scale(SS, SS); g.translate(hw, up); fn(); g = kg; } const p = P(x, y, z); g.drawImage(c, Math.round(p[0] * SS) / SS - hw, Math.round(p[1] * SS) / SS - up, hw * 2, up + dn); }

  /* ---------- textures: draw into 0..W, 0..H (v runs downward) ---------- */
  const WOOD = [134, 92, 54], DWOOD = [92, 60, 38], LWOOD = [178, 134, 84];
  const plain = c => (W, H) => { rect(0, 0, W, H, c); for (let i = 0; i < W * H / 40; i++) disc(rnd() * W, rnd() * H, rr(1, 4), rr(.6, 2), css(jit(c, .12), .5)); };
  const planks = (c, w) => sheet('p' + c.map(Math.round) + w, planks0(c, w));
  const planks0 = (c, w) => (W, H) => { w = w || 4; for (let x = 0; x < W; x += w) { const k = jit(c, .14); rect(x, 0, w + .3, H, k); rect(x, 0, .7, H, mul(k, .55)); rect(x + 1, 0, .5, H, css([255, 230, 180], .16)); for (let i = 0; i < H / 9; i++) { const y = rnd() * H; rect(x + rr(1.2, w - 1), y, .5, rr(3, 8), css(mul(k, .7), .6)); } } };
  const logs = c => sheet('l' + c, logs0(c));
  const logs0 = c => (W, H) => { const h = 4.6; for (let y = 0; y < H; y += h) { const k = jit(c, .12), q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, css(mul(k, 1.2))); q.addColorStop(.45, css(k)); q.addColorStop(1, css(mul(k, .48))); g.fillStyle = q; g.fillRect(0, y, W, h + .2); for (let i = 0; i < W / 14; i++) rect(rnd() * W, y + rr(1, 3), rr(3, 9), .5, css(mul(k, .6), .6)); } };
  const stone = (c, h, w, j) => sheet(['s', c.map(Math.round), h, w, j].join(), stone0(c, h, w, j));
  const stone0 = (c, h, w, j) => (W, H) => {
    rect(0, 0, W, H, mul(c, .62)); let r = 0;
    for (let y = 0; y < H; y += h, r++) for (let x = -rnd() * w; x < W;) { const bw = w * rr(.65, 1.35), k = mix(jit(c, j), rnd() < .3 ? [150, 128, 104] : c, .3); g.beginPath(); const m = .45; if (g.roundRect) g.roundRect(x + m, y + m, bw - m, h - m, h * .2); else g.rect(x + m, y + m, bw - m, h - m); g.fillStyle = css(k); g.fill(); rect(x + 1, y + .6, bw - 1.6, .7, css([255, 246, 220], .3)); rect(x + 1, y + h - 1, bw - 1.6, .7, css([50, 30, 30], .2)); x += bw; }
  };
  const plaster = (W, H) => {
    const c = [232, 212, 172]; plain(c)(W, H); const w = 2.5, t = DWOOD, n = Math.max(1, Math.round(W / 17)), s = W / n;
    if (H > 10) { const mid = H > 26 ? H * .46 : 0; for (let i = 0; i < n; i++) { const x = i * s; if ((i + n) % 2 === 0 || n === 1) { seg(x + 1, mid ? mid : H, x + s - 1, 0, mul(t, .9), 1.9); if (mid) seg(x + 1, mid, x + s - 1, H, t, 1.9); } } if (mid) rect(0, mid - 1.2, W, w, t); }
    for (let i = 0; i <= n; i++) { const x = Math.min(W - w, Math.max(0, i * s - w / 2)); rect(x, 0, w, H, jit(t, .1)); rect(x, 0, .6, H, css([255, 220, 170], .25)); }
    rect(0, 0, W, 2.2, t); rect(0, H - 2, W, 2, t);
  };
  const footed = tex => (W, H) => { tex(W, H - 5); g.save(); g.translate(0, H - 5); stone([158, 146, 130], 5, 8, .12)(W, 5); g.restore(); };
  const ST3 = [190, 172, 142], ST4 = [214, 208, 194], ST5 = [226, 219, 204], BRICK = [178, 94, 70], TRIM = [246, 240, 226];
  const stoneTex = (h, w) => A >= 5 ? stone(ST5, h || 7, w || 15, .035) : A === 4 ? stone(ST4, h || 6, w || 12, .05) : A === 3 ? stone(ST3, h || 5, w || 9, .1) : stone([160, 148, 130], h || 5, w || 8, .15);
  // Fine brickwork; brickWall adds pale corner stones, a cornice and a plinth.
  const brick = (c, j) => stone(c || BRICK, 2.9, 6.2, j || .1);
  const brickWall = c => (W, H) => {
    brick(c)(W, H); if (H > 12) for (let y = 3, i = 0; y < H - 4; y += 4, i++) { const w = i % 2 ? 3.2 : 4.8; for (const x of [0, W - w]) { rect(x, y, w, 3.6, TRIM); rect(x, y + 3.2, w, .7, 'rgba(70,40,40,.35)'); } }
    rect(0, 0, W, 2.8, TRIM); rect(0, 2.8, W, .8, 'rgba(60,30,30,.4)'); rect(0, H - 3, W, 3, mul(ST5, .86));
  };
  const wallTex = () => A >= 5 ? brickWall() : A === 1 ? logs(WOOD) : A === 2 ? footed(plaster) : stoneTex();
  const gableTex = () => A >= 5 ? brick() : A === 1 ? planks([150, 108, 66], 4) : A === 2 ? plaster : A === 3 ? stoneTex() : stoneTex();

  const thatch = (W, H) => {
    rect(0, 0, W, H, [176, 132, 62]);
    for (let y = -4; y < H; y += 7) {
      for (let i = 0; i < W * 1.5; i++) { const x = rnd() * W, l = rr(5, 11), c = jit(rnd() < .22 ? [128, 88, 42] : [212, 168, 86], .18), yy = y + rr(-3, 2); seg(x, yy, x + rr(-.8, .8), yy + l, css(c, .85), rr(.5, 1.1)); }
      for (let i = 0; i < W * .5; i++) { const x = rnd() * W; seg(x, y + 8, x, y + rr(8.5, 10.5), 'rgba(80,48,22,.42)', .8); }
    }
  };
  const tiles = (cols, h, w, round, j) => (W, H) => {
    rect(0, 0, W, H, mul(cols[0], .5)); const n = Math.ceil(H / h);
    for (let r = n; r >= 0; r--) for (let x = (r % 2 ? -w / 2 : 0) - .01; x < W; x += w) {
      const c = jit(cols[rnd() * cols.length | 0], j), y = r * h - h * .1 + rr(-.25, .25); g.beginPath();
      if (round) { g.moveTo(x + .2, y); g.lineTo(x + w - .2, y); g.lineTo(x + w - .2, y + h * .75); g.quadraticCurveTo(x + w / 2, y + h * 1.4, x + .2, y + h * .75); } else g.rect(x + .2, y, w - .4, h * 1.08);
      g.fillStyle = css(c); g.fill(); g.strokeStyle = css(mul(cols[0], .42), .7); g.lineWidth = .5; g.stroke(); rect(x + .9, y + h * .3, .7, h * .5, css([255, 240, 210], .25));
    }
  };
  const ROOF = [null, [[196, 152, 76]], [[150, 104, 66], [134, 92, 60], [166, 120, 78]], [[196, 88, 52], [178, 74, 46], [210, 108, 62]], [[82, 112, 152], [70, 98, 138], [98, 128, 164]], [[92, 102, 116], [80, 90, 104], [106, 114, 126]]];
  const roofBase = () => sheet('r' + A, roofBase0(A));
  const roofBase0 = A => A === 1 ? thatch : A === 2 ? tiles(ROOF[2], 5, 5, 0, .12) : A === 3 ? tiles(ROOF[3], 5, 4.6, 1, .08) : A === 4 ? tiles(ROOF[4], 4.6, 5, 1, .07) : tiles(ROOF[5], 3.8, 5.6, 0, .08);
  function roofTex(W, H) {
    if (!bare) { roofBase()(W, H); } else {
      rect(0, 0, W, H, [70, 46, 34]); for (let x = 2; x < W; x += 8) { rect(x, 0, 2.4, H, LWOOD); rect(x + 2, 0, .8, H, 'rgba(40,20,10,.5)'); } for (let y = 5; y < H; y += 9) rect(0, y, W, 1.3, WOOD);
      g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(W * .42, 0); g.lineTo(W * .42, H * .4); g.lineTo(W * .6, H * .4); g.lineTo(W * .6, H); g.lineTo(0, H); g.clip(); roofBase()(W, H); g.restore();
    }
    if (SNOW && !bare) { // a soft white cover that lets the lowest rows of tiles show, with a scalloped edge
      const e = Math.min(H * .2, 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H - e); for (let x = W, i = 0; x > 0; i++) { const s = 7 + hash(i, W | 0) * 9, d = hash(i, 5 + H | 0) * e * .9; g.quadraticCurveTo(x - s / 2, H - e + d + 2, x - s, H - e); x -= s; } g.closePath(); g.fillStyle = css(WHITE, .95); g.fill(); g.strokeStyle = 'rgba(120,140,176,.55)'; g.lineWidth = .8; g.stroke();
      for (let i = 0; i < W * H / 130; i++) disc(hash(i, 3) * W, hash(i, 7) * (H - e), 3 + hash(i, 9) * 7, 1 + hash(i, 11) * 2, i % 3 ? 'rgba(186,204,228,.26)' : 'rgba(255,255,255,.5)');
    }
    let q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, 'rgba(255,238,190,.2)'); q.addColorStop(.5, 'rgba(255,238,190,0)'); q.addColorStop(1, 'rgba(50,22,20,.22)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  }

  /* ---------- wall details (wall-local px) ---------- */
  function archPath(x, y, w, h) { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w * .55); g.quadraticCurveTo(x, y + w * .08, x + w / 2, y); g.quadraticCurveTo(x + w, y + w * .08, x + w, y + w * .55); g.lineTo(x + w, y + h); g.closePath(); }
  function opening(x, y, w, h, arched) { if (arched) archPath(x, y, w, h); else { g.beginPath(); g.rect(x, y, w, h); } }
  function win(x, y, w, h, o) {
    o = o || {}; if (A >= 5 && !o.arch) return sash(x, y, w, h, o); const ar = o.arch === undefined ? A >= 3 : o.arch, fr = A >= 5 ? TRIM : A >= 3 ? mul(A === 4 ? ST4 : ST3, 1.12) : DWOOD;
    opening(x - 1.4, y - 1.4, w + 2.8, h + 2.6, ar); g.fillStyle = css(A >= 4 && o.gilt ? GOLD : fr); g.fill(); g.strokeStyle = INK; g.lineWidth = .6; g.stroke();
    opening(x, y, w, h, ar); const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#7a3d1c'); q.addColorStop(.45, '#f0a840'); q.addColorStop(1, '#ffe08a'); g.fillStyle = DARK ? NOLIGHT : o.dark ? '#33211f' : q; g.fill();
    if (w > 3) rect(x + w / 2 - .4, y, .8, h, 'rgba(50,26,16,.85)'); if (h > 5) rect(x, y + h * .5, w, .8, 'rgba(50,26,16,.85)');
    rect(x - 1.8, y + h + .8, w + 3.6, 1.2, mul(fr, .85));
    if (o.sh) for (const s of [x - w * .62 - 1.2, x + w + 1.2]) { rect(s, y - .5, w * .62, h + 1, T); rect(s, y + h * .45, w * .62, .7, 'rgba(30,14,20,.5)'); g.strokeStyle = INK; g.lineWidth = .5; g.strokeRect(s, y - .5, w * .62, h + 1); }
  }
  function sash(x, y, w, h, o) { // a tall white window with small panes and a keystone
    rect(x - 1.7, y - 2, w + 3.4, h + 3.4, INK); rect(x - 1.2, y - 1.5, w + 2.4, h + 2.6, TRIM); const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#8a5a2c'); q.addColorStop(.4, '#f2b956'); q.addColorStop(1, '#ffeaa6'); g.fillStyle = DARK ? NOLIGHT : o.dark ? '#33303c' : q; g.fillRect(x, y, w, h);
    const nx = w > 5 ? 3 : w > 3 ? 2 : 1, ny = h > 12 ? 4 : h > 5 ? 3 : 2; for (let i = 1; i < nx; i++) rect(x + w * i / nx - .3, y, .6, h, TRIM); for (let i = 1; i < ny; i++) rect(x, y + h * i / ny - .3, w, .6, TRIM); rect(x, y + h * .5 - .5, w, 1, TRIM);
    if (o.gilt) shape([[x + w / 2 - 1.6, y - 3], [x + w / 2 + 1.6, y - 3], [x + w / 2 + 1, y], [x + w / 2 - 1, y]], GOLD); rect(x - 2.2, y + h + .8, w + 4.4, 1.4, mul(TRIM, .84));
    if (o.sh) for (const s of [x - w * .56 - 1.6, x + w + 1.6]) { rect(s, y - .5, w * .56, h + 1, T); for (let i = 1; i < 5; i++) rect(s, y + h * i / 5, w * .56, .5, 'rgba(30,14,20,.4)'); g.strokeStyle = INK; g.lineWidth = .5; g.strokeRect(s, y - .5, w * .56, h + 1); }
  }
  function door(x, w, h, H, o) {
    o = o || {}; const y = H - h, ar = A >= 3 || o.arch, fr = A >= 5 ? TRIM : A >= 3 ? mul(A >= 4 ? ST4 : ST3, 1.14) : DWOOD;
    opening(x - 2, y - 2, w + 4, h + 2, ar); g.fillStyle = css(A >= 4 && o.gilt ? GOLD : fr); g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke();
    g.save(); opening(x, y, w, h, ar); g.clip();
    if (o.open && DARK) rect(x, y, w, h, '#2a1816'); else if (o.open) { rect(x, y, w, h, '#2a1816'); const q = g.createRadialGradient(x + w / 2, H, 1, x + w / 2, H, h); q.addColorStop(0, o.glow || 'rgba(255,170,70,.65)'); q.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = q; g.fillRect(x, y, w, h); }
    else { g.save(); g.translate(x, y); planks(o.team ? mix(T, [90, 50, 30], .35) : [122, 76, 42], 2.6)(w, h); g.restore(); rect(x, y + h * .35, w, 1, '#3a2a26'); rect(x, y + h * .75, w, 1, '#3a2a26'); disc(x + w * .78, y + h * .58, .8, .8, GOLD); if (w > 10) rect(x + w / 2 - .4, y, .8, h, '#2c1a14'); }
    g.restore();
  }
  function banner(x, y, w, h) { rect(x - 1.5, y - 1.2, w + 3, 1.5, A >= 4 ? GOLD : DWOOD); g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h); g.lineTo(x + w / 2, y + h - w * .45); g.lineTo(x, y + h); g.closePath(); const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, css(mul(T, 1.2))); q.addColorStop(.5, css(T)); q.addColorStop(1, css(mul(T, .72))); g.fillStyle = q; g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke(); disc(x + w / 2, y + h * .38, w * .24, w * .24, [250, 236, 200]); disc(x + w / 2, y + h * .38, w * .11, w * .11, T); }
  function shield(x, y, r, c) { disc(x, y, r, r, c || T, 1); disc(x, y, r * .62, r * .62, [240, 224, 186]); disc(x, y, r * .3, r * .3, A > 2 ? GOLD : [120, 110, 100], 1); }

  /* ---------- roofs ---------- */
  function trim(pts) { line(pts, INK, 3.5); line(pts, T, 2.4); g.save(); g.translate(-.3, -.6); line(pts, A >= 4 ? css(GOLD) : css(mix(T, [255, 255, 255], .45), .8), .8); g.restore(); }
  function slope(pts, ridge, eaveDelta, u, W, sh) { // ridge = left end of ridge; eaveDelta = 3D vector to the eave
    const L = Math.hypot(eaveDelta[0] * 32, eaveDelta[1] * 32, eaveDelta[2] * ZH); surf(pts, ridge, u, eaveDelta.map(v => v / L), W, L, roofTex, sh);
  }
  // Gable roof with its ridge along axis 'x' or 'y'.
  function gable(ax, x0, y0, x1, y1, z, h, o) {
    o = o || {}; const ov = o.ov === undefined ? .13 : o.ov, oe = ov * .8, gt = o.gtex || gableTex(), t = z + h;
    if (ax === 'x') {
      const m = (y0 + y1) / 2, w = (y1 - y0) / 2, s = h / w, ez = z - ov * s, a = x0 - oe, b = x1 + oe;
      poly([[a, y0 - ov, ez], [b, y0 - ov, ez], [b, m, t], [a, m, t]], snowed(mul(ROOF[A][0], .6), .7));
      if (!o.open) surf([[x1, y1, z], [x1, y0, z], [x1, m, t]], [x1, y1, t], [0, -1 / 32, 0], [0, 0, -1 / ZH], w * 64, h * ZH, (W, H) => { gt(W, H); o.deco && o.deco(W, H); }, SHR);
      slope([[a, y1 + ov, ez], [b, y1 + ov, ez], [b, m, t], [a, m, t]], [a, m, t], [0, w + ov, -(h + ov * s)], [1 / 32, 0, 0], (b - a) * 32, 0);
      trim([[b, y1 + ov, ez], [b, m, t], [b, y0 - ov, ez]]); trim([[a, m, t], [b, m, t]]);
    } else {
      const m = (x0 + x1) / 2, w = (x1 - x0) / 2, s = h / w, ez = z - ov * s, a = y0 - oe, b = y1 + oe;
      poly([[x0 - ov, a, ez], [x0 - ov, b, ez], [m, b, t], [m, a, t]], snowed(mul(ROOF[A][0], .75), .8));
      if (!o.open) surf([[x0, y1, z], [x1, y1, z], [m, y1, t]], [x0, y1, t], [1 / 32, 0, 0], [0, 0, -1 / ZH], w * 64, h * ZH, (W, H) => { gt(W, H); o.deco && o.deco(W, H); }, 0);
      slope([[x1 + ov, b, ez], [x1 + ov, a, ez], [m, a, t], [m, b, t]], [m, b, t], [w + ov, 0, -(h + ov * s)], [0, -1 / 32, 0], (b - a) * 32, .3);
      trim([[x0 - ov, b, ez], [m, b, t], [x1 + ov, b, ez]]); trim([[m, a, t], [m, b, t]]);
    }
  }
  function hip(x0, y0, x1, y1, z, h, ov) {
    ov = ov === undefined ? .13 : ov; x0 -= ov; y0 -= ov; x1 += ov; y1 += ov; const w = x1 - x0, d = y1 - y0, r = Math.min(w, d) / 2, t = z + h;
    const a = [x0 + r, y0 + r, t], b = [x1 - r, y1 - r, t]; // ridge ends (the same point on a square plan)
    poly([[x0, y0, z], [x1, y0, z], b, a], snowed(mul(ROOF[A][0], .55), .7)); poly([[x0, y0, z], [x0, y1, z], b, a], snowed(mul(ROOF[A][0], .8)));
    slope([[x0, y1, z], [x1, y1, z], [b[0], b[1], t], [a[0], b[1], t]], [x0, b[1], t], [0, r, -h], [1 / 32, 0, 0], w * 32, 0);
    slope([[x1, y1, z], [x1, y0, z], [b[0], a[1], t], [b[0], b[1], t]], [b[0], y1, t], [r, 0, -h], [0, -1 / 32, 0], d * 32, .32);
    trim([[x0, y1, z], [x1, y1, z], [x1, y0, z]]); line([[x1, y1, z], b], A === 4 ? GOLD : mul(ROOF[A][0], 1.15), 1.6); if (w !== d) trim([a, b]);
  }
  function finial(x, y, z, k) { k = k || 1; at(x, y, z, () => { seg(0, 0, 0, -7 * k, A >= 4 ? mul(GOLD, .8) : DWOOD, 1.6 * k); disc(0, -3 * k, 2 * k, 2 * k, A >= 3 ? GOLD : WOOD, 1); }); }
  function pole(x, y, z0, z1) { beam([x, y, z0], [x, y, z1], LWOOD, 1.5); const p = P(x, y, z1); disc(p[0], p[1], 1.5, 1.5, GOLD, 1); }

  /* ---------- surfaces of revolution: towers, cones, domes ---------- */
  function lathe(cx, cy, prof, o) { // prof: [[radius, z], ...] from the bottom up
    o = o || {}; const c0 = P(cx, cy, 0), f = 32 * R2, pt = (r, z, a) => [c0[0] + Math.cos(a) * r * f, c0[1] + Math.sin(a) * r * f / 2 - z * ZH];
    const E = o.full ? 1.2 : .0, lo = -E, hi = Math.PI + E;
    const hull = () => { g.beginPath(); for (let i = 0; i < prof.length; i++) { const p = pt(prof[i][0], prof[i][1], 0); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); } const n = prof.length - 1; const tp = pt(prof[n][0], prof[n][1], 0); g.ellipse(c0[0], tp[1], Math.max(.01, prof[n][0] * f), Math.max(.01, prof[n][0] * f / 2), 0, 0, -Math.PI, true); for (let i = n; i >= 0; i--) { const p = pt(prof[i][0], prof[i][1], Math.PI); g.lineTo(p[0], p[1]); } g.ellipse(c0[0], c0[1] - prof[0][1] * ZH, prof[0][0] * f, prof[0][0] * f / 2, 0, Math.PI, 0, true); g.closePath(); };
    hull(); g.strokeStyle = 'rgba(40,22,14,.75)'; g.lineWidth = 1.8; g.lineJoin = 'round'; g.stroke(); g.fillStyle = css(mul(o.c, .6)); g.fill();
    g.save(); if (!o.full) { hull(); g.clip(); }
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, z0] = prof[i], [r1, z1] = prof[i + 1], n = o.n || Math.max(6, Math.round(Math.PI * Math.max(r0, r1) * 34 / (o.w || 8))), da = Math.PI / n, off = o.brick && i % 2 ? da / 2 : 0;
      const tilt = Math.atan2(r0 - r1, (z1 - z0) * .8 + 1e-6);
      for (let a = lo - off; a < hi - 1e-4; a += da) {
        const m = a + da / 2, lit = .5 + .5 * Math.cos(m - 2.45), base = o.cols ? o.cols[rnd() * o.cols.length | 0] : o.c, k = (.56 + .52 * lit) * (1 + Math.sin(Math.max(0, tilt)) * .12) * (1 + (rnd() - .5) * 2 * (o.j === undefined ? .06 : o.j));
        let c = mul(base, k); c = mix(c, [60, 34, 80], .16 * (1 - lit));
        const p = [pt(r0, z0, a), pt(r0, z0, a + da), pt(r1, z1, a + da), pt(r1, z1, a)]; g.beginPath(); p.forEach((q, n) => n ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fillStyle = css(c); g.fill();
        g.strokeStyle = o.joint ? css(mul(c, .62), .75) : css(c); g.lineWidth = o.joint ? .6 : .5; g.stroke();
        if (o.joint) { g.beginPath(); g.moveTo(p[3][0], p[3][1] + .8); g.lineTo(p[2][0], p[2][1] + .8); g.strokeStyle = css([255, 246, 220], .22); g.lineWidth = .6; g.stroke(); }
      }
    }
    if (o.ribs) for (let i = 0; i <= o.ribs; i++) { const a = Math.PI * i / o.ribs; g.beginPath(); prof.forEach((q, n) => { const p = pt(q[0], q[1], a); n ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.strokeStyle = 'rgba(50,26,16,.5)'; g.lineWidth = 2; g.stroke(); g.strokeStyle = css(mul(o.ribc || GOLD, .65 + .5 * (.5 + .5 * Math.cos(a - 2.45)))); g.lineWidth = 1.1; g.stroke(); }
    g.restore();
  }
  function rows(r0, r1, z0, z1, h) { const n = Math.max(1, Math.round((z1 - z0) * ZH / h)), a = []; for (let i = 0; i <= n; i++) a.push([r0 + (r1 - r0) * i / n, z0 + (z1 - z0) * i / n]); return a; }
  const stoneCol = () => A >= 5 ? ST5 : A === 4 ? ST4 : A === 3 ? ST3 : [160, 148, 130];
  function cyl(cx, cy, r, z0, z1, o) { o = o || {}; lathe(cx, cy, rows(r, o.r1 || r, z0, z1, o.h || 5), Object.assign({ c: stoneCol(), brick: 1, joint: 1, w: 9, j: A >= 4 ? .05 : .1 }, o)); }
  function ring(cx, cy, r, z, col) { const p = P(cx, cy, z), f = 32 * R2; disc(p[0], p[1], r * f, r * f / 2, col, 1); }
  function band(cx, cy, r, z, c, w) { const p = P(cx, cy, z), f = 32 * R2; for (const [cc, ww] of [[INK, w + 1.2], [css(c), w]]) { g.beginPath(); g.ellipse(p[0], p[1], r * f, r * f / 2, 0, 0, Math.PI); g.strokeStyle = cc; g.lineWidth = ww; g.lineCap = 'butt'; g.stroke(); } }
  function cone(cx, cy, r, z, h) {
    const n = Math.max(4, Math.round(Math.hypot(h * ZH, r * 34) / 4.6)), p = []; for (let i = 0; i <= n; i++) { const t = i / n; p.push([r * (1 - t) * (1 - .13 * Math.sin(t * Math.PI)) + .004, z + h * t]); }
    if (A === 1) { lathe(cx, cy, p, { c: snowed([206, 160, 82]), j: .2, w: 1.8, full: 0 }); } else lathe(cx, cy, p, { c: snowed(ROOF[A][0]), cols: ROOF[A].map(c => snowed(c)), brick: 1, joint: 1, w: 5, j: .08 });
    band(cx, cy, r, z, T, 1.8); finial(cx, cy, z + h - .05);
  }
  function crenRing(cx, cy, r, z, h, n, c) {
    const c0 = P(cx, cy, z), f = 32 * R2, pt = (r, z, a) => [c0[0] + Math.cos(a) * r * f, c0[1] + Math.sin(a) * r * f / 2 - z * ZH], L = []; ring(cx, cy, r, z, mul(c, .74)); ring(cx, cy, r - .07, z - .03, mul(c, .5));
    for (let i = 0; i < n; i++) L.push((i + .5) / n * Math.PI * 2); L.sort((a, b) => Math.sin(a) - Math.sin(b));
    for (const a of L) { const d = Math.PI / n * .62, q = r - .08, lit = .5 + .5 * Math.cos(a - 2.45), k = mul(c, .6 + .5 * lit), back = Math.sin(a) < 0, rf = back ? q : r; shape([pt(rf, 0, a - d), pt(rf, 0, a + d), pt(rf, h, a + d), pt(rf, h, a - d)], back ? mul(c, .72) : k); shape([pt(r, h, a - d), pt(r, h, a + d), pt(q, h, a + d), pt(q, h, a - d)], mul(c, 1.12)); }
  }
  function crenBox(x0, y0, x1, y1, z, h, step, c) {
    const L = [], t = .09, add = (a, b, ax, fx) => { const n = Math.max(2, Math.round((b - a) / step)), s = (b - a) / n; for (let i = 0; i < n; i++) { const p = a + s * (i + .22), q = a + s * (i + .78); L.push(ax === 'x' ? [p, fx, q, fx + t] : [fx, p, fx + t, q]); } };
    poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], snowed(mul(c, .78))); add(x0, x1, 'x', y0); add(y0, y1, 'y', x0); add(x0, x1, 'x', y1 - t); add(y0, y1, 'y', x1 - t);
    L.sort((a, b) => a[0] + a[1] - b[0] - b[1]); for (const m of L) box(m[0], m[1], m[2], m[3], z, z + h, plain(c), mul(c, 1.12), 0, 0, { ao: 0 });
  }

  /* ---------- props ---------- */
  function contact(x, y, rx, ry) { const p = P(x, y, 0); disc(p[0] + rx * .15, p[1], rx, ry === undefined ? rx * .5 : ry, 'rgba(44,26,20,.3)'); }
  function barrel(x, y, z, k) { k = k || 1; if (!z) contact(x, y, 5.5 * k); at(x, y, z || 0, () => { g.scale(k, k); g.beginPath(); g.moveTo(-3.4, -8); g.quadraticCurveTo(-5, -4, -3.4, 0); g.quadraticCurveTo(0, 2, 3.4, 0); g.quadraticCurveTo(5, -4, 3.4, -8); g.closePath(); const q = g.createLinearGradient(-4, 0, 4, 0); q.addColorStop(0, '#c08a52'); q.addColorStop(.5, '#96643a'); q.addColorStop(1, '#5c3a26'); g.fillStyle = q; g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); seg(-4, -5.6, 4, -5.6, '#4a3c38', .9); seg(-4, -2.2, 4, -2.2, '#4a3c38', .9); disc(0, -8, 3.4, 1.5, [176, 128, 80], 1); }); }
  function sack(x, y, z, c) { if (!z) contact(x, y, 5); at(x, y, z || 0, () => { g.beginPath(); g.moveTo(-1.4, -7); g.bezierCurveTo(-6, -5, -5, 1, -3, 1); g.quadraticCurveTo(0, 2, 3, 1); g.bezierCurveTo(5, 1, 6, -5, 1.4, -7); g.closePath(); const q = g.createLinearGradient(-4, 0, 5, 0); q.addColorStop(0, css(mul(c || [226, 200, 150], 1.05))); q.addColorStop(1, css(mul(c || [226, 200, 150], .62))); g.fillStyle = q; g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); shape([[-2, -9], [2, -9], [1, -6.6], [-1, -6.6]], mul(c || [226, 200, 150], .9)); }); }
  function crate(x, y, z, s, fill) { s = s || .24; const h = s * 1.05; if (!z) contact(x + s / 2, y + s / 2, s * 34); box(x, y, x + s, y + s, z || 0, (z || 0) + h, (W, H) => { planks(LWOOD, 3)(W, H); g.strokeStyle = css(DWOOD); g.lineWidth = 1.2; g.strokeRect(.5, .5, W - 1, H - 1); }, mul(DWOOD, .8)); if (fill) for (let i = 0; i < 9; i++) { const p = P(x + s * rr(.18, .82), y + s * rr(.18, .82), (z || 0) + h + .03); disc(p[0], p[1], 1.7, 1.6, jit(fill, .15), 1); } }
  function logPile(x, y, len, n, r, ax) { // stacked logs whose ends face the viewer
    contact(x + (ax === 'x' ? len / 2 : n * r), y + (ax === 'x' ? n * r : len / 2), len * 26, len * 13); r = r || .11;
    for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) {
      const o = r + (2 * i + row) * r, z = r * 1.25 + row * r * 1.95, rad = r * 30, c = jit([140, 96, 58], .14);
      const a = ax === 'x' ? [x, y + o, z] : [x + o, y, z], b = ax === 'x' ? [x + len, y + o, z] : [x + o, y + len, z];
      line([a, b], INK, rad * 2 + 1); line([a, b], c, rad * 2 - .2); g.save(); g.translate(0, -rad * .45); line([a, b], css(mul(c, 1.3), .7), rad * .6); g.restore();
      (ax === 'x' ? onR : onL)(b[0], b[1], b[2], () => { disc(0, 0, rad, rad * 1.05, [222, 178, 118], 1); g.strokeStyle = 'rgba(130,80,40,.7)'; g.lineWidth = .6; for (const q of [.35, .68]) { g.beginPath(); g.arc(0, 0, rad * q, 0, 7); g.stroke(); } });
    }
  }
  function plankStack(x, y, w, d, n) { contact(x + w / 2, y + d / 2, (w + d) * 22, (w + d) * 10); for (let i = 0; i < n; i++) box(x, y, x + w, y + d, i * .08, i * .08 + .07, plain(jit(LWOOD, .12)), jit([206, 164, 108], .08), 0, 0, { ao: 0 }); for (let k = 1; k < 4; k++) line([[x, y + d * k / 4, n * .08], [x + w, y + d * k / 4, n * .08]], 'rgba(90,54,30,.6)', .7); }
  function rocks(x, y, n, sp, c, s) { const L = []; contact(x, y, sp * 40); for (let i = 0; i < n; i++) L.push([x + rr(-sp, sp), y + rr(-sp, sp)]); L.sort((a, b) => a[0] + a[1] - b[0] - b[1]); for (const [a, b] of L) rock(a, b, 0, (s || 4) * rr(.7, 1.25), jit(c, .14)); }
  function rock(x, y, z, s, c) { at(x, y, z, () => { const t = [-s * .1, -s * .55]; shape([[-s, 0], [-s * .75, -s * .7], [-s * .1, -s * 1.15], [s * .7, -s * .8], [s, -s * .05], [s * .3, s * .35], [-s * .5, s * .35]], c); shape([[-s, 0], [-s * .75, -s * .7], [-s * .1, -s * 1.15], t, [-s * .5, s * .35]], mul(c, 1.25), 0); shape([[s, -s * .05], [s * .3, s * .35], [-s * .5, s * .35], t], mul(c, .72), 0); }); }
  function hay(x, y, s) { contact(x, y, s * 1.2); at(x, y, 0, () => { g.beginPath(); g.moveTo(-s, 0); g.bezierCurveTo(-s * .8, -s * 1.1, -s * .2, -s * 1.3, 0, -s * 1.25); g.bezierCurveTo(s * .5, -s * 1.2, s * .9, -s * .5, s, 0); g.quadraticCurveTo(0, s * .6, -s, 0); g.fillStyle = '#c89a44'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke(); g.save(); g.clip(); for (let i = 0; i < s * 14; i++) { const a = rr(-1, 1), b = rnd(); seg(a * s, -b * s * 1.2, a * s + rr(-3, 3), -b * s * 1.2 + rr(1, 4), css(jit(a > .3 ? [160, 112, 48] : [230, 188, 96], .18), .9), .7); } g.restore(); }); }
  function fence(x0, y0, x1, y1, h) { h = h || .32; const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / .42)), at2 = t => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; for (const z of [h * .45, h * .85]) beam([x0, y0, z], [x1, y1, z], [160, 116, 72], 1.5); for (let i = 0; i <= n; i++) { const p = at2(i / n); beam([p[0], p[1], 0], [p[0], p[1], h * 1.1], WOOD, 2.1); } }
  function wheel(L, x, y, z, r) { (L ? onL : onR)(x, y, z, () => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.strokeStyle = INK; g.lineWidth = 3.2; g.stroke(); g.strokeStyle = css(WOOD); g.lineWidth = 2; g.stroke(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .2; seg(0, 0, Math.cos(a) * r, Math.sin(a) * r, LWOOD, 1.2); } disc(0, 0, r * .24, r * .24, DWOOD, 1); }); }
  function dummy(x, y) { contact(x, y, 5); beam([x, y, 0], [x, y, .75], DWOOD, 2); at(x, y, .42, () => { seg(-8, -4, 8, -4, INK, 3.4); seg(-8, -4, 8, -4, [206, 164, 88], 2.4); disc(0, -1.5, 4, 6, [210, 168, 90], 1); rect(-3.6, -2.6, 7.2, 2.2, T); disc(0, -10.5, 3.2, 3.4, [222, 184, 108], 1); seg(-1.5, -7.6, 1.5, -7.6, DWOOD, 1); }); }
  function rack(x, y, w) { contact(x + w / 2, y, w * 24, 5); for (let i = 0; i < 5; i++) { const q = x + w * (i + .5) / 5; if (i % 2) { beam([q, y - .06, 0], [q, y - .06, .9], LWOOD, 1); at(q, y - .06, .9, () => shape([[-1.8, 0], [0, -5], [1.8, 0]], [206, 212, 218])); } else { beam([q, y - .06, .16], [q, y - .06, .62], [206, 212, 218], 1.7); beam([q - .07, y - .06, .62], [q + .07, y - .06, .62], GOLD, 1); beam([q, y - .06, .64], [q, y - .06, .74], DWOOD, 1.2); } } for (const q of [x, x + w]) beam([q, y, 0], [q, y, .55], DWOOD, 2); beam([x, y, .5], [x + w, y, .5], WOOD, 2); beam([x, y, .2], [x + w, y, .2], WOOD, 1.6); }
  function target(x, y, L, r) { r = r || 9; const z = .52; contact(x, y, 9, 4); beam([x - (L ? .16 : 0), y - (L ? 0 : .16), 0], [x, y - .05, .85], DWOOD, 1.8); beam([x + (L ? .16 : 0), y + (L ? 0 : .16), 0], [x, y - .05, .85], DWOOD, 1.8); (L ? onL : onR)(x, y, z, () => { disc(1.4, -.3, r + .8, r + .8, [150, 106, 54], 1); disc(0, 0, r, r, [232, 206, 146], 1); disc(0, 0, r * .8, r * .8, [250, 244, 226]); disc(0, 0, r * .6, r * .6, T); disc(0, 0, r * .38, r * .38, [250, 244, 226]); disc(0, 0, r * .18, r * .18, [212, 60, 40]); if (!L) disc(0, 0, r, r, 'rgba(38,18,52,.22)'); }); at(x, y, z, () => { for (const [a, b] of [[1, -1], [-3, 3], [3, 4]]) { seg(a, b, a - 7, b + 1.5, DWOOD, 1); seg(a - 5.5, b + .4, a - 8, b - .2, '#fff4dc', 1); seg(a - 5.5, b + 1.8, a - 8, b + 2.6, '#fff4dc', 1); } }); }
  function awning(x0, y0, x1, y1, zb, zf, c1, c2, ax) { // sloped striped cloth; high at the back, low at the front
    const ph = (x, y, z) => beam([x, y, 0], [x, y, z], A >= 4 ? [196, 160, 100] : WOOD, 2); ph(x0, y0, zb); const Lx = ax === 'x'; ph(Lx ? x1 : x0, Lx ? y0 : y1, zb);
    return () => {
      ph(Lx ? x0 : x1, Lx ? y1 : y0, zf); ph(x1, y1, zf); const n = Math.round((Lx ? x1 - x0 : y1 - y0) / .17), o = .08;
      const stripes = (W, H) => { for (let i = 0; i < n; i++) rect(i * W / n, 0, W / n + .4, H, i % 2 ? c2 : c1); const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, 'rgba(255,250,220,.25)'); q.addColorStop(.6, 'rgba(90,40,40,.12)'); q.addColorStop(1, 'rgba(255,240,210,.12)'); g.fillStyle = q; g.fillRect(0, 0, W, H); };
      if (Lx) { const v = [0, y1 - y0 + 2 * o, zf - zb], l = Math.hypot(v[1] * 32, v[2] * ZH); surf([[x0 - o, y0 - o, zb], [x1 + o, y0 - o, zb], [x1 + o, y1 + o, zf], [x0 - o, y1 + o, zf]], [x0 - o, y0 - o, zb], [1 / 32, 0, 0], v.map(q => q / l), (x1 - x0 + 2 * o) * 32, l, stripes, 0); poly([[x1 + o, y0 - o, zb], [x1 + o, y1 + o, zf], [x1 + o, y1 + o, zf - .1]], mul(c1, .55)); onL(x0 - o, y1 + o, zf, () => scallop((x1 - x0 + 2 * o) * 32, n, c1, c2, 1)); }
      else { const v = [x1 - x0 + 2 * o, 0, zf - zb], l = Math.hypot(v[0] * 32, v[2] * ZH); surf([[x0 - o, y1 + o, zb], [x0 - o, y0 - o, zb], [x1 + o, y0 - o, zf], [x1 + o, y1 + o, zf]], [x0 - o, y1 + o, zb], [0, -1 / 32, 0], v.map(q => q / l), (y1 - y0 + 2 * o) * 32, l, stripes, .12); poly([[x0 - o, y1 + o, zb], [x1 + o, y1 + o, zf], [x1 + o, y1 + o, zf - .1]], mul(c1, .7)); onR(x1 + o, y1 + o, zf, () => scallop((y1 - y0 + 2 * o) * 32, n, c1, c2, .74)); }
    };
  }
  function scallop(W, n, c1, c2, k) { const w = W / n; for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w + w, 0); g.lineTo(i * w + w, 2.6); g.quadraticCurveTo(i * w + w / 2, 6.6, i * w, 2.6); g.closePath(); g.fillStyle = css(mul(i % 2 ? c2 : c1, k * .94)); g.fill(); g.strokeStyle = INK; g.lineWidth = .6; g.stroke(); } }
  function table(x0, y0, x1, y1, h, c, goods) { contact((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0 + y1 - y0) * 20, (x1 - x0 + y1 - y0) * 9); box(x0, y0, x1, y1, 0, h, c ? plain(c) : planks(LWOOD, 3.5), [206, 164, 108]); if (goods) { const nx = Math.max(1, Math.round((x1 - x0) / .2)), ny = Math.max(1, Math.round((y1 - y0) / .2)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const cc = goods[(i + j) % goods.length], X = x0 + (x1 - x0) * (i + .5) / nx, Y = y0 + (y1 - y0) * (j + .5) / ny; for (let k = 0; k < 4; k++) { const p = P(X + rr(-.06, .06), Y + rr(-.06, .06), h + .04 + (k === 3 ? .06 : 0)); disc(p[0], p[1], 1.9, 1.8, jit(cc, .14), 1); } } } }
  function pot(x, y, c, k) { k = k || 1; contact(x, y, 4 * k); at(x, y, 0, () => { g.scale(k, k); g.beginPath(); g.moveTo(-1.8, -8); g.lineTo(-1.4, -6.6); g.bezierCurveTo(-5.4, -5, -4, 0, -2, .4); g.lineTo(2, .4); g.bezierCurveTo(4, 0, 5.4, -5, 1.4, -6.6); g.lineTo(1.8, -8); g.closePath(); const q = g.createLinearGradient(-4, 0, 4, 0); q.addColorStop(0, css(mul(c, 1.25))); q.addColorStop(1, css(mul(c, .6))); g.fillStyle = q; g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); disc(0, -8, 1.9, .8, [60, 34, 26], 1); }); }
  function well(x, y) { contact(x, y, 13); cyl(x, y, .24, 0, .3, { h: 4, w: 6 }); ring(x, y, .24, .3, mul(stoneCol(), 1.05)); ring(x, y, .17, .3, [40, 58, 74]); beam([x - .2, y + .2, .25], [x - .2, y + .2, .85], WOOD, 2); beam([x + .2, y - .2, .25], [x + .2, y - .2, .85], WOOD, 2); at(x, y, .86, () => { shape([[-14, 3], [0, -8], [14, 3], [0, 6]], ROOF[A][0]); shape([[0, -8], [14, 3], [0, 6]], mul(ROOF[A][0], .72)); }); beam([x, y, .5], [x, y, .75], [220, 200, 160], .7); }
  function bush(x, y, s, fl) { contact(x, y, s * 1.1); at(x, y, 0, () => { for (let i = 0; i < 9; i++) { const a = rr(-1, 1), b = rnd(); disc(a * s * .75, -s * .35 - b * s * .55, s * .42, s * .36, snowed(jit(mix([74, 106, 48], [128, 152, 70], b * (a < 0 ? 1 : .5)), .1), .1 + b * .75)); } if (fl) for (let i = 0; i < 6; i++) disc(rr(-.8, .8) * s, -rr(.1, 1) * s, 1, 1, fl); }); }
  function chimney(x, y, s, z0, z1) { box(x - s, y - s, x + s, y + s, z0, z1, stone(A >= 3 ? stoneCol() : [156, 132, 114], 4, 6, .14), 0); box(x - s - .03, y - s - .03, x + s + .03, y + s + .03, z1, z1 + .08, plain(mul(stoneCol(), .95)), [58, 40, 38]); }
  function horse(x, y, z, c, k) { at(x, y, z, () => { g.scale(k, k); const m = mul(c, .4); // head and neck, looking to the lower left
    g.beginPath(); g.moveTo(7, 6); g.bezierCurveTo(7, -4, 4, -10, 0, -12); g.lineTo(-.5, -15); g.lineTo(-3, -12); g.bezierCurveTo(-6, -10, -8, -5, -10.5, -2.6); g.bezierCurveTo(-11, 0, -8.5, 1.4, -7, .4); g.bezierCurveTo(-5, -1.4, -3.6, -2.4, -2, -3); g.bezierCurveTo(-2.6, 1, -3, 3, -3, 6); g.closePath(); const q = g.createLinearGradient(-9, 0, 7, 0); q.addColorStop(0, css(mul(c, 1.25))); q.addColorStop(1, css(mul(c, .7))); g.fillStyle = q; g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.moveTo(-1.5, -14); g.bezierCurveTo(6, -13, 9.5, -5, 8, 5); g.lineTo(5, 4); g.bezierCurveTo(5.6, -4, 3, -9, -1, -11.4); g.closePath(); g.fillStyle = css(m); g.fill(); disc(-4.6, -7.6, .9, .9, '#1c100c'); disc(-9.4, -.9, .6, .6, '#1c100c'); seg(-7.4, -4.6, -5, -1.6, T, 1.3); seg(-3.4, -11, -2.4, -3.2, T, 1.3); }); }

  /* ---------- ground, scaffolding ---------- */
  const soil = new Map(); // soft earth patches, shared by all sprites of a size (half resolution is plenty)
  function ground(sz, k, c) {
    c = c || [126, 100, 68]; if (SNOW) c = mix(c, WHITE, .72); const a = k || .5, key = sz + '|' + a + '|' + c, w = sz * 64 + 32, h = sz * 32 + 32; let e = soil.get(key);
    if (!e) { const kg = g, kr = rnd; e = document.createElement('canvas'); e.width = w; e.height = h; g = e.getContext('2d'); g.translate(w / 2, 16); rnd = rng(sz * 37 + c[0]); paintGround(sz, a, c); g = kg; rnd = kr; soil.set(key, e); }
    g.drawImage(e, -w / 2, -16, w, h);
  }
  function paintGround(sz, a, c) {
    const n = Math.ceil(sz * 5);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i + .5) / n * sz, y = (j + .5) / n * sz, e = Math.min(x, y, sz - x, sz - y); if (e < .22 && rnd() < .35) continue; const p = P(x + rr(-.08, .08), y + rr(-.08, .08)), r = Math.min(rr(9, 15), 6 + e * 26); g.save(); g.translate(p[0], p[1]); g.scale(1, .5); const q = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.5), cc = jit(c, .1); q.addColorStop(0, css(cc, a)); q.addColorStop(.5, css(cc, a * .55)); q.addColorStop(1, css(cc, 0)); g.fillStyle = q; g.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3); g.restore(); }
    for (let i = 0; i < sz * sz * 9; i++) { const p = P(rr(.1, sz - .1), rr(.1, sz - .1)); disc(p[0], p[1], rr(.6, 1.8), rr(.4, .9), css(rnd() < .5 ? [92, 70, 48] : [182, 156, 116], .6)); }
  }
  function yard(x0, y0, x1, y1, c) { // paved or trodden yard, better with each age
    if (A >= 3) surf([[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]], [x0, y0, 0], [1 / 32, 0, 0], [0, 1 / 32, 0], (x1 - x0) * 32, (y1 - y0) * 32, stone(c || (A >= 4 ? [198, 190, 174] : [176, 158, 130]), 8, 9, .09), 0, 'x'); else poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], css([176, 144, 98], .35), 0);
  }
  function floorShade(x0, y0, x1, y1) { const o = .1; poly([[x0 - .03, y0], [x1 + o, y0], [x1 + o, y1 + o], [x0 - .03, y1 + o]], 'rgba(44,24,24,.28)', 0); }
  function scaffold(x0, y0, x1, y1, h) {
    const o = .13, c = [190, 146, 92], nx = Math.max(1, Math.round((x1 - x0) / .75)), ny = Math.max(1, Math.round((y1 - y0) / .75)), Y = y1 + o, X = x1 + o, lv = []; for (let z = .55; z < h; z += .6) lv.push(z);
    for (const z of lv) { poly([[x0, y1, z], [X, y1, z], [X, Y, z], [x0, Y, z]], [204, 162, 106]); poly([[x1, y0, z], [X, y0, z], [X, Y, z], [x1, Y, z]], [170, 128, 84]); }
    for (let i = 0; i <= nx; i++) { const x = x0 + (X - x0) * i / nx; beam([x, Y, 0], [x, Y, h + .15], c, 1.5); } for (let i = 0; i < ny; i++) { const y = y0 + (Y - y0) * i / ny; beam([X, y, 0], [X, y, h + .15], mul(c, .8), 1.5); }
    if (lv.length) { beam([x0, Y, 0], [x0 + (X - x0) / nx, Y, lv[0]], c, 1.1); beam([X, Y - (Y - y0) / ny, 0], [X, Y, lv[0]], mul(c, .8), 1.1); }
  }
  function halfWalls(x0, y0, x1, y1, h, part) {
    const t = .13, tex = wallTex(), top = A < 3 ? LWOOD : mul(stoneCol(), 1.05), o = { ao: .15 }; if (part !== 2) poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [150, 122, 84]);
    const run = (a, b, ax, f) => { const n = Math.max(2, Math.round((b - a) / .55)), s = (b - a) / n; for (let i = 0; i < n; i++) { const z = h * [1, .72, .9, .6, 1][(i * 2 + (ax === 'x' ? 0 : 1)) % 5]; ax === 'x' ? box(a + s * i, f, a + s * i + s, f + t, 0, z, tex, top, 0, 0, o) : box(f, a + s * i, f + t, a + s * i + s, 0, z, tex, top, 0, 0, o); } };
    if (part !== 2) { run(x0, x1, 'x', y0); run(y0, y1, 'y', x0); } if (part !== 1) { run(y0, y1, 'y', x1 - t); run(x0, x1, 'x', y1 - t); }
  }
  function foundation(sz, mass) {
    ground(sz, .62, [140, 108, 72]); const a = .18, b = sz - .18;
    for (const m of mass) { const q = m.length === 4 && m[3] < 0 ? null : m; if (!q) continue; poly([[m[0], m[1]], [m[2], m[1]], [m[2], m[3]], [m[0], m[3]]], [112, 82, 56]); halfLow(m[0], m[1], m[2], m[3]); }
    if (sz > 1) { logPile(sz * .56, sz * .7, sz * .22, 2, .08, 'x'); rocks(sz * .3, sz * .78, 5 + sz, .06 * sz, stoneCol(), 3.6); plankStack(sz * .7, sz * .3, sz * .1, sz * .26, 4); }
    const st = [[a, a], [b, a], [a, b], [b, b]]; line([[a, a, .3], [b, a, .3], [b, b, .3], [a, b, .3], [a, a, .3]], 'rgba(246,226,176,.9)', .8); for (const s of st) { beam([s[0], s[1], 0], [s[0], s[1], .42], LWOOD, 2); at(s[0], s[1], .42, () => shape([[0, 0], [6, 1.5], [0, 4]], T)); }
  }
  function halfLow(x0, y0, x1, y1) { const s = stone([168, 156, 138], 4, 7, .12), t = .12, c = [184, 172, 152], o = { ao: 0 }; box(x0, y0, x1, y0 + t, 0, .1, s, c, 0, 0, o); box(x0, y0, x0 + t, y1, 0, .1, s, c, 0, 0, o); box(x1 - t, y0, x1, y1, 0, .1, s, c, 0, 0, o); box(x0, y1 - t, x1, y1, 0, .1, s, c, 0, 0, o); }

  const HUB = [1.0, 1.56, 1.42]; let noSails = false; const inks = {};
  function sailInk() { return { cloth: [css([248, 236, 206]), css(mix(T, [255, 250, 235], .12))], hub: css(A >= 4 ? GOLD : DWOOD), wood: css(WOOD), dark: css(DWOOD) }; }
  function drawSails(angle, k) { // origin = hub; the wheel turns in the plane of the lit wall
    g.save(); g.transform(1, .5, 0, 1, 0, 0); g.rotate(angle); const L = 33, ca = [1, 0, -1, 0], sa = [0, 1, 0, -1], pt = (i, x, y, m) => { const X = x * ca[i] - y * sa[i], Y = x * sa[i] + y * ca[i]; m ? g.moveTo(X, Y) : g.lineTo(X, Y); };
    const cloth = i => { pt(i, .9, -L + .5, 1); pt(i, 7.9, -L + .5); pt(i, 7.9, -7.5); pt(i, .9, -7.5); g.closePath(); };
    for (let c = 0; c < 2; c++) { g.beginPath(); cloth(c); cloth(c + 2); g.fillStyle = k.cloth[c]; g.fill(); }
    g.beginPath(); for (let i = 0; i < 4; i++) { cloth(i); for (let y = -L + 5.5; y < -9; y += 5) { pt(i, .9, y, 1); pt(i, 7.9, y); } } g.strokeStyle = k.dark; g.lineWidth = .8; g.stroke();
    g.beginPath(); g.moveTo(0, -L); g.lineTo(0, L); g.moveTo(-L, 0); g.lineTo(L, 0); g.lineCap = 'round'; g.strokeStyle = 'rgb(62,38,26)'; g.lineWidth = 2.9; g.stroke(); g.strokeStyle = k.wood; g.lineWidth = 1.7; g.stroke(); disc(0, 0, 3, 3, k.hub, 1); g.restore();
  }
  function sails(ctx, x, y, angle, color, age) { const kg = g, a = Math.max(1, Math.min(5, age || 1)), key = color + a; let k = inks[key]; if (!k) { const kA = A, kT = T; A = a; T = hex(color || '#2f74d8'); k = inks[key] = sailInk(); A = kA; T = kT; } g = ctx; const p = P(HUB[0], HUB[1], HUB[2]); g.save(); g.translate(x + p[0], y + p[1]); drawSails(angle, k); g.restore(); g = kg; }

  /* ---------- the buildings ---------- */
  const BLOOM = [[236, 120, 110], [250, 220, 120], [240, 236, 226]];
  const B = {
    house(v) {
      const w = .82, h = .8, sx = v === 1;
      if (sx) {
        const [x0, y0, x1, y1] = [.4, .3, 1.6, 1.68]; floorShade(x0, y0, x1, y1);
        box(x0, y0, x1, y1, 0, w, wallTex(), 0, (W, H) => { door(W * .5 - 4, 8, 14.5, H, { team: 1 }); win(5, 7, 5, 6); win(W - 10, 7, 5, 6); }, (W, H) => { win(W * .3 - 3, 7, 6, 6.5, { sh: 1 }); win(W * .72 - 3, 7, 6, 6.5, { sh: 1 }); });
        gable('y', x0, y0, x1, y1, w, h, { deco: (W, H) => win(W / 2 - 2.5, H * .45, 5, 6) }); chimney(1, 1, .11, 1.42, 1.86); barrel(1.78, 1.2); bush(1.74, .6, 6, [236, 120, 110]); bush(.42, 1.82, 5);
      } else {
        const [x0, y0, x1, y1] = [.3, .4, 1.68, 1.6]; floorShade(x0, y0, x1, y1);
        box(x0, y0, x1, y1, 0, w, wallTex(), 0, (W, H) => { door(v ? 7 : W * .6, 8, 14.5, H, { team: 1 }); win(v ? 25 : 8, 7, 6, 6.5, { sh: 1 }); if (v) win(36, 7, 4, 6.5); }, (W, H) => win(W / 2 - 3, 7, 6, 6.5));
        gable('x', x0, y0, x1, y1, w, h, { deco: (W, H) => win(W / 2 - 2.5, H * .45, 5, 6) }); chimney(1, 1, .11, 1.42, 1.86);
        if (v) { logPile(1.0, 1.7, .34, 2, .06, 'x'); pot(.5, 1.8, [180, 96, 60], .9); } else { bush(.5, 1.8, 6, [250, 220, 120]); bush(.8, 1.84, 4.5, [250, 220, 120]); sack(1.8, 1.0); }
      }
    },
    townhouse(v) { // a cottage that has done well: two storeys, narrow and tall
      const w = 1.32, up = (n, t) => (W, H) => { for (let i = 0; i < n; i++) { const x = W * (i + .5) / n - 3; win(x, 5.5, 6, 7.5, { sh: n < 3 }); if (!t || i !== t - 1) win(x, H - 14.5, 6, 7.5); } rect(0, H * .52, W, 1.6, A >= 3 ? mul(stoneCol(), 1.12) : DWOOD); if (t) door(W * (t - .5) / n - 4, 8, 15, H, { team: 1, open: 0 }); };
      if (v === 1) {
        const [x0, y0, x1, y1] = [.42, .3, 1.58, 1.66]; floorShade(x0, y0, x1, y1);
        box(x0, y0, x1, y1, 0, w, wallTex(), 0, up(2, 1), up(2)); gable('y', x0, y0, x1, y1, w, .78, { deco: (W, H) => win(W / 2 - 2.5, H * .45, 5, 6.5) }); chimney(.82, .72, .11, 1.7, 2.34);
        bed(1.62, .35, 1.84, 1.6, BLOOM); bush(.4, 1.84, 5, [236, 120, 110]); pot(1.5, 1.84, [180, 96, 60], .9);
      } else {
        const [x0, y0, x1, y1] = [.32, .42, 1.68, 1.58]; floorShade(x0, y0, x1, y1);
        box(x0, y0, x1, y1, 0, w, wallTex(), 0, up(3, v ? 1 : 2), up(2)); gable('x', x0, y0, x1, y1, w, .76, { deco: (W, H) => win(W / 2 - 2.5, H * .45, 5, 6.5) }); chimney(v ? .7 : 1.3, 1, .11, 1.7, 2.34);
        if (v) { bush(1.2, 1.82, 5.5, [250, 220, 120]); bush(1.5, 1.8, 4.5); } else { bed(.34, 1.64, .84, 1.86, BLOOM); bed(1.2, 1.64, 1.66, 1.86, BLOOM); }
      }
    },
    manor(v) { // the best address in town: a hall with a wing, dormers and a clipped front garden
      const w = 1.42, face = (n, t) => (W, H) => { for (let i = 0; i < n; i++) { const x = W * (i + .5) / n - 3; win(x, 5.5, 6, 8.5, { gilt: 1, sh: n < 4 }); if (!t || i !== t - 1) win(x, H - 16, 6, 9, { gilt: 1 }); } rect(0, H * .5, W, 1.8, A >= 3 ? mul(stoneCol(), 1.16) : LWOOD); if (t) { const x = W * (t - .5) / n; door(x - 4.5, 9, 17, H, { gilt: 1, team: 1, arch: 1 }); } };
      const dormer = x => { box(x, 1.02, x + .3, 1.42, w + .1, w + .38, gableTex(), 0, (W, H) => win(W / 2 - 1.8, 1.4, 3.6, 4.4)); gable('y', x, .94, x + .3, 1.42, w + .38, .2, { ov: .04 }); };
      const [x0, y0, x1, y1] = v === 1 ? [.2, .24, 1.8, 1.36] : [.2, .28, 1.74, 1.38]; floorShade(x0, y0, x1, y1);
      box(x0, y0, x1, y1, 0, w, wallTex(), 0, face(v === 1 ? 5 : 4, v === 1 ? 3 : 2), face(2));
      if (v === 1) hip(x0, y0, x1, y1, w, .72); else gable('x', x0, y0, x1, y1, w, .8, { deco: (W, H) => win(W / 2 - 2.5, H * .45, 5, 6.5, { gilt: 1 }) });
      if (v === 1) { dormer(.62); dormer(1.08); } else dormer(.42);
      chimney(v === 1 ? .5 : .45, .8, .11, 1.8, 2.5); chimney(1.45, .8, .11, 1.8, 2.5);
      if (v !== 1) { const a = 1.12, b = 1.72; floorShade(a, 1.3, b, 1.66); box(a, 1.3, b, 1.66, 0, 1.2, wallTex(), 0, (W, H) => { win(W / 2 - 3.5, 5, 7, 8, { gilt: 1 }); win(W / 2 - 3.5, H - 15, 7, 9, { gilt: 1 }); }, (W, H) => win(W / 2 - 2, H * .4, 4, 7)); gable('y', a, 1.1, b, 1.66, 1.2, .5, { ov: .08, deco: (W, H) => win(W / 2 - 2, H * .45, 4, 5) }); }
      const green = [58, 104, 52]; for (const [a, b, c, d] of v === 1 ? [[.2, 1.8, .82, 1.88], [1.18, 1.8, 1.8, 1.88]] : [[.14, 1.8, .5, 1.88], [.86, 1.8, 1.8, 1.88]]) box(a, b, c, d, 0, .15, plain(green), mul(green, 1.25));
      if (v === 1) { bed(.24, 1.5, .8, 1.74, BLOOM); bed(1.2, 1.5, 1.76, 1.74, BLOOM); } else { bed(.18, 1.5, .5, 1.74, BLOOM); if (v) bush(1.0, 1.6, 5, [236, 150, 170]); else pot(1.02, 1.62, [180, 96, 60], .9); }
    },
    tc() {
      yard(.25, 2.0, 3.75, 3.75); yard(2.4, .3, 3.75, 2.2); floorShade(.35, .35, 2.65, 2.2);
      box(.35, .35, 2.65, 2.2, 0, 1.15, wallTex(), 0, (W, H) => { door(W / 2 - 8, 16, 23, H, { gilt: 1, team: 1, arch: 1 }); for (const x of [8, W - 16]) { win(x, 9, 7, 11, { gilt: 1 }); } banner(W / 2 - 19, 6, 7, 17); banner(W / 2 + 12, 6, 7, 17); }, (W) => win(W * .3, 9, 7, 11));
      gable('x', .35, .35, 2.65, 2.2, 1.15, 1.1, { ov: .17, deco: (W, H) => win(W / 2 - 4, H * .5, 8, 8, { gilt: 1 }) });
      // dormers
      for (const x of [.75, 1.85]) { box(x, 1.45, x + .38, 1.95, 1.4, 1.72, gableTex(), 0, (W, H) => win(W / 2 - 2.2, 1.6, 4.4, 5)); gable('y', x, 1.3, x + .38, 1.95, 1.72, .26, { ov: .05 }); }
      // bell tower
      floorShade(2.5, .45, 3.4, 1.35); box(2.5, .45, 3.4, 1.35, 0, 2.05, wallTex(), 0, (W, H) => { win(W / 2 - 2.5, 14, 5, 9); win(W / 2 - 2.5, 32, 5, 8); }, (W, H) => { door(W / 2 - 4, 8, 14, H); banner(W / 2 - 4, 10, 8, 20); });
      box(2.44, .39, 3.46, 1.41, 2.05, 2.13, plain(A >= 4 ? GOLD : A === 3 ? [214, 196, 164] : DWOOD), [120, 90, 64]);
      const bell = (W, H) => { const w = 15, x = W / 2 - w / 2; opening(x - 1.6, 2, w + 3.2, H, 1); g.fillStyle = css(A >= 4 ? GOLD : A === 3 ? mul(ST3, 1.14) : LWOOD); g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke(); opening(x, 3.8, w, H, 1); g.fillStyle = '#2c1a1c'; g.fill(); g.save(); g.translate(W / 2, H - 4); g.beginPath(); g.moveTo(-1.6, -10); g.bezierCurveTo(-4.6, -8, -3.6, -3, -6, 0); g.quadraticCurveTo(0, 2.4, 6, 0); g.bezierCurveTo(3.6, -3, 4.6, -8, 1.6, -10); g.closePath(); const q = g.createLinearGradient(-6, 0, 6, 0); q.addColorStop(0, '#ffe79c'); q.addColorStop(.5, '#dca03c'); q.addColorStop(1, '#8a561e'); g.fillStyle = q; g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); disc(0, 1.6, 1.3, 1.3, '#4c2c16'); g.restore(); };
      box(2.54, .49, 3.36, 1.31, 2.13, 2.88, gableTex(), 0, bell, bell);
      hip(2.5, .45, 3.4, 1.35, 2.88, .6, .08); pole(2.95, .9, 3.4, 3.95);
      // market yard
      let top = awning(.45, 2.62, 1.55, 3.4, 1.0, .72, T, [246, 232, 200], 'x'); table(.6, 2.95, 1.4, 3.25, .32, 0, [[214, 74, 50], [236, 176, 60], [116, 156, 62]]); top();
      well(2.35, 2.75); crate(.4, 3.5, 0, .22, [222, 120, 50]); barrel(1.75, 3.55); barrel(1.95, 3.6, 0, .9); sack(1.55, 3.68); sack(3.4, 1.75); sack(3.55, 1.9, 0, [206, 178, 126]);
      top = awning(2.75, 2.35, 3.45, 3.35, .98, .72, [236, 186, 74], [250, 238, 208], 'y'); table(3.0, 2.5, 3.3, 3.2, .3, 0, [[176, 120, 190], [226, 206, 130], [196, 84, 60]]); top();
      crate(2.45, 3.45, 0, .26, [150, 180, 70]); crate(2.75, 3.5, 0, .2); pot(3.2, 3.62, [186, 100, 62]);
    },
    mill() {
      const cx = .98, cy = .95; floorShade(.5, .5, 1.45, 1.45); const z = 1.35;
      if (A === 1) cyl(cx, cy, .56, 0, z, { r1: .44, h: 40, w: 4.5, c: WOOD, j: .14, brick: 0 }); else if (A === 2) { cyl(cx, cy, .57, 0, .3, { r1: .55 }); cyl(cx, cy, .54, .3, z, { r1: .43, h: 14, w: 13, c: [230, 210, 170], j: .04, brick: 0 }); for (let i = 0; i <= 4; i++) { const a = .1 + i * .73; line([[cx + Math.cos(a - Math.PI / 4) * .54, cy + Math.sin(a - Math.PI / 4) * .54, .3], [cx + Math.cos(a - Math.PI / 4) * .43, cy + Math.sin(a - Math.PI / 4) * .43, z]], DWOOD, 1.9); } band(cx, cy, .54, .3, DWOOD, 1.6); band(cx, cy, .485, .82, DWOOD, 1.6); } else cyl(cx, cy, .57, 0, z, { r1: .43 });
      onR(1.48, 1.2, 0, () => door(2, 8, 14, 0)); onR(1.4, 1.0, .85, () => win(0, 0, 5, 6));
      cone(cx, cy, .55, z, .75);
      // sails, on the lit side
      const [hx, hy, hz] = HUB; beam([cx, cy + .3, hz], [hx, hy + .02, hz], DWOOD, 3.4);
      if (!noSails) at(HUB[0], HUB[1], HUB[2], () => drawSails(-.23, sailInk()));
      sack(1.62, 1.45); sack(1.78, 1.3, 0, [212, 184, 130]); sack(1.42, 1.72); hay(.35, 1.72, 8); at(1.72, .72, 0, () => { disc(0, -3, 6, 6, [176, 166, 150], 1); disc(0, -3, 1.6, 1.6, [60, 44, 40]); });
    },
    lumber() {
      const W = A >= 3 ? stoneCol() : WOOD; floorShade(.3, .3, 1.7, 1.0);
      wallL(.3, 1.7, .34, 0, .95, planks(mul(WOOD, .72), 4), 0); for (const x of [.32, 1.0, 1.68]) beam([x, .36, 0], [x, .36, .9], DWOOD, 2.6);
      plankStack(.45, .45, .7, .34, 5); logPile(1.25, .42, .38, 2, .08, 'y');
      for (const x of [.32, 1.0, 1.68]) beam([x, 1.0, 0], [x, 1.0, .92], W, A >= 3 ? 4 : 3); beam([.32, 1.0, .9], [1.68, 1.0, .9], DWOOD, 2.4);
      gable('x', .3, .32, 1.7, 1.0, .92, .52, { ov: .12 });
      logPile(.22, 1.25, .62, 3, .1, 'x');
      // saw horse, log and two-man saw
      contact(1.45, 1.45, 15, 7); for (const x of [1.22, 1.6]) { beam([x, 1.32, 0], [x, 1.52, .36], DWOOD, 1.8); beam([x, 1.55, 0], [x, 1.35, .36], DWOOD, 1.8); } beam([1.08, 1.43, .38], [1.76, 1.43, .38], [156, 108, 66], 5.4); onR(1.76, 1.43, .38, () => disc(0, 0, 2.8, 3, [226, 184, 124], 1));
      at(1.42, 1.43, .42, () => { g.rotate(-.62); shape([[-13, -2], [13, -2], [13, 0], [10, 2], [7, .4], [4, 2.4], [1, .4], [-2, 2.4], [-5, .4], [-8, 2.2], [-13, 0]], [208, 214, 220]); seg(-13, -5, -13, 1, DWOOD, 2.2); seg(13, -5, 13, 1, DWOOD, 2.2); });
      contact(1.05, 1.78, 7); cyl(1.05, 1.78, .13, 0, .2, { c: [130, 90, 56], h: 9, w: 4, brick: 0 }); ring(1.05, 1.78, .13, .2, [222, 178, 118]); at(1.05, 1.78, .22, () => { seg(1, 1, 8, -11, INK, 2.4); seg(1, 1, 8, -11, LWOOD, 1.5); shape([[-3, 2], [-1, -4], [3, -2], [2, 2.4]], [200, 206, 212]); }); banner2(1.7, 1.02, .95);
    },
    mine() {
      floorShade(.3, .3, 1.45, 1.1); box(.3, .3, 1.4, 1.05, 0, .82, A < 3 ? planks(WOOD, 4) : stoneTex(), 0, (W, H) => { rect(W * .28, 3, W * .46, H, '#241614'); const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, 'rgba(0,0,0,.3)'); q.addColorStop(1, 'rgba(230,150,60,.35)'); g.fillStyle = q; g.fillRect(W * .28, 3, W * .46, H); rect(W * .28 - 3, 1, 3.4, H, DWOOD); rect(W * .74, 1, 3.4, H, DWOOD); rect(W * .28 - 5, 0, W * .46 + 10, 3.6, WOOD); }, (W) => win(W / 2 - 3, 6, 5, 6));
      gable('x', .3, .3, 1.4, 1.05, .82, .55, {}); banner2(1.42, 1.07, .82);
      for (const y of [1.0, 1.25, 1.5, 1.75]) beam([.66, y + .06, 0], [1.14, y + .06, 0], DWOOD, 2.2); for (const x of [.76, 1.04]) line([[x, 1.0, .03], [x, 1.86, .03]], [150, 142, 140], 1.4);
      // ore cart
      contact(.9, 1.5, 17, 8); wheel(0, 1.12, 1.66, .1, 3.6); box(.68, 1.26, 1.12, 1.74, .14, .48, (W, H) => { planks([130, 88, 54], 4)(W, H); rect(0, 0, W, 2, '#6a605c'); rect(0, H - 2, W, 2, '#6a605c'); rect(1.4, 0, 1.6, H, '#6a605c'); rect(W - 3, 0, 1.6, H, '#6a605c'); }, [60, 40, 34]); for (let i = 0; i < 12; i++) { const a = i / 12; rock(.74 + rnd() * .32, 1.32 + a * .36, .48 + rr(0, .1), rr(3, 4.4), rnd() < .6 ? [236, 186, 62] : [168, 162, 156]); } wheel(1, .78, 1.75, .1, 3.6); wheel(1, 1.03, 1.75, .1, 3.6);
      rocks(1.62, .75, 9, .2, [170, 164, 156], 4.6); rocks(1.64, 1.42, 7, .15, [234, 184, 62], 4); logPile(.18, 1.35, .32, 2, .065, 'y'); at(1.5, 1.78, 0, () => { seg(-6, 1, 5, -12, INK, 2.4); seg(-6, 1, 5, -12, LWOOD, 1.5); g.beginPath(); g.moveTo(-2, -16); g.quadraticCurveTo(6, -15, 11, -6); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#b8bcc4'; g.lineWidth = 1.8; g.stroke(); });
    },
    farm(v, food) {
      const a = .08, b = 2.92, n = 11, s = (b - a - .16) / n; g.save();
      ground(3, .55, [112, 80, 52]); poly([[a, a], [b, a], [b, b], [a, b]], [122, 84, 52], 'rgba(70,44,26,.45)');
      for (let i = 0; i < n; i++) { const y = a + .08 + s * (i + .5); poly([[a + .05, y - s * .5], [b - .05, y - s * .5], [b - .05, y - s * .05], [a + .05, y - s * .05]], 'rgba(70,42,26,.55)', 0); poly([[a + .05, y - s * .05], [b - .05, y - s * .05], [b - .05, y + s * .34], [a + .05, y + s * .34]], css([164, 118, 74], .75), 0); }
      for (let i = 0; i < 160; i++) { const p = P(rr(a, b), rr(a, b)); disc(p[0], p[1], rr(.7, 2), rr(.4, 1), css(rnd() < .5 ? [88, 56, 34] : [182, 138, 92], .6)); }
      for (let i = 0; i < n; i++) { const y = a + .08 + s * (i + .5); for (let x = a + .12; x < b - .08; x += .105) { const h1 = rnd(), h2 = rnd(), h3 = rnd(), kind = i % 11 < 6 ? 0 : i % 11 < 9 ? 1 : 2; const p = P(x + (h1 - .5) * .04, y + (h2 - .5) * .05); if (h3 > food * 1.02) { if (h3 > .3 && h1 > .4) { seg(p[0], p[1], p[0] - 1, p[1] - 2, css([198, 164, 92], .8), .7); seg(p[0], p[1], p[0] + 1, p[1] - 2, css([170, 134, 72], .8), .7); } continue; }
        disc(p[0] + 1, p[1], 3, 1.3, 'rgba(50,30,20,.3)');
        if (kind === 0) for (let k = 0; k < 5; k++) { const dx = (k - 2) * 1.2 + rr(-.4, .4), t = rr(6, 8.6); seg(p[0] + dx * .4, p[1], p[0] + dx, p[1] - t, jit([168, 156, 62], .14), .8); seg(p[0] + dx, p[1] - t, p[0] + dx * 1.2 - .2, p[1] - t - 2.4, jit([238, 194, 82], .1), 1.5); }
        else if (kind === 1) { for (let k = 0; k < 5; k++) { const an = -Math.PI * (k + .5) / 5; seg(p[0], p[1] - .6, p[0] + Math.cos(an) * 3.4, p[1] - .6 + Math.sin(an) * 3.8, jit([98, 142, 56], .18), 1.5); } if (h1 > .55) disc(p[0], p[1] - .8, 1.3, 1.2, [222, 112, 50], 0); }
        else if (h2 > .3) { disc(p[0], p[1] - 1.8, 3.2, 2.7, [82, 128, 62], 1); disc(p[0] - .7, p[1] - 2.4, 1.9, 1.5, [146, 184, 98]); } } }
      fence(a, a, a + .75, a, .24); fence(a, a, a, a + .75, .24); fence(b - .5, b, b, b, .24); fence(b, b - .5, b, b, .24); fence(a, b, a + .4, b, .24); fence(b, a, b, a + .4, .24);
      { const p = P(b, b, .28); shape([[p[0], p[1]], [p[0] + 6, p[1] + 2], [p[0], p[1] + 4.4]], T); } g.restore();
    },
    barracks() {
      yard(.3, 1.45, 2.75, 2.75, A >= 4 ? [204, 188, 156] : 0); floorShade(.28, .28, 2.72, 1.35);
      box(.28, .28, 1.95, 1.3, 0, 1.0, wallTex(), 0, (W, H) => { door(W * .5 - 6, 12, 19, H, { arch: 1 }); win(6, 9, 5, 8); win(W - 11, 9, 5, 8); shield(W * .27, 13, 4.2); shield(W * .73, 13, 4.2); });
      gable('x', .28, .28, 1.95, 1.3, 1.0, .82, {});
      box(1.9, .25, 2.75, 1.42, 0, 1.45, wallTex(), 0, (W, H) => { banner(W / 2 - 4.5, 7, 9, 22); }, (W, H) => { win(W * .25, 9, 5, 8); win(W * .65, 9, 5, 8); door(W * .5 - 5, 9, 15, H); });
      if (A >= 3) { const c = stoneCol(); crenBox(1.85, .2, 2.8, 1.47, 1.45, .2, .3, c); } else gable('y', 1.9, .25, 2.75, 1.42, 1.45, .55, { ov: .1 }); pole(2.32, .8, 1.5, 2.6);
      fence(.22, 1.6, .22, 2.78); rack(.5, 1.78, .72); dummy(1.6, 1.95); dummy(2.25, 2.1); target(2.62, 1.75, 0, 7);
      // sparring ring
      { const p = P(1.25, 2.4); g.beginPath(); g.ellipse(p[0], p[1], 20, 10, 0, 0, 7); g.fillStyle = 'rgba(214,180,120,.55)'; g.fill(); g.strokeStyle = 'rgba(110,74,44,.5)'; g.lineWidth = 1.2; g.stroke(); } at(1.25, 2.4, 0, () => { for (const s of [1, -1]) { seg(-9 * s, 3, 9 * s, -5, INK, 2.8); seg(-9 * s, 3, 9 * s, -5, [212, 218, 224], 1.7); seg(-7.6 * s, 0, -5 * s, 4, GOLD, 1.4); } }); barrel(2.55, 2.4); fence(.22, 2.78, 1.1, 2.78); fence(1.9, 2.78, 2.78, 2.78); fence(2.78, 2.1, 2.78, 2.78);
    },
    range() {
      poly([[1.4, .3], [2.78, .3], [2.78, 2.78], [1.4, 2.78]], css([128, 146, 74], .45), 0); floorShade(.28, .28, 1.3, 2.7);
      box(.28, .28, 1.05, 2.7, 0, .9, wallTex(), 0, (W, H) => { door(W / 2 - 5, 10, 17, H, { team: 1 }); }, (W, H) => { for (let i = 0; i < 4; i++) win(W * (i + .5) / 4 - 4, 6, 8, 9, { arch: 0, dark: i % 2 }); });
      gable('y', .28, .28, 1.05, 2.7, .9, .72, { deco: (W, H) => shield(W / 2, H * .66, 4.4) });
      for (const y of [.35, 1.15, 1.95, 2.68]) beam([1.42, y, 0], [1.42, y, .66], A >= 3 ? stoneCol() : WOOD, 2.6); surf([[1.06, .28, .82], [1.5, .28, .64], [1.5, 2.75, .64], [1.06, 2.75, .82]], [1.06, 2.75, .82], [0, -1 / 32, 0], [.44 / 15, 0, -.18 / 15], 2.47 * 32, 15, roofTex, .2); trim([[1.5, .28, .64], [1.5, 2.75, .64]]);
      hay(1.75, .42, 10); hay(2.25, .4, 10); hay(2.65, .45, 8); target(1.75, .72, 1, 10); target(2.42, .72, 1, 10); target(2.62, 1.75, 0, 9);
      // bows on a stand, a big arrow barrel
      fence(1.65, 2.78, 2.78, 2.78); contact(1.8, 1.95, 9); beam([1.62, 1.95, 0], [1.62, 1.95, .62], DWOOD, 2); beam([2.1, 1.95, 0], [2.1, 1.95, .62], DWOOD, 2); beam([1.62, 1.95, .55], [2.1, 1.95, .55], WOOD, 2); for (const x of [1.72, 1.87, 2.02]) at(x, 1.98, .36, () => { g.beginPath(); g.arc(4, 0, 9, 2.1, 4.2); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = '#b0743c'; g.lineWidth = 1.6; g.stroke(); seg(-.5, -7.8, -.5, 7.8, '#f6ead0', .6); });
      barrel(2.35, 2.38); at(2.35, 2.38, .3, () => { for (let i = -2; i < 3; i++) { seg(i, 0, i * 2, -8, LWOOD, .8); seg(i * 1.8, -6.4, i * 2.1, -9.4, i % 2 ? css(T) : '#fff4dc', 1.6); } }); pole(.66, 2.72, 1.5, 2.5); fence(2.78, 2.3, 2.78, 2.78);
    },
    stable() {
      floorShade(.28, .3, 2.72, 1.4); const st = .02;
      box(.28, .3, 2.72, 1.35, 0, 1.22, wallTex(), 0, (W, H) => { for (let i = 0; i < 3; i++) { const x = W * (i + .5) / 3 - 9; opening(x - 2, 2.5, 22, H, A >= 3); g.fillStyle = css(A >= 3 ? mul(stoneCol(), 1.12) : DWOOD); g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke(); opening(x, 4.6, 18, H, A >= 3); g.fillStyle = '#2a1814'; g.fill(); } }, (W, H) => { win(W / 2 - 4, 8, 8, 8, { sh: 1 }); });
      const hs = [[168, 104, 58], [232, 222, 206], [96, 64, 48]]; for (let i = 0; i < 3; i++) { const x = .28 + 2.44 * (i + .5) / 3; if (i !== 2) horse(x + .03, 1.42, .5, hs[i], 1.15); onL(x - 9 / 32, 1.36, .4, () => { planks(i % 2 ? mix(T, [120, 70, 40], .25) : [156, 108, 62], 3.4)(18, 10.4); g.strokeStyle = css(DWOOD); g.lineWidth = 1.3; g.strokeRect(0, 0, 18, 10.4); seg(1, 9, 17, 1, DWOOD, 1.2); }); }
      gable('x', .28, .3, 2.72, 1.35, 1.22, .74, { ov: .07, deco: (W, H) => { opening(W / 2 - 5, H * .42, 10, 11, 1); g.fillStyle = '#2a1814'; g.fill(); for (let i = 0; i < 26; i++) seg(W / 2 + rr(-4, 4), H * .42 + rr(6, 11), W / 2 + rr(-5, 5), H * .42 + rr(6, 13), jit([226, 184, 92], .15), 1); } });
      // gilded horseshoe sign on the roof
      box(1.2, 1.18, 1.8, 1.3, 1.4, 1.44, plain(DWOOD), 0); onL(1.5, 1.3, 1.6, () => { for (const [c, w] of [[INK, 5], [css(GOLD), 3.4]]) { g.beginPath(); g.arc(0, -3, 6, 2.5, .65); g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'butt'; g.stroke(); } });
      hay(2.45, 1.75, 13); at(2.4, 1.85, .2, () => { seg(-2, 6, 8, -16, INK, 2.2); seg(-2, 6, 8, -16, LWOOD, 1.3); });
      fence(.25, 1.75, .25, 2.75); // paddock with a grazing horse
      contact(1.35, 2.2, 19, 8); paddockHorse(1.35, 2.2); box(.45, 2.45, 1.05, 2.65, 0, .2, planks(WOOD, 4), [86, 138, 158]); fence(.25, 2.75, 1.9, 2.75); fence(2.4, 2.75, 2.76, 2.75); fence(2.76, 2.1, 2.76, 2.75); barrel(2.2, 2.45);
    },
    smithy() {
      yard(.3, 1.6, 2.75, 2.7); floorShade(.3, .3, 2.0, 1.6); // chimney stack behind, then hall
      box(.3, .3, 1.75, 1.55, 0, 1.0, wallTex(), 0, (W, H) => { door(6, 9, 16, H); win(W - 17, 8, 9, 9); }, () => { });
      gable('x', .3, .3, 1.75, 1.55, 1.0, .8, {});
      // forge: massive masonry hearth with an arched glowing mouth
      const M = stone(A >= 4 ? ST4 : [156, 134, 118], 5, 8, .14); floorShade(1.72, .4, 2.65, 1.5); box(1.72, .4, 2.62, 1.5, 0, .95, M, 0, forgeMouth, forgeMouth);
      const lip = (a, b, z0, z1) => { const p = [[1.72 + a, 1.5 - a], [2.62 - a, 1.5 - a], [2.62 - a, .4 + a]], q = [[1.72 + b, 1.5 - b], [2.62 - b, 1.5 - b], [2.62 - b, .4 + b]]; surf([[...p[0], z0], [...p[1], z0], [...q[1], z1], [...q[0], z1]], [1.72, 1.5 - b, z1], [1 / 32, 0, 0], [0, (b - a) / 20, -(z1 - z0) / 20], 29, 20, M, 0); surf([[...p[1], z0], [...p[2], z0], [...q[2], z1], [...q[1], z1]], [2.62 - b, 1.5, z1], [0, -1 / 32, 0], [(b - a) / 20, 0, -(z1 - z0) / 20], 36, 20, M, SHR); };
      lip(-.04, .24, .95, 1.45); box(1.96, .66, 2.38, 1.24, 1.45, 2.35, M, 0); box(1.91, .61, 2.43, 1.29, 2.35, 2.47, plain(A >= 4 ? GOLD : T), 0); poly([[1.96, .66, 2.47], [2.38, .66, 2.47], [2.38, 1.24, 2.47], [1.96, 1.24, 2.47]], [44, 28, 28]);
      { const p = P(2.17, 1.85); g.save(); g.translate(p[0], p[1]); g.scale(1, .5); const q = g.createRadialGradient(0, 0, 2, 0, 0, 34); q.addColorStop(0, 'rgba(255,150,50,.6)'); q.addColorStop(1, 'rgba(255,130,40,0)'); g.fillStyle = q; g.fillRect(-34, -34, 68, 68); g.restore(); }
      // anvil on a stump
      contact(1.75, 2.15, 13); cyl(1.75, 2.15, .19, 0, .26, { c: [134, 92, 56], h: 9, w: 4, brick: 0 }); ring(1.75, 2.15, .19, .26, [214, 170, 112]);
      at(1.75, 2.15, .28, () => { shape([[-6, 1.6], [6, 1.6], [4, -2], [3, -4], [9.5, -5], [9.5, -9], [-7, -9], [-15, -7.6], [-7, -5], [-3, -4], [-4, -2]], [92, 96, 108]); shape([[-14, -7.8], [-7, -9.6], [9.5, -9.6], [9.5, -7.8], [-7, -7.6]], [182, 190, 204], 0); seg(-4, -10, 5, -10.6, '#ff9a3c', 2.2); seg(-2, -10.2, 4, -10.6, '#ffe39a', 1); seg(9, -13, 1, -20, INK, 2.8); seg(9, -13, 1, -20, LWOOD, 1.7); shape([[6, -15.5], [9, -18], [14, -12], [11, -9.6]], [150, 156, 168]); });
      barrel(1.05, 2.0); { const p = P(1.05, 2.0, .3); disc(p[0], p[1], 2.8, 1.2, [96, 156, 176]); } rack(.4, 2.45, .75); shieldStand(.42, 1.85); rocks(2.55, 1.95, 8, .13, [66, 60, 66], 3.6); wheel(1, 1.6, 2.68, .2, 6); disc(...P(1.6, 2.68, .2), 0, 0, INK); crate(2.2, 2.42, 0, .24, [168, 176, 190]);
    },
    market() {
      const cr = [250, 238, 206], C = [[204, 62, 46], [54, 132, 122], [232, 172, 56]]; yard(.22, .22, 2.78, 2.78);
      floorShade(.3, .3, 1.35, 1.2); box(.3, .3, 1.3, 1.15, 0, 1.0, wallTex(), 0, (W, H) => { door(W / 2 - 5, 10, 17, H, { open: 1 }); shield(5, 9, 3); shield(W - 5, 9, 3); }, W => win(W / 2 - 3.5, 8, 7, 8, { sh: 1 })); hip(.3, .3, 1.3, 1.15, 1.0, .75); pole(.8, .72, 1.6, 2.35);
      let top = awning(1.6, .35, 2.65, 1.05, 1.15, .8, C[0], cr, 'x'); table(1.7, .68, 2.55, .98, .34, 0, [[226, 80, 56], [240, 190, 70], [120, 166, 70]]); top();
      top = awning(.3, 1.55, 1.2, 2.35, 1.1, .78, C[1], cr, 'x'); table(.4, 1.95, 1.12, 2.28, .34, [130, 72, 96], [[170, 110, 190], [236, 220, 180], [214, 128, 60]]); top();
      pot(1.42, 1.35, [186, 98, 60], 1.15); pot(1.58, 1.28, [92, 128, 140], .95); barrel(2.62, 1.25); sack(1.45, 1.75, 0, [232, 206, 150]); sack(1.5, 1.98, 0, [206, 120, 60]);
      top = awning(1.75, 1.5, 2.5, 2.55, 1.1, .78, T, cr, 'y'); table(2.02, 1.62, 2.4, 2.45, .34, 0, [[242, 206, 110], [200, 92, 60], [246, 236, 206]]); top();
      // rugs, pots, sacks
      const rug = (x, y, w, d, c) => { poly([[x, y, .02], [x + w, y, .02], [x + w, y + d, .02], [x, y + d, .02]], c); poly([[x + .05, y + .05, .02], [x + w - .05, y + .05, .02], [x + w - .05, y + d - .05, .02], [x + .05, y + d - .05, .02]], C[2]); poly([[x + .1, y + .1, .02], [x + w - .1, y + .1, .02], [x + w - .1, y + d - .1, .02], [x + .1, y + d - .1, .02]], mul(c, 1.15)); }; rug(1.25, 2.42, .42, .32, [160, 50, 56]);
      crate(.4, 2.45, 0, .24, [222, 122, 44]); crate(.68, 2.5, 0, .2, [150, 184, 74]); pot(1.85, 2.68, [198, 112, 66]); sack(2.65, 2.66);
    },
    chapel() {
      const x0 = .92, x1 = 2.08, y0 = .3, y1 = 2.0, au = A >= 3 ? GOLD : [226, 178, 84]; floorShade(.32, 1.0, .95, 1.75); floorShade(x0, y0, x1, y1);
      poly([[1.28, 2.0], [1.72, 2.0], [1.78, 2.85], [1.22, 2.85]], css(A >= 3 ? [204, 192, 168] : [186, 156, 110], .9), 0); for (let i = 0; i < 9; i++) { const p = P(1.32 + (i % 3) * .18, 2.5 + (i / 3 | 0) * .13); disc(p[0], p[1], 3.4, 1.7, jit([198, 186, 164], .08), 1); }
      // bell tower and spire
      box(.34, 1.05, .94, 1.65, 0, 2.0, wallTex(), 0, (W, H) => { win(W / 2 - 2, 27, 4, 10, { arch: 1 }); sun(W / 2, 17, 4.6, au); });
      box(.38, 1.09, .9, 1.61, 2.0, 2.42, gableTex(), 0, bellArch, bellArch); box(.3, 1.01, .98, 1.69, 1.97, 2.05, plain(A >= 4 ? GOLD : A === 3 ? [214, 196, 164] : DWOOD), 0); hip(.38, 1.09, .9, 1.61, 2.42, 1.35, .07); at(.64, 1.35, 3.74, () => { seg(0, 0, 0, -6, INK, 2.4); seg(0, 0, 0, -6, au, 1.4); sun(0, -10, 4.4, au); });
      // nave: rose window in the lit gable, tall glowing lights along the side
      box(x0, y0, x1, y1, 0, 1.12, wallTex(), 0, 0, (W, H) => { for (let i = 0; i < 4; i++) win(W * (i + .5) / 4 - 2.6, 8, 5.2, 14, { arch: 1, gilt: 1 }); });
      if (A >= 3) for (const y of [.32, .74, 1.17, 1.59]) box(x1, y, x1 + .1, y + .09, 0, .85, stoneTex(), mul(stoneCol(), 1.1), 0, 0, { ao: 0 });
      gable('y', x0, y0, x1, y1, 1.12, 1.12, { ov: .12, deco: (W, H) => { const r = 5.6, y = H * .62; disc(W / 2, y, r + 1.7, r + 1.7, A >= 3 ? mul(stoneCol(), 1.14) : DWOOD, 1); disc(W / 2, y, r, r, [74, 40, 52]); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; disc(W / 2 + Math.cos(a) * r * .64, y + Math.sin(a) * r * .64, r * .25, r * .25, i % 2 ? [255, 206, 98] : mix(T, [255, 240, 200], .3)); } disc(W / 2, y, r * .34, r * .34, [255, 236, 160], 1); } });
      chimney(1.5, .62, .09, 2.0, 2.42);
      // gabled porch
      const p0 = 1.24, p1 = 1.76; box(p0, 2.0, p1, 2.36, 0, .66, wallTex(), 0, (W, H) => door(W / 2 - 4.2, 8.4, 14.5, H, { open: 1, arch: 1, glow: 'rgba(255,206,110,.95)' }), 0); gable('y', p0, 2.0, p1, 2.36, .66, .46, { ov: .08, deco: (W, H) => sun(W / 2, H * .68, 2.7, au) });
      // candles by the door
      { const p = P(1.5, 2.55); g.save(); g.translate(p[0], p[1]); g.scale(1, .5); const q = g.createRadialGradient(0, 0, 1, 0, 0, 24); q.addColorStop(0, 'rgba(255,196,96,.55)'); q.addColorStop(1, 'rgba(255,180,80,0)'); g.fillStyle = q; g.fillRect(-24, -24, 48, 48); g.restore(); } for (const x of [1.08, 1.92]) { contact(x, 2.5, 4); beam([x, 2.5, 0], [x, 2.5, .42], DWOOD, 1.7); at(x, 2.5, .42, () => { const q = g.createRadialGradient(0, -5, 0, 0, -5, 9); q.addColorStop(0, 'rgba(255,220,130,.8)'); q.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = q; g.fillRect(-9, -14, 18, 18); seg(-3, 0, 3, 0, DWOOD, 1.8); for (const [d, h] of [[-2.2, 2.6], [0, 4], [2.2, 2.2]]) { rect(d - .8, -h - .6, 1.6, h, '#f8eed2'); disc(d, -h - 1.9, .8, 1.5, [255, 178, 62]); } }); }
      // walled herb garden
      fence(2.28, .3, 2.78, .3, .24); for (let i = 0; i < 4; i++) { const y = .42 + i * .47; box(2.32, y, 2.7, y + .33, 0, .09, planks(WOOD, 4), [96, 66, 44], 0, 0, { ao: 0 }); for (let k = 0; k < 12; k++) { const p = P(2.37 + (k % 3) * .14, y + .05 + (k / 3 | 0) * .075, .1); disc(p[0], p[1] - 1.4, 2.1, 1.9, jit([[98, 136, 62], [128, 156, 88], [84, 122, 70], [142, 158, 72]][i], .14)); if (rnd() < .65) disc(p[0] + rr(-1, 1), p[1] - 3.2, 1, 1, [[176, 128, 214], [246, 226, 120], [240, 240, 226], [226, 104, 96]][i]); } } fence(2.78, .3, 2.78, 2.3, .24); bush(.42, 1.95, 5.5, [250, 232, 160]); bush(.62, 2.0, 4.5); bush(2.3, 2.55, 5.5, [226, 120, 120]);
    },
    tower() {
      const cx = .5, cy = .5; contact(.5, .55, 22, 11); cyl(cx, cy, .41, 0, .28, { r1: .36 }); cyl(cx, cy, .35, .28, 1.72, { r1: .31 }); onL(.44, .86, .5, () => door(-3, 7, 13, 12.5)); onR(.83, .42, 1.3, () => win(0, 0, 2.6, 7, { dark: 1 })); onL(.36, .82, 1.45, () => win(0, 0, 2.6, 7, { dark: 1 }));
      if (A === 2) { lathe(cx, cy, [[.3, 1.6], [.42, 1.76]], { c: DWOOD, w: 5, joint: 1 }); cyl(cx, cy, .42, 1.76, 2.12, { c: WOOD, h: 12, w: 4, brick: 0, j: .14 }); band(cx, cy, .42, 2.12, T, 1.8); ring(cx, cy, .41, 2.12, [70, 46, 36]); for (const a of [2.4, .2, 5.4]) beam([cx + Math.cos(a) * .36, cy + Math.sin(a) * .36, 2.12], [cx + Math.cos(a) * .36, cy + Math.sin(a) * .36, 2.42], DWOOD, 2); beam([.75, .75, 2.12], [.75, .75, 2.42], DWOOD, 2); cone(cx, cy, .46, 2.4, .62); }
      else { cyl(cx, cy, .31, 1.6, 1.78, { r1: .41 }); cyl(cx, cy, .41, 1.78, 2.02); band(cx, cy, .415, 1.8, T, 2.4); crenRing(cx, cy, .41, 2.02, .2, 9, stoneCol()); cyl(cx, cy, .24, 2.0, 2.28, { h: 4, w: 6 }); cone(cx, cy, .32, 2.28, .68); }
      pole(.5, .5, 2.95, 3.35);
    },
    siege() {
      floorShade(.3, .3, 2.7, 2.0); poly([[.35, .35], [2.65, .35], [2.65, 1.95], [.35, 1.95]], [150, 118, 80]); const W = A >= 4 ? [168, 122, 78] : WOOD;
      wallL(.35, 2.65, .38, 0, 1.2, A >= 3 ? stoneTex() : planks(WOOD, 4), w => { win(9, 8, 8, 10); win(w - 17, 8, 8, 10); banner(w / 2 - 5, 5, 10, 21); });
      for (const x of [.4, 1.5, 2.6]) beam([x, .42, 0], [x, .42, 1.55], DWOOD, 4); wheel(1, .6, .5, .3, 8); wheel(1, 1.05, .5, .3, 8); plankStack(1.9, .5, .6, .25, 4); beam([.4, 1.9, 0], [.4, 1.9, 1.55], W, 4.4);
      catapult(1.42, 1.25);
      for (const x of [1.5, 2.6]) { beam([x, 1.9, 0], [x, 1.9, 1.55], W, 4.4); } beam([2.6, .42, 1.5], [2.6, 1.9, 1.5], mul(W, .8), 3.4); for (const [a, b] of [[.4, .75], [1.5, 1.15], [1.5, 1.85], [2.6, 2.25]]) beam([a, 1.9, 1.1], [b, 1.9, 1.5], W, 2.4);
      // open trusses with tiles only on the back half
      const t = 2.35, m = 1.16; for (let x = .4; x < 2.7; x += .55) { beam([x, .3, 1.5], [x, m, t], mul(W, .85), 2.6); } const kb = bare; bare = false; surf([[.28, m, t], [1.0, m, t], [1.0, 2.05, 1.46], [.28, 2.05, 1.46]], [.28, m, t], [1 / 32, 0, 0], [0, .89 / 36.5, -.89 / 36.5], 24, 36.5, roofTex, 0); surf([[2.05, m, t], [2.74, m, t], [2.74, 2.05, 1.46], [2.05, 2.05, 1.46]], [2.05, m, t], [1 / 32, 0, 0], [0, .89 / 36.5, -.89 / 36.5], 23, 36.5, roofTex, 0); bare = kb;
      for (const x of [1.28, 1.72]) beam([x, m, t], [x, 2.05, 1.46], W, 2.6); beam([.3, 1.9, 1.52], [2.74, 1.9, 1.52], W, 3.2); trim([[2.74, 2.05, 1.46], [2.74, m, t], [2.74, .28, 1.48]]); trim([[.28, m, t], [2.74, m, t]]); pole(1.5, m, 2.35, 2.95);
      wheel(1, .55, 2.42, .3, 9); wheel(0, 2.72, 2.3, .28, 8); rocks(1.0, 2.55, 6, .12, [168, 162, 156], 5); logPile(1.45, 2.3, .75, 2, .085, 'x'); 
    },
    castle() {
      const c = stoneCol(), a = .55, b = 3.45, H = 1.55, h2 = 2.35, tw = (x, y) => stamp('tw', x, y, 0, 30, 122, 24, () => tower(0, 0)), tower = (x, y) => { cyl(x, y, .5, 0, .35, { r1: .44 }); cyl(x, y, .43, .35, h2); onL(x - .1, y + .44, 1.7, () => win(0, 0, 3, 8, { dark: 1 })); onR(x + .44, y + .05, 1.35, () => win(0, 0, 3, 8, { dark: 1 })); cyl(x, y, .43, h2 - .12, h2 + .06, { r1: .52 }); cyl(x, y, .52, h2 + .06, h2 + .28); band(x, y, .525, h2 + .08, T, 2.6); crenRing(x, y, .52, h2 + .28, .2, 11, c); cyl(x, y, .33, h2 + .26, h2 + .5, { h: 4 }); cone(x, y, .43, h2 + .5, .88); };
      yard(.5, .5, 3.5, 3.5); tw(a, a);
      box(a, a - .15, b, a + .15, 0, H, stoneTex(), mul(c, .8)); box(a - .15, a, a + .15, b, 0, H, stoneTex(), mul(c, .8)); crenBox(a, a - .15, b, a + .15, H, .2, .3, c); crenBox(a - .15, a, a + .15, b, H, .2, .3, c);
      // keep
      floorShade(1.15, 1.15, 2.75, 2.75); const K = 3.15; box(1.15, 1.15, 2.75, 2.75, 0, K, stoneTex(6, 11), 0, (W, H) => { for (const x of [8, W - 14]) for (const y of [16, 36]) win(x, y, 6, 11, { gilt: 1 }); banner(W / 2 - 6, 10, 12, 32); }, (W, H) => { for (const x of [8, W - 14]) for (const y of [16, 36]) win(x, y, 6, 11, { gilt: 1 }); banner(W / 2 - 6, 10, 12, 32); });
      box(1.08, 1.08, 2.82, 2.82, K, K + .22, stoneTex(5, 9), 0); trim([[1.08, 2.82, K], [2.82, 2.82, K], [2.82, 1.08, K]]); crenBox(1.08, 1.08, 2.82, 2.82, K + .22, .22, .29, c); box(1.45, 1.45, 2.45, 2.45, K + .2, K + .5, stoneTex(), 0, W => { win(6, 1.5, 4, 5); win(W - 10, 1.5, 4, 5); }); hip(1.45, 1.45, 2.45, 2.45, K + .5, .8, .1); pole(1.95, 1.95, K + 1.28, 5.0);
      tw(a, b); tw(b, a);
      // front curtain walls, gatehouse on the lit side
      box(b - .15, a, b + .15, b, 0, H, stoneTex(), mul(c, .8), 0, (W, H) => { for (const q of [.3, .5, .7]) win(W * q - 1.5, 12, 3, 9, { dark: 1 }); shield(W * .4, 26, 5); shield(W * .6, 26, 5); }); crenBox(b - .15, a, b + .15, b, H, .2, .3, c);
      box(a, b - .15, b, b + .15, 0, H, stoneTex(), mul(c, .8), W => { win(W * .2, 12, 3, 9, { dark: 1 }); win(W * .78, 12, 3, 9, { dark: 1 }); }); crenBox(a, b - .15, b, b + .15, H, .2, .3, c);
      box(1.45, b - .1, 2.55, b + .32, 0, 1.95, stoneTex(), 0, (W, H) => { archPath(W / 2 - 10, H - 28, 20, 28); g.fillStyle = css(A >= 4 ? GOLD : mul(c, 1.15)); g.fill(); g.strokeStyle = INK; g.stroke(); g.save(); archPath(W / 2 - 8, H - 25.5, 16, 26); g.fillStyle = '#1f1210'; g.fill(); g.clip(); for (let x = -7; x < 9; x += 3.2) rect(W / 2 + x, 0, 1.1, H - 7, '#7c7270'); for (let y = H - 24; y < H - 8; y += 4) rect(W / 2 - 8, y, 16, 1, '#7c7270'); g.restore(); shield(W / 2, 10, 5); banner(2, 9, 5.5, 18); banner(W - 7.5, 9, 5.5, 18); });
      crenBox(1.41, b - .14, 2.59, b + .36, 1.95, .2, .24, c); poly([[1.7, b + .32, .02], [2.3, b + .32, .02], [2.3, 3.98, .0], [1.7, 3.98, .0]], [136, 92, 56]); for (let y = b + .36; y < 3.97; y += .055) line([[1.7, y, .01], [2.3, y, .01]], 'rgba(60,34,20,.6)', .7);
      tw(b, b);
    },
    wonder() {
      const m = [240, 230, 208], M = stone(m, 6, 13, .04), au = GOLD, D = [58, 132, 146], mt = mul(m, 1.02);
      const dome = (x, y, r, z, h, col, ribs) => { const p = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = t * Math.PI / 2; p.push([r * (Math.cos(a) * (1 + .13 * Math.sin(a * 2)) * (1 - .1 * t * t) + .012), z + h * Math.pow(Math.sin(a), .95)]); } lathe(x, y, p, { c: col, w: 6, joint: 1, brick: 1, j: .06, ribs }); };
      const gl = (pts, w) => { line(pts, INK, w + 1.2); line(pts, au, w); g.save(); g.translate(0, -w * .3); line(pts, 'rgba(255,244,190,.8)', w * .3); g.restore(); };
      const edge = (x0, y0, x1, y1, z, w) => gl([[x0, y1, z], [x1, y1, z], [x1, y0, z]], w || 1.8);
      for (let i = 0; i < 3; i++) { const e = .16 + i * .14; box(e, e, 5 - e, 5 - e, i * .13, i * .13 + .13, stone(mul(m, .95), 4, 14, .05), jit([222, 208, 180], .02)); }
      const z0 = .39; surf([[.5, .5, z0], [4.5, .5, z0], [4.5, 4.5, z0], [.5, 4.5, z0]], [.5, .5, z0], [1 / 32, 0, 0], [0, 1 / 32, 0], 128, 128, (W, H) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) rect(i * 8, j * 8, 8, 8, jit((i + j) % 2 ? [226, 210, 178] : [186, 150, 122], .04)); }, 0);
      const minaret = (x, y) => stamp('min', x, y, 0, 26, 138, 20, () => minaret0(0, 0)), minaret0 = (x, y) => { contact2(x, y, z0); cyl(x, y, .33, z0, z0 + .35, { c: m, r1: .28 }); cyl(x, y, .26, z0 + .35, 3.0, { c: m, w: 8 }); for (const z of [1.3, 2.1]) band(x, y, .265, z, au, 1.5); onL(x - .05, y + .27, 2.75, () => win(0, 0, 3.4, 9, { arch: 1 })); onR(x + .27, y + .05, 1.95, () => win(0, 0, 3.4, 9, { arch: 1 })); cyl(x, y, .26, 3.0, 3.14, { c: m, r1: .37 }); crenRing(x, y, .37, 3.14, .12, 12, au); cyl(x, y, .21, 3.1, 3.6, { c: m, w: 7, h: 13, brick: 0 }); band(x, y, .23, 3.6, au, 1.8); dome(x, y, .25, 3.6, .5, D, 5); finial(x, y, 4.07, 1.3); };
      // body
      const portal = (W, H) => { const w = 34, x = W / 2 - w / 2; for (let i = 0; i < 4; i++) { archPath(x + i * 3, H - 44 + i * 3.6, w - i * 6, 44); g.fillStyle = css([au, m, mix(T, [40, 20, 30], .15), [40, 22, 26]][i]); g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke(); } const q = g.createLinearGradient(0, H - 30, 0, H); q.addColorStop(0, 'rgba(255,170,60,.25)'); q.addColorStop(1, 'rgba(255,200,100,.85)'); archPath(x + 9, H - 33, w - 18, 33); g.fillStyle = q; g.fill(); rect(W / 2 - .5, H - 33, 1, 33, '#4a2a1c'); for (const u of [.09, .22, .72, .85]) { win(W * u, H * .28, 6.5, 19, { arch: 1, gilt: 1 }); win(W * u, H * .72, 6.5, 10, { arch: 1 }); } };
      const S0 = 1.0, S1 = 4.0, Z1 = 2.25; box(S0, S0, S1, S1, z0, Z1, M, mul(m, .9), portal, portal); edge(S0 - .03, S0 - .03, S1 + .03, S1 + .03, Z1, 2.6); edge(S0, S0, S1, S1, z0 + .05, 1.6);
      // corner cupolas and the upper tier
      const cup = (x, y) => stamp('cup', x, y, 0, 20, 112, 20, () => cup0(0, 0)), cup0 = (x, y) => { cyl(x, y, .26, Z1, Z1 + .3, { c: m, w: 7, h: 8, brick: 0 }); band(x, y, .27, Z1 + .3, au, 1.6); dome(x, y, .28, Z1 + .3, .42, D, 4); finial(x, y, Z1 + .69, 1); }; cup(1.35, 1.35);
      const U0 = 1.45, U1 = 3.55, Z2 = 3.05; const rose = (W, H) => { const r = 9.2, y = H * .52; disc(W / 2, y, r + 2.4, r + 2.4, au, 1); disc(W / 2, y, r, r, [62, 36, 70]); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; disc(W / 2 + Math.cos(a) * r * .66, y + Math.sin(a) * r * .66, r * .23, r * .23, [[246, 192, 80], T, [236, 104, 72], [110, 196, 196]][i % 4]); } disc(W / 2, y, r * .32, r * .32, [255, 230, 150], 1); for (const u of [.1, .8]) win(W * u, H * .28, 6, 12, { arch: 1, gilt: 1 }); };
      box(U0, U0, U1, U1, Z1, Z2, M, mul(m, .9), rose, rose); 
      // pediments over both faces
      surf([[1.9, U1 + .02, Z2], [3.1, U1 + .02, Z2], [2.5, U1 + .02, Z2 + .5]], [1.9, U1, Z2 + .5], [1 / 32, 0, 0], [0, 0, -1 / ZH], 38, 13, (W, H) => { M(W, H); disc(W / 2, 8.5, 2.8, 2.8, T, 1); }, 0); surf([[U1 + .02, 3.1, Z2], [U1 + .02, 1.9, Z2], [U1 + .02, 2.5, Z2 + .5]], [U1, 3.1, Z2 + .5], [0, -1 / 32, 0], [0, 0, -1 / ZH], 38, 13, (W, H) => { M(W, H); disc(W / 2, 8.5, 2.8, 2.8, T, 1); }, SHR);
      edge(U0 - .03, U0 - .03, U1 + .03, U1 + .03, Z2, 2.4);
      // drum with a lit arcade, great dome, lantern
      cyl(2.5, 2.5, .98, Z2, Z2 + .14, { c: m }); cyl(2.5, 2.5, .92, Z2 + .14, Z2 + .82, { c: m, w: 10 }); { const n = 9; for (let i = 0; i < n; i++) { const a = Math.PI * (i + .5) / n, p = P(2.5, 2.5, Z2 + .22), f = 32 * R2 * .92, x = p[0] + Math.cos(a) * f, y = p[1] + Math.sin(a) * f / 2, w = 6.4 * Math.max(.3, Math.sin(a)); g.save(); g.translate(x, y); g.transform(1, -Math.cos(a) / Math.max(.35, Math.sin(a)) * .5 * Math.max(.3, Math.sin(a)), 0, 1, 0, 0); win(-w / 2, -13, w, 12, { arch: 1, gilt: 1 }); g.restore(); } }
      gl2(2.5, 2.5, .95, Z2 + .84, 3); dome(2.5, 2.5, .97, Z2 + .86, 1.55, D, 9); cyl(2.5, 2.5, .2, 5.42, 5.5, { c: au, r1: .25 }); cyl(2.5, 2.5, .17, 5.5, 5.92, { c: m, w: 6, h: 12, brick: 0 }); band(2.5, 2.5, .2, 5.92, au, 2); dome(2.5, 2.5, .21, 5.94, .42, au, 4); at(2.5, 2.5, 6.34, () => { seg(0, 0, 0, -15, INK, 2.6); seg(0, 0, 0, -15, au, 1.6); disc(0, -4, 2.6, 2.6, au, 1); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; seg(Math.cos(a) * 3, -15 + Math.sin(a) * 3, Math.cos(a) * 7, -15 + Math.sin(a) * 7, au, 1.3); } disc(0, -15, 3.6, 3.6, [255, 226, 130], 1); });
      cup(1.35, 3.65); cup(3.65, 1.35); cup(3.65, 3.65);
      minaret(.85, 4.15); minaret(4.15, .85);
      // stairs on both fronts
      for (let i = 0; i < 4; i++) { const z = z0 - i * .1, d = 4.45 + i * .1; box(1.95, d, 3.05, d + .1, 0, z, plain(m), [236, 224, 198], 0, 0, { ao: 0 }); box(d, 1.95, d + .1, 3.05, 0, z, plain(m), [236, 224, 198], 0, 0, { ao: 0 }); } poly([[2.35, 4.02, z0 + .01], [2.65, 4.02, z0 + .01], [2.65, 4.5, z0 + .01], [2.35, 4.5, z0 + .01]], T, 0); poly([[4.02, 2.35, z0 + .01], [4.5, 2.35, z0 + .01], [4.5, 2.65, z0 + .01], [4.02, 2.65, z0 + .01]], mul(T, .85), 0);
      minaret(4.15, 4.15);
    },
  };
  /* ---------- the pleasant town: gardens, fountains, learning and wonders (peaceful games) ---------- */
  const HEDGE = [78, 112, 52], WATER = [96, 170, 196];
  const leafy = c => (W, H) => { rect(0, 0, W, H, mul(c, .72)); for (let i = 0; i < W * H / 5; i++) disc(rnd() * W, rnd() * H, rr(1, 2.2), rr(.8, 1.7), jit(mix(c, [150, 168, 76], rnd() * .4), .16)); };
  const hedge = (x0, y0, x1, y1, h) => box(x0, y0, x1, y1, 0, h || .2, leafy(HEDGE), [112, 142, 66], 0, 0, { ao: .2 });
  function dome(x, y, r, z, h, col, ribs) { col = snowed(col, .55); const p = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = t * Math.PI / 2; p.push([r * (Math.cos(a) * (1 + .1 * Math.sin(a * 2)) * (1 - .1 * t * t) + .012), z + h * Math.pow(Math.sin(a), .95)]); } lathe(x, y, p, { c: col, w: 6, joint: 1, brick: 1, j: .06, ribs }); }
  function flowers(x0, y0, x1, y1, z, cols, n) { const L = []; for (let i = 0; i < n; i++) L.push([rr(x0, x1), rr(y0, y1)]); L.sort((a, b) => a[0] + a[1] - b[0] - b[1]); for (const [x, y] of L) { const p = P(x, y, z); disc(p[0], p[1] - 1, 2.3, 1.7, jit([92, 130, 58], .16)); if (rnd() < .8) disc(p[0] + rr(-1, 1), p[1] - 2.8, 1.35, 1.25, cols[rnd() * cols.length | 0]); } }
  function bed(x0, y0, x1, y1, cols) { box(x0, y0, x1, y1, 0, .09, A >= 3 ? stone(stoneCol(), 3, 8, .1) : planks(WOOD, 4), [98, 68, 46], 0, 0, { ao: 0 }); flowers(x0 + .06, y0 + .06, x1 - .06, y1 - .06, .09, cols, Math.round((x1 - x0) * (y1 - y0) * 95)); }
  function tree(x, y, z, s, fl) { if (!z) contact(x, y, s * .9); beam([x, y, z], [x, y, z + s * .05], DWOOD, s * .2); at(x, y, z + s * .036, () => { const L = []; for (let i = 0; i < 22; i++) { const a = rnd() * 7, q = Math.sqrt(rnd()); L.push([Math.cos(a) * q * s * .85, -s * .75 + Math.sin(a) * q * s * .68]); } L.sort((a, b) => b[1] - a[1]); for (const [a, b] of L) disc(a, b, s * .34, s * .3, snowed(jit(mix([66, 100, 44], [140, 164, 76], Math.max(0, Math.min(1, .5 - a / s * .4 - (b + s * .75) / s * .55))), .08), Math.max(.15, Math.min(.85, .1 - (b + s * .4) / s * .7)))); if (fl) for (let i = 0; i < 9; i++) { const a = rnd() * 7, q = Math.sqrt(rnd()) * .85; disc(Math.cos(a) * q * s * .8, -s * .75 + Math.sin(a) * q * s * .6, 1.5, 1.5, fl, 1); } }); }
  function pool(x, y, r, z) { const p = P(x, y, z), f = 32 * R2; disc(p[0], p[1], r * f, r * f / 2, mul(WATER, .75), 1); disc(p[0] - r * 5, p[1] - r * 2, r * f * .8, r * f * .36, WATER); g.strokeStyle = 'rgba(235,250,255,.7)'; g.lineWidth = .7; for (const q of [.35, .62]) { g.beginPath(); g.ellipse(p[0], p[1], r * f * q, r * f * q / 2, 0, .4, 2.6); g.stroke(); } }
  function column(x, y, z0, z1, c, r) { r = r || .06; cyl(x, y, r + .025, z0, z0 + .07, { c, h: 3, brick: 0 }); cyl(x, y, r, z0 + .07, z1 - .07, { c, w: 3.2, h: 60, brick: 0 }); cyl(x, y, r + .03, z1 - .07, z1, { c: mul(c, 1.05), h: 3, brick: 0 }); }
  const steps = (x0, y0, x1, y1, n, h, c) => { for (let i = 0; i < n; i++) { const e = i * .11; box(x0 + e, y0 + e, x1 - e, y1 - e, i * h, i * h + h, stone(mul(c, .96), 4, 13, .05), jit(mul(c, .97), .02)); } };
  Object.assign(B, {
    garden() {
      const R = [214, 74, 82], Y = [246, 206, 88], Vt = [160, 120, 206], Wh = [246, 238, 226]; poly([[.16, .16], [1.84, .16], [1.84, 1.84], [.16, 1.84]], [124, 148, 74], 0);
      const path1 = A >= 3 ? [204, 192, 168] : [196, 166, 118]; poly([[.86, .12], [1.14, .12], [1.14, 1.9], [.86, 1.9]], path1, 0); poly([[.12, .86], [1.9, .86], [1.9, 1.14], [.12, 1.14]], path1, 0);
      hedge(.12, .12, .84, .22); hedge(1.16, .12, 1.88, .22); hedge(.12, .22, .22, .84); hedge(.12, 1.16, .22, 1.88);
      bed(.32, .32, .78, .78, [R, Wh]); tree(.55, .5, .09, 15, [226, 92, 60]); bed(1.22, .32, 1.7, .78, [Vt, Wh]); bed(.32, 1.22, .78, 1.7, [Y, [240, 150, 70]]);
      // an arbour over the crossing
      const c = A >= 3 ? [226, 216, 194] : LWOOD, h = .92; for (const [x, y] of [[.82, .82], [1.18, .82], [.82, 1.18]]) beam([x, y, 0], [x, y, h], c, 2); const w = [240, 170, 186]; for (const y of [.82, 1, 1.18]) beam([.74, y, h], [1.26, y, h], c, 1.8); for (const x of [.82, 1, 1.18]) beam([x, .74, h + .05], [x, 1.26, h + .05], c, 1.8); beam([1.18, 1.18, 0], [1.18, 1.18, h], c, 2);
      for (let i = 0; i < 26; i++) { const p = P(rr(.76, 1.24), rr(.76, 1.24), h + .07); disc(p[0], p[1] + rr(0, 4), 2.6, 2, jit([88, 128, 56], .15)); if (i % 2) disc(p[0] + 1, p[1] + rr(-1, 4), 1.4, 1.3, w); }
      bed(1.22, 1.22, 1.7, 1.7, [R, Y, Wh]); bush(1.46, 1.46, 5.5, w);
      hedge(1.78, .22, 1.88, .84); hedge(1.78, 1.16, 1.88, 1.88); hedge(.22, 1.78, .84, 1.88); hedge(1.16, 1.78, 1.78, 1.88);
      for (const [x, y] of [[.8, 1.92], [1.2, 1.92]]) pot(x, y, [198, 112, 66], .8);
    },
    fountain() {
      const c = A >= 4 ? [232, 226, 212] : [208, 194, 168]; yard(.14, .14, 1.86, 1.86, 0); for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, p = P(1 + Math.cos(a) * .76, 1 + Math.sin(a) * .76); disc(p[0], p[1], 5, 2.6, jit(mul(c, .92), .08), 1); }
      for (const [x, y] of [[.3, .3], [1.7, .3], [.3, 1.7]]) { cyl(x, y, .13, 0, .18, { c, h: 4, brick: 0 }); at(x, y, .18, () => { }); bush(x, y, 5, [236, 120, 130]); }
      contact(1, 1.04, 33, 16); cyl(1, 1, .62, 0, .26, { c, w: 11, h: 7 }); ring(1, 1, .65, .26, mul(c, 1.08)); pool(1, 1, .53, .24);
      cyl(1, 1, .13, .2, .78, { c, w: 5, h: 15, brick: 0 }); lathe(1, 1, [[.1, .74], [.27, .86], [.33, .95]], { c, w: 6, joint: 1 }); ring(1, 1, .33, .95, mul(c, 1.06)); pool(1, 1, .27, .94); cyl(1, 1, .06, .93, 1.24, { c, w: 4, h: 9, brick: 0 }); lathe(1, 1, [[.05, 1.22], [.14, 1.3]], { c, w: 5, joint: 1 }); pool(1, 1, .11, 1.3);
      const jet = (x0, y0, x1, y1, k, w) => { for (const [col, lw] of [['rgba(70,140,176,.55)', w + 1], ['rgba(232,248,255,.92)', w]]) { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (x1 - x0) * .15, Math.min(y0, y1) - k, x1, y1); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); } };
      at(1, 1, 0, () => { for (const d of [-1, 1]) { jet(d * 3, -34, d * 11, -23, 7, 1.1); jet(d * 12, -23, d * 20, -5, 3, 1.3); } jet(-4, -22, -7, -1, 0, 1.3); jet(5, -21, 9, -1, 0, 1.3); jet(0, -35, 0, -43, 0, 1.6); for (let i = 0; i < 10; i++) disc(rr(-8, 8), -39 + rr(-4, 6), .8, .8, 'rgba(240,252,255,.9)'); for (const x of [-20, -7, 9, 20]) { disc(x, -4 + (Math.abs(x) < 10 ? 4 : 0), 3.4, 1.4, 'rgba(240,252,255,.75)'); } });
      cyl(1.7, 1.7, .13, 0, .18, { c, h: 4, brick: 0 }); bush(1.7, 1.7, 5, [246, 214, 110]);
    },
    statue() {
      const c = A >= 4 ? [232, 226, 212] : [204, 190, 164], br = [122, 148, 122]; contact(.5, .54, 20, 10); box(.16, .16, .84, .84, 0, .12, stone(c, 4, 10, .06), mul(c, 1.04)); box(.25, .25, .75, .75, .12, .72, stone(c, 8, 16, .04), 0, (W, H) => { rect(3, 5, W - 6, 6, GOLD); g.strokeStyle = INK; g.lineWidth = .5; g.strokeRect(3, 5, W - 6, 6); for (let i = 0; i < 3; i++) seg(5, 6.6 + i * 1.5, W - 5, 6.6 + i * 1.5, 'rgba(70,40,20,.6)', .5); }, 0); box(.21, .21, .79, .79, .72, .8, plain(mul(c, 1.03)), mul(c, 1.08));
      at(.5, .5, .8, () => { const q = g.createLinearGradient(-8, 0, 8, 0); q.addColorStop(0, css(mul(br, 1.35))); q.addColorStop(.5, css(br)); q.addColorStop(1, css(mul(br, .55))); const S = (pts) => { shape(pts, q); };
        S([[-7, 1], [-5.5, -12], [-4.6, -21], [4.2, -21], [5.6, -11], [7.6, 1], [3, 2.4], [-3, 2.4]]); for (const x of [-3, 0, 3]) seg(x * .8, -13, x * 1.3, 1, css(mul(br, .55), .8), .8); S([[-4.6, -21], [-9, -14.6], [-7.6, -12.6], [-3, -16]]); S([[-10, -15.6], [-5.4, -17], [-4.6, -11.6], [-9.2, -10.2]]); // book
        S([[3.4, -21], [5.6, -21.4], [9.4, -31], [7.2, -32]]); disc(0, -25, 3.3, 3.9, css(mul(br, 1.12)), 1); shape([[-3.4, -26], [-2.6, -30], [0, -29], [2.6, -30], [3.4, -26]], GOLD); seg(8.4, -31, 9.4, -36, DWOOD, 1.8); disc(9.6, -38, 2.7, 3.6, [255, 186, 74], 1); disc(9.6, -37.4, 1.3, 2, [255, 240, 176]); });
      for (const [x, y] of [[.14, .86], [.86, .86]]) { const p = P(x, y); disc(p[0], p[1] - 2, 3.4, 2.6, [92, 130, 58]); disc(p[0] - 1, p[1] - 3.6, 1.2, 1.1, [236, 120, 130]); disc(p[0] + 1.4, p[1] - 3, 1.2, 1.1, [246, 214, 110]); }
    },
    library() {
      const x0 = .45, x1 = 2.5, y0 = .42, y1 = 1.72, c = A >= 3 ? mul(stoneCol(), 1.06) : LWOOD, H1 = 1.25; yard(.2, 1.7, 2.8, 2.8); tree(.3, .5, 0, 13); floorShade(x0, y0, x1, y1);
      box(x0, y0, x1, y1, 0, H1, wallTex(), 0, (W, H) => { for (const u of [.09, .24, .69, .84]) win(W * u, 9, 5.6, 17, { arch: 1, gilt: 1 }); }, (W, H) => { for (const u of [.2, .62]) win(W * u, 9, 6, 17, { arch: 1, gilt: 1 }); });
      gable('x', x0, y0, x1, y1, H1, .86, { deco: (W, H) => { disc(W / 2, H * .62, 5.8, 5.8, A >= 3 ? GOLD : DWOOD, 1); disc(W / 2, H * .62, 4.3, 4.3, [255, 214, 120]); seg(W / 2 - 4, H * .62, W / 2 + 4, H * .62, DWOOD, .8); seg(W / 2, H * .62 - 4, W / 2, H * .62 + 4, DWOOD, .8); } });
      // reading tower
      cyl(.62, 1.86, .36, 0, 1.85, A >= 3 ? {} : { c: [222, 200, 158], brick: 0, h: 12 }); onL(.5, 2.2, .75, () => win(0, 0, 4.6, 12, { arch: 1 })); onL(.5, 2.2, 1.5, () => win(0, 0, 4.6, 9, { arch: 1 })); band(.62, 1.86, .365, 1.12, T, 2); band(.62, 1.86, .37, 1.85, A >= 3 ? GOLD : DWOOD, 2); if (A >= 3) { dome(.62, 1.86, .39, 1.86, .52, [70, 140, 134], 5); finial(.62, 1.86, 2.34, 1.2); } else cone(.62, 1.86, .46, 1.85, .72);
      // columned porch with an open book over the door
      const a = 1.12, b = 2.04, py = 2.14; box(a - .1, y1, b + .1, py + .1, 0, .1, stone([190, 176, 150], 3, 10, .08), [206, 192, 166]); wallL(a, b, y1 + .01, .1, 1.05, wallTex(), (W, H) => door(W / 2 - 5.5, 11, 18, H, { open: 1, arch: 1, glow: 'rgba(255,206,110,.95)' })); for (const x of [a + .04, (a + b) / 2 - .2, (a + b) / 2 + .2, b - .04]) column(x, py, .1, .98, c, .05);
      box(a - .08, y1, b + .08, py + .1, .98, 1.1, plain(mul(c, .98)), mul(c, 1.05), 0, 0, { ao: 0 }); surf([[a - .08, py + .11, 1.1], [b + .08, py + .11, 1.1], [(a + b) / 2, py + .11, 1.56]], [a - .08, py + .11, 1.56], [1 / 32, 0, 0], [0, 0, -1 / ZH], (b - a + .16) * 32, 12, (W, H) => { plain(c)(W, H); g.save(); g.translate(W / 2, H * .66); shape([[0, -1.6], [-6, -3.2], [-6, 2], [0, 3.4], [6, 2], [6, -3.2]], [250, 240, 214]); seg(0, -1.6, 0, 3.4, INK, .8); for (const d of [-1, 1]) for (let i = 0; i < 2; i++) seg(d * 1.4, -.2 + i * 1.6, d * 4.8, -1 + i * 1.6, 'rgba(90,50,30,.7)', .5); g.restore(); }, 0); line([[a - .1, py + .12, 1.1], [(a + b) / 2, py + .12, 1.58], [b + .1, py + .12, 1.1]], T, 2.2);
      // benches, scroll baskets and a lamp
      table(2.24, 2.25, 2.66, 2.5, .22, 0, [[246, 236, 206], [204, 96, 70], [110, 150, 170]]); bush(2.66, 1.95, 6.5, [250, 232, 160]); bush(.98, 2.5, 5); beam([1.0, 2.62, 0], [1.0, 2.62, .62], DWOOD, 1.7); at(1.0, 2.62, .66, () => { const q = g.createRadialGradient(0, -3, 0, 0, -3, 10); q.addColorStop(0, 'rgba(255,214,120,.8)'); q.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = q; g.fillRect(-10, -13, 20, 20); rect(-2.2, -6, 4.4, 6, [255, 220, 130]); g.strokeStyle = INK; g.strokeRect(-2.2, -6, 4.4, 6); shape([[-3, -6], [0, -9], [3, -6]], DWOOD); });
    },
    archive() {
      const m = [234, 222, 198], D = [66, 142, 132], M = stone(m, 7, 14, .04); steps(.18, .18, 3.82, 3.82, 3, .13, m); const z0 = .39, S0 = .85, S1 = 3.15, Z = 2.0;
      for (const [x, y] of [[.62, .62]]) { box(x - .12, y - .12, x + .12, y + .12, z0, z0 + .3, M, mul(m, 1.04)); }
      box(S0, S0, S1, S1, z0, Z, M, 0, (W, H) => { archPath(W / 2 - 9, H - 30, 18, 31); g.fillStyle = css(GOLD); g.fill(); g.strokeStyle = INK; g.stroke(); archPath(W / 2 - 6.5, H - 27, 13, 28); const q = g.createLinearGradient(0, H - 27, 0, H); q.addColorStop(0, '#6b3520'); q.addColorStop(1, '#ffd884'); g.fillStyle = q; g.fill(); for (const u of [.08, .24, .69, .85]) win(W * u, 9, 6, 24, { arch: 1, gilt: 1 }); }, (W, H) => { for (const u of [.08, .27, .46, .65, .84]) win(W * u, 9, 6, 24, { arch: 1, gilt: 1 }); });
      const e = .3; for (const s of [0, 1]) { const n = 7, L = []; for (let i = 0; i <= n; i++) { const t = S0 - .12 + (S1 - S0 + .3) * i / n; if (s === 0 && Math.abs(i - n / 2) < .9) continue; L.push(t); } for (const t of L) s ? column(S1 + e, t, z0, Z - .02, m, .075) : column(t, S1 + e, z0, Z - .02, m, .075); }
      const o = S1 + e + .12; box(S0 - .15, S0 - .15, o, o, Z, Z + .22, plain(mul(m, 1.02)), mul(m, .98), (W, H) => { for (let x = 6; x < W; x += 12) { disc(x, H / 2, 1.8, 1.8, GOLD); } rect(0, 0, W, 1.1, GOLD); }, (W, H) => { for (let x = 6; x < W; x += 12) disc(x, H / 2, 1.8, 1.8, GOLD); rect(0, 0, W, 1.1, GOLD); });
      surf([[1.35, o, Z + .22], [2.75, o, Z + .22], [2.05, o, Z + .82]], [1.35, o, Z + .82], [1 / 32, 0, 0], [0, 0, -1 / ZH], 45, 15.6, (W, H) => { plain(m)(W, H); g.save(); g.translate(W / 2, H * .66); g.scale(1.25, 1.25); shape([[0, -1.6], [-6, -3.2], [-6, 2], [0, 3.4], [6, 2], [6, -3.2]], T); seg(0, -1.6, 0, 3.4, GOLD, 1); g.restore(); }, 0); line([[1.3, o, Z + .22], [2.05, o, Z + .86], [2.8, o, Z + .22]], GOLD, 2.2);
      const cx = 1.98; cyl(cx, cx, .98, Z + .22, Z + .36, { c: m }); cyl(cx, cx, .9, Z + .36, Z + 1.05, { c: m, w: 10 }); for (let i = 0; i < 9; i++) { const a = Math.PI * (i + .5) / 9, p = P(cx, cx, Z + .48), f = 32 * R2 * .9, w = 6 * Math.max(.3, Math.sin(a)); g.save(); g.translate(p[0] + Math.cos(a) * f, p[1] + Math.sin(a) * f / 2); win(-w / 2, -11, w, 11, { arch: 1, gilt: 1 }); g.restore(); }
      band(cx, cx, .92, Z + 1.06, GOLD, 2.4); dome(cx, cx, .92, Z + 1.07, 1.1, D, 8); cyl(cx, cx, .17, Z + 2.12, Z + 2.42, { c: m, w: 5, h: 8, brick: 0 }); dome(cx, cx, .2, Z + 2.42, .3, GOLD, 3); at(cx, cx, Z + 2.7, () => { seg(0, 0, 0, -9, INK, 2.2); seg(0, 0, 0, -9, GOLD, 1.3); sun(0, -12, 4.4, GOLD); });
      for (const [x, y] of [[.5, 3.5], [3.5, .5], [3.5, 3.5]]) { box(x - .14, y - .14, x + .14, y + .14, .26, .62, M, mul(m, 1.04)); at(x, y, .62, () => { disc(0, -5, 4.2, 5, D, 1); disc(-1.2, -6.4, 1.4, 1.7, 'rgba(255,255,255,.4)'); seg(0, -10, 0, -13, GOLD, 1.6); }); }
      for (let i = 0; i < 3; i++) box(1.55, 3.66 + i * .1, 2.55, 3.76 + i * .1, 0, .3 - i * .1, plain(m), [240, 230, 208], 0, 0, { ao: 0 }); poly([[1.88, 3.3, z0 + .01], [2.22, 3.3, z0 + .01], [2.22, 3.62, z0 + .01], [1.88, 3.62, z0 + .01]], T, 0);
    },
    orchard() {
      const m = [220, 200, 164], M = stone(m, 6, 12, .06), fl = [[236, 104, 116], [246, 214, 110], [246, 240, 228], [170, 128, 212]], L = [[.2, 3.8, 0, .72], [.66, 3.2, .72, 1.46], [1.08, 2.62, 1.46, 2.22], [1.42, 2.1, 2.22, 2.95]];
      const vines = (W, H, n) => { for (let i = 0; i < n; i++) { const x = rnd() * W, h = rr(.25, .8) * H; for (let y = 0; y < h; y += 1.7) disc(x + Math.sin(y * .5 + i) * 1.4, y, 1.7, 1.3, jit([88, 128, 54], .18)); if (rnd() < .5) disc(x, h * .7, 1.2, 1.1, fl[rnd() * 4 | 0]); } };
      L.forEach(([a, b, z0, z1], k) => {
        const face = (W, H) => { const n = [6, 4, 3, 1][k]; for (let i = 0; i < n; i++) { const x = W * (i + .5) / n - 5; archPath(x, H - 14, 10, 15); g.fillStyle = css(mul(m, 1.14)); g.fill(); g.strokeStyle = INK; g.lineWidth = .6; g.stroke(); archPath(x + 1.8, H - 12, 6.4, 13); const q = g.createLinearGradient(0, H - 12, 0, H); q.addColorStop(0, '#3a241c'); q.addColorStop(1, k ? '#c98a42' : '#7a4a2c'); g.fillStyle = q; g.fill(); } rect(0, 0, W, 2.2, mul(m, 1.12)); vines(W, H, Math.round(W / 7)); };
        box(a, a, b, b, z0, z1, M, [104, 136, 62], face, face); const nx = L[k + 1], r = nx ? nx[1] : a + .1;
        // planted ledges: back edges first, then the two fronts
        if (nx) { flowers(a + .05, r + .06, b - .08, b - .06, z1, fl, Math.round((b - a) * 44)); flowers(r + .06, a + .05, b - .06, r, z1, fl, Math.round((b - a) * 34)); const y = (r + b) / 2 + .02, n = 5 - k; for (let i = 0; i < n; i++) { const t = a + .25 + (b - a - .5) * i / (n - 1 || 1); L[k].tr = (L[k].tr || []).concat([[y, t], [t, y]]); } }
        if (nx) for (const [x, q] of L[k].tr.filter((q, i, l) => l.findIndex(o => o[0] === q[0] && o[1] === q[1]) === i).sort((p, q) => p[0] + p[1] - q[0] - q[1])) tree(x, q, z1, 10.5 - k, k % 2 ? [240, 150, 60] : [220, 70, 60]);
      });
      // water falls from the top terrace to a pool at the foot
      const fall = (x, y, z1, z0, w) => { const p = P(x, y, z1), q = P(x, y, z0); for (const [c, lw] of [['rgba(60,126,160,.6)', w + 1.6], [css(WATER), w], ['rgba(240,252,255,.85)', w * .4]]) { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'butt'; g.stroke(); } disc(q[0], q[1], w * 1.3, w * .6, 'rgba(240,252,255,.8)'); }; fall(1.76, 2.12, 2.93, 2.22, 4); fall(1.86, 2.64, 2.2, 1.46, 4.6); fall(1.96, 3.22, 1.44, .72, 5); fall(2.04, 3.82, .7, .02, 5.6);
      tree(1.62, 1.62, 2.95, 15, [240, 150, 60]); tree(1.94, 1.72, 2.95, 12, [220, 70, 60]); tree(1.72, 1.98, 2.95, 11, [246, 214, 110]); pole(1.56, 1.95, 2.95, 3.9);
    },
    exchange() {
      const m = [226, 206, 168], M = stone(m, 6, 12, .06), R = [186, 70, 48], cr = [250, 238, 206]; yard(.16, .16, 3.84, 3.84); floorShade(.4, .4, 3.0, 2.5);
      // arcaded hall under a long tiled roof
      const arc = n => (W, H) => { for (let i = 0; i < n; i++) { const x = W * (i + .5) / n - 6.2; archPath(x, H - 22, 12.4, 23); g.fillStyle = css(mul(m, 1.12)); g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke(); archPath(x + 1.8, H - 19.6, 8.8, 21); const q = g.createLinearGradient(0, H - 20, 0, H); q.addColorStop(0, '#4a2a1c'); q.addColorStop(1, '#eeb45c'); g.fillStyle = q; g.fill(); win(W * (i + .5) / n - 2.6, 6, 5.2, 10, { arch: 1, gilt: 1 }); } rect(0, H - 26, W, 1.5, GOLD); };
      box(.4, .4, 3.0, 2.4, 0, 1.75, M, 0, arc(5), arc(4)); hip(.4, .4, 3.0, 2.4, 1.75, 1.0, .14); for (const [x, y] of [[1.0, 2.0], [1.7, 2.0], [2.4, 2.0]]) { box(x - .16, y - .02, x + .16, y + .24, 1.84, 2.14, M, 0, W => win(W / 2 - 2, 2, 4, 5)); gable('y', x - .16, y - .02, x + .16, y + .24, 2.14, .2, { ov: .05 }); }
      // the counting tower with its great gilded ship
      const tx = 2.55, ty = 2.1, t1 = 3.35, zt = 3.0; box(tx, ty, t1, ty + .8, 0, zt, M, 0, (W, H) => { door(W / 2 - 4.5, 9, 16, H, { open: 1, arch: 1 }); banner(W / 2 - 4, H - 50, 8, 22); disc(W / 2, 13, 7.6, 7.6, GOLD, 1); disc(W / 2, 13, 5.8, 5.8, cr, 1); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; seg(W / 2 + Math.cos(a) * 4.4, 13 + Math.sin(a) * 4.4, W / 2 + Math.cos(a) * 5.2, 13 + Math.sin(a) * 5.2, INK, .8); } seg(W / 2, 13, W / 2 + 2.6, 11, INK, 1); seg(W / 2, 13, W / 2, 9.2, INK, 1); }, (W, H) => { win(W / 2 - 3, 8, 6, 13, { arch: 1, gilt: 1 }); win(W / 2 - 3, 34, 6, 13, { arch: 1, gilt: 1 }); });
      box(tx - .07, ty - .07, t1 + .07, ty + .87, zt, zt + .14, plain(mul(m, 1.05)), mul(m, .95)); crenBox(tx - .07, ty - .07, t1 + .07, ty + .87, zt + .14, .16, .26, m); hip(tx + .08, ty + .08, t1 - .08, ty + .72, zt + .14, .95, .04);
      at((tx + t1) / 2, ty + .4, zt + 1.05, () => { seg(0, 2, 0, -13, INK, 2.4); seg(0, 2, 0, -13, GOLD, 1.4); shape([[-8, -13], [8, -13], [5.4, -9.4], [-5.4, -9.4]], GOLD); seg(0, -13, 0, -24, GOLD, 1.2); shape([[.8, -23], [.8, -14.4], [6.6, -14.4]], [255, 240, 200]); shape([[-.8, -21.5], [-.8, -14.4], [-5.4, -14.4]], T); });
      // stalls on the square
      let top = awning(.4, 2.85, 1.3, 3.5, 1.05, .74, T, cr, 'x'); table(.5, 3.2, 1.22, 3.44, .34, [130, 72, 96], [[170, 110, 190], [236, 220, 180], [214, 128, 60]]); top(); top = awning(1.6, 2.95, 2.45, 3.6, 1.05, .74, [54, 132, 122], cr, 'x'); table(1.7, 3.3, 2.36, 3.54, .34, 0, [[226, 80, 56], [240, 190, 70], [120, 166, 70]]); top();
      barrel(2.75, 3.3); barrel(2.95, 3.42); crate(3.2, 3.15, 0, .28, [222, 122, 44]); crate(3.5, 2.6, 0, .24, [150, 184, 74]); sack(3.55, 2.2, 0, [232, 206, 150]); sack(3.6, 1.9, 0, [206, 120, 60]); pot(3.4, 1.5, [92, 128, 140], 1.1); pot(3.5, 1.2, [186, 98, 60], 1.2); plankStack(3.25, .5, .3, .5, 3); void R;
    },
    observatory() {
      const m = [206, 204, 210], M = stone(m, 6, 12, .05), D = [58, 84, 140], cx = 1.42, cy = 1.42; steps(.2, .2, 2.8, 2.8, 2, .12, mul(m, .96)); const z0 = .24;
      cyl(cx, cy, .98, z0, .95, { c: m, w: 10 }); for (let i = 0; i < 7; i++) { const a = Math.PI * (i + .5) / 7, p = P(cx, cy, z0 + .16), f = 32 * R2 * .98, w = (i === 4 ? 9 : 6) * Math.max(.35, Math.sin(a)); g.save(); g.translate(p[0] + Math.cos(a) * f, p[1] + Math.sin(a) * f / 2); if (i === 4) { archPath(-w / 2, -12, w, 16); g.fillStyle = css(GOLD); g.fill(); archPath(-w / 2 + 1.4, -10.4, w - 2.8, 14.4); g.fillStyle = '#ffd070'; g.fill(); } else win(-w / 2, -9, w, 10, { arch: 1, gilt: 1 }); g.restore(); }
      band(cx, cy, .99, .95, GOLD, 2); ring(cx, cy, .99, .96, mul(m, .9)); crenRing(cx, cy, .99, .95, .13, 18, m);
      const zt = 3.7; cyl(cx, cy, .62, .95, zt, { c: m, r1: .5, w: 9 });
      // stair winding round the shaft
      for (let k = 0; k < 3; k++) { const pts = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14, z = 1.05 + k * .85 + i / 14 * .6, r = .66 - (z - .95) * .043, p = P(cx, cy, z), f = 32 * R2 * r; pts.push([p[0] + Math.cos(a) * f, p[1] + Math.sin(a) * f / 2]); } g.lineCap = 'butt'; for (const [c, w, o] of [[INK, 5, 1], [css(mul(m, 1.12)), 3.6, 0], [css(GOLD), .9, -3]]) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1] + o) : g.moveTo(p[0], p[1] + o)); g.strokeStyle = c; g.lineWidth = w; g.stroke(); } }
      onL(cx - .22, cy + .55, 2.05, () => win(0, 0, 4.4, 10, { arch: 1, gilt: 1 })); onR(cx + .55, cy + .02, 2.75, () => win(0, 0, 4.4, 10, { arch: 1, gilt: 1 }));
      cyl(cx, cy, .5, zt, zt + .16, { c: m, r1: .7 }); cyl(cx, cy, .7, zt + .16, zt + .3, { c: m }); band(cx, cy, .71, zt + .3, GOLD, 2.4); cyl(cx, cy, .6, zt + .3, zt + .55, { c: m, w: 8 }); dome(cx, cy, .62, zt + .55, .92, D, 0);
      for (let i = 0; i < 16; i++) { const a = rr(.25, 2.9), q = rr(.15, .85), p = P(cx, cy, zt + .58 + q * .8), f = 32 * R2 * .6 * Math.sqrt(1 - q * q * .85); disc(p[0] + Math.cos(a) * f * .92, p[1] + Math.sin(a) * f * .42, .9, .9, [255, 232, 150]); }
      at(cx, cy, zt + .9, () => { shape([[-9, 7], [-3, 9], [-1.6, -13], [-5, -14]], [34, 28, 52]); g.save(); g.translate(-6, -3); g.rotate(-2.45); for (const [x, w, h, c] of [[0, 12, 6.4, [196, 140, 60]], [11, 11, 5, [222, 170, 76]], [21, 8, 3.8, [240, 200, 110]]]) { rect(x, -h / 2, w, h, c); rect(x, -h / 2, w, h * .3, 'rgba(255,248,210,.55)'); g.strokeStyle = INK; g.lineWidth = .8; g.strokeRect(x, -h / 2, w, h); } g.restore(); });
      // armillary sphere on the terrace
      box(2.2, 2.2, 2.5, 2.5, z0, z0 + .34, M, mul(m, 1.08)); at(2.35, 2.35, z0 + .34, () => { const y = -10; g.lineWidth = 3; for (const [c, w] of [[INK, 2.8], [css(GOLD), 1.6]]) { g.strokeStyle = c; g.lineWidth = w; for (const [a, b, r] of [[9, 9, 0], [9, 3, -.45], [3, 9, .35], [9, 3.4, .5]]) { g.beginPath(); g.ellipse(0, y, a, b, r, 0, 7); g.stroke(); } } disc(0, y, 2.7, 2.7, [90, 150, 190], 1); });
      pole(.42, 2.4, z0, 1.9); at(.42, 2.4, 1.86, () => shape([[0, 0], [11, 2.6], [7.4, 5.4], [11, 8.6], [0, 8]], T)); bush(2.5, .5, 6, [170, 128, 212]);
    },
    /* ----- the Enlightenment: learning, iron, glass and music ----- */
    university() {
      const m = A >= 5 ? BRICK : [206, 150, 116], wall = brickWall(m), c = TRIM, cu = [104, 164, 142]; yard(.2, .2, 3.8, 3.8);
      for (const [x, y, w, d] of [[1.55, 1.85, .95, .75], [2.75, 1.85, .85, .75], [1.55, 2.85, .95, .75], [2.75, 2.85, .85, .75]]) { poly([[x, y], [x + w, y], [x + w, y + d], [x, y + d]], [126, 152, 78], 0); flowers(x + .05, y + d - .1, x + w - .05, y + d - .02, 0, [[236, 104, 116], [246, 240, 228], [170, 128, 212]], 9); }
      floorShade(.35, .35, 3.4, 1.55); const bays = (n, gap) => (W, H) => { rect(0, H * .5 - .8, W, 1.6, c); for (let i = 0; i < n; i++) { if (i === gap) continue; const x = W * (i + .5) / n - 2.8; win(x, 7, 5.6, 9.5); win(x, H * .5 + 5, 5.6, 9.5); } };
      box(.35, .35, 3.4, 1.55, 0, 1.55, wall, 0, bays(8), bays(3)); hip(.35, .35, 3.4, 1.55, 1.55, .62, .1); for (const x of [.95, 2.75]) chimney(x, .95, .1, 1.9, 2.5);
      // central block: pediment on columns, clock lantern in copper
      box(1.4, .45, 2.4, 1.72, 0, 1.75, wall, mul(c, .9), (W, H) => { rect(0, H * .47, W, 1.6, c); for (const u of [.16, .74]) win(W * u - .5, 8, 4.6, 10, { gilt: 1 }); win(W / 2 - 2.8, 8, 5.6, 10, { gilt: 1 }); door(W / 2 - 5, 10, 18, H, { open: 1, arch: 1, glow: 'rgba(255,206,110,.95)' }); });
      surf([[1.3, 1.86, 1.75], [2.5, 1.86, 1.75], [1.9, 1.86, 2.25]], [1.3, 1.86, 2.25], [1 / 32, 0, 0], [0, 0, -1 / ZH], 38.4, 13, (W, H) => { plain(c)(W, H); disc(W / 2, H * .66, 3.2, 3.2, T, 1); disc(W / 2, H * .66, 1.4, 1.4, GOLD); }, 0); poly([[2.5, 1.86, 1.75], [1.9, 1.86, 2.25], [1.9, .8, 2.25], [2.5, .8, 1.75]], mul(ROOF[A][0], .82)); poly([[1.3, 1.86, 1.75], [2.5, 1.86, 1.75], [2.5, 1.86, 1.64], [1.3, 1.86, 1.64]], mul(c, .94)); poly([[1.3, 1.72, 1.64], [2.5, 1.72, 1.64], [2.5, 1.86, 1.64], [1.3, 1.86, 1.64]], mul(c, .6), 0);
      for (let i = 0; i < 3; i++) box(1.3 - i * .05, 1.72, 2.5 + i * .05, 2.0 - i * .05 + .1, 0, .12 - i * .04, plain(c), mul(c, .96), 0, 0, { ao: 0 }); for (const x of [1.36, 1.66, 2.14, 2.44]) column(x, 1.86, .1, 1.66, c, .05);
      box(1.65, .7, 2.15, 1.2, 2.0, 2.75, plain(c), 0, (W, H) => { disc(W / 2, H * .48, 5.2, 5.2, GOLD, 1); disc(W / 2, H * .48, 4, 4, [255, 250, 232], 1); seg(W / 2, H * .48, W / 2 + 2, H * .48 - 1.4, INK, .8); seg(W / 2, H * .48, W / 2, H * .48 - 3, INK, .8); }, (W, H) => win(W / 2 - 2.4, H * .22, 4.8, 11, { arch: 1, gilt: 1 })); box(1.6, .65, 2.2, 1.25, 2.72, 2.82, plain(c), mul(c, .9));
      cyl(1.9, .95, .24, 2.82, 3.12, { c, w: 5, h: 9, brick: 0 }); dome(1.9, .95, .28, 3.12, .5, cu, 5); finial(1.9, .95, 3.58, 1.2); pole(1.9, .95, 3.65, 4.5);
      // west wing with a rooftop telescope terrace
      floorShade(.35, 1.55, 1.3, 3.3); box(.35, 1.55, 1.3, 3.3, 0, 1.3, wall, 0, (W, H) => { door(W / 2 - 4, 8, 14, H, { team: 1 }); win(4, 7, 5, 9); win(W - 9, 7, 5, 9); win(W / 2 - 2.5, 7, 5, 9); }, bays(5)); hip(.35, 1.55, 1.3, 3.3, 1.3, .55, .1);
      // on the lawn: a globe, an apple tree, a kite of brass instruments
      box(2.48, 2.62, 2.78, 2.9, 0, .28, stone(ST5, 4, 10, .05), c); at(2.63, 2.76, .28, () => { seg(-6, 0, 6, 0, GOLD, 1.8); disc(0, -8, 6.4, 6.4, [92, 150, 190], 1); shape([[-4, -11], [0, -12.4], [1.4, -9], [-2, -7], [-5, -8]], [140, 172, 92], 0); shape([[2, -6], [5, -8], [4.6, -4.6], [2.4, -3.4]], [140, 172, 92], 0); g.beginPath(); g.ellipse(0, -8, 8, 8, 0, -1.9, 1.4); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = css(GOLD); g.lineWidth = 1.5; g.stroke(); });
      tree(3.35, 2.15, 0, 13, [220, 64, 52]); tree(1.95, 3.2, 0, 11, [220, 64, 52]); bush(3.6, 3.55, 6, [246, 240, 228]); bush(1.45, 3.65, 5, [236, 104, 116]);
    },
    foundry() {
      const b = A >= 5 ? BRICK : [176, 112, 88], wall = brickWall(b), iron = [70, 72, 82]; ground(3, .6, [92, 78, 66]); yard(.25, 1.7, 2.8, 2.8, [162, 146, 126]); floorShade(.3, .3, 2.7, 1.75);
      box(1.95, .35, 2.7, 1.2, 0, 1.25, brick(b), mul(b, .7), (W, H) => forgeMouth(W, H), (W, H) => { rect(0, 6, W, 2, iron); rect(0, H * .5, W, 2, iron); forgeMouth(W, H); });
      box(2.12, .42, 2.52, .82, 1.25, 3.15, brick(b), 0, (W, H) => { for (const y of [10, 30, 50]) rect(0, y, W, 1.6, iron); }, (W, H) => { for (const y of [10, 30, 50]) rect(0, y, W, 1.6, iron); }); box(2.06, .36, 2.58, .88, 3.15, 3.27, plain(TRIM), [48, 38, 40]);
      cyl(2.12, 1.05, .1, 1.25, 1.95, { c: iron, h: 9, w: 5, brick: 0 }); band(2.12, 1.05, .11, 1.95, mul(iron, 1.6), 2);
      box(.3, .3, 1.95, 1.75, 0, 1.1, wall, 0, (W, H) => { archPath(W / 2 - 13, H - 29, 26, 30); g.fillStyle = css(TRIM); g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke(); archPath(W / 2 - 11, H - 26.6, 22, 28); const q = g.createRadialGradient(W / 2 + 3, H - 7, 1, W / 2, H - 8, 22); q.addColorStop(0, '#ffe08a'); q.addColorStop(.35, '#f0862c'); q.addColorStop(1, '#2a1614'); g.fillStyle = q; g.fill(); shape([[W / 2 - 1, H - 13], [W / 2 + 8, H - 13], [W / 2 + 6, H - 5], [W / 2 + 1, H - 5]], iron); rect(W / 2 - 1, H - 14, 9, 1.8, '#ffd070'); win(4, 9, 5, 9); win(W - 9, 9, 5, 9); }, (W, H) => { for (const u of [.2, .55]) win(W * u, 9, 6, 11); });
      gable('x', .3, .3, 1.95, 1.75, 1.1, .7, { gtex: brick(b), deco: (W, H) => win(W / 2 - 3, H * .4, 6, 8) }); box(.7, .9, 1.5, 1.15, 1.72, 1.98, planks(DWOOD, 3), mul(ROOF[A][0], .9)); // smoke louvre on the ridge
      // the yard: a finished barrel on trestles, moulds, shot and pig iron
      lightPool(1.1, 2.0, 34, [255, 150, 60], .45); const gun = (x, y, z, k) => at(x, y, z, () => { g.scale(k, k); g.rotate(.46); const q = g.createLinearGradient(0, -5, 0, 5); q.addColorStop(0, '#f4cf80'); q.addColorStop(.45, '#bf8534'); q.addColorStop(1, '#6d4419'); shape([[-15, -4.6], [13, -3], [14, -4], [17, -4], [17, 3.6], [14, 3.6], [13, 2.6], [-15, 4.4]], q); disc(-17, 0, 2.2, 2.2, [190, 134, 54], 1); for (const u of [-9, 2]) rect(u, -4.6, 1.8, 9, 'rgba(70,40,16,.55)'); disc(17, -.2, 1.5, 3.4, [44, 30, 28], 1); });
      contact(.95, 2.32, 22, 9); for (const x of [.72, 1.2]) { beam([x, 2.18, 0], [x, 2.48, .24], DWOOD, 1.9); beam([x, 2.48, 0], [x, 2.18, .24], DWOOD, 1.9); } gun(.96, 2.33, .4, 1);
      const L = []; for (let l = 0; l < 3; l++) for (let i = 0; i < 3 - l; i++) for (let j = 0; j < 3 - l; j++) L.push([1.75 + (i + l * .5) * .11, 2.2 + (j + l * .5) * .11, l * .085]); contact(1.87, 2.33, 12); for (const [x, y, z] of L) { const p = P(x, y, z); disc(p[0], p[1] - 2, 2.6, 2.6, [58, 60, 70], 1); disc(p[0] - .8, p[1] - 2.9, .8, .7, 'rgba(230,236,250,.6)'); }
      wheel(0, 2.65, 1.75, .2, 7); wheel(1, 2.4, 2.66, .2, 7); rocks(2.35, 1.6, 9, .15, [56, 52, 58], 4); for (let i = 0; i < 4; i++) box(.4, 2.55 + i * .06, .8, 2.6 + i * .06, 0, .07, plain(iron), mul(iron, 1.5), 0, 0, { ao: 0 }); barrel(1.35, 2.68); barrel(1.52, 2.72, 0, .9); banner2(1.96, 1.76, 1.1);
    },
    /* ----- the Age of Steam ----- */
    engine() {
      const b = BRICK, iron = [62, 66, 78], green = [70, 116, 98]; yard(.12, 1.2, 1.92, 1.92, [156, 144, 128]); floorShade(.25, .25, 1.75, 1.5);
      // the boiler shed with its stack, then the tall house of the great beam
      box(1.15, .3, 1.78, 1.2, 0, .78, brickWall(b), 0, 0, (W, H) => { archPath(W / 2 - 7, H - 15, 14, 16); g.fillStyle = css(TRIM); g.fill(); g.strokeStyle = INK; g.lineWidth = .6; g.stroke(); archPath(W / 2 - 5.4, H - 13, 10.8, 14); const q = g.createLinearGradient(0, H - 14, 0, H); q.addColorStop(0, '#5a241a'); q.addColorStop(1, '#ffb24a'); g.fillStyle = q; g.fill(); }); hip(1.15, .3, 1.78, 1.2, .78, .3, .06);
      cyl(1.52, .5, .15, .8, 2.75, { c: b, r1: .1, h: 5, w: 7 }); cyl(1.52, .5, .14, 2.75, 2.9, { c: TRIM, h: 5, w: 7, brick: 0 }); ring(1.52, .5, .08, 2.9, [44, 34, 36]); band(1.52, .5, .135, 1.6, iron, 2);
      box(.3, .36, 1.2, 1.36, 0, 1.75, brickWall(b), 0, (W, H) => { rect(0, H * .3, W, 1.8, TRIM); win(W / 2 - 4.4, H * .36, 8.8, 17, { arch: 1 }); door(W / 2 - 4, 8, 13, H, { arch: 1, team: 1 }); disc(W / 2, 7, 3.6, 3.6, TRIM, 1); disc(W / 2, 7, 2.2, 2.2, GOLD, 1); }, (W, H) => { rect(0, H * .3, W, 1.8, TRIM); for (const u of [.18, .58]) win(W * u, H * .36, 7, 16, { arch: 1 }); rect(W / 2 - 5, 3, 10, 8, '#2a1c1e'); });
      gable('x', .3, .36, 1.2, 1.36, 1.75, .46, { gtex: brickWall(b), deco: (W, H) => win(W / 2 - 2.6, H * .42, 5.2, 6) });
      // the beam rocks out over a crank and flywheel
      beam([1.62, 1.52, 0], [1.62, 1.52, .5], green, 2.6); at(1.62, 1.54, .55, () => { g.lineWidth = 4; g.strokeStyle = INK; g.beginPath(); g.ellipse(0, 0, 9, 13, .1, 0, 7); g.stroke(); g.lineWidth = 2.6; g.strokeStyle = css(T); g.stroke(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4 + .3; seg(-Math.cos(a) * 8.4, -Math.sin(a) * 12.4, Math.cos(a) * 8.4, Math.sin(a) * 12.4, iron, 1.2); } disc(0, 0, 2.4, 2.6, GOLD, 1); });
      beam([.95, .9, 1.42], [1.72, 1.2, 1.62], green, 5); beam([1.68, 1.2, 1.6], [1.68, 1.46, .72], iron, 1.8); const p = P(1.72, 1.2, 1.62); disc(p[0], p[1], 2.4, 2.4, GOLD, 1);
      rocks(.62, 1.66, 13, .18, [44, 42, 50], 6); barrel(1.12, 1.68); barrel(1.24, 1.76, 0, .9); banner2(1.21, .5, 1.2);
    },
    station() {
      const b = [190, 104, 78], iron = [72, 104, 100], stoneB = stone(ST5, 5, 12, .05); poly([[.08, .08], [2.92, .08], [2.92, 2.92], [.08, 2.92]], [176, 166, 146]); floorShade(.3, .3, 2.75, 1.5);
      box(.1, 1.5, 2.9, 2.86, 0, .16, stoneB, [206, 196, 172], 0, 0, { ao: 0 }); line([[.1, 2.72, .17], [2.76, 2.72, .17], [2.76, 1.5, .17]], [250, 240, 200], 1.8); // the platform
      const w = (W, H, n) => { rect(0, H * .16, W, 1.6, TRIM); for (let i = 0; i < n; i++) { const x = W * (i + .5) / n; i === (n >> 1) ? door(x - 5, 10, 17, H, { open: 1, arch: 1, glow: 'rgba(255,206,110,.95)' }) : win(x - 3.6, H * .28, 7.2, 15, { arch: 1 }); } };
      box(.3, .34, 2.72, 1.42, 0, 1.12, brickWall(b), 0, (W, H) => w(W, H, 7), (W, H) => w(W, H, 3)); hip(.3, .34, 2.72, 1.42, 1.12, .5, .08); for (const x of [.8, 1.95]) chimney(x, .82, .07, 1.5, 1.95);
      // the clock tower
      box(2.05, .5, 2.6, 1.05, 1.2, 2.55, brickWall(b), 0, ...[0, 1].map(() => (W, H) => { rect(0, 1, W, 2, TRIM); disc(W / 2, 11.5, 6.2, 6.6, GOLD, 1); disc(W / 2, 11.5, 5, 5.4, [252, 246, 226], 1); seg(W / 2, 11.5, W / 2, 7.6, INK, 1.1); seg(W / 2, 11.5, W / 2 + 2.8, 12.8, INK, 1.1); rect(0, 20, W, 1.8, TRIM); win(W / 2 - 2, 23, 4, 7, { arch: 1 }); })); hip(2.05, .5, 2.6, 1.05, 2.55, .72, .07); finial(2.325, .775, 3.27, 1.1);
      // people wait under a glazed iron canopy
      const who = (x, y, c, hat) => at(x, y, .17, () => { shape([[-2.8, 0], [-2.3, -6.4], [2.3, -6.4], [2.8, 0]], c); disc(0, -8.4, 2, 2.2, [232, 190, 150], 1); if (hat) { rect(-2.6, -10.2, 5.2, 1, [50, 40, 46]); rect(-1.6, -13, 3.2, 3, [50, 40, 46]); } else disc(0, -9.8, 2.3, 1.3, [246, 214, 110], 1); });
      who(.72, 1.86, [88, 112, 160], 1); who(1.42, 1.92, [176, 78, 84]); who(1.6, 1.88, [92, 128, 96], 1); who(2.28, 1.9, [150, 104, 160]); box(1.0, 1.72, 1.24, 1.86, .16, .32, planks(DWOOD, 3), [176, 120, 74], 0, 0, { ao: 0 });
      for (const x of [.42, 1.16, 1.9, 2.62]) { beam([x, 2.2, .16], [x, 2.2, .82], iron, 2); line([[x, 2.2, .66], [x, 1.98, .88]], iron, 1.2); }
      const n = 14; for (let i = 0; i < n; i++) { const x = .22 + i * 2.6 / n; poly([[x, 1.4, 1.08], [x + 2.6 / n, 1.4, 1.08], [x + 2.6 / n, 2.32, .84], [x, 2.32, .84]], snowed(i & 1 ? [186, 220, 216] : [206, 234, 228], .5), 'rgba(70,104,100,.8)'); } poly([[.22, 2.32, .84], [2.82, 2.32, .84], [2.82, 2.32, .75], [.22, 2.32, .75]], T); for (let i = 0; i < 26; i++) { const p = P(.27 + i * .1, 2.32, .73); disc(p[0], p[1], 1.4, 1.7, i & 1 ? TRIM : T); }
      for (const x of [.5, 2.5]) { beam([x, 2.6, .16], [x, 2.6, .92], [50, 54, 62], 1.6); lightPool(x, 2.6, 20, [255, 214, 120], .4); const p = P(x, 2.6, .98); disc(p[0], p[1], 2.8, 3.2, [255, 232, 160], 1); } crate(1.45, 2.42, .16, .2); crate(1.72, 2.5, .16, .16); pot(2.72, 1.62, T, .7);
    },
    factory() {
      const b = [168, 88, 68], iron = [70, 74, 86]; ground(3, .5, [128, 112, 92]); yard(.15, 1.85, 2.88, 2.88, [164, 150, 130]); floorShade(.25, .3, 2.75, 1.95);
      cyl(.62, .55, .2, 0, 3.5, { c: b, r1: .12, h: 5, w: 8 }); cyl(.62, .55, .17, 3.5, 3.66, { c: TRIM, h: 5, w: 8, brick: 0 }); ring(.62, .55, .1, 3.66, [44, 34, 36]); for (const z of [1.8, 2.7]) band(.62, .55, .19 - z * .02, z, iron, 2);
      const big = (x, W, h, H) => { const y = H * .2; rect(x - .8, y - .8, W + 1.6, h + 1.6, TRIM); rect(x, y, W, h, DARK ? NOLIGHT : '#ffd98c'); if (!DARK) { g.fillStyle = 'rgba(150,190,200,.55)'; g.fillRect(x, y, W, h * .5); } for (let i = 1; i < 4; i++) rect(x + W * i / 4 - .3, y, .7, h, iron); for (let i = 1; i < 4; i++) rect(x, y + h * i / 4, W, .7, iron); };
      box(.3, .75, 2.72, 1.9, 0, 1.15, brickWall(b), [90, 86, 92], (W, H) => { rect(0, 2, W, 2, TRIM); for (const u of [.05, .24, .62, .81]) big(W * u, W * .14, H * .55, H); archPath(W * .5 - 8, H - 21, 16, 22); g.fillStyle = css(TRIM); g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke(); archPath(W * .5 - 6.4, H - 19, 12.8, 20); const q = g.createLinearGradient(0, H - 20, 0, H); q.addColorStop(0, '#4a2a22'); q.addColorStop(1, DARK ? '#3a2018' : '#ffb850'); g.fillStyle = q; g.fill(); }, (W, H) => { rect(0, 2, W, 2, TRIM); for (const u of [.12, .56]) big(W * u, W * .3, H * .55, H); });
      // a saw-toothed roof: glass to the light, slate to the weather
      const n = 4, s = 2.42 / n; for (let i = 0; i < n; i++) { const x0 = .3 + i * s, x1 = x0 + s, z = 1.15, h = .44; poly([[x0, .75, z], [x1, .75, z + h], [x1, 1.92, z + h], [x0, 1.92, z]], snowed(ROOF[5][i % 3], .8)); for (let k = 1; k < 5; k++) line([[x0, .75 + k * .234, z], [x1, .75 + k * .234, z + h]], 'rgba(30,26,40,.3)', .6); poly([[x1, .75, z], [x1, 1.92, z], [x1, 1.92, z + h], [x1, .75, z + h]], DARK ? [150, 116, 78] : [222, 206, 158]); for (let k = 1; k < 8; k++) line([[x1, .75 + k * .146, z], [x1, .75 + k * .146, z + h]], iron, .8); line([[x1, .75, z + h * .5], [x1, 1.92, z + h * .5]], iron, .7); poly([[x0, 1.92, z], [x1, 1.92, z], [x1, 1.92, z + h]], mul(b, 1.1)); }
      // the yard: crates ready for the train, coal, a cart and the town's colours
      lightPool(1.5, 2.1, 26, [255, 180, 90], .4); for (const [x, y, z] of [[.42, 2.2, 0], [.7, 2.2, 0], [.42, 2.46, 0], [.7, 2.46, 0], [.54, 2.3, .26]]) crate(x, y, z, .25); rocks(2.35, 2.3, 16, .2, [44, 42, 50], 6); box(1.36, 2.42, 1.96, 2.7, .1, .24, planks(WOOD, 3), [150, 104, 64], 0, 0, { ao: 0 }); crate(1.42, 2.46, .24, .2); crate(1.68, 2.46, .24, .2); wheel(0, 1.5, 2.72, .1, 4.5); wheel(0, 1.84, 2.72, .1, 4.5); banner2(2.73, .95, 1.05); barrel(2.62, 2.08);
    },
    dock() {
      const b = [184, 104, 80], iron = [66, 72, 84], quay = stone(ST5, 6, 14, .06); box(.1, .1, 2.9, 2.9, -.1, .14, quay, [190, 178, 154], 0, 0, { ao: 0 }); for (let i = 1; i < 6; i++) line([[.1 + i * .47, .1, .15], [.1 + i * .47, 2.9, .15]], 'rgba(90,70,60,.16)', .7); floorShade(.25, .3, 1.75, 1.5);
      box(.25, .3, 1.75, 1.4, .14, 1.3, brickWall(b), 0, (W, H) => { rect(0, H * .42, W, 1.6, TRIM); for (const u of [.12, .44, .76]) win(W * u, 5, 6, 8); for (const u of [.08, .54]) { rect(W * u, H - 15, W * .36, 15, TRIM); g.save(); g.translate(W * u + 1.2, H - 14); planks([92, 128, 120], 3)(W * .36 - 2.4, 14); g.restore(); } }, (W, H) => { rect(0, H * .42, W, 1.6, TRIM); for (const u of [.2, .62]) win(W * u, 5, 6, 8); door(W / 2 - 4, 8, 13, H, { team: 1 }); });
      gable('x', .25, .3, 1.75, 1.4, 1.3, .58, { gtex: brickWall(b), deco: (W, H) => { disc(W / 2, H * .6, 3.6, 3.8, TRIM, 1); disc(W / 2, H * .6, 2.4, 2.6, [92, 150, 190], 1); } });
      // the light at the quay’s corner
      cyl(2.5, .55, .22, .14, 1.9, { c: TRIM, r1: .15, h: 7, w: 9, brick: 0 }); band(2.5, .55, .2, .8, T, 6); band(2.5, .55, .175, 1.4, T, 6); cyl(2.5, .55, .2, 1.9, 1.96, { c: iron, h: 4, w: 6, brick: 0 }); lightPool(2.5, .55, 26, [255, 220, 130], .3); cyl(2.5, .55, .12, 1.96, 2.26, { c: DARK ? hex('#2a1a1c') : [255, 232, 150], h: 9, w: 6, brick: 0 }); dome(2.5, .55, .16, 2.26, .24, T, 3); finial(2.5, .55, 2.5, .8);
      // a steam crane, bollards and freight
      box(1.95, 1.75, 2.4, 2.2, .14, .5, plain(iron), mul(iron, 1.4)); cyl(2.05, 1.86, .1, .5, .95, { c: iron, h: 7, w: 5, brick: 0 }); band(2.05, 1.86, .1, .9, GOLD, 1.6); beam([2.2, 2.0, .5], [2.72, 2.62, 1.85], T, 3.4); line([[2.12, 1.9, .95], [2.72, 2.62, 1.85]], INK, 1); line([[2.72, 2.62, 1.85], [2.72, 2.62, .95]], INK, 1); crate(2.6, 2.5, .7, .24);
      for (const [x, y, z] of [[.35, 1.75, .14], [.64, 1.75, .14], [.48, 1.78, .4], [.35, 2.08, .14]]) crate(x, y, z, .26); barrel(1.05, 1.86, .14); barrel(1.2, 1.92, .14); barrel(1.08, 2.02, .14, .9); sack(1.5, 1.72, .14); for (const [x, y] of [[.4, 2.74], [1.3, 2.74], [2.74, 1.3], [2.2, 2.74]]) { const p = P(x, y, .14); rect(p[0] - 2, p[1] - 5, 4, 5, iron); disc(p[0], p[1] - 5.4, 3, 1.7, mul(iron, 1.4), 1); } banner2(1.76, .42, 1.15);
    },
    fair() {
      const iron = [244, 246, 238], rib = [92, 142, 132], base = ST5; poly([[.1, .1], [5.9, .1], [5.9, 5.9], [.1, 5.9]], [122, 150, 78], 0); yard(.4, 3.5, 5.7, 4.5, [218, 204, 172]); yard(2.35, 3.4, 3.3, 5.86, [218, 204, 172]); yard(4.3, .5, 4.9, 5.7, [218, 204, 172]); floorShade(.5, .6, 4.3, 3.4);
      const gl = (W, H, n, m) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#cfeaf0'); q.addColorStop(.55, '#9cc8d2'); q.addColorStop(1, DARK ? '#58707c' : '#ffe0a0'); g.fillStyle = q; g.fillRect(0, 0, W, H); for (let i = 0; i < W / 5; i++) { const x = rnd() * W; disc(x, H - rr(2, 7), rr(1.6, 3.4), rr(2, 4), [[120, 160, 96], [214, 106, 96], [232, 190, 96], [104, 130, 176]][rnd() * 4 | 0]); } for (let i = 0; i <= n; i++) rect(W * i / n - .6, 0, 1.2, H, iron); for (let i = 0; i <= m; i++) rect(0, Math.min(H - 1.2, H * i / m), W, 1.2, iron); rect(0, 0, W, 2.2, T); };
      const vault = (ax, x0, y0, x1, y1, z, h) => { // a round roof of glass; its open end faces us
        const X = ax === 'x', N = 12, w0 = X ? y0 : x0, w1 = X ? y1 : x1, c = (w0 + w1) / 2, r = (w1 - w0) / 2, a0 = X ? x0 : y0, a1 = X ? x1 : y1, L = [], q = (a, t) => (X ? [a, c - r * Math.cos(t), z + h * Math.sin(t)] : [c - r * Math.cos(t), a, z + h * Math.sin(t)]);
        for (let i = 0; i < N; i++) { const t = i / N * Math.PI, u = (i + 1) / N * Math.PI, k = (t + u) / 2, lt = X ? .78 + .2 * Math.sin(k) - .16 * Math.cos(k) : .84 + .2 * Math.sin(k) + .12 * Math.cos(k); poly([q(a0, t), q(a1, t), q(a1, u), q(a0, u)], mul(snowed([184, 222, 230], .45 * Math.sin(k)), lt), 'rgba(240,250,250,.6)'); }
        for (let a = a0; a <= a1 + .01; a += .34) line(Array.from({ length: 11 }, (_, i) => q(a, i / 10 * Math.PI)), iron, 1.2); line([q(a0, Math.PI / 2), q(a1, Math.PI / 2)], GOLD, 2);
        const end = Array.from({ length: 17 }, (_, i) => q(a1, i / 16 * Math.PI)); poly(end, DARK ? [92, 116, 128] : X ? [226, 212, 160] : [250, 230, 176]); const m = q(a1, 0); m[X ? 1 : 0] = c; for (let i = 1; i < 8; i++) line([m, q(a1, i / 8 * Math.PI)], iron, 1.3); line(end.map(e => [X ? a1 : m[0] + (e[0] - m[0]) * .5, X ? m[1] + (e[1] - m[1]) * .5 : a1, z + (e[2] - z) * .5]), iron, 1.3); line(end, INK, 4.6); line(end, T, 3.2); };
      // the big wheel, behind the gardens on the right
      const cx = 5.05, cy = 1.55, R = 41, wheelAt = () => { for (const s of [-.26, .26]) { beam([cx - .42, cy + .42 + s * .3, 0], [cx, cy, 1.9], [92, 100, 116], 2.6); beam([cx + .42, cy - .42 + s * .3, 0], [cx, cy, 1.9], [92, 100, 116], 2.6); } at(cx, cy, 1.9, () => { const e = (r, c, w) => { g.beginPath(); g.ellipse(0, 0, r, r, 0, 0, 7); g.strokeStyle = Array.isArray(c) ? css(c) : c; g.lineWidth = w; g.stroke(); }; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + .12; seg(0, 0, Math.cos(a) * R, Math.sin(a) * R, [226, 226, 218], .8); } e(R, INK, 3.4); e(R, [236, 236, 226], 2.2); e(R - 6, INK, 2.2); e(R - 6, [236, 236, 226], 1.2); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + .12, x = Math.cos(a) * R, y = Math.sin(a) * R, c = i % 3 ? i % 3 === 1 ? [246, 206, 96] : [250, 244, 226] : T; shape([[x - 3.8, y + 2], [x + 3.8, y + 2], [x + 3, y + 7.6], [x - 3, y + 7.6]], c); shape([[x - 4.4, y + 2.2], [x, y - 1], [x + 4.4, y + 2.2]], mul(T, .9)); if (!DARK) disc(x, y + 4.4, 1, 1, [255, 240, 180]); } disc(0, 0, 4.4, 4.4, GOLD, 1); }); };
      wheelAt();
      // the crystal hall: a long nave, and a taller one across it
      const bs = stone(base, 5, 12, .05); box(.5, .75, 4.25, 3.15, 0, .2, bs, mul(base, .95));
      box(.55, .8, 4.2, 3.1, .2, 1.05, (W, H) => gl(W, H, Math.round(W / 7), 2), [196, 224, 226], 0, 0, { ao: 0 }); for (const y of [[.85, 1.42], [2.48, 3.05]]) vault('x', .6, y[0], 4.15, y[1], 1.05, .26); vault('x', .55, 1.32, 4.2, 2.58, 1.05, .82);
      box(1.75, .62, 3.05, 3.38, 0, 1.75, (W, H) => gl(W, H, Math.round(W / 7), 4), [196, 224, 226], (W, H) => { archPath(W / 2 - 13, H - 28, 26, 29); g.fillStyle = css(iron); g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); archPath(W / 2 - 10.6, H - 25, 21.2, 26); const q = g.createLinearGradient(0, H - 26, 0, H); q.addColorStop(0, '#8a4a3a'); q.addColorStop(1, DARK ? '#503024' : '#ffe49a'); g.fillStyle = q; g.fill(); rect(W / 2 - .6, H - 25, 1.2, 26, iron); }, 0, { ao: 0 }); vault('y', 1.75, .62, 3.05, 3.38, 1.75, .95);
      for (const y of [.75, 2.0, 3.25]) { const z = 2.7; pole(2.4, y, z, z + .62); const p = P(2.4, y, z + .6); shape([[p[0], p[1]], [p[0] + 11, p[1] + 2.4], [p[0], p[1] + 5.4]], y === 2 ? GOLD : T); }
      for (const [x, y] of [[1.6, 3.3], [3.2, 3.3]]) { box(x - .17, y - .17, x + .17, y + .17, 0, 2.15, bs, 0, W => { for (const v of [10, 26, 42]) win(W / 2 - 2, v, 4, 9, { arch: 1 }); }, W => { for (const v of [10, 26, 42]) win(W / 2 - 2, v, 4, 9, { arch: 1 }); }); hip(x - .17, y - .17, x + .17, y + .17, 2.15, .55, .05); finial(x, y, 2.7, 1); }
      // fountain, stalls from far away, flower beds and visitors
      cyl(2.82, 4.55, .42, 0, .16, { c: base, h: 5, w: 8 }); ring(2.82, 4.55, .36, .16, [116, 176, 204]); cyl(2.82, 4.55, .07, .16, .5, { c: base, h: 5, w: 5, brick: 0 }); ring(2.82, 4.55, .2, .5, [150, 206, 226]); at(2.82, 4.55, .5, () => { for (const [x, y] of [[-6, 8], [6, 8], [-3, 10], [3, 10]]) { g.beginPath(); g.moveTo(0, -9); g.quadraticCurveTo(x, -9, x * 1.3, y); g.strokeStyle = 'rgba(232,248,255,.9)'; g.lineWidth = 1.4; g.stroke(); } });
      const tent = (x, y, r, c) => { contact(x, y, r * 50); cyl(x, y, r, 0, .5, { c: [250, 242, 220], h: 20, w: 6, brick: 0, cols: [c, [250, 242, 220]] }); cone(x, y, r * 1.18, .5, .6); const f = 32 * R2, p = P(x, y, 1.1), e = P(x, y, .5), n = 10; for (let i = 0; i < n; i++) { const a = Math.PI * i / n - .1, b = Math.PI * (i + 1) / n - .1, q = t => [e[0] + Math.cos(t) * r * 1.18 * f, e[1] + Math.sin(t) * r * .59 * f]; shape([p, q(a), q(b)], snowed(i & 1 ? [250, 242, 220] : c, .5)); } disc(p[0], p[1] - 1.4, 2, 2, GOLD, 1); };
      tent(1.0, 4.15, .3, [206, 86, 74]); tent(4.62, 3.55, .3, [236, 178, 76]); tent(5.35, 2.95, .26, [86, 146, 160]); tent(.75, 5.1, .28, [104, 146, 92]); tent(1.75, 5.3, .32, T); tent(4.1, 5.0, .34, [150, 96, 156]); tent(5.25, 4.35, .28, [206, 86, 74]); const fl = [[236, 104, 116], [246, 200, 90], [226, 130, 190], [250, 240, 226]]; bed(1.35, 3.62, 2.25, 3.84, fl); bed(3.4, 3.62, 4.2, 3.84, fl); bed(3.42, 5.4, 4.7, 5.64, fl);
      const L = []; for (let i = 0; i < 46; i++) L.push([rr(.5, 5.5), rr(3.95, 4.35)]); for (let i = 0; i < 14; i++) L.push([rr(2.4, 3.25), rr(4.95, 5.8)]); L.sort((a, c) => a[0] + a[1] - c[0] - c[1]); const cl = [[88, 112, 160], [176, 78, 84], [92, 128, 96], [150, 104, 160], [226, 190, 110], [244, 238, 224]]; for (const [x, y] of L) { if (Math.hypot(x - 1, y - 4.15) < .4 || Math.hypot(x - 2.82, y - 4.55) < .5) continue; const c = cl[rnd() * 6 | 0], h = rnd() < .5; at(x, y, 0, () => { shape([[-2, 0], [-1.6, -5], [1.6, -5], [2, 0]], c); disc(0, -6.6, 1.6, 1.7, [232, 190, 150], 1); disc(0, -7.8, h ? 2 : 1.6, 1, h ? [52, 42, 48] : [248, 226, 150], 1); }); }
      for (const [x, y] of [[.3, 3.65], [5.65, 5.3], [.35, 5.7], [5.72, .5]]) tree(x, y, 0, 11, [246, 200, 90]); for (const x of [2.2, 3.45]) { beam([x, 5.75, 0], [x, 5.75, 1.2], [60, 64, 72], 1.8); const p = P(x, 5.75, 1.2); shape([[p[0], p[1]], [p[0] + 10, p[1] + 2], [p[0], p[1] + 8]], T); }
    },
    bastion() {
      const c = ST5, M = stone(c, 5.4, 11, .06), a = .1, b = 1.9, H = .82, t = .2; poly([[0, 0], [2, 0], [2, 2], [0, 2]], css([118, 128, 74], .5), 0); floorShade(a, a, b, b);
      // sloped lower wall, then a string course and the parapet with gun openings
      const ba = .16, sl = (p, q, u, W) => surf([[...p[0], 0], [...p[1], 0], [...q[1], H], [...q[0], H]], [...q[0], H], u, [(p[0][0] - q[0][0]) / 22, (p[0][1] - q[0][1]) / 22, -H / 22], W, 22, M, u[1] ? SHR : 0);
      const o = [[a, b], [b, b], [b, a]], n = [[a + ba, b - ba], [b - ba, b - ba], [b - ba, a + ba]]; sl([o[0], o[1]], [n[0], n[1]], [1 / 32, 0, 0], 58); sl([o[1], o[2]], [n[1], n[2]], [0, -1 / 32, 0], 58);
      const i0 = a + ba, i1 = b - ba; poly([[i0, i0, H], [i1, i0, H], [i1, i1, H], [i0, i1, H]], [172, 160, 138]); trim([[i0, i1, H], [i1, i1, H], [i1, i0, H]]);
      const para = (x0, y0, x1, y1) => box(x0, y0, x1, y1, H, H + .3, M, mul(c, 1.06), 0, 0, { ao: 0 });
      para(i0, i0, i1, i0 + .16); para(i0, i0 + .16, i0 + .16, i1);
      // sentry house, magazine and the guns
      const gun = (x, y, dx, dy) => { const A0 = [x - dx * .3, y - dy * .3, H + .17], B0 = [x + dx * .24, y + dy * .24, H + .2]; line([A0, B0], INK, 8.4); line([A0, B0], [66, 70, 84], 6.8); g.save(); g.translate(-.8, -1.4); line([A0, B0], 'rgba(206,214,232,.55)', 1.6); g.restore(); const p = P(...B0), q = P(x + dx * .16, y + dy * .16, H + .194); disc(q[0], q[1], 4, 4.4, [84, 88, 102], 1); disc(p[0] + (dx ? 2.4 : -2.4), p[1] + 1.2, 3.4, 3.9, [66, 70, 84], 1); disc(p[0] + (dx ? 3 : -3), p[1] + 1.5, 1.9, 2.3, '#101018'); };
      box(.72, .72, 1.28, 1.28, H, H + .62, brickWall(), 0, (W, Hh) => door(W / 2 - 3, 6, 10.5, Hh, { team: 1 }), (W, Hh) => win(W / 2 - 1.8, 5, 3.6, 5)); hip(.72, .72, 1.28, 1.28, H + .62, .42, .07); pole(1, 1, H + 1.0, 2.6);
      { const p = P(1.36, 1.36, H); for (const [x, y] of [[-3, 0], [3, 0], [0, 1.6], [0, -2.6]]) disc(p[0] + x, p[1] + y - 1, 2.4, 2.4, [58, 60, 70], 1); }
      const front = (ax) => { const s = (i1 - i0) / 3, w = .1; for (let i = 0; i < 3; i++) { const p = i0 + s * i + (i ? w : 0), q = i0 + s * (i + 1) - (i < 2 ? w : 0); ax ? para(p, i1 - .16, q, i1) : para(i1 - .16, p, i1, q); } }; front(0); front(1); const s3 = (i1 - i0) / 3; for (const k of [1, 2]) { gun(i1, i0 + s3 * k, 1, 0); gun(i0 + s3 * k, i1, 0, 1); }
      onL(.86, b - .03, .56, () => { g.transform(1, 0, 0, 1, 0, 0); door(-4, 8.6, 15, 14, { arch: 1 }); }); onR(b - .05, 1.24, .62, () => banner(0, 0, 7, 14));
    },
    coffee() {
      const c = TRIM, wall = brickWall([188, 108, 80]); yard(.12, 1.28, 1.9, 1.9, [198, 180, 152]); floorShade(.32, .3, 1.68, 1.3);
      box(.32, .3, 1.68, 1.3, 0, 1.42, wall, 0, (W, H) => { rect(0, H * .48, W, 5, mul(T, .8)); g.strokeStyle = INK; g.lineWidth = .5; g.strokeRect(0, H * .48, W, 5); for (let i = 0; i < 6; i++) rect(8 + i * 5 + (i > 2 ? 2 : 0), H * .48 + 1.6, 3, 1.8, GOLD); // the sign board
        for (const x of [5, W / 2 - 2.6, W - 10.2]) win(x, 5.5, 5.2, 9.5); const y = H * .48 + 6.6; rect(3, y, 13, H - y - 4, c); rect(4.2, y + 1, 10.6, H - y - 6.4, '#ffd584'); for (let i = 1; i < 4; i++) rect(4.2 + i * 2.65, y + 1, .7, H - y - 6.4, c); rect(4.2, y + 5, 10.6, .7, c); for (const x of [7, 11.4]) { disc(x, H - 8.4, 1.4, 1.6, '#5a3426'); rect(x - 1.7, H - 7.2, 3.4, 2, '#5a3426'); } rect(W - 16, y, 13, H - y - 4, c); rect(W - 14.8, y + 1, 10.6, H - y - 6.4, '#ffd584'); for (let i = 1; i < 4; i++) rect(W - 14.8 + i * 2.65, y + 1, .7, H - y - 6.4, c); door(W / 2 - 4, 8, 14, H, { open: 1, glow: 'rgba(255,206,110,.95)' }); }, (W, H) => { for (const u of [.2, .62]) { win(W * u, 5.5, 5.2, 9.5); win(W * u, H * .5 + 6, 5.2, 9); } });
      hip(.32, .3, 1.68, 1.3, 1.42, .62, .1); chimney(.62, .72, .1, 1.6, 2.42); for (const x of [.72, 1.2]) { box(x - .12, 1.0, x + .12, 1.24, 1.56, 1.82, plain(c), 0, W => win(W / 2 - 1.7, 2, 3.4, 5)); gable('y', x - .13, .98, x + .13, 1.25, 1.82, .16, { ov: .04, gtex: plain(c) }); }
      // hanging sign: a steaming cup
      beam([1.68, 1.2, .95], [1.95, 1.2, .95], DWOOD, 1.5); onL(1.7, 1.21, .9, () => { rect(0, 0, 9, 9, INK); rect(.7, .7, 7.6, 7.6, [250, 236, 200]); shape([[2, 4], [6, 4], [5.4, 7], [2.6, 7]], [120, 66, 40]); disc(6.6, 5.2, 1, 1, [120, 66, 40]); seg(3.4, 3, 3.8, 1.8, '#8a6a58', .6); seg(4.8, 3, 5.2, 1.8, '#8a6a58', .6); });
      // tables, guests and a newspaper seller's stand
      const top = awning(.28, 1.32, .98, 1.66, .74, .56, T, [250, 240, 214], 'x'); const guest = (x, y, col, hair) => at(x, y, .1, () => { shape([[-2.8, 0], [-2.4, -6], [2.4, -6], [2.8, 0]], col); disc(0, -8, 2, 2.2, [232, 190, 150], 1); disc(0, -9.2, 2.1, 1.3, hair); }); const tab = (x, y) => { contact(x, y, 7); beam([x, y, 0], [x, y, .22], DWOOD, 1.8); const p = P(x, y, .24); disc(p[0], p[1], 6, 3, [244, 236, 214], 1); disc(p[0] - 2, p[1] - .8, 1.2, .9, [120, 66, 40], 1); disc(p[0] + 2.2, p[1] + .2, 1.2, .9, [120, 66, 40], 1); };
      guest(.42, 1.5, [96, 118, 168], [240, 236, 226]); tab(.6, 1.56); guest(.82, 1.52, [168, 72, 70], [96, 62, 42]); top(); guest(1.36, 1.56, [92, 132, 96], [240, 236, 226]); tab(1.52, 1.66); guest(1.72, 1.62, [196, 146, 70], [70, 46, 40]);
      pot(.2, 1.36, [198, 112, 66], .8); bush(.2, 1.3, 4, [236, 104, 116]); bush(1.84, 1.36, 4.5, [246, 214, 110]);
    },
    glasshouse() {
      const iron = [240, 244, 238], ir = [128, 164, 150], base = ST5; poly([[.12, .12], [3.88, .12], [3.88, 3.88], [.12, 3.88]], [128, 154, 80], 0); yard(1.65, 3.3, 2.35, 3.92, [208, 196, 170]); yard(3.3, 1.65, 3.92, 2.35, [208, 196, 170]); floorShade(.45, .45, 3.55, 3.55);
      const leaf = [[70, 118, 62], [112, 152, 70], [58, 100, 70], [146, 168, 84]], fl = [[236, 104, 116], [246, 200, 90], [226, 130, 190], [250, 240, 226]];
      // glass: greenery shows through pale panes, with white iron ribs over it
      const glass = (n, rows, tall) => (W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#d2ece8'); q.addColorStop(.6, '#a6d0c2'); q.addColorStop(1, '#6f9f7e'); g.fillStyle = q; g.fillRect(0, 0, W, H); for (let i = 0; i < W * tall; i++) { const x = rnd() * W, k = rnd(), h = (.15 + .75 * k * k) * H * tall; seg(x, H, x + rr(-2, 2), H - h, 'rgba(70,84,50,.5)', .9); disc(x, H - h, rr(2, 4), rr(1.6, 3), css(leaf[rnd() * 4 | 0], .8)); if (rnd() < .3) disc(x + 1, H - h, 1.2, 1.2, fl[rnd() * 4 | 0]); } g.fillStyle = 'rgba(226,246,246,.26)'; g.fillRect(0, 0, W, H); g.save(); g.beginPath(); g.moveTo(W * .1, 0); g.lineTo(W * .3, 0); g.lineTo(W * .12, H); g.lineTo(0, H); g.lineTo(0, H * .5); g.closePath(); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); g.restore(); for (let i = 0; i <= n; i++) rect(W * i / n - .6, 0, 1.2, H, iron); for (let i = 0; i <= rows; i++) rect(0, Math.min(H - 1.2, H * i / rows), W, 1.2, iron); };
      const roofG = (x0, y0, x1, y1, z, h, r) => { const a = [x0 + r, y0 + r, z + h], b = [x1 - r, y1 - r, z + h], len = Math.hypot(r * 16, r * 16, h * ZH) + 4; poly([[x0, y0, z], [x1, y0, z], [b[0], a[1], z + h], a], [150, 196, 186]); poly([[x0, y0, z], [x0, y1, z], [a[0], b[1], z + h], a], [168, 210, 198]); surf([[x0, y1, z], [x1, y1, z], b, [a[0], b[1], z + h]], [x0, b[1], z + h], [1 / 32, 0, 0], [0, r / len, -h / len], (x1 - x0) * 32, len, glass(Math.round((x1 - x0) * 5), 3, .3), 0); surf([[x1, y1, z], [x1, y0, z], [b[0], a[1], z + h], b], [b[0], y1, z + h], [0, -1 / 32, 0], [r / len, 0, -h / len], (y1 - y0) * 32, len, glass(Math.round((y1 - y0) * 5), 3, .3), .16); line([b, [x1, y1, z]], INK, 3); line([b, [x1, y1, z]], iron, 1.8); for (const L of [[[x0, y1, z], [x1, y1, z], [x1, y0, z]], [[a[0], b[1], z + h], b, [b[0], a[1], z + h]]]) { line(L, INK, 3.4); line(L, iron, 2.2); } };
      const wallG = (x0, y0, x1, y1, z0, z1, k) => { const n = Math.round((x1 - x0) * 5), m = Math.round((y1 - y0) * 5); wallL(x0, x1, y1, z0, z1, glass(n, k, .75), 0, { ao: 0 }); wallR(y0, y1, x1, z0, z1, glass(m, k, .75), 0, { ao: 0, sh: .16 }); };
      const bs = stone(base, 5, 12, .05); box(.45, .45, 3.55, 3.55, 0, .24, bs, mul(base, .9)); wallG(.5, .5, 3.5, 3.5, .24, .95, 2); roofG(.5, .5, 3.5, 3.5, .95, .62, .62);
      wallG(1.12, 1.12, 2.88, 2.88, 1.5, 2.15, 2); roofG(1.12, 1.12, 2.88, 2.88, 2.15, .34, .34); // the raised palm house, and its dome
      const cx = 2, cy = 2, pr = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * Math.PI / 2; pr.push([.72 * Math.cos(t) + .01, 2.62 + .95 * Math.sin(t)]); } cyl(cx, cy, .72, 2.42, 2.62, { c: iron, w: 6, h: 9, brick: 0 }); lathe(cx, cy, pr, { c: [170, 214, 204], cols: [[182, 222, 212], [150, 200, 180], [132, 180, 150], [198, 232, 226]], w: 7, joint: 1, j: .05, ribs: 9, ribc: iron }); { const p = P(cx, cy, 3.2); g.beginPath(); g.ellipse(p[0] - 13, p[1] - 2, 3.4, 12, .5, 0, 7); g.fillStyle = 'rgba(255,255,255,.32)'; g.fill(); } cyl(cx, cy, .13, 3.52, 3.72, { c: iron, w: 5, h: 8, brick: 0 }); dome(cx, cy, .15, 3.72, .2, GOLD, 3); finial(cx, cy, 3.9, 1.2);
      // two gabled porches
      const porch = L => { const f = (W, H) => { rect(0, 0, W, H, iron); archPath(3, 3, W - 6, H); const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#bfe2da'); q.addColorStop(1, '#ffe6a6'); g.fillStyle = q; g.fill(); g.strokeStyle = css(ir); g.lineWidth = .8; g.stroke(); rect(W / 2 - .5, 3, 1, H, iron); rect(3, H * .45, W - 6, 1, iron); }; if (L) { box(1.68, 3.5, 2.32, 3.68, 0, .98, plain(iron), 0, f, 0, { ao: 0 }); surf([[1.62, 3.69, .98], [2.38, 3.69, .98], [2, 3.69, 1.34]], [1.62, 3.69, 1.34], [1 / 32, 0, 0], [0, 0, -1 / ZH], 24.4, 9.4, (W, H) => { rect(0, 0, W, H, iron); disc(W / 2, H * .66, 2, 2, T, 1); }, 0); } else { box(3.5, 1.68, 3.68, 2.32, 0, .98, plain(iron), 0, 0, f, { ao: 0, sh: .2 }); surf([[3.69, 2.38, .98], [3.69, 1.62, .98], [3.69, 2, 1.34]], [3.69, 2.38, 1.34], [0, -1 / 32, 0], [0, 0, -1 / ZH], 24.4, 9.4, (W, H) => { rect(0, 0, W, H, iron); disc(W / 2, H * .66, 2, 2, T, 1); }, .2); } }; porch(0); porch(1);
      for (const [x0, x1] of [[.5, 1.45], [2.55, 3.45]]) { bed(x0, 3.62, x1, 3.82, fl); bed(3.62, x0, 3.82, x1, fl); } for (const [x, y] of [[.24, 3.7], [3.7, .24]]) tree(x, y, 0, 9, [246, 200, 90]); for (const [x, y] of [[1.52, 3.8], [2.48, 3.8], [3.8, 2.48]]) pot(x, y, [92, 128, 150], .9);
    },
    opera() {
      const c = [240, 226, 200], M = stone(c, 7, 15, .035), cu = [96, 160, 142], red = [150, 40, 52]; steps(.16, .16, 3.84, 3.2, 2, .1, c); yard(.3, 3.1, 3.7, 3.85, [208, 192, 166]); const z0 = .2; floorShade(.4, .4, 3.5, 2.75);
      const gl = (pts, w) => { line(pts, INK, w + 1.2); line(pts, GOLD, w); };
      const front = (W, H) => { rect(0, H * .4, W, 2, GOLD); for (let i = 0; i < 7; i++) { const x = W * (i + .5) / 7 - 4.4; archPath(x, H - 24, 8.8, 25); g.fillStyle = css(mul(c, 1.06)); g.fill(); g.strokeStyle = INK; g.lineWidth = .6; g.stroke(); archPath(x + 1.3, H - 22, 6.2, 23); const q = g.createLinearGradient(0, H - 22, 0, H); q.addColorStop(0, css(red)); q.addColorStop(1, '#ffd67c'); g.fillStyle = q; g.fill(); win(x + 1.7, 7, 5.4, 10, { arch: 1, gilt: 1 }); disc(x + 4.4, 3.6, 1.6, 1.6, GOLD, 1); } };
      const side = (W, H) => { rect(0, H * .4, W, 2, GOLD); for (let i = 0; i < 5; i++) { const x = W * (i + .5) / 5 - 2.8; win(x, 7, 5.6, 10, { arch: 1, gilt: 1 }); win(x, H - 21, 5.6, 14, { arch: 1 }); } };
      box(.4, .4, 3.5, 2.75, z0, 1.85, M, mul(c, .9), front, side); box(.34, .34, 3.56, 2.81, 1.85, 1.97, plain(TRIM), mul(c, .94)); gl([[.34, 2.81, 1.97], [3.56, 2.81, 1.97], [3.56, .34, 1.97]], 1.8);
      // stage tower and auditorium dome
      box(1.0, .6, 3.0, 2.2, 1.97, 2.6, M, 0, (W, H) => { for (let i = 0; i < 6; i++) { disc(W * (i + .5) / 6, H / 2, 3.2, 3.2, GOLD, 1); disc(W * (i + .5) / 6, H / 2, 2, 2, [255, 226, 150]); } }, (W, H) => { for (let i = 0; i < 5; i++) { disc(W * (i + .5) / 5, H / 2, 3.2, 3.2, GOLD, 1); disc(W * (i + .5) / 5, H / 2, 2, 2, [255, 226, 150]); } }); poly([[1, .6, 2.6], [3, .6, 2.6], [3, 2.2, 2.6], [1, 2.2, 2.6]], mul(c, .92)); gl([[1, 2.2, 2.6], [3, 2.2, 2.6], [3, .6, 2.6]], 1.8);
      cyl(1.98, 1.42, .78, 2.6, 2.8, { c, w: 9, h: 9, brick: 0 }); band(1.98, 1.42, .79, 2.8, GOLD, 2); dome(1.98, 1.42, .8, 2.81, .95, cu, 9); cyl(1.98, 1.42, .16, 3.72, 3.94, { c, w: 5, h: 9, brick: 0 }); dome(1.98, 1.42, .18, 3.94, .24, GOLD, 3); pole(1.98, 1.42, 4.15, 4.8);
      // grand portico: paired columns, pediment with a lyre
      box(1.05, 2.75, 2.85, 3.22, 0, z0, plain(c), mul(c, .97), 0, 0, { ao: 0 }); for (const x of [1.14, 1.28, 1.68, 1.82, 2.08, 2.22, 2.62, 2.76]) column(x, 3.06, z0, 1.72, TRIM, .045); box(1.02, 2.75, 2.88, 3.18, 1.7, 1.9, plain(TRIM), mul(c, .9), (W, H) => { rect(0, 0, W, 1, GOLD); for (let x = 5; x < W; x += 6) disc(x, H * .55, 1, 1, GOLD); }, 0, { ao: 0 });
      surf([[.98, 3.2, 1.9], [2.92, 3.2, 1.9], [1.95, 3.2, 2.5]], [.98, 3.2, 2.5], [1 / 32, 0, 0], [0, 0, -1 / ZH], 62, 15.6, (W, H) => { plain(mul(c, .9))(W, H); g.save(); g.translate(W / 2, H * .62); g.strokeStyle = css(GOLD); g.lineWidth = 1.5; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(0, 4); g.bezierCurveTo(d * 5, 3, d * 2, -2, d * 4.6, -5); g.stroke(); } seg(-3.6, -3.4, 3.6, -3.4, GOLD, 1.1); for (const d of [-1.2, 0, 1.2]) seg(d, -3, d, 3.4, GOLD, .5); g.restore(); for (const d of [-1, 1]) for (let i = 0; i < 4; i++) disc(W / 2 + d * (9 + i * 4), H * .8 - (3 - i) * .6, 1.8, 1.5, mul(TRIM, .96), 1); }, 0); poly([[2.92, 3.2, 1.9], [1.95, 3.2, 2.5], [1.95, 2.6, 2.5], [2.92, 2.6, 1.9]], mul(cu, .8)); gl([[.94, 3.2, 1.9], [1.95, 3.2, 2.52], [2.96, 3.2, 1.9]], 1.8);
      // roof statues, team banners, red carpet, lamps
      for (const [x, y] of [[.5, 2.7], [3.4, 2.7], [3.45, .5]]) at(x, y, 1.97, () => { shape([[-2.4, 0], [-1.8, -8], [1.8, -8], [2.4, 0]], GOLD); disc(0, -10, 1.8, 2, GOLD, 1); seg(1.4, -7, 4.4, -12, GOLD, 1.4); }); onL(.56, 2.76, 1.5, () => banner(0, 0, 6, 20)); onL(3.1, 2.76, 1.5, () => banner(0, 0, 6, 20));
      poly([[1.76, 3.22, .02], [2.14, 3.22, .02], [2.14, 3.9, .02], [1.76, 3.9, .02]], red); for (const x of [1.76, 2.14]) line([[x, 3.24, .02], [x, 3.9, .02]], GOLD, 1); for (const x of [.6, 1.4, 2.5, 3.3]) { contact(x, 3.55, 4); beam([x, 3.55, 0], [x, 3.55, .62], [60, 62, 70], 1.6); at(x, 3.55, .62, () => { const q = g.createRadialGradient(0, -3, 0, 0, -3, 10); q.addColorStop(0, 'rgba(255,224,140,.85)'); q.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = q; g.fillRect(-10, -13, 20, 20); disc(0, -3, 2.6, 3, [255, 236, 170], 1); }); } bush(.35, 3.4, 5, [236, 104, 116]); bush(3.65, 3.4, 5, [236, 104, 116]);
    },
  });
  /* ----- great projects (js/projects.js): each stage n = 1..4 is a sprite of its own, named cathedral1, harbour3 and so on.
     While a stage is being built, `bare` is on and only the new part stands half roofed in its scaffolding. ----- */
  const later = (L, x, y, fn) => L.push([x + y, fn]), paintAll = L => { L.sort((a, b) => a[0] - b[0]); for (const q of L) q[1](); };
  const lamp = (x, y) => { contact(x, y, 4); beam([x, y, 0], [x, y, .62], [60, 62, 70], 1.6); if (DARK) at(x, y, .62, () => disc(0, -3, 2.6, 3, NOLIGHT, 1)); else at(x, y, .62, () => { const q = g.createRadialGradient(0, -3, 0, 0, -3, 10); q.addColorStop(0, 'rgba(255,224,140,.85)'); q.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = q; g.fillRect(-10, -13, 20, 20); disc(0, -3, 2.6, 3, [255, 236, 170], 1); }); };
  const seat = (x, y, ax) => { const [a, b] = ax === 'x' ? [.42, .13] : [.13, .42]; contact(x + a / 2, y + b / 2, 9, 4); box(x, y, x + a, y + b, 0, .13, plain(LWOOD), [206, 164, 108], 0, 0, { ao: 0 }); };
  const topiary = (x, y, k) => { contact(x, y, 8 * k); lathe(x, y, [[.17 * k, .02], [.19 * k, .1], [.13 * k, .38 * k], [.06 * k, .62 * k], [.01, .78 * k]], { c: [92, 132, 60], j: .2, w: 3 }); };
  const jetUp = (x, y, z, h) => at(x, y, z, () => { for (const [c, w] of [['rgba(70,140,176,.5)', 2.6], ['rgba(236,250,255,.95)', 1.5]]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; for (const d of [-1, 0, 1]) { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(d * h * .22, -h * 1.25, d * h * .42, d ? -h * .1 : -h); g.stroke(); } } for (let i = 0; i < 6; i++) disc(rr(-h * .3, h * .3), -h + rr(-3, 6), .8, .8, 'rgba(244,252,255,.95)'); disc(0, 0, 6, 2.4, 'rgba(240,252,255,.7)'); });
  function rose(x, y, r) { disc(x, y, r + 2, r + 2, mul(TRIM, .96), 1); const q = g.createRadialGradient(x, y, 1, x, y, r); q.addColorStop(0, '#fff0b0'); q.addColorStop(.5, '#f0a040'); q.addColorStop(1, '#9c3a4c'); disc(x, y, r, r, [240, 170, 70]); g.fillStyle = DARK ? NOLIGHT : q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; seg(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, 'rgba(70,34,30,.85)', .8); disc(x + Math.cos(a + .39) * r * .68, y + Math.sin(a + .39) * r * .68, r * .17, r * .17, i % 2 ? [96, 160, 210] : [206, 70, 84]); } disc(x, y, r * .26, r * .26, GOLD, 1); }
  function cathedral(n) {
    const half = bare, c = A >= 4 ? [236, 226, 206] : [218, 200, 168], M = stone(c, 6, 13, .05), L = [], pave = A >= 4 ? [204, 194, 174] : [188, 168, 136]; bare = false; yard(.12, .12, 5.88, 5.88, pave);
    // the round of the square, with rays from the column
    const X = 4.45, Y = 4.45, p = P(X, Y), f = 32 * R2; for (const [r, k] of [[1.18, .84], [1.08, 1.1], [.66, .88], [.58, 1.06]]) disc(p[0], p[1], r * f, r * f / 2, mul(pave, k)); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; seg(p[0] + Math.cos(a) * .6 * f, p[1] + Math.sin(a) * .3 * f, p[0] + Math.cos(a) * 1.06 * f, p[1] + Math.sin(a) * .53 * f, i % 2 ? css(mul(T, .95), .75) : 'rgba(110,74,50,.55)', i % 2 ? 3 : 1); }
    poly([[1.55, 3.75], [2.25, 3.75], [2.25, 5.8], [1.55, 5.8]], css(mul(pave, 1.12)), 0);
    if (n < 2) { // where the church will stand: a lawn, its outline in stone, and the first loads of blocks
      poly([[.45, .45], [3.75, .45], [3.75, 3.55], [.45, 3.55]], [128, 154, 80], 'rgba(70,60,40,.4)'); const o = { ao: 0 }, k = mul(c, .98); box(.9, .6, 2.9, .72, 0, .1, M, k, 0, 0, o); box(.9, .72, 1.02, 3.4, 0, .1, M, k, 0, 0, o); box(2.78, .72, 2.9, 3.4, 0, .1, M, k, 0, 0, o); box(.9, 3.28, 1.5, 3.4, 0, .1, M, k, 0, 0, o); box(2.3, 3.28, 2.9, 3.4, 0, .1, M, k, 0, 0, o);
      for (let z = 0; z < 2; z++) for (let i = 0; i < 3 - z; i++) box(1.35 + i * .34 + z * .17, 1.5, 1.66 + i * .34 + z * .17, 1.8, z * .2, z * .2 + .19, plain(jit(c, .06)), mul(c, 1.05), 0, 0, o); plankStack(1.5, 2.3, .7, .3, 3); tree(3.35, .8, 0, 13); bush(3.35, 2.9, 6, [246, 240, 228]);
    } else {
      const x0 = .9, x1 = 2.9, y0 = .5, y1 = 3.4, H = 1.85, tall = n >= 3; bare = half && n === 2; floorShade(x0, y0, 3.45, y1);
      box(x0, y0, x1, y1, 0, H, M, 0, (W, h) => { const m = W / 2; archPath(m - 9, h - 27, 18, 28); g.fillStyle = css(mul(c, 1.1)); g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); archPath(m - 7, h - 24, 14, 25); g.fillStyle = css(GOLD); g.fill(); archPath(m - 5.4, h - 22, 10.8, 23); const q = g.createLinearGradient(0, h - 22, 0, h); q.addColorStop(0, '#5a2a20'); q.addColorStop(1, '#ffd884'); g.fillStyle = q; g.fill(); rect(m - .5, h - 21, 1, 21, 'rgba(50,26,16,.8)'); for (const u of [.12, .8]) win(W * u, h - 24, 5, 15, { arch: 1, gilt: 1 }); rect(0, h * .4, W, 1.6, mul(c, 1.12)); rose(m, 9, 7); }, (W, h) => { for (let i = 0; i < 6; i++) win(W * (i + .5) / 6 - 2.6, 5, 5.2, 13, { arch: 1, gilt: 1 }); });
      gable('y', x0, y0, x1, y1, H, 1.2, { gtex: M, ov: .1, deco: (W, h) => { win(W / 2 - 2, h * .48, 4, 8, { arch: 1, gilt: 1 }); disc(W / 2, h * .84, 2, 2, GOLD, 1); } });
      if (!tall) at(1.9, 3.35, 3.0, () => { shape([[-4, 1], [4, 1], [3, -9], [-3, -9]], DWOOD); disc(0, -3.4, 2.2, 2.6, GOLD, 1); shape([[-5, -8.6], [5, -8.6], [0, -16]], ROOF[A][0]); });
      // the aisle, a lower roof leaning on the nave, with buttresses
      box(x1, y0 + .25, 3.42, y1 - .3, 0, .95, M, 0, 0, (W, h) => { for (let i = 0; i < 5; i++) win(W * (i + .5) / 5 - 2.6, 7, 5.2, 12, { arch: 1, gilt: 1 }); }); slope([[3.52, y1 - .22, .88], [3.52, y0 + .17, .88], [x1, y0 + .17, 1.42], [x1, y1 - .22, 1.42]], [x1, y1 - .22, 1.42], [.62, 0, -.54], [0, -1 / 32, 0], 78, .3); poly([[x1, y1 - .3, .95], [3.42, y1 - .3, .95], [x1, y1 - .3, 1.36]], mul(c, .98));
      if (n < 3) for (let i = 0; i < 6; i++) { const y = y0 + .25 + i * .47; box(3.42, y, 3.6, y + .1, 0, .78, M, mul(c, 1.06), 0, 0, { ao: .1 }); }
      if (n >= 4) { // over the crossing: a drum with windows and a golden spire
        const x = 1.9, y = 1.6, z = 2.55; cyl(x, y, .46, z, z + .85, { c, w: 7 }); for (let i = 0; i < 5; i++) { const a = Math.PI * (i + .5) / 5, q = P(x, y, z + .2), w = 5.4 * Math.max(.4, Math.sin(a)); g.save(); g.translate(q[0] + Math.cos(a) * .46 * f, q[1] + Math.sin(a) * .23 * f); win(-w / 2, -13, w, 12, { arch: 1, gilt: 1 }); g.restore(); }
        band(x, y, .48, z + .87, GOLD, 2.4); const pr = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pr.push([.5 * (1 - t) * (1 - .22 * Math.sin(t * Math.PI)) + .012, z + .88 + 2.15 * t]); } if (half) scaffold(x - .5, y - .5, x + .5, y + .5, 4.6); else { lathe(x, y, pr, { c: [226, 176, 74], w: 6, joint: 1, brick: 1, j: .07, ribs: 6, ribc: [255, 226, 140] }); at(x, y, z + 3.0, () => { seg(0, 0, 0, -8, GOLD, 1.8); sun(0, -12, 5, GOLD); }); }
      }
      if (tall) {
        bare = half && n === 3; box(2.7, 1.2, 3.85, 2.1, 0, H, M, 0, (W, h) => win(W * .62, h - 26, 5, 16, { arch: 1, gilt: 1 }), (W, h) => { win(W / 2 - 4, h - 25, 8, 21, { arch: 1, gilt: 1 }); rose(W / 2, 9, 6); }); gable('x', 1.95, 1.2, 3.85, 2.1, H, .8, { gtex: M, ov: .08 });
        for (const x of [.42, 2.62]) { // the towers
          const a = x, b = x + .86, s = 2.86, e = 3.72, Z = 3.35, S = (W, h) => { for (const [z, t] of [[8, 19], [36, 13], [58, 13]]) { if (z === 8) for (const u of [.18, .58]) win(W * u, z, W * .24, t, { arch: 1, dark: 1 }); else win(W / 2 - 2.6, z, 5.2, t, { arch: 1, gilt: 1 }); rect(0, z + t + 3.4, W, 1.7, mul(c, 1.12)); } for (const u of [0, W - 3]) rect(u, 0, 3, h, css(mul(c, 1.1), .8)); };
          floorShade(a, s, b, e); box(a, s, b, e, 0, Z, M, 0, S, S); box(a - .06, s - .06, b + .06, e + .06, Z, Z + .12, plain(mul(c, 1.04)), mul(c, .96), 0, 0, { ao: 0 }); hip(a + .02, s + .02, b - .02, e - .02, Z + .12, 1.15, .05); at(a + .43, s + .43, Z + 1.25, () => { seg(0, 0, 0, -9, n >= 4 ? GOLD : DWOOD, 1.7); disc(0, -9, 2.4, 2.4, GOLD, 1); }); if (n >= 4) onL(a + .3, e + .01, 1.55, () => banner(0, 0, 8.4, 30));
        }
      }
      for (let i = 0; i < 3; i++) box(1.42 - i * .04, 3.4, 2.38 + i * .04, 3.66 + i * .1, 0, .13 - i * .043, plain(c), mul(c, 1.04), 0, 0, { ao: 0 }); bare = false;
    }
    const fl = [[236, 104, 116], [246, 240, 228], [246, 214, 110]];
    later(L, X, Y, () => { contact(X, Y, 24, 12); for (let i = 0; i < 3; i++) box(X - .36 + i * .08, Y - .36 + i * .08, X + .36 - i * .08, Y + .36 - i * .08, i * .09, i * .09 + .09, plain(mul(c, .98)), mul(c, 1.05), 0, 0, { ao: 0 }); box(X - .15, Y - .15, X + .15, Y + .15, .27, .52, M, mul(c, 1.06), W => shield(W / 2, 4, 2.6)); column(X, Y, .52, 1.75, c, .075); at(X, Y, 1.75, () => { disc(0, -1, 4, 2.4, GOLD, 1); sun(0, -8, 5, GOLD); }); });
    for (const y of [.55, 1.55, 2.55, 3.55]) later(L, 5.45, y, () => tree(5.45, y, 0, 13)); for (const x of [.55, 3.0, 3.8]) later(L, x, 5.45, () => tree(x, 5.45, 0, 13));
    for (const [x, y] of [[4.3, 1.1], [4.3, 2.7], [1.2, 4.1], [2.62, 4.1], [1.2, 5.5], [2.62, 5.5]]) later(L, x, y, () => lamp(x, y)); for (const y of [1.6, 3.2]) later(L, 5.0, y, () => seat(4.95, y, 'y')); later(L, 3.1, 4.9, () => seat(3.0, 4.95, 'x'));
    if (n >= 2) { later(L, 4.2, 1.7, () => bed(4.1, 1.35, 4.6, 2.35, fl)); later(L, .8, 4.8, () => bed(.4, 4.3, .95, 5.1, fl)); } if (n >= 3) { later(L, 4.9, .7, () => awningStall(4.35, .45, [206, 74, 60])); }
    if (n >= 4) { for (const [x, y] of [[3.35, 4.05], [4.05, 3.35], [5.5, 4.5], [4.5, 5.5]]) later(L, x, y, () => { pot(x, y, [198, 112, 66], 1); bush(x, y, 5.4, [240, 120, 130]); }); lightPool(1.9, 4.0, 40, [255, 214, 120], .4); }
    paintAll(L);
  }
  function awningStall(x, y, col) { const top = awning(x, y, x + .8, y + .6, 1, .72, col, [250, 238, 206], 'x'); table(x + .08, y + .3, x + .72, y + .52, .32, 0, [[226, 80, 56], [240, 190, 70], [120, 166, 70]]); top(); }
  function harbour(n) {
    const half = bare, L = [], br = A >= 5 ? BRICK : [184, 108, 82], R = [198, 62, 52]; bare = false;
    // a deck of planks behind a stone edge
    box(.06, .06, 4.94, 4.94, -.1, .1, stone(mul(stoneCol(), .92), 4, 10, .1), [150, 118, 82], 0, 0, { ao: .2 }); surf([[.16, .16, .1], [4.84, .16, .1], [4.84, 4.84, .1], [.16, 4.84, .1]], [.16, .16, .1], [1 / 32, 0, 0], [0, 1 / 32, 0], 150, 150, planks([176, 138, 92], 5.2), 0, 'rgba(70,44,28,.5)');
    const z0 = .1; g.save(); g.translate(0, -z0 * ZH); // everything stands on the deck
    const store = (x0, y0, x1, y1, h, col, roof) => { floorShade(x0, y0, x1, y1); const w = brickWall(col); box(x0, y0, x1, y1, 0, h, w, 0, (W, H) => { archPath(W / 2 - 6, H - 20, 12, 21); g.fillStyle = css(TRIM); g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke(); g.save(); archPath(W / 2 - 4.6, H - 18, 9.2, 19); g.clip(); g.save(); g.translate(W / 2 - 4.6, H - 18); planks([92, 122, 110], 2.6)(9.2, 19); g.restore(); g.restore(); for (const u of [.12, .74]) win(W * u, 8, 5, 9); win(W / 2 - 2.5, 7, 5, 9); }, (W, H) => { for (let i = 0; i < 4; i++) { win(W * (i + .5) / 4 - 2.5, 7, 5, 9); win(W * (i + .5) / 4 - 2.5, H - 18, 5, 9); } }); gable('y', x0, y0, x1, y1, h, .82, { gtex: brick(col), ov: .08, deco: (W, H) => { win(W / 2 - 3, H * .42, 6, 8); seg(W / 2, H * .24, W / 2, H * .36, DWOOD, 2.2); } }); };
    if (n < 3) later(L, .9, .9, () => { floorShade(.35, .4, 1.45, 1.35); box(.35, .4, 1.45, 1.35, 0, .8, planks([150, 122, 98], 4), 0, (W, H) => { door(W * .55, 8, 15, H, { team: 1 }); win(6, 7, 6, 6); }, (W, H) => win(W / 2 - 3, 7, 6, 6)); gable('x', .35, .4, 1.45, 1.35, .8, .62, { gtex: planks([150, 122, 98], 4) }); });
    else later(L, .9, 1.0, () => { bare = half && n === 3; floorShade(.3, .35, 1.6, 1.6); box(.3, .35, 1.6, 1.6, 0, 1.4, wallTex(), 0, (W, H) => { door(W / 2 - 4, 8, 15, H, { open: 1, glow: 'rgba(255,206,110,.95)' }); for (const u of [.12, .72]) { win(W * u, 7, 5.6, 8, { sh: 1 }); win(W * u, H - 15, 5.6, 8); } }, (W, H) => { for (const u of [.18, .62]) { win(W * u, 7, 5.6, 8); win(W * u, H - 15, 5.6, 8); } }); gable('x', .3, .35, 1.6, 1.6, 1.4, .72); chimney(.75, .95, .1, 1.7, 2.35); onL(1.32, 1.62, 1.08, () => { seg(0, -5, 8, -5, DWOOD, 1.6); rect(1, -4, 8, 7, T); disc(5, -.6, 2, 2, GOLD); }); bare = false; });
    if (n >= 2) { bare = half && n === 2; for (const x of [1.95, 3.3]) { const b = bare; later(L, x + .6, 1.1, () => { bare = b; store(x, .35, x + 1.2, 2.0, 1.55, x < 2 ? br : mix(br, [226, 190, 140], .45)); bare = false; }); } bare = false; }
    if (n >= 2) later(L, 4.3, 2.75, () => { // the crane, with a bale on its hook
      contact(4.3, 2.75, 16); cyl(4.3, 2.75, .2, 0, .3, {}); beam([4.3, 2.75, .2], [4.3, 2.75, 1.7], DWOOD, 3.6); beam([4.3, 2.75, .7], [4.62, 2.43, 1.85], WOOD, 2.6); beam([4.1, 2.95, 1.45], [4.88, 2.17, 2.3], [160, 112, 68], 3.4); line([[4.86, 2.19, 2.28], [4.86, 2.19, 1.0]], [60, 44, 36], 1.1); at(4.86, 2.19, .78, () => { shape([[-5, -5], [5, -5], [5, 4], [-5, 4]], [222, 196, 142]); seg(-5, -.6, 5, -.6, T, 1.4); seg(0, -5, 0, 4, T, 1.4); }); });
    if (n >= 3) later(L, 1.05, 4.05, () => { // the lighthouse
      const x = .95, y = 3.95, Z = 3.5, W = [240, 232, 214]; contact(x, y, 40, 19); cyl(x, y, .62, 0, .42, { h: 5 }); ring(x, y, .62, .42, mul(stoneCol(), 1.05));
      const zs = half && n === 3 ? 2.3 : Z, k = 5; for (let i = 0; i < k; i++) { const a = .42 + (zs - .42) * i / k, b = .42 + (zs - .42) * (i + 1) / k, r = z => .47 - .16 * (z - .42) / (Z - .42); cyl(x, y, r(a), a, b, { c: i % 2 ? mix(T, [255, 255, 255], .08) : W, r1: r(b), h: 7, j: .04 }); }
      onL(x - .14, y + .42, .98, () => win(0, 0, 4.4, 9, { arch: 1 })); onL(x - .1, y + .36, 2.0, () => win(0, 0, 4, 8, { arch: 1 })); if (zs < Z) { scaffold(x - .5, y - .5, x + .5, y + .5, 2.7); return; }
      cyl(x, y, .33, Z, Z + .1, { c: W, r1: .46 }); ring(x, y, .46, Z + .1, mul(W, .8)); band(x, y, .46, Z + .2, [70, 60, 66], 1.4); cyl(x, y, .24, Z + .1, Z + .58, { c: [255, 226, 140], j: .02, h: 20, w: 5 }); at(x, y, Z + .36, () => { const q = g.createRadialGradient(0, 0, 2, 0, 0, 34); q.addColorStop(0, 'rgba(255,240,180,.9)'); q.addColorStop(.35, 'rgba(255,214,110,.35)'); q.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = q; g.fillRect(-34, -34, 68, 68); }); dome(x, y, .3, Z + .58, .34, R, 5); finial(x, y, Z + .88, 1.3);
    });
    if (n >= 4) later(L, 3.0, 3.3, () => { // the customs house, with a clock and a ship for a weathervane
      const c = [240, 228, 204], M = stone(c, 6, 13, .04), x0 = 2.15, x1 = 3.75, y0 = 2.75, y1 = 3.75, cu = [96, 160, 142]; bare = half; floorShade(x0, y0, x1, y1); box(x0, y0, x1, y1, 0, 1.35, M, 0, (W, H) => { for (let i = 0; i < 4; i++) { const x = W * (i + .5) / 4 - 4.6; archPath(x, H - 19, 9.2, 20); g.fillStyle = css(mul(c, 1.06)); g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke(); archPath(x + 1.4, H - 17, 6.4, 18); const q = g.createLinearGradient(0, H - 17, 0, H); q.addColorStop(0, '#4a2a22'); q.addColorStop(1, '#f6bf64'); g.fillStyle = q; g.fill(); win(x + 2, 4.6, 5.2, 7.4, { gilt: 1 }); } rect(0, H - 21.6, W, 1.6, GOLD); }, (W, H) => { for (const u of [.2, .62]) { win(W * u, 4.6, 5.2, 7.4, { gilt: 1 }); win(W * u, H - 15, 5.2, 9, { arch: 1 }); } }); hip(x0, y0, x1, y1, 1.35, .5, .08);
      const a = 2.68, b = 3.22, s = 2.98, e = 3.52; box(a, s, b, e, 1.55, 2.5, M, 0, (W, H) => { disc(W / 2, 9, 5.8, 5.8, GOLD, 1); disc(W / 2, 9, 4.4, 4.4, [255, 250, 232], 1); seg(W / 2, 9, W / 2 + 2, 7.6, INK, .9); seg(W / 2, 9, W / 2, 5.8, INK, .9); }, (W, H) => win(W / 2 - 2.6, 5, 5.2, 11, { arch: 1, gilt: 1 })); box(a - .05, s - .05, b + .05, e + .05, 2.5, 2.6, plain(TRIM), mul(c, .95), 0, 0, { ao: 0 }); dome((a + b) / 2, (s + e) / 2, .3, 2.6, .5, cu, 6);
      at((a + b) / 2, (s + e) / 2, 3.08, () => { seg(0, 2, 0, -9, GOLD, 1.5); shape([[-7, -9], [7, -9], [4.6, -6], [-4.6, -6]], GOLD); shape([[.6, -18], [.6, -10], [5.6, -10]], [255, 240, 200]); shape([[-.6, -17], [-.6, -10], [-4.6, -10]], T); }); bare = false;
    });
    // life on the quay
    later(L, 2.4, 4.4, () => { for (const x of [2.0, 2.7]) beam([x, 4.45, 0], [x, 4.45, .62], WOOD, 1.8); g.strokeStyle = 'rgba(90,104,110,.85)'; g.lineWidth = .7; for (let i = 0; i <= 8; i++) line([[2.0 + i * .0875, 4.45, .6 - Math.sin(i / 8 * Math.PI) * .1], [2.03 + i * .08, 4.45, .1]], 'rgba(86,104,112,.8)', .7); for (let i = 1; i < 5; i++) line([[2.0, 4.45, .6 - i * .1], [2.35, 4.45, .5 - i * .09], [2.7, 4.45, .6 - i * .1]], 'rgba(86,104,112,.8)', .7); });
    if (n < 3) { later(L, 1.0, 3.6, () => { for (const x of [.6, 1.4]) box(x - .06, 3.35, x + .06, 3.85, 0, .16, plain(WOOD), 0, 0, 0, { ao: 0 }); const B = boat(1.0, 3.6, .14, 0, 1.5, .62, .24, [150, 98, 62], T); B.near(); }); later(L, 2.2, 3.2, () => { logPile(1.9, 3.1, .8, 2, .08, 'x'); }); }
    if (n < 2) { later(L, 3.2, 1.0, () => { plankStack(2.5, .7, 1.1, .5, 5); plankStack(2.6, 1.6, .9, .4, 3); }); later(L, 4.2, 1.2, () => rocks(4.2, 1.2, 9, .28, stoneCol(), 5)); }
    if (n < 4) later(L, 3.4, 3.4, () => { crate(3.1, 3.3, 0, .32, [120, 150, 190]); crate(3.5, 3.45, 0, .26); barrel(3.3, 3.8); barrel(3.12, 3.9); });
    later(L, 4.3, 4.3, () => { barrel(4.35, 4.1); barrel(4.52, 4.22); barrel(4.42, 4.16, .32); sack(4.1, 4.4); sack(4.25, 4.5, 0, [206, 120, 60]); }); later(L, 3.6, 4.55, () => { crate(3.4, 4.3, 0, .34, [222, 122, 44]); if (n > 1) crate(3.46, 4.36, .36, .24); }); later(L, 1.9, 2.4, () => { barrel(1.85, 2.35); barrel(2.05, 2.4); if (n > 1) crate(2.5, 2.2, 0, .28, [150, 184, 74]); });
    if (n >= 2) { later(L, 4.75, .6, () => lamp(4.72, .5)); later(L, .35, 2.6, () => lamp(.35, 2.6)); } later(L, 4.72, 4.72, () => lamp(4.72, 4.72)); if (n >= 4) for (const [x, y] of [[.3, 4.75], [4.72, 2.0]]) later(L, x, y, () => pole(x, y, 0, 1.9));
    paintAll(L); g.restore();
  }
  function watergarden(n) {
    const half = bare, L = [], fl = [[236, 104, 116], [246, 214, 110], [246, 240, 228], [170, 128, 212], [240, 150, 80]], c = [234, 226, 208], M = stone(c, 6, 13, .05), sand = [222, 204, 164]; bare = false;
    poly([[.08, .08], [5.92, .08], [5.92, 5.92], [.08, 5.92]], [116, 148, 72], 'rgba(60,70,36,.5)'); for (let i = 0; i < 12; i++) poly([[.08, .08 + i * .487], [5.92, .08 + i * .487], [5.92, .32 + i * .487], [.08, .32 + i * .487]], 'rgba(214,226,130,.13)', 0); // mown in stripes
    const walk = (a, b, d, e) => poly([[a, b], [d, b], [d, e], [a, e]], sand, 'rgba(120,96,60,.35)'); walk(2.1, 1.5, 3.9, 5.92); walk(.08, 1.5, 5.92, 1.95); walk(.08, 3.55, 5.92, 3.85);
    if (n < 2) poly([[2.5, 2.1], [3.5, 2.1], [3.5, 5.5], [2.5, 5.5]], [116, 148, 72], 'rgba(60,70,36,.5)');
    // back hedges, and the four parterres
    hedge(.1, .1, 5.9, .24, .34); hedge(.1, .24, .24, 5.9, .34);
    for (const [x, y] of [[.95, 2.15], [4.15, 2.15], [.95, 4.05], [4.15, 4.05]]) { const w = .95, h = 1.25; later(L, x + .05, y + .05, () => { hedge(x, y, x + w, y + .08, .14); hedge(x, y + .08, x + .08, y + h, .14); }); later(L, x + w / 2, y + h / 2, () => { bed(x + .16, y + .16, x + w - .16, y + h / 2 - .06, [fl[(x + y | 0) % 5], fl[2]]); bed(x + .16, y + h / 2 + .06, x + w - .16, y + h - .16, [fl[(x * 3 + y | 0) % 5], fl[1]]); topiary(x + w / 2, y + h / 2, .7); }); later(L, x + w, y + h, () => { hedge(x + w - .08, y + .08, x + w, y + h, .14); hedge(x, y + h - .08, x + w - .08, y + h, .14); }); }
    for (const y of [2.3, 3.2, 4.2, 5.1]) { later(L, .6, y, () => tree(.58, y, 0, 13.5, n > 2 ? [240, 160, 70] : 0)); later(L, 5.5, y, () => tree(5.5, y, 0, 13.5, n > 2 ? [240, 160, 70] : 0)); }
    if (n < 3) { for (const x of [.8, 1.7, 2.6, 3.5, 4.4, 5.3]) later(L, x, .7, () => tree(x, .72, 0, 14)); later(L, 3.0, 1.2, () => { seat(2.4, 1.25, 'x'); seat(3.2, 1.25, 'x'); }); }
    if (n >= 2) { // the long pool, in a stone rim
      const x0 = 2.55, x1 = 3.45, y0 = 2.2, y1 = 5.35; later(L, 1.2, 1.2, () => {
        box(x0 - .1, y0 - .1, x1 + .1, y1 + .1, 0, .12, M, mul(c, 1.05), 0, 0, { ao: 0 }); if (half && n === 2) { poly([[x0, y0, .12], [x1, y0, .12], [x1, y1, .12], [x0, y1, .12]], [134, 104, 74]); rocks(3, 3.2, 8, .3, c, 4); return; }
        const q = [[x0, y0, .1], [x1, y0, .1], [x1, y1, .1], [x0, y1, .1]]; path(q); const a = P(x0, y1, .1), b = P(x1, y0, .1), k = g.createLinearGradient(a[0], a[1], b[0], b[1]); k.addColorStop(0, '#5fb0c8'); k.addColorStop(.5, '#8fd0dc'); k.addColorStop(1, '#3f8aa8'); g.fillStyle = k; g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke();
        for (let i = 0; i < 26; i++) { const s = P(rr(x0 + .1, x1 - .2), rr(y0 + .1, y1 - .1), .1); seg(s[0], s[1], s[0] + rr(4, 9), s[1] + rr(-.6, .6), 'rgba(240,252,255,.5)', .7); } for (const [x, y] of [[2.72, 2.6], [3.28, 4.9], [2.7, 4.0]]) for (let i = 0; i < 4; i++) { const s = P(x + rr(-.1, .1), y + rr(-.16, .16), .11); disc(s[0], s[1], 3, 1.5, [96, 150, 74]); if (i % 2) disc(s[0], s[1] - 1.4, 1.5, 1.2, [250, 190, 210]); }
      }); if (!(half && n === 2)) for (const y of [2.75, 3.45, 4.15, 4.85]) later(L, 3, y, () => jetUp(3, y, .12, n > 3 ? 27 : 19));
      for (const [x, y] of [[2.28, 2.1], [3.72, 2.1], [2.28, 5.5], [3.72, 5.5]]) later(L, x, y, () => { box(x - .1, y - .1, x + .1, y + .1, 0, .24, M, mul(c, 1.05), 0, 0, { ao: 0 }); tub(x, y, .24, fl[(x * 7 | 0) % 5]); });
    } else later(L, 3, 3.7, () => { bed(2.75, 2.6, 3.25, 3.3, fl); bed(2.75, 4.1, 3.25, 4.8, fl); });
    if (n >= 3) later(L, .5, .6, () => { // the orangery: a long hall of glass
      const x0 = .75, x1 = 5.25, y0 = .4, y1 = 1.25, H = 1.35, C = [250, 246, 234], bays = k => (W, h) => { const s = W / k; for (let i = 0; i < k; i++) { const x = s * (i + .5) - s * .36; archPath(x, 7, s * .72, h - 9); const q = g.createLinearGradient(0, 7, 0, h); q.addColorStop(0, '#a9d8d6'); q.addColorStop(.55, '#d9efdc'); q.addColorStop(1, '#8fb070'); g.fillStyle = q; g.fill(); g.strokeStyle = 'rgba(70,90,84,.9)'; g.lineWidth = .8; g.stroke(); g.save(); archPath(x, 7, s * .72, h - 9); g.clip(); for (let j = 0; j < 5; j++) disc(x + rr(1, s * .7), h - rr(5, 13), 3.2, 3, jit([84, 128, 60], .15)); for (let j = 0; j < 3; j++) disc(x + rr(2, s * .65), h - rr(7, 13), 1.3, 1.3, [244, 150, 50]); g.restore(); rect(x + s * .36 - .4, 7, .8, h - 9, 'rgba(250,250,240,.9)'); rect(x, h * .45, s * .72, .8, 'rgba(250,250,240,.9)'); } rect(0, 0, W, 2.4, TRIM); };
      floorShade(x0, y0, x1, y1); box(x0, y0, x1, y1, 0, H, plain(C), 0, bays(11), bays(2)); if (half && n === 3) { scaffold(x0, y0, x1, y1, H); return; }
      const G2 = (W, h) => { rect(0, 0, W, h, [156, 206, 204]); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(80,150,150,.35)'); g.fillStyle = q; g.fillRect(0, 0, W, h); for (let x = 0; x < W; x += 6) rect(x, 0, .9, h, 'rgba(250,250,240,.9)'); for (let y = 5; y < h; y += 8) rect(0, y, W, .7, 'rgba(250,250,240,.7)'); };
      const m = (y0 + y1) / 2, t = H + .55, o = .06, r = (y1 - y0) / 2; surf([[x0 - o, y1 + o, H], [x1 + o, y1 + o, H], [x1 - r, m, t], [x0 + r, m, t]], [x0, m, t], [1 / 32, 0, 0], [0, .023, -.027], (x1 - x0) * 32 + 6, 30, G2); poly([[x1 + o, y1 + o, H], [x1 + o, y0 - o, H], [x1 - r, m, t]], [112, 164, 166]); line([[x0 + r, m, t], [x1 - r, m, t]], GOLD, 1.8);
      // a taller pavilion in the middle, under a copper dome
      box(2.5, y0, 3.5, y1 + .14, 0, 1.75, plain(C), mul(C, .95), (W, h) => { archPath(W / 2 - 8, h - 34, 16, 35); g.fillStyle = css(GOLD); g.fill(); g.strokeStyle = INK; g.stroke(); archPath(W / 2 - 6.4, h - 32, 12.8, 33); const q = g.createLinearGradient(0, h - 32, 0, h); q.addColorStop(0, '#a9d8d6'); q.addColorStop(1, '#ffe2a0'); g.fillStyle = q; g.fill(); rect(W / 2 - .5, h - 32, 1, 32, TRIM); rect(0, 0, W, 2.4, GOLD); }); cyl(3.0, .88, .4, 1.75, 1.9, { c: C, h: 5, brick: 0 }); dome(3.0, .88, .42, 1.9, .55, [96, 164, 146], 7); finial(3.0, .88, 2.42, 1.3);
    });
    if (n >= 4) later(L, 1.9, 1.7, () => { // water runs down broad steps from the pavilion to the pool
      const w = [2.42, 3.58], S = 5, y0 = 1.42, y1 = 2.12; for (let i = 0; i < S; i++) { const a = y0 + (y1 - y0) * i / S, b = y0 + (y1 - y0) * (i + 1) / S, z = .62 * (1 - i / S), z1 = z - .62 / S; box(w[0], a, w[1], b, 0, z, M, mul(c, 1.05), 0, 0, { ao: 0 }); if (half) continue; const u0 = w[0] + .2, u1 = w[1] - .2; poly([[u0, a, z + .01], [u1, a, z + .01], [u1, b, z + .01], [u0, b, z + .01]], WATER, 0); poly([[u0, b, z + .01], [u1, b, z + .01], [u1, b, Math.max(.1, z1) + .01], [u0, b, Math.max(.1, z1) + .01]], 'rgba(238,250,255,.92)', 0); for (let k = 0; k < 7; k++) { const x = rr(u0, u1); line([[x, b, z], [x, b, Math.max(.1, z1)]], 'rgba(90,160,190,.6)', .8); } } if (half) scaffold(w[0], y0, w[1], y1, .7);
    });
    if (n >= 4) { for (const [x, y] of [[2.22, 1.7], [3.78, 1.7]]) later(L, x + .3, y + .5, () => figure(x, y)); for (const [x, y] of [[1.5, 5.62], [4.6, 5.62], [5.3, 1.72], [.62, 1.72]]) later(L, x, y, () => topiary(x, y, 1.1)); for (const [x, y] of [[2.0, 3.7], [4.0, 3.7]]) later(L, x, y, () => figure(x, y)); }
    later(L, 9, 1, () => hedge(5.78, .24, 5.9, 1.45, .3)); later(L, 9, 2, () => hedge(5.78, 2.0, 5.9, 5.78, .3)); later(L, 9, 3, () => { hedge(.24, 5.78, 2.05, 5.9, .3); hedge(3.95, 5.78, 5.9, 5.9, .3); }); if (n >= 2) for (const x of [2.1, 3.9]) later(L, 10, x, () => { box(x - .1, 5.72, x + .1, 5.92, 0, .55, M, mul(c, 1.05), 0, 0, { ao: 0 }); at(x, 5.82, .55, () => { disc(0, -3, 3.4, 3.4, GOLD, 1); disc(-1, -4, 1.1, 1.1, 'rgba(255,255,230,.8)'); }); });
    paintAll(L);
  }
  const tub = (x, y, z, f) => at(x, y, z, () => { shape([[-4, -5], [4, -5], [2.6, 0], [-2.6, 0]], [206, 124, 78]); for (let i = 0; i < 7; i++) disc(rr(-4, 4), -6 - rnd() * 4, 2.2, 1.9, jit([92, 136, 62], .15)); for (let i = 0; i < 5; i++) disc(rr(-3.6, 3.6), -6.4 - rnd() * 4, 1.3, 1.2, f); });
  function figure(x, y) { const c = [236, 230, 216]; contact(x, y, 10); box(x - .11, y - .11, x + .11, y + .11, 0, .34, stone(c, 5, 9, .04), mul(c, 1.05), 0, 0, { ao: 0 }); at(x, y, .34, () => { const q = g.createLinearGradient(-5, 0, 5, 0); q.addColorStop(0, '#fffaf0'); q.addColorStop(1, '#a89c8c'); shape([[-4, 0], [-3, -10], [-2.6, -15], [2.6, -15], [3.2, -9], [4, 0]], q); shape([[2.2, -15], [6.4, -21], [7.4, -20], [3.2, -12]], q); disc(0, -17.6, 2.3, 2.6, q, 1); disc(7.4, -22, 1.8, 1.8, GOLD, 1); }); }
  /* ----- fine places: what a rich town buys with its gold ----- */
  const gilt = (pts, w) => { line(pts, INK, w + 1.2); line(pts, GOLD, w); g.save(); g.translate(0, -w * .3); line(pts, 'rgba(255,244,190,.8)', w * .3); g.restore(); };
  const glowAt = r => { if (DARK) return; const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, 'rgba(255,224,140,.8)'); q.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); };
  const MARBLE = [240, 232, 214], FLOW = [[236, 104, 116], [246, 214, 110], [246, 240, 228], [170, 128, 212], [240, 150, 80]];
  Object.assign(B, {
    lantern() {
      const M = stone(MARBLE, 4, 9, .05); poly([[.08, .08], [.92, .08], [.92, .92], [.08, .92]], [196, 184, 160], 'rgba(90,70,50,.4)'); bed(.14, .14, .86, .86, [FLOW[0], FLOW[2], T]); contact(.5, .52, 12, 6);
      box(.36, .36, .64, .64, 0, .34, M, mul(MARBLE, 1.04), 0, 0, { ao: 0 }); at(.5, .5, .34, () => {
        const I = [58, 62, 84], head = (x, y, k) => { g.save(); g.translate(x, y); g.scale(k, k); glowAt(13); shape([[-3, 0], [3, 0], [4.4, -8], [-4.4, -8]], DARK ? NOLIGHT : [255, 232, 158], 1); seg(0, 0, 0, -8, INK, .6); shape([[-5.4, -8], [5.4, -8], [0, -13]], GOLD, 1); disc(0, -13.6, 1.3, 1.5, GOLD, 1); g.restore(); };
        seg(0, 0, 0, -34, INK, 4.2); seg(0, 0, 0, -34, I, 2.8); for (const y of [-3, -14, -25]) { disc(0, y, 3, 1.7, GOLD, 1); }
        for (const d of [-1, 1]) { g.beginPath(); g.moveTo(0, -20); g.bezierCurveTo(d * 5, -17, d * 12, -20, d * 11, -27); g.strokeStyle = INK; g.lineWidth = 2.8; g.stroke(); g.strokeStyle = css(GOLD); g.lineWidth = 1.5; g.stroke(); head(d * 11, -27, .72); } head(0, -34, 1);
      });
    },
    square() { // low all over, because people walk on it
      const c = [214, 200, 172], c2 = [178, 128, 98], n = 9, s = 2.8 / n; poly([[.02, .02], [2.98, .02], [2.98, 2.98], [.02, 2.98]], [150, 134, 108], 0); poly([[.06, .06], [2.94, .06], [2.94, 2.94], [.06, 2.94]], mul(c, .9), 0);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = .1 + i * s, y = .1 + j * s, e = i === 0 || j === 0 || i === n - 1 || j === n - 1; poly([[x + .012, y + .012], [x + s - .012, y + .012], [x + s - .012, y + s - .012], [x + .012, y + s - .012]], jit(e ? c2 : (i + j) % 2 ? c : mul(c, .93), .05), 0); }
      const o = P(1.5, 1.5), f = 32 * R2, star = (r, k, a0, col, q) => { for (let i = 0; i < k * 2; i++) { const a = a0 + i * Math.PI / k, b = a + Math.PI / k, R = i % 2 ? r * .42 : r, S2 = i % 2 ? r : r * .42; shape([[o[0], o[1]], [o[0] + Math.cos(a) * R * f, o[1] + Math.sin(a) * R * f / 2], [o[0] + Math.cos(b) * S2 * f, o[1] + Math.sin(b) * S2 * f / 2]], i % 2 ? col : q); } };
      disc(o[0], o[1], 1.02 * f, .51 * f, c2, 1); disc(o[0], o[1], .96 * f, .48 * f, mul(MARBLE, .98)); star(.92, 8, .2, [196, 176, 140], [226, 210, 178]); star(.8, 4, 0, mul(T, .8), mix(T, [255, 255, 255], .18)); disc(o[0], o[1], .2 * f, .1 * f, GOLD, 1); disc(o[0], o[1], .12 * f, .06 * f, mul(GOLD, 1.2));
      for (const [x, y] of [[.16, .16], [2.28, .16], [.16, 2.28], [2.28, 2.28]]) bed(x, y, x + .56, y + .56, FLOW);
    },
    bandstand() {
      const c = MARBLE, X = 1, Y = 1, r = .66, H = 1.72, cu = [92, 160, 142], ps = []; yard(.12, .12, 1.88, 1.88, [204, 188, 158]); for (const [x, y] of [[.26, .26], [1.74, .26], [.26, 1.74]]) bush(x, y, 5.5, FLOW[0]);
      contact(X, Y + .04, 42, 21); cyl(X, Y, .8, 0, .26, { c, h: 6, w: 9 }); ring(X, Y, .8, .26, mul(LWOOD, 1.12)); band(X, Y, .8, .26, GOLD, 1.4); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .39; ps.push([X + Math.cos(a) * r, Y + Math.sin(a) * r]); } ps.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
      const post = p => { cyl(p[0], p[1], .045, .26, H, { c: [250, 246, 234], h: 60, w: 3, brick: 0 }); }, rail = k => { const p = P(X, Y, .5), f = 32 * R2 * r; g.strokeStyle = css(GOLD); g.lineWidth = 1.2; g.beginPath(); if (k) { g.ellipse(p[0], p[1], f, f / 2, 0, .15, 1.15); g.moveTo(p[0] + Math.cos(2) * f, p[1] + Math.sin(2) * f / 2); g.ellipse(p[0], p[1], f, f / 2, 0, 2, 3); } else g.ellipse(p[0], p[1], f, f / 2, 0, Math.PI, 2 * Math.PI); g.stroke(); };
      rail(0); ps.slice(0, 4).forEach(post);
      if (!bare) [[.78, .86, [196, 74, 66]], [1.1, .74, [70, 104, 160]], [1.2, 1.04, [92, 132, 84]], [.86, 1.18, T]].forEach(([x, y, col], i) => at(x, y, .26, () => { shape([[-3, 0], [-2.6, -8], [2.6, -8], [3, 0]], col, 1); disc(0, -10.4, 2.2, 2.4, [232, 190, 150], 1); rect(-2.4, -13, 4.8, 1.6, [48, 40, 52]); if (i % 2) { disc(2.8, -5, 2.6, 3.4, [184, 112, 52], 1); seg(2.8, -7, 4.6, -13, DWOOD, 1.1); } else { seg(1, -8.6, 7, -7.4, GOLD, 1.6); disc(7.4, -7.2, 1.7, 2.1, GOLD, 1); } }));
      ps.slice(4).forEach(post); rail(1); if (!DARK) at(X, Y, H - .16, () => glowAt(24));
      cyl(X, Y, .76, H, H + .1, { c: [250, 246, 234], h: 6, w: 6, brick: 0 }); band(X, Y, .78, H + .02, GOLD, 1.6); ring(X, Y, .8, H + .1, snowed(mul(cu, .8), .5)); dome(X, Y, .8, H + .1, .5, cu, 9); band(X, Y, .8, H + .1, T, 1.8); cyl(X, Y, .13, H + .57, H + .74, { c: [250, 246, 234], w: 4, h: 6, brick: 0 }); dome(X, Y, .16, H + .74, .2, GOLD, 3); finial(X, Y, H + .92, 1.1); bush(1.74, 1.74, 5.5, FLOW[1]);
    },
    pond() {
      const f = 32 * R2, o = P(2.05, 2.05), blob = (k, dy) => { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = (1.44 + .13 * Math.sin(a * 3 + .6) + .09 * Math.sin(a * 5 + 2)) * k; const x = o[0] + Math.cos(a) * r * f, y = o[1] + Math.sin(a) * r * f / 2 + (dy || 0); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
      poly([[.06, .06], [3.94, .06], [3.94, 3.94], [.06, 3.94]], [118, 150, 74], 'rgba(60,70,36,.45)'); for (let i = 0; i < 90; i++) { const p = P(rr(.15, 3.85), rr(.15, 3.85)); disc(p[0], p[1], rr(2, 5), rr(1, 2.2), css(jit([146, 172, 88], .2), .35)); }
      blob(1.2); g.fillStyle = css([214, 196, 154]); g.fill(); g.strokeStyle = 'rgba(100,80,50,.45)'; g.lineWidth = .8; g.stroke(); blob(1.06); g.fillStyle = css([150, 134, 104]); g.fill();
      if (bare) { blob(1, 3); g.fillStyle = css([128, 100, 72]); g.fill(); rocks(2.1, 2.2, 9, .5, stoneCol(), 4); return; }
      blob(1, 2); const q = g.createLinearGradient(o[0] - 60, o[1] - 34, o[0] + 60, o[1] + 34); q.addColorStop(0, '#9fdae0'); q.addColorStop(.45, '#62b2c8'); q.addColorStop(1, '#2f7898'); g.fillStyle = q; g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke();
      g.save(); blob(.98, 2); g.clip(); for (let i = 0; i < 46; i++) { const a = rnd() * 7, d = Math.sqrt(rnd()) * 1.4 * f, x = o[0] + Math.cos(a) * d, y = o[1] + Math.sin(a) * d / 2; seg(x, y, x + rr(5, 13), y, 'rgba(240,252,255,.45)', .8); } g.restore();
      for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + rr(-.08, .08), r = (1.44 + .13 * Math.sin(a * 3 + .6) + .09 * Math.sin(a * 5 + 2)) * 1.04 * f; const x = o[0] + Math.cos(a) * r, y = o[1] + Math.sin(a) * r / 2; disc(x, y, rr(2.4, 4.4), rr(1.6, 2.6), jit([190, 180, 160], .1), 1); }
      const lily = (x, y) => { const p = P(x, y); for (let i = 0; i < 5; i++) { const a = p[0] + rr(-9, 9), b = p[1] + 2 + rr(-4, 4); disc(a, b, 3.4, 1.7, jit([92, 148, 74], .1), 1); if (i % 2) disc(a, b - 1.6, 1.7, 1.4, [250, 196, 214]); } }; lily(1.2, 2.3); lily(2.7, 1.5); lily(2.5, 3.0);
      const swan = (x, y, d, k) => at(x, y, 0, () => { g.translate(0, 2); g.scale(d * k, k); disc(0, 1.4, 9, 2.6, 'rgba(24,70,96,.35)'); const w = [252, 250, 244]; g.beginPath(); g.moveTo(-9.5, -5.5); g.bezierCurveTo(-7, -2, -8, 1.6, 0, 1.8); g.bezierCurveTo(7, 1.8, 8, -3, 5, -4.4); g.bezierCurveTo(1, -7.4, -5, -6.6, -9.5, -5.5); g.fillStyle = css(w); g.fill(); g.strokeStyle = 'rgba(70,60,80,.8)'; g.lineWidth = .7; g.stroke(); for (const [c, lw] of [['rgba(70,60,80,.8)', 3.6], [css(w), 2.4]]) { g.beginPath(); g.moveTo(5.4, -2.4); g.bezierCurveTo(11, -5, 4.4, -10, 7.4, -14); g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); } disc(8, -14.2, 2, 1.7, w); shape([[9.4, -14.8], [13, -13.2], [9.6, -13]], [240, 130, 40]); seg(-6, -3.6, 1, -2.4, 'rgba(120,120,150,.55)', .8); });
      tree(.45, 1.1, 0, 17); tree(1.15, .42, 0, 16); tree(.42, .42, 0, 19); tree(3.4, .45, 0, 15, FLOW[0]);
      swan(1.55, 1.5, -1, .95); swan(2.05, 1.42, 1, .8); swan(2.0, 2.75, 1, 1.05);
      boat(2.75, 2.3, .02, 1, .95, .4, .16, [188, 92, 62], [250, 240, 214]); at(2.75, 2.3, .16, () => { for (const [x, c] of [[-6, [70, 104, 160]], [5, [214, 96, 116]]]) { shape([[x - 3, 0], [x - 2.4, -8], [x + 2.4, -8], [x + 3, 0]], c, 1); disc(x, -10.4, 2.2, 2.4, [232, 190, 150], 1); disc(x, -12.2, 3.2, 1.2, [250, 230, 160], 1); } });
      for (const [x, y] of [[3.62, 1.6], [1.5, 3.62], [.5, 2.3]]) at(x, y, 0, () => { for (let i = 0; i < 9; i++) { const d = rr(-7, 7), h = rr(9, 17); seg(d, 1, d * 1.35, -h, jit([98, 134, 62], .12), 1.2); if (i % 2) seg(d * 1.3, -h + 1, d * 1.36, -h - 3.6, [122, 78, 46], 2.2); } });
      seat(3.3, 2.9, 'y'); seat(2.7, 3.62, 'x'); lamp(3.6, 3.4); bush(.4, 3.5, 7, FLOW[3]); bush(3.62, .95, 6, FLOW[1]); bush(3.5, 3.72, 5.5, FLOW[0]);
    },
    monument() {
      const c = MARBLE, M = stone(c, 6, 12, .045), X = 1, Y = 1; poly([[.06, .06], [1.94, .06], [1.94, 1.94], [.06, 1.94]], [122, 150, 76], 'rgba(60,70,36,.45)'); yard(.2, .2, 1.8, 1.8, [214, 200, 172]);
      for (const [x, y] of [[.22, .22], [1.78, .22], [.22, 1.78]]) topiary(x, y, .72); steps(.38, .38, 1.62, 1.62, 3, .1, c); const pan = (W, H) => { rect(3, 4, W - 6, H - 8, INK); rect(3.6, 4.6, W - 7.2, H - 9.2, GOLD); for (let i = 0; i < 3; i++) seg(6, 7.4 + i * 2.6, W - 6, 7.4 + i * 2.6, 'rgba(80,44,20,.7)', .7); };
      box(.73, .73, 1.27, 1.27, .3, .94, M, 0, pan, pan); box(.68, .68, 1.32, 1.32, .94, 1.02, plain(TRIM), mul(c, 1.05), 0, 0, { ao: 0 }); for (const [x, y] of [[.72, 1.28], [1.28, 1.28], [1.28, .72]]) at(x, y, 1.02, () => { disc(0, -3, 2.6, 3, GOLD, 1); disc(-.8, -4, .8, 1, 'rgba(255,255,230,.8)'); });
      cyl(X, Y, .24, 1.02, 1.14, { c: mul(c, 1.03), h: 4, brick: 0 }); cyl(X, Y, .18, 1.14, 2.94, { c, r1: .15, h: 11, w: 5, brick: 0 }); for (const z of [1.55, 2.05, 2.55]) band(X, Y, .175, z, GOLD, 2); band(X, Y, .185, 1.8, T, 3); lathe(X, Y, [[.15, 2.94], [.18, 3], [.27, 3.12]], { c: GOLD, w: 5, joint: 1 }); ring(X, Y, .27, 3.12, mul(c, 1.06));
      if (!bare) at(X, Y, 3.12, () => { // the Captain, in gold: a banner in one hand, the other to the sky line
        const q = g.createLinearGradient(-9, 0, 9, 0); q.addColorStop(0, '#fff0a8'); q.addColorStop(.45, '#f0bc48'); q.addColorStop(1, '#a4661e'); const S = p => shape(p, q, 1);
        seg(9, 3, 7.6, -33, INK, 2.8); seg(9, 3, 7.6, -33, GOLD, 1.6); shape([[7.5, -33], [22, -30], [18, -26], [22.5, -21.4], [8, -23]], T, 1); seg(8.6, -30.4, 18, -28.4, 'rgba(255,255,255,.4)', 1);
        S([[-6.4, 1], [-7.6, -7], [-5.8, -17.4], [5, -17.4], [7.4, -6], [6, 1], [0, 2.4]]); S([[-4.6, 1.6], [-3.6, -9], [3.8, -9], [4.2, 1.6], [1.4, 1.8], [.2, -4], [-1, 1.8]]); S([[-4.6, -9], [-5.2, -18], [5, -18], [4.6, -9]]); seg(-4.6, -9.6, 4.6, -9.6, [140, 80, 26], 1.2); S([[-4.6, -18], [-13, -22], [-14, -19.6], [-5.4, -13.4]]); S([[4.4, -17.8], [9.6, -13.6], [8.4, -11], [3.6, -13.4]]); disc(0, -21.6, 3.2, 3.6, q, 1); shape([[-4, -22.4], [-3, -27], [3, -27], [4, -22.4]], q, 1); shape([[0, -27], [-6, -31.6], [-7, -27.6]], T, 1); disc(-1.6, -14.6, 1.6, 2, 'rgba(255,255,230,.65)'); });
      bed(.42, 1.66, 1.58, 1.84, FLOW); bed(1.66, .42, 1.84, 1.58, FLOW); topiary(1.78, 1.78, .72);
    },
    clock() {
      const c = A >= 5 ? BRICK : MARBLE, W0 = A >= 5 ? brickWall() : stone(MARBLE, 6, 12, .05), tr = TRIM; yard(.12, .12, 1.88, 1.88, [206, 190, 160]); floorShade(.5, .5, 1.5, 1.5); box(.4, .4, 1.6, 1.6, 0, .3, stone(MARBLE, 6, 12, .05), mul(MARBLE, 1.03));
      const low = (W, H) => { door(W / 2 - 5, 10, 18, H, { arch: 1, open: 1, glow: 'rgba(255,206,110,.95)' }); for (const y of [7, 24]) win(W / 2 - 2.8, y, 5.6, 12, { arch: 1, gilt: 1 }); }, side = (W, H) => { for (const y of [7, 24, 41]) win(W / 2 - 2.8, y, 5.6, 12, { arch: 1, gilt: 1 }); };
      box(.52, .52, 1.48, 1.48, .3, 2.36, W0, 0, low, side); for (const [x, y] of [[.52, 1.48], [1.48, 1.48], [1.48, .52]]) box(x - .07, y - .07, x + .07, y + .07, .3, 2.36, plain(tr), mul(tr, .95), 0, 0, { ao: 0 });
      box(.42, .42, 1.58, 1.58, 2.36, 2.48, plain(tr), mul(tr, .97), 0, 0, { ao: 0 }); gilt([[.42, 1.58, 2.48], [1.58, 1.58, 2.48], [1.58, .42, 2.48]], 1.5);
      const face = (W, H) => { const x = W / 2, y = H / 2, r = 11.4; disc(x, y, r + 2, r + 2, GOLD, 1); disc(x, y, r, r, DARK ? NOLIGHT : [255, 246, 214], 1); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; seg(x + Math.cos(a) * r * .74, y + Math.sin(a) * r * .74, x + Math.cos(a) * r * .9, y + Math.sin(a) * r * .9, INK, i % 3 ? .8 : 1.6); } seg(x, y, x + 1.2, y - 8.4, INK, 1.4); seg(x, y, x + 5.4, y + 2.4, INK, 1.9); disc(x, y, 1.5, 1.5, T, 1); };
      box(.5, .5, 1.5, 1.5, 2.48, 3.62, W0, 0, face, face, { ao: 0 }); box(.42, .42, 1.58, 1.58, 3.62, 3.72, plain(tr), mul(tr, .97), 0, 0, { ao: 0 }); gilt([[.42, 1.58, 3.72], [1.58, 1.58, 3.72], [1.58, .42, 3.72]], 1.5);
      if (bare) return; for (const [x, y] of [[.5, .5], [1.5, .5], [.5, 1.5]]) finial(x, y, 3.72, .9); // an open belfry under a green spire
      box(.72, .72, 1.28, 1.28, 3.72, 4.2, plain(tr), 0, (W, H) => { archPath(W / 2 - 5, 2, 10, H); g.fillStyle = '#3a2830'; g.fill(); disc(W / 2, H - 3.4, 3, 3.4, GOLD, 1); }, (W, H) => { archPath(W / 2 - 5, 2, 10, H); g.fillStyle = '#2c1e28'; g.fill(); disc(W / 2, H - 3.4, 3, 3.4, mul(GOLD, .8), 1); }, { ao: 0 }); hip(.72, .72, 1.28, 1.28, 4.2, 1.1, .08); finial(1, 1, 5.24, 1.3); finial(1.5, 1.5, 3.72, .9);
      for (const [x, y] of [[.28, 1.72], [1.72, .28]]) tub(x, y, .02, FLOW[0]); tub(1.72, 1.72, .02, FLOW[1]);
    },
    arch() {
      const c = MARBLE, M = stone(c, 6.4, 13, .04), x0 = .28, x1 = 2.72, y0 = 1.0, y1 = 1.9, H = 2.25; yard(.06, .06, 2.94, 2.94, [212, 196, 166]); poly([[1.12, .06, .01], [1.88, .06, .01], [1.88, 2.94, .01], [1.12, 2.94, .01]], mul(T, .78), 0); for (const x of [1.12, 1.88]) line([[x, .06, .01], [x, 2.94, .01]], GOLD, 1.4); floorShade(x0, y0, x1, y1);
      for (const [x, y] of [[.3, .4], [2.7, .4]]) topiary(x, y, .8);
      const front = (W, h) => { const op = (x, w, hh) => { archPath(x - 2, h - hh - 2, w + 4, hh + 3); g.fillStyle = css(mul(c, 1.07)); g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); archPath(x, h - hh, w, hh + 1); const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, css(mul(c, .5))); q.addColorStop(.4, css(mul(c, .72))); q.addColorStop(.41, '#cbbb98'); q.addColorStop(1, '#eadfc0'); g.fillStyle = q; g.fill(); g.strokeStyle = INK; g.stroke(); };
        op(W / 2 - 12, 24, 43); op(W * .145 - 6, 12, 25); op(W * .855 - 6, 12, 25); rect(W / 2 - 12, h - 2.6, 24, 3, mul(T, .7)); for (const u of [.145, .855]) { disc(W * u, h - 35, 4.6, 4.6, GOLD, 1); disc(W * u, h - 35, 3, 3, T, 1); } shape([[W / 2 - 3, h - 46], [W / 2 + 3, h - 46], [W / 2 + 2, h - 39], [W / 2 - 2, h - 39]], GOLD, 1); rect(0, 5, W, 1.6, GOLD); };
      box(x0, y0, x1, y1, 0, H, M, 0, front, (W, h) => { archPath(W / 2 - 5, h - 26, 10, 18); g.fillStyle = css(mul(c, .6)); g.fill(); g.strokeStyle = INK; g.stroke(); rect(0, 5, W, 1.6, GOLD); disc(W / 2, 15, 3.6, 3.6, GOLD, 1); });
      for (const x of [.4, 1.02, 1.98, 2.6]) { box(x - .1, y1, x + .1, y1 + .2, 0, .22, plain(mul(c, .97)), mul(c, 1.04), 0, 0, { ao: 0 }); column(x, y1 + .1, .22, H - .3, TRIM, .06); box(x - .1, y1, x + .1, y1 + .2, H - .3, H - .12, plain(TRIM), mul(c, 1.03), 0, 0, { ao: 0 }); }
      box(x0 - .1, y0 - .1, x1 + .1, y1 + .16, H, H + .14, plain(TRIM), mul(c, 1.03), 0, 0, { ao: 0 }); gilt([[x0 - .1, y1 + .16, H + .14], [x1 + .1, y1 + .16, H + .14], [x1 + .1, y0 - .1, H + .14]], 1.7);
      if (bare) return; box(.62, 1.06, 2.38, 1.84, H + .14, H + .66, M, mul(c, 1.03), (W, h) => { rect(4, 3, W - 8, h - 6, INK); rect(4.7, 3.7, W - 9.4, h - 7.4, mul(T, .86)); for (let i = 0; i < 9; i++) rect(9 + i * 4.6, h / 2 - 2, 2.8, 4, GOLD); }, 0, { ao: 0 }); gilt([[.62, 1.84, H + .66], [2.38, 1.84, H + .66], [2.38, 1.06, H + .66]], 1.6);
      at(1.5, 1.45, H + .66, () => { // two golden people shaking hands under a laurel
        for (const d of [-1, 1]) { const q = g.createLinearGradient(-9, 0, 9, 0); q.addColorStop(0, '#fff0a8'); q.addColorStop(.5, '#f0bc48'); q.addColorStop(1, '#a4661e'); shape([[d * 11, 1], [d * 9.6, -9], [d * 8.6, -15], [d * 4.6, -15], [d * 4.6, -8], [d * 5, 1]], q, 1); disc(d * 6.4, -18, 2.8, 3.2, q, 1); seg(d * 6, -12.6, 0, -9.6, INK, 3.2); seg(d * 6, -12.6, 0, -9.6, GOLD, 2); seg(d * 8, -13, d * 13, -22, INK, 3); seg(d * 8, -13, d * 13, -22, GOLD, 1.8); } g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.arc(0, -26, 7, 0, 7); g.stroke(); g.strokeStyle = '#7fa04c'; g.lineWidth = 2.6; g.stroke(); disc(0, -33, 1.6, 1.6, GOLD, 1); });
      for (const x of [.4, 2.6]) { pole(x, 1.5, H + .14, H + 1); const p = P(x, 1.5, H + .96); shape([[p[0], p[1]], [p[0] + 13, p[1] + 2.6], [p[0] + 9, p[1] + 5], [p[0] + 13, p[1] + 8.6], [p[0], p[1] + 7.4]], T, 1); }
      for (const [x, y] of [[.3, 2.6], [2.7, 2.6]]) topiary(x, y, .8); lamp(.92, 2.72); lamp(2.08, 2.72);
    },
    palace() {
      const c = [244, 230, 198], M = stone(c, 7, 15, .03), tr = TRIM, z0 = .26, H = 1.55; poly([[.06, .06], [4.94, .06], [4.94, 4.94], [.06, 4.94]], [120, 152, 76], 'rgba(60,70,36,.45)');
      yard(.3, 2.5, 4.8, 4.75, [222, 206, 172]); hedge(.12, .12, 4.88, .24, .3); hedge(.12, .24, .24, 4.88, .3); for (const x of [.6, 4.6]) tree(x, .42, 0, 13);
      const wins = n => (W, h) => { rect(0, h * .5, W, 1.6, GOLD); rect(0, 0, W, 1.4, GOLD); for (let i = 0; i < n; i++) { const x = W * (i + .5) / n; win(x - 2.8, 6, 5.6, 11, { arch: 1, gilt: 1 }); win(x - 3, h - 18, 6, 14, { arch: 1, gilt: 1 }); } for (let i = 0; i <= n; i++) rect(W * i / n - .8, 1, 1.6, h, mul(tr, .97)); };
      const roof = (a, b, d, e, z, h) => { if (bare) return; hip(a, b, d, e, z, h, .08); }, body = (a, b, d, e, z1, nl, nr) => { floorShade(a, b, d, e); box(a, b, d, e, 0, z1, M, mul(c, .9), wins(nl), wins(nr)); box(a - .05, b - .05, d + .05, e + .05, z1, z1 + .1, plain(tr), mul(tr, .97), 0, 0, { ao: 0 }); gilt([[a - .05, e + .05, z1 + .1], [d + .05, e + .05, z1 + .1], [d + .05, b - .05, z1 + .1]], 1.5); };
      body(.5, .6, 4.5, 1.9, H, 10, 3); roof(.5, .6, 4.5, 1.9, H + .1, .62); // the long house, then two wings that reach forward
      body(.5, 1.9, 1.35, 2.95, H - .1, 2, 3); roof(.5, 1.9, 1.35, 2.95, H, .5); body(3.65, 1.9, 4.5, 2.95, H - .1, 2, 3); roof(3.65, 1.9, 4.5, 2.95, H, .5);
      // the middle: taller, with columns, a pediment and a golden dome
      box(1.8, .75, 3.2, 2.2, 0, 2.15, M, mul(c, .9), (W, h) => { for (let i = 0; i < 3; i++) win(W * (i + .5) / 3 - 3.2, 6, 6.4, 13, { arch: 1, gilt: 1 }); door(W / 2 - 6.5, 13, 22, h, { arch: 1, open: 1, glow: 'rgba(255,206,110,.95)' }); for (const u of [.16, .84]) win(W * u - 3, h - 24, 6, 16, { arch: 1, gilt: 1 }); }, wins(3)); box(1.74, .69, 3.26, 2.26, 2.15, 2.27, plain(tr), mul(tr, .95), 0, 0, { ao: 0 }); gilt([[1.74, 2.26, 2.27], [3.26, 2.26, 2.27], [3.26, .69, 2.27]], 1.7);
      box(1.72, 2.2, 3.28, 2.62, 0, z0, plain(c), mul(c, 1.02), 0, 0, { ao: 0 }); for (const x of [1.82, 2.16, 2.84, 3.18]) column(x, 2.48, z0, 1.5, tr, .055); box(1.72, 2.2, 3.28, 2.6, 1.5, 1.66, plain(tr), mul(c, 1.02), (W, h) => { rect(0, 0, W, 1.2, GOLD); }, 0, { ao: 0 });
      surf([[1.7, 2.61, 1.66], [3.3, 2.61, 1.66], [2.5, 2.61, 2.18]], [1.7, 2.61, 2.18], [1 / 32, 0, 0], [0, 0, -1 / ZH], 51.2, 13.5, (W, h) => { plain(mul(c, .92))(W, h); disc(W / 2, h * .62, 4, 4, GOLD, 1); disc(W / 2, h * .62, 2.6, 2.6, T, 1); for (const d of [-1, 1]) for (let i = 0; i < 3; i++) disc(W / 2 + d * (7 + i * 4), h * .82, 1.6, 1.5, GOLD); }, 0); gilt([[1.66, 2.62, 1.66], [2.5, 2.62, 2.2], [3.34, 2.62, 1.66]], 1.7);
      if (!bare) { cyl(2.5, 1.46, .6, 2.27, 2.66, { c, w: 8, h: 11, brick: 0 }); for (let i = 0; i < 7; i++) { const a = Math.PI * (i + .5) / 7, p = P(2.5, 1.46, 2.34), f = 32 * R2 * .6, w = 5.6 * Math.max(.35, Math.sin(a)); g.save(); g.translate(p[0] + Math.cos(a) * f, p[1] + Math.sin(a) * f / 2); win(-w / 2, -8, w, 8, { arch: 1 }); g.restore(); } band(2.5, 1.46, .62, 2.67, GOLD, 2.2); dome(2.5, 1.46, .62, 2.68, .78, [236, 186, 78], 9); cyl(2.5, 1.46, .13, 3.42, 3.66, { c, w: 4, h: 7, brick: 0 }); dome(2.5, 1.46, .16, 3.66, .22, GOLD, 3); }
      for (const [x, y] of [[1.8, 2.24], [3.24, 2.24], [3.24, .72]]) at(x, y, 2.27, () => { shape([[-2.4, 0], [-1.8, -8], [1.8, -8], [2.4, 0]], GOLD, 1); disc(0, -10, 1.8, 2, GOLD, 1); seg(1.4, -7, 4.4, -12, GOLD, 1.4); });
      // steps and a carpet, a round pool, clipped trees, flower beds and lamps
      for (let i = 0; i < 3; i++) box(2.05, 2.62 + i * .1, 2.95, 2.72 + i * .1, 0, z0 - i * .085, plain(c), mul(c, 1.03), 0, 0, { ao: 0 }); poly([[2.36, 2.92, .02], [2.64, 2.92, .02], [2.64, 4.75, .02], [2.36, 4.75, .02]], mul(T, .84), 0);
      const bedAt = (a, b, d, e) => { hedge(a, b, d, b + .07, .12); hedge(a, b + .07, a + .07, e, .12); bed(a + .13, b + .13, d - .13, e - .13, FLOW); hedge(d - .07, b + .07, d, e, .12); hedge(a, e - .07, d - .07, e, .12); }; bedAt(.45, 3.25, 1.55, 3.75); bedAt(3.45, 3.25, 4.6, 3.75); bedAt(.45, 4.15, 1.55, 4.62); 
      for (const x of [1.8, 3.2]) topiary(x, 3.1, .85); cyl(2.5, 3.82, .52, 0, .17, { c, w: 9, h: 5 }); ring(2.5, 3.82, .52, .17, mul(c, 1.05)); pool(2.5, 3.82, .43, .16); if (!bare) jetUp(2.5, 3.82, .17, 30); bedAt(3.45, 4.15, 4.6, 4.62);
      for (const x of [1.8, 3.2]) topiary(x, 4.55, .85); for (const x of [2.15, 2.85]) lamp(x, 4.7); for (const x of [.5, 4.35]) onL(x + .02, 2.96, 1.3, () => banner(0, 0, 5, 16));
    },
    carousel() {
      const X = 1.5, Y = 1.5, f = 32 * R2, r = 1.12, H = 1.72, cr = [250, 242, 222]; yard(.1, .1, 2.9, 2.9, [212, 196, 166]); contact(X, Y + .05, 62, 31); cyl(X, Y, 1.24, 0, .16, { c: [176, 74, 66], h: 8, w: 12, brick: 0, cols: [T, cr] }); ring(X, Y, 1.24, .16, mul(LWOOD, 1.1)); band(X, Y, 1.24, .17, GOLD, 1.6);
      const L = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + .2; L.push([a, Math.sin(a), i]); } L.sort((a, b) => a[1] - b[1]); const coat = [[250, 246, 238], [178, 112, 62], [70, 60, 66], [226, 190, 130]];
      const drum = () => { cyl(X, Y, .36, .16, H, { c: cr, w: 7, h: 60, brick: 0, cols: [[190, 224, 230], cr, [246, 214, 130]] }); band(X, Y, .37, .3, GOLD, 1.6); band(X, Y, .37, H - .1, GOLD, 1.6); if (!DARK) at(X, Y, .9, () => glowAt(34)); }; let mid = false;
      for (const [a, s, i] of L) { if (!mid && s > 0) { mid = true; drum(); } const p = P(X, Y, .16), x = p[0] + Math.cos(a) * .92 * f, y = p[1] + s * .92 * f / 2, up = 4 + (i % 3) * 3.4, d = s > 0 ? 1 : -1, m = coat[i % 4], k = mul(m, .55);
        seg(x, y, x, y - (H - .16) * ZH, INK, 2.6); seg(x, y, x, y - (H - .16) * ZH, GOLD, 1.6); if (bare) continue; g.save(); g.translate(x, y - up); g.scale(d, 1); for (const q of [[-6, -4, -9.6, 1], [-4.6, -4, -4, 2], [5, -4, 9.6, -1], [4, -4, 5.6, 2]]) { seg(...q, INK, 2.6); seg(...q, m, 1.6); } seg(-7.6, -8, -11, -3, INK, 2.8); seg(-7.6, -8, -11, -3, k, 1.8); disc(0, -7, 8, 4, m, 1); shape([[4, -9], [8.4, -17], [11.6, -17], [14, -13], [12.6, -12], [10, -13], [8, -5]], m, 1); seg(5, -9.6, 8.6, -17, k, 2); shape([[-3.4, -11], [3.4, -11], [4, -6], [-4, -6]], i % 2 ? T : [206, 70, 84], 1); seg(-3.8, -6.2, 3.8, -6.2, GOLD, 1); g.restore();
        if (i % 3 !== 1) { const c0 = [[214, 96, 116], [70, 104, 160], [246, 206, 96]][i % 3]; shape([[x - 2.6, y - up - 9], [x - 2, y - up - 16], [x + 2, y - up - 16], [x + 2.6, y - up - 9]], c0, 1); disc(x, y - up - 18, 2, 2.2, [232, 190, 150], 1); disc(x, y - up - 19.4, 2, 1.3, [120, 72, 44]); } }
      // a striped roof with a painted rim, bulbs all round and pennants
      cyl(X, Y, 1.26, H, H + .24, { c: cr, w: 13, h: 20, brick: 0, cols: [T, cr] }); band(X, Y, 1.27, H + .02, GOLD, 1.8); band(X, Y, 1.27, H + .24, GOLD, 1.8); { const p = P(X, Y, H + .24), top = P(X, Y, H + 1.2), n = 14, R = 1.27, pt = a => [p[0] + Math.cos(a) * R * f, p[1] + Math.sin(a) * R * f / 2]; for (let i = 0; i < n; i++) { const a = Math.PI * (1 + i / n), b = Math.PI * (1 + (i + 1) / n); shape([top, pt(a), pt(b)], snowed(mul(i % 2 ? cr : T, .8), .5)); }
        for (let i = 0; i < n; i++) { const a = -.35 + (Math.PI + .7) * i / n, b = -.35 + (Math.PI + .7) * (i + 1) / n, q = 1.06 - .32 * (1 - i / n); g.beginPath(); g.moveTo(top[0], top[1]); g.lineTo(...pt(a)); g.lineTo(...pt(b)); g.closePath(); g.fillStyle = css(snowed(mul(i % 2 ? cr : T, q), .5)); g.fill(); g.strokeStyle = 'rgba(60,30,30,.5)'; g.lineWidth = .7; g.stroke(); }
        for (let i = 0; i < 15; i++) { const a = Math.PI * i / 14, q = P(X, Y, H + .13); disc(q[0] + Math.cos(a) * 1.27 * f, q[1] + Math.sin(a) * 1.27 * f / 2, 1.9, 1.9, DARK ? NOLIGHT : [255, 240, 170], 1); } }
      cyl(X, Y, .13, H + 1.1, H + 1.32, { c: cr, w: 4, h: 7, brick: 0, cols: [T, cr] }); dome(X, Y, .17, H + 1.32, .24, GOLD, 3); pole(X, Y, H + 1.5, H + 2.05); { const p = P(X, Y, H + 2.02); shape([[p[0], p[1]], [p[0] + 14, p[1] + 3], [p[0], p[1] + 7]], T, 1); }
      for (const [x, y] of [[.3, 2.7], [2.7, 2.7], [2.7, .3]]) bush(x, y, 5.5, FLOW[(x * 3 + y | 0) % 5]);
    },
  });
  for (let n = 1; n < 5; n++) { B['cathedral' + n] = () => cathedral(n); B['harbour' + n] = () => harbour(n); B['watergarden' + n] = () => watergarden(n); }
  // The realm's own emblem: a hearth flame inside a rayed sun.
  function sun(x, y, r, c) { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .39; seg(x + Math.cos(a) * r * .7, y + Math.sin(a) * r * .7, x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25, INK, r * .42); } for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .39; seg(x + Math.cos(a) * r * .7, y + Math.sin(a) * r * .7, x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, c, r * .24); } disc(x, y, r * .72, r * .72, c, 1); g.beginPath(); g.moveTo(x, y - r * .55); g.quadraticCurveTo(x + r * .55, y + r * .1, x, y + r * .48); g.quadraticCurveTo(x - r * .55, y + r * .1, x, y - r * .55); g.fillStyle = '#c8431f'; g.fill(); }
  function bellArch(W, H) { const w = 6.4, x = W / 2 - w / 2; opening(x, 1.6, w, H, 1); g.fillStyle = '#2c1a1c'; g.fill(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke(); shape([[W / 2 - 2.6, H - 1.6], [W / 2 - 1, H - 6.6], [W / 2 + 1, H - 6.6], [W / 2 + 2.6, H - 1.6]], [236, 184, 80]); }
  const contact2 = (x, y, z) => { const p = P(x, y, z); disc(p[0] + 3, p[1] + 1, 18, 9, 'rgba(44,26,20,.28)'); };
  const gl2 = (x, y, r, z, w) => band(x, y, r, z, GOLD, w);
  function banner2(x, y, z) { onR(x, y, z - .06, () => banner(1, 0, 7, 15)); }
  function forgeMouth(W, H) { const w = 17, x = W / 2 - w / 2, y = H - 21; archPath(x - 2.4, y - 2.4, w + 4.8, 24); g.fillStyle = css([112, 92, 84]); g.fill(); g.strokeStyle = INK; g.stroke(); archPath(x, y, w, 17); const q = g.createRadialGradient(W / 2, y + 14, 1, W / 2, y + 12, 15); q.addColorStop(0, '#fff2ac'); q.addColorStop(.35, '#ffb03c'); q.addColorStop(.7, '#e2561c'); q.addColorStop(1, '#5a1a10'); g.fillStyle = DARK ? NOLIGHT : q; g.fill(); for (let i = 0; i < 9; i++) disc(x + 2 + i * 1.65, y + 15.5 - rnd() * 1.5, 1.7, 1.4, rnd() < .5 ? '#4a1c14' : '#ff7a24'); }
  function shieldStand(x, y) { at(x, y, .3, () => { seg(0, 8, 0, -4, DWOOD, 1.8); shape([[-6, -7], [0, -9], [6, -7], [5, 1], [0, 6], [-5, 1]], T); shape([[0, -9], [6, -7], [5, 1], [0, 6]], mul(T, .75), 0); seg(0, -7, 0, 4, GOLD, 1.2); seg(-4.6, -3, 4.6, -3, GOLD, 1.2); }); }
  function paddockHorse(x, y) { at(x, y, 0, () => { const c = [178, 112, 62], d = mul(c, .62); for (const [a, b, k] of [[-8, -1, .7], [7, 2, .7], [-5, 1, 1], [10, 4, 1]]) { seg(a, b - 12, a - .3, b, INK, 3.4); seg(a, b - 12, a - .3, b, mul(c, k), 2.3); seg(a - .3, b - 1, a - .3, b, '#2c1a14', 2.5); }
    g.beginPath(); g.moveTo(-9, -19); g.bezierCurveTo(-3, -17, 4, -20, 10, -16); g.bezierCurveTo(15, -12, 12, -6, 7, -7); g.bezierCurveTo(2, -5, -5, -6, -9, -9); g.bezierCurveTo(-12, -10, -14, -6, -16, -3); g.bezierCurveTo(-18, 0, -21, 0, -21, -2.4); g.bezierCurveTo(-19, -8, -17, -15, -9, -19); g.closePath(); const q = g.createLinearGradient(0, -20, 0, -5); q.addColorStop(0, css(mul(c, 1.2))); q.addColorStop(1, css(d)); g.fillStyle = q; g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.moveTo(-8, -20); g.bezierCurveTo(-14, -18, -17, -12, -17, -8); g.lineTo(-14.5, -9); g.bezierCurveTo(-13, -13, -10, -16, -7, -17.5); g.closePath(); g.fillStyle = '#3c2218'; g.fill(); g.beginPath(); g.moveTo(11, -16); g.bezierCurveTo(17, -14, 16, -6, 14.6, -2); g.bezierCurveTo(13, -6, 13, -10, 11, -13); g.closePath(); g.fill(); disc(-16.8, -6, .8, .8, '#1c100c'); shape([[-3, -18.4], [5, -18.6], [6, -11], [-2, -10]], T); }); }
  function catapult(x, y) { // half-built: frame, throwing arm, one side of wheels still missing
    contact(x, y, 34, 15); const z = .3, W = [176, 126, 76]; wheel(1, x - .42, y - .3, .24, 7); beam([x - .62, y - .26, z], [x + .66, y - .26, z], mul(W, .85), 4); beam([x - .5, y - .3, z], [x - .5, y + .3, z], W, 3.4); beam([x + .56, y - .3, z], [x + .56, y + .3, z], W, 3.4); beam([x + .1, y - .26, z], [x + .1, y - .26, .98], mul(W, .85), 3.4); beam([x - .4, y - .26, z], [x + .1, y - .26, .9], mul(W, .85), 2.2);
    beam([x + .05, y, z + .05], [x - .72, y, 1.12], [196, 146, 90], 3.6); at(x - .74, y, 1.14, () => { disc(0, 0, 6, 4.4, DWOOD, 1); disc(0, -1, 4.4, 3, [60, 38, 28]); disc(0, -3, 3.4, 3.2, [172, 166, 160], 1); });
    beam([x - .62, y + .26, z], [x + .66, y + .26, z], W, 4.4); beam([x + .1, y + .26, z], [x + .1, y + .26, .98], W, 3.6); beam([x + .1, y - .28, .96], [x + .1, y + .28, .96], DWOOD, 4); beam([x - .4, y + .26, z], [x + .1, y + .26, .9], W, 2.4); line([[x + .05, y - .1, z + .1], [x + .05, y + .2, z + .1]], [232, 214, 170], 5); wheel(1, x - .4, y + .36, .24, 8); beam([x + .42, y + .36, 0], [x + .42, y + .36, .24], DWOOD, 3); }

  /* ---------- walls: joined by neighbour mask 1=-x 2=+x 4=-y 8=+y ---------- */
  const mod = (a, n) => ((a % n) + n) % n;
  function wtex(phase) { return (W, H) => { const c = stoneCol(), h = 5.2, w = 32 / 3; rect(0, 0, W, H, mul(c, .62)); g.save(); g.translate(-phase, 0); const n = Math.ceil(H / h), i0 = Math.floor(phase / w) - 2, i1 = Math.ceil((phase + W) / w) + 1; for (let r = 0; r < n; r++) for (let i = i0; i <= i1; i++) { const x = i * w + (r % 2 ? w / 2 : 0), k = hash(r, mod(i, 3)); rect(x + .4, H - (r + 1) * h + .4, w - .5, h - .5, mul(c, .9 + k * .2)); rect(x + 1, H - (r + 1) * h + .6, w - 1.8, .8, 'rgba(255,246,220,.28)'); } g.restore(); }; }
  function wallRun(ax, a0, a1, H, mer) {
    const p = .29, q = .71, c = stoneCol(), o = { ink: 0, ao: .3 }, L = ax === 'x', pt = (a, b, z) => L ? [a, b, z] : [b, a, z];
    L ? wallL(a0, a1, q, 0, H, wtex(a0 * 32), 0, o) : wallR(a0, a1, q, 0, H, wtex(-a1 * 32), 0, o); poly([pt(a0, p, H), pt(a1, p, H), pt(a1, q, H), pt(a0, q, H)], mul(c, .86), 0);
    line([pt(a0, q, H), pt(a1, q, H)], INK, .9); line([pt(a0, p, H), pt(a1, p, H)], INK, .8); line([pt(a0, q, 0), pt(a1, q, 0)], INK, .9); if (!mer) return;
    if (a1 - a0 > .9) for (const e of [.25, .75]) line([pt(e, q - .1, H + .01), pt(e, p + .1, H + .01)], 'rgba(60,36,26,.25)', .7);
    for (const f of [p, q - .1]) for (const e of [.125, .375, .625, .875]) if (e - .075 >= a0 - .01 && e + .075 <= a1 + .01) { const b = L ? [e - .075, f, e + .075, f + .1] : [f, e - .075, f + .1, e + .075]; box(b[0], b[1], b[2], b[3], H, H + .2, plain(c), mul(c, 1.1), 0, 0, { ao: 0 }); }
  }
  function stoneWall(nb, k) {
    const full = k >= 1, H = 1.12 * k, c = stoneCol(), straight = nb === 3 || nb === 12; contactRun(nb);
    if (straight) { nb === 3 ? wallRun('x', 0, 1, H, full) : wallRun('y', 0, 1, H, full); return; }
    if (nb & 1) wallRun('x', 0, .5, H, full); if (nb & 4) wallRun('y', 0, .5, H, full);
    cyl(.5, .5, .37, 0, .2, { r1: .34 }); if (H > .3) { cyl(.5, .5, .33, .2, H + .1); } if (full) { cyl(.5, .5, .33, H + .08, H + .2, { r1: .38 }); band(.5, .5, .385, H + .16, T, 2); crenRing(.5, .5, .38, H + .22, .19, 8, c); } else ring(.5, .5, .33, Math.max(.2, H + .1), mul(c, 1.05));
    if (nb & 2) wallRun('x', .78, 1, H, full); if (nb & 8) wallRun('y', .78, 1, H, full);
  }
  function contactRun(nb) { const c = 'rgba(54,34,24,.3)', q = .8, p = .24; if (nb & 1) poly([[0, p], [.5, p], [.5, q], [0, q]], c, 0); if (nb & 2) poly([[.5, p], [1, p], [1, q], [.5, q]], c, 0); if (nb & 4) poly([[p, 0], [q, 0], [q, .5], [p, .5]], c, 0); if (nb & 8) poly([[p, .5], [q, .5], [q, 1], [p, 1]], c, 0); if (nb !== 3 && nb !== 12) contact(.5, .52, 18); }
  function palisade(nb, k) {
    const L = [], H = .98 * k, n = 6; contactRun(nb); const add = (x, y, i) => L.push({ x, y, h: H * (.93 + hash(i, 5) * .14), r: 3.5, i });
    for (let i = 0; i < n; i++) { const a = (i + .5) / n; if (a < .5 ? nb & 1 : nb & 2) add(a, .5, i); if (a < .5 ? nb & 4 : nb & 8) add(.5, a, i + 9); } const post = nb !== 3 && nb !== 12; if (post) L.push({ x: .5, y: .5, h: H * 1.18, r: 5.2, i: 30, post: 1 });
    L.sort((a, b) => a.x + a.y - b.x - b.y);
    for (const o of L) at(o.x, o.y, 0, () => { const h = o.h * ZH, r = o.r, tip = k >= 1 ? r * 1.9 : 0, c = mul([160, 112, 68], .86 + hash(o.i, 2) * .26), q = g.createLinearGradient(-r, 0, r, 0); q.addColorStop(0, css(mul(c, 1.18))); q.addColorStop(.4, css(c)); q.addColorStop(1, css(mul(c, .5))); g.beginPath(); g.moveTo(-r, 0); g.lineTo(-r, -h + tip); g.lineTo(0, -h - tip * .4); g.lineTo(r, -h + tip); g.lineTo(r, 0); g.quadraticCurveTo(0, r * .9, -r, 0); g.closePath(); g.fillStyle = q; g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); if (tip) { shape([[-r, -h + tip], [0, -h - tip * .4], [.4, -h + tip * 1.25]], [236, 196, 136], 0); shape([[r, -h + tip], [0, -h - tip * .4], [.4, -h + tip * 1.25]], [176, 126, 78], 0); } else disc(0, -h, r, r * .5, [222, 180, 120], 1); seg(-r * .2, -h * .2, -r * .15, -h * .55, 'rgba(70,40,24,.4)', .6);
      if (k > .4) for (const b of o.post ? [.3, .66] : [.32, .7]) { rect(-r, -H * ZH * b - 1.2, r * 2, 2.4, o.post ? css(T) : 'rgb(206,170,112)'); rect(-r, -H * ZH * b + .7, r * 2, .6, 'rgba(50,28,18,.55)'); } });
  }
  function gate(nb, k) {
    const L = !(nb & 12) || (nb & 3) === 3, H = 1.55 * k, c = stoneCol(), p = .17, q = .83, full = k >= 1; contactRun(L ? 3 : 12);
    const deco = (W, h) => { const w = 19, x = W / 2 - w / 2, y = h - 25; archPath(x - 2.6, y - 2.6, w + 5.2, 28); g.fillStyle = css(A >= 4 ? GOLD : mul(c, 1.16)); g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); g.save(); archPath(x, y, w, 25); g.clip(); g.save(); g.translate(x, y); planks([132, 84, 48], 3.2)(w, 25); g.restore(); for (const v of [7, 17]) rect(x, y + v, w, 1.7, '#4a4040'); rect(x + w / 2 - .5, y, 1, 25, '#24140f'); disc(x + w / 2 - 2.4, y + 14, 1, 1, GOLD); disc(x + w / 2 + 2.4, y + 14, 1, 1, GOLD); const s = g.createLinearGradient(0, y, 0, y + 12); s.addColorStop(0, 'rgba(20,8,10,.7)'); s.addColorStop(1, 'rgba(20,8,10,0)'); g.fillStyle = s; g.fillRect(x, y, w, 25); g.restore(); if (full) shield(W / 2, 6.6, 4); };
    L ? box(0, p, 1, q, 0, H, wtex(0), mul(c, .85), k > .8 ? deco : 0) : box(p, 0, q, 1, 0, H, wtex(0), mul(c, .85), 0, k > .8 ? deco : 0);
    if (full) { L ? trim([[0, q, H], [1, q, H], [1, p, H]]) : trim([[p, 1, H], [q, 1, H], [q, 0, H]]); L ? crenBox(0, p, 1, q, H, .2, .25, c) : crenBox(p, 0, q, 1, H, .2, .25, c); }
  }

  /* ---------- sprite cache ---------- */
  // mass: footprints [x0,y0,x1,y1,wallHeight] used for foundations, half walls and scaffolding.
  const META = {
    tc: { h: 3.95, mass: [[.35, .35, 2.65, 2.2, 1.15], [2.5, .45, 3.4, 1.35, 2.05]], flag: [[2.95, .9, 3.95]], sh: 2.3 },
    house: { h: 2, mass: [[.35, .35, 1.65, 1.65, .82]], smoke: [[1, 1, 1.96]], sh: 1.4 },
    townhouse: { h: 2.5, mass: [[.35, .4, 1.65, 1.6, 1.32]], smoke: [[1, .95, 2.4]], sh: 1.9 },
    manor: { h: 2.8, mass: [[.2, .28, 1.76, 1.38, 1.42]], smoke: [[1.45, .8, 2.56], [.47, .8, 2.56]], sh: 2.1 },
    mill: { h: 2.7, mass: [[.5, .5, 1.45, 1.45, 1.35]], sh: 2 },
    lumber: { h: 1.6, mass: [[.3, .32, 1.7, 1.0, .92]], sh: 1.1 },
    mine: { h: 1.6, mass: [[.3, .3, 1.4, 1.05, .82]], sh: 1.1 },
    farm: { h: .6, mass: [], sh: 0 },
    barracks: { h: 2.6, mass: [[.28, .28, 1.95, 1.3, 1], [1.9, .25, 2.75, 1.42, 1.45]], flag: [[2.32, .8, 2.6]], sh: 1.6 },
    range: { h: 2.5, mass: [[.28, .28, 1.05, 2.7, .9]], flag: [[.66, 2.72, 2.5]], sh: 1.2 },
    stable: { h: 2.1, mass: [[.28, .3, 2.72, 1.35, 1.22]], sh: 1.5 },
    smithy: { h: 2.7, mass: [[.3, .3, 1.75, 1.55, 1], [1.72, .4, 2.62, 1.5, .95]], smoke: [[2.17, .95, 2.5]], sh: 1.6 },
    market: { h: 2.4, mass: [[.3, .3, 1.3, 1.15, 1]], flag: [[.8, .72, 2.35]], sh: 1.1 },
    chapel: { h: 4.4, mass: [[.34, 1.05, .94, 1.65, 1.95], [.92, .3, 2.08, 2.0, 1.12]], smoke: [[1.5, .62, 2.52]], sh: 1.9 },
    tower: { h: 3.4, mass: [[.18, .18, .82, .82, 1.8]], flag: [[.5, .5, 3.35]], sh: 2.6 },
    palisade: { h: 1.4, mass: [], sh: .9 }, wall: { h: 1.7, mass: [], sh: 1.1 }, gate: { h: 1.9, mass: [], sh: 1.5 },
    siege: { h: 3, mass: [[.35, .35, 2.65, 1.95, 1.4]], flag: [[1.5, 1.16, 2.95]], sh: 1.8 },
    castle: { h: 5, mass: [[.4, .4, 3.6, 3.6, 1.5], [1.15, 1.15, 2.75, 2.75, 3.1]], flag: [[1.95, 1.95, 5]], sh: 3.2 },
    garden: { h: 1.5, mass: [], sh: .5 },
    fountain: { h: 2, mass: [[.45, .45, 1.55, 1.55, .3]], sh: .7 },
    statue: { h: 2.6, mass: [[.25, .25, .75, .75, .6]], sh: 1.3 },
    library: { h: 3.1, mass: [[.45, .42, 2.5, 1.72, 1.25]], sh: 1.6 },
    archive: { h: 5.6, mass: [[.4, .4, 3.6, 3.6, .8], [.85, .85, 3.15, 3.15, 2]], sh: 3 },
    orchard: { h: 4.6, mass: [[.2, .2, 3.8, 3.8, .72], [.66, .66, 3.2, 3.2, 1.46]], sh: 2.4 },
    exchange: { h: 5.6, mass: [[.4, .4, 3.0, 2.4, 1.75], [2.55, 2.1, 3.35, 2.9, 2.6]], sh: 2.6 },
    university: { h: 4.6, mass: [[.35, .35, 3.4, 1.55, 1.5], [.35, 1.55, 1.3, 3.3, 1.35]], flag: [[1.9, .95, 4.5]], sh: 2.2 },
    foundry: { h: 3.6, mass: [[.3, .3, 1.95, 1.75, 1.15], [1.95, .35, 2.7, 1.2, 1.1]], smoke: [[2.32, .62, 3.4], [2.12, 1.05, 2.2]], sh: 1.7 },
    bastion: { h: 2.6, mass: [[.2, .2, 1.8, 1.8, .85]], flag: [[1, 1, 2.6]], sh: 1.3 },
    coffee: { h: 2.6, mass: [[.32, .3, 1.68, 1.3, 1.35]], smoke: [[.62, .72, 2.5]], sh: 1.5 },
    glasshouse: { h: 4.2, mass: [[.45, .45, 3.55, 3.55, .5], [1.1, 1.1, 2.9, 2.9, 1.7]], sh: 2.3 },
    opera: { h: 4.8, mass: [[.4, .4, 3.5, 2.75, 1.75], [1.1, .7, 2.9, 2.2, 2.6]], flag: [[1.98, 1.42, 4.8]], sh: 2.8 },
    observatory: { h: 5.8, mass: [[.5, .5, 2.4, 2.4, .95], [.9, .9, 1.95, 1.95, 3]], sh: 3.4 },
    engine: { h: 3.2, mass: [[.3, .36, 1.2, 1.36, 1.6], [1.2, .3, 1.78, 1.2, .78]], smoke: [[1.52, .5, 2.95]], sh: 1.9 },
    station: { h: 3.7, mass: [[.3, .34, 2.72, 1.42, 1.12], [2.05, .5, 2.6, 1.05, 2.4]], flag: [[2.325, .775, 3.7]], sh: 1.9 },
    factory: { h: 4, mass: [[.3, .75, 2.72, 1.9, 1.15]], smoke: [[.62, .55, 3.7], [.62, .55, 3.7]], sh: 1.9 },
    dock: { h: 3, mass: [[.25, .3, 1.75, 1.4, 1.2]], smoke: [[2.05, 1.86, 1]], sh: 1.6 },
    fair: { h: 5, mass: [[.55, .8, 4.2, 3.1, 1.05], [1.75, .62, 3.05, 3.38, 1.75]], sh: 2.8 },
    lantern: { h: 2.4, mass: [[.36, .36, .64, .64, .3]], sh: 1 }, square: { h: .6, mass: [], sh: 0 },
    bandstand: { h: 3.2, mass: [[.35, .35, 1.65, 1.65, .9]], sh: 1.4 }, pond: { h: 1.6, mass: [], sh: .4 },
    monument: { h: 4.7, mass: [[.6, .6, 1.4, 1.4, 1.9]], sh: 2.4 }, clock: { h: 5.8, mass: [[.45, .45, 1.55, 1.55, 2.6]], sh: 3 },
    arch: { h: 4.4, mass: [[.3, 1, 2.7, 1.9, 1.8]], sh: 2.2 }, palace: { h: 4.4, mass: [[.5, .6, 4.5, 1.9, 1.3], [1.8, .75, 3.2, 2.2, 2]], sh: 2.2 },
    carousel: { h: 4.1, mass: [[.45, .45, 2.55, 2.55, 1.2]], sh: 1.8 },
    wonder: { h: 7.1, mass: [[.6, .6, 4.4, 4.4, 1.2], [1.0, 1.0, 4.0, 4.0, 2.4]], sh: 4.6 },
  };
  // Great projects: mass is what the scaffolding of that stage stands around.
  for (const [t, L] of Object.entries({
    cathedral: [{ h: 2.3, mass: [[.9, .6, 2.9, 3.4, .3]], sh: .9 }, { h: 3.9, mass: [[.9, .5, 2.9, 3.4, 1.85]], sh: 1.9 }, { h: 5.4, mass: [[.42, 2.86, 1.28, 3.72, 2.9], [2.62, 2.86, 3.48, 3.72, 2.9]], sh: 2.8 }, { h: 6.4, mass: [], flag: [], sh: 3 }],
    harbour: [{ h: 1.9, mass: [[.35, .4, 1.45, 1.35, .8]], sh: .6 }, { h: 2.9, mass: [[1.95, .35, 3.15, 2.0, 1.55], [3.3, .35, 4.5, 2.0, 1.55]], smoke: [[.75, .9, 1.7]], sh: 1.2 }, { h: 4.9, mass: [], smoke: [[.75, .95, 2.45]], sh: 1.4 }, { h: 4.9, mass: [[2.15, 2.75, 3.75, 3.75, 1.35]], smoke: [[.75, .95, 2.45]], flag: [[.3, 4.75, 2], [4.72, 2.0, 2]], sh: 1.6 }],
    watergarden: [{ h: 1.3, mass: [], sh: .3 }, { h: 1.4, mass: [], sh: .3 }, { h: 3.2, mass: [], sh: .5 }, { h: 3.2, mass: [], sh: .5 }],
  })) L.forEach((m, i) => { META[t + (i + 1)] = m; });
  const PROJECT = new Set(['cathedral', 'harbour', 'watergarden']);
  const NEST = new Set(['castle', 'wonder', 'archive', 'orchard', 'observatory', 'glasshouse', 'opera']); // drawn as one mass inside another
  const MIN_AGE = { townhouse: 2, manor: 3, tower: 2, wall: 2, gate: 2, castle: 3, wonder: 4, siege: 3, range: 2, stable: 2, smithy: 2, market: 2, fountain: 2, library: 2, statue: 3, archive: 3, orchard: 3, exchange: 3, observatory: 4, university: 4, foundry: 4, bastion: 5, coffee: 5, glasshouse: 5, opera: 5, engine: 5, station: 5, factory: 5, dock: 5, fair: 5, lantern: 3, square: 3, bandstand: 3, pond: 3, monument: 4, clock: 4, arch: 4, palace: 5, carousel: 5 };
  for (const t of PROJECT) for (let n = 1; n < 5; n++) MIN_AGE[t + n] = n < 3 ? 3 : 4;
  const SZ = { tc: 4, castle: 4, wonder: 5, house: 2, townhouse: 2, manor: 2, mill: 2, lumber: 2, mine: 2, tower: 1, palisade: 1, wall: 1, gate: 1 };
  const sizeOf = t => (PROJECT.has(t.slice(0, -1)) ? t[0] === 'h' ? 5 : 6 : typeof DATA !== 'undefined' && DATA.BUILDINGS[t] ? DATA.BUILDINGS[t].sz : SZ[t]) || 3;
  const cache = new Map();

  function begin(sz, h) {
    const pad = 8, w = sz * 64 + pad * 2, top = Math.ceil(h * ZH) + pad, hh = top + sz * 32 + pad, c = document.createElement('canvas'); c.width = w * SS; c.height = hh * SS; g = c.getContext('2d'); g.scale(SS, SS); g.translate(sz * 32 + pad, top);
    return { c, ax: sz * 32 + pad, ay: top, w, h: hh };
  }
  function finish(s) { // one warm-to-cool wash ties the whole miniature together
    g.globalCompositeOperation = 'source-atop'; const q = g.createLinearGradient(-s.ax, 0, s.w - s.ax, 0); q.addColorStop(0, 'rgba(255,226,150,.10)'); q.addColorStop(.5, 'rgba(255,226,150,0)'); q.addColorStop(1, 'rgba(50,26,80,.12)'); g.fillStyle = q; g.fillRect(-s.ax, -s.ay, s.w, s.h); g.globalCompositeOperation = 'source-over'; return s;
  }
  function crop(s) { // icons: trim transparent borders
    const W = s.c.width, H = s.c.height, d = g.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (d[(y * W + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const w = Math.max(2, x1 - x0 + 2), h = Math.max(2, y1 - y0 + 2), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(s.c, -x0, -y0); return { c, ax: s.ax - x0 / SS, ay: s.ay - y0 / SS, w: w / SS, h: h / SS };
  }
  let fresh = false;
  // Build one age's sprites a little at a time. Call it once per frame until it returns true.
  const warmList = age => { const L = []; for (const t of ['house', 'tc', 'mill', 'lumber', 'mine', 'barracks', 'range', 'stable', 'smithy', 'market', 'chapel', 'tower', 'siege', 'castle']) { if ((MIN_AGE[t] || 1) > age) continue; if (t === 'house') for (let i = 0; i < 3; i++) L.push([t, { seed: i }]); else L.push([t, t === 'mill' ? { nosails: 1 } : {}]); } for (let i = 6; i >= 0; i--) L.push(['farm', { food: i / 6 }]); for (const t of age > 1 ? ['palisade', 'wall'] : ['palisade']) for (const nb of [3, 12, 1, 2, 4, 8, 5, 6, 9, 10, 0, 7, 11, 13, 14, 15]) L.push([t, { nb }]); if (age > 1) for (const nb of [3, 12]) L.push(['gate', { nb }]); return L; };
  function warm(color, age, ms) { const t0 = performance.now(); for (const [t, o] of warmList(age || 1)) { fresh = false; const s = get(t, color, age, o); if (!fresh) continue; if (root.createImageBitmap) createImageBitmap(s.c, 0, 0, 1, 1).then(b => b.close(), () => {}); /* paints it without waiting for the graphics chip */ if (performance.now() - t0 >= (ms || 8)) return false; } return true; }
  function get(type, color, age, o) {
    o = o || {}; if (PROJECT.has(type)) type += o.icon || o.prog === undefined || o.prog >= 1 ? 4 : 1; if (!META[type]) type = 'house'; color = color || '#2f74d8'; const a = Math.max(MIN_AGE[type] || 1, Math.min(5, age || 1)), prog = o.prog === undefined ? 1 : o.prog, stage = prog >= 1 ? 3 : prog < .33 ? 0 : prog < .66 ? 1 : 2;
    const farm = type === 'farm', wl = type === 'palisade' || type === 'wall' || type === 'gate', v = type === 'house' || type === 'townhouse' || type === 'manor' ? Math.abs(o.seed | 0) % 3 : 0, food = farm ? Math.round(Math.max(0, Math.min(1, o.food === undefined ? 1 : o.food)) * 6) : 0;
    const nb = wl ? (o.nb === undefined || o.nb === null ? (o.icon ? 3 : 0) : o.nb & 15) : 0, key = [type, color, farm || type === 'palisade' ? 1 : a, stage, v, food, nb, o.icon ? 1 : 0, type === 'mill' && o.nosails ? 1 : 0, o.snow ? 's' : o.dark ? 'd' : ''].join('|'); let s = cache.get(key); if (s) { cache.delete(key); cache.set(key, s); return s; }
    fresh = true; stamps = {}; noSails = !!o.nosails; const keep = g; s = begin(sizeOf(type), META[type].h); A = a; T = hex(color); bare = false; rnd = rng(strHash(type) + v * 977); SNOW = !!o.snow; DARK = !!o.dark; try { paint(type, stage, v, food / 6, nb, o.icon); if (SNOW && farm) frosted(sizeOf(type)); } finally { SNOW = DARK = false; } finish(s); if (o.icon) s = crop(s); g = keep; cache.set(key, s);
    if (cache.size > 560) cache.delete(cache.keys().next().value); return s;
  }
  function frosted(sz) { // snow lying in the furrows of a field
    g.save(); g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 150; i++) { const p = P((.04 + hash(i, 1) * .92) * sz, (.04 + hash(i, 2) * .92) * sz); disc(p[0], p[1], 5 + hash(i, 3) * 9, 1.6 + hash(i, 4) * 2.6, css(WHITE, .34 + hash(i, 5) * .3)); } g.restore();
  }
  /* Only the lit windows, doors and lamps of a finished building, on black, to be added to the picture at night: the difference
     between the building and the same one with its lights out. -> { c, x, y, w, h (offsets from the anchor), n (0..1, how much light) } or null. */
  const glows = new Map();
  function glow(type, color, age, o) {
    const s = get(type, color, age, Object.assign({}, o, { prog: 1, snow: false })); let q = glows.get(s.c); if (q !== undefined) return q; if (glows.size > 160) glows.delete(glows.keys().next().value);
    const d = get(type, color, age, Object.assign({}, o, { prog: 1, snow: false, dark: true })), W = s.c.width, H = s.c.height, solid = q => { const c = document.createElement('canvas'); c.width = W; c.height = H; const k = c.getContext('2d', { willReadFrequently: true }); k.fillRect(0, 0, W, H); k.drawImage(q, 0, 0); return k; }, k = solid(s.c); // on black first: see-through edges would not cancel out
    k.globalCompositeOperation = 'difference'; k.drawImage(solid(d.c).canvas, 0, 0);
    const I = k.getImageData(0, 0, W, H), b = I.data; let x0 = W, y0 = H, x1 = -1, y1 = -1, n = 0; for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { if (b[i] < 14) { b[i + 3] = 0; continue; } n += b[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    for (const [e, v] of cache) if (v === d) { cache.delete(e); break; } if (x1 < 0) { glows.set(s.c, null); return null; }
    const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1; out.getContext('2d').putImageData(I, -x0, -y0); q = { c: out, x: x0 / SS - s.ax, y: y0 / SS - s.ay, w: out.width / SS, h: out.height / SS, n: Math.min(1, n / 255 / SS / SS / 260) }; glows.set(s.c, q); return q;
  }
  // A lamp post for a street. The lantern hangs LAMP px above its foot.
  const LAMP = 27;
  function street(snow) {
    const key = 'street|' + !!snow; let s = cache.get(key); if (s) return s; const keep = g; s = begin(1, 1.3); A = 3; T = [150, 146, 140]; bare = false; rnd = rng(5); const I = [52, 48, 58];
    contact(.5, .5, 4); at(.5, .5, 0, () => { seg(0, 0, 0, -21, INK, 3); seg(0, 0, 0, -21, I, 1.8); disc(0, -.6, 3, 1.6, I, 1); seg(-3, -20.5, 3, -20.5, I, 1.2); shape([[-2.6, -22], [2.6, -22], [3.6, -30], [-3.6, -30]], [246, 206, 120]); seg(0, -22, 0, -30, 'rgba(60,40,30,.7)', .7); shape([[-4.6, -30], [4.6, -30], [0, -34.5]], snow ? WHITE : I); }); finish(s); g = keep; s.ay += TH; cache.set(key, s); return s;
  }
  function paint(type, stage, v, food, nb, icon) {
    const sz = sizeOf(type), M = META[type];
    if (type === 'palisade' || type === 'wall' || type === 'gate') { const k = [.16, .5, .82, 1][stage]; (type === 'palisade' ? palisade : type === 'wall' ? stoneWall : gate)(nb, k); return; }
    if (type === 'farm') { if (stage === 3) B.farm(v, food); else { if (stage) B.farm(v, 0); else ground(3, .6, [122, 86, 54]); foundationStakes(sz); } return; }
    if (stage === 0) { foundation(sz, M.mass.map(m => m.slice(0, 4)).slice(-2)); return; }
    ground(sz);
    if (stage === 1) {
      const nest = NEST.has(type), [m0, m1] = M.mass; if (nest) { halfWalls(m0[0], m0[1], m0[2], m0[3], m0[4] * .55, 1); halfWalls(m1[0], m1[1], m1[2], m1[3], m1[4] * .55); scaffold(m1[0], m1[1], m1[2], m1[3], m1[4] * .7); halfWalls(m0[0], m0[1], m0[2], m0[3], m0[4] * .55, 2); } else M.mass.forEach(m => halfWalls(m[0], m[1], m[2], m[3], m[4] * .55)); if (sz > 1) { rocks(sz * .3, sz * .82, 4 + sz, .05 * sz, stoneCol(), 3.6); logPile(sz * .52, sz * .78, sz * .2, 2, .075, 'x'); }
      (nest ? [m0] : M.mass).forEach(m => scaffold(m[0], m[1], m[2], m[3], m[4] * .8)); return;
    }
    bare = stage === 2; B[type](v, food); bare = false; if (stage === 2) (NEST.has(type) ? M.mass.slice(0, 1) : M.mass).forEach(m => scaffold(m[0], m[1], m[2], m[3], m[4])); if (icon && M.flag) for (const f of M.flag) at(f[0], f[1], f[2], () => { shape([[0, 1], [13, 3], [9, 6], [13, 9.5], [0, 9]], T); });
  }
  function foundationStakes(sz) { const a = .14, b = sz - .14; line([[a, a, .3], [b, a, .3], [b, b, .3], [a, b, .3], [a, a, .3]], 'rgba(246,226,176,.9)', .8); for (const s of [[a, a], [b, a], [a, b], [b, b]]) beam([s[0], s[1], 0], [s[0], s[1], .4], LWOOD, 2); }
  function rubble(sz) {
    sz = Math.max(1, Math.min(5, sz | 0 || 1)); const key = 'rubble|' + sz; let s = cache.get(key); if (s) return s; const keep = g; s = begin(sz, 1); A = 3; T = [150, 60, 50]; rnd = rng(sz * 71); ground(sz, .4, [92, 74, 58]); const L = [];
    for (let i = 0; i < sz * sz * 9 + 4; i++) { const a = rnd() * 6.3, d = Math.sqrt(rnd()) * sz * .42; L.push([sz / 2 + Math.cos(a) * d, sz / 2 + Math.sin(a) * d, rnd(), 1 - d / (sz * .42)]); } L.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    for (const [x, y, k, m] of L) { const z = m * .22 * rnd(); if (k < .62) rock(x, y, z, rr(3.4, 8), jit([138, 122, 108], .18)); else if (k < .86) { const a = rnd() * 3.1, l = rr(.2, .5); beam([x, y, z], [x + Math.cos(a) * l * .7, y + Math.sin(a) * l * .5, z + rr(0, .35)], jit([88, 60, 44], .2), rr(2, 3.4)); } else at(x, y, z, () => shape([[-4, 0], [0, -2.4], [4, 0], [0, 2.4]], jit([176, 84, 56], .15))); }
    for (let i = 0; i < sz * 3; i++) { const p = P(rr(.2, .8) * sz, rr(.2, .8) * sz); disc(p[0], p[1], rr(4, 9), rr(2, 4), 'rgba(30,20,20,.16)'); } finish(s); g = keep; cache.set(key, s); return s;
  }
  const off = l => (l || []).map(p => P(p[0], p[1], p[2])), FX = {}; for (const k in META) FX[k] = { smoke: off(META[k].smoke), flag: off(META[k].flag) };
  FX.mill.sails = [[0, 0]]; // truthy, and the offset from the anchor that sails() expects
  /* ---------- places to explore: anchored at the ground centre ---------- */
  function flame(x, y, z, k, c) { // c: outer colour
    at(x, y, z, () => { g.scale(k, k); const q = g.createRadialGradient(0, -7, 1, 0, -7, 22); q.addColorStop(0, css(mix(c, [255, 230, 150], .5), .6)); q.addColorStop(1, css(c, 0)); g.fillStyle = q; g.fillRect(-22, -29, 44, 44);
      for (const [w, h, cc] of [[6, 18, c], [4.2, 12.5, mix(c, [255, 206, 90], .7)], [2.3, 7.5, [255, 248, 208]]]) { g.beginPath(); g.moveTo(-w, -2); g.bezierCurveTo(-w * 1.2, -h * .5, -w * .1, -h * .55, w * .15, -h); g.bezierCurveTo(w * .3, -h * .7, w * 1.3, -h * .45, w, -2); g.quadraticCurveTo(0, 2.4, -w, -2); g.fillStyle = css(cc); g.fill(); } });
  }
  function lightPool(x, y, r, c, a) { if (DARK) return; const p = P(x, y); g.save(); g.translate(p[0], p[1]); g.scale(1, .5); const q = g.createRadialGradient(0, 0, 1, 0, 0, r); q.addColorStop(0, css(c, a)); q.addColorStop(1, css(c, 0)); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); }
  function ivy(x, y, z, w, n) { at(x, y, z, () => { for (let i = 0; i < n; i++) { const t = i / n; disc(rr(-1, 1) * w * (1 - t * .6), t * z * ZH * .8 + rr(-2, 2), rr(1.4, 2.6), rr(1.2, 2.1), jit(rnd() < .4 ? [120, 152, 72] : [70, 104, 50], .16)); } }); }
  function grass(n, sz) { for (let i = 0; i < n; i++) { const a = rnd() * 6.3, d = sz * rr(.3, .46), p = P(sz / 2 + Math.cos(a) * d, sz / 2 + Math.sin(a) * d); for (let k = -2; k < 3; k++) seg(p[0] + k * .7, p[1], p[0] + k * 1.7, p[1] - rr(3, 6), jit([112, 136, 64], .2), .9); } }
  const coin = (x, y, z) => { const p = P(x, y, z); disc(p[0], p[1] + .6, 1.9, 1.2, [150, 94, 26]); disc(p[0], p[1], 1.9, 1.2, jit([250, 204, 78], .1)); };
  function tent(x0, y0, x1, y1, h, c) {
    const m = (x0 + x1) / 2, hide = c => (W, H) => { rect(0, 0, W, H, c); for (let i = 0; i < 26; i++) disc(rnd() * W, rnd() * H, rr(2, 7), rr(1, 4), css(jit(c, .22), .45)); for (let i = 0; i < 2; i++) { const a = rr(.1, .7) * W, b = rr(.2, .6) * H; rect(a, b, 8, 7, jit(mul(c, .8), .1)); g.strokeStyle = 'rgba(60,34,22,.8)'; g.lineWidth = .7; g.setLineDash([1.4, 1.2]); g.strokeRect(a, b, 8, 7); g.setLineDash([]); } for (let i = 1; i < 4; i++) seg(W * i / 4, 0, W * i / 4 + 1, H, 'rgba(70,40,26,.4)', .7); };
    floorShade(x0, y0, x1, y1); poly([[x0, y0, 0], [x0, y1, 0], [m, y1, h], [m, y0, h]], mul(c, .8));
    surf([[x0, y1, 0], [x1, y1, 0], [m, y1, h]], [x0, y1, h], [1 / 32, 0, 0], [0, 0, -1 / ZH], (x1 - x0) * 32, h * ZH, hide(mul(c, 1.12))); poly([[m - .17, y1 + .01, 0], [m + .2, y1 + .01, 0], [m, y1 + .01, h * .74]], [46, 28, 26]); poly([[m + .2, y1 + .01, 0], [m + .32, y1 + .04, 0], [m, y1 + .01, h * .74]], mul(c, 1.25));
    const v = [x1 - m, 0, -h], l = Math.hypot(v[0] * 32, v[2] * ZH); surf([[x1, y1, 0], [x1, y0, 0], [m, y0, h], [m, y1, h]], [m, y1, h], [0, -1 / 32, 0], v.map(q => q / l), (y1 - y0) * 32, l, hide(c), .24);
    for (const y of [y0, y1]) { beam([m - .06, y, h - .08], [m + .09, y, h + .2], DWOOD, 1.7); beam([m + .06, y, h - .08], [m - .09, y, h + .2], DWOOD, 1.7); }
  }
  function deadTent(x0, y0, x1, y1, c) { const p = P((x0 + x1) / 2, (y0 + y1) / 2), w = (x1 - x0 + y1 - y0) * 17; disc(p[0] + 2, p[1] + 2, w * 1.02, w * .5, 'rgba(44,26,20,.3)'); at((x0 + x1) / 2, (y0 + y1) / 2, 0, () => { shape([[-w, 1], [-w * .7, -w * .22], [-w * .25, -w * .2], [0, -w * .48], [w * .3, -w * .26], [w * .72, -w * .26], [w, 2], [w * .5, w * .32], [w * .1, w * .28], [-w * .4, w * .42]], c); shape([[0, -w * .48], [w * .3, -w * .26], [w * .72, -w * .26], [w, 2], [w * .5, w * .32], [w * .1, w * .28]], mul(c, .74), 0); for (const [a, b, d, e] of [[-.7, -.2, -.35, .36], [-.25, -.18, -.1, .24], [.3, -.24, .2, .26], [.7, -.22, .55, .24]]) seg(a * w, b * w, d * w, e * w, 'rgba(60,34,24,.5)', 1); shape([[-w * .5, 0], [-w * .2, -w * .06], [-w * .16, w * .12], [-w * .44, w * .16]], [50, 32, 28]); }); beam([x0 + .1, y1 - .1, .02], [x1 - .15, y0 + .3, .5], DWOOD, 1.9); }
  const SITE = {
    chest(done) {
      grass(7, 2); // broken cart: tilted bed, a wheel off, a snapped shaft
      contact(.72, .72, 24, 11); wheel(1, .5, .98, .26, 7.5); poly([[.35, .45, .5], [1.1, .4, .12], [1.1, .95, .1], [.35, .98, .48]], [150, 106, 64]); for (const t of [.25, .5, .75]) line([[.35 + .75 * t, .45 - .05 * t, .5 - .38 * t], [.35 + .75 * t, .98 - .03 * t, .48 - .38 * t]], 'rgba(60,34,22,.7)', .8);
      for (const [a, b, h] of [[0, .42, .22], [.55, 1, .16]]) poly([[.35 + .75 * a, .98 - .03 * a, .48 - .38 * a], [.35 + .75 * b, .98 - .03 * b, .48 - .38 * b], [.35 + .75 * b, .98, .48 - .38 * b + h], [.35 + .75 * a, .98, .48 - .38 * a + h * 1.2]], [126, 84, 50]); beam([1.1, .7, .1], [1.55, .62, .05], WOOD, 2.4); beam([1.6, .5, .02], [1.8, .72, .16], WOOD, 2.2); wheel(0, 1.5, .5, .16, 6.5);
      const p = P(1.2, 1.32); disc(p[0], p[1] + 2, 27, 12.5, [104, 74, 48]); disc(p[0] - 1, p[1], 23, 10, [132, 98, 64]); if (!done) lightPool(1.2, 1.35, 34, [255, 206, 90], .45);
      const x0 = .98, x1 = 1.48, y0 = 1.12, y1 = 1.46, w = (W, H) => { planks([140, 82, 44], 4)(W, H); for (const u of [.06, .45, .84]) rect(W * u, 0, W * .12, H, [206, 158, 62]); rect(0, 0, W, 1.4, [206, 158, 62]); };
      surf([[x0, y0, .34], [x1, y0, .34], [x1, y0 - .16, .82], [x0, y0 - .16, .82]], [x0, y0 - .16, .82], [1 / 32, 0, 0], [0, .16 / 14, -.48 / 14], 16, 14, w); poly([[x1, y0, .34], [x1, y0 - .16, .82], [x1, y0 - .26, .7], [x1, y0 - .16, .36]], [96, 56, 34]);
      box(x0, y0, x1, y1, 0, .34, w, [44, 26, 22]); poly([[x0 + .05, y0 + .05, .34], [x1 - .05, y0 + .05, .34], [x1 - .05, y1 - .05, .34], [x0 + .05, y1 - .05, .34]], done ? [40, 24, 22] : [214, 158, 48]);
      if (!done) { for (let i = 0; i < 34; i++) coin(rr(x0 + .06, x1 - .06), rr(y0 + .06, y1 - .06), .36 + rnd() * .1); for (let i = 0; i < 30; i++) { const t = rnd(); coin(1.0 + t * .42 + rr(-.1, .1), 1.52 + rnd() * rnd() * .34, .01); } for (const [x, y, c] of [[1.16, 1.3, [208, 50, 62]], [1.34, 1.26, [70, 170, 150]], [1.3, 1.7, [208, 50, 62]]]) at(x, y, y < 1.4 ? .47 : .04, () => shape([[-2.4, -1], [0, -3.4], [2.4, -1], [0, 2]], c)); } else coin(1.62, 1.6, .01);
      disc(...P(1.06, 1.53), 8, 3, [122, 90, 58]); rock(1.68, 1.4, 0, 4, [150, 142, 132]); sack(.62, 1.36, 0, done ? [150, 126, 92] : [212, 184, 134]);
    },
    camp(done) {
      const h1 = [168, 128, 88], h2 = [142, 112, 86]; grass(9, 3);
      if (done) { deadTent(.45, .5, 1.3, 1.35, h1); deadTent(1.6, .35, 2.5, 1.15, h2); } else { tent(.4, .45, 1.2, 1.4, .98, h1); tent(1.65, .3, 2.45, 1.15, .9, h2); }
      if (!done) { beam([1.42, .75, 0], [1.42, .75, 2.1], DWOOD, 2.2); beam([1.42, .98, 1.94], [1.42, .5, 1.98], DWOOD, 1.8); onR(1.42, .97, 1.93, () => { shape([[0, 0], [15, 0], [14, 21], [11, 17], [8.5, 24], [5.5, 18], [2, 22]], [128, 48, 40]); disc(7.5, 8, 4, 3.8, [232, 218, 186]); rect(5.4, 11, 4.2, 2.6, [232, 218, 186]); disc(6, 8, 1, 1.1, '#3a1c1a'); disc(9.1, 8, 1, 1.1, '#3a1c1a'); }); } else { beam([1.42, .95, 0], [1.42, .95, .5], DWOOD, 2.2); beam([1.5, 1.05, .03], [2.05, 1.5, .03], DWOOD, 2); }
      crate(2.4, 1.35, 0, .28, done ? 0 : [222, 130, 52]); if (!done) { crate(2.42, 1.7, 0, .24); crate(2.44, 1.38, .3, .2); barrel(2.2, 1.95); sack(2.45, 2.12); } else { barrel(2.2, 1.95); rocks(2.4, 1.95, 4, .1, WOOD, 3); }
      if (!done) lightPool(1.4, 1.95, 46, [255, 160, 60], .55); contact(1.4, 1.95, 15, 7); const st = []; for (let i = 0; i < 10; i++) st.push(i / 10 * 6.283); st.sort((a, b) => Math.sin(a + .785) - Math.sin(b + .785)); const half = i => { for (const a of st) if ((Math.sin(a + .785) > 0) === i) rock(1.4 + Math.cos(a) * .27, 1.95 + Math.sin(a) * .27, 0, 3.2, jit([142, 134, 126], .1)); }; half(false); disc(...P(1.4, 1.95), 10, 5, done ? [70, 64, 62] : [64, 34, 26]);
      beam([1.25, 1.95, .03], [1.55, 1.95, .16], done ? [58, 48, 46] : DWOOD, 2.4); beam([1.4, 1.8, .16], [1.4, 2.1, .03], done ? [58, 48, 46] : DWOOD, 2.4); if (!done) flame(1.4, 1.95, .08, 1.05, [240, 104, 32]); half(true);
      logPile(.55, 1.95, .5, 1, .1, 'y'); for (const [x, y] of [[1.85, 2.45], [2.02, 2.42]]) at(x, y, 0, () => { seg(-4, 0, 4, -2, INK, 2.6); seg(-4, 0, 4, -2, [234, 222, 194], 1.6); });
    },
    ruin(done) {
      const c = [170, 164, 148], M = stone(c, 6, 11, .12), glow = [94, 240, 214]; grass(10, 3); for (let i = 0; i < 13; i++) { const x = rr(.6, 2.3), y = rr(1.3, 2.4); poly([[x, y], [x + .24, y], [x + .24, y + .24], [x, y + .24]], css(jit([176, 168, 150], .1), .75), 'rgba(50,34,26,.35)'); }
      const col = (x, y, h, cap) => { contact(x, y, 13); box(x - .2, y - .2, x + .2, y + .2, 0, .12, plain(c), mul(c, 1.1)); cyl(x, y, .15, .12, h, { c, h: 9, w: 5, brick: 0, r1: .135 }); if (cap) box(x - .2, y - .2, x + .2, y + .2, h, h + .13, plain(c), mul(c, 1.12)); else { ring(x, y, .135, h, mul(c, 1.12)); rock(x - .03, y, h + .02, 3.4, c); } };
      col(.55, .8, 1.75, 1); col(2.35, .45, 1.15);
      floorShade(.85, .75, 2.1, 1.15); box(.85, .75, 2.1, 1.12, 0, 1.72, M, mul(c, 1.08), (W, H) => { const w = 19, x = W / 2 - w / 2, y = H - 33; archPath(x - 4, y - 4, w + 8, 37); g.fillStyle = css(mul(c, 1.16)); g.fill(); g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); for (let i = 1; i < 6; i++) { const a = Math.PI + i * Math.PI / 6; seg(W / 2 + Math.cos(a) * 9.5, y + 9.5 + Math.sin(a) * 9.5, W / 2 + Math.cos(a) * 13.4, y + 9.5 + Math.sin(a) * 13.4, INK, .8); }
        archPath(x, y, w, 33); const q = g.createLinearGradient(0, y, 0, H); q.addColorStop(0, done ? '#241c22' : '#1d5e62'); q.addColorStop(1, done ? '#120d12' : '#0f363e'); g.fillStyle = q; g.fill(); rect(W / 2 - .5, y + 2, 1, 31, 'rgba(10,14,20,.8)'); const k = done ? [78, 74, 80] : glow, R = (w, a) => { const cc = css(k, a); g.beginPath(); g.arc(W / 2, y + 11.5, 4.8, 0, 7); g.moveTo(W / 2, y + 8.6); g.quadraticCurveTo(W / 2 + 3.6, y + 12, W / 2, y + 14.6); g.quadraticCurveTo(W / 2 - 3.6, y + 12, W / 2, y + 8.6); for (const u of [-5, 5]) { g.moveTo(W / 2 + u, y + 19.5); g.lineTo(W / 2 + u + 2, y + 22); g.lineTo(W / 2 + u, y + 24.5); g.lineTo(W / 2 + u - 2, y + 22); g.closePath(); g.moveTo(W / 2 + u - 2, y + 27.5); g.lineTo(W / 2 + u + 2, y + 27.5); } g.strokeStyle = cc; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); }; if (!done) { R(5, .16); R(3, .3); } R(1.2, 1); });
      box(.85, .75, 1.2, 1.12, 1.72, 2.05, M, mul(c, 1.1)); box(1.5, .75, 1.78, 1.12, 1.72, 1.88, M, mul(c, 1.1)); if (!done) { lightPool(1.5, 1.5, 42, glow, .5); at(1.5, 1.14, .7, () => { const q = g.createRadialGradient(0, 0, 2, 0, 0, 30); q.addColorStop(0, css(glow, .3)); q.addColorStop(1, css(glow, 0)); g.fillStyle = q; g.fillRect(-30, -30, 60, 60); }); }
      ivy(.95, 1.14, 2.0, 5, 34); ivy(2.1, .95, 1.7, 6, 30); ivy(.55, .95, 1.7, 3.4, 15);
      col(.5, 1.85, .62); col(2.4, 1.6, .95); ivy(2.4, 1.74, .9, 3, 10); // fallen column drums
      contact(1.35, 2.3, 24, 8); for (const [x, l] of [[.95, .34], [1.36, .26]]) { line([[x, 2.3, .15], [x + l, 2.3, .15]], INK, 11); line([[x, 2.3, .15], [x + l, 2.3, .15]], c, 9.6); line([[x, 2.26, .27], [x + l, 2.26, .27]], css(mul(c, 1.2)), 2.4); onR(x + l + .1, 2.3, .15, () => disc(0, 0, 4.8, 5, mul(c, .92), 1)); } rocks(1.95, 2.2, 6, .16, c, 4); bush(.75, 2.25, 5); bush(2.6, 1.05, 6);
    },
    shrine(done, color) {
      const c = [196, 188, 170], own = !!color, fl = own ? T : [255, 128, 40], cloth = own ? T : [150, 146, 140], keep = T; T = cloth; grass(8, 3);
      const p = P(1.5, 1.5); disc(p[0], p[1], 47, 23.5, [150, 140, 122], 1); for (const [q, a] of [[43, 1.08], [31, .96], [19, 1.12]]) disc(p[0], p[1], q, q / 2, mul(c, a), 1); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; seg(p[0] + Math.cos(a) * 19, p[1] + Math.sin(a) * 9.5, p[0] + Math.cos(a) * 43, p[1] + Math.sin(a) * 21.5, 'rgba(60,40,30,.45)', .8); }
      g.beginPath(); g.ellipse(p[0], p[1], 25, 12.5, 0, 0, 7); g.strokeStyle = css(own ? T : [140, 134, 126]); g.lineWidth = 3; g.stroke(); g.strokeStyle = css([255, 244, 210], .5); g.lineWidth = .8; g.stroke(); lightPool(1.5, 1.5, 48, fl, .42);
      const L = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .39; L.push([1.5 + Math.cos(a) * .98, 1.5 + Math.sin(a) * .98, i]); } const flag = (x, y) => L.push([x, y, -1]); flag(.72, 1.05); flag(1.05, .72); flag(.62, 2.3); flag(2.3, .62); L.push([1.5, 1.5, -2]); L.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
      for (const [x, y, i] of L) if (i === -2) { contact(x, y, 15); cyl(x, y, .27, 0, .16, { c }); cyl(x, y, .13, .16, .5, { c, h: 9, w: 5, brick: 0 }); lathe(x, y, [[.13, .5], [.24, .58], [.31, .74]], { c: [196, 142, 58], w: 6, joint: 1 }); band(x, y, .31, .74, own ? T : [222, 170, 66], 2); ring(x, y, .29, .75, [74, 36, 26]); flame(x, y, .74, 1.45, fl); }
        else if (i === -1) { contact(x, y, 6); beam([x, y, 0], [x, y, 2.75], LWOOD, 2.2); const o = x < y; beam(o ? [x - .02, y, 2.6] : [x, y + .02, 2.6], o ? [x + .36, y, 2.6] : [x, y - .36, 2.6], DWOOD, 1.7); (o ? onL : onR)(x, y, 2.58, () => { banner(1.5, 1, 9.5, 38); if (!o) { g.fillStyle = 'rgba(38,18,52,.2)'; g.fillRect(1.5, 1, 9.5, 33); } }); const q = P(x, y, 2.78); disc(q[0], q[1], 2.1, 2.1, GOLD, 1); }
        else { contact(x, y, 8); const h = .46 + hash(i, 3) * .22, s = .12; box(x - s, y - s, x + s, y + s, 0, h, stone0(mul(c, .92), 8, 14, .06), mul(c, 1.14)); if (i % 2) ivy(x + .02, y + .1, h * .8, 2.4, 6); } T = keep;
    },
  };
  /* Places from neighbour stories (js/stories.js). stage 0..1 is how far the work has come. */
  Object.assign(SITE, {
    caravan() {
      grass(8, 2); const c = [226, 210, 176], x0 = .45, x1 = 1.5, y0 = .55, y1 = 1.15; contact(1, .95, 34, 16); wheel(1, .66, .5, .24, 8);
      poly([[x0, y1, .42], [x1, y1, .12], [x1, y1, .4], [x0, y1, .7]], [126, 78, 46]); poly([[x1, y0, .12], [x1, y1, .12], [x1, y1, .4], [x1, y0, .4]], [96, 58, 36]);
      const top = (u, z) => [x0 + (x1 - x0) * u, z - .3 * u]; // canvas over hoops, sagging toward the broken axle
      for (let i = 0; i < 8; i++) { const [a, za] = top(i / 8, .68), [b, zb] = top((i + 1.06) / 8, .68), k = jit(c, .05); poly([[a, y1 + .03, za], [b, y1 + .03, zb], [b, y1 - .08, zb + .5], [a, y1 - .08, za + .5]], mul(k, 1.02), 0); poly([[a, y1 - .08, za + .5], [b, y1 - .08, zb + .5], [b, .85, zb + .68], [a, .85, za + .68]], mul(k, 1.12), 0); if (i % 2) line([[a, y1 + .03, za], [a, y1 - .08, za + .5], [a, .85, za + .68]], 'rgba(90,60,40,.45)', .8); }
      poly([[x1 + .02, y1 + .03, .38], [x1 + .02, y1 - .08, .88], [x1 + .02, .85, 1.06], [x1 + .02, y0 + .06, .88], [x1 + .02, y0 - .02, .38]], [92, 62, 48]); sack(1.6, .92, .14, [196, 168, 120]); wheel(1, .72, 1.2, .24, 8); wheel(0, 1.62, 1.42, .05, 8); beam([1.5, .98, .1], [1.92, .82, .04], WOOD, 2.4);
      crate(.42, 1.42, 0, .26, [90, 120, 196]); crate(.78, 1.56, 0, .2); barrel(1.2, 1.62); lightPool(1.15, 1.4, 26, [255, 206, 120], .3);
    },
    fold() {
      grass(16, 3); for (const [x, y] of [[.7, .8], [2.2, .6], [.6, 2.1], [2.4, 1.9]]) bush(x, y, 5); fence(.5, .45, 1.6, .4, .3); beam([1.75, .4, .02], [2.2, .62, .1], WOOD, 2);
      const sheep = (x, y, k, f) => { contact(x, y, 8 * k); at(x, y, 0, () => { g.scale(f ? -k : k, k); for (const q of [-4, -1.5, 2, 4.4]) seg(q, -3, q, .5, [58, 44, 42], 1.5); disc(0, -6.4, 7.6, 5.2, [240, 234, 218], 1); for (let i = 0; i < 9; i++) disc(rr(-6, 6), rr(-10, -4), 2.2, 1.8, jit([250, 246, 234], .05)); disc(-7.6, -8, 2.9, 2.5, [70, 54, 50], 1); disc(-8.4, -8.6, .5, .5, '#fff'); }); };
      for (const [x, y, k, f] of [[1.1, .9, 1, 0], [1.9, 1, 1, 1], [.8, 1.4, .95, 1], [1.5, 1.45, 1.05, 0], [2.2, 1.55, .95, 0], [1.05, 1.9, 1, 1], [1.75, 2.05, 1, 0], [1.4, 1.75, .6, 1], [2.05, 2.05, .6, 1]].sort((a, b) => a[0] + a[1] - b[0] - b[1])) sheep(x, y, k, f);
    },
    tables() { // laid for a fair; not a place on the map, only drawn while one is on
      const seat = [[206, 72, 60], [70, 118, 190], [226, 178, 70], [96, 150, 84], [150, 92, 170]], cloth = [236, 226, 204]; lightPool(1.5, 1.5, 62, [255, 196, 96], .38);
      const who = (x, y, i) => { contact(x, y, 5); at(x, y, 0, () => { shape([[-4.4, 0], [-3.4, -9], [3.4, -9], [4.4, 0], [0, 1.6]], seat[i % 5]); disc(0, -12, 3, 3.2, [232, 190, 152], 1); disc(0, -13.6, 3.2, 2.1, jit([96, 62, 40], .3)); }); };
      for (const [k, x0] of [[0, .55], [1, 1.75]]) {
        for (let i = 0; i < 5; i++) who(x0 - .2, .45 + i * .48, i + k * 2); box(x0, .3, x0 + .5, 2.7, 0, .38, plain(cloth), mul(cloth, 1.05), 0, 0, { ao: .1 });
        for (let i = 0; i < 13; i++) { const p = P(x0 + rr(.1, .4), .42 + i * .175, .4); disc(p[0], p[1], rr(1.8, 3), rr(1.1, 1.7), jit([[196, 124, 58], [214, 70, 58], [240, 214, 120], [124, 160, 74], [246, 240, 226]][i % 5], .08), 1); }
        for (let i = 0; i < 5; i++) who(x0 + .72, .5 + i * .48, i + 3 + k);
      }
      barrel(2.75, 1.2); barrel(2.8, 1.6);
    },
    outcrop() {
      grass(8, 2); lightPool(1, 1.1, 40, [180, 90, 220], .4); const c = [128, 74, 150];
      for (const [x, y, s, k] of [[.8, .7, 12, .9], [1.3, .75, 15, 1], [.6, 1.15, 10, 1.1], [1.1, 1.2, 13, 1.15], [1.55, 1.3, 8, .95]]) { contact(x, y, s * 1.1); rock(x, y, 0, s, mul(c, k)); at(x, y, 0, () => { for (let i = 0; i < 4; i++) disc(rr(-.5, .5) * s, -rr(.2, .9) * s, 1, 1, [236, 190, 250]); }); }
      rocks(1.5, 1.65, 5, .2, c, 3);
    },
    stone(done) {
      grass(12, 2); contact(1, 1, 16); const c = [158, 154, 144];
      box(.76, .88, 1.24, 1.12, 0, 1.25, stone0(c, 40, 40, .03), mul(c, 1.15), (W, H) => { for (const [y, w] of [[9, 9], [14, 7], [21, 8.5]]) for (let i = 0; i < w; i += 1.7) rect(W / 2 - w / 2 + i, y, 1, 2.6, 'rgba(46,36,34,.75)'); if (done) disc(W / 2, 27, 2.2, 2.2, GOLD, 1); });
      ivy(.8, 1.13, .9, 3, done ? 8 : 26); if (!done) ivy(1.2, 1.13, 1.2, 3.5, 24); rocks(1.5, 1.35, 4, .15, c, 3.6);
      if (done) for (const [x, y, k] of [[.8, 1.4, [220, 70, 80]], [1, 1.46, [250, 214, 96]], [1.2, 1.4, [240, 240, 250]]]) at(x, y, 0, () => { seg(0, 0, 0, -4, [80, 116, 56], 1); disc(0, -5, 1.8, 1.6, k, 1); });
    },
    mine() {
      grass(8, 3); const c = [134, 122, 110]; for (const [x, y, s] of [[.7, .55, 24], [1.5, .45, 30], [2.2, .7, 22], [1, .8, 20], [1.9, .8, 20]]) rock(x, y, 0, s, jit(c, .08)); poly([[1.05, 1.14, 0], [1.85, 1.14, 0], [1.85, 1.14, .95], [1.05, 1.14, .95]], [30, 24, 34]);
      const p = P(1.45, 1.55); disc(p[0], p[1], 24, 10, [66, 132, 156], 1); disc(p[0] - 4, p[1] - 1, 13, 4.4, css([170, 214, 224], .55)); poly([[1.05, 1.15, 0], [1.85, 1.15, 0], [1.85, 1.15, .22], [1.05, 1.15, .22]], [58, 120, 146], 0);
      beam([1.03, 1.18, 0], [1.03, 1.18, 1], WOOD, 3.4); beam([1.87, 1.18, 0], [1.87, 1.18, 1], WOOD, 3.4); beam([.95, 1.18, 1], [1.95, 1.18, 1], LWOOD, 3.6); rocks(.6, 1.7, 6, .2, c, 4); barrel(2.25, 1.6); beam([2.3, 2, 0], [2.42, 1.8, .7], LWOOD, 1.6); logPile(.7, 2.1, .5, 2, .07, 'x');
    },
    beacon(done, color, stage) {
      const c = [186, 176, 156], h = done ? 1.9 : Math.max(.12, stage * 1.9); grass(8, 2); contact(1, 1, 26, 13); if (done) lightPool(1, 1.2, 48, [255, 180, 80], .5); cyl(1, 1, .44, 0, .16, { c: mul(c, .92) }); cyl(1, 1, .36, .16, .16 + h, { c, r1: .36 - .1 * h / 1.9, h: 5, w: 9 });
      if (done) {
        const z = 2.06; cyl(1, 1, .36, z, z + .12, { c: mul(c, 1.08) }); crenRing(1, 1, .36, z + .12, .13, 9, c); lathe(1, 1, [[.1, z + .1], [.24, z + .32]], { c: [120, 84, 60], w: 6, joint: 1 }); flame(1, 1, z + .3, 1.7, [250, 130, 40]);
        onL(.98, 1.38, .55, () => { archPath(-4, 0, 8, 13); g.fillStyle = '#4a2c1c'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke(); });
      } else { ring(1, 1, .36 - .1 * h / 1.9, .16 + h, mul(c, .6)); scaffold(.5, .5, 1.42, 1.42, h + .35); rocks(.45, 1.6, 6, .15, c, 4); plankStack(1.55, .5, .2, .4, 3); }
    },
  });
  // A bridge of w by h tiles, along axis ax. Anchored at the top corner of its box; people walk over it, so VIEW draws it before them.
  function bridge(ax, w, h, stage) {
    stage = stage >= 1 ? 1 : Math.floor(stage * 8) / 8; const key = ['bridge', ax, w, h, stage].join('|'); let s = cache.get(key); if (s) { cache.delete(key); cache.set(key, s); return s; }
    const keep = g, o = 1, L = ax === 'x' ? w : h; s = begin(L + 2 * o, .8); A = 3; T = [150, 146, 140]; bare = false; stamps = {}; rnd = rng(strHash('bridge' + ax));
    const c = [186, 172, 148], a = o - .45, b = o + L + .45, m0 = o + .1, m1 = o + 1.9, z = .14, piers = Math.max(1, Math.round(L / 2) - 1);
    const to = (u, v, k) => (ax === 'x' ? [u, v, k] : [v, u, k]), quad = (u0, u1, v0, v1, k) => [to(u0, v0, k), to(u1, v0, k), to(u1, v1, k), to(u0, v1, k)]; // along, across
    const block = (u0, u1, v0, v1, z0, z1, tex, top, dl, dr, q) => { const p = to(u0, v0), r = to(u1, v1); box(p[0], p[1], r[0], r[1], z0, z1, tex, top, dl, dr, q); };
    const arches = (W, H) => { const n = piers + 1, u = (W - 28) / n; for (let i = 0; i < n; i++) { const x = 17 + u * i, e = u - 6; g.beginPath(); g.moveTo(x, H); g.lineTo(x, H * .75); g.quadraticCurveTo(x + e / 2, H * .12, x + e, H * .75); g.lineTo(x + e, H); g.closePath(); g.fillStyle = 'rgba(24,44,62,.88)'; g.fill(); g.strokeStyle = css(mul(c, 1.15)); g.lineWidth = 1.6; g.stroke(); } };
    if (stage >= 1) {
      block(a, b, m0, m1, -.42, z, stone(c, 5, 9, .1), mul(c, 1.04), ax === 'x' ? arches : 0, ax === 'y' ? arches : 0, { ao: .15 });
      const q = quad(a, b, m0 + .1, m1 - .1, z); surf(q, q[0], to(1 / 32, 0, 0), to(0, 1 / 32, 0), (b - a) * 32, 52, (W, H) => { stone([198, 182, 152], 7, 10, .1)(W, H); for (const k of [.3, .66]) rect(0, H * k, W, 1.6, 'rgba(90,60,40,.16)'); }, 0, 0);
      const post = (u, v) => { const [x, y] = to(u, v); box(x - .09, y - .09, x + .09, y + .09, z, z + .42, plain(c), mul(c, 1.2), 0, 0, { ao: 0 }); const p = P(x, y, z + .52); disc(p[0], p[1], 6, 6, 'rgba(255,200,90,.3)'); disc(p[0], p[1], 2.4, 2.8, [255, 214, 110], 1); };
      for (const [v, k] of [[m0, m0 + .05], [m1 - .11, m1 - .05]]) { block(a, b, v, v + .11, z, z + .15, stone(mul(c, .96), 4, 9, .1), mul(c, 1.16), 0, 0, { ao: 0 }); post(a + .1, k); post(b - .1, k); }
    } else {
      const t = Math.min(1, stage * 2.2 + .25), e = a + (b - a) * stage; for (let i = 1; i <= piers; i++) { const u = o + L * i / (piers + 1); block(u - .22, u + .22, m0 + .1, m1 - .1, -.4, -.4 + t * .48, stone(c, 5, 8, .12), mul(c, 1.08)); }
      for (const v of [m0 + .25, m1 - .25]) beam(to(a, v, .1), to(b, v, .1), LWOOD, 2.6); for (let u = a; u < e - .1; u += .17) poly(quad(u, u + .15, m0 + .08, m1 - .08, z), jit(LWOOD, .1), 'rgba(60,34,22,.6)');
      for (const u of [a, b]) for (const v of [m0, m1]) { const [x, y] = to(u, v); beam([x, y, 0], [x, y, .55], WOOD, 2.4); at(x, y, .55, () => shape([[0, 0], [7, 2], [0, 5]], [216, 84, 60])); }
    }
    finish(s); g = keep; s.ay += o * 2 * TH; cache.set(key, s); return s;
  }
  /* ----- boats, piers and flowers that come with the great projects. VIEW places them; none of it is part of the rules. ----- */
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // the way a bow points
  function boat(cx, cy, z, f, L, w, h, col, trim) { // a hull around (cx,cy), floating at height z; returns the way to put things on it: along, across, up
    const [a, b] = DIRS[f], to = (u, v, k) => [cx + u * a - v * b, cy + u * b + v * a, z + k], S = 12, edge = [], at = t => { const q = Math.pow(Math.abs(t), t > 0 ? 2.4 : 4.5); return [t * L / 2, w / 2 * (1 - q * (t > 0 ? 1 : .42)), h * (1 + (t > 0 ? .5 : .32) * t * t)]; };
    for (let i = 0; i <= S; i++) edge.push(at(-1 + 2 * i / S)); for (let i = S; i >= 0; i--) { const e = at(-1 + 2 * i / S); edge.push([e[0], -e[1], e[2]]); }
    const strips = edge.map((e, i) => { const n = edge[(i + 1) % edge.length], p = to(e[0], e[1], 0), q = to(n[0], n[1], 0), m = to((e[0] + n[0]) / 2, (e[1] + n[1]) / 2, 0); return { e, n, d: m[0] + m[1] - cx - cy, dx: q[0] - p[0], dy: q[1] - p[1] }; }), low = (e, k) => to(e[0] * .9, e[1] * .72, k);
    const face = (s, near) => { const lx = near && Math.abs(s.dx) > Math.abs(s.dy); poly([to(s.e[0], s.e[1], s.e[2]), to(s.n[0], s.n[1], s.n[2]), low(s.n, 0), low(s.e, 0)], mul(col, near ? (lx ? 1.12 : .78) : .5), 0); };
    poly(edge.map(e => to(e[0] * 1.08 - .06, e[1] * 1.5 + (a - b) * .06, -.05)), 'rgba(24,58,76,.26)', 0);
    for (const s of strips) if (s.d <= 0) face(s, 0); poly(edge.map(e => to(e[0] * .96, e[1] * .92, e[2] * .72)), mul(LWOOD, 1.02), 'rgba(70,40,26,.6)'); for (let i = -3; i < 4; i++) line([to(i * L / 9, -w * .36, h * .74), to(i * L / 9, w * .36, h * .74)], 'rgba(90,54,34,.5)', .7);
    return { to, edge, near() { for (const s of strips) if (s.d > 0) face(s, 1); const n = strips.filter(s => s.d > 0); for (const s of n) { line([to(s.e[0], s.e[1], s.e[2]), to(s.n[0], s.n[1], s.n[2])], INK, 2.8); line([to(s.e[0], s.e[1], s.e[2]), to(s.n[0], s.n[1], s.n[2])], trim, 1.7); line([low(s.e, 0), low(s.n, 0)], 'rgba(238,250,255,.75)', 1.3); } for (const s of strips) if (s.d <= 0) line([to(s.e[0], s.e[1], s.e[2]), to(s.n[0], s.n[1], s.n[2])], mul(trim, .8), 1.3); } };
  }
  const SEA = { boat: [2, 1.7], ship: [4, 3.9], steamer: [4, 2.9] };
  function ship(kind, f, color) {
    if (!SEA[kind]) kind = 'boat'; f &= 3; const key = ['sea', kind, f, color].join('|'); let s = cache.get(key); if (s) { cache.delete(key); cache.set(key, s); return s; }
    const keep = g, [sz, h] = SEA[kind], m = sz / 2; s = begin(sz, h); A = 4; T = hex(color); bare = false; stamps = {}; rnd = rng(strHash('sea' + kind + f)); const canvas = [248, 238, 212];
    if (kind === 'boat') {
      const B = boat(m, m, 0, f, 1.5, .62, .2, [150, 98, 62], T), to = B.to; barrelAt(to(-.42, 0, .15)); B.near(); beam(to(.1, 0, .14), to(.1, 0, 1.45), WOOD, 1.8); poly([to(.12, 0, 1.4), to(.12, 0, .4), to(-.62, 0, .42)], canvas); poly([to(.16, 0, 1.28), to(.16, 0, .42), to(.68, 0, .34)], mix(T, [255, 255, 255], .15)); line([to(.12, 0, .4), to(-.62, 0, .42)], DWOOD, 1.6);
    } else if (kind === 'steamer') { // an iron paddle steamer with one tall funnel
      const B = boat(m, m, 0, f, 3.2, .86, .4, [58, 62, 76], T), to = B.to, [a, b] = DIRS[f]; const house = (u0, u1, w, z0, z1, c, top) => { const q = [[u0, -w], [u1, -w], [u1, w], [u0, w]]; const F = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([i, j]) => ({ i, j, d: to((q[i][0] + q[j][0]) / 2, (q[i][1] + q[j][1]) / 2, 0) })).sort((s, t) => s.d[0] + s.d[1] - t.d[0] - t.d[1]); for (const e of F.slice(2)) { const s = q[e.i], t = q[e.j], S = to(s[0], s[1], z0), E = to(t[0], t[1], z0), lx = Math.abs(S[0] - E[0]) > Math.abs(S[1] - E[1]); poly([to(s[0], s[1], z1), to(t[0], t[1], z1), E, S], mul(c, lx ? 1.08 : .8)); const n = Math.max(1, Math.round(Math.hypot(s[0] - t[0], s[1] - t[1]) / .24)); for (let i = 0; i < n; i++) { const k = (i + .5) / n, p = P(...to(s[0] + (t[0] - s[0]) * k, s[1] + (t[1] - s[1]) * k, (z0 + z1) / 2 + .02)); disc(p[0], p[1], 1.7, 2, [255, 224, 140], 1); } } poly(q.map(e => to(e[0], e[1], z1)), top); };
      const wheelBox = v => { const p = P(...to(.1, v * .5, .3)), s = Math.abs(a) ? 1 : -1; g.save(); g.transform(1, .5 * s, 0, 1, p[0], p[1]); disc(0, 0, 11, 11.5, [70, 74, 88], 1); g.beginPath(); g.arc(0, 1, 11.5, Math.PI, 0); g.closePath(); g.fillStyle = css(T); g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke(); for (let i = 1; i < 6; i++) { const t = Math.PI + i * Math.PI / 6; seg(0, 0, Math.cos(t) * 10, 1 + Math.sin(t) * 10, GOLD, .9); } disc(0, 0, 2.4, 2.4, GOLD, 1); g.restore(); };
      const near = to(0, 1, 0), v = near[0] + near[1] > 2 * m ? 1 : -1, mast = u => { beam(to(u, 0, .35), to(u, 0, 1.75), WOOD, 2); const p = P(...to(u, 0, 1.75)); shape([[p[0], p[1]], [p[0] + 10, p[1] + 2.4], [p[0], p[1] + 5]], T); for (const k of [-.7, .7]) line([to(u, 0, 1.7), to(u + k, 0, .42)], 'rgba(50,34,30,.6)', .7); };
      wheelBox(-v); const L = [[to(-1.15, 0, 0), () => mast(-1.15)], [to(1.1, 0, 0), () => mast(1.1)], [to(0, 0, 0), () => { house(-.75, .7, .27, .3, .62, [248, 240, 220], [206, 176, 132]); house(.3, .62, .2, .62, .86, [196, 132, 84], [150, 100, 66]); const p = P(...to(-.12, 0, .62)), q = P(...to(-.12, 0, 1.75)), k = g.createLinearGradient(p[0] - 5, 0, p[0] + 5, 0); k.addColorStop(0, css(mul(T, 1.25))); k.addColorStop(1, css(mul(T, .6))); g.fillStyle = k; g.fillRect(q[0] - 4.6, q[1], 9.2, p[1] - q[1]); g.strokeStyle = INK; g.lineWidth = .9; g.strokeRect(q[0] - 4.6, q[1], 9.2, p[1] - q[1]); rect(q[0] - 4.6, q[1] + 5, 9.2, 3, [250, 240, 214]); rect(q[0] - 5.2, q[1] - 1, 10.4, 5, [44, 40, 50]); disc(q[0], q[1] - 1, 5.2, 2.4, [30, 26, 32], 1); }]]; L.sort((s, t) => s[0][0] + s[0][1] - t[0][0] - t[0][1]); B.near(); for (const q of L) q[1](); wheelBox(v);
    } else {
      const B = boat(m, m, 0, f, 3.0, .92, .44, [142, 88, 58], GOLD), to = B.to, L = []; const cab = () => { const q = [[-1.4, -.33], [-.86, -.4], [-.86, .4], [-1.4, .33]], top = q.map(e => to(e[0], e[1], .82)); const F = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([i, j]) => ({ i, j, d: to((q[i][0] + q[j][0]) / 2, (q[i][1] + q[j][1]) / 2, 0) })).sort((a, b) => a.d[0] + a.d[1] - b.d[0] - b.d[1]); for (const e of F.slice(2)) { const lx = Math.abs(top[e.i][0] - top[e.j][0]) > Math.abs(top[e.i][1] - top[e.j][1]); poly([top[e.i], top[e.j], to(q[e.j][0], q[e.j][1], .3), to(q[e.i][0], q[e.i][1], .3)], mul([188, 126, 80], lx ? 1.12 : .8)); const c = to((q[e.i][0] + q[e.j][0]) / 2, (q[e.i][1] + q[e.j][1]) / 2, .62), k = P(c[0], c[1], c[2]); disc(k[0], k[1], 2.2, 2.4, [255, 220, 130], 1); } poly(top, [196, 140, 92]); };
      const sail = (u, z0, z1, w, c, mark) => { const n = 6, l = [], r = []; for (let i = 0; i <= n; i++) { const t = i / n, bow = Math.sin(t * Math.PI) * .2, z = z1 + (z0 - z1) * t, k = w * (.78 + .22 * t); l.push(to(u + bow, -k, z)); r.push(to(u + bow, k, z)); } poly([...l, ...r.reverse()], c); const mid = to(u + .2, 0, (z0 + z1) / 2), p = P(...mid); for (const k of [.33, .66]) { const z = z1 + (z0 - z1) * k, b = Math.sin(k * Math.PI) * .2; line([to(u + b, -w * .84, z), to(u + b, w * .84, z)], 'rgba(120,90,60,.3)', .7); } if (mark) { disc(p[0], p[1], 6, 6.6, T); disc(p[0], p[1], 2.8, 3.2, GOLD); } beam(to(u, -w * .86, z1), to(u, w * .86, z1), DWOOD, 1.5); };
      const mast = (u, H, w) => { beam(to(u, 0, .3), to(u, 0, H), WOOD, 2.4); sail(u, .82, H * .54, w, canvas, u > 0); sail(u, H * .57, H * .84, w * .8, canvas); const p = P(...to(u, 0, H)); shape([[p[0], p[1]], [p[0] + 11, p[1] + 2.6], [p[0], p[1] + 5]], T); };
      L.push([to(-1.1, 0, 0), cab], [to(.72, 0, 0), () => mast(.72, 2.9, .62)], [to(-.35, 0, 0), () => mast(-.35, 3.25, .7)]); L.sort((a, b) => a[0][0] + a[0][1] - b[0][0] - b[0][1]); B.near(); beam(to(1.38, 0, .62), to(1.95, 0, .95), WOOD, 1.8); for (const q of L) q[1](); poly([to(.98, 0, 2.3), to(.98, 0, .9), to(1.85, 0, .92)], mix(T, [255, 255, 255], .2));
    }
    finish(s); g = keep; s.ay += sz * TH; cache.set(key, s); return s; // anchored at the middle of the hull
  }
  const barrelAt = p => at(p[0], p[1], p[2], () => { shape([[-3.4, 0], [-4, -4], [-3.4, -8], [3.4, -8], [4, -4], [3.4, 0]], [166, 110, 66]); seg(-4, -4, 4, -4, DWOOD, 1); });
  // A timber pier two tiles wide and len long, along axis ax. Anchored at the top corner of its box, like a bridge.
  function pier(ax, len) {
    const key = ['pier', ax, len].join('|'); let s = cache.get(key); if (s) { cache.delete(key); cache.set(key, s); return s; }
    const keep = g; s = begin(Math.max(2, len), .9); A = 3; T = [150, 146, 140]; bare = false; stamps = {}; rnd = rng(strHash('pier' + ax)); const to = (u, v, k) => (ax === 'x' ? [u, v, k] : [v, u, k]), z = .1, a = .42, b = 1.58;
    for (let u = .5; u < len; u += 1) for (const v of [a + .06, b - .06]) beam(to(u, v, -.26), to(u, v, z), mul(WOOD, .8), 3.4);
    poly([to(0, b, z), to(len, b, z), to(len, b, z - .09), to(0, b, z - .09)], mul(LWOOD, ax === 'x' ? .86 : .62)); poly([to(len, a, z), to(len, b, z), to(len, b, z - .09), to(len, a, z - .09)], mul(LWOOD, ax === 'x' ? .62 : .86));
    for (let u = 0; u < len - .05; u += .17) { const e = Math.min(len, u + .16); poly([to(u, a, z), to(e, a, z), to(e, b, z), to(u, b, z)], jit([186, 146, 98], .1), 'rgba(60,34,22,.55)'); }
    for (let u = .5; u < len; u += 2) for (const v of [a + .05, b - .05]) { beam(to(u, v, z), to(u, v, z + .24), WOOD, 3); const p = P(...to(u, v, z + .24)); disc(p[0], p[1], 2.4, 1.3, [214, 176, 120], 1); }
    crate(...to(len * .45, a + .16, 0).slice(0, 2), z, .24); const e = to(len - .25, 1, z); beam(e, [e[0], e[1], z + .7], [60, 62, 70], 1.6); const q = P(e[0], e[1], z + .74); disc(q[0], q[1], 7, 7, 'rgba(255,210,110,.3)'); disc(q[0], q[1], 2.6, 3, [255, 236, 170], 1);
    finish(s); g = keep; cache.set(key, s); return s;
  }
  function bloom(v) { // tubs of flowers for a cottage's front corners, once the town has its Water Gardens
    v &= 3; const key = 'bloom|' + v; let s = cache.get(key); if (s) { cache.delete(key); cache.set(key, s); return s; }
    const keep = g, c = [[236, 104, 116], [246, 214, 110], [186, 140, 222], [246, 240, 228]]; s = begin(2, .6); A = 3; T = [150, 146, 140]; bare = false; stamps = {}; rnd = rng(77 + v); for (const [x, y, k] of [[1.86, .5, 0], [1.88, 1.5, 1], [1.5, 1.88, 2], [.5, 1.86, 0]]) { contact(x, y, 5); tub(x, y, 0, c[(v + k) % 4]); }
    finish(s); g = keep; cache.set(key, s); return s;
  }
  const SITE_SZ = { caravan: [2, 1.4], tables: [3, .8], fold: [3, .8], outcrop: [2, 1], stone: [2, 1.5], mine: [3, 1.5], beacon: [2, 3.2], chest: [2, 1.2], camp: [3, 2.2], ruin: [3, 2.4], shrine: [3, 3] };
  function site(t, color, done, stage) {
    if (t === 'bridge') return bridge('x', 4, 2, stage == null ? 1 : stage); if (!SITE[t]) t = 'chest'; if (t !== 'shrine') color = null; else done = false; stage = done || t !== 'beacon' ? 0 : Math.floor((stage || 0) * 6) / 6; const key = ['site', t, color || '', done ? 1 : 0, stage].join('|'); let s = cache.get(key); if (s) { cache.delete(key); cache.set(key, s); return s; }
    const keep = g, [sz, h] = SITE_SZ[t]; s = begin(sz, h); A = 3; T = hex(color || '#96928c'); bare = false; stamps = {}; rnd = rng(strHash(t)); ground(sz, t === 'shrine' ? .32 : .42); SITE[t](!!done, color, stage); finish(s); g = keep; s.ay += sz * TH; cache.set(key, s); return s;
  }
  const ART_BUILDINGS = { get, glow, street, LAMP, rubble, site, bridge, pier, ship, bloom, sails, warm, fx: t => FX[t] || { smoke: [], flag: [] }, shadow: t => META[t] ? META[t].sh : 1, icon: (t, c, a) => get(t, c, a, { icon: 1 }), clear: () => cache.clear() };
  root.ART_BUILDINGS = ART_BUILDINGS; if (typeof module !== 'undefined') module.exports = ART_BUILDINGS;
})(typeof window !== 'undefined' ? window : globalThis);
