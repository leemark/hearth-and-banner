'use strict';
/* The town behind the opening screen: a grown one, laid out by hand in the middle of a real map, with people at work.
   It is an ordinary peaceful game that nobody plays, so the view, the townspeople and the water all work as they do in play. */
(function (root) {
  const inNode = typeof module !== 'undefined', D = root.DATA || require('./data.js'), getSim = () => root.SIM || require('./sim.js');
  const G = 9; // a street every nine tiles, with room for eight between
  // [block across, block down, [building, x, y, level of a home or stages of a project]...]. Down the page is +x +y, to the right is +x -y.
  const TOWN = [
    [0, 0, ['tc', 0, 0], ['market', 5, 0], ['fountain', 5, 4], ['house', 0, 6, 3], ['house', 3, 6, 2], ['garden', 6, 6], ['statue', 4, 4]],
    [-1, -1, ['cathedral', 1, 1, 4], ['statue', 0, 7], ['statue', 7, 0]],
    [0, -1, ['house', 0, 0, 3], ['house', 3, 0, 3], ['house', 6, 0, 2], ['garden', 0, 3], ['fountain', 3, 3], ['house', 6, 3, 3], ['house', 0, 6, 3], ['house', 3, 6, 3], ['garden', 6, 6]],
    [-1, 0, ['library', 0, 0], ['university', 4, 0], ['garden', 0, 4], ['house', 0, 6, 3], ['house', 3, 6, 3], ['house', 6, 5, 2]],
    [1, -1, ['house', 0, 0, 2], ['house', 0, 3, 2], ['orchard', 3, 0], ['chapel', 3, 5], ['house', 0, 6, 2]],
    [1, 0, ['house', 0, 0, 2], ['house', 3, 0, 1], ['house', 0, 3, 2], ['garden', 3, 3], ['house', 0, 6, 1], ['smithy', 4, 5]],
    [0, 1, ['house', 0, 0, 2], ['house', 3, 0, 2], ['house', 6, 0, 1], ['orchard', 0, 3], ['house', 4, 4, 1]],
    [-1, 1, ['watergarden', 1, 1, 4]],
    [0, -2, ['house', 0, 6, 2], ['house', 3, 6, 2], ['house', 6, 6, 2], ['house', 0, 3, 1], ['garden', 3, 3], ['lumber', 5, 1]],
    [1, -2, ['mill', 0, 5], ['farm', 3, 5], ['farm', 3, 1], ['farm', -1, 1]],
    [2, -1, ['mill', 1, 3], ['farm', 0, 0], ['farm', 4, 1], ['farm', 0, 5], ['farm', 4, 5]],
    [-1, -2, ['house', 6, 6, 1], ['house', 3, 6, 1]], [-2, -1, ['house', 6, 6, 1], ['house', 6, 3, 1]],
    [-2, 0, ['mill', 5, 0], ['farm', 4, 3], ['farm', 1, 1]], [1, 1, ['farm', 0, 0], ['farm', 4, 0], ['mill', 0, 4], ['farm', 3, 4]],
  ];
  const built = (i, j) => TOWN.some(b => b[0] === i && b[1] === j);
  const SEED = { green: 7, amber: 4, dune: 3, frost: 5 };

  function site(s) { // the driest place near the middle, with a lake not far off if there is one
    let best = null, top = -1e9; const W = s.W, wet = (x, y) => s.terr[y * W + x] === 4;
    for (let y = 40; y <= W - 40; y += 2) for (let x = 40; x <= W - 40; x += 2) {
      let v = -Math.abs(x - W / 2) - Math.abs(y - W / 2); for (let j = -26; j <= 26; j += 2) for (let i = -26; i <= 26; i += 2) if (wet(x + i, y + j)) { const r = Math.max(Math.abs(i), Math.abs(j)); v += r < 17 ? -9 : r > 18 && i > j ? .5 : 0; }
      if (v > top) { top = v; best = [x, y]; }
    } return best;
  }
  function stage(map) {
    if (!D.MAPS[map]) map = 'green';
    const s = new (getSim().Sim)({ map, size: 'medium', seed: SEED[map], mode: 'peace', tame: true, revealed: true, rich: true, players: [{ people: 'sunmere', bare: true }, { people: 'karhold', bare: true }] });
    const P = s.players[0], W = s.W, [cx, cy] = site(s), open = (x, y) => x > 0 && y > 0 && x < W - 1 && y < W - 1 && s.terr[y * W + x] !== 4;
    P.age = 4; P.res = { f: 9e4, w: 9e4, g: 9e4, s: 9e4 }; s.uc = {};
    const clear = (x, y) => { const n = s.ents.get(s.nodeAt[y * W + x]); if (!n) return; n.dead = true; s.ents.delete(n.id); s.nodes.splice(s.nodes.indexOf(n), 1); s.nodeAt[y * W + x] = 0; s.block[y * W + x] = 0; };
    const lots = TOWN.map(([i, j]) => [cx + i * G, cy + j * G]), town = (x, y, m) => lots.some(([a, b]) => x >= a - m && y >= b - m && x <= a + G + m && y <= b + G + m);
    for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) if (town(x, y, 0)) clear(x, y);
    for (const n of s.nodes.filter(n => D.NODES[n.t].animal && town(n.x, n.y, 3))) { n.dead = true; s.ents.delete(n.id); } s.nodes = s.nodes.filter(n => !n.dead);
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) for (let k = 0; k <= G; k++) { // streets run between two blocks, not round the edge of town, where they would look like a grid
      const lay = (x, y) => { if (open(x, y) && !s.block[y * W + x]) s.road[y * W + x] = 1; };
      if (built(i, j) && built(i, j - 1)) lay(cx + i * G + k, cy + j * G); if (built(i, j) && built(i - 1, j)) lay(cx + i * G, cy + j * G + k);
    }
    s.roadV++;
    for (const [i, j, ...list] of TOWN) for (const [t, x, y, n] of list) {
      const X = cx + i * G + 1 + x, Y = cy + j * G + 1 + y, z = D.BUILDINGS[t].sz; let ok = true; for (let b = 0; b < z; b++) for (let a = 0; a < z; a++) if (!open(X + a, Y + b) || s.block[(Y + b) * W + X + a]) ok = false;
      if (!ok) continue; const b = s.addBld(t, 0, X, Y, true); if (D.PROJECTS[t]) b.stage = n; else if (t === 'house' && n > 1) b.lv = n;
    }
    for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) { // trees in the gaps soften the rows
      const q = y * W + x; if (!town(x, y, 0) || !open(x, y) || s.block[q] || s.bldAt[q] || s.road[q] || s.nodeAt[q]) continue;
      if (s.rand() < (map === 'dune' ? .1 : .2)) s.addNode('tree', x, y);
    }
    s.starts[0] = { x: cx + 1, y: cy + 1 };
    const add = (t, x, y) => { const f = s.nearFree(x, y, 0, 12); return f && s.addUnit(t, 0, f[0], f[1]); }, near = (b, l) => l.sort((p, q) => (p.x - b.x) ** 2 + (p.y - b.y) ** 2 - (q.x - b.x) ** 2 - (q.y - b.y) ** 2)[0];
    for (const b of s.blds.slice()) {
      if (b.t === 'farm') { const u = add('villager', b.x + 1.5, b.y + 1.5); if (u) s.cmd(0, { c: 'gather', ids: [u.id], id: b.id }); }
      if (b.t === 'lumber') for (let i = 0; i < 4; i++) { const n = near(b, s.nodes.filter(n => n.t === 'tree')), u = n && add('villager', n.x, n.y); if (u) s.cmd(0, { c: 'gather', ids: [u.id], id: n.id }); }
    }
    for (const u of s.units.filter(u => u.t === 'hero')) { const f = u.p ? null : s.nearFree(cx + 6, cy + 9.5, 0, 12); if (f) { u.x = u.px = f[0]; u.y = u.py = f[1]; } }
    s.uc = {}; s.flush(); s.count(); s.see(); s.ev = [];
    return { sim: s, home: { x: cx + 5, y: cy } };
  }
  root.FRONT = { stage }; if (inNode) module.exports = root.FRONT;
})(typeof globalThis !== 'undefined' ? globalThis : this);
