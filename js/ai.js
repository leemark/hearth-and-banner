'use strict';
/* Computer players. AI.think(sim,p) is called by the sim every 10 ticks for each computer player.
   Uses only sim queries and sim.cmd. Lasting state is plain JSON in sim.players[p].ai; everything
   in CACHE is recomputed on demand, so saved games carry on without it. */
(function (root) {
  const D = (typeof module !== 'undefined' && typeof require !== 'undefined') ? require('./data.js') : root.DATA;
  const { UNITS, BUILDINGS, TECHS, NODES, LEVELS, POP_MAX } = D, { sin, cos, atan2 } = D.EXACT;
  const RAILS = () => (typeof module !== 'undefined' && typeof require !== 'undefined' ? require('./rails.js') : root.RAILS);
  const R4 = ['f', 'w', 'g', 's'];
  const SEC = 20;

  const STYLE = {
    rush: { first: .75, vil: .88, wave: .75, order: ['stable', 'smithy', 'range', 'market'], mix: { footman: 3, spearman: 1, scout: 1.4, archer: .7, skirmisher: .3, knight: 1.6, guard: 2 } },
    boom: { first: 1.3, vil: 1.15, wave: 1.35, order: ['market', 'range', 'smithy', 'stable'], mix: { footman: 1.4, spearman: 1, scout: .2, archer: 1.6, skirmisher: .6, knight: 2.2, guard: 2 } },
    archers: { first: 1, vil: 1, wave: 1, order: ['range', 'smithy', 'stable', 'market'], mix: { footman: 1.1, spearman: 1, scout: .2, archer: 3.2, skirmisher: .8, knight: .8, guard: 1.4 } },
    cavalry: { first: .95, vil: 1, wave: .95, order: ['stable', 'smithy', 'range', 'market'], mix: { footman: .9, spearman: .6, scout: 1.8, archer: .6, skirmisher: .5, knight: 4, guard: 1 } },
    infantry: { first: 1, vil: 1, wave: 1.05, order: ['smithy', 'range', 'stable', 'market'], mix: { footman: 3, spearman: 1.6, scout: .2, archer: 1.4, skirmisher: .6, knight: .8, guard: 3 } },
  };
  const LEAN = { thornwick: 'archers', sunmere: 'boom', karhold: 'infantry', eshar: 'cavalry' };
  const FROM = {}; for (const b in BUILDINGS) for (const u of BUILDINGS[b].trains || []) FROM[u] = b;
  const SOLDIERS = Object.keys(UNITS).filter(u => u !== 'villager' && u !== 'train');
  const POWER = {}; for (const u in UNITS) { const c = UNITS[u].cost; POWER[u] = u === 'villager' ? .15 : u === 'ram' ? .4 : ((c.f || 0) + (c.w || 0) + (c.g || 0) * 1.3) / 75; }
  const NCAP = { tree: 2, gold: 4, stone: 4, berries: 3, sheep: 4, deer: 4 };
  const BASE = [null, { f: .62, w: .38, g: 0, s: 0 }, { f: .49, w: .34, g: .14, s: .03 }, { f: .46, w: .27, g: .21, s: .06 }, { f: .45, w: .26, g: .24, s: .05 }, { f: .43, w: .26, g: .27, s: .04 }, { f: .42, w: .28, g: .27, s: .03 }];
  const SOFT = [0, 450, 520, 650, 800, 900, 1100];
  const TECH_ORDER = ['axes', 'plough', 'carts', 'picks', 'blades', 'fletching', 'mail', 'saws', 'rotation', 'shafts', 'steel', 'bodkin', 'veterans', 'longbows', 'plate', 'destriers', 'cloth', 'masonry', 'irontools', 'seeddrill', 'watersaws', 'pumps', 'express', 'assembly', 'threshing', 'steamsaws', 'hoists'];
  // After those, for rivals above Easy in ordinary games: [upgrade, soldiers that use it, how many make it worth buying].
  const WAR_TECHS = [['shields', 'inf', 8], ['padding', 'arc', 6], ['horseshoes', 'cav', 5], ['drill', 'inf', 10], ['barding', 'cav', 5], ['towershields', 'inf', 10], ['brigandine', 'arc', 8], ['pikes', 'spear', 6], ['masterwork', 'inf', 10], ['broadheads', 'arc', 8], ['platebarding', 'cav', 6], ['javelins', 'skirmisher', 6], ['muster', 'inf', 12], ['armoury', 'guard', 4], ['frames', 'siege', 3], ['counterweights', 'catapult', 2], ['remedies', 'healer', 2],
    ['flintlocks', 'gun', 6], ['rifling', 'gun', 6], ['bayonets', 'musketeer', 6], ['inoculation', 'inf', 8], ['ballistics', 'siege', 2], ['grapeshot', 'cannon', 2], ['plating', 'landship', 2], ['smokeless', 'gun', 6]];

  const CACHE = new WeakMap();
  const cx = b => b.x + b.sz / 2, cy = b => b.y + b.sz / 2;
  const hyp = (ax, ay, bx, by) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function rnd(A) { A.rs = (A.rs * 1103515245 + 12345) & 0x7fffffff; return (A.rs >> 8) % 10000 / 10000; }

  function init(sim, p, pl) {
    const A = pl.ai || (pl.ai = {});
    const s = String(sim.seed != null ? sim.seed : 1); let h = 7 + p * 7919;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0x7fffffff;
    A.v = 1; A.rs = h & 0x7fffffff; rnd(A); rnd(A);
    const names = Object.keys(STYLE);
    A.style = rnd(A) < .5 ? LEAN[pl.people] || 'infantry' : names[Math.floor(rnd(A) * names.length)];
    A.next = 0; A.waveN = 0; A.wave = null; A.tgt = -1; A.lastWave = 0; A.ral = {}; A.nf = {}; A.flee = {}; A.cd = {}; A.home = null; A.def = 0;
    return A;
  }

  // ---- reading the world ---------------------------------------------------------------------
  function isIdle(u) { return !u.ord && u.st === 'idle' && !(u.q && u.q.length); }
  function ordId(u) { const o = u.ord; return o ? (o.id || o.node || o.b || 0) : 0; }
  // What a villager is doing: f w g s, b = building, i = idle, m = something else
  function jobOf(sim, u) {
    const o = u.ord;
    if (!o) return u.st === 'idle' ? 'i' : 'm';
    const e = ordId(u) ? sim.ents.get(ordId(u)) : null;
    if (o.t === 'build' || o.t === 'help' || o.t === 'repair') return 'b';
    if (e && e.k === 'r') return NODES[e.t].r;
    if (e && e.k === 'b' && e.t === 'farm') return 'f';
    if (o.r && R4.includes(o.r)) return o.r;
    if (u.carry && u.carry.n && (o.t === 'gather' || o.t === 'drop' || o.t === 'return')) return u.carry.r;
    if (u.wk === 'farm') return 'f';
    return 'm';
  }

  function look(sim, p) {
    const S = { sim, p, pl: sim.players[p], vils: [], army: [], foes: [], blds: [], by: {}, foeB: [], cnt: {}, job: { f: 0, w: 0, g: 0, s: 0, b: 0, i: 0, m: 0 }, load: new Map(), help: new Map(), q: {}, resv: { f: 0, w: 0, g: 0, s: 0 }, qn: 0 };
    S.A = S.pl.ai; S.L = LEVELS[S.pl.level] || LEVELS.normal; S.st = STYLE[S.A.style] || STYLE.infantry;
    S.sec = sim.tick / SEC;
    for (const u of sim.units) {
      if (u.hp <= 0) continue;
      if (u.p === p) {
        S.cnt[u.t] = (S.cnt[u.t] || 0) + 1;
        if (u.t === 'villager') {
          const j = jobOf(sim, u); S.vils.push(u); S.job[j]++; u.ord && track(S, u, j);
        } else if (u.t !== 'hero' || (sim.tick >= 13000 && !S.pl.rove && !(S.L.raids && S.A.waveN < 2))) { if (u.t !== 'trader' && u.t !== 'train') S.army.push(u); } // early on the Captain explores alone (sim.heroTick)
      } else if (!sim.peace && !sim.players[u.p].out && !sim.players[u.p].wild && u.t !== 'train') S.foes.push(u);
    }
    for (const b of sim.blds) {
      if (b.hp <= 0) continue;
      if (b.p !== p) { if (!sim.peace && !sim.players[b.p].out) S.foeB.push(b); continue; }
      S.blds.push(b); (S.by[b.t] || (S.by[b.t] = [])).push(b);
      for (const it of b.queue || []) { const k = it.id; S.q[k] = (S.q[k] || 0) + 1; if (it.k === 'u') S.qn++; }
    }
    S.tcs = (S.by.tc || []).filter(b => b.done);
    const c = S.tcs[0] || (S.by.tc || [])[0];
    if (c) S.A.home = { x: cx(c), y: cy(c) };
    else if (!S.A.home) { const f = S.blds[0] || S.vils[0] || S.army[0]; S.A.home = f ? { x: f.x, y: f.y } : { x: sim.W / 2, y: sim.W / 2 }; }
    S.home = S.A.home;
    return S;
  }
  function track(S, u, j) {
    const id = ordId(u); if (!id) return;
    if (j === 'b') S.help.set(id, (S.help.get(id) || 0) + 1); else S.load.set(id, (S.load.get(id) || 0) + 1);
  }
  const has = (S, t) => (S.by[t] || []).length;
  const done = (S, t) => (S.by[t] || []).filter(b => b.done).length;
  function can(S, c) { for (const r in c) if (S.pl.res[r] - S.resv[r] < c[r]) return false; return true; }
  function hold(S, c, k) { for (const r in c) S.resv[r] += c[r] * (k || 1); }

  // Tiles my people can walk to from home. Refreshed now and then.
  function reach(S) {
    const { sim, p } = S; let C = CACHE.get(sim); if (!C) CACHE.set(sim, C = {});
    let c = C[p];
    if (c && sim.tick - c.at < 500 && sim.tick >= c.at) return c.g;
    const W = sim.W, g = new Uint8Array(W * W), q = [];
    const hx = Math.floor(S.home.x), hy = Math.floor(S.home.y);
    for (let r = 0; r < 9 && !q.length; r++) for (let y = hy - r; y <= hy + r; y++) for (let x = hx - r; x <= hx + r; x++) {
      if (x < 0 || y < 0 || x >= W || y >= W) continue; const i = y * W + x;
      if (sim.block[i] !== 1 && !g[i] && r > 2) { g[i] = 1; q.push(i); }
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W;
      if (x > 0 && !g[i - 1] && sim.block[i - 1] !== 1) { g[i - 1] = 1; q.push(i - 1); }
      if (x < W - 1 && !g[i + 1] && sim.block[i + 1] !== 1) { g[i + 1] = 1; q.push(i + 1); }
      if (i >= W && !g[i - W] && sim.block[i - W] !== 1) { g[i - W] = 1; q.push(i - W); }
      if (i < W * W - W && !g[i + W] && sim.block[i + W] !== 1) { g[i + W] = 1; q.push(i + W); }
    }
    C[p] = { at: sim.tick, g }; return g;
  }
  function touch(S, x, y, sz) { // can someone stand beside this footprint?
    const g = reach(S), W = S.sim.W; let n = 0;
    for (let i = -1; i <= sz; i++) {
      for (const [a, b] of [[x + i, y - 1], [x + i, y + sz], [x - 1, y + i], [x + sz, y + i]]) if (a >= 0 && b >= 0 && a < W && b < W && g[b * W + a]) n++;
    }
    return n;
  }

  function danger(S, x, y, r) { for (const u of S.foes) if (u.t !== 'villager' && u.t !== 'ram' && Math.abs(u.x - x) < r && Math.abs(u.y - y) < r) return true; for (const b of S.foeB) if (b.done && BUILDINGS[b.t].atk && hyp(cx(b), cy(b), x, y) < BUILDINGS[b.t].rng + 3) return true; return false; }

  // ---- gathering -----------------------------------------------------------------------------
  function drops(S, r) { return S.blds.filter(b => b.done && BUILDINGS[b.t].drop && BUILDINGS[b.t].drop.includes(r)); }
  // Nodes close to a drop-off, cached for this think
  function sites(S, r) {
    S.sites = S.sites || {}; if (S.sites[r]) return S.sites[r];
    const ds = drops(S, r), tcOnly = r === 'f', sig = ds.map(d => d.id).join();
    let C = CACHE.get(S.sim); if (!C) CACHE.set(S.sim, C = {});
    const key = S.p + r, old = C[key], age = old ? S.sim.tick - old.at : -1;
    if (old && age >= 0 && age < (tcOnly ? 60 : 160) && old.sig === sig) return S.sites[r] = old.out = old.out.filter(s => s.n.n > 0 && !s.n.dead);
    const out = [];
    for (const n of S.sim.nodes) {
      if (NODES[n.t].r !== r || n.n <= 0) continue;
      const an = NODES[n.t].animal, nx = an ? n.x : n.x + .5, ny = an ? n.y : n.y + .5;
      let best = 1e9;
      const lim = tcOnly ? (n.t === 'berries' ? 9 : n.t === 'deer' ? 15 : 14) : 7;
      for (const d of ds) {
        const h = d.sz / 2, dx = Math.abs(nx - d.x - h), dy = Math.abs(ny - d.y - h); if (dx > lim + h || dy > lim + h) continue;
        const q = Math.max(0, Math.sqrt(dx * dx + dy * dy) - h); if (q < best) best = q;
      }
      if (best <= lim) { if (!an && !touch(S, n.x, n.y, 1)) continue; out.push({ n, x: nx, y: ny, d: best }); }
    }
    C[key] = { at: S.sim.tick, sig, out }; return S.sites[r] = out;
  }
  function pickNode(S, u, r) {
    let best = null, bs = 1e9;
    for (const s of sites(S, r)) {
      const l = S.load.get(s.n.id) || 0; if (l >= NCAP[s.n.t]) continue;
      const v = s.d * 1.6 + hyp(u.x, u.y, s.x, s.y) * .6 + l * .7 + (s.n.t === 'sheep' ? -4 : 0);
      if (v < bs && !(S.hot && danger(S, s.x, s.y, 7))) { bs = v; best = s.n; }
    }
    return best;
  }
  function freeFarm(S, u) {
    let best = null, bs = 1e9;
    for (const f of S.by.farm || []) {
      if (!f.done || (S.load.get(f.id) || 0) > 0 || (S.help.get(f.id) || 0) > 0) continue;
      const v = hyp(u.x, u.y, cx(f), cy(f)); if (v < bs) { bs = v; best = f; }
    }
    return best;
  }
  function gather(S, u, id, r) {
    if (S.sim.cmd(S.p, { c: 'gather', ids: [u.id], id }) !== true) return false;
    const j = u._j || jobOf(S.sim, u); S.load.set(id, (S.load.get(id) || 0) + 1); S.job[r]++; return true;
  }
  function send(S, u, r) {
    if (r === 'f') {
      const n = pickNode(S, u, 'f'); if (n) return gather(S, u, n.id, 'f');
      const f = freeFarm(S, u); if (f) return gather(S, u, f.id, 'f');
      return newFarm(S, u);
    }
    const n = pickNode(S, u, r); if (n) return gather(S, u, n.id, r);
    return false;
  }
  function anywhere(S, u, r) { // no drop-off close by: still go, a camp will follow
    const n = S.sim.nearestNode(r, S.home.x, S.home.y, 40);
    return n && !(S.hot && danger(S, n.x, n.y, 7)) ? gather(S, u, n.id, r) : false;
  }
  function newFarm(S, u) {
    if (S.pl.res.w < 60 || S.A.nf.farm > S.sim.tick) return false;
    const ds = drops(S, 'f').filter(d => !danger(S, cx(d), cy(d), 8));
    let best = null, bs = 1e9;
    for (const d of ds) {
      const X = cx(d), Y = cy(d), R = d.sz / 2 + 5;
      for (let y = Math.floor(Y - R - 1); y <= Y + R - 1; y++) for (let x = Math.floor(X - R - 1); x <= X + R - 1; x++) {
        const v = Math.max(Math.abs(x + 1.5 - X), Math.abs(y + 1.5 - Y)) - d.sz / 2 + hyp(x + 1.5, y + 1.5, X, Y) * .15 + (d.t === 'tc' ? 0 : .3);
        if (v < bs && v < 5 && S.sim.canPlace(S.p, 'farm', x, y) && touch(S, x, y, 3) > 3) { bs = v; best = [x, y]; }
      }
    }
    if (!best) { S.A.nf.farm = S.sim.tick + 160; S.A.wantMill = 1; return false; }
    if (bs > 4.2) S.A.wantMill = 1;
    if (S.sim.cmd(S.p, { c: 'build', ids: [u.id], t: 'farm', x: best[0], y: best[1] }) !== true) { S.A.nf.farm = S.sim.tick + 60; return false; }
    S.job.f++; S.A.cd.farm = S.sim.tick; return true;
  }

  function wants(S) {
    const { pl, A } = S, a = pl.age, w = Object.assign({}, BASE[a]), N = S.vils.length;
    if (a === 1 && N >= 13) { w.g = A.style === 'rush' ? .12 : .06; }
    const stone = a === 1 ? 0 : a === 2 ? 220 : has(S, 'castle') && has(S, 'tc') > 1 ? 200 : 620;
    if (pl.res.s >= stone) w.s = 0; else if (a >= 3) w.s = has(S, 'castle') ? .06 : .13;
    const g = A.goal || {};
    for (const r of R4) {
      const stock = pl.res[r];
      w[r] *= clamp(1.25 - Math.max(0, stock - (g[r] || 0)) / SOFT[a], r === 'f' ? .4 : .12, 1.25) * (r === 'w' && a > 1 && stock < 100 ? 1.2 : 1);
      if (g[r]) { const miss = g[r] - stock; if (miss > 0) w[r] = (w[r] || .06) * (1 + Math.min(.9, miss / 350)); }
    }
    if (S.st === STYLE.archers) w.g *= 1.15;
    return w;
  }
  function deficits(S) {
    const w = S.want || (S.want = wants(S)); let t = 0, n = 0; for (const r of R4) { t += w[r]; n += S.job[r]; }
    n += S.job.i; const o = {}; for (const r of R4) o[r] = n * w[r] / (t || 1) - S.job[r]; return o;
  }
  function employ(S) {
    const tick = S.sim.tick;
    for (const u of S.vils) {
      if (!isIdle(u) || S.busy && S.busy.has(u.id)) continue;
      if (S.A.flee[u.id] > tick) continue;
      const d = deficits(S), ord = R4.slice().sort((a, b) => d[b] - d[a]);
      let ok = false;
      if (u.carry && u.carry.n > 5 && drops(S, u.carry.r).length && send(S, u, u.carry.r)) ok = true;
      for (const r of ord) { if (ok) break; if (S.want[r] > 0) ok = send(S, u, r); }
      if (!ok) for (const r of ['w', 'g', 'f', 's']) { if (send(S, u, r) || r !== 'f' && anywhere(S, u, r)) { ok = true; break; } }
      if (ok) S.job.i = Math.max(0, S.job.i - 1);
    }
  }
  function rebalance(S) {
    const d = deficits(S); let hi = 'f', lo = 'f';
    for (const r of R4) { if (d[r] > d[hi]) hi = r; if (d[r] < d[lo]) lo = r; }
    if (d[hi] < 1.3 || d[lo] > (lo === 'f' ? -2.8 : -1.3)) return;
    if (hi !== 'f' && !pickNode(S, S.vils[0], hi)) return;
    if (hi === 'f' && !pickNode(S, S.vils[0], 'f') && !freeFarm(S, S.vils[0]) && S.pl.res.w < 60) return;
    let n = Math.min(3, Math.floor(Math.min(d[hi], -d[lo])));
    if (n < 1) n = 1;
    const c = S.vils.filter(u => jobOf(S.sim, u) === lo && !(u.carry && u.carry.n > 3) && !(S.busy && S.busy.has(u.id)));
    // leave farms last
    c.sort((a, b) => farmish(S, a) - farmish(S, b));
    for (const u of c.slice(0, n)) if (send(S, u, hi)) S.job[lo]--;
  }
  function farmish(S, u) { const e = S.sim.ents.get(ordId(u)); return e && e.t === 'farm' ? 1 : 0; }

  // ---- building ------------------------------------------------------------------------------
  function takeBuilders(S, x, y, n) {
    const c = [];
    for (const u of S.vils) {
      if (S.busy.has(u.id) || S.A.flee[u.id] > S.sim.tick) continue;
      const j = jobOf(S.sim, u); if (j === 'b') continue;
      c.push([hyp(u.x, u.y, x, y) + (j === 'i' ? -6 : j === 'w' ? 0 : j === 'f' ? (farmish(S, u) ? 5 : 2) : 2) + (u.carry && u.carry.n > 6 ? 2 : 0), u]);
    }
    c.sort((a, b) => a[0] - b[0]);
    return c.slice(0, n).map(e => e[1]);
  }
  const HANDS = { house: 1, mill: 1, lumber: 1, mine: 1, tower: 2, barracks: 2, range: 2, stable: 2, smithy: 2, market: 2, siege: 3, castle: 6, tc: 5, wonder: 8, university: 4, foundry: 3, bastion: 3, engine: 3, station: 3, factory: 4, dock: 3 };
  function place(S, t, x, y) {
    const us = takeBuilders(S, x + 1, y + 1, Math.min(HANDS[t] || 2, Math.ceil(S.vils.length / 3))); if (!us.length) return false;
    const r = S.sim.cmd(S.p, { c: 'build', ids: us.map(u => u.id), t, x, y });
    if (r !== true) { S.A.nf[t] = S.sim.tick + 60; return false; }
    for (const u of us) S.busy.add(u.id);
    S.fresh = (S.fresh || 0) + 1; (S.by[t] || (S.by[t] = [])).push({ t, x, y, sz: BUILDINGS[t].sz, done: false, hp: 1, queue: [], id: -1 });
    return true;
  }
  // A site with a clear lane all round it, away from ore, berries and the farm belt.
  function spot(S, t, X, Y, r0, r1, bias) {
    const { sim, p, A } = S, sz = BUILDINGS[t].sz, W = sim.W; let best = null, bs = 1e9, tries = 0;
    for (let r = r0; r <= r1; r++) {
      const n = Math.max(8, Math.round(r * 4)), a0 = rnd(A) * 6.283;
      for (let i = 0; i < n; i++) {
        const a = a0 + i / n * 6.283, x = Math.round(X + cos(a) * r - sz / 2), y = Math.round(Y + sin(a) * r - sz / 2);
        if (x < 2 || y < 2 || x + sz > W - 2 || y + sz > W - 2) continue;
        let v = r + rnd(A) * 1.5; if (bias) v += hyp(x + sz / 2, y + sz / 2, bias.x, bias.y) * bias.k;
        if (v >= bs || !lane(S, x, y, sz)) continue;
        tries++; if (sim.canPlace(p, t, x, y) && touch(S, x, y, sz) > sz * 2) { bs = v; best = [x, y]; }
        if (tries > 160) return best;
      }
      if (best && r > r0 + 3) return best;
    }
    return best;
  }
  function lane(S, x, y, sz) {
    const { sim } = S, W = sim.W;
    for (let j = -1; j <= sz; j++) for (let i = -1; i <= sz; i++) if (sim.block[(y + j) * W + x + i]) return false;
    for (let j = -3; j <= sz + 2; j++) for (let i = -3; i <= sz + 2; i++) {
      const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= W || b >= W) continue;
      const id = sim.nodeAt[b * W + a]; if (!id) continue;
      const e = sim.ents.get(id); if (e && e.t !== 'tree') return false;
    }
    for (const d of S.blds) if (BUILDINGS[d.t].drop) { // keep room round drop-offs
      const m = d.t === 'tc' ? 4 : 2; if (x < d.x + d.sz + m && x + sz > d.x - m && y < d.y + d.sz + m && y + sz > d.y - m) return false;
    }
    return true;
  }
  function raise(S, t, X, Y, r0, r1, bias, must) {
    if (S.A.nf[t] > S.sim.tick) return false;
    if (S.sim.lock(S.p, 'b', t)) return false;
    const c = S.sim.costOf('b', t);
    if (!can(S, c)) { if (must) hold(S, c); return false; }
    let at = spot(S, t, X, Y, r0, r1, bias);
    // A crowded capital can run out of room for a hall needed for the next age.
    if (!at && S.sim.peace && (t === 'university' || t === 'foundry')) {
      for (const b of S.tcs.slice(1)) { at = spot(S, t, cx(b), cy(b), r0, r1, bias); if (at) break; }
    }
    if (!at) { S.A.nf[t] = S.sim.tick + 200; return false; }
    return place(S, t, at[0], at[1]);
  }
  function pending(S, t) { let n = 0; for (const b of S.by[t] || []) if (!b.done) n++; return n; }

  // Put a camp beside the best untouched patch of r.
  function camp(S, t, r, must) {
    const { sim, p, A } = S; if (A.nf[t + r] > sim.tick || pending(S, t)) return false;
    const c = sim.costOf('b', t); if (!can(S, c)) { if (must) hold(S, c); return false; }
    const ds = S.blds.filter(b => (BUILDINGS[b.t].drop || '').includes(r)), H = S.home, cand = [];
    for (const n of sim.nodes) {
      if (NODES[n.t].r !== r || NODES[n.t].animal || n.n <= 0) continue;
      const d = hyp(n.x, n.y, H.x, H.y); if (d > 46) continue;
      if (ds.some(b => hyp(cx(b), cy(b), n.x, n.y) < (r === 'w' ? 6.5 : 5.5))) continue;
      cand.push([d + (r === 'w' ? ((n.x * 7 + n.y * 13) % 5) * .4 : 0), n]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    let best = null, bs = -1e9, seen = 0;
    for (const [d, n] of cand) {
      if (seen >= 14 || best && d > cand[0][0] + 12) break;
      if (!touch(S, n.x, n.y, 1) || danger(S, n.x, n.y, 9)) continue; seen++;
      let am = 0; const rr = 5;
      for (let j = -rr; j <= rr; j++) for (let i = -rr; i <= rr; i++) {
        const a = n.x + i, b = n.y + j; if (a < 0 || b < 0 || a >= sim.W || b >= sim.W) continue;
        const id = sim.nodeAt[b * sim.W + a]; if (id) { const e = sim.ents.get(id); if (e && NODES[e.t].r === r) am += e.n; }
      }
      for (let y = n.y - 4; y <= n.y + 3; y++) for (let x = n.x - 4; x <= n.x + 3; x++) {
        const near = Math.max(Math.abs(x + 1 - n.x - .5), Math.abs(y + 1 - n.y - .5)); if (near < 1.4) continue;
        const v = Math.min(am, r === 'w' ? 2200 : 2600) / 260 - hyp(x + 1, y + 1, H.x, H.y) * .55 - near * (r === 'w' ? 1 : 1.6);
        if (v <= bs || !sim.canPlace(p, t, x, y) || touch(S, x, y, 2) < 5) continue;
        const tc = S.tcs[0]; if (tc && x < tc.x + 6 && x + 2 > tc.x - 2 && y < tc.y + 6 && y + 2 > tc.y - 2) continue;
        bs = v; best = [x, y];
      }
    }
    if (!best) { A.nf[t + r] = sim.tick + 300; return false; }
    return place(S, t, best[0], best[1]);
  }
  function slots(S, r) { let n = 0; for (const s of sites(S, r)) n += r === 'w' ? .8 : s.n.t === 'berries' ? 2 : 3; return n; }

  function camps(S) {
    const N = S.vils.length, w = S.want || (S.want = wants(S)); let t = 0; for (const r of R4) t += w[r];
    const need = r => Math.max(S.job[r], Math.round(N * w[r] / t));
    // food: a mill at the berries, later more for the fields
    if (!has(S, 'mill') && N >= 6) {
      if (!camp(S, 'mill', 'f', 1) && S.A.nf.millf > S.sim.tick && N >= 10) raise(S, 'mill', S.home.x, S.home.y, 8, 14, null, 1);
    } else if (S.A.wantMill && !pending(S, 'mill') && has(S, 'mill') < 5) {
      if (raise(S, 'mill', S.home.x, S.home.y, 8, 18, null, 1)) { S.A.wantMill = 0; S.A.nf.farm = 0; }
    }
    if (N >= 5) {
      const lc = has(S, 'lumber'), nw = need('w');
      if (!lc || slots(S, 'w') < nw + 1 || lc < Math.ceil(nw / 9) && lc < 5) camp(S, 'lumber', 'w', 1);
    }
    for (const r of ['g', 's']) if (w[r] > 0 && N >= 12 && slots(S, r) < Math.min(need(r), 8)) camp(S, 'mine', r, need(r) > 1);
  }

  function houses(S) {
    const { pl } = S; if (pl.cap >= POP_MAX) return;
    let cap = pl.cap; for (const b of S.blds) if (!b.done && BUILDINGS[b.t].pop) cap += BUILDINGS[b.t].pop;
    const prod = done(S, 'barracks') + done(S, 'range') + done(S, 'stable') + done(S, 'castle') + S.tcs.length;
    const want = 2 + prod * 1.6 + (pl.age > 1 ? 1 : 0);
    let n = Math.ceil((want - (cap - pl.pop)) / 5);
    n = Math.min(n, (pl.age > 1 ? 2 : 1) - pending(S, 'house') + (cap - pl.pop <= 0 ? 1 : 0));
    const back = homeBias(S, -1);
    for (let i = 0; i < n; i++) if (!raise(S, 'house', S.home.x, S.home.y, 8, 20, back, 1)) break;
  }
  function homeBias(S, k) { // k>0 leans toward the enemy, k<0 away
    const e = foePos(S), H = S.home; if (!e) return null; const d = hyp(e.x, e.y, H.x, H.y) || 1;
    return { x: H.x + (e.x - H.x) / d * 16 * k, y: H.y + (e.y - H.y) / d * 16 * k, k: .35 };
  }

  function finish(S) { // foundations nobody is working on, and burning buildings
    for (const b of S.blds) {
      if (b.done || (S.help.get(b.id) || 0) > 0 || S.hot && danger(S, cx(b), cy(b), 7)) continue;
      const us = takeBuilders(S, cx(b), cy(b), b.t === 'castle' || b.t === 'tc' ? 4 : 1);
      if (us.length && S.sim.cmd(S.p, { c: 'help', ids: us.map(u => u.id), id: b.id }) === true) for (const u of us) S.busy.add(u.id);
    }
    if (S.hot || S.pl.res.w < 150) return;
    for (const b of S.blds) if (b.done && b.t !== 'farm' && b.hp < S.sim.bs(S.p, b.t).hp * .7 && !(S.help.get(b.id) > 0)) {
      const us = takeBuilders(S, cx(b), cy(b), 2);
      if (us.length && S.sim.cmd(S.p, { c: 'help', ids: us.map(u => u.id), id: b.id }) === true) for (const u of us) S.busy.add(u.id);
      break;
    }
  }

  // ---- growth: ages, techs, soldiers ----------------------------------------------------------
  function vilGoal(S) { return Math.min(64, Math.round(S.L.vils * S.st.vil * [1, 1, 1, 1.15, 1.25, 1.25, 1.25][S.pl.age])); }
  function ageVils(S) { return Math.min([0, 23, 32, 40, 46, 46][S.pl.age] || 0, Math.round(S.L.vils * (S.pl.level === 'easy' ? [0, .82, .95, 1, 1, 1] : [0, .61, .76, .88, 1, 1])[S.pl.age] * (S.st === STYLE.boom ? 1.05 : 1))); }

  function trainVils(S) {
    let n = S.vils.length + (S.q.villager || 0); const goal = vilGoal(S);
    for (const b of S.tcs) {
      if (n >= goal || b.queue.length >= (S.pl.level === 'easy' ? 1 : 2)) continue;
      const c = S.sim.costOf('u', 'villager'); if (!can(S, c)) { hold(S, c); return; }
      if (S.sim.cmd(S.p, { c: 'train', b: b.id, id: 'villager' }) === true) n++;
    }
  }
  function ageUp(S) {
    const { sim, p, pl, A } = S; A.goal = null; if (pl.age >= (sim.mission ? 4 : pl.level === 'easy' && !sim.peace ? 5 : 6)) return false; // the story's battles stay as they were, and Easy rivals leave steam to you
    const id = 'age' + (pl.age + 1);
    if (S.q[id] || !S.tcs.length) return false;
    const late = S.sec > [0, 480, 1020, 1620, 2340, 3000][pl.age] && S.vils.length >= 14;
    if (S.vils.length < ageVils(S) && !late) return false;
    const c = sim.costOf('t', id); A.goal = c;
    const lock = sim.lock(p, 't', id);
    if (lock) return false;
    if (can(S, c)) {
      const b = S.tcs.slice().sort((a, b) => a.queue.length - b.queue.length)[0];
      if (sim.cmd(p, { c: 'research', b: b.id, id }) === true) { A.goal = null; return true; }
    }
    A.save = S.army.length >= minArmy(S) || S.sec > [0, 270, 540, 900, 1380, 1980][pl.age] * (S.st.first > 1 ? .95 : 1);
    hold(S, c, A.save ? 1 : .5);
    return true;
  }
  function minArmy(S) { if (S.sim.peace) return 0; const a = S.pl.age, w = S.L.wave * S.st.wave; return Math.round(a === 1 ? (S.st === STYLE.rush ? 3 : 0) : a === 2 ? w * .8 : w * 1.2); }

  function military(S) {
    const { pl, A } = S, a = pl.age, N = S.vils.length, H = S.home, fr = homeBias(S, 1);
    const add = (t, must) => raise(S, t, H.x, H.y, 9, 22, fr, must);
    if (a === 1) { if (!has(S, 'barracks') && N >= (S.st === STYLE.rush ? 9 : 14)) add('barracks', N >= 15); return; }
    if (!has(S, 'barracks')) { add('barracks', 1); return; }
    const busy = ['range', 'stable', 'smithy', 'market', 'siege', 'castle', 'university', 'foundry'].reduce((n, t) => n + pending(S, t), 0);
    if (busy >= 2) return;
    const plan = S.sim.peace ? ['market', 'chapel', 'smithy', 'stable'] : S.st.order; let k = 0; for (const t of plan) {
      if (has(S, t)) continue; k++;
      if (a === 2 && has(S, plan[0]) && has(S, plan[1]) && (N < 24 || pl.res.w < 260)) break;
      add(t, k === 1 && (a > 2 || !(has(S, plan[0]) && has(S, plan[1])))); break;
    }
    if (a >= 3) {
      if (!has(S, 'siege') && !S.sim.peace) add('siege', 1);
      if (!has(S, 'castle') && !pending(S, 'castle')) { if (pl.res.s >= 500) raise(S, 'castle', H.x, H.y, 9, 22, fr, 1); else if (pl.res.s > 250) hold(S, { s: pl.res.s }); }
      if (has(S, 'tc') < 2 && N > 18 && (S.st === STYLE.boom || S.sec > 960 || !has(S, 'castle'))) newTown(S, has(S, 'siege') && !has(S, 'castle'));
    }
    // The two halls that open the last age, once the castle is up or there is stone to spare.
    if (a >= 4 && !S.sim.mission && (S.sim.peace || has(S, 'castle') || pl.res.s > 700)) { const t = ['university', 'foundry'].find(t => !has(S, t)); if (t) add(t, S.army.length >= minArmy(S) * .7); }
    if (!S.sim.peace && a >= 5 && pl.level !== 'easy' && pl.res.s >= 320 && pl.res.g > 300 && has(S, 'castle') && has(S, 'bastion') < 2 && !pending(S, 'bastion')) raise(S, 'bastion', H.x, H.y, 7, 14, fr, 0);
    if (!S.sim.peace && a >= 2 && pl.res.s >= 110 && has(S, 'tower') < (a >= 3 ? 3 : 2) && S.sec > 480 && !pending(S, 'tower') && (a === 2 || has(S, 'castle'))) {
      const cs = (S.by.mine || []).concat(S.by.lumber || [], S.by.mill || []).filter(b => !(S.by.tower || []).some(t => hyp(t.x, t.y, b.x, b.y) < 8));
      const c = cs.length ? cs[Math.floor(rnd(A) * cs.length)] : null; if (c) raise(S, 'tower', cx(c), cy(c), 3, 6, null, 0);
    }
    // more halls to train in when rich
    if (!S.sim.peace && S.pop > 20 && pl.res.w > 420 && (pl.res.f > 350 || pl.res.g > 350) && S.army.length < S.L.army) {
      const t = ['barracks', 'range', 'stable'].filter(t => has(S, t) && !pending(S, t) && has(S, t) < (a >= 3 ? 3 : 2) && (S.by[t] || []).every(b => b.queue.length))
        .sort((x, y) => has(S, x) - has(S, y))[0]; if (t) add(t, 0);
    }
  }
  // The Age of Steam: an engine house, then two stations with a line between them, trains, a factory full of people and a dock.
  function steam(S) {
    const { sim, p, pl, A } = S, a = pl.age, H = S.home; if (a < 5 || sim.mission || (pl.level === 'easy' && !sim.peace) || S.hot || !S.tcs.length || S.vils.length < 16) return;
    const add = (t, x, y, r0, r1, must) => raise(S, t, x, y, r0, r1, null, must);
    if (!has(S, 'engine')) { add('engine', H.x, H.y, 7, 20, 1); return; } if (a < 6) return;
    const st = S.by.station || [], up = st.filter(b => b.done);
    if (!st.length) { add('station', H.x, H.y, 7, 32, 1); return; }
    if (st.length < 2 && up.length) { // the second one out by the furthest camp, where it also saves people a walk
      const far = S.blds.filter(b => b.done && ['mine', 'lumber', 'tc', 'mill', 'castle', 'tower'].includes(b.t)).map(b => [hyp(cx(b), cy(b), cx(st[0]), cy(st[0])), b]).filter(e => e[0] > 12 && e[0] < 48 && !danger(S, cx(e[1]), cy(e[1]), 10)).sort((x, y) => y[0] - x[0] || x[1].id - y[1].id)[0];
      if (far) add('station', cx(far[1]), cy(far[1]), 3, 14, 1); else add('station', H.x, H.y, 15, 38, 1); if (st.length < 2) return;
    }
    if (up.length > 1 && !(A.cd.link > sim.tick)) { A.cd.link = sim.tick + 400; if (!RAILS().linked(sim, up[0]).length) sim.cmd(p, { c: 'link', b: up[0].id, to: up[1].id }); }
    const T = (S.cnt.train || 0) + (S.q.train || 0); if (T < (sim.peace ? 2 : 3) && up.length > 1 && !up[0].queue.length) { const c = sim.costOf('u', 'train'); if (can(S, c)) sim.cmd(p, { c: 'train', b: up[0].id, id: 'train' }); else if (!T) hold(S, c); }
    const F = S.by.factory || []; if (F.length < (S.vils.length > 34 ? 2 : 1) && up.length) add('factory', cx(up[0]), cy(up[0]), 3, 9, !F.length);
    for (const f of F) if (f.done && f.gar.length < BUILDINGS.factory.gar && S.vils.length > 26 && !S.vils.some(u => u.ord && u.ord.t === 'garrison')) { const us = takeBuilders(S, cx(f), cy(f), 2); if (us.length && sim.cmd(p, { c: 'garrison', ids: us.map(u => u.id), id: f.id }) === true) for (const u of us) S.busy.add(u.id); break; }
    if (F.length && !has(S, 'dock')) add('dock', H.x, H.y, 8, 30, 0);
    for (const d of S.by.dock || []) if (d.done) { let lo = 'f'; for (const r of R4) if (pl.res[r] < pl.res[lo]) lo = r; if ((d.want || 'f') !== lo) sim.cmd(p, { c: 'want', b: d.id, r: lo }); }
  }
  // Peaceful neighbours make their towns pleasant and, when they can afford it, raise wonders.
  function civics(S) {
    const { sim, pl } = S, a = pl.age, H = S.home, N = S.vils.length; if (N < 14) return;
    const hs = (S.by.house || []).filter(b => b.done), near = hs.length ? hs[Math.floor(rnd(S.A) * hs.length)] : null, at = near ? [cx(near), cy(near)] : [H.x, H.y];
    for (const [t, n] of [['garden', Math.min(5, a + 1)], ['library', Math.min(3, a - 1)], ['fountain', Math.min(3, a - 1)], ['statue', Math.min(4, (a - 2) * 2)], ['coffee', 3]]) if (has(S, t) < n && !pending(S, t) && !sim.lock(S.p, 'b', t)) { raise(S, t, at[0], at[1], 2, 12, null, t === 'library'); break; }
    if (a < 3 || N < 24) return; const L = ['archive', 'orchard', 'exchange', 'observatory', 'wonder', 'glasshouse', 'opera']; if (L.some(t => pending(S, t))) return;
    const t = L.find(t => !has(S, t) && !sim.lock(S.p, 'b', t)); if (t && (a >= 4 || S.sec > 1200)) raise(S, t, H.x, H.y, 8, 24, null, a >= 4);
  }
  function newTown(S, must) {
    const { sim, A } = S; if (A.nf.tc > sim.tick || pending(S, 'tc') || sim.lock(S.p, 'b', 'tc')) return;
    const c = sim.costOf('b', 'tc'); if (!can(S, c)) { if (must) hold(S, c); return; }
    // near gold away from the first centre, else anywhere close
    const n = sim.nodes.filter(n => n.t === 'gold' && n.n > 200).map(n => [hyp(n.x, n.y, S.home.x, S.home.y), n]).filter(e => e[0] > 12 && e[0] < 34 && !danger(S, e[1].x, e[1].y, 12)).sort((a, b) => a[0] - b[0])[0];
    const at = n && spot(S, 'tc', n[1].x, n[1].y, 5, 10) || spot(S, 'tc', S.home.x, S.home.y, 11, 24);
    if (at) place(S, 'tc', at[0], at[1]); else A.nf.tc = sim.tick + 400;
  }

  // The gathering upgrades pay for themselves, so they come before saving for the next age.
  function ecoTechs(S) {
    const { sim, p, pl } = S; if (pl.age < 2 || S.vils.length < 22 || S.hot) return;
    for (const id of pl.age > 2 ? ['axes', 'plough', 'carts', 'rotation', 'saws'] : ['axes', 'plough', 'carts']) {
      if (pl.techs[id]) continue; if (S.q[id]) return;
      const b = (S.by[TECHS[id].at] || []).filter(b => b.done).sort((a, b) => a.queue.length - b.queue.length)[0];
      if (!b || sim.lock(p, 't', id)) continue; const c = sim.costOf('t', id);
      if (can(S, c)) sim.cmd(p, { c: 'research', b: b.id, id }); else hold(S, c); return;
    }
  }
  function techs(S) {
    const { sim, p, pl } = S, eco = { axes: 1, plough: 1, carts: 1, picks: 1, saws: 1, rotation: 1, shafts: 1 };
    let n = 0;
    for (const id of TECH_ORDER) {
      const T = TECHS[id]; if (pl.techs[id] || S.q[id] || T.age > pl.age || T.req && !pl.techs[T.req]) continue;
      if (id === 'cloth' && S.sec < 600) continue;
      if (id === 'longbows' && (S.cnt.archer || 0) < 5 || id === 'destriers' && (S.cnt.knight || 0) < 4 || id === 'veterans' && (S.cnt.footman || 0) + (S.cnt.spearman || 0) < 6) continue;
      if (id === 'fletching' && !S.cnt.archer && !has(S, 'tower') && S.sec < 900 || id === 'blades' && S.army.length < 4 || id === 'mail' && S.army.length < 7) continue;
      const b = (S.by[T.at] || []).filter(b => b.done).sort((a, b) => a.queue.length - b.queue.length)[0];
      if (!b || b.queue.length > (T.at === 'tc' ? 1 : 0) || sim.lock(p, 't', id)) continue;
      const c = sim.costOf('t', id);
      if (can(S, c)) sim.cmd(p, { c: 'research', b: b.id, id });
      else if (eco[id] && S.vils.length > 15 && n < 1) hold(S, c, .6);
      if (++n >= 3) return;
    }
    if (n || pl.level === 'easy' || sim.mission || sim.peace) return;
    for (const [id, who, least] of WAR_TECHS) {
      const T = TECHS[id]; if (S.q[id] || sim.lock(p, 't', id) || S.army.filter(u => u.t === who || UNITS[u.t].cls.includes(who)).length < least) continue;
      const b = (S.by[T.at] || []).find(b => b.done && !b.queue.length); if (!b) continue;
      if (can(S, sim.costOf('t', id))) sim.cmd(p, { c: 'research', b: b.id, id }); return;
    }
  }

  function foePos(S) {
    const t = S.A.tgt; let b = null;
    for (const e of S.foeB) if (e.p === t && (!b || e.t === 'tc' && b.t !== 'tc')) b = e;
    if (b) return { x: cx(b), y: cy(b) };
    for (const u of S.foes) if (u.p === t) return u;
    return null;
  }
  function chooseFoe(S) {
    const { sim, p, A } = S;
    const fair = !S.L.raids && S.foeB.find(b => b.openT != null); if (fair) { if (A.tgt !== fair.p && !A.wave) { A.tgt = fair.p; A.rpT = 0; } A.tgtT = sim.tick + 600; if (A.tgt === fair.p) return; } // nobody can let a World's Fair run its course
    if (A.tgt >= 0 && sim.players[A.tgt] && !sim.players[A.tgt].out && !(sim.tick > (A.tgtT || 0) && !A.wave)) return;
    let best = -1, bd = 1e9;
    for (const q of sim.players) {
      if (q.p === p || q.out) continue; let d = 1e9;
      for (const b of S.foeB) if (b.p === q.p) d = Math.min(d, hyp(cx(b), cy(b), S.home.x, S.home.y));
      if (d === 1e9) for (const u of S.foes) if (u.p === q.p) d = Math.min(d, 20 + hyp(u.x, u.y, S.home.x, S.home.y));
      if (d < bd) { bd = d; best = q.p; }
    }
    A.tgt = best; A.tgtT = sim.tick + 2400;
  }

  function mixFor(S) {
    const a = S.pl.age, m = Object.assign({}, S.st.mix); let n = 0; const c = { cav: 0, arc: 0, inf: 0, spear: 0 };
    for (const u of S.foes) { if (u.t === 'villager') continue; const k = (u.p === S.A.tgt || hyp(u.x, u.y, S.home.x, S.home.y) < 22) ? 1 : .4; n += k; for (const q of UNITS[u.t].cls) if (q in c) c[q] += k; }
    if (n >= 3) {
      for (const q in c) c[q] /= n;
      m.spearman += c.cav * 5; m.skirmisher += c.arc * 4.5; m.knight += c.arc * 1.5; m.scout += c.arc * .8;
      m.archer += (c.inf + c.spear * .5) * 1.8; m.footman += c.spear * 2; m.knight *= 1 - c.spear * .7; m.scout *= 1 - c.spear * .8; m.archer *= 1 - c.arc * .4; m.spearman *= 1 - (c.inf + c.arc) * .4;
    }
    if (a >= 3) { m.scout *= .15; m.ram = S.sec > 1300 ? 1.7 : 1; m.footman *= .8; } if (a >= 4) m.catapult = .8;
    if (a >= 5 && S.pl.level !== 'easy') { // the new weapons take over from the old. On Easy, rivals keep to the soldiers they know
      m.musketeer = m.archer * 1.5 + 1; m.dragoon = m.knight * .5; m.cannon = .9; m.archer *= .25; m.knight *= .7; m.catapult = .2; m.ram *= .6;
    }
    if (a >= 6 && S.pl.level !== 'easy') { m.landship = 1; m.repeater = .8; m.cannon = .5; m.catapult = 0; m.ram *= .3; }
    if (S.pl.res.g < 60) { m.footman *= .4; m.archer *= .4; m.knight *= .3; }
    return m;
  }
  function trainArmy(S) {
    const { sim, p, pl, A } = S; if (pl.pop >= pl.cap && pl.cap < POP_MAX) return;
    let total = S.army.length; for (const t of SOLDIERS) total += S.q[t] || 0;
    let max = S.L.army; if (pl.age === 1) max = S.st === STYLE.rush ? 4 : S.sec > 300 ? 3 : 0; else if (pl.age === 2) max = Math.min(max, Math.round(S.L.wave * S.st.wave * 1.9) + A.waveN * 2);
    if (S.sim.peace) max = 3; // a few guards for show
    if (total >= max) return;
    const m = mixFor(S); let sum = 0; for (const t in m) if (done(S, FROM[t]) && !sim.lock(p, 'u', t)) sum += m[t];
    if (!sum) return;
    const opts = [];
    for (const t in m) {
      if (!done(S, FROM[t]) || sim.lock(p, 'u', t)) continue;
      if (t === 'ram' && (S.cnt.ram || 0) + (S.q.ram || 0) >= 5 || (t === 'catapult' || t === 'cannon') && (S.cnt[t] || 0) + (S.q[t] || 0) >= 4 || (t === 'landship' || t === 'repeater') && (S.cnt[t] || 0) + (S.q[t] || 0) >= 5) continue;
      opts.push([m[t] / sum * (total + 4) - (S.cnt[t] || 0) - (S.q[t] || 0), t]);
    }
    opts.sort((a, b) => b[0] - a[0]);
    const need = S.hot && pow(S.army) < pow(S.inv) * 1.2 || total < minArmy(S) * (A.goal && A.save ? .4 : 1); let held = false;
    for (const [v, t] of opts) {
      if (v < -3 && pl.res.f < 500) break;
      const c = sim.costOf('u', t);
      for (const b of S.by[FROM[t]]) {
        if (!b.done || b.queue.length >= (pl.res.f > 600 ? 2 : 1) || total >= max) continue;
        if (!(can(S, c) || need && sim.afford(p, c))) { if (!held && !need && v > 1) { hold(S, c, .5); held = true; } break; }
        if (sim.cmd(p, { c: 'train', b: b.id, id: t }) === true) total++;
      }
    }
  }
  function trade(S) {
    const { sim, p, pl, A } = S; if (!done(S, 'market') || sim.tick < (A.cd.trade || 0)) return; A.cd.trade = sim.tick + 60;
    const g = A.goal || {}, r = pl.res, floor = q => (g[q] || 0) + 250; let sell = null;
    for (const q of ['w', 's', 'f']) if (r[q] > floor(q) + (q === 's' ? (has(S, 'castle') ? 150 : 600) : 350) && (!sell || r[q] > r[sell])) sell = q;
    if (r.g < Math.max(150, g.g || 0) && sell) { sim.cmd(p, { c: 'trade', sell }); return; }
    if (r.g > floor('g') + 150) { let lo = null; for (const q of ['f', 'w']) if (r[q] < 200 && (!lo || r[q] < r[lo])) lo = q; if (!lo && pl.age >= 3 && !has(S, 'castle') && r.s < 500 && r.g > 900) lo = 's'; if (lo) sim.cmd(p, { c: 'trade', buy: lo }); }
  }

  // ---- war -----------------------------------------------------------------------------------
  function pow(list) { let n = 0; for (const u of list) n += POWER[u.t] * (.4 + .6 * clamp(u.hp / UNITS[u.t].hp, 0, 1)); return n; }
  const fighting = u => u.ord && (u.ord.t === 'attack' || u.ord.t === 'amove') || u.st === 'attack';
  function rallyAt(S) {
    const { sim, p, A } = S; if (A.rp && sim.tick < A.rpT) return A.rp;
    const e = foePos(S) || { x: sim.W / 2, y: sim.W / 2 }, H = S.home, a0 = atan2(e.y - H.y, e.x - H.x), g = reach(S);
    A.rp = { x: H.x, y: H.y + 4 };
    out: for (const r of [11, 9, 13, 7]) for (const da of [0, .4, -.4, .8, -.8, 1.3, -1.3]) {
      const x = Math.floor(H.x + cos(a0 + da) * r), y = Math.floor(H.y + sin(a0 + da) * r);
      if (x < 1 || y < 1 || x >= sim.W - 1 || y >= sim.W - 1 || !g[y * sim.W + x] || !sim.free(x, y, p)) continue; A.rp = { x: x + .5, y: y + .5 }; break out;
    }
    A.rpT = sim.tick + 1200; A.ral = {}; return A.rp;
  }

  function defend(S) { // returns the invaders near home
    const { sim, p, A } = S, near = []; let ram = false;
    for (const u of S.foes) {
      if (u.t === 'villager' ) continue;
      let hit = false; const dh = hyp(u.x, u.y, S.home.x, S.home.y);
      if (dh < 15) hit = true; else if (dh < 50) for (const b of S.blds) if (Math.abs(u.x - cx(b)) < 7 && Math.abs(u.y - cy(b)) < 7) { hit = true; break; }
      if (hit) { near.push(u); if (UNITS[u.t].cls[0] === 'siege') ram = true; }
    }
    S.hot = near.length > 0; S.inv = near; if (!near.length) return;
    A.hotT = sim.tick;
    const inWave = A.wave ? new Set(A.wave.ids) : null, home = S.army.filter(u => !(inWave && inWave.has(u.id)));
    let x = 0, y = 0, t = near[0], bd = 1e9; for (const u of near) { const d = hyp(u.x, u.y, S.home.x, S.home.y); if (d < bd) { bd = d; t = u; } }
    x = t.x; y = t.y;
    const foe = pow(near), us = pow(home);
    if (home.length) {
      const strong = us + 2.5 * S.tcs.length >= foe * .6, ids = [];
      for (const u of home) if (u.t !== 'ram' && !(u.st === 'attack' || u.ord && u.ord.t === 'attack' && sim.ents.has(ordId(u)))) { if (!(u.ord && u.ord.t === 'amove' && hyp(u.ord.x || 0, u.ord.y || 0, x, y) < 4)) ids.push(u.id); }
      if (ids.length) { if (strong || bd < 9) sim.cmd(p, { c: 'amove', ids, x, y }); else sim.cmd(p, { c: 'amove', ids, x: S.home.x + 3, y: S.home.y + 3 }); }
    }
    if (A.wave && foe > us * 1.2 && foe > 3 && !A.wave.last) { // call the army home if it matters
      const w = A.wave.ids.map(i => sim.ents.get(i)).filter(Boolean); let d = 0; if (w.length) d = hyp(w[0].x, w[0].y, S.home.x, S.home.y);
      if (A.wave.st !== 'hit' || d < 30) { if (w.length) sim.cmd(p, { c: 'amove', ids: w.map(u => u.id), x, y }); A.wave = null; A.lastWave = sim.tick; }
    }
    // villagers: gang up on a lone raider or a ram, otherwise keep away
    const brave = foe < 2.6 && us < foe || ram && us < foe * .5; let k = 0;
    for (const v of S.vils) {
      let c = null, cd = 5.5; for (const u of near) { const d = hyp(u.x, u.y, v.x, v.y); if (d < cd && u.t !== 'ram') { cd = d; c = u; } }
      if (brave && k < Math.ceil(foe * 4) && v.hp > 14) {
        const m = c || (hyp(v.x, v.y, t.x, t.y) < 9 ? t : null);
        if (m && !(v.ord && v.ord.t === 'attack')) { sim.cmd(p, { c: 'attack', ids: [v.id], id: m.id }); A.flee[v.id] = sim.tick + 40; S.busy.add(v.id); k++; } else if (m) k++;
        continue;
      }
      if (!c || A.flee[v.id] > sim.tick) continue;
      const tc = S.tcs[0]; let gx, gy;
      if (tc && hyp(v.x, v.y, cx(tc), cy(tc)) > 5) { const a = atan2(cy(tc) - c.y, cx(tc) - c.x); gx = cx(tc) + cos(a) * 3.6; gy = cy(tc) + sin(a) * 3.6; }
      else { const a = atan2(v.y - c.y, v.x - c.x); gx = v.x + cos(a) * 6; gy = v.y + sin(a) * 6; }
      if (tc && hyp(v.x, v.y, cx(tc), cy(tc)) < 5 && us + 2 > foe) continue; // safe enough by the centre, keep working
      if (sim.cmd(p, { c: 'move', ids: [v.id], x: clamp(gx, 1, sim.W - 2), y: clamp(gy, 1, sim.W - 2) }) === true) { A.flee[v.id] = sim.tick + 130; S.busy.add(v.id); }
    }
  }

  function waveSize(S) { const a = S.pl.age; return Math.min(Math.round(S.L.army * .8), Math.round(S.L.wave * S.st.wave * (1 + S.A.waveN * .28) * (a >= 3 ? 1.25 : 1))); }

  function war(S) {
    const { sim, p, A } = S, rp = rallyAt(S), W = A.wave;
    for (const t of ['barracks', 'range', 'stable', 'siege', 'castle', 'foundry', 'factory']) for (const b of S.by[t] || []) if (b.id > 0 && b.done && !A.ral[b.id]) { sim.cmd(p, { c: 'rally', ids: [b.id], x: rp.x, y: rp.y }); A.ral[b.id] = 1; }
    const set = W ? new Set(W.ids) : null, home = S.army.filter(u => !(set && set.has(u.id)));
    const foeUnits = S.foes.filter(u => u.p === A.tgt), foeArmy = foeUnits.filter(u => u.t !== 'villager'), foeB = S.foeB.filter(b => b.p === A.tgt);
    const solid = foeB.filter(b => !BUILDINGS[b.t].wall && b.t !== 'farm');
    const fair = !S.L.raids && foeB.find(b => b.openT != null), gentle = S.L.raids && A.waveN <= S.L.raids, beaten = S.sec > (S.L.raids ? 1500 : 420) && !gentle && (solid.length <= 3 || pow(foeArmy) < 2.5 && solid.length <= 8);
    if (!S.hot) { // gather the home army at the rally point
      const go = home.filter(u => isIdle(u) && hyp(u.x, u.y, rp.x, rp.y) > 7).map(u => u.id); if (go.length) sim.cmd(p, { c: 'amove', ids: go, x: rp.x, y: rp.y });
    }
    if (!W) {
      if (A.tgt < 0) return;
      if (S.L.calm && S.sec < S.L.calm && !sim.players[A.tgt].level && sim.players[A.tgt].age < 2) return; // Easy: nobody marches on a village still finding its feet
      const ready = home.filter(u => hyp(u.x, u.y, rp.x, rp.y) < 14), t0 = S.L.first * S.st.first, strength = pow(ready);
      // go early when plainly stronger, and do not sit at home for ever
      const wait = (sim.tick - Math.max(A.lastWave, t0 * SEC)) / SEC, ease = A.waveN && strength > pow(foeArmy) * 1.35 ? .55 : wait > 240 && strength > pow(foeArmy) * .95 ? .7 : 1;
      const size = Math.max(5, Math.round(waveSize(S) * ease));
      const full = S.army.length >= S.L.army * .85 || S.pl.pop >= POP_MAX - 4;
      const okPow = strength > pow(foeArmy) * .75 || full || A.waveN === 0;
      const hitters = ready.some(u => UNITS[u.t].cls[0] !== 'arc');
      if (fair && !S.hot && ready.length >= 5 || S.sec >= t0 && !S.hot && hitters && sim.tick - A.lastWave > (S.L.raids ? 170 : 50) * SEC && (ready.length >= size && okPow || beaten && ready.length >= 4 && strength > pow(foeArmy) * 1.2 || full && ready.length >= size * .7)) {
        const e = foePos(S); if (!e) return;
        const d = hyp(e.x, e.y, S.home.x, S.home.y) || 1, back = Math.min(17, d * .45); const st = land(S, e.x + (S.home.x - e.x) / d * back, e.y + (S.home.y - e.y) / d * back);
        if (S.L.raids) { ready.sort((a, b) => POWER[a.t] - POWER[b.t] || a.id - b.id); ready.length = Math.min(ready.length, 4 + A.waveN * 2); } // Easy: attacks start small and grow slowly
        if (S.L.raids && !sim.players[A.tgt].level) sim.emit('raid', { x: st.x, y: st.y, p, text: sim.players[p].name + ' is sending ' + (A.waveN < S.L.raids ? 'a raiding party' : 'an army') });
        A.wave = { ids: ready.map(u => u.id), st: 'go', x: st.x, y: st.y, n: ready.length, p0: pow(ready), t: sim.tick, tgt: A.tgt }; A.waveN++;
        sim.cmd(p, { c: 'amove', ids: A.wave.ids, x: st.x, y: st.y });
      }
      return;
    }
    // ---- a wave is out
    const us = W.ids.map(i => sim.ents.get(i)).filter(u => u && u.hp > 0); W.ids = us.map(u => u.id); W.last = beaten;
    if (!us.length) { A.wave = null; A.lastWave = sim.tick; return; }
    if (A.tgt !== W.tgt) { W.tgt = A.tgt; W.st = 'hit'; if (A.tgt < 0) { A.wave = null; return; } }
    let mx = 0, my = 0; for (const u of us) { mx += u.x; my += u.y; } mx /= us.length; my /= us.length;
    // centre on the member nearest the mean, so a stretched column has a real position
    let c0 = us[0], cb = 1e9; for (const u of us) { const d = hyp(u.x, u.y, mx, my); if (d < cb) { cb = d; c0 = u; } } mx = c0.x; my = c0.y;
    if (W.st === 'go') {
      const here = us.filter(u => hyp(u.x, u.y, W.x, W.y) < 7).length;
      if (here >= us.length * .75 || sim.tick - W.t > 110 * SEC || S.foes.some(u => u.t !== 'villager' && hyp(u.x, u.y, mx, my) < 6)) { W.st = 'hit'; W.t = sim.tick; }
      else { const lag = us.filter(isIdle).filter(u => hyp(u.x, u.y, W.x, W.y) > 6).map(u => u.id); if (lag.length) sim.cmd(p, { c: 'amove', ids: lag, x: W.x, y: W.y }); return; }
    }
    if (gentle && sim.tick - W.t > 60 * SEC) { sim.cmd(p, { c: 'move', ids: W.ids, x: rp.x, y: rp.y }); A.wave = null; A.lastWave = sim.tick; return; } // a raid, not a siege
    // reinforcements in groups
    const fresh = home.filter(u => hyp(u.x, u.y, rp.x, rp.y) < 14 && u.t !== 'villager');
    if (!S.hot && !gentle && fresh.length >= Math.max(4, W.n * (beaten ? .3 : .5))) { for (const u of fresh) W.ids.push(u.id); W.p0 += pow(fresh); sim.cmd(p, { c: 'amove', ids: fresh.map(u => u.id), x: mx, y: my }); }
    const mine = pow(us.filter(u => hyp(u.x, u.y, mx, my) < 13)), closeFoes = S.foes.filter(u => u.t !== 'villager' && hyp(u.x, u.y, mx, my) < 13); let theirs = pow(closeFoes);
    for (const b of S.foeB) if (b.done && BUILDINGS[b.t].atk && hyp(cx(b), cy(b), mx, my) < 10) theirs += b.t === 'castle' ? 6 : 1.5;
    if (!beaten && (mine < theirs * .5 && pow(us) < W.p0 * .6 || pow(us) < W.p0 * .22)) { // losing: go home
      sim.cmd(p, { c: 'move', ids: W.ids, x: rp.x, y: rp.y }); A.wave = null; A.lastWave = sim.tick; return;
    }
    // pick work for everyone without any
    const spare = [], rams = []; const foeNear = closeFoes.length ? closeFoes : null;
    for (const u of us) {
      if (u.t === 'ram') { if (isIdle(u) || !(u.ord && u.ord.t === 'attack')) rams.push(u); continue; }
      const e = ordId(u) ? sim.ents.get(ordId(u)) : null;
      if (isIdle(u)) spare.push(u); else if (foeNear && e && e.k === 'b' && u.ord.t === 'attack') spare.push(u);
      else if (u.ord && u.ord.t === 'move') spare.push(u);
    }
    const targets = fair ? [fair] : solid.length ? solid : foeB;
    const pick = u => { let b = null, bd = 1e9; for (const t of targets) { const d = hyp(u.x, u.y, cx(t), cy(t)) - (BUILDINGS[t.t].atk ? 5 : BUILDINGS[t.t].trains ? 4 : 0) + (t.t === 'castle' && !UNITS[u.t].cls.includes('siege') ? 12 : 0); if (d < bd) { bd = d; b = t; } } return b; };
    if (rams.length && targets.length) { const b = pick(rams[0]); sim.cmd(p, { c: 'attack', ids: rams.map(u => u.id), id: b.id }); }
    if (!spare.length) return;
    if (foeNear) { let t = foeNear[0], bd = 1e9; for (const u of foeNear) { const d = hyp(u.x, u.y, mx, my); if (d < bd) { bd = d; t = u; } } sim.cmd(p, { c: 'amove', ids: spare.map(u => u.id), x: t.x, y: t.y }); return; }
    const civ = foeUnits.filter(u => hyp(u.x, u.y, mx, my) < 11);
    const arc = spare.filter(u => UNITS[u.t].cls[0] === 'arc' || UNITS[u.t].cls[0] === 'cav'), mel = spare.filter(u => !arc.includes(u));
    const strike = (l, t) => { if (!l.length || !t) return; if (sim.cmd(p, { c: 'attack', ids: l.map(u => u.id), id: t.id }) !== true) sim.cmd(p, { c: 'amove', ids: l.map(u => u.id), x: t.k === 'b' ? cx(t) : t.x, y: t.k === 'b' ? cy(t) : t.y }); };
    if (civ.length) for (const u of arc.splice(0)) { let t = civ[0], bd = 1e9; for (const v of civ) { const d = hyp(u.x, u.y, v.x, v.y); if (d < bd) { bd = d; t = v; } } strike([u], t); }
    if (targets.length) { const b = pick(c0); if (hyp(mx, my, cx(b), cy(b)) > 12) sim.cmd(p, { c: 'amove', ids: mel.concat(arc).map(u => u.id), x: cx(b), y: cy(b) }); else { strike(mel, b); strike(arc, b); } }
    else if (foeUnits.length) { let t = foeUnits[0], bd = 1e9; for (const v of foeUnits) { const d = hyp(mx, my, v.x, v.y); if (d < bd) { bd = d; t = v; } } strike(spare, t); }
  }
  function land(S, x, y) { // nearest tile to x,y that can be walked to
    const g = reach(S), W = S.sim.W; x = Math.floor(x); y = Math.floor(y);
    for (let r = 0; r < 14; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = x + i, b = y + j;
      if (a > 0 && b > 0 && a < W - 1 && b < W - 1 && g[b * W + a]) return { x: a + .5, y: b + .5 };
    }
    return { x: x + .5, y: y + .5 };
  }

  // Nothing left to rebuild with: throw everyone at the enemy.
  function lastStand(S) {
    if (S.tcs.length || S.vils.length) return false;
    const e = foePos(S); if (!e) return true; const ids = S.army.filter(isIdle).map(u => u.id);
    if (ids.length && (S.sim.tick - S.A.lastWave > 600)) S.sim.cmd(S.p, { c: 'amove', ids, x: e.x, y: e.y });
    return true;
  }

  function think(sim, p) {
    const pl = sim.players[p]; if (!pl || pl.out || sim.over) return;
    const A = pl.ai && pl.ai.v ? pl.ai : init(sim, p, pl), L = LEVELS[pl.level] || LEVELS.normal;
    const full = sim.tick >= A.next, alarm = pl.alert && sim.tick - pl.alert.tick < 30;
    if (!full && !alarm && !(sim.tick % 20 < 10)) return;
    const S = look(sim, p); S.busy = new Set(); S.pop = pl.pop;
    if (full || alarm) defend(S); else S.hot = A.hotT != null && sim.tick - A.hotT < 60;
    if (full) {
      A.next = sim.tick + L.think;
      for (const k in A.flee) if (A.flee[k] < sim.tick) delete A.flee[k];
      chooseFoe(S);
      if (!lastStand(S)) {
        if (!S.tcs.length && !pending(S, 'tc')) { const c = sim.costOf('b', 'tc'); if (!sim.lock(p, 'b', 'tc') && can(S, c)) { const at = spot(S, 'tc', S.home.x, S.home.y, 0, 20); if (at) place(S, 'tc', at[0], at[1]); } hold(S, c); A.goal = c; }
        houses(S); finish(S);
        ecoTechs(S); const saving = S.tcs.length ? (S.vils.length < ageVils(S) ? (trainVils(S), ageUp(S)) : ageUp(S)) : false;
        S.want = wants(S);
        camps(S); if (!saving || S.vils.length < ageVils(S) + 4) trainVils(S);
        if (S.hot && pow(S.army) < pow(S.inv) * 1.2) trainArmy(S);
        military(S); steam(S); if (sim.peace) civics(S); techs(S); trainArmy(S); trainVils(S); trade(S);
      }
      war(S);
      if (S.vils.length) rebalance(S);
    }
    if (S.vils.length) { if (!S.want) S.want = wants(S); employ(S); }
  }

  const AI = { forget: sim => CACHE.delete(sim), think, STYLE };
  if (typeof module !== 'undefined') module.exports = AI; else root.AI = AI;
})(typeof window !== 'undefined' ? window : globalThis);
