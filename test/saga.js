// node test/saga.js : the story of a town never touches the rules, remembers the town exactly, and has words for everything
const SIM = require('../js/sim.js'), SAGA = require('../js/saga.js'), D = require('../js/data.js'), PEACE = require('../js/peace.js'), STORIES = require('../js/stories.js'), CAMPAIGN = require('../js/campaign.js');
let bad = 0; const T = (n, ok, more) => { if (!ok) { bad++; console.log('FAIL ' + n + (more != null ? '  ' + JSON.stringify(more) : '')); } else console.log('ok   ' + n); };
const world = (mode = 'peace') => new SIM.Sim({ map: 'green', size: 'small', seed: 5, mode, players: [{ level: 'normal', name: 'You' }, { people: 'eshar', level: 'normal', human: true, name: 'Ben' }, { people: 'karhold', level: 'normal', name: 'Baron Hask' }] });
const run = (s, min) => { for (let i = 0; i < min * 1200; i++) { s.step(); s.ev = []; } return s; }, rich = s => { for (const P of s.players) for (const r in P.res) P.res[r] += 4000; };

// the ghost of a town, set to the present, against the real one
function same(s, p, g) {
  const own = s.blds.filter(b => b.p === p && !b.dead), miss = own.filter(b => { const q = g.ents.get(b.id); return !q || q.t !== b.t || q.x !== b.x || q.y !== b.y || q.done !== b.done || (b.done && ((q.stage || 0) !== (b.stage || 0) || (b.t === 'house' && q.lv !== (b.lv || 1)))); });
  const roads = []; for (let i = 0; i < s.road.length; i++) if ((s.road[i] === p + 1) !== (g.road[i] === p + 1)) roads.push(i);
  return { ok: !miss.length && g.blds.length === own.length && !roads.length && g.players[p].age === s.players[p].age, miss: miss.map(b => b.t), n: [g.blds.length, own.length], roads: roads.length };
}

const s = world(); rich(s); run(s, 7);
T('only the computer neighbour tells stories, even with bots playing both seats', !s.peace.tales[1] && !PEACE.of(s, 1).tales[0] && !STORIES.short(s, 0, 1) && !STORIES.short(s, 1, 0));
// Give each town a home on a lane. Changes to story timing can change where the bots put their gardens.
const HOMES = require('../js/homes.js');
for (const p of [0, 1]) {
  const h = HOMES.homes(s, p).find(b => (HOMES.lane(s, p, b) || []).length >= 5);
  if (!h) continue; // the houses may already be on roads
  for (const t of ['garden', 'fountain']) {
    if (PEACE.charmOf(s, h).length >= 2) break;
    if (PEACE.charmOf(s, h).includes(D.BUILDINGS[t].charm)) continue;
    place: for (let y = h.y - 4; y <= h.y + 4; y++) for (let x = h.x - 4; x <= h.x + 4; x++) {
      if (s.canPlace(p, t, x, y)) { s.addBld(t, p, x, y, true); break place; }
    }
  }
  T(`player ${p}: lay the lane for the film`, s.cmd(p, { c: 'lane', ids: [h.id] }) === true);
}
const half = JSON.stringify(s); run(s, 6);
{ const two = SIM.load(half), three = SIM.load(half), free = SIM.load(half), was = JSON.parse(half).saga[0]; free.saga = null; for (const w of [two, three, free]) run(w, 3); // a saved copy forgets paths, so only copies can be compared
  T('a saved town goes on with its story', JSON.stringify(two.saga) === JSON.stringify(three.saga) && two.saga[0].b.length > was.b.length && JSON.stringify(two.saga[0].m.slice(0, was.m.length)) === JSON.stringify(was.m)); T('the rules are the same without it', free.hash() === two.hash()); }
{ const a = JSON.stringify(s); for (const p of [0, 1]) { const g = SAGA.ghost(s, p), f = SAGA.film(s, p); SAGA.pages(s, p, 'Oakhaven'); for (let k = 0; k <= 1.001; k += .01) g.seek(f.at(k));
    const now = same(s, p, g); T(`player ${p}: the last picture of the film is the town of today (${now.n[0]} buildings)`, now.ok && now.n[0] > 15, now); const L = s.saga[p]; T(`player ${p}: homes, trees and roads are remembered`, L.b.some(r => r.length > 7) && L.cut.length > 20 && L.road.length > 5, [L.b.filter(r => r.length > 7).length, L.cut.length, L.road.length]);
    g.seek(0); T(`player ${p}: it begins with a town centre and the whole forest`, g.blds.length === 1 && g.blds[0].t === 'tc' && g.nodes.length > s.nodes.filter(n => !D.NODES[n.t].animal).length && !g.road.some(v => v) && g.players[p].age === 1);
    g.seek(f.end); T(`player ${p}: jumping back and forth arrives at the same town`, same(s, p, g).ok); T(`player ${p}: the film runs forward from beginning to end`, f.at(0) === 0 && Math.abs(f.at(1) - f.end) < 1e-6 && f.marks.every((m, i) => (!i || m.k >= f.marks[i - 1].k) && Math.abs(f.at(m.k) - m.t) < .01) && f.secs >= 16 && f.secs <= 75); }
  T('looking changes nothing in the world', JSON.stringify(s) === a); T('it takes little room', JSON.stringify(s.saga[0]).length < 9000, JSON.stringify(s.saga[0]).length); }
{ const b = s.blds.find(b => b.p === 0 && b.t === 'house'), t = Math.floor(s.tick / 20); s.killB(b, -1); s.flush(); run(s, .1); const r = s.saga[0].b.find(r => r[0] === b.id), g = SAGA.ghost(s, 0); g.seek(t); const was = g.ents.has(b.id); g.seek(g.end); T('a house that is gone was there before', r[6] >= t && was && !g.ents.has(b.id)); }

// towns from before the story was written
{ const j = JSON.parse(JSON.stringify(s)); delete j.saga; const o = SIM.load(j), again = SIM.load(JSON.stringify(o)); T('an older town is given a story', !!o.saga && o.saga[0].old > 0 && o.saga[0].m.some(m => m[1] === 'pen'));
  T('and keeps it', JSON.stringify(again.saga) === JSON.stringify(o.saga)); T('without a change to the rules', o.hash() === s.hash()); const g = SAGA.ghost(o, 0); g.seek(g.end); T('its film ends with the town of today', same(o, 0, g).ok, same(o, 0, g)); T('its moments are in order', o.saga[0].m.every((m, i, l) => !i || m[0] >= l[i - 1][0]));
  run(o, 1); T('and it goes on from there', o.saga[0].m.length >= again.saga[0].m.length); }

{ const w = run(world(), .5), l = Object.keys(D.LANDS)[0]; w.peace.sea = { been: { [l]: 1 }, met: {}, ships: [], logs: [], n: 1 }; w.players[0].finds = { [D.LANDS[l].finds[0]]: 200 }; const j = JSON.parse(JSON.stringify(w)); delete j.saga; T('ships that came home before the story was written are in it', SIM.load(j).saga[0].m.some(m => m[0] === 10 && m[1] === 'voyage' && m[2] === l)); }

// words for everything that can happen
{ const w = world(), L = w.saga[0], id = w.blds.find(b => b.p === 0).id, all = [];
  for (const t of Object.keys(D.BUILDINGS)) all.push(['first', t, id]); for (const a of [2, 3, 4, 5]) all.push(['age', a]); for (const t of Object.keys(D.BUILDINGS).filter(t => D.BUILDINGS[t].marvel)) all.push(['marvel', t, id], ['marvel', t, id, '~']);
  for (const t of D.PROJECT_MENU) for (const n of [1, 2, 3, 4]) all.push(['stage', t, n, id]); for (const q of [1, 2]) all.push(['met', q], ['friends', q, 2], ['friends', q, 3], ['beaten', q]); for (const t in STORIES.ALL) all.push(['tale', t, 2]); for (const t of ['bridge', 'beacon']) all.push(['raised', t, 20, 20]);
  for (const t in D.DISC) all.push(['found', t]); for (const t in D.BOOKS) all.push(['book', t]); for (const g of PEACE.GOALS) all.push(['won', g.id]); for (const t of ['chest', 'camp', 'ruin']) all.push(['loot', t]); for (const n of [25, 50, 75, 100, 125]) all.push(['folk', n]);
  for (const n of [1, 5, 12]) all.push(['wave', n, 12]); for (const t in D.LANDS || {}) all.push(['voyage', t, 1], ['voyage', t, 0]); all.push(['road', 900], ['rail', 900], ['fair', 'open', id], ['fair', 'end', id], ['grown', 2, id], ['grown', 3, id], ['feast'], ['show', id], ['shrine'], ['level'], ['fell'], ['raid'], ['fallen'], ['pen'], ['over', 'conquest', 0], ['over', 'conquest', 1]);
  all.push(['adventure', 'lights'], ['festival', 'lanterns'], ['worldwork', 'gate']);
  const kinds = new Set(all.map(m => m[0])); T('every kind of moment is tried', Object.keys(SAGA.TELL).every(k => k === 'founded' || (k === 'voyage' && !D.LANDS) || kinds.has(k)), [...kinds]); const odd = [];
  for (const m of all) for (const seed of [1, 2, 3]) for (const name of ['Oakhaven', '']) { w.seed = seed; L.m = [[0, 'founded'], [40, ...m]]; const l = SAGA.pages(w, 0, name), q = l.filter(p => p.t === 40), text = l.map(p => p.h + p.x + p.date + (p.notes || []).map(n => n[1]).join()).join(); if ((!q.length && m[1] !== 'golden') || /undefined|NaN|\[object|[{}]|\bnull\b| {2}|\.\.| {1}\./.test(text) || /[.!?] [a-z]/.test(text.replace(/” [a-z]/g, ''))) odd.push([m, text.slice(-160)]); }
  T(`${all.length} moments have words`, !odd.length, odd.slice(0, 4)); }

// Looking back and forth must also turn buildings back and forth, without inventing new stages.
{
  const w = world(), tc = PEACE.town(w, 1);
  const flip = b => w.cmd(b.p, { c: 'turn', id: b.id });
  const L = w.saga[1]; T('old records need no directions', !L.turns);
  const h = w.addBld('house', 1, tc.x + 5, tc.y, false);
  flip(h); w.tick = 20; SAGA.run(w);
  flip(h); flip(h); flip(tc);
  w.tick = 40; h.done = true; SAGA.run(w); flip(tc); flip(h);
  w.tick = 60; h.lv = 2; SAGA.run(w); flip(h);
  T('initial direction and later turns are recorded once each', JSON.stringify(L.turns[h.id]) === '[1,2,3]' && JSON.stringify(L.turns[tc.id]) === '[1,2]');
  const g = SAGA.ghost(SIM.load(JSON.stringify(w)), 1), is = (t, a, b) => {
    g.seek(t); return !!g.ents.get(tc.id).flip === a && !!g.ents.get(h.id)?.flip === b;
  };
  T('the film remembers turns, rewinds and keeps growth separate', is(3, false, true) && g.ents.get(h.id).lv === 2 && is(2, false, false) && is(0, false, false) && is(1, true, true) && is(3, false, true));
  const site = w.addBld('mill', 1, tc.x + 5, tc.y + 3, false);
  SAGA.run(w); flip(site); w.killB(site, -1); w.flush(); SAGA.run(w);
  T('a cancelled site leaves no turns in the film', !L.turns[site.id]);
}

// A move changes the ground from that second onwards, keeping the original story.
{
  const s = world(), b = PEACE.town(s, 1), start = [b.x, b.y], L = s.saga[1];
  T('an existing town needs no movement history', !L.moves);
  const plots = [];
  for (let y = 1; y < s.W && plots.length < 3; y++) for (let x = 1; x < s.W && plots.length < 3; x++)
    if (!s.moveError(1, b, x, y)) plots.push([x, y]);
  const move = (i, second) => {
    const [x, y] = plots[i]; s.tick = second * 20;
    return s.cmd(1, { c: 'relocate', id: b.id, x, y, flip: i === 1 }) === true;
  };
  T('a pause keeps only the last move', move(0, 2) && move(1, 2) && move(2, 4) && L.moves[b.id].length === 2);
  const g = SAGA.ghost(SIM.load(JSON.stringify(s)), 1);
  const is = (t, [x, y], flip) => {
    const news = g.seek(t), h = g.ents.get(b.id);
    return h.x === x && h.y === y && !!h.flip === flip && !news.some(n => n[1] === h);
  };
  T('the film rewinds moves and turns without rebuilding', is(1, start, false) && is(2, plots[1], true) && is(4, plots[2], false) && is(3, plots[1], true) && is(0, start, false));
}

// other kinds of game
{ const c = CAMPAIGN.create({ id: 'embers', level: 'normal' }); run(c, .2); T('a mission has no story of its own', c.saga === null && SIM.load(JSON.stringify(c)).saga === null);
  const w = new SIM.Sim({ map: 'green', size: 'small', seed: 3, players: [{}, { level: 'easy' }] }); run(w, .5); for (const b of w.blds) if (b.p === 0) w.killB(b, -1); for (const u of w.units) if (u.p === 0) w.killU(u, -1); w.flush(); w.judge(); run(w, .2); const l = SAGA.pages(w, 0, 'Oakhaven'), f = SAGA.film(w, 0), g = SAGA.ghost(w, 0); g.seek(f.end); T('a town that falls has a last page, and is last seen standing', l[l.length - 1].kind === 'over' && g.blds.length > 0, [l.map(p => p.kind), g.blds.length]); }
console.log(bad ? bad + ' failed' : 'all well'); process.exit(bad ? 1 : 0);
