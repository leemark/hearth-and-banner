'use strict';
/* Painted ground, trees, resources and animals. Everything is generated once and cached. */
(function (root) {
  const D = root.DATA, TAU = Math.PI * 2;
  const S = 1.5, PX = 512 * S, SS = 2;        // ground pixels per logical px, chunk size in pixels, sprite resolution
  const OUT = 'rgba(40,22,14,.6)';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
  const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const css = (c, a) => a === undefined ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  function rngOf(a) { a = Math.imul(a | 0, 2654435761) ^ 0x5bd1e995; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const hash = (x, y, k) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(k | 0, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }

  // ---------- noise: one tileable 256x256 table of fractal noise, values about 0..1
  const NZ = (() => {
    const r = rngOf(77), O = new Float32Array(65536);
    for (const [cell, amp] of [[64, .42], [32, .28], [16, .17], [8, .09], [4, .04]]) {
      const n = 256 / cell, T = Float32Array.from({ length: n * n }, r);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const i = x / cell | 0, j = y / cell | 0; let u = x / cell - i, v = y / cell - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const i1 = (i + 1) % n, j1 = (j + 1) % n;
        O[y * 256 + x] += amp * mix(mix(T[j * n + i], T[j * n + i1], u), mix(T[j1 * n + i], T[j1 * n + i1], u), v);
      }
    }
    let lo = 9, hi = -9; for (const v of O) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return O.map(v => (v - lo) / (hi - lo));
  })();
  const nz = (x, y) => { // bilinear sample
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = (j & 255) << 8, b = (j + 1 & 255) << 8, p = i & 255, q = i + 1 & 255;
    return (NZ[a + p] * (1 - u) + NZ[a + q] * u) * (1 - v) + (NZ[b + p] * (1 - u) + NZ[b + q] * u) * v;
  };

  // ---------- painted, tileable ground textures (512 x 512 ground pixels), rgb + height in alpha slot
  const TX = 512, texCache = {};
  const LOOK = {
    green: { a: 'grass', b: 'dry', c: 'earth', litter: [66, 88, 42] },
    amber: { a: 'grass', b: 'leafy', c: 'leafy', litter: [128, 82, 40] },
    dune: { a: 'sand', b: 'sand', c: 'earth', litter: [150, 132, 74] },
    frost: { a: 'snow', b: 'snow', c: 'earth', litter: [176, 190, 200] },
  };
  function paintTex(kind, col, seed) {
    const c = canvas(TX, TX), g = c.getContext('2d', { willReadFrequently: true }), r = rngOf(seed), im = g.createImageData(TX, TX), d = im.data;
    const soft = kind === 'snow' ? .10 : kind === 'sand' ? .13 : .24, warm = kind === 'snow' ? [-10, -3, 8] : [14, 4, -10];
    for (let y = 0, o = 0; y < TX; y++) for (let x = 0; x < TX; x++, o += 4) {
      const big = NZ[((y + 40) & 255) << 8 | (x >> 1)], mid = NZ[((y * 2 + seed * 31) & 255) << 8 | (x + seed * 17 & 255)], fine = NZ[(y * 7 + x * 3 & 255) << 8 | (x * 5 + y * 2 & 255)];
      let v = (big - .5) * .9 + (mid - .5) * .8 + (fine - .5) * .25;
      if (kind === 'sand') v += Math.sin((y * 6 + x * 2) * TAU / 128 + big * 9) * .13 * sm(.35, .7, mid);
      const l = 1 + v * soft, w = (big - .5) * 1.2;
      d[o] = col[0] * l + warm[0] * w; d[o + 1] = col[1] * l + warm[1] * w; d[o + 2] = col[2] * l + warm[2] * w; d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const wrap = (x, y, m, f) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = x + i * TX, Y = y + j * TX; if (X > -m && Y > -m && X < TX + m && Y < TX + m) f(X, Y); } };
    g.lineCap = 'round';
    const blades = (n, len, spread, al) => {
      for (let k = 0; k < n; k++) {
        const x = r() * TX, y = r() * TX, t = r(), h = len * (.6 + r() * .8), lean = (r() - .45) * h * .8, dens = nz(x / 5, y / 5);
        const q = t < .5 ? mixc(col, [col[0] * .5, col[1] * .6, col[2] * .5], .25 + r() * spread) : mixc(col, [Math.min(255, col[0] * 1.45 + 18), Math.min(255, col[1] * 1.34 + 14), col[2] * 1.05], .2 + r() * spread);
        g.strokeStyle = css(q, al * (.4 + dens * .7)); g.lineWidth = .8 + r() * .9;
        wrap(x, y, 12, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + lean * .2, Y - h * .6, X + lean, Y - h); g.stroke(); });
      }
    };
    const specks = (n, sz, dark, light, al) => {
      for (let k = 0; k < n; k++) {
        const x = r() * TX, y = r() * TX, s = sz * (.4 + r() * r() * 1.4), q = r() < .5 ? dark : light;
        g.fillStyle = css(mixc(col, q, .3 + r() * .7), al);
        const rot = (r() - .5) * .8; wrap(x, y, 8, (X, Y) => { g.beginPath(); g.ellipse(X, Y, s, s * .55, rot, 0, TAU); g.fill(); });
      }
    };
    const dk = col.map(v => v * .62), lt = col.map(v => Math.min(255, v * 1.25 + 10));
    if (kind === 'grass') { blades(9500, 6, .5, .55); specks(500, 1.3, dk, lt, .35); }
    else if (kind === 'dry') { blades(8200, 6.5, .55, .5); specks(900, 1.3, dk, [214, 200, 130], .4); }
    else if (kind === 'leafy') {
      blades(3600, 5, .5, .45);
      const L = [[190, 92, 36], [214, 138, 44], [150, 62, 34], [120, 92, 44], [226, 170, 70]];
      for (let k = 0; k < 3000; k++) { const x = r() * TX, y = r() * TX, q = L[r() * 5 | 0], a = r() * 3.1; g.fillStyle = css(mixc(col, q, .25 + r() * .5), .28 + nz(x / 4, y / 4) * .5); wrap(x, y, 6, (X, Y) => { g.beginPath(); g.ellipse(X, Y, 1.2 + (k % 5) * .28, .9, a, 0, TAU); g.fill(); }); }
    } else if (kind === 'earth') {
      specks(3800, 1.9, dk, lt, .3); blades(700, 4, .6, .3);
      for (let k = 0; k < 170; k++) { const x = r() * TX, y = r() * TX, s = 1 + r() * r() * 2.8; wrap(x, y, 9, (X, Y) => { g.fillStyle = css(dk, .5); g.beginPath(); g.ellipse(X + .8, Y + .8, s, s * .7, 0, 0, TAU); g.fill(); g.fillStyle = css(mixc(lt, [170, 165, 155], .4), .9); g.beginPath(); g.ellipse(X, Y, s, s * .65, 0, 0, TAU); g.fill(); }); }
    } else if (kind === 'sand') { specks(4200, .9, dk, lt, .3); }
    else if (kind === 'snow') {
      const b = [168, 192, 216];
      for (let k = 0; k < 420; k++) { const x = r() * TX, y = r() * TX, w = 8 + r() * 26; g.strokeStyle = css(r() < .5 ? b : [255, 255, 255], .1 + r() * .16); g.lineWidth = 1 + r() * 3; wrap(x, y, 44, (X, Y) => { g.beginPath(); g.moveTo(X - w, Y); g.quadraticCurveTo(X, Y - 3 - w * .12, X + w, Y + 2); g.stroke(); }); }
      specks(1300, .8, b, [255, 255, 255], .5);
    }
    const o = g.getImageData(0, 0, TX, TX).data, out = new Float32Array(TX * TX * 4);
    for (let i = 0; i < o.length; i += 4) { out[i] = o[i]; out[i + 1] = o[i + 1]; out[i + 2] = o[i + 2]; const l = (o[i] + o[i + 1] + o[i + 2]) / (col[0] + col[1] + col[2]); out[i + 3] = clamp((l - 1) * 1.6 + (NZ[(i >> 11 & 255) << 8 | (i >> 3 & 255)] - .5) * .9, -.6, .6); }
    return out;
  }
  function textures(m) {
    if (texCache[m]) return texCache[m];
    const p = D.MAPS[m].pal, L = LOOK[m];
    return texCache[m] = { a: paintTex(L.a, p.a, 3), b: paintTex(L.b, p.b, 5), c: paintTex(L.c, p.c, 7), s: paintTex('sand', p.sand, 9) };
  }

  // ---------- per-map fields, blurred with a quadratic B-spline so that no tile edges can show
  const prep = new WeakMap();
  function fields(sim) {
    let f = prep.get(sim.terr); if (f) return f;
    const W = sim.W, N = W * W, T = sim.terr.map(t => (t === 5 ? 4 : t)), wood = new Float32Array(N), depth = new Float32Array(N);
    for (const n of sim.nodes || []) if (n.t === 'tree') wood[n.y * W + n.x] = 1;
    let any = []; for (let i = 0; i < N; i++) if (T[i] === 4) depth[i] = 6; else depth[i] = 0;
    for (let p = 0; p < 6; p++) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!depth[i]) continue; let m = depth[i];
      if (x) m = Math.min(m, depth[i - 1] + 1); if (x < W - 1) m = Math.min(m, depth[i + 1] + 1); if (y) m = Math.min(m, depth[i - W] + 1); if (y < W - 1) m = Math.min(m, depth[i + W] + 1); depth[i] = m;
    }
    f = { W, T, wood, depth }; prep.set(sim.terr, f); return f;
  }
  const ST = 8, GN = PX / ST + 1, NF = 8; // grid step in pixels; fields: b c sand water depth wood shade edge
  const grid = new Float32Array(GN * GN * NF);
  // look: what the season does to the ground (see LOOK in sky.js), or nothing for the land as it was painted
  function chunk(sim, cx, cy, look) {
    const W = sim.W, x0 = cx * 512, y0 = cy * 512;
    // reject chunks outside the map diamond
    const cu = (y0 + 256) / 32 + (x0 + 256) / 64, cv = (y0 + 256) / 32 - (x0 + 256) / 64;
    if (cu < -12.2 || cv < -12.2 || cu > W + 12.2 || cv > W + 12.2) return null;
    const f = fields(sim), tex = textures(sim.map), pal = D.MAPS[sim.map].pal, T = f.T; let land = false;
    for (let gy = 0, o = 0; gy < GN; gy++) for (let gx = 0; gx < GN; gx++, o += NF) {
      const sx = x0 + gx * ST / S, sy = y0 + gy * ST / S, u = sy / 32 + sx / 64, v = sy / 32 - sx / 64;
      const e = Math.min(u, v, W - u, W - v); grid[o + 7] = e; if (e > 0) land = true;
      if (e < -2) { for (let k = 0; k < 7; k++) grid[o + k] = 0; continue; }
      const n1 = nz(sx / 9 + 31, sy / 6), n2 = nz(sx / 8 + 170, sy / 5 + 90), U = u + (n1 - .5) * 1.5, V = v + (n2 - .5) * 1.5;
      const i = Math.floor(U), j = Math.floor(V), a = U - i, b = V - j;
      const wx0 = .5 * (1 - a) * (1 - a), wx2 = .5 * a * a, wx1 = 1 - wx0 - wx2, wy0 = .5 * (1 - b) * (1 - b), wy2 = .5 * b * b, wy1 = 1 - wy0 - wy2;
      let fb = 0, fc = 0, fs = 0, fw = 0, fd = 0, ft = 0;
      for (let q = -1; q < 2; q++) { const yy = clamp(j + q, 0, W - 1) * W, wy = q < 0 ? wy0 : q ? wy2 : wy1; for (let p = -1; p < 2; p++) { const k = yy + clamp(i + p, 0, W - 1), w = wy * (p < 0 ? wx0 : p ? wx2 : wx1), t = T[k]; if (t === 1) fb += w; else if (t === 2) fc += w; else if (t === 3) fs += w; else if (t === 4) { fw += w; fd += w * f.depth[k]; } ft += w * f.wood[k]; } }
      grid[o] = fb; grid[o + 1] = fc; grid[o + 2] = fs + fw; grid[o + 3] = fw; grid[o + 4] = fd; grid[o + 5] = ft;
      grid[o + 6] = .86 + .30 * nz(sx / 22, sy / 15) ;
    }
    if (!land) return null;
    const c = canvas(PX, PX), g = c.getContext('2d'), im = g.createImageData(PX, PX), d = im.data;
    const A = tex.a, B = tex.b, C = tex.c, H = tex.s, lit = LOOK[sim.map].litter, w1 = pal.w1, w2 = pal.w2, ox = cx * PX, oy = cy * PX, frost = sim.map === 'frost';
    const L = look || {}, tone = L.tone || [1, 1, 1], snow = L.snow || 0, thaw = L.thaw || 0, un = L.under || [0, 0, 0], tR = tone[0], tG = tone[1], tB = tone[2], ice = frost ? 0 : clamp(snow * 2 - 1, 0, 1), season = tR !== 1 || tG !== 1 || tB !== 1 || snow > 0 || thaw > 0;
    const foam = frost ? [236, 246, 250] : [236, 240, 222], wet = frost ? .72 : .66;
    for (let gy = 0; gy < GN - 1; gy++) for (let gx = 0; gx < GN - 1; gx++) {
      const o = (gy * GN + gx) * NF, r = o + NF, s = o + GN * NF, t = s + NF;
      const eMax = Math.max(grid[o + 7], grid[r + 7], grid[s + 7], grid[t + 7]); if (eMax <= 0) continue;
      const mx = k => Math.max(grid[o + k], grid[r + k], grid[s + k], grid[t + k]);
      const hasB = mx(0) > .12, hasC = mx(1) > .12, hasS = mx(2) > .12, hasW = mx(3) > .1, hasF = mx(5) > .02, edge = Math.min(grid[o + 7], grid[r + 7], grid[s + 7], grid[t + 7]) < 1.6;
      for (let py = 0; py < ST; py++) {
        const b = py / ST, Y = gy * ST + py, row = (Y + oy & 511) << 9;
        const L = k => grid[o + k] + (grid[s + k] - grid[o + k]) * b, Rr = k => (grid[r + k] + (grid[t + k] - grid[r + k]) * b);
        let vb = L(0), vc = L(1), vs = L(2), vw = L(3), vd = L(4), vf = L(5), vm = L(6), ve = L(7);
        const db = (Rr(0) - vb) / ST, dc = (Rr(1) - vc) / ST, ds = (Rr(2) - vs) / ST, dw = (Rr(3) - vw) / ST, dd = (Rr(4) - vd) / ST, df = (Rr(5) - vf) / ST, dm = (Rr(6) - vm) / ST, de = (Rr(7) - ve) / ST;
        let q = (Y * PX + gx * ST) * 4;
        for (let px = 0; px < ST; px++, q += 4, vb += db, vc += dc, vs += ds, vw += dw, vd += dd, vf += df, vm += dm, ve += de) {
          if (ve <= 0) continue;
          const i = (row | (gx * ST + px + ox & 511)) << 2, h = A[i + 3];
          let R = A[i], G = A[i + 1], Bl = A[i + 2], w;
          if (hasB) { w = (vb + h * .5 - .28) * 2.3; if (w > 0) { if (w > 1) w = 1; R += (B[i] - R) * w; G += (B[i + 1] - G) * w; Bl += (B[i + 2] - Bl) * w; } }
          if (hasC) { w = (vc - h * .55 - .3) * 3; if (w > 0) { if (w > 1) w = 1; R += (C[i] - R) * w; G += (C[i + 1] - G) * w; Bl += (C[i + 2] - Bl) * w; } }
          if (hasF && vf > 0) { w = (vf + h * .5) * .95; if (w > 0) { if (w > .62) w = .62; R += (lit[0] * (1 + h * .5) - R) * w; G += (lit[1] * (1 + h * .5) - G) * w; Bl += (lit[2] * (1 + h * .5) - Bl) * w; } }
          if (hasS) { w = (vs - h * .5 - .3) * 3.2; if (w > 0) { if (w > 1) w = 1; R += (H[i] - R) * w; G += (H[i + 1] - G) * w; Bl += (H[i + 2] - Bl) * w; } }
          R *= vm; G *= vm; Bl *= vm;
          if (season) { // the season's colours, then snow lying or melting in drifts
            const n = (vm - .86) * 3 + h * .5; R *= tR; G *= tG; Bl *= tB;
            if (snow) { w = (snow * 1.5 - n) * 2.2 - (vf > 0 ? vf * .35 : 0); if (w > 0) { if (w > .94) w = .94; const k = (.93 + (vm - 1) * .35) * (1 + h * .13); R += (228 * k - R) * w; G += (236 * k - G) * w; Bl += (244 * k - Bl) * w; } }
            if (thaw) { w = (thaw * 1.4 - n) * 2.2; if (w > 0) { if (w > .92) w = .92; const k = vm * (1 + h * .45); R += (un[0] * k - R) * w; G += (un[1] * k - G) * w; Bl += (un[2] * k - Bl) * w; } }
          }
          if (hasW) {
            const z = vw + h * .035;
            if (z > .2) {
              if (z < .47) { w = (z - .2) / .27; w = 1 - w * w * (1 - wet); R *= w; G *= w * 1.005; Bl *= w * 1.02; }  // damp shore
              else {
                let k = (vd - .5) * .25 + h * .1; k = k < 0 ? 0 : k > 1 ? 1 : k;
                const rip = 1 + h * .10; let wr = (w1[0] + (w2[0] - w1[0]) * k) * rip, wg = (w1[1] + (w2[1] - w1[1]) * k) * rip, wb = (w1[2] + (w2[2] - w1[2]) * k) * rip;
                w = (z - .47) * 3.2; if (w > 1) w = 1; w = .42 + w * .58; // shallows show the sand below
                if (ice) { let e = (.62 - k * 3.2 + h * .5) * 2.4 * ice; if (e > 0) { if (e > .8) e = .8; wr += (198 - wr) * e; wg += (220 - wg) * e; wb += (232 - wb) * e; } } // ice along the shore
                R = R * wet * (1 - w) + wr * w; G = G * wet * (1 - w) + wg * w; Bl = Bl * wet * (1 - w) + wb * w;
              }
              let fo = 1 - Math.abs(z - .475 - h * .02) * 42; const f2 = (1 - Math.abs(z - .575 + h * .1) * 34) * .38 * (h + .55); if (f2 > fo) fo = f2;
              if (fo > 0) { fo *= .82; R += (foam[0] - R) * fo; G += (foam[1] - G) * fo; Bl += (foam[2] - Bl) * fo; }
            }
          }
          let al = 255;
          if (edge) { const z = ve + h * .5; if (z < 1.2) { const k = z < 0 ? 0 : z / 1.2; const m = .35 + .65 * k; R *= m; G *= m; Bl *= m; al = z < .05 ? 0 : z < .3 ? (z - .05) * 1020 : 255; } }
          d[q] = R; d[q + 1] = G; d[q + 2] = Bl; d[q + 3] = al;
        }
      }
    }
    g.putImageData(im, 0, 0);
    decor(g, sim, f, x0, y0, look);
    return c;
  }

  // ---------- small ground decoration, stamped from prerendered sprites
  const decoCache = {};
  function decoSet(m) {
    if (decoCache[m]) return decoCache[m];
    const pal = D.MAPS[m].pal, out = {}, K = 3, r = rngOf(m.length * 97 + m.charCodeAt(0));
    const make = (name, n, w, h, fn) => { out[name] = []; for (let i = 0; i < n; i++) { const c = canvas(w * K, h * K), g = c.getContext('2d'); g.scale(K, K); g.translate(w / 2, h - 2); g.lineCap = 'round'; fn(g, i); out[name].push({ c, w, h }); } };
    const tuft = (g, base, tip, n, h) => {
      g.fillStyle = 'rgba(30,30,10,.16)'; g.beginPath(); g.ellipse(1.5, .2, n * .55, 1.6, 0, 0, TAU); g.fill();
      for (let k = 0; k < n; k++) { const t = (k / (n - 1) - .5) * 2, H = h * (1 - Math.abs(t) * .4) * (.7 + r() * .5), x = t * n * .28; g.strokeStyle = css(mixc(base, tip, r() * .8 + (t < 0 ? .2 : 0))); g.lineWidth = .7 + r() * .4; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + t, -H * .6, x + t * 3.2 + (r() - .5), -H); g.stroke(); }
    };
    const a = pal.a, dark = m === 'frost' ? [120, 116, 86] : m === 'dune' ? [128, 112, 56] : a.map(v => v * .62), tip = m === 'frost' ? [190, 178, 130] : m === 'dune' ? [196, 176, 98] : [Math.min(255, a[0] * 1.45), Math.min(255, a[1] * 1.35), a[2] * 1.1];
    make('tuft', 6, 16, 13, (g, i) => tuft(g, dark, tip, 6 + i, 5 + i * .8));
    const petals = { green: [[250, 246, 232], [244, 206, 74], [226, 120, 150], [140, 130, 214]], amber: [[244, 214, 120], [214, 110, 60], [240, 236, 214]], dune: [[232, 120, 90], [246, 226, 140]], frost: [[214, 226, 246], [150, 160, 220]] }[m];
    make('flower', petals.length * 2, 16, 12, (g, i) => {
      const q = petals[i % petals.length]; tuft(g, dark, tip, 5, 4);
      for (let k = 0; k < 4 + (i & 1) * 2; k++) { const x = (r() - .5) * 11, y = -1.5 - r() * 6; g.fillStyle = css(q.map(v => v * .72)); g.beginPath(); g.arc(x + .3, y + .3, 1.25, 0, TAU); g.fill(); g.fillStyle = css(q); g.beginPath(); g.arc(x, y, 1.05, 0, TAU); g.fill(); g.fillStyle = 'rgba(200,140,30,.9)'; g.beginPath(); g.arc(x, y, .4, 0, TAU); g.fill(); }
    });
    const st = m === 'dune' ? [186, 150, 108] : m === 'amber' ? [140, 128, 112] : [150, 148, 142];
    make('pebble', 5, 18, 11, (g, i) => { for (let k = 0; k < 2 + i % 3; k++) { const x = (r() - .5) * 10, y = -1.5 - r() * 3, s = 1.1 + r() * 1.9; g.fillStyle = 'rgba(30,20,10,.28)'; g.beginPath(); g.ellipse(x + s * .5, y + s * .4, s * 1.2, s * .6, 0, 0, TAU); g.fill(); g.fillStyle = css(st.map(v => v * .7)); g.beginPath(); g.ellipse(x, y, s * 1.1, s * .8, 0, 0, TAU); g.fill(); g.fillStyle = css(m === 'frost' ? [240, 246, 250] : st.map(v => v * 1.18)); g.beginPath(); g.ellipse(x - s * .2, y - s * .25, s * .75, s * .45, -.2, 0, TAU); g.fill(); } });
    make('reed', 4, 20, 25, (g, i) => { for (let k = 0; k < 9 + i; k++) { const x = (r() - .5) * 10, H = 9 + r() * 11, l = (r() - .5) * 5; g.strokeStyle = css(mixc([70, 92, 44], m === 'frost' ? [186, 180, 140] : [168, 172, 84], r())); g.lineWidth = .9; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x, -H * .6, x + l, -H); g.stroke(); if (k % 3 === 0) { g.strokeStyle = '#5e3a20'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(x + l * .85, -H * .92); g.lineTo(x + l, -H - 2); g.stroke(); } } });
    make('lily', 3, 22, 11, (g, i) => { for (let k = 0; k < 3 + i; k++) { const x = (r() - .5) * 15, y = -2 - r() * 5, s = 1.7 + r() * 1.3; g.fillStyle = 'rgba(12,40,50,.35)'; g.beginPath(); g.ellipse(x + .4, y + .6, s * 1.15, s * .6, 0, 0, TAU); g.fill(); g.fillStyle = css(mixc([74, 116, 52], [128, 158, 70], r())); g.beginPath(); g.moveTo(x, y); g.ellipse(x, y, s * 1.1, s * .55, 0, .4, TAU - .2); g.fill(); if (k === 0) { g.fillStyle = '#f7dfe6'; g.beginPath(); g.arc(x, y - .7, 1.1, 0, TAU); g.fill(); } } });
    return decoCache[m] = out;
  }
  function decor(g, sim, f, x0, y0, look) {
    const W = f.W, T = f.T, m = sim.map, snowy = !!look && look.snow > .5, set = decoSet(snowy ? 'frost' : m), bl = look ? look.bloom : 1, gr = snowy ? .35 : look && look.thaw ? 1 + look.thaw * 1.5 : 1, L = [];
    g.save(); g.scale(S, S); g.translate(-x0, -y0);
    const sLo = Math.floor(y0 / 16) - 1, sHi = Math.ceil((y0 + 512) / 16) + 2, dLo = Math.floor(x0 / 32) - 1, dHi = Math.ceil((x0 + 512) / 32) + 1;
    for (let s = sLo; s <= sHi; s++) for (let e = dLo; e <= dHi; e++) {
      if ((s + e) & 1) continue; const x = (s + e) / 2, y = (s - e) / 2; if (x < 1 || y < 1 || x >= W - 1 || y >= W - 1) continue;
      const i = y * W + x, t = T[i], wt = t === 4, shore = (T[i - 1] === 4) !== wt || (T[i + 1] === 4) !== wt || (T[i - W] === 4) !== wt || (T[i + W] === 4) !== wt, patch = nz(x * 4.7 + 9, y * 4.7 + 60);
      for (let k = 0; k < 4; k++) {
        const h = hash(x, y, k * 5 + 1), u = x + hash(x, y, k * 5 + 2), v = y + hash(x, y, k * 5 + 3), z = hash(x, y, k * 5 + 4); let n = null;
        if (t === 4) { if (k === 0 && shore && patch > .5) n = h < .34 ? 'reed' : h < .5 && m !== 'frost' && m !== 'dune' ? 'lily' : null; }
        else if (t === 3) n = k ? null : h < .13 ? 'pebble' : h < .28 && shore ? 'reed' : h < .34 ? 'tuft' : null;
        else if (t === 2) n = h < .06 ? 'pebble' : h < .13 ? 'tuft' : null;
        else { const q = m === 'green' ? 1 : m === 'amber' ? .8 : .28; n = h < .32 * q * gr * (patch + .3) ? 'tuft' : h > 1 - .5 * q * bl * Math.max(0, patch - .52) * 2.2 ? 'flower' : h > .5 && h < .512 ? 'pebble' : null; }
        if (n === 'reed') { const w = t === 4 ? 1 : -1, q = d => (T[i + d] === 4) !== (t === 4) ? w : 0, a = q(1) - q(-1), b = q(W) - q(-W), l = Math.hypot(a, b) || 1; const e = .34 * w; for (let c = 0; c < 3; c++) L.push([(x + y + 1 + (a + b) / l * e + (hash(x, c, y) - .5) * .5) * 16, (x - y + (a - b) / l * e + (hash(y, c, x) - .5) * .9) * 32, n, hash(x, y, c + 70)]); }
        else if (n) L.push([(u + v) * 16, (u - v) * 32, n, z]);
      }
    }
    L.sort((a, b) => a[0] - b[0]);
    for (const [sy, sx, n, z] of L) { const a = set[n], p = a[z * a.length | 0], q = .8 + (z * 37 % 1) * .4; g.drawImage(p.c, sx - p.w * q / 2, sy - (p.h - 2) * q, p.w * q, p.h * q); }
    g.restore();
  }

  // ---------- sprites
  const cache = {};
  function sprite(key, w, h, ax, ay, fn) {
    let s = cache[key]; if (s) return s;
    const c = canvas(w * SS, h * SS), g = c.getContext('2d'); g.scale(SS, SS); g.translate(ax, ay); g.lineCap = g.lineJoin = 'round'; fn(g);
    return cache[key] = { c, ax, ay, w, h };
  }
  // soft dark outline around whatever paint() draws
  function outlined(g, w, h, ax, ay, paint, width) {
    const c = canvas(w * SS, h * SS), q = c.getContext('2d'); q.scale(SS, SS); q.translate(ax, ay); q.lineCap = q.lineJoin = 'round'; paint(q);
    const m = canvas(w * SS, h * SS), n = m.getContext('2d'); n.drawImage(c, 0, 0); n.globalCompositeOperation = 'source-in'; n.fillStyle = 'rgb(40,22,14)'; n.fillRect(0, 0, m.width, m.height);
    const o = width || .8; g.save(); g.globalAlpha = .3; for (let k = 0; k < 8; k++) g.drawImage(m, Math.cos(k * .785) * o - ax, Math.sin(k * .785) * o - ay, w, h); g.globalAlpha = 1; g.drawImage(c, -ax, -ay, w, h); g.restore();
  }
  const contact = (g, rx, ry, a) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, rx); q.addColorStop(0, `rgba(24,18,8,${a})`); q.addColorStop(1, 'rgba(24,18,8,0)'); g.save(); g.scale(1, ry / rx); g.fillStyle = q; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore(); };
  const ramp = (R, t) => { t = clamp(t, 0, .999) * (R.length - 1); const i = t | 0; return mixc(R[i], R[i + 1], t - i); };
  // foliage: blobs [x,y,r] painted with leaf dabs, lit from the upper left
  function foliage(g, blobs, R, r, o) {
    o = o || {}; const sq = o.sq || .86, dab = o.dab || 2.1;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y, q] of blobs) { x0 = Math.min(x0, x - q); x1 = Math.max(x1, x + q); y0 = Math.min(y0, y - q * sq); y1 = Math.max(y1, y + q * sq); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
    g.fillStyle = css(R[0]); for (const [x, y, q] of blobs) { g.beginPath(); g.ellipse(x, y, q * .93, q * sq * .93, 0, 0, TAU); g.fill(); }
    const sorted = blobs.slice().sort((a, b) => (a[1] * .4 - a[0] * .1 + (a[3] || 0)) - (b[1] * .4 - b[0] * .1 + (b[3] || 0)));
    for (const [x, y, q] of sorted) {
      const gl = clamp(.5 - (x - cx) / rx * .27 - (y - cy) / ry * .3, 0, 1);
      g.fillStyle = css(ramp(R, gl * .2), .72); g.beginPath(); g.ellipse(x + q * .06, y + q * .1, q * .95, q * sq * .95, 0, 0, TAU); g.fill();
      const n = q * q * (o.n || 1.05) | 0, P = [];
      for (let k = 0; k < n; k++) { const a = r() * TAU, d = Math.sqrt(r()) * 1.03, nx = Math.cos(a) * d, ny = Math.sin(a) * d, up = Math.sqrt(Math.max(0, 1 - d * d)); P.push([nx, ny, clamp(-nx * .5 - ny * .62 + up * .32, -1, 1) * .5 + .32]); }
      P.sort((a, b) => a[2] - b[2]);
      for (const [nx, ny, l] of P) {
        const t = l * .8 + gl * .4 - .13 + (r() - .5) * .2, s = dab * (.6 + r() * .7);
        g.fillStyle = css(ramp(R, t), .93); g.beginPath(); g.ellipse(x + nx * q, y + ny * q * sq, s, s * .62, nx * .9 + (r() - .5) * 1.3, 0, TAU); g.fill();
      }
    }
  }
  function trunk(g, h, w, R, r, lean) {
    lean = lean || 0; g.fillStyle = css(R[1]);
    const p = () => { g.beginPath(); g.moveTo(-w * 1.25, 1.5); g.quadraticCurveTo(-w * .55, -2, -w * .5 + lean * .5, -h * .5); g.lineTo(-w * .34 + lean, -h); g.lineTo(w * .34 + lean, -h); g.lineTo(w * .5 + lean * .5, -h * .5); g.quadraticCurveTo(w * .55, -2, w * 1.35, 2); g.quadraticCurveTo(0, 3.6, -w * 1.25, 1.5); };
    p(); g.fill(); g.save(); p(); g.clip(); g.fillStyle = css(R[0], .75); g.fillRect(w * .05 + lean * .4, -h, w * 2, h + 5); g.strokeStyle = css(R[2], .7); g.lineWidth = w * .2;
    for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(-w * (.45 - k * .07) + r() * .4, 1); g.lineTo(-w * (.38 - k * .1) + lean, -h * (.4 + r() * .6)); g.stroke(); } g.restore();
  }
  const BARK = [[56, 36, 26], [98, 68, 46], [150, 112, 76]];
  const LEAF = {
    oak: [[30, 48, 28], [46, 74, 34], [72, 106, 42], [108, 142, 54], [158, 180, 78], [202, 208, 114]],
    autumn: [[82, 30, 20], [132, 46, 24], [184, 74, 28], [216, 112, 38], [238, 158, 60], [250, 202, 104]],
    autumn2: [[92, 58, 18], [140, 92, 26], [186, 130, 34], [218, 166, 48], [240, 202, 82], [252, 230, 142]],
    pine: [[18, 36, 32], [28, 56, 44], [44, 80, 54], [70, 108, 62], [108, 140, 78], [150, 170, 100]],
    snowpine: [[22, 40, 46], [34, 60, 62], [52, 84, 80], [84, 116, 108], [178, 202, 216], [250, 252, 255]],
    scrub: [[70, 60, 30], [100, 88, 42], [134, 122, 60], [166, 154, 82], [196, 184, 112], [218, 208, 144]],
    palm: [[36, 58, 28], [58, 86, 34], [88, 120, 42], [126, 152, 54], [172, 186, 80], [214, 214, 120]],
    spring: [[38, 62, 28], [62, 96, 34], [96, 134, 44], [138, 172, 62], [184, 208, 92], [222, 232, 138]],
    blossom: [[98, 58, 70], [150, 92, 104], [204, 142, 152], [234, 184, 188], [248, 216, 214], [255, 242, 236]],
    berry: [[26, 46, 26], [42, 70, 32], [64, 98, 42], [96, 130, 54], [140, 164, 78], [180, 192, 110]],
  };
  const NV = 6;
  function treeArt(kind, v) {
    const w = 84, h = 104, ax = 42, ay = 94;
    return sprite('tree' + kind + v, w, h, ax, ay, g => {
      const r = rngOf(v * 131 + kind.length * 977 + kind.charCodeAt(0)), R = LEAF[kind], big = .88 + r() * .26;
      contact(g, 15, 6, .42);
      outlined(g, w, h, ax, ay, q => {
        if (kind === 'bare') { // a leafless crown, with snow lying along the branches
          const limb = (x, y, a, l, wd, d) => {
            const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l * .92, bx = (x + X) / 2 + (r() - .5) * l * .25, by = (y + Y) / 2 + (r() - .5) * l * .2;
            for (const [c, o, ww] of [[css(BARK[0]), .5, wd + .5], [css(BARK[1]), 0, wd * .8], ['rgba(244,249,255,.95)', -wd * .42 - .25, Math.max(.7, wd * .5)]]) { if (o < 0 && Math.abs(Math.cos(a)) < .22) continue; q.strokeStyle = c; q.lineWidth = ww; q.beginPath(); q.moveTo(x, y + o); q.quadraticCurveTo(bx, by + o, X, Y + o); q.stroke(); }
            if (d) for (let k = 0, n = d > 2 ? 3 : 2 + (r() < .6 ? 1 : 0); k < n; k++) limb(X + (x - X) * r() * .3, Y + (y - Y) * r() * .3, a + (k - (n - 1) / 2) * .62 + (r() - .5) * .34, l * (.62 + r() * .2), wd * .62, d - 1);
          };
          const H = 17 * big; trunk(q, H + 3, 4 * big, BARK, r, 0); for (let k = 0; k < 4; k++) limb((k - 1.5) * .9, -H - (k & 1) * 3, -Math.PI / 2 + (k - 1.5) * .52 + (r() - .5) * .2, (13 + r() * 4) * big, 2.6 * big, 3);
          q.fillStyle = 'rgba(244,249,255,.9)'; q.beginPath(); q.ellipse(0, 1.2, 7, 2.2, 0, 0, TAU); q.fill();
        } else if (kind === 'oak' || kind === 'autumn' || kind === 'autumn2' || kind === 'spring' || kind === 'blossom') {
          const H = 16 * big, lean = (r() - .5) * 5, L = []; trunk(q, H + 12, 4 * big, BARK, r, lean);
          q.strokeStyle = css(BARK[0]); q.lineWidth = 2; for (const s of [-1, 1]) { q.beginPath(); q.moveTo(lean * .6, -H * .7); q.lineTo(s * 11 + lean, -H - 9); q.stroke(); }
          const tall = kind === 'autumn2' ? 1.22 : 1, wide = kind === 'autumn2' ? .84 : 1, cy = -H - 17 * tall;
          const n = 8 + (r() * 3 | 0); for (let k = 0; k < n; k++) { const a = k / n * TAU + r() * .6, e = .86 + r() * .3; L.push([lean + Math.cos(a) * 19 * wide * big * e, cy + Math.sin(a) * 14.5 * tall * big * e, (7 + r() * 4) * big]); }
          L.push([lean + 1, cy - 1, 13 * big, 1]); for (const [x, y, z, o] of [[8, -7, 9, 2], [-6, -9, 10, 3], [9, 6, 8.5, 5], [-10, 4, 9, 6], [0, 7, 8, 7]]) L.push([lean + (x + r() * 5 - 2.5) * wide * big, cy + (y + r() * 4 - 2) * tall * big, z * big * (.88 + r() * .24), o]);
          foliage(q, L, R, r);
        } else if (kind === 'pine' || kind === 'snowpine') {
          trunk(q, 20, 2.9, BARK, r, 0); const H = 74 * big, tiers = 7, bw = 20 * big * (.92 + r() * .2), snow = kind === 'snowpine';
          for (let k = 0; k < tiers; k++) {
            const t = k / tiers, y = -10 - H * .86 * t, ww = bw * (1 - t * .86) * (.93 + r() * .14), dr = 11 * (1 - t * .45), n = ww * 6 + 26 | 0;
            q.fillStyle = css(R[0]); q.beginPath(); q.moveTo(0, y - dr * 1.5); q.quadraticCurveTo(ww * .5, y - 4, ww, y + 2.5); q.quadraticCurveTo(0, y + dr * .75, -ww, y + 2.5); q.quadraticCurveTo(-ww * .5, y - 4, 0, y - dr * 1.5); q.fill();
            const P = []; for (let i = 0; i < n; i++) { const a = r() * 2 - 1, d = Math.sqrt(r()); P.push([a, d]); } P.sort((a, b) => b[1] - a[1]);
            for (const [a, d] of P) {
              const X = a * ww * d, Y = y - dr * 1.35 * (1 - d) + d * (4.4 - Math.abs(a) * 2.4) + r() * 1.5, tk = clamp(.44 - a * .36 + (1 - d) * .1 + t * .14 + (r() - .5) * .26, 0, 1);
              let col = ramp(snow ? R.slice(0, 4) : R, tk); if (snow && r() < .66 - d * .25 - a * .28) col = mixc([150, 178, 204], [255, 255, 255], clamp(tk * 1.5, 0, 1));
              q.strokeStyle = css(col, .95); q.lineWidth = 1.25 + r() * .8; const l = 2.6 + r() * 2.8; q.beginPath(); q.moveTo(X, Y - l * .5); q.lineTo(X + a * l * .9, Y + l * .55); q.stroke();
            }
          }
          q.strokeStyle = css(snow ? [240, 246, 252] : R[3]); q.lineWidth = 1.6; q.beginPath(); q.moveTo(0, -10 - H * .86); q.lineTo(0, -12 - H * .86); q.stroke();
        } else if (kind === 'palm') {
          const H = 48 * big, ln = (r() < .5 ? -1 : 1) * (4 + r() * 10), pt = t => [ln * t * t, -H * t];
          for (let k = 0; k <= 22; k++) { const t = k / 22, [x, y] = pt(t), ww = 3.4 - t * 1.4 + (k ? 0 : .8); q.fillStyle = css([92, 64, 42]); q.beginPath(); q.ellipse(x, y, ww, 1.9, 0, 0, TAU); q.fill(); q.fillStyle = css([164, 124, 82]); q.beginPath(); q.ellipse(x - ww * .3, y - .35, ww * .62, 1.05, 0, 0, TAU); q.fill(); }
          const [tx, ty] = pt(1), n = 11, F = []; for (let k = 0; k < n; k++) F.push(k / n * TAU + r() * .35); F.sort((a, b) => Math.sin(a) - Math.sin(b));
          const frond = a => {
            const len = (21 + r() * 7) * big, dx = Math.cos(a) * len, dy = Math.sin(a) * len * .45, lift = 9 + r() * 5, drop = 9 + r() * 7;
            const P = t => [tx + dx * t, ty + dy * t - lift * Math.sin(t * 2.2) + drop * t * t * t], li = .52 - Math.cos(a) * .24 - Math.sin(a) * .06;
            for (let k = 2; k <= 17; k++) { const t = k / 17, [x, y] = P(t), [x2, y2] = P(Math.min(1.06, t + .06)); const an = Math.atan2(y2 - y, x2 - x), l = 7.6 * Math.sin(Math.min(1, t * 1.15) * 2.7) + 1.8;
              for (const s of [-1, 1]) { q.strokeStyle = css(ramp(LEAF.palm, li + (s * Math.cos(a) < 0 ? .16 : -.12) + (r() - .5) * .16)); q.lineWidth = 1.5; const b = an + s * .85; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + Math.cos(b) * l * .6, y + Math.sin(b) * l * .5, x + Math.cos(b) * l, y + Math.sin(b) * l * .75 + 2.2); q.stroke(); } }
            q.strokeStyle = css(LEAF.palm[4]); q.lineWidth = .9; q.beginPath(); for (let k = 0; k <= 10; k++) { const [x, y] = P(k / 10); k ? q.lineTo(x, y) : q.moveTo(x, y); } q.stroke();
          };
          F.forEach(frond);
          for (let k = 0; k < 4; k++) { const x = tx - 3 + k * 2, y = ty + 2 + (k & 1); q.fillStyle = '#5a3418'; q.beginPath(); q.arc(x, y, 1.9, 0, TAU); q.fill(); q.fillStyle = '#b07a3e'; q.beginPath(); q.arc(x - .5, y - .5, .9, 0, TAU); q.fill(); }
        } else { // scrub: thorny bush on several stems
          q.strokeStyle = css(BARK[1]); const L = [];
          for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * .36 + (r() - .5) * .2, l = (22 + r() * 13) * big, x = Math.cos(a) * l * .95, y = Math.sin(a) * l; q.strokeStyle = css(BARK[k % 3 ? 1 : 2]); q.lineWidth = 2.1; q.beginPath(); q.moveTo((k - 2.5) * .8, 0); q.quadraticCurveTo(x * .3, y * .6, x, y); q.stroke(); L.push([x, y - 3, 6 + r() * 3.4], [x * .6, y * .72, 5 + r() * 2.5]); }
          foliage(q, L, R, r, { dab: 1.6, n: 1.1, sq: .7 });
        }
      });
    });
  }
  function rock(g, x, y, w, h, R, r) { // faceted boulder standing on (x, y)
    const n = 9, P = []; for (let k = 0; k < n; k++) { const a = Math.PI + k / (n - 1) * Math.PI, m = .84 + r() * .24; P.push([x + Math.cos(a) * w * m, y + Math.sin(a) * h * m]); }
    P[0][1] = y - h * .1; P[n - 1][1] = y; const path = () => { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.quadraticCurveTo(x, y + h * .34, P[0][0], P[0][1]); };
    path(); g.fillStyle = css(R[1]); g.fill(); g.save(); path(); g.clip();
    const rx = x - w * .02 + r() * w * .2, ry = y - h * .5;
    for (let k = 0; k < n - 1; k++) { const t = 1 - k / (n - 2); g.fillStyle = css(ramp(R, .16 + t * .5 + (k > 1 && k < 5 ? .22 : 0) + (r() - .5) * .14)); g.beginPath(); g.moveTo(P[k][0], P[k][1]); g.lineTo(P[k + 1][0], P[k + 1][1]); g.lineTo(rx, ry); g.fill(); }
    g.fillStyle = css(ramp(R, .5)); g.beginPath(); g.moveTo(P[0][0], P[0][1]); g.lineTo(rx, ry); g.lineTo(x + w * .1, y + h * .4); g.lineTo(x - w, y + h * .4); g.fill();
    g.fillStyle = css(ramp(R, .16)); g.beginPath(); g.moveTo(P[n - 1][0], P[n - 1][1]); g.lineTo(rx, ry); g.lineTo(x + w * .1, y + h * .4); g.lineTo(x + w, y + h * .4); g.fill();
    for (let k = 0; k < w * h * .5; k++) { g.fillStyle = r() < .5 ? 'rgba(255,248,226,.16)' : 'rgba(30,20,16,.15)'; g.beginPath(); g.ellipse(x + (r() - .5) * 2 * w, y - r() * h, .5 + r() * 1.5, .4 + r() * .6, r() * 3, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(255,246,220,.5)'; g.lineWidth = .7; g.beginPath(); g.moveTo(P[2][0], P[2][1] + .6); g.lineTo(P[3][0], P[3][1] + .6); g.lineTo(P[4][0], P[4][1] + .6); g.stroke(); g.restore();
    g.strokeStyle = 'rgba(40,22,14,.35)'; g.lineWidth = .6; path(); g.stroke();
  }
  const STONE = { green: [[66, 64, 70], [104, 102, 104], [146, 142, 136], [184, 180, 168], [220, 214, 198]], amber: [[64, 58, 58], [104, 94, 88], [146, 134, 120], [184, 172, 152], [220, 208, 184]], dune: [[98, 66, 52], [142, 98, 72], [182, 134, 98], [212, 170, 128], [238, 206, 164]], frost: [[60, 70, 84], [98, 110, 124], [142, 154, 166], [186, 198, 208], [232, 240, 246]] };
  function mineral(kind, m, v, size, glint, snow) {
    const w = 66, h = 50, ax = 33, ay = 38;
    return sprite([kind, m, v, size, glint, snow ? 's' : ''].join(), w, h, ax, ay, g => {
      const r = rngOf(v * 53 + (kind === 'gold' ? 7 : 400) + 11), R = kind === 'gold' ? STONE[m].map((c, i) => mixc(c, [[58, 40, 28], [104, 72, 42], [150, 110, 62], [190, 148, 88], [224, 190, 128]][i], .55)) : STONE[m], z = [.52, .72, .88, 1][size];
      contact(g, 27 * z, 12 * z, .42); const veins = [];
      outlined(g, w, h, ax, ay, q => {
        const B = [[-3, -5, 13, 21], [10, -3, 11, 15], [-15, 0, 10, 13], [3, 5, 12, 12], [17, 4, 7, 8], [-8, 8, 7, 7]].slice(0, 3 + size).sort((a, b) => a[1] - b[1]);
        for (const [x, y, bw, bh] of B) { const X = x * z + r() * 2 - 1, Y = y * z, bW = bw * z * (.92 + r() * .16), bH = bh * (.45 + z * .55) * (.9 + r() * .25); rock(q, X, Y, bW, bH, R, r); veins.push([X, Y, bW, bH]); if (m === 'frost' || snow) { q.fillStyle = 'rgba(248,252,255,.9)'; q.beginPath(); q.ellipse(X - bW * .1, Y - bH * .88, bW * .55, bH * .16, -.1, 0, TAU); q.fill(); } }
        if (kind === 'gold') for (const [X, Y, bW, bH] of veins) for (let k = 0; k < bW * .55; k++) {
          const a = X + (r() - .55) * bW * 1.25, b = Y - r() * bH * .72, s = 1.1 + r() * 1.7; q.fillStyle = '#6b3f10'; q.beginPath(); q.arc(a + .5, b + .6, s * 1.08, 0, TAU); q.fill();
          q.fillStyle = '#d8951c'; q.beginPath(); for (let i = 0; i < 6; i++) q.lineTo(a + Math.cos(i * 1.05 + k) * s, b + Math.sin(i * 1.05 + k) * s * .85); q.fill(); q.fillStyle = '#ffdc62'; q.beginPath(); q.arc(a - s * .25, b - s * .28, s * .52, 0, TAU); q.fill(); q.fillStyle = '#fff6cc'; q.beginPath(); q.arc(a - s * .32, b - s * .36, s * .2, 0, TAU); q.fill();
        }
      });
      if (glint) for (let k = 0; k < 3; k++) { const p = veins[(k + glint) % veins.length], x = p[0] + (hash(k, glint, v) - .6) * p[2], y = p[1] - (.25 + hash(k, glint, v + 9) * .6) * p[3], l = k ? 2.6 : 4.6; g.fillStyle = 'rgba(255,250,214,.95)'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, d = i & 1 ? l * .16 : l; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.fill(); }
    });
  }
  function bush(m, v, lvl, snow) {
    const w = 52, h = 42, ax = 26, ay = 32;
    return sprite(['bush', m, v, lvl, snow ? 's' : ''].join(), w, h, ax, ay, g => {
      const r = rngOf(v * 71 + 5), R = m === 'dune' ? LEAF.palm : m === 'amber' ? LEAF.berry.map(c => mixc(c, [150, 120, 50], .22)) : LEAF.berry; contact(g, 21, 9, .42);
      outlined(g, w, h, ax, ay, q => {
        const L = [[-10, -6, 8], [10, -5, 8], [0, -12, 9.5], [-5, -3, 8, 4], [6, -2, 7.5, 4], [-13, -1, 5.5, 5], [13, 0, 5, 5]].map(a => [a[0] + r() * 3 - 1.5, a[1] + r() * 2 - 1, a[2] * (.94 + r() * .15), a[3]]); foliage(q, L, R, r, { dab: 1.6, n: 1.4 });
        if (m === 'frost' || snow) for (const b of L) for (let k = 0; k < 13; k++) { const a = -Math.PI * (.12 + r() * .76), d = .55 + r() * .4; q.fillStyle = `rgba(248,252,255,${.55 + r() * .4})`; q.beginPath(); q.ellipse(b[0] + Math.cos(a) * b[2] * d - 1, b[1] + Math.sin(a) * b[2] * .85 * d, 1.5, .85, r() - .5, 0, TAU); q.fill(); }
        for (let k = 0, n = [0, 8, 17, 28][lvl]; k < n; k++) { const b = L[k % L.length], a = r() * TAU, d = Math.sqrt(r()) * .82, x = b[0] + Math.cos(a) * b[2] * d, y = b[1] + Math.sin(a) * b[2] * .8 * d; q.fillStyle = '#5c0f1c'; q.beginPath(); q.arc(x + .3, y + .4, 1.75, 0, TAU); q.fill(); q.fillStyle = '#d12a35'; q.beginPath(); q.arc(x, y, 1.45, 0, TAU); q.fill(); q.fillStyle = '#ffb3a4'; q.beginPath(); q.arc(x - .45, y - .5, .5, 0, TAU); q.fill(); }
      });
    });
  }
  // animals: balls and limbs in body space (forward, side, up in px), projected and depth sorted
  const DIRS = 16;
  function animal(kind, dir, pose, v) { // pose: 0 stand, 1..4 walk, 5 lying (being gathered)
    const w = 56, h = 58, ax = 28, ay = 46;
    return sprite([kind, dir, pose, v].join(), w, h, ax, ay, g => {
      const a = dir / DIRS * TAU, c = Math.cos(a), s = Math.sin(a), lie = pose === 5, low = lie ? (kind === 'deer' ? -9.5 : -5.5) : 0, r = rngOf(v * 19 + 3 + (kind === 'deer' ? 50 : 0));
      const P = (f, d, u) => { const x = f * c - d * s, y = f * s + d * c; return [(x - y) * .74, (x + y) * .37 - u, x + y]; }, I = [];
      const ball = (f, d, u, q, R, wool) => { const p = P(f, d, u + low); I.push([p[2] + u * .02, () => foliage(G, [[p[0], p[1], q]], R, r, { sq: .9, dab: wool ? 1.25 : 1, n: wool ? 3.2 : 4.5 })]); };
      const limb = (pts, wd, col, z) => { const Q = pts.map(p => P(p[0], p[1], p[2] + low)); I.push([Q[0][2] + (z || 0), () => { G.strokeStyle = col; G.lineWidth = wd; G.beginPath(); Q.forEach((p, i) => i ? G.lineTo(p[0], p[1]) : G.moveTo(p[0], p[1])); G.stroke(); }]); };
      const legs = (f, d, u, wd, col, sw) => { if (lie) return; [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([i, j], k) => { const m = pose ? Math.sin(pose * Math.PI / 2 + (k === 0 || k === 3 ? 0 : Math.PI)) * sw : 0; limb([[f * i, d * j, u], [f * i + m * .4 - .4, d * j, u * .5], [f * i + m, d * j, Math.max(0, pose ? .5 * Math.abs(m) * .3 : 0)]], wd, col, -2); }); };
      let G; contact(g, kind === 'deer' ? 14 : 13, 6, .38);
      outlined(g, w, h, ax, ay, q => {
        G = q;
        if (kind === 'sheep') {
          const WO = [[112, 98, 88], [158, 144, 128], [200, 188, 168], [230, 220, 200], [246, 240, 224], [255, 252, 242]], F = [[36, 28, 28], [54, 44, 42], [78, 64, 58], [104, 88, 78], [128, 110, 96], [140, 124, 108]];
          legs(4, 2.3, 6, 2, '#3c2f2c', 2.6); for (const [f, d, u, z] of [[-5, 0, 9, 5.6], [0, 1.6, 9.6, 6], [0, -1.6, 9.8, 6], [4.4, 0, 9.8, 5.4], [-1, 0, 12.4, 5.2], [-9, 0, 9.5, 2.3]]) ball(f, d, u, z, WO, 1);
          const hu = lie ? 9 : 12.4; ball(9.6, 0, hu, 3.1, F); ball(11.8, 0, hu - 1.4, 2.2, F); ball(8.2, 0, hu + 2.4, 2.9, WO, 1); limb([[8.8, 2.4, hu + .7], [8.2, 4.8, hu]], 1.7, '#4a3b38', 1); limb([[8.8, -2.4, hu + .7], [8.2, -4.8, hu]], 1.7, '#4a3b38', 1);
        } else {
          const FU = [[84, 46, 24], [124, 72, 36], [158, 98, 50], [186, 126, 70], [210, 156, 98], [228, 184, 130]], PA = FU.map(k => mixc(k, [244, 226, 196], .6)), stag = v % 2 === 0;
          legs(6, 1.8, 13, 1.7, '#7a4a28', 4); for (const [f, d, u, z] of [[-6.5, 0, 16, 4.7], [-2.5, 0, 15.8, 4.7], [2, 0, 15.8, 4.7], [6, 0, 16.6, 4.5]]) ball(f, d, u, z, FU); ball(-10.8, 0, 17, 2, PA);
          const hd = lie ? -6 : 0; ball(8.8, 0, 20 + hd * .4, 3, FU); ball(10.6, 0, 23.5 + hd * .7, 2.6, FU); ball(12.2, 0, 27 + hd, 2.8, FU); ball(14.8, 0, 26 + hd, 1.9, FU); ball(16.2, 0, 25.4 + hd, 1.2, LEAF.oak.map(() => [44, 28, 24]));
          for (const e of [-1, 1]) { limb([[11.3, e * 1.8, 28.5 + hd], [10.2, e * 4.6, 30.4 + hd]], 1.8, '#a56a38', 1); if (stag) { limb([[11.6, e, 29 + hd], [10, e * 3.6, 33.5 + hd], [10.6, e * 5.6, 38.5 + hd]], 1.3, '#d9c096', 2); limb([[10, e * 3.6, 33.5 + hd], [13.4, e * 4.6, 36.5 + hd]], 1.1, '#d9c096', 2); limb([[10.2, e * 4.6, 36 + hd], [7.4, e * 5.6, 39.5 + hd]], 1, '#d9c096', 2); } }
          for (let k = 0; k < 9; k++) { const p = P(-7 + (k % 5) * 2.7, (k & 1 ? 1 : -1) * (2.6 + (k % 3) * .5), 18.2 + (k % 3) * .7 + low); I.push([p[2] + 6, () => { q.fillStyle = 'rgba(250,234,204,.85)'; q.beginPath(); q.arc(p[0], p[1], .62, 0, TAU); q.fill(); }]); }
        }
        I.sort((m, n) => m[0] - n[0]); for (const i of I) i[1]();
      }, .7);
    });
  }

  // What a tree turns into with the seasons: [spring, summer, autumn, winter]. z (0..1) is its own, so a wood is never all of one kind.
  const TURNS = {
    oak: z => [z < .22 ? 'blossom' : z < .5 ? 'spring' : 'oak', 'oak', z < .36 ? 'autumn' : z < .7 ? 'autumn2' : 'oak', 'bare'],
    autumn: z => [z < .3 ? 'blossom' : 'spring', z < .5 ? 'oak' : 'spring', 'autumn', 'bare'],
    autumn2: z => [z < .2 ? 'blossom' : 'spring', z < .5 ? 'spring' : 'oak', 'autumn2', 'bare'],
    pine: z => ['pine', 'pine', 'pine', 'snowpine'],
    snowpine: z => [z < .5 ? 'snowpine' : 'pine', z < .12 ? 'snowpine' : 'pine', z < .5 ? 'snowpine' : 'pine', 'snowpine'],
  };
  const views = {};
  function node(sim, n, look) {
    const m = sim.map, q = n.max ? n.n / n.max : 1, tick = sim.tick | 0;
    const x = n.grove == null ? Math.floor(n.x) : n.grove % sim.W, y = n.grove == null ? Math.floor(n.y) : Math.floor(n.grove / sim.W);
    if (n.t === 'sheep' || n.t === 'deer') {
      const v = (n.id || 0) % 4, f = n.f || 0, dir = ((Math.round(f / TAU * DIRS) % DIRS) + DIRS) % DIRS;
      const mv = n.px !== undefined && Math.hypot(n.x - n.px, n.y - n.py) > .002;
      return animal(n.t, dir, q < .999 ? 5 : mv ? 1 + (tick >> 2) % 4 : 0, n.t === 'deer' ? v % 2 : 0);
    }
    const h = hash(x, y, 9);
    if (n.t === 'tree') {
      const T = D.MAPS[m].trees, grove = clamp(nz(x * 6 + 20, y * 6 + 77) * .7 + hash(x, y, 4) * .45 - .07, 0, .999), was = T[grove * T.length | 0], z = hash(x, y, 31), turn = look && TURNS[was], kind = turn ? turn(hash(x, y, 30))[z < look.q ? look.b : look.a] : was, v = h * NV | 0, j = hash(x, y, 12) * 9 | 0, key = kind + v + '_' + j;
      if (views[key]) return views[key];
      const s = treeArt(kind, v); return views[key] = { c: s.c, ax: s.ax + (j % 3 - 1) * 5, ay: s.ay + ((j / 3 | 0) - 1) * 2.5, w: s.w, h: s.h }; // small offsets break up the grid
    }
    const snowy = !!look && look.snow > .2 + h * .6;
    if (n.t === 'berries') return bush(m, h * 3 | 0, clamp(Math.ceil(q * 3), 0, 3), snowy);
    const size = clamp(Math.ceil(q * 4) - 1, 0, 3), ph = (tick + (h * 160 | 0)) % 90;
    return mineral(n.t, m, h * 4 | 0, size, n.t === 'gold' ? (ph < 7 ? 1 : ph > 40 && ph < 47 ? 2 : 0) : 0, snowy);
  }
  function stump(m) {
    return sprite('stump' + m, 26, 20, 13, 14, g => { const r = rngOf(5); contact(g, 10, 5, .4); outlined(g, 26, 20, 13, 14, q => {
      trunk(q, 6, 6, BARK, r, 0); q.fillStyle = '#8c6238'; q.beginPath(); q.ellipse(0, -5.6, 3.6, 2, 0, 0, TAU); q.fill(); q.fillStyle = '#dcb47c'; q.beginPath(); q.ellipse(-.2, -5.8, 3, 1.6, 0, 0, TAU); q.fill(); q.strokeStyle = 'rgba(130,84,44,.8)'; q.lineWidth = .4; for (const k of [.9, 1.9]) { q.beginPath(); q.ellipse(-.2, -5.8, k, k * .5, 0, 0, TAU); q.stroke(); }
      if (m === 'frost') { q.fillStyle = 'rgba(250,253,255,.95)'; q.beginPath(); q.ellipse(-.8, -6.2, 2.4, 1.1, 0, 0, TAU); q.fill(); } }); });
  }

  // ---------- moving glints. t: seconds. ctx must already be in iso px space.
  function water(ctx, sim, t, view) {
    const f = fields(sim), W = f.W, T = f.T, step = (view.x1 - view.x0) * (view.y1 - view.y0) > 5e6 ? 2 : 1;
    const sLo = Math.max(1, Math.floor(view.y0 / 16) - 1), sHi = Math.min(2 * W, Math.ceil(view.y1 / 16) + 1), dLo = Math.floor(view.x0 / 32) - 1, dHi = Math.ceil(view.x1 / 32) + 1;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 1.1;
    const paths = [[], [], []];
    for (let s = sLo; s <= sHi; s++) for (let e = Math.max(dLo, -s, s - 2 * W + 2); e <= Math.min(dHi, s, 2 * W - 2 - s); e++) {
      if ((s + e) & 1) continue; const x = (s + e) / 2, y = (s - e) / 2, i = y * W + x; if (T[i] !== 4 || f.depth[i] < 1.5 || (step > 1 && (x + y * 3) % 3)) continue;
      for (let k = 0; k < 2; k++) { const h = hash(x, y, k + 40), p = Math.sin(t * (.7 + h * .7) + h * 40); if (p < .25) continue; paths[p > .8 ? 2 : p > .55 ? 1 : 0].push((x - y) * 32 + (hash(x, y, k + 50) - .5) * 40 + Math.sin(t * .5 + h * 9) * 4, (x + y + 1) * 16 + (hash(x, y, k + 60) - .5) * 20, 3 + h * 6); }
    }
    for (let k = 0; k < 3; k++) { const P = paths[k]; ctx.strokeStyle = `rgba(232,246,244,${[.12, .24, .4][k]})`; ctx.beginPath(); for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], l = P[i + 2]; ctx.moveTo(x - l, y); ctx.quadraticCurveTo(x - l * .5, y - 1.8, x, y); ctx.quadraticCurveTo(x + l * .5, y + 1.6, x + l, y); } ctx.stroke(); }
    ctx.restore();
  }
  function color(sim, i, look) {
    const p = D.MAPS[sim.map].pal, t = sim.terr[i]; if (t === 5) return css([170, 134, 92]);
    if (t !== 4) { let c = [p.a, p.b, p.c, p.sand][t]; if (look) { c = c.map((v, k) => Math.min(255, v * look.tone[k])); if (look.snow) c = mixc(c, [222, 230, 238], look.snow * .9); if (look.thaw) c = mixc(c, look.under, look.thaw * .9); } return css(c); }
    return css(mixc(p.w1, p.w2, clamp((fields(sim).depth[i] - 1) / 3, 0, 1)));
  }
  // optional: build textures and every sprite the map uses up front (loading screen), so play never hitches
  function warm(sim, look) { textures(sim.map); decoSet(sim.map); fields(sim); stump(sim.map); for (const n of sim.nodes) node(sim, n, look); }
  root.ART_TERRAIN = { chunk, node, stump, water, color, warm, SCALE: S };
})(window);
