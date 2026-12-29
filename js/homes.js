'use strict';
/* Homes that grow, and the roads they need. Peaceful games only, no DOM.
   A house is a cottage (no `lv`), a townhouse (lv 2) or a manor (lv 3); `grow` is the seconds of work left on the next step.
   DATA.HOMES says what each step needs and brings. A step takes: comforts near by, a road that reaches the town centre or
   a market, and goods, which is a building that makes each of them plus food and gold paid once. A home never shrinks again.
   Roads are not buildings. sim.road holds owner + 1 for every tile, nothing is blocked by them, and anything may be built
   over them. run() is called once a second by peace.js. Everything here is part of the rules, so it must repeat exactly. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const D = root.DATA || require('./data.js');
  const { BUILDINGS, HOMES: LV, HOME_KEEP: KEEP, ROAD } = D;
  const getPeace = () => root.PEACE || require('./peace.js');
  const N8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]; // straight steps first

  const level = b => b.lv || 1;
  const homes = (s, p) => s.blds.filter(b => b.p === p && b.t === 'house' && b.done && !b.dead);
  const counts = (s, p) => { const n = [0, 0, 0, 0]; for (const b of homes(s, p)) n[level(b)]++; return n; };
  const sum = (s, p, k) => homes(s, p).reduce((n, b) => n + (LV[level(b)][k] || 0), 0);
  const room = b => LV[level(b)].pop || 0; // on top of what any house has

  /* ---------- roads ---------- */
  function canRoad(s, p, x, y) {
    const W = s.W, i = y * W + x; if (x < 1 || y < 1 || x >= W - 1 || y >= W - 1) return false;
    if (!s.players[p].level && !s.revealed && !(s.fogs[p] || s.fogs[0])[i]) return false;
    if (s.terr[i] > 3 || s.nodeAt[i] || (s.road[i] && s.road[i] !== p + 1)) return false;
    const b = s.bldAt[i] && s.ents.get(s.bldAt[i]); return b ? (b.t === 'gate' || b.t === 'square') && b.p === p : !s.block[i]; // a road may run through your own gate, and across your square
  }
  // The tiles of a straight road from one place to another, in any direction.
  function line(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, n = Math.min(ROAD.max, Math.max(Math.abs(dx), Math.abs(dy))), k = Math.max(1, Math.abs(dx), Math.abs(dy)), out = [];
    for (let i = 0; i <= n; i++) out.push([x0 + Math.round(dx * i / k), y0 + Math.round(dy * i / k)]); return out;
  }
  // What drawing that line would do: tiles to lay, or, along a road you already have, tiles to take up.
  function sketch(s, p, x0, y0, x1, y1) {
    const L = line(x0, y0, x1, y1), fresh = L.filter(([x, y]) => !s.road[y * s.W + x] && canRoad(s, p, x, y)), old = L.filter(([x, y]) => s.road[y * s.W + x] === p + 1), off = !fresh.length && old.length > 0;
    return { all: L, off, lay: off ? old : fresh };
  }
  function set(s, x, y, v) { s.road[y * s.W + x] = v; s.roadV++; }
  function lay(s, p, L) { // as far as the wood goes
    const P = s.players[p]; let n = 0; for (const [x, y] of L) { if (s.road[y * s.W + x]) continue; if (P.res.w < ROAD.cost.w) break; P.res.w -= ROAD.cost.w; set(s, x, y, p + 1); n++; } return n;
  }
  const around = (s, b, f) => { for (let y = b.y - 1; y <= b.y + b.sz; y++) for (let x = b.x - 1; x <= b.x + b.sz; x++) if (x >= 0 && y >= 0 && x < s.W && y < s.W && (x < b.x || y < b.y || x === b.x + b.sz || y === b.y + b.sz)) f(x, y, y * s.W + x); };
  const heart = (s, p) => s.blds.filter(b => b.p === p && b.done && !b.dead && (b.t === 'tc' || b.t === 'market'));
  // Every road tile from which one can follow the road to the town centre or a market.
  function linked(s, p, q) {
    const W = s.W, on = new Set(), Q = [], road = i => s.road[i] === p + 1 || (q != null && s.road[i] === q + 1);
    for (const b of heart(s, p)) around(s, b, (x, y, i) => { if (road(i) && !on.has(i)) { on.add(i); Q.push(i); } });
    for (let h = 0; h < Q.length; h++) { const i = Q[h], x = i % W, y = (i - x) / W; for (const [a, b] of N8) { const X = x + a, Y = y + b, j = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < W && road(j) && !on.has(j)) { on.add(j); Q.push(j); } } }
    return on;
  }
  // Both players can lay parts of a road between their towns. Homes still need a road of their own.
  function connected(s, p, q) {
    if (!s.roadV) return false;
    const on = linked(s, p, q); return heart(s, q).some(b => beside(s, b, on) === 2);
  }
  const beside = (s, b, on) => { let r = 0; around(s, b, (x, y, i) => { if (on.has(i)) r = 2; else if (!r && s.road[i] === b.p + 1) r = 1; }); return r; }; // 0 no road, 1 one that leads nowhere, 2 a good one
  // The shortest road from a house to the rest of the town: the tiles still missing, or null when there is no way.
  function lane(s, p, b, on) {
    const W = s.W, from = new Map(), Q = [], ends = new Set(); on = on || linked(s, p);
    for (const c of heart(s, p)) around(s, c, (x, y, i) => ends.add(i));
    const ok = (x, y) => canRoad(s, p, x, y), goal = i => on.has(i) || ends.has(i); let end = -1;
    around(s, b, (x, y, i) => { if (ok(x, y) && !from.has(i)) { from.set(i, -1); Q.push(i); } });
    for (let h = 0; h < Q.length && h < 6000; h++) {
      const i = Q[h], x = i % W, y = (i - x) / W; if (goal(i)) { end = i; break; }
      for (const [a, c] of N8) { const X = x + a, Y = y + c, j = Y * W + X; if (from.has(j) || !ok(X, Y) || (a && c && !ok(x + a, y) && !ok(x, y + c))) continue; from.set(j, i); Q.push(j); }
    }
    if (end < 0) return null; const L = []; for (let i = end; i >= 0; i = from.get(i)) L.push([i % W, (i - i % W) / W]); return L.filter(([x, y]) => s.road[y * W + x] !== p + 1);
  }

  /* ---------- growing ---------- */
  // What the next step of a home needs: a list of { ok, t }, plus `short` when only the stores are too low. null for a manor.
  function needs(s, b, on) {
    const T = LV[level(b) + 1]; if (!T) return null; const P = s.players[b.p], ch = getPeace().charmOf(s, b).length, rd = beside(s, b, on || linked(s, b.p)), L = [];
    if (P.age < T.age) L.push({ ok: false, t: D.AGES[T.age] });
    L.push({ ok: ch >= T.comforts, t: `${T.comforts} comforts near (${Math.min(ch, T.comforts)} of ${T.comforts})` });
    L.push({ ok: rd === 2, t: rd === 1 ? 'A road that reaches your town centre or a market' : 'A road beside it, to your town centre or a market' });
    for (const g in T.goods) L.push({ ok: s.own(b.p, T.goods[g], true) > 0, t: `${g[0].toUpperCase() + g.slice(1)}, from a ${BUILDINGS[T.goods[g]].n.toLowerCase()}` });
    return { to: T, list: L, ready: L.every(n => n.ok), short: s.missing(b.p, T.cost) };
  }
  const start = (s, b, T) => { s.pay(b.p, T.cost); b.grow = T.time; };
  function run(s, P) { // once a second for each town
    const p = P.p, H = homes(s, p); let busy = 0;
    for (const b of H) if (b.grow) { if (--b.grow > 0) busy++; else { delete b.grow; b.lv = level(b) + 1; s.emit('grown', { id: b.id, p, lv: b.lv, x: b.x + b.sz / 2, y: b.y + b.sz / 2 }); } }
    const t = s.tick / 20 + p; if (P.level && t % 12 === 0) pave(s, P, H);
    if (t % 5 || P.stay || P.age < LV[2].age || busy >= 2) return; const keep = P.level ? 2 : 1, on = linked(s, p); // homes leave something in the stores for other plans
    for (const lv of [1, 2]) { const T = LV[lv + 1]; if (P.age < T.age || P.res.f < T.cost.f + KEEP.f * keep || P.res.g < T.cost.g + KEEP.g * keep) continue; for (const b of H) if (level(b) === lv && !b.grow && (b.ch || []).length >= T.comforts && needs(s, b, on).ready) { start(s, b, T); return; } }
  }
  function pave(s, P, H) { // computer neighbours lead a road to one pleasant home at a time
    if (P.age < 2 || P.res.w < 200) return; const on = linked(s, P.p), b = H.find(b => (b.ch || []).length >= 2 && b.noway !== s.blds.length && beside(s, b, on) < 2); if (!b) return;
    const L = lane(s, P.p, b, on); if (L && L.length <= Math.min(48, Math.max(24, P.res.w / 16))) lay(s, P.p, L); else b.noway = s.blds.length; // try again once the town has changed
  }

  /* ---------- orders ---------- */
  function cmd(s, p, o) {
    const P = s.players[p];
    if (o.c === 'road') {
      const q = [o.x, o.y, o.x2, o.y2].map(v => Math.max(0, Math.min(s.W - 1, v | 0))), k = sketch(s, p, ...q); if (k.off) { for (const [x, y] of k.lay) set(s, x, y, 0); return true; }
      if (!k.lay.length) return 'A road cannot go there'; if (!lay(s, p, k.lay)) return 'Not enough wood'; return true;
    }
    if (o.c === 'stay') { if (o.on) P.stay = true; else delete P.stay; return true; }
    const l = (o.ids || []).map(id => s.ents.get(id)).filter(b => b && b.k === 'b' && b.p === p && b.t === 'house' && b.done && !b.dead); if (!l.length) return 'Choose one of your homes';
    let why = null, n = 0;
    for (const b of l) {
      if (o.c === 'lane') { const on = linked(s, p); if (beside(s, b, on) === 2) { why = why || 'It already has a road'; continue; } const L = lane(s, p, b, on); if (!L) why = 'There is no way for a road from here'; else if (P.res.w < L.length * ROAD.cost.w) why = 'Not enough wood'; else { lay(s, p, L); n++; } }
      else { // grow
        if (b.grow) { why = why || 'It is growing already'; continue; } const N = needs(s, b); if (!N) { why = why || 'It cannot grow any larger'; continue; }
        const miss = N.list.find(q => !q.ok); if (miss) why = 'Needs ' + miss.t[0].toLowerCase() + miss.t.slice(1); else if (N.short) why = 'Not enough ' + D.RES_NAME[N.short].toLowerCase(); else { start(s, b, N.to); n++; }
      }
    }
    return n ? true : why;
  }
  const API = { level, homes, counts, sum, room, canRoad, line, sketch, linked, connected, beside, lane, needs, run, cmd };
  if (inNode) module.exports = API; else root.HOMES = API;
})(typeof window !== 'undefined' ? window : globalThis);
