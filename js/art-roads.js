'use strict';
/* Roads, drawn one tile at a time as smooth ribbons so that a line of tiles never looks like a grid.
   ART_ROADS.get(mask, look) -> sprite { c, ax, ay, w, h }, anchor = the TOP corner of the tile, like a building.
   mask: which of the eight neighbours are road too, bit n for the n-th of DIR. look: 0 earth, 1 cobbles, 2 flagstones. */
(function (root) {
  const SS = 2, TW = 32, TH = 16, PAD = 12, W = TW * 2 + PAD * 2, H = TH * 2 + PAD * 2;
  const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const LOOK = [
    { edge: '#6f5334', base: '#a3814f', wide: .56 },
    { edge: '#5d554c', base: '#8d8578', wide: .6, stones: ['#a9a093', '#b9b0a2', '#9a9184', '#c4bcae', '#a39684'], n: 7, m: 7 },
    { edge: '#7a6a5c', base: '#a2917c', wide: .64, stones: ['#d6c7ab', '#cbbb9f', '#dfd2ba', '#c3b092', '#d2bfa6'], n: 3, m: 5 },
  ];
  const cache = new Map();
  const rnd = (a, b, c) => { let h = Math.imul(a + 7, 374761393) ^ Math.imul(b + 13, 668265263) ^ Math.imul(c + 3, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  function get(mask, look) {
    const key = mask * 4 + look; let s = cache.get(key); if (s) return s;
    const L = LOOK[look] || LOOK[0], c = document.createElement('canvas'); c.width = W * SS; c.height = H * SS; const g = c.getContext('2d');
    g.setTransform(TW * SS, TH * SS, -TW * SS, TH * SS, W / 2 * SS, PAD * SS); // from here on, in tiles
    const has = i => mask >> ((i + 8) % 8) & 1, on = [], full = [];
    for (let i = 0; i < 8; i++) if (has(i)) { if (i % 2 === 0) on.push(i); else if (has(i - 1) && has(i + 1)) full.push(i); else if (!has(i - 1) && !has(i + 1)) on.push(i); } // a corner counts only when the road really goes that way
    const end = i => { const d = DIR[i], k = i % 2 ? .53 : .54; return [.5 + d[0] * k, .5 + d[1] * k]; };
    const ribbon = (w, col) => {
      g.strokeStyle = g.fillStyle = col; g.lineWidth = w; g.lineJoin = 'round';
      if (on.length < 2) { g.lineCap = 'butt'; g.beginPath(); g.arc(.5, .5, w / 2, 0, 7); g.fill(); if (on.length) { const e = end(on[0]); g.beginPath(); g.moveTo(.5, .5); g.lineTo(e[0], e[1]); g.stroke(); } }
      g.lineCap = 'butt'; for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) { const p = end(on[a]), q = end(on[b]); g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(.5, .5, q[0], q[1]); g.stroke(); }
      for (const i of full) { const d = DIR[i]; g.fillRect(Math.min(.5, .5 + d[0] * .51), Math.min(.5, .5 + d[1] * .51), .51, .51); }
    };
    ribbon(L.wide, L.edge); g.globalAlpha = 1; ribbon(L.wide - .09, L.base);
    g.globalCompositeOperation = 'source-atop';
    if (L.stones) { // laid in rows, each row shifted; the pattern repeats every tile, so it runs on from one to the next
      for (let j = -L.m >> 1; j < L.m * 1.5; j++) for (let i = -L.n >> 1; i < L.n * 1.5; i++) {
        const u = ((i % L.n) + L.n) % L.n, v = ((j % L.m) + L.m) % L.m, w = 1 / L.n, h = 1 / L.m, x = (i + (v % 2) * .5) * w, y = j * h, r = rnd(u, v, look);
        g.fillStyle = L.stones[r * L.stones.length | 0]; g.globalAlpha = .92; g.beginPath(); if (look === 1) g.ellipse(x + w / 2, y + h / 2, w * .43, h * .42, 0, 0, 7); else g.rect(x + w * .05, y + h * .07, w * .9, h * .84); g.fill();
      }
    } else for (let i = 0; i < 60; i++) { g.globalAlpha = .35; g.fillStyle = rnd(i, 1, mask) < .5 ? '#c3a06c' : '#7d5f3a'; g.beginPath(); g.arc(rnd(i, 2, mask), rnd(i, 3, mask), .012 + rnd(i, 4, mask) * .03, 0, 7); g.fill(); }
    g.setTransform(SS, 0, 0, SS, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    s = { c, ax: W / 2, ay: PAD, w: W, h: H }; cache.set(key, s); return s;
  }
  root.ART_ROADS = { get, DIR, look: age => (age >= 5 ? 2 : age >= 3 ? 1 : 0) };
})(typeof window !== 'undefined' ? window : globalThis);
