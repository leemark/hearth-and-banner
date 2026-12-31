'use strict';
/* Peaceful landscaping. The preview and the order use exactly the same plan.
   No rule depends on the camera, the person looking or the history of the town. */
(function (root) {
  const inNode = typeof module !== 'undefined', D = root.DATA || require('./data.js');
  const { max, tools } = D.LANDSCAPE, water = 4;
  const projects = () => root.PROJECTS || require('./projects.js'), saga = () => root.SAGA || require('./saga.js');
  const inside = (s, x, y) => Number.isInteger(x) && Number.isInteger(y) && x > 0 && y > 0 && x < s.W - 1 && y < s.W - 1;
  const tree = (s, i) => { const n = s.ents.get(s.nodeAt[i]); return n && !n.dead && n.t === 'tree' ? n : null; };
  function lock(s, p, a) {
    if (!s.peace) return 'Landscaping is only for peaceful games';
    if (typeof a !== 'string' || !Object.prototype.hasOwnProperty.call(tools, a)) return 'Choose a landscape tool';
    const d = tools[a].disc;
    return s.players[p]?.disc?.[d] ? null : 'Discover ' + D.DISC[d].n + ' first';
  }

  // Four neighbours suffice: a diagonal step in findPath needs BOTH side tiles open.
  // Gates are passable in peace. Give each connected stretch of ground its own number.
  function regions(W, block) {
    const R = new Int32Array(block.length), Q = new Int32Array(R.length);
    let n = 0, end = 0;
    const visit = i => { if (!R[i] && block[i] !== 1) { R[i] = n; Q[end++] = i; } };
    for (let i = 0; i < R.length; i++) {
      if (R[i] || block[i] === 1) continue;
      n++; end = 0; visit(i);
      for (let k = 0; k < end; k++) {
        const j = Q[k], x = j % W;
        if (x) visit(j - 1); if (x < W - 1) visit(j + 1);
        if (j >= W) visit(j - W); if (j + W < R.length) visit(j + W);
      }
    }
    return R;
  }
  // Keep a common way to the people, workplaces and sites that could reach each other before.
  // Empty islands are fine. A place already cut off does not forbid changes elsewhere.
  function connected(s, block) {
    const W = s.W, before = regions(W, s.block), after = regions(W, block), shared = new Map();
    function keep(doors) {
      const old = new Set(), now = new Set();
      for (const i of doors) { if (before[i]) old.add(before[i]); if (after[i]) now.add(after[i]); }
      for (const k of old) {
        if (!shared.has(k)) shared.set(k, new Set(now));
        const common = shared.get(k);
        for (const j of common) if (!now.has(j)) common.delete(j);
        if (!common.size) return false;
      }
      return true;
    }
    const ring = (x, y, size) => {
      const l = [];
      for (let k = 0; k < size; k++) {
        if (x > 0) l.push((y + k) * W + x - 1); if (x + size < W) l.push((y + k) * W + x + size);
        if (y > 0) l.push((y - 1) * W + x + k); if (y + size < W) l.push((y + size) * W + x + k);
      }
      return l;
    };
    for (const u of s.units) if (!u.dead && u.t !== 'train' && !s.players[u.p].wild) {
      if (!keep([(u.y | 0) * W + (u.x | 0)])) return false;
      const n = u.ord?.t === 'gather' && s.ents.get(u.ord.id);
      if (n && n.k === 'r' && !D.NODES[n.t].animal && !keep(ring(n.x, n.y, 1))) return false;
    }
    for (const b of s.blds) if (!b.dead && !D.BUILDINGS[b.t].wall && b.t !== 'gate') {
      const doors = ring(b.x, b.y, b.sz); if (D.BUILDINGS[b.t].walk) doors.push(b.y * W + b.x);
      if (!keep(doors)) return false;
    }
    for (const c of s.sites) if (!c.done && !c.box && !keep([(c.y | 0) * W + (c.x | 0)])) return false;
    return true;
  }

  // Protect both approaches from the moment a bridge is proposed, even before work starts.
  function protectedSites(s) {
    const l = s.sites.slice();
    for (const E of [s.peace, ...Object.values(s.peace.of || {})]) {
      if (E) for (const t of Object.values(E.tales || {})) if (t?.place?.box) l.push(t.place);
    }
    return l;
  }
  const near = (c, x, y) => c.box ? x >= c.box[0] - 2 && x < c.box[2] + 2 && y >= c.box[1] - 2 && y < c.box[3] + 2 : Math.abs(c.x - x - .5) < 1.6 && Math.abs(c.y - y - .5) < 1.6;

  function plan(s, p, o) {
    const { a, x, y, x2 = x, y2 = y } = o, W = s.W;
    const tiles = [], cost = {}, fail = no => ({ no, tiles, cost });
    const why = lock(s, p, a); if (why) return fail(why);
    if (!inside(s, x, y) || !inside(s, x2, y2)) return fail('Stay inside the edge of the map');
    const start = y * W + x, end = y2 * W + x2;
    const move = a === 'move', clear = a === 'clear', plant = a === 'plant', dig = a === 'dig', fill = a === 'fill';
    if (!move && (Math.abs(x - x2) + 1) * (Math.abs(y - y2) + 1) > max) return fail('Choose up to ' + max + ' tiles at a time');
    const fog = s.fogs[p] || s.fogs[0], known = i => s.revealed || fog[i];
    if (!known(start) || !known(end)) return fail('Explore that ground first');
    const from = move && tree(s, start);
    if (move && (!from || from.id !== o.id)) return fail('Choose a tree that is still there');
    if (move && start === end) return fail('Choose a new spot for this tree');
    const sites = protectedSites(s);
    const busy = new Set(s.units.filter(u => !u.dead && u.ord?.t === 'gather').map(u => u.ord.id));
    if (move && busy.has(from.id)) return fail('A woodcutter is working here');
    if (move && sites.some(c => near(c, x, y))) return fail('Leave room around sites and bridges');
    const x0 = move ? x2 : Math.min(x, x2), y0 = move ? y2 : Math.min(y, y2);
    const x1 = move ? x2 : Math.max(x, x2), y1 = move ? y2 : Math.max(y, y2);
    for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) {
      const i = Y * W + X;
      if (!known(i)) return fail('Explore that ground first');
      const n = tree(s, i), wet = s.terr[i] === water;
      if ((clear && !n) || (plant && n) || (dig && wet) || (fill && !wet)) continue;
      if (s.terr[i] === 5 || sites.some(c => near(c, X, Y))) return fail('Leave room around sites and bridges');
      if (s.bldAt[i]) return fail('A building is in the way');
      if (s.road[i] || s.rail[i]) return fail('Leave roads and track clear');
      if (clear) {
        if (busy.has(n.id)) return fail('A woodcutter is working here');
      } else if (!fill) {
        if (wet) return fail('Choose dry ground for trees');
        if (n) return fail('Move or clear the trees first');
        if (s.nodeAt[i] || s.block[i]) return fail('Choose open ground');
      }
      tiles.push(i);
    }
    if (!tiles.length) return fail(clear ? 'Choose a patch with trees' : plant ? 'There are trees here already' : dig ? 'There is water here already' : 'Choose water beside a bank');
    const changed = new Set(tiles);
    if (move || plant || dig) {
      const on = u => !u.dead && changed.has((u.y | 0) * W + (u.x | 0));
      if (s.units.some(on) || s.animals.some(on)) return fail('Someone is standing in the way');
      const block = s.block.slice(); if (move) block[start] = 0;
      for (const i of tiles) block[i] = 1;
      if (!connected(s, block)) return fail('Keep a path open for people and trade');
    }
    if (fill) {
      // Work inwards from dry land. Every patch must touch a bank.
      const bank = i => s.terr[i] < water, Q = tiles.filter(i => bank(i - 1) || bank(i + 1) || bank(i - W) || bank(i + W));
      const reach = new Set(Q);
      for (let k = 0; k < Q.length; k++) {
        const i = Q[k]; for (const j of [i - 1, i + 1, i - W, i + W]) if (changed.has(j) && !reach.has(j)) { reach.add(j); Q.push(j); }
      }
      if (reach.size !== tiles.length) return fail('Start at a bank and work out into the water');
      const land = { W, terr: s.terr.slice() }; for (const i of tiles) land.terr[i] = 0;
      for (const b of s.blds) if (!b.dead && D.BUILDINGS[b.t].shore && projects().shore(s, b.x, b.y, b.sz) >= 0 && projects().shore(land, b.x, b.y, b.sz) < 0) return fail('Leave open water beside the ' + D.BUILDINGS[b.t].n);
    }
    const expected = tiles.map(i => clear ? s.nodeAt[i] : i).join();
    if (o.expected != null && o.expected !== expected) return fail('The land has changed. Choose the area again');
    for (const r in tools[a].cost) cost[r] = tiles.length * tools[a].cost[r];
    const missing = s.missing(p, cost);
    return { tiles, cost, expected, no: missing ? 'Not enough ' + D.RES_NAME[missing].toLowerCase() : null };
  }

  function cmd(s, p, o) {
    const { no, tiles, cost } = plan(s, p, o); if (no) return no;
    const W = s.W, a = o.a, start = o.y * W + o.x;
    s.pay(p, cost);
    if (s.saga) saga().land(s, a, tiles, start);
    s.terr = s.terr.slice(); // the ground painter caches shore and forest edges by terrain array
    if (a === 'move') {
      const n = tree(s, start), i = tiles[0];
      // The painter chooses the species and shape from the tile where the tree first grew.
      if (n.grove == null) n.grove = start;
      else if (i === n.grove) delete n.grove;
      s.nodeAt[start] = s.block[start] = 0; n.x = i % W; n.y = i / W | 0;
      s.nodeAt[i] = n.id; s.block[i] = 1;
    } else for (const i of tiles) {
      if (a === 'clear') { s.drop(tree(s, i)); s.nodeAt[i] = s.block[i] = 0; }
      if (a === 'plant') s.addNode('tree', i % W, i / W | 0);
      if (a === 'dig') { s.terr[i] = water; s.block[i] = 1; }
      if (a === 'fill') { s.terr[i] = 0; s.block[i] = 0; }
    }
    if (a === 'clear') s.flush();
    // The destinations still exist. Find fresh walks round new obstructions, keeping all orders.
    if (a === 'move' || a === 'plant' || a === 'dig') for (const u of s.units) if (u.path) { u.path = null; u.fail = u.rt = 0; }
    s.emit('landscaped', { p, a, tiles, start });
    return true;
  }
  const API = { lock, plan, cmd, regions, connected, protectedSites, near, inside, tree };
  if (inNode) module.exports = API; else root.LAND = API;
})(typeof window !== 'undefined' ? window : globalThis);
