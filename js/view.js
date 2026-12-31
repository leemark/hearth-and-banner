'use strict';
/* VIEW: map rendering, camera, minimap, particles, selection and map input. */
(function (root) {
  const TW = 32, TH = 16, ZH = 26, CH = 512, DARK = '#140a12', DR = 20, DG = 10, DB = 18;
  const D = root.DATA, TAU = Math.PI * 2;
  const isoX = (x, y) => (x - y) * TW, isoY = (x, y) => (x + y) * TH;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const G = () => root.GAME, U = () => root.UI;

  let cv, ctx, mini, mctx, sim = null;
  let vw = 0, vh = 0, dpr = 1, S = 1, OX = 0, OY = 0;       // css size, device scale, device origin
  let vx0 = 0, vy0 = 0, vx1 = 0, vy1 = 0;                   // visible iso rectangle
  let now = 0, last = 0, dt = 0, alpha = 1, simT = 0, frame = 0, shake = 0;
  const cam = { x: 0, y: 0, z: 1 };
  let zoomTo = 1, zoomAt = null;

  const V = {
    sky: { day: true, seasons: true, weather: true }, // what the player wants to see of the hour, the seasons and the weather
    cam, sel: [], mode: null, onSelect: null, inputOn: true, quality: 1, autoQuality: true,
    init, setSim, fresh, draw, event: onEvent, centerOn, pick, toWorld, toScreen, setMode, select, ping,
    say(t, k) { const u = U(); if (u && u.toast) u.toast(t, k); },
  };
  root.VIEW = V;

  /* ---------- setup ---------- */
  function init(c, m) {
    cv = c; ctx = cv.getContext('2d', { alpha: false });
    mini = m; mctx = mini ? mini.getContext('2d') : null;
    cv.style.touchAction = 'none';
    resize();
    bindInput();
  }
  function resize() {
    Q.q = V.quality;
    vw = cv.clientWidth || root.innerWidth; vh = cv.clientHeight || root.innerHeight;
    dpr = Math.min(2, root.devicePixelRatio || 1) * clamp(+V.quality || 1, .5, 1);
    const w = Math.round(vw * dpr), h = Math.round(vh * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  }
  // Backing resolution follows the measured frame rate. Cuts that buy nothing (the
  // processor is the limit, not the fill rate) are undone, so the picture never blurs for free.
  const Q = { n: 0, sum: 0, hold: 0, good: 0, wait: 6, before: 0, cuts: 0, upAt: -1e9 };
  function setQuality(q) { V.quality = clamp(q, .65, 1); resize(); Q.n = Q.sum = 0; }
  function adapt(gap) {
    if (!V.autoQuality || document.hidden || now < Q.hold || gap > 400) { Q.n = Q.sum = 0; return; }
    Q.sum += gap; if (++Q.n < 60) return; const avg = Q.sum / Q.n; Q.n = Q.sum = 0;
    if (Q.cuts >= 2) { const n = Q.cuts; Q.cuts = 0; if (avg > Q.before * .92) { setQuality(V.quality + .125 * n); Q.hold = now + 45000; return; } }
    if (avg > 24) {
      Q.good = 0; if (V.quality <= .65) return; if (!Q.cuts && now - Q.upAt < 15000) Q.wait = Math.min(90, Q.wait * 2);
      if (!Q.cuts) Q.before = avg; Q.cuts++; setQuality(V.quality - .125);
    } else {
      Q.cuts = 0; if (avg > 17.6 || V.quality >= 1) { Q.good = 0; return; } // a 60 Hz screen never reports less than 16.7
      if (++Q.good >= Q.wait) { Q.good = 0; Q.upAt = now; setQuality(V.quality + .125); }
    }
  }
  let ME = 0; // whose town this screen belongs to
  function setSim(s) {
    Q.hold = performance.now() + 3000; Q.n = Q.sum = Q.good = Q.cuts = 0; sim = s; ME = (s && s.me) || 0; V.sel = []; V.mode = null; drag = null;
    chunks.clear(); decals.length = 0; parts.length = 0; marks.length = 0; pings.length = 0;
    hpSeen.clear(); roadKey = null; spells.length = floats.length = 0; castAt.clear(); maxCache.clear(); nodeC.clear(); winter.clear(); lit2.clear(); projSeen = new Map(); items.length = 0; nItems = 0;
    for (let i = 0; i < 10; i++) groups[i] = null;
    fogC = null; terrC = null; miniC = null; miniAt = -1e9; wallTick = -1; last = 0; shake = 0;
    if (!s) return;
    const tc = s.blds.find(b => b.p === ME && b.t === 'tc') || s.units.find(u => u.p === ME);
    if (tc) centerOn(tc.x + (tc.sz || 0) / 2, tc.y + (tc.sz || 0) / 2); else centerOn(s.W / 2, s.W / 2);
    cam.z = zoomTo = 1; zoomAt = null;
  }
  function fresh() { hpSeen.clear(); maxCache.clear(); projSeen = new Map(); wallTick = -1; roadKey = null; } // the same world, sent again
  function centerOn(x, y) { cam.x = x; cam.y = y; zoomAt = null; clampCam(); }
  function clampCam() { if (!sim) return; cam.x = clamp(cam.x, 0, sim.W); cam.y = clamp(cam.y, 0, sim.W); }
  function toWorld(sx, sy) {
    const ix = (sx - vw / 2) / cam.z + isoX(cam.x, cam.y), iy = (sy - vh / 2) / cam.z + isoY(cam.x, cam.y);
    return { x: (ix / TW + iy / TH) / 2, y: (iy / TH - ix / TW) / 2 };
  }
  function toScreen(x, y) { return { x: (isoX(x, y) - isoX(cam.x, cam.y)) * cam.z + vw / 2, y: (isoY(x, y) - isoY(cam.x, cam.y)) * cam.z + vh / 2 }; }
  const toIso = (sx, sy) => ({ x: (sx - vw / 2) / cam.z + isoX(cam.x, cam.y), y: (sy - vh / 2) / cam.z + isoY(cam.x, cam.y) });
  function panPx(dx, dy) { // move the camera by css pixels
    const ix = dx / cam.z, iy = dy / cam.z;
    cam.x += (ix / TW + iy / TH) / 2; cam.y += (iy / TH - ix / TW) / 2; clampCam();
  }
  function setZoom(z, sx, sy) {
    z = clamp(z, .5, 2.2);
    if (sx == null) { cam.z = z; return; }
    const a = toWorld(sx, sy); cam.z = z; const b = toWorld(sx, sy);
    cam.x += a.x - b.x; cam.y += a.y - b.y; clampCam();
  }
  const pen = () => V.mode && (V.mode.m === 'road' || V.mode.m === 'rail' || V.mode.m === 'land');
  function setMode(m) { V.mode = m || null; drag = null; }
  function select(ids) { V.sel = (ids || []).slice(); if (V.onSelect) V.onSelect(V.sel); }

  /* ---------- helpers on entities ---------- */
  const colorOf = p => (sim.players[p] && sim.players[p].color) || '#999';
  const ageOf = p => (sim.players[p] && sim.players[p].age) || 1;
  const maxCache = new Map(); let maxAt = -1e9;
  function maxHp(e) {
    if (now - maxAt > 600) { maxCache.clear(); maxAt = now; }
    const k = e.k + e.p + e.t; let v = maxCache.get(k);
    if (v == null) {
      try { v = (e.k === 'u' ? sim.us(e.p, e.t) : sim.bs(e.p, e.t)).hp; } catch (_) { v = 0; }
      v = v || (e.k === 'u' ? D.UNITS : D.BUILDINGS)[e.t].hp; maxCache.set(k, v);
    }
    return v;
  }
  function speedOf(u) {
    const k = 's' + u.p + u.t; let v = maxCache.get(k);
    if (v == null) { try { v = sim.us(u.p, u.t).spd; } catch (_) { } v = v || D.UNITS[u.t].spd; maxCache.set(k, v); }
    return v;
  }
  const foe = e => e && (e.p >= 0 && e.p !== ME) && e.k !== 'r' && (!sim.foe || sim.foe(ME, e.p)); // neighbours in a peaceful game are not targets
  const isCav = t => t === 'scout' || t === 'knight' || t === 'dragoon' || t === 'trader', isSiege = t => t === 'ram' || t === 'catapult' || t === 'cannon' || t === 'landship' || t === 'repeater' || t === 'train';
  function fogAt(x, y) {
    if (sim.revealed || !sim.fog) return 2;
    const W = sim.W; x |= 0; y |= 0; return x < 0 || y < 0 || x >= W || y >= W ? 0 : sim.fog[y * W + x];
  }
  const ux = u => u.px == null ? u.x : u.px + (u.x - u.px) * alpha, uy = u => u.py == null ? u.y : u.py + (u.y - u.py) * alpha;
  const animal = n => n.t === 'sheep' || n.t === 'deer';
  function entPos(e) {
    if (e.k === 'b') return { x: e.x + e.sz / 2, y: e.y + e.sz / 2 };
    if (e.k === 'r' && !animal(e)) return { x: e.x + .5, y: e.y + .5 };
    return { x: ux(e), y: uy(e) };
  }

  /* ---------- the hour, the season and the weather (sky.js, sky-art.js) ---------- */
  const CALM = { look: null, amb: [1, 1, 1], dark: 0, grey: 0, long: 1, shade: 1, f: .3, rain: 0, snow: 0, mist: 0, dust: 0 };
  let sky = CALM, lookKey = '', spare = 0, seasonal = null; // spare: ms left in this frame for repainting things that can wait
  const winter = new Map(), lit2 = new Map(), lamps = [];
  function later(map, b, s, make) { // a second picture of a building, made when there is time and remade when the first one changes
    let c = map.get(b.id); if (c && c.of === s) return c.v; if (spare <= 0) return null; const t = performance.now(); if (!c) map.set(b.id, c = {}); c.of = s; c.v = attempt(make) || null; spare -= performance.now() - t; return c.v;
  }
  // Every building has a square footprint. Its north and south corners share the same screen X.
  function mirror(x) { ctx.save(); ctx.translate(2 * x, 0); ctx.scale(-1, 1); }
  function putB(it, live) { // turn all the layers together, sharing the original sprites
    const b = it.e; if (b.flip) mirror(it.x);
    const k = sky.look ? sky.look.roof : 0, sn = k > 0 ? later(winter, it.e, it.s, () => bldSprite(it.e, true)) : null; if (!sn || k < 1) put(it.s, it.x, it.y); if (sn) { ctx.globalAlpha = k; put(sn, it.x, it.y); ctx.globalAlpha = 1; }
    if (live != null) {
      if (b.t === 'house' && b.done && blooms.has(b.p)) { const f = attempt(() => root.ART_BUILDINGS.bloom(b.id)); if (f) put(f, it.x, it.y); }
      buildingLife(it, live);
    }
    if (b.flip) ctx.restore();
  }
  function lights() { // what shines at night, and how brightly: it.gl and it.ga are for the windows, lamps for the pools of light on the ground
    lamps.length = 0; const pale = sky.look && sky.look.roof > .5 ? .78 : 1; for (const it of order) it.ga = 0; const n = sky.dark, A = root.ART_BUILDINGS, F = root.ART_SKY; if (sky.f > .5 && A && A.glow) for (const it of order) {
      const e = it.e; if (it.k === 'b' && e.done && !e.grow && !(e.step > 0) && e.t !== 'farm' && !D.BUILDINGS[e.t].wall) {
        const g = later(lit2, e, it.s, () => A.glow(artOf(e), colorOf(e.p), ageOf(e.p), { seed: e.id, nosails: e.t === 'mill' && !!millOff() })); if (!g || !n || fogAt(e.x + e.sz / 2, e.y + e.sz / 2) < 2) continue;
        let a = clamp(n * 1.35 - hash(e.id, 3) * .35, 0, 1); if (e.t === 'house' && hash(e.id, 4) < .5) a *= 1 - .7 * clamp((sky.f - .82 - hash(e.id, 5) * .05) / .02, 0, 1); // every house lights up in its own time, and some go to bed early
        it.gl = g; it.ga = a; lamps.push({ x: it.x + (2 * g.x + g.w) * (e.flip ? -.3 : .3), y: it.y + e.sz * 18, r: 40 + e.sz * 32, a: a * (.18 + .36 * g.n) * pale });
      }
    }
    if (n > .03) for (const it of order) {
      const e = it.e, near = it.k !== 'r' && it.k !== 'b' && fogAt(e.x, e.y) === 2; if (it.k === 'b') { if (e.done && e.hp / maxHp(e) < .6) lamps.push({ x: it.x, y: it.y + e.sz * 14, r: 60 + e.sz * 34, a: n * (.65 + .1 * Math.sin(now / 90 + e.id)), c: '255,136,56' }); continue; } if (!near) continue;
      if (e.t === 'lamp') { it.gl = FLAME; it.ga = clamp(n * 1.4 - hash(e.id, 6) * .4, 0, 1); lamps.push({ x: it.x, y: it.y, r: 84, a: it.ga * .58 * pale }); }
      else if (it.k === 'f') { if (!e.pet && hash(e.id, 8) < .6 && e.k > .9) { it.gl = LANTERN; it.ga = n * e.a; lamps.push({ x: it.x + 5, y: it.y, r: 48, a: n * .5 * e.a }); } }
      else if (it.k === 't') lamps.push({ x: it.x, y: it.y - 6, r: 46, a: n * .42 });
      else if (it.k === 'u' && e.t === 'train') lamps.push({ x: it.x + (Math.cos(e.f || 0) - Math.sin(e.f || 0)) * 26, y: it.y + (Math.cos(e.f || 0) + Math.sin(e.f || 0)) * 13, r: 96, a: n * .7 });
      else if (it.k === 'u') { if (e.p === ME) lamps.push({ x: it.x, y: it.y - 6, r: e.t === 'hero' ? 82 : 40, a: n * (e.t === 'hero' ? .6 : .26) }); }
      else if (it.k === 's' && ((e.t === 'camp' && !e.done) || e.t === 'shrine' || e.t === 'tables' || (e.t === 'beacon' && e.done))) lamps.push({ x: it.x, y: it.y, r: e.t === 'beacon' ? 210 : 120, a: n * (.62 + .06 * Math.sin(now / 130 + e.id)), c: e.t === 'shrine' ? '190,190,255' : '255,150,66' });
    }
  }
  const FLAME = { get c() { return root.ART_SKY.flame(); }, x: -10, y: -36, w: 20, h: 20 }, LANTERN = { get c() { return root.ART_SKY.flame(); }, x: 0, y: -18, w: 12, h: 12 };

  /* ---------- sprites, with placeholders ---------- */
  const ph = new Map();
  function placeholder(key, w, h, ax, ay, fn) {
    let s = ph.get(key); if (s) return s;
    const c = mk(w * 2, h * 2), g = c.getContext('2d'); g.scale(2, 2); fn(g); s = { c, ax, ay, w, h }; ph.set(key, s); return s;
  }
  function phBuilding(t, col, prog, sz) {
    const farm = t === 'farm', H = farm ? 0 : ((D.BUILDINGS[t] || {}).wall ? 18 : 24 + sz * 10) * Math.max(.15, prog), w = sz * 64, h = sz * 32 + H;
    return placeholder('b' + t + col + prog, w, h, w / 2, H, g => {
      const c = w / 2, q = sz * 16;
      g.fillStyle = farm ? '#8a6a35' : col; g.beginPath(); g.moveTo(c, 0); g.lineTo(w, q); g.lineTo(c, q * 2); g.lineTo(0, q); g.fill();
      if (H) { g.fillStyle = '#d8c39a'; g.beginPath(); g.moveTo(0, q); g.lineTo(c, q * 2); g.lineTo(c, q * 2 + H); g.lineTo(0, q + H); g.fill(); g.fillStyle = '#a3855c'; g.beginPath(); g.moveTo(w, q); g.lineTo(c, q * 2); g.lineTo(c, q * 2 + H); g.lineTo(w, q + H); g.fill(); }
    });
  }
  function attempt(fn) { try { return fn(); } catch (e) { if (!attempt.said) { attempt.said = 1; console.error('art error', e); } return null; } }
  const millOff = () => { const A = root.ART_BUILDINGS, o = A && A.sails && fxOf('mill').sails; return o && o.length ? (Array.isArray(o[0]) ? o : [o]) : null; };
  function bSprite(t, p, prog, seed, food, nb, snow) {
    const A = root.ART_BUILDINGS, col = colorOf(p), sz = (D.BUILDINGS[t] || D.BUILDINGS[t.slice(0, -1)] || D.BUILDINGS.house).sz;
    prog = prog >= 1 ? 1 : Math.floor(prog * 12) / 12;
    return A && attempt(() => A.get(t, col, ageOf(p), t === 'mill' && prog === 1 && millOff() ? { prog, seed, food, nb, snow, nosails: true } : { prog, seed, food, nb, snow })) || phBuilding(t, col, prog, sz);
  }
  function farmFull(b) {
    const base = D.BUILDINGS.farm.food; return clamp(Math.ceil((b.food == null ? base : b.food) / base * 5) / 5, 0, 1);
  }
  // A house looks like what it has grown into; while it grows, the next one stands in scaffolding. A great project shows its stage the same way.
  const HOME = [null, 'house', 'townhouse', 'manor'], artOf = b => (b.stage || (D.PROJECTS || {})[b.t] ? b.t + (b.done ? Math.min(4, b.stage + (b.step > 0 ? 1 : 0)) : 1) : b.t === 'house' && (b.lv || b.grow) ? HOME[Math.min(3, (b.lv || 1) + (b.grow ? 1 : 0))] : b.t);
  const bldSprite = (b, snow) => bSprite(artOf(b), b.p, b.grow || b.step > 0 ? .8 : b.done ? 1 : Math.min(.99, b.prog || 0), b.id, b.t === 'farm' ? farmFull(b) : 1, D.BUILDINGS[b.t].wall || b.t === 'gate' ? wallBits(b.x, b.y, b.p) : 0, snow);
  const nodeC = new Map();
  function nodeSprite(n) {
    if (animal(n)) return nodeArt(n); let c = nodeC.get(n.id);
    if (!c) nodeC.set(n.id, c = { n: -1, s: null, look: '' });
    if (c.n !== n.n || (c.look !== lookKey && spare > 0)) { const t = performance.now(), old = c.s && c.n === n.n; c.n = n.n; c.look = lookKey; c.s = nodeArt(n); if (old) spare -= performance.now() - t; } return c.s; // a wood changes with the season a few trees at a time
  }
  function nodeArt(n) {
    const A = root.ART_TERRAIN; let s = A && A.node && attempt(() => A.node(sim, n, sky.look)); if (s) return s;
    const c = { tree: '#3f6b2c', gold: '#e2b23a', stone: '#9a9a96', berries: '#a5304a', sheep: '#eee', deer: '#a8703c' }[n.t], big = n.t === 'tree';
    return placeholder('n' + n.t, 40, 60, 20, 52, g => { g.fillStyle = c; g.beginPath(); g.ellipse(20, big ? 26 : 46, big ? 17 : 12, big ? 25 : 9, 0, 0, TAU); g.fill(); });
  }
  const SITE_R = { caravan: 24, fold: 38, outcrop: 24, stone: 14, mine: 40, beacon: 22, bridge: 40, chest: 16, camp: 42, ruin: 42, shrine: 34 };
  function siteSprite(e) {
    const A = root.ART_BUILDINGS, col = e.t === 'shrine' && e.owner >= 0 ? colorOf(e.owner) : null, s = A && A.site && attempt(() => A.site(e.t, col, !!e.done, e.prog)); if (s) return s;
    const w = SITE_R[e.t] * 2 || 40, h = e.t === 'chest' ? 22 : 56;
    return placeholder('s' + e.t + col + !!e.done, w, h, w / 2, h - w / 5, g => { g.fillStyle = e.done ? '#7d7468' : { chest: '#c98a34', camp: '#9c5a3a', ruin: '#a39c8e', shrine: col || '#d8d0bc' }[e.t] || '#b89a6c'; g.strokeStyle = 'rgba(40,22,14,.7)'; g.beginPath(); g.moveTo(w / 2, 1); g.lineTo(w - 2, h - w / 4); g.lineTo(w / 2, h - 1); g.lineTo(2, h - w / 4); g.closePath(); g.fill(); g.stroke(); });
  }
  const frameCount = {};
  function frames(st) { if (frameCount[st]) return frameCount[st]; const A = root.ART_UNITS; return frameCount[st] = (A && A.frames && A.frames(st)) || { idle: 1, walk: 8, attack: 6, work: 6 }[st] || 1; }
  function unitSprite(u) {
    const A = root.ART_UNITS, col = colorOf(u.p); let st = u.st || 'idle', fr = 0;
    const t = simT + hash(u.id, 7) * 5, hero = u.t === 'hero'; let wk = u.wk; const ca = hero ? castAt.get(u.id) : null;
    if (ca != null && animT - ca < .7 && animT >= ca) { const n = frames('work'); st = 'work'; wk = 'cast'; fr = Math.min(n - 1, Math.floor((animT - ca) / .7 * n)); }
    else     if (st === 'walk') fr = Math.floor(t * speedOf(u) * (isCav(u.t) ? 4.6 : isSiege(u.t) ? 6 : 7.5)) % frames('walk');
    else if (st === 'work') fr = Math.floor(t * 7) % frames('work');
    else if (st === 'attack') { const n = frames('attack'), a = (sim.tick + alpha - 1 - (u.at || 0)) * .05, len = Math.min(.75, D.UNITS[u.t].cd * .55); fr = a >= 0 && a < len ? Math.min(n - 1, Math.floor(a / len * n)) : 0; }
    else { const n = frames('idle'); fr = n > 1 ? Math.floor(t * 3) % n : 0; }
    const s = A && attempt(() => A.get(u.t, col, ageOf(u.p), u.f || 0, st, fr, { carry: u.carry && u.carry.n > 0 ? u.carry.r : null, wk, v: u.id, lv: u.lv }));
    if (s) return s;
    const w = isCav(u.t) ? 34 : isSiege(u.t) ? 56 : 14, h = isCav(u.t) ? 38 : isSiege(u.t) ? 34 : 27;
    return placeholder('u' + u.t + col, w, h + 4, w / 2, h, g => { g.fillStyle = col; g.strokeStyle = 'rgba(40,22,14,.7)'; g.beginPath(); g.ellipse(w / 2, h * .62, w / 2 - 1, h * .36, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#e8bd92'; g.beginPath(); g.arc(w / 2, 6, 5, 0, TAU); g.fill(); g.stroke(); });
  }
  /* A train on the track: the engine is the unit, a coach and a wagon follow along the way it came. */
  function trainSprite(kind, u, dx, dy) { const A = root.ART_RAILS; return A && attempt(() => A.car(kind, colorOf(u.p), dx, dy, kind === 'wagon' && u.load > 0)); }
  const engineOf = u => (sim.players[u.p].techs.armoured ? 'armoured' : 'engine');
  function addTrain(u, live) {
    const R = root.RAILS, way = u.way, seen = (x, y) => u.p === ME || sim.revealed || !sim.fog || sim.fog[(y | 0) * sim.W + (x | 0)] === 2; if (!R || !way || !way.length) return; const s = u.run ? u.s - (1 - alpha) * (u.v || 0) : u.s;
    [engineOf(u), 'coach', 'wagon'].forEach((kind, i) => {
      const q = R.at(sim.W, way, i ? R.back(sim.W, way, s, i * root.ART_RAILS.GAP) : s), [x, y] = q; if (!seen(x, y)) return; const X = isoX(x, y), Y = isoY(x, y); if (X < vx0 - 60 || X > vx1 + 60 || Y < vy0 - 20 || Y > vy1 + 80) return;
      const l = Math.hypot(q[2], q[3]), c = trainSprite(kind, u, l ? q[2] : Math.cos(u.f || 0), l ? q[3] : Math.sin(u.f || 0)); if (!c) return;
      if (i) add('t', { id: -u.id * 4 - i, t: 'coach', of: u, p: u.p, x, y }, c, X, Y, x + y); else {
        add('u', u, c, X, Y, x + y); const f = l ? .32 / l : 0; if (Math.random() < live * (u.run ? 9 : 1.6)) part({ k: 1, x: X + (q[2] - q[3]) * f * TW, y: Y + (q[2] + q[3]) * f * TH, h: 25, vx: R0(2, 8), vy: 0, vh: R0(14, 24), g: 0, life: R0(1.1, 2.2), s: R0(3, 5), c: '244,242,240', a: .6 });
      }
    });
  }
  const R0 = (a, b) => a + Math.random() * (b - a);
  let warmList = [], warmI = 0, warmAt = -1e9, warmB = 0, warmKey = '';
  function warm() { // a couple of ms a frame spent on sprites before they are needed
    const A = root.ART_UNITS, B = root.ART_BUILDINGS;
    if (A && A.warm) {
      if (now - warmAt > 3000) { warmAt = now; const m = new Map(); for (const u of sim.units) if (u.t !== 'train') m.set(u.t + '|' + u.p + '|' + ageOf(u.p), u); warmList = [...m.values()].sort((a, b) => a.p - b.p); warmI = 0; }
      if (warmI < warmList.length) { const u = warmList[warmI], done = attempt(() => A.warm(u.t, colorOf(u.p), ageOf(u.p), 2)); if (done !== false) warmI++; return; }
    }
    if (B && B.warm && !(G() && G().demo)) { // this age, then the next
      const a = ageOf(ME), k = colorOf(ME) + a; if (k !== warmKey) { warmKey = k; warmB = 0; }
      if (warmB < 2 && a + warmB < D.AGES.length && frame % 15 === 0) { const done = attempt(() => B.warm(colorOf(ME), a + warmB, 2)); if (done !== false) warmB++; }
    }
  }
  let wallTick = -1, walls = new Map();
  function wallBits(x, y, p, extra, moving) {
    if (wallTick !== sim.tick) { walls.clear(); for (const b of sim.blds) if (b.sz === 1) walls.set(b.y * 4096 + b.x, b.p); wallTick = sim.tick; }
    const j = (a, b) => ((!moving || moving.x !== a || moving.y !== b) && walls.get(b * 4096 + a) === p) || (extra && extra.has(b * 4096 + a));
    return (j(x - 1, y) ? 1 : 0) | (j(x + 1, y) ? 2 : 0) | (j(x, y - 1) ? 4 : 0) | (j(x, y + 1) ? 8 : 0);
  }
  // quarter-resolution alpha mask of a sprite, for picking and occlusion
  const topOf = it => Math.max(it.y - it.s.ay, it.y + it.e.sz * 8 - (it.e.done ? shadowHeight(artOf(it.e)) * 27 + (it.e.t === 'palisade' || it.e.t === 'wall' ? -2 : 12) : it.e.sz * 8 * (1 + (it.e.prog || 0)))); // where a building's roof ends
  function solid(it, ix, iy) { // rough outline of the sprite; reading its real pixels back would stall the graphics chip
    const s = it.s;
    if (it.k === 'b') { const dx = Math.abs(ix - it.x), half = it.e.sz * TW, H = shadowHeight(artOf(it.e)) * 26 * (it.e.done ? .8 : .3); return dx < half * .9 && iy > it.y - H + dx * .42 && iy < it.y + it.e.sz * 32 - dx * .5; }
    const ex = (ix - it.x) / (s.w * .4), ey = (iy - (it.y - s.ay + s.h * .42)) / (s.h * .38); return ex * ex + ey * ey < 1;
  }
  const tints = new WeakMap();
  function tinted(c, col, full) {
    let m = tints.get(c); if (!m) tints.set(c, m = {}); const k = col + (full ? 1 : 0); if (m[k]) return m[k];
    const o = mk(c.width, c.height), g = o.getContext('2d'); g.drawImage(c, 0, 0);
    g.globalCompositeOperation = full ? 'source-in' : 'source-atop'; g.globalAlpha = full ? 1 : .45; g.fillStyle = col; g.fillRect(0, 0, o.width, o.height); return m[k] = o;
  }
  function asBitmap(c) { try { const o = new OffscreenCanvas(c.width, c.height); o.getContext('2d').drawImage(c, 0, 0); return o.transferToImageBitmap(); } catch (_) { return c; } }
  // Small sprites are packed onto a few big sheets: drawing hundreds of images from one sheet is about
  // twice as fast on integrated graphics as drawing them from hundreds of little canvases.
  const PAGE = 2048, MAXPAGES = 6, slots = new WeakMap(), pages = [];
  let page = null, slotFrame = 0, slotN = 0;
  function newPage() {
    if (pages.length >= MAXPAGES) { page = pages.shift(); page.gen++; page.g.clearRect(0, 0, PAGE, PAGE); } // recycle the oldest; its sprites pack themselves again
    else { const c = mk(PAGE, PAGE); page = { c, g: c.getContext('2d'), gen: 0 }; }
    page.x = page.y = page.h = 0; pages.push(page);
  }
  function slot(c) { // the rest draw from their own canvas meanwhile
    const t = slots.get(c); if (t && t.p.gen === t.gen) return t;
    if (c.width > 300 || c.height > 300) return null;
    if (frame % 12) return null; if (slotFrame !== frame) { slotFrame = frame; slotN = 0; } if (++slotN > 80) return null; // in batches: touching a sheet makes the browser copy it
    const w = c.width + 2, h = c.height + 2; if (!page) newPage();
    if (page.x + w > PAGE) { page.x = 0; page.y += page.h; page.h = 0; } if (page.y + h > PAGE) newPage();
    const s = { p: page, gen: page.gen, x: page.x + 1, y: page.y + 1 }; page.g.drawImage(c, s.x, s.y); page.x += w; page.h = Math.max(page.h, h); slots.set(c, s); return s;
  }
  function put(s, x, y) {
    const c = s.c, t = slot(c);
    if (t) ctx.drawImage(t.p.c, t.x, t.y, c.width, c.height, x - s.ax, y - s.ay, s.w, s.h); else ctx.drawImage(c, x - s.ax, y - s.ay, s.w, s.h);
  }

  /* ---------- ground ---------- */
  const chunks = new Map(); let redrawn = 0, terrC = null, miniC = null, miniAt = -1e9, miniDrawn = -1e9, terrRGB = null, painted = null;
  function groundChanged(ev) {
    painted = sim.terr; terrC = miniC = terrRGB = null; miniAt = miniDrawn = -1e9;
    nodeC.clear(); havens.clear(); shoreAt = ''; hintAt = '';
    if (!ev) return chunks.clear(); // a different save or a jump in the film
    // Repaint shore and woodland edges in nearby chunks, leaving the rest of the map warm.
    const r = ev.a === 'dig' || ev.a === 'fill' ? 9 : 3;
    for (const i of ev.tiles.concat(ev.start)) {
      const x = i % sim.W + .5, y = Math.floor(i / sim.W) + .5, X = isoX(x, y), Y = isoY(x, y);
      for (let cy = Math.floor((Y - r * TH) / CH); cy <= (Y + r * TH) / CH; cy++)
        for (let cx = Math.floor((X - r * TW) / CH); cx <= (X + r * TW) / CH; cx++) chunks.delete(cx + ',' + cy);
    }
  }
  function terrain() { // one pixel per tile, also the placeholder under unbuilt chunks
    if (terrC && terrC.look === lookKey) return terrC;
    const W = sim.W, A = root.ART_TERRAIN, pal = (D.MAPS[sim.map] || D.MAPS.green).pal, k = ['a', 'b', 'c', 'sand', 'w1'];
    terrC = mk(W, W); terrC.look = lookKey; const g = terrC.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < W * W; i++) { const c = A && A.color && attempt(() => A.color(sim, i, sky.look)); g.fillStyle = c || 'rgb(' + pal[k[sim.terr[i]] || 'a'] + ')'; g.fillRect(i % W, i / W | 0, 1, 1); }
    terrRGB = g.getImageData(0, 0, W, W).data; return terrC;
  }
  const isoTransform = () => ctx.setTransform(S * TW, S * TH, -S * TW, S * TH, OX, OY);
  function drawGround() {
    const W = sim.W, A = root.ART_TERRAIN;
    const under = () => { isoTransform(); ctx.imageSmoothingEnabled = true; ctx.drawImage(terrain(), 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0); };
    if (!A || !A.chunk) { under(); return; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const x0 = Math.floor(vx0 / CH), x1 = Math.floor(vx1 / CH), y0 = Math.floor(vy0 / CH), y1 = Math.floor(vy1 / CH), miss = [], have = []; let stale = null; const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    let seen = 0;
    const inMap = (cx, cy) => { // chunk rectangle against the map diamond
      const l = cx * CH, r = l + CH, t = cy * CH, b = t + CH, R = W * TW, H = W * 2 * TH;
      if (r <= -R || l >= R || b <= 0 || t >= H) return false;
      const nx = clamp(0, l, r), ny = clamp(H / 2, t, b); return Math.abs(nx) / R + Math.abs(ny - H / 2) / (H / 2) < 1;
    };
    const blit = (cx, cy, c) => {
      const a = Math.round(OX + cx * CH * S), b = Math.round(OY + cy * CH * S), e = Math.round(OX + (cx + 1) * CH * S), f = Math.round(OY + (cy + 1) * CH * S);
      ctx.drawImage(c, a, b, e - a + 1, f - b + 1);
    };
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      if (!inMap(cx, cy) || !lit(cx, cy)) continue; seen++;
      const k = cx + ',' + cy;
      if (chunks.has(k)) { const c = chunks.get(k); chunks.delete(k); chunks.set(k, c); if (c) { have.push([cx, cy, c]); if (c.look !== lookKey) { const d = Math.hypot(cx - mx, cy - my); if (!stale || d < stale[0]) stale = [d, cx, cy, c]; } } }
      else miss.push([Math.hypot(cx - mx, cy - my), cx, cy, k]);
    }
    if (miss.length) under();
    for (const [cx, cy, c] of have) { // the season creeps over the ground: a new picture fades in over the old one
      if (c.old) { const q = (now - c.at) / 2200; if (q >= 1) c.old = null; else { blit(cx, cy, c.old); ctx.globalAlpha = Math.max(0, q); } } blit(cx, cy, c.c); ctx.globalAlpha = 1;
    }
    if (stale && !miss.length && now - redrawn > (sim.film ? 55 : 140)) { // in the film a season is over in a few seconds
      redrawn = now; const c = stale[3], n = attempt(() => A.chunk(sim, stale[1], stale[2], sky.look)); if (n) { c.old = c.c; c.at = now; c.c = asBitmap(n); } c.look = lookKey; }
    if (!miss.length && frame % 8 === 0 && chunks.size < 70) { // quiet time: build outwards from the view
      const lim = vw < 700 ? 1 : 5; let bd = 1e9, pickC = null;
      for (let cy = y0 - lim; cy <= y1 + lim; cy++) for (let cx = x0 - lim; cx <= x1 + lim; cx++) { const d = Math.max(x0 - cx, cx - x1, 0) + Math.max(y0 - cy, cy - y1, 0); if (d && d < bd && inMap(cx, cy) && lit(cx, cy) && !chunks.has(cx + ',' + cy)) { bd = d; pickC = [0, cx, cy, cx + ',' + cy, 1]; } }
      if (pickC) miss.push(pickC);
    }
    miss.sort((a, b) => a[0] - b[0]);
    const t0 = performance.now(); let n = 0;
    for (const m of miss) {
      if (n >= 2 || (n && performance.now() - t0 > 9)) break; n++;
      let c = attempt(() => A.chunk(sim, m[1], m[2], sky.look)) || null; if (c) c = { c: asBitmap(c), look: lookKey }; chunks.set(m[3], c); if (c && !m[4]) blit(m[1], m[2], c.c);
    }
    const cap = Math.max(80, seen + 6);
    for (const k of chunks.keys()) { if (chunks.size <= cap) break; chunks.delete(k); }
    if (A.water) { ctx.setTransform(S, 0, 0, S, OX, OY); ctx.save(); attempt(() => A.water(ctx, sim, now / 1000, { x0: vx0, y0: vy0, x1: vx1, y1: vy1 })); ctx.restore(); }
  }

  /* ---------- decals, particles, markers ---------- */
  const decals = [], parts = [], marks = [], pings = [];
  function decal(s, x, y, life, id) { if (s) { decals.push({ s, x, y, life, t: 0, id }); if (decals.length > 260) decals.shift(); } }
  function drawDecals(live) {
    for (let i = decals.length - 1; i >= 0; i--) {
      const d = decals[i]; d.t += live; if (d.t > d.life) { decals.splice(i, 1); continue; }
      const X = isoX(d.x, d.y), Y = isoY(d.x, d.y); if (X < vx0 - 160 || X > vx1 + 160 || Y < vy0 - 160 || Y > vy1 + 160 || fogAt(d.x, d.y) < 2) continue;
      ctx.globalAlpha = clamp((d.life - d.t) / Math.min(5, d.life * .4), 0, 1); put(d.s, X, Y);
    }
    ctx.globalAlpha = 1;
  }
  function part(o) { if (parts.length < 700) { o.t = 0; parts.push(o); } }
  const R = (a, b) => a + Math.random() * (b - a);
  // x,y in iso pixels on the ground, h = height above it
  function burst(x, y, n, cols, o) {
    const X = isoX(x, y), Y = isoY(x, y); o = o || {};
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = R(.3, 1) * (o.v || 40);
      part({ k: o.k || 0, x: X + Math.cos(a) * (o.r || 2), y: Y + Math.sin(a) * (o.r || 2) * .5, h: R(0, o.hr || 6) + (o.h || 8), vx: Math.cos(a) * v, vy: Math.sin(a) * v * .5, vh: R(.3, 1) * (o.up == null ? 60 : o.up), g: o.g == null ? 190 : o.g, life: R(.6, 1) * (o.life || .6), s: R(.7, 1.3) * (o.s || 1.8), c: cols[i % cols.length], a: o.a || 1 });
    }
  }
  const puffs = {};
  function puffTex(c) { if (puffs[c]) return puffs[c]; const k = mk(48, 48), g = k.getContext('2d'), r = g.createRadialGradient(22, 20, 2, 24, 24, 23); r.addColorStop(0, `rgba(${c},.95)`); r.addColorStop(.5, `rgba(${c},.55)`); r.addColorStop(1, `rgba(${c},0)`); g.fillStyle = r; g.fillRect(0, 0, 48, 48); return puffs[c] = k; }
  const DUST = ['196,170,128', '168,142,104'], SMOKE = ['214,206,200'], BLACK = ['62,52,52', '84,72,68'], WOOD = ['#c99a5c', '#e6c48c', '#8c6234'];
  const dust = (x, y, n, r, s, c) => burst(x, y, n, c || DUST, { k: 1, r, v: 16, up: 14, g: 0, life: 1.1, s: s || 9, h: 1, hr: 4, a: .6 });
  function shimmer(b, n) {
    const sz = b.sz || 1; for (let i = 0; i < n; i++) part({ k: 2, x: isoX(b.x + R(0, sz), b.y + R(0, sz)) , y: isoY(b.x + sz / 2, b.y + sz / 2) + R(-.4, .4) * sz * TH, h: R(0, sz * 14), vx: 0, vy: 0, vh: R(20, 55), g: 0, life: R(.7, 1.7), s: R(1.4, 3), c: i % 3 ? '#ffd76a' : '#fff6d0', a: 1, w: R(0, .5) });
  }
  function drawParts(live) {
    let o = 0; late.length = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]; if (p.w > 0) { p.w -= live; parts[o++] = p; continue; }
      p.t += live; if (p.t >= p.life) continue; parts[o++] = p;
      p.x += p.vx * live; p.y += p.vy * live; p.h += p.vh * live; p.vh -= p.g * live;
      if (p.h < 0) { p.h = 0; p.vh *= -.3; p.vx *= .5; p.vy *= .5; }
      const Y = p.y - p.h; if (p.x < vx0 - 40 || p.x > vx1 + 40 || Y < vy0 - 40 || Y > vy1 + 40) continue;
      const q = p.t / p.life;
      if (p.k === 1) { const s = p.s * (1 + q * 1.8); ctx.globalAlpha = p.a * (q < .15 ? q / .15 : 1 - (q - .15) / .85); ctx.drawImage(puffTex(p.c), p.x - s, Y - s, s * 2, s * 2); }
      else if (p.k === 2) late.push(p.x, Y, p.s * Math.sin(Math.PI * q) * 1.6, p.c);
      else { ctx.globalAlpha = p.a * Math.min(1, (1 - q) * 2.5); ctx.fillStyle = p.c; ctx.fillRect(p.x - p.s / 2, Y - p.s / 2, p.s, p.s * .8); }
    }
    parts.length = o; ctx.globalAlpha = 1;
  }
  const late = []; // sparks and glints shine by themselves, so they are drawn after the light of the hour
  function drawLate() { for (let i = 0; i < late.length; i += 4) { const x = late[i], Y = late[i + 1], s = late[i + 2]; ctx.fillStyle = late[i + 3]; ctx.beginPath(); ctx.moveTo(x, Y - s * 1.7); ctx.lineTo(x + s * .5, Y); ctx.lineTo(x, Y + s * 1.7); ctx.lineTo(x - s * .5, Y); ctx.fill(); ctx.fillRect(x - s, Y - .4, s * 2, .8); } }
  function mark(x, y, col) { marks.push({ x, y, col, t: now }); }
  function flash(e, col) { marks.push({ id: e.id, col, t: now }); }
  function drawMarks() {
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i], q = (now - m.t) / (m.id ? 900 : 600); if (q >= 1) { marks.splice(i, 1); continue; }
      if (m.id) { const e = sim.ents.get(m.id); if (e && Math.floor(q * 6) % 2 === 0) ring(e, m.col, 2); continue; }
      const X = isoX(m.x, m.y), Y = isoY(m.x, m.y), r = 6 + (1 - q) * 16; ctx.globalAlpha = 1 - q * q; ctx.strokeStyle = m.col; ctx.fillStyle = m.col; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(X, Y, r * .55, r * .275, 0, 0, TAU); ctx.stroke();
      for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a) * .5; ctx.beginPath(); ctx.moveTo(X + c * r * .75, Y + s * r * .75); ctx.lineTo(X + c * (r + 7) - s * 7, Y + s * (r + 7) + c * 3.5); ctx.lineTo(X + c * (r + 7) + s * 7, Y + s * (r + 7) - c * 3.5); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }
  function ping(x, y, col) { pings.push({ x, y, t: now, col: col || '#ff5a3c' }); if (pings.length > 8) pings.shift(); }

  function onEvent(ev) {
    if (!sim || !ev) return;
    const x = ev.x, y = ev.y, vis = x != null && fogAt(x, y) === 2, ice = sim.map === 'frost';
    switch (ev.e) {
      case 'hit':
        if (!vis) break;
        if (ev.b) { burst(x, y, ev.k === 'siege' ? 12 : 4, ['#d9c49c', '#8d765a', '#b59a6c'], { h: 10, hr: 14, v: 36 }); if (ev.k === 'siege') dust(x, y, 6, 14, 10); }
        else { burst(x, y, 3, ['#fff2b8', '#ffd05e'], { h: 14, v: 60, life: .3, s: 1.5 }); burst(x, y, 4, ['#9c2b22', '#6f1b18'], { h: 13, v: 30, s: 1.6, life: .5 }); }
        break;
      case 'chop': if (vis) burst(x, y, 5, WOOD, { h: 9, v: 38, up: 55, s: 2 }); break;
      case 'mine': if (vis) { burst(x, y, 4, ['#fff4c0', '#ffce54'], { h: 7, v: 70, life: .32, s: 1.4 }); burst(x, y, 3, ['#8f8a80', '#c9b169'], { h: 5, v: 26, s: 2 }); } break;
      case 'dig': if (vis) burst(x, y, 3, ['#7a5230', '#9c7142'], { h: 3, v: 20, up: 40, s: 1.9 }); break;
      case 'hammer': if (vis) { burst(x, y, 3, WOOD, { h: 12, v: 36, s: 1.5 }); if (Math.random() < .4) dust(x, y, 1, 6, 6); } break;
      case 'death': {
        if (!vis) break; const A = root.ART_UNITS;
        const s = A && A.corpse && attempt(() => A.corpse(ev.t === 'train' ? 'landship' : ev.t, colorOf(ev.p), ev.f || 0)); decal(s, x, y, 16);
        burst(x, y, 6, ['#9c2b22', '#6f1b18'], { h: 10, v: 34, s: 1.8 }); if (isSiege(ev.t)) { burst(x, y, 16, WOOD, { h: 12, v: 60, s: 2.6 }); dust(x, y, 6, 16, 11); } else if (isCav(ev.t)) dust(x, y, 3, 10, 8);
        break;
      }
      case 'collapse': {
        const sz = ev.sz || 1, cx = x + (Number.isInteger(x) ? sz / 2 : 0), cy = y + (Number.isInteger(y) ? sz / 2 : 0); if (fogAt(cx, cy) < 2) break;
        const A = root.ART_BUILDINGS, bx = cx - sz / 2, by = cy - sz / 2;
        if (ev.t !== 'farm') { decal(A && A.rubble && attempt(() => A.rubble(sz)), bx, by, 70); burst(cx, cy, 10 + sz * 9, ['#d9c49c', '#8d765a', '#7a5230', '#b0603c'], { r: sz * 14, h: 10, hr: sz * 20, v: 55, up: 80, s: 3.2, life: 1 }); shake = Math.max(shake, sz * 1.1); }
        for (let i = 0; i < 5 + sz * 6; i++) dust(bx + R(0, sz), by + R(0, sz), 1, 4, 11 + sz * 3); break;
      }
      case 'treefall': if (vis) { const A = root.ART_TERRAIN; decal(A && A.stump && attempt(() => A.stump(sim.map)), Math.floor(x) + .5, Math.floor(y) + .5, 100); burst(x, y, 12, ice ? ['#fff', '#dfe9f0', '#5d7f62'] : (sky.look ? sky.season === 2 : sim.map === 'amber') ? ['#c9702c', '#dba23a', '#8d5b28'] : ['#5f8a3a', '#7fa34c', '#8c6234'], { r: 10, h: 14, hr: 22, v: 26, up: 14, g: 60, life: 1.2, s: 2.4 }); dust(x, y, 3, 8, 8); } break;
      case 'shot': if (vis && (ev.k === 'ball' || ev.k === 'bullet')) { // powder smoke hangs in the air
        const big = ev.k === 'ball'; for (let i = 0; i < (big ? 5 : 2); i++) part({ k: 1, x: isoX(x, y) + R(-6, 6), y: isoY(x, y), h: big ? R(12, 22) : R(18, 24), vx: R(-3, 9), vy: 0, vh: R(5, 12), g: 0, life: big ? R(1, 1.8) : R(.6, 1.1), s: big ? R(5, 8) : R(2.4, 4), c: '236,230,220', a: .5 }); } break;
      case 'landscaped': groundChanged(ev); break;
      case 'relocated':
        wallTick = -1; hintAt = shoreAt = lineKey = homeKey = ''; miniAt = miniDrawn = -1e9;
        if (vis) mark(x + ev.sz / 2, y + ev.sz / 2, GO);
        break;
      case 'placed': if (vis) for (let i = 0; i < 2 + (ev.sz || 1) * 2; i++) dust(x + R(0, ev.sz || 1), y + R(0, ev.sz || 1), 1, 3, 7); break;
      case 'built': if (vis && !(D.PROJECTS || {})[ev.t]) { const sz = ev.sz || 1; for (let i = 0; i < 4 + sz * 3; i++) dust(x + R(0, sz), y + R(0, sz), 1, 5, 8); if (sz > 1) shimmer({ x, y, sz }, sz * 6); } break;
      case 'tech': case 'age': if (ev.p != null) for (const b of sim.blds) if (b.p === ev.p && b.done && b.sz > 1 && fogAt(b.x + b.sz / 2, b.y + b.sz / 2) === 2 && (ev.e === 'age' || (D.TECHS[ev.id] && D.TECHS[ev.id].at === b.t))) shimmer(b, ev.e === 'age' ? b.sz * 12 : b.sz * 6); break;
      case 'alert': if (ev.p === ME) ping(x, y); break;
      case 'wonder': if (x != null) { ping(x, y, '#ffd76a'); const b = sim.blds.find(b => b.t === 'wonder' && b.p === ev.p); if (b && vis) shimmer(b, 90); } break;
      case 'heal': if (vis) for (let i = 0; i < 5; i++) part({ k: 2, x: isoX(x, y) + R(-8, 8), y: isoY(x, y) + R(-2, 3), h: R(4, 20), vx: 0, vy: 0, vh: R(12, 26), g: 0, life: R(.6, 1.1), s: R(1.2, 2.2), c: i & 1 ? '#a6ec8c' : '#e6ffd2', a: 1, w: R(0, .3) }); break;
      case 'cast': {
        if (ev.id) castAt.set(ev.id, animT); if (!vis) break; const S0 = (D.SPELLS || {})[ev.a] || {}, rad = ev.r || S0.r || 3;
        if (ev.a === 'cry') { spell('cry', x, y, .9, { r: rad, col: '#ffd65a', dark: 'rgba(120,58,14,.55)', glow: 'rgba(255,196,70,.8)' }); motes(x, y, 1, 8, ['#ffd76a', '#fff6d0']); }
        else if (ev.a === 'strike') { spell('crack', x, y, 2.4, { r: rad, col: '#ffe2b0', dark: 'rgba(80,44,24,.7)', glow: 'rgba(240,170,90,.7)', seed: (x * 97 + y * 31) | 0 }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; dust(x + Math.cos(a) * rad * .6, y + Math.sin(a) * rad * .6, 1, 4, 12); } burst(x, y, 10, ['#7a5230', '#9c8a70', '#5f5648'], { h: 2, v: 80, up: 95, s: 2.6, life: .8 }); shake = Math.max(shake, 4); }
        else { spell('light', x, y, 1.2, { r: rad, col: '#c9f08a', dark: 'rgba(70,110,40,.45)', glow: 'rgba(190,240,130,.75)' }); motes(x, y, rad, 16, ['#c9f08a', '#fff2b0', '#ffe07a']); }
        break;
      }
      case 'level': case 'heroback': if (vis) { spell('beam', x, y, 1.5, { col: '#ffd65a' }); motes(x, y, .7, 12, ['#ffd76a', '#fff6d0']); if (ev.e === 'level' && ev.p === ME) float(x, y, 'Level ' + ev.lv, '#ffe07a'); } break;
      case 'herodown': if (vis) { dust(x, y, 6, 12, 10); spell('beam', x, y, 1.8, { col: colorOf(ev.p) }); } if (ev.p === ME) ping(x, y); break;
      case 'loot': if (vis) { burst(x, y, 16, ['#ffd24a', '#fff0a8', '#d9951c'], { h: 8, v: 42, up: 120, g: 230, life: 1, s: 2.6 }); motes(x, y, .5, 6, ['#ffd76a', '#fff6d0']); if (ev.p === ME) { const m = /\d+ (?!seconds|minutes)[a-z]+/i.exec(ev.text || ''); float(x, y, m ? '+' + m[0] : ev.t === 'camp' ? 'Camp cleared' : 'Found!', '#ffe07a'); } } break;
      case 'raised': if (ev.p === ME) ping(x, y, '#ffd76a'); if (vis) { spell('beam', x, y, 1.6, { col: '#ffd65a' }); motes(x, y, 1.6, 18, ['#ffd76a', '#fff6d0']); } if (ev.t === 'bridge') { terrC = null; miniAt = -1e9; } break;
      case 'trainin': if (vis) { for (let i = 0; i < 7; i++) part({ k: 1, x: isoX(x, y) + R(-14, 14), y: isoY(x, y) + R(-2, 6), h: R(2, 10), vx: R(-16, 16), vy: 0, vh: R(4, 14), g: 0, life: R(.8, 1.6), s: R(4, 7), c: '244,242,240', a: .55 }); if (ev.n && ev.p === ME) float(x, y, '+' + ev.n + ' gold', '#ffe07a'); } break;
      case 'crates': if (vis) { float(x, y - .5, `${ev.got} of ${D.FAIR.crates} crates`, '#ffe07a'); motes(x, y, 2, 10, ['#ffd76a', '#fff6d0']); } break;
      case 'ship': if (vis && ev.p === ME) float(x, y, `+${ev.n} ${D.RES_NAME[ev.r].toLowerCase()}`, '#ffe07a'); break;
      case 'railcut': if (vis) burst(x, y, 12, WOOD, { h: 6, v: 50, s: 2.4 }); if (ev.p === ME) ping(x, y); break;
      case 'fair': ping(x, y, '#ffd76a'); if (vis) { const b = sim.ents.get(ev.id); if (b) shimmer(b, ev.k === 'built' ? 60 : 110); } break;
      case 'traded': if (vis) { float(x, y, '+' + ev.n + ' gold', '#ffe07a'); motes(x, y, .4, 4, ['#ffd76a', '#fff6d0']); } break;
      case 'found': if (ev.p === ME) for (const b of sim.blds) if (b.p === ME && b.done && ['library', 'chapel', 'archive', 'university', 'tc'].includes(b.t) && fogAt(b.x + b.sz / 2, b.y + b.sz / 2) === 2) shimmer(b, b.sz * 7); break;
      case 'grown': { const b = sim.ents.get(ev.id); if (b && vis) shimmer(b, 26); break; }
      case 'book': { const b = sim.ents.get(ev.b); if (b && vis) shimmer(b, b.sz * 12); break; }
      case 'stage': { const b = sim.ents.get(ev.id); if (b && vis) { shimmer(b, ev.last ? 110 : 60); for (let i = 0; i < 14; i++) dust(b.x + R(0, b.sz), b.y + R(0, b.sz), 1, 5, 9); } if (ev.p === ME) ping(x, y, '#ffd76a'); break; }
      case 'feast': if (ev.p === ME || vis) for (const b of sim.blds) if (b.p === ev.p && b.done && (b.t === 'house' || b.t === 'tc' || b.stage) && fogAt(b.x + b.sz / 2, b.y + b.sz / 2) === 2) shimmer(b, b.sz * 6); break;
      case 'fireworks': if (ev.p === ME) ping(x, y, '#ffd76a'); break;
      case 'marvel': if (ev.p === ME || vis) { ping(x, y, '#ffd76a'); const b = sim.ents.get(ev.id); if (b && vis) shimmer(b, 90); } break;
      case 'met': if (x != null) ping(x, y, '#ffd76a'); break;
      case 'capture': if (vis) { const c = colorOf(ev.p); spell('beam', x, y, 1.7, { col: c }); spell('cry', x, y, .9, { r: 2, col: c, dark: 'rgba(30,12,16,.5)', glow: c }); motes(x, y, .9, 8, [shd(c, .4), '#fff6d0']); } if (ev.p === ME) ping(x, y, colorOf(ME)); break;
      case 'impact': if (vis) { dust(x, y, 7, 14, 10); burst(x, y, 12, ['#7a5230', '#9c8a70', '#5f5648'], { h: 2, v: 60, up: 90, s: 2.5, life: .8 }); shake = Math.max(shake, 1.5); } break;
    }
  }

  /* ---------- the Captain's skills, sites ---------- */
  const spells = [], floats = [], castAt = new Map(), glowC = {}, beamC = {};
  function glow(c) { if (glowC[c]) return glowC[c]; const k = mk(64, 32), g = k.getContext('2d'); g.scale(1, .5); const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, c); r.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return glowC[c] = k; }
  function beam(c) { // soft column of light, strongest at the foot
    if (beamC[c]) return beamC[c]; const k = mk(48, 128), g = k.getContext('2d'); let r = g.createLinearGradient(0, 0, 48, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(.35, c); r.addColorStop(.5, '#fffbe6'); r.addColorStop(.65, c); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 48, 128);
    g.globalCompositeOperation = 'destination-in'; r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(.8, 'rgba(0,0,0,.85)'); r.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = r; g.fillRect(0, 0, 48, 128); return beamC[c] = k;
  }
  let starC = null;
  function star() { if (starC) return starC; starC = mk(20, 20); const g = starC.getContext('2d'); g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, q = i & 1 ? 3.8 : 8.5; g.lineTo(10 + Math.cos(a) * q, 10 + Math.sin(a) * q); } g.closePath(); g.fillStyle = '#ffe06a'; g.fill(); g.strokeStyle = 'rgba(70,34,14,.8)'; g.lineWidth = 1.5; g.stroke(); return starC; }
  const spell = (k, x, y, life, o) => { spells.push(Object.assign({ k, x, y, life, t: animT }, o)); if (spells.length > 24) spells.shift(); };
  const motes = (x, y, r, n, cols) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = Math.sqrt(Math.random()) * r; part({ k: 2, x: isoX(x, y) + Math.cos(a) * q * 45, y: isoY(x, y) + Math.sin(a) * q * 22, h: R(0, 6), vx: 0, vy: 0, vh: R(18, 42), g: 0, life: R(.8, 1.6), s: R(1.3, 2.5), c: cols[i % cols.length], a: 1, w: R(0, .5) }); } };
  function float(x, y, text, col) { floats.push({ x, y, text, col, t: animT }); if (floats.length > 6) floats.shift(); }
  function drawSpells() { // flat on the ground, under everyone's feet
    for (const it of order) if (it.k === 'u' && it.e.buff > sim.tick) { ctx.globalAlpha = .55 + .2 * Math.sin(animT * 6 + it.e.id); const w = isCav(it.e.t) || isSiege(it.e.t) ? 27 : 19; ctx.drawImage(glow('rgba(255,190,60,.95)'), it.x - w, it.y - w / 2, w * 2, w); }
    for (const it of order) if (it.k === 's' && it.e.cap && it.e.cap.v > 0 && fogAt(it.e.x, it.e.y) === 2) {
      const q = (SITE_R[it.e.t] || 20) + 5, v = clamp(it.e.cap.v, 0, 1); ctx.globalAlpha = 1; ctx.beginPath(); ctx.ellipse(it.x, it.y, q, q / 2, 0, 0, TAU); ctx.strokeStyle = 'rgba(28,12,16,.6)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(it.x, it.y, q, q / 2, 0, Math.PI / 2, Math.PI / 2 + v * TAU); ctx.strokeStyle = shd(colorOf(it.e.cap.p), .25); ctx.lineWidth = 3.2; ctx.stroke();
    }
    for (let i = spells.length - 1; i >= 0; i--) {
      const f = spells[i], q = (animT - f.t) / f.life; if (q >= 1) { spells.splice(i, 1); continue; } if (f.k === 'beam') continue;
      const X = isoX(f.x, f.y), Y = isoY(f.x, f.y), full = f.r * 45.25, e = 1 - Math.pow(1 - Math.min(1, q * (f.k === 'crack' ? 4 : 1)), 3), r = full * e, a = f.k === 'crack' ? clamp(1 - q * 4, 0, 1) : 1 - q * q;
      if (a > 0) {
        ctx.globalAlpha = a * .5; ctx.drawImage(glow(f.glow), X - r, Y - r / 2, r * 2, r);
        ctx.globalAlpha = a; ctx.strokeStyle = f.dark; ctx.lineWidth = 9 * (1 - q * .5); ctx.beginPath(); ctx.ellipse(X, Y, r, r / 2, 0, 0, TAU); ctx.stroke(); ctx.strokeStyle = f.col; ctx.lineWidth = 5 * (1 - q * .5); ctx.stroke();
        if (f.k === 'cry') { ctx.globalAlpha = a * .6; ctx.beginPath(); ctx.ellipse(X, Y, r * .72, r * .36, 0, 0, TAU); ctx.lineWidth = 1.6; ctx.stroke(); }
      }
      if (f.k === 'crack') {
        ctx.globalAlpha = q < .5 ? .75 : (1 - q) * 1.5; ctx.beginPath();
        for (let j = 0; j < 9; j++) { const b = j / 9 * TAU + hash(f.seed, j) * .5, L = Math.min(1, q * 8) * (.55 + hash(f.seed, j + 20) * .4) * full; ctx.moveTo(X, Y); for (let n = 1; n < 5; n++) { const c = b + (hash(f.seed + j, n) - .5) * .5; ctx.lineTo(X + Math.cos(c) * L * n / 4, Y + Math.sin(c) * L * n / 8); } }
        ctx.strokeStyle = 'rgba(48,24,18,.9)'; ctx.lineWidth = 2.6; ctx.stroke(); ctx.strokeStyle = 'rgba(255,170,80,.45)'; ctx.lineWidth = .8; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  function drawAbove() { // columns of light and stars over the stunned
    for (const f of spells) if (f.k === 'beam') { const q = (animT - f.t) / f.life, w = 26 * (1 - q * .6), h = 150 * Math.min(1, q * 5 + .2); ctx.globalAlpha = (1 - q) * .9; ctx.drawImage(beam(f.col), isoX(f.x, f.y) - w, isoY(f.x, f.y) + 6 - h, w * 2, h); }
    ctx.globalAlpha = 1;
    for (const it of order) if (it.k === 'u' && it.e.stun > sim.tick) for (let j = 0; j < 3; j++) { const a = animT * 5 + j * TAU / 3, h = isCav(it.e.t) ? 53 : 42; ctx.drawImage(star(), it.x + Math.cos(a) * 11 - 5, it.y - h + Math.sin(a) * 4 - 5, 10, 10); }
  }
  function drawFloats() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = '700 15px "Alegreya Sans", sans-serif';
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i], q = (animT - f.t) / 2.6; if (q >= 1) { floats.splice(i, 1); continue; } const X = isoX(f.x, f.y), Y = isoY(f.x, f.y) - 46 - q * 26; ctx.globalAlpha = Math.min(1, (1 - q) * 3); ctx.strokeStyle = 'rgba(34,12,20,.9)'; ctx.lineWidth = 4; ctx.strokeText(f.text, X, Y); ctx.fillStyle = f.col; ctx.fillText(f.text, X, Y); }
    ctx.globalAlpha = 1;
  }
  function siteLife(it, live) { // now and then a glint says there is something left to find
    const e = it.e; if (!e.done && (e.t === 'chest' || e.t === 'ruin' || e.tale) && fogAt(e.x, e.y) === 2 && Math.random() < live * 1.6) { const q = SITE_R[e.t] * .6; part({ k: 2, x: it.x + R(-q, q), y: it.y, h: R(2, e.t === 'chest' ? 18 : 40), vx: 0, vy: 0, vh: R(4, 12), g: 0, life: R(.7, 1.3), s: R(1.6, 3), c: Math.random() < .6 ? '#ffd76a' : '#fff6d0', a: 1 }); }
  }

  const fairs = () => { const F = sim.peace && sim.peace.fest, L = []; for (const q in F || {}) if (F[q] >= sim.tick) { const b = sim.blds.find(c => c.p === +q && c.t === 'tc' && c.done && !c.dead); if (b && fogAt(b.x + 2, b.y + 2) === 2) L.push(b); } return L; };
  const shows = () => { const F = sim.peace && sim.peace.sky, L = []; for (const q in F || {}) if (F[q] >= sim.tick) { const b = sim.blds.find(c => c.p === +q && c.t === 'palace' && c.done && !c.dead); if (b && fogAt(b.x + 2, b.y + 2) === 2) L.push(b); } return L; };
  const ROCKETS = ['#ff6a5a', '#7ad0ff', '#ffe06a', '#b48cff', '#8ef08a', '#ff9ad0'], shells = [];
  function rockets(live) { // from the palace terrace: a streak goes up, then a round shell, a double ring or a golden willow
    for (const b of shows()) if (Math.random() < live * 2.6 && shells.length < 9) shells.push({ x: isoX(b.x + 2.5, b.y + 3) + R(-60, 60), y: isoY(b.x + 2.5, b.y + 3), dx: R(-70, 70), top: R(190, 330), t: 0, up: R(.7, 1), kind: Math.random() * 3 | 0, c: Math.random() * 6 | 0 });
    for (let i = shells.length - 1; i >= 0; i--) {
      const r = shells[i]; r.t += live; const q = Math.min(1, r.t / r.up), e = q * (2 - q), x = r.x + r.dx * e, h = 20 + r.top * e;
      if (q < 1) { if (live) part({ k: 2, x: x + R(-1, 1), y: r.y, h, vx: R(-3, 3), vy: 0, vh: -20, g: 0, life: R(.25, .5), s: R(1.2, 2.2), c: '#ffe9b0', a: 1 }); continue; }
      shells.splice(i, 1); const c = ROCKETS[r.c], d = ROCKETS[(r.c + 2) % 6], n = r.kind === 2 ? 30 : 44; // slower on the way down, like real ones
      for (let j = 0; j < n; j++) { const a = j / n * TAU, out = r.kind === 1 ? (j % 2 ? 78 : 42) : r.kind === 2 ? R(20, 62) : R(24, 84); part({ k: 2, x, y: r.y, h, vx: Math.cos(a) * out, vy: 0, vh: Math.sin(a) * out + 20, g: r.kind === 2 ? 46 : 36, life: r.kind === 2 ? R(1.6, 2.5) : R(1, 1.7), s: R(1.7, 3), c: r.kind === 2 ? (j % 3 ? '#ffd76a' : '#fff6d0') : r.kind === 1 && j % 2 ? d : j % 6 ? c : '#fff6d0', a: 1 }); }
    }
  }
  const FLAGS = ['#d8483c', '#f0b63c', '#3f7ec8', '#5fa04a', '#f4ead2'];
  function bunting(x0, y0, h0, x1, y1, h1, k) { // a sagging string of flags between two points, h above the ground
    const at = t => [x0 + (x1 - x0) * t, y0 - h0 + (y1 - h1 - y0 + h0) * t + Math.sin(Math.PI * t) * 16]; ctx.beginPath(); for (let i = 0; i <= 12; i++) { const p = at(i / 12); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); } ctx.strokeStyle = 'rgba(60,34,24,.8)'; ctx.lineWidth = 1; ctx.stroke();
    const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 15)); for (let i = 1; i < n; i++) { const p = at(i / n), s = Math.sin(animT * 3 + i + k) * 1.4; ctx.beginPath(); ctx.moveTo(p[0] - 4, p[1]); ctx.lineTo(p[0] + 4, p[1]); ctx.lineTo(p[0] + s, p[1] + 9); ctx.closePath(); ctx.fillStyle = FLAGS[(i + k) % 5]; ctx.fill(); ctx.strokeStyle = 'rgba(50,26,20,.6)'; ctx.lineWidth = .7; ctx.stroke(); }
  }
  function festLife(live) { // a fair: lanterns over the roofs and rockets above them
    for (const b of fairs()) {
      const X = isoX(b.x + 2, b.y + 2), Y = isoY(b.x + 2, b.y + 2), C = [[-2, 7.6], [7.6, 7.6], [7.6, -2]].map(c => [isoX(b.x + c[0], b.y + c[1]), isoY(b.x + c[0], b.y + c[1])]);
      for (const [x, y] of C) { ctx.strokeStyle = 'rgba(50,28,20,.9)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 58); ctx.stroke(); ctx.strokeStyle = '#b98a54'; ctx.lineWidth = 2.4; ctx.stroke(); }
      C.forEach((c, i) => { bunting(X, Y, 84, c[0], c[1], 56, i * 2); if (i) bunting(C[i - 1][0], C[i - 1][1], 56, c[0], c[1], 56, i + 1); });
      if (Math.random() < live * 24) part({ k: 2, x: X + R(-190, 190), y: Y + R(-80, 80), h: R(10, 30), vx: R(-4, 4), vy: 0, vh: R(9, 20), g: 0, life: R(1.6, 3), s: R(2, 3.4), c: ['#ffd76a', '#ff9a4a', '#fff2c0'][Math.random() * 3 | 0], a: 1, w: R(0, .5) });
      if (Math.random() < live * 1.5) { const x = X + R(-150, 150), h = R(110, 190), c = ['#ff6a5a', '#7ad0ff', '#ffe06a', '#b48cff', '#8ef08a'][Math.random() * 5 | 0]; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, v = R(34, 52); part({ k: 2, x, y: Y, h, vx: Math.cos(a) * v, vy: 0, vh: Math.sin(a) * v + 14, g: 34, life: R(.9, 1.5), s: R(1.5, 2.6), c: i % 5 ? c : '#fff6d0', a: 1 }); } }
    }
  }

  /* ---------- life around the great projects: a pier with boats, birds, flowers at the doors. Drawn only; the rules know nothing of it ---------- */
  const havens = new Map(), tides = new Map(), SEA = 4;
  function haven(b) { // where the pier runs, where boats lie beside it, and the clearest way out to open water
    const key = [b.x, b.y, (sim.sites || []).filter(s => s.box && s.done).length].join(); let h = havens.get(b.id); if (h && h.key === key && h.sim === sim) return h;
    const J = root.PROJECTS, f = J.shore(sim, b.x, b.y, b.sz), T = (i, d) => J.tile(b.x, b.y, b.sz, f, i, d), wet = (i, d) => { const [x, y] = T(i, d); return x > 0 && y > 0 && x < sim.W - 1 && y < sim.W - 1 && sim.terr[y * sim.W + x] === SEA; };
    h = { key, sim, f, len: 0, lie: [], way: null }; havens.set(b.id, h); if (f < 0) return h;
    let at = -1, land = 9; for (let i = 0; i < b.sz - 1; i++) { let d = 1; while (d < 6 && !(wet(i, d) && wet(i + 1, d))) d++; const k = d * 4 + Math.abs(i - b.sz / 2 + 1); let n = d; while (n < d + 5 && wet(i, n) && wet(i + 1, n)) n++; if (n - d >= 2 && (at < 0 || k < land)) { land = k; at = i; h.len = Math.min(7, n - 1); } }
    if (at < 0) return h; const put = (i, d) => { const p = T(0, 0), q = T(1, 0), r = T(0, 1); return { x: p[0] + .5 + (q[0] - p[0]) * i + (r[0] - p[0]) * d, y: p[1] + .5 + (q[1] - p[1]) * i + (r[1] - p[1]) * d }; };
    const a = T(at, 1), z = T(at + 1, h.len); h.x = Math.min(a[0], z[0]); h.y = Math.min(a[1], z[1]); h.ax = f % 2 ? 'y' : 'x';
    for (const [i, d] of [[at - 1, h.len], [at + 2, h.len - 1], [at - 1, h.len - 2], [at + 2, h.len - 3]]) if (d > 0 && wet(i, d) && wet(i, d - 1)) h.lie.push(put(i + (i < at ? .1 : -.1), d - .4));
    let most = 5; for (let i = -4; i < b.sz + 4; i++) { if (i > at - 3 && i < at + 4) continue; let d = 1; while (d < 8 && !wet(i, d)) d++; const from = d; while (d < 26 && wet(i, d) && wet(i - 1, d) && wet(i + 1, d)) d++; if (d - from > most) { most = d - from; h.way = { a: put(i, from + 1.4), b: put(i, d - 1.6), n: d - from - 3 }; } }
    h.sail = h.way; if (!h.sail && h.lie.length) { const i = at - 1 >= 0 && wet(at - 1, h.len) ? at - 1 : at + 2; let d = h.len; while (d < 20 && wet(i, d)) d++; h.sail = { a: h.lie[0], b: put(i, Math.max(d - 1, h.len + .6)), n: Math.max(2, d - h.len) }; } // even in a small cove a ship can be seen to leave
    return h;
  }
  const seen = (x, y, q) => sim.revealed || !sim.fog || sim.fog[(y | 0) * sim.W + (x | 0)] >= q;
  function sea(b) { // called while the frame is put together
    const A = root.ART_BUILDINGS, h = root.PROJECTS && A && A.pier && haven(b); if (!h || h.f < 0) return; const col = colorOf(b.p), near = (X, Y) => X > vx0 - 90 && X < vx1 + 90 && Y > vy0 - 40 && Y < vy1 + 130;
    const float = (kind, f, x, y, n) => { const X = isoX(x, y), Y = isoY(x, y); if (!near(X, Y)) return; const s = attempt(() => A.ship(kind, f, n % 3 === 1 ? '#d8b24a' : col)); if (s) add('w', { id: -b.id * 8 - n, t: 'boat', x, y }, s, X, Y + Math.sin(animT * 1.3 + n * 2) * 1.1, x + y); };
    if (h.len) { const s = attempt(() => A.pier(h.ax, h.len)); if (s && seen(h.x, h.y, 1)) decks.push({ e: b, s, x: isoX(h.x, h.y), y: isoY(h.x, h.y) }); }
    const gone = root.VOYAGES && sim.peace ? root.VOYAGES.peek(sim, b.p).ships : [], mark = (v) => { const k = v.n + '|' + v.leg + '|' + v.left, q = tides.get(b.id * 2 + v.n); if (!q || q.k !== k || q.sim !== sim) tides.set(b.id * 2 + v.n, { k, sim, t: simT }); return v.ask ? 0 : Math.min(1, simT - tides.get(b.id * 2 + v.n).t); };
    h.lie.slice(0, b.stage).forEach((p, i) => { if (i === 0 && gone.length && b.stage > 2) return; if (seen(p.x, p.y, 1)) float(i === 0 && b.stage > 2 ? 'ship' : 'boat', h.f, p.x, p.y, i); });
    const w = h.sail; if (!w) return; let busy = false; for (const v of gone) { // a ship of yours that has just left, or is nearly home
      const f = mark(v), sec = v.leg === 'out' ? v.all - v.left + f : v.left - f, len = Math.max(7, Math.min(20, w.n / .5)); if (sec > len || (v.leg === 'out' && v.log.some(e => e.k !== 'hungry'))) continue; busy = true;
      const k = Math.max(0, sec / len), e = v.leg === 'out' ? k * k * (2 - k) : k * (2 - k) * k, x = w.a.x + (w.b.x - w.a.x) * e, y = w.a.y + (w.b.y - w.a.y) * e, X = isoX(x, y), Y = isoY(x, y); if (!seen(x, y, 1) || !near(X, Y)) continue;
      const s = attempt(() => A.ship('ship', v.leg === 'out' ? h.f : (h.f + 2) % 4, col)); if (s) add('w', { id: -b.id * 8 - 7, t: 'boat', x, y, a: Math.min(1, (1 - k) * 5) }, s, X, Y + Math.sin(animT * 1.3) * 1.1, x + y); if (Math.random() < dt * 6) decal(wake(), x, y, 2.6);
    }
    if (busy || b.stage < 2 || !h.way) return; const go = w.n / .62, all = go * 2 + 26, t = (animT + b.id * 7) % all, out = t < go, back = t > go + 13 && t < all - 13, k = out ? t / go : back ? 1 - (t - go - 13) / go : t <= go + 13 ? 1 : 0, e = k * k * (3 - 2 * k), x = w.a.x + (w.b.x - w.a.x) * e, y = w.a.y + (w.b.y - w.a.y) * e;
    if (seen(x, y, 2)) { float(b.stage > 3 ? 'ship' : 'boat', out || t <= go + 6 ? h.f : (h.f + 2) % 4, x, y, 6); if ((out || back) && Math.random() < dt * 5) decal(wake(), x, y, 2.6); }
  }
  // A steamship comes and goes at each steam dock, in step with what the rules say it brings
  function packet(b) {
    const A = root.ART_BUILDINGS, h = root.PROJECTS && A && A.pier && haven(b); if (!h || h.f < 0) return; const near = (X, Y) => X > vx0 - 90 && X < vx1 + 90 && Y > vy0 - 40 && Y < vy1 + 130;
    if (h.len) { const s = attempt(() => A.pier(h.ax, h.len)); if (s && seen(h.x, h.y, 1)) decks.push({ e: b, s, x: isoX(h.x, h.y), y: isoY(h.x, h.y) }); }
    const w = h.sail, all = D.DOCK.time; if (!w || b.sea == null) return; const f = ((sim.tick + 5) % 20 + alpha) / 20, left = clamp(b.sea - f, 0, all), len = clamp(w.n / .55, 6, 18), stay = 12, gone = all - left - stay; // seconds: it lies at the pier, sails out, and is back when `left` runs out
    let k = 0, home = false; if (gone > 0) { if (gone < len) k = Math.pow(gone / len, 2); else if (left < len) { k = 1 - Math.pow(1 - left / len, 2); home = true; } else return; }
    const x = w.a.x + (w.b.x - w.a.x) * k, y = w.a.y + (w.b.y - w.a.y) * k, X = isoX(x, y), Y = isoY(x, y); if (!near(X, Y) || !(b.p === ME ? seen(x, y, 1) : seen(x, y, 2))) return; const move = gone > 0;
    const s = attempt(() => A.ship('steamer', home ? (h.f + 2) % 4 : h.f, colorOf(b.p))); if (s) add('w', { id: -b.id * 8 - 5, t: 'boat', x, y, a: move && !home ? Math.min(1, (1 - gone / len) * 5) : home ? Math.min(1, (1 - left / len) * 5) : 1 }, s, X, Y + Math.sin(animT * 1.2 + b.id) * .9, x + y);
    if (move && Math.random() < dt * 5) decal(wake(), x, y, 2.6); if (Math.random() < dt * (move ? 7 : 1.5)) part({ k: 1, x: X, y: Y, h: 46, vx: R(4, 12), vy: 0, vh: R(12, 20), g: 0, life: R(1.6, 3), s: R(3.4, 5.4), c: '120,112,116', a: .5 });
  }
  function platform(b) { // travellers wait for the train
    const n = Math.min(7, Math.round(b.folk / 2.2)), F = root.FOLK; if (!F) return;
    for (let i = 0; i < n; i++) {
      const a = .55 + i * .34, c = 2.42 + hash(b.id, i) * .2, x = b.x + (b.flip ? c : a), y = b.y + (b.flip ? a : c);
      const o = { id: -b.id * 16 - i - 5e6, k: .84, a: 1, x, y, st: 'idle', look: (b.id + i * 5) % 6, age: ageOf(b.p), f: hash(b.id, i + 9) * 6 }, s = folkSprite(o);
      if (s) add('f', o, s, isoX(x, y), isoY(x, y) - 4, b.x + b.y + b.sz + .1 + i * .01);
    }
  }
  let wakeC = null; function wake() { if (wakeC) return wakeC; const c = mk(40, 20), g = c.getContext('2d'); g.strokeStyle = 'rgba(240,252,255,.5)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(20, 10, 15, 6, 0, 0, TAU); g.stroke(); return wakeC = { c, ax: 10, ay: 5, w: 20, h: 10 }; }
  // What the ships have brought home: plants at the doors and in the gardens, treasures by the town centre, animals about the town.
  function finds(live, rev) {
    const AV = root.ART_VOYAGES, F = D.FINDS, W = sim.W, see = (x, y, q) => rev || fogAt(x, y) >= q, on = (X, Y) => X > vx0 - 40 && X < vx1 + 40 && Y > vy0 - 10 && Y < vy1 + 80;
    const stand = (id, x, y, k, n) => { const X = isoX(x, y), Y = isoY(x, y); if (!on(X, Y)) return; const s = attempt(() => AV.sprite(id, false, 0)); if (s) add('f', { id: n, pet: 1, k, a: 1, x, y }, s, X, Y, x + y); };
    sim.players.forEach((P, p) => {
      const l = P.finds ? Object.keys(P.finds).filter(f => F[f]) : []; if (!l.length) return; const plants = l.filter(f => F[f].kind === 'plant'), small = plants.filter(f => f !== 'palms'), dear = l.filter(f => F[f].kind === 'treasure');
      for (const b of sim.blds) {
        if (b.p !== p || !b.done) continue; const q = b.sz, x = b.x, y = b.y; if (!see(x + q / 2, y + q / 2, p === ME ? 0 : 1) || !on(isoX(x + q, y + q), isoY(x + q, y + q))) continue;
        if (b.t === 'tc') dear.forEach((f, i) => { const u = q - .5 - (i >> 1) * 1.15; stand(f, x + (i % 2 ? q + .1 : u), y + (i % 2 ? u : q + .1), .8, -b.id * 40 - i); });
        else if (plants.length && ['garden', 'square', 'watergarden', 'harbour', 'library', 'university'].includes(b.t)) { const m = Math.min(3, plants.length); for (let i = 0; i < m; i++) { const f = plants[(b.id + i) % plants.length]; stand(f, x + [q - .12, q - .1, .35][i], y + [q - .12, .35, q - .1][i], f === 'palms' ? .85 : .8, -b.id * 40 - 10 - i); } }
        else if (small.length && b.t === 'house' && hash(b.id, 71) < .7) stand(small[b.id % small.length], x + q - .1, y + q - .1, .62, -b.id * 40 - 20);
      }
    });
    if (root.FOLK && root.FOLK.pets) for (const o of root.FOLK.pets(sim, live * ((G() && G().speed) || 1))) { const X = isoX(o.x, o.y), Y = isoY(o.x, o.y); if (!on(X, Y) || !see(o.x, o.y, 2)) continue; const s = attempt(() => AV.sprite(o.find, o.left, o.st === 'walk' ? Math.floor(animT * 7 + o.id) & 3 : 0)); if (s) add('f', o, s, X, Y, o.x + o.y); }
  }
  function birds(X, Y, id, n, gull) { // they circle, tilt and glide
    ctx.lineCap = 'round'; for (let i = 0; i < n; i++) {
      const a = animT * (.34 + hash(id, i) * .16) + i * 2.4, r = 50 + hash(id, i + 20) * 70, x = X + Math.cos(a) * r, y = Y + Math.sin(a) * r * .42 - hash(id, i + 40) * 34, f = Math.sin(animT * 9 + i * 3) * (Math.sin(animT * .7 + i * 2) > -.2 ? 2.6 : .4), s = gull ? 4.6 : 3.7;
      for (const [c, w] of [['rgba(50,32,40,.75)', 2.6], [gull ? '#ffffff' : '#f0e6e2', 1.5]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x - s, y - f); ctx.quadraticCurveTo(x - s * .4, y - 1.6, x, y); ctx.quadraticCurveTo(x + s * .4, y - 1.6, x + s, y - f); ctx.stroke(); }
    }
  }

  /* ---------- shadows ---------- */
  const shH = {};
  function shadowHeight(t) { if (shH[t] != null) return shH[t]; const A = root.ART_BUILDINGS; let v = A && A.shadow && attempt(() => A.shadow(t)); if (typeof v !== 'number') v = { farm: 0, palisade: .7, wall: .9, gate: 1.4, tower: 3, castle: 3, wonder: 4.5, tc: 2.4 }[t]; return shH[t] = v == null ? 1.5 : v; }
  function hull(pts) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const h = [];
    const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (const p of pts) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); }
    const n = h.length + 1;
    for (let i = pts.length - 2; i >= 0; i--) { const p = pts[i]; while (h.length >= n && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); }
    h.pop(); return h; // clockwise on screen, like ctx.ellipse
  }
  let shC = null, shG, blob = null;
  function drawShadows() { // opaque shapes on a half-size layer, laid down once so overlaps never darken twice
    const w = Math.ceil(cv.width / 2), h = Math.ceil(cv.height / 2);
    if (!shC || shC.width !== w || shC.height !== h) { shC = mk(w, h); shG = shC.getContext('2d'); }
    const col = sim.map === 'frost' ? '#262850' : '#220e1e', g = shG;
    if (!blob || blob.col !== col) { blob = mk(64, 32); blob.col = col; const b = blob.getContext('2d'); b.fillStyle = col; b.beginPath(); b.ellipse(32, 16, 31, 15, 0, 0, TAU); b.fill(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(S / 2, 0, 0, S / 2, OX / 2, OY / 2); g.fillStyle = col;
    const at = sim.nodeAt, W = sim.W, far = sky.long, ell = (x, y, a, b) => { const l = a * (far - 1) * .8; g.drawImage(blob, x - a, y - b, a * 2 + l, b * 2); }; // long shadows when the sun is low
    for (let i = 0; i < nItems; i++) {
      const it = items[i], e = it.e;
      if (it.k === 'b') {
        const H = shadowHeight(artOf(e)) * (e.stage ? .3 : e.done ? 1 : e.prog || 0); if (H <= 0) continue;
        const m = e.sz > 1 ? .12 * e.sz / 2 : 0, a = e.x + m, b = e.y + m, c = e.x + e.sz - m, d = e.y + e.sz - m, pts = [], ox = H * 23 * far, oy = H * 2.5 * far, q = Math.max(0, .5 - m) * .5;
        for (const [px, py] of [[a, b], [c, b], [c, d], [a, d]]) pts.push([isoX(px, py), isoY(px, py)]);
        for (const [px, py] of [[a + q, b + q], [c - q, b + q], [c - q, d - q], [a + q, d - q]]) pts.push([isoX(px, py) + ox, isoY(px, py) + oy]);
        const p = hull(pts); g.beginPath(); for (let j = 0; j < p.length; j++) g.lineTo(p[j][0], p[j][1]); g.fill();
      } else if (it.k === 't' || e.t === 'train') continue; // the sprites bring their own
      else if (it.k === 'u') { const t = e.t; if (isSiege(t)) ell(it.x + 8, it.y + 1, 29, 12); else if (isCav(t)) ell(it.x + 6, it.y + 1, 17, 6.5); else ell(it.x + 5, it.y + .5, 10.5, 4); }
      else if (e.t === 'tree') { const k = e.y * W + e.x; if (!(at && at[k + 1] && at[k + W] && at[k + W + 1])) ell(it.x + 11, it.y + 1, 21, 7.5); } // deep in a forest the ground is out of sight
      else if (it.k === 'w') continue;
      else if (it.k === 's') { const q = SITE_R[e.t] || 20; ell(it.x + q * .2, it.y + 1, q * .8, q * .32); }
      else if (it.k === 'f') { if (e.a > .5 && e.id > -5e6) ell(it.x + 5 * e.k, it.y + .5, 10.5 * e.k, 4 * e.k); }
      else if (animal(e)) ell(it.x + 3, it.y + .5, 9, 3.6); else ell(it.x + 6, it.y + 2, 20 * (.5 + .5 * Math.min(1, e.n / (e.max || e.n || 1))), 8);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = .27 * sky.shade; ctx.drawImage(shC, 0, 0, w * 2, h * 2); ctx.globalAlpha = 1; ctx.setTransform(S, 0, 0, S, OX, OY);
  }

  /* ---------- selection rings, bars ---------- */
  function diamond(x, y, sz, g) {
    ctx.beginPath(); ctx.moveTo(isoX(x - g, y - g), isoY(x - g, y - g)); ctx.lineTo(isoX(x + sz + g, y - g), isoY(x + sz + g, y - g)); ctx.lineTo(isoX(x + sz + g, y + sz + g), isoY(x + sz + g, y + sz + g)); ctx.lineTo(isoX(x - g, y + sz + g), isoY(x - g, y + sz + g)); ctx.closePath();
  }
  function ring(e, col, w) {
    const p = entPos(e), X = isoX(p.x, p.y), Y = isoY(p.x, p.y); if (e.box) { const [a, b, c, d] = e.box; ctx.beginPath(); for (const q of [[a, b], [c, b], [c, d], [a, d]]) ctx.lineTo(isoX(q[0], q[1]), isoY(q[0], q[1])); ctx.closePath(); ctx.strokeStyle = 'rgba(24,10,16,.75)'; ctx.lineWidth = w + 2.2; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); return; }
    if (e.k === 'b') diamond(e.x, e.y, e.sz, .06);
    else { const r = e.k === 'r' ? (animal(e) ? 13 : 22) : isSiege(e.t) ? 29 : isCav(e.t) ? 19 : e.t === 'hero' ? 15 : 12, q = e.k === 's' ? SITE_R[e.t] || 20 : r; ctx.beginPath(); ctx.ellipse(X, Y, q, q * .5, 0, 0, TAU); }
    if (e.t === 'hero' && e.p === ME) { col = '#ffcf45'; w *= 1.4; }
    ctx.strokeStyle = 'rgba(30,12,16,.6)'; ctx.lineWidth = w + 1.6; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
  }
  const ringCol = e => e.k === 'r' || e.k === 's' ? '#f3d98a' : e.p === ME ? '#f6f0d8' : '#ff6a4d';
  const hpSeen = new Map();
  function bar(it, always) {
    const e = it.e, mx = maxHp(e); let h = hpSeen.get(e.id);
    if (!h) hpSeen.set(e.id, h = { hp: e.hp, t: -1e9 }); else { if (e.hp < h.hp - .01) h.t = now; h.hp = e.hp; }
    const hit = now - h.t < 3500; if (!always && !hit) return;
    const f = clamp(e.hp / mx, 0, 1), b = e.k === 'b', w = b ? 22 + e.sz * 14 : isSiege(e.t) ? 34 : isCav(e.t) || e.t === 'hero' ? 28 : 20, hh = b ? 4 : 3, Y = b ? topOf(it) - 9 : it.y - (isCav(e.t) ? 45 : isSiege(e.t) ? 42 : e.t === 'hero' ? 42 : 34), X = it.x - w / 2;
    ctx.fillStyle = 'rgba(28,12,16,.85)'; ctx.fillRect(X - 1, Y - 1, w + 2, hh + 2);
    ctx.fillStyle = e.p === ME ? (f > .6 ? '#7fc24a' : f > .3 ? '#e2b23a' : '#d8452e') : (f > .3 ? '#dc5136' : '#a82c22'); ctx.fillRect(X, Y, w * f, hh);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(X, Y, w * f, 1);
    if (e.t === 'hero') {
      ctx.beginPath(); ctx.arc(X - 5, Y + 1.5, 6.5, 0, TAU); ctx.fillStyle = shd(colorOf(e.p), -.45); ctx.fill(); ctx.strokeStyle = '#ffcf45'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#fff4d8'; ctx.font = '700 10px "Alegreya Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e.lv || 1, X - 5, Y + 2);
    }
    if (b && (!e.done || e.step != null)) { ctx.fillStyle = 'rgba(28,12,16,.85)'; ctx.fillRect(X - 1, Y + hh + 1, w + 2, 4); ctx.fillStyle = '#d9a441'; ctx.fillRect(X, Y + hh + 1.5, w * (e.done ? e.step : e.prog || 0), 2.5); }
  }

  function badge(it) { // how many are sheltering inside
    const n = it.e.gar ? it.e.gar.length : 0; if (!n || it.e.p !== ME) return;
    const X = it.x + 11 + (it.e.sz > 1 ? it.e.sz * 9 : 9), Y = topOf(it) - 7;
    ctx.beginPath(); ctx.moveTo(X - 8, Y - 8); ctx.lineTo(X + 8, Y - 8); ctx.lineTo(X + 8, Y + 2); ctx.quadraticCurveTo(X + 7, Y + 8, X, Y + 11); ctx.quadraticCurveTo(X - 7, Y + 8, X - 8, Y + 2); ctx.closePath();
    ctx.fillStyle = '#4a2438'; ctx.fill(); ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.fillStyle = '#f1e6cf'; ctx.font = '700 11px "Alegreya Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n, X, Y + .5);
  }

  /* ---------- building life: flags, smoke, fire ---------- */
  const fxC = {};
  function fxOf(t) { if (fxC[t]) return fxC[t]; const A = root.ART_BUILDINGS; return fxC[t] = (A && A.fx && attempt(() => A.fx(t))) || {}; }
  function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => clamp(Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)), 0, 255); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; }
  const shades = {}; const shd = (c, k) => shades[c + k] || (shades[c + k] = shade(c, k));
  function banner(X, Y, col, t, L, H) { // pole tip at X,Y
    const n = 6, up = [], lo = [];
    for (let i = 0; i <= n; i++) { const q = i / n, w = Math.sin(t * 5 - q * 5) * 2.2 * q; up.push([X + q * L, Y + w + q * 1.5]); lo.push([X + q * L, Y + H + w * 1.15 + q * .5 - (i === n ? 0 : 0)]); }
    ctx.beginPath(); ctx.moveTo(up[0][0], up[0][1]); for (const p of up) ctx.lineTo(p[0], p[1]); ctx.lineTo(X + L * .78, (up[n][1] + lo[n][1]) / 2); for (let i = n; i >= 0; i--) ctx.lineTo(lo[i][0], lo[i][1]); ctx.closePath();
    ctx.fillStyle = col; ctx.fill();
    for (let i = 0; i < n - 1; i++) { const s = Math.cos(t * 5 - (i + .5) / n * 5); if (Math.abs(s) < .3) continue; ctx.fillStyle = s > 0 ? 'rgba(20,6,24,.22)' : 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.moveTo(up[i][0], up[i][1]); ctx.lineTo(up[i + 1][0], up[i + 1][1]); ctx.lineTo(lo[i + 1][0], lo[i + 1][1]); ctx.lineTo(lo[i][0], lo[i][1]); ctx.fill(); }
    ctx.beginPath(); ctx.moveTo(up[0][0], up[0][1]); for (const p of up) ctx.lineTo(p[0], p[1]); ctx.lineTo(X + L * .78, (up[n][1] + lo[n][1]) / 2); for (let i = n; i >= 0; i--) ctx.lineTo(lo[i][0], lo[i][1]); ctx.closePath();
    ctx.strokeStyle = 'rgba(40,22,14,.6)'; ctx.lineWidth = .8; ctx.stroke();
  }
  let flameTex = null;
  function flames() {
    if (flameTex) return flameTex; flameTex = [];
    for (let f = 0; f < 8; f++) {
      const c = mk(64, 80), g = c.getContext('2d'), t = f / 8 * TAU; let r = g.createRadialGradient(32, 58, 2, 32, 58, 22); r.addColorStop(0, 'rgba(255,150,40,.55)'); r.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = r; g.fillRect(0, 30, 64, 50);
      for (const [dx, k, o] of [[-9, .6, 1.7], [10, .52, 3.4], [0, .95, 0]]) for (const [a, b, q] of [['rgba(214,62,20,.9)', 'rgba(150,34,20,0)', 1], ['rgba(255,150,40,.95)', 'rgba(240,96,24,.1)', .72], ['rgba(255,240,170,1)', 'rgba(255,196,70,.2)', .42]]) {
        const w = 11 * k * q, h = 56 * k * q * (1 + .16 * Math.sin(t + o)), s = Math.sin(t + o + q) * 5 * k, y = 70, x = 32 + dx; r = g.createLinearGradient(0, y, 0, y - h); r.addColorStop(.25, a); r.addColorStop(1, b);
        g.fillStyle = r; g.beginPath(); g.moveTo(x - w * .6, y); g.bezierCurveTo(x - w * 1.5, y - h * .35, x - w * .2 + s, y - h * .55, x + s * 1.4, y - h); g.bezierCurveTo(x + w * .3 + s, y - h * .6, x + w * 1.6, y - h * .35, x + w * .6, y); g.quadraticCurveTo(x, y + 4 * k, x - w * .6, y); g.fill();
      }
      flameTex.push(c);
    }
    return flameTex;
  }
  let animT = 0;
  function sails(x, y, p, a) { const o = millOff(); if (o) for (const f of o) { ctx.save(); attempt(() => root.ART_BUILDINGS.sails(ctx, x + f[0], y + f[1], a, colorOf(p), ageOf(p))); ctx.restore(); } }
  function fete(it, live) { // the World's Fair stands open: rockets, and light rising from the glass
    if (Math.random() < live * 14) part({ k: 2, x: it.x + R(-150, 150), y: it.y + R(60, 170), h: R(10, 60), vx: R(-4, 4), vy: 0, vh: R(9, 20), g: 0, life: R(1.6, 3), s: R(1.8, 3.2), c: ['#ffd76a', '#ff9a4a', '#fff2c0'][Math.random() * 3 | 0], a: 1, w: R(0, .5) });
    if (Math.random() < live * .9) { const x = it.x + R(-150, 150), h = R(110, 190), c = ['#ff6a5a', '#7ad0ff', '#ffe06a', '#b48cff', '#8ef08a'][Math.random() * 5 | 0]; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, v = R(34, 52); part({ k: 2, x, y: it.y + 40, h, vx: Math.cos(a) * v, vy: 0, vh: Math.sin(a) * v + 14, g: 34, life: R(.9, 1.5), s: R(1.5, 2.6), c: i % 5 ? c : '#fff6d0', a: 1 }); } }
  }
  function buildingLife(it, live) {
    const b = it.e, fx = fxOf(artOf(b)), col = colorOf(b.p), room = parts.length < 420, dir = b.flip ? -1 : 1;
    if (b.done) {
      if (b.t === 'tc' && sim.peace?.council && root.ART_COUNCIL && root.PEACE.town(sim, b.p) === b)
        root.ART_COUNCIL.centre(ctx, it.x, it.y, sim.peace.council, b.p, col);
      if (b.t === 'mill') sails(it.x, it.y, b.p, animT * .8 + hash(b.id, 5) * 6);
      if (fx.flag) for (const f of fx.flag) banner(it.x + f[0], it.y + f[1], col, now / 1000 + hash(b.id, 3) * 9, dir * (b.sz > 3 ? 19 : 15), b.sz > 3 ? 11 : 9);
      if (b.stage && b.t !== 'watergarden') birds(it.x, it.y + b.sz * 14 - (b.t === 'cathedral' && b.stage > 2 ? 130 : 84), b.id, b.stage + 1, b.t === 'harbour');
      if (b.t === 'fair' && b.openT != null && room) fete(it, live);
      // Smoke is drawn later in world space. The wind still blows the same way.
      if (fx.smoke && room && !(D.BUILDINGS[b.t].desks && !(b.gar && b.gar.length))) for (const f of fx.smoke) if (Math.random() < live * 1.7) part({ k: 1, x: it.x + dir * f[0], y: it.y, h: -f[1], vx: R(4, 10), vy: 0, vh: R(13, 20), g: 0, life: R(2, 3.4), s: R(3, 4.6), c: SMOKE[0], a: .42 });
    }
    const q = b.hp / maxHp(b); if (!b.done || q > .6) return;
    const n = Math.min(1 + b.sz * 2, 1 + Math.floor((.6 - q) * 14)), s = it.s, F = flames();
    for (let i = 0; i < n; i++) {
      let lx = .5, ly = .6; for (let k = 0; k < 6; k++) { lx = .2 + hash(b.id * 7 + i, k * 2 + 11) * .6; ly = .3 + hash(b.id * 7 + i, k * 2 + 12) * .5; if (solid(it, it.x - s.ax + lx * s.w, it.y - s.ay + ly * s.h)) break; }
      const X = it.x - s.ax + lx * s.w, Y = it.y - s.ay + ly * s.h, z = (.4 + hash(b.id, i) * .35) * (1.3 - q) * (b.sz > 1 ? 1 : .6);
      ctx.drawImage(F[Math.floor(now / 80 + i * 3) % 8], X - 32 * z, Y - 70 * z, 64 * z, 80 * z);
      if (room && Math.random() < live * 3) part({ k: 1, x: b.flip ? 2 * it.x - X : X, y: it.y, h: it.y - Y + 22 * z, vx: R(6, 14), vy: 0, vh: R(20, 34), g: 0, life: R(1.6, 3), s: R(4, 7), c: BLACK[i & 1], a: .5 });
    }
  }

  /* ---------- projectiles ---------- */
  let projSeen = new Map();
  function drawProj() {
    const seen = new Map();
    for (const p of sim.proj || []) {
      let r = projSeen.get(p); if (!r) { r = { a: Math.max(0, p.t - .05), b: p.t, k: sim.tick, z: p.k === 'ball' ? (p.h ? 34 : 17) : p.k === 'bullet' ? 19 : p.h ? 62 : p.k === 'rock' ? 26 : 16 }; }
      else if (r.k !== sim.tick) { r.a = r.b; r.b = p.t; r.k = sim.tick; }
      seen.set(p, r);
      const rock = p.k === 'rock', gun = p.k === 'ball' || p.k === 'bullet', dist = p.dist || Math.hypot(p.tx - p.sx, p.ty - p.sy), H = rock ? 20 + dist * 11 : gun ? (p.k === 'ball' ? dist * 1.6 : 0) : 3 + dist * 4.2;
      const at = t => { const x = lerp(p.sx, p.tx, t), y = lerp(p.sy, p.ty, t); return [isoX(x, y), isoY(x, y) - lerp(r.z, 9, t) - Math.sin(Math.PI * t) * H, x, y]; };
      const t = clamp(lerp(r.a, r.b, alpha), 0, 1), A = at(t); if (fogAt(A[2], A[3]) < 2 || A[0] < vx0 - 30 || A[0] > vx1 + 30 || A[1] < vy0 - 30 || A[1] > vy1 + 30) continue;
      const gy = isoY(A[2], A[3]); ctx.fillStyle = 'rgba(34,14,30,.25)';
      if (rock) {
        ctx.beginPath(); ctx.ellipse(A[0] + 3, gy, 6, 2.6, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(A[0], A[1]); ctx.rotate(t * 9); ctx.fillStyle = '#8b8378'; ctx.strokeStyle = 'rgba(40,22,14,.8)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, q = 5 + (i % 3) * .8; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,240,210,.35)'; ctx.beginPath(); ctx.arc(-1.4, -1.4, 2.3, 0, TAU); ctx.fill(); ctx.restore();
      } else if (gun) { // iron shot and musket balls: a dark ball, or a spark, with a pale streak behind
        const ball = p.k === 'ball', B = at(Math.max(0, t - (ball ? .1 : .16))), n = ball ? 3.6 : 1.5; if (ball) { ctx.beginPath(); ctx.ellipse(A[0] + 2, gy, 4.4, 1.9, 0, 0, TAU); ctx.fill(); }
        const q = ctx.createLinearGradient(B[0], B[1], A[0], A[1]); q.addColorStop(0, 'rgba(255,244,214,0)'); q.addColorStop(1, ball ? 'rgba(255,244,214,.5)' : 'rgba(255,236,170,.9)'); ctx.strokeStyle = q; ctx.lineWidth = ball ? 4 : 1.8; ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(A[0], A[1]); ctx.stroke();
        ctx.fillStyle = ball ? '#34343e' : '#fff3c4'; ctx.beginPath(); ctx.arc(A[0], A[1], n, 0, TAU); ctx.fill(); if (ball) { ctx.strokeStyle = 'rgba(20,14,18,.9)'; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = 'rgba(230,236,250,.6)'; ctx.beginPath(); ctx.arc(A[0] - 1.1, A[1] - 1.2, 1.1, 0, TAU); ctx.fill(); }
      } else {
        ctx.fillRect(A[0] - 4, gy, 8, 1); const B = at(t + .02), a = Math.atan2(B[1] - A[1], B[0] - A[0]), L = p.k === 'javelin' ? 11 : 8;
        ctx.save(); ctx.translate(A[0], A[1]); ctx.rotate(a); ctx.strokeStyle = 'rgba(40,22,14,.9)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(L - 2, 0); ctx.stroke(); ctx.strokeStyle = '#d6b27a'; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.fillStyle = '#dfe4ea'; ctx.beginPath(); ctx.moveTo(L + 2, 0); ctx.lineTo(L - 3, -2); ctx.lineTo(L - 3, 2); ctx.fill();
        if (p.k !== 'javelin') { ctx.fillStyle = '#f1e6cf'; ctx.beginPath(); ctx.moveTo(-L - 1, -2); ctx.lineTo(-L + 4, 0); ctx.lineTo(-L - 1, 2); ctx.fill(); } ctx.restore();
      }
    }
    projSeen = seen;
  }

  /* ---------- fog ---------- */
  // Tile values are eased and uploaded five times a second; between those steps two small
  // canvases are cross-faded, which costs a pair of 100 pixel blits.
  let fogC = null, fogA, fogB, fogI, fogV, fogAcc = 0, fogK = 1, inside = false, litSet = new Set(), litSum = -1;
  const lit = (cx, cy) => sim.revealed || !sim.fog || litSet.has(cx * 1000 + cy);
  function fogStep(live) {
    const W = sim.W, N = W + 2; let first = false;
    if (!fogC) {
      fogC = mk(N, N); fogA = mk(N, N); fogB = mk(N, N); fogV = new Float32Array(W * W); fogI = fogB.getContext('2d').createImageData(N, N); litSum = -1; first = true; const d = fogI.data;
      for (let i = 0; i < N * N; i++) { d[i * 4] = DR; d[i * 4 + 1] = DG; d[i * 4 + 2] = DB; d[i * 4 + 3] = 255; }
    }
    fogAcc += live; const T = .2;
    if (first || fogAcc >= T) {
      const f = sim.fog, rev = sim.revealed || !f, d = fogI.data; fogAcc = first ? 0 : fogAcc % T; let moved = first, sum = 0;
      for (let i = 0; i < W * W; i++) { const q = rev ? 2 : f[i], t = q === 2 ? 0 : q === 1 ? 112 : 255, v = fogV[i]; if (q) sum++; if (v !== t) { moved = true; fogV[i] = first || Math.abs(t - v) < 8 ? t : v + (t - v) * .7; } }
      if (moved) {
        const o = fogA; fogA = fogB; fogB = o; fogK = 0;
        for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
          const i = y * W + x, c = fogV[i], a = x ? fogV[i - 1] : c, b = x < W - 1 ? fogV[i + 1] : c, e = y ? fogV[i - W] : c, g = y < W - 1 ? fogV[i + W] : c;
          d[((y + 1) * N + x + 1) * 4 + 3] = c * .4 + (a + b + e + g) * .15;
        }
        fogB.getContext('2d').putImageData(fogI, 0, 0); if (first) fogA.getContext('2d').putImageData(fogI, 0, 0);
      }
      if (!rev && sum !== litSum) { // ground chunks near explored land; the rest is neither built nor drawn
        litSum = sum; litSet = new Set();
        for (let y = 0; y < W; y += 2) for (let x = 0; x < W; x += 2) if (f[y * W + x] || (x + 1 < W && y + 1 < W && f[(y + 1) * W + x + 1])) { const X = isoX(x + 1, y + 1), Y = isoY(x + 1, y + 1); for (const a of [-170, 170]) for (const b of [-130, 130]) litSet.add(Math.floor((X + a) / CH) * 1000 + Math.floor((Y + b) / CH)); }
      }
    }
    if (fogK < 1) {
      fogK = first ? 1 : Math.min(1, fogK + live / T); const g = fogC.getContext('2d'); g.globalCompositeOperation = 'copy'; g.globalAlpha = 1 - fogK; g.drawImage(fogA, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = fogK; g.drawImage(fogB, 0, 0);
    }
  }
  function drawFog() {
    if (inside && (sim.revealed || !sim.fog)) return; const W = sim.W;
    isoTransform(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; ctx.drawImage(fogC, -1, -1); if (inside) return;
    // everything past the border ring stays dark, however tall the trees at the edge are
    ctx.fillStyle = DARK; const B = 40; ctx.fillRect(-B, -B, W + 2 * B, B - .98); ctx.fillRect(-B, W + .98, W + 2 * B, B); ctx.fillRect(-B, -1, B - .98, W + 2); ctx.fillRect(W + .98, -1, B, W + 2);
  }

  /* ---------- the frame ---------- */
  const items = []; let nItems = 0, farms = [], decks = [], order = [], blooms = new Set();
  function add(k, e, s, x, y, d) {
    let it = items[nItems]; if (!it) it = items[nItems] = {}; nItems++;
    it.k = k; it.e = e; it.s = s; it.x = x; it.y = y; it.d = d; it.cov = false; return it;
  }
  const inView = (s, x, y) => x - s.ax < vx1 && x - s.ax + s.w > vx0 && y - s.ay < vy1 && y - s.ay + s.h > vy0;
  function folkSprite(o) { const A = root.ART_UNITS, F = root.FOLK, n = frames(o.st); return A && attempt(() => A.get('villager', F.LOOKS[o.look], o.age, o.f, o.st, Math.floor((animT + o.look * .13) * (o.st === 'walk' ? 6.4 / o.k : 2)) % n, { v: o.look })); }
  function collect(live) {
    nItems = 0; farms.length = decks.length = 0; const rev = sim.revealed || !sim.fog, W = sim.W;
    blooms = new Set(sim.peace ? sim.blds.filter(b => b.t === 'watergarden' && b.stage > 3).map(b => b.p) : []);
    for (const b of sim.blds) {
      if (b.p !== ME && !rev && !sim.saw(b)) continue; if (b.t === 'harbour' && b.stage) sea(b); else if (b.t === 'dock' && b.done) packet(b); else if (b.t === 'station' && b.done && b.folk >= 2 && fogAt(b.x + 1, b.y + 3) === 2) platform(b);
      const X = isoX(b.x, b.y), Y = isoY(b.x, b.y), r = b.sz * TW + 40;
      if (X + r < vx0 || X - r > vx1 || Y + b.sz * 32 + 20 < vy0 || Y - 260 > vy1) continue;
      const s = bldSprite(b); if (!inView(s, X, Y)) continue;
      if (D.BUILDINGS[b.t].walk) farms.push({ k: 'b', e: b, s, x: X, y: Y }); else add('b', b, s, X, Y, b.x + b.y + b.sz);
    }
    for (const n of sim.nodes) {
      const an = animal(n), x = an ? ux(n) : n.x + .5, y = an ? uy(n) : n.y + .5, X = isoX(x, y), Y = isoY(x, y);
      if (X < vx0 - 70 || X > vx1 + 70 || Y < vy0 - 30 || Y > vy1 + 130) continue;
      if (!rev) { const f = sim.fog[(y | 0) * W + (x | 0)]; if (!f || (an && f < 2)) continue; }
      add('r', n, nodeSprite(n), X, Y, x + y);
    }
    for (const b of fairs()) for (const [i, j] of [[2, 6], [6, 2]]) { const x = b.x + i, y = b.y + j, X = isoX(x, y), Y = isoY(x, y); if (X > vx0 - 100 && X < vx1 + 100 && Y > vy0 - 60 && Y < vy1 + 130) add('s', { id: -b.id * 2 - (i > j), t: 'tables', x, y }, siteSprite({ t: 'tables' }), X, Y, x + y - 1.2); }
    for (const e of sim.sites || []) {
      if (!rev && !sim.saw(e) && fogAt(e.x, e.y) < 2) continue; const X = isoX(e.x, e.y), Y = isoY(e.x, e.y);
      if (X < vx0 - 90 || X > vx1 + 90 || Y < vy0 - 60 || Y > vy1 + 130) continue;
      if (e.box) { const s = root.ART_BUILDINGS && attempt(() => root.ART_BUILDINGS.bridge(e.ax, e.box[2] - e.box[0], e.box[3] - e.box[1], e.done ? 1 : e.prog || 0)); if (s) decks.push({ e, s, x: isoX(e.box[0], e.box[1]), y: isoY(e.box[0], e.box[1]) }); continue; }
      add('s', e, siteSprite(e), X, Y, e.x + e.y);
    }
    for (const u of sim.units) {
      if (u.t === 'train') { addTrain(u, live); continue; }
      const x = ux(u), y = uy(u), X = isoX(x, y), Y = isoY(x, y); if (X < vx0 - 60 || X > vx1 + 60 || Y < vy0 - 20 || Y > vy1 + 80) continue;
      if (u.p !== ME && !rev && sim.fog[(y | 0) * W + (x | 0)] < 2) continue;
      add('u', u, unitSprite(u), X, Y, x + y);
    }
    if (sim.peace && root.FOLK) for (const o of root.FOLK.update(sim, live * ((G() && G().speed) || 1), (x, y) => rev || sim.fog[(y | 0) * W + (x | 0)] === 2)) {
      const X = isoX(o.x, o.y), Y = isoY(o.x, o.y); if (X < vx0 - 30 || X > vx1 + 30 || Y < vy0 - 10 || Y > vy1 + 50 || (!rev && sim.fog[(o.y | 0) * W + (o.x | 0)] < 2)) continue; const s = folkSprite(o); if (s) add('f', o, s, X, Y, o.x + o.y);
    }
    if (sim.peace && root.ART_VOYAGES) finds(live, rev);
    if (sim.roadV && root.ART_BUILDINGS && root.ART_BUILDINGS.street) for (const e of posts) {
      const X = isoX(e.x, e.y), Y = isoY(e.x, e.y); if (X < vx0 - 60 || X > vx1 + 60 || Y < vy0 - 30 || Y > vy1 + 60 || ageOf(e.p) < 2 || (e.p !== ME && fogAt(e.x, e.y) < 1)) continue; const s = attempt(() => root.ART_BUILDINGS.street(!!sky.look && sky.look.roof > .5)); if (s) add('w', e, s, X, Y, e.x + e.y);
    }
    order.length = nItems; for (let i = 0; i < nItems; i++) order[i] = items[i];
    order.sort((a, b) => a.d - b.d || a.e.id - b.e.id);
  }
  function draw(al, t, s) {
    if (s && s !== sim) setSim(s);
    now = t == null ? performance.now() : t; if (last) adapt(now - last); dt = last ? clamp((now - last) / 1000, 0, .1) : .016; last = now; frame++;
    if (frame % 30 === 1 || Q.q !== V.quality || vw !== cv.clientWidth || vh !== cv.clientHeight) resize();
    if (!sim) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = DARK; ctx.fillRect(0, 0, cv.width, cv.height); return; }
    if (painted !== sim.terr) groundChanged();
    alpha = clamp(al == null ? 1 : al, 0, 1); simT = (sim.tick + alpha) * .05;
    const g = G(), live = g && g.paused && !sim.film ? 0 : dt; animT += live;
    prune(); moveCamera(); if (seasonal !== V.sky.seasons) { if (seasonal != null) chunks.clear(); seasonal = V.sky.seasons; } sky = root.SKY ? root.SKY.at(sim, sim.film ? Object.assign({}, V.sky, { weather: false }) : V.sky) : CALM; V.now = sky; lookKey = sky.look ? sky.look.key : ''; spare = 5;
    S = cam.z * dpr; shake *= Math.exp(-dt * 7); if (shake < .15) shake = 0;
    OX = Math.round(cv.width / 2 - isoX(cam.x, cam.y) * S + (shake && Math.sin(now * .09) * shake * dpr)); OY = Math.round(cv.height / 2 - isoY(cam.x, cam.y) * S + (shake && Math.cos(now * .11) * shake * dpr));
    vx0 = -OX / S; vy0 = -OY / S; vx1 = (cv.width - OX) / S; vy1 = (cv.height - OY) / S;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; 
    fogStep(dt); inside = [[0, 0], [vw, 0], [0, vh], [vw, vh]].every(c => { const w = toWorld(c[0], c[1]); return w.x > 1 && w.y > 1 && w.x < sim.W - 1 && w.y < sim.W - 1; });
    ctx.fillStyle = DARK; ctx.fillRect(0, 0, cv.width, cv.height);
    drawGround(); collect(live);
    const base = () => ctx.setTransform(S, 0, 0, S, OX, OY); base(); ctx.lineJoin = 'round'; drawRoads(); drawRails();
    for (const f of farms) putB(f); for (const f of decks) put(f.s, f.x, f.y); // people walk on a bridge, so it lies under them
    drawDecals(live); drawShadows();
    hover();
    const selSet = new Set(V.sel);
    for (const id of V.sel) { const e = sim.ents.get(id); if (e && (e.k !== 'u' || e.p === ME || fogAt(e.x, e.y) === 2)) ring(e, ringCol(e), 1.7); }
    if (hov && !selSet.has(hov.id) && !V.mode) { ctx.globalAlpha = .55; ring(hov, ringCol(hov), 1.2); ctx.globalAlpha = 1; }
    drawSpells(); drawRally(); drawMarks();
    // which units stand behind a building?
    const bigs = []; for (const it of order) if (it.k === 'b' && !D.BUILDINGS[it.e.t].wall) bigs.push(it);
    let cov = 0;
    if (bigs.length) for (const it of order) if (it.k === 'u') for (const b of bigs) if (b.d > it.d && it.x > b.x - b.s.ax && it.x < b.x - b.s.ax + b.s.w && it.y - 12 > b.y - b.s.ay && solid(b, it.x, it.y - 12)) { it.cov = true; cov++; break; }
    
    for (let i = 0; i < order.length; i++) { // trees hide people too; only those just in front matter
      const it = order[i]; if (it.k !== 'u' || it.cov) continue;
      for (let j = i + 1; j < order.length && order[j].d < it.d + 4; j++) { const t = order[j]; if (t.e.t !== 'tree' || Math.abs(t.x - it.x) >= 30) continue; if (solid(t, it.x, it.y - 12)) { it.cov = true; cov++; break; } }
    }
    for (const it of order) { if (it.k === 'w' && it.e.a < 1) { ctx.globalAlpha = Math.max(0, it.e.a); put(it.s, it.x, it.y); ctx.globalAlpha = 1; continue; } if (it.k === 'f') {
      const s = it.s, k = it.e.k; ctx.globalAlpha = Math.min(1, it.e.a);
      ctx.drawImage(s.c, it.x - s.ax * k, it.y - s.ay * k, s.w * k, s.h * k);
      if (it.e.pennant) {
        ctx.strokeStyle = '#6f4828'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(it.x + 5, it.y - 9); ctx.lineTo(it.x + 5, it.y - 33); ctx.stroke();
        banner(it.x + 5, it.y - 33, it.e.pennant, animT, 10, 6);
      }
      ctx.globalAlpha = 1; continue;
    } if (it.k === 'b') putB(it, live); else put(it.s, it.x, it.y); if (it.k === 's') siteLife(it, live); }
    if (cov) { ctx.globalAlpha = .42; for (const it of order) if (it.cov) put(it.s, it.x, it.y); ctx.globalAlpha = 1; }
    festLife(live); rockets(live); drawProj(); drawAbove(); drawParts(live);
    const AS = root.ART_SKY; if (AS && root.SKY) {
      const E = { k: sky, sim, W: cv.width, H: cv.height, S, OX, OY, dpr, t: animT, q: V.quality, x0: vx0, y0: vy0, x1: vx1, y1: vy1 };
      lights(); attempt(() => AS.weather(ctx, E)); attempt(() => AS.light(ctx, E, lamps, V.sky.weather)); if (sky.dark > 0) attempt(() => AS.glow(ctx, E, order)); base(); drawLate(); attempt(() => AS.sparks(ctx, E));
    } else drawLate();
    drawFog(); base();
    if (hpSeen.size > 900) for (const k of hpSeen.keys()) if (!sim.ents.has(k)) hpSeen.delete(k);
    if (!(g && g.demo) && !sim.film) { // the town behind the opening screen and the film of its story are pictures, without bars
      for (const it of farms) bar(it, selSet.has(it.e.id) || hov === it.e || !it.e.done);
      for (const it of order) if (it.k === 'u' || it.k === 'b') bar(it, it.e.t === 'hero' || selSet.has(it.e.id) || hov === it.e || (it.k === 'b' && (!it.e.done || it.e.step != null) && it.e.p === ME));
    }
    for (const it of order) if (it.k === 'b' && it.e.gar) badge(it);
    if (floats.length) drawFloats();
    ghost(); base();
    if (drag && drag.box) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); const x = Math.min(drag.x0, drag.x1), y = Math.min(drag.y0, drag.y1), w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0);
      ctx.fillStyle = 'rgba(241,230,207,.10)'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(30,12,16,.7)'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h); ctx.strokeStyle = '#f1e6cf'; ctx.lineWidth = 1.2; ctx.strokeRect(x, y, w, h);
    }
    if (mini && now - miniDrawn > 195) { miniDrawn = now; drawMini(); }
    warm();
  }
  function prune() { let bad = false; for (const id of V.sel) if (!sim.ents.has(id)) { bad = true; break; } if (bad) select(V.sel.filter(id => sim.ents.has(id))); }

  function drawRally() {
    for (const id of V.sel) {
      const b = sim.ents.get(id); if (!b || b.k !== 'b' || b.p !== ME || !b.rally) continue;
      let r = b.rally; const e = r.id && sim.ents.get(r.id); if (e) r = entPos(e);
      const c = entPos(b), x0 = isoX(c.x, c.y), y0 = isoY(c.x, c.y), x1 = isoX(r.x, r.y), y1 = isoY(r.x, r.y);
      ctx.setLineDash([7, 6]); ctx.lineDashOffset = -now / 60; ctx.strokeStyle = 'rgba(30,12,16,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = '#f1e6cf'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(34,14,30,.3)'; ctx.beginPath(); ctx.ellipse(x1 + 3, y1, 7, 3, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#4a2a18'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1, y1 - 30); ctx.stroke(); banner(x1, y1 - 30, colorOf(ME), now / 1000, 16, 10);
    }
  }

  /* ---------- roads ---------- */
  let roads = [], posts = [], roadKey = null, roadSim = null;
  const roadMask = (at, x, y) => root.ART_ROADS.DIR.reduce((m, d, i) => m | (at(x + d[0], y + d[1]) ? 1 << i : 0), 0);
  function drawRoads() {
    if (!sim.roadV || !root.ART_ROADS) return; const W = sim.W, R = sim.road, A = root.ART_ROADS;
    if (roadKey !== sim.roadV || roadSim !== sim) { roadKey = sim.roadV; roadSim = sim; roads = []; for (let i = 0; i < R.length; i++) if (R[i]) { const x = i % W, y = (i - x) / W, v = R[i]; roads.push({ x, y, p: v - 1, X: isoX(x, y), Y: isoY(x, y), m: roadMask((a, b) => a >= 0 && b >= 0 && a < W && b < W && R[b * W + a] === v, x, y) }); }
      posts = []; const on = (x, y) => x >= 0 && y >= 0 && x < W && y < W && R[y * W + x]; for (const r of roads) { const { x, y } = r, a = !on(x - 1, y) && on(x, y - 1) && on(x, y + 1) && y % 5 === 2, b = !on(x, y - 1) && on(x - 1, y) && on(x + 1, y) && x % 5 === 2; if (a || b) posts.push({ id: -1e6 - posts.length, t: 'lamp', p: r.p, x: x + (a ? .08 : .5), y: y + (a ? .5 : .08) }); } // lantern posts along the far side of a street, where they hide nobody
    }
    const rev = sim.revealed || !sim.fog; for (const r of roads) if (r.X > vx0 - 50 && r.X < vx1 + 50 && r.Y > vy0 - 50 && r.Y < vy1 + 20 && (rev || r.p === ME || sim.fog[r.y * W + r.x])) put(A.get(r.m, A.look(ageOf(r.p))), r.X, r.Y);
  }
  let rails = [], railKey = null, railSim = null;
  function drawRails() {
    const A = root.ART_RAILS, J = root.RAILS, W = sim.W; if (!sim.railV || !A || !J) return;
    if (railKey !== sim.railV || railSim !== sim) { railKey = sim.railV; railSim = sim; rails = []; for (let i = 0; i < W * W; i++) if (sim.rail[i]) { const x = i % W, y = (i - x) / W; rails.push({ i, p: sim.rail[i] - 1, X: isoX(x, y), Y: isoY(x, y), m: root.ART_ROADS.DIR.reduce((m, d, n) => m | (J.joined(sim, x, y, d[0], d[1]) ? 1 << n : 0), 0) }); } }
    const rev = sim.revealed || !sim.fog; for (const r of rails) if (r.X > vx0 - 50 && r.X < vx1 + 50 && r.Y > vy0 - 50 && r.Y < vy1 + 20 && (rev || r.p === ME || sim.fog[r.i])) put(A.get(r.m), r.X, r.Y);
  }
  let lineKey = '', lineOn = [];
  function railGhost() { // the stretch of track being drawn, and which stations trains can leave
    const J = root.RAILS, A = root.ART_RAILS, W = sim.W, DIR = root.ART_ROADS.DIR, k = [sim.railV, sim.blds.length, sim.tick / 20 | 0].join(); if (k !== lineKey) { lineKey = k; lineOn = J.stations(sim, ME).map(b => [b, J.linked(sim, b).length]); }
    for (const [b, n] of lineOn) { diamond(b.x, b.y, b.sz, 1); ctx.strokeStyle = n ? 'rgba(168,224,106,.85)' : 'rgba(255,214,110,.95)'; ctx.setLineDash(n ? [] : [6, 5]); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); }
    if (!mouse.in && !drag) return; const at = tileAt(mouse.x, mouse.y), a = drag && drag.road ? drag.road : at, q = J.sketch(sim, ME, a.x, a.y, at.x, at.y), off = q.off && drag && drag.road, set = new Set(q.lay.map(t => t[1] * W + t[0])), on = (x, y) => set.has(y * W + x) || sim.rail[y * W + x] === ME + 1;
    for (const [x, y] of q.all) { const ok = set.has(y * W + x), has = sim.rail[y * W + x]; if (ok && !has) { const s = A.get(DIR.reduce((m, d, n) => m | (on(x + d[0], y + d[1]) && !(d[0] && d[1] && (on(x + d[0], y) || on(x, y + d[1]))) ? 1 << n : 0), 0)); ctx.globalAlpha = .8; ctx.drawImage(s.c, isoX(x, y) - s.ax, isoY(x, y) - s.ay, s.w, s.h); ctx.globalAlpha = 1; } diamond(x, y, 1, -.06); ctx.fillStyle = off ? 'rgba(232,92,54,.5)' : ok || has ? 'rgba(126,214,84,.22)' : 'rgba(232,52,34,.5)'; ctx.fill(); }
    const n = q.lay.length, c = J.cost(n), low = !q.off && sim.missing(ME, c); caption(off ? 'Takes up this track' : q.off ? 'Drag along track to take it up' : !n ? 'Track cannot go here' : `${c.w} wood, ${c.g} gold${low ? ': more than you have' : ''}`, at.x + .5, at.y + 1, !off && n > 0 && !q.off && !low);
  }
  const tileAt = (sx, sy) => { const w = toWorld(sx, sy); return { x: clamp(Math.floor(w.x), 0, sim.W - 1), y: clamp(Math.floor(w.y), 0, sim.W - 1) }; };
  let homeKey = '', homeOn = [];
  function roadGhost() { // the stretch being drawn, and which homes have a road that leads somewhere
    const H = root.HOMES, k = [sim.roadV, sim.blds.length, sim.tick / 20 | 0].join(); if (!H) return;
    if (k !== homeKey) { homeKey = k; const on = H.linked(sim, ME); homeOn = H.homes(sim, ME).map(b => [b, H.beside(sim, b, on) === 2]); }
    for (const [b, ok] of homeOn) { diamond(b.x, b.y, b.sz, .05); ctx.strokeStyle = ok ? 'rgba(168,224,106,.8)' : 'rgba(255,214,110,.95)'; ctx.setLineDash(ok ? [] : [6, 5]); ctx.lineWidth = 1.8; ctx.stroke(); ctx.setLineDash([]); }
    if (!mouse.in && !drag) return; const at = tileAt(mouse.x, mouse.y), a = drag && drag.road ? drag.road : at, q = H.sketch(sim, ME, a.x, a.y, at.x, at.y), off = q.off && drag && drag.road, set = new Set(q.lay.map(t => t[1] * 4096 + t[0])), A = root.ART_ROADS;
    for (const [x, y] of q.all) { const ok = set.has(y * 4096 + x), has = sim.road[y * sim.W + x]; if (ok && !off && !has) { ctx.globalAlpha = .75; const s = A.get(roadMask((u, v) => set.has(v * 4096 + u) || (sim.road[v * sim.W + u] === ME + 1), x, y), A.look(ageOf(ME))); ctx.drawImage(s.c, isoX(x, y) - s.ax, isoY(x, y) - s.ay, s.w, s.h); ctx.globalAlpha = 1; } diamond(x, y, 1, -.06); ctx.fillStyle = off ? 'rgba(232,92,54,.5)' : ok || has ? 'rgba(126,214,84,.22)' : 'rgba(232,52,34,.5)'; ctx.fill(); }
    const n = q.lay.length; caption(off ? 'Takes up this road' : q.off ? 'Drag along a road to take it up' : n ? `${n * D.ROAD.cost.w} wood` : 'A road cannot go here', at.x + .5, at.y + 1, !off && n > 0 && !q.off);
  }
  function caption(s, wx, wy, good) { // a line of text under a place on the map
    const u = 1 / Math.min(1, cam.z), x = isoX(wx, wy), y = isoY(wx, wy) + 20 * u;
    ctx.font = '700 ' + 15 * u + 'px "Alegreya Sans", "Gill Sans", "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(30,12,18,.9)'; ctx.lineWidth = 4 * u; ctx.strokeText(s, x, y); ctx.fillStyle = good ? '#ffe07a' : '#f1e6cf'; ctx.fillText(s, x, y);
  }
  function roadTo(sx, sy) { const a = drag.road, b = tileAt(sx, sy); drag = null; if (typeof cmd({ c: V.mode && V.mode.m === 'rail' ? 'rail' : 'road', x: a.x, y: a.y, x2: b.x, y2: b.y }) !== 'string') snd('place'); } // the pen stays in hand for the next stretch

  /* ---------- landscaping ---------- */
  function startPen(p) {
    const m = V.mode, start = tileAt(p.x, p.y);
    if (m.m !== 'land') return start;
    const a = { ...start, sx: p.x, sy: p.y };
    if (m.a === 'clear' || (m.a === 'move' && !m.from)) {
      // Let the player touch a tree's crown as well as the foot of its trunk.
      const n = root.LAND.tree(sim, start.y * sim.W + start.x) || pick(p.x, p.y);
      if (n?.t === 'tree' && (sim.revealed || fogAt(n.x, n.y))) { a.x = n.x; a.y = n.y; a.id = n.id; }
    }
    return a;
  }
  function penTo(sx, sy) {
    const m = V.mode;
    if (!m) { drag = null; return; }
    if (m.m !== 'land') return roadTo(sx, sy);
    const a = drag.road, tap = Math.hypot(a.sx - sx, a.sy - sy) < 8, end = tap ? a : tileAt(sx, sy);
    drag = null; m.plan = m.order = null;
    if (m.a === 'move') {
      if (m.from && sim.nodeAt[m.from.y * sim.W + m.from.x] !== m.from.id) m.from = null;
      if (!m.from) {
        if (!a.id) return V.say('Choose a tree to move', 'error');
        m.from = { x: a.x, y: a.y, id: a.id };
        if (tap) return;
      } else if (end.x === m.from.x && end.y === m.from.y) { m.from = null; return; }
    }
    const b = m.from || a;
    m.order = { c: 'land', a: m.a, x: b.x, y: b.y, x2: end.x, y2: end.y, id: b.id };
    m.plan = root.LAND.plan(sim, ME, m.order);
    if (m.plan.expected) m.order.expected = m.plan.expected;
    snd(m.plan.no ? 'error' : 'click');
  }
  function landGhost(m) {
    const W = sim.W, a = m.a, begin = drag?.road, o = !begin && m.order;
    if (m.from) { const n = sim.ents.get(m.from.id); if (n) ring(n, GOLD, 3); }
    if (!begin && !o && !mouse.in) return;
    const at = o ? { x: o.x2, y: o.y2 } : tileAt(mouse.x, mouse.y);
    if (a === 'move' && !m.from && !begin) {
      const n = root.LAND.tree(sim, at.y * W + at.x) || pick(mouse.x, mouse.y);
      if (n?.t === 'tree' && (sim.revealed || fogAt(n.x, n.y))) ring(n, GOLD, 3);
      return;
    }
    const b = a === 'move' ? at : begin || o || at, x = Math.min(b.x, at.x), y = Math.min(b.y, at.y);
    const w = Math.abs(b.x - at.x) + 1, h = Math.abs(b.y - at.y) + 1;
    const bad = w * h > D.LANDSCAPE.max || (o && m.plan.no), wet = a === 'dig';
    const col = bad ? RED : wet ? '#72e5ff' : a === 'fill' || a === 'clear' ? GOLD : GO;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineWidth = 2;
    if (w * h <= D.LANDSCAPE.max) {
      const tiles = [];
      if (o && !bad) tiles.push(...m.plan.tiles);
      else for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) tiles.push(j * W + i);
      for (const i of tiles) {
        const u = i % W, v = i / W | 0;
        diamond(u, v, 1, -.02); ctx.fillStyle = wet && !bad ? '#1e97bf' : col; ctx.globalAlpha = wet ? .64 : .35; ctx.fill();
        ctx.strokeStyle = col; ctx.globalAlpha = .7; ctx.stroke();
      }
      if (!bad) for (const i of tiles) {
        const u = i % W, v = i / W | 0, X = isoX(u + .5, v + .5), Y = isoY(u + .5, v + .5);
        if (a === 'plant' || a === 'move') {
          const source = a === 'move' && sim.ents.get((m.from || begin)?.id);
          const n = nodeArt(source || { t: 'tree', k: 'r', x: u, y: v, n: D.NODES.tree.amt, max: D.NODES.tree.amt });
          ctx.globalAlpha = .72; ctx.drawImage(n.c, X - n.ax, Y - n.ay, n.w, n.h);
        } else if (a === 'clear' && root.LAND.tree(sim, i)) {
          ctx.globalAlpha = 1; ctx.strokeStyle = GOLD; ctx.lineWidth = 3.5;
          ctx.beginPath(); ctx.moveTo(X - 7, Y - 26); ctx.lineTo(X + 7, Y - 12); ctx.moveTo(X - 7, Y - 12); ctx.lineTo(X + 7, Y - 26); ctx.stroke();
        }
      }
    }
    ctx.beginPath(); ctx.moveTo(isoX(x, y), isoY(x, y));
    for (const [u, v] of [[x + w, y], [x + w, y + h], [x, y + h]]) ctx.lineTo(isoX(u, v), isoY(u, v));
    ctx.closePath(); ctx.globalAlpha = 1; ctx.lineWidth = 4; ctx.strokeStyle = '#24121cad'; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke(); ctx.restore();
    if (begin && a !== 'move') caption(w + ' × ' + h, x + w, y + h, !bad);
  }

  /* ---------- placement ghost ---------- */
  function linePath(a, b) { // L-shaped run of tiles, long axis first
    const out = [], dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y), xf = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y); let x = a.x, y = a.y; out.push({ x, y });
    const gx = () => { while (x !== b.x) { x += dx; out.push({ x, y }); } }, gy = () => { while (y !== b.y) { y += dy; out.push({ x, y }); } };
    if (xf) { gx(); gy(); } else { gy(); gx(); } return out.slice(0, 80);
  }
  function placeTile(sx, sy, t) { const w = toWorld(sx, sy), z = D.BUILDINGS[t].sz; return { x: Math.round(w.x - z / 2), y: Math.round(w.y - z / 2) }; }
  let hintAt = '', hint = null;
  function moveHint(b, at) { // include the neighbours the building would leave behind
    const k = ['move', b.id, b.stage, at.x, at.y, sim.roadV, sim.blds.length].join(), P = root.PEACE, H = root.HOMES;
    if (k !== hintAt) {
      hintAt = k; const to = { ...b, ...at };
      if (b.t === 'house') {
        const road = H.beside(sim, to, H.linked(sim, ME)) === 2;
        hint = { gain: [], loss: [], text: `${P.charmOf(sim, to).length}/4 comforts · ${road ? 'Road linked' : 'No road link'}` };
      } else {
        const town = { blds: sim.blds.map(c => c === b ? to : c) }, gain = [], loss = [];
        for (const h of H.homes(sim, ME)) {
          const change = P.charmOf(town, h).length - P.charmOf(sim, h).length;
          if (change) (change > 0 ? gain : loss).push(h);
        }
        hint = { gain, loss, text: `${gain.length} ${gain.length === 1 ? 'home gains' : 'homes gain'} comfort · ${loss.length} ${loss.length === 1 ? 'loses' : 'lose'}` };
      }
    }
    for (const list of [hint.gain, hint.loss]) for (const h of list) {
      diamond(h.x, h.y, h.sz, .05); ctx.strokeStyle = list === hint.gain ? '#ffe07a' : '#ff8868'; ctx.lineWidth = 2; ctx.stroke();
    }
    caption(hint.text, at.x + b.sz, at.y + b.sz, !hint.loss.length);
  }
  function charmHint(t, B, at) { // which homes this spot would please, shown while placing
    const k = [t, at.x, at.y, sim.blds.length].join(), P = root.PEACE;
    if (k !== hintAt) {
      hintAt = k; const cx = at.x + B.sz / 2, cy = at.y + B.sz / 2;
      if (t === 'house') hint = { n: P.charmOf(sim, { p: ME, x: at.x, y: at.y, sz: B.sz }).length, l: [] };
      else { const l = sim.blds.filter(b => b.p === ME && b.t === 'house' && b.done && Math.hypot(b.x + 1 - cx, b.y + 1 - cy) <= P.CHARM_R + B.sz / 2).filter(b => { const c = P.charmOf(sim, b); return c.length < 4 && !sim.blds.some(o => o.p === ME && o.done && (o.stage ? root.PROJECTS.charms(o).includes(B.charm) : D.BUILDINGS[o.t].charm === B.charm) && Math.hypot(o.x + o.sz / 2 - b.x - 1, o.y + o.sz / 2 - b.y - 1) <= P.CHARM_R + o.sz / 2); }); hint = { n: l.length, l }; }
    }
    for (const b of hint.l) { diamond(b.x, b.y, b.sz, .05); ctx.strokeStyle = '#ffe07a'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = 'rgba(255,214,110,.22)'; ctx.fill(); }
    const s = t === 'house' ? (hint.n ? `${hint.n} of 4 comforts near` : 'No comforts near') : `Pleases ${hint.n} more home${hint.n === 1 ? '' : 's'}`, x = isoX(at.x + B.sz / 2, at.y + B.sz / 2), u = 1 / Math.min(1, cam.z), y = isoY(at.x + B.sz, at.y + B.sz) + 17 * u;
    ctx.font = '700 ' + 15 * u + 'px "Alegreya Sans", "Gill Sans", "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(30,12,18,.9)'; ctx.lineWidth = 4 * u; ctx.strokeText(s, x, y); ctx.fillStyle = hint.n ? '#ffe07a' : '#f1e6cf'; ctx.fillText(s, x, y);
  }
  let shoreAt = '', shoreOk = new Set();
  function shoreHint(t, B, at, moving) { // where along the water it could stand
    const k = [t, moving?.id, sim.blds.length, sim.tick / 100 | 0].join(), W = sim.W;
    const ok = (x, y) => moving ? !sim.moveError(ME, moving, x, y) : sim.canPlace(ME, t, x, y);
    if (k !== shoreAt) { shoreAt = k; shoreOk = new Set(); for (let y = 0; y <= W - B.sz; y++) for (let x = 0; x <= W - B.sz; x++) if (ok(x, y)) shoreOk.add((y + (B.sz >> 1)) * W + x + (B.sz >> 1)); }
    ctx.fillStyle = 'rgba(255,220,120,.42)'; for (const i of shoreOk) { const x = i % W, y = i / W | 0, X = isoX(x, y), Y = isoY(x, y); if (X > vx0 - 40 && X < vx1 + 40 && Y > vy0 - 40 && Y < vy1 + 40) { diamond(x, y, 1, .08); ctx.fill(); } }
    if (!moving && !ok(at.x, at.y)) { caption(shoreOk.size ? 'Needs open water beside it. Try the golden tiles.' : 'Needs open water beside it. Explore to find a shore.', at.x + B.sz, at.y + B.sz, false); return true; }
  }
  function ghost() {
    if (V.mode?.m === 'land') return landGhost(V.mode);
    const m = V.mode; if (m && m.m === 'road') return roadGhost(); if (m && m.m === 'rail') return railGhost(); if (!m || m.m !== 'place' || !D.BUILDINGS[m.t] || (!mouse.in && !drag)) return;
    const moving = m.move && sim.ents.get(m.move), B = D.BUILDINGS[m.t], W = sim.W, at = placeTile(mouse.x, mouse.y, m.t);
    if (m.move && !moving) return setMode(null);
    const no = moving && sim.moveError(ME, moving, at.x, at.y);
    const tiles = !moving && B.wall && drag && drag.wall ? linePath(drag.wall, at) : [at], set = new Set(tiles.map(t => t.y * 4096 + t.x));
    tiles.slice().sort((a, b) => a.x + a.y - b.x - b.y).forEach(t => {
      const ok = moving ? !no : sim.canPlace(ME, m.t, t.x, t.y);
      for (let j = 0; j < B.sz; j++) for (let i = 0; i < B.sz; i++) {
        const x = t.x + i, y = t.y + j, k = y * W + x, off = x < 0 || y < 0 || x >= W || y >= W, bad = off || (!ok && (sim.block[k] || sim.terr[k] >= 4 || (sim.nodeAt && sim.nodeAt[k])));
        diamond(x, y, 1, -.03); ctx.fillStyle = bad ? 'rgba(232,52,34,.55)' : ok ? 'rgba(126,214,84,.38)' : 'rgba(232,92,54,.3)'; ctx.fill(); ctx.strokeStyle = ok ? 'rgba(214,255,180,.6)' : 'rgba(255,170,140,.6)'; ctx.lineWidth = .8; ctx.stroke();
      }
      const X = isoX(t.x, t.y), Y = isoY(t.x, t.y), wall = B.wall || m.t === 'gate';
      const s = moving && !wall ? bldSprite(moving) : bSprite(m.t, ME, 1, sim.nid, 1, wall ? wallBits(t.x, t.y, ME, set, moving) : 0);
      if (m.flip) mirror(X);
      ctx.globalAlpha = .6; ctx.drawImage(tinted(s.c, ok ? '#7ede58' : '#f0402a'), X - s.ax, Y - s.ay, s.w, s.h); if (m.t === 'mill') sails(X, Y, ME, .6); ctx.globalAlpha = 1;
      if (m.flip) ctx.restore();
    });
    if (B.shore && shoreHint(m.t, B, at, moving)) return;
    if (no) return caption(no, at.x + B.sz, at.y + B.sz, false);
    if (moving && (B.charm || moving.stage || m.t === 'house')) return moveHint(moving, at);
    if (sim.peace && root.PEACE && (B.charm || m.t === 'house')) charmHint(m.t, B, at);
  }

  /* ---------- minimap ---------- */
  function drawMini() {
    const cw = mini.clientWidth, ch = mini.clientHeight; if (!cw || !ch) return;
    const q = Math.min(2, root.devicePixelRatio || 1), w = Math.round(cw * q), h = Math.round(ch * q), W = sim.W; if (mini.width !== w || mini.height !== h) { mini.width = w; mini.height = h; }
    if (!miniC || now - miniAt > 550) {
      terrain(); if (!miniC || miniC.width !== W) { miniC = mk(W, W); miniC.im = miniC.getContext('2d').createImageData(W, W); } miniAt = now;
      const d = miniC.im.data, f = sim.fog, rev = sim.revealed || !f;
      for (let i = 0; i < W * W; i++) { const v = rev ? 2 : f[i], k = v === 2 ? 1 : v === 1 ? .55 : 0, j = i * 4; d[j] = lerp(DR, terrRGB[j], k); d[j + 1] = lerp(DG, terrRGB[j + 1], k); d[j + 2] = lerp(DB, terrRGB[j + 2], k); d[j + 3] = 255; }
      if (sim.roadV) for (let i = 0; i < W * W; i++) if (sim.road[i] && (rev || f[i])) { const j = i * 4, k = rev || f[i] === 2 ? 1 : .6; d[j] = lerp(DR, 214, k); d[j + 1] = lerp(DG, 190, k); d[j + 2] = lerp(DB, 140, k); }
      if (sim.railV) for (let i = 0; i < W * W; i++) if (sim.rail[i] && (rev || f[i])) { const j = i * 4, k = rev || f[i] === 2 ? 1 : .6; d[j] = lerp(DR, 58, k); d[j + 1] = lerp(DG, 48, k); d[j + 2] = lerp(DB, 60, k); }
      const NC = { tree: [44, 74, 38], gold: [255, 208, 70], stone: [176, 176, 184], berries: [206, 60, 92], sheep: [244, 240, 226], deer: [176, 120, 66] };
      for (const n of sim.nodes) { const i = (n.y | 0) * W + (n.x | 0), v = rev ? 2 : f[i]; if (!v || (v < 2 && animal(n))) continue; const c = NC[n.t], k = v === 2 ? 1 : .6, j = i * 4; if (c) { d[j] = lerp(DR, c[0], k); d[j + 1] = lerp(DG, c[1], k); d[j + 2] = lerp(DB, c[2], k); } }
      miniC.getContext('2d').putImageData(miniC.im, 0, 0);
    }
    const a = w / (2 * W), b = h / (2 * W), X = (x, y) => w / 2 + (x - y) * a, Y = (x, y) => (x + y) * b, g = mctx;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(a, b, -a, b, w / 2, 0); g.imageSmoothingEnabled = true; g.drawImage(miniC, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    const rev = sim.revealed || !sim.fog, u = Math.max(2, Math.round(1.9 * q));
    for (const e of sim.blds) { if (e.p !== ME && !rev && !sim.saw(e)) continue; const s = Math.max(e.sz * 1.5 * a, u); g.fillStyle = 'rgba(20,8,14,.8)'; const x = X(e.x + e.sz / 2, e.y + e.sz / 2), y = Y(e.x + e.sz / 2, e.y + e.sz / 2); if (e.sz > 1) g.fillRect(x - s / 2 - 1, y - s / 2 - 1, s + 2, s + 2); g.fillStyle = colorOf(e.p); g.fillRect(x - s / 2, y - s / 2, s, s); }
    if (sim.peace) { // roads the traders keep warm
      const seen = new Set(); g.setLineDash([3 * q, 3 * q]); g.lineWidth = 1.4 * q; g.strokeStyle = 'rgba(255,224,140,.75)';
      for (const e of sim.units) if (e.ord && e.ord.t === 'route' && (e.p === ME || e.ord.q === ME)) { const k = e.p + '-' + e.ord.q; if (seen.has(k)) continue; const A = sim.blds.find(b => b.p === e.p && b.t === 'market' && b.done) || sim.blds.find(b => b.p === e.p && b.t === 'tc'), B = sim.ents.get(e.ord.id); if (!A || !B || (e.p !== ME && !root.PEACE.of(sim, ME).met[e.p])) continue; seen.add(k); g.beginPath(); g.moveTo(X(A.x + 1.5, A.y + 1.5), Y(A.x + 1.5, A.y + 1.5)); g.lineTo(X(B.x + 1.5, B.y + 1.5), Y(B.x + 1.5, B.y + 1.5)); g.stroke(); }
      g.setLineDash([]);
    }
    for (const e of sim.units) { if (e.p !== ME && fogAt(e.x, e.y) < 2) continue; g.fillStyle = shd(colorOf(e.p), .35); g.fillRect(X(e.x, e.y) - u / 2, Y(e.x, e.y) - u / 2, u, u); }
    for (const e of sim.sites || []) {
      if ((!rev && !sim.saw(e)) || (e.done && e.t !== 'shrine')) continue; const x = X(e.x, e.y), y = Y(e.x, e.y), k = (e.t === 'shrine' ? 4.2 : 3.2) * q;
      g.beginPath(); g.moveTo(x, y - k); g.lineTo(x + k, y); g.lineTo(x, y + k); g.lineTo(x - k, y); g.closePath(); g.fillStyle = e.t === 'shrine' ? (e.owner >= 0 ? colorOf(e.owner) : '#f1e6cf') : e.t === 'camp' ? '#e0662e' : '#ffcf45'; g.strokeStyle = 'rgba(20,8,14,.95)'; g.lineWidth = 1.5 * q; g.stroke(); g.fill();
    }
    for (let i = pings.length - 1; i >= 0; i--) { const p = pings[i], t = (now - p.t) / 1000; if (t > 4) { pings.splice(i, 1); continue; } const c = t % 1; g.globalAlpha = 1 - c; g.strokeStyle = p.col; g.lineWidth = 2 * q; g.beginPath(); g.arc(X(p.x, p.y), Y(p.x, p.y), (3 + (1 - c) * 14) * q, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    const p0 = toWorld(0, 0), p1 = toWorld(vw, vh), x0 = X(p0.x, p0.y), y0 = Y(p0.x, p0.y), x1 = X(p1.x, p1.y), y1 = Y(p1.x, p1.y);
    g.save(); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w, h / 2); g.lineTo(w / 2, h); g.lineTo(0, h / 2); g.clip(); g.strokeStyle = 'rgba(20,8,14,.8)'; g.lineWidth = 3 * q; g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.strokeStyle = '#fff4d8'; g.lineWidth = 1.3 * q; g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.restore();
  }

  /* ---------- picking ---------- */
  function pick(sx, sy, slack) {
    if (!sim) return null; const p = toIso(sx, sy), z = cam.z, tol = (slack || 5) / z; let best = null, bs = 1e9;
    for (let i = order.length - 1; i >= 0; i--) {
      const it = order[i], e = it.k === 't' ? it.e.of : it.e; if (it.k !== 'u' && it.k !== 't' && !(it.k === 'r' && animal(e))) continue; if (!sim.ents.has(e.id)) continue;
      const cavy = isCav(e.t), sg = isSiege(e.t), top = it.k === 'r' ? 14 : cavy ? 34 : sg ? 28 : 25, dx = Math.max(0, Math.abs(p.x - it.x) - (sg ? 20 : cavy ? 8 : 3)), dy = p.y > it.y ? p.y - it.y : p.y < it.y - top ? it.y - top - p.y : 0, d = Math.hypot(dx, dy);
      if (d < 1) return e; if (d < tol && d < bs) { best = e; bs = d; }
    }
    if (best) return best;
    for (let i = order.length - 1; i >= 0; i--) { const it = order[i]; if (it.k !== 'u' && sim.ents.has(it.e.id) && solid(it, p.x, p.y)) return it.e; }
    const w = toWorld(sx, sy);
    for (let i = order.length - 1; i >= 0; i--) { const e = order[i].e, z = e.sz || 1; if (order[i].k === 's') { if (sim.ents.has(e.id) && Math.hypot(w.x - e.x, w.y - e.y) < .6) return e; continue; } if (order[i].k !== 'u' && !animal(e) && sim.ents.has(e.id) && w.x >= e.x && w.y >= e.y && w.x < e.x + z && w.y < e.y + z) return e; }
    for (const f of decks) { const b = f.e.box; if (b && sim.ents.has(f.e.id) && w.x >= b[0] - .4 && w.y >= b[1] - .4 && w.x < b[2] + .4 && w.y < b[3] + .4) return f.e; }
    for (const f of farms) { const e = f.e; if (sim.ents.has(e.id) && w.x >= e.x && w.y >= e.y && w.x < e.x + e.sz && w.y < e.y + e.sz) return e; }
    return null;
  }

  /* ---------- orders ---------- */
  const snd = n => { const A = root.AUDIO; if (A && A.ui) A.ui(n); };
  function cmd(o) { const g = G(); if (g && g.cmd && (!g.sim || g.sim === sim)) return g.cmd(o); const r = sim.cmd(ME, o); if (typeof r === 'string') V.say(r, 'error'); return r; }
  const own = k => V.sel.map(id => sim.ents.get(id)).filter(e => e && e.p === ME && e.k === k);
  const ids = a => a.map(e => e.id);
  const GO = '#a8e06a', RED = '#ff5a3c', GOLD = '#ffd76a';
  const wants = (vils, e) => e && e.k === 'b' && e.p === ME && vils.length && ((!e.done || e.step != null || e.hp < maxHp(e) - .5) || e.t === 'farm' || (D.BUILDINGS[e.t].desks && e.done) || (e.t === 'library' && e.done) || vils.some(v => carries(v, e)));
  const carries = (v, b) => v.t === 'villager' && b.done && v.carry && v.carry.n > 0 && (D.BUILDINGS[b.t].drop || '').includes(v.carry.r);
  const shelter = e => e && e.k === 'b' && e.p === ME && e.done && D.BUILDINGS[e.t].gar;
  function garrison(e, q) { const us = own('u').filter(u => u.t !== 'train'); if (!us.length || !shelter(e)) return false; const r = cmd({ c: 'garrison', ids: ids(us), id: e.id, q: !!q }); if (typeof r !== 'string') { flash(e, GO); snd('order'); } return true; }
  function smart(e, w, q) {
    let us = own('u'); const st = e && e.k === 'b' && e.t === 'station' && e.p === ME && e.done && root.RAILS, tr = us.filter(u => u.t === 'train');
    if (tr.length) { // trains only know stations
      if (st) { const r = cmd({ c: 'line', ids: ids(tr), id: e.id }); if (typeof r !== 'string') { flash(e, GO); snd('order'); } } else if (us.length === tr.length) { V.say('Trains go to stations. Point at one of yours', 'error'); snd('error'); }
      us = us.filter(u => u.t !== 'train'); if (!us.length) return true;
    }
    if (!us.length && st) { const from = own('b').find(b => b.t === 'station' && b !== e && b.done); if (from) { const r = cmd({ c: 'link', b: from.id, to: e.id }); if (typeof r !== 'string') { flash(e, GO); snd('place'); } return true; } }
    if (st && e.hp >= maxHp(e) - .5) { // a ride, for those who gain by it; anybody with a full basket empties it first
      const go = root.RAILS.riders(sim, ME, e, us.filter(u => !carries(u, e))); if (go.length) { const r = cmd({ c: 'ride', ids: ids(go), id: e.id, q }); if (typeof r !== 'string') flash(e, GO); us = us.filter(u => !go.includes(u)); if (!us.length) { snd('order'); return true; } }
    }
    if (!us.length) { const bs = own('b').filter(b => D.BUILDINGS[b.t].trains && b.t !== 'station'); if (!bs.length) return false; return rally(e, w, bs); }
    const vils = us.filter(u => u.t === 'villager'), rest = us.filter(u => u.t !== 'villager'); let r;
    const go = (list, x, y, qq) => cmd({ c: 'move', ids: ids(list), x, y, q: !!qq });
    const carts = sim.peace && e && e.k === 'b' && (e.p >= 0 && e.p !== ME) ? us.filter(u => u.t === 'trader') : [];
    if (carts.length) { r = cmd({ c: 'route', ids: ids(carts), id: e.id, shift: q }); flash(e, GOLD); const o = us.filter(u => u.t !== 'trader'); if (o.length) go(o, w.x, w.y, q); }
    else if (foe(e) && (e.k === 'u' || e.k === 'b')) {
      const heal = us.filter(u => u.t === 'healer'), fight = us.filter(u => u.t !== 'healer'); // healers come along but never strike
      if (fight.length) { r = cmd({ c: 'attack', ids: ids(fight), id: e.id, q }); flash(e, RED); } else mark(w.x, w.y, GO);
      if (heal.length) go(heal, w.x, w.y, q);
    }
    else if (e && e.k === 's') { // walk up to it; soldiers expect a fight there
      if (rest.length) r = cmd({ c: 'amove', ids: ids(rest), x: e.x, y: e.y, q }); if (vils.length) { if (e.work) r = cmd({ c: 'aid', ids: ids(vils), id: e.id, q }); else go(vils, e.x, e.y, q); } flash(e, GOLD);
    }
    else if (e && e.k === 'r' && vils.length) { r = cmd({ c: 'gather', ids: ids(vils), id: e.id, q }); if (rest.length) go(rest, w.x, w.y, q); flash(e, GOLD); }
    else if (e && wants(vils, e)) {
      const full = vils.filter(v => carries(v, e));
      if (!e.done || e.step != null || (e.hp < maxHp(e) - .5 && !full.length)) r = cmd({ c: 'help', ids: ids(vils), id: e.id, q });
      else if (e.t === 'farm') r = cmd({ c: 'gather', ids: ids(vils), id: e.id, q });
      else if (e.t === 'library' || D.BUILDINGS[e.t].desks) r = cmd({ c: 'garrison', ids: ids(vils), id: e.id, q });
      else { r = cmd({ c: 'drop', ids: ids(full), q }); const o = vils.filter(v => !full.includes(v)); if (o.length) go(o, w.x, w.y, q); }
      if (rest.length) go(rest, w.x, w.y, q); flash(e, GO);
    } else { r = go(us, clamp(w.x, .1, sim.W - .1), clamp(w.y, .1, sim.W - .1), q); mark(w.x, w.y, GO); if (e && e.k === 'r' && r === true) V.say('Only villagers can gather. Select some of them first'); }
    snd('order'); return true;
  }
  function rally(e, w, bs) {
    bs = bs || own('b'); if (!bs.length) return false; const ok = e && e.k !== 'u' && !(e.k === 'b' && bs.includes(e)) ? e : null, p = ok ? entPos(ok) : w;
    cmd({ c: 'rally', ids: ids(bs), x: p.x, y: p.y, id: ok && ok.k !== 's' ? ok.id : null }); if (ok) flash(ok, GOLD); else mark(p.x, p.y, GOLD); snd('order'); return true;
  }
  function modeClick(sx, sy, shift, onMini) { // non-place modes; true when consumed
    const m = V.mode; if (!m || m.m === 'place' || pen()) return false; const w = onMini || toWorld(sx, sy), e = onMini ? null : pick(sx, sy);
    if (m.m === 'amove') { const us = own('u'); if (us.length) { if (foe(e)) smart(e, w, shift); else { cmd({ c: 'amove', ids: ids(us), x: w.x, y: w.y, q: shift }); mark(w.x, w.y, RED); } snd('order'); } }
    else if (m.m === 'patrol') { const us = own('u'); if (us.length) { cmd({ c: 'patrol', ids: ids(us), x: clamp(w.x, .1, sim.W - .1), y: clamp(w.y, .1, sim.W - .1) }); mark(w.x, w.y, GOLD); snd('order'); } }
    else if (m.m === 'line') { if (!e || e.k !== 'b' || e.t !== 'station' || e.p !== ME) { V.say('Choose one of your stations', 'error'); snd('error'); return true; } smart(e, w, shift); }
    else if (m.m === 'garrison') { if (!garrison(e, shift)) { V.say('Choose your town centre, a tower, a castle or a station', 'error'); snd('error'); return true; } }
    else rally(e, w);
    if (!shift) setMode(null); return true;
  }
  function placeAt(sx, sy, shift) {
    const m = V.mode, B = D.BUILDINGS[m.t], at = placeTile(sx, sy, m.t), who = ids(own('u').filter(u => u.t === 'villager')); let any = false, q = shift, err = null;
    if (m.move) {
      // A guest gets the host's answer later. Keep aiming after a bad tap on either screen.
      const no = sim.moveError(ME, sim.ents.get(m.move), at.x, at.y);
      if (no) { V.say(no, 'error'); snd('error'); return; }
      if (cmd({ c: 'relocate', id: m.move, x: at.x, y: at.y, flip: !!m.flip }) === true) { snd('place'); setMode(null); }
      return;
    }
    if (B.wall && drag && drag.wall) {
      const path = linePath(drag.wall, at).filter(t => sim.canPlace(ME, m.t, t.x, t.y));
      for (const t of path) { const r = cmd({ c: 'build', ids: who, t: m.t, x: t.x, y: t.y, q }); if (typeof r === 'string') { err = r; break; } any = true; q = true; }
      if (!path.length) cmd({ c: 'build', ids: who, t: m.t, x: at.x, y: at.y, q });
    } else any = typeof cmd({ c: 'build', ids: who, t: m.t, x: at.x, y: at.y, q, flip: !!m.flip }) !== 'string';
    drag = null; if (any) { snd('place'); if (!shift) setMode(null); }
  }

  /* ---------- selection ---------- */
  let clickT = 0, clickId = 0; const groups = [];
  function sameType(e) { return order.concat(farms).filter(i => i.e.k === e.k && i.e.t === e.t && i.e.p === ME && sim.ents.has(i.e.id) && i.x > vx0 && i.x < vx1 && i.y > vy0 && i.y < vy1).map(i => i.e.id); }
  function clickSelect(sx, sy, shift, ctrl, slack) {
    const e = pick(sx, sy, slack), dbl = e && e.id === clickId && now - clickT < 380; clickId = e ? e.id : 0; clickT = now;
    if (!e) { if (!shift) select([]); return; }
    if (e.p === ME && e.k !== 'r' && (dbl || ctrl)) { const s = sameType(e); select(shift ? [...new Set(ownSel(e.k).concat(s))] : s); }
    else if (shift && e.p === ME && e.k !== 'r') { const s = ownSel(e.k); select(s.includes(e.id) ? s.filter(i => i !== e.id) : s.concat(e.id)); }
    else select([e.id]);
    snd('select');
  }
  const ownSel = k => ids(own(k));
  function boxSelect(d, shift) {
    const a = toIso(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1)), b = toIso(Math.max(d.x0, d.x1), Math.max(d.y0, d.y1));
    let u = order.filter(i => i.k === 'u' && i.e.p === ME && sim.ents.has(i.e.id) && i.x + 6 > a.x && i.x - 6 < b.x && i.y > a.y && i.y - 22 < b.y).map(i => i.e);
    const mil = u.filter(e => e.t !== 'villager' && e.t !== 'trader' && e.t !== 'train'), vil = u.filter(e => e.t === 'villager');
    if (vil.length && (sim.peace || mil.every(e => e.t === 'hero' || e.t === 'scout'))) u = vil; else if (mil.length) u = mil; // a box round the first camp means the villagers; round an army, the soldiers
    const s = ids(u);
    if (shift) select([...new Set(ownSel('u').concat(s))]); else select(s); if (s.length) snd('select');
  }

  /* ---------- pointer input ---------- */
  const mouse = { x: 0, y: 0, in: false, onMap: false }; let drag = null, hov = null, mid = null, grab = null, curNow = '', touches = new Map(), pinch = null, hold = 0;
  const active = () => sim && V.inputOn && !(G() && G().demo);
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  // A wheel zooms and a touchpad's two fingers move the map; pinching (sent as Ctrl + wheel) always zooms.
  const wheel = { pad: false, t: 0 }; V.prefs = { scroll: 'auto', speed: 1, edge: true };
  function onWheel(e) {
    if (!active() || !e.target.closest || !e.target.closest('#view, #hud')) return;
    if (e.target !== cv && !e.ctrlKey) for (let n = e.target; n && n.id !== 'hud'; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX) || n.scrollHeight > n.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return; // a list that scrolls by itself
    e.preventDefault(); const t = performance.now(), k = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * k, dy = e.deltaY * k, notch = v => !v || Math.abs(v) >= 120 && v % 120 === 0;
    const mouseLike = e.deltaMode === 1 || (!(e.deltaX && e.deltaY) && notch(e.wheelDeltaX || 0) && notch(e.wheelDeltaY || 0) && (e.wheelDelta != null || Math.abs(e.deltaY) >= 50));
    if (!e.ctrlKey) { if (!mouseLike) wheel.pad = true; else if (t - wheel.t > 260) wheel.pad = false; wheel.t = t; } // one flick keeps its meaning to the end
    const S = V.prefs, fine = Math.abs(e.deltaY) < 60 && !e.deltaMode;
    if (!e.ctrlKey && (e.shiftKey || (S.scroll === 'auto' ? wheel.pad : S.scroll === 'pan'))) { const v = 1.15 * S.speed; zoomAt = null; if (e.shiftKey && !dx) panPx(dy * v, 0); else panPx(dx * v, dy * v); return; }
    const p = e.target === cv ? pos(e) : { x: vw / 2, y: vh / 2 };
    zoomTo = clamp(zoomTo * Math.exp(-clamp(dy, -240, 240) * (e.ctrlKey ? (fine ? .011 : .003) : fine ? .004 : .0014)), .5, 2.2); zoomAt = p;
  }
  V.zoom = f => { zoomTo = clamp((zoomAt ? zoomTo : cam.z) * f, .5, 2.2); zoomAt = { x: vw / 2, y: vh / 2 }; };
  function bindInput() {
    cv.addEventListener('contextmenu', e => e.preventDefault());
    root.addEventListener('blur', () => { mouse.in = false; keys.clear(); mid = grab = null; if (drag && !drag.touch) drag = null; });
    document.addEventListener('mouseleave', () => { mouse.in = false; });
    root.addEventListener('resize', resize);
    root.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const p = pos(e); mouse.x = p.x; mouse.y = p.y; mouse.in = true; mouse.onMap = e.target === cv; if (e.pointerType !== 'touch') move(p, e); });
    cv.addEventListener('pointerdown', down); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', e => { touches.delete(e.pointerId); pinch = null; drag = null; grab = null; clearTimeout(hold); });
    cv.addEventListener('pointermove', e => { if (e.pointerType === 'touch') touchMove(e); });
    root.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('keydown', key); root.addEventListener('keyup', e => keys.delete(e.key));
    if (mini) {
      mini.style.touchAction = 'none'; let on = false;
      const at = e => { const r = mini.getBoundingClientRect(), u = ((e.clientX - r.left) / r.width - .5) * 2 * sim.W, v = (e.clientY - r.top) / r.height * 2 * sim.W; return { x: clamp((u + v) / 2, .5, sim.W - .5), y: clamp((v - u) / 2, .5, sim.W - .5) }; };
      mini.addEventListener('contextmenu', e => e.preventDefault());
      mini.addEventListener('pointerdown', e => {
        if (!active()) return; e.preventDefault(); const w = at(e);
        if (e.button === 2) { smart(null, w, e.shiftKey); return; } if (e.button) return;
        if (modeClick(0, 0, e.shiftKey, w)) return; on = true; try { mini.setPointerCapture(e.pointerId); } catch (_) { } centerOn(w.x, w.y);
      });
      mini.addEventListener('pointermove', e => { if (on && active()) { const w = at(e); centerOn(w.x, w.y); } });
      const end = () => { on = false; }; mini.addEventListener('pointerup', end); mini.addEventListener('pointercancel', end);
    }
  }
  function down(e) {
    if (!active()) return; const p = pos(e);
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
    if (e.pointerType === 'touch') return touchDown(e, p);
    mouse.x = p.x; mouse.y = p.y; mouse.in = mouse.onMap = true; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { }
    if (e.button === 1) { mid = p; return; }
    if (e.button === 2) {
      if (drag) { drag = null; return; }
      if (V.mode) { setMode(null); return; }
      grab = { x: p.x, y: p.y, on: false }; return; // a drag moves the map, a plain click gives the order when let go
    }
    if (e.button) return;
    if (V.mode && V.mode.m === 'place') { drag = { wall: placeTile(p.x, p.y, V.mode.t) }; return; }
    if (pen()) { drag = { road: startPen(p) }; return; }
    if (V.mode) { modeClick(p.x, p.y, e.shiftKey); return; }
    drag = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, sel: true };
  }
  function move(p) {
    if (mid) { panPx(mid.x - p.x, mid.y - p.y); mid = p; return; }
    if (grab) { if (!grab.on && Math.hypot(p.x - grab.x, p.y - grab.y) > 12) { grab.on = true; setCur('grabbing'); } if (grab.on) { panPx(grab.x - p.x, grab.y - p.y); grab.x = p.x; grab.y = p.y; } return; }
    if (drag && drag.sel) { drag.x1 = p.x; drag.y1 = p.y; if (Math.hypot(p.x - drag.x0, p.y - drag.y0) > 5) drag.box = true; }
  }
  function up(e) {
    if (e.pointerType === 'touch') return touchUp(e);
    if (e.button === 2 && grab) {
      const g = grab; grab = null; if (g.on || !active()) return; const hit = pick(g.x, g.y); if (e.altKey && shelter(hit) && garrison(hit, e.shiftKey)) return;
      smart(hit, toWorld(g.x, g.y), e.shiftKey); return;
    }
    if (e.button === 1) { mid = null; return; } if (e.button !== 0 || !drag) return;
    if (!active()) { drag = null; return; } const p = pos(e), d = drag;
    if (d.wall) { if (V.mode && V.mode.m === 'place') placeAt(p.x, p.y, e.shiftKey); drag = null; return; }
    if (d.road) { penTo(p.x, p.y); return; }
    drag = null; if (d.box) { d.x1 = p.x; d.y1 = p.y; boxSelect(d, e.shiftKey); } else if (d.sel) clickSelect(p.x, p.y, e.shiftKey, e.ctrlKey || e.metaKey);
  }
  /* touch */
  function touchDown(e, p) {
    e.preventDefault(); touches.set(e.pointerId, p); try { cv.setPointerCapture(e.pointerId); } catch (_) { } clearTimeout(hold); mouse.in = false; mouse.onMap = false;
    if (touches.size === 2) { drag = null; const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return; }
    if (touches.size > 2) return; mouse.x = p.x; mouse.y = p.y;
    if (V.mode && V.mode.m === 'place') { drag = { touch: true, wall: placeTile(p.x, p.y, V.mode.t) }; return; }
    if (pen()) { drag = { touch: true, road: startPen(p) }; return; }
    drag = { touch: true, x0: p.x, y0: p.y, x1: p.x, y1: p.y, px: p.x, py: p.y };
    hold = setTimeout(() => { if (drag && drag.touch && !drag.pan && !drag.wall && !drag.road) { drag.sel = drag.box = true; if (navigator.vibrate) try { navigator.vibrate(15); } catch (_) { } } }, 380);
  }
  function touchMove(e) {
    if (!touches.has(e.pointerId)) return; const p = pos(e); touches.set(e.pointerId, p); if (!active()) return;
    if (pinch && touches.size >= 2) { const [a, b] = [...touches.values()], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; panPx(pinch.x - x, pinch.y - y); pinch.x = x; pinch.y = y; setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, pinch.d), x, y); zoomTo = cam.z; zoomAt = null; return; }
    mouse.x = p.x; mouse.y = p.y; if (!drag || drag.wall || drag.road) return;
    if (drag.sel) { drag.x1 = p.x; drag.y1 = p.y; return; }
    if (!drag.pan && Math.hypot(p.x - drag.x0, p.y - drag.y0) > 9) { drag.pan = true; clearTimeout(hold); }
    if (drag.pan) { panPx(drag.px - p.x, drag.py - p.y); drag.px = p.x; drag.py = p.y; }
  }
  function touchUp(e) {
    if (!touches.delete(e.pointerId)) return; clearTimeout(hold); if (pinch) { if (!touches.size) pinch = null; drag = null; return; }
    const d = drag, p = pos(e); if (!d || !active()) { drag = null; return; }
    if (d.wall) { if (V.mode) placeAt(p.x, p.y, false); drag = null; return; } if (d.road) { penTo(p.x, p.y); return; } drag = null;
    if (d.sel) { if (Math.hypot(d.x1 - d.x0, d.y1 - d.y0) > 8) boxSelect(d, false); return; } if (d.pan) return;
    if (V.mode) { modeClick(p.x, p.y, false); return; }
    const t = pick(p.x, p.y, 14), us = own('u');
    if (us.length && !(t && t.p === ME && t.k === 'u') && !(t && t.k === 'b' && t.p === ME && !wants(us.filter(u => u.t === 'villager'), t) && !(t.t === 'station' && t.done && us.every(u => u.t === 'train')))) smart(t, toWorld(p.x, p.y), false); else clickSelect(p.x, p.y, false, false, 14);
  }

  /* ---------- keyboard and camera ---------- */
  const keys = new Set(); let groupAt = 0, groupN = -1;
  function key(e) {
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') && t.type !== 'range' && t.type !== 'checkbox')) return;
    const sh = document.getElementById('shade'); if (!active() || (sh && !sh.hidden)) { const u = U(); if (u && u.key && sim && u.key(e)) e.preventDefault(); return; } // a window is open: in a shared world the game runs on behind it
    if (e.key.startsWith('Arrow')) { keys.add(e.key); e.preventDefault(); return; }
    const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || '');
    if (m && !e.shiftKey) {
      const n = +m[1]; e.preventDefault();
      if (e.ctrlKey || e.altKey || e.metaKey) { groups[n] = V.sel.filter(id => { const x = sim.ents.get(id); return x && x.p === ME; }); if (!e.repeat) V.say('Group ' + n + (groups[n].length ? ' set' : ' cleared')); return; }
      if (e.repeat) return; const g = (groups[n] || []).filter(id => sim.ents.has(id)); if (!g.length) return;
      select(g); snd('select'); if (groupN === n && now - groupAt < 420) { let x = 0, y = 0; for (const id of g) { const p = entPos(sim.ents.get(id)); x += p.x; y += p.y; } centerOn(x / g.length, y / g.length); } groupN = n; groupAt = now; return;
    }
    if (e.key === 'Escape' && !(G() && G().paused)) { if (V.mode || drag) { setMode(null); e.preventDefault(); return; } if (V.sel.length) { select([]); e.preventDefault(); return; } }
    const u = U(); if (u && u.key && u.key(e)) e.preventDefault();
  }
  function moveCamera() {
    if (active()) {
      let dx = 0, dy = 0; if (keys.has('ArrowLeft')) dx--; if (keys.has('ArrowRight')) dx++; if (keys.has('ArrowUp')) dy--; if (keys.has('ArrowDown')) dy++;
      if (mouse.in && mouse.onMap && !mid && !grab && document.hasFocus()) { const m = V.prefs.edge ? 7 : -1; if (mouse.x < m) dx--; else if (mouse.x > vw - m) dx++; if (mouse.y < m) dy--; else if (mouse.y > vh - m) dy++; }
      if (dx || dy) { const l = Math.hypot(clamp(dx, -1, 1), clamp(dy, -1, 1)), v = 950 * V.prefs.speed * dt / l; panPx(clamp(dx, -1, 1) * v, clamp(dy, -1, 1) * v); }
      if (zoomAt && Math.abs(zoomTo - cam.z) > .002) setZoom(lerp(cam.z, zoomTo, 1 - Math.exp(-dt * 16)), zoomAt.x, zoomAt.y); else if (zoomAt) { setZoom(zoomTo, zoomAt.x, zoomAt.y); zoomAt = null; } else zoomTo = cam.z;
    }
    cam.z = clamp(cam.z, .5, 2.2); clampCam();
  }

  /* ---------- cursors ---------- */
  const cursors = {};
  function cursor(n) {
    if (cursors[n]) return cursors[n]; const c = mk(32, 32), g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round';
    const pa = (pts, f) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (f) { g.closePath(); g.lineWidth = 3; g.strokeStyle = '#2a1016'; g.stroke(); g.fillStyle = f; g.fill(); } }, ln = (a, b, col, w) => { pa([a, b]); g.lineWidth = w + 2.4; g.strokeStyle = '#2a1016'; g.stroke(); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
    let hx = 3, hy = 3, fb = 'default';
    if (n === 'attack') { pa([[3, 3], [9, 4], [22, 18], [18, 22], [4, 9]], '#e9eef2'); ln([15, 24], [24, 15], '#d9a441', 3); ln([21, 21], [27, 27], '#a8402c', 3.4); fb = 'crosshair'; }
    else if (n === 'build') { ln([12, 12], [26, 26], '#b98046', 3.6); pa([[3, 11], [11, 3], [17, 9], [9, 17]], '#c9ced4'); fb = 'pointer'; }
    else if (n === 'gather') { ln([9, 9], [26, 26], '#b98046', 3.4); pa([[4, 14], [3, 4], [14, 4], [17, 9], [9, 17]], '#d6dbe0'); fb = 'pointer'; }
    else if (n === 'rally') { ln([7, 28], [7, 5], '#b98046', 2.4); pa([[8, 4], [26, 8], [20, 12], [26, 17], [8, 16]], '#d9a441'); hx = 7; hy = 28; fb = 'crosshair'; }
    else { pa([[3, 3], [24, 13], [15, 16], [11, 25]], n === 'select' ? '#ffd76a' : '#f1e6cf'); }
    return cursors[n] = `url(${c.toDataURL()}) ${hx} ${hy}, ${fb}`;
  }
  function hover() {
    if (hov && !sim.ents.has(hov.id)) hov = null;
    if (!active()) { hov = null; setCur('default'); return; }
    if (!mouse.in || !mouse.onMap || mid || (grab && grab.on) || (drag && drag.box)) { hov = null; return; }
    if (frame % 3 === 0) hov = pick(mouse.x, mouse.y);
    const m = V.mode; if (m) { setCur(m.m === 'amove' || m.m === 'patrol' ? cursor('attack') : m.m === 'place' || pen() ? cursor('build') : cursor('rally')); return; }
    if (!hov) { setCur(cursor('arrow')); return; }
    const us = own('u'), v = us.filter(u => u.t === 'villager');
    if (hov.k === 'b' && hov.t === 'station' && hov.p === ME && hov.done && (us.some(u => u.t !== 'villager') || own('b').some(b => b.t === 'station' && b !== hov))) { setCur(cursor('rally')); return; }
    if (hov.k === 's' && us.length) { setCur(cursor('rally')); return; }
    setCur(cursor(us.some(u => u.t !== 'healer') && foe(hov) ? 'attack' : hov.k === 'b' && (hov.p >= 0 && hov.p !== ME) && us.some(u => u.t === 'trader') ? 'rally' : v.length && hov.k === 'r' ? 'gather' : wants(v, hov) ? (hov.t === 'farm' && hov.done ? 'gather' : 'build') : 'select'));
  }
  function setCur(c) { if (c !== curNow) { curNow = c; cv.style.cursor = c; } }
  V.stats = () => ({ sprites: nItems, chunks: chunks.size, parts: parts.length, decals: decals.length });
})(typeof window !== 'undefined' ? window : globalThis);
