// node test/stories.js : neighbour stories. Every answer of every story is played to its end, and the rules around them are checked
const SIM = require('../js/sim.js'), D = require('../js/data.js'), PEACE = require('../js/peace.js'), STORIES = require('../js/stories.js');
let bad = 0; const T = (n, ok, more) => { if (!ok) { bad++; console.log('FAIL ' + n + (more != null ? '  ' + JSON.stringify(more) : '')); } else console.log('ok   ' + n); };
const world = (seed = 5, n = 2) => { const s = new SIM.Sim({ map: 'green', size: 'medium', seed, mode: 'peace', players: [{}, ...['Lady Ysolde', 'Baron Hask', 'Queen Maerwen'].slice(0, n).map((name, i) => ({ level: 'normal', name, people: ['eshar', 'sunmere', 'karhold'][i] }))] }); const P = s.players[0]; P.age = 4; P.cap = 60; P.res = { f: 9999, w: 9999, g: 9999, s: 9999 }; for (let q = 1; q <= n; q++) s.peace.met[q] = 1; return s; };
const sec = (s, n = 1) => { for (let i = 0; i < n; i++) { s.tick += 20; PEACE.run(s); s.flush(); } };
const tell = (s, id, q, v = 0) => { sec(s); const t = s.peace.tales[q] = { id, p: 0, node: 'start', v, at: s.tick, job: null }; s.peace.taleAt = 1e9; if (STORIES.ALL[id].two) t.o = q === 1 ? 2 : 1; if (STORIES.ALL[id].at) t.place = STORIES.ALL[id].at(s, 0, q); return t; };
const help = s => { // does whatever the running job asks for
  const t = Object.values(s.peace.tales)[0], j = t && t.job; if (!j) return; const c = s.ents.get(j.site), h = s.heroOf(0), tc = s.starts[0];
  if (j.k === 'find') { for (const g of c.guard) if (s.ents.has(g)) s.drop(s.ents.get(g)); h.x = c.x; h.y = c.y; } if (j.k === 'work') c.prog = 1; if (j.k === 'build') s.addBld(j.b, 0, tc.x + 6, tc.y + 6, true); if (j.k === 'study') j.got = j.need; if (j.left) j.left = 1;
};

/* ---------- the words and the data ---------- */
const s0 = world(), odd = [];
for (const [id, S] of Object.entries(STORIES.ALL)) for (let v = 0; v < (S.vars || 1); v++) for (const [k, N0] of Object.entries(S.nodes)) {
  const N = typeof N0 === 'function' ? N0({ v }, 1) : N0; if (!N.line || !N.text || N.choices.length < 2 || N.choices.length > 4) odd.push(id + '.' + k);
  for (const C of N.choices) if (!C.off && (!C.t || !(C.to ? S.nodes[C.to] : C.gain && C.say) || (C.gain && C.gain.boon && !D.BOONS[C.gain.boon]) || (C.job && C.job.t && !D.SITES[C.job.t]) || (C.job && C.job.b && !D.BUILDINGS[C.job.b]) || /undefined|NaN/.test(JSON.stringify(C) + (C.gain ? STORIES.gainText(C.gain) : '')))) odd.push(id + '.' + k + ': ' + C.t);
  if (S.after && !STORIES.ALL[S.after[0]]) odd.push(id + ' after');
}
T(`${Object.keys(STORIES.ALL).length} stories, all complete`, !odd.length, odd); T('every lasting thanks can be won', Object.keys(D.BOONS).every(b => JSON.stringify(Object.values(STORIES.ALL).map(S => Object.values(S.nodes).map(N => (typeof N === 'function' ? N({ v: 0 }, 0) : N).choices))).includes(`"${b}"`)));

/* ---------- every answer, to the end ---------- */
const lakes = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(k => STORIES.crossing(world(k, 3), 0, 1)); // a map with water to cross
for (const [id, S] of Object.entries(STORIES.ALL)) {
  const q = !S.who ? 1 : S.who[0] === 'hask' ? 2 : S.who[0] === 'maerwen' ? 3 : 1, wrong = []; let ends = 0;
  const walk = path => { // plays one path of answers from the start, then tries each further answer
    const s = world(lakes, 3); s.addBld('library', 0, s.starts[0].x - 6, s.starts[0].y, true); tell(s, id, q);
    for (const i of path) { let r = s.cmd(0, { c: 'tale', q, i, at: s.peace.tales[q].at }); if (r !== true) { wrong.push([path, r]); return; } for (let n = 0; n < 4 && s.peace.tales[q] && s.peace.tales[q].job; n++) { if (n === 1) { const j = SIM.load(JSON.stringify(s)); j.flush(); } help(s); sec(s); } }
    const t = s.peace.tales[q]; if (!t) { ends++; const off = !s.peace.told[id]; if (!off && s.peace.bond[q] !== 1) wrong.push([path, 'not counted']); if (s.sites.some(c => c.tale && !c.done)) wrong.push([path, 'a place was left behind']); if (path.length > 4) wrong.push([path, 'too long']); return; }
    if (t.job) { wrong.push([path, 'stuck', t.job]); return; } const v = STORIES.view(s, 0, q); if (/undefined|\{other\}/.test(JSON.stringify(v))) wrong.push([path, 'words']); for (const c of v.choices) walk(path.concat(c.i));
  };
  walk([]); T(`${id}: ${ends} endings`, !wrong.length && ends > 1, wrong);
}

/* ---------- the rules around them ---------- */
{ const s = world(4, 1), P = s.players[0]; tell(s, 'winter', 1); P.res.f = 10; T('an answer you cannot pay for is refused', s.cmd(0, { c: 'tale', q: 1, i: 0 }) === 'Not enough food' && P.res.f === 10 && !!s.peace.tales[1]); T('an answer to an older part is refused', s.cmd(0, { c: 'tale', q: 1, i: 2, at: -5 }) === 'The story has moved on'); s.cmd(0, { c: 'tale', q: 1, i: 2 }); T('“Not now” costs nothing', !s.peace.tales[1] && !s.peace.told.winter && s.peace.later.winter > s.tick); T('odd orders are harmless', typeof s.cmd(0, { c: 'tale', q: 'toString', i: 0 }) === 'string' && typeof s.cmd(0, { c: 'tale' }) === 'string'); }
{ const s = world(4, 1); PEACE.warm(s, 0, 1, 100); sec(s); T('no alliance before a few stories', PEACE.rank(s, 0, 1) === 2 && STORIES.short(s, 0, 1) === STORIES.BOND_NEED); s.peace.bond[1] = STORIES.BOND_NEED; PEACE.warm(s, 0, 1, 1); T('and one after them', PEACE.rank(s, 0, 1) === 3); }
{ const s = world(4, 1); s.peace.f['0-1'] = 90; PEACE.warm(s, 0, 1, 2); T('allies from an older save stay allies', PEACE.friend(s, 0, 1) === 92); PEACE.warm(s, 0, 1, -40); }
{ const s = world(4, 2); s.peace.f['0-2'] = 51; tell(s, 'quarrel', 1); s.cmd(0, { c: 'tale', q: 1, i: 0 }); T('taking sides never costs a whole step', s.peace.f['0-2'] === 50 && s.peace.f['0-1'] === 12); }
{ const s = world(4, 1); for (const k of ['tales', 'told', 'later', 'bond', 'taleAt']) delete s.peace[k]; const l = SIM.load(JSON.stringify(s)); for (let i = 0; i < 200 && !Object.keys(l.peace.tales || {}).length; i++) sec(l); T('an older save starts telling stories', Object.keys(l.peace.tales).length === 1); }
{ const s = new SIM.Sim({ map: 'green', size: 'small', seed: 3, mode: 'peace', players: [{}, { human: true }] }); s.peace.met[1] = 1; s.peace.of[1].met[0] = 1; PEACE.warm(s, 0, 1, 100); sec(s, 200); T('two people alone need no stories', PEACE.rank(s, 0, 1) === 3 && !Object.keys(s.peace.tales).length); }

/* ---------- a bridge, with real villagers ---------- */
{
  let s, t; for (let seed = 1; seed < 9; seed++) { s = world(seed, 1); t = tell(s, 'bridge', 1); if (t.place) break; } const P = s.players[0], v = s.units.filter(u => u.p === 0 && u.t === 'villager');
  s.cmd(0, { c: 'tale', q: 1, i: 0 }); const c = s.ents.get(t.job.site), [x0, y0, x1, y1] = c.box, X = c.ax === 'x', from = X ? [x0 - .5, y0 + .5] : [x0 + .5, y0 - .5], to = X ? [x1 + .5, y0 + .5] : [x0 + .5, y1 + .5];
  const len = w => { const p = [from].concat(w.findPath(from[0], from[1], to[0], to[1], to[0], to[1], .2, 0).pts); return p.slice(1).reduce((n, a, i) => n + Math.hypot(a[0] - p[i][0], a[1] - p[i][1]), 0); }, before = len(s);
  T('villagers take the work', s.cmd(0, { c: 'aid', ids: v.map(u => u.id), id: c.id }) === true && s.cmd(0, { c: 'aid', ids: [s.heroOf(0).id], id: c.id }) === 'Only villagers can help there'); for (const u of v) { const f = s.nearFree(from[0], from[1], 0); u.x = f[0]; u.y = f[1]; }
  let n = 0; while (t.job && n++ < 20 * 120) s.step(); T(`four villagers build it in ${Math.round(n / 20)} seconds`, !t.job && t.node === 'name' && c.done && n > 200, [n, c.prog]);
  const wet = (w, f) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (!f(y * w.W + x)) return false; return true; }, l = SIM.load(JSON.stringify(s));
  T(`it shortens the way from ${Math.round(before)} to ${Math.round(len(s))} tiles`, len(s) < before - 6); T('it still stands after saving and loading', wet(l, k => !l.block[k] && l.terr[k] !== 4) && len(l) === len(s)); T('nothing can be built on it', !s.canPlace(0, 'palisade', x0, y0) && !l.canPlace(0, 'palisade', x0, y0)); s.step(); T('the villagers are free again', v.every(u => !u.ord || u.ord.t !== 'aid'));
}
console.log(bad ? bad + ' failed' : 'all well'); process.exit(bad ? 1 : 0);
