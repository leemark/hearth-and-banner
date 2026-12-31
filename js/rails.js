'use strict';
/* The Age of Steam: railways, factories, steamships and the World's Fair. In conquest and in peaceful games. No DOM.
   Rails are not buildings. sim.rail holds owner + 1 for every tile (sim.railV changes with it), like roads: nothing is blocked by them.
   Nothing may be built over them, though, except your own gate. DATA.RAIL, FACTORY, DOCK and FAIR hold every number.

   A train is a unit of type `train` that never uses findPath. Its state is plain JSON on the unit:
     way  tiles it runs along, s  how far along them its engine is (1 = one tile; may be a fraction), run  true while it moves
     to   the station it is heading for, at  the station it stands in or came from, wait  tick when it leaves, been  stations of this round
     next a station it has been told to go to first (order `line`), stay  true when told to stop, on  people aboard (each has `ride`, a station)
     folk travellers aboard, load  crates aboard, src  where these were loaded
   Stations: gar (soldiers and villagers who wait for a train, each with `ride`), folk (travellers waiting).
   Factories: gar (workers), crates, make (part of the next crate). Docks: want (what the ship brings), sea (seconds until it is back).
   The Fair: got (crates delivered), openT (seconds it still has to stand open), shut (peaceful games: it is over and the hall remains).
   sim.torn = [[tile, owner, tick]] is track that enemies tore up and the railwaymen will mend.
   train() runs every tick for each train, run() once a second. Everything here is part of the rules, so it must repeat exactly. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const D = root.DATA || require('./data.js');
  const { UNITS, BUILDINGS, RAIL, FACTORY, DOCK, FAIR } = D, { hyp, atan2 } = D.EXACT;
  const getPeace = () => root.PEACE || (inNode ? require('./peace.js') : null), getHomes = () => root.HOMES || (inNode ? require('./homes.js') : null);
  const DT = .05, N8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]], TAIL = 3; // tiles of track behind the engine that are remembered, so the coaches have something to stand on
  const mul = (s, p, k) => { let n = 1; for (const m of s.fx(p)) if (m[k]) n *= m[k]; return n; };
  const stations = (s, p) => s.blds.filter(b => b.p === p && b.t === 'station' && b.done && !b.dead);
  const trains = (s, p) => s.units.filter(u => u.p === p && u.t === 'train' && !u.dead);
  const gap = (a, b) => hyp(a.x - b.x, a.y - b.y); // between two buildings, from corner to corner

  /* ---------- the track ---------- */
  function canRail(s, p, x, y) {
    const W = s.W, i = y * W + x; if (x < 1 || y < 1 || x >= W - 1 || y >= W - 1) return false;
    if (!s.players[p].level && !s.revealed && !(s.fogs[p] || s.fogs[0])[i]) return false;
    if (s.terr[i] > 3 || s.nodeAt[i] || (s.rail[i] && s.rail[i] !== p + 1)) return false;
    const b = s.bldAt[i] && s.ents.get(s.bldAt[i]); return b ? b.t === 'gate' && b.p === p : !s.block[i];
  }
  // Two tiles of track are joined when they touch; across a corner only if there is no way round over one tile. The picture follows the same rule.
  function joined(s, x, y, a, b) {
    const W = s.W, v = s.rail[y * W + x], X = x + a, Y = y + b; if (!v || X < 0 || Y < 0 || X >= W || Y >= W || s.rail[Y * W + X] !== v) return false;
    return !(a && b) || (s.rail[y * W + X] !== v && s.rail[Y * W + x] !== v);
  }
  // What drawing a line would do: tiles to lay, or, along track you already have, tiles to take up.
  function sketch(s, p, x0, y0, x1, y1) {
    const L = getHomes().line(x0, y0, x1, y1), fresh = L.filter(([x, y]) => !s.rail[y * s.W + x] && canRail(s, p, x, y)), old = L.filter(([x, y]) => s.rail[y * s.W + x] === p + 1), off = !fresh.length && old.length > 0;
    return { all: L, off, lay: off ? old : fresh };
  }
  const set = (s, i, v) => { s.rail[i] = v; s.railV++; };
  const cost = n => ({ w: RAIL.cost.w * n, g: RAIL.cost.g * n });
  function lay(s, p, L) { // as far as the stores go
    let n = 0; for (const [x, y] of L) { const i = y * s.W + x; if (s.rail[i]) continue; if (s.missing(p, RAIL.cost)) break; s.pay(p, RAIL.cost); set(s, i, p + 1); n++; } return n;
  }
  const ring = (s, b) => { const l = []; for (let y = b.y - 1; y <= b.y + b.sz; y++) for (let x = b.x - 1; x <= b.x + b.sz; x++) if (x >= 0 && y >= 0 && x < s.W && y < s.W && (x < b.x || y < b.y || x === b.x + b.sz || y === b.y + b.sz)) l.push(y * s.W + x); return l; };
  // Every tile of track that can be reached from some tiles, as a map from tile to the tile before it, and the distance.
  function flow(s, p, from) {
    const W = s.W, prev = new Map(), far = new Map(), Q = []; for (const i of from) if (!prev.has(i)) { prev.set(i, -1); far.set(i, 0); Q.push(i); }
    for (let h = 0; h < Q.length; h++) { const i = Q[h], x = i % W, y = (i - x) / W, on = s.rail[i] === p + 1; for (const [a, b] of N8) { const j = (y + b) * W + x + a; if (prev.has(j) || !(on ? joined(s, x, y, a, b) : s.rail[j] === p + 1 && x + a >= 0 && x + a < W)) continue; prev.set(j, i); far.set(j, far.get(i) + 1); Q.push(j); } }
    return { prev, far };
  }
  const track = (s, b) => ring(s, b).filter(i => s.rail[i] === b.p + 1);
  // The other stations that trains from this one can get to.
  function linked(s, b) { const from = track(s, b); if (!from.length) return []; const F = flow(s, b.p, from); return stations(s, b.p).filter(c => c !== b && track(s, c).some(i => F.prev.has(i))); }
  // Lines that touch a station on different sides are joined along its walls, so that trains can run through it. Called after every change by hand.
  function knit(s, p) {
    for (const b of stations(s, p)) for (let k = 0; k < 4; k++) {
      const l = track(s, b); if (l.length < 2) break; const F = flow(s, p, [l[0]]), W = s.W; if (l.every(i => F.prev.has(i))) break;
      const n = b.sz + 1, walk = Array.from({ length: n * 4 }, (_, i) => { const q = i / n | 0, d = i % n; return q === 0 ? [b.x - 1 + d, b.y - 1] : q === 1 ? [b.x + b.sz, b.y - 1 + d] : q === 2 ? [b.x + b.sz - d, b.y + b.sz] : [b.x - 1, b.y + b.sz - d]; }); let best = null;
      for (let i = 0; i < walk.length; i++) { const at = ([x, y]) => y * W + x; if (!F.prev.has(at(walk[i]))) continue; for (const dir of [1, -1]) { const L = []; for (let d = 1; d < walk.length; d++) { const t = walk[(i + dir * d + walk.length * 2) % walk.length]; if (s.rail[at(t)] === p + 1) { if (!F.prev.has(at(t)) && (!best || L.length < best.length)) best = L; break; } if (!canRail(s, p, ...t)) break; L.push(t); } } }
      if (!best || !best.length || !lay(s, p, best)) break;
    }
  }
  /* The cheapest new track from a station to another one (the nearest that is not linked yet, when none is named): the tiles still missing,
     or null when there is no way. Old track costs next to nothing, so this also mends a line that was cut. */
  function link(s, p, b, to) {
    const W = s.W, near = linked(s, b), goals = to ? [to] : stations(s, p).filter(c => c !== b && !near.includes(c)); if (!goals.length) return null;
    const ends = new Set(); const doors = c => { const l = track(s, c); return l.length ? l : ring(s, c); }; for (const c of goals) for (const i of doors(c)) ends.add(i); // new track grows out of the old
    const G = new Map(), F = new Map(), done = new Set(), H = []; // a heap of [cost, tile]
    const less = (a, c) => a[0] < c[0] || (a[0] === c[0] && a[1] < c[1]);
    const push = e => { let i = H.length; H.push(e); while (i) { const q = (i - 1) >> 1; if (!less(H[i], H[q])) break; [H[i], H[q]] = [H[q], H[i]]; i = q; } };
    const pop = () => { const r = H[0], e = H.pop(); if (H.length) { H[0] = e; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && less(H[c + 1], H[c])) c++; if (!less(H[c], H[i])) break; [H[i], H[c]] = [H[c], H[i]]; i = c; } } return r; };
    for (const i of doors(b)) if (canRail(s, p, i % W, (i - i % W) / W)) { const v = s.rail[i] ? .05 : 1; G.set(i, v); F.set(i, -1); push([v, i]); }
    while (H.length) {
      const [g, i] = pop(); if (done.has(i)) continue; done.add(i); const x = i % W, y = (i - x) / W;
      if (ends.has(i)) { const L = []; for (let k = i; k >= 0; k = F.get(k)) L.push([k % W, (k - k % W) / W]); return L.reverse().filter(([a, c]) => s.rail[c * W + a] !== p + 1); }
      for (const [a, c] of N8) {
        const X = x + a, Y = y + c, j = Y * W + X; if (done.has(j) || !canRail(s, p, X, Y) || (a && c && !canRail(s, p, X, y) && !canRail(s, p, x, Y))) continue;
        const v = g + (s.rail[j] ? .05 : 1) * (a && c ? 1.4 : 1); if (G.has(j) && G.get(j) <= v) continue; G.set(j, v); F.set(j, i); push([v, j]);
      }
    }
    return null;
  }

  /* ---------- where a train is ---------- */
  // The point s tiles along a way. Trains round every corner on the curve that is drawn there: from the edge of a tile, by its middle, to the other edge.
  function at(W, way, s) {
    const n = way.length, mid = k => { const i = way[k]; return [i % W + .5, (i - i % W) / W + .5]; }; if (n < 2) { const m = mid(0); return [m[0], m[1], 1, 0]; }
    s = Math.max(0, Math.min(n - 1, s)); const k = Math.min(n - 1, Math.floor(s + .5)), c = mid(k), t = s - k + .5;
    if (!k || k === n - 1) { const o = mid(k ? k - 1 : 1), dx = k ? c[0] - o[0] : o[0] - c[0], dy = k ? c[1] - o[1] : o[1] - c[1]; return [c[0] + dx * (t - .5), c[1] + dy * (t - .5), dx, dy]; }
    const a = mid(k - 1), b = mid(k + 1), ax = (a[0] + c[0]) / 2, ay = (a[1] + c[1]) / 2, bx = (b[0] + c[0]) / 2, by = (b[1] + c[1]) / 2, u = 1 - t;
    return [u * u * ax + 2 * u * t * c[0] + t * t * bx, u * u * ay + 2 * u * t * c[1] + t * t * by, u * (c[0] - ax) + t * (bx - c[0]), u * (c[1] - ay) + t * (by - c[1])];
  }
  const stride = (W, way, s) => { const k = Math.max(0, Math.min(way.length - 2, Math.floor(s))), d = Math.abs(way[k + 1] - way[k]); return d === 1 || d === W ? 1 : 1.4142; }; // length of the step that s is in
  const back = (W, way, s, d) => { while (d > 0 && s > 0) { const w = stride(W, way, s - 1e-6), k = Math.min(d / w, s - Math.max(0, Math.ceil(s) - 1)); s -= k; d -= k * w; } return s; }; // the place d tiles behind s, for the coaches
  function put(s, u) { const q = at(s.W, u.way, u.s); u.x = q[0]; u.y = q[1]; if (q[2] || q[3]) u.f = atan2(q[3], q[2]); }

  /* ---------- trains ---------- */
  function platform(s, b, u) {
    const l = track(s, b); u.way = [l.length ? l[l.length >> 1] : (b.y + b.sz) * s.W + b.x + 1];
    u.s = 0; put(s, u); u.px = u.x; u.py = u.y;
  }
  function launch(s, b) { // a new train at a station
    const u = s.addUnit('train', b.p, b.x + 1.5, b.y + 1.5);
    Object.assign(u, { at: b.id, to: 0, wait: s.tick + 20, been: [b.id], on: [], folk: 0, load: 0, run: false }); platform(s, b, u); return u;
  }
  const place = (s, u) => u.way[Math.max(0, Math.min(u.way.length - 1, Math.floor(u.s + .5)))];
  // Moving a station must not cut a line, strand passengers or buy extra track.
  function moveError(s, b, x, y) {
    const old = track(s, b), next = track(s, { p: b.p, sz: b.sz, x, y });
    if (old.length && !next.length) return 'Keep this station beside the same line';
    const F = flow(s, b.p, next);
    if (old.some(i => !F.prev.has(i))) return 'Keep this station beside the same line';
    if (trains(s, b.p).some(u => u.to === b.id && !F.prev.has(place(s, u)))) return 'Wait for the train or reconnect the track';
    return null;
  }
  function moved(s, b) {
    for (const u of trains(s, b.p)) {
      if (u.to === b.id) plan(s, u, b);
      else if (!u.run && u.at === b.id) platform(s, b, u);
    }
  }
  const works = (s, b) => s.blds.filter(c => c.p === b.p && c.done && !c.dead && c.t === 'factory' && s.dist(b, c.x + c.sz / 2, c.y + c.sz / 2) <= RAIL.reach + c.sz / 2);
  const fairAt = (s, b) => s.blds.find(c => c.p === b.p && c.t === 'fair' && c.done && !c.dead && c.openT == null && !c.shut && s.dist(b, c.x + c.sz / 2, c.y + c.sz / 2) <= RAIL.reach + c.sz / 2);
  const docks = (s, b) => s.blds.some(c => c.p === b.p && c.t === 'dock' && c.done && !c.dead && s.dist(b, c.x + 1.5, c.y + 1.5) <= RAIL.reach + 1.5);
  function abroad(s, b) { // peaceful games: the neighbour whose town this station serves, or -1
    if (!s.peace) return -1; const E = getPeace(); for (const q of E.others(s, b.p)) { const t = E.town(s, q); if (t && s.dist(t, b.x + 1.5, b.y + 1.5) <= RAIL.near) return q; } return -1;
  }
  const price = (s, a, b) => Math.round((FACTORY.sell + FACTORY.far * gap(a, b)) * (docks(s, b) || abroad(s, b) >= 0 ? FACTORY.export : 1)); // gold for one crate
  const fare = (s, a, b) => (RAIL.fare + RAIL.far * gap(a, b)) * (abroad(s, b) >= 0 || abroad(s, a) >= 0 ? FACTORY.export : 1); // gold for one traveller

  function choose(s, u, F) { // where to go next, as a station
    const L = stations(s, u.p).filter(b => b.id !== u.at && track(s, b).some(i => F.prev.has(i))); if (!L.length) return null;
    const far = b => Math.min(...track(s, b).map(i => (F.far.has(i) ? F.far.get(i) : 1e9))), near = l => l.map(b => [far(b), b]).sort((x, y) => x[0] - y[0] || x[1].id - y[1].id)[0][1], by = id => L.find(b => b.id === id);
    if (u.next) { const b = by(u.next); if (b) return b; delete u.next; }
    for (const w of u.on) if (by(w.ride)) return by(w.ride);
    const wants = L.filter(b => fairAt(s, b)); if (u.load && wants.length) return near(wants);
    const others = trains(s, u.p).filter(t => t !== u), call = L.filter(b => b.gar.some(w => w.ride) && !others.some(t => t.to === b.id)); if (call.length) return near(call);
    if (!u.load && s.blds.some(b => b.p === u.p && b.t === 'fair' && b.done && b.openT == null && !b.shut)) { const c = L.filter(b => works(s, b).some(f => f.crates >= 1)); if (c.length) return near(c); }
    let l = L.filter(b => !u.been.includes(b.id)); if (!l.length) { u.been = u.at ? [u.at] : []; l = L; } return near(l);
  }
  function plan(s, u, target) { // finds the way to the next station and sets off
    const here = place(s, u), F = flow(s, u.p, [here]), b = target || choose(s, u, F); if (!b) return false;
    let end = -1, d = 1e9; for (const i of track(s, b)) if (F.far.has(i) && F.far.get(i) < d) { d = F.far.get(i); end = i; }
    const path = []; for (let i = end; i >= 0; i = F.prev.get(i)) path.push(i); path.reverse(); const side = new Set(track(s, b)); // then alongside the platform, as far as three tiles
    for (let k = 0; k < 3; k++) { const i = path[path.length - 1], x = i % s.W, y = (i - x) / s.W, q = N8.find(([a, c]) => joined(s, x, y, a, c) && side.has((y + c) * s.W + x + a) && !path.includes((y + c) * s.W + x + a)); if (!q) break; path.push((y + q[1]) * s.W + x + q[0]); }
    const k = u.way.lastIndexOf(here), tail = u.way.slice(Math.max(0, k - TAIL), k);
    if (tail.some(i => path.includes(i))) { u.way = path; u.s = Math.min(path.length - 1, TAIL - 1); } // back the way it came: the engine runs round to the other end
    else { u.way = tail.concat(path); u.s = tail.length + (tail.length ? Math.max(-.5, Math.min(.49, u.s - k)) : 0); }
    u.to = b.id; u.run = true; return true;
  }
  function train(s, u) { // one tick
    const S = s.us(u.p, 'train'), W = s.W; u.st = u.run ? 'walk' : 'idle';
    if (S.atk && !s.peace) { if (u.cd > 0) u.cd -= DT; else if ((s.tick + u.id) % 5 === 0) { const e = s.enemyNear(u.p, u.x, u.y, S.rng); if (e) { u.cd = S.cd; s.shoot('bullet', u.x, u.y, e.x, e.y, u, S, e); } } }
    if (!u.run) {
      if (s.tick < u.wait || (u.stay && !u.next)) return; const b = s.ents.get(u.at);
      if (b && b.t === 'station' && u.wait) board(s, u, b);
      if (!plan(s, u)) u.wait = s.tick + 40; else if (b) { s.emit('traingo', { id: u.id, p: u.p, x: u.x, y: u.y }); if (b.t === 'station' && u.folk < RAIL.seats) { const n = Math.min(RAIL.seats - u.folk, Math.floor(b.folk || 0)); u.folk += n; b.folk = (b.folk || 0) - n; } }
      return;
    }
    const n = u.way.length, k = Math.floor(u.s + .5), v = S.spd * DT / stride(W, u.way, u.s), left = n - 1 - u.s;
    if (k + 1 < n && s.rail[u.way[k + 1]] !== u.p + 1) { u.run = false; u.wait = s.tick + 40; u.to = 0; return; } // the line is cut
    u.v = v * Math.max(.25, Math.min(1, left / 1.6 + .15)); u.s += u.v; // brakes for the station
    if (u.s < n - 1) return put(s, u); u.s = n - 1; put(s, u); u.run = false; u.wait = s.tick + RAIL.stop; const b = s.ents.get(u.to); u.to = 0; if (b && !b.dead) arrive(s, u, b);
  }
  function earn(s, p, n, q) {
    const P = s.players[p]; P.res.g += n; P.stats.gathered.g += n;
    if (q >= 0) { const E = getPeace(); s.peace.earned[p] += n; const g = Math.round(n * .35); s.players[q].res.g += g; s.peace.earned[q] += g; E.meet(s, p, q); E.meet(s, q, p); E.warm(s, p, q, .5); }
  }
  function arrive(s, u, b) {
    const from = s.ents.get(u.at), src = s.ents.get(u.src), q = abroad(s, b), o = from && from.t === 'station' ? abroad(s, from) : -1; let gold = 0, crates = 0;
    if (from && u.folk) gold += Math.round(u.folk * fare(s, from, b)); u.folk = 0;
    const f = fairAt(s, b); if (u.load && f) { crates = Math.min(u.load, FAIR.crates - (f.got || 0)); u.load -= crates; f.got = (f.got || 0) + crates; s.emit('crates', { p: u.p, x: f.x + f.sz / 2, y: f.y + f.sz / 2, n: crates, got: f.got }); if (f.got >= FAIR.crates) open(s, f); }
    else if (u.load && u.src !== b.id) { crates = u.load; gold += u.load * price(s, src && src.t === 'station' ? src : from || b, b); u.load = 0; }
    if (gold) earn(s, u.p, gold, q >= 0 ? q : o);
    u.at = b.id; if (u.next === b.id) delete u.next; if (!u.been.includes(b.id)) u.been.push(b.id);
    for (let i = u.on.length - 1; i >= 0; i--) if (u.on[i].ride === b.id || !s.ents.has(u.on[i].ride)) alight(s, u.on.splice(i, 1)[0], b);
    s.emit('trainin', { id: u.id, p: u.p, x: u.x, y: u.y, n: gold, crates });
  }
  function board(s, u, b) {
    const can = new Set(linked(s, b).map(c => c.id)); for (let i = 0; i < b.gar.length && u.on.length < RAIL.places;) if (can.has(b.gar[i].ride)) u.on.push(b.gar.splice(i, 1)[0]); else i++;
    if (!u.load || u.src === b.id) for (const f of works(s, b)) { const n = Math.min(RAIL.crates - u.load, Math.floor(f.crates || 0)); if (n > 0 && !(fairAt(s, b))) { f.crates -= n; u.load += n; u.src = b.id; } }
    if (fairAt(s, b) && !u.load) { // the factory stands beside the Fair: the crates only cross the platform
      const F = fairAt(s, b); for (const f of works(s, b)) { const n = Math.min(RAIL.crates, Math.floor(f.crates || 0), FAIR.crates - (F.got || 0)); if (n > 0) { f.crates -= n; F.got = (F.got || 0) + n; if (F.got >= FAIR.crates) { open(s, F); break; } } }
    }
  }
  function alight(s, w, b) { // somebody steps out beside a building or a wreck
    const c = (b.sz || 0) / 2, a = s.nearFree(b.x + c + (s.rand() - .5) * 3, b.y + c + (b.sz ? c + 1 : 0) + s.rand(), w.p, 20) || [b.x + c, b.y + c];
    delete w.dead; delete w.ride; w.x = w.px = a[0]; w.y = w.py = a[1]; w.st = 'idle'; w.ord = null; w.path = null; s.ents.set(w.id, w); if (!s.units.includes(w)) s.units.push(w); const then = w.then; delete w.then; if (then) s.setOrd(w, then);
  }
  function wreck(s, u) { for (const w of (u.on || []).splice(0)) { w.hp = Math.max(1, w.hp * .7); alight(s, w, u); } } // a train is destroyed: people climb out, shaken

  /* Riding: somebody walks to the nearest station that trains can come from, waits there and steps out at the other end. */
  function walk(s, u, o) { // one tick of the order `ride`
    const b = s.ents.get(o.id), c = s.ents.get(o.to); if (!b || b.dead || !b.done || !c || c.dead) return s.next(u);
    const r = s.goTo(u, b.x, b.y, b.x + b.sz, b.y + b.sz, 1); if (r < 0) return s.next(u); if (!r) return;
    if (b.gar.length >= BUILDINGS.station.gar) { u.st = 'idle'; u.rt = s.tick + 20; return; }
    u.ride = o.to; u.then = u.q[0] || null; u.ord = null; u.q = []; u.back = null; s.drop(u); b.gar.push(u);
  }

  /* ---------- factories, docks and the Fair ---------- */
  function open(s, f) {
    if (f.openT != null || f.shut) return; f.openT = s.peace ? FAIR.fest : FAIR.open; s.emit('fair', { k: 'open', p: f.p, id: f.id, x: f.x + f.sz / 2, y: f.y + f.sz / 2, t: f.openT });
    if (s.peace) { const E = getPeace(); E.fame(s, f.p, FAIR.fame / 3); const T = s.peace.fest = s.peace.fest || {}; T[f.p] = Math.max(T[f.p] || 0, s.tick + FAIR.fest * 20); }
  }
  function close(s, f) { // it has stood open long enough
    delete f.openT; if (!s.peace) { f.shut = true; return s.end(f.p, 'fair'); }
    const E = getPeace(); f.shut = true; s.players[f.p].fair = s.tick; E.fame(s, f.p, FAIR.fame); for (const q of E.others(s, f.p)) E.warm(s, f.p, q, FAIR.warm); s.emit('fair', { k: 'end', p: f.p, id: f.id, x: f.x + f.sz / 2, y: f.y + f.sz / 2 });
  }
  function run(s) { // once a second
    for (const b of s.blds) {
      if (!b.done || b.dead) continue;
      if (b.t === 'station') { if ((b.folk || 0) < RAIL.seats && s.rail && track(s, b).length) b.folk = Math.min(RAIL.seats, (b.folk || 0) + RAIL.folk); }
      else if (b.t === 'factory') {
        if (!b.gar.length || (b.crates || 0) >= FACTORY.most) continue; b.make = (b.make || 0) + b.gar.length / FACTORY.time * mul(s, b.p, 'crate');
        while (b.make >= 1) { if (s.missing(b.p, FACTORY.cost)) { b.make = 1; break; } s.pay(b.p, FACTORY.cost); b.make--; b.crates = (b.crates || 0) + 1; }
      } else if (b.t === 'dock') {
        b.sea = (b.sea == null ? DOCK.time : b.sea) - 1; if (b.sea > 0) continue; b.sea = DOCK.time; const r = b.want || 'f', n = DOCK.load[r], P = s.players[b.p]; P.res[r] += n; P.stats.gathered[r] += n; s.emit('ship', { p: b.p, id: b.id, x: b.x + b.sz / 2, y: b.y + b.sz / 2, r, n });
      } else if (b.t === 'fair' && b.openT != null && !s.over) { b.openT--; if (b.openT <= 0) close(s, b); }
    }
    if (!s.railV) return;
    // Enemies who stand on the track tear it up. Marching across does no harm. Railwaymen mend it once the place is quiet.
    if (!s.peace) for (const u of s.units) {
      if (u.dead || u.st === 'walk' || u.t === 'train' || u.t === 'villager') continue; const i = (u.y | 0) * s.W + (u.x | 0), v = s.rail[i]; if (!v || !s.foe(u.p, v - 1) || s.players[u.p].wild) continue;
      set(s, i, 0); (s.torn = s.torn || []).push([i, v - 1, s.tick]); const P = s.players[v - 1]; if (!(P.cutT > s.tick - 600)) { P.cutT = s.tick; s.emit('railcut', { p: v - 1, x: u.x, y: u.y }); }
    }
    if (s.torn && s.torn.length) s.torn = s.torn.filter(q => {
      const [i, p, t] = q, x = i % s.W, y = (i - x) / s.W; if (s.rail[i] || s.players[p].out || !stations(s, p).length) return false; if (s.tick - t < RAIL.mend * 20) return true;
      if (s.enemyNear(p, x + .5, y + .5, 5)) { q[2] = s.tick - RAIL.mend * 10; return true; } if (!canRail(s, p, x, y)) return false; if (s.missing(p, RAIL.cost)) return true; s.pay(p, RAIL.cost); set(s, i, p + 1); return false;
    });
  }

  /* ---------- orders ---------- */
  // Where somebody would board to ride to station b, or null when they are quicker on foot. l = the stations linked to b.
  const stop = (s, u, b, l) => { const c = l.slice().sort((x, y) => s.dist(x, u.x, u.y) - s.dist(y, u.x, u.y) || x.id - y.id)[0]; return !c || s.dist(b, u.x, u.y) < s.dist(c, u.x, u.y) ? null : c; };
  // Who of these could go to station b by train; the screen asks before it gives the order.
  function riders(s, p, b, U) { const l = linked(s, b); if (!l.length || !trains(s, p).some(t => t.at === b.id || l.some(c => c.id === t.at))) return []; return U.filter(u => u.t !== 'train' && stop(s, u, b, l)); }
  function cmd(s, p, o, U) {
    const P = s.players[p], own = (id, t) => { const b = s.ents.get(id); return b && b.k === 'b' && b.p === p && !b.dead && b.done && b.t === t ? b : null; };
    if (o.c === 'want') { const b = own(o.b, 'dock'); if (!b || !DOCK.load[o.r]) return 'Choose one of your steam docks'; b.want = o.r; return true; }
    if (o.c === 'line') { // trains to a station, at once
      const b = own(o.id, 'station'); if (!b) return 'Choose one of your stations'; const T = U.filter(u => u.t === 'train'); if (!T.length) return 'Choose a train'; let n = 0;
      for (const u of T) { if (!track(s, b).some(i => flow(s, p, [place(s, u)]).prev.has(i))) continue; n++; delete u.stay; if (u.at === b.id && !u.run) continue; u.next = b.id; if (!u.run) u.wait = Math.min(u.wait, s.tick + 10); else if (u.to !== b.id) plan(s, u); } return n ? true : 'No track leads there';
    }
    if (o.c === 'ride') {
      const b = own(o.id, 'station'); if (!b) return 'Choose one of your stations'; const l = linked(s, b); if (!l.length) return 'No track leads there'; const ids = new Set(l.map(c => c.id).concat(b.id));
      if (!trains(s, p).some(t => ids.has(t.at))) return 'You need a train on this line'; const W = U.filter(u => u.t !== 'train'); if (!W.length) return 'Choose who should ride';
      let n = 0; for (const u of W) { const c = stop(s, u, b, l); if (!c) continue; s.give(u, { t: 'ride', id: c.id, to: b.id }, o.q); n++; }
      return n ? true : 'They are quicker on foot';
    }
    const no = s.lock(p, 'b', 'station'); if (no) return no;
    if (o.c === 'rail') {
      const q = [o.x, o.y, o.x2, o.y2].map(v => Math.max(0, Math.min(s.W - 1, v | 0))), k = sketch(s, p, ...q); if (k.off) { for (const [x, y] of k.lay) set(s, y * s.W + x, 0); return true; }
      if (!k.lay.length) return 'Track cannot go there'; if (!lay(s, p, k.lay)) return 'Not enough ' + D.RES_NAME[s.missing(p, RAIL.cost)].toLowerCase(); knit(s, p); return true;
    }
    const b = own(o.b, 'station'), to = o.to ? own(o.to, 'station') : null; if (!b || (o.to && !to)) return 'Choose one of your stations';
    if (stations(s, p).length < 2) return 'Build a second station first'; const L = link(s, p, b, to); if (!L) return linked(s, b).length === stations(s, p).length - 1 ? 'It is linked to all your stations' : 'There is no way for track from here'; if (!L.length) return 'It is linked already';
    const m = s.missing(p, cost(L.length)); if (m) return 'Not enough ' + D.RES_NAME[m].toLowerCase(); lay(s, p, L); knit(s, p); return true;
  }
  const API = { stations, trains, canRail, joined, sketch, set, cost, lay, ring, track, flow, linked, knit, link, at, stride, back, launch, moveError, moved, works, fairAt, docks, abroad, price, fare, choose, plan, train, earn, arrive, board, alight, wreck, walk, open, close, run, riders, cmd };
  if (inNode) module.exports = API; else root.RAILS = API;
})(typeof window !== 'undefined' ? window : globalThis);
