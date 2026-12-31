'use strict';
/* Townspeople out for a stroll, in peaceful games. They are only to look at: the rules know nothing of them, they are not
   saved, and two friends sharing a world each see their own. So this file may use Math.random, but must never change the sim.
   They leave their home, follow the roads to a garden, a market or another pleasant place, look around and walk back.
   FOLK.pets(sim, seconds) -> animals that came home with the ships, in the same form, with find and left instead of look and f
   FOLK.update(sim, seconds, sees) -> the people to draw: { x, y, f (facing), st, look, age, k (size), a (0..1 how solid) } */
(function (root) {
  const D = root.DATA, PER = [0, .5, 1, 1.5], MOST = 34, FAR = 20, PACE = .85;
  let list = [], of = null, wait = 0, tourWait = 0, n = 0;
  const pick = l => l[Math.random() * l.length | 0], free = (s, x, y) => x >= 0 && y >= 0 && x < s.W && y < s.W && s.block[y * s.W + x] !== 1;
  // The easiest way from one building to another over open ground, much preferring roads. Looks only at a square around them.
  function way(s, a, b) {
    const x0 = Math.max(0, Math.min(a.x, b.x) - 6), y0 = Math.max(0, Math.min(a.y, b.y) - 6), w = Math.min(s.W, Math.max(a.x, b.x) + 10) - x0, h = Math.min(s.W, Math.max(a.y, b.y) + 10) - y0;
    const cost = new Float32Array(w * h).fill(1e9), from = new Int32Array(w * h).fill(-1), B = [], push = (i, c) => { const k = c * 2 | 0; (B[k] = B[k] || []).push(i); };
    const near = (o, x, y) => x >= o.x - 1 && y >= o.y - 1 && x <= o.x + o.sz && y <= o.y + o.sz;
    for (let y = a.y - 1; y <= a.y + a.sz; y++) for (let x = a.x - 1; x <= a.x + a.sz; x++) if (x >= x0 && y >= y0 && x < x0 + w && y < y0 + h && free(s, x, y)) { const i = (y - y0) * w + x - x0, c = s.road[y * s.W + x] ? 0 : 3; if (c < cost[i]) { cost[i] = c; push(i, c); } }
    for (let k = 0; k < B.length; k++) for (let q = 0; B[k] && q < B[k].length; q++) {
      const i = B[k][q], x = i % w + x0, y = (i / w | 0) + y0, c = cost[i]; if ((c * 2 | 0) !== k) continue;
      if (near(b, x, y) && free(s, x, y)) { const L = []; for (let j = i; j >= 0; j = from[j]) L.push([j % w + x0 + .5, (j / w | 0) + y0 + .5]); return L.reverse(); }
      for (let d = 0; d < 8; d++) {
        const p = [1, 1, 0, -1, -1, -1, 0, 1][d], r = [0, 1, 1, 1, 0, -1, -1, -1][d], X = x + p, Y = y + r; if (X < x0 || Y < y0 || X >= x0 + w || Y >= y0 + h || !free(s, X, Y) || (p && r && (!free(s, X, y) || !free(s, x, Y)))) continue;
        const j = (Y - y0) * w + X - x0, e = c + (p && r ? 1.42 : 1) * (s.road[Y * s.W + X] ? .5 : 1.7); if (e < cost[j] - .001) { cost[j] = e; from[j] = i; push(j, e); }
      }
    }
    return null;
  }
  function round(L) { // cut the corners, so nobody turns on their heel
    if (L.length < 3) return L; const out = [L[0]]; for (let i = 1; i < L.length - 1; i++) { const [a, b, c] = [L[i - 1], L[i], L[i + 1]]; out.push([b[0] + (a[0] - b[0]) * .3, b[1] + (a[1] - b[1]) * .3], [b[0] + (c[0] - b[0]) * .3, b[1] + (c[1] - b[1]) * .3]); } out.push(L[L.length - 1]); return out;
  }
  function invite(s, sees) { // somebody opens their door
    const homes = s.blds.filter(b => b.t === 'house' && b.done && sees(b.x + 1, b.y + 1)); if (!homes.length) return;
    const want = Math.min(MOST, homes.reduce((k, b) => k + PER[b.lv || 1], 0) + 1 | 0); if (list.filter(o => !o.guest).length >= want) return;
    if (root.SKY && Math.random() < root.SKY.at(s, root.VIEW && root.VIEW.sky).dark * .6) return; // most people are at home at night
    const h = pick(homes); if (Math.random() > PER[h.lv || 1] / 1.5) return;
    const to = s.blds.filter(b => b.p === h.p && b.done && (D.BUILDINGS[b.t].charm || b.t === 'tc') && Math.hypot(b.x - h.x, b.y - h.y) < FAR); if (!to.length) return;
    const t = pick(to), L = way(s, h, t); if (!L || L.length < 3) return;
    const o = { path: round(L), i: 1, x: L[0][0], y: L[0][1], f: 0, st: 'walk', look: Math.random() * 6 | 0, age: s.players[h.p].age, k: 1, a: 0, side: (Math.random() - .5) * .34, to: t.id, back: false, rest: 0, id: -(++n), pace: PACE * (.85 + Math.random() * .3) };
    list.push(o); if (Math.random() < .22) list.push(Object.assign({}, o, { k: .72, look: Math.random() * 6 | 0, side: o.side > 0 ? o.side - .3 : o.side + .3, id: -(++n), rest: .5 })); // a child comes along
  }
  // Show a few of the visiting parties. Their guide carries a pennant. There is no unit or path in the save.
  function tour(s, sees) {
    s.peace.council.towns.forEach((t, p) => {
      if (!t.gates || list.filter(o => o.guest && o.p === p).length >= (t.party ? 9 : 4)) return;
      const places = s.blds.filter(b => b.p === p && b.done && !b.dead && sees(b.x + 1, b.y + 1));
      const h = pick(places.filter(b => b.t === 'tc' || b.t === 'station' || b.t === 'market')); if (!h) return;
      const b = pick(places.filter(b => b !== h && (b.t === 'tc' || D.BUILDINGS[b.t].charm || D.BUILDINGS[b.t].marvel || D.BUILDINGS[b.t].fine) &&
        Math.hypot(b.x - h.x, b.y - h.y) < FAR)); if (!b) return;
      const L = way(s, h, b); if (!L || L.length < 3) return;
      const path = round(L), col = s.players[1 - p]?.color || '#e5a83b';
      for (let i = 0; i < (t.party ? 3 : 2); i++) list.push({ guest: true, p, pennant: i ? null : col, path: path.slice(), i: 1,
        x: path[0][0], y: path[0][1], f: 0, st: 'walk', look: Math.random() * 6 | 0, age: s.players[p].age,
        k: i === 2 ? .78 : 1, a: 0, side: i === 1 ? -.15 : .15, to: b.id, rest: i * .6, id: -(++n), pace: PACE });
    });
  }
  function walk(s, o, dt) {
    o.a = Math.min(1, o.a + dt * 2); if (o.rest > 0) { o.rest -= dt; o.st = 'idle'; if (o.rest <= 0 && o.turn) { o.turn = false; o.path.reverse(); o.i = 1; o.back = true; } return true; }
    if (o.i >= o.path.length) {
      if (o.back) { o.gone = true; return true; } const t = s.ents.get(o.to); o.rest = 3 + Math.random() * 6; o.turn = true; if (t) o.f = Math.atan2(t.y + t.sz / 2 - o.y, t.x + t.sz / 2 - o.x); return true;
    }
    const p = o.path[o.i], q = o.path[o.i - 1], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, tx = p[0] - (p[1] - q[1]) / l * o.side, ty = p[1] + (p[0] - q[0]) / l * o.side; // a little to one side of the middle
    if (!free(s, p[0] | 0, p[1] | 0)) return false; // something was built here
    const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy), step = o.pace * dt * (s.road[(o.y | 0) * s.W + (o.x | 0)] ? 1.15 : 1); o.st = 'walk'; if (d > .02) o.f = Math.atan2(dy, dx);
    if (d <= step) { o.x = tx; o.y = ty; o.i++; } else { o.x += dx / d * step; o.y += dy / d * step; } return true;
  }
  function update(s, dt, sees) {
    if (of !== s) { of = s; list = []; wait = tourWait = 0; } if (!s.peace || !dt) return list;
    dt = Math.min(dt, .5); if ((wait -= dt) <= 0) { wait = .35; invite(s, sees); }
    if (s.peace.council && (tourWait -= dt) <= 0) { tourWait = 2; tour(s, sees); }
    list = list.filter(o => { if (o.gone || !walk(s, o, o.gone ? 0 : dt)) o.gone = true; if (o.gone) { o.a -= dt * 2; return o.a > 0; } return true; }); return list;
  }
  /* Animals that came home with the ships. They amble about the town centre and the gardens, stop, and look around. Drawn only. */
  let herd = [], herdOf = null, herdWait = 0; const SLOW = { tortoises: .16, puffins: .5, goats: .45, ponies: .8, foxes: .85, pheasants: .4 };
  function pets(s, dt) {
    if (herdOf !== s) { herdOf = s; herd = []; herdWait = 0; } if (!s.peace || !dt) return herd; dt = Math.min(dt, .5);
    if ((herdWait -= dt) <= 0) {
      herdWait = 2; s.players.forEach((P, p) => { for (const f in P.finds || {}) {
        if (!D.FINDS[f] || D.FINDS[f].kind !== 'animal' || herd.filter(o => o.find === f && o.p === p).length >= 3) continue; const L = s.blds.filter(b => b.p === p && b.done && ['tc', 'garden', 'square', 'pond', 'watergarden', 'farm', 'market'].includes(b.t)); if (!L.length) continue;
        for (let k = 0; k < 12; k++) { const b = pick(L), a = Math.random() * 6.283, r = b.sz * .75 + Math.random() * 3, x = b.x + b.sz / 2 + Math.cos(a) * r, y = b.y + b.sz / 2 + Math.sin(a) * r; if (!free(s, x | 0, y | 0)) continue; herd.push({ find: f, pet: 1, p, x, y, hx: x, hy: y, tx: x, ty: y, rest: Math.random() * 5, st: 'idle', left: Math.random() < .5, k: .74 + Math.random() * .14, a: 0, id: -(++n) }); break; }
      } });
    }
    herd = herd.filter(o => {
      o.a = Math.min(1, o.a + dt); if (!free(s, o.x | 0, o.y | 0) || !((s.players[o.p] || {}).finds || {})[o.find]) return false; // something was built here; another will turn up
      if (o.rest > 0) { o.st = 'idle'; if ((o.rest -= dt) <= 0) { const a = Math.random() * 6.283, r = 1 + Math.random() * 3; o.tx = o.hx + Math.cos(a) * r; o.ty = o.hy + Math.sin(a) * r; } return true; }
      const dx = o.tx - o.x, dy = o.ty - o.y, d = Math.hypot(dx, dy), step = (SLOW[o.find] || .5) * dt, x = o.x + dx / (d || 1) * step, y = o.y + dy / (d || 1) * step; if (d <= step || !free(s, x | 0, y | 0)) { o.rest = 2 + Math.random() * 7; return true; }
      o.st = 'walk'; o.x = x; o.y = y; if (Math.abs(dx - dy) > .05) o.left = dx - dy < 0; return true;
    }); return herd;
  }
  root.FOLK = { update, pets, way, LOOKS: ['#8f5f48', '#64804e', '#ab8a45', '#735f8e', '#527a80', '#a65f56'] };
})(typeof window !== 'undefined' ? window : globalThis);
