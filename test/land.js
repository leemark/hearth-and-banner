'use strict';
// node test/land.js — the same landscape from either seat, including old worlds and the film.
const assert = require('node:assert/strict'), SIM = require('../js/sim.js'), D = require('../js/data.js');
const LAND = require('../js/land.js'), SAGA = require('../js/saga.js'), PROJECTS = require('../js/projects.js');
function plain() {
  const s = new SIM.Sim({ map: 'green', size: 'small', seed: 7, mode: 'peace', tame: true, rich: true, players: [{}, { human: true }] });
  for (const e of [...s.nodes, ...s.blds, ...s.units]) s.drop(e);
  s.flush(); s.terr.fill(1); s.grids(); s.revealed = true;
  for (const p of [0, 1]) {
    const x = p ? 50 : 5;
    s.addBld('tc', p, x, 5, true); s.addUnit('villager', p, x + .5, 10.5);
    s.players[p].disc = { terraces: true, botany: true, steam: true };
  }
  s.count(); s.see(); SAGA.begin(s); s.ev = [];
  return s;
}
const order = (a, x, y, x2, y2, id) => ({ c: 'land', a, x, y, x2, y2, id });
const doIt = (s, p, ...args) => {
  const o = order(...args), { no, tiles, expected } = LAND.plan(s, p, o);
  assert.equal(no, null, no); assert(tiles.length && expected);
  const hash = s.hash();
  assert.equal(s.cmd(p, { ...o, expected }), true);
  assert.deepEqual(s.ev.at(-1), { e: 'landscaped', a: o.a, p, tiles, start: o.y * s.W + o.x });
  assert.notEqual(s.hash(), hash); return tiles;
};
function reject(s, p, why, ...args) {
  const before = JSON.stringify(s), ev = s.ev.length;
  assert.match(s.cmd(p, order(...args)), why);
  assert(JSON.stringify(s) === before && s.ev.length === ev, 'No partial change or payment on refusal');
}
function reload(s) {
  const v = SIM.load(JSON.stringify(s));
  assert.equal(v.hash(), s.hash());
  for (const k of ['block', 'nodeAt', 'bldAt', 'terr', 'road', 'rail']) assert.deepEqual(v[k], s[k], k);
  return v;
}

{
  const s = plain(); s.players[1].disc = {}; s.uc = {};
  for (const [a, t] of Object.entries(D.LANDSCAPE.tools)) {
    reject(s, 1, new RegExp(D.DISC[t.disc].n), a, 9, 16);
    assert.equal(LAND.lock(s, 0, a), null);
  }
  for (const a of ['__proto__', 'constructor', 'unknown', null, ['plant']]) reject(s, 0, /tool/, a, 9, 16);
  for (const x of [NaN, 1.2, '2', null, undefined, s.W - 1, -10, 0, 2 ** 32 + 10, { toString: null }]) reject(s, 0, /edge/, 'dig', x, 12);
  reject(s, 0, /edge/, 'dig', 8, 14, '8', 13); reject(s, 0, /64/, 'clear', 12, 12, 20, 19);
  s.revealed = false; s.fogs[0].fill(2); s.fogs[0][12 * s.W + 13] = 0;
  reject(s, 0, /Explore/, 'dig', 12, 12, 14, 12);
  s.players[0].res.g = 1; reject(s, 0, /gold/, 'plant', 12, 12);
  s.peace = null; reject(s, 0, /peaceful/, 'move', 12, 12);
  console.log('ok   Peace, discoveries per town, bounds, fog and full payment checked first');
}
{
  const s = plain(), P = s.players[0], Q = s.players[1], i = 20 * s.W + 15, wood = { ...P.res };
  const n = s.addNode('tree', 15, 20, 13.5);
  reject(s, 0, /still there/, 'move', 15, 20, 17, 20, n.id + 1);
  reject(s, 0, /new spot/, 'move', 15, 20, 15, 20, n.id);
  const u = s.units[1]; assert.equal(s.cmd(1, { c: 'gather', ids: [u.id], id: n.id }), true);
  reject(s, 0, /woodcutter/, 'move', 15, 20, 17, 20, n.id);
  reject(s, 0, /woodcutter/, 'clear', 14, 19, 16, 21);
  s.cmd(1, { c: 'stop', ids: [u.id] });
  const stale = order('clear', 15, 20); stale.expected = LAND.plan(s, 0, stale).expected;
  doIt(s, 0, 'move', 15, 20, 36, 41, n.id);
  assert.equal(s.ents.get(n.id), n); assert.deepEqual([n.x, n.y, n.n], [36, 41, 13.5]);
  assert.equal(reload(s).ents.get(n.id).grove, i);
  doIt(s, 0, 'move', 36, 41, 37, 41, n.id); assert.equal(n.grove, i);
  assert.equal(s.nodeAt[i] + s.block[i], 0); assert.deepEqual(P.res, wood); assert(s.canPlace(0, 'house', 15, 20));
  doIt(s, 1, 'plant', 15, 20); const planted = s.nodeAt[i]; assert.notEqual(n.id, planted);
  assert.match(s.cmd(0, stale), /changed/); assert.equal(s.nodeAt[i], planted);
  assert.deepEqual(doIt(s, 1, 'plant', 17, 20, 15, 20), [i + 1, i + 2]);
  assert.deepEqual(Q.res, { ...wood, f: wood.f - 15, g: wood.g - 6 }); assert.equal(s.ents.get(planted).n, D.NODES.tree.amt);
  reject(s, 1, /already/, 'plant', 15, 20); reject(s, 1, /trees first/, 'dig', 14, 20, 16, 20);
  assert.equal(doIt(s, 0, 'clear', 14, 19, 18, 20).length, 3);
  assert(!s.ents.has(planted)); assert.deepEqual(P.res, wood); assert.deepEqual(Q.res, { ...wood, f: wood.f - 15, g: wood.g - 6 });
  assert.equal(reload(s).nodes.length, 1);
  console.log('ok   Transplants keep the wood, clearings pay no timber and a replacement tree survives a stale order');
}
{
  const s = plain(), i = 20 * s.W + 15;
  s.addNode('gold', 15, 20); s.road[i + 1] = 2; s.rail[i + 2] = 1;
  s.sites.push({ x: 24.5, y: 22.5, done: false }, { box: [33, 22, 35, 28], done: true });
  s.peace.of[1].tales = { 2: { place: { box: [40, 15, 45, 17] } } };
  s.addNode('sheep', 24, 11); s.dirty = true; s.flush();
  for (const a of ['dig', 'plant']) {
    for (const [x, y, why] of [[15, 20, /open ground/], [16, 20, /roads/], [17, 20, /track/], [50, 5, /building/],
      [24, 22, /sites/], [33, 22, /bridges/], [39, 15, /bridges/], [50, 10, /standing/], [24, 11, /standing/]]) reject(s, 0, why, a, x, y);
  }
  reject(s, 0, /building/, 'dig', 47, 5, 51, 5);
  console.log('ok   Deposits, roads, rails, buildings, sites, planned bridges, people and animals stay safe');
}
{
  const s = plain(), W = s.W, P = s.players[0], old = { ...P.res }, bank = 15 * W + 14;
  const u = s.units[1]; s.give(u, { t: 'move', x: 2, y: 12 }); u.path = [[14, 15]];
  const o = order('dig', 14, 15, 18, 19); o.expected = LAND.plan(s, 0, o).expected;
  doIt(s, 1, 'dig', 14, 15); assert.match(s.cmd(0, o), /changed/); assert.deepEqual(P.res, old);
  assert.equal(u.path, null); assert.equal(u.ord.t, 'move');
  assert.equal(doIt(s, 0, 'dig', 14, 15, 18, 19).length, 24);
  assert.deepEqual(P.res, { ...old, w: old.w - 96, g: old.g - 48 });
  assert(!s.canPlace(1, 'house', 14, 15)); assert.equal(s.block[bank], 1); assert.equal(s.terr[bank], 4);
  reject(s, 0, /dry ground/, 'plant', 14, 15); reject(s, 0, /bank/, 'fill', 16, 17);
  reject(s, 0, /already/, 'dig', 15, 15); reject(s, 0, /bank/, 'fill', 10, 15);
  const wet = reload(s);
  assert.equal(doIt(s, 0, 'fill', 13, 15, 16, 17).length, 9);
  assert.equal(s.terr[bank] + s.block[bank], 0); assert(s.canPlace(1, 'house', 14, 15));
  assert.equal(P.res.s, old.s - 27); assert.equal(P.res.g, old.g - 48 - 18); reload(s);
  const hash = wet.hash(); wet.terr[bank] = 3; assert.notEqual(wet.hash(), hash);
  const t = plain();
  for (const [x, kind] of [[14, 'dock'], [35, 'harbour']]) {
    const b = t.addBld(kind, 1, x, 15, kind === 'dock'), y = b.y + b.sz;
    doIt(t, 0, 'dig', x, y, x + b.sz - 1, y + 4);
    assert.equal(PROJECTS.shore(t, x, b.y, b.sz), 1);
    reject(t, 0, /open water/, 'fill', x, y, x + b.sz - 1, y + 1);
    doIt(t, 0, 'fill', x, y + 4, x + b.sz - 1, y + 4);
  }
  console.log('ok   Canals reroute walkers, reclaimed banks take houses and even unfinished harbours keep open water');
}
{
  const s = plain(), W = s.W, gap = 10 * W + 30;
  for (let y = 0; y < W; y++) if (y !== 10) s.block[y * W + 30] = 1;
  const n = s.addNode('tree', 9, 20);
  for (const a of ['dig', 'plant']) reject(s, 0, /path/, a, 30, 10);
  reject(s, 0, /path/, 'move', 9, 20, 30, 10, n.id);
  s.addBld('gate', 1, 30, 15, true); doIt(s, 0, 'dig', 30, 10); assert.equal(s.block[gap], 1);
  const t = plain();
  // A small pond can have an empty island in the middle.
  for (const [x, y] of [[16, 17], [18, 17], [17, 16]]) doIt(t, 0, 'dig', x, y);
  const h = t.addUnit('villager', 1, 17.5, 17.5); reject(t, 0, /path/, 'plant', 17, 18);
  t.drop(h); t.flush(); doIt(t, 0, 'dig', 17, 18);
  console.log('ok   A passable gate is enough, an empty island is allowed and neither town can be cut off');
}
{
  const s = plain(), W = s.W, i = 16 * W + 15, n = s.addNode('tree', 15, 16);
  const old = reload(s); assert(!old.saga[0].land);
  old.tick = 20; doIt(old, 0, 'move', 15, 16, 16, 16, n.id);
  old.tick = 40; doIt(old, 1, 'dig', 15, 16); doIt(old, 0, 'clear', 16, 16);
  old.tick = 60; doIt(old, 1, 'fill', 15, 16); doIt(old, 0, 'plant', 15, 16);
  old.tick = 80; doIt(old, 1, 'clear', 15, 16); doIt(old, 1, 'plant', 15, 16);
  const u = old.units[0]; u.x = 14.5; u.y = 16.5; old.ents.get(old.nodeAt[i]).n = .01;
  assert.equal(old.cmd(0, { c: 'gather', ids: [u.id], id: old.nodeAt[i] }), true);
  old.tick = 100; for (let k = 0; k < 100; k++) old.step();
  assert.equal(old.nodeAt[i], 0); assert(u.carry || old.players[0].stats.gathered.w > 0);
  const v = reload(old), saved = JSON.stringify(v);
  for (const p of [0, 1]) {
    const g = SAGA.ghost(v, p);
    for (const t of [0, 1, 2, 3, 4, 10, 3, 2, 0, 4, 10]) {
      g.seek(t);
      if (t === 1) assert.equal(g.nodes.find(n => n.t === 'tree').grove, i);
      assert.equal(g.terr[i], t < 2 ? 1 : t === 2 ? 4 : 0);
      assert.deepEqual(g.nodes.filter(n => n.t === 'tree').map(n => n.y * W + n.x), t === 1 ? [i + 1] : [0, 3, 4].includes(t) ? [i] : []);
    }
  }
  assert(JSON.stringify(v) === saved);
  console.log('ok   Both films rewind trees, banks and a harvest by the other town without changing the world');
}
