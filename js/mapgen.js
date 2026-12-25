'use strict';
/* Random map generation: lakes, forests, fair starts, connectivity. Deterministic from the seed. */
(function (root) {
  // Shares of the whole map. MAPS.water / MAPS.forest in data.js are the design guidance.
  const THEME = {
    green: { water: .12, forest: .175, wf: 17, ff: 10, b: .34, c: .07 },
    amber: { water: .085, forest: .305, wf: 15, ff: 11, b: .36, c: .13 },
    dune: { water: .035, forest: .075, wf: 14, ff: 7, b: .4, c: .1, oases: 1 },
    frost: { water: .12, forest: .175, wf: 19, ff: 10, b: .36, c: .06 },
  };

  function rngOf(seed) {
    let a = (seed >>> 0) ^ 0x9e3779b9;
    const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    for (let i = 0; i < 8; i++) r();
    return r;
  }
  function noiseOf(rng) {
    const T = new Float32Array(4096); for (let i = 0; i < 4096; i++) T[i] = rng();
    const at = (x, y) => T[(Math.imul(x, 73) + Math.imul(y, 1259) + (Math.imul(x, y) & 7) * 311) & 4095];
    const one = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j;
      u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    return (x, y) => one(x + 100, y + 100) * .57 + one(x * 2.03 + 141, y * 2.03 + 117) * .28 + one(x * 4.1 + 181, y * 4.1 + 163) * .15;
  }

  function generate(o) {
    const W = o.W, n = o.players, key = THEME[o.map] ? o.map : 'green', th = THEME[key];
    const rng = rngOf(Math.imul(o.seed | 0, 2654435761) + W * 31 + n * 7 + key.charCodeAt(0));
    const rr = (a, b) => a + (b - a) * rng();
    const N = W * W, terr = new Uint8Array(N), occ = new Uint8Array(N); // occ: 0 free, 1 tree, 2 fixed resource, 3 town centre
    const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < W;
    const extras = [];                     // resources and animals; trees are read from occ at the end
    const clusters = [];                   // {x,y,r} for spacing and for the reachability pass

    // --- starts
    const starts = [], C = [];
    const rot = rng() * Math.PI * 2, R = W * (.335 + .012 * n / 4);
    for (let i = 0; i < n; i++) {
      const a = rot + i / n * Math.PI * 2, m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      const rad = R * (1 + .16 * (1 / m - 1) / .414); // reach a little into the corners
      const x = Math.round(W / 2 + Math.cos(a) * rad - 2), y = Math.round(W / 2 + Math.sin(a) * rad - 2);
      starts.push({ x, y }); C.push({ x: x + 2, y: y + 2 });
    }
    const dStart = (x, y) => { let d = 1e9; for (const c of C) d = Math.min(d, Math.hypot(x + .5 - c.x, y + .5 - c.y)); return d; };
    const dS = new Float32Array(N); for (let i = 0; i < N; i++) dS[i] = dStart(i % W, i / W | 0);

    // --- water
    const nw = noiseOf(rng), nf = noiseOf(rng), nb = noiseOf(rng), nc = noiseOf(rng);
    const F = new Float32Array(N);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) F[y * W + x] = nw(x / th.wf, y / th.wf);
    const cut = Float32Array.from(F).sort()[Math.floor(N * th.water * 1.35)];
    for (let i = 0; i < N; i++) { const push = Math.max(0, 19 - dS[i]) * .035; if (dS[i] > 15.5 && F[i] + push < cut) terr[i] = 4; }
    const oases = [];
    if (th.oases) {
      const want = Math.round(W / 24) + 1;
      for (let k = 0, t = 0; k < want && t < 300; t++) {
        const x = rr(7, W - 7), y = rr(7, W - 7), r = rr(1.7, 3.3);
        if (dStart(x, y) < 17 + r || oases.some(q => Math.hypot(q.x - x, q.y - y) < 14)) continue;
        oases.push({ x, y, r }); k++;
        for (let j = Math.floor(y - 5); j < y + 5; j++) for (let i = Math.floor(x - 5); i < x + 5; i++) if (inb(i, j) && Math.hypot(i + .5 - x, j + .5 - y) < r * (.75 + .6 * nf(i / 2.5, j / 2.5))) terr[j * W + i] = 4;
      }
    }
    // tidy: drop lone water tiles and fill pinholes
    for (let p = 0; p < 2; p++) {
      const s = terr.slice();
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        let c = 0, t = 0;
        for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if ((i || j) && inb(x + i, y + j)) { t++; if (s[(y + j) * W + x + i] === 4) c++; }
        const k = y * W + x;
        if (s[k] === 4 && c < t * .37) terr[k] = 0; else if (s[k] !== 4 && c > t * .7 && dS[k] > 15.5) terr[k] = 4;
      }
    }
    // no one-tile land bridges or diagonal pinches: the painted shoreline would hide them
    const unpinch = () => {
      for (let p = 0; p < 3; p++) for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) {
        const k = y * W + x, w = i => terr[i] === 4;
        if (!w(k)) { if (w(k - 1) && w(k + 1)) terr[k - 1] = terr[k + 1] = 3; if (w(k - W) && w(k + W)) terr[k - W] = terr[k + W] = 3; }
        for (const s of [1, -1]) if (w(k) && w(k + W + s) && !w(k + s) && !w(k + W)) terr[k + W + s] = 3;
      }
    };
    unpinch();
    // --- start resources
    for (const s of starts) for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) occ[(s.y + j) * W + s.x + i] = 3;
    const forced = new Uint8Array(N), keep = new Uint8Array(N); // forced: start wood; keep: must stay clear of wood
    function blob(cx, cy, count, tight, ok) {       // the `count` tiles nearest the centre, with a ragged edge
      const L = [];
      for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
        const x = Math.floor(cx) + i, y = Math.floor(cy) + j;
        const e = rng(); if (!inb(x, y) || occ[y * W + x] || terr[y * W + x] === 4 || (ok && !ok(x, y))) continue;
        L.push([Math.hypot(x + .5 - cx, y + .5 - cy) + e * tight, x, y]);
      }
      L.sort((a, b) => a[0] - b[0]); return L.slice(0, count);
    }
    function put(t, cx, cy, count, tight) {
      const L = blob(cx, cy, count, tight);
      for (const [, x, y] of L) { occ[y * W + x] = 2; extras.push({ t, x, y }); }
      for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = Math.floor(cx) + i, y = Math.floor(cy) + j; if (inb(x, y) && Math.hypot(i, j) < 3) keep[y * W + x] = 1; }
      clusters.push({ x: cx, y: cy, r: 1.6 });
      return L.length;
    }
    function animals(t, cx, cy, count, spread) {
      for (let k = 0, g = 0; k < count && g < 200; g++) {
        const a = rng() * 6.283, d = Math.sqrt(rng()) * spread, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        if (!inb(Math.floor(x), Math.floor(y)) || x < 1 || y < 1 || x > W - 1 || y > W - 1) continue;
        const i = Math.floor(y) * W + Math.floor(x);
        if (occ[i] || terr[i] === 4 || extras.some(e => e.t === t && Math.hypot(e.x - x, e.y - y) < .7)) continue;
        keep[i] = 1; extras.push({ t, x: +x.toFixed(2), y: +y.toFixed(2) }); k++;
      }
    }
    const goldN = 4 + (rng() < .5 ? 1 : 0), stoneN = 3 + (rng() < .5 ? 1 : 0), woodN = 27 + Math.floor(rng() * 6); // same for everyone
    for (const c of C) {
      const mine = [];
      const spot = (dist, r) => {
        let best = null, bs = -1e9;
        for (let t = 0; t < 90; t++) {
          const a = rng() * 6.2832, d = dist + rr(-.5, .5), x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
          const edge = Math.min(x, y, W - x, W - y) - r - .8;
          let gap = 9; for (const m of mine) gap = Math.min(gap, Math.hypot(m.x - x, m.y - y) - m.r - r - 1.2);
          let oth = 9; for (const q of C) if (q !== c) oth = Math.min(oth, Math.hypot(q.x - x, q.y - y) - dist - 3);
          const s = Math.min(0, edge) * 4 + Math.min(0, gap) * 3 + Math.min(0, oth) * 2 + Math.min(gap, 3) * .25 + rng();
          if (s > bs) { bs = s; best = { x, y, r }; }
        }
        mine.push(best); return best;
      };
      const w1 = spot(11.6, 3.3), w2 = spot(11.8, 3.3), g = spot(9, 1.5), s = spot(11, 1.4), b = spot(7, 1.5), d = spot(14, 1.6);
      put('gold', g.x, g.y, goldN, .5); put('stone', s.x, s.y, stoneN, .5); put('berries', b.x, b.y, 6, .5);
      for (const w of [w1, w2]) for (const [, x, y] of blob(w.x, w.y, woodN, .9, (x, y) => !keep[y * W + x] && Math.hypot(x + .5 - c.x, y + .5 - c.y) > 7.2)) { occ[y * W + x] = 1; forced[y * W + x] = 1; }
      animals('deer', d.x, d.y, 4, 1.8); clusters.push({ x: d.x, y: d.y, r: 1.6 });
      const sa = rng() * 6.283; for (let k = 0; k < 4; k++) animals('sheep', c.x + Math.cos(sa + k * .42) * 4, c.y + Math.sin(sa + k * .42) * 4, 1, .5);
    }
    // --- contested resources between the starts
    const area = N / 5184;
    const mid = (t, count, put1) => {
      for (let k = 0; k < count; k++) {
        let best = null, bs = 1e9;
        for (let g = 0; g < 40; g++) {
          const x = rr(4, W - 4), y = rr(4, W - 4), ds = C.map(c => Math.hypot(c.x - x, c.y - y)).sort((a, b) => a - b);
          if (ds[0] < 17) continue;
          if (clusters.some(q => Math.hypot(q.x - x, q.y - y) < 6)) continue;
          let wet = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (terr[Math.floor(y + j) * W + Math.floor(x + i)] === 4) wet++;
          if (wet) continue;
          const s = Math.abs(ds[0] - ds[1]) + Math.hypot(x - W / 2, y - W / 2) * .35 + rng() * 14;
          if (s < bs) { bs = s; best = { x, y }; }
        }
        if (best) put1(best.x, best.y);
      }
    };
    mid('gold', Math.round(1 + n * .5 + area * 1.2), (x, y) => put('gold', x, y, 4 + Math.floor(rng() * 3), .6));
    mid('stone', Math.round(1 + n * .4 + area * .8), (x, y) => put('stone', x, y, 3 + Math.floor(rng() * 3), .6));
    mid('berries', Math.round(n * .5 + area * .8), (x, y) => put('berries', x, y, 5, .6));
    mid('deer', Math.round(1 + area * 1.2), (x, y) => { animals('deer', x, y, 3 + Math.floor(rng() * 3), 2.2); clusters.push({ x, y, r: 2 }); });
    // --- forests: the highest noise tiles until the share is met
    let have = 0; for (let i = 0; i < N; i++) have += forced[i];
    const cand = [];
    for (let i = 0; i < N; i++) {
      const x = i % W, y = i / W | 0;
      if (occ[i] || keep[i] || terr[i] === 4) continue;
      let v = nf(x / th.ff, y / th.ff) + rng() * .05;
      if (dS[i] < 9.6 + 2.2 * nb(x / 4, y / 4)) continue;
      for (const q of oases) { const d = Math.hypot(q.x - x - .5, q.y - y - .5); if (d < q.r + 2.8) v += .3 * rng() + .12; }
      cand.push([v, i]);
    }
    cand.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const want = Math.min(Math.round(N * th.forest) - have, Math.floor(cand.length * .62));
    for (let k = 0; k < want; k++) occ[cand[k][1]] = 1;

    // --- connectivity: cheapest corridor (trees cost 2, water 6) from the reached area to every start and cluster
    const cost = i => occ[i] >= 2 ? 1e6 : terr[i] === 4 ? 6 : occ[i] === 1 ? 2 : 0;
    const seen = new Uint8Array(N);
    const nb4 = (i, f) => { const x = i % W; if (x < W - 1) f(i + 1); if (x > 0) f(i - 1); if (i >= W) f(i - W); if (i < N - W) f(i + W); };
    function flood(i0) { if (seen[i0] || cost(i0)) return; const st = [i0]; seen[i0] = 1; while (st.length) nb4(st.pop(), j => { if (!seen[j] && !cost(j)) { seen[j] = 1; st.push(j); } }); }
    function link(target, wide) { // target: array of tiles, reach any
      if (target.some(i => seen[i])) return;
      const dist = new Float64Array(N).fill(1e9), from = new Int32Array(N).fill(-1), Q = []; // bucket queue
      const push = (i, d) => { (Q[d] || (Q[d] = [])).push(i); };
      for (const t of target) if (cost(t) < 1e6) { dist[t] = cost(t); push(t, dist[t]); }
      let hit = -1;
      for (let d = 0; d < Q.length && hit < 0; d++) for (let k = 0; Q[d] && k < Q[d].length; k++) {
        const i = Q[d][k]; if (dist[i] !== d) continue; if (seen[i]) { hit = i; break; }
        nb4(i, j => { const c = cost(j); if (c < 1e6 && d + c < dist[j]) { dist[j] = d + c; from[j] = i; push(j, d + c); } });
      }
      if (hit < 0) return;
      const open = i => { if (occ[i] === 1 && !forced[i]) occ[i] = 0; };
      for (let i = hit; i >= 0; i = from[i]) {
        if (occ[i] === 1) occ[i] = 0; if (terr[i] === 4) terr[i] = 3;
        if (wide) nb4(i, j => { open(j); if (terr[j] === 4) terr[j] = 3; });
        seen[i] = 0;
      }
      seen.fill(0); flood(home(0));
    }
    const home = k => (starts[k].y + 4) * W + starts[k].x + 1;
    flood(home(0));
    for (let k = 1; k < n; k++) link([home(k)], true);
    for (const e of extras) {
      const i = Math.floor(e.y) * W + Math.floor(e.x), T = [];
      if (occ[i] === 2) nb4(i, j => { if (occ[j] < 2) T.push(j); }); else T.push(i);
      if (T.length) link(T, false);
    }

    unpinch();
    // --- ground types
    const near = new Uint8Array(N).fill(9); // tiles to water
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (terr[y * W + x] === 4)
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (inb(x + i, y + j)) { const k = (y + j) * W + x + i, d = i * i + j * j; if (d < near[k]) near[k] = d; }
    const B = [], G = [];
    for (let i = 0; i < N; i++) { const x = i % W, y = i / W | 0; B.push(nb(x / 9, y / 9)); G.push(nc(x / 6, y / 6)); }
    const bc = B.slice().sort((a, b) => b - a)[Math.floor(N * th.b)], cc = G.slice().sort((a, b) => b - a)[Math.floor(N * th.c)];
    for (let i = 0; i < N; i++) {
      if (terr[i] === 4) continue;
      const shore = near[i] <= 2 || (near[i] <= 5 && G[i] > .47);
      terr[i] = shore ? 3 : dS[i] < 3.4 + G[i] * 1.6 || G[i] > cc ? 2 : B[i] > bc ? 1 : 0;
    }
    for (const e of extras) if (e.t === 'gold' || e.t === 'stone') { const i = e.y * W + e.x; if (terr[i] < 3) terr[i] = 2; }

    const nodes = extras;
    for (let i = 0; i < N; i++) if (occ[i] === 1) nodes.push({ t: 'tree', x: i % W, y: i / W | 0 });
    return { terr, nodes, starts };
  }
  const MAPGEN = { generate, THEME };
  if (typeof module !== 'undefined') module.exports = MAPGEN; else root.MAPGEN = MAPGEN;
})(typeof window !== 'undefined' ? window : globalThis);
