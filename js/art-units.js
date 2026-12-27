'use strict';
/* ART_UNITS: every unit is posed as a small 3D figure (f = forward, r = its right hand side, u = up, in
   logical px), projected with the game's iso camera and painted back to front with soft outlines.
   All 8 directions, handedness and light therefore stay consistent without mirroring. */
(function (root) {
  const SS = 2, OUT = 'rgba(40,22,14,.62)', LW = 1.3, PI = Math.PI, RAD = PI / 180;
  const sin = Math.sin, cos = Math.cos, hyp = Math.hypot, max = Math.max, min = Math.min;

  // ---------- colour ----------
  const rgbC = new Map(), toneC = new Map();
  function rgb(h) {
    let c = rgbC.get(h);
    if (!c) {
      let s = h.slice(1); if (s.length === 3) s = s.replace(/./g, '$&$&');
      const n = parseInt(s, 16); c = [n >> 16 & 255, n >> 8 & 255, n & 255]; rgbC.set(h, c);
    }
    return c;
  }
  // s > 0 moves toward warm light, s < 0 toward plum shadow
  function tone(h, s) {
    const q = Math.round(s * 20), k = h + q;
    let v = toneC.get(k);
    if (!v) {
      const a = rgb(h), b = s > 0 ? [255, 240, 206] : [38, 16, 34], t = min(1, Math.abs(q) / 20);
      v = '#' + a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, '0')).join('');
      toneC.set(k, v);
    }
    return v;
  }

  // ---------- scene ----------
  let C = 1, S = 0, parts = [], xf = null, lying = false, bx0, by0, bx1, by1;
  function begin(dir) {
    const a = dir * PI / 4; C = cos(a); S = sin(a);
    parts = []; xf = null; lying = false; bx0 = by0 = 1e9; bx1 = by1 = -1e9;
  }
  function P(f, r, u) {
    if (xf) { const q = xf(f, r, u); f = q[0]; r = q[1]; u = q[2]; }
    const gy = f * S + r * C;
    return { x: f * C - r * S, y: gy * .5 - u, d: gy * .87 + u * .58 };
  }
  const V = a => P(a[0], a[1], a[2]);
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function norm(a) { const l = hyp(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function ext(x, y, p) { if (x - p < bx0) bx0 = x - p; if (y - p < by0) by0 = y - p; if (x + p > bx1) bx1 = x + p; if (y + p > by1) by1 = y + p; }
  const put = (d, fn) => parts.push({ d, fn, i: parts.length });

  function grad(g, x0, y0, x1, y1, col, k = 1) {
    const l = g.createLinearGradient(x0, y0, x1, y1);
    l.addColorStop(0, tone(col, .3 * k)); l.addColorStop(.42, col); l.addColorStop(1, tone(col, -.42 * k));
    return l;
  }
  const line = (g, w = LW) => { g.strokeStyle = OUT; g.lineWidth = w; g.lineJoin = 'bevel'; };

  // one closed contour per segment (all wound the same way), radii grown by e for the outline
  function capsules(g, q, rs, e) {
    g.beginPath(); let any = 0;
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1], b = q[i], ra = rs[i - 1] + e, rb = rs[i] + e, dx = b.x - a.x, dy = b.y - a.y, L = hyp(dx, dy);
      if (L <= Math.abs(ra - rb) + .05) { const c = ra > rb ? a : b, r = max(ra, rb); g.moveTo(c.x + r, c.y); g.arc(c.x, c.y, r, 0, 2 * PI); any = 1; continue; }
      const t = Math.atan2(dy, dx), k = Math.acos((ra - rb) / L);
      g.moveTo(b.x + cos(t - k) * rb, b.y + sin(t - k) * rb); g.arc(b.x, b.y, rb, t - k, t + k); g.arc(a.x, a.y, ra, t + k, t - k + 2 * PI); g.closePath(); any = 1;
    }
    if (!any) { g.moveTo(q[0].x + rs[0] + e, q[0].y); g.arc(q[0].x, q[0].y, rs[0] + e, 0, 2 * PI); }
  }
  // chain of balls joined into one smooth limb / body
  function tube(pts, rs, col, bias = 0, o) {
    const q = pts.map(V), n = q.length; let d = 0, rm = 0;
    for (let i = 0; i < n; i++) { d += q[i].d; rm = max(rm, rs[i]); ext(q[i].x, q[i].y, rs[i] + .8); }
    d = (o && o.d !== undefined ? o.d : d / n) + bias;
    put(d, g => {
      if (o && o.noline && n === 2 && rs[0] === rs[1] && rm < .8) { // thin detail line
        g.strokeStyle = col; g.lineWidth = rm * 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(q[0].x, q[0].y); g.lineTo(q[1].x, q[1].y); g.stroke(); return;
      }
      if (!(o && o.noline)) { g.fillStyle = OUT; capsules(g, q, rs, (o && o.lw || LW) / 2); g.fill(); }
      const a = q[0], b = q[n - 1]; let nx = -.75, ny = -.66; const L = hyp(b.x - a.x, b.y - a.y);
      if (L > rm * 1.5) { nx = -(b.y - a.y) / L; ny = (b.x - a.x) / L; if (nx * -.75 + ny * -.66 < 0) { nx = -nx; ny = -ny; } }
      const m = q[n >> 1], mx = n === 2 ? (a.x + b.x) / 2 : m.x, my = n === 2 ? (a.y + b.y) / 2 : m.y;
      g.fillStyle = rm < 1.1 ? col : grad(g, mx + nx * rm, my + ny * rm, mx - nx * rm, my - ny * rm, col); capsules(g, q, rs, 0); g.fill();
    });
  }
  const ball = (c, r, col, bias, o) => tube([c], [r], col, bias, o);
  const stick = (a, b, r, col, bias, o) => tube([a, b], [r, r], col, bias, o);

  const ringOf = (w, d) => [hyp(w * S, d * C), .5 * hyp(w * C, d * S)];
  // upright turned shape: rings [f,r,u,halfWidth,halfDepth] listed from the bottom up
  function loft(rings, col, bias = 0) {
    if (lying) return tube(rings.map(q => [q[0], q[1], q[2]]), rings.map(q => max(.4, (q[3] + q[4]) / 2)), col, bias);
    const q = rings.map(k => { const p = P(k[0], k[1], k[2]), h = ringOf(k[3], k[4]); p.hx = h[0]; p.hy = h[1]; ext(p.x, p.y, max(h[0], h[1]) + .8); return p; });
    const n = q.length; let d = 0; q.forEach(p => d += p.d / n);
    put(d + bias, g => {
      const p = new Path2D(), b = q[0], t = q[n - 1];
      p.moveTo(b.x + b.hx, b.y); p.ellipse(b.x, b.y, b.hx, b.hy, 0, 0, PI);
      for (let i = 1; i < n; i++) p.lineTo(q[i].x - q[i].hx, q[i].y);
      p.ellipse(t.x, t.y, t.hx, t.hy, 0, PI, 2 * PI);
      for (let i = n - 2; i >= 0; i--) p.lineTo(q[i].x + q[i].hx, q[i].y);
      p.closePath(); line(g); g.stroke(p);
      let x0 = 1e9, x1 = -1e9; q.forEach(k => { x0 = min(x0, k.x - k.hx); x1 = max(x1, k.x + k.hx); });
      g.fillStyle = grad(g, x0, t.y, x1, t.y + (b.y - t.y) * .45, col); g.fill(p);
    });
  }
  // viewer-side half ring: belts, hems, helmet rims
  function band(f, r, u, w, d, lw, col, bias = 0) {
    if (lying) return;
    const p = P(f, r, u), h = ringOf(w, d);
    ext(p.x, p.y, h[0] + lw);
    put(p.d + bias, g => {
      g.strokeStyle = grad(g, p.x - h[0], 0, p.x + h[0], 0, col); g.lineWidth = lw; g.lineCap = 'butt';
      g.beginPath(); g.ellipse(p.x, p.y, h[0], h[1], 0, 0, PI); g.stroke();
    });
  }
  function poly(pts, col, bias = 0, o = {}) {
    const q = pts.map(V); let d = 0; q.forEach(p => { d += p.d / q.length; ext(p.x, p.y, .8); });
    put((o.d !== undefined ? o.d : d) + bias, g => {
      const p = new Path2D(); q.forEach((k, i) => i ? p.lineTo(k.x, k.y) : p.moveTo(k.x, k.y)); p.closePath();
      if (!o.noline) { line(g, o.lw || LW); g.stroke(p); }
      if (o.flat) g.fillStyle = col;
      else { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; q.forEach(k => { x0 = min(x0, k.x); x1 = max(x1, k.x); y0 = min(y0, k.y); y1 = max(y1, k.y); }); g.fillStyle = grad(g, x0, y0, x1, y1 + .01, col, .8); }
      g.fill(p);
    });
  }
  function dots(list, bias) { // [f,r,u,rad,col]
    list.forEach(k => { const p = P(k[0], k[1], k[2]); ext(p.x, p.y, k[3]); put(p.d + bias, g => { g.fillStyle = k[4]; g.beginPath(); g.arc(p.x, p.y, k[3], 0, 2 * PI); g.fill(); }); });
  }
  const facesUs = pts => { const q = pts.map(V); let a = 0; for (let i = 0; i < q.length; i++) { const b = q[(i + 1) % q.length]; a += q[i].x * b.y - b.x * q[i].y; } return a; };
  // box with 8 corners: bottom ring b (4), top ring t (4), shaded per face
  function solid(b, t, col, bias = 0, o = {}) {
    const c = [0, 0, 0]; b.concat(t).forEach(p => { c[0] += p[0] / 8; c[1] += p[1] / 8; c[2] += p[2] / 8; });
    const d = (o.d !== undefined ? o.d : V(c).d) + bias, cp = V(c);
    const fs = [[t[0], t[1], t[2], t[3]]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; fs.push([b[j], b[i], t[i], t[j]]); }
    const vis = [], up = [];
    fs.forEach((fc, i) => {
      const m = [0, 0, 0]; fc.forEach(p => { m[0] += p[0] / 4; m[1] += p[1] / 4; m[2] += p[2] / 4; });
      const q = V(m); if (q.d <= cp.d + .02) return;
      const l = hyp(q.x - cp.x, (q.y - cp.y)) || 1, s = i ? -.34 * (q.x - cp.x) / l - .06 : .2;
      vis.push([fc.map(V), tone(col, s), q.d]);
    });
    vis.sort((a, b2) => a[2] - b2[2]);
    vis.forEach(v => v[0].forEach(p => ext(p.x, p.y, .8)));
    put(d, g => {
      const ps = vis.map(v => { const p = new Path2D(); v[0].forEach((k, i) => i ? p.lineTo(k.x, k.y) : p.moveTo(k.x, k.y)); p.closePath(); return p; });
      line(g); ps.forEach(p => g.stroke(p));
      ps.forEach((p, i) => { g.fillStyle = vis[i][1]; g.fill(p); });
    });
  }
  const quad = (f0, f1, r0, r1, u) => [[f0, r0, u], [f1, r0, u], [f1, r1, u], [f0, r1, u]];
  const box = (f0, f1, r0, r1, u0, u1, col, bias, o) => solid(quad(f0, f1, r0, r1, u0), quad(f0, f1, r0, r1, u1), col, bias, o);

  function circle3(c, n, R, k = 18) {
    n = norm(n); let a = Math.abs(n[2]) > .9 ? [1, 0, 0] : norm([-n[1], n[0], 0]);
    const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], o = [];
    for (let i = 0; i < k; i++) { const t = i / k * 2 * PI; o.push(add(add(c, a, cos(t) * R), b, sin(t) * R)); }
    return o;
  }
  function shield(c, n, R, col, age, bias = 0) {
    n = norm(n);
    const front = V(add(c, n)).d > V(c).d, D = V(c).d + bias;
    const rim = age >= 3 ? '#c9ccd0' : age === 2 ? '#8d8f94' : '#7a5232';
    poly(circle3(add(c, n, front ? -.8 : .8), n, R), tone(rim, -.4), 0, { d: D });
    poly(circle3(c, n, R), front ? rim : '#7b5535', .01, { d: D, noline: 1 });
    if (front) {
      poly(circle3(add(c, n, .3), n, R - .9), col, .02, { d: D, noline: 1 });
      if (age >= 2) { // painted cross bars
        const pts = circle3(add(c, n, .4), n, R - 1, 16), w = tone(col, .72);
        [[7, 9, 15, 1]].forEach(k => poly(k.map(i => lerp3(pts[i], pts[(i + 8) % 16], .02)), w, .03, { d: D, noline: 1, flat: 1 }));
      }
      ball(add(c, n, .9), age >= 3 ? 1.35 : 1.15, age === 1 ? '#a9794a' : '#dfe3e6', 0, { d: D + .05, lw: .7 });
    } else { const p = circle3(c, n, R - 1, 8); stick(p[0], p[4], .45, '#4d3220', 0, { d: D + .02, noline: 1 }); }
  }

  function ik(a, b, l1, l2, bend) {
    let v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = hyp(v[0], v[1], v[2]) || .01; const n = norm(v);
    if (L > l1 + l2 - .05) { L = l1 + l2 - .05; b = add(a, n, L); }
    const x = (L * L + l1 * l1 - l2 * l2) / (2 * L), h = Math.sqrt(max(0, l1 * l1 - x * x)), k = bend[0] * n[0] + bend[1] * n[1] + bend[2] * n[2];
    const m = norm([bend[0] - n[0] * k, bend[1] - n[1] * k, bend[2] - n[2] * k]);
    return [a, add(add(a, n, x), m, h), b];
  }

  // ---------- palettes ----------
  const STEEL = '#b9c2ca', BRIGHT = '#dde4e8', MAIL = '#8b939b', WOOD = '#8a5c34', DWOOD = '#694325', LEATHER = '#7a4e2c', CREAM = '#e9dbb8', BRASS = '#d9a441', DARK = '#3b2a22';
  const OUTC = '#4a2c18', SKINS = ['#e8b48a', '#f0c39c', '#c98d62', '#dca57a'], HAIRS = ['#6b4022', '#a8602a', '#33231c', '#c79a4c'];

  // ---------- weapons (h = hand, w = shaft direction, e = edge / swing direction) ----------
  const edgeOf = w => { const l = hyp(w[0], w[2]) || 1; return [w[2] / l, 0, -w[0] / l]; };
  function sword(h, w, len, age, big) {
    const D = V(h).d + .5, e = edgeOf(w), wd = big ? 1.05 : .85, g = big ? 2.8 : 1.9;
    stick(add(h, w, big ? -3.6 : -1.5), add(h, w, 1.2), .55, LEATHER, 0, { d: D });
    ball(add(h, w, big ? -3.9 : -1.8), .8, age >= 3 ? BRASS : STEEL, 0, { d: D + .01, lw: .8 });
    tube([add(h, w, 1.4), add(h, w, len - 2), add(h, w, len)], [wd, wd * .85, .15], age === 1 ? '#c3c8ca' : BRIGHT, 0, { d: D + .02 });
    stick(add(h, w, 2), add(h, w, len - 2.5), .22, '#8894a0', 0, { d: D + .03, noline: 1 });
    stick(add(add(h, w, 1.3), e, -g), add(add(h, w, 1.3), e, g), .55, age >= 3 ? BRASS : '#77706a', 0, { d: D + .04, lw: .9 });
  }
  function tool(kind, h, w, back, fwd) {
    const D = V(h).d + .5, e = edgeOf(w), t = add(h, w, fwd), q = (a, b) => add(add(t, w, a), e, b);
    stick(add(h, w, -back), add(t, w, .8), .6, '#9b6b3c', 0, { d: D });
    if (kind === 'axe') poly([q(-1.1, .3), q(-2, 3.6), q(1.6, 3.8), q(.7, .3), q(.6, -1), q(-.9, -1)], BRIGHT, 0, { d: D + .02 });
    else if (kind === 'pick') tube([q(-1.7, -4.6), q(-.2, -2), q(.1, 0), q(-.2, 2), q(-1.7, 4.6)], [.2, .75, .95, .75, .2], '#a9b2ba', 0, { d: D + .02 });
    else if (kind === 'hoe') { poly([q(.5, 0), q(-1.6, 3.4), q(-3, 2.8), q(-.9, -.4)], '#a9b2ba', 0, { d: D + .02 }); }
    else tube([q(0, -1.7), q(0, 1.9)], [1.35, 1.35], '#9aa2a9', 0, { d: D + .02 });
  }

  // ---------- people ----------
  // o: bob, hip, lean, fL/fR feet [f,u], hL/hR hands [f,r,u], seat, st: style
  function person(o) {
    const s = o.s, b = o.bob || 0, hip = (o.hip || 10.4) + b, ln = o.lean || 0, tw = o.twist || 0;
    const top = hip + 8.2 * cos(ln), tf = 8.2 * sin(ln), base = o.f0 || 0;
    const at = (k, f = 0) => [base + tf * k + f, 0, hip + (top - hip) * k];
    // legs
    [-1, 1].forEach(sd => {
      const ft = sd < 0 ? o.fL : o.fR, legs = s.legs;
      if (o.seat) {
        const k = [base, sd * 3, hip], kn = [base + 3.8, sd * 5, hip - 2.8], fo = [base + 1.8, sd * 5.7, hip - 8.4];
        tube([k, kn], [2.1, 1.75], legs, 3.4); tube([kn, fo], [1.65, 1.25], s.boot, 3.5); tube([fo, add(fo, [2.4, 0, 0])], [1.2, .95], s.boot, 3.6);
      } else {
        const foot = [ft[0], sd * (1.9 + (ft[2] || 0)), 1.1 + ft[1]], k = ik([base, sd * 1.8, hip], add(foot, [0, 0, .5]), 5.1, 5.1, [1, 0, .1]);
        tube([k[0], k[1]], [1.95, 1.6], legs); tube([k[1], k[2]], [1.6, 1.15], s.shin || s.boot, .1);
        if (s.knee) ball(k[1], 1.35, s.knee, .8, { lw: .8 });
        tube([add(k[2], [-.4, 0, -.3]), add(k[2], [2, 0, -.5])], [1.25, 1], s.boot, .2);
      }
    });
    // skirt + torso
    const hem = o.seat ? hip - 1.4 : hip - (s.skirt || 2.6), sway = o.sway || 0, bulk = s.bulk || 1;
    loft([[base - sway * .5, 0, hem, (s.hemW || 4.1) * bulk, (s.hemD || 3.3) * bulk], [...at(.2).slice(0, 3), 3.3 * bulk, 2.6 * bulk], [...at(.72), 4.3 * bulk, 3 * bulk], [...at(.98), 3.5 * bulk, 2.4 * bulk], [...at(1.1), 1.7, 1.5]], s.torso);
    if (s.under) band(base - sway * .5, 0, hem + .1, (s.hemW || 4.1) * bulk, (s.hemD || 3.3) * bulk, 1.3, s.under, 3.4);
    band(...at(.22), 3.45 * bulk, 2.7 * bulk, 1.3, s.belt || LEATHER, 1.5);
    if (s.apron && C * 0 + S > -.2) poly([at(.18, 2.7), 0, 0, 0].length ? [add(at(.2, 2.8), [0, -2.1, 0]), add(at(.2, 2.8), [0, 2.1, 0]), [base + 3.5, 2.6, hem + 1], [base + 3.5, -2.6, hem + 1]] : [], s.apron, 1.6, { lw: .7 });
    if (s.emblem) { // chest device and bright tabard edge
      const e = s.emblem, m = .62;
      if (S > -.1) { const c = at(m, 3 * bulk); poly([add(c, [0, 0, 1.7]), add(c, [0, 1.3, 0]), add(c, [0, 0, -1.7]), add(c, [0, -1.3, 0])], e, 2.6, { flat: 1, noline: 1 }); }
    }
    if (s.breast) loft([[...at(.36), 3.6 * bulk, 2.9 * bulk], [...at(.7), 4.4 * bulk, 3.2 * bulk], [...at(.98), 3.4 * bulk, 2.3 * bulk]], s.breast, .4);
    if (s.mantle) {
      loft([[...at(.52), 5.4, 4.2], [...at(.8), 4.9, 3.6], [...at(1.02), 3, 2.4], [...at(1.12), 2.1, 1.9]], s.mantle, 2.4); band(...at(.53), 5.4, 4.2, .9, s.mtrim, 3.9);
      if (S > .1) { const c = at(.86, 3.7); ball(c, .85, s.mtrim, 3, { lw: .7 }); }
    }
    if (s.satchel && !lying) { const c = [base - .4, -4.7, hip - .6 + sway * .2], r = c[1]; box(c[0] - 2.2, c[0] + 2.2, r - 1.3, r + .9, c[2] - 2.2, c[2] + 1.6, '#8f5f34', 1.2); box(c[0] - 2.3, c[0] + 2.3, r - 1.5, r + .9, c[2] + .1, c[2] + 1.8, '#a9743f', 1.3); if (C < -.1) ball([c[0], r - 1.6, c[2] + .1], .55, BRASS, 2.5, { noline: 1 }); }
    if (s.sash) stick(at(.95, 1.5).map((x, i) => i === 1 ? 3 : x), at(.3, 2.5).map((x, i) => i === 1 ? -2.8 : x), .7, s.sash, 1.5, { lw: .6 });
    if (s.cape) {
      const w = o.flut || 0, cl = s.capeLen || 12;
      const a = at(1, -1.6), z = max(2, hip - (cl - 8));
      const cw = s.capeW || 1, cp = [[a[0], -3.7, a[2]], [a[0], 3.7, a[2]], [base - 4.6 - w, 4.9 * cw, (a[2] + z) / 2], [base - 5.4 - w * 1.8, 4.6 * cw, z], [base - 6 - w * 2.2, 0, z - .8], [base - 5.4 - w * 1.8, -4.6 * cw, z], [base - 4.6 - w, -4.9 * cw, (a[2] + z) / 2]];
      poly(cp, s.cape, .6);
      if (s.capeTrim) { const d = parts[parts.length - 1].d; [[3, 4], [4, 5]].forEach(k => stick(cp[k[0]], cp[k[1]], .55, s.capeTrim, .01, { d, noline: 1 })); }
      if (S < -.1) [-1.7, 1.7].forEach(r => stick([a[0] - .6, r * .8, a[2] - 2], [base - 5.8 - w * 2, r * 1.4, z + .6], .3, tone(s.cape, -.4), 1.6, { noline: 1 }));
    }
    if (s.quiver) {
      const q0 = at(.35, -3.4), q1 = at(1.12, -3.7); q0[1] = -1; q1[1] = 2.6;
      tube([q0, q1], [1.3, 1.6], LEATHER, .5);
      [[-.5, -.6], [.5, .3], [0, .9]].forEach(k => { const e = add(q1, [k[0], k[1] + .8, 2.6]); stick(add(q1, [k[0] * .5, k[1] * .5, 0]), e, .28, '#e7d7b0', .6, { lw: .8 }); ball(e, .75, s.fletch || CREAM, .7, { lw: .6 }); });
    }
    // head
    const nk = at(1.1), hd = [base + tf * 1.12 + sin(ln) * 3.2 + .3, 0, top + 4.5], R = 3.25;
    stick(nk, hd, 1.4, s.skin, -.6, { noline: 1 });
    const H = (f, r, u) => [hd[0] + f, r, hd[2] + u];
    if (s.hair) { ball(H(-1.25, 0, .5), R + .1, s.hair, -.4); if (!s.hat || s.hat === 'crown') loft([[hd[0] - .7, 0, hd[2] + 1.5, 3.15, 3.15], [hd[0] - .8, 0, hd[2] + 2.8, 2.4, 2.4], [hd[0] - .8, 0, hd[2] + 3.6, .9, .9]], s.hair, 1); if (s.bun) ball(H(-3.5, 0, 1.2), 1.7, s.hair, .2); if (s.long) tube([H(-1.6, 0, 0), H(-2.4, 0, -4.5)], [2.7, 1.6], s.hair, 0); }
    ball(hd, R, s.skin, s.hair || s.coif ? .05 : 0);
    if (!lying && S > -.3 && !s.closed) {
      const ey = [-1.25, 1.25].filter(r => (2.9 * S + r * C) > .4);
      dots(ey.map(r => [hd[0] + 2.85, r, hd[2] + .25, .48, '#2b1a16']), 4);
      if (S > -.1) dots([[hd[0] + 3.1, 0, hd[2] - .75, .5, tone(s.skin, -.25)]], 4);
    }
    if (s.beard) tube([H(1.4, -1.2, -1.7), H(1.7, 0, -2.6), H(1.4, 1.2, -1.7)], [1.15, 1.4, 1.15], s.beard, 1, { lw: .6 });
    if (s.coif) { ball(H(-1.3, 0, .1), R + .35, s.coif, -.4); loft([[hd[0] - .3, 0, hd[2] - 4.6, 3.9, 3.2], [hd[0] - .2, 0, hd[2] - 2.1, 2.6, 2.6]], s.coif, -1.5); }
    hat(s, H, R);
    // arms
    [-1, 1].forEach(sd => {
      const hnd = sd < 0 ? o.hL : o.hR, sh = [base + tf * .92 + tw * sd * -3.2, sd * (4.1 * bulk) * (1 - Math.abs(tw) * .25), hip + (top - hip) * .9];
      const k = ik(sh, hnd, 4.7, 4.7, [-.85, sd * .4, -.6]);
      tube([k[0], k[1]], [1.75 * (s.armW || 1), 1.45 * (s.armW || 1)], s.arm, 1); tube([k[1], k[2]], [1.35, 1.1], s.fore || s.arm, 1.05);
      ball(k[2], 1.25, s.glove || s.skin, 1.3, { lw: .9 });
      if (s.pauldron) ball(add(sh, [0, sd * .3, .5]), 2.3, s.pauldron, 2.2);
    });
  }
  function crown(f, u, R) {
    if (lying) return; band(f, 0, u, R, R, 1.7, OUTC, 2.9); band(f, 0, u, R, R, 1.1, '#f0c04a', 3);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4, c = [f + cos(a) * R, sin(a) * R, u + .3]; tube([c, add(c, [0, 0, 1.9])], [.9, .3], '#f0c04a', c[0] * 0 + 1.6, { lw: .8 }); if (V(c).d > V([f, 0, u]).d) dots([[c[0], c[1], u - .1, .42, i % 4 ? '#fff0c0' : '#c9302c']], 3.6); }
  }
  function hat(s, H, R) {
    const c = H(0, 0, 0), f = c[0], u = c[2], dome = (lo, w, h, col, tip = .5, b = 1.2) => loft([[f, 0, u + lo, w, w], [f - .1, 0, u + lo + h * .45, w * .93, w * .93], [f - .2, 0, u + lo + h * .8, w * .62, w * .62], [f - .3, 0, u + lo + h, tip, tip]], col, b);
    switch (s.hat) {
      case 'straw': loft([[f - .5, 0, u + 2, 5, 5], [f - .5, 0, u + 2.5, 4.5, 4.5]], '#dcb566', 1.2); loft([[f - .5, 0, u + 2.4, 3, 3], [f - .6, 0, u + 4.3, 2.5, 2.5], [f - .6, 0, u + 4.8, 1.4, 1.4]], '#e8c67c', 1.6); band(f - .5, 0, u + 2.8, 3.05, 3.05, 1.1, s.trim, 2.6); break;
      case 'hood': ball(H(-1.4, 0, .4), R + .5, s.hood, -.4); loft([[f - .2, 0, u - 4.6, 4.1, 3.4], [f - .2, 0, u - 2, 2.7, 2.7]], s.hood, -1.4); dome(1.9, 3.6, 2.5, s.hood, .6); tube([H(-2.6, 0, 3), H(-5, 0, 2)], [1.6, .5], s.hood, .3); break;
      case 'scarf': ball(H(-1.3, 0, .4), R + .4, s.hood, -.4); dome(1.8, 3.5, 2.2, s.hood, .8); tube([H(-3, 0, -1), H(-4, 0, -4)], [1.5, .7], s.hood, .2); break;
      case 'cap': dome(1.5, 3.6, 2.8, s.metal, .6); band(f, 0, u + 1.6, 3.7, 3.7, 1.1, tone(s.metal, -.35), 2.2); break;
      case 'nasal': dome(1.5, 3.65, 3.7, s.metal, .3); band(f, 0, u + 1.6, 3.75, 3.75, 1.2, s.rim || tone(s.metal, -.3), 2.4); if (S > -.1) stick(H(3.6, 0, 1.2), H(3.7, 0, -1), .5, s.metal, 4.5, { lw: .7 }); break;
      case 'kettle': loft([[f - .2, 0, u + 1.5, 4.7, 4.7], [f - .2, 0, u + 2.1, 3.7, 3.7]], s.metal, 1.2); dome(1.9, 3.5, 3, s.metal, .5, 1.5); band(f, 0, u + 2.3, 3.55, 3.55, .9, s.rim || tone(s.metal, -.35), 2.8); break;
      case 'crown': crown(f - .3, u + 2.3, 3.35); break;
      case 'tricorne': { // low crown, brim folded up on three sides
        const K = s.felt || '#2e2630', T = s.lace || CREAM, pt = (a, r, h) => [f - .3 + cos(a) * r, sin(a) * r, u + h], A = [0, 2.2, -2.2];
        if (lying) { dome(1.6, 3.8, 2.6, K, .8); break; }
        loft([[f - .3, 0, u + 1.7, 3.6, 3.6], [f - .3, 0, u + 3.9, 3, 3], [f - .3, 0, u + 4.7, 1.6, 1.6]], K, 1.3);
        [[0, 1], [1, 2], [2, 0]].forEach(([i, j]) => {
          const a = A[i], b = A[j], m = i === 1 ? PI : (a + b) / 2, L = pt(a, 6, 2.6), R2 = pt(b, 6, 2.6), M = pt(m, 3.9, 5), d = V(pt(m, 3.4, 3)).d > V(pt(0, 0, 3)).d ? 3 : -.6;
          poly([L, pt(m, 3.5, 1.5), R2, pt(b, 4.6, 4), M, pt(a, 4.6, 4)], K, d); [[L, pt(a, 4.6, 4)], [pt(a, 4.6, 4), M], [M, pt(b, 4.6, 4)], [pt(b, 4.6, 4), R2]].forEach(e => stick(e[0], e[1], .42, T, d + .4, { noline: 1 }));
        });
        break;
      }
      case 'round': loft([[f - .3, 0, u + 1.8, 5.2, 5.2], [f - .3, 0, u + 2.4, 4.8, 4.8]], s.felt, 1.2); loft([[f - .3, 0, u + 2.3, 3.2, 3.2], [f - .4, 0, u + 5, 2.9, 2.9], [f - .4, 0, u + 5.5, 2, 2]], s.felt, 1.6); band(f - .3, 0, u + 2.9, 3.25, 3.25, 1.1, s.lace || s.trim, 2.7); break;
      case 'bearskin': loft([[f, 0, u + 1.2, 3.7, 3.7], [f - .1, 0, u + 4, 4.3, 4.3], [f - .3, 0, u + 7.4, 3.8, 3.8], [f - .4, 0, u + 9, 1.6, 1.6]], '#2b2226', 1.3); if (!lying && S > -.1) { const c = H(4, 0, 3.4); poly([add(c, [-.6, -1.7, -1.1]), add(c, [-.6, 1.7, -1.1]), add(c, [0, 0, 2.4])], BRASS, 3.4, { lw: .6 }); } break;
      case 'helm': // closed helm with visor slit
        loft([[f, 0, u - 3, 2.9, 3], [f, 0, u - .5, 3.75, 3.85], [f, 0, u + 1.8, 3.65, 3.75], [f - .2, 0, u + 3.6, 2.4, 2.5], [f - .3, 0, u + 4.4, .6, .6]], s.metal, 1.2);
        if (!lying && S > -.1) { band(f, 0, u + .5, 3.4 * .9, 3.85, 1, '#241812', 4.2); stick(H(3.9, 0, 1.6), H(3.6, 0, -2.6), .3, s.rim || BRASS, 5, { noline: 1 }); }
        break;
    }
    if (s.crownOver && !lying) crown(f - .3, u + 2.5, 3.5);
    if (s.plume) tube([H(-.4, 0, 4.4), H(-1.2, 0, 7), H(-3.8, 0, 7.3), H(-5.8, 0, 4.6)], [.8, 1.5, 1.6, .6], s.plume, 1.8);
    if (s.crest) tube([H(1.8, 0, 3.9), H(-.4, 0, 5.4), H(-2.9, 0, 3.6)], [.6, 1, .7], s.crest, 2);
    if (s.feather) tube([H(-.2, 2.6, 2.4), H(-1.8, 3.1, 4.6), H(-4, 3.1, 5.6)], [.6, 1.1, .4], s.feather, 2);
  }

  // Default stance / gait, shared by everyone on foot
  function gait(st, fr) {
    const o = { bob: 0, lean: .04, fL: [1.2, 0, .5], fR: [-1.2, 0, .5], sway: 0, flut: 0, sw: 0 };
    if (st === 'walk') {
      const p = fr / 8 * 2 * PI, a = sin(p), b = cos(p);
      o.fR = [a * 4.4, max(0, b) * 2.4]; o.fL = [-a * 4.4, max(0, -b) * 2.4];
      o.bob = Math.abs(b) * 1.1 - .7; o.lean = .13; o.sw = a; o.sway = 1 + a * .5; o.flut = 1.3 + sin(p * 2) * .8;
    } else if (st === 'idle') { o.bob = fr % 2 ? -.35 : 0; o.flut = fr % 2 ? .4 : 0; }
    return o;
  }
  const at6 = (a, i) => a[i % 6];
  const dirA = (deg, side = 0) => norm([sin(deg * RAD), side, cos(deg * RAD)]);
  function strikeStep(o, fr, k = 1) {
    o.lean = at6([.02, -.1, -.12, .24, .28, .12], fr) * k; o.fL = [at6([1.8, 2, 2.6, 4, 4, 2.6], fr), at6([0, .4, .8, 0, 0, 0], fr), .5]; o.fR = [at6([-1.8, -2.2, -2.4, -3.2, -3, -2], fr), 0, .6];
    o.bob = at6([0, .3, .3, -1, -1, -.4], fr); o.flut = at6([0, -.3, .3, 1.8, 1, .3], fr);
  }
  function shoulderF(o) { return 8.2 * sin(o.lean) * .92; }
  function swoosh(c, L0, L1, a0, a1, s0, s1) {
    const n = 7, A = [], B = []; for (let i = 0; i <= n; i++) { const t = i / n, w = dirA(a0 + (a1 - a0) * t, s0 + (s1 - s0) * t); A.push(add(c, w, L1)); B.push(add(c, w, L0 + (L1 - L0) * (1 - t) * .8)); }
    poly(A.concat(B.reverse()), 'rgba(255,250,230,.27)', 1, { flat: 1, noline: 1, d: V(c).d });
  }

  // ---------- villager ----------
  function villager(col, age, st, fr, carry, wk, v) {
    const woman = v & 1, o = gait(st, fr), skin = SKINS[v], hair = HAIRS[v];
    const s = o.s = { skin, hair, torso: col, trim: col, legs: woman ? '#8c6a4c' : ['#8d7250', '', '#6d6456'][v] || '#8d7250', boot: age >= 3 ? '#5b3a24' : '#73502f', arm: woman ? CREAM : age > 4 ? '#f1e8d4' : tone(col, .12), fore: skin, belt: age >= 2 ? '#5f3a20' : '#b08a55', under: age >= 3 ? tone(col, .55) : null };
    if (woman) { s.skirt = 7.4; s.hemW = 4.9; s.hemD = 4.5; s.apron = '#efe4c6'; if (v === 1) { s.hat = 'scarf'; s.hood = age >= 3 ? tone(col, .6) : '#f0e3c4'; } else s.bun = 1; }
    else if (v === 0) s.hat = 'straw'; else { s.hat = 'hood'; s.hood = age >= 3 ? tone(col, -.3) : '#7d6a45'; s.beard = hair; }
    if (age > 4) { // waistcoats, breeches and stockings, white caps
      if (woman) { s.legs = '#e8dfca'; s.apron = '#f7f1e2'; s.hood = '#f7f1e2'; } else { s.legs = '#6a5444'; s.shin = '#ece3cf'; s.boot = '#33261f'; s.skirt = 3.8; s.hat = v === 0 ? 'round' : 'tricorne'; s.felt = v === 0 ? '#5a4433' : '#3d3029'; s.lace = v === 0 ? col : '#8d7452'; s.beard = null; }
    }
    o.hR = [1.5 - o.sw * 3.6, 5.2, 9.6 + o.bob + Math.abs(o.sw)]; o.hL = [1.5 + o.sw * 3.6, -5.2, 9.6 + o.bob + Math.abs(o.sw)];
    if (st === 'attack' && !wk) wk = 'build';
    const kind = { w: 'axe', g: 'pick', s: 'pick', farm: 'hoe', build: 'hammer' }[wk];
    if (st === 'work' || st === 'attack') {
      strikeStep(o, fr);
      if (wk === 'f') { // stoop: pick with the right hand, drop into the basket
        o.hip = 7.6; o.bob = at6([0, -.2, -.3, -.4, -.1, 0], fr); o.lean = at6([.55, .65, .75, .8, .6, .5], fr); o.fL = [3.2, 0, .8]; o.fR = [-2.8, 0, .8];
        o.hR = [at6([8, 9.6, 11, 11.2, 8.5, 6.8], fr), at6([2.5, 3, 3, 1.6, -1, -2], fr), at6([8, 8.5, 7.5, 6.5, 8.5, 7.5], fr)]; o.hL = [7.4, -4.6, 6.6]; o.flut = 0;
        basket([8, -4.4, 0], 1); if (fr > 2 && fr < 5) ball(add(o.hR, [.6, 0, -.8]), .95, '#c23b3f', 1.8, { lw: .7 });
      } else {
        const a = at6(wk === 'build' ? [75, 40, 25, 92, 98, 85] : wk === 'farm' ? [80, 55, 40, 112, 122, 100] : [70, 35, 12, 98, 112, 90], fr);
        const w = at6(wk === 'build' ? [35, -5, -30, 95, 100, 60] : wk === 'farm' ? [60, 20, -5, 122, 128, 100] : wk === 'w' ? [25, -20, -50, 96, 106, 70] : [20, -30, -65, 112, 122, 75], fr);
        const sd = wk === 'w' ? at6([.3, .5, .6, -.05, -.2, .1], fr) : .12, sh = [shoulderF(o), 0, 17.6 + o.bob], d = dirA(w, sd);
        if (wk === 'build') {
          o.hR = add([sh[0], 3.6, sh[2]], dirA(a, .05), 7.6); o.hL = [6.5, -2.2, 11.5]; tool(kind, o.hR, d, 1.2, 5.2);
        } else {
          o.hR = add([sh[0], 1.4, sh[2]], dirA(a, .1), 7.6); o.hL = add(o.hR, d, -3.6); o.hL[1] -= .8;
          tool(kind, o.hR, d, 5, wk === 'farm' ? 8.5 : 6.6);
        }
      }
    } else if (carry) {
      if (carry === 'w') {
        const y = 21.4 + o.bob; o.hR = [4.4, 4.6, y - 2.2]; o.lean = .1;
        [[0, 0], [1.9, .2], [.9, 1.8]].forEach((k, i) => {
          const c = 4.2 + k[0] * .95, a = [-8 + i, c, y - 1.6 + k[1]], b = [9 - i, c, y - .4 + k[1]];
          stick(a, b, 1.25, ['#8b5a32', '#7a4d2a', '#96653a'][i], 1.6 + i * .3); [a, b].forEach(e => { if (V(e).d > V([0.5, c, y]).d) ball(e, .95, '#e3bd85', 4 + i * .3, { noline: 1 }); });
        });
      } else if (carry === 'f') { o.hR = [6.2, 2.6, 11.4 + o.bob]; o.hL = [6.2, -2.6, 11.4 + o.bob]; basket([6.6, 0, 9.6 + o.bob], 1.1, 1); }
      else {
        const m = carry === 'g' ? '#f2c033' : '#a9acae', c = [-4.6, 1, 14.4 + o.bob]; o.lean = .3; o.hR = [3.2, 3, 18.4 + o.bob]; 
        tube([c, add(c, [.4, 0, 3.2])], [4, 2.7], '#b08d5b', .4); [[-.8, -1.4], [.7, .2], [-.6, 1.5]].forEach(k => ball(add(c, [k[0], k[1], 5.6 + k[0] * .4]), 1.4, m, 2, { lw: .8 }));
        stick(add(c, [2, 1, 4]), o.hR, .5, '#7d5c36', 2);
      }
    } else if (kind && st === 'walk') { const d = dirA(-25 + o.sw * 8, .15); o.hR = [2.6, 4.6, 15 + o.bob]; tool(kind, o.hR, d, 5.5, 5); }
    person(o);
  }
  function basket(c, k, full) {
    const [f, r, u] = c, R = 2.9 * k;
    loft([[f, r, u + .4, R * .8, R * .8], [f, r, u + 3.4, R, R]], '#b98546', 2.6); band(f, r, u + 1.9, R * .92, R * .92, .7, '#8a5c2c', 3.2);
    [[-1, -.9], [.9, -1.1], [0, 1], [1.2, .7], [-1.1, .8]].forEach((p, i) => ball([f + p[0], r + p[1], u + 3.9], 1.15 * k, full ? ['#e9c558', '#d9ab3c', '#c6413d', '#e9c558', '#b6353a'][i] : ['#b8323c', '#c6413d'][i % 2], 3.4, { lw: .7 }));
    band(f, r, u + 3.4, R, R, 1, '#d6a45e', 4.6);
  }

  // ---------- soldiers on foot ----------
  // From the Enlightenment Age: a long coat in the town's colour, white belts and breeches, and a cocked hat.
  function coat(col, type) {
    const s = { skin: SKINS[1], hair: HAIRS[0], torso: col, legs: '#efe7d4', shin: '#efe7d4', boot: '#2f2521', arm: col, fore: tone(col, .62), trim: col, belt: '#f3ecda', sash: '#f3ecda', under: tone(col, .6), skirt: 5.6, hemW: 4.5, hemD: 3.8, hat: 'tricorne' };
    if (type === 'spearman') s.lace = BRASS;
    if (type === 'footman') { s.lace = BRASS; s.breast = '#d9b45f'; s.sash = null; }
    if (type === 'archer') Object.assign(s, { quiver: 1, fletch: tone(col, .45), felt: '#4c5236', lace: '#c9b27a', feather: tone(col, .5), sash: LEATHER, belt: LEATHER, boot: '#5b3b25', shin: '#5b3b25' });
    if (type === 'skirmisher') Object.assign(s, { hat: 'round', felt: '#3b3029', lace: col, feather: tone(col, .5), belt: LEATHER, sash: LEATHER, legs: '#94784f', shin: '#5b3b25' });
    if (type === 'guard') Object.assign(s, { hat: 'bearskin', breast: '#e8edf0', emblem: BRASS, bulk: 1.08, sash: null, belt: BRASS, under: BRASS, fore: '#fbf4e2', cape: tone(col, -.15), capeLen: 12 });
    return s;
  }
  function gear(col, age, type) {
    if (age > 4) return coat(col, type);
    const s = { skin: SKINS[age % 2], hair: HAIRS[0], torso: col, legs: '#7b6547', boot: '#5b3b25', arm: '#d9c79c', trim: col };
    if (type === 'archer') { Object.assign(s, { quiver: 1, fletch: tone(col, .45), arm: tone(col, .15), fore: LEATHER, legs: '#75684a', hat: 'hood', hood: age >= 3 ? tone(col, -.32) : '#6f7345', sash: LEATHER }); if (age >= 3) { s.hat = 'cap'; s.metal = age >= 4 ? BRIGHT : STEEL; s.coif = tone(col, -.3); s.hair = null; s.emblem = tone(col, .7); } if (age >= 4) { s.arm = MAIL; s.feather = tone(col, .5); s.under = tone(col, .6); } return s; }
    if (type === 'skirmisher') { Object.assign(s, { arm: s.skin, fore: s.skin, legs: '#94784f', belt: '#c79a55', hat: age >= 3 ? 'nasal' : age === 2 ? 'cap' : 'scarf', metal: age >= 3 ? STEEL : '#8d6238', hood: CREAM, sash: age >= 2 ? '#5f3a20' : null }); if (age >= 3) { s.arm = tone(col, .2); s.fore = LEATHER; s.under = tone(col, .6); } if (age >= 4) { s.arm = MAIL; s.metal = BRIGHT; s.feather = tone(col, .5); } return s; }
    if (type === 'guard') return Object.assign(s, { arm: STEEL, fore: BRIGHT, glove: '#9aa4ad', legs: '#98a2ab', shin: BRIGHT, boot: '#8f99a3', knee: BRIGHT, breast: age >= 4 ? '#e8edf0' : STEEL, pauldron: BRIGHT, hat: 'helm', closed: 1, metal: age >= 4 ? '#e6ebee' : '#c6cfd6', plume: col, cape: col, capeLen: 14, belt: BRASS, under: age >= 4 ? BRASS : tone(col, .5), bulk: 1.08, skirt: 3.6, hair: null, emblem: BRASS, armW: 1.05, rim: BRASS });
    // footman / spearman
    if (type === 'footman') { s.hat = ['', 'cap', 'nasal', 'nasal', 'helm'][age]; s.metal = ['', '#8d6238', STEEL, '#cbd3d9', BRIGHT][age]; }
    else { s.hat = age === 1 ? 'cap' : 'kettle'; s.metal = ['', '#8d6238', '#a2abb3', STEEL, BRIGHT][age]; if (age < 3) { s.arm = '#e2d1a5'; } }
    if (age >= 2) { s.boot = '#4e3322'; s.under = tone(col, .55); }
    if (age >= 3) { s.arm = MAIL; s.legs = MAIL; s.coif = MAIL; s.hair = null; s.emblem = tone(col, .75); s.skirt = 4; s.glove = LEATHER; }
    if (age >= 4) { s.pauldron = BRIGHT; s.shin = BRIGHT; s.fore = STEEL; s.rim = BRASS; s.crest = type === 'footman' ? col : null; s.closed = s.hat === 'helm'; }
    return s;
  }
  function footman(col, age, st, fr) {
    const o = gait(st, fr); o.s = gear(col, age, 'footman'); let w, n = [.8, -.6, .1];
    if (st === 'attack') {
      strikeStep(o, fr); const a = at6([80, 30, 5, 88, 118, 105], fr), sd = at6([.35, .5, .5, .05, -.35, -.1], fr), sh = [shoulderF(o), 4, 17.6 + o.bob];
      w = dirA(at6([25, -25, -50, 88, 122, 75], fr), sd); o.hR = add(sh, dirA(a, sd * .7), 8.2);
      o.hL = [at6([5, 5.4, 5, 2.5, 2, 4], fr), -4.6, 14 + o.bob]; if (fr === 3) swoosh([sh[0] + 2, 3.5, sh[2]], 10, 18, -25, 84, .5, .08);
    } else { o.hR = [3.2 - o.sw * 2, 5.6, 11.6 + o.bob]; o.hL = [3.8 + o.sw * 1.2, -4.9, 13 + o.bob]; w = dirA(38 - o.sw * 10, .28); }
    sword(o.hR, w, 12.5 + (age > 2 ? 1 : 0), age); person(o); shield(add(o.hL, [1, -.9, 0]), n, age >= 3 ? 5.3 : 4.8, col, age, 2.6);
  }
  function spearman(col, age, st, fr) {
    const o = gait(st, fr); o.s = gear(col, age, 'spearman'); let w, c, bk = 11, fw = 17;
    if (st === 'attack') {
      strikeStep(o, fr, .8); const t = at6([0, -3, -4.5, 5.5, 4.5, 1.5], fr); w = dirA(at6([80, 84, 86, 93, 93, 86], fr), -.06); c = [2.4 + t + shoulderF(o), 3.4, 13.6 + o.bob];
      o.hR = add(c, w, -2.5); o.hL = add(c, w, 4.2); o.hL[1] -= 1.2; o.twist = .5; bk = 12; fw = 18;
      if (fr === 3) poly([add(c, w, 19), add(add(c, w, 9), [0, 0, 1.3]), add(c, w, 7), add(add(c, w, 9), [0, 0, -1.3])], 'rgba(255,250,230,.4)', -1, { flat: 1, noline: 1 });
    } else { w = dirA(8 + (st === 'walk' ? 9 + o.sw * 4 : 0), .05); c = [2.4, 6.4, 14 + o.bob]; o.hR = c; o.hL = [1.5 + o.sw * 3.4, -5.3, 10.4 + o.bob]; bk = 12.5; fw = 17; }
    const D = V(c).d + .6, t = add(c, w, fw);
    stick(add(c, w, -bk), t, .62, '#9a6a3b', 0, { d: D });
    tube([add(t, w, -.6), add(t, w, 1.3), add(t, w, 5.2)], [.6, 1.35, .15], age >= 3 ? '#eef2f4' : '#c5ccd1', 0, { d: D + .02 });
    if (age >= 2) { const q = add(t, w, -2.2), up = Math.abs(w[2]) > .7; const e = up ? [-1, 0, 0] : [0, 0, -1]; poly([add(q, w, 1), add(add(q, e, 4.6 + o.flut * .4), w, -.6), add(q, w, -2.4)], col, 0, { d: D + .03, lw: .9 }); }
    person(o);
  }
  function archer(col, age, st, fr) {
    const o = gait(st, fr); o.s = gear(col, age, 'archer'); let g, pull = null, tilt = .2 + Math.abs(S) * .5, ang = 90, arrow = 0; const len = age >= 3 ? 10 : 8.8;
    if (st === 'attack') {
      o.fL = [3, 0, .4]; o.fR = [-3, 0, .8]; o.twist = .8; o.lean = at6([.05, 0, -.06, -.05, 0, .05], fr);
      g = [at6([7.2, 9, 10, 10.6, 9.6, 7], fr), -2.4, at6([14, 17, 18.2, 18.2, 17.4, 14.5], fr)]; o.hL = g;
      o.hR = [[4.6, .6, 14], [2.6, 1.6, 17.6], [-1, 2.6, 18.6], [-3, 4, 18.4], [-3.6, 4, 19.4], [1, 3.4, 16]][fr % 6];
      if (fr < 3) { pull = o.hR; arrow = 1; }
    } else { g = [3.4 + o.sw * 1.6, -5.6, 11.4 + o.bob]; o.hL = g; o.hR = [1.5 - o.sw * 3.4, 5.4, 10.4 + o.bob]; ang = 55; tilt = -.1; }
    const F = [sin(ang * RAD), 0, cos(ang * RAD)], U = norm([-F[2], tilt * (st === 'attack' ? 1 : -1), F[0]]), D = V(g).d + (st === 'attack' ? .9 : 1.6), b = pull && fr === 2 ? 3.6 : 2.4;
    const T = [1, .62, .25, 0, -.25, -.62, -1].map(k => add(add(g, U, k * len * (b > 3 ? .92 : 1)), F, -b * k * k * 1.35 + (Math.abs(k) === 1 ? .7 : 0)));
    const mid = pull || lerp3(T[0], T[6], .5);
    [T[0], T[6]].forEach(e => stick(e, mid, .2, '#f4ecd6', 0, { d: D - .1, lw: .7 }));
    tube(T, [.35, .65, .8, .95, .8, .65, .35], age >= 3 ? '#a5512c' : '#a06a34', 0, { d: D });
    if (arrow) { const t = add(g, F, 3.2); stick(pull, t, .32, '#efe0ba', 0, { d: D + .05, lw: .9 }); tube([t, add(t, F, 1.8)], [.8, .15], BRIGHT, 0, { d: D + .06, lw: .8 }); }
    person(o);
  }
  function skirmisher(col, age, st, fr) {
    const o = gait(st, fr); o.s = gear(col, age, 'skirmisher'); let w, has = 1;
    const jav = (h, d, dd) => { const D = V(h).d + dd; stick(add(h, d, -8), add(h, d, 9), .5, '#b07f49', 0, { d: D }); tube([add(h, d, 8.6), add(h, d, 10), add(h, d, 12.6)], [.45, 1.05, .15], '#d5dce0', 0, { d: D + .01 }); };
    if (st === 'attack') {
      strikeStep(o, fr); o.twist = at6([-.4, -.7, -.8, .3, .4, 0], fr);
      o.hR = [[1, 6, 20], [-3.4, 6.4, 21.5], [-5, 6.2, 22], [8.6, 3.4, 20.5], [9, 1.6, 14], [3, 5, 13]][fr % 6]; w = dirA(at6([80, 76, 74, 90, 90, 40], fr), -.05); has = fr < 3 || fr === 5;
      o.hL = [at6([5, 6, 6.6, 2, 1, 3], fr), -4.8, 14 + o.bob];
    } else { o.hR = [3 - o.sw * 1.8, 5.5, 14 + o.bob]; w = dirA(st === 'walk' ? 62 : 30, .08); o.hL = [3.4 + o.sw, -4.9, 12.6 + o.bob]; }
    if (has) jav(o.hR, w, .6);
    // spare javelins on the back
    [[-1.4, .1], [.6, -.12]].forEach(k => { const d = norm([-.12, .42 + k[1], 1]), c = [-3.6, k[0], 15 + o.bob]; stick(add(c, d, -6), add(c, d, 10), .42, '#a87a46', 0, { d: V(c).d }); tube([add(c, d, 10), add(c, d, 12.6)], [.85, .15], '#ccd4d8', 0, { d: V(c).d + .01 }); });
    person(o); shield(add(o.hL, [1, -.9, 0]), [.8, -.6, .1], 3.9, col, min(age, 2), 2.6);
  }
  function guard(col, age, st, fr) {
    const o = gait(st, fr); o.s = gear(col, age, 'guard'); let w, h;
    if (st === 'attack') {
      strikeStep(o, fr, 1.15); const a = at6([85, 35, 15, 92, 115, 100], fr), sd = at6([.4, .45, .4, -.05, -.4, -.1], fr), sh = [shoulderF(o), 1, 17.4 + o.bob];
      h = add(sh, dirA(a, sd * .5), 7.8); w = dirA(at6([15, -35, -70, 88, 118, 60], fr), sd); if (fr === 3) swoosh([sh[0] + 2, 1, sh[2]], 12, 24, -40, 84, .4, 0);
    } else { h = [4.8 - o.sw * .7, 2.6, 13 + o.bob]; w = dirA(st === 'walk' ? 24 + o.sw * 4 : 10, .3); }
    o.hR = h; o.hL = add(h, w, -2.6); o.hL[1] -= .5; sword(add(h, w, .2), w, 18.5, age, 1); person(o);
  }

  // h: where the right hand holds it, w: where it points
  function musket(h, w, D, bay) {
    const up = norm([-w[2], 0, w[0]]);
    tube([add(add(h, w, -5.6), up, -1.5), add(add(h, w, -2.4), up, -.6), add(h, w, .6)], [1.25, .9, .75], '#7a4526', 0, { d: D }); stick(add(h, w, .4), add(h, w, 10.5), .72, '#8a5230', .01, { d: D });
    stick(add(add(h, w, .4), up, .55), add(add(h, w, 14), up, .55), .5, '#6d747b', .02, { d: D, lw: .8 }); ball(add(add(h, w, .9), up, 1.1), .7, BRASS, .03, { d: D, lw: .6 }); [5, 9.6].forEach(k => ball(add(h, w, k), .8, BRASS, .03, { d: D, noline: 1 }));
    if (bay) tube([add(add(h, w, 13.6), up, .2), add(add(h, w, 19), up, .2)], [.5, .1], BRIGHT, .03, { d: D, lw: .7 });
    return add(add(h, w, 14.4), up, .55);
  }
  function flash(t, w, fr, k = 1) { // fire at the muzzle, then smoke
    const D = 9; if (fr === 3) { glow(add(t, w, 2 * k), 8 * k, '#ffd05a', .95, D); tube([t, add(t, w, 3 * k), add(t, w, 6 * k)], [.8 * k, 1.7 * k, .2], '#ffe9a0', D + 1, { noline: 1 }); }
    if (fr > 2) for (let i = 0; i < 4; i++) glow(add(t, w, (1.5 + i * 2.2 + (fr - 3) * 1.6) * k), (3 + i * .7 + (fr - 3) * 1.6) * k, '#f4efe6', [.75, .7, .38][fr - 3], D + .5);
  }
  const AIM = [40, 74, 89, 85, 80, 48];
  function musketeer(col, age, st, fr) {
    const o = gait(st, fr); o.s = coat(col, 'musketeer');
    if (st === 'attack') {
      o.fL = [3, 0, .4]; o.fR = [-3, 0, .8]; o.twist = .7; o.lean = at6([.05, .06, .08, -.1, -.03, .05], fr); const w = dirA(at6(AIM, fr), -.03), k = at6([.3, .8, 1, .75, .8, .4], fr);
      o.hR = [2.6 - (fr === 3 ? 1.2 : 0), 3.4, 13.4 + k * 3.6]; o.hL = add(o.hR, w, 6.6); o.hL[1] -= 1.4; const t = musket(o.hR, w, V(o.hR).d + 1.6, 1); flash(t, w, fr);
    } else { const w = dirA(-14 + o.sw * 3, .1); o.hR = [3.4, 5, 11.6 + o.bob]; o.hL = [1.5 + o.sw * 3.4, -5.3, 10.4 + o.bob]; musket(add(o.hR, w, 2.6), w, V(add(o.hR, w, 9)).d + 1.4, 1); }
    person(o);
  }

  // soft round light, painted over what lies behind it
  function glow(c, r, col, a, bias) {
    const p = V(c); ext(p.x, p.y, r); const q = rgb(col).join();
    put(p.d + bias, g => { const l = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); l.addColorStop(0, `rgba(${q},${a})`); l.addColorStop(.35, `rgba(${q},${a * .55})`); l.addColorStop(1, `rgba(${q},0)`); g.fillStyle = l; g.fillRect(p.x - r, p.y - r, r * 2, r * 2); });
  }
  function robe(col, age) {
    return { skin: SKINS[1], torso: col, trim: col, legs: '#6d5a44', boot: '#5b3b25', arm: col, fore: tone(col, -.12), armW: 1.12, skirt: 7.6, hemW: 4.9, hemD: 4.4, under: age >= 4 ? BRASS : age === 3 ? '#f0e3c4' : tone(col, .5), belt: age >= 3 ? BRASS : '#c9a56a', hat: age > 4 ? 'round' : 'hood', felt: '#2e2630', lace: BRASS, hair: age > 4 ? '#d9d2c6' : null, hood: tone(col, -.1), mantle: age >= 4 ? '#fbf3df' : CREAM, mtrim: age >= 3 ? BRASS : tone(CREAM, -.25), satchel: 1 };
  }
  function healer(col, age, st, fr) {
    const o = gait(st, fr), work = st === 'work'; o.s = robe(col, age); let w, c, bk = 13;
    if (work) {
      const up = at6([0, 2.6, 4.6, 5.6, 4.6, 2], fr); o.lean = at6([.04, .02, -.02, -.05, -.02, .02], fr); o.fL = [2.2, 0, .5]; o.fR = [-1.8, 0, .5];
      c = [5, 3.6, 13.6 + up]; w = dirA(at6([8, 10, 12, 14, 12, 9], fr), .04); o.hL = [4.6 + up * .35, -4.6, 13 + up * .75]; bk = 12;
    } else { w = dirA(st === 'walk' ? 10 + o.sw * 5 : 4, .04); c = [3, 6, 13.6 + o.bob]; o.hL = [1.6 + o.sw * 3, -5, 10 + o.bob]; }
    o.hR = c; const D = V(c).d + .6, t = add(c, w, 13.5), k = work ? at6([.35, .55, .8, 1, .8, .55], fr) : .3;
    stick(add(c, w, -bk), t, .65, age >= 4 ? '#7a4526' : '#96683c', 0, { d: D });
    if (age >= 3) { // hanging lantern on a brass crook
      const h = add(t, [2.6, 0, -.2]), l = add(h, [0, 0, -2.6]);
      tube([add(t, w, -.5), add(t, w, 1.6), add(t, [1.6, 0, 2]), h], [.6, .6, .55, .4], BRASS, .01, { d: D });
      tube([add(l, [0, 0, -1.2]), add(l, [0, 0, .9])], [1.6, 1.45], '#ffe28a', .03, { d: D }); ball(add(l, [0, 0, 2]), .95, BRASS, .04, { d: D }); stick(add(l, [-1.2, 0, -2.4]), add(l, [1.2, 0, -2.4]), .5, BRASS, .04, { d: D });
      glow(l, 5 + k * 6, '#ffe9a0', .35 + k * .5, D - V(l).d + .06);
    } else { // tied bundle of herbs
      [[-2, -.9], [2, .9], [-.9, .8], [1, -.8], [0, 0]].forEach((e, i) => tube([add(t, w, -.6), add(add(t, w, 3.4 + (i === 4 ? 1.4 : 0)), [e[0], e[1], 0])], [.6, 1.15], ['#5f8a3a', '#7fa548', '#6d9a40', '#8bb354', '#9cc060'][i], .01 + i * .002, { d: D, lw: .9 }));
      stick(add(t, w, -.5), add(t, w, .5), .95, '#efe0ba', .03, { d: D, lw: .8 }); [[-1.6, 3], [1.4, 3.6], [0, 4.8]].forEach(e => { const q = add(add(t, w, e[1]), [e[0], 0, 0]); ball(q, .55, '#f6eec2', .04, { d: D, noline: 1 }); });
      if (work) glow(add(t, w, 2.6), 5 + k * 6, '#eaffa8', .3 + k * .5, D - V(add(t, w, 2.6)).d + .06);
    }
    if (work) { // light in the open palm and rising motes
      glow(add(o.hL, [1, 0, 1]), 3 + k * 2, '#fff2b8', k * .7, 2.5);
      for (let i = 0; i < 3; i++) { const z = (fr / 6 + i / 3) % 1; glow([7, i * 4 - 4, 6 + z * 20], 1.5, '#fff6c4', .95 * (1 - z * .7), 6); }
    }
    person(o);
  }

  // ---------- the Captain ----------
  function champion(col, lv) {
    const s = { skin: SKINS[1], hair: HAIRS[1], beard: HAIRS[1], torso: tone(col, -.12), legs: MAIL, boot: '#5b3723', arm: MAIL, fore: LEATHER, glove: '#5b3723', belt: BRASS, under: BRASS, emblem: BRASS, skirt: 4.2, bulk: 1.08, cape: col, capeLen: 16, capeW: 1.4, capeTrim: BRASS, hat: 'crown', metal: BRIGHT, rim: BRASS };
    if (lv >= 2) { s.pauldron = lv >= 4 ? '#e8bd5c' : BRIGHT; s.fore = STEEL; }
    if (lv >= 3) { s.breast = lv >= 5 ? '#f2f4f4' : STEEL; s.shin = BRIGHT; s.knee = BRASS; s.coif = MAIL; s.hair = null; s.hat = 'nasal'; s.plume = col; }
    if (lv >= 4) { s.arm = STEEL; s.legs = '#98a2ab'; s.crownOver = 1; s.boot = '#8f99a3'; s.glove = BRASS; }
    if (lv >= 5) { s.metal = '#f0c860'; s.rim = '#fff0c0'; s.fore = '#e8bd5c'; s.shin = '#e8bd5c'; s.mantle = null; }
    return s;
  }
  function hearthShield(c, n, R, col, lv, bias) {
    n = norm(n); shield(c, n, R, col, 1, bias); const D = V(c).d + bias; if (V(add(c, n)).d <= V(c).d) return;
    const a = norm([-n[1], n[0], 0]), q = (x, y, k = .5) => { const p = add(add(c, n, k), a, x); p[0] -= n[0] * n[2] * y; p[2] += y; return p; }, o = { d: D, noline: 1 };
    poly(circle3(add(c, n, .35), n, R), BRASS, .1, o); poly(circle3(add(c, n, .4), n, R - 1.1), col, .11, o);
    poly(circle3(add(c, n, .45), n, R - 2), lv >= 3 ? '#fff3d4' : CREAM, .12, { d: D, noline: 1, flat: 1 });
    poly([q(-1.9, -1.9), q(-2.2, 0), q(-1.2, 1.1), q(-.9, 2.5), q(.2, 1.7), q(.9, 3.1), q(2.1, .6), q(1.9, -1.9)], '#df5a22', .13, { d: D, noline: 1, flat: 1 });
    poly([q(-.9, -1.9), q(-1, -.6), q(.2, 1), q(1, -.6), q(.9, -1.9)], '#ffd35a', .14, { d: D, noline: 1, flat: 1 });
  }
  function hero(col, lv, st, fr) {
    const o = gait(st, fr); o.s = champion(col, lv); let w; const len = 14.5 + lv * .4;
    o.flut += st === 'idle' ? .8 : .5; o.hL = [3.8 + o.sw * 1.2, -5, 13 + o.bob];
    if (st === 'attack') {
      strikeStep(o, fr, 1.1); const a = at6([80, 30, 5, 88, 118, 105], fr), sd = at6([.35, .5, .5, .05, -.35, -.1], fr), sh = [shoulderF(o), 4.2, 17.6 + o.bob];
      w = dirA(at6([25, -25, -55, 88, 122, 75], fr), sd); o.hR = add(sh, dirA(a, sd * .7), 8.4); o.hL = [at6([5, 5.4, 5, 2.5, 2, 4], fr), -4.8, 14 + o.bob];
      if (fr === 3) swoosh([sh[0] + 2, 3.5, sh[2]], 11, 21, -30, 84, .5, .08);
    } else if (st === 'work') { // rallying cry: blade to the sky
      const k = at6([.35, .8, 1, 1, 1, .7], fr); o.lean = -.06 * k; o.fL = [2.4, 0, .7]; o.fR = [-2, 0, .7]; o.flut = 1 + k * 1.8; o.bob = k * .5;
      o.hR = [4 - k * 2, 5.2, 14 + k * 12]; w = dirA(28 - k * 24, .12); o.hL = [4.4, -5.8, 13.5 + k];
      const g = at6([.25, .55, .9, 1, .85, .5], fr), m = add(o.hR, w, 9), D = V(o.hR).d;
      glow(m, 8 + g * 5, '#ffe28a', .3 + g * .4, D - V(m).d + .2); const t = add(o.hR, w, len); glow(t, 4 + g * 4, '#fffbe0', .5 + g * .5, D - V(t).d + 2);
    } else { o.hR = [3.4 - o.sw * 2, 5.9, 11.8 + o.bob]; w = dirA(34 - o.sw * 9, .32); }
    sword(o.hR, w, len, 4, 1); ball(add(o.hR, w, 1.3), .8, lv >= 3 ? '#c9302c' : BRASS, V(o.hR).d + .6 - V(add(o.hR, w, 1.3)).d, { lw: .6 });
    person(o); hearthShield(add(o.hL, [1, -.9, 0]), [.8, -.6, .1], 5.6, col, lv, 2.6);
  }

  // ---------- wolf ----------
  function wolf(st, fr) {
    const run = st === 'walk', atk = st === 'attack', p = fr / 8 * 2 * PI, F = '#85786a', DK = '#574c43', LT = '#b9ab97';
    const df = atk ? at6([-.5, -2.6, -3.4, 4.5, 3.4, 1], fr) : 0, bob = run ? sin(p + .6) * .8 : atk ? at6([0, -.8, -1, 1.2, .3, 0], fr) : 0, pit = run ? sin(p + 1.9) * .1 : atk ? at6([0, -.06, -.1, .16, .04, 0], fr) : 0;
    const B = (f, r, u) => [f * cos(pit) - (u - 8) * sin(pit) + df, r, 8 + bob + (u - 8) * cos(pit) + f * sin(pit)], D0 = V(B(0, 0, 8.6)).d;
    [[-6, -1, 0], [-6, 1, .8], [5, -1, 3], [5, 1, 3.8]].forEach(l => {
      const fw = l[0] > 0, h = B(l[0], l[1] * 1.5, 7.6), q = p + l[2]; let ft = [l[0] + (fw ? 1 : -.4) + (l[1] > 0 ? .8 : -.5), l[1] * 1.6, .7];
      if (run) ft = [l[0] + .5 + sin(q) * 4.8, l[1] * 1.5, .7 + max(0, cos(q)) * 2.8]; else if (atk && fw) { ft[0] += at6([0, -.6, -.8, 5, 3.4, 1], fr); ft[2] += at6([0, 0, .4, 2.6, 0, 0], fr); }
      const j = ik(h, ft, 4, 3.9, fw ? [1, 0, 0] : [-1, 0, .2]);
      tube([j[0], j[1]], [fw ? 1.6 : 2.1, .95], l[1] * C > 0 ? F : tone(F, -.2)); tube([j[1], j[2], add(j[2], [1.1, 0, -.1])], [.85, .7, .8], LT, .05);
    });
    tube([B(-6.2, 0, 8.4), B(-1.5, 0, 8.2), B(4.4, 0, 8.7)], [2.5, 2.2, 3.1], F, 0, { d: D0 }); // lean waist, deep chest
    tube([B(-6, 0, 10), B(0, 0, 9.8), B(5.6, 0, 11)], [.9, 1, 1.5], DK, .1, { d: D0, noline: 1 });
    const sw = run ? sin(p) * .8 : fr % 2 ? .5 : 0, tl = run || atk ? 2.4 : 0;
    tube([B(-8, 0, 9), B(-10.4 - tl * .4, sw * .5, 7.4 + tl), B(-12.2 - tl, sw, 4.4 + tl * 1.7)], [1, 1.75, .6], DK, .5);
    const nod = run ? sin(p + 2.4) * .5 : st === 'idle' && fr % 2 ? -.4 : 0, n = B(6.4, 0, 10), h = B(10 + nod * .4, 0, 11.6 + nod), m = B(14 + nod * .4, 0, 10.2 + nod), hd = V(h).d + .6;
    tube([n, h], [3, 2.3], DK, 0, { d: hd - .4 }); tube([add(n, [.8, 0, -1.6]), add(h, [-.2, 0, -1.4])], [1.9, 1.2], LT, 0, { d: hd - .3, noline: 1 });
    if (atk && fr >= 1 && fr <= 3) tube([add(h, [.8, 0, -1.4]), add(m, [-.6, 0, -2])], [1, .65], '#8e2f2a', .02, { d: hd });
    ball(h, 2.3, F, .05, { d: hd }); tube([add(h, [1, 0, -.4]), m], [1.55, .95], LT, .08, { d: hd }); tube([add(h, [1, 0, .5]), add(m, [-.3, 0, .5])], [1, .5], F, .1, { d: hd, noline: 1 });
    ball(add(m, [.7, 0, .3]), .7, '#231815', .15, { d: hd, noline: 1 });
    [-1, 1].forEach(r => poly([add(h, [.5, r * .5, 1.7]), add(h, [-.9, r * 2.1, 1.3]), add(h, [-.5, r * 1.7, 4.5])], DK, r * C > 0 ? .2 : .04, { d: hd }));
    dots([-1, 1].filter(r => 1.5 * r * C + 1.3 * S > .3).map(r => { const e = add(h, [1.5, r * 1.25, .7]); return [e[0], e[1], e[2], .5, '#f0b93a']; }), 3);
  }

  // ---------- horses ----------
  function horse(col, age, st, fr, k) {
    const run = st === 'walk', p = fr / 8 * 2 * PI, atk = st === 'attack';
    const bob = run ? sin(p + .6) * 1.1 : atk ? at6([0, .3, .8, 0, -.4, 0], fr) : 0, pit = run ? sin(p + 1.9) * .085 : atk ? at6([0, .08, .16, -.04, -.06, 0], fr) : 0;
    const B = (f, r, u) => [f * cos(pit) - (u - 14) * sin(pit), r, 14 + bob + (u - 14) * cos(pit) + f * sin(pit)];
    const coat = k.coat, dk = tone(coat, -.35), hoof = '#38281f', D0 = V(B(0, 0, 14.4)).d;
    [[-9, -1, 0], [-9, 1, .7], [8, -1, 2.9], [8, 1, 3.6]].forEach(l => { // legs
      const fr2 = l[0] > 0, hipp = B(l[0], l[1] * 2.7, 13); let ft;
      if (run) { const q = p + l[2]; ft = [l[0] + (fr2 ? 1.5 : 0) + sin(q) * 7, l[1] * 2.5, 1.1 + max(0, cos(q)) * 4.6]; }
      else ft = [l[0] + (fr2 ? .8 : -1.4) + (l[1] > 0 ? .9 : -.3), l[1] * 2.8, 1.1];
      if (atk && fr2 && l[1] > 0) { ft[0] += at6([0, 2, 4.4, 2, 1, 0], fr); ft[2] += at6([0, 2, 4.4, 0, 0, 0], fr); }
      const j = ik(hipp, ft, 6.8, 6.4, fr2 ? [1, 0, 0] : [-1, 0, .2]);
      const seg = (a, b, ra, rb, c, e) => tube([a, b], [ra, rb], c, e, k.barded ? { d: min(D0 - .3, (V(a).d + V(b).d) / 2) } : null); // cloth covers barded legs
      seg(j[0], j[1], fr2 ? 2.4 : 3.1, 1.45, coat, 0); seg(j[1], j[2], 1.35, 1.05, k.sock || dk, .05); seg(j[2], add(j[2], [.5, 0, -.4]), 1.35, 1.5, hoof, .1);
    });
    const barrel = [[-9.2, 15.2, 4.9], [-4.5, 14.3, 4.7], [2.5, 14.2, 4.8], [8, 15.2, 4.7]];
    tube(barrel.map(b => B(b[0], 0, b[1])), barrel.map(b => b[2]), coat, 0, { d: D0 });
    // tail
    const sw = run ? sin(p) * 1.4 : fr % 2 ? .6 : 0, tl = run ? 3 : 0;
    tube([B(-13.4, 0, 17.6), B(-15.6 - tl * .6, sw * .4, 15.6 + tl * .4), B(-16.2 - tl, sw, 10.5 + tl), B(-15.6 - tl * 1.3, sw * 1.6, 6.5 + tl * 1.2)], [1.1, 1.7, 1.8, .5], k.mane, .8);
    // neck and head
    const nod = run ? sin(p + 2.4) * .8 : fr % 2 && st === 'idle' ? -.5 : 0, n1 = B(9, 0, 17.4), n2 = B(13 + nod * .5, 0, 22 + nod), n3 = B(14.6 + nod, 0, 25.2 + nod), m = B(19.8 + nod, 0, 20.6 + nod);
    const nd = V(n2).d;
    tube([n1, n2, n3], [4.2, 3, 2.3], k.barded ? col : coat, 0, { d: nd });
    if (k.barded && age >= 4) [.25, .55, .85].forEach(t => { const c = lerp3(n1, n3, t); tube([add(c, [-2.6, 0, 1.4]), add(c, [0, 0, 1.6]), add(c, [2.4, 0, -1])], [.7, 1.8 - t * .5, .5], BRIGHT, .02, { d: nd, lw: .7 }); });
    tube([add(n1, [-2.4, 0, 3]), add(n2, [-2.1, 0, 1.4]), add(n3, [-1.4, 0, 1.6]), add(n3, [1.2, 0, 1.9])], [.7, 1.35, 1.4, .8], k.mane, .3, { d: nd });
    const hd = V(lerp3(n3, m, .5)).d; const hc = k.barded ? (age >= 4 ? BRIGHT : STEEL) : coat;
    [-1, 1].forEach(r => tube([add(n3, [-.2, r * 1.3, 1.6]), add(n3, [-.5, r * 1.7, 4.3])], [.95, .3], coat, r * C > 0 ? .5 : -.3, { d: hd, lw: 1 }));
    tube([add(n3, [.2, 0, 0]), lerp3(n3, m, .55), m], [2.45, 1.9, 1.5], hc, 0, { d: hd });
    ball(add(m, [.5, 0, -.3]), 1.35, k.muz || dk, .1, { d: hd, noline: 1 });
    if (k.blaze && S > -.2) stick(add(n3, [1.9, 0, .5]), add(m, [.9, 0, 1]), .55, '#f3e8d8', .15, { d: hd, noline: 1 });
    dots([-1, 1].filter(r => 1.9 * r * C + 1.2 * S > .5).map(r => { const e = lerp3(n3, m, .3); return [e[0] + .5, r * 1.8, e[2] + .5, .55, '#1f1410']; }), 3);
    const rein = lerp3(n3, m, .72); [-1, 1].forEach(r => { if (r * C > -.3) stick(add(rein, [0, r * 1.7, 0]), B(5, r * 2.2, 20.6), .28, '#4a2c1a', 2.5, { noline: 1 }); });
    if (r0(k)) { const e = add(n3, [.4, 0, 2.6]); tube([e, add(e, [-1.2, 0, 2.6]), add(e, [-3.2, 0, 2.4])], [.7, 1.2, .5], col, 1.5, { d: hd }); }
    if (k.barded) { // caparison: four hanging cloth panels
      const y = 6.6, fl = run ? sin(p) * .9 : 0, G = tone(col, .62), W = 5.5;
      [-1, 1].forEach(r => {
        if (r * C < -.05 && Math.abs(C) > .05) return;
        const panel = (a, b) => {
          const low = [], n = 4; for (let i = 0; i <= n; i++) { const f = b + (a - b) * i / n; low.push([f + fl * .4, r * (W + .5), y + bob * .5 + (i % 2 ? -.9 : .5) + fl * .4]); }
          poly([B(a, r * 3.2, 19), B(b, r * 3.2, 19), B(b, r * W, 15), ...low, B(a, r * W, 15)], col, .15, { d: D0 + (r * C > 0 ? .5 : .2) });
          for (let i = 0; i < n; i++) stick(low[i], low[i + 1], .45, G, .16, { d: D0 + (r * C > 0 ? .5 : .2), noline: 1 });
        };
        panel(-13, -1.2); panel(1.6, 12);
        [-7, 7].forEach(f => { const c = B(f, r * (W + .2), 13.4); poly([add(c, [0, 0, 2.2]), add(c, [1.7, 0, 0]), add(c, [0, 0, -2.2]), add(c, [-1.7, 0, 0])], G, .17, { d: D0 + .55, flat: 1, noline: 1 }); });
      });
      if (S > .05) { poly([B(11.6, -4, 18.6), B(11.6, 4, 18.6), B(12.6, W, 13), [12.4 + fl, W, y], [13 + fl, 0, y - 1], [12.4 + fl, -W, y], B(12.6, -W, 13)], col, .2, { d: D0 + 6 }); stick([12.6 + fl, W, y + .2], [13.2 + fl, 0, y - .8], .45, G, 6.4, { d: D0, noline: 1 }); stick([12.6 + fl, -W, y + .2], [13.2 + fl, 0, y - .8], .45, G, 6.4, { d: D0, noline: 1 }); }
      if (S < -.05) { poly([B(-12.8, -4, 18.8), B(-12.8, 4, 18.8), B(-13.6, W, 13), [-13.4 + fl, W, y], [-14 + fl, 0, y - 1], [-13.4 + fl, -W, y], B(-13.6, -W, 13)], col, .2, { d: D0 + 6 }); [-W, W].forEach(r => stick([-13.6 + fl, r, y + .2], [-14.2 + fl, 0, y - .8], .45, G, 6.4, { d: D0, noline: 1 })); }
    } else { // saddle cloth
      [-1, 1].forEach(r => { if (r * C > -.05 || Math.abs(C) < .05) poly([B(-5, r * 2.8, 19), B(4, r * 2.8, 19), B(4.4, r * 5.2, 14), B(3.6, r * 5.2, 10.8), B(-.4, r * 5.3, 9.8), B(-4.8, r * 5.2, 10.8), B(-5.2, r * 5.2, 14)], col, .2, { d: D0 + (r * C > 0 ? .5 : .1) }); });
      if (S > .05) band(...B(9.4, 0, 14.5), 4.4, 3.6, 1.2, LEATHER, 5);
    }
    tube([B(-4.6, 0, 20.4), B(-2, 0, 19.2), B(2, 0, 19.2), B(4.2, 0, 20.6)], [1.6, 1.8, 1.8, 1.3], '#6b3f22', .6, { d: D0 });
    return { bob: bob - pit * 1, lean: pit };
  }
  const r0 = k => k.plume;
  function rider(type, col, age, st, fr) {
    const kn = type === 'knight', run = st === 'walk', dr = type === 'dragoon', late = age > 4;
    const h = horse(col, age, st, fr, dr ? { coat: '#5d3a26', mane: '#241813', sock: '#eadfcb', blaze: 1 } : kn && late ? { coat: '#3f3532', mane: '#1f1918', plume: 1, muz: '#6b5a52' } : kn ? { coat: age >= 4 ? '#e4ddd0' : '#77706c', mane: age >= 4 ? '#b9ac98' : '#35302f', barded: 1, plume: age >= 4, muz: '#8a7a70' } : { coat: age >= 3 ? '#b06a35' : '#96602f', mane: '#33201a', sock: age >= 3 ? '#eadfcb' : null, blaze: 1 });
    const o = { seat: 1, hip: 20, bob: h.bob, lean: .1 + (run ? .08 : 0), flut: run ? 2 + sin(fr / 8 * 4 * PI) * .9 : fr % 2 ? .4 : 0, f0: -.4 };
    const b = o.bob; o.hL = [6.6, -1.4, 23.4 + b];
    if (kn) {
      o.s = { skin: SKINS[0], torso: col, arm: MAIL, fore: STEEL, glove: '#8f99a3', legs: MAIL, boot: age >= 4 ? BRIGHT : STEEL, breast: age >= 4 ? '#e8edf0' : null, pauldron: age >= 4 ? BRIGHT : STEEL, hat: 'helm', closed: 1, metal: age >= 4 ? '#e9eef0' : '#c2cbd2', rim: age >= 4 ? BRASS : '#7d8790', plume: age >= 4 ? col : null, crest: age < 4 ? col : null, emblem: tone(col, .75), belt: LEATHER };
      if (late) Object.assign(o.s, { arm: col, fore: '#fbf4e2', glove: '#f3ecda', legs: '#efe7d4', boot: '#2f2521', pauldron: null, hat: 'cap', closed: 0, metal: '#e2b04a', hair: HAIRS[0], plume: tone(col, .1), skirt: 3 });
      let w, c; if (st === 'attack') { const t = at6([-1, -3.5, -4.5, 5, 4, 0], fr); c = [2 + t, 5.4, 23.6 + b]; w = dirA(at6([62, 84, 90, 99, 99, 75], fr), -.12); o.lean = at6([.05, -.02, -.05, .28, .25, .1], fr); }
      else { c = [3.4, 6, 23 + b]; w = dirA(run ? 22 : 8, .06); }
      o.hR = c; const D = V(c).d + 1.6, L = 21, t = add(c, w, L);
      tube([add(c, w, -7), add(c, w, 1.6), t], [.95, 1, .55], '#efe3c8', 0, { d: D }); [.2, .45, .7].forEach(q => stick(add(c, w, 1 + q * L), add(c, w, 3.4 + q * L), .55, col, 0, { d: D + .01, noline: 1 }));
      tube([add(c, w, 1.2), add(c, w, 2.4)], [2, 1], STEEL, 0, { d: D + .02 }); tube([t, add(t, w, 3.8)], [1.1, .15], BRIGHT, 0, { d: D + .03 });
      const e = Math.abs(w[2]) > .6 ? [-1, 0, -.15] : [0, 0, -1], q0 = add(t, w, -1); poly([q0, add(add(q0, e, 7 + o.flut * .5), w, -1), add(add(q0, e, 4.8), w, -2.6), add(add(q0, e, 7 + o.flut * .5), w, -4.4), add(q0, w, -5)], col, 0, { d: D + .04 });
      person(o); if (!late) shield([3.6, -6, 20.5 + b], [.35, -.9, .1], 4.7, col, 4, 2.4);
    } else if (dr) {
      o.s = Object.assign(coat(col, 'dragoon'), { hat: 'cap', metal: '#e2b04a', crest: '#2b2226', skirt: 3, shin: null });
      if (st === 'attack') { const w = dirA(at6(AIM, fr), -.03), k = at6([.2, .8, 1, .8, .8, .3], fr); o.twist = .6; o.lean = at6([.05, .05, .06, -.08, -.02, .05], fr); o.hR = [2.6 - (fr === 3 ? 1.2 : 0), 3.4, 23.6 + k * 3.4 + b]; o.hL = add(o.hR, w, 6.2); o.hL[1] -= 1.2; const t = musket(o.hR, w, V(o.hR).d + 1.8); flash(t, w, fr); }
      else { const w = dirA(-6, -.42); o.hR = [4.4, 4.6, 22.4 + b]; musket(add(o.hR, w, 1), w, V(o.hR).d + 1.8); }
      person(o);
    } else {
      o.s = { skin: SKINS[1], hair: HAIRS[1], torso: col, arm: age >= 4 ? MAIL : CREAM, fore: LEATHER, legs: '#8b7350', boot: '#5a3822', hat: ['', 'cap', 'cap', 'nasal', 'nasal', 'tricorne'][age], metal: ['', '#8d6238', '#8d6238', STEEL, BRIGHT, BRASS][age], cape: tone(col, -.18), capeLen: 10, feather: tone(col, .6), under: age > 2 ? tone(col, .6) : null, belt: LEATHER };
      if (late) Object.assign(o.s, { arm: col, fore: tone(col, .62), legs: '#efe7d4', boot: '#2f2521', lace: BRASS });
      let w; if (st === 'attack') { const sd = at6([.35, .5, .5, .35, .1, .1], fr); o.lean = at6([.05, -.02, -.05, .3, .32, .15], fr); o.hR = add([o.f0 + 8 * sin(o.lean), 4, 27 + b], dirA(at6([70, 25, 0, 100, 130, 100], fr), sd * .8), 8); w = dirA(at6([20, -30, -55, 100, 135, 70], fr), sd); if (fr === 3) swoosh([3, 5, 27 + b], 10, 18, -20, 95, .5, .35); }
      else { o.hR = [3, 6.2, 21 + b]; w = dirA(run ? 45 : 25, .35); }
      sword(o.hR, w, 12, age); person(o);
    }
  }

  // A merchant on a laden packhorse: baskets either side, rolled cloth behind the saddle.
  function trader(col, age, st, fr, full) {
    const run = st === 'walk', h = horse(col, age, run ? 'walk' : 'idle', fr, { coat: '#8a6a4c', mane: '#3a271c', sock: '#d9c7a8', blaze: 1 }), b = h.bob, far = C >= 0 ? -1 : 1, D0 = V([0, 0, 14]).d;
    [far, -far].forEach((r, i) => { if (!i && Math.abs(C) > .5) return; const d = D0 + (i ? 6 : -6), w = r * 6.6; box(-11.6, -3.4, w - 2.4, w + 2.4, 9.4 + b, 17.4 + b, '#b5803f', 0, { d }); for (const u of [11.4, 14]) stick([-11.8, w + r * 2.5, u + b], [-3.2, w + r * 2.5, u + b], .4, '#7a5230', .1, { d, noline: 1 }); ball([-9.6, w, 18 + b], 2.1, full ? '#f0c24a' : '#c8503c', .1, { d }); ball([-6, w, 18.2 + b], 2.2, full ? '#ffd76a' : '#e6b44a', .12, { d }); });
    tube([[-9.2, -5.4, 21.4 + b], [-9.2, 5.4, 21.4 + b]], [2.3, 2.3], tone(col, .1), 0, { d: D0 + (S < -.05 ? 7 : .5) }); tube([[-7.4, -4.6, 24.2 + b], [-7.4, 4.6, 24.2 + b]], [1.8, 1.8], '#efe0ba', 0, { d: D0 + (S < -.05 ? 7.1 : .6) });
    const o = { seat: 1, hip: 20, bob: b, lean: .06, flut: run ? 1.6 : 0, f0: -.2 }; o.hL = [6.6, -1.4, 23.4 + b]; o.hR = [6, 2, 23 + b];
    o.s = { skin: SKINS[1], hair: HAIRS[1], trim: col, torso: '#efe4c6', arm: CREAM, fore: SKINS[1], legs: '#7a5a40', boot: '#5a3822', hat: age > 4 ? 'tricorne' : 'straw', felt: '#4a382c', cape: col, capeLen: 9, belt: LEATHER, under: tone(col, .4) }; person(o);
  }

  // ---------- siege ----------
  function wheel(f, r, R, rot, bias = 0) {
    const sd = Math.sign(r), n = [0, sd, 0], D = V([f, r, R]).d + bias, vis = r * C > .05 ? 1 : 0, face = [f, r + sd * .9, R], pt = (c, a, k) => [c[0] + cos(a) * k, c[1], c[2] + sin(a) * k];
    const ring = (c, k) => { const q = []; for (let i = 0; i < 20; i++) q.push(pt(c, i / 20 * 2 * PI, k)); return q; };
    poly(ring([f, r - sd * .9, R], R), '#4b2f1c', 0, { d: D }); poly(ring([f, r, R], R), '#4b2f1c', .01, { d: D, noline: 1 });
    const fc = vis || Math.abs(C) < .05 ? face : [f, r - sd * .9, R];
    poly(ring(fc, R), '#6e6a66', .02, { d: D, lw: .8 }); poly(ring(fc, R - .8), '#a06d3e', .03, { d: D, noline: 1 }); poly(ring(fc, R - 1.9), '#55361f', .04, { d: D, noline: 1 });
    for (let i = 0; i < 3; i++) stick(pt(fc, rot + i * PI / 3, R - 1), pt(fc, rot + i * PI / 3 + PI, R - 1), .55, '#b27c48', .05, { d: D, noline: 1 });
    ball(fc, 1.3, '#6e6a66', .06, { d: D, lw: .7 });
  }
  function ram(col, st, fr) {
    const run = st === 'walk', rot = run ? -fr / 8 * PI / 3 : .4, jig = run ? (fr % 2 ? .35 : 0) : 0, sl = st === 'attack' ? at6([-2, -6.5, -8, 8, 5, 1], fr) : run ? sin(fr / 8 * 2 * PI) * 1 : 0;
    const L = 20, W = 8.6, E = 13.4 + jig, T = 27 + jig, far = C >= 0 ? -1 : 1;
    [-13, 13].forEach(f => [-1, 1].forEach(r => wheel(f, r * 10, 5, rot, r === far ? -30 : 14)));
    [far, -far].forEach((r, i) => { const d = i ? 8 : -22; box(-L, L, r * W - 1, r * W + 1, 4.4 + jig, 7.2 + jig, WOOD, 0, { d }); [-L + 1.4, 0, L - 1.4].forEach(f => box(f - 1, f + 1, r * W - .9, r * W + .9, 7 + jig, E + .8, DWOOD, 0, { d: d + .5 })); });
    [-L + 1, L - 1].forEach(f => box(f - 1, f + 1, -W, W, 4.6 + jig, 7 + jig, DWOOD, 0, { d: f * S > 0 ? 6 : -21 }));
    // log on ropes
    const lu = 10.4 + jig + Math.abs(sl) * .08, toUs = S > .05, dl = toUs ? 10 : -6;
    [-11, 10].forEach(f => [-1, 1].forEach(r => stick([f + sl, r * 2, lu + 1], [f, r * 1.5, 23], .4, '#d2b27a', 0, { d: dl - 1 })));
    tube([[-17 + sl, 0, lu], [22 + sl, 0, lu]], [3, 3], '#8d5b33', 0, { d: dl }); [-12, 4, 17].forEach(f => stick([f + sl, 0, lu], [f + 1.4 + sl, 0, lu], 3.15, '#5f5a58', .05, { d: dl, noline: 1 }));
    tube([[22 + sl, 0, lu], [25.5 + sl, 0, lu], [28.6 + sl, 0, lu]], [3.5, 3.1, 1.3], '#7f868d', .1, { d: dl });
    if (S < -.05) { ball([-17.4 + sl, 0, lu], 2.7, '#d9ab70', 12.5, { d: 0 }); ball([-17.6 + sl, 0, lu], 1.3, '#b98448', 12.6, { d: 0, noline: 1 }); }
    // roof
    const ov = L + 2.4, gable = f => { const s = f > 0 ? 1 : -1; if (s * S <= .05) return; const d = 16; poly([[f, -W, E], [f, W, E], [f, 0, T - 1]], '#4a2e1c', 0, { d }); [-5, -2.5, 0, 2.5, 5].forEach(r => stick([f, r, E], [f, r, T - 1.6 - Math.abs(r) * 1.45], .3, '#7a5232', .1, { d, noline: 1 })); const c = [f + s * .4, 0, E + 4.8]; poly(circle3(c, [s, 0, 0], 3.1), BRASS, .2, { d }); poly(circle3(add(c, [s * .2, 0, 0]), [s, 0, 0], 2.3), col, .3, { d, noline: 1 }); };
    gable(L); gable(-L);
    [far, -far].forEach((r, i) => {
      const at = (f, t) => [f, r * (W + 3) * t, T - (T - E + 1.6) * t], q = (a, b, t0, t1) => [at(a, t0), at(b, t0), at(b, t1), at(a, t1)], c = q(-ov, ov, 0, 1);
      // skip the slope that faces away
      if (i === 0 && Math.abs(C) > .1 && r * C < 0 && Math.abs(C) > .9) return;
      const d = 18 + i, sx = -r * S, sh = sx * -.3 - (i ? 0 : .1);
      poly(c, tone('#a97643', sh), 0, { d, flat: 1 });
      for (let k = 1; k < 5; k++) stick(at(-ov, k / 5), at(ov, k / 5), .28, tone('#6b4526', sh * .5), .1, { d, noline: 1 });
      for (let k = 0; k < 9; k++) { const f = -ov + 3 + k * 5; stick(at(f, (k % 3) / 5), at(f, (k % 3) / 5 + .2), .25, '#6b4526', .1, { d, noline: 1 }); }
      poly(q(-8.5, 8.5, 0, 1.04), tone(col, sh), .2, { d, flat: 1, lw: .9 }); [-7, 7].forEach(f => stick(at(f, .02), at(f, 1), .55, tone(col, .6 + sh * .5), .3, { d, noline: 1 }));
      const m = at(0, .54), D2 = [at(0, .3), at(2.6, .54), at(0, .78), at(-2.6, .54)]; poly(D2, tone(col, .7 + sh * .3), .35, { d, flat: 1, noline: 1 });
    });
    stick([-ov - .6, 0, T + .2], [ov + .6, 0, T + .2], 1.15, DWOOD, 0, { d: 21 });
  }
  function catapult(col, st, fr) {
    const run = st === 'walk', rot = run ? -fr / 8 * PI / 3 : .4, j = run ? (fr % 2 ? .35 : 0) : 0, far = C >= 0 ? -1 : 1;
    const ang = st === 'attack' ? at6([-78, -84, -35, 12, 4, -50], fr) : -76, rock = !(st === 'attack' && fr >= 3), W = 7.6, L = 19, kick = st === 'attack' ? at6([0, 0, .3, 1.2, .5, 0], fr) : 0;
    [-12.5, 12.5].forEach(f => [-1, 1].forEach(r => wheel(f, r * 9.4, 5.2, rot, r === far ? -26 : 12)));
    const Y = 5.4 + j;
    [far, -far].forEach((r, i) => box(-L, L, r * W - 1.2, r * W + 1.2, Y, Y + 3.2, WOOD, 0, { d: i ? 6 : -18 }));
    [-L + 1.2, -6, 4, L - 1.2].forEach(f => box(f - 1.1, f + 1.1, -W, W, Y + .3, Y + 2.8, DWOOD, 0, { d: -10 + f * S * .2 }));
    tube([[-3, -W, Y + 3], [-3, W, Y + 3]], [2.1, 2.1], '#cfae76', 0, { d: -4 }); [-4, -1.5, 1.5, 4].forEach(r => stick([-3.4, r, Y + 4.8], [-2.4, r, Y + 1.2], .3, '#8f6f42', .1, { d: -4, noline: 1 }));
    // uprights + padded crossbar
    const F = 3.5, H = 22 + j, up = S * F;
    [far, -far].forEach((r, i) => { const d = i ? 8 : -12; stick([13, r * W, Y + 2.6], [F + .6, r * W, H - 2], 1.05, DWOOD, 0, { d: d - .5 }); stick([-9, r * W, Y + 2.6], [F - .6, r * W, H - 5], .9, DWOOD, 0, { d: d - .5 }); box(F - 1.4, F + 1.4, r * W - 1.2, r * W + 1.2, Y + 3, H + 1.6, WOOD, 0, { d }); ball([F, r * W, H + 2.2], 1.3, BRASS, .2, { d, lw: .8 }); });
    const cb = S < -.05 ? -2 : 9.5; tube([[F - .4, -W, H - 1.4], [F - .4, W, H - 1.4]], [1.9, 1.9], '#b48b56', 0, { d: S < -.05 ? 1 : 7.6 });
    // cloth hung from the front of the bar
    const wv = run ? sin(fr / 8 * 2 * PI) * .8 : kick * .8, dc = S > .05 ? 9.6 : S < -.05 ? .5 : 7.5;
    poly([[F + 1.7, -W + 1.4, H - .6], [F + 1.7, W - 1.4, H - .6], [F + 2.6 + wv, W - 1.4, H - 9.4], [F + 2.8 + wv, W / 2, H - 7.8], [F + 2.8 + wv, 0, H - 10.4], [F + 2.8 + wv, -W / 2, H - 7.8], [F + 2.6 + wv, -W + 1.4, H - 9.4]], col, 0, { d: dc });
    if (S > .05) { const c = [F + 2.5, 0, H - 4.6]; poly([add(c, [0, 0, 2.6]), add(c, [0, 2.1, 0]), add(c, [0, 0, -2.6]), add(c, [0, -2.1, 0])], tone(col, .7), .1, { d: dc, flat: 1, noline: 1 }); }
    // side pavise panels carry the colour in profile
    [far, -far].forEach((r, i) => { if (i || Math.abs(C) < .05) { const R1 = r * (W + 1.5); poly([[6, R1, Y + 9.5], [16.5, R1, Y + 7.6], [16.5, R1, Y + 2.4], [14, R1, Y + 1.2], [11.2, R1, Y + 2.4], [8.6, R1, Y + 1.2], [6, R1, Y + 2.4]], col, 0, { d: i ? 13 : -17 }); stick([6.2, R1, Y + 9.1], [16.3, R1, Y + 7.2], .5, tone(col, .6), .1, { d: i ? 13 : -17, noline: 1 }); } });
    // arm
    const pv = [-3, 0, Y + 3.2], w = dirA(ang), tip = add(pv, w, 21), n = [cos(ang * RAD), 0, -sin(ang * RAD)], da = S > .05 ? 5 : 8.5;
    tube([add(pv, w, -2), add(pv, w, 10), tip], [1.7, 1.35, 1.1], '#a87443', 0, { d: da }); [4, 9, 14].forEach(k => stick(add(pv, w, k), add(pv, w, k + .9), 1.55, '#5f5a58', .05, { d: da, noline: 1 }));
    const cup = add(tip, w, 2); if (rock) ball(add(cup, n, 2.3), 3, '#9b9a96', .1, { d: da });
    tube([add(cup, w, -2.6), add(cup, n, -.5), add(cup, w, 2.6)], [1.1, 1.7, 1.1], '#6d4626', .2, { d: da });
    stick([-15.5, -W, Y + 3.6], [-15.5, W, Y + 3.6], .95, '#96653a', 0, { d: S < -.05 ? 7 : -8 });
    if (ang < -40) [-1.4, 1.4].forEach(r => stick([-15.5, r, Y + 3.8], add(add(pv, w, 15), [0, r * .5, 0]), .32, '#d9bd86', .3, { d: da }));
    // pennant
    const r = -far * W, q = [F, r, H + 3]; stick(q, add(q, [0, 0, 7.5]), .45, DWOOD, 0, { d: 8.4 }); const z = add(q, [0, 0, 7.4]); poly([z, add(z, [-7.5, 0, -1.4 - wv]), add(z, [0, 0, -4.2])], col, .1, { d: 8.4 });
  }

  function cannon(col, st, fr) {
    const run = st === 'walk', rot = run ? -fr / 8 * PI / 3 : .4, j = run ? (fr % 2 ? .3 : 0) : 0, kick = st === 'attack' ? at6([0, 0, 0, -4.2, -2.6, -.8], fr) : 0, far = C >= 0 ? -1 : 1, X = f => f + kick, R = 7.4, U = 9.6 + j;
    [-1, 1].forEach(r => wheel(X(2), r * 8.4, R, rot - kick * .12, r === far ? -24 : 13));
    stick([X(2), -8, R], [X(2), 8, R], 1.2, DWOOD, 0, { d: -6 });
    // trail and cheeks in the town's colour, with iron bands
    const tr = S > .05 ? -9 : S < -.05 ? 5 : -3; [far, -far].forEach((r, i) => { const d = i ? tr + 1.5 : tr; solid([[X(-19), r * 1.6, .6], [X(8), r * 4, 6 + j], [X(8), r * 2.4, 6 + j], [X(-19), r * .2, .6]], [[X(-19), r * 1.6, 3.4], [X(8), r * 4, 11 + j], [X(8), r * 2.4, 11 + j], [X(-19), r * .2, 3.4]], tone(col, -.08), 0, { d }); });
    stick([X(-19.5), 0, 2.4], [X(-16.5), 0, 3.2], 1.5, '#5f5a58', .1, { d: tr + 2 });
    // barrel: bronze, raised a little at the muzzle
    const w = norm([1, 0, .13]), a = [X(-6), 0, U], q = k => add(a, w, k), D = 6;
    ball(q(-2.4), 1.2, '#9c6c2e', 0, { d: D - .1 }); tube([q(-1), q(5), q(13), q(20)], [3.4, 3.2, 2.5, 2.2], '#ad7a38', 0, { d: D });
    [[.4, 3.5], [6, 3.3], [12.4, 2.7]].forEach(k => stick(q(k[0]), q(k[0] + 1), k[1], '#d6a550', .05, { d: D, lw: .7 })); tube([q(19.4), q(21.4)], [2.9, 2.7], '#c9963f', .06, { d: D });
    if (S > -.2) { const m = q(21.9); poly(circle3(m, w, 1.6, 14), '#241812', .1, { d: D, noline: 1, flat: 1 }); }
    [-1, 1].forEach(r => { if (r * C > .1) ball([X(3), r * 3.3, U + .6], 1.1, '#6d747b', .2, { d: D, lw: .7 }); });
    if (!run && st !== 'attack') [[-9, 6.6, 1.5], [-6.4, 7.4, 1.5], [-7.8, 6.8, 3.4]].forEach(b => ball([b[0], -far * b[1], b[2]], 1.5, '#4c4a50', 15, { d: 0 })); // a few balls at the ready
    if (st === 'attack') flash(q(22), w, fr, 2.1);
  }

  // The Age of Steam. A riveted fort on wheels, with a gun in a turning turret and a funnel behind it
  function landship(col, st, fr) {
    const run = st === 'walk', rot = run ? -fr / 8 * PI / 3 : .3, j = run ? (fr % 2 ? .4 : 0) : fr % 2 && st === 'idle' ? .15 : 0, kick = st === 'attack' ? at6([0, 0, 0, -3, -1.8, -.6], fr) : 0, iron = '#6c7480', far = C >= 0 ? -1 : 1, z = u => u + j;
    [far, -far].forEach((r, i) => [-12, 0, 12].forEach(f => wheel(f, r * 9.6, 5, rot, i ? 16 : -26)));
    const sl = (a, b, w0, w1, u0, u1, c, d) => solid([[a[0], -w0, u0], [b[0], -w0, u0], [b[0], w0, u0], [a[0], w0, u0]], [[a[1], -w1, u1], [b[1], -w1, u1], [b[1], w1, u1], [a[1], w1, u1]], c, 0, { d });
    sl([-18, -18], [18, 20], 8.4, 8.8, z(3), z(8), '#4e545f', -3); sl([-18, -13], [20, 14], 8.8, 6.4, z(8), z(16), iron, 1);
    sl([-18.4, -18.4], [20.4, 20.4], 9, 9, z(7.4), z(9), col, .6); // the town's colour runs all round
    [-1, 1].forEach(r => { if (r * C > .1) [-9, -2, 5].forEach(f => stick([f, r * 8, z(12)], [f + 3, r * 8, z(12)], .7, '#1f1a22', 0, { d: 2, noline: 1 })); });
    if (S > .1) [-3, 3].forEach(r => ball([18, r, z(11)], 1.2, '#ffd87a', 0, { d: 3, lw: .7 }));
    // funnel, then the turret; whichever is further from us first
    const fd = -11 * S * .87 + 12, td = 3 * S * .87 + 14; tube([[-10, 0, z(15)], [-10, 0, z(26)]], [2.6, 2.4], '#3c3f4a', 0, { d: fd }); stick([-10, 0, z(25)], [-10, 0, z(25.8)], 2.9, '#4a4650', 0, { d: fd + .1 });
    tube([[3, 0, z(16)], [3, 0, z(19)]], [7, 6.4], iron, 0, { d: td }); ball([3, 0, z(20)], 5.4, tone(iron, .12), 0, { d: td + .1 }); ball([1, 0, z(24.4)], 1.8, '#d6a550', 0, { d: td + .2 });
    const g0 = [8 + kick, 0, z(20)], m = [22 + kick, 0, z(21)], gd = S < -.05 ? td - .3 : td + .4; tube([g0, m], [2.3, 1.8], '#8d6a38', 0, { d: gd }); stick([20.4 + kick, 0, z(20.9)], add(m, [.6, 0, 0]), 2.5, '#d6a550', 0, { d: gd + .1 }); if (S > -.2) poly(circle3(add(m, [1, 0, 0]), [1, 0, .05], 1.3, 12), '#241812', .1, { d: gd + .1, noline: 1, flat: 1 });
    if (run || st === 'idle') for (let i = 0; i < 3; i++) glow([-10 - i * 2.4 - (run ? i * 2 : 0), 0, 29 + i * 4 + fr % 4 * .8], 3 + i * 1.3, '#e8e4e0', .5 - i * .13, 22);
    if (st === 'attack') flash(add(m, [2, 0, 0]), [1, 0, .05], fr, 1.9);
  }
  // A crank-turned gun with a ring of barrels, behind a small shield
  function repeater(col, st, fr) {
    const run = st === 'walk', rot = run ? -fr / 8 * PI / 3 : .4, j = run ? (fr % 2 ? .3 : 0) : 0, fire = st === 'attack', kick = fire ? -(fr % 2) * .8 : 0, far = C >= 0 ? -1 : 1, X = f => f + kick, U = 10.6 + j, tr = S > .05 ? -9 : S < -.05 ? 5 : -3;
    [-1, 1].forEach(r => wheel(X(0), r * 8, 6.8, rot, r === far ? -24 : 13)); stick([X(0), -7.6, 6.8], [X(0), 7.6, 6.8], 1.1, DWOOD, 0, { d: -6 });
    [far, -far].forEach((r, i) => solid([[X(-18), r * 1.5, .6], [X(4), r * 3.4, 6 + j], [X(4), r * 2, 6 + j], [X(-18), r * .2, .6]], [[X(-18), r * 1.5, 3], [X(4), r * 3.4, 9.6 + j], [X(4), r * 2, 9.6 + j], [X(-18), r * .2, 3]], tone(col, -.08), 0, { d: tr + i * 1.5 }));
    const D = 6, turn = fire ? fr * .5 : 0; tube([[X(-6), 0, U], [X(2), 0, U]], [3.1, 3.1], '#c9963f', 0, { d: D });
    const B = []; for (let i = 0; i < 6; i++) { const a = turn + i * PI / 3; B.push([cos(a) * 1.9, sin(a) * 1.9]); } B.sort((a, b) => P(0, a[0], a[1]).d - P(0, b[0], b[1]).d); B.forEach((b, i) => stick([X(2), b[0], U + b[1]], [X(17), b[0], U + b[1]], .85, '#7d8592', 0, { d: D + .1 + i * .01, lw: .8 }));
    [8, 15].forEach(k => stick([X(k), 0, U], [X(k + .6), 0, U], 2.7, '#d6a550', 0, { d: D + .3, lw: .8 }));
    // the shield stands across the barrels in the town's colour
    const w = 6.6, sh = [[X(3.4), -w, U - 5], [X(3.4), w, U - 5], [X(2), w, U + 6], [X(2), w * .5, U + 8], [X(2), -w * .5, U + 8], [X(2), -w, U + 6]]; poly(sh, tone(col, .05), 0, { d: S > 0 ? D - .2 : D + .5 }); if (S > .1) poly(circle3([X(3), 0, U + 5.2], [1, 0, 0], 1.6, 10), '#d6a550', .1, { d: D - .2, lw: .7 });
    stick([X(-1), 0, U + 2], [X(-1), 0, U + 8], 1.5, '#8a8f9a', 0, { d: D + .2 }); // the box of cartridges
    { const a = fire ? fr * PI / 3 : .5, q = [X(-6), -far * 3.4, U]; stick(q, add(q, [cos(a) * 3, 0, sin(a) * 3]), .7, '#5a4a44', 0, { d: D + .6 }); }
    if (fire && fr % 2) { const t = [X(18), 0, U]; glow(add(t, [2, 0, 0]), 6, '#ffd05a', .9, 9); tube([t, [X(21), 0, U], [X(25), 0, U]], [.8, 1.5, .2], '#ffe9a0', 10, { noline: 1 }); }
  }

  // ---------- corpses ----------
  function corpseParts(type, col) {
    if (['ram', 'catapult', 'cannon', 'landship', 'repeater'].includes(type)) {
      if (type === 'landship') { const iron = '#5c636e'; tube([[-12, 6, 3], [-2, 9, 3]], [2.6, 2.4], '#3c3f4a', 6); ball([8, -5, 3], 5, iron, 5); tube([[10, -4, 4], [21, 0, 2]], [2, 1.7], '#8d6a38', 7); }
      const plank = (f, r, a, l, u, c) => stick([f - cos(a) * l, r - sin(a) * l, u], [f + cos(a) * l, r + sin(a) * l, u + 1], 1.2, c, u);
      [[-6, 3, .3, 12, 1.2, WOOD], [5, -5, -.5, 11, 1.2, DWOOD], [2, 6, 1.4, 8, 1.4, '#96653a'], [-9, -5, 2, 8, 2, DWOOD], [6, 3, .1, 13, 3, WOOD], [-3, -2, -1, 9, 4, '#a87443']].forEach(p => plank(...p));
      poly([[-9, -4, 4], [2, -7, 5.6], [6, 0, 5.4], [3, 5, 3], [-6, 5, 4.2]], col, 6); stick([-7, 0, 4.6], [4, -3, 5.8], .5, tone(col, .6), 8, { noline: 1 });
      const wh = (f, r, u) => { const c = [f, r, u]; poly(circle3(c, [.1, .1, 1], 5), '#5b3b24', 5); poly(circle3(add(c, [0, 0, .5]), [.1, .1, 1], 4), '#a06d3e', 5.2, { noline: 1 }); poly(circle3(add(c, [0, 0, .6]), [.1, .1, 1], 2.8), '#55361f', 5.3, { noline: 1 }); stick([f - 4, r, u + .8], [f + 4, r, u + .8], .55, '#b27c48', 6, { noline: 1 }); stick([f, r - 4, u + .8], [f, r + 4, u + .8], .55, '#b27c48', 6, { noline: 1 }); };
      wh(12, 6, 1); wh(-13, -7, 1.4);
      if (type === 'ram') tube([[-4, 9, 3], [17, -5, 3]], [2.8, 2.8], '#8d5b33', 5), ball([18.5, -6, 3], 3, '#7f868d', 6); else if (type === 'cannon' || type === 'repeater') tube([[-9, 7, 2.6], [2, 2, 3.4], [12, -4, 3]], [3.4, 3, 2.5], '#ad7a38', 6.5), stick([11.4, -3.6, 3], [13, -4.6, 3], 2.9, '#c9963f', 7); else if (type === 'catapult') ball([13, -6, 2.4], 3, '#9b9a96', 6);
      return;
    }
    const lie = dx => (f, r, u) => [12 - u + dx[0], r + dx[1], 2 + f * .45];
    const flat = (s, dx) => {
      xf = lie(dx); lying = true; Object.assign(s, { cape: null, quiver: 0, apron: null, emblem: null, belt: s.belt });
      person({ s, fL: [1, -.4, 1.6], fR: [-1, .4, .3], hL: [0, -10, 14], hR: [1, 8.6, 22], lean: 0 }); xf = null; lying = false;
    };
    if (type === 'wolf') { const side = C >= 0 ? 1 : -1; xf = (f, r, u) => [f, side * (8 - u), 2.4 + r * .7 * side]; lying = true; wolf('idle', 0); xf = null; return; }
    if (type === 'hero') {
      poly([[11, -6, .4], [11, 6, .4], [-4, 9.5, .4], [-9, 6, .4], [-10, -3, .4], [-5, -9, .4]], col, -20); flat(Object.assign(champion(col, 3), { plume: null, skirt: 3, hemW: 3.6, hemD: 3 }), [0, 0]);
      sword([-9, 9.5, .8], norm([.9, .2, 0]), 16, 4, 1); hearthShield([4, -11, 1], [.12, -.12, 1], 5.4, col, 3, 0); return;
    }
    if (type === 'scout' || type === 'knight' || type === 'dragoon') {
      const kn = type === 'knight', side = C >= 0 ? 1 : -1; lying = true;
      xf = (f, r, u) => [f, side * (13 - u), 4 + r * .75 * side];
      horse(col, 3, 'idle', 0, kn ? { coat: '#77706c', mane: '#35302f' } : { coat: '#96602f', mane: '#33201a' }); xf = null;
      const d = parts.length; flat(type === 'dragoon' ? coat(col, type) : gear(col, 3, kn ? 'footman' : 'skirmisher'), [-3, side * 11]); for (let i = d; i < parts.length; i++) parts[i].d += 16;
      return;
    }
    if (type === 'villager') flat({ skin: SKINS[0], hair: HAIRS[0], torso: col, legs: '#8d7250', boot: '#73502f', arm: tone(col, .12), fore: SKINS[0] }, [0, 0]);
    else if (type === 'healer') { flat(Object.assign(robe(col, 3), { skirt: 5.5, hemW: 3.4, hemD: 3 }), [0, 0]); stick([-12, 10, .8], [11, 8, .8], .65, '#96683c'); ball([13, 7.8, 1.4], 1.6, '#e8c878'); box(-3, 1.5, -10.5, -7, 0, 3, '#8f5f34'); }
    else flat(type === 'musketeer' ? coat(col, type) : gear(col, 3, type), [0, 0]);
    const h = [-8, 9, .8];
    if (type === 'footman' || type === 'guard') sword(h, norm([-.8, .5, 0]), type === 'guard' ? 17 : 12, 3, type === 'guard');
    else if (type === 'spearman' || type === 'skirmisher') { const l = type === 'spearman' ? 13 : 8; stick([-l, 9.5, .8], [l, 7, .8], .6, '#9a6a3b'); tube([[l, 7, .8], [l + 4, 6.6, .8]], [1.2, .2], STEEL); }
    if (type === 'footman' || type === 'skirmisher') shield([5, -10, 1], [.1, -.1, 1], type === 'footman' ? 5 : 3.9, col, 2);
    if (type === 'musketeer') stick([-10, 9.5, .8], [2, 9, .8], .9, '#8a5230'), stick([2, 9, 1], [13, 8, 1], .6, '#6d747b');
    if (type === 'archer') tube([[-8, 8, .8], [-4, 11, .8], [1, 11.6, .8], [6, 9, .8]], [.4, .8, .8, .4], '#a5512c');
  }

  // ---------- output ----------
  function finish(k = 1) {
    bx0 *= k; by0 *= k; bx1 *= k; by1 *= k;
    parts.sort((a, b) => a.d - b.d || a.i - b.i);
    const x0 = Math.floor(bx0 * 2) / 2, y0 = Math.floor(by0 * 2) / 2, w = Math.ceil((bx1 - x0) * 2) / 2, h = Math.ceil((by1 - y0) * 2) / 2;
    const c = document.createElement('canvas'); c.width = w * SS; c.height = h * SS;
    const g = c.getContext('2d'); g.setTransform(SS * k, 0, 0, SS * k, -x0 * SS, -y0 * SS);
    for (let i = 0; i < parts.length; i++) parts[i].fn(g);
    parts = []; return { c, ax: -x0, ay: -y0, w, h };
  }
  // Two-generation cache with a pixel budget: sprites still in use move to the young half, the rest is dropped.
  let young = new Map(), old = new Map(), px = 0; const HALF = 5.5e6; // device pixels per half, about 44 MB in all
  function keep(k, s) {
    const n = s.c.width * s.c.height;
    if (px + n > HALF) { old = young; young = new Map(); px = 0; }
    px += n; young.set(k, s); return s;
  }
  function find(k) { let s = young.get(k); if (!s && (s = old.get(k))) { old.delete(k); keep(k, s); } return s; }
  const FR = { idle: 2, walk: 8, attack: 6, work: 6 };
  const frames = st => FR[st] || 2;
  // world facing -> one of 8 screen directions: 0 E, 1 SE, 2 S, 3 SW, 4 W, 5 NW, 6 N, 7 NE
  const dirOf = f => ((Math.round((f || 0) / (PI / 4) + 1) % 8) + 8) % 8;
  const FOOT = { healer, footman, spearman, archer, skirmisher, guard, musketeer };

  function get(type, color, age, f, st, frame, extra) {
    if (!FR[st]) st = 'idle';
    const vil = type === 'villager', n = FR[st];
    if (type === 'healer') { if (st === 'attack') st = 'work'; } else if (st === 'work' && !vil && type !== 'hero') st = 'attack';
    age = max(1, min(5, age | 0 || 1)); frame = ((Math.floor(frame || 0) % n) + n) % n;
    let carry = '', wk = '', v = 0; const d = dirOf(f);
    if (vil) {
      v = ((extra && extra.v) | 0) & 3; wk = extra && extra.wk || '';
      if (st === 'idle' || st === 'walk') carry = extra && extra.carry || '';
      if (st === 'idle' || carry) wk = ''; else if (st === 'work' && !wk) wk = 'build';
    } else if (type === 'trader') { age = max(2, age); if (st !== 'walk') st = 'idle'; frame %= FR[st]; carry = extra && extra.carry ? 'g' : ''; }
    else if (type === 'ram' || type === 'catapult' || type === 'cannon' || type === 'landship' || type === 'repeater') { age = 4; if (st === 'idle') frame = 0; }
    else if (type === 'guard' || type === 'knight') age = max(3, age);
    else if (type === 'musketeer' || type === 'dragoon') age = 5;
    else if (type === 'healer') age = max(2, age);
    else if (type === 'hero') { age = 1; v = max(1, min(5, (extra && extra.lv) | 0 || 1)); }
    else if (type === 'wolf') { age = 1; color = ''; }
    const key = type + color + age + d + st + frame + carry + '/' + wk + v;
    const hit = find(key); if (hit) return hit;
    begin(d);
    if (vil) villager(color, age, st, frame, carry, wk, v);
    else if (type === 'hero') hero(color, v, st, frame);
    else if (type === 'wolf') wolf(st, frame);
    else if (FOOT[type]) FOOT[type](color, age, st, frame);
    else if (type === 'trader') trader(color, age, st, frame, carry);
    else if (type === 'ram') ram(color, st, frame);
    else if (type === 'catapult') catapult(color, st, frame);
    else if (type === 'cannon') cannon(color, st, frame);
    else if (type === 'landship') landship(color, st, frame);
    else if (type === 'repeater') repeater(color, st, frame);
    else rider(type, color, age, st, frame);
    return keep(key, finish(type === 'hero' ? 1.14 : 1));
  }
  function corpse(type, color, f) {
    if (type === 'wolf') color = '';
    const d = dirOf(f), key = 'x' + type + color + d, hit = find(key); if (hit) return hit;
    begin(d); corpseParts(type, color); return keep(key, finish(type === 'hero' ? 1.14 : 1));
  }
  // Optional: build walk/attack sprites ahead of time, at most ms per call. Returns true once all are cached.
  function warm(type, color, age, ms = 3) {
    const end = performance.now() + ms;
    for (const st of type === 'healer' ? ['idle', 'walk', 'work'] : ['idle', 'walk', 'attack']) for (let d = 0; d < 8; d++) for (let i = 0; i < FR[st]; i++) {
      if (performance.now() > end) return false;
      get(type, color, age, d * PI / 4, st, i);
    }
    return true;
  }
  root.ART_UNITS = { get, frames, corpse, dirOf, warm };
})(typeof window !== 'undefined' ? window : globalThis);
