'use strict';
/* The whole game simulation: no DOM, deterministic from its seed, 20 ticks a second.
   See CONTRACT.md for the public surface. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const D = root.DATA || require('./data.js');
  const { UNITS, BUILDINGS, TECHS, NODES, PEOPLES, LEVELS, SPELLS, HERO_XP } = D, { hyp, sin, cos, atan2 } = D.EXACT;
  const DT = .05, REACH = .8, SPEED = { rock: 7, ball: 16, bullet: 26 }; // tiles a second; arrows and javelins 12
  const getMapgen = () => root.MAPGEN || (inNode ? require('./mapgen.js') : null);
  const getAI = () => { if (root.AI) return root.AI; if (inNode) { try { return require('./ai.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; } } return null; };

  const getPeace = () => root.PEACE || (inNode ? require('./peace.js') : null), getHomes = () => root.HOMES || (inNode ? require('./homes.js') : null);
  const getCouncil = () => root.COUNCIL || (inNode ? require('./council.js') : null);
  const getProjects = () => root.PROJECTS || (inNode ? require('./projects.js') : null);
  const getStories = () => root.STORIES || (inNode ? require('./stories.js') : null);
  const getRails = () => root.RAILS || (inNode ? require('./rails.js') : null);
  const getLand = () => root.LAND || (inNode ? require('./land.js') : null);
  const getSaga = () => root.SAGA || (inNode ? require('./saga.js') : null); // the town's story: written here, never read by the rules
  const getVoyages = () => root.VOYAGES || (inNode ? require('./voyages.js') : null);
  const getCampaign = () => root.CAMPAIGN || (inNode ? require('./campaign.js') : null);

  const SHORE = 'It has to stand beside open water';
  // Distance from a point to a rectangle.
  const rectDist = (x, y, x0, y0, x1, y1) => {
    const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0;
    return Math.sqrt(dx * dx + dy * dy);
  };

  class Sim {
    constructor(o) {
      if (!o) return;
      this.map = o.map || 'green'; this.size = o.size || 'medium'; this.seed = (o.seed || 1) >>> 0;
      this.W = D.SIZES[this.size].w; this.tick = 0; this.nid = 1; this.rng = this.seed || 1;
      this.me = 0; // whose eyes the screen looks through; never saved, and never read by the rules
      this.over = null; this.revealed = !!o.revealed; this.mission = null; this.peace = null; // set by campaign.js: { id, k, got, v }
      this.ents = new Map(); this.units = []; this.blds = []; this.nodes = []; this.sites = []; this.proj = []; this.ev = [];
      if (o.mode === 'stand') { // one town against waves of raiders, who are a player without a town
        o = Object.assign({}, o, { players: [o.players[0], { people: 'eshar', level: null, name: 'The raiders', raid: true }] });
        this.wave = { n: 0, total: 12, at: 300 * 20, k: { easy: .7, normal: 1, hard: 1.35, brutal: 1.75 }[o.level] || 1 };
      }
      const g = getMapgen().generate({ map: this.map, W: this.W, seed: this.seed, players: o.players.length });
      this.terr = g.terr; this.starts = g.starts;
      this.fogs = []; o.players.forEach((q, i) => { if (!i || q.human) this.fogs[i] = new Uint8Array(this.W * this.W); });
      this.grids();
      this.players = o.players.map((q, i) => ({
        i, p: i, human: q.human && i ? true : undefined, people: q.people || 'thornwick', level: q.level || null, raid: !!q.raid, name: q.name || (i ? 'Rival ' + i : 'You'), color: D.COLORS[i],
        res: o.rich ? { f: 800, w: 800, g: 500, s: 500 } : { f: 200, w: 200, g: 100, s: 150 },
        age: 1, techs: {}, pop: 0, cap: 10, out: false, ai: {}, price: { f: 100, w: 100, s: 130 }, alert: null, alertT: -999,
        perks: q.perks || [], heroLv: q.lv || 0, heroXp: q.xp || 0, lvCap: q.lvCap || 5,
        stats: { kills: 0, lost: 0, razed: 0, trained: 0, gathered: { f: 0, w: 0, g: 0, s: 0 } },
      }));
      for (const n of g.nodes) this.addNode(n.t, n.x, n.y);
      this.starts.slice(0, o.players.length).forEach((s, p) => {
        if (this.players[p].raid) return;
        if (o.players[p].bare) { this.addHero(p, s.x + 2, s.y + 2); return; } // a mission without a town
        this.addBld('tc', p, s.x, s.y, true);
        const spots = [[-1, 1], [-1, 2.6], [1, 5], [2.6, 5]];
        for (const [dx, dy] of spots) this.addUnit('villager', p, s.x + dx + .5, s.y + dy + .5);
        this.addUnit('scout', p, s.x + 5.2, s.y + 5.2); this.addHero(p, s.x + 4.2, s.y + 5.4);
      });
      if (!o.tame) this.wilds();
      if (o.mode === 'peace') getPeace().setup(this);
      this.flush(); this.count(); this.see(); getSaga().begin(this);
    }
    grids() {
      const N = this.W * this.W;
      this.block = new Uint8Array(N); this.nodeAt = new Int32Array(N); this.bldAt = new Int32Array(N); this.gateP = new Uint8Array(N);
      this.road = new Uint8Array(N); this.roadV = 0; // owner + 1 of the road on each tile, and a number that changes with them (see homes.js)
      this.rail = new Uint8Array(N); this.railV = 0; // the same for railway track (see rails.js)
      for (let i = 0; i < N; i++) if (this.terr[i] === 4) this.block[i] = 1;
      this.pg = new Float32Array(N); this.ps = new Uint32Array(N); this.pc = new Uint32Array(N); this.pf = new Int32Array(N); this.pstamp = 0;
      this.hi = new Int32Array(N * 4 + 8); this.hk = new Float32Array(N * 4 + 8);
      this.BW = Math.ceil(this.W / 2); this.bh = new Int32Array(this.BW * this.BW).fill(-1); this.bn = new Int32Array(1024);
      this.uc = {}; this.pathWork = 0; this.pw = [0, 0, 0, 0, 0, 0]; this.pwMax = 4000;
    }
    get fog() { return this.fogs[this.me] || this.fogs[0]; }
    saw(e) { return !!(e.seen & 1 << this.me); } // seen holds one bit for each person
    seers() { return this.players.filter(P => P.p === 0 || P.human); } // the people, as against computer players
    rand() { let t = this.rng = (this.rng + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    emit(e, o) {
      if (this.ev.length > 600) this.ev.length = 0;
      if (this.peace?.council?.plan && (e === 'trainin' || e === 'voyage')) getCouncil().hear(this, e, o);
      if (this.saga) getSaga().hear(this, e, o); o.e = e; this.ev.push(o);
    }

    /* ---------- entities ---------- */
    addUnit(t, p, x, y) {
      const s = this.us(p, t);
      const u = { id: this.nid++, k: 'u', t, p, x, y, px: x, py: y, hp: s.hp, f: .785, st: 'idle', at: -99, wk: null, carry: null, ord: null, q: [], cd: 0, path: null, pi: 0, rt: 0, fail: 0, gx: 0, gy: 0, sw: 0, acc: 0 };
      this.ents.set(u.id, u); this.units.push(u); return u;
    }
    /* ---------- the Captain ---------- */
    addHero(p, x, y) {
      const P = this.players[p]; P.heroLv = P.heroLv || 1; this.uc = {}; const h = this.addUnit('hero', p, x, y);
      h.lv = P.heroLv; h.xp = P.heroXp || 0; h.cds = { cry: 0, strike: 0, light: 0 }; P.heroId = h.id; P.heroAt = 0; return h;
    }
    heroOf(p) { const h = this.ents.get(this.players[p].heroId); return h && !h.dead ? h : null; }
    learnXp(p, n, x, y) { // deeds near the Captain teach
      const P = this.players[p]; if (!P || !P.heroId) return; const h = this.heroOf(p); if (!h || (x != null && hyp(h.x - x, h.y - y) > 10)) return;
      const cap = P.level === 'easy' ? Math.min(P.lvCap || 5, Math.max(1, ...this.players.map(q => (q.level || q.wild || q.raid ? 0 : q.heroLv || 0)))) : P.lvCap || 5; h.xp += n; // on Easy a rival Captain never outgrows yours
      if (h.lv >= cap && cap < 5) h.xp = Math.min(h.xp, HERO_XP[cap + 1] - 1); P.heroXp = h.xp;
      while (h.lv < cap && h.xp >= HERO_XP[h.lv + 1]) { const was = this.us(p, 'hero').hp; h.lv++; P.heroLv = h.lv; this.uc = {}; h.hp += this.us(p, 'hero').hp - was; this.emit('level', { x: h.x, y: h.y, p, lv: h.lv, id: h.id }); }
    }
    cast(p, h, a) {
      const S = SPELLS[a]; if (!h || h.dead || h.t !== 'hero' || !S) return 'Your Captain is not on the field';
      if (h.lv < S.lv) return 'Needs level ' + S.lv; if (h.cds[a] > this.tick) return 'Not ready yet'; if (h.stun > this.tick) return 'The Captain is stunned';
      const perk = k => (this.players[p].perks || []).includes(k); h.cds[a] = this.tick + S.cd * 20; const near = []; this.around(h.x, h.y, S.r, u => { if (hyp(u.x - h.x, u.y - h.y) <= S.r) near.push(u); });
      for (const u of near) {
        if (a === 'cry' && u.p === p && u.t !== 'villager') u.buff = this.tick + (perk('horn') ? 400 : 240);
        if (a === 'light' && u.p === p && !UNITS[u.t].cls.includes('siege')) u.hp = Math.min(this.us(p, u.t).hp, u.hp + (35 + 10 * h.lv) * (perk('lantern') ? 1.6 : 1));
        if (a === 'strike' && this.foe(p, u.p)) { u.stun = this.tick + (perk('hammer') ? 80 : 40); u.sw = 0; this.hurt(u, { atk: 22 + 7 * h.lv, ty: 'm', cls: ['hero'] }, p, h); }
      }
      this.emit('cast', { a, x: h.x, y: h.y, p, id: h.id, r: S.r }); return true;
    }
    heroFight(p, h, mx) { // abilities for Captains nobody is steering
      let foes = 0, close = 0; this.around(h.x, h.y, 5, u => { if (!this.foe(p, u.p)) return; const d = hyp(u.x - h.x, u.y - h.y); if (d < 5) foes++; if (d < 2.6) close++; });
      if (foes >= 3) this.cast(p, h, 'cry'); if (close >= 2) this.cast(p, h, 'strike'); if (foes && h.hp < mx * .55) this.cast(p, h, 'light'); return foes;
    }
    heroTick() { // every second: regrowth, returning, and the computer players' Captains
      for (const P of this.players) {
        if (P.raid && P.heroId) { const h = this.heroOf(P.p); if (h) this.heroFight(P.p, h, this.us(P.p, 'hero').hp); }
        if (P.wild || P.raid || P.out || P.heroLv == null) continue; const h = this.heroOf(P.p);
        if (P.heroAt) { if (this.tick < P.heroAt) continue; const tc = this.blds.find(b => b.p === P.p && b.t === 'tc' && b.done && !b.dead); if (!tc) continue; const f = this.nearFree(tc.x + 2, tc.y + tc.sz + .7, P.p, 20); if (!f) continue; const n = this.addHero(P.p, f[0], f[1]); this.emit('heroback', { x: n.x, y: n.y, p: P.p, id: n.id }); continue; }
        if (!h) continue; const mx = this.us(P.p, 'hero').hp; if (h.hp < mx && (!h.ord || h.ord.t !== 'attack')) h.hp = Math.min(mx, h.hp + 2);
        if (!P.level) continue;
        const foes = this.heroFight(P.p, h, mx), town = (x, y, r) => this.starts.some((s, i) => i !== P.p && this.players[i] && !this.players[i].out && hyp(x - s.x, y - s.y) < r);
        const alone = !(P.ai && P.ai.wave && P.ai.wave.ids.includes(h.id)) && (this.tick < 13000 || P.rove);
        if (alone && town(h.x, h.y, 17) && !(h.ord && h.ord.t === 'move')) { const H = this.starts[P.p], f = this.nearFree(H.x + 2, H.y + 5, P.p, 20); if (f) { this.give(h, { t: 'move', x: f[0], y: f[1] }); continue; } } // an explorer does not pick fights in somebody's town
        const home = this.starts[P.p]; if (h.hp < mx * .3 && home && hyp(h.x - home.x, h.y - home.y) > 12 && (!h.ord || h.ord.t !== 'move')) { const f = this.nearFree(home.x + 2, home.y + 5, P.p, 20); if (f) this.give(h, { t: 'move', x: f[0], y: f[1] }); }
        else if (!h.ord && (this.tick < 13000 || P.rove) && h.hp > mx * .8) { // early on it goes looking for treasure
          if (this.sites.some(t => !t.done && t.owner !== P.p && (t.t === 'ruin' || t.t === 'shrine') && hyp(t.x - h.x, t.y - h.y) < 1.5)) continue; // busy exploring
          let best = null, bd = 60; for (const t of this.sites) { if (t.done || t.tale || t.owner === P.p || (t.t === 'camp' && h.lv < 2) || (!P.rove && town(t.x, t.y, 20))) continue; const d = hyp(t.x - h.x, t.y - h.y) + (t.t === 'shrine' ? 12 : 0); if (d > 1.2 && d < bd) { bd = d; best = t; } } if (best) this.give(h, { t: 'amove', x: best.x, y: best.y });
        }
      }
      for (const u of this.units) if (this.players[u.p].wild && !u.ord) { const m = UNITS[u.t].hp; if (u.hp < m) u.hp = Math.min(m, u.hp + 2); }
    }

    /* ---------- treasure, camps, ruins and shrines ---------- */
    wildPlayer() {
      const w = this.players.length; this.players.push({ i: w, p: w, people: 'thornwick', level: null, wild: true, name: 'The wilds', color: '#8b7f6c', res: { f: 0, w: 0, g: 0, s: 0 }, age: 1, techs: {}, pop: 0, cap: 0, out: false, ai: {}, price: { f: 100, w: 100, s: 130 }, alert: null, alertT: -999, stats: { kills: 0, lost: 0, razed: 0, trained: 0, gathered: { f: 0, w: 0, g: 0, s: 0 } } }); return w;
    }
    putSite(t, guards, cx, cy, r0, r1, H, w = this.players.findIndex(P => P.wild)) { // one place to find, between r0 and r1 from a point, away from the homes H
        const W = this.W;
        for (let k = 0; k < 90; k++) {
          const a = this.rand() * 6.283, d = r0 + this.rand() * (r1 - r0), x = Math.floor(cx + cos(a) * d) + .5, y = Math.floor(cy + sin(a) * d) + .5;
          if (x < 4 || y < 4 || x > W - 4 || y > W - 4 || H.some(h => hyp(h[0] - x, h[1] - y) < (t === 'chest' && !guards.length ? 12 : 17)) || this.sites.some(s => hyp(s.x - x, s.y - y) < 8)) continue;
          let ok = true; for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1; i++) if (!this.free(x + i, y + j, -1)) { ok = false; break; }
          if (!ok || this.findPath(x, y, H[0][0] - 2, H[0][1] - 2, H[0][0] + 2, H[0][1] + 2, REACH, -1).part) continue;
          const s = { id: this.nid++, k: 's', t, x, y, done: false, owner: -1, cap: null, seen: 0, by: -1, guard: [] }; this.sites.push(s); this.ents.set(s.id, s);
          for (const g of guards) { const q = this.rand() * 6.283, f = this.nearFree(x + cos(q) * 1.6, y + sin(q) * 1.6, w); if (f) s.guard.push(this.addUnit(g, g !== 'wolf' && this.mission && this.mission.guards ? this.mission.guards : w, f[0], f[1]).id); }
          return s;
        }
        return null;
    }
    wilds() {
      const W = this.W, H = this.starts.slice(0, this.players.filter(P => !P.raid).length).map(s => [s.x + 2, s.y + 2]); this.wildPlayer();
      const put = (t, guards, cx, cy, r0, r1) => this.putSite(t, guards, cx, cy, r0, r1, H);
      const B = ['footman', 'spearman', 'footman'], c = W / 2;
      put('shrine', ['spearman', 'spearman', 'archer'], c, c, 0, W * .16); if (W > 90) put('shrine', ['footman', 'spearman', 'archer'], c, c, W * .2, W * .42);
      for (const [x, y] of H) { put('chest', [], x, y, 12, 19); put('chest', ['wolf', 'wolf'], x, y, 17, 27); put('ruin', ['footman', 'spearman'], x, y, 18, 30); }
      for (let i = 0; i < Math.round(W / 34); i++) put('camp', B.concat('archer', i % 2 ? 'archer' : 'footman'), c, c, W * .1, W * .55);
      for (let i = 0; i < Math.round(W / 30); i++) put('chest', ['wolf', 'wolf', 'wolf'], c, c, W * .1, W * .6);
      if (W > 80) put('ruin', B, c, c, W * .1, W * .4);
    }
    siteTick() { // four times a second
      const w = this.players.findIndex(P => P.wild);
      for (const s of this.sites) {
        if (s.done || s.tale) continue; const R = s.t === 'shrine' ? 2.6 : 1.7, who = new Set(); let hero = null;
        this.around(s.x, s.y, R, u => { if (hyp(u.x - s.x, u.y - s.y) > R || u.t === 'villager') return; who.add(u.p); if (u.t === 'hero') hero = u; });
        let band = false; for (const q of who) if (this.players[q].raid) { who.delete(q); band = true; } // raiders take nothing, but they stand in the way
        const guarded = band || who.has(w) || s.guard.some(g => this.ents.has(g)); who.delete(w); const p = who.size === 1 ? [...who][0] : -1;
        if (s.t === 'chest') { if (p >= 0) this.loot(s, p); continue; }
        if (s.t === 'camp') { if (p >= 0 && !guarded) this.loot(s, p); continue; }
        const go = s.t === 'ruin' ? hero && p >= 0 && !guarded : p >= 0 && p !== s.owner && !guarded;
        if (go) { if (!s.cap || s.cap.p !== p) s.cap = { p, v: 0 }; s.cap.v += .25 / 5; if (s.cap.v >= 1) { s.cap = null; if (s.t === 'ruin') this.loot(s, p); else { const from = s.owner; s.owner = p; this.learnXp(p, 25, s.x, s.y); this.emit('capture', { x: s.x, y: s.y, p, from }); } } }
        else if (s.cap && (s.cap.v -= .05) <= 0) s.cap = null;
        if (s.owner >= 0) { const P = this.players[s.owner]; if (P.out) s.owner = -1; else { P.res.g += .15; P.stats.gathered.g += .15; } }
      }
    }
    loot(s, p) {
      s.done = true; s.by = p; s.cap = null; const P = this.players[p], add = (r, n) => { P.res[r] += n; P.stats.gathered[r] += n; }; let text;
      if (s.t === 'chest') { const r = ['g', 'f', 'w', 'g'][this.rand() * 4 | 0], n = 90 + (this.rand() * 7 | 0) * 10; add(r, n); this.learnXp(p, 15, s.x, s.y); text = `Lost treasure: ${n} ${D.RES_NAME[r].toLowerCase()}`; }
      else if (s.t === 'camp') { const r = this.rand() < .5 ? 'f' : 'w'; add('g', 150); add(r, 120); this.learnXp(p, 30, s.x, s.y); text = `The bandits' hoard: 150 gold and 120 ${D.RES_NAME[r].toLowerCase()}`; }
      else {
        this.learnXp(p, 45, s.x, s.y); const free = Object.keys(TECHS).filter(t => !TECHS[t].to && !this.lock(p, 't', t)); let k = this.rand() * 4 | 0; if (k === 0 && !free.length) k = 1;
        if (k === 0) { const t = free[this.rand() * free.length | 0]; this.learn(p, t, { x: s.x - 1, y: s.y - 1, sz: 2 }); text = `The Captain found ancient writings: ${TECHS[t].n} is yours`; }
        else if (k === 1) { const t = P.age > 2 ? 'knight' : P.age > 1 ? 'archer' : 'footman'; for (let i = 0; i < 3; i++) { const f = this.nearFree(s.x + i - 1, s.y + 1.5, p); if (f) { const u = this.addUnit(t, p, f[0], f[1]); P.stats.trained++; this.emit('trained', { t, x: u.x, y: u.y, p, id: u.id }); } } text = `Three ${UNITS[t].n.toLowerCase().replace('footman', 'footmen').replace(/(archer|knight)$/, '$1s')} sheltering in the ruin join you`; }
        else if (k === 2) { add('g', 130); add('s', 100); text = 'The Captain found 130 gold and 100 stone'; }
        else { const F = this.fogs[p]; if (F) { for (let i = 0; i < F.length; i++) if (!F[i] && hyp(i % this.W - s.x, (i / this.W | 0) - s.y) < 24) F[i] = 1; for (const c of this.sites) if (hyp(c.x - s.x, c.y - s.y) < 24) c.seen |= 1 << p; } add('g', 60); text = 'An old map shows the lands around, and 60 gold lay beside it'; }
      }
      if (this.peace) getPeace().fame(this, p, 8);
      this.emit('loot', { t: s.t, x: s.x, y: s.y, p, text });
    }

    addBld(t, p, x, y, done) {
      const B = BUILDINGS[t], s = this.bs(p, t);
      const b = { id: this.nid++, k: 'b', t, p, x, y, sz: B.sz, hp: done ? s.hp : Math.max(1, s.hp * .05), done: !!done, prog: done ? 1 : 0, queue: [], rally: null, seen: this.fogs[p] ? 1 << p : 0, cd: 0, hurt: -999, nb: 0, nbl: 0 };
      if (B.gar) b.gar = [];
      if (t === 'farm') { b.food = this.farmFood(p); b.worker = 0; }
      this.ents.set(b.id, b); this.blds.push(b); this.stampB(b, true); if (t !== 'gate' && t !== 'square') for (let j = y; j < y + b.sz; j++) for (let i = x; i < x + b.sz; i++) if (this.road[j * this.W + i]) { this.road[j * this.W + i] = 0; this.roadV++; } // built over
      return b;
    }
    stampB(b, on) {
      const B = BUILDINGS[b.t];
      for (let y = b.y; y < b.y + b.sz; y++) for (let x = b.x; x < b.x + b.sz; x++) {
        const i = y * this.W + x; this.bldAt[i] = on ? b.id : 0;
        if (!B.walk) { this.block[i] = on ? (b.t === 'gate' && b.done ? 2 : 1) : 0; this.gateP[i] = on && b.t === 'gate' ? b.p + 1 : 0; }
      }
    }
    addNode(t, x, y, n) {
      const N = NODES[t], amt = n == null ? N.amt : n;
      if (N.animal) { x += Number.isInteger(x) ? .5 : 0; y += Number.isInteger(y) ? .5 : 0; }
      const e = { id: this.nid++, k: 'r', t, x, y, n: amt, max: N.amt };
      if (N.animal) { e.px = x; e.py = y; e.f = this.rand() * 6.28; e.tx = x; e.ty = y; }
      else { const i = y * this.W + x; if (this.nodeAt[i] || this.block[i]) return null; this.block[i] = 1; this.nodeAt[i] = e.id; }
      this.ents.set(e.id, e); this.nodes.push(e); return e;
    }
    flush() {
      if (this.dirty === false) return;
      const live = e => !e.dead; this.units = this.units.filter(live); this.blds = this.blds.filter(live); this.nodes = this.nodes.filter(live); this.dirty = false;
      this.animals = this.nodes.filter(n => NODES[n.t].animal);
    }
    drop(e) { e.dead = true; this.ents.delete(e.id); this.dirty = true; }
    rect(e) {
      if (e.k === 'b') return [e.x, e.y, e.x + e.sz, e.y + e.sz];
      if (e.k === 'r' && !NODES[e.t].animal) return [e.x, e.y, e.x + 1, e.y + 1];
      return [e.x, e.y, e.x, e.y];
    }
    dist(e, x, y) { const w = e.k === 'b' ? e.sz : e.k === 'r' && !NODES[e.t].animal ? 1 : 0; return rectDist(x, y, e.x, e.y, e.x + w, e.y + w); }
    mid(e) { const r = this.rect(e); return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; }

    /* ---------- stats, costs, requirements ---------- */
    fx(p) {
      const P = this.players[p]; let out = PEOPLES[P.people].fx.slice();
      for (const t in P.techs) if (TECHS[t] && TECHS[t].fx) out = out.concat(TECHS[t].fx);
      if (this.peace) { for (const t in P.disc) if (D.DISC[t].fx) out = out.concat(D.DISC[t].fx); for (const t in P.books) if (D.BOOKS[t].fx) out = out.concat(D.BOOKS[t].fx); for (const t in P.boons) if (D.BOONS[t]) out = out.concat(D.BOONS[t].fx); for (const t in P.finds) if (D.FINDS[t] && D.FINDS[t].fx) out = out.concat(D.FINDS[t].fx); }
      const k = new Set(); for (const b of this.blds) if (BUILDINGS[b.t].works && b.p === p && b.done && !b.dead && !k.has(b.t)) { k.add(b.t); out = out.concat(BUILDINGS[b.t].works); }
      if (this.peace) { for (const b of this.blds) if (b.p === p && b.done && !b.dead && BUILDINGS[b.t].marvel && BUILDINGS[b.t].fx && !k.has(b.t)) { k.add(b.t); out = out.concat(BUILDINGS[b.t].fx); } else if (b.stage && b.p === p && !b.dead) out = out.concat(getProjects().fx(b)); }
      return out;
    }
    us(p, t) {
      const k = p + t; if (this.uc[k]) return this.uc[k];
      const s = Object.assign({}, UNITS[t]);
      if (this.players) {
        const f = this.fx(p).filter(m => m.u && (m.u === t || s.cls.includes(m.u)) && (!m.has || s[m.has]));
        for (const m of f) if (m.vs) s.bonus = Object.assign({}, s.bonus, { [m.vs]: (s.bonus && s.bonus[m.vs] || 0) + m.a }); else if (m.a) s[m.k] += m.a;
        for (const m of f) if (m.x) s[m.k] *= m.x;
        if (t === 'hero') { const l = (this.players[p].heroLv || 1) - 1; s.hp += 30 * l; s.atk += 2.5 * l; for (const k of this.players[p].perks || []) { const q = D.PERKS[k]; if (q && q.fx) for (const n in q.fx) s[n] += q.fx[n]; } }
      }
      s.hp = Math.round(s.hp); return this.uc[k] = s;
    }
    bs(p, t) {
      const k = p + 'b' + t; if (this.uc[k]) return this.uc[k];
      const s = Object.assign({}, BUILDINGS[t]);
      if (this.players) for (const m of this.fx(p)) { if (m.b) s[m.b] = Math.round(s[m.b] * m.x); if (m.shot && s.atk) { s.atk += 1; s.rng += .5; } }
      return this.uc[k] = s;
    }
    eco(p, r) { const k = p + 'e' + r; if (this.uc[k]) return this.uc[k]; let x = 1; for (const m of this.fx(p)) if (m.g === r) x *= m.x; const L = this.players[p].level; if (L) x *= LEVELS[L].rate; return this.uc[k] = x; }
    hands(p) { const k = p + 'h'; if (this.uc[k]) return this.uc[k]; let x = 1; for (const m of this.fx(p)) if (m.build) x *= m.build; return this.uc[k] = x; } // how fast builders work
    cap(p) { let c = 10; for (const m of this.fx(p)) if (m.carry) c += m.carry; return c; }
    farmFood(p) { let c = BUILDINGS.farm.food; for (const m of this.fx(p)) if (m.farm) c += m.farm; return c; }
    extra(p) { const k = p + 'more'; if (this.uc[k] == null) { let n = 0; for (const m of this.fx(p)) if (m.pop) n += m.pop; this.uc[k] = n; } return this.uc[k]; } // room for people that no building brings
    most(p) { return D.POP_MAX + this.extra(p); } // the largest town this player can have
    fair(p) { let n = 0; for (const m of this.fx(p)) if (m.fair) n += m.fair; return n; }
    buyPrice(p, r) { return Math.round(this.players[p].price[r] * (1.15 - this.fair(p))); } // gold for 100 at the market
    sellPrice(p, r) { return Math.round(this.players[p].price[r] * (.8 + this.fair(p))); }
    costOf(k, id, p) { // with a player, what the next one costs them: fine places get dearer with every one of the same kind
      const B = k === 'b' && p != null && BUILDINGS[id]; if (B && B.more) { const n = this.own(p, id); return n ? { g: Math.round(B.cost.g * (1 + B.more * n) / 10) * 10 } : B.cost; }
      return (k === 'u' ? UNITS : k === 'b' ? BUILDINGS : k === 'w' ? D.BOOKS : TECHS)[id].cost;
    }
    missing(p, c) { const r = this.players[p].res; for (const k in c) if (r[k] < c[k]) return k; return null; }
    afford(p, c) { return !this.missing(p, c); }
    pay(p, c, m = -1) { const r = this.players[p].res; for (const k in c) r[k] += c[k] * m; }
    own(p, t, done) { let n = 0; for (const b of this.blds) if (b.p === p && b.t === t && !b.dead && (!done || b.done)) n++; return n; }
    foe(p, q) { return p !== q && !(this.peace && !this.players[p].wild && !this.players[q].wild); } // at peace, only the wilds are dangerous
    ageReq(p) { // number of different buildings of the current age
      const a = this.players[p].age, s = new Set(); let tcs = 0;
      for (const b of this.blds) if (b.p === p && b.done && !b.dead) {
        if (b.t === 'tc') tcs++;
        else if (BUILDINGS[b.t].age === a && !BUILDINGS[b.t].fine && !['house', 'farm', 'palisade', 'wall', 'gate', 'garden', 'fountain'].includes(b.t)) s.add(b.t);
      }
      return s.size + (a === 3 && tcs > 1 ? 1 : 0);
    }
    lock(p, k, id) {
      const P = this.players[p];
      if (k === 'u') return UNITS[id].age > P.age ? 'Needs ' + D.AGES[UNITS[id].age] : null;
      if (k === 'b') {
        if (id === 'tc' && P.age < 3) return this.own(p, 'tc') ? 'Needs ' + D.AGES[3] : null;
        const B = BUILDINGS[id]; if (B.disc && !this.peace) return 'Only in peaceful games'; if ((B.marvel || B.project) && this.own(p, id)) return 'You already have one'; if (B.most && this.own(p, id) >= B.most) return B.most > 1 ? `You already have ${B.most}` : 'You already have one';
        if (B.disc && !this.players[p].disc[B.disc]) return 'Needs the discovery ' + D.DISC[B.disc].n;
        if (B.idea && this.peace && B.age <= P.age && !P.disc[B.idea]) return 'Needs the discovery ' + D.DISC[B.idea].n;
        return BUILDINGS[id].age > P.age ? 'Needs ' + D.AGES[BUILDINGS[id].age] : null;
      }
      const T = TECHS[id];
      if (T.peace && !this.peace) return 'Only in peaceful games'; if (T.war && this.peace) return 'Of no use in peace';
      if (P.techs[id]) return 'Already researched';
      if (T.age > P.age) return 'Needs ' + D.AGES[T.age];
      if (T.req && !P.techs[T.req]) return 'Needs ' + TECHS[T.req].n;
      for (const b of this.blds) if (b.p === p) for (const q of b.queue) if (q.k === 't' && q.id === id) return 'In progress';
      if (T.to) { if (T.to !== P.age + 1) return 'Already reached'; const n = this.ageReq(p); if (n < 2) return `Needs 2 different ${D.AGES[P.age]} buildings (${n} of 2)`; }
      return null;
    }
    techsAt(p, bt) {
      const P = this.players[p], out = [];
      for (const id in TECHS) { const T = TECHS[id]; if (T.at !== bt || P.techs[id] || (T.peace && !this.peace) || (T.war && this.peace) || (T.req && !P.techs[T.req]) || (T.to && T.to !== P.age + 1)) continue; out.push(id); }
      return out;
    }
    workers(p) {
      const o = { f: 0, w: 0, g: 0, s: 0, idle: 0, build: 0 };
      for (const u of this.units) if (u.p === p && u.t === 'villager') { if (!u.ord) o.idle++; else if (u.ord.t === 'gather') o[u.ord.r]++; else if (u.ord.t === 'build') o.build++; else if (u.ord.t === 'civic') o[u.ord.stage == null ? u.ord.job : 'build']++; }
      return o;
    }

    /* ---------- map queries ---------- */
    free(x, y, p) {
      x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.W || y >= this.W) return false;
      const i = y * this.W + x, b = this.block[i]; return !b || (b === 2 && (this.gateP[i] === p + 1 || !!this.peace));
    }
    nearFree(x, y, p, R = 12) {
      if (this.free(x, y, p) && x >= 0 && y >= 0) return [x, y];
      let best = null, bd = 1e9; const cx = Math.floor(x), cy = Math.floor(y);
      for (let r = 1; r <= R; r++) {
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r || cx + i < 0 || cy + j < 0 || !this.free(cx + i, cy + j, p)) continue;
          const d = hyp(cx + i + .5 - x, cy + j + .5 - y); if (d < bd) { bd = d; best = [cx + i + .5, cy + j + .5]; }
        }
        if (best) return best;
      }
      return null;
    }
    canTurn(t) { return !!BUILDINGS[t] && !BUILDINGS[t].wall && t !== 'gate'; } // walls and gates join their neighbours
    // One footprint check for the preview and the order. A move can overlap its own ground,
    // but must never spend resources, clear a road or replace a piece of wall.
    plotError(p, t, x, y, moving) {
      const B = BUILDINGS[t], sz = B.sz, W = this.W, F = this.fogs[p] || this.fogs[0]; x |= 0; y |= 0;
      if (x < 1 || y < 1 || x + sz > W - 1 || y + sz > W - 1) return 'It is the edge of the land';
      for (let j = y; j < y + sz; j++) for (let i = x; i < x + sz; i++) {
        const k = j * W + i;
        if (!this.players[p].level && !this.revealed && !F[k]) return 'You have not explored that far yet';
        if (this.terr[k] >= 4) return B.shore ? 'It stands on the shore, beside the water' : 'There is water in the way';
        if (this.nodeAt[k]) return ({ tree: 'Trees are', gold: 'Gold is', stone: 'Stone is', berries: 'Berries are' }[this.ents.get(this.nodeAt[k])?.t] || 'Something is') + ' in the way';
        if (this.rail[k] && (t !== 'gate' || (moving && this.rail[k] !== p + 1))) return 'Track is in the way';
        if (moving && this.road[k] && (this.road[k] !== p + 1 || (t !== 'gate' && t !== 'square'))) return 'A road is in the way';
        for (const c of this.sites) if (c.box ? i >= c.box[0] - 2 && i < c.box[2] + 2 && j >= c.box[1] - 2 && j < c.box[3] + 2 : Math.abs(c.x - i - .5) < 1.6 && Math.abs(c.y - j - .5) < 1.6) return c.box ? 'Leave room for the bridge' : 'Leave room around this site';
        if (this.bldAt[k]) {
          const b = this.ents.get(this.bldAt[k]);
          if (moving ? b !== moving : !(t === 'gate' && b && b.p === p && BUILDINGS[b.t].wall)) return 'Another building is in the way';
        } else if (this.block[k]) return 'Something is in the way';
      }
      if (B.shore && getProjects().shore(this, x, y, sz) < 0) return SHORE;
      for (const u of this.units) if ((u.p !== p || (moving && !B.walk && t !== 'gate')) && u.x > x - .1 && u.x < x + sz + .1 && u.y > y - .1 && u.y < y + sz + .1) return 'Somebody is standing in the way';
      if (!B.walk && (sz > 1 || moving)) for (const n of this.animals || []) if (!n.dead && n.x > x - .1 && n.x < x + sz + .1 && n.y > y - .1 && n.y < y + sz + .1) return 'An animal is in the way';
      return null;
    }
    canPlace(p, t, x, y) { return !this.plotError(p, t, x, y); }
    whyNot(p, t, x, y) { const no = this.plotError(p, t, x, y); return no === SHORE ? no : 'Cannot build there. ' + (no || 'Something is in the way'); }
    moveError(p, b, x, y) {
      if (!this.peace) return 'Buildings can only move in peaceful games';
      if (!b || b.dead || b.k !== 'b' || b.p !== p) return 'Choose one of your own buildings';
      if (!b.done) return 'Finish building it first';
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= this.W || y >= this.W) return 'Choose a spot on the map';
      if (x === b.x && y === b.y) return 'Choose a new spot';
      return this.plotError(p, b.t, x, y, b) || (b.t === 'station' ? getRails().moveError(this, b, x, y) : null);
    }
    openNode(n) { // can someone stand beside it?
      if (NODES[n.t].animal) return true;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && this.free(n.x + i, n.y + j, -1) && n.x + i >= 0 && n.y + j >= 0) return true;
      return false;
    }
    nearestNode(kind, x, y, R = 20, skip, p) {
      let best = null, bd = R;
      const isType = !!NODES[kind], F = this.fogs[p];
      for (const n of this.nodes) {
        if (n.dead || n.id === skip || (isType ? n.t !== kind : NODES[n.t].r !== kind)) continue;
        const nx = NODES[n.t].animal ? n.x : n.x + .5, ny = NODES[n.t].animal ? n.y : n.y + .5;
        const dx = nx - x, dy = ny - y; if (Math.abs(dx) >= bd || Math.abs(dy) >= bd) continue;
        const d = hyp(dx, dy); if (d >= bd) continue;
        if (F && !this.revealed && !F[(ny | 0) * this.W + (nx | 0)]) continue;
        if (this.openNode(n)) { bd = d; best = n; }
      }
      return best;
    }
    dropFor(p, r, x, y) {
      let best = null, bd = 1e9;
      for (const b of this.blds) if (b.p === p && b.done && !b.dead) { const d = BUILDINGS[b.t].drop; if (d && d.includes(r)) { const e = this.dist(b, x, y); if (e < bd) { bd = e; best = b; } } }
      return best;
    }
    buckets() {
      const BW = this.BW; this.bh.fill(-1); if (this.bn.length < this.units.length) this.bn = new Int32Array(this.units.length * 2);
      const U = this.units; for (let i = 0; i < U.length; i++) { const c = Math.min(BW - 1, U[i].y >> 1) * BW + Math.min(BW - 1, U[i].x >> 1); this.bn[i] = this.bh[c]; this.bh[c] = i; }
    }
    around(x, y, r, fn) {
      const BW = this.BW, x0 = Math.max(0, (x - r) >> 1), x1 = Math.min(BW - 1, (x + r) >> 1), y0 = Math.max(0, (y - r) >> 1), y1 = Math.min(BW - 1, (y + r) >> 1);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) for (let k = this.bh[j * BW + i]; k >= 0; k = this.bn[k]) { const u = this.units[k]; if (u && !u.dead) fn(u); }
    }
    enemyNear(p, x, y, r) {
      let best = null, bd = r; const F = this.fogs[p];
      this.around(x, y, r, u => {
        if (!this.foe(p, u.p)) return; const d = hyp(u.x - x, u.y - y);
        if (d < bd && (!F || this.revealed || F[(u.y | 0) * this.W + (u.x | 0)] === 2)) { bd = d; best = u; }
      });
      return best;
    }
    enemyBldNear(p, x, y, r, any, u) {
      let best = null, bd = r;
      for (const b of this.blds) if (this.foe(p, b.p) && !b.dead && !(u && u.bad && u.bad[b.id] > this.tick)) {
        let d = this.dist(b, x, y); if (d >= r) continue;
        if (!any && BUILDINGS[b.t].wall) d += 4; if (b.t === 'farm') d += 3; if (BUILDINGS[b.t].atk) d -= 1;
        if (d < bd) { bd = d; best = b; }
      }
      return best;
    }

    /* ---------- path finding: A* on tiles, then straightened ---------- */
    findPath(x, y, x0, y0, x1, y1, range, p) {
      const W = this.W, R = Math.max(.71, range * .95), st = ++this.pstamp, G = this.pg, S = this.ps, C = this.pc, F = this.pf, HI = this.hi, HK = this.hk;
      const h = (cx, cy) => { const dx = cx < x0 ? x0 - cx : cx > x1 ? cx - x1 : 0, dy = cy < y0 ? y0 - cy : cy > y1 ? cy - y1 : 0; return dx > dy ? dx + .414 * dy : dy + .414 * dx; };
      let n = 0;
      const push = (i, k) => { if (n >= HI.length - 1) return; let c = n++; while (c > 0) { const q = (c - 1) >> 1; if (HK[q] <= k) break; HK[c] = HK[q]; HI[c] = HI[q]; c = q; } HK[c] = k; HI[c] = i; };
      const pop = () => { const r = HI[0], k = HK[--n], i = HI[n]; let c = 0; for (;;) { let a = 2 * c + 1; if (a >= n) break; if (a + 1 < n && HK[a + 1] < HK[a]) a++; if (HK[a] >= k) break; HK[c] = HK[a]; HI[c] = HI[a]; c = a; } HK[c] = k; HI[c] = i; return r; };
      const s = (y | 0) * W + (x | 0); G[s] = 0; S[s] = st; F[s] = -1; push(s, h((x | 0) + .5, (y | 0) + .5));
      let best = s, bh = 1e9, goal = -1, work = 0;
      while (n) {
        const i = pop(); if (C[i] === st) continue; C[i] = st; work++;
        const cx = i % W, cy = (i / W) | 0, hh = h(cx + .5, cy + .5);
        if (hh < bh) { bh = hh; best = i; }
        if (hh <= R * 1.3 && rectDist(cx + .5, cy + .5, x0, y0, x1, y1) <= R) { goal = i; break; }
        const l = this.free(cx - 1, cy, p) && cx > 0, r = this.free(cx + 1, cy, p), u = this.free(cx, cy - 1, p) && cy > 0, d = this.free(cx, cy + 1, p);
        const go = (j, c) => { if (C[j] === st) return; const g = G[i] + c; if (S[j] !== st || g < G[j]) { S[j] = st; G[j] = g; F[j] = i; push(j, g + h(j % W + .5, ((j / W) | 0) + .5) * 1.001); } };
        if (l) go(i - 1, 1); if (r) go(i + 1, 1); if (u) go(i - W, 1); if (d) go(i + W, 1);
        if (l && u && this.free(cx - 1, cy - 1, p)) go(i - W - 1, 1.414); if (r && u && this.free(cx + 1, cy - 1, p)) go(i - W + 1, 1.414);
        if (l && d && this.free(cx - 1, cy + 1, p)) go(i + W - 1, 1.414); if (r && d && this.free(cx + 1, cy + 1, p)) go(i + W + 1, 1.414);
      }
      this.pathWork += work; if (p >= 0) this.pw[p] = (this.pw[p] || 0) + work;
      const pts = []; for (let i = goal < 0 ? best : goal; i >= 0; i = F[i]) pts.push([i % W + .5, ((i / W) | 0) + .5]);
      pts.reverse(); pts[0] = [x, y];
      if (goal >= 0 && range < .71) { const fx = Math.max(x0, Math.min(x1, pts[pts.length - 1][0])), fy = Math.max(y0, Math.min(y1, pts[pts.length - 1][1])); if (this.free(fx, fy, p)) { if (pts.length > 1) pts.pop(); pts.push([fx, fy]); } }
      if (goal >= 0 && pts.length === 1) pts.push([(x | 0) + .5, (y | 0) + .5]); // already on the right tile: step to its middle
      const out = []; let a = 0;
      while (a < pts.length - 1) { let b = Math.min(pts.length - 1, a + 24); while (b > a + 1 && !this.clear(pts[a], pts[b], p)) b--; out.push(pts[b]); a = b; }
      return { pts: out, part: goal < 0 };
    }
    clear(a, b, p) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = hyp(dx, dy); if (L < .01) return true;
      const nx = -dy / L * .24, ny = dx / L * .24, n = Math.ceil(L / .2);
      for (let i = 0; i <= n; i++) { const x = a[0] + dx * i / n, y = a[1] + dy * i / n; if ((i && !this.free(x, y, p)) || (i > 1 && (!this.free(x + nx, y + ny, p) || !this.free(x - nx, y - ny, p)))) return false; }
      return true;
    }
    // Walk towards a rectangle. 1 = in range, 0 = under way, -1 = cannot get there.
    goTo(u, x0, y0, x1, y1, range) {
      if (rectDist(u.x, u.y, x0, y0, x1, y1) <= range) { u.path = null; u.fail = 0; return 1; }
      const gx = (x0 + x1) / 2, gy = (y0 + y1) / 2, moved = Math.abs(gx - u.gx) + Math.abs(gy - u.gy);
      if (moved > 1.2 && this.tick >= u.rt) { u.path = null; u.fail = 0; }
      if (!u.path) {
        if (this.tick < u.rt || this.pw[u.p] > this.pwMax) return 0;
        const r = this.findPath(u.x, u.y, x0, y0, x1, y1, range, u.p);
        u.rt = this.tick + 8 + (this.rand() * 5 | 0); u.gx = gx; u.gy = gy; u.part = r.part; u.pi = 0;
        if (!r.pts.length) { u.fail++; u.rt = this.tick + 14; return u.fail > 2 ? -1 : 0; }
        u.path = r.pts; u.ct = this.tick; u.cx = u.x; u.cy = u.y;
      }
      const w = u.path[u.pi], dx = w[0] - u.x, dy = w[1] - u.y, d = hyp(dx, dy), step = this.us(u.p, u.t).spd * DT * (u.buff > this.tick ? 1.25 : 1) * (this.road[(u.y | 0) * this.W + (u.x | 0)] ? D.ROAD.speed : 1);
      u.st = 'walk'; if (d > .01) u.f = atan2(dy, dx);
      if (d <= step) {
        u.x = w[0]; u.y = w[1];
        if (++u.pi >= u.path.length) { u.path = null; u.fail++; if (u.part) { u.rt = this.tick + 16; if (u.fail > 1) return -1; } else if (u.fail > 4) return -1; }
      } else {
        const nx = u.x + dx / d * step, ny = u.y + dy / d * step;
        if (!this.free(nx, ny, u.p) && this.free(u.x, u.y, u.p)) {
          u.fail += .5; u.rt = this.tick + 3; if (u.fail > 4) { u.path = null; return -1; }
          const cx = Math.floor(u.x) + .5, cy = Math.floor(u.y) + .5; // clipped a corner: step to the middle of this tile, then look for a way again
          if (hyp(cx - u.x, cy - u.y) > .1) { u.path = [[cx, cy]]; u.pi = 0; u.part = false; } else u.path = null;
          return 0;
        }
        u.x = nx; u.y = ny;
      }
      if (this.tick - u.ct >= 24) { if (hyp(u.x - u.cx, u.y - u.cy) < .35) { u.path = null; u.fail++; if (u.fail > 3) return -1; } u.ct = this.tick; u.cx = u.x; u.cy = u.y; }
      return 0;
    }

    /* ---------- orders ---------- */
    give(u, o, q) { if (q && u.ord) { u.q.push(o); return; } u.q = []; u.ord = o; u.path = null; u.fail = 0; u.rt = 0; u.sw = 0; }
    next(u) { u.ord = u.q.shift() || null; u.path = null; u.fail = 0; u.rt = 0; u.sw = 0; }
    setOrd(u, o) { u.ord = o; u.path = null; u.fail = 0; u.rt = 0; u.sw = 0; }

        cmd(p, o) {
      const P = this.players[p]; if (!P || P.out || this.over) return 'The game is over';
      const U = (o.ids || []).map(i => this.ents.get(i)).filter(e => e && !e.dead && e.p === p && e.k === 'u' && (e.t !== 'train' || ['line', 'stop', 'ride'].includes(o.c))), vil = U.filter(u => u.t === 'villager');
      switch (o.c) {
        case 'move': case 'amove': {
          if (!U.length) return 'No units selected';
          const n = U.length, cx = U.reduce((a, u) => a + u.x, 0) / n, cy = U.reduce((a, u) => a + u.y, 0) / n;
          let ang = atan2(o.y - cy, o.x - cx); if (hyp(o.y - cy, o.x - cx) < 1) ang = .785;
          const big = U.some(u => UNITS[u.t].rad > .3), gap = big ? .95 : .72, cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.8)));
          const rank = u => UNITS[u.t].cls.includes('siege') ? 3 : UNITS[u.t].rng ? 2 : u.t === 'villager' ? 4 : UNITS[u.t].cls.includes('cav') ? 0 : 1;
          const c = cos(ang), s = sin(ang), side = u => -(u.x - cx) * s + (u.y - cy) * c;
          const S = U.slice().sort((a, b) => rank(a) - rank(b) || a.id - b.id), rows = Math.ceil(n / cols);
          for (let r = 0; r < rows; r++) {
            const row = S.slice(r * cols, r * cols + cols).sort((a, b) => side(a) - side(b));
            row.forEach((u, i) => {
              const a = (i - (row.length - 1) / 2) * gap, b = ((rows - 1) / 2 - r) * gap;
              let x = o.x + c * b - s * a, y = o.y + s * b + c * a;
              if (!this.free(x, y, p) || x < 0 || y < 0 || (n > 1 && !this.clear([o.x, o.y], [x, y], p) && this.free(o.x, o.y, p))) { const f = this.nearFree(Math.max(.5, Math.min(this.W - .5, o.x)), Math.max(.5, Math.min(this.W - .5, o.y)), p, 30); if (!f) return; x = f[0]; y = f[1]; }
              this.give(u, { t: o.c, x, y }, o.q);
            });
          }
          return true;
        }
        case 'attack': {
          const e = this.ents.get(o.id); if (!e || e.dead || e.p === p || e.k === 'r' || e.k === 's') return 'Nothing to attack'; if (!this.foe(p, e.p)) return 'You are at peace';
          let n = 0; for (const u of U) if (UNITS[u.t].heal) { const m = this.mid(e), f = this.nearFree(m[0], m[1], p); if (f) { this.give(u, { t: 'amove', x: f[0], y: f[1] }, o.q); n++; } } else if (UNITS[u.t].only !== 'b' || e.k === 'b') { this.give(u, { t: 'attack', id: e.id }, o.q); n++; }
          return n ? true : 'Rams can only attack buildings';
        }
        case 'gather': {
          const e = this.ents.get(o.id); if (!e || e.dead) return 'Nothing to gather';
          if (!vil.length) return 'Only villagers can gather';
          if (e.k === 'b') {
            if (e.t !== 'farm' || e.p !== p) return 'Nothing to gather';
            const used = new Set();
            for (const u of vil) { let f = e; if (used.has(f.id) || (f.worker && f.worker !== u.id && this.farmBusy(f))) f = this.freeFarm(p, e.x + 1.5, e.y + 1.5, 9, used) || e; used.add(f.id); this.give(u, { t: 'gather', id: f.id, r: 'f', farm: 1 }, o.q); if (!o.q) f.worker = u.id; }
            return true;
          }
          for (const u of vil) this.give(u, { t: 'gather', id: e.id, r: NODES[e.t].r, k: e.t, x: e.x, y: e.y }, o.q); return true;
        }
        case 'build': {
          const lk = this.lock(p, 'b', o.t); if (lk) return lk;
          if (!vil.length) return 'Select a villager to build';
          o.x |= 0; o.y |= 0;
          if (!this.canPlace(p, o.t, o.x, o.y)) return this.whyNot(p, o.t, o.x, o.y);
          const c = this.costOf('b', o.t, p), m = this.missing(p, c); if (m) return 'Not enough ' + D.RES_NAME[m].toLowerCase();
          if (o.t === 'gate') { const w = this.ents.get(this.bldAt[o.y * this.W + o.x]); if (w) { this.stampB(w, false); this.drop(w); } }
          this.pay(p, c); const b = this.addBld(o.t, p, o.x, o.y, false); if (c !== BUILDINGS[o.t].cost) b.paid = c.g;
          if (o.flip === true && this.canTurn(b.t)) b.flip = true;
          if (!BUILDINGS[o.t].walk) for (const u of this.units) if (u.x >= b.x && u.x < b.x + b.sz && u.y >= b.y && u.y < b.y + b.sz) { const f = this.nearFree(u.x, u.y, u.p); if (f) { u.x = f[0]; u.y = f[1]; u.path = null; } }
          if (b.sz === 1) for (const n of this.animals) if (!n.dead && n.x >= b.x && n.x < b.x + 1 && n.y >= b.y && n.y < b.y + 1) { const f = this.nearFree(n.x, n.y, -1); if (f) { n.x = n.tx = f[0]; n.y = n.ty = f[1]; } } // sheep step aside for walls
          this.emit('placed', { t: b.t, x: b.x, y: b.y, sz: b.sz, p, id: b.id });
          for (const u of vil) this.give(u, { t: 'build', id: b.id, prev: this.prevJob(u) }, o.q);
          return true;
        }
        case 'land': {
          const result = getLand().cmd(this, p, o);
          if (result === true) getAI()?.forget?.(this); // a new bank can open a route to the computer town
          return result;
        }
        case 'relocate': {
          const b = this.ents.get(o.id), no = this.moveError(p, b, o.x, o.y); if (no) return no;
          // Keep the original building, including everyone inside it and everything under way.
          this.stampB(b, false); b.x = o.x; b.y = o.y; this.stampB(b, true);
          if (typeof o.flip === 'boolean' && o.flip !== !!b.flip && this.canTurn(b.t)) {
            if (o.flip) b.flip = true; else delete b.flip;
            if (this.saga) getSaga().turn(this, b);
          }
          for (const u of this.units) {
            const a = u.ord; if (!a || (a.id !== b.id && a.d !== b.id && a.h !== b.id)) continue;
            u.path = null; u.fail = u.rt = 0; // including a friend's traders and a farmer on the way back
          }
          if (b.t === 'station') getRails().moved(this, b);
          if (b.t === 'house' || b.stage || BUILDINGS[b.t].charm) getPeace().charm(this, p);
          this.see(); if (this.saga) getSaga().move(this, b);
          this.emit('relocated', { id: b.id, p, t: b.t, x: b.x, y: b.y, sz: b.sz });
          return true;
        }
        case 'turn': {
          const b = this.ents.get(o.id);
          if (!b || b.dead || b.k !== 'b' || b.p !== p) return 'Choose one of your own buildings';
          if (!this.canTurn(b.t)) return 'Walls and gates line up by themselves';
          if (b.flip) delete b.flip; else b.flip = true;
          if (this.saga) getSaga().turn(this, b);
          return true;
        }
        case 'help': {
          const b = this.ents.get(o.id); if (!b || b.k !== 'b' || b.p !== p) return 'Nothing to build';
          if (!vil.length) return 'Only villagers can build'; if (b.done && b.step == null && b.hp >= this.bs(p, b.t).hp) return b.stage && getProjects().next(b) ? 'Begin the next stage first' : 'It needs no repairs';
          for (const u of vil) this.give(u, { t: 'build', id: b.id, prev: this.prevJob(u) }, o.q); return true;
        }
        case 'drop': for (const u of vil) if (u.carry) this.give(u, { t: 'drop', prev: this.prevJob(u) }, o.q); return true;
        case 'cast': return this.cast(p, this.ents.get(o.id) || this.heroOf(p), o.a);
        case 'cheat': // in every kind of game. Not counted as gathered, so the end screen and the campaign goals stay honest
          if (o.r && !D.RES.includes(o.r)) return 'No such resource';
          for (const r of o.r ? [o.r] : D.RES) P.res[r] += D.CHEAT; return true;
        case 'stop': for (const u of U) { if (u.t === 'train') { if (o.go) delete u.stay; else { u.stay = true; delete u.next; } } else { this.give(u, null); if (u.t === 'trader') u.went = true; } } return true;
        case 'route': case 'send': case 'gift': case 'ask': case 'study': case 'write': case 'fireworks': return this.peace ? getPeace().cmd(this, p, o, U) : 'Only in peaceful games';
        case 'road': case 'lane': case 'grow': case 'stay': return this.peace ? getHomes().cmd(this, p, o) : 'Only in peaceful games';
        case 'stage': case 'feast': return this.peace ? getProjects().cmd(this, p, o) : 'Only in peaceful games';
        case 'sail': case 'helm': return this.peace ? getVoyages().cmd(this, p, o) : 'Only in peaceful games';
        case 'tale': return this.peace ? getStories().cmd(this, p, o) : 'Only in peaceful games';
        case 'council': return this.peace ? getCouncil().cmd(this, p, o) : 'Only in peaceful games';
        case 'aid': { // villagers work at the place of a neighbour's story
          const c = this.ents.get(o.id); if (!c || c.k !== 's' || !c.work) return 'There is no work to do there'; if (!vil.length) return 'Only villagers can help there';
          for (const u of vil) this.give(u, { t: 'aid', id: c.id, prev: this.prevJob(u) }, o.q); return true;
        }
        case 'rail': case 'link': case 'line': case 'ride': case 'want': return getRails().cmd(this, p, o, U);
        case 'patrol': for (const u of U) { const f = this.nearFree(o.x, o.y, p) || [u.x, u.y]; this.give(u, { t: 'patrol', x: f[0], y: f[1], x2: u.x, y2: u.y }, o.q); } return true;
        case 'hold': for (const u of U) { u.hold = !!o.on; if (o.on && u.ord && u.ord.t !== 'attack') this.give(u, null); } return true;
        case 'garrison': {
          const b = this.ents.get(o.id); if (!b || b.p !== p || !b.gar) return 'Nobody can shelter there'; if (!b.done) return 'It is not finished yet';
          if (b.t === 'station') return getRails().cmd(this, p, { c: 'ride', ids: o.ids, id: o.id, q: o.q }, U);
          if (b.t === 'library' || BUILDINGS[b.t].desks) { // scholars and factory workers: only as many as there are desks, the nearest first. The rest carry on with their work
            const room = BUILDINGS[b.t].gar - b.gar.length - this.units.filter(u => u.p === p && !U.includes(u) && u.ord && u.ord.t === 'garrison' && u.ord.id === b.id).length;
            if (!vil.length) return b.t === 'library' ? 'Only villagers can study there' : 'Only villagers can work there'; if (room <= 0) return b.t === 'library' ? 'All four desks are taken' : 'Every bench is taken';
            const near = vil.map(u => [this.dist(b, u.x, u.y), u]).sort((a, c) => a[0] - c[0] || a[1].id - c[1].id).slice(0, room); for (const [, u] of near) this.give(u, { t: 'garrison', id: b.id, prev: this.prevJob(u) }, o.q); return true;
          }
          const ok = U.filter(u => !UNITS[u.t].cls.includes('siege')); if (!ok.length) return 'Siege engines cannot shelter'; if (b.gar.length >= BUILDINGS[b.t].gar) return 'It is full';
          for (const u of ok) this.give(u, { t: 'garrison', id: b.id, prev: this.prevJob(u) }, o.q); return true;
        }
        case 'ungarrison': { const b = this.ents.get(o.b); if (!b || b.p !== p || !b.gar || !b.gar.length) return 'Nobody is inside'; if (o.i != null) this.leave(b, o.i, true); else while (b.gar.length) this.leave(b, 0, true); return true; }
        case 'bell': {
          if (P.bell && (this.shelters(p).some(b => b.gar.some(u => u.t === 'villager')) || this.units.some(u => u.p === p && u.ord && u.ord.bell))) {
            P.bell = false; for (const b of this.shelters(p)) for (let i = b.gar.length - 1; i >= 0; i--) if (b.gar[i].t === 'villager') this.leave(b, i, true);
            for (const u of this.units) if (u.p === p && u.ord && u.ord.bell) this.resume(u, u.ord);
          } else {
            const S = this.shelters(p), room = S.map(b => BUILDINGS[b.t].gar - b.gar.length); if (!S.length) return 'You have nowhere to shelter'; P.bell = true;
            for (const u of this.units) if (u.p === p && u.t === 'villager') { let k = -1, bd = 1e9; S.forEach((b, i) => { const d = this.dist(b, u.x, u.y); if (room[i] > 0 && d < bd) { bd = d; k = i; } }); if (k >= 0) { room[k]--; this.give(u, { t: 'garrison', id: S[k].id, prev: u.ord && u.ord.t === 'build' ? u.ord : this.prevJob(u), bell: 1 }); } }
          }
          this.emit('bell', { p, on: P.bell }); return true;
        }
        case 'delete':
          for (const id of o.ids) { const e = this.ents.get(id); if (!e || e.p !== p || e.dead) continue; if (e.k === 'u') this.killU(e, -1); else { if (!e.done) this.pay(p, e.paid ? { g: e.paid } : BUILDINGS[e.t].cost, 1 - e.prog); this.killB(e, -1); } } return true;
        case 'train': {
          const b = this.ents.get(o.b), T = UNITS[o.id]; if (!b || b.p !== p || !b.done || !T || !((BUILDINGS[b.t].trains || []).includes(o.id) || (this.peace && b.t === 'market' && o.id === 'trader'))) return 'Cannot train that here';
          const lk = this.lock(p, 'u', o.id); if (lk) return lk; if (b.queue.length >= 12) return 'The queue is full';
          if (o.id === 'train') { const R = getRails(); if (!R.linked(this, b).length) return 'Link this station to another one first'; if (R.trains(this, p).length + this.blds.reduce((n, c) => n + (c.p === p ? c.queue.filter(q => q.id === 'train').length : 0), 0) >= D.RAIL.most) return `${D.RAIL.most} trains are as many as one town can run`; }
          const to = o.id === 'trader' && o.q != null; // a market can train a trader for a particular neighbour
          if (to && (!getPeace().others(this, p).includes(o.q) || !getPeace().of(this, p)?.met[o.q])) return 'You have not met them yet';
          const m = this.missing(p, T.cost); if (m) return 'Not enough ' + D.RES_NAME[m].toLowerCase();
          this.pay(p, T.cost); const t = this.us(p, o.id).time, item = { k: 'u', id: o.id, left: t, total: t };
          if (to) item.to = o.q;
          b.queue.push(item); return true;
        }
        case 'research': {
          const b = this.ents.get(o.b), T = TECHS[o.id]; if (!b || b.p !== p || !b.done || !T || T.at !== b.t) return 'Cannot research that here';
          const lk = this.lock(p, 't', o.id); if (lk) return lk; if (b.queue.length >= 12) return 'The queue is full';
          const m = this.missing(p, T.cost); if (m) return 'Not enough ' + D.RES_NAME[m].toLowerCase();
          this.pay(p, T.cost); b.queue.push({ k: 't', id: o.id, left: T.time, total: T.time }); return true;
        }
        case 'cancel': { const b = this.ents.get(o.b); if (!b || b.p !== p || !b.queue[o.i]) return 'Nothing to cancel'; const q = b.queue.splice(o.i, 1)[0]; this.pay(p, this.costOf(q.k, q.id), 1); return true; }
        case 'rally': for (const id of o.ids) { const b = this.ents.get(id); if (b && b.k === 'b' && b.p === p && BUILDINGS[b.t].trains) b.rally = o.x == null ? null : { x: o.x, y: o.y, id: o.id || null }; } return true;
        case 'trade': {
          if (!this.own(p, 'market', true)) return 'You need a market'; const r = o.buy || o.sell, pr = P.price; if (!pr[r]) return 'Cannot trade that';
          if (o.buy) { const c = this.buyPrice(p, r); if (P.res.g < c) return 'Not enough gold'; P.res.g -= c; P.res[r] += 100; pr[r] = Math.min(400, pr[r] + 4); }
          else { if (P.res[r] < 100) return 'Not enough ' + D.RES_NAME[r].toLowerCase(); P.res[r] -= 100; P.res.g += this.sellPrice(p, r); pr[r] = Math.max(25, pr[r] - 4); }
          return true;
        }
      }
      return 'Unknown order';
    }
    prevJob(u) { const o = u.ord; return !o ? null : o.t === 'gather' ? o : o.prev || null; }
    farmBusy(f) { const w = this.ents.get(f.worker); return !!(w && w.ord && w.ord.farm && w.ord.id === f.id); }
    freeFarm(p, x, y, R, used) {
      let best = null, bd = R; for (const b of this.blds) if (b.t === 'farm' && b.p === p && b.done && !b.dead && !(used && used.has(b.id)) && !this.farmBusy(b)) { const d = this.dist(b, x, y); if (d < bd) { bd = d; best = b; } } return best;
    }

    /* ---------- one unit, one tick ---------- */
    unit(u) {
      if (u.t === 'train') return getRails().train(this, u);
      if (u.stun > this.tick) { u.st = 'idle'; u.sw = 0; return; }
      const s = this.us(u.p, u.t), o = u.ord, mil = u.t !== 'villager' && !s.heal && !s.trade; if (u.cd > 0) u.cd -= DT; u.st = 'idle';
      if (s.heal && (!o || o.t === 'amove' || o.t === 'patrol') && (this.tick + u.id) % 7 === 0 && this.findWounded(u, s, o)) return;
      if (!o) { if (mil && (this.tick + u.id) % 9 === 0) this.acquire(u, s, u.hold ? (s.rng || REACH) + .5 : s.rng ? s.rng + 2.5 : 5.5, { hx: u.x, hy: u.y, auto: 1 }); return; }
      switch (o.t) {
        case 'move': { const r = this.goTo(u, o.x, o.y, o.x, o.y, .12); if (r) this.next(u); break; }
        case 'patrol': case 'amove': {
          if (mil && (this.tick + u.id) % 7 === 0 && this.acquire(u, s, u.hold ? (s.rng || REACH) + .5 : Math.max(6, s.rng + 1.5), { back: o, auto: 1 })) break;
          const r = this.goTo(u, o.x, o.y, o.x, o.y, .3);
          if (o.t === 'patrol' && r) { const { x, y } = o; o.x = o.x2; o.y = o.y2; o.x2 = x; o.y2 = y; u.path = null; u.fail = 0; u.rt = this.tick + 20; if (u.q.length) this.next(u); break; }
          if (r === 1) this.next(u); else if (r < 0) (!s.heal && this.breakIn(u, s, o, 7)) || this.next(u);
          break;
        }
        case 'attack': this.attack(u, s, o); break;
        case 'gather': this.gather(u, o); break;
        case 'route': getPeace().route(this, u, o); break;
        case 'civic': getCouncil().work(this, u, o); break;
        case 'heal': {
          const e = this.ents.get(o.id), mx = e && !e.dead ? this.us(e.p, e.t).hp : 0;
          if (!mx || e.hp >= mx || (o.auto && o.hx != null && hyp(u.x - o.hx, u.y - o.hy) > 12)) { if (o.back) this.setOrd(u, o.back); else this.next(u); break; }
          const r = this.goTo(u, e.x, e.y, e.x, e.y, s.hr); if (r < 0) { (u.bad = u.bad || {})[e.id] = this.tick + 600; if (o.back) this.setOrd(u, o.back); else this.next(u); } if (r <= 0) break;
          u.st = 'work'; u.wk = 'heal'; u.f = atan2(e.y - u.y, e.x - u.x); e.hp = Math.min(mx, e.hp + s.heal * DT); if ((this.tick + u.id) % 20 === 0) this.emit('heal', { x: e.x, y: e.y, p: u.p }); break;
        }
        case 'garrison': {
          const b = this.ents.get(o.id), cap = b && b.gar ? BUILDINGS[b.t].gar : 0; if (!b || b.dead || !b.done || b.gar.length >= cap) { this.resume(u, o); break; }
          const r = this.goTo(u, b.x, b.y, b.x + b.sz, b.y + b.sz, REACH); if (r < 0) this.resume(u, o);
          if (r > 0) { if (u.carry && (BUILDINGS[b.t].drop || '').includes(u.carry.r)) this.deposit(u); u.back = o.prev || null; u.ord = null; u.q = []; this.drop(u); b.gar.push(u); this.emit('garrison', { p: u.p, x: u.x, y: u.y, id: b.id }); }
          break;
        }
        case 'ride': getRails().walk(this, u, o); break;
        case 'aid': {
          const c = this.ents.get(o.id); if (!c || !c.work) { this.resume(u, o); break; }
          const r = this.goTo(u, ...(c.box || [c.x - .4, c.y - .4, c.x + .4, c.y + .4]), 1.1); if (r < 0) this.next(u); if (r <= 0) break;
          u.f = atan2(c.y - u.y, c.x - u.x); u.st = 'work'; u.wk = 'build'; c.prog = Math.min(1, c.prog + DT * this.hands(u.p) / c.work);
          if ((this.tick + u.id * 3) % 16 === 0) this.emit('hammer', { x: u.x, y: u.y, p: u.p }); break;
        }
        case 'drop': {
          if (!u.carry) { this.resume(u, o); break; }
          const b = this.dropFor(u.p, u.carry.r, u.x, u.y); if (!b) { this.next(u); break; }
          const r = this.goTo(u, b.x, b.y, b.x + b.sz, b.y + b.sz, REACH); if (r > 0) { this.deposit(u); this.resume(u, o); } else if (r < 0) this.next(u); break;
        }
        case 'build': {
          const b = this.ents.get(o.id); if (!b || b.dead) { this.afterBuild(u, o, null); break; }
          const mx = this.bs(b.p, b.t).hp; if (b.done && b.step == null && b.hp >= mx) { this.afterBuild(u, o, b); break; }
          const r = this.goTo(u, b.x, b.y, b.x + b.sz, b.y + b.sz, REACH);
          if (r < 0) { this.next(u); break; } if (!r) break;
          const m = this.mid(b); u.f = atan2(m[1] - u.y, m[0] - u.x); u.st = 'work'; u.wk = 'build'; b.nb++;
          if ((this.tick + u.id * 3) % 16 === 0) this.emit('hammer', { x: u.x, y: u.y, p: u.p });
          const f = this.hands(u.p) * (b.nbl > 1 ? (1 + .65 * (b.nbl - 1)) / b.nbl : 1);
          if (!b.done) { const d = DT * f / BUILDINGS[b.t].time; b.prog += d; b.hp = Math.min(mx, b.hp + d * mx * .95); if (b.prog >= 1) this.finish(b); }
          else if (b.step != null) getProjects().work(this, b, DT * f); // the next stage of a great project
          else { const h = Math.min(mx - b.hp, mx * DT * f / (BUILDINGS[b.t].time * 1.5 + 10)), c = BUILDINGS[b.t].cost, k = h / mx * .4; if (this.afford(u.p, Object.fromEntries(Object.keys(c).map(q => [q, 1])))) { b.hp += h; this.pay(u.p, c, -k); } else this.afterBuild(u, o, b); }
          break;
        }
      }
    }
    resume(u, o) { if (u.q.length || !o.prev) this.next(u); else this.setOrd(u, o.prev); }
    afterBuild(u, o, b) {
      if (u.q.length) return this.next(u);
      const [x, y] = b ? this.mid(b) : [u.x, u.y];
      if (b && b.t === 'farm' && !this.farmBusy(b)) { b.worker = u.id; return this.setOrd(u, { t: 'gather', id: b.id, r: 'f', farm: 1 }); }
      let f = null, bd = 10; for (const c of this.blds) if (c.p === u.p && (!c.done || c.step != null) && !c.dead) { const d = this.dist(c, u.x, u.y); if (d < bd) { bd = d; f = c; } }
      if (f) return this.setOrd(u, { t: 'build', id: f.id, prev: o.prev });
      if (b && BUILDINGS[b.t].drop && b.t !== 'tc') {
        let n = null, nd = 9; for (const r of BUILDINGS[b.t].drop) { const c = this.nearestNode(r, x, y, 9, 0, u.p); if (c) { const d = this.dist(c, x, y); if (d < nd) { nd = d; n = c; } } }
        if (n) return this.setOrd(u, { t: 'gather', id: n.id, r: NODES[n.t].r, k: n.t, x: n.x, y: n.y });
      }
      this.resume(u, o);
    }
    finish(b) {
      b.done = true; b.prog = 1; if (b.t === 'gate') this.stampB(b, true); this.count();
      this.emit('built', { t: b.t, x: b.x, y: b.y, sz: b.sz, p: b.p, id: b.id });
      if (BUILDINGS[b.t].works) this.uc = {}; if (b.t === 'station') getRails().knit(this, b.p);
      if (this.peace) { this.uc = {}; if (BUILDINGS[b.t].project) getProjects().done(this, b); if (BUILDINGS[b.t].marvel) { getPeace().fame(this, b.p, 60); this.emit('marvel', { t: b.t, p: b.p, id: b.id, x: b.x + b.sz / 2, y: b.y + b.sz / 2 }); } } // nobody has to defend anything
      else if (b.t === 'fair') this.emit('fair', { k: 'built', p: b.p, id: b.id, x: b.x + 3, y: b.y + 3 });
      else if (b.t === 'wonder') { b.wonderT = D.WONDER_TIME; this.emit('wonder', { p: b.p, x: b.x + 2.5, y: b.y + 2.5 }); }
    }
    deposit(u) { const c = u.carry; if (!c) return; const P = this.players[u.p]; P.res[c.r] += c.n; P.stats.gathered[c.r] += c.n; u.carry = null; }
    gather(u, o) {
      const cap = this.capc(u.p);
      if (o.ret) {
        if (!u.carry || !u.carry.n) { o.ret = false; return; }
        let b = o.d && this.ents.get(o.d); if (!b || b.dead) { b = this.dropFor(u.p, u.carry.r, u.x, u.y); if (!b) return; o.d = b.id; }
        const r = this.goTo(u, b.x, b.y, b.x + b.sz, b.y + b.sz, REACH);
        if (r > 0) { this.deposit(u); o.ret = false; o.d = 0; if (u.q.length) this.next(u); } else if (r < 0) { u.fail = 0; u.rt = this.tick + 40; o.d = 0; }
        return;
      }
      let e = this.ents.get(o.id); if (e && e.dead) e = null;
      if (o.farm) {
        if (e && e.worker !== u.id && this.farmBusy(e)) e = null;
        if (!e) { const f = this.freeFarm(u.p, u.x, u.y, 14); if (f) { f.worker = u.id; o.id = f.id; u.path = null; u.fail = 0; } else if (u.carry) o.ret = true; else this.next(u); return; }
        e.worker = u.id; if (!e.done) return this.setOrd(u, { t: 'build', id: e.id, prev: o });
        if (o.sx == null || this.tick > o.sm) { o.sx = .5 + this.rand() * 2; o.sy = .5 + this.rand() * 2; o.sm = this.tick + 90 + this.rand() * 80; u.path = null; }
        const r = this.goTo(u, e.x + o.sx, e.y + o.sy, e.x + o.sx, e.y + o.sy, .15); if (r < 0) { u.fail = 0; o.sx = null; return; } if (!r) return;
        if (e.food <= 0) { const P = this.players[u.p]; if (P.res.w >= 60) { P.res.w -= 60; e.food = this.farmFood(u.p); } else { if (this.tick % 400 === 0) this.emit('farmdry', { p: u.p, x: e.x + 1.5, y: e.y + 1.5 }); return; } }
        this.dig(u, o, D.FARM_RATE, 'farm', n => { e.food -= n; }, cap); return;
      }
      if (!e) {
        let n = this.nearestNode(o.k || o.r, o.x == null ? u.x : o.x, o.y == null ? u.y : o.y, 9, 0, u.p) || this.nearestNode(o.r, u.x, u.y, 14, 0, u.p);
        if (n) { o.id = n.id; o.k = n.t; o.x = n.x; o.y = n.y; u.path = null; u.fail = 0; }
        else { if (o.r === 'f') { const f = this.freeFarm(u.p, u.x, u.y, 16); if (f) { f.worker = u.id; this.setOrd(u, { t: 'gather', id: f.id, r: 'f', farm: 1 }); return; } } if (u.carry && u.carry.n) this.setOrd(u, { t: 'drop' }); else this.next(u); }
        return;
      }
      const r = this.goTo(u, ...this.rect(e), REACH);
      if (r < 0) { o.miss = (o.miss || 0) + 1; const n = this.nearestNode(e.t, u.x, u.y, 9, e.id, u.p); if (n && o.miss < 5) { o.id = n.id; o.x = n.x; o.y = n.y; u.fail = 0; u.path = null; } else this.next(u); return; }
      if (!r) return;
      const N = NODES[e.t], m = this.mid(e); u.f = atan2(m[1] - u.y, m[0] - u.x); e.held = this.tick; o.miss = 0;
      this.dig(u, o, N.rate, N.r, n => { e.n -= n; if (e.n <= 0 && !e.dead) { this.drop(e); if (!N.animal) { if (this.saga) getSaga().cut(this, u.p, e); const i = e.y * this.W + e.x; this.block[i] = 0; this.nodeAt[i] = 0; } if (e.t === 'tree') this.emit('treefall', { x: e.x + .5, y: e.y + .5 }); } }, cap);
    }
    capc(p) { const k = p + 'cap'; return this.uc[k] || (this.uc[k] = this.cap(p)); }
    dig(u, o, rate, wk, take, cap) {
      if (u.carry && u.carry.r !== o.r) u.carry = null;
      if (u.carry && u.carry.n >= cap) { o.ret = true; return; }
      u.st = 'work'; u.wk = wk; u.acc += rate * this.eco(u.p, o.r) * DT;
      if ((this.tick + u.id * 5) % 18 === 0) this.emit(wk === 'w' ? 'chop' : wk === 'g' || wk === 's' ? 'mine' : 'dig', { x: u.x, y: u.y, p: u.p });
      if (u.acc >= 1) { u.acc -= 1; if (!u.carry) u.carry = { r: o.r, n: 0 }; u.carry.n++; take(1); if (u.carry.n >= cap) o.ret = true; }
    }

    /* ---------- healing and sheltering ---------- */
    findWounded(u, s, o) {
      let best = null, bd = 9; this.around(u.x, u.y, 7, e => { if (e.p !== u.p || e === u || (u.bad && u.bad[e.id] > this.tick) || (u.hold && hyp(e.x - u.x, e.y - u.y) > s.hr) || UNITS[e.t].cls.includes('siege')) return; const mx = this.us(e.p, e.t).hp; if (e.hp > mx - 1) return; const d = hyp(e.x - u.x, e.y - u.y) + e.hp / mx * 4; if (d < bd + 4 && (!best || d < bd)) { bd = d; best = e; } });
      if (!best) return false; this.setOrd(u, { t: 'heal', id: best.id, auto: 1, back: o || null, hx: o ? null : u.x, hy: o ? null : u.y }); return true;
    }
    leave(b, i, work) {
      const u = b.gar.splice(i, 1)[0]; if (!u) return; const a = this.rand() * 6.28, c = b.sz / 2;
      const f = this.nearFree(b.x + c + cos(a) * (c + .7), b.y + c + sin(a) * (c + .7), u.p, 20) || [b.x + c, b.y + c];
      delete u.dead; u.x = u.px = f[0]; u.y = u.py = f[1]; u.st = 'idle'; this.ents.set(u.id, u); if (!this.units.includes(u)) this.units.push(u); this.setOrd(u, work ? u.back || null : null); u.q = []; u.back = null;
    }
    shelters(p) { return this.blds.filter(b => b.p === p && b.gar && b.done && !b.dead && b.t !== 'library' && b.t !== 'station' && !BUILDINGS[b.t].desks); }

    /* ---------- fighting ---------- */
    acquire(u, s, r, ex, unitsOnly) {
      let best = null, bd = 1e9; const only = s.only === 'b';
      if (!only) this.around(u.x, u.y, r, e => {
        if (!this.foe(u.p, e.p) || (this.peace && this.players[u.p].wild && (e.t === 'villager' || e.t === 'trader' || e.t === 'train')) || (e.run && !s.rng) || // nobody runs after a train
           (u.bad && u.bad[e.id] > this.tick)) return; let d = hyp(e.x - u.x, e.y - u.y); if (d > r || (s.min && d < s.min)) return;
        const c = UNITS[e.t].cls; if (s.bonus) for (const k in s.bonus) if (c.includes(k)) d -= 1.5; if (e.t === 'villager') d += 1.5;
        if (d < bd) { bd = d; best = e; }
      });
      if (!best && !unitsOnly && (ex.back || only || s.cls.includes('siege'))) best = this.enemyBldNear(u.p, u.x, u.y, r, false, u);
      if (!best) return false; this.setOrd(u, Object.assign({ t: 'attack', id: best.id }, ex)); return true;
    }
    breakIn(u, s, back, r) {
      const b = this.enemyBldNear(u.p, u.x, u.y, r, true, u); if (!b) return false;
      this.setOrd(u, { t: 'attack', id: b.id, back, auto: 1, n: ((back && back.n) || 0) + 1 }); return true;
    }
    endAttack(u, s, o, killed) {
      if (o.back) return this.setOrd(u, o.back);
      if (u.q.length) return this.next(u);
      if (u.t !== 'villager' && killed && this.acquire(u, s, Math.max(6, s.rng + 2), { hx: o.hx, hy: o.hy, auto: 1 })) return;
      if (o.auto && o.hx != null) return this.setOrd(u, { t: 'move', x: o.hx, y: o.hy });
      this.next(u);
    }
    attack(u, s, o) {
      const e = this.ents.get(o.id); if (!e || e.dead) return this.endAttack(u, s, o, true);
      if (o.auto && o.hx != null && hyp(u.x - o.hx, u.y - o.hy) > 11) return this.endAttack(u, s, o);
      const rad = e.k === 'u' ? UNITS[e.t].rad : 0, rg = (s.rng || REACH - .15) + (e.k === 'u' ? rad + s.rad * .5 : .15), R = this.rect(e), d = rectDist(u.x, u.y, ...R);
      if (o.auto && u.hold && d > rg) return this.endAttack(u, s, o);
      if (this.fogs[u.p] && e.k === 'u' && !this.revealed && !this.fogs[u.p][(e.y | 0) * this.W + (e.x | 0)]) return this.endAttack(u, s, o);
      if (o.auto && e.k === 'b' && !s.only && (this.tick + u.id) % 20 === 0 && this.acquire(u, s, 5, { back: o.back, hx: o.hx, hy: o.hy, auto: 1 }, true)) return;
      if (s.min && d < s.min && e.k === 'u') { if (o.auto) return this.endAttack(u, s, o); return; }
      const r = this.goTo(u, ...R, rg);
      if (r < 0) { (u.bad = u.bad || {})[e.id] = this.tick + 600; if (o.auto && o.n > 6) return this.endAttack(u, s, o); return this.breakIn(u, s, o.auto && o.back ? o.back : o, 5) || this.endAttack(u, s, o); }
      if (!r) { u.sw = 0; return; }
      const m = this.mid(e); u.f = atan2(m[1] - u.y, m[0] - u.x); u.st = 'attack';
      if (u.sw > 0) { if (--u.sw === 0) this.strike(u, s, e); }
      else if (u.cd <= 0) { u.cd = s.cd; u.at = this.tick; u.sw = 7; }
    }
    strike(u, s, e) {
      if (s.rng) {
        const m = this.mid(e), k = s.shell || (u.t === 'skirmisher' ? 'javelin' : 'arrow');
        this.shoot(k, u.x, u.y, m[0], m[1], u, s, e);
      } else { this.hurt(e, s, u.p, u); if (s.cls.includes('siege')) this.emit('hit', { x: u.x, y: u.y, p: e.p, k: 'siege', b: true }); }
    }
    shoot(k, x, y, tx, ty, src, s, e) {
      const dist = Math.max(.5, hyp(tx - x, ty - y));
      this.proj.push({ x, y, sx: x, sy: y, tx, ty, k, t: 0, dist, p: src.p, src: src.id, id: s.area ? 0 : e.id, s: { atk: s.atk, ty: s.area ? 'm' : 'p', bonus: s.bonus || null, area: s.area || 0, cls: s.cls || [] }, h: src.k === 'b' ? 1 : 0 });
      this.emit('shot', { x, y, k, p: src.p });
    }
    projectiles() {
      let dead = false;
      for (const a of this.proj) {
        const e = a.id && this.ents.get(a.id); if (e && !e.dead) [a.tx, a.ty] = this.mid(e);
        a.t += (SPEED[a.k] || 12) * DT / a.dist; a.x = a.sx + (a.tx - a.sx) * a.t; a.y = a.sy + (a.ty - a.sy) * a.t;
        if (a.t < 1) continue; dead = a.dead = true; const src = this.ents.get(a.src);
        if (a.s.area) {
          this.emit('impact', { x: a.tx, y: a.ty });
          this.around(a.tx, a.ty, a.s.area, u => { const d = hyp(u.x - a.tx, u.y - a.ty); if (d <= a.s.area && (u.p === a.p || this.foe(a.p, u.p))) this.hurt(u, a.s, a.p, src, 1 - .5 * d / a.s.area); });
          for (const b of this.blds) if (!b.dead && this.foe(a.p, b.p) && this.dist(b, a.tx, a.ty) < .4) this.hurt(b, a.s, a.p, src);
        } else if (e && !e.dead) this.hurt(e, a.s, a.p, src);
      }
      if (dead) this.proj = this.proj.filter(a => !a.dead);
    }
    hurt(e, s, p, src, f = 1) {
      if (e.dead || e.k === 's') return; if (src && src.buff > this.tick) f *= 1.4; const t = e.k === 'u' ? this.us(e.p, e.t) : this.bs(e.p, e.t), cls = e.k === 'u' ? t.cls : ['bld'];
      let dmg = Math.max(1, s.atk - (s.ty === 'p' ? t.pa : t.ma)); if (s.bonus) for (const k in s.bonus) if (cls.includes(k)) dmg += s.bonus[k];
      dmg = Math.max(1, dmg * f); e.hp -= dmg; const m = this.mid(e), P = this.players[e.p];
      if (e.k === 'b') e.hurt = this.tick;
      if (e.p !== p) {
        this.emit('hit', { x: e.k === 'b' && src ? (src.x + m[0]) / 2 : m[0], y: e.k === 'b' && src ? (src.y + m[1]) / 2 : m[1], p: e.p, k: s.cls && s.cls.includes('siege') ? 'siege' : s.ty, b: e.k === 'b' });
        if (e.k === 'b' || e.t === 'villager' || !(this.players[p] && this.players[p].wild)) { // raiding a camp is no alarm
          P.alert = { x: m[0], y: m[1], tick: this.tick }; if (this.tick - P.alertT > 200) this.emit('alert', { x: m[0], y: m[1], p: e.p, k: e.k === 'b' ? 'bld' : 'unit' }); P.alertT = this.tick;
        }
      }
      if (e.hp <= 0) return e.k === 'u' ? this.killU(e, p) : this.killB(e, p);
      if (e.k === 'u' && e.t !== 'train' && src && !src.dead && src.p !== e.p && !e.ord && !UNITS[e.t].heal && !UNITS[e.t].trade && !(e.hold && UNITS[src.t] && UNITS[src.t].rng) && UNITS[e.t].only !== 'b' && src.k === 'u') this.setOrd(e, { t: 'attack', id: src.id, auto: 1, hx: e.x, hy: e.y });
    }
    killU(u, p) { if (u.dead) return; if (u.t === 'hero') { const P = this.players[u.p]; P.heroAt = this.tick + ((P.perks || []).includes('oath') ? 25 : D.HERO_BACK) * 20; P.heroId = 0; this.emit('herodown', { x: u.x, y: u.y, p: u.p }); }
      if (p >= 0 && p !== u.p) this.learnXp(p, u.t === 'hero' ? 40 : u.t === 'wolf' ? 5 : u.t === 'villager' ? 3 : ['knight', 'dragoon', 'ram', 'catapult', 'cannon', 'guard', 'landship', 'repeater', 'train'].includes(u.t) ? 12 : 8, u.x, u.y);
      this.drop(u); if (u.on) getRails().wreck(this, u); this.players[u.p].stats.lost++; if (p >= 0 && p !== u.p) this.players[p].stats.kills++; this.emit('death', { t: u.t, x: u.x, y: u.y, p: u.p, f: u.f }); }
    killB(b, p) {
      if (b.dead) return; if (p >= 0 && p !== b.p) this.learnXp(p, BUILDINGS[b.t].wall ? 1 : 15, b.x, b.y); this.stampB(b, false); this.drop(b); if (BUILDINGS[b.t].works) this.uc = {}; while (b.gar && b.gar.length) this.leave(b, 0, true); if (p >= 0 && p !== b.p) this.players[p].stats.razed++;
      for (const q of b.queue) this.pay(b.p, this.costOf(q.k, q.id), 1);
      this.emit('collapse', { t: b.t, x: b.x, y: b.y, sz: b.sz, p: b.p }); if (b.t === 'wonder' && b.done) this.emit('wonderlost', { p: b.p }); if (b.t === 'fair' && b.openT != null) this.emit('fair', { k: 'lost', p: b.p, x: b.x + 3, y: b.y + 3 });
    }

    /* ---------- buildings ---------- */
    bld(b) {
      b.nbl = b.nb; b.nb = 0; if (!b.done) return; const B = this.bs(b.p, b.t);
      if (b.gar && b.gar.length) for (const u of b.gar) { const mx = this.us(u.p, u.t).hp; if (u.hp < mx) u.hp = Math.min(mx, u.hp + 1.5 * DT); }
      if (B.atk) {
        if (b.cd > 0) b.cd -= DT;
        else if ((this.tick + b.id) % 4 === 0) {
          const c = b.sz / 2; let e = null, bd = 1e9; const r = B.rng + c;
          this.around(b.x + c, b.y + c, r, u => { if (!this.foe(b.p, u.p)) return; let d = hyp(u.x - b.x - c, u.y - b.y - c); if (d > r) return; if (UNITS[u.t].cls.includes('siege')) d += 20; if (d < bd) { bd = d; e = u; } });
          if (e) { const n = b.gar ? Math.min(5, b.gar.reduce((k, u) => k + (u.t === 'villager' || UNITS[u.t].cls.includes('arc') ? 1 : 0), 0)) : 0; b.cd = B.cd / (1 + .6 * n); this.shoot(B.shell || 'arrow', b.x + c, b.y + c, e.x, e.y, b, B, e); }
        }
      }
      if (b.wonderT != null) { b.wonderT -= DT; if (b.wonderT <= 0 && !this.over) this.end(b.p, 'wonder'); }
      const q = b.queue[0]; if (!q) return;
      const P = this.players[b.p];
      if (q.k === 'u' && P.pop >= P.cap) { if (!q.nr || this.tick - q.nr > 400) { q.nr = this.tick; this.emit('noroom', { p: b.p }); } return; }
      q.left -= q.k === 'w' ? DT * b.gar.length * (P.disc.press ? D.DISC.press.books : 1) : DT; if (q.left > 0) return; b.queue.shift(); // books take as many hands as sit inside
      if (q.k === 'w') return getPeace().wrote(this, b.p, q.id, b);
      if (q.k === 't') return this.learn(b.p, q.id, b);
      if (q.id === 'train') { const u = getRails().launch(this, b); P.pop++; P.stats.trained++; return this.emit('trained', { t: 'train', x: u.x, y: u.y, p: b.p, id: u.id }); }
      const ry = b.rally, c = b.sz / 2, tx = ry ? ry.x : b.x + c + 1, ty = ry ? ry.y : b.y + b.sz + 4; let best = null, bd = 1e9;
      for (let j = -1; j <= b.sz; j++) for (let i = -1; i <= b.sz; i++) if (i < 0 || j < 0 || i === b.sz || j === b.sz) { const x = b.x + i + .5, y = b.y + j + .5; if (x < 0 || y < 0 || !this.free(x, y, b.p)) continue; const d = hyp(x - tx, y - ty) + this.rand() * .8; if (d < bd) { bd = d; best = [x, y]; } }
      if (!best) best = this.nearFree(b.x + c, b.y + c, b.p, 20) || [b.x + c, b.y + c];
      const u = this.addUnit(q.id, b.p, best[0], best[1]); P.pop++; P.stats.trained++; this.emit('trained', { t: q.id, x: u.x, y: u.y, p: b.p, id: u.id });
      if (q.id === 'trader' && q.to != null) {
        const target = getPeace().town(this, q.to);
        if (target) return this.cmd(b.p, { c: 'route', ids: [u.id], id: target.id });
      }
      if (ry) {
        const e = ry.id && this.ents.get(ry.id);
        if (e && u.t === 'villager' && (e.k === 'r' || (e.k === 'b' && e.t === 'farm' && e.p === b.p))) this.cmd(b.p, { c: 'gather', ids: [u.id], id: e.id });
        else if (e && u.t === 'villager' && e.k === 'b' && e.p === b.p && (!e.done || e.step != null)) this.cmd(b.p, { c: 'help', ids: [u.id], id: e.id });
        else if (e && u.t === 'villager' && (e.t === 'library' || BUILDINGS[e.t]?.desks) && e.p === b.p && this.cmd(b.p, { c: 'garrison', ids: [u.id], id: e.id }) === true) ; // straight to the books
        else if (!e && ry.id && u.t === 'villager' && ry.r) { const n = this.nearestNode(ry.r, ry.x, ry.y, 9, 0, b.p); if (n) this.cmd(b.p, { c: 'gather', ids: [u.id], id: n.id }); else this.cmd(b.p, { c: 'move', ids: [u.id], x: ry.x, y: ry.y }); }
        else this.cmd(b.p, { c: 'move', ids: [u.id], x: ry.x + this.rand() - .5, y: ry.y + this.rand() - .5 });
        if (e && e.k === 'r') ry.r = NODES[e.t].r;
      }
    }
    learn(p, id, b) {
      const P = this.players[p], T = TECHS[id], oldU = {}, oldB = {};
      for (const t in UNITS) oldU[t] = this.us(p, t).hp; for (const t in BUILDINGS) oldB[t] = this.bs(p, t).hp;
      P.techs[id] = true; this.uc = {};
      for (const u of this.units) if (u.p === p) u.hp += this.us(p, u.t).hp - oldU[u.t]; for (const b of this.blds) if (b.p === p && b.gar) for (const u of b.gar) u.hp += this.us(p, u.t).hp - oldU[u.t]; for (const t of this.units) if (t.p === p && t.on) for (const u of t.on) u.hp += this.us(p, u.t).hp - oldU[u.t];
      for (const c of this.blds) if (c.p === p) c.hp *= this.bs(p, c.t).hp / oldB[c.t];
      if (T.to) { P.age = T.to; this.emit('age', { age: T.to, p, x: b.x + b.sz / 2, y: b.y + b.sz / 2 }); } else this.emit('tech', { id, p, x: b.x + b.sz / 2, y: b.y + b.sz / 2 });
    }

    /* ---------- the tick ---------- */
    count() {
      for (const P of this.players) { P.pop = 0; P.cap = 0; }
      for (const u of this.units) if (!u.dead && u.t !== 'hero') this.players[u.p].pop += 1 + (u.on ? u.on.length : 0); // with everybody aboard a train
      for (const b of this.blds) if (b.done && !b.dead) { if (b.gar) this.players[b.p].pop += b.gar.length; if (BUILDINGS[b.t].pop) this.players[b.p].cap += BUILDINGS[b.t].pop + (b.t === 'house' && this.peace && this.players[b.p].disc.medicine ? 1 : 0) + (b.lv ? getHomes().room(b) : 0); if (b.stage) this.players[b.p].cap += getProjects().room(b); }
      for (const P of this.players) if (P.cap) P.cap = Math.min(this.most(P.p), P.cap + this.extra(P.p)); // nobody has room without a town
    }
    see() {
      for (const P of this.seers()) this.look(P.p, this.fogs[P.p]);
    }
    look(p, F) {
      const W = this.W, bit = 1 << p; if (this.revealed) { F.fill(2); for (const b of this.blds.concat(this.sites)) b.seen |= bit; return; }
      for (let i = 0; i < F.length; i++) if (F[i] === 2) F[i] = 1;
      const stamp = (cx, cy, r) => { const r2 = r * r, y0 = Math.max(0, Math.ceil(cy - r - .5)), y1 = Math.min(W - 1, Math.floor(cy + r - .5)); for (let y = y0; y <= y1; y++) { const dy = y + .5 - cy, w = Math.sqrt(Math.max(0, r2 - dy * dy)), x0 = Math.max(0, Math.ceil(cx - w - .5)), x1 = Math.min(W - 1, Math.floor(cx + w - .5)); F.fill(2, y * W + x0, Math.max(y * W + x0, y * W + x1 + 1)); } };
      for (const u of this.units) if (u.p === p && !u.dead) stamp(u.x, u.y, this.us(p, u.t).los);
      for (const b of this.blds) if (b.p === p && !b.dead) stamp(b.x + b.sz / 2, b.y + b.sz / 2, (b.done ? this.bs(p, b.t).los : 2) + b.sz / 2);
      for (const c of this.sites) if (!(c.seen & bit) && F[(c.y | 0) * W + (c.x | 0)] === 2) c.seen |= bit;
      for (const b of this.blds) if (!(b.seen & bit)) { out: for (let y = b.y; y < b.y + b.sz; y++) for (let x = b.x; x < b.x + b.sz; x++) if (F[y * W + x] === 2) { b.seen |= bit; break out; } }
    }
    separate() {
      const U = this.units; this.buckets();
      for (let i = 0; i < U.length; i++) {
        const a = U[i]; if (a.dead || a.st === 'work' || a.t === 'train') continue; const ra = UNITS[a.t].rad;
        this.around(a.x, a.y, 1.1, b => {
          if (b.id <= a.id || b.st === 'work' || b.t === 'train') return; const m = ra + UNITS[b.t].rad; let dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy); if (d >= m) return;
          if (a.t === 'villager' && b.t === 'villager' && a.st === 'walk' && b.st === 'walk') return;
          if (d < .01) { const t = (a.id * 2.4) % 6.28; dx = cos(t); dy = sin(t); d = 1; }
          const wa = a.p !== b.p ? .5 : a.st === 'attack' ? .1 : a.st === 'idle' ? .75 : .4, wb = a.p !== b.p ? .5 : b.st === 'attack' ? .1 : b.st === 'idle' ? .75 : .4, k = Math.min(.09, (m - Math.min(d, m)) * .45) / d;
          const ax = a.x - dx * k * wa, ay = a.y - dy * k * wa, bx = b.x + dx * k * wb, by = b.y + dy * k * wb;
          if (ax > 0 && ay > 0 && this.free(ax, ay, a.p)) { a.x = ax; a.y = ay; } if (bx > 0 && by > 0 && this.free(bx, by, b.p)) { b.x = bx; b.y = by; }
        });
      }
    }
    herd() {
      for (const n of this.animals || []) {
        if (n.dead) continue; n.px = n.x; n.py = n.y; if (n.n < n.max || (n.held && this.tick - n.held < 40)) continue;
        if (this.rand() < .004) { const a = this.rand() * 6.28, x = n.x + cos(a) * 1.4, y = n.y + sin(a) * 1.4; if (x > 1 && y > 1 && this.free(x, y, -1) && this.clear([n.x, n.y], [x, y], -1)) { n.tx = x; n.ty = y; } }
        const dx = n.tx - n.x, dy = n.ty - n.y, d = hyp(dx, dy); if (d > .05) { const k = Math.min(d, .5 * DT) / d; if (this.free(n.x + dx * k, n.y + dy * k, -1)) { n.x += dx * k; n.y += dy * k; n.f = atan2(dy, dx); } else { n.tx = n.x; n.ty = n.y; } }
      }
    }
    end(p, why) { this.over = { winner: p, why }; this.emit('over', { winner: p, why }); }
    raiders() {
      const w = this.wave, home = this.blds.find(b => b.p === 0 && b.t === 'tc' && !b.dead) || this.blds.find(b => b.p === 0 && !b.dead) || this.units.find(u => u.p === 0); if (!home || this.over) return;
      const [hx, hy] = this.mid(home), R = this.players[1], mine = this.units.filter(u => u.p === 1);
      if (w.n >= w.total) { if (!mine.length) { if (this.mission) { w.done = true; return; } return this.end(0, 'stand'); } }
      else if (this.tick >= w.at) {
        w.n++; w.at = this.tick + 110 * 20; const n = w.n; R.age = Math.min(4, 1 + (n / 3.5 | 0)); this.uc = {};
        if (n >= 5) R.techs.blades = R.techs.mail = true; if (n >= 8) R.techs.steel = R.techs.fletching = true; if (n >= 11) R.techs.veterans = R.techs.plate = true;
        const kinds = ['footman', 'footman', 'spearman']; if (n > 2) kinds.push('archer', 'skirmisher'); if (n > 4) kinds.push('scout', 'archer'); if (n > 6) kinds.push('knight', 'knight', 'ram'); if (n > 9) kinds.push('guard', 'knight', 'catapult');
        const worth = { scout: 1, ram: 3, knight: 2, catapult: 3, guard: 1.6 }, W = this.W, sides = n > 5 ? 2 : 1; let spot = null;
        for (let k = 0; k < sides; k++) {
          spot = this.rim(home, 1) || spot;
          if (!spot) continue; const ids = []; let pts = (2 + n * 1.6) * w.k / sides;
          while (pts > 0 && ids.length < 45) { const t = kinds[this.rand() * kinds.length | 0]; pts -= worth[t] || 1; const f = this.nearFree(spot[0] + this.rand() * 4 - 2, spot[1] + this.rand() * 4 - 2, 1); if (f) ids.push(this.addUnit(t, 1, f[0], f[1]).id); }
          this.cmd(1, { c: 'amove', ids, x: hx, y: hy }); this.reveal(spot[0], spot[1], 5.3); // scouts report where they come from
          this.emit('wave', { n, total: w.total, x: spot[0], y: spot[1], p: 1 });
        }
      }
      if (this.tick % 200 === 0) this.hunt(mine, 1);
    }
    rim(home, p) { // somewhere on the edge of the map with a way through to a town
      const W = this.W, [hx, hy] = this.mid(home);
      for (let i = 0; i < 30; i++) {
        const a = this.rand() * 6.283, f = this.nearFree(Math.max(1.5, Math.min(W - 2.5, W / 2 + cos(a) * W * .7)), Math.max(1.5, Math.min(W - 2.5, W / 2 + sin(a) * W * .7)), p, 8);
        if (!f || hyp(f[0] - hx, f[1] - hy) < 24) continue; const q = this.findPath(f[0], f[1], ...this.rect(home), REACH, p); if (i < 24 && q.part) continue; return f;
      }
      return null;
    }
    reveal(x, y, r, p = 0) {
      const W = this.W, F = this.fogs[p]; if (!F) return; for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(W - 1, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(W - 1, x + r); i++) if (hyp(i - x, j - y) <= r && !F[j * W + i]) F[j * W + i] = 1;
      for (const c of this.sites) if (hyp(c.x - x, c.y - y) <= r) c.seen |= 1 << p;
      for (const b of this.blds) if (this.dist(b, x, y) <= r) b.seen |= 1 << p;
    }
    hunt(list, p) { // idle raiders go for the nearest thing of yours
      for (const u of list) if (!u.ord) { let e = null, bd = 1e9; for (const l of [this.blds, this.units]) for (const c of l) if (c.p === 0 && !c.dead && !BUILDINGS[c.t]?.wall) { const d = this.dist(c, u.x, u.y); if (d < bd) { bd = d; e = c; } } if (e) { const m = this.mid(e), f = this.nearFree(m[0], m[1], p); if (f) this.give(u, { t: 'amove', x: f[0], y: f[1] }); } }
    }
    note(P) { // one line a minute for the chart on the end screen
      const g = P.stats.gathered; let v = 0, a = 0; for (const u of this.units) if (u.p === P.p) { if (u.t === 'villager') v++; else a++; }
      (P.hist = P.hist || []).push({ t: this.tick / 1200, v, a, s: Math.round((g.f + g.w + g.g + g.s) / 10 + P.stats.kills * 10 + P.stats.razed * 25 + (P.age - 1) * 100) });
    }
    judge() {
      for (const P of this.players) {
        if (P.out || P.raid || P.wild) continue; let ok = false;
        for (const u of this.units) if (u.p === P.p && !u.dead && (u.t !== 'train' || u.on.length)) { ok = true; break; }
        if (!ok) for (const b of this.blds) if (b.p === P.p && b.done && !b.dead && b.gar && b.gar.length) ok = true;
        if (!ok) for (const b of this.blds) if (b.p === P.p && b.done && !b.dead && b.t !== 'station' && BUILDINGS[b.t].trains) { const need = BUILDINGS[b.t].trains.some(t => (b.queue.length) || (UNITS[t].age <= P.age && this.afford(P.p, UNITS[t].cost))); if (need) { ok = true; break; } }
        if (ok && P.level && this.units.reduce((n, u) => n + (u.p === P.p && !u.dead ? 1 : 0), 0) < 6 && !this.blds.some(b => b.p === P.p && b.done && !b.dead && b.t !== 'station' && BUILDINGS[b.t].trains)) ok = false; // a rival with nothing left gives up, so nobody has to hunt the last villager
        if (!ok) { P.out = true; this.emit('defeat', { p: P.p }); for (const b of this.blds) if (b.p === P.p && !b.dead) this.killB(b, -1); for (const u of this.units) if (u.p === P.p && !u.dead) this.killU(u, -1); }
      }
      if (this.mission) return; // the mission decides
      const live = this.players.filter(P => !P.out && !P.wild); if (!this.over && this.players.filter(P => !P.wild).length > 1) { if (live.length <= 1) this.end(live.length ? live[0].p : -1, 'conquest'); else if (this.players[0].out && !this.players[0].level && this.seers().every(P => P.out)) this.end(live[0].p, 'conquest'); }
    }
    step() {
      this.tick++; this.pathWork = 0; this.pw = [0, 0, 0, 0, 0, 0]; this.pwMax = 12000 / (1 + this.players.length); // fair share of path finding for everyone
      for (const u of this.units) { u.px = u.x; u.py = u.y; }
      this.herd(); this.buckets();
      for (const u of this.units) if (!u.dead) this.unit(u);
      for (const b of this.blds) if (!b.dead) this.bld(b);
      this.projectiles(); this.flush(); this.separate(); this.count();
      if (this.tick % 5 === 0) { this.see(); if (this.sites.length) this.siteTick(); }
      if (this.tick % 20 === 10) this.heroTick(); if (this.tick % 20 === 15) getRails().run(this);
      if (this.tick % 20 === 0) { this.judge(); if (this.wave) this.raiders(); if (this.mission && !this.over) getCampaign().run(this); if (this.peace && !this.over) { getPeace().run(this); if (this.peace.council) getCouncil().run(this); } if (this.saga) getSaga().run(this); }
      if (this.tick % 1200 === 0) for (const P of this.players) if (!P.out && !P.wild) this.note(P);
      if (!this.over) { const A = getAI(); if (A) for (const P of this.players) if (P.level && !P.out && (this.tick + P.p * 3) % 10 === 0) A.think(this, P.p); }
    }

    /* ---------- saving ---------- */
    toJSON() {
      this.flush(); const o = {}; for (const k of ['map', 'size', 'seed', 'W', 'tick', 'nid', 'rng', 'over', 'revealed', 'starts', 'players', 'proj', 'wave', 'sites', 'mission', 'peace', 'saga']) o[k] = this[k];
      o.terr = Array.from(this.terr).join(''); o.fog = Array.from(this.fogs[0]).join(''); for (const P of this.seers()) if (P.p) (o.fogs = o.fogs || {})[P.p] = Array.from(this.fogs[P.p]).join('');
      if (this.roadV) { o.roads = []; this.road.forEach((v, i) => { if (v) o.roads.push(i, v); }); }
      if (this.railV) { o.rails = []; this.rail.forEach((v, i) => { if (v) o.rails.push(i, v); }); if (this.torn) o.torn = this.torn; }
      o.units = this.units.map(u => Object.assign({}, u, { path: null })); o.blds = this.blds;
      o.nodes = this.nodes.map(n => {
        if (NODES[n.t].animal) return n;
        const a = [n.id, n.t, n.x, n.y, n.n]; if (n.grove != null) a.push(n.grove);
        return a;
      }); return o;
    }
    static load(j) {
      if (typeof j === 'string') j = JSON.parse(j); else j = JSON.parse(JSON.stringify(j)); const s = new Sim();
      for (const k of ['map', 'size', 'seed', 'W', 'tick', 'nid', 'rng', 'over', 'revealed', 'starts', 'players', 'proj', 'wave', 'mission', 'peace', 'saga', 'units', 'blds']) s[k] = j[k];
      s.terr = Uint8Array.from(j.terr, Number); s.me = 0; s.fogs = [Uint8Array.from(j.fog, Number)]; for (const p in j.fogs || {}) s.fogs[p] = Uint8Array.from(j.fogs[p], Number); s.sites = j.sites || []; s.ents = new Map(); s.ev = []; s.grids(); const R = j.roads || []; for (let i = 0; i < R.length; i += 2) { s.road[R[i]] = R[i + 1]; s.roadV++; }
      const T = j.rails || []; for (let i = 0; i < T.length; i += 2) { s.rail[T[i]] = T[i + 1]; s.railV++; } if (j.torn) s.torn = j.torn;
      s.nodes = j.nodes.map(n => {
        if (!Array.isArray(n)) return n;
        const [id, t, x, y, a, grove] = n, i = y * s.W + x;
        s.block[i] = 1; s.nodeAt[i] = id;
        const node = { id, k: 'r', t, x, y, n: a, max: NODES[t].amt };
        if (grove != null) node.grove = grove;
        return node;
      });
      for (const b of s.blds) { s.stampB(b, true); if (BUILDINGS[b.t].gar && !b.gar) b.gar = []; } // libraries in older saves had no desks
      for (const l of [s.units, s.blds, s.nodes, s.sites]) for (const e of l) s.ents.set(e.id, e);
      s.dirty = true; s.flush(); if (s.saga === undefined) getSaga().recall(s); return s; // towns from before the story was written
    }
  }
  /* Two people share a world by running the same simulation. A saved copy forgets paths and caches, so when one side
     sends its world the sender takes the copy too: from then on both sides hold exactly the same thing. */
  Sim.prototype.adopt = function (j) { const me = this.me, ev = this.ev, s = Sim.load(j), A = getAI(); for (const k of Object.keys(this)) if (!(k in s)) delete this[k]; Object.assign(this, s); this.me = me; this.ev = ev; if (A && A.forget) A.forget(this); return this; };
  const word = new Float64Array(1), half = new Uint32Array(word.buffer);
  Sim.prototype.hash = function () { // two worlds with the same hash are, for all purposes, the same
    let h = 2166136261; const add = v => { word[0] = +v || 0; h = Math.imul(h ^ half[0], 16777619); h = Math.imul(h ^ half[1], 16777619); };
    // Moving a tree or reshaping a bank can change the map without changing the stores.
    if (this.peace) {
      for (const t of this.terr) add(t);
      for (const n of this.nodes) if (n.t === 'tree' && !n.dead) { add(n.id); add(n.x); add(n.y); add(n.n); if (n.grove != null) add(n.grove); }
    }
    // Voting, staffing and agreements matter before they change the players’ stores.
    if (this.peace?.council) {
      const str = JSON.stringify([this.peace.council, this.units.filter(u => u.ord?.t === 'civic').map(u => [u.id, u.ord.job, u.ord.id])]);
      for (let i = 0; i < str.length; i++) add(str.charCodeAt(i));
    }
    add(this.tick); add(this.rng); add(this.nid); for (const u of this.units) { add(u.id); add(u.x); add(u.y); add(u.hp); } for (const b of this.blds) { add(b.id); add(b.x); add(b.y); add(b.hp); add(b.prog); if (b.flip) add(-b.id); if (b.lv) add(b.lv); if (b.stage) { add(b.stage); add(b.step); } if (b.crates) add(b.crates); if (b.sea) add(b.sea); } for (const P of this.players) for (const r of D.RES) add(P.res[r]); return h >>> 0;
  };
  const SIM = { Sim, DT, load: Sim.load };
  if (inNode) module.exports = SIM; else root.SIM = SIM;
})(typeof window !== 'undefined' ? window : globalThis);
