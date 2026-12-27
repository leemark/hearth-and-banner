'use strict';
/* Great projects of peaceful games: a landmark raised in four stages by villagers. No DOM.
   A project is a building with `stage` (stages finished) and, while people work on the next one, `step` (0..1).
   The first stage is an ordinary foundation. Each later one is begun with the order `stage`, which pays for it, and
   then needs builders just as the first did. DATA.PROJECTS says what every stage costs and brings. Nothing is ever
   lost by waiting. A finished project lets its town hold feast days, which cost food for everybody.
   Everything here is part of the rules, so it must repeat exactly. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const D = root.DATA || require('./data.js');
  const { BUILDINGS, PROJECTS: ALL, FEAST } = D;
  const getPeace = () => root.PEACE || require('./peace.js');
  const SEC = 20, OUT = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // the four sides a shore can be on

  const stages = b => ALL[b.t].stages, stage = b => b.stage || 0;
  const mine = (s, p) => s.blds.filter(b => b.p === p && b.done && !b.dead && ALL[b.t]);
  const finished = (s, p) => mine(s, p).filter(b => stage(b) >= stages(b).length);
  const raised = (s, p) => mine(s, p).reduce((n, b) => n + stage(b), 0);
  const next = b => stages(b)[stage(b)] || null;
  const fx = b => stages(b).slice(0, stage(b)).flatMap(S => S.fx || []);
  const room = b => stages(b).slice(0, stage(b)).reduce((n, S) => n + (S.pop || 0), 0);

  /* ---------- pleasing homes ---------- */
  // What it brings to homes, and how far that reaches: further with every stage. The bells are heard all over town.
  const charms = b => stages(b).slice(0, stage(b)).map(S => S.charm).filter(Boolean);
  const reach = (b, k) => (k === 'bells' ? 1e9 : getPeace().CHARM_R + D.PROJECT_REACH * (stage(b) - 1));

  /* ---------- a harbour needs a shore ---------- */
  // The side (0 +x, 1 +y, 2 -x, 3 -y) where most open water lies close to a square of land, or -1.
  function shore(s, x, y, sz) {
    let best = -1, most = 0;
    for (let f = 0; f < 4; f++) {
      let near = 0, n = 0;
      for (let i = 0; i < sz; i++) for (let d = 1; d <= 6; d++) { const [X, Y] = tile(x, y, sz, f, i, d); if (X < 0 || Y < 0 || X >= s.W || Y >= s.W || s.terr[Y * s.W + X] !== 4) continue; n++; if (d === 2) near++; }
      if (near >= 3 && n >= 12 && n > most) { most = n; best = f; }
    }
    return best;
  }
  // The tile d steps out from side f, i tiles along it.
  const tile = (x, y, sz, f, i, d) => { const [a, b] = OUT[f]; return [a > 0 ? x + sz - 1 + d : a ? x - d : x + i, b > 0 ? y + sz - 1 + d : b ? y - d : y + i]; };

  /* ---------- building ---------- */
  function lock(s, b) { // why the next stage cannot begin; null when it can
    const S = next(b); if (!b.done) return 'Finish the first stage'; if (!S) return 'It is finished'; if (b.step != null) return 'Your people are working on it';
    return S.age > s.players[b.p].age ? 'Needs ' + D.AGES[S.age] : null;
  }
  function work(s, b, n) { b.step += n / next(b).time; if (b.step >= 1) { delete b.step; done(s, b); } } // n seconds of one villager's work
  function done(s, b) { // also called when the foundation is finished
    b.stage = stage(b) + 1; s.uc = {}; s.count(); const S = stages(b)[b.stage - 1]; getPeace().fame(s, b.p, S.fame);
    s.emit('stage', { p: b.p, id: b.id, t: b.t, n: b.stage, last: b.stage === stages(b).length, x: b.x + b.sz / 2, y: b.y + b.sz / 2 });
  }

  /* ---------- feast days ---------- */
  const feastCost = (s, p) => ({ f: Math.max(FEAST.least, s.players[p].pop * FEAST.head) });
  function feastLock(s, p) {
    if (!finished(s, p).length) return 'Finish a great project first'; const t = (s.players[p].feast || 0) - s.tick;
    return t > 0 ? `Everybody is still full. Ask again in ${t > 60 * SEC ? Math.ceil(t / 60 / SEC) + ' minutes' : 'a minute'}` : null;
  }

  function cmd(s, p, o) {
    const P = s.players[p];
    if (o.c === 'feast') {
      const why = feastLock(s, p), c = feastCost(s, p), P0 = getPeace(); if (why) return why; if (s.missing(p, c)) return 'Not enough food';
      s.pay(p, c); P.feast = s.tick + FEAST.wait * SEC; P0.fame(s, p, FEAST.fame);
      const E = P0.of(s, p); for (const q of P0.others(s, p)) if (!E || E.met[q]) P0.warm(s, p, q, FEAST.warm);
      const F = s.peace.fest = s.peace.fest || {}; F[p] = Math.max(F[p] || 0, s.tick + FEAST.time * SEC); s.emit('feast', { p }); return true;
    }
    const b = s.ents.get(o.b); if (!b || b.k !== 'b' || b.p !== p || b.dead || !ALL[b.t]) return 'Choose one of your great projects';
    const why = lock(s, b), m = !why && s.missing(p, next(b).cost); if (why) return why; if (m) return 'Not enough ' + D.RES_NAME[m].toLowerCase();
    s.pay(p, next(b).cost); b.step = 0; s.emit('placed', { t: b.t, x: b.x, y: b.y, sz: b.sz, p, id: b.id }); return true;
  }
  const API = { stage, stages, next, mine, finished, raised, fx, room, charms, reach, shore, tile, lock, work, done, feastCost, feastLock, cmd };
  if (inNode) module.exports = API; else root.PROJECTS = API;
})(typeof window !== 'undefined' ? window : globalThis);
