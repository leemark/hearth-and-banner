'use strict';
/* Glue: the frame loop, starting, pausing, saving and leaving games. */
(function () {
  const KEY = 'hearth-and-banner-save', STEP = SIM.DT * 1000;
  let acc = 0, last = 0, uiAt = 0, autoAt = 0, memSave = null;
  const has = (m, f) => window[m] && typeof window[m][f] === 'function';
  const ROAD = 'hearth-and-banner-campaign'; let road = null; // campaign progress: { done, met, hero, perks, level }
  const SOFT = { found: 'tech', marvel: 'wonder', friends: 'level', met: 'capture', thanks: 'loot', peacewin: 'wonder' }; // peaceful news borrows sounds the game already has
  const RIVALS = ['Lady Ysolde', 'Baron Hask', 'Queen Maerwen'];

  const GAME = window.GAME = {
    sim: null, speed: 1, paused: false, demo: false,
    start(o) {
      const seed = o.seed || (Math.random() * 1e9 | 0) + 1, folk = Object.keys(DATA.PEOPLES).filter(k => k !== o.people);
      const players = [{ people: o.people, level: null, name: 'You' }];
      for (let i = 0; i < (o.opponents || 1); i++) players.push({ people: folk[(seed + i) % folk.length], level: o.level || 'normal', name: RIVALS[i] });
      GAME.opts = o; use(new SIM.Sim({ map: o.map, size: o.size, seed, players, rich: o.rich, mode: o.mode, level: o.level }), false);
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
      GAME.opts = { mission: i }; use(CAMPAIGN.create({ id: M.id, level: R.level, lv, xp, perks: R.perks.slice(0, i).filter(Boolean) }), false);
      const s = GAME.sim.starts[0]; VIEW.centerOn(s.x + 2, s.y + 2); VIEW.cam.z = innerWidth < 700 ? .8 : 1.15; prime(); save(true); return true;
    },
    missionWon(sim) { // the Captain takes at least one level from every mission
      const R = GAME.progress(), i = CAMPAIGN.indexOf(sim.mission.id), M = CAMPAIGN.MISSIONS[i]; if (i < 0) return;
      R.done = Math.max(R.done, i + 1); const met = new Set(R.met[M.id] || []); for (const g of M.goals) if (g.opt && sim.mission.got[g.id]) met.add(g.id); R.met[M.id] = [...met];
      R.xp[i + 1] = Math.max(R.xp[i + 1] || 0, sim.players[0].heroXp || 0, DATA.HERO_XP[Math.min(5, i + 2)]); GAME.keepProgress();
    },
    pickPerk(i, k) { const R = GAME.progress(); R.perks[i] = k; GAME.keepProgress(); },
    startDemo() {
      const maps = Object.keys(DATA.MAPS), map = maps[Math.random() * maps.length | 0], seed = (Math.random() * 1e9 | 0) + 1;
      use(new SIM.Sim({ map, size: 'small', seed, rich: true, revealed: true, players: [{ people: 'sunmere', level: 'hard', name: 'A' }, { people: 'karhold', level: 'hard', name: 'B' }] }), true);
      const s = GAME.sim.starts[0]; GAME.home = { x: s.x + 2, y: s.y + 2 }; VIEW.centerOn(s.x + 2, s.y + 2); VIEW.cam.z = 1.1; demoCam(performance.now()); prime();
    },
    setSpeed(v) { GAME.speed = v; },
    pause(b) { GAME.paused = !!b; },
    cmd(o) {
      if (!GAME.sim || GAME.demo) return 'No game';
      const r = GAME.sim.cmd(0, o);
      if (typeof r === 'string') { if (has('UI', 'toast')) UI.toast(r, 'error'); if (has('AUDIO', 'ui')) AUDIO.ui('error'); }
      return r;
    },
    save() { return save(false); },
    hasSave() { try { return !!(localStorage.getItem(KEY) || memSave); } catch (e) { return !!memSave; } },
    load() {
      let t = memSave; try { t = localStorage.getItem(KEY) || memSave; } catch (e) { /* storage blocked */ }
      if (!t) return false;
      try { return restore(JSON.parse(t)); } catch (e) { console.error(e); return false; }
    },
    resign() { // give up: everything falls, and the end screen follows
      const m = GAME.sim; if (!m || GAME.demo || m.over) return;
      for (const b of m.blds.slice()) if (b.p === 0) m.killB(b, -1);
      for (const u of m.units.slice()) if (u.p === 0) m.killU(u, -1);
      m.flush(); m.judge(); GAME.paused = false;
    },
    quit() { if (GAME.sim && !GAME.demo && !GAME.sim.over) save(true); GAME.startDemo(); if (has('UI', 'showMenu')) UI.showMenu(); },
  };
  function restore(j) {
    use(SIM.load(j.sim), false); GAME.opts = j.opts || null; if (j.cam) Object.assign(VIEW.cam, j.cam); GAME.speed = j.speed || 1; prime(); return true;
  }
  function pack() { return { v: 1, sim: GAME.sim.toJSON(), opts: GAME.opts, cam: { x: VIEW.cam.x, y: VIEW.cam.y, z: VIEW.cam.z }, speed: GAME.speed }; }
  function save() {
    if (!GAME.sim || GAME.demo || GAME.sim.over) return false;
    const t = JSON.stringify(pack()); memSave = t; try { localStorage.setItem(KEY, t); } catch (e) { /* kept in memory for this visit */ } return true;
  }
  function demoCam(now) { const h = GAME.home, a = now / 26000; const d = innerWidth > 900 ? innerWidth * .27 / VIEW.cam.z / 64 : 0; VIEW.cam.x = h.x - d + Math.sin(a) * 2; VIEW.cam.y = h.y + d + Math.cos(a * 1.3) * 2; } // keep the town beside the menu
  function prime() { // paint the ground in view before the first frame shows
    const t = performance.now(); for (let i = 0; i < 16 && performance.now() - t < 900; i++) VIEW.draw(1, performance.now(), GAME.sim);
  }
  function use(sim, demo) {
    GAME.sim = sim; GAME.demo = demo; GAME.paused = false; acc = 0; autoAt = performance.now();
    if (has('ART_TERRAIN', 'warm')) ART_TERRAIN.warm(sim);
    VIEW.setSim(sim); VIEW.inputOn = !demo; UI.setSim(sim); if (!demo) UI.hideMenu();
  }
  function events(sim) {
    const ev = sim.ev; if (!ev.length) return; sim.ev = [];
    const c = VIEW.cam;
    for (const e of ev) {
      if (e.e === 'raid' || e.e === 'ping') VIEW.ping(e.x, e.y, e.e === 'ping' ? '#ffd76a' : undefined);
      VIEW.event(e); if (GAME.demo) continue;
      UI.event(e);
      if (!has('AUDIO', 'event')) continue;
      let vol = 1, pan = 0;
      if (e.x != null) {
        const seen = sim.revealed || sim.fog[(e.y | 0) * sim.W + (e.x | 0)] === 2;
        const dx = ((e.x - e.y) - (c.x - c.y)) * 32 * c.z / innerWidth, dy = ((e.x + e.y) - (c.x + c.y)) * 16 * c.z / innerHeight;
        vol = Math.max(0, 1.15 - Math.max(Math.abs(dx), Math.abs(dy)) * 1.5) * (seen ? 1 : 0); pan = Math.max(-1, Math.min(1, dx * 1.6));
        if (e.p === 0 && ['loot', 'capture', 'level', 'herodown', 'heroback'].includes(e.e)) vol = Math.max(vol, .8);
        if (['age', 'wonder', 'alert', 'wave', 'built', 'trained', 'tech', 'raid'].includes(e.e)) vol = Math.max(vol, .7);
      }
      if (SOFT[e.e]) { if ((e.p === 0 || e.e === 'marvel') && AUDIO.event) AUDIO.event({ e: SOFT[e.e], p: 0 }, e.e === 'thanks' ? .5 : .8, 0); continue; }
      if (vol > .02) AUDIO.event(e.e === 'raid' || e.e === 'goal' ? Object.assign({}, e, { e: e.e === 'raid' ? 'wave' : 'tech', p: e.e === 'goal' ? 0 : e.p }) : e, Math.min(1, vol), pan);
    }
    if (sim.over && !GAME.demo && !sim.told) { sim.told = true; memSave = null; try { localStorage.removeItem(KEY); } catch (e) { /* fine */ } if (sim.mission && sim.over.winner === 0) GAME.missionWon(sim); UI.over(sim); }
  }
  let bad = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(200, now - last); last = now; const sim = GAME.sim; if (!sim) return;
    try {
      if (!GAME.paused) {
        const warm = GAME.demo && sim.tick < 4200; acc += dt * (warm ? 30 : GAME.demo ? 1 : GAME.speed);
        const t0 = performance.now(); let n = 0;
        while (acc >= STEP) { sim.step(); acc -= STEP; if (++n > 2 && performance.now() - t0 > (warm ? 9 : 24)) { acc = Math.min(acc, STEP); break; } }
        if (sim.over && GAME.demo) { GAME.startDemo(); return; }
      }
      events(sim);
      if (GAME.demo) demoCam(now);
      VIEW.draw(GAME.paused ? 1 : Math.min(1, acc / STEP), now, sim);
      if (now - uiAt > 95) { uiAt = now; UI.update(sim); }
      if (!GAME.demo && !GAME.paused && now - autoAt > 60000) { autoAt = now; save(true); }
      bad = 0;
    } catch (e) { if (bad++ < 3) console.error(e); }
  }
  function boot(state) {
    VIEW.init(document.getElementById('view'), document.getElementById('mini')); UI.init();
    let ok = false; if (state && state.v === 1) { try { ok = restore(state); } catch (e) { console.error(e); } }
    if (!ok) { GAME.startDemo(); UI.showMenu(); }
    requestAnimationFrame(t => { last = t; frame(t); });
  }
  // Leaving the tab never loses more than a moment of play.
  addEventListener('pagehide', () => save(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => (GAME.sim && !GAME.demo && !GAME.sim.over ? pack() : {}));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
