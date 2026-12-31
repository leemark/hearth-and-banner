'use strict';
// Run: node test/sim.test.js   Headless checks of the core rules.
const assert = require('assert'), SIM = require('../js/sim.js'), D = require('../js/data.js');
const mk = (n = 1, o = {}) => { const s = new SIM.Sim(Object.assign({ map: 'green', size: 'small', seed: 7, players: Array.from({ length: n }, () => ({ people: 'thornwick' })) }, o)); return s; };
const run = (s, sec) => { for (let i = 0; i < sec * 20; i++) s.step(); };
const vils = s => s.units.filter(u => u.p === 0 && u.t === 'villager');
const T = {
  gathering() { const s = mk(), v = vils(s), tc = s.blds[0]; const w = s.players[0].res.w; for (const [k, i] of [['w', 0], ['f', 1], ['g', 2], ['s', 3]]) { const n = s.nearestNode(k, tc.x + 2, tc.y + 2, 30, 0, -1); assert(n, 'node ' + k); assert.strictEqual(s.cmd(0, { c: 'gather', ids: [v[i].id], id: n.id }), true); } run(s, 120); const g = s.players[0].stats.gathered; for (const k in g) assert(g[k] > 8, `gathered ${k}: ${g[k]}`); assert(s.players[0].res.w > w); },
  buildAndTrain() {
    const s = mk(1, { rich: true }), tc = s.blds[0], v = vils(s).map(u => u.id); let spot; for (let r = 5; r < 14 && !spot; r++) for (let i = -r; i < r && !spot; i++) if (s.canPlace(0, 'barracks', tc.x + i, tc.y + r)) spot = [tc.x + i, tc.y + r];
    assert.strictEqual(s.cmd(0, { c: 'build', ids: v, t: 'barracks', x: spot[0], y: spot[1] }), true); run(s, 45); const b = s.blds.find(b => b.t === 'barracks'); assert(b.done, 'barracks built');
    assert.strictEqual(s.cmd(0, { c: 'train', b: b.id, id: 'footman' }), true); run(s, 16); assert(s.units.some(u => u.t === 'footman'));
    assert.match(s.cmd(0, { c: 'train', b: b.id, id: 'spearman' }), /Village/); assert.match(s.cmd(0, { c: 'research', b: tc.id, id: 'age2' }), /Needs 2/);
  },
  turnBuildings() {
    const s = mk(2, { rich: true, mode: 'peace' }), tc = s.blds[0], ids = vils(s).map(u => u.id);
    const turn = (b, p = 0) => s.cmd(p, { c: 'turn', id: b.id });
    const plot = t => {
      for (let r = 4; r < 14; r++) for (let i = -r; i < r; i++) {
        const x = tc.x + i, y = tc.y + r;
        if (s.canPlace(0, t, x, y)) return { x, y };
      }
      assert.fail('No room for ' + t);
    };
    assert.strictEqual(s.cmd(0, { c: 'build', ids, t: 'barracks', flip: true, ...plot('barracks') }), true);
    const b = s.blds[s.blds.length - 1]; assert.strictEqual(b.flip, true);
    const workers = JSON.stringify(vils(s)), tiles = s.bldAt.slice(), blocked = s.block.slice();
    assert.strictEqual(turn(b), true); assert(!b.flip); assert(!b.done);
    assert.strictEqual(JSON.stringify(vils(s)), workers);
    assert.strictEqual(turn(b), true); run(s, 50); assert(b.done && b.flip);
    assert.deepStrictEqual(s.bldAt, tiles); assert.deepStrictEqual(s.block, blocked);
    assert.strictEqual(s.cmd(0, { c: 'train', b: tc.id, id: 'villager' }), true);
    assert.strictEqual(s.cmd(0, { c: 'rally', ids: [tc.id], x: tc.x + 5, y: tc.y + 5 }), true);
    const hash = s.hash(), before = JSON.stringify(tc), res = { ...s.players[0].res };
    assert.strictEqual(turn(tc), true); assert.notStrictEqual(s.hash(), hash);
    assert.strictEqual(JSON.stringify(tc), JSON.stringify({ ...JSON.parse(before), flip: true }));
    assert.deepStrictEqual(s.players[0].res, res);
    const saved = SIM.load(JSON.stringify(s)); assert.strictEqual(saved.hash(), s.hash());
    for (const x of [tc, b]) assert.strictEqual(saved.ents.get(x.id).flip, true);
    assert.strictEqual(turn(tc), true); assert.strictEqual(s.hash(), hash); assert.strictEqual(JSON.stringify(tc), before);
    for (const x of [vils(s)[0], s.blds[1], { id: -1 }]) assert.match(turn(x), /own buildings/);
    assert.match(turn(b, 1), /own buildings/); assert.strictEqual(b.flip, true);
    assert.strictEqual(s.cmd(0, { c: 'build', ids, t: 'palisade', flip: true, ...plot('palisade') }), true);
    const wall = s.blds[s.blds.length - 1]; assert(!wall.flip); assert.match(turn(wall), /line up/);
    s.killB(b, -1); assert.match(turn(b), /own buildings/);
    for (const t in D.BUILDINGS) assert.strictEqual(s.canTurn(t), !['palisade', 'wall', 'gate'].includes(t), t);
  },
  landscape() {
    const s = mk(1, { mode: 'peace', rich: true }), tc = s.blds[0], P = s.players[0];
    const n = s.nodes.find(n => n.t === 'tree' && s.fog[n.y * s.W + n.x]), extra = { c: 'land', x: n.x, y: n.y };
    assert.match(s.cmd(0, { ...extra, a: 'clear' }), /Terraced fields/);
    Object.assign(P.disc, { terraces: 1, botany: 1, steam: 1 }); s.uc = {};
    const first = s.nid, cost = { ...P.res };
    for (const a of ['clear', 'dig', 'fill', 'plant']) assert.strictEqual(s.cmd(0, { ...extra, a }), true);
    const again = SIM.load(JSON.stringify(s));
    assert.strictEqual(again.nodeAt[n.y * s.W + n.x], first); assert(again.ents.get(tc.id));
    assert.deepStrictEqual(again.players[0].res, { f: cost.f - 5, w: cost.w - 4, s: cost.s - 3, g: cost.g - 6 });
  },
  moveBuildings() {
    const peace = { mode: 'peace', rich: true, players: [{}, { human: true }] };
    const s = mk(2, peace), c = s.blds[0], [v] = vils(s);
    const move = (b, x, y, p = 0) => s.cmd(p, { c: 'relocate', id: b.id, x, y });
    const ok = v => assert.strictEqual(v, true);
    const place = (b, x, y) => {
      s.see();
      const before = JSON.parse(JSON.stringify(b)), hash = s.hash(), res = { ...s.players[b.p].res }, n = s.nid;
      ok(move(b, x, y, b.p)); assert.notStrictEqual(s.hash(), hash);
      assert.strictEqual(s.ents.get(b.id), b); assert.strictEqual(s.nid, n);
      assert.deepStrictEqual(JSON.parse(JSON.stringify(b)), { ...before, x, y });
      assert.deepStrictEqual(s.players[b.p].res, res);
      const copy = SIM.load(JSON.stringify(s));
      for (const k of ['block', 'gateP', 'bldAt', 'road', 'rail']) assert.deepStrictEqual(copy[k], s[k], k);
      assert.strictEqual(copy.hash(), s.hash());
    };
    for (const mode of ['conquest', 'stand']) {
      const w = mk(2, { mode }); assert.match(w.cmd(0, { c: 'relocate', id: w.blds[0].id, x: 7, y: 7 }), /peaceful/);
    }
    assert.match(move(c, 1, 1, 1), /own buildings/); assert.match(move(v, 1, 1), /own buildings/);
    assert.match(move({ id: -1 }, 7, 7), /own buildings/);
    assert.match(move(c, c.x, c.y), /new spot/);
    assert.match(move(c, 1, 1), /explored/);
    // A clear space, with known positions for every obstruction.
    for (const n of s.nodes) s.drop(n);
    s.flush(); s.terr.fill(1); s.block.fill(0); s.nodeAt.fill(0); s.sites = []; s.revealed = true;
    for (const b of s.blds) s.stampB(b, true);
    ok(s.cmd(0, { c: 'garrison', ids: [v.id], id: c.id })); run(s, 6); assert.equal(c.gar.length, 1);
    ok(s.cmd(0, { c: 'train', b: c.id, id: 'villager' })); run(s, 2);
    ok(s.cmd(0, { c: 'rally', ids: [c.id], x: c.x + 5, y: c.y + 5 })); ok(s.cmd(0, { c: 'turn', id: c.id }));
    c.hp -= 12; s.ev = []; place(c, 9, 9); place(c, 10, 9); // a shift of just one column
    assert(!s.bldAt[9 * s.W + 9]); assert(s.free(9, 9, 0)); assert(!s.free(10, 9, 0));
    assert.deepStrictEqual(s.ev.map(e => e.e), ['relocated', 'relocated']);
    assert(c.flip && c.queue[0].left && c.gar[0].id === v.id);
    const h = s.addBld('house', 0, 18, 8, true), g = s.addBld('garden', 0, 30, 8, true);
    h.lv = 2; h.grow = 7; place(g, 20, 8); assert(h.ch.includes('garden'));
    place(h, 18, 9); place(g, 30, 8); assert(!h.ch.includes('garden'));
    const gate = s.addBld('gate', 0, 18, 14, true), wall = s.addBld('wall', 0, 18, 16, true);
    const i = 14 * s.W + 19; s.road[i] = s.rail[i] = s.railV = s.roadV = 1;
    place(gate, 19, 14); assert.equal(s.gateP[i - 1], 0); assert.equal(s.block[i], 2); assert.equal(s.gateP[i], 1);
    assert.match(move(gate, 18, 16), /building/); assert.strictEqual(s.ents.get(wall.id), wall);
    place(gate, 20, 14); assert.equal(s.road[i], 1); assert.equal(s.rail[i], 1);
    const dock = s.addBld('dock', 0, 27, 27, true); dock.sea = 19; dock.want = 'w';
    assert.match(move(dock, 26, 27), /open water/);
    for (let y = 31; y < 37; y++) for (let x = 26; x < 30; x++) { s.terr[y * s.W + x] = 4; s.block[y * s.W + x] = 1; }
    place(dock, 26, 28);
    const build = s.addBld('mill', 0, 24, 14, false), other = s.addBld('farm', 1, 22, 20, true);
    const point = (x, y) => y * s.W + x;
    s.road[point(17, 20)] = 1; s.addNode('tree', 15, 20); s.flush();
    s.sites.push({ x: 30.5, y: 15.5, t: 'chest' }); s.addUnit('villager', 0, 27.5, 17.5);
    const state = JSON.stringify(s), grid = s.bldAt.slice(), mask = s.block.slice();
    assert.match(move(build, 8, 20), /Finish/); assert.match(move(other, 8, 20), /own/);
    for (const x of [NaN, '8', 4.5, 2 ** 32 + 8, -1, s.W, undefined]) assert.match(move(c, x, 20), /map/);
    for (const [x, y, why] of [[0, 11, /edge/], [15, 20, /Trees/], [17, 20, /road/], [19, 14, /Track/], [27, 17, /standing/], [30, 15, /site/], [22, 20, /building/], [26, 31, /water/]]) assert.match(move(wall, x, y), why);
    assert.strictEqual(state, JSON.stringify(s)); assert.deepStrictEqual(grid, s.bldAt); assert.deepStrictEqual(mask, s.block);
  },
  university() { // ideas for the whole town, two of them for peaceful games only
    const s = mk(1), P = s.players[0], at = { x: 1, y: 1, sz: 1 }, tc = s.blds[0], F = s.fogs[0], seen = () => { s.see(); return F.reduce((n, v) => n + (v === 2), 0); }; P.age = 5; s.uc = {};
    assert.match(s.lock(0, 't', 'lectures'), /peaceful/); assert(!s.techsAt(0, 'university').includes('lectures')); assert(s.techsAt(0, 'university').includes('cleanwater'));
    const cap = P.cap, saw = seen(); s.learn(0, 'cleanwater', at); s.count(); assert.strictEqual(P.cap, cap + 10); for (let i = 0; i < 30; i++) s.addBld('house', 0, 2, 2, true); s.count(); assert.strictEqual(P.cap, D.POP_MAX + 10); assert.strictEqual(s.most(1), D.POP_MAX);
    s.learn(0, 'optics', at); assert(seen() > saw, 'sees further'); assert.strictEqual(s.us(0, 'archer').los, D.UNITS.archer.los * 1.25); assert.strictEqual(s.bs(0, 'tc').los, Math.round(D.BUILDINGS.tc.los * 1.25));
    s.learn(0, 'schooling', at); assert.strictEqual(s.us(0, 'villager').time, D.UNITS.villager.time * .75); assert.strictEqual(s.cap(0), 14); const ff = s.farmFood(0), eat = s.eco(0, 'f'); s.learn(0, 'almanacs', at); assert(s.farmFood(0) > ff && s.eco(0, 'f') > eat);
    s.addBld('market', 0, 6, 2, true); P.res = { f: 500, w: 500, g: 500, s: 500 }; s.learn(0, 'measures', at); s.cmd(0, { c: 'trade', buy: 'f' }); assert.strictEqual(P.res.g, 395); s.cmd(0, { c: 'trade', sell: 'w' }); assert.strictEqual(P.res.g, 485);
    for (let p = 25; p <= 400; p++) { P.price.f = p; const buy = s.buyPrice(0, 'f'); P.price.f = Math.min(400, p + 4); assert(s.sellPrice(0, 'f') <= buy, 'no money from buying and selling at once, at ' + p); }
    const q = mk(1, { mode: 'peace' }), K = () => Object.fromEntries(require('../js/peace.js').sources(q, 0)); q.players[0].age = 5; assert.match(q.lock(0, 't', 'languages'), /lectures/); const was = K(); q.learn(0, 'lectures', at); assert.strictEqual(K()['Public lectures'], 5); assert.strictEqual(K().Discoveries, was.Discoveries); assert.strictEqual(q.lock(0, 't', 'languages'), null);
    const r = SIM.load(JSON.stringify(s)); r.count(); assert.strictEqual(r.players[0].cap, D.POP_MAX + 10, 'kept in a save'); assert(tc);
  },
  farm() { const s = mk(1, { rich: true }), tc = s.blds[0], v = vils(s); let spot; for (let r = 4; r < 14 && !spot; r++) for (let i = -r; i < r && !spot; i++) if (s.canPlace(0, 'farm', tc.x + i, tc.y + r)) spot = [tc.x + i, tc.y + r]; s.cmd(0, { c: 'build', ids: [v[0].id], t: 'farm', x: spot[0], y: spot[1] }); run(s, 90); assert(s.players[0].stats.gathered.f >= 10, 'farm food ' + s.players[0].stats.gathered.f); },
  combat() { const s = mk(2), c = s.starts[0]; const a = [], b = []; for (let i = 0; i < 6; i++) { a.push(s.addUnit('spearman', 0, c.x + 6 + i * .5, c.y + 6)); b.push(s.addUnit('knight', 1, c.x + 6 + i * .5, c.y + 9)); } s.cmd(0, { c: 'amove', ids: a.map(u => u.id), x: c.x + 8, y: c.y + 9 }); run(s, 40); assert(s.players[0].stats.kills >= 2, 'spears kill knights ' + s.players[0].stats.kills); },
  siegeAndConquest() { const s = mk(2), t = s.blds[1], ids = []; for (let i = 0; i < 6; i++) ids.push(s.addUnit('ram', 0, t.x - 4 + i * .3, t.y + 6).id); for (let i = 0; i < 16; i++) ids.push(s.addUnit('knight', 0, t.x - 4 + i * .3, t.y + 7).id); s.cmd(0, { c: 'attack', ids, id: t.id }); run(s, 60); assert(t.dead, 'town centre razed'); const k = ids.filter(i => s.ents.has(i)); s.cmd(0, { c: 'amove', ids: k, x: t.x + 2, y: t.y + 2 }); for (let i = 0; i < 40 && !s.over; i++) { const e = s.units.find(u => u.p === 1); if (e) s.cmd(0, { c: 'attack', ids: k, id: e.id }); run(s, 4); } assert(s.over && s.over.winner === 0, 'conquest'); },
  walls() { // a sealed ring keeps enemies out until they break it; gates open only for the owner
    const s = mk(2, { rich: true }); s.players[0].age = 2; const i = s.starts[0]; const g = s.addBld('gate', 0, i.x + 6, i.y + 1, true); assert(s.free(g.x, g.y, 0)); assert(!s.free(g.x, g.y, 1)); },
  saving() { const s = mk(2); vils(s).forEach((v, i) => { const n = s.nearestNode('w', v.x, v.y, 30, 0, -1); s.cmd(0, { c: 'gather', ids: [v.id], id: n.id }); }); run(s, 20); s.units.forEach(u => u.path = null); const t = SIM.load(JSON.stringify(s)); run(t, 60); assert(t.players[0].stats.gathered.w > 20); assert.strictEqual(t.nodes.length <= s.nodes.length, true); },
  techs() { const s = mk(1, { rich: true }); const u = vils(s)[0], hp = u.hp; s.cmd(0, { c: 'research', b: s.blds[0].id, id: 'cloth' }); run(s, 16); assert.strictEqual(u.hp, hp + 15); },
  troopTechs() { // every upgrade changes what it says it changes, and only for its own soldiers
    const s = mk(2), P = s.players[0]; for (const id in D.TECHS) for (const m of D.TECHS[id].fx || []) if (m.u) { const us = Object.keys(D.UNITS).filter(t => t === m.u || D.UNITS[t].cls.includes(m.u)); assert(us.length, id + ' helps somebody'); if (!m.vs) assert(us.every(t => typeof D.UNITS[t][m.k] === 'number'), id + ' ' + m.k); }
    const learn = (...l) => { for (const t of l) s.learn(0, t, { x: 1, y: 1, sz: 1 }); }, u = t => s.us(0, t), base = D.UNITS.spearman.bonus.cav;
    learn('pikes'); assert.strictEqual(u('spearman').bonus.cav, base + 8); assert.strictEqual(D.UNITS.spearman.bonus.cav, base, 'the shared table is untouched'); assert.strictEqual(s.us(1, 'spearman').bonus.cav, base); assert(!u('footman').bonus.cav);
    learn('counterweights', 'remedies', 'muster', 'barding', 'frames'); assert.strictEqual(u('catapult').bonus.bld, 65); assert.strictEqual(u('healer').heal, 4.5); assert(Math.abs(u('knight').time - 16) < 1e-9); assert.strictEqual(u('knight').ma, 3); assert.strictEqual(u('footman').ma, 0); assert.strictEqual(u('ram').hp, 247);
    P.age = 2; assert.match(s.lock(0, 't', 'masterwork'), /Crown/); P.age = 4; assert.match(s.lock(0, 't', 'masterwork'), /Tempered/); assert(!s.techsAt(0, 'smithy').includes('masterwork')); learn('blades', 'steel'); assert(s.techsAt(0, 'smithy').includes('masterwork'));
    const t = SIM.load(JSON.stringify(s)); assert.strictEqual(t.us(0, 'spearman').bonus.cav, base + 8, 'kept in a save');
    const v = mk(1); v.players[0].age = 4; for (const b in D.BUILDINGS) { const n = v.techsAt(0, b).length + (D.BUILDINGS[b].trains || b === 'market' ? 5 : 0); assert(n <= 12, b + ' has room for its buttons'); }
  },
  shelter() {
    const s = mk(1), v = vils(s), n = s.nearestNode('w', v[0].x, v[0].y, 30, 0, -1), tc = s.blds[0]; s.cmd(0, { c: 'gather', ids: v.map(u => u.id), id: n.id }); run(s, 5); const pop = s.players[0].pop;
    assert.strictEqual(s.cmd(0, { c: 'bell' }), true); run(s, 25); assert.strictEqual(tc.gar.length, 4); assert.strictEqual(s.players[0].pop, pop); assert(!s.over);
    const t = SIM.load(JSON.stringify(s)); assert.strictEqual(t.cmd(0, { c: 'bell' }), true); run(t, 30); assert.strictEqual(vils(t).length, 4); assert(vils(t).every(u => u.ord && u.ord.t === 'gather'), 'back to work');
    s.killB(tc, -1); assert.strictEqual(vils(s).length, 4, 'everyone gets out of a falling building');
  },
  healing() { const s = mk(1), c = s.starts[0], h = s.addUnit('healer', 0, c.x + 6, c.y + 6), f = s.addUnit('footman', 0, c.x + 8, c.y + 6); f.hp = 5; run(s, 20); assert.strictEqual(f.hp, s.us(0, 'footman').hp); assert(h); },
  patrolAndHold() {
    const s = mk(2), c = s.starts[0], f = s.addUnit('footman', 0, c.x + 6, c.y + 6); s.cmd(0, { c: 'patrol', ids: [f.id], x: c.x + 10, y: c.y + 6 }); run(s, 14); assert.strictEqual(f.ord.t, 'patrol');
    s.cmd(0, { c: 'hold', ids: [f.id], on: true }); const x = f.x, y = f.y; const e = s.addUnit('ram', 1, f.x + 3, f.y); e.hold = true; run(s, 3); assert(Math.hypot(f.x - x, f.y - y) < .6, 'holds its ground');
  },
  lastStand() {
    const s = mk(1, { mode: 'stand', level: 'easy' }); run(s, 305); assert.strictEqual(s.wave.n, 1); assert(s.units.some(u => u.p === 1), 'raiders arrive');
    const t = SIM.load(JSON.stringify(s)); assert.strictEqual(t.wave.n, 1); t.wave.n = 12; t.units.filter(u => u.p === 1).forEach(u => t.killU(u, 0)); run(t, 2); assert(t.over && t.over.winner === 0 && t.over.why === 'stand');
    const l = mk(1, { mode: 'stand', level: 'brutal' }); for (let i = 0; i < 20 * 60 * 20 && !l.over; i++) { l.step(); l.ev = []; } assert(l.over && l.over.winner === 1, 'an undefended town falls');
  },
  captain() {
    const s = mk(2), h = s.heroOf(0), c = s.starts[0]; assert(h && s.heroOf(1) && h.lv === 1); assert.match(s.cmd(0, { c: 'cast', id: h.id, a: 'strike' }), /level 2/);
    const f = s.addUnit('footman', 0, h.x + 1, h.y); s.step(); assert.strictEqual(s.cmd(0, { c: 'cast', id: h.id, a: 'cry' }), true); assert(f.buff > s.tick); assert.match(s.cmd(0, { c: 'cast', id: h.id, a: 'cry' }), /Not ready/);
    s.learnXp(0, 200, h.x, h.y); assert.strictEqual(h.lv, 3); const e = s.addUnit('knight', 1, h.x + 1.5, h.y); s.step(); const hp = e.hp; s.cmd(0, { c: 'cast', id: h.id, a: 'strike' }); assert(e.hp < hp && e.stun > s.tick); f.hp = 3; s.cmd(0, { c: 'cast', id: h.id, a: 'light' }); assert(f.hp > 30 || f.hp === s.us(0, 'footman').hp);
    s.killU(h, 1); assert.strictEqual(s.players[0].heroId, 0); s.killU(e, 0); run(s, 58); assert(!s.heroOf(0)); run(s, 5); const n = s.heroOf(0); assert(n && n.lv === 3, 'the Captain returns at the same level');
  },
  sites() {
    const s = mk(2), w = s.players.findIndex(P => P.wild); assert.strictEqual(w, 2); const got = t => s.sites.filter(c => c.t === t); for (const t of ['chest', 'camp', 'ruin', 'shrine']) assert(got(t).length, t);
    const h = s.heroOf(0), go = c => { for (const g of c.guard) { const u = s.ents.get(g); if (u) s.killU(u, 0); } h.x = c.x; h.y = c.y; h.ord = null; h.path = null; h.hx = c.x; h.hy = c.y; h.hp = 150; };
    const all = () => ['f', 'w', 'g', 's'].reduce((a, k) => a + s.players[0].res[k], 0); let a = all(); const ch = got('chest')[0]; go(ch); run(s, 1); assert(ch.done && ch.by === 0 && all() > a); a = all(); const ca = got('camp')[0]; go(ca); run(s, 1); assert(ca.done && all() >= a + 270);
    const ru = got('ruin')[0]; go(ru); run(s, 1); assert(!ru.done && ru.cap); run(s, 6); assert(ru.done); const sh = got('shrine')[0]; go(sh); run(s, 7); assert.strictEqual(sh.owner, 0); const g = s.players[0].res.g; run(s, 10); assert(s.players[0].res.g > g + 5);
    const t = SIM.load(JSON.stringify(s)); assert.strictEqual(t.sites.length, s.sites.length); assert(t.ents.get(sh.id) === t.sites.find(c => c.id === sh.id)); run(t, 5);
    const o = JSON.parse(JSON.stringify(mk(1))); delete o.sites; o.units = o.units.filter(u => u.t !== 'hero' && u.p === 0); o.players.length = 1; delete o.players[0].heroId; delete o.players[0].heroLv; delete o.players[0].heroAt; run(SIM.load(JSON.stringify(o)), 5);
  },
  wildsStayOut() { const s = mk(2); s.blds.filter(b => b.p === 1).slice().forEach(b => s.killB(b, 0)); s.units.filter(u => u.p === 1).slice().forEach(u => s.killU(u, 0)); run(s, 3); assert(s.over && s.over.winner === 0, 'the wilds do not keep a game going'); },
  easy() { // a peaceful village on Easy is left alone, and a rival Captain never outgrows yours
    const s = new SIM.Sim({ map: 'green', size: 'small', seed: 7919, level: 'easy', players: [{ people: 'thornwick', level: null, name: 'You' }, { people: 'eshar', level: 'easy', name: 'R' }] }), H = s.starts[0]; let near = 0;
    for (let i = 0; i < 20 * 60 * 16; i++) { s.step(); s.ev = []; if (i % 100 === 0) near = s.units.some(u => u.p === 1 && Math.hypot(u.x - H.x, u.y - H.y) < 10) ? near + 1 : near; }
    assert.strictEqual(near, 0, 'nobody comes near'); assert.strictEqual(s.players[1].heroLv, 1); assert(!s.players[1].ai.waveN);
    s.learnXp(0, 200); const h = s.heroOf(1); s.learnXp(1, 600, h.x, h.y); assert.strictEqual(h.lv, 3);
  },
  corners() { // a unit pressed against the corner of a blocked tile still finds its way out
    const s = mk(1, { tame: true }); let n = 0; for (let y = 6; y < s.W - 6 && n < 12; y++) for (let x = 6; x < s.W - 6 && n < 12; x++) if (s.free(x, y, 0) && !s.free(x, y + 1, 0) && s.free(x + 1, y + 1, 0) && s.free(x + 1, y, 0)) {
      const u = s.addUnit('footman', 0, x + .9007, y + .99999), f = s.nearFree(x + 8.5, y + 7.5, 0); if (!f || s.findPath(u.x, u.y, f[0], f[1], f[0], f[1], .5, 0).part) { s.killU(u, -1); continue; }
      n++; const x0 = u.x, y0 = u.y; s.cmd(0, { c: 'amove', ids: [u.id], x: f[0], y: f[1] }); run(s, 4); assert(Math.hypot(u.x - x0, u.y - y0) > 1.5, 'moved away from ' + x + ',' + y); s.killU(u, -1);
    } assert(n > 3); },
  enlightenment() { // the fifth age: how to reach it, what guns do, and what the new buildings research
    const s = mk(2, { rich: true }), P = s.players[0], tc = s.blds[0], c = s.starts[0]; P.age = 4; P.res = { f: 5000, w: 5000, g: 5000, s: 5000 };
    assert.match(s.cmd(0, { c: 'research', b: tc.id, id: 'age5' }), /Needs 2 different Crown Age/); const near = t => { for (let r = 4; r < 16; r++) for (let i = -r; i <= r; i++) for (const j of [-r, r]) if (s.canPlace(0, t, c.x + i, c.y + j)) return s.addBld(t, 0, c.x + i, c.y + j, true); };
    const uni = near('university'), fo = near('foundry'); assert.match(s.lock(0, 'u', 'musketeer'), /Enlightenment/); assert.match(s.lock(0, 'b', 'bastion'), /Enlightenment/);
    assert.strictEqual(s.cmd(0, { c: 'research', b: tc.id, id: 'age5' }), true); assert.strictEqual(s.cmd(0, { c: 'research', b: uni.id, id: 'surveying' }), true); assert.strictEqual(s.cmd(0, { c: 'research', b: fo.id, id: 'irontools' }), true); run(s, D.TECHS.age5.time + 2); assert.strictEqual(P.age, 5); assert(P.techs.surveying && P.techs.irontools);
    assert.strictEqual(s.cmd(0, { c: 'train', b: fo.id, id: 'cannon' }), true); run(s, D.UNITS.cannon.time + 2); const gun = s.units.find(u => u.t === 'cannon'); assert(gun, 'the foundry casts cannon');
    const hut = s.blds.find(b => b.p === 1), hp = hut.hp, k = {}; gun.x = hut.x - 5; gun.y = hut.y + 1; gun.path = null; const m = s.addUnit('musketeer', 0, hut.x - 3, hut.y + 1); s.cmd(0, { c: 'attack', ids: [gun.id, m.id], id: hut.id }); for (let i = 0; i < 300; i++) { s.step(); for (const e of s.ev) if (e.e === 'shot' && e.p === 0) k[e.k] = 1; s.ev = []; } assert(k.ball && k.bullet, 'both fired'); assert(hut.hp < hp - 200, 'and it hurt');
    assert.strictEqual(s.us(0, 'cannon').rng, D.UNITS.cannon.rng); P.techs.ballistics = 1; s.uc = {}; assert.strictEqual(s.us(0, 'cannon').rng, D.UNITS.cannon.rng + 1); assert.strictEqual(s.us(0, 'ram').rng, 0, 'rams stay at arm’s length');
  },
  lateIdeas() { // discoveries of the last age wait for it, and a save from before it existed carries on
    const P = require('../js/peace.js'), s = new SIM.Sim({ map: 'green', size: 'small', seed: 5, level: 'normal', mode: 'peace', players: [{ people: 'thornwick' }, { people: 'eshar', level: 'normal' }] }), me = s.players[0]; me.age = 4; for (const id in D.DISC) if (D.DISC[id].tier < 5) me.disc[id] = 1;
    me.study = { cur: 'golden', got: { golden: 100 }, spare: 0, plan: [] }; run(s, 2); assert.strictEqual(me.study.cur, null); assert(me.study.plan.includes('golden') && me.study.plan.includes('steam'), 'the aim is kept'); assert.match(P.lock(s, 0, 'method'), /Enlightenment/);
    me.age = 5; s.uc = {}; run(s, 2); assert(D.DISC[me.study.cur].tier === 5, 'and goes on in the new age'); for (const id of ['method', 'botany', 'press', 'freetrade', 'steam']) { assert.match(P.lock(s, 0, 'golden'), /^Needs/); me.disc[id] = 1; } s.uc = {}; assert.match(P.lock(s, 0, 'railways'), /Steam/); me.age = 6; for (const id of ['telegraph', 'steamships', 'manufacture', 'railways']) { assert.match(P.lock(s, 0, 'golden'), /^Needs/); assert.strictEqual(P.lock(s, 0, id), null); me.disc[id] = 1; } s.uc = {}; assert.strictEqual(P.lock(s, 0, 'golden'), null);
    const r = Object.fromEntries(P.sources(s, 0)); for (const t of ['university', 'coffee']) s.addBld(t, 0, t === 'coffee' ? 2 : 6, 2, true); const q = Object.fromEntries(P.sources(s, 0)); assert.strictEqual(q.University, 6); assert.strictEqual(q['Coffee houses'], 2); assert(!r.University);
    me.study = { cur: null, got: { golden: 199.9 }, spare: 0, plan: [] }; s.cmd(0, { c: 'study', id: 'golden' }); run(s, 5); assert(s.peace.won.golden != null || s.peace.won[P.GOALS[0].id] != null, 'the golden age still wins');
  },
  peace() { // neighbours never fight, routes pay both ways, study unlocks things, and it all survives a save
    const P = require('../js/peace.js'), D = require('../js/data.js');
    const s = new SIM.Sim({ map: 'green', size: 'small', seed: 5, level: 'normal', mode: 'peace', players: [{ people: 'thornwick', level: null, name: 'You' }, { people: 'eshar', level: 'normal', name: 'R' }] }), me = s.players[0];
    const tc = s.blds.find(b => b.p === 0 && b.t === 'tc'), th = s.blds.find(b => b.p === 1 && b.t === 'tc'), near = (t, b) => { const z = D.BUILDINGS[t].sz; for (let r = 3; r < 14; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r && s.canPlace(b.p, t, b.x + i, b.y + j)) return s.addBld(t, b.p, b.x + i, b.y + j, true); };
    assert(!s.foe(0, 1)); const f = s.addUnit('footman', 0, th.x - 1.5, th.y + 1.5), hp = th.hp; s.cmd(0, { c: 'attack', ids: [f.id], id: th.id }); run(s, 6); assert.strictEqual(th.hp, hp, 'a neighbour cannot be attacked');
    assert.notStrictEqual(s.lock(0, 'b', 'library'), null, 'libraries wait for writing'); assert.strictEqual(s.cmd(0, { c: 'study', id: 'writing' }), true); assert.strictEqual(me.study.cur, 'tally'); assert.deepStrictEqual(me.study.plan, ['writing']);
    me.age = 2; me.study.got.tally = D.DISC.tally.cost - .01; run(s, 3); assert(me.disc.tally != null); assert.strictEqual(me.study.cur, 'writing', 'the plan carries on');
    s.peace.met[1] = 1; const m = near('market', tc), u = s.addUnit('trader', 0, m.x - .5, m.y + 1.5), g = me.res.g; assert.strictEqual(s.cmd(0, { c: 'route', ids: [u.id], id: th.id }), true); run(s, 150); assert(s.peace.earned[0] > 0, 'a round trip pays'); assert(me.res.g > g); assert(P.friend(s, 0, 1) > 0);
    const h = near('house', tc), c = P.charmOf(s, h).length; near('garden', h); assert(P.charmOf(s, h).length >= c && P.charmOf(s, h).length > 0, 'a garden pleases a home');
    const t = SIM.load(JSON.stringify(s)); assert.strictEqual(JSON.stringify(t.peace), JSON.stringify(s.peace)); assert(t.players[0].disc.tally != null); run(t, 5); run(s, 5); assert.strictEqual(JSON.stringify(t.peace), JSON.stringify(s.peace), 'plays on the same after loading');
    s.peace.f['0-1'] = 100; run(s, 3); assert(s.peace.won.friends != null, 'alliances win'); assert(!s.over, 'and the game goes on');
  },
  library() { // villagers study inside, write books that last, and go back to work
    const P = require('../js/peace.js'), D = require('../js/data.js'), s = new SIM.Sim({ map: 'green', size: 'small', seed: 5, level: 'normal', mode: 'peace', tame: true, players: [{ people: 'thornwick', level: null, name: 'Ann' }, { people: 'eshar', level: null, name: 'Ben', human: true }] });
    const me = s.players[0], tc = s.blds.find(b => b.p === 0 && b.t === 'tc'); let lib = null; for (let r = 4; r < 14 && !lib; r++) for (let i = -r; i <= r && !lib; i++) for (let j = -r; j <= r && !lib; j++) if (s.canPlace(0, 'library', tc.x + i, tc.y + j)) lib = s.addBld('library', 0, tc.x + i, tc.y + j, true);
    for (let i = 0; i < 3; i++) s.addUnit('villager', 0, tc.x - .5, tc.y + i + .5); const V = s.units.filter(u => u.p === 0 && u.t === 'villager'), ids = V.map(u => u.id), n = s.nearestNode('w', tc.x, tc.y, 40, 0, 0);
    assert.strictEqual(V.length, 7); if (n) s.cmd(0, { c: 'gather', ids, id: n.id }); run(s, 2); const pop = me.pop, before = s.peace.rate[0], food = s.eco(0, 'f');
    assert.strictEqual(typeof s.cmd(0, { c: 'garrison', ids: [s.heroOf(0).id], id: lib.id }), 'string', 'only villagers study'); assert.strictEqual(typeof s.cmd(1, { c: 'write', b: lib.id, id: 'fields' }), 'string', 'not in somebody else’s library'); assert.strictEqual(typeof s.cmd(0, { c: 'write', b: lib.id, id: 'constructor' }), 'string');
    assert.strictEqual(s.cmd(0, { c: 'garrison', ids, id: lib.id }), true); assert.strictEqual(typeof s.cmd(0, { c: 'garrison', ids: [ids.find(i => s.ents.get(i).ord.t !== 'garrison')], id: lib.id }), 'string', 'the desks are spoken for'); run(s, 40);
    assert.strictEqual(lib.gar.length, 4); assert.strictEqual(me.pop, pop, 'scholars still count as people'); assert(Math.abs(s.peace.rate[0] - before - 4 * D.SCHOLAR) < .01, 'four scholars bring knowledge');
    assert.strictEqual(s.cmd(0, { c: 'bell' }), true); run(s, 1); s.cmd(0, { c: 'bell' }); assert.strictEqual(lib.gar.length, 4, 'the bell leaves scholars alone');
    me.res.g = 1000; assert.strictEqual(typeof s.cmd(0, { c: 'write', b: lib.id, id: 'copies' }), 'string', 'nothing to copy yet'); assert.strictEqual(s.cmd(0, { c: 'write', b: lib.id, id: 'fields' }), true); assert.strictEqual(me.res.g, 940); assert.strictEqual(typeof s.cmd(0, { c: 'write', b: lib.id, id: 'fields' }), 'string', 'once is enough');
    run(s, 60); assert(Math.abs(s.peace.rate[0] - before) < .3, 'writers do not study'); const t = SIM.load(JSON.stringify(s)), t2 = SIM.load(JSON.stringify(s)); for (const x of [s, t, t2]) { run(x, 61); assert(x.players[0].books.fields, 'written in two minutes'); assert(Math.abs(x.eco(0, 'f') / food - 1.1) < 1e-9, 'and food comes faster'); } assert.strictEqual(JSON.stringify(t.toJSON()), JSON.stringify(t2.toJSON()), 'the same in two browsers');
    s.peace.met[1] = 1; const f = P.friend(s, 0, 1); assert.strictEqual(s.cmd(0, { c: 'write', b: lib.id, id: 'copies' }), true); run(s, 61); assert.strictEqual(P.friend(s, 0, 1), f + 5); assert.strictEqual(P.bookLock(s, 0, 'copies'), null, 'copies can be sent again');
    s.cmd(0, { c: 'write', b: lib.id, id: 'crafts' }); assert.strictEqual(s.cmd(0, { c: 'ungarrison', b: lib.id }), true); const left = lib.queue[0].left; run(s, 5); assert.strictEqual(lib.queue[0].left, left, 'nobody writes, nothing happens'); assert(!n || s.units.filter(u => u.t === 'villager' && u.p === 0 && u.ord && u.ord.t === 'gather').length >= 6, 'back to work');
    const g = me.res.g; s.cmd(0, { c: 'cancel', b: lib.id, i: 0 }); assert(me.res.g >= g + 80, 'gold back');
    s.cmd(0, { c: 'rally', ids: [tc.id], x: lib.x, y: lib.y, id: lib.id }); me.res.f = 500; s.cmd(0, { c: 'train', b: tc.id, id: 'villager' }); run(s, 40); assert.strictEqual(lib.gar.length, 1, 'a gather point on the library makes scholars');
    const old = s.toJSON(), o = JSON.parse(JSON.stringify(old)); delete o.blds.find(b => b.t === 'library').gar; delete o.players[0].books; const w = SIM.load(o); assert.deepStrictEqual(w.ents.get(lib.id).gar, []); run(w, 3);
    s.killB(lib, -1); assert(s.units.filter(u => u.p === 0 && u.t === 'villager').length === 8, 'nobody is lost with the building');
  },
  homes() { // houses near comforts, on a road that leads somewhere, grow in two steps; roads are laid, taken up and built over
    const H = require('../js/homes.js'), P = require('../js/peace.js'), s = new SIM.Sim({ map: 'green', size: 'small', seed: 5, level: 'normal', mode: 'peace', tame: true, revealed: true, players: [{ people: 'thornwick', level: null }, { people: 'eshar', level: 'normal' }] }), me = s.players[0];
    for (const n of s.nodes.slice()) s.drop(n); s.flush(); for (const u of s.units.slice()) if (u.p === 1) s.drop(u); s.flush(); const tc = s.blds.find(b => b.p === 0), dx = tc.x < s.W / 2 ? 1 : -1, X = tc.x + dx * 10, Y = Math.max(6, Math.min(s.W - 12, tc.y)), put = (t, i, j) => { s.terr.fill(0, (Y + j) * s.W + X + i, (Y + j) * s.W + X + i + 4); assert(s.canPlace(0, t, X + i, Y + j), t + ' fits'); return s.addBld(t, 0, X + i, Y + j, true); };
    for (let y = tc.y - 2; y < tc.y + 8; y++) for (let x = Math.min(tc.x, X) - 1; x < Math.max(tc.x, X) + 9; x++) { s.terr[y * s.W + x] = 0; if (!s.bldAt[y * s.W + x]) s.block[y * s.W + x] = 0; }
    const h = put('house', 0, 0); me.res = { f: 5000, w: 500, g: 5000, s: 0 }; me.age = 3; run(s, 6); assert(!h.grow && !h.lv, 'nothing near, nothing grows'); assert.strictEqual(typeof s.cmd(0, { c: 'grow', ids: [h.id] }), 'string');
    put('garden', 3, 0); put('fountain', 0, 4); put('mill', 4, 4); assert.strictEqual(P.charmOf(s, h).length, 2); const bad = () => H.needs(s, h).list.filter(n => !n.ok).length; assert.strictEqual(bad(), 2, 'a road and cloth are missing');
    assert.strictEqual(s.cmd(0, { c: 'road', x: h.x - 1, y: h.y + 2, x2: h.x + 1, y2: h.y + 2 }), true); assert.strictEqual(me.res.w, 500 - 3 * D.ROAD.cost.w); assert.strictEqual(H.beside(s, h, H.linked(s, 0)), 1, 'a road that leads nowhere');
    assert.strictEqual(s.cmd(0, { c: 'road', x: h.x - 1, y: h.y + 2, x2: h.x + 1, y2: h.y + 2 }), true); assert(!s.road.some(Boolean), 'drawing along it takes it up'); assert.strictEqual(s.cmd(0, { c: 'lane', ids: [h.id] }), true); assert.strictEqual(H.beside(s, h, H.linked(s, 0)), 2, 'a lane finds the town centre'); assert.strictEqual(typeof s.cmd(0, { c: 'lane', ids: [h.id] }), 'string');
    assert.strictEqual(typeof s.cmd(1, { c: 'grow', ids: [h.id] }), 'string', 'not somebody else’s home'); put('market', -4, 4); s.cmd(0, { c: 'stay', on: true }); run(s, 12); assert(!h.grow && !h.lv, 'homes wait when asked'); const cap = me.cap, f = me.res.f;
    s.cmd(0, { c: 'stay', on: false }); run(s, 6); assert(h.grow > 0, 'and go on by themselves'); assert.strictEqual(me.res.f, f - D.HOMES[2].cost.f); run(s, D.HOMES[2].time + 1); assert.strictEqual(h.lv, 2); assert.strictEqual(h.grow, undefined); assert.strictEqual(me.cap, cap + 2);
    assert(P.charmOf(s, h).length >= 3); assert(H.needs(s, h).list.some(n => /Books/.test(n.t) && !n.ok)); put('library', 7, 0); put('chapel', 3, -4); s.cmd(0, { c: 'stay', on: true }); me.res.g = 10; run(s, 6); assert.strictEqual(s.cmd(0, { c: 'grow', ids: [h.id] }), 'Not enough gold'); me.res.g = 5000; const know = () => s.peace.rate[0];
    assert.strictEqual(s.cmd(0, { c: 'grow', ids: [h.id] }), true); const t = SIM.load(JSON.stringify(s)), t2 = SIM.load(JSON.stringify(s)); assert.deepStrictEqual([...t.road], [...s.road], 'roads are saved'); for (const w of [s, t, t2]) run(w, 40); assert.strictEqual(h.lv, 3); assert.strictEqual(t.ents.get(h.id).lv, 3); assert.strictEqual(t.hash(), t2.hash(), 'and play on the same'); assert(know() > 0); assert.strictEqual(H.needs(s, h), null);
    const i = [...s.road].findIndex(v => v === 1), x = i % s.W, y = (i - x) / s.W; s.addBld('house', 0, x, y, false); assert.strictEqual(s.road[i], 0, 'a building replaces the road under it');
    const o = JSON.parse(JSON.stringify(s)); delete o.roads; for (const b of o.blds) { delete b.lv; } const w = SIM.load(o); run(w, 6); assert(!w.road.some(Boolean), 'saves from before roads open'); const c = mk(2); assert.strictEqual(c.cmd(0, { c: 'road', x: 1, y: 1, x2: 3, y2: 1 }), 'Only in peaceful games');
  },
  front() { // the town behind the opening screen stands on every land, and goes on by itself
    const F = require('../js/front.js'); for (const map in D.MAPS) {
      const { sim: s, home } = F.stage(map), has = t => s.blds.some(b => b.t === t); assert.strictEqual(s.map, map); assert(s.blds.length > 50, map + ' has a whole town'); assert(has('tc') && has('market') && has('cathedral'), map + ' has its middle');
      assert(home.x > 30 && home.y > 30 && home.x < s.W - 30 && home.y < s.W - 30, 'far from the edge of the map'); run(s, 60); assert(!s.over); assert(s.units.some(u => u.st === 'work'), map + ' has people at work');
    }
  },
  fine() { // bought with gold alone, dearer each time, and none of it helps toward the next age
    const P = require('../js/peace.js'), H = require('../js/homes.js'), s = new SIM.Sim({ map: 'green', size: 'small', seed: 5, level: 'normal', mode: 'peace', tame: true, revealed: true, players: [{ people: 'thornwick', level: null }, { people: 'eshar', level: 'normal' }] }), me = s.players[0], tc = s.blds.find(b => b.p === 0), v = vils(s).map(u => u.id);
    const spot = t => { for (let r = 3; r < 40; r++) for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) if (Math.max(Math.abs(x), Math.abs(y)) === r && s.canPlace(0, t, tc.x + x, tc.y + y)) return [tc.x + x, tc.y + y]; }, build = t => { const [x, y] = spot(t); return s.cmd(0, { c: 'build', ids: v, t, x, y }); }, raise = t => { assert.strictEqual(build(t), true, t); const b = s.blds[s.blds.length - 1]; for (let i = 0; i < 4000 && !b.done; i++) s.step(); assert(b.done, t); return b; };
    me.res = { f: 0, w: 0, g: 499, s: 0 }; assert.match(build('square'), /Guilds/); me.age = 6; for (const d in D.DISC) if (d !== 'golden') me.disc[d] = 1; s.uc = {}; assert.strictEqual(build('square'), 'Not enough gold'); me.res.g = 500; assert.strictEqual(build('square'), true); assert.strictEqual(me.res.g, 0);
    const a = s.blds[s.blds.length - 1]; assert.strictEqual(s.costOf('b', 'square', 0).g, 750); assert.strictEqual(s.costOf('b', 'square', 1).g, 500); me.res.g = 750; assert.strictEqual(build('square'), true); const b = s.blds[s.blds.length - 1]; s.cmd(0, { c: 'stop', ids: v }); s.cmd(0, { c: 'delete', ids: [b.id] }); assert(Math.abs(me.res.g - 750) < 5, 'what was paid comes back'); s.flush();
    assert(s.free(a.x + 1, a.y + 1, 0), 'people walk across a square'); assert(H.canRoad(s, 0, a.x + 1, a.y + 1), 'and so does a road'); assert(!H.canRoad(s, 1, a.x + 1, a.y + 1)); s.cmd(0, { c: 'help', ids: v, id: a.id }); for (let i = 0; i < 2000 && !a.done; i++) s.step(); assert(a.done);
    assert.match(s.cmd(0, { c: 'fireworks' }), /Palace/); me.res.g = 1e6; const room = s.most(0), know = P.sources(s, 0).find(l => l[0] === 'Fine places'), goal = P.GOALS.find(g => g.id === 'beauty'); assert(!know); assert.deepStrictEqual(goal.now(s, 0), [1, 9]);
    for (const t of D.FINE_MENU) if (t !== 'square') raise(t); run(s, 2); assert(s.peace.won.beauty, 'every kind wins'); assert.strictEqual(s.most(0), room + 20); assert.strictEqual(P.sources(s, 0).find(l => l[0] === 'Fine places')[1], 11); assert.strictEqual(P.fineFame(s, 0), D.FINE_MENU.reduce((n, t) => n + D.BUILDINGS[t].fine, 0)); raise('bandstand'); assert.strictEqual(P.sources(s, 0).find(l => l[0] === 'Fine places')[1], 11, 'an effect counts once'); assert.match(s.lock(0, 'b', 'palace'), /already/);
    for (const g of [3, 4, 5, 6]) { me.age = g; assert.strictEqual(s.ageReq(0), 0, 'gold does not buy the next age'); } me.age = 6; const g0 = me.res.g, f0 = s.peace.fame[0]; assert.strictEqual(s.cmd(0, { c: 'fireworks' }), true); assert.strictEqual(me.res.g, g0 - P.showCost(s, 0).g); assert(s.peace.fame[0] >= f0 + D.SHOW.fame && s.peace.sky[0] > s.tick); assert.match(s.cmd(0, { c: 'fireworks' }), /not ready/);
    const l1 = SIM.load(JSON.stringify(s)), l2 = SIM.load(JSON.stringify(s)); run(l1, 20); run(l2, 20); assert.strictEqual(l1.hash(), l2.hash()); assert.match(l1.cmd(0, { c: 'fireworks' }), /not ready/); const w = mk(2); assert.strictEqual(w.cmd(0, { c: 'fireworks' }), 'Only in peaceful games'); assert.strictEqual(w.lock(0, 'b', 'palace'), 'Only in peaceful games');
  },
  projects() { // four stages, each paid for and built by villagers; a harbour wants a shore; feast days eat food
    const J = require('../js/projects.js'), P = require('../js/peace.js'), s = new SIM.Sim({ map: 'green', size: 'small', seed: 5, level: 'normal', mode: 'peace', tame: true, revealed: true, players: [{ people: 'thornwick', level: null }, { people: 'eshar', level: 'normal' }] }), me = s.players[0], tc = s.blds.find(b => b.p === 0);
    me.res = { f: 90000, w: 20000, g: 20000, s: 20000 }; const v = vils(s).map(u => u.id), spots = t => { const L = []; for (let y = 1; y < s.W; y++) for (let x = 1; x < s.W; x++) if (s.canPlace(0, t, x, y)) L.push([Math.hypot(x - tc.x, y - tc.y), x, y]); return L.sort((a, b) => a[0] - b[0]); };
    assert.match(s.lock(0, 'b', 'cathedral'), /Kingdom|Sculpture/); me.age = 3; for (const d in D.DISC) if (D.DISC[d].tier < 4) me.disc[d] = 1; s.uc = {}; assert.strictEqual(s.lock(0, 'b', 'cathedral'), null);
    const [, x, y] = spots('cathedral')[0], f = me.res.f; assert.strictEqual(s.cmd(0, { c: 'build', ids: v, t: 'cathedral', x, y }), true); assert.strictEqual(me.res.f, f - 1200); assert.match(s.lock(0, 'b', 'cathedral'), /already/); const b = s.blds.find(b => b.t === 'cathedral'), give = o => s.cmd(0, Object.assign({ b: b.id }, o)), go = sec => { for (let i = 0; i < sec * 20 && (!b.done || b.step != null); i++) s.step(); };
    assert.match(give({ c: 'stage' }), /first stage/); go(200); assert(b.done && b.stage === 1, 'the foundation is the first stage'); assert(P.charmOf(s, { p: 0, x: b.x - 2, y: b.y, sz: 2 }).includes('art')); assert.match(s.cmd(0, { c: 'help', ids: v, id: b.id }), /next stage/);
    assert.match(s.cmd(1, { c: 'stage', b: b.id }), /your great/); s.cmd(0, { c: 'stop', ids: v }); const e = me.res.f; assert.strictEqual(give({ c: 'stage' }), true); assert.strictEqual(me.res.f, e - 3000); assert.match(give({ c: 'stage' }), /working/); run(s, 10); assert.strictEqual(b.step, 0, 'nothing happens without builders');
    assert.strictEqual(s.cmd(0, { c: 'help', ids: v, id: b.id }), true); run(s, 20); assert(b.step > 0); const a1 = SIM.load(JSON.stringify(s)), a2 = SIM.load(JSON.stringify(s)); run(a1, 90); run(a2, 90); assert.strictEqual(a1.hash(), a2.hash()); assert.strictEqual(a1.ents.get(b.id).stage, 2, 'a save goes on building'); go(200); assert.strictEqual(b.stage, 2);
    assert.match(give({ c: 'stage' }), /Crown/); me.age = 4; assert.match(give({ c: 'feast' }), /Finish/); const far = { p: 0, x: b.x > s.W / 2 ? 2 : s.W - 4, y: 2, sz: 2 }; assert(!P.charmOf(s, far).includes('bells')); for (const n of [3, 4]) { assert.strictEqual(give({ c: 'stage' }), true); s.cmd(0, { c: 'help', ids: v, id: b.id }); go(300); assert.strictEqual(b.stage, n); }
    assert(P.charmOf(s, far).includes('bells'), 'bells are heard everywhere'); assert.match(give({ c: 'stage' }), /finished/); assert.strictEqual(P.GOALS.find(g => g.id === 'works').now(s, 0)[0], 1); assert(s.fx(0).some(m => m.warm === 1.2));
    const food = me.res.f, fame = s.peace.fame[0]; assert.strictEqual(give({ c: 'feast' }), true); assert.strictEqual(me.res.f, food - J.feastCost(s, 0).f); assert(s.peace.fame[0] >= fame + D.FEAST.fame && s.peace.fest[0] > s.tick); assert.match(give({ c: 'feast' }), /full/);
    // the shore, and room for more people
    assert.strictEqual(s.cmd(0, { c: 'build', ids: v, t: 'harbour', x: spots('wonder')[0][1], y: spots('wonder')[0][2] }), 'It has to stand beside open water'); const H = spots('harbour')[0]; assert(H, 'there is a shore'); assert(J.shore(s, H[1], H[2], 5) >= 0);
    const cap = me.cap, G = spots('watergarden')[0], w = s.addBld('watergarden', 0, G[1], G[2], false); s.finish(w); for (const n of [2, 3]) { assert.strictEqual(s.cmd(0, { c: 'stage', b: w.id }), true); J.work(s, w, 1e4); assert.strictEqual(w.stage, n); } assert.strictEqual(me.cap, Math.min(D.POP_MAX, cap + 10));
    const c = mk(2); assert.strictEqual(c.cmd(0, { c: 'stage', b: 1 }), 'Only in peaceful games'); assert.match(c.lock(0, 'b', 'harbour'), /peaceful/);
  },
  cheats() {
    const s = mk(2), P = s.players[0], was = Object.assign({}, P.res), foe = Object.assign({}, s.players[1].res);
    assert.strictEqual(s.cmd(0, { c: 'cheat', r: 'g' }), true); assert.deepStrictEqual(P.res, Object.assign({}, was, { g: was.g + D.CHEAT })); assert.strictEqual(s.cmd(0, { c: 'cheat' }), true); for (const r of D.RES) assert.strictEqual(P.res[r], was[r] + D.CHEAT * (r === 'g' ? 2 : 1));
    assert.deepStrictEqual(s.players[1].res, foe, 'rivals get nothing'); assert.strictEqual(P.stats.gathered.g, 0); assert.strictEqual(typeof s.cmd(0, { c: 'cheat', r: 'x' }), 'string');
    const all = [require('../js/campaign.js').create({ id: 'embers', level: 'normal' })]; for (const mode of ['peace', 'stand']) all.push(new SIM.Sim({ map: 'green', size: 'small', seed: 5, mode, players: [{}, { level: 'easy' }] }));
    for (const x of all) { const Q = x.players[0], g = Q.res.g; assert.strictEqual(x.cmd(0, { c: 'cheat' }), true); assert.strictEqual(Q.res.g, g + D.CHEAT); assert.strictEqual(Q.stats.gathered.g, 0); if (x.peace) assert(!x.peace.earned[0], 'not trade'); }
  },
  campaign() {
    const C = require('../js/campaign.js');
    for (const M of C.MISSIONS) for (const level of ['easy', 'normal', 'hard']) {
      const s = C.create({ id: M.id, level, lv: 3, xp: 200, perks: ['cloak', 'purse', 'company'] }), h = s.heroOf(0); assert(h && h.lv <= M.cap, M.id); assert.strictEqual(s.us(0, 'hero').hp, 150 + 30 * (h.lv - 1) + 60);
      run(s, 3); assert(!s.over, M.id + ' does not end at once'); const g = C.goals(s); assert(g.length >= 2 && g.every(q => q.t)); for (const q of M.goals) if (q.at) q.at(s);
      const t = SIM.load(JSON.stringify(s)); assert.strictEqual(t.mission.id, M.id); run(t, 2); assert(!t.over);
      if (M.id === 'road') assert.strictEqual(s.mission.v.camps.length, 4); if (M.id === 'fires') assert.strictEqual(s.sites.filter(c => c.t === 'shrine').length, 3); if (M.id === 'keep') assert.strictEqual(s.mission.v.towers.length, 4);
    }
    for (const id of ['embers', 'pass', 'keep']) { const s = C.create({ id, level: 'normal' }); s.units.slice().forEach(u => u.p === 0 && s.killU(u, 1)); s.blds.slice().forEach(b => b.p === 0 && s.killB(b, 1)); run(s, 3); assert(s.over && s.over.winner === 1 && s.mission.text, id + ' can be lost'); }
    const s = C.create({ id: 'embers', level: 'normal' }), c = s.ents.get(s.mission.v.site), f = s.addUnit('footman', 1, c.x, c.y); s.step(); run(s, 2); assert(!c.done, 'raiders never take the goal camp'); void f;
  },
};
let bad = 0; const only = process.argv.slice(2), skip = only[0] === 'not' && only.splice(0); // names to run, or: not name name
for (const k in T) { if (skip ? skip.includes(k) : only.length && !only.includes(k)) continue; try { T[k](); console.log('ok   ' + k); } catch (e) { bad++; console.log('FAIL ' + k + ': ' + e.message + '\n' + (e.code === 'ERR_ASSERTION' ? '' : e.stack)); } } process.exit(bad ? 1 : 0);
