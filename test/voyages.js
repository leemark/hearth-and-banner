// node test/voyages.js : great voyages. Every answer at sea and in every land is played, and the rules around them are checked
const SIM = require('../js/sim.js'), D = require('../js/data.js'), PEACE = require('../js/peace.js'), VOY = require('../js/voyages.js'), assert = require('assert');
const V = D.VOYAGE, SEAS = [1, 2, 3];
const world = (stage = 4, seed = 5) => { // a town whose harbour stands at this stage
  const s = new SIM.Sim({ map: 'green', size: 'small', seed, level: 'normal', mode: 'peace', tame: true, revealed: true, players: [{ people: 'thornwick', level: null }, { people: 'eshar', level: 'normal', name: 'Lady Ysolde' }] }), c = s.starts[0]; let b = null;
  for (let r = 4; r < 40 && !b && stage; r++) for (let x = -r; x <= r && !b; x++) for (let y = -r; y <= r && !b; y++) if (s.canPlace(0, 'harbour', c.x + x, c.y + y)) b = s.addBld('harbour', 0, c.x + x, c.y + y, true);
  if (stage) { assert(b, 'there is a shore'); b.stage = stage; } const P = s.players[0]; P.age = 4; for (const r in P.res) P.res[r] = 50000; s.uc = {}; s.count(); return s;
};
const sec = (s, n = 1) => { for (let i = 0; i < n; i++) VOY.run(s, 0); s.tick += 20 * n; };
const full = (s, to, crew = []) => { const hold = { food: VOY.need(D.LANDS[to].sea, crew), timber: 2, goods: 3 }; if (V.hold[VOY.stage(s, 0)] < hold.food + 5) hold.goods = 1; return { c: 'sail', to, crew, hold }; };
const chart = s => { const E = s.peace; E.sea = { been: {}, met: {}, ships: [], logs: [], n: 0 }; for (const l in D.LANDS) E.sea.been[l] = 1; return E.sea; };
const until = (s, n, most = 900) => { for (let i = 0; i < most; i++) { const v = VOY.view(s, 0, n); if (!v || v.ask) return v; sec(s); } assert.fail('the voyage never ends'); };
let played = 0;

{ // the words and numbers fit together
  const kinds = Object.values(D.FINDS).map(f => f.kind), all = Object.values(D.LANDS).flatMap(l => l.finds); assert.strictEqual(new Set(all).size, all.length); assert.deepStrictEqual(all.slice().sort(), Object.keys(D.FINDS).sort()); for (const k of ['animal', 'plant', 'treasure']) assert.strictEqual(kinds.filter(x => x === k).length, 6);
  assert.deepStrictEqual(Object.keys(VOY.LAND), Object.keys(D.LANDS)); for (const l of Object.values(D.LANDS)) for (const k of l.from || []) assert(D.LANDS[k].sea <= l.sea);
  for (const [id, T] of Object.entries(VOY.SEA).concat(Object.entries(VOY.LAND))) {
    assert(T.choices.length >= 3 && T.choices.length <= 4, id); assert(T.choices.some(c => !c.who && !c.cost), id + ' can always be answered');
    for (const c of T.choices) { assert(c.t && c.say && c.gain, id); assert(!c.who || D.CREW[c.who], id); assert((c.luck != null) === !!c.or, id); for (const R of [c, c.or]) if (R) { assert(!/undefined|"/.test(R.say), id); for (const k in R.gain) assert(['fast', 'slow', 'food', 'timber', 'goods', 'fame', 'know', 'res', 'folk'].includes(k), id + ' ' + k); assert(VOY.gainText(R.gain), id); } }
  }
  for (const n of SEAS) assert(Object.values(VOY.SEA).filter(e => e.sea[0] <= n && e.sea[1] >= n).length > V.out[n] + V.back[n]);
  for (const k of Object.keys(D.CREW)) assert(Object.values(VOY.SEA).some(e => e.choices.some(c => c.who === k)), k + ' has something to do');
}
{ // every answer, with good luck and bad, is told, counted and written in the log
  for (const [k, ALL] of [['sea', VOY.SEA], ['land', VOY.LAND]]) for (const id in ALL) ALL[id].choices.forEach((C, i) => { for (const luck of C.luck == null ? [0] : [0, .999]) {
    const s = world(), S = chart(s), to = k === 'land' ? id : 'city'; if (k === 'land') delete S.been[id]; assert.strictEqual(s.cmd(0, full(s, to, C.who ? [C.who] : [])), true); const v = S.ships[0]; Object.assign(v.hold, { food: 5, timber: 3, goods: 3 });
    v.ask = { k, id, node: 'first' }; if (k === 'land') v.left = 0; const before = Object.assign({}, v.hold); s.rand = () => luck; const w = VOY.view(s, 0, 0).ask.choices[i]; assert.strictEqual(w.lock, null); s.ev = [];
    assert.strictEqual(s.cmd(0, { c: 'helm', n: 0, i, at: v.at }), true); const R = luck > .5 ? C.or : C, e = VOY.entry(v.log.find(e => e.id === id)); assert.strictEqual(e.say, R.say); assert(s.ev.some(e => e.e === 'voyage' && e.k === 'said'));
    for (const c of VOY.HOLD) assert.strictEqual(v.hold[c], before[c] - ((C.cost || {})[c] || 0) + (R.gain[c] || 0), id + ' ' + c); assert.strictEqual(v.got.fame || 0, R.gain.fame || 0); assert(k === 'sea' ? !v.ask : v.ask.node === 'bring'); delete s.rand; played++;
    for (let g = 0; g < 9 && VOY.view(s, 0, 0); g++) { const q = until(s, 0); if (q) assert.strictEqual(s.cmd(0, { c: 'helm', n: 0, i: q.ask.choices.find(c => !c.lock).i, at: q.at }), true); } assert.strictEqual(S.logs.length, 1);
    if (R.gain.folk) assert(s.ev.some(e => e.e === 'trained' && e.p === 0));
  } });
}
{ // what each stage of the harbour allows, and how the chart opens up
  const no = world(0); assert.match(no.cmd(0, full(no, 'gulls')), /Grand Harbour/); const s = world(1), go = (o, x) => s.cmd(0, Object.assign(full(s, 'gulls'), o, x)), b = VOY.harbour(s, 0), P = s.players[0], S = () => s.peace.sea;
  assert.match(VOY.lock(s, 0, 'lanterns'), /Chart The Gull Stacks or Reedwater first/); assert.match(go({ to: 'nowhere' }), /Choose a land/); assert.match(go({ to: 'constructor' }), /Choose a land/); assert.match(go({ crew: ['pilot', 'cook', 'teller'] }), /only 2/); assert.match(go({ crew: ['pilot', 'pilot'] }), /Choose a crew/); assert.match(go({ crew: ['toString'] }), /Choose a crew/);
  assert.match(go({ hold: { food: 2 } }), /at least 3 crates of food/); assert.match(go({ hold: { food: 5, goods: 2 } }), /only 6 crates/); assert.match(go({ hold: null }), /at least/); assert.match(go({ hold: { food: -4 } }), /at least/); assert.strictEqual(VOY.view(s, 0, 0), null);
  P.res.g = 0; assert.match(go({ crew: ['pilot'] }), /Not enough gold/); P.res.g = 5000; const was = Object.assign({}, P.res); assert.strictEqual(go({ crew: ['pilot', 'cook'], hold: { food: 2, timber: 1, goods: 3 } }), true);
  assert.strictEqual(was.f - P.res.f, 600); assert.strictEqual(was.w - P.res.w, 80); assert.strictEqual(was.g - P.res.g, 90 + 50 + 210); assert.match(go({ to: 'reeds' }), /at sea/); assert.match(s.cmd(0, { c: 'helm', n: 0, i: 0 }), /no answer/); assert.match(s.cmd(0, { c: 'helm', n: 5, i: 0 }), /no answer/);
  let q = until(s, 0); assert.match(s.cmd(0, { c: 'helm', n: 0, i: 0, at: q.at - 1 }), /sailed on/); for (const i of [9, -1, 'x', undefined, null, .5]) assert.match(s.cmd(0, { c: 'helm', n: 0, i }), /Choose an answer/); const hid = q.ask.choices.find(c => c.who && !['pilot', 'cook'].includes(c.who)); if (hid) assert.match(s.cmd(0, { c: 'helm', n: 0, i: hid.i }), /aboard/);
  const left = q.left; sec(s, 500); assert.strictEqual(VOY.view(s, 0, 0).left, left, 'the ship waits for an answer'); const copy = SIM.load(JSON.stringify(s)); assert.deepStrictEqual(copy.peace.sea, JSON.parse(JSON.stringify(S())), 'a save keeps the voyage');
  while ((q = until(s, 0))) assert.strictEqual(s.cmd(0, { c: 'helm', n: 0, i: q.ask.choices.find(c => !c.lock).i, at: q.at }), true); assert.strictEqual(S().been.gulls, 1); assert(P.finds.puffins && !P.finds.shell); assert.strictEqual(VOY.charted(s, 0), 1); assert(P.res.g > 5000 - 350 + 300);
  assert.strictEqual(VOY.lock(s, 0, 'lanterns'), 'Too far for your ships. Finish the lighthouse at the harbour first'); b.stage = 3; assert.strictEqual(VOY.lock(s, 0, 'lanterns'), null); b.stage = 4; assert.strictEqual(go({}), true); assert.match(go({}), /on its way there/); assert.strictEqual(go({ to: 'reeds', crew: ['cook'] }), true); assert.match(go({ to: 'orchard' }), /Both your ships/); assert.deepStrictEqual(S().ships.map(v => v.n), [0, 1]);
}
{ // effects, both finds, short of food, a visit when everything is home
  const s = world(), S = chart(s), P = s.players[0], food = s.eco(0, 'f'), most = s.most(0), fame = s.peace.fame[0]; P.finds = { sunflowers: 1, poppies: 1 }; s.uc = {}; assert(Math.abs(s.eco(0, 'f') / food - 1.05) < 1e-9); assert.strictEqual(s.most(0), most + 5);
  const trip = (to, crew, f) => { assert.strictEqual(s.cmd(0, full(s, to, crew)), true); const v = S.ships[0]; let q; while ((q = until(s, v.n))) assert.strictEqual(s.cmd(0, { c: 'helm', n: v.n, i: f(q), at: q.at }), true); return S.logs[0]; };
  const best = q => (q.ask.choices.find(c => c.find && c.find.length > 1 && !c.lock) || q.ask.choices.find(c => !c.lock)).i; let v = trip('cliffs', ['naturalist'], best); assert.deepStrictEqual(v.got.finds, ['ponies', 'lion']); assert(P.finds.lion && s.peace.fame[0] >= fame + 50); assert(s.buyPrice(0, 'f') < Math.round(P.price.f * 1.15));
  v = trip('cliffs', [], best); assert.deepStrictEqual(v.got.finds, []); assert.strictEqual(VOY.entry(v.log.find(e => e.node === 'bring')).did, 'Learn all we can'); assert(v.log.some(e => e.k === 'sold'));
  assert.strictEqual(s.cmd(0, full(s, 'city')), true); S.ships[0].hold.food = 0; for (let q; (q = until(s, 0));) { S.ships[0].hold.food = Math.min(S.ships[0].hold.food, 0); assert.strictEqual(s.cmd(0, { c: 'helm', n: 0, i: q.ask.choices.find(c => !c.lock && !(c.cost || {}).food).i, at: q.at }), true); } assert(S.logs[0].log.some(e => e.k === 'hungry')); assert(S.logs.length <= 12);
}
{ // charting every land wins, both ships of both people keep apart, and nothing is told twice too soon
  const s = world(), E = s.peace; let best = 0; for (let n = 0; n < 40 && VOY.charted(s, 0) < 9; n++) { const to = Object.keys(D.LANDS).find(l => !VOY.peek(s, 0).been[l] && !VOY.lock(s, 0, l)); assert(to, 'there is always somewhere new to sail to'); s.players[0].res.f = 9000; assert.strictEqual(s.cmd(0, full(s, to)), true); let q; while ((q = until(s, 0))) s.cmd(0, { c: 'helm', n: 0, i: q.ask.choices.find(c => !c.lock).i, at: q.at }); best = Math.max(best, ...Object.values(E.sea.met)); }
  assert(best <= 2, 'the whole chart without hearing anything a third time'); assert(!E.won.world); PEACE.run(s); assert(E.won.world); assert.strictEqual(s.players[1].finds, undefined);
}
{ // old saves, and other kinds of game
  const s = world(), j = JSON.parse(JSON.stringify(s)); delete j.peace.sea; const o = SIM.load(j); assert.strictEqual(VOY.charted(o, 0), 0); PEACE.run(o); assert.strictEqual(o.cmd(0, full(o, 'gulls')), true); assert.strictEqual(o.cmd(1, full(o, 'gulls')), 'Only in peaceful games');
  const c = new SIM.Sim({ map: 'green', size: 'small', seed: 5, mode: 'conquest', players: [{}, { level: 'easy' }] }); assert.strictEqual(c.cmd(0, { c: 'sail', to: 'gulls' }), 'Only in peaceful games');
}
console.log(`ok: ${played} answers played, ${Object.keys(VOY.SEA).length} things at sea, ${Object.keys(D.LANDS).length} lands`);
