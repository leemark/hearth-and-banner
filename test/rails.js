// node test/rails.js : the Age of Steam. Track, trains, rides, factories, docks and the World's Fair, in conquest and in peace
const SIM = require('../js/sim.js'), D = require('../js/data.js'), R = require('../js/rails.js'), PEACE = require('../js/peace.js'), SAGA = require('../js/saga.js'), assert = require('assert');
const LAND = new SIM.Sim({ map: 'green', size: 'small', seed: 1, players: [{}] });
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
function world(mode, age = 6) { // a flat, empty land with one town, so that places can be written as numbers
  const s = new SIM.Sim({ map: 'green', size: 'small', seed: 4, mode, tame: true, players: [{}, { level: 'normal' }] }), P = s.players[0];
  for (const e of [...s.units, ...s.blds.filter(b => b.p === 0), ...s.nodes]) if (e.k !== 'u' || e.p === 0 || true) { if (e.k === 'b') s.stampB(e, false); s.drop(e); } s.block.fill(0); s.nodeAt.fill(0); s.terr.fill(1); s.flush();
  for (const b of s.blds) s.stampB(b, true); s.players[1].level = null; P.age = age; P.heroId = 0; P.heroLv = null; s.players[1].heroLv = null; s.revealed = true; for (const r of D.RES) P.res[r] = 50000; if (s.peace) for (const d in D.DISC) if (D.DISC[d].tier < 7) P.disc[d] = 1; s.uc = {};
  s.addBld('tc', 0, 10, 60, true); s.addUnit('villager', 0, 12, 66); s.addUnit('villager', 1, 66, 66); s.count(); return s;
}
const run = (s, sec, f) => { for (let i = 0; i < sec * 20; i++) { s.step(); if (f) f(s); } }, ok = v => assert.strictEqual(v, true), events = (s, e) => s.ev.filter(o => o.e === e);
function line(mode) { const s = world(mode), a = s.addBld('station', 0, 10, 20, true), b = s.addBld('station', 0, 40, 24, true); ok(s.cmd(0, { c: 'link', b: a.id })); return { s, a, b, P: s.players[0] }; }
const engine = (s, a) => { ok(s.cmd(0, { c: 'train', b: a.id, id: 'train' })); run(s, 25); const u = s.units.find(u => u.t === 'train'); assert(u); return u; };

test('the age: an engine house is one of the two buildings, and works in both kinds of game', () => {
  for (const mode of [undefined, 'peace']) { const s = world(mode, 5), P = s.players[0], tc = s.blds.find(b => b.p === 0); assert.match(s.lock(0, 't', 'age6'), /0 of 2/); const e0 = s.eco(0, 'w'); const v = s.addBld('engine', 0, 20, 40, false); s.finish(v); assert(s.eco(0, 'w') > e0 * 1.05, 'gathering'); assert.match(s.lock(0, 'b', 'engine'), /already/);
    s.addBld('bastion', 0, 24, 40, true); ok(s.cmd(0, { c: 'research', b: tc.id, id: 'age6' })); run(s, 101); assert.strictEqual(P.age, 6); s.killB(v, 1); assert(Math.abs(s.eco(0, 'w') - e0) < 1e-9, 'gone with the engine'); }
});
test('peace asks for discoveries, conquest does not', () => { const s = world('peace'), P = s.players[0]; P.disc = {}; assert.match(s.lock(0, 'b', 'station'), /Railways/); assert.match(s.cmd(0, { c: 'rail', x: 5, y: 5, x2: 9, y2: 5 }), /Railways/); assert.strictEqual(world().lock(0, 'b', 'station'), null); assert.match(s.lock(0, 't', 'plating'), /peace/); });
test('track: laid by hand, paid for, taken up again, and nothing is built on it', () => {
  const s = world(), P = s.players[0], w = P.res.w; ok(s.cmd(0, { c: 'rail', x: 5, y: 5, x2: 15, y2: 5 })); assert.strictEqual(w - P.res.w, 11 * D.RAIL.cost.w); assert(!s.canPlace(0, 'house', 8, 4)); assert(s.free(8, 5, 1)); assert(s.canPlace(0, 'gate', 8, 5));
  ok(s.cmd(0, { c: 'rail', x: 5, y: 5, x2: 15, y2: 5 })); assert.strictEqual(s.rail.reduce((a, v) => a + v, 0), 0); s.terr[5 * s.W + 20] = 4; assert(!R.canRail(s, 0, 20, 5));
});
test('two stations are linked at a press, round a lake', () => { const { s, a, b } = line(); assert.strictEqual(R.linked(s, a)[0], b); assert.match(s.cmd(0, { c: 'link', b: a.id }), /linked/); const t = world(); const p = t.addBld('station', 0, 10, 20, true), q = t.addBld('station', 0, 40, 20, true); for (let y = 10; y < 40; y++) for (let x = 24; x < 28; x++) { t.terr[y * t.W + x] = 4; t.block[y * t.W + x] = 1; } ok(t.cmd(0, { c: 'link', b: p.id })); assert.strictEqual(R.linked(t, p)[0], q); });
test('a train needs a line, runs by itself, never leaves the track and earns gold', () => {
  const s0 = world(), a0 = s0.addBld('station', 0, 10, 20, true); assert.match(s0.cmd(0, { c: 'train', b: a0.id, id: 'train' }), /Link/);
  const { s, a, P } = line(), u = engine(s, a), g = P.res.g; let far = 0, jump = 0, px = u.x, py = u.y; run(s, 120, () => { if (!s.rail[(u.y | 0) * s.W + (u.x | 0)]) far++; const d = Math.hypot(u.x - px, u.y - py); if (d > .4) jump++; px = u.x; py = u.y; });
  assert.strictEqual(far, 0); const trips = events(s, 'trainin').length; assert(trips >= 6, 'trips ' + trips); assert(jump <= trips + 1, 'only the engine running round may jump: ' + jump); assert(P.res.g > g + 40, 'fares ' + (P.res.g - g)); console.log('   gold a minute from one short line:', Math.round((P.res.g - g) / 2));
});
test('a station moves along its line with waiting and incoming trains, passengers and cargo', () => {
  const s = world('peace'), a = s.addBld('station', 0, 10, 20, true), b = s.addBld('station', 0, 40, 20, true);
  ok(s.cmd(0, { c: 'rail', x: 9, y: 23, x2: 48, y2: 23 }));
  const u = R.launch(s, a), w = s.addUnit('villager', 0, 10, 24), move = (c, x, y) => s.cmd(0, { c: 'relocate', id: c.id, x, y });
  s.drop(w); s.flush(); w.ride = b.id; a.gar.push(w); u.load = 2; u.src = a.id;
  const resources = { ...s.players[0].res }, rails = s.rail.slice();
  assert.match(move(a, 6, 8), /same line/);
  ok(move(a, 14, 20)); assert(R.track(s, a).includes(u.way[0])); assert.strictEqual(a.gar[0].id, w.id);
  run(s, 2); assert(u.run && u.to === b.id && u.on[0].id === w.id && u.load === 2);
  const before = u.way[u.way.length - 1];
  ok(move(b, 30, 20)); assert(!R.track(s, b).includes(before)); assert(R.track(s, b).includes(u.way[u.way.length - 1]));
  assert.deepStrictEqual(s.rail, rails); assert.deepStrictEqual(s.players[0].res, resources);
  const copy = SIM.load(JSON.stringify(s));
  for (let i = 0; i < 600 && u.run; i++) { s.step(); copy.step(); }
  assert.strictEqual(s.hash(), copy.hash()); assert.strictEqual(u.at, b.id); assert.strictEqual(u.load, 0);
  assert(s.ents.has(w.id) && s.dist(b, w.x, w.y) < 4); assert(s.players[0].res.g > resources.g);
});
test('soldiers ride, and carry on with what they were told', () => {
  const { s, a, b } = line(), u = engine(s, a), l = []; for (let i = 0; i < 6; i++) l.push(s.addUnit(i ? 'footman' : 'cannon', 0, 9 + i * .5, 26)); const ids = l.map(u => u.id); ok(s.cmd(0, { c: 'ride', ids, id: b.id })); ok(s.cmd(0, { c: 'move', ids, x: 50.5, y: 30.5, q: true }));
  let most = 0; s.count(); const pop = s.players[0].pop; run(s, 75, () => { most = Math.max(most, u.on.length); assert.strictEqual(s.players[0].pop, pop, 'everybody is counted, wherever they are'); }); assert.strictEqual(most, 6); for (const w of l) assert(s.ents.has(w.id) && Math.hypot(w.x - 50.5, w.y - 30.5) < 5, w.t + ' ' + w.x + ',' + w.y);
  assert.match(String(s.cmd(0, { c: 'ride', ids, id: b.id })), /foot/);
});
test('a wreck lets people out; a lost station too', () => { const { s, a, b } = line(), u = engine(s, a), f = [1, 2, 3].map(i => s.addUnit('footman', 0, 9 + i, 26)); s.cmd(0, { c: 'ride', ids: f.map(u => u.id), id: b.id }); for (let i = 0; i < 1500 && u.on.length < 3; i++) s.step(); assert.strictEqual(u.on.length, 3); s.killU(u, 1); s.flush(); assert(f.every(w => s.ents.has(w.id) && !w.dead && w.hp > 0)); });
test('a cut line stops trains; railwaymen mend it, and link does so at once', () => {
  const { s, a, b, P } = line(), u = engine(s, a), i = u.way[u.way.length >> 1]; const x = s.addUnit('footman', 1, i % s.W + .5, Math.floor(i / s.W) + .5); s.players[1].level = null; run(s, 2); assert.strictEqual(s.rail[i], 0, 'torn up'); assert(events(s, 'railcut').length); run(s, 40); assert(!u.run); s.killU(x, 0); run(s, 45); assert.strictEqual(s.rail[i], 1, 'mended'); run(s, 20); assert(u.run || u.wait > s.tick - 5);
  s.rail[i] = 0; s.railV++; s.torn = []; const w = P.res.w; ok(s.cmd(0, { c: 'link', b: a.id, to: b.id })); assert(w - P.res.w <= 2 * D.RAIL.cost.w, 'only the gap');
});
test('orders to a train: go there next, and stop', () => { const { s, a, b } = line(), c = s.addBld('station', 0, 40, 50, true); ok(s.cmd(0, { c: 'link', b: b.id, to: c.id })); const u = engine(s, a); ok(s.cmd(0, { c: 'line', ids: [u.id], id: c.id })); let there = 0; run(s, 30, () => { there = there || u.at === c.id; }); assert(there); s.cmd(0, { c: 'stop', ids: [u.id] }); run(s, 30); const x = u.x; run(s, 10); assert.strictEqual(u.x, x); ok(s.cmd(0, { c: 'line', ids: [u.id], id: a.id })); there = 0; run(s, 25, () => { there = there || u.at === a.id; }); assert(there); const seen = new Set(); run(s, 90, () => { if (!u.run) seen.add(u.at); }); assert.strictEqual(seen.size, 3, 'calls at every station'); });
test('a factory makes crates, trains sell them, further is better, and docks pay more', () => {
  const { s, a, b, P } = line(), f = s.addBld('factory', 0, 10, 28, true), v = []; for (let i = 0; i < 8; i++) v.push(s.addUnit('villager', 0, 11, 33).id); ok(s.cmd(0, { c: 'garrison', ids: v, id: f.id })); run(s, 10); assert.strictEqual(f.gar.length, 6); assert(!s.shelters(0).includes(f)); const u = engine(s, a), g = P.res.g; run(s, 180); const n = events(s, 'trainin').reduce((k, e) => k + e.crates, 0); assert(n > 15, 'crates sold ' + n); console.log('   gold a minute with one full factory:', Math.round((P.res.g - g) / 3));
  const p = R.price(s, a, b); s.addBld('dock', 0, 44, 28, true); assert(R.price(s, a, b) > p * 1.4); const S2 = SIM.load(JSON.stringify(s)); assert.strictEqual(S2.hash(), s.hash()); for (let i = 0; i < 600; i++) { s.step(); S2.step(); } assert.strictEqual(S2.hash(), s.hash(), 'a saved world runs on the same');
});
test('a steamship brings what it is asked for', () => { const s = world(), d = s.addBld('dock', 0, 30, 30, true), P = s.players[0], r = P.res.s; ok(s.cmd(0, { c: 'want', b: d.id, r: 's' })); run(s, 77); assert.strictEqual(P.res.s - r, D.DOCK.load.s); assert.match(s.cmd(0, { c: 'want', b: d.id, r: 'x' }), /Choose/); });
test('the World’s Fair: crates by train, then open doors, and the game is won', () => {
  for (const mode of [undefined, 'peace']) { const { s, a, b, P } = line(mode), f = s.addBld('fair', 0, 46, 22, true), k = s.addBld('factory', 0, 10, 28, true); k.crates = 24; engine(s, a); run(s, 40); assert(f.got >= 10, 'got ' + f.got); f.got = 45; k.crates = 24; run(s, 60); assert(f.openT > 0, 'open'); assert.strictEqual(events(s, 'fair').filter(e => e.k === 'open').length, 1);
    const w = SIM.load(JSON.stringify(s)); run(w, 200); if (mode) { assert(w.players[0].fair); assert(w.peace.won.fair); assert(!w.over); assert(SAGA.pages(w, 0, 'Oakham').some(p => p.h === 'The World’s Fair')); } else assert.deepStrictEqual(w.over, { winner: 0, why: 'fair' });
    if (!mode) { s.killB(f, 1); assert(events(s, 'fair').some(e => e.k === 'lost')); run(s, 200); assert(!s.over); } }
});
test('a station near a neighbour is trade', () => { const s = world('peace'), t = s.blds.find(b => b.p === 1 && b.t === 'tc'), x = Math.max(2, Math.min(60, t.x + (t.x > 36 ? -10 : 10))), a = s.addBld('station', 0, x > 36 ? 10 : 60, 30, true), b = s.addBld('station', 0, x, t.y, true); ok(s.cmd(0, { c: 'link', b: a.id })); engine(s, a); s.peace.earned[0] = 0; run(s, 60); assert(s.peace.earned[0] > 0); assert(PEACE.friend(s, 0, 1) > 0); });
test('the film lays the track again', () => { const { s } = line(); run(s, 3); const g = SAGA.ghost(s, 0), had = s.rail.reduce((a, v) => a + (v ? 1 : 0), 0); g.seek(g.end); assert.strictEqual(g.rail.reduce((a, v) => a + (v ? 1 : 0), 0), had); g.seek(0); });
test('an old save without any of this still loads', () => { const j = JSON.parse(JSON.stringify(LAND)); delete j.rails; const s = SIM.load(j); run(s, 5); assert.strictEqual(s.railV, 0); });
console.log(n + ' tests passed');
