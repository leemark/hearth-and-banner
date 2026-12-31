'use strict';
/* Glue: the frame loop, starting, pausing, saving and leaving games. */
(function () {
  const OLD = 'hearth-and-banner-save', TOWN = 'hearth-and-banner-town-', LIST = 'hearth-and-banner-towns', SHARED = 'hearth-and-banner-shared-', STEP = SIM.DT * 1000;
  let acc = 0, last = 0, uiAt = 0, autoAt = 0, noSpace = false; const mem = {}, pending = new Map(); // solo and shared copies this browser could not store
  const has = (m, f) => window[m] && typeof window[m][f] === 'function';
  const ROAD = 'hearth-and-banner-campaign'; let road = null; // campaign progress: { done, met, hero, perks, level }
  const SOFT = { found: 'tech', book: 'tech', marvel: 'wonder', stage: 'wonder', feast: 'level', fireworks: 'level', friends: 'level', met: 'capture', thanks: 'loot', tale: 'level', voyage: 'level', peacewin: 'wonder' }; // peaceful news borrows sounds the game already has
  const RIVALS = ['Lady Ysolde', 'Baron Hask', 'Queen Maerwen'];

  /* Saved games ("your towns"). Each solo game has an id and is stored whole under TOWN + id. LIST holds one short line about
     each, so that listing them does not mean reading them all; it can always be made again from the saves. */
  const NAMES = ['Alderbrook', 'Fernhollow', 'Larkfield', 'Stonewick', 'Merrivale', 'Oakhaven', 'Winterbourne', 'Applecross', 'Hearthstead', 'Swallowford', 'Thistledown', 'Amberley', 'Foxmere', 'Highmeadow', 'Bramblewood', 'Willowmere', 'Goldenmoor', 'Rookhurst', 'Honeywell', 'Kestrelgate'];
  const box = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ } } };
  let slot = null, broken = false; // slot: { id, name } of the game being played. broken: the game has stopped working, so its last good save must stay as it is
  const about = (j, saved) => { const s = j.sim, P = s.players[0], o = j.opts || {}; return { id: j.id, name: j.name, kind: s.mission ? 'mission' : s.peace ? 'peace' : s.wave ? 'stand' : 'conquest', mission: s.mission ? s.mission.id : undefined, map: s.map, people: P.people, age: P.age, secs: Math.round(s.tick * SIM.DT), saved: saved || o.saved || 0 }; };
  function index() { // what is saved, checked against what is really there
    let l = null; try { l = JSON.parse(box.get(LIST)); } catch (e) { /* made again below */ } if (!Array.isArray(l)) l = []; const have = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(TOWN)) have.push(k.slice(TOWN.length)); } } catch (e) { /* storage blocked */ }
    l = l.filter(t => t && have.includes(t.id)); for (const id of have) if (!l.some(t => t.id === id)) try { const j = JSON.parse(box.get(TOWN + id)); l.push(about(Object.assign(j, { id }), j.saved)); } catch (e) { l.push({ id, name: 'A town that cannot be read', kind: 'bad', saved: 0 }); }
    return l;
  }
  const keep = () => { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* only a request */ } }; // ask the browser not to clear old towns by itself
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const cleanName = name => String(name || '').replace(/\s+/g, ' ').trim().slice(0, 28).trimEnd();
  function newName(skip) {
    const used = new Set([...GAME.towns().map(t => t.name), ...GAME.shared().map(t => t.town), skip]);
    const l = NAMES.filter(n => !used.has(n)); if (l.length) return l[Math.random() * l.length | 0];
    let i = NAMES.length + 1; while (used.has('Town ' + i)) i++; return 'Town ' + i;
  }
  function moveIn() { // until December 2026 there was one save, which the next game replaced: it becomes the first town
    const t = box.get(OLD); if (!t) return; let j; try { j = JSON.parse(t); if (!j.sim) return; } catch (e) { return; }
    j.id = j.sim.mission ? 'mission-' + j.sim.mission.id : newId(); j.name = j.sim.mission ? '' : newName(); j.saved = Date.now(); const s = JSON.stringify(j);
    let ok = box.set(TOWN + j.id, s); if (!ok) { box.del(OLD); ok = box.set(TOWN + j.id, s); if (!ok) box.set(OLD, t); } // no room for both at once
    if (ok) { box.del(OLD); box.set(LIST, JSON.stringify(index().filter(q => q.id !== j.id).concat(about(j, j.saved)))); }
  }

  const sharedFile = code => pending.get(code) || box.get(SHARED + code);
  function readFile(text, separate) {
    const j = JSON.parse(text), s = j.sim;
    if (j.v !== 1 || !s || s.over || !Number.isSafeInteger(s.tick) || s.tick < 0 || !Array.isArray(s.players) || !s.players[0]) throw 0;
    const grid = x => typeof x === 'string' && x.length === s.W * s.W;
    if (!Number.isInteger(s.W) || s.W !== DATA.SIZES[s.size].w || !grid(s.terr) || !grid(s.fog)) throw 0;
    const shared = j.opts && j.opts.shared;
    if (shared || j.net || s.players[1].human) {
      if (shared !== true || !j.net || !s.peace || s.mission || s.wave || s.players[1].human !== true || s.players[0].level || s.players[1].level || !grid(s.fogs[1])) throw 0;
      j.net = NET.fromFile(j.net, separate);
      if (j.net.past.some(a => a[2] > s.tick)) throw 0;
      // Both names are plain text from the players, just as when joining through the link.
      s.players[0].name = s.players[1].name = '';
    }
    if (/<|\\"/.test(JSON.stringify(s)) || s.players.some(p => p.color && !/^#[0-9a-f]{3,8}$/i.test(p.color))) throw 0;
    if (shared) { const n = j.net; s.players[n.me].name = n.name; s.players[1 - n.me].name = n.friend; }
    SIM.load(s);
    const c = j.cam; j.cam = c && [c.x, c.y, c.z].every(Number.isFinite) && c.z > 0 ? { x: c.x, y: c.y, z: c.z } : undefined;
    j.speed = [1, 1.5, 2, 3].includes(j.speed) ? j.speed : 1; return j;
  }
  const GAME = window.GAME = {
    sim: null, speed: 1, paused: false, demo: false, show: null, showFilm: show, endFilm: () => endShow(),
    suggestTown: newName,
    start({ town, ...o }) {
      const seed = o.seed || (Math.random() * 1e9 | 0) + 1, folk = Object.keys(DATA.PEOPLES).filter(k => k !== o.people);
      const players = [{ people: o.people, level: null, name: 'You' }];
      for (let i = 0; i < (o.opponents || 1); i++) players.push({ people: folk[(seed + i) % folk.length], level: o.level || 'normal', name: RIVALS[i] });
      slot = { id: newId(), name: cleanName(town) || newName() };
      GAME.opts = o; keep(); use(new SIM.Sim({ map: o.map, size: o.size, seed, players, rich: o.rich, mode: o.mode, level: o.level }), false);
      const s = GAME.sim.starts[0]; VIEW.centerOn(s.x + 2, s.y + 2);
      VIEW.cam.z = innerWidth < 700 ? .8 : 1.15; prime(); save(true);
    },
    /* The campaign. hero[i] is the Captain who begins mission i, so replaying a mission is always fair. */
    progress() {
      if (!road) { try { road = JSON.parse(localStorage.getItem(ROAD)); } catch (e) { /* storage blocked */ } if (!road || !road.done) road = { done: 0, met: {}, xp: [0], perks: [], level: 'normal' }; }
      return road;
    },
    keepProgress() { try { localStorage.setItem(ROAD, JSON.stringify(road)); } catch (e) { /* kept for this visit */ } },
    startMission(i, level) {
      const M = CAMPAIGN.MISSIONS[i], R = GAME.progress(); if (!M || i > R.done) return false; if (level) { R.level = level; GAME.keepProgress(); }
      const xp = R.xp[i] || 0; let lv = 1; while (lv < 5 && xp >= DATA.HERO_XP[lv + 1]) lv++;
      slot = { id: 'mission-' + M.id, name: '' }; GAME.opts = { mission: i }; use(CAMPAIGN.create({ id: M.id, level: R.level, lv, xp, perks: R.perks.slice(0, i).filter(Boolean) }), false);
      const s = GAME.sim.starts[0]; VIEW.centerOn(s.x + 2, s.y + 2); VIEW.cam.z = innerWidth < 700 ? .8 : 1.15; prime(); save(true); return true; // one save for each mission
    },
    missionWon(sim) { // the Captain takes at least one level from every mission
      const R = GAME.progress(), i = CAMPAIGN.indexOf(sim.mission.id), M = CAMPAIGN.MISSIONS[i]; if (i < 0) return;
      R.done = Math.max(R.done, i + 1); const met = new Set(R.met[M.id] || []); for (const g of M.goals) if (g.opt && sim.mission.got[g.id]) met.add(g.id); R.met[M.id] = [...met];
      R.xp[i + 1] = Math.max(R.xp[i + 1] || 0, sim.players[0].heroXp || 0, DATA.HERO_XP[Math.min(5, i + 2)]); GAME.keepProgress();
    },
    pickPerk(i, k) { const R = GAME.progress(); R.perks[i] = k; GAME.keepProgress(); },
    startDemo(map) { // the town behind the opening screen, on the land last chosen there
      slot = null;
      const f = FRONT.stage(map || (has('UI', 'land') && UI.land())); GAME.home = f.home; f.sim.skyFrom = 150; /* late afternoon, so that the lamps are lit before long */ use(f.sim, true); VIEW.cam.z = innerWidth < 700 ? .72 : Math.max(.95, Math.min(1.35, innerWidth / 1500)); demoCam(performance.now()); prime();
    },
    setSpeed(v) { if (net()) NET.rate(v, GAME.paused); else GAME.speed = v; },
    pause(b, both) { if (net()) { if (both) NET.rate(GAME.speed, !!b); return; } GAME.paused = !!b; }, // in a shared world, opening a window does not stop your friend
    /* Playing with a friend: both browsers save the world, one save for each invite link, apart from the ordinary game. */
    hostNew(o) { keep(); hosting = o; NET.host(NET.newRoom(), o.name, hello => { hosting.friend = hello; return makeShared(); }, cleanName(o.town) || newName()); },
    joinShared(code, name, people, town) { keep(); NET.join(code, name, people, cleanName(town) || newName()); },
    hostNow() { NET.world(makeShared()); },
    shared() { // newest first
      const l = [], codes = new Set(pending.keys());
      try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(SHARED)) codes.add(k.slice(SHARED.length)); } } catch (e) { /* storage blocked */ }
      for (const code of codes) try {
        const { net: n, sim: s } = JSON.parse(sharedFile(code)); if (n.room.code !== code) continue;
        l.push({ code, friend: n.friend, town: cleanName(n.town), friendTown: cleanName(n.friendTown), saved: n.saved, map: s.map, age: s.players[n.me === 1 ? 1 : 0].age, secs: Math.round(s.tick * SIM.DT), loose: pending.has(code) });
      } catch (e) { /* not readable */ }
      return l.sort((a, b) => b.saved - a.saved);
    },
    loadShared(code) {
      try {
        const j = JSON.parse(sharedFile(code)), n = j && j.net; if (!n || n.room.code !== code) return false; const s = SIM.load(j.sim); s.me = n.me === 1 ? 1 : 0;
        NET.leave(); j.live = s; restore(j); NET.resume({ room: n.room, name: n.name, friend: n.friend, town: cleanName(n.town) || newName(), friendTown: n.friendTown, past: n.past, sim: s, speed: GAME.speed }); UI.net('state', 'title'); return true;
      } catch (e) { console.error(e); NET.leave(); return false; }
    },
    dropShared(code) { pending.delete(code); box.del(SHARED + code); },
    renameShared(code, name) { // Only our town, even when the other player hosts next time.
      const town = cleanName(name); if (!town) return false;
      if (net() && NET.room.code === code) {
        if (broken || GAME.sim.over) return false;
        if (town === NET.town) return true;
        NET.rename(town); return save(true);
      }
      try {
        const j = JSON.parse(sharedFile(code)); j.net.town = town;
        if (pending.has(code)) { pending.set(code, JSON.stringify(j)); return true; }
        return box.set(SHARED + code, JSON.stringify(j));
      } catch (e) { return false; }
    },
    cmd(o) {
      if (!GAME.sim || GAME.demo) return 'No game';
      const r = net() ? NET.cmd(GAME.sim.me, o) : GAME.sim.cmd(0, o);
      if (typeof r === 'string') { if (has('UI', 'toast')) UI.toast(r, 'error'); if (has('AUDIO', 'ui')) AUDIO.ui('error'); }
      return r;
    },
    save() { return save(false); },
    // Solo games that can be opened again, newest first: { id, name, kind, mission, map, people, age, secs, saved }. `here` marks the one being played.
    towns() {
      const l = index(); for (const id in mem) { const j = JSON.parse(mem[id]), i = l.findIndex(t => t.id === id); if (i >= 0) l.splice(i, 1); l.push(Object.assign(about(j, j.saved), { loose: true })); }
      for (const t of l) if (slot && !GAME.demo && t.id === slot.id) t.here = true; return l.sort((a, b) => b.saved - a.saved);
    },
    hasSave() { return GAME.towns().length > 0; },
    load(id) { // without an id, the newest
      const t = id || (GAME.towns()[0] || {}).id, s = t && (mem[t] || box.get(TOWN + t)); if (!s) return false;
      try { const j = JSON.parse(s); if (!j.id) j.id = t; return restore(j); } catch (e) { console.error(e); return false; }
    },
    dropTown(id) { if (slot && !GAME.demo && !GAME.sim.over && slot.id === id) return false; delete mem[id]; box.del(TOWN + id); box.set(LIST, JSON.stringify(index())); noSpace = false; return true; },
    get canRename() { return !broken && !!GAME.sim && !GAME.sim.mission && !GAME.sim.over && !!GAME.townName(); },
    renameCurrent(name) {
      if (!GAME.canRename) return false;
      // Use the open town's id, even if another save has the same name or was saved more recently.
      return net() ? GAME.renameShared(NET.room.code, name) : GAME.renameTown(slot.id, name);
    },
    renameTown(id, name) {
      name = cleanName(name); if (!name) return false;
      const t = box.get(TOWN + id); if (!t && !mem[id]) return false;
      if (t) try { if (!box.set(TOWN + id, JSON.stringify(Object.assign(JSON.parse(t), { name })))) return false; } catch (e) { return false; }
      if (mem[id]) mem[id] = JSON.stringify(Object.assign(JSON.parse(mem[id]), { name }));
      if (slot && slot.id === id) slot.name = name;
      if (!box.set(LIST, JSON.stringify(index().map(q => (q.id === id ? Object.assign(q, { name }) : q))))) box.del(LIST); // rebuild from the towns on the next visit
      return true;
    },
    /* A copy of a town as a file, because clearing a browser, or some browsers by themselves after a while, removes what a page has stored. */
    townFile(id = slot && slot.id) { if (slot && !GAME.demo && slot.id === id) save(true); return mem[id] || box.get(TOWN + id); },
    worldFile(code = NET.room && NET.room.code) {
      if (net() && NET.room.code === code) save(true);
      try {
        const j = JSON.parse(sharedFile(code)); j.net.room = { code }; // omit the connection token and browser id
        return JSON.stringify(j);
      } catch (e) { return null; }
    },
    addTown(text, separate = false) { // true or 'full' as for save, false for a duplicate link, a sentence for a bad file
      let j; try { j = readFile(text, separate); } catch (e) { return 'That file is not a town from this game, or it comes from a newer version.'; }
      if (j.net) {
        const n = j.net, code = n.room.code; if (sharedFile(code) || (net() && NET.room.code === code)) return false;
        const t = JSON.stringify({ v: 1, saved: n.saved, sim: j.sim, opts: { shared: true }, cam: j.cam, speed: j.speed, net: n });
        if (box.set(SHARED + code, t)) return true;
        pending.set(code, t); return 'full';
      }
      const m = j.sim.mission; j = { v: 1, id: m && CAMPAIGN.byId(m.id) ? 'mission-' + m.id : newId(), name: m ? '' : cleanName(j.name) || newName(), saved: Date.now(), sim: j.sim, opts: j.opts || null, cam: j.cam, speed: j.speed };
      if (m && (slot && !GAME.demo && slot.id === j.id || mem[j.id] || box.get(TOWN + j.id))) return 'You already have a save of that mission. Remove it first.';
      const t = JSON.stringify(j); if (!box.set(TOWN + j.id, t)) { mem[j.id] = t; return 'full'; }
      box.set(LIST, JSON.stringify(index().filter(q => q.id !== j.id).concat(about(j, j.saved)))); return true;
    },
    townName(p = GAME.sim && GAME.sim.me) {
      if (GAME.demo || !GAME.sim) return '';
      if (net()) return p === GAME.sim.me ? NET.town : p === 1 - GAME.sim.me ? NET.friendTown : '';
      return slot && p === GAME.sim.me ? slot.name : '';
    },
    resign() { // give up: everything falls, and the end screen follows
      const m = GAME.sim; if (!m || GAME.demo || m.over) return;
      for (const b of m.blds.slice()) if (b.p === 0) m.killB(b, -1);
      for (const u of m.units.slice()) if (u.p === 0) m.killU(u, -1);
      m.flush(); m.judge(); GAME.paused = false;
    },
    quit() {
      save(true); // Even a town left before the first order belongs in the list.
      if (window.NET) NET.leave(); if (/join=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); GAME.startDemo(); if (has('UI', 'showMenu')) UI.showMenu();
    },
  };
  let hosting = null; const net = () => !!window.NET && NET.active && !GAME.demo;
  function makeShared() {
    const o = hosting, f = o.friend || {}, seed = (Math.random() * 1e9 | 0) + 1, all = Object.keys(DATA.PEOPLES), rest = all.filter(k => k !== o.people && k !== f.people), fp = f.people || rest[seed % rest.length], left = all.filter(k => k !== o.people && k !== fp);
    const players = [{ people: o.people, level: null, name: o.name }, { people: fp, level: null, name: f.name || 'Your friend', human: true }];
    for (let i = 0; i < o.extra; i++) players.push({ people: left[(seed + i) % left.length], level: 'normal', name: RIVALS[i] });
    GAME.opts = { shared: true }; GAME.speed = 1; use(new SIM.Sim({ map: o.map, size: o.size, seed, players, rich: o.rich, mode: 'peace', level: 'normal' }), false); settle(); setTimeout(() => save(true), 50); return GAME.sim;
  }
  function settle() { const s = GAME.sim.starts[GAME.sim.me]; UI.lobbyOver(); VIEW.centerOn(s.x + 2, s.y + 2); VIEW.cam.z = innerWidth < 700 ? .8 : 1.15; prime(); }
  function netNews(kind, x) {
    if (kind === 'save') return save(true);
    if (kind === 'town') save(true);
    if (kind === 'world') { if (x) { GAME.opts = { shared: true }; use(NET.core.sim, false); settle(); } else VIEW.fresh(); kind = 'rate'; x = GAME.sim.me; }
    if (kind === 'rate' && NET.core) { GAME.speed = NET.core.speed; GAME.paused = NET.core.paused; }
    UI.net(kind, x); if (kind === 'state' && ['playing', 'lost', 'waiting'].includes(NET.state) && NET.state !== x) save(true);
    if (kind === 'state' && !NET.role && !GAME.demo && GAME.opts && GAME.opts.shared) GAME.quit(); // turned away
  }
  function restore(j) {
    const s = j.live || SIM.load(j.sim); slot = j.net ? null : { id: j.id || newId(), name: j.name || (s.mission ? '' : newName()) };
    use(s, false); GAME.opts = j.opts || null; if (j.cam) Object.assign(VIEW.cam, j.cam); GAME.speed = j.speed || 1; prime(); return true;
  }
  function pack() { return { v: 1, id: slot ? slot.id : undefined, name: slot ? slot.name : undefined, saved: Date.now(), sim: GAME.sim.toJSON(), opts: GAME.opts, cam: { x: VIEW.cam.x, y: VIEW.cam.y, z: VIEW.cam.z }, speed: GAME.speed }; }
  // true: stored. 'full': only kept until this page is closed, because the browser has no room or does not allow it.
  function save(quiet) {
    if (broken || !GAME.sim || GAME.demo || GAME.sim.over) return false;
    if (GAME.opts && GAME.opts.shared) { // both people keep a copy
      if (!net()) return false; const me = GAME.sim.me, F = GAME.sim.players[1 - me];
      const code = NET.room.code, j = pack();
      j.net = { room: NET.room, name: NET.name, friend: F.name, town: NET.town, friendTown: NET.friendTown, me, past: NET.core.past, saved: j.saved };
      const t = JSON.stringify(j);
      if (box.set(SHARED + code, t)) { pending.delete(code); return true; }
      if (!pending.has(code)) UI.toast('No room to save this shared world. It will last only until you close this page.', 'bad');
      pending.set(code, t); return 'full';
    }
    if (!slot) slot = { id: newId(), name: newName() }; const j = pack(), t = JSON.stringify(j);
    if (!box.set(TOWN + slot.id, t)) { mem[slot.id] = t; if (quiet && !noSpace) { noSpace = true; setTimeout(() => UI.toast(GAME.towns().length > 1 ? 'No room to save this game. Remove an old one under Your towns.' : 'This browser does not let the game be saved', 'bad'), 1500); } return 'full'; }
    delete mem[slot.id]; noSpace = false; box.set(LIST, JSON.stringify(index().filter(q => q.id !== slot.id).concat(about(j, j.saved)))); return true;
  }
  function demoCam(now) { // keep the town clear of the menu: to its right, or above it on a tall screen
    const h = GAME.home, a = now / 26000, z = VIEW.cam.z, r = innerWidth > 700 ? innerWidth * .19 / z / 64 : 0, u = innerWidth > 700 ? 0 : innerHeight * .2 / z / 32;
    VIEW.cam.x = h.x - r + u + Math.sin(a) * 1.5; VIEW.cam.y = h.y + r + u + Math.cos(a * 1.3) * 1.5;
  }
  /* A film is shown on the map: `show` = { sim: a world to look at, step(ms), gone() }, made by book.js. The real world waits meanwhile, or in
     a shared world plays on unseen. It has to be stopped before anything else can use the map. */
  let before = null;
  function show(w) { before = { x: VIEW.cam.x, y: VIEW.cam.y, z: VIEW.cam.z, on: VIEW.inputOn, sel: VIEW.sel.slice() }; GAME.show = w; VIEW.setSim(w.sim); VIEW.inputOn = false; w.step(0); prime(w.sim); }
  function endShow(quiet) { const w = GAME.show; if (!w) return; GAME.show = null; w.gone(); if (quiet) return; VIEW.setSim(GAME.sim); Object.assign(VIEW.cam, { x: before.x, y: before.y, z: before.z }); VIEW.inputOn = before.on; VIEW.select(before.sel.filter(id => GAME.sim.ents.has(id))); prime(); }
  function prime(sim = GAME.sim) { // paint the ground in view before the first frame shows
    const t = performance.now(); for (let i = 0; i < 16 && performance.now() - t < 900; i++) VIEW.draw(1, performance.now(), sim);
  }
  function use(sim, demo) {
    endShow(true);
    GAME.sim = sim; GAME.demo = demo; GAME.paused = false; acc = 0; autoAt = performance.now();
    if (has('ART_TERRAIN', 'warm')) ART_TERRAIN.warm(sim, window.SKY ? SKY.at(sim, VIEW.sky).look : null);
    VIEW.setSim(sim); VIEW.inputOn = !demo; UI.setSim(sim); if (!demo) UI.hideMenu();
  }
  function events(sim) {
    const ev = sim.ev; if (!ev.length) return; sim.ev = [];
    const c = VIEW.cam;
    for (const e of ev) {
      if (e.e === 'raid' || (e.e === 'ping' && (e.p == null || e.p === sim.me))) VIEW.ping(e.x, e.y, e.e === 'ping' ? '#ffd76a' : undefined);
      if (!GAME.show) VIEW.event(e); if (GAME.demo) continue;
      UI.event(e);
      if (!has('AUDIO', 'event')) continue;
      let vol = 1, pan = 0;
      if (e.x != null) {
        const seen = sim.revealed || sim.fog[(e.y | 0) * sim.W + (e.x | 0)] === 2;
        const dx = ((e.x - e.y) - (c.x - c.y)) * 32 * c.z / innerWidth, dy = ((e.x + e.y) - (c.x + c.y)) * 16 * c.z / innerHeight;
        vol = Math.max(0, 1.15 - Math.max(Math.abs(dx), Math.abs(dy)) * 1.5) * (seen ? 1 : 0); pan = Math.max(-1, Math.min(1, dx * 1.6));
        if (e.p === sim.me && ['loot', 'capture', 'level', 'herodown', 'heroback'].includes(e.e)) vol = Math.max(vol, .8);
        if (['age', 'wonder', 'alert', 'wave', 'built', 'trained', 'tech', 'raid'].includes(e.e)) vol = Math.max(vol, .7);
      }
      if (SOFT[e.e]) { if (e.e === 'voyage' && e.k === 'said') continue; if ((e.p === sim.me || e.e === 'marvel') && AUDIO.event) AUDIO.event({ e: SOFT[e.e], p: sim.me }, e.e === 'thanks' ? .5 : .8, 0, sim.me); continue; }
      if (vol > .02) AUDIO.event(e.e === 'raid' || e.e === 'goal' ? Object.assign({}, e, { e: e.e === 'raid' ? 'wave' : 'tech', p: e.e === 'goal' ? sim.me : e.p }) : e, Math.min(1, vol), pan, sim.me);
    }
    if (sim.over && !GAME.demo && !sim.told) {
      sim.told = true; if (slot) GAME.dropTown(slot.id); // Keep the name for the story at the end.
      if (sim.mission && sim.over.winner === 0) GAME.missionWon(sim); UI.over(sim);
    }
  }
  let bad = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(200, now - last); last = now; const sim = GAME.sim; if (!sim) return;
    try {
      let part = 1;
      if (net()) part = NET.advance(dt, now);
      else if (!GAME.paused) {
        acc += dt * (GAME.demo ? 1 : GAME.speed);
        const t0 = performance.now(); let n = 0;
        while (acc >= STEP) { sim.step(); acc -= STEP; if (++n > 2 && performance.now() - t0 > 24) { acc = Math.min(acc, STEP); break; } }
        if (sim.over && GAME.demo) { GAME.startDemo(); return; }
      }
      events(sim);
      if (GAME.show) { GAME.show.step(dt); if (GAME.show) VIEW.draw(1, now, GAME.show.sim); bad = 0; return; }
      if (GAME.demo) demoCam(now);
      VIEW.draw(net() ? (GAME.paused ? 1 : part) : GAME.paused ? 1 : Math.min(1, acc / STEP), now, sim);
      if (now - uiAt > 95) { uiAt = now; UI.update(sim); }
      if (!GAME.demo && !GAME.paused && now - autoAt > 60000) { autoAt = now; save(true); }
      bad = Math.max(0, bad - .1);
    } catch (e) { if (bad++ < 3) console.error(e); if (bad > 60 && !broken) { broken = true; UI.broken(!GAME.demo && !net()); } } // one bad frame passes; a game that keeps failing has to say so
  }
  function boot(state) {
    VIEW.init(document.getElementById('view'), document.getElementById('mini')); UI.init();
    moveIn(); let ok = false; if (state && state.v === 1) { try { ok = restore(state); } catch (e) { console.error(e); } }
    if (!ok) { GAME.startDemo(); UI.showMenu(); }
    requestAnimationFrame(t => { last = t; frame(t); });
    if (window.NET) {
      NET.on = netNews; NET.keepTime((ms, now) => { NET.advance(ms, now, 60); if (GAME.sim) events(GAME.sim); });
      const door = () => { const m = /^#join=([a-z0-9]{6,40})$/.exec(location.hash); if (m && !(net() && NET.room && NET.room.code === m[1])) { if (!GAME.demo) GAME.quit(); if (!GAME.loadShared(m[1])) UI.knock(m[1]); } }; door(); addEventListener('hashchange', door);
    }
  }
  // Leaving the tab never loses more than a moment of play.
  addEventListener('pagehide', () => save(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => (GAME.sim && !GAME.demo && !net() && !GAME.sim.over ? pack() : {}));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
