'use strict';
/* Railway track and trains.
   ART_RAILS.get(mask) -> sprite { c, ax, ay, w, h } of one tile of track, anchored at the TOP corner like a road. mask: which of the eight
   neighbours it is joined to, bit n for the n-th of ART_ROADS.DIR (RAILS.joined says which).
   ART_RAILS.car(kind, color, dx, dy, load) -> sprite anchored on the rails under the middle of the car. (dx, dy) is the way it points on the map.
   kind: engine, armoured, coach or wagon. A train is an engine with a coach and a wagon behind it; GAP is the distance between two of them in tiles. */
(function (root) {
  const SS = 2, TW = 32, TH = 16, ZH = 26, PAD = 12, W = TW * 2 + PAD * 2, H = TH * 2 + PAD * 2, INK = 'rgba(34,20,16,.72)', GAP = 1.02;
  const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], cache = new Map();
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = w * SS; c.height = h * SS; return c; };
  const rnd = (a, b) => { let h = Math.imul(a + 7, 374761393) ^ Math.imul(b + 13, 668265263); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

  /* ---------- track ---------- */
  function get(mask) {
    const key = 't' + mask; let s = cache.get(key); if (s) return s; const c = make(W, H), g = c.getContext('2d'); g.setTransform(TW * SS, TH * SS, -TW * SS, TH * SS, W / 2 * SS, PAD * SS); // from here on, in tiles
    const on = []; for (let i = 0; i < 8; i++) if (mask >> i & 1) on.push(i); const end = i => [.5 + DIR[i][0] * .515, .5 + DIR[i][1] * .515], runs = [];
    if (!on.length) runs.push([[.12, .5], [.5, .5], [.88, .5]]); else if (on.length === 1) { const d = DIR[on[0]], k = d[0] && d[1] ? .22 : .32; runs.push([end(on[0]), [.5, .5], [.5 - d[0] * k, .5 - d[1] * k]]); }
    else for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) { const k = Math.min(on[b] - on[a], 8 - on[b] + on[a]); if (k > 1 || on.length === 2) runs.push([end(on[a]), [.5, .5], end(on[b])]); } // points: every way that is not a hairpin
    const at = (r, t) => { const u = 1 - t, [p, q, e] = r, x = u * u * p[0] + 2 * u * t * q[0] + t * t * e[0], y = u * u * p[1] + 2 * u * t * q[1] + t * t * e[1], a = u * (q[0] - p[0]) + t * (e[0] - q[0]), b = u * (q[1] - p[1]) + t * (e[1] - q[1]), l = Math.hypot(a, b) || 1; return [x, y, a / l, b / l]; };
    const curve = (r, off, w, col) => { g.beginPath(); for (let i = 0; i <= 14; i++) { const q = at(r, i / 14); g[i ? 'lineTo' : 'moveTo'](q[0] - q[3] * off, q[1] + q[2] * off); } g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'butt'; g.lineJoin = 'round'; g.stroke(); };
    for (const r of runs) curve(r, 0, .5, '#6d6258'); for (const r of runs) curve(r, 0, .44, '#988c7e');
    g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 70; i++) { g.globalAlpha = .5; g.fillStyle = rnd(i, mask) < .5 ? '#b9ae9e' : '#6f655a'; g.beginPath(); g.arc(rnd(i, 2), rnd(i, 3), .012 + rnd(i, 4) * .016, 0, 7); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    for (const r of runs) { const L = Math.hypot(r[0][0] - r[1][0], r[0][1] - r[1][1]) + Math.hypot(r[2][0] - r[1][0], r[2][1] - r[1][1]), n = Math.max(3, Math.round(L / .17)); for (let i = 0; i < n; i++) { const q = at(r, (i + .5) / n); for (const [w, col] of [[.085, '#3c2a20'], [.06, '#7b5a40']]) { g.beginPath(); g.moveTo(q[0] - q[3] * .19, q[1] + q[2] * .19); g.lineTo(q[0] + q[3] * .19, q[1] - q[2] * .19); g.strokeStyle = col; g.lineWidth = w; g.stroke(); } } }
    for (const r of runs) for (const o of [-.115, .115]) { curve(r, o, .058, '#2e2a30'); curve(r, o, .03, '#c3c8d0'); }
    if (on.length === 1) { const q = at(runs[0], 1); for (const [w, col] of [[.13, '#2e2226'], [.085, '#c8473a']]) { g.beginPath(); g.moveTo(q[0] - q[3] * .2, q[1] + q[2] * .2); g.lineTo(q[0] + q[3] * .2, q[1] - q[2] * .2); g.strokeStyle = col; g.lineWidth = w; g.stroke(); } } // the line ends here
    s = { c, ax: W / 2, ay: PAD, w: W, h: H }; cache.set(key, s); return s;
  }

  /* ---------- trains ---------- */
  const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const css = (c, k = 1) => `rgb(${c.map(v => Math.max(0, Math.min(255, Math.round(v * k)))).join()})`;
  function car(kind, color, dx, dy, load) {
    const a = ((Math.round(Math.atan2(dy, dx) / Math.PI * 24) % 48) + 48) % 48, key = kind + color + a + (load ? 'x' : ''); let s = cache.get(key); if (s) { cache.delete(key); cache.set(key, s); return s; }
    const w = 96, h = 84, ax = 48, ay = 56, c = make(w, h), g = c.getContext('2d'); g.scale(SS, SS); g.translate(ax, ay); g.lineJoin = 'round';
    const hx = Math.cos(a * Math.PI / 24), hy = Math.sin(a * Math.PI / 24), T = hex(color), iron = [58, 58, 70], brass = [222, 176, 84], cream = [246, 232, 200];
    const X = (u, v) => u * hx - v * hy, Y = (u, v) => u * hy + v * hx, P = (u, v, z) => { const x = X(u, v), y = Y(u, v); return [(x - y) * TW, (x + y) * TH - z * ZH]; }; // along the car, to its right, up
    const poly = (l, col, ink = 1) => { g.beginPath(); l.forEach((p, i) => { const q = P(...p); g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); g.closePath(); g.fillStyle = col; g.fill(); if (ink) { g.strokeStyle = INK; g.lineWidth = .8 * ink; g.stroke(); } };
    const lit = (nu, nv, nz = 0) => { const x = X(nu, nv), y = Y(nu, nv); return .8 + .3 * y - .16 * x + .16 * nz; }, front = hx + hy > 0 ? 1 : -1, side = X(0, 1) + Y(0, 1) > 0 ? 1 : -1; // the end and the side that face us
    const box = (u0, u1, v, z0, z1, col, top) => { const e = front > 0 ? u1 : u0, f = side * v; if (Math.abs(hx + hy) > .05) poly([[e, -v, z0], [e, v, z0], [e, v, z1], [e, -v, z1]], css(col, lit(front, 0))); if (Math.abs(hx - hy) > .05) poly([[u0, f, z0], [u1, f, z0], [u1, f, z1], [u0, f, z1]], css(col, lit(0, side))); if (top) poly([[u0, -v, z1], [u1, -v, z1], [u1, v, z1], [u0, v, z1]], css(top)); };
    const barrel = (u0, u1, r, zc, col) => { const N = 14, at = (u, i) => [u, Math.cos(i / N * 2 * Math.PI) * r, zc + Math.sin(i / N * 2 * Math.PI) * r * 1.2]; for (let i = 0; i < N; i++) { const m = (i + .5) / N * 2 * Math.PI, nv = Math.cos(m), nz = Math.sin(m); if ((X(0, nv) + Y(0, nv)) * .7 + nz * .75 <= -.05) continue; const k = .52 + .5 * Math.max(0, nz) + .22 * (Y(0, nv) - .4 * X(0, nv)); const l = [at(u0, i), at(u1, i), at(u1, i + 1), at(u0, i + 1)]; poly(l, css(col, k), 0); g.strokeStyle = css(col, k); g.lineWidth = .7; g.stroke(); } const e = front > 0 ? u1 : u0; poly(Array.from({ length: N }, (_, i) => at(e, i)), css(col, .85 * lit(front, 0)), 1); };
    const dot = (u, v, z, r, col, ink = 1) => { const p = P(u, v, z); g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fillStyle = col; g.fill(); if (ink) { g.strokeStyle = INK; g.lineWidth = .8; g.stroke(); } };
    const post = (u, z0, z1, r, col) => { const p = P(u, 0, z0), q = P(u, 0, z1), d = g.createLinearGradient(p[0] - r, 0, p[0] + r, 0); d.addColorStop(0, css(col, 1.35)); d.addColorStop(1, css(col, .6)); g.fillStyle = d; g.fillRect(q[0] - r, q[1], r * 2, p[1] - q[1]); g.strokeStyle = INK; g.lineWidth = .8; g.strokeRect(q[0] - r, q[1], r * 2, p[1] - q[1]); };
    const wheels = (L, r) => { for (const u of L) { const q = []; for (let i = 0; i < 12; i++) q.push([u + Math.cos(i * Math.PI / 6) * r, side * .15, .1 + r * .7 + Math.sin(i * Math.PI / 6) * r * 1.2]); poly(q, '#3a3038', 1); dot(u, side * .155, .1 + r * .7, 1.1, css(brass, .9), 0); } };
    const pane = (u0, u1, z0, z1, col = '#ffe2a0') => { if (Math.abs(hx - hy) > .12) poly([[u0, side * .192, z0], [u1, side * .192, z0], [u1, side * .192, z1], [u0, side * .192, z1]], col, .7); };
    const sh = [[-.5, -.2, 0], [.5, -.2, 0], [.5, .2, 0], [-.5, .2, 0]].map(q => P(...q)); g.beginPath(); sh.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] + 3, p[1] + 1)); g.closePath(); g.fillStyle = 'rgba(34,20,24,.34)'; g.fill();
    if (kind === 'engine' || kind === 'armoured') {
      const steel = kind === 'armoured', body = steel ? [104, 112, 122] : mix(T, [30, 50, 44], .35); box(-.46, .46, .15, .12, .22, iron, iron); wheels([-.3, -.08, .14], .115); wheels([.34], .075);
      const boiler = () => { if (steel) { box(-.06, .42, .17, .2, .56, body, mix(body, cream, .2)); for (const u of [.02, .16, .3]) pane(u, u + .07, .36, .44, '#2a2228'); } else { barrel(-.06, .42, .145, .4, body); for (const u of [.06, .24]) { const q = []; for (let i = 0; i <= 8; i++) { const m = (i / 8 - .08) * Math.PI * side; q.push(P(u, Math.cos(i / 8 * Math.PI) * .15 * side, .4 + Math.sin(i / 8 * Math.PI) * .182)); } g.beginPath(); q.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.strokeStyle = css(brass); g.lineWidth = 1.5; g.stroke(); } } post(.32, .54, .86, 3.1, iron); post(.32, .84, .92, 4.4, brass); dot(.12, 0, .62, 3.4, css(brass)); if (front > 0) { dot(.45, 0, .62, 2.6, '#fff0b0'); box(.44, .49, .17, .14, .22, [196, 62, 50], [220, 90, 74]); } };
      const cab = () => { box(-.46, -.06, .19, .2, .7, T, 0); pane(-.34, -.16, .46, .62); if (front < 0 && Math.abs(hx + hy) > .1) poly([[-.462, -.1, .44], [-.462, .1, .44], [-.462, .1, .62], [-.462, -.1, .62]], '#4a2c22', .7); box(-.5, -.02, .23, .7, .75, iron, [84, 84, 98]); };
      if (front > 0) { cab(); boiler(); } else { boiler(); cab(); }
    } else if (kind === 'coach') {
      box(-.44, .44, .14, .12, .2, iron, iron); wheels([-.3, .3], .085); box(-.45, .45, .19, .2, .64, T, 0); if (Math.abs(hx - hy) > .05) poly([[-.45, side * .191, .42], [.45, side * .191, .42], [.45, side * .191, .62], [-.45, side * .191, .62]], css(cream, lit(0, side)), .6); for (let i = 0; i < 5; i++) pane(-.4 + i * .17, -.29 + i * .17, .46, .59); if (Math.abs(hx + hy) > .12) { const e = front * .452; poly([[e, -.06, .24], [e, .06, .24], [e, .06, .58], [e, -.06, .58]], '#6a4030', .7); }
      box(-.49, .49, .22, .64, .69, [96, 88, 92], [128, 120, 122]); box(-.38, .38, .1, .69, .76, [150, 140, 136], [176, 166, 160]);
    } else {
      box(-.44, .44, .14, .12, .2, iron, iron); wheels([-.3, .3], .085); box(-.45, .45, .19, .2, .27, [150, 104, 64], [120, 82, 52]);
      if (load) { const L = []; for (let i = 0; i < 3; i++) for (const v of [-.09, .09]) L.push([-.29 + i * .29, v]); L.sort((p, q) => X(...p) + Y(...p) - X(...q) - Y(...q)); for (const [u, v] of L) { const k = .115, b = .082, z = .27 + (u ? .24 : .3), e = u + front * k, f = v + side * b, col = u ? [204, 154, 96] : [184, 132, 80]; poly([[e, v - b, .27], [e, v + b, .27], [e, v + b, z], [e, v - b, z]], css(col, lit(front, 0))); poly([[u - k, f, .27], [u + k, f, .27], [u + k, f, z], [u - k, f, z]], css(col, lit(0, side))); poly([[u - k, v - b, z], [u + k, v - b, z], [u + k, v + b, z], [u - k, v + b, z]], css(col, 1.16)); } }
      if (Math.abs(hx - hy) > .05) poly([[-.45, side * .19, .2], [.45, side * .19, .2], [.45, side * .19, .4], [-.45, side * .19, .4]], css([168, 118, 72], lit(0, side))); if (Math.abs(hx + hy) > .05) poly([[front * .45, -.19, .2], [front * .45, .19, .2], [front * .45, .19, .4], [front * .45, -.19, .4]], css([168, 118, 72], lit(front, 0)));
    }
    s = { c, ax, ay, w, h }; cache.set(key, s); if (cache.size > 520) for (const k of cache.keys()) if (k[0] !== 't') { cache.delete(k); break; } return s;
  }
  root.ART_RAILS = { get, car, GAP };
})(typeof window !== 'undefined' ? window : globalThis);
