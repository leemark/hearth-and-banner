// node test/council.js : the World Council, including towns already in play and towns with exhausted stores.
const assert = require('node:assert/strict'), SIM = require('../js/sim.js'), P = require('../js/peace.js'), R = require('../js/council.js');
const H = require('../js/homes.js'), D = require('../js/data.js'), C = D.COUNCIL;
const save = s => SIM.load(JSON.stringify(s)), turn = (s, ticks = 1) => { for (let i = 0; i < ticks; i++) { s.step(); s.ev.length = 0; } };
const order = (s, p, a, data) => s.cmd(p, { c: 'council', a, ...data });
const ok = (s, p, a, data) => assert.equal(order(s, p, a, data), true);
const bad = (s, p, a, data) => { const h = s.hash(); assert.equal(typeof order(s, p, a, data), 'string', a); assert.equal(s.hash(), h, 'refused ' + a + ' did nothing'); };
const ps = [0, 1];
function world(shared = true, mode = 'peace') {
  const s = new SIM.Sim({ map: 'green', size: 'small', seed: 5, mode, rich: true, players: [{ name: 'Ash' }, { name: 'Wren', human: shared }, { name: 'Lady Ysolde', level: 'normal' }] });
  for (const p of ps) {
    const t = s.players[p]; t.age = 6; for (const r of D.RES) t.res[r] += 40000;
  }
  s.uc = {}; if (s.peace) P.meet(s, 0, 1); return s;
}
function site(s, p, t) {
  const b = P.town(s, p); s.revealed = true;
  for (let d = 3; d <= 24; d++) for (let x = b.x - d; x <= b.x + d; x++) for (let y = b.y - d; y <= b.y + d; y++)
    if (s.canPlace(p, t, x, y)) return s.addBld(t, p, x, y, true);
  assert.fail('No room for ' + t);
}
function find(s, id) {
  for (let n = 0; n < 100; n++) {
    const W = R.state(s), offer = R.offers(s).find(t => t.id === id);
    if (offer) return { round: W.round, key: offer.key };
    ok(s, 0, 'more', { round: W.round });
  }
  assert.fail('No offer for ' + id);
}
function start(s, id) {
  const o = find(s, id); ok(s, 0, 'propose', o);
  if (R.shared(s)) ok(s, 1, 'agree', o);
  return o;
}
function road(s) {
  s.revealed = true;
  for (let y = 2; y < s.W - 4; y++) for (let x = 2; x < s.W - 13; x++) {
    if (!s.canPlace(0, 'market', x, y) || !s.canPlace(1, 'market', x + 9, y)) continue;
    if (![3, 4, 5, 6, 7, 8].every(i => H.canRoad(s, 0, x + i, y + 1))) continue;
    for (const p of ps) s.addBld('market', p, x + p * 9, y, true);
    return (present = true) => {
      for (const p of ps) assert.equal(s.cmd(p, { c: 'road', x: x + 3 + p * 3, x2: x + 5 + p * 3, y: y + 1, y2: y + 1 }), true);
      assert.equal(H.connected(s, 0, 1), present);
    };
  }
  assert.fail('No room for the road');
}
{
  // A saved copy intentionally forgets paths. Start both clocks from the same saved moment, as NET.world does.
  const game = world(); turn(game, 80); const old = save(game), w = save(game), before = JSON.stringify(w);
  assert(!('council' in w.peace));
  for (const p of ps) {
    w.me = p; R.state(w); R.offers(w); R.works(w, 'gate'); R.tourism(w, p); R.partners(w, p); R.site(w, p, 'w'); R.spare(w, p);
  }
  assert.equal(JSON.stringify(w), before); turn(old, 600); turn(w, 600); assert.equal(w.hash(), old.hash());
  assert.equal(w.peace.council, undefined); assert.equal(R.ready(w), null); assert.deepEqual(R.offers(w), R.offers(old));
  bad(world(true, 'war'), 0, 'gates', { open: true }); bad(w, 2, 'host', { id: 'arts' }); bad(w, 1, 'staff', { id: 'toString' });
  bad(w, 0, 'host', { id: 'constructor' }); bad(w, 1, 'fund', { id: '__proto__', stage: 0 }); bad(w, 0, 'agree');
  assert.equal(w.peace.council, undefined); w.players[0].age = 1;
  bad(w, 0, 'gates', { open: true }); bad(w, 0, 'staff', { id: 'w' }); bad(w, 1, 'propose', { key: R.offers(w)[0].key, round: 1 });
  console.log('ok   Old saves are unchanged until a valid order. Peaceful players only, from either seat.');
}
{
  const s = world(), next = find(s, 'circuit'); ok(s, 1, 'propose', next); bad(s, 1, 'agree', next); bad(s, 1, 'more', next);
  bad(s, 0, 'propose', next); ok(s, 0, 'decline', next); bad(s, 0, 'agree', next);
  const a = start(s, 'reunion'); ok(s, 0, 'leave', a); bad(s, 0, 'leave', a); ok(s, 1, 'stay', a);
  ok(s, 1, 'leave', a); ok(s, 0, 'leave', a); bad(s, 1, 'stay', a); assert(!s.peace.council.plan);
  start(s, 'reunion');
  for (const p of ps) {
    const b = P.town(s, 1 - p), u = s.heroOf(p), [x, y] = s.nearFree(b.x + 2, b.y + 5, p, 6);
    assert.equal(s.cmd(p, { c: 'move', ids: [u.id], x, y }), true);
  }
  for (let k = 0; k < 90 && !s.peace.council.won; k++) turn(s, 20);
  assert.equal(s.peace.council.won, 1); assert(s.peace.council.towns.every(t => t.passes === 1));
  const ballot = find(s, 'circuit'); ok(s, 1, 'propose', ballot);
  const w = save(s); ok(w, 0, 'agree', ballot); const store = ps.map(p => ({ ...w.players[p].res })), fame = w.peace.fame.slice();
  ok(w, 0, 'host', { id: 'lanterns' }); assert.equal(w.peace.council.won, 1); bad(w, 0, 'host', { id: 'arts' });
  const z = save(w); ok(z, 1, 'host', { id: 'arts' }); const W = z.peace.council;
  assert.equal(W.won, 2); assert(!W.plan); bad(z, 0, 'agree', ballot);
  assert.deepEqual(W.recent.map(a => a.id), ['circuit', 'reunion']);
  for (const p of ps) { assert.equal(W.towns[p].passes, 1); assert.deepEqual(z.players[p].res, store[p]); assert.equal(z.peace.fame[p], fame[p] + C.prize); }
  const visits = ps.map(p => R.tourism(z, p)); assert(visits.every(v => v.joint));
  turn(z, C.time * 20);
  for (const p of ps) {
    const t = W.towns[p]; assert(!t.party); assert(t.gates); assert.equal(t.last.guests, visits[p].n * C.time / C.every);
    assert.equal(t.last.gold, visits[p].gold * C.time / C.every); ok(z, p, 'gates', { open: false });
  }
  turn(z, C.every * 20); for (const t of W.towns) assert.equal(t.last.guests, t.visitors);
  console.log('ok   Both votes, either veto, real Captain visits, mid-plan reload, paired festivals, same-tick arrivals and rewards only once.');
}
{
  const s = world(); const stored = s.players[0].res, stock = { ...stored };
  ok(s, 0, 'host', { id: 'harvest' }); assert.equal(stored.f, stock.f - C.holidays.harvest.cost.f);
  bad(s, 0, 'gates', { open: false }); bad(s, 0, 'host', { id: 'arts' });
  const v = R.tourism(s, 0); site(s, 0, 'lantern'); site(s, 0, 'lantern'); assert.equal(R.tourism(s, 0).n, v.n + 1);
  assert.equal(R.yieldOf(s, 0, 's'), C.fields.s.amt * 2); assert.equal(R.yieldOf(s, 1, 's'), C.fields.s.amt);
  s.players[1].res.f = 0; bad(s, 1, 'host', { id: 'lanterns' });
  console.log('ok   Different attractions draw more visitors. A local harvest improves only local yields.');
}
{
  let s = world(); const ids = s.blds.map(b => b.id), stage = { id: 'glass', stage: 0 }, start = s.players[0].res.f;
  bad(s, 0, 'staff', stage); bad(s, 1, 'fund', { ...stage, stage: 1 }); ok(s, 0, 'fund', stage);
  bad(s, 0, 'fund', stage); assert.equal(s.players[0].res.f, start - C.stages[0].cost.f); assert.equal(s.players[1].res.f, start);
  ok(s, 0, 'staff', stage); turn(s, 200); assert(R.works(s, 'glass').sides[0].done > 0);
  s = save(s); ok(s, 0, 'recall', stage); const stopped = R.works(s, 'glass').sides[0].done; turn(s, 120);
  assert.equal(R.works(s, 'glass').sides[0].done, stopped); ok(s, 0, 'staff', stage); turn(s, C.stages[0].work * 20);
  assert(!R.crew(s, 0, 'glass').length); bad(s, 0, 'staff', stage); assert.equal(R.level(s, 'glass'), 0);
  for (const [i, st] of C.stages.entries()) {
    for (const p of ps) {
      if (!p && !i) continue;
      const o = { ...stage, stage: i }; ok(s, p, 'fund', o); ok(s, p, 'staff', o);
    }
    turn(s, (st.work / 2 + 5) * 20); assert.equal(R.level(s, 'glass'), i + 1);
    assert.equal(R.yieldOf(s, 1, 'w'), C.fields.w.amt + C.works.glass.bonus * (i + 1));
    s = save(s);
  }
  bad(s, 0, 'fund', { id: 'glass', stage: C.stages.length });
  for (const p of ps) {
    assert(!R.crew(s, p, 'glass').length);
    assert.equal(s.saga[p].m.filter(v => v[1] === 'worldwork' && v[2] === 'glass').length, 1);
  }
  assert.deepEqual(s.blds.filter(b => b.p < 2).map(b => b.id), ids.slice(0, 2));
  console.log('ok   Three stages with real builders, paid once each, no extra land, both towns benefit and record the landmark.');
}

{
  const start = world(), raw = JSON.parse(JSON.stringify(start)); raw.nodes = []; // even the last trees and seams have gone
  let s = SIM.load(raw); assert.equal(R.site(s, 0, 'w').t, 'tc'); bad(s, 0, 'staff', { id: 's' });
  for (const p of ps) { site(s, p, 'mill'); site(s, p, 'mine'); }
  const other = R.spare(s, 1)[0].id;
  bad(s, 0, 'staff', { id: 'w', ids: [other] });
  for (const r of D.RES) ok(s, 0, 'staff', { id: r });
  ok(s, 1, 'staff', { id: 'w', ids: [other] }); ok(s, 1, 'staff', { id: 'w' }); ok(s, 1, 'staff', { id: 'w' });
  bad(s, 1, 'staff', { id: 'w' });
  const have = { ...s.players[0].res }; turn(s, 14 * 20); s = save(s); turn(s, 35 * 20);
  for (const r of D.RES) {
    const t = s.peace.council.towns[0]; assert(t.stock[r] >= C.fields[r].amt, r);
    assert.equal(s.players[0].res[r] - have[r], t.stock[r]); assert(t.crop[r] < 20 * C.batch);
    ok(s, 0, 'recall', { id: r });
  }
  assert.equal(R.spare(s, 0).length, 4);
  const before = { ...s.players[0].res }; turn(s, C.batch * 20); assert.deepEqual(s.players[0].res, before);
  assert.equal(R.crew(s, 1, 'w').length, C.crew);
  console.log('ok   Four renewable jobs with no nodes, load partway, limited crew, cannot order a friend’s villagers.');
}
{
  const s = world(), join = road(s), terms = { q: 1, send: 'w', give: 100, take: 's', get: 50, limit: 5, serial: 0 };
  s.players[2].level = null; // do not let a computer neighbour build over the test road
  bad(s, 0, 'offer', { ...terms, q: 2 }); bad(s, 0, 'offer', { ...terms, take: 'w' }); bad(s, 0, 'offer', { ...terms, give: -100 });
  ok(s, 0, 'offer', terms); bad(s, 0, 'accept', { serial: 1 }); ok(s, 1, 'end', { serial: 1 });
  ok(s, 0, 'offer', { ...terms, serial: 2 }); bad(s, 1, 'accept', { serial: 1 }); ok(s, 1, 'accept', { serial: 3 });
  const W = s.peace.council, period = C.interval * 20;
  turn(s, period); assert.equal(W.deal.done, 0); join(); ok(s, 1, 'hold', { serial: 4 }); ok(s, 0, 'hold', { serial: 5 });
  ok(s, 0, 'hold', { serial: 6 }); turn(s, 100); assert.equal(W.deal.done, 0, 'the other town still has a hold');
  const a = s.players[0].res, b = s.players[1].res; b.s = C.keep + terms.get - 1;
  ok(s, 1, 'hold', { serial: 7 }); const stock = [a.w, b.w, a.s, b.s];
  turn(s, 100); assert.deepEqual([a.w, b.w, a.s, b.s], stock);
  b.s++; turn(s, 100);
  assert.deepEqual([a.w, b.w, a.s, b.s], [stock[0] - 100, stock[1] + 100, stock[2] + 50, C.keep]);
  assert.equal(W.deal.done, 1); b.s += 500;
  join(false); turn(s, period); assert.equal(W.deal.done, 1, 'lifting a road stops future deliveries'); join();
  const z = save(s); turn(z, period * 5);
  assert.equal(z.peace.council.deal, null); assert.equal(z.peace.council.shipments, 5);
  const paving = 3 * D.ROAD.cost.w;
  assert.equal(z.players[0].res.w, stock[0] - 500 - paving); assert.equal(z.players[1].res.w, stock[1] + 500 - paving);
  console.log('ok   Two signatures, independent holds, stale approvals refused, road required, both reserves protected and five full deliveries.');
}
{
  const s = world(), terms = { q: 0, send: 'w', give: 200, take: 'f', get: 50, limit: 0, serial: 0 };
  bad(s, 1, 'offer', terms); const home = site(s, 0, 'market'), dest = site(s, 1, 'market');
  ok(s, 1, 'offer', terms); ok(s, 0, 'accept', { serial: 1 });
  const o = { id: 'gate', stage: 0 }, price = P.worth(s, 0, home, dest), a = s.players[0].res.w;
  for (const p of ps) { ok(s, p, 'fund', o); ok(s, p, 'staff', o); }
  turn(s, C.interval * 20); assert.equal(R.level(s, 'gate'), 1); assert(P.worth(s, 0, home, dest) > price);
  assert.equal(s.peace.council.deal.done, 0);
  const x = s.addUnit('trader', 0, ...s.nearFree(home.x - 1, home.y, 0));
  assert.equal(s.cmd(0, { c: 'route', ids: [x.id], id: dest.id }), true);
  for (let i = 0; i < 1200 && !s.peace.council.deal.done; i++) turn(s);
  assert.equal(s.peace.council.deal.done, 1); assert.equal(s.players[0].res.w, a + 200);
  R.trader(s, 1, 0); assert.equal(s.peace.council.deal.done, 1, 'a second visit cannot double pay');
  ok(s, 0, 'end', { serial: 2 }); assert(!s.peace.council.deal);
  console.log('ok   A real trader honours an open agreement without a road. A gate improves the regular route too.');
}
{
  const s = world(false), terms = { q: 1, send: 'w', give: 100, take: 'f', get: 100, limit: 5, serial: 0 };
  site(s, 0, 'market'); site(s, 1, 'market');
  bad(s, 0, 'offer', terms); s.peace.f['0-1'] = 90;
  bad(s, 0, 'offer', { ...terms, limit: 0 }); bad(s, 0, 'offer', { ...terms, get: 200 }); ok(s, 0, 'offer', terms);
  assert(s.peace.council.deal.live); bad(s, 1, 'more', { round: 1 });
  start(s, 'lights'); const W = s.peace.council; assert(W.plan.jobs.every(j => j.p === 0));
  for (let n = 0; n < 3; n++) ok(s, 0, 'staff', { id: 'w' });
  ok(s, 0, 'gates', { open: true }); turn(s, 220 * 20); assert.equal(W.won, 1); assert.equal(W.towns.length, 1);
  assert.equal(W.towns[0].passes, 1);
  console.log('ok   A solo player takes both jobs, earns a pass and can trade equal lots only with allies.');
}
{
  // An old map can still offer new adventures. Deal a long sequence, keeping the sim’s own random sequence intact.
  const s = world(); s.revealed = true;
  for (const p of ps) {
    for (const t of ['library', 'market', 'station', 'station']) site(s, p, t);
    const c = s.starts[p]; s.addBld('harbour', p, c.x + 6, c.y, true).stage = 4;
    s.addUnit('train', p, c.x, c.y);
  }
  const seen = new Set(), rng = s.rng;
  for (let i = 0; i < 300; i++) {
    const W = R.state(s), l = R.offers(s);
    assert.equal(new Set(l.map(t => t.id)).size, 3);
    for (const t of l) { seen.add(t.id); assert(t.jobs.every(j => j.n > 0 && R.describe(j, true))); assert.notEqual(t.jobs[0].p, t.jobs[1].p); }
    ok(s, 0, 'more', { round: W.round });
  }
  assert.equal(s.rng, rng); assert.deepEqual([...seen].sort(), Object.keys(R.plans).sort());
  start(s, 'atlas'); const W = s.peace.council, [sail, study] = W.plan.jobs;
  s.emit('voyage', { p: study.p, k: 'home', to: 'orchard' }); assert.equal(sail.got, 0);
  s.emit('voyage', { p: sail.p, k: 'home', to: 'orchard' }); assert.equal(sail.got, 1);
  const lib = s.blds.find(b => b.t === 'library' && b.p === study.p);
  lib.gar = [{}, {}]; R.run(s); assert.equal(study.got, 2);
  for (let n = 0; n < study.n && W.plan; n++) R.run(s); assert(!W.plan);
  start(s, 'rail'); const train = W.plan.jobs.find(j => j.k === 'rail'); s.emit('trainin', { p: train.p }); assert.equal(train.got, 1);
  console.log('ok   All adventure types, varied loads and roles. Voyage returns, scholars and train arrivals count for the right player.');
}
{
  const s = world();
  for (let i = 0; i < 150; i++) {
    start(s, 'circuit'); for (const p of ps) ok(s, p, 'host', { id: 'lanterns' });
    for (let n = 0; n < C.time / C.every; n++) { s.tick += C.every * 20; R.run(s); }
  }
  const W = save(s).peace.council;
  assert.equal(W.won, 150); assert.equal(W.recent.length, C.history); assert.equal(W.towns[0].passes, 1);
  assert(JSON.stringify(W).length < 2500); assert.equal(R.offers(s).length, 3);
  console.log('ok   After 150 adventures the board still refills, the log stays small and both towns can keep playing.');
}
