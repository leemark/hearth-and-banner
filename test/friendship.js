// node test/friendship.js : two players, with and without a computer neighbour.
const assert = require('node:assert/strict'), SIM = require('../js/sim.js'), P = require('../js/peace.js'), HOMES = require('../js/homes.js'), STORIES = require('../js/stories.js'), D = require('../js/data.js');
const world = (npc = false) => new SIM.Sim({ map: 'green', size: 'small', seed: 5, mode: 'peace', rich: true, players: [{ name: 'Ash' }, { name: 'Wren', human: true }, ...(npc ? [{ name: 'Lady Ysolde', level: 'normal' }] : [])] });
const step = (s, n) => { for (let i = 0; i < n; i++) { s.step(); s.ev.length = 0; } };
const save = s => SIM.load(s.toJSON());

{
  const s = world(true);
  P.meet(s, 1, 0);
  assert.ok(s.peace.met[1] && P.of(s, 1).met[0]); assert.ok(!s.peace.met[2] && !P.of(s, 1).met[2]);
  assert.equal(s.cmd(0, { c: 'gift', q: 1, r: 'f' }), true);
  assert.equal(s.cmd(0, { c: 'gift', q: 1, r: 'w' }), true);
  assert.equal(P.friend(s, 0, 1), 4); // two gifts but one bonus
  assert.equal(s.cmd(0, { c: 'ask', q: 1, r: 's' }), true);
  assert.equal(s.cmd(1, { c: 'send', q: 0 }), true);
  assert.equal(P.friend(s, 1, 0), 12); assert.equal(P.of(s, 1).want[0], undefined);
  assert.equal(s.cmd(1, { c: 'ask', q: 0, r: 'w' }), true);
  assert.equal(s.cmd(0, { c: 'gift', q: 1, r: 'w' }), true);
  assert.equal(P.friend(s, 0, 1), 20); assert.equal(s.peace.want[1], undefined);
  assert.equal(typeof s.cmd(0, { c: 'send', q: 1 }), 'string');
  assert.equal(P.friend(s, 0, 2), 0);
  step(s, D.FRIENDSHIP.giftWait * 20);
  assert.equal(s.cmd(0, { c: 'gift', q: 1, r: 'g' }), true);
  assert.equal(P.friend(s, 0, 1), 24);
  delete s.peace.met[1]; const old = save(s); step(old, 20); assert.ok(old.peace.met[1]);
  console.log('ok   One sighting opens gifts both ways, including in a one-sided older save');
}
{
  const s = world(true), p = 1, pl = s.players[p]; pl.age = 2; s.revealed = true;
  P.meet(s, p, 2);
  const c = s.starts[p]; let b;
  for (let y = c.y - 8; y < c.y + 8 && !b; y++) for (let x = c.x - 8; x < c.x + 8 && !b; x++) if (s.canPlace(p, 'market', x, y)) b = s.addBld('market', p, x, y, true);
  const order = { c: 'train', b: b.id, id: 'trader', q: 0 }, food = pl.res.f;
  assert.equal(typeof s.cmd(p, order), 'string'); assert.equal(food, pl.res.f);
  P.meet(s, p, 0); assert.equal(s.cmd(p, order), true);
  const w = save(s); assert.equal(w.ents.get(b.id).queue[0].to, 0);
  for (let i = 0; i < 120 * 20 && !P.friend(w, 1, 0); i++) step(w, 1);
  const u = w.units.find(u => u.t === 'trader' && u.p === p);
  assert.equal(u.ord.q, 0); assert.ok(u.carry); assert.equal(P.friend(w, 1, 0), 2);
  assert.equal(w.cmd(p, { c: 'route', ids: [u.id], id: P.town(w, 0).id }), true);
  step(w, 20); assert.ok(u.ord.back); assert.equal(P.friend(w, 1, 0), 2);
  console.log('ok   A trader trained for seat zero keeps the destination through a save and earns once per visit');
}
{
  const s = world(); P.meet(s, 0, 1);
  for (const p of [0, 1]) {
    const b = P.town(s, p), pos = s.nearFree(b.x - 1, b.y + 2, p), u = s.addUnit('trader', p, ...pos);
    assert.equal(s.cmd(p, { c: 'route', ids: [u.id], id: P.town(s, 1 - p).id }), true);
  }
  for (let i = 0; i < 30 && !s.peace.won.friends; i++) step(s, 1200);
  assert.ok(s.peace.won.friends && P.of(s, 1).won.friends);
  assert.equal(P.rank(s, 1, 0), 3); assert.equal(STORIES.short(s, 0, 1), 0);
  console.log('ok   Trade alone brings both people to an alliance');
}
{
  const s = world(true); s.revealed = true; P.meet(s, 1, 0);
  // Find two clear market sites and build towards each other.
  let a;
  for (let y = 2; y < s.W - 4 && !a; y++) for (let x = 2; x < s.W - 13 && !a; x++) {
    if (!s.canPlace(0, 'market', x, y) || !s.canPlace(1, 'market', x + 9, y)) continue;
    if ([3, 4, 5, 6, 7, 8].every(i => HOMES.canRoad(s, 0, x + i, y + 1))) a = { x, y };
  }
  assert.ok(a);
  s.addBld('market', 0, a.x, a.y, true); s.addBld('market', 1, a.x + 9, a.y, true);
  const road = (w, p, start, end) => assert.equal(w.cmd(p, { c: 'road', x: a.x + start, y: a.y + 1, x2: a.x + end, y2: a.y + 1 }), true);
  road(s, 0, 3, 5); road(s, 1, 7, 8);
  assert.ok(!HOMES.connected(s, 0, 1)); road(s, 2, 6, 6); assert.ok(!HOMES.connected(s, 0, 1)); road(s, 2, 6, 6);
  road(s, 1, 6, 6); const w = save(s); assert.ok(HOMES.connected(w, 1, 0) && HOMES.connected(w, 0, 1));
  assert.ok(!HOMES.linked(w, 0).has((a.y + 1) * w.W + a.x + 8), 'homes still need their own road');
  const period = D.FRIENDSHIP.roadEvery * 20; step(w, period); assert.equal(P.friend(w, 0, 1), 1);
  road(w, 0, 4, 4); step(w, period); assert.equal(P.friend(w, 0, 1), 1);
  console.log('ok   A continuous road built by either player counts once, a broken road stops');
}
{
  const s = world(true), E = s.peace, B = D.FRIENDSHIP, requests = [], prompts = [];
  P.meet(s, 0, 2); P.meet(s, 1, 2); s.players[0].age = 2;
  // Follow two different players for half an hour. One responds and one wants to be left alone.
  for (let i = 0; i < 1800; i++) {
    s.tick += 20; P.run(s); s.flush();
    for (const e of s.ev) if (e.p === 0 && e.q === 2 && (e.e === 'want' || (e.e === 'tale' && e.k === 'ask'))) {
      prompts.push(s.tick / 20); if (e.e === 'want') requests.push(s.tick / 20);
    }
    s.ev.length = 0; assert.ok(!E.tales[2] || !E.want[2]);
    if (E.want[2]) { s.players[0].res[E.want[2].r] += E.want[2].n; assert.equal(s.cmd(0, { c: 'send', q: 2 }), true); }
    if (E.tales[2]) {
      const v = STORIES.view(s, 0, 2), c = v.choices.find(c => c.off);
      assert.equal(s.cmd(0, { c: 'tale', q: 2, i: c.i, at: v.at }), true);
    }
  }
  assert.ok(prompts.length > requests.length && requests.length >= 2);
  assert.ok(prompts.every((t, i) => !i || t - prompts[i - 1] >= B.gap));
  assert.ok(requests.every((t, i) => !i || t - requests[i - 1] >= B.askWait));
  const F = P.of(s, 1); assert.ok(F.tales[2] && !F.want[2]);
  const v = STORIES.view(s, 1, 2);
  assert.equal(s.cmd(1, { c: 'tale', q: 2, i: v.choices.find(c => c.off).i, at: v.at }), true);
  assert.ok(F.taleAt >= s.tick + B.quiet * 20 && F.next >= s.tick + B.quiet * 20);
  const copy = save(s); assert.equal(P.of(copy, 1).next, F.next); assert.equal(P.of(copy, 1).taleAt, F.taleAt);
  P.warm(s, 0, 2, 100); assert.equal(P.rank(s, 0, 2), 2);
  assert.equal(STORIES.short(s, 0, 2), 4); E.bond[2] = 4; P.warm(s, 0, 2, 2);
  assert.equal(P.rank(s, 0, 2), 3);
  E.taleAt = s.tick + 10000; E.next = s.tick; P.run(s); assert.ok(!E.want[2]);
  E.taleAt = s.tick; E.later = {}; P.run(s);
  assert.ok(E.tales[2] && E.taleAt >= s.tick + 2 * B.storyWait * 20, 'stories slow down after four');
  console.log('ok   Computer towns space out requests, let stories wait and still need four for an alliance');
}
