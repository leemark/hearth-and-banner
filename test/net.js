// node test/net.js [seed] [minutes] : two worlds joined by a slow, jittery pretend line. Bots give both people's orders; the worlds must stay identical.
const SIM = require('../js/sim.js'), AI = require('../js/ai.js'), NET = require('../js/net.js'), STORIES = require('../js/stories.js'), PEACE = require('../js/peace.js'), assert = require('assert'), told = [0, 0], VOY = require('../js/voyages.js'), helm = [0, 0], RAILS = require('../js/rails.js');
const seed = +process.argv[2] || 5, mins = +process.argv[3] || 6; let now = 0, rs = seed; const rnd = () => (rs = rs * 16807 % 2147483647) / 2147483647;
const wire = () => { let q = [], last = 0; return { put(s) { last = Math.max(last, now + 40 + rnd() * 160); q.push([last, s]); }, take(fn) { while (q.length && q[0][0] <= now) fn(q.shift()[1]); }, drop() { q = []; } }; };
const A = wire(), B = wire(); let bytes = 0, big = 0;
const sim = new SIM.Sim({ map: 'green', size: 'small', seed, mode: 'peace', level: 'normal', players: [{ people: 'thornwick', level: null, name: 'Ann' }, { people: 'eshar', level: null, name: 'Ben', human: true }, { people: 'karhold', level: 'normal', name: 'Baron Hask' }] });
const refused = [], host = new NET.HOST(sim, m => { const s = JSON.stringify(m); if (m.k === 'world') big = s.length; else bytes += s.length; for (const p of NET.cut(s)) A.put(p); });
const guest = new NET.GUEST(m => { for (const p of NET.cut(JSON.stringify(m))) B.put(p); }, { no: t => refused.push(t) });
const gin = NET.joiner(m => guest.hear(m, j => { const s = SIM.load(j); s.me = 1; return s; })), hin = NET.joiner(m => host.hear(m, now));
// a person's stand-in: the computer player's own thinking, with its orders sent the way a person's are
const play = (s, p, order) => { const P = s.players[p], real = s.cmd; P.level = 'hard'; const L = []; s.cmd = (q, o) => (q !== p ? real.call(s, q, o) : L.length < 8 ? (L.push(JSON.parse(JSON.stringify(o))), true) : 'Enough for now'); const { uc, pw, pathWork } = s; s.uc = {}; s.pw = pw.slice(); const rng = s.rng, keep = JSON.stringify(P.ai); s.ghost = s.ghost || {}; P.ai = s.ghost[p] || {}; try { AI.think(s, p); } finally { s.ghost[p] = P.ai; P.ai = JSON.parse(keep); s.rng = rng; Object.assign(s, { uc, pw, pathWork }); delete s.cmd; P.level = null; } L.forEach(order); };
{ // which of two saved copies to go on with
  const A = [['x', 2, 5000, 0]], solo = (id, who, t) => [...A, [id, who, t, 0]], k = (a, b) => NET.compare(a, b).keep;
  assert.strictEqual(k(A, A), 'a'); assert.strictEqual(k(A, solo('g', 1, 9000)), 'b', 'only the friend went on'); assert.strictEqual(k(solo('h', 0, 9000), A), 'a', 'only the host went on');
  assert.strictEqual(k(solo('h', 0, 9000), solo('g', 1, 8000)), 'ask', 'both went on'); assert.strictEqual(k(solo('h', 0, 5400), solo('g', 1, 8000)), 'b', 'seconds alone do not count'); assert.strictEqual(k([['x', 2, 5160, 0]], solo('g', 1, 8000)), 'b', 'a crash that lost a moment');
  assert.strictEqual(k([...solo('h', 0, 9000), ['z', 2, 9500, 0]], [...solo('h', 0, 9000), ['z', 2, 9500, 0], ['g', 1, 12000, 0]]), 'b'); assert.strictEqual(k(A, [['q', 1, 9000, 0]]), 'ask', 'nothing in common');
}
host.world(now); let worst = 0, cut = 0;
for (let i = 0; i < mins * 60 * 60; i++) {
  now += 1000 / 60; if (!cut) { A.take(gin); B.take(hin); } // a dead line carries nothing at all: it never loses one message and brings the next
  if (i % 60 === 0 && guest.sim && !cut) guest.send({ k: 'a', t: guest.sim.tick });
  host.advance(1000 / 60, now, 1e9); if (guest.sim) { guest.advance(1000 / 60, 1e9); worst = Math.max(worst, guest.lag); }
  if (i % 30 === 7) play(host.sim, 0, o => host.cmd(0, o)); if (i % 30 === 19 && guest.sim && !cut) play(guest.sim, 1, o => guest.cmd(o));
  if (i === 60 * 30) { for (const p of [0, 1]) { const c = sim.starts[p]; Object.assign(sim.players[p], { age: 2 }); sim.players[p].res.g += 300; let ok = 0; for (let r = 4; r < 14 && !ok; r++) for (let a = -r; a <= r && !ok; a++) for (let b = -r; b <= r && !ok; b++) if (sim.canPlace(p, 'library', c.x + a, c.y + b)) ok = sim.addBld('library', p, c.x + a, c.y + b, true); } for (const p of [0, 1]) PEACE.of(sim, p).met[2] = 1; host.world(now); } // both towns get a library, and know Baron Hask
  if (i === 60 * 32) { sim.revealed = true; for (const p of [0, 1]) { const c = sim.starts[p], P = sim.players[p]; P.age = 4; for (const r in P.res) P.res[r] += 13000; let b = null; for (let r = 5; r < 24 && !b; r++) for (let a = -r; a <= r && !b; a++) for (let e = -r; e <= r && !b; e++) if (sim.canPlace(p, 'watergarden', c.x + a, c.y + e)) { b = sim.addBld('watergarden', p, c.x + a, c.y + e, true); b.stage = 3; } assert(b, 'room for the gardens'); let h = null; for (let r = 5; r < 40 && !h; r++) for (let a = -r; a <= r && !h; a++) for (let e = -r; e <= r && !h; e++) if (sim.canPlace(p, 'harbour', c.x + a, c.y + e)) { h = sim.addBld('harbour', p, c.x + a, c.y + e, true); h.stage = 4; } sim.uc = {};
      P.age = 6; P.disc.telegraph = P.disc.railways = P.disc.manufacture = P.disc.steamships = 1; const put = (t, from, x0, y0) => { for (let r = from; r < 44; r++) for (let a = -r; a <= r; a++) for (let e = -r; e <= r; e++) if (Math.max(Math.abs(a), Math.abs(e)) === r && sim.canPlace(p, t, x0 + a, y0 + e)) return sim.addBld(t, p, x0 + a, y0 + e, true); };
      const S = put('station', 6, c.x, c.y), f = put('factory', 4, S.x, S.y), g = put('fair', 5, S.x, S.y); put('station', 14, c.x, c.y); assert(S && f && g, 'room for the railway'); f.crates = 12; g.got = 44; P.disc.guilds = P.disc.freetrade = 1; assert(put('palace', 5, c.x, c.y), 'room for the palace'); sim.uc = {}; } sim.revealed = false; host.world(now); } // and a great project each, with one stage to go, two stations, a factory and a Fair
  if (i >= 60 * 33 && i % 600 === 480 && guest.sim && !cut) for (const p of [0, 1]) { // both lay track, run trains and send people to work
    const x = p ? guest.sim : host.sim, give = o => (p ? guest.cmd(o) : host.cmd(0, o)), st = RAILS.stations(x, p); if (st.length < 2) continue; for (const r of ['w', 'g']) give({ c: 'cheat', r });
    if (!RAILS.linked(x, st[0]).length) give({ c: 'link', b: st[0].id }); else if (RAILS.trains(x, p).length < 2) give({ c: 'train', b: st[0].id, id: 'train' }); const f = x.blds.find(b => b.p === p && b.t === 'factory'); if (f && f.gar.length < 3) give({ c: 'garrison', ids: x.units.filter(u => u.p === p && u.t === 'villager').slice(0, 3).map(u => u.id), id: f.id });
    const w = x.units.filter(u => u.p === p && u.t === 'villager').slice(3, 6).map(u => u.id); if (w.length) give({ c: 'ride', ids: w, id: st[i / 600 % 2 | 0].id });
  }
  if (i >= 60 * 34 && i % 600 === 360 && guest.sim && !cut) for (const p of [0, 1]) { const x = p ? guest.sim : host.sim, b = x.blds.find(b => b.p === p && b.t === 'watergarden'), give = o => (p ? guest.cmd(o) : host.cmd(0, o)); if (b.stage === 4 && !x.players[p].feast) { for (let k = 0; k < 3; k++) give({ c: 'cheat', r: 'f' }); give({ c: 'feast' }); }
    if (!x.players[p].show) { give({ c: 'cheat', r: 'g' }); give({ c: 'cheat', r: 'g' }); give({ c: 'fireworks' }); } if (!x.own(p, 'square')) { const c = x.starts[p], v = x.units.filter(u => u.p === p && u.t === 'villager').slice(5, 8).map(u => u.id); out: for (let r = 4; r < 30; r++) for (let a = -r; a <= r; a++) for (let e = -r; e <= r; e++) if (x.canPlace(p, 'square', c.x + a, c.y + e)) { give({ c: 'build', ids: v, t: 'square', x: c.x + a, y: c.y + e }); break out; } } if (b.stage < 4) { if (b.step == null) give({ c: 'stage', b: b.id }); give({ c: 'help', ids: x.units.filter(u => u.p === p && u.t === 'villager').slice(0, 5).map(u => u.id), id: b.id }); } }
  if (i >= 60 * 34 && i % 120 === 100 && guest.sim && !cut) for (const p of [0, 1]) { // both send ships out and answer them
    const x = p ? guest.sim : host.sim, give = o => (p ? guest.cmd(o) : host.cmd(0, o)), S = VOY.peek(x, p); if (!VOY.harbour(x, p)) continue; const v = S.ships.map(q => VOY.view(x, p, q.n)).find(q => q.ask);
    if (v) { const c = v.ask.choices.filter(c => !c.lock); give({ c: 'helm', n: v.n, i: c[(helm[p] + p) % c.length].i, at: v.at }); helm[p]++; } else { const to = Object.keys(VOY.LAND).find(l => !VOY.lock(x, p, l)); if (to) { for (const r of ['f', 'g']) give({ c: 'cheat', r }); give({ c: 'sail', to, crew: p ? ['cook'] : ['pilot', 'teller'], hold: { food: 7, timber: 1, goods: 1 } }); } }
  }
  if (i === 60 * 33 && guest.sim) { host.cmd(0, { c: 'cheat', r: 's' }); guest.cmd({ c: 'cheat' }); }
  if (i % (60 * 20) === 60 * 13 && guest.sim && !cut) for (const p of [0, 1]) { const x = p ? guest.sim : host.sim, c = x.starts[p], give = o => (p ? guest.cmd(o) : host.cmd(0, o)), n = i / 1200 | 0; give({ c: 'road', x: c.x - 2, y: c.y - 2 + n % 7, x2: c.x + 9, y2: c.y - 2 + n % 7 }); give({ c: 'lane', ids: x.blds.filter(b => b.p === p && b.t === 'house' && b.done).map(b => b.id) }); }
  if (i >= 60 * 34 && i % 600 === 240 && guest.sim && !cut) for (const p of [0, 1]) { const x = p ? guest.sim : host.sim, b = x.blds.find(b => b.p === p && b.t === 'library'), B = x.players[p].books; if (!b || (B && B.fields)) continue; const give = o => (p ? guest.cmd(o) : host.cmd(0, o)); give({ c: 'garrison', ids: x.units.filter(u => u.p === p && u.t === 'villager').map(u => u.id), id: b.id }); give({ c: 'write', b: b.id, id: 'fields' }); }
  if (i % 300 === 150) for (const p of [0, 1]) if (!p || (guest.sim && !cut)) { // both people answer Baron Hask's stories, each in their own way
    const x = p ? guest.sim : host.sim, give = o => (p ? guest.cmd(o) : host.cmd(0, o)), v = STORIES.view(x, p, 2), h = x.heroOf(p); if (!v) continue;
    let c = v.choices.filter(c => !c.lock && !c.off); if (!c.length) c = v.choices.filter(c => c.off); if (c.length) { give({ c: 'tale', q: 2, i: c[p % c.length].i, at: v.at }); told[p]++; } else if (v.job && v.job.k === 'find' && h) give({ c: 'move', ids: [h.id], x: v.job.x, y: v.job.y });
  }
  if (i === 60 * 60 * 2) { cut = 1; A.drop(); B.drop(); } // the line goes dead for a while, then comes back
  if (i === 60 * 60 * 2 + 60 * 20) { assert(!host.live, 'the host noticed'); cut = 0; A.drop(); B.drop(); host.world(now); }
}
for (let i = 0; i < 60 * 3; i++) { now += 1000 / 60; A.take(gin); B.take(hin); if (i % 60 === 0) guest.send({ k: 'a', t: guest.sim.tick }); if (i < 60) host.advance(1000 / 60, now, 1e9); guest.advance(1000 / 60, 1e9); }
const s = host.sim, g = guest.sim, S = x => x.players.slice(0, 3).map(P => `${P.name}: age ${P.age}, ${P.pop} people, ${Object.keys(P.disc).length} discoveries`).join(' | ');
console.log(S(s)); console.log(`tick ${s.tick}/${g.tick}, furthest behind ${worst} ticks, world ${Math.round(big / 1024)} KB, orders ${(bytes / 1024 / mins).toFixed(1)} KB a minute, repairs ${guest.fixes}, refused ${refused.length}`, [...new Set(refused)].slice(0, 5));
assert.strictEqual(s.tick, g.tick); assert.strictEqual(s.hash(), g.hash()); assert.strictEqual(JSON.stringify(g.toJSON()), JSON.stringify(s.toJSON()), 'the whole world is the same'); assert.strictEqual(guest.fixes, 0); assert(s.players[1].pop > 8, 'the friend’s orders arrive'); assert(s.players.slice(0, 2).every(P => P.books && P.books.fields), 'both people wrote a book'); for (const p of [0, 1]) assert(s.players[p].feast && s.blds.some(b => b.p === p && b.t === 'watergarden' && b.stage === 4), 'both people finished a project and held a feast'); for (const p of [0, 1]) assert(s.players[p].show && s.own(p, 'square'), 'both people let off fireworks and laid out a square');
assert([0, 1].some(p => RAILS.trains(s, p).length), 'a train runs'); // on some maps a wood stands between the two stations of one of them console.log('crates at the Fairs', [0, 1].map(p => { const f = s.blds.find(b => b.p === p && b.t === 'fair'); return f && (f.openT != null ? 'open' : f.shut ? 'over' : f.got || 0); }).join(' and '));
// a copy that has drifted is noticed and replaced
g.players[0].res.w += 5; assert.notStrictEqual(s.hash(), g.hash());
for (let i = 0; i < 60 * 15; i++) { now += 1000 / 60; A.take(gin); B.take(hin); if (i % 60 === 0) guest.send({ k: 'a', t: guest.sim.tick }); if (i < 60 * 12) host.advance(1000 / 60, now, 1e9); guest.advance(1000 / 60, 1e9); }
assert.strictEqual(guest.fixes, 1, 'drift noticed once'); assert.strictEqual(s.tick, g.tick); assert.strictEqual(s.hash(), g.hash(), 'and repaired');
assert(told[0] && told[1], 'both people answered a story'); assert(helm.some(n => n > 3), 'ships were answered'); console.log('voyages answered', helm.join(' and '));

// Pick up this busy save on the other seat. Sign and vote while paused two ticks apart.
// The standing orders and villagers then pass through a long message and a reconnect.
{
  const R = require('../js/council.js');
  const old = SIM.load(s.toJSON()); old.me = 1;
  for (const p of [0, 1]) {
    PEACE.of(old, p).met[1 - p] = 1;
    for (const r in old.players[p].res) old.players[p].res[r] += 3000;
    if (!old.own(p, 'market', true)) {
      const c = old.starts[p];
      place: for (let r = 3; r < 40; r++) for (let x = c.x - r; x <= c.x + r; x++) for (let y = c.y - r; y <= c.y + r; y++)
        if (old.canPlace(p, 'market', x, y)) { old.addBld('market', p, x, y, true); break place; }
    }
    const u = old.units.find(u => u.p === p && u.t === 'villager'); old.cmd(p, { c: 'stop', ids: [u.id] });
  }
  const send = (m, fn) => NET.cut(JSON.stringify(m)).forEach(fn);
  const H = new NET.HOST(old, m => send(m, catchUp), {}, 1), G = new NET.GUEST(m => send(m, tell), { no: t => assert.fail(t) });
  const catchUp = NET.joiner(m => G.hear(m, SIM.load)), tell = NET.joiner(m => H.hear(m, now));
  H.world(now); H.advance(100, now += 100, 1e9); assert.equal(G.lag, 2); H.rate(1, true, 1);
  const order = (p, a, more = {}) => {
    const o = { c: 'council', a, ...more };
    assert.strictEqual(p ? H.cmd(1, o) : G.cmd(o), true); H.flush(); G.advance(150, 1e9);
    assert.equal(G.sim.hash(), H.sim.hash(), a + ' while paused');
  };
  const v = R.offers(old)[0], plan = { round: 1, key: v.key };
  order(1, 'propose', plan); assert.equal(G.lag, 0); order(0, 'agree', plan);
  order(0, 'offer', { serial: 0, send: 'f', give: 50, take: 'w', get: 100, q: 1, limit: 0 });
  order(1, 'accept', { serial: 1 });
  const moved = [];
  for (const p of [1, 0]) {
    order(p, 'host', { id: p ? 'lanterns' : 'harvest' });
    order(p, 'fund', { id: 'gate', stage: 0 });
    order(p, 'staff', { id: 'gate', stage: 0 });
    const id = PEACE.town(H.sim, p).id, o = { c: 'turn', id };
    assert.strictEqual(p ? H.cmd(1, o) : G.cmd(o), true); H.flush(); G.advance(150, 1e9);
    assert.strictEqual(G.sim.ents.get(id).flip, true); assert.equal(G.sim.hash(), H.sim.hash(), 'turn while paused');
    const s = H.sim, b = s.ents.get(id);
    let target;
    plot: for (let r = 1; r < s.W; r++) for (let x = b.x - r; x <= b.x + r; x++) for (let y = b.y - r; y <= b.y + r; y++)
      if (Math.max(Math.abs(x - b.x), Math.abs(y - b.y)) === r && !s.moveError(p, b, x, y)) { target = { c: 'relocate', id, x, y }; break plot; }
    assert(target); moved.push(target);
    assert.strictEqual(p ? H.cmd(1, target) : G.cmd(target), true); H.flush(); G.advance(150, 1e9);
    assert.equal(G.sim.hash(), H.sim.hash(), 'move while paused');
    assert.equal(G.sim.bldAt[target.y * s.W + target.x], id);
  }
  H.rate(2, false, 0);
  for (let i = 0; i < 1500; i++) {
    H.advance(50, now += 50, 1e9); G.advance(50, 1e9);
    if (i % 20 === 0) G.send({ k: 'a', t: G.sim.tick });
    if (i === 220) { H.lost(); H.world(now); }
  }
  H.rate(1, true, 1); G.advance(300, 1e9);
  assert.equal(G.sim.me, 0); assert.equal(G.fixes, 0);
  assert.equal(H.sim.hash(), G.sim.hash()); assert.equal(JSON.stringify(G.sim), JSON.stringify(H.sim));
  assert(G.sim.peace.council.towns.every(t => t.last.guests > 0));
  for (const p of [0, 1]) assert.strictEqual(PEACE.town(G.sim, p).flip, true);
  for (const { id, x, y } of moved) {
    const b = G.sim.ents.get(id); assert.deepStrictEqual([b.x, b.y], [x, y]);
    assert.equal(G.sim.bldAt[y * G.sim.W + x], id); assert.equal(G.sim.saga[b.p].moves[id].length, 1);
  }
  console.log('ok   Both players moved and turned their town centres and kept them through the reconnect');
  console.log('ok   Council on pause, reversed seats, work, festivals and trade survive a reconnect');
}
{
  // One town plants, the other moves a tree. Both banks and both films survive a handover.
  const LAND = require('../js/land.js'), s = new SIM.Sim({ map: 'green', size: 'small', seed: 7, mode: 'peace', players: [{}, { human: true }] });
  for (const P of s.players) Object.assign(P.disc, { terraces: 1, botany: 1, steam: 1 });
  s.uc = {}; s.revealed = true;
  const send = (m, fn) => NET.cut(JSON.stringify(m)).forEach(fn);
  const H = new NET.HOST(s, m => send(m, catchUp)), G = new NET.GUEST(m => send(m, tell), { no: t => assert.fail(t) });
  const catchUp = NET.joiner(m => G.hear(m, SIM.load)), tell = NET.joiner(m => H.hear(m, now));
  H.world(now); G.sim.me = 1; H.rate(1, true, 0);
  let plot;
  search: for (let x = 6; x < s.W - 10; x++) for (let y = 6; y < s.W - 6; y++) {
    const o = { a: 'plant', x, y, x2: x + 3 }, plan = LAND.plan(s, 0, o);
    if (!plan.no && plan.tiles.length === 4) { plot = { x, y }; break search; }
  }
  assert(plot);
  const { x, y } = plot, i = y * s.W + x, land = (p, a, dx, more = {}) => {
    const o = { c: 'land', a, x: x + dx, y, ...more }, plan = LAND.plan(p ? G.sim : s, p, o);
    assert.equal(plan.no, null); o.expected = plan.expected;
    assert.strictEqual(p ? G.cmd(o) : H.cmd(0, o), true); H.flush(); G.advance(150, 1e9);
    assert.equal(G.sim.hash(), s.hash()); assert.equal(JSON.stringify(G.sim), JSON.stringify(s));
  };
  land(1, 'plant', 0, { x2: x + 1 }); const id = s.nodeAt[i + 1];
  land(0, 'move', 1, { id, x2: x + 3 }); land(1, 'clear', 0);
  land(0, 'dig', 0, { x2: x + 2 }); land(1, 'fill', 0);
  H.lost(); H.world(now);
  assert.equal(G.fixes, 0); assert.equal(JSON.stringify(G.sim), JSON.stringify(s));
  assert.deepStrictEqual([...G.sim.terr.slice(i, i + 3)], [0, 4, 4]); assert.equal(G.sim.nodeAt[i + 3], id);
  console.log('ok   A shared wood, transplant, clearing and canal survive a reconnect');
}
console.log('ok');
