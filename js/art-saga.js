'use strict';
/* The pictures in the story of a town: the town as it stood at that moment, in that season, painted into the page with a brush.
   ART_SAGA.paint(canvas, ghost, page, done) works from a ghost (see saga.js), a piece at a time so that turning a page stays smooth.
   page: one of SAGA.pages, whose `pic` says what to look at. Only to look at; nothing here changes the world. */
(function (root) {
  const D = root.DATA, TW = 32, TH = 16, CH = 512, HOME = [null, 'house', 'townhouse', 'manor'];
  const isoX = (x, y) => (x - y) * TW, isoY = (x, y) => (x + y) * TH, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const rnd = n => { let s = n >>> 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const tryIt = f => { try { return f(); } catch (e) { if (!tryIt.said) { tryIt.said = 1; console.error('art error', e); } return null; } };

  const ground = new Map(); let land = null; // pieces of ground, the newest last
  function piece(g, look, cx, cy, make) {
    if (land !== g.terr) { ground.clear(); land = g.terr; } const k = (look ? look.key : '') + '|' + cx + ',' + cy; let c = ground.get(k); if (c !== undefined) { ground.delete(k); ground.set(k, c); return c; } if (!make) return undefined;
    c = tryIt(() => root.ART_TERRAIN.chunk(g, cx, cy, look)) || null; ground.set(k, c); if (ground.size > 26) ground.delete(ground.keys().next().value); return c;
  }

  // Where to look: { x, y (in the picture's own coordinates), S (how large) }
  function frame(g, pic, w, h) {
    const b = pic.at === 'tc' ? g.blds.find(b => b.t === 'tc') || g.blds[0] : typeof pic.at === 'number' ? g.ents.get(pic.at) : null, unit = h / 330;
    if (Array.isArray(pic.at)) return { x: isoX(pic.at[0], pic.at[1]), y: isoY(pic.at[0], pic.at[1]) - 12, S: pic.z * unit, on: { x: pic.at[0] - 1, y: pic.at[1] - 1, sz: 1.4 } };
    if (b) return { x: isoX(b.x + b.sz / 2, b.y + b.sz / 2), y: isoY(b.x + b.sz / 2, b.y + b.sz / 2) - b.sz * 7, S: (pic.z || 1) * unit * (b.sz > 4 ? .82 : b.sz > 3 ? .95 : 1.12), on: b };
    return Object.assign(fit(g, w, h, .3 * unit, 1.05 * unit), { on: g.blds.find(b => b.t === 'tc') || g.blds[0] || { x: g.W / 2, y: g.W / 2, sz: 1 } });
  }
  // The whole town, leaving out the few buildings that lie furthest away. Used by the film as well.
  function fit(g, w, h, least, most) {
    const l = g.blds.filter(b => !D.BUILDINGS[b.t].wall); if (!l.length) return { x: 0, y: g.W * TH, S: most }; const X = [], Y = []; for (const b of l) { X.push(isoX(b.x + b.sz / 2, b.y + b.sz / 2)); Y.push(isoY(b.x + b.sz / 2, b.y + b.sz / 2)); }
    X.sort((a, b) => a - b); Y.sort((a, b) => a - b); const n = l.length, o = Math.floor(n * .05), x0 = X[o] - 110, x1 = X[n - 1 - o] + 110, y0 = Y[o] - 120, y1 = Y[n - 1 - o] + 80;
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, S: clamp(Math.min(w * .92 / (x1 - x0), h * .9 / (y1 - y0)), least, most) };
  }

  /* ---------- people, who stand where there is room ---------- */
  function crowd(g, pic, on, me, seed) {
    const r = rnd(seed), out = [], used = [], L = root.FOLK ? root.FOLK.LOOKS : ['#8f5f48'], age = g.players[me].age, col = g.players[me].color, W = g.W, z = on.sz;
    const free = (x, y) => { if (x < 1 || y < 1 || x > W - 2 || y > W - 2 || g.terr[(y | 0) * W + (x | 0)] === 4) return false; for (const b of g.blds) if (x > b.x - .3 && y > b.y - .3 && x < b.x + b.sz + .3 && y < b.y + b.sz + .3) return false; for (const n of g.nodes) if (Math.abs(n.x + .5 - x) < .8 && Math.abs(n.y + .5 - y) < .8) return false; return !used.some(u => Math.hypot(u[0] - x, u[1] - y) < .55); };
    const put = (t, c, dx, dy, f, st, extra) => { // dx, dy from the near corner of the place, which is toward whoever looks at the picture
      for (let k = 0; k < 24; k++) { const x = on.x + z + dx + (k ? (r() - .5) * k * .22 : 0), y = on.y + z + dy + (k ? (r() - .5) * k * .22 : 0); if (!free(x, y)) continue; used.push([x, y]); const s = tryIt(() => root.ART_UNITS.get(t, c, t === 'hero' ? Math.min(4, age) : age, f, st || 'idle', st === 'walk' ? r() * 8 | 0 : 0, extra || {})); if (s) out.push({ s, x, y, d: x + y, small: extra && extra.k }); return; }
    };
    const some = n => { for (let i = 0; i < n; i++) { const side = r() < .5, a = -r() * z * .9, b = .5 + r() * 1.1; put('villager', L[r() * L.length | 0], side ? a : b, side ? b : a, r() * 6.28, r() < .5 ? 'walk' : 'idle', { v: r() * 6 | 0, k: r() < .18 ? .74 : 1 }); } };
    if (pic.folk === 'start') { put('hero', col, .7, .7, 2.4, 'idle', { lv: 1 }); put('scout', col, 1.2, -1.6, 2.2); for (const [a, b] of [[.7, -.8], [-.9, .8], [-2.2, .8], [.8, -2.6]]) put('villager', col, a, b, r() * 6.28, 'idle', { v: r() * 6 | 0 }); }
    else if (pic.folk === 'meet') { const Q = g.players[pic.q] || {}; put('hero', col, -1.2, .9, -.7, 'idle', { lv: 3 }); put('hero', Q.color || '#999', .8, -.9, 2.4, 'idle', { lv: 3 }); put('trader', Q.color || '#999', 1, -2.6, 2.4); put('villager', Q.color || '#999', 1.8, -1.6, 2.4, 'idle', { v: 2 }); some(4); }
    else if (pic.folk === 'guard') { put('hero', col, .9, .9, .8, 'idle', { lv: 3 }); for (let i = 0; i < 4; i++) { put(i % 2 ? 'spearman' : 'footman', col, 1, -.2 - i * .9, .8); put(i % 2 ? 'archer' : 'footman', col, -.2 - i * .9, 1, .8); } }
    else if (pic.folk === 'crowd') { some(16); put('hero', col, .8, .8, .8, 'idle', { lv: 4 }); } else if (pic.folk) some(4);
    return out;
  }

  /* ---------- the edge of the picture: strokes of a broad brush ---------- */
  const edges = new Map();
  function edge(w, h, seed) {
    const k = [w, h, seed % 5].join(); let c = edges.get(k); if (c) return c; c = mk(w, h); const g = c.getContext('2d'), r = rnd(seed % 5 + 11), t = h / 26; g.lineCap = 'round'; g.strokeStyle = '#000';
    for (let p = 0; p < 2; p++) for (let y = t * 1.1; y < h - t; y += t * .62) { g.globalAlpha = p ? 1 : .45; g.lineWidth = t * (1 + r() * .5); const m = t * (p ? 2 : 1.1), far = Math.pow(Math.abs(y / h - .5) * 2, 6) * w * .05, a = m + far + r() * t * 1.6, b = w - m - far - r() * t * 1.6; g.beginPath(); g.moveTo(a, y + (r() - .5) * t * .5); g.quadraticCurveTo(w / 2, y + (r() - .5) * t * .9, b, y + (r() - .5) * t * .5); g.stroke(); }
    edges.set(k, c); return c;
  }

  const artOf = b => ((D.PROJECTS || {})[b.t] ? b.t + (b.done ? Math.min(4, b.stage || 1) : 1) : b.t === 'house' ? HOME[Math.min(3, b.lv || 1)] : b.t);
  function* work(cv, g, page) {
    const w = cv.width, h = cv.height, c = cv.getContext('2d'), pic = page.pic, me = g.me, seed = (g.seed + page.t * 31) >>> 0, c0 = mk(w, h), q = c0.getContext('2d');
    if (pic.sea && root.ART_VOYAGES) { const s = mk(1240, 400); if (tryIt(() => { root.ART_VOYAGES.scene(s, pic.sea, g.players[me].color); return 1; })) { const k = Math.max(w / 1240, h / 400); q.drawImage(s, (w - 1240 * k) / 2, (h - 400 * k) / 2, 1240 * k, 400 * k); return finish(); } }
    const t = Math.max(0, page.t - (pic.back || 0)); g.seek(t); const K = root.SKY ? root.SKY.at({ tick: t * 20, seed: g.seed, map: g.map, hour: hour(t) }) : { look: null, amb: [1, 1, 1], dark: 0 }, look = K.look, V = frame(g, pic, w, h), S = V.S, ox = w / 2 - V.x * S, oy = h * .53 - V.y * S, col = g.players[me].color, age = g.players[me].age;
    const x0 = -ox / S, y0 = -oy / S, x1 = (w - ox) / S, y1 = (h - oy) / S, base = () => q.setTransform(S, 0, 0, S, ox, oy);
    // everything that stands there is listed first, because another picture may move the ghost while this one is being painted
    const snow = !!look && look.roof > .5, sprite = b => tryIt(() => root.ART_BUILDINGS.get(artOf(b), col, age, { prog: b.done ? 1 : Math.min(.99, b.prog), seed: b.id, food: 1, nb: wall(b), snow })), near = (X, Y) => X > x0 - 200 && X < x1 + 200 && Y > y0 - 200 && Y < y1 + 260;
    const own = new Set(g.blds.filter(b => D.BUILDINGS[b.t].wall || b.t === 'gate').flatMap(b => { const l = []; for (let j = 0; j < b.sz; j++) for (let i = 0; i < b.sz; i++) l.push((b.y + j) * g.W + b.x + i); return l; })), wall = b => (D.BUILDINGS[b.t].wall || b.t === 'gate' ? [[-1, 0], [1, 0], [0, -1], [0, 1]].reduce((m, d, i) => m | (own.has((b.y + d[1]) * g.W + b.x + d[0]) ? 1 << i : 0), 0) : 0);
    const flat = [], up = []; for (const b of g.blds) { const X = isoX(b.x, b.y), Y = isoY(b.x, b.y); if (!near(X, Y)) continue; const s = sprite(b); if (s) (D.BUILDINGS[b.t].walk ? flat : up).push({ s, X, Y, d: b.x + b.y + b.sz, b, flip: b.flip }); }
    const F = g.fogs[me]; for (const n of g.nodes) { const x = n.x + .5, y = n.y + .5, X = isoX(x, y), Y = isoY(x, y); if (!near(X, Y) || (!g.revealed && F && !F[n.y * g.W + n.x])) continue; const s = tryIt(() => root.ART_TERRAIN.node(g, n, look)); if (s) up.push({ s, X, Y, d: x + y, tree: n.t === 'tree' }); }
    for (const e of g.sites) { const X = isoX(e.x, e.y), Y = isoY(e.x, e.y); if (!near(X, Y) || !(e.seen & 1 << me)) continue; if (e.box) { const s = tryIt(() => root.ART_BUILDINGS.bridge(e.ax, e.box[2] - e.box[0], e.box[3] - e.box[1], 1)); if (s) flat.push({ s, X: isoX(e.box[0], e.box[1]), Y: isoY(e.box[0], e.box[1]) }); } else { const s = tryIt(() => root.ART_BUILDINGS.site(e.t, e.owner >= 0 && g.players[e.owner] ? g.players[e.owner].color : null, e.done)); if (s) up.push({ s, X, Y, d: e.x + e.y }); } }
    if (pic.fair) for (const [i, j] of [[-1.5, 1.6], [1.6, -1.5]]) { const x = V.on.x + V.on.sz + i, y = V.on.y + V.on.sz + j, s = tryIt(() => root.ART_BUILDINGS.site('tables', null, false)); if (s) up.push({ s, X: isoX(x, y), Y: isoY(x, y), d: x + y - 1 }); }
    if (V.on) for (const o of crowd(g, pic, V.on, me, seed)) up.push({ s: o.s, X: isoX(o.x, o.y), Y: isoY(o.x, o.y), d: o.d, k: o.small || 1, man: 1 });
    const R = [], A = root.ART_ROADS; if (A) for (let i = 0; i < g.road.length; i++) if (g.road[i]) { const x = i % g.W, y = (i - x) / g.W, X = isoX(x, y), Y = isoY(x, y); if (near(X, Y)) R.push([tryIt(() => A.get(A.DIR.reduce((m, d, k) => m | (g.road[(y + d[1]) * g.W + x + d[0]] ? 1 << k : 0), 0), A.look(age))), X, Y]); }
    if (A && root.ART_RAILS && g.rail) for (let i = 0; i < g.rail.length; i++) if (g.rail[i]) { const x = i % g.W, y = (i - x) / g.W, X = isoX(x, y), Y = isoY(x, y); if (near(X, Y)) R.push([tryIt(() => root.ART_RAILS.get(A.DIR.reduce((m, d, k) => m | (root.RAILS.joined(g, x, y, d[0], d[1]) ? 1 << k : 0), 0))), X, Y]); }
    up.sort((a, b) => a.d - b.d);
    q.fillStyle = '#e9d8b4'; q.fillRect(0, 0, w, h); q.imageSmoothingQuality = 'high';
    for (let cy = Math.floor(y0 / CH); cy <= Math.floor(y1 / CH); cy++) for (let cx = Math.floor(x0 / CH); cx <= Math.floor(x1 / CH); cx++) { let p = piece(g, look, cx, cy); if (p === undefined) { p = piece(g, look, cx, cy, true); yield; } if (p) { base(); q.drawImage(p, cx * CH, cy * CH, CH + 1, CH + 1); } }
    base(); const draw = (s, X, Y, k = 1) => q.drawImage(s.c, X - s.ax * k, Y - s.ay * k, s.w * k, s.h * k);
    const drawItem = (o, light) => {
      if (o.flip) { q.save(); q.translate(2 * o.X, 0); q.scale(-1, 1); }
      if (light) q.drawImage(light.c, o.X + light.x, o.Y + light.y, light.w, light.h);
      else draw(o.s, o.X, o.Y, o.k);
      if (o.flip) q.restore();
    };
    for (const [s, X, Y] of R) if (s) draw(s, X, Y); for (const o of flat) drawItem(o); yield;
    q.fillStyle = 'rgba(34,14,30,.24)'; q.beginPath(); for (const o of up) { if (o.b) { const b = o.b, H = Math.min(3, (tryIt(() => root.ART_BUILDINGS.shadow(artOf(b))) || 1)) * 15, p = [[b.x, b.y], [b.x + b.sz, b.y], [b.x + b.sz, b.y + b.sz], [b.x, b.y + b.sz]].map(a => [isoX(a[0], a[1]), isoY(a[0], a[1])]); q.moveTo(p[0][0], p[0][1]); q.lineTo(p[1][0] + H, p[1][1] + H * .1); q.lineTo(p[2][0] + H, p[2][1] + H * .1); q.lineTo(p[2][0], p[2][1]); q.lineTo(p[3][0], p[3][1]); q.closePath(); } else { const a = o.man ? 10 : o.tree ? 20 : 17, k = o.k || 1; q.moveTo(o.X + 5 + a * k, o.Y); q.ellipse(o.X + 5, o.Y + 1, a * k, a * k * .38, 0, 0, 7); } } q.fill();
    for (const o of up) drawItem(o); yield;
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'multiply'; q.fillStyle = `rgb(${K.amb.map(v => v * 255 | 0).join()})`; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'source-over';
    if (K.dark > .1 && root.ART_BUILDINGS.glow) { base(); q.globalCompositeOperation = 'lighter'; q.globalAlpha = Math.min(1, K.dark * 1.2); for (const o of up) if (o.b && o.b.done && !D.BUILDINGS[o.b.t].wall) { const l = tryIt(() => root.ART_BUILDINGS.glow(artOf(o.b), col, age, { seed: o.b.id })); if (l) drawItem(o, l); } q.globalAlpha = 1; q.globalCompositeOperation = 'source-over'; }
    if (K.snow > .1) { q.setTransform(1, 0, 0, 1, 0, 0); const r = rnd(seed); q.fillStyle = 'rgba(255,255,255,.85)'; q.beginPath(); for (let i = 0; i < 130; i++) { const x = r() * w, y = r() * h, a = (1 + r() * 2.2) * h / 500; q.moveTo(x + a, y); q.arc(x, y, a, 0, 7); } q.fill(); }
    finish();
    function finish() { // toned a little toward the paper, then cut out with the brush
      q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.globalCompositeOperation = 'multiply'; q.fillStyle = '#fff0d2'; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'destination-in'; q.drawImage(edge(w, h, seed), 0, 0); q.globalCompositeOperation = 'source-over';
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.drawImage(c0, 0, 0);
    }
  }
  const hour = t => { const f = root.SKY.at({ tick: t * 20, seed: 1, map: 'green' }).f; return f > .7 && f < .97 ? .7 : f; }; // after dark, the last of the light

  // Pictures wait for one another. Painting on a canvas again forgets what it was about to show.
  const queue = []; let busy = false;
  function paint(cv, g, page, done) { cv._page = page; queue.push([cv, g, page, done]); if (!busy) next(); }
  function next() {
    const j = queue.shift(); busy = !!j; if (!j) return; const [cv, g, page, done] = j; if (cv._page !== page || !cv.isConnected) return next();
    const it = work(cv, g, page), go = () => { let r; try { const t = performance.now(); do r = it.next(); while (!r.done && performance.now() - t < 8); } catch (e) { console.error(e); r = { done: true }; } if (!r.done && cv.isConnected) return setTimeout(go, 0); if (done) done(); next(); }; go();
  }
  root.ART_SAGA = { paint, fit, clear() { ground.clear(); land = null; } };
})(window);
