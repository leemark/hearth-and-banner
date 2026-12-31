'use strict';
/* Playing together. The host's browser keeps the world's clock; the guest's browser runs the same simulation and is
   told, for every tick, which orders were given. A friend who joins (or comes back, or drifts) is sent the whole world.
   Both browsers save it, so either can open it again and be the host. When both copies moved on apart, see compare().
   Host -> guest: name, world, f (ticks and orders), no (an order was refused), rate, say, hi, full, ver, send (your copy, please), differ, pick
   Guest -> host: hello, c (an order), a (still here, and how far), bad (worlds differ), rate, say, bye, take (my copy), pick
   Either player can also send town (their own new town name). Like chat, it stays out of the simulation.
   HOST and GUEST know nothing about networks, so tests can join them with a plain function. */
(function (root) {
  const inNode = typeof module !== 'undefined', STEP = 50, CHECK = 100, PIECE = 15000;
  const copy = o => JSON.parse(JSON.stringify(o));

  /* A world's past is a list of stretches [id, who, last tick, when]; who is 2 for both together, or the seat (0, 1) of whoever carried on alone.
     Two copies agree up to the last stretch they share. Under a minute apart, the longer one is kept. Otherwise the two people choose. */
  const SMALL = 1200, rid = () => Math.random().toString(36).slice(2, 10), endOf = l => (l.length ? l[l.length - 1][2] : 0);
  const compare = (a, b) => { let t = 0; for (let i = a.length - 1; i >= 0; i--) { const o = b.find(x => x[0] === a[i][0]); if (o) { t = Math.min(a[i][2], o[2]); break; } } const A = endOf(a) - t, B = endOf(b) - t; return { a: A, b: B, keep: Math.min(A, B) > SMALL ? 'ask' : B > A ? 'b' : 'a' }; };
  const okPast = l => (Array.isArray(l) ? l.filter(x => Array.isArray(x) && x.length === 4).slice(-80).map(x => [String(x[0]).slice(0, 12), +x[1] || 0, +x[2] || 0, +x[3] || 0]) : []);

  class HOST {
    constructor(sim, send, on = {}, me = 0, past = []) { this.me = me; this.them = 1 - me; this.past = past; this.cur = null; this.hold = false; this.sim = sim; this.send = send; this.on = on; this.log = []; this.live = false; this.sent = -1; this.acc = 0; this.h = null; this.heard = 0; this.at = 0; this.fixed = -1e9; this.speed = 1; this.paused = false; }
    cmd(p, o) { // applied at once here, and by the guest at the same tick
      o = copy(o); let r; const c = JSON.stringify(o); try { r = this.sim.cmd(p, o); } catch (e) { r = 'That did not work'; } if (this.live) this.log.push([this.sim.tick, p, JSON.parse(c)]); return r;
    }
    stretch(who) { if (this.cur === who) return; this.cur = who; this.past.push([rid(), who, this.sim.tick, Date.now()]); if (this.past.length > 80) this.past.shift(); }
    world(now) { this.stretch(2); const j = copy(this.sim.toJSON()); this.sim.adopt(j); this.log = []; this.live = true; this.sent = this.sim.tick; this.at = this.sim.tick; this.heard = now; this.h = null; this.send({ k: 'world', sim: j, speed: this.speed, paused: this.paused, me: this.them, past: this.past }); }
    lost() { this.live = false; this.log = []; }
    rate(speed, paused, by) { this.speed = [1, 1.5, 2, 3].includes(speed) ? speed : this.speed; this.paused = !!paused; this.send({ k: 'rate', speed: this.speed, paused: this.paused, by }); }
    get waiting() { return this.live && this.sim.tick - this.at > 160; } // the friend's computer has fallen behind
    advance(ms, now, budget = 24) {
      if (this.live && now - this.heard > 9000) { this.lost(); if (this.on.quiet) this.on.quiet(); }
      if (this.paused || this.hold || this.waiting) this.acc = 0;
      else {
        this.acc += ms * this.speed; const t0 = Date.now(); let n = 0;
        while (this.acc >= STEP) { if (!this.live) this.stretch(this.me); this.sim.step(); this.acc -= STEP; const l = this.past[this.past.length - 1]; l[2] = this.sim.tick; l[3] = Date.now(); if (this.live && this.sim.tick % CHECK === 0) { this.flush(); this.h = [this.sim.tick, this.sim.hash()]; } if (++n > 2 && Date.now() - t0 > budget) { this.acc = Math.min(this.acc, STEP); break; } }
      }
      this.flush(); return Math.min(1, this.acc / STEP);
    }
    flush() { if (!this.live || (!this.log.length && this.sim.tick === this.sent)) return; const m = { k: 'f', t: this.sent = this.sim.tick }; if (this.log.length) { m.c = this.log; this.log = []; } if (this.h) { m.h = this.h; this.h = null; } this.send(m); }
    hear(m, now) {
      this.heard = now;
      if (m.k === 'c') { if (!this.live) return; const r = this.cmd(this.them, m.o || {}); if (typeof r === 'string') this.send({ k: 'no', t: r }); }
      else if (m.k === 'a') { this.at = Math.max(this.at, +m.t || 0); }
      else if (m.k === 'bad') { if (now - this.fixed > 4000) { this.fixed = now; this.world(now); } }
      else if (m.k === 'rate') { this.rate(m.speed, m.paused, this.them); if (this.on.rate) this.on.rate(this.them); }
    }
  }

  class GUEST {
    constructor(send, on = {}, sim = null, past = []) { this.past = past; this.sim = sim; this.send = send; this.on = on; this.speed = 1; this.paused = false; this.fixes = 0; this.wipe(); }
    wipe() { this.limit = 0; this.q = []; this.hs = []; this.acc = 0; this.asked = false; }
    cmd(o) { this.send({ k: 'c', o }); return true; }
    rate(speed, paused) { this.send({ k: 'rate', speed, paused }); }
    get lag() { return this.limit - this.sim.tick; }
    hear(m, make) {
      if (m.k === 'world') { const me = m.me === 0 ? 0 : 1, first = !this.sim || this.sim.me !== me; if (!this.sim) this.sim = make(m.sim); else this.sim.adopt(m.sim); this.sim.me = me; this.past = okPast(m.past); this.wipe(); this.limit = this.sim.tick; this.speed = m.speed; this.paused = m.paused; this.send({ k: 'a', t: this.sim.tick }); if (this.on.world) this.on.world(first); }
      else if (!this.sim) return;
      else if (m.k === 'f') { this.limit = m.t; if (m.c) for (const c of m.c) this.q.push(c); if (m.h) this.hs.push(m.h); this.due(); }
      else if (m.k === 'rate') { this.speed = m.speed; this.paused = m.paused; if (this.on.rate) this.on.rate(m.by); }
      else if (m.k === 'no') { if (this.on.no) this.on.no(m.t); }
    }
    due() { while (this.q.length && this.q[0][0] <= this.sim.tick) { const [, p, o] = this.q.shift(); try { this.sim.cmd(p, o); } catch (e) { /* it failed the same way for the host */ } } }
    advance(ms, budget = 24) {
      if (!this.sim) return 1; const lag = this.lag;
      // Finish the last few ticks even on pause. Orders on the paused tick (such as a vote) must reach both towns.
      if (!this.paused || lag > 0) {
        this.acc += ms * this.speed * (lag > 4 ? Math.min(12, 1 + (lag - 4) * .12) : lag < 1 ? .85 : 1); const t0 = Date.now(); let n = 0;
        while (this.acc >= STEP && this.sim.tick < this.limit) {
          this.due(); this.sim.step(); this.acc -= STEP; const t = this.sim.tick, l = this.past[this.past.length - 1]; if (l) { l[2] = t; l[3] = Date.now(); }
          while (this.hs.length && this.hs[0][0] <= t) { const h = this.hs.shift(); if (h[0] === t && h[1] !== this.sim.hash() && !this.asked) { this.asked = true; this.fixes++; this.send({ k: 'bad', t }); } }
          if (++n > 2 && Date.now() - t0 > budget) break;
        }
        this.due(); this.acc = Math.min(this.acc, STEP);
      }
      return Math.min(1, this.acc / STEP);
    }
  }
  // Long messages travel in pieces: '+' means more to come, '.' is the last one.
  const cut = s => { const l = []; for (let i = 0; i < s.length; i += PIECE) l.push((i + PIECE < s.length ? '+' : '.') + s.slice(i, i + PIECE)); return l; };
  const joiner = fn => { let b = []; return s => { if (typeof s !== 'string') return; b.push(s.slice(1)); if (b.length > 4000) b = []; if (s[0] === '.') { const t = b.join(''); b = []; let m = null; try { m = JSON.parse(t); } catch (e) { return; } if (m && typeof m === 'object') fn(m); } }; };
  if (inNode) { module.exports = { HOST, GUEST, cut, joiner, compare }; return; }

  /* ---------- the link between two browsers ---------- */
  const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
  const SITE = 'https://leemark.github.io/hearth-and-banner/', PRE = 'hearthbanner-', V = 2;
  const code = n => { const A = 'abcdefghjkmnpqrstuvwxyz23456789', r = new Uint8Array(n); crypto.getRandomValues(r); return [...r].map(v => A[v % A.length]).join(''); };
  const mark = () => { let h = 7; const s = V + SIM.Sim.toString() + JSON.stringify(DATA) + Object.values(PEACE).join() + Object.values(COUNCIL).join() + JSON.stringify(COUNCIL.plans) + Object.values(HOMES).join() + Object.values(LAND).join() + Object.values(PROJECTS).join() + Object.values(VOYAGES).join() + Object.values(RAILS).join() + JSON.stringify([VOYAGES.SEA, VOYAGES.LAND]) + Object.values(STORIES).join() + JSON.stringify(STORIES.ALL, (k, v) => typeof v === 'function' ? '' + v : v) + AI.think; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return h; }; // both must run the same rules
  const lib = () => new Promise((ok, no) => { if (root.Peer) return ok(); const s = document.createElement('script'); s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous'; s.onload = () => (root.Peer ? ok() : no()); s.onerror = no; document.head.append(s); });
  const clean = (t, n) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, n);
  const person = () => { let f = ''; try { f = localStorage.getItem('hearth-and-banner-friend'); if (!f) localStorage.setItem('hearth-and-banner-friend', f = code(16)); } catch (e) { f = NET.fid = NET.fid || code(16); } return f; }; // tells one friend from another
  let peer = null, conn = null, retry = 0, beat = 0, life = 0, worker = null, mode = 'claim'; // claim: answer to the world's code. call: ring whoever does

  const NET = root.NET = {
    role: null, state: 'off', why: '', room: null, friend: '', town: '', friendTown: '', core: null, differ: null, solo: false, on: () => { }, // state: off, opening, waiting, joining, differ, playing, lost. solo: go on when alone
    get active() { return !!NET.role && !!NET.core && !!NET.core.sim; },
    get resting() { return NET.active && NET.state !== 'playing' && (NET.role === 'guest' || NET.core.hold); }, // nobody's time passes until the friend is back
    link() { const l = root.location, here = l.protocol === 'https:' && /github\.io$/.test(l.hostname) || /^(localhost|127\.0\.0\.1)$/.test(l.hostname); return (here ? l.href.split('#')[0] : SITE) + '#join=' + NET.room.code; },
    newRoom: () => ({ code: code(12), token: code(16), fid: null }),
    // Backups keep the link and both seats, but never reuse a browser's connection token or friend id.
    fromFile(n, separate) {
      const c = n.room.code, past = okPast(n.past);
      const stretch = a => typeof a[0] === 'string' && /^[a-z0-9]{1,12}$/.test(a[0]) && [0, 1, 2].includes(a[1]) && Number.isSafeInteger(a[2]) && a[2] >= 0 && Number.isSafeInteger(a[3]);
      if (typeof c !== 'string' || !/^[a-z0-9]{6,40}$/.test(c) || ![0, 1].includes(n.me) || typeof n.name !== 'string' || typeof n.friend !== 'string' || !Array.isArray(n.past) || past.length !== n.past.length || !n.past.every(stretch)) throw new Error('Invalid shared world');
      const room = NET.newRoom(); if (!separate) room.code = c;
      return { room, name: clean(n.name, 20) || 'Your friend', friend: clean(n.friend, 20) || 'Your friend', town: clean(n.town, 28), friendTown: clean(n.friendTown, 28), me: n.me, past, saved: Date.now() };
    },
    // Opens the door. begin(hello) must return the world, and is called when a friend first arrives if there is none yet.
    host(room, name, begin, town) { NET.leave(); NET.role = 'host'; NET.room = room; NET.name = name; NET.town = clean(town, 28); NET.begin = begin; open('claim'); },
    world(sim) { NET.solo = true; hosting(sim, []); },
    // Opens a saved world again, from either side: be the host if nobody is there yet, and otherwise join.
    resume(o) { NET.leave(); NET.room = o.room; NET.name = o.name; NET.friend = o.friend; NET.town = clean(o.town, 28); NET.friendTown = clean(o.friendTown, 28); hosting(o.sim, okPast(o.past), true); NET.core.speed = o.speed || 1; open('claim'); },
    alone() { if (NET.role === 'guest') hosting(NET.core.sim, NET.core.past); NET.solo = true; NET.core.hold = false; NET.on('state', NET.state); },
    join(c, name, people, town) { NET.leave(); NET.room = { code: c, token: code(16), fid: null }; NET.name = name; NET.town = clean(town, 28); NET.people = people; visiting(null, []); open('call'); },
    pick(w) { if (NET.differ) { NET.differ.mine = w; post({ k: 'pick', w }); agree(); NET.on('differ'); } },
    cmd(p, o) { return NET.resting || NET.state === 'differ' ? 'The world is resting until you are both here' : NET.core.cmd(...(NET.role === 'host' ? [p, o] : [o])); },
    rate(speed, paused) { if (NET.role === 'host') { NET.core.rate(speed, paused, NET.core.me); NET.on('rate', NET.core.me); } else NET.core.rate(speed, paused); },
    say(t) { t = clean(t, 200); if (t) { post({ k: 'say', t }); NET.on('say', { mine: true, t }); } },
    rename(town) { NET.town = town; post({ k: 'town', town }); },
    advance(ms, now, budget) { return NET.role === 'host' ? NET.core.advance(ms, now, budget) : NET.core.advance(ms, budget); },
    leave() {
      if (conn && conn.open) try { conn.send('.' + JSON.stringify({ k: 'bye' })); } catch (e) { /* already gone */ }
      life++; clearTimeout(retry); clearInterval(beat); const p = peer, c = conn; peer = conn = null; setTimeout(() => { if (c) c.close(); if (p) p.destroy(); }, 150); NET.role = NET.core = NET.differ = NET.people = NET.begin = null; NET.state = 'off'; NET.why = NET.friend = NET.town = NET.friendTown = ''; NET.solo = false;
    },
  };
  function hosting(sim, past, hold = !NET.solo) { const o = NET.core; NET.role = 'host'; const c = NET.core = new HOST(sim, post, { quiet: () => gone(), rate: by => NET.on('rate', by) }, sim.me || 0, past); c.hold = hold; if (o) { c.speed = o.speed; c.paused = o.paused; } }
  function visiting(sim, past) { const o = NET.core; NET.role = 'guest'; const c = NET.core = new GUEST(post, { world: first => { NET.solo = false; NET.differ = null; NET.on('world', first); set('playing'); }, rate: by => NET.on('rate', by), no: t => NET.on('no', t) }, sim, past); if (o) { c.speed = o.speed; c.paused = o.paused; } }
  function set(state, why = '') { const was = NET.state; NET.state = state; NET.why = why; if (was !== state || why) NET.on('state', was); }
  function post(m) { if (conn && conn.open) try { for (const s of cut(JSON.stringify(m))) conn.send(s); } catch (e) { /* the close event follows */ } }
  function hearTown(m) { // A friend can change only their own label, whichever of us is hosting.
    if (NET.state !== 'playing' || typeof m.town !== 'string') return;
    const town = clean(m.town, 28).trimEnd();
    if (town && town !== NET.friendTown) { NET.friendTown = town; NET.on('town'); }
  }
  function gone() { // the other side is not there any more
    NET.differ = null; if (NET.core && NET.core.lost) NET.core.lost(); const c = conn; conn = null; if (c) try { c.close(); } catch (e) { /* fine */ }
    if (NET.role === 'guest') { set('lost', 'gone'); again(2500); }
    else if (NET.role === 'host' && NET.core) { NET.core.hold = !NET.solo; if (NET.state === 'playing' || NET.state === 'differ') set('waiting', 'gone'); if (mode === 'call') again(2500); }
  }
  function again(ms, m = mode) { clearTimeout(retry); const l = life; retry = setTimeout(() => { if (l === life && NET.state !== 'playing' && NET.state !== 'differ') { if (m === 'call' && mode === 'call') call(); else open(m); } }, ms); }
  async function open(m) {
    mode = m; const l = life, have = NET.core && NET.core.sim;
    if (m === 'claim' && NET.role === 'guest' && have) hosting(NET.core.sim, NET.core.past); // nobody has the world open, so this copy can
    set(NET.role === 'host' ? (NET.state === 'waiting' ? 'waiting' : 'opening') : have ? 'lost' : 'joining');
    try { await lib(); } catch (e) { if (l === life) { set('off', 'blocked'); if (have) again(20000); } return; } if (l !== life || mode !== m) return;
    if (peer) { const o = peer; peer = null; o.destroy(); } const p = peer = m === 'claim' ? new Peer(PRE + NET.room.code, { token: NET.room.token }) : new Peer();
    p.on('open', () => { if (p !== peer) return; if (m === 'call') call(); else if (NET.state !== 'playing' && NET.state !== 'differ') set('waiting'); });
    p.on('connection', c => { if (p === peer) greet(c); });
    p.on('disconnected', () => { setTimeout(() => { if (p === peer && !p.destroyed && p.disconnected) try { p.reconnect(); } catch (e) { /* tried */ } }, 3000); });
    p.on('error', e => {
      if (p !== peer) return; const t = e && e.type, busy = NET.state === 'playing' || NET.state === 'differ'; if (busy) return; const mine = NET.core && NET.core.sim;
      if (t === 'peer-unavailable') { if (mine) again(500 + Math.random() * 2500, 'claim'); else { set('joining', 'away'); again(5000); } }
      else if (t === 'unavailable-id') { if (mine) again(300, 'call'); else { set('opening', 'taken'); again(6000); } } // the friend has it open already
      else if (t === 'browser-incompatible') set('off', 'browser');
      else { set(NET.state, 'service'); if (p.destroyed || p.disconnected) again(8000); }
    });
    clearInterval(beat); beat = setInterval(() => {
      if (NET.role === 'guest' && NET.core.sim) post({ k: 'a', t: NET.core.sim.tick }); else post({ k: 'hi' });
      if (conn && (NET.state === 'playing' || NET.state === 'differ') && performance.now() - NET.heard > 9000) gone();
    }, 1000);
  }
  function call() { // ring whoever has the world open
    if (!peer || peer.destroyed) return open('call'); if (peer.disconnected) { try { peer.reconnect(); } catch (e) { /* next time */ } return again(3000); }
    if (conn) { const o = conn; conn = null; try { o.close(); } catch (e) { /* fine */ } }
    const c = conn = peer.connect(PRE + NET.room.code, { reliable: true, serialization: 'raw' });
    const l = life, slow = setTimeout(() => { if (l === life && c === conn && !c.open) { set(NET.state, 'route'); again(1500); } }, 20000);
    c.on('open', () => {
      clearTimeout(slow); if (c !== conn) return; NET.heard = performance.now(); if (NET.role === 'host') visiting(NET.core.sim, NET.core.past);
      // Each player brings their own town name, even if the other copy of the world is newer.
      const s = NET.core.sim; post({ k: 'hello', v: mark(), name: NET.name, town: NET.town, people: NET.people, fid: person(), past: s ? NET.core.past : null, pops: s ? pops(s) : null });
    });
    c.on('data', joiner(m => {
      if (c !== conn) return; NET.heard = performance.now();
      if (m.k === 'full' || m.k === 'ver') { const k = m.k; NET.on('save'); NET.leave(); set('off', k); return; }
      if (m.k === 'bye') { gone(); return; } if (m.k === 'say') { NET.on('say', { t: clean(m.t, 200) }); return; }
      if (m.k === 'town') return hearTown(m);
      if (m.k === 'name') {
        NET.friend = clean(m.n, 20); NET.friendTown = clean(m.town, 28); NET.room.fid = clean(m.fid, 40);
        if (!NET.core.sim && m.home) { NET.town = clean(m.home, 28) || NET.town; NET.name = clean(m.player, 20) || NET.name; }
        return;
      }
      if (m.k === 'send') { post({ k: 'take', sim: NET.core.sim.toJSON(), past: NET.core.past }); return; }
      if (m.k === 'differ') { NET.differ = { h: m.h, g: m.g }; set('differ'); return; }
      if (m.k === 'pick') { if (NET.differ) { NET.differ.theirs = m.w; NET.on('differ'); } return; }
      NET.core.hear(m, j => SIM.load(j));
    }));
    c.on('close', () => { clearTimeout(slow); if (c === conn) gone(); }); c.on('error', () => { if (c === conn) { set(NET.state, 'route'); gone(); } });
  }
  const pops = s => [0, 1].map(i => s.units.filter(u => u.p === i).length);
  const about = (past, alone, pop) => ({ tick: endOf(past), alone, when: past.length ? past[past.length - 1][3] : 0, pops: [0, 1].map(i => +(pop && pop[i]) || 0) });
  function admit() { const C = NET.core; NET.differ = null; NET.solo = true; C.hold = false; C.sim.players[C.them].name = NET.friend; C.sim.players[C.me].name = NET.name; C.world(performance.now()); set('playing'); }
  function agree() { const d = NET.differ; if (NET.role !== 'host' || !d || !d.mine || d.mine !== d.theirs) return; if (d.mine === 'g') post({ k: 'send' }); else admit(); } // both have to choose the same copy
  function greet(c) { // the host answers the door
    let in_ = false; const drop = k => { try { c.send('.' + JSON.stringify({ k })); } catch (e) { /* gone */ } setTimeout(() => c.close(), 500); };
    c.on('data', joiner(m => {
      const now = performance.now();
      if (m.k === 'hello') {
        if (m.v !== mark()) return drop('ver'); const R = NET.room, fid = clean(m.fid, 40);
        if (conn && conn !== c && conn.open && (NET.state === 'playing' || NET.state === 'differ') && fid !== R.fid) return drop('full');
        const old = conn; conn = c; in_ = true; NET.heard = now; if (old && old !== c) try { old.close(); } catch (e) { /* fine */ }
        if (NET.core && NET.core.live) NET.core.lost(); R.fid = fid;
        // A player who lost their copy can come back through the link. The host still has both towns.
        const back = NET.core && !m.past && (NET.friendTown || NET.core.past.some(a => a[1] === 2));
        NET.friend = back ? NET.core.sim.players[NET.core.them].name : clean(m.name, 20) || 'Your friend';
        if (!back || !NET.friendTown) NET.friendTown = clean(m.town, 28);
        if (!NET.core) NET.world(NET.begin({ name: NET.friend, people: DATA.PEOPLES[m.people] ? m.people : null }));
        post({ k: 'name', n: NET.name, town: NET.town, fid: person(), home: back ? NET.friendTown : undefined, player: back ? NET.friend : undefined }); const C = NET.core, past = okPast(m.past), d = past.length ? compare(C.past, past) : { keep: 'a' };
        if (d.keep === 'a') return admit(); C.hold = true;
        if (d.keep === 'b') return post({ k: 'send' });
        NET.differ = { h: about(C.past, d.a, pops(C.sim)), g: about(past, d.b, m.pops) }; post({ k: 'differ', h: NET.differ.h, g: NET.differ.g }); set('differ'); return;
      }
      if (!in_ || c !== conn || !NET.core) return; NET.heard = now;
      if (m.k === 'bye') return gone(); if (m.k === 'say') { NET.core.heard = now; NET.on('say', { t: clean(m.t, 200) }); return; }
      if (m.k === 'town') return hearTown(m);
      if (NET.core.live) return NET.core.hear(m, now);
      if (m.k === 'pick' && NET.differ) { NET.differ.theirs = m.w; NET.on('differ'); agree(); }
      else if (m.k === 'take') { // the friend's copy is the one to go on with
        const C = NET.core; try { const s = SIM.load(m.sim); if (!s.peace || !s.players[1]) throw new Error('not a shared world'); C.sim.adopt(m.sim); C.past = okPast(m.past); C.cur = null; } catch (e) { console.error(e); } admit(); NET.on('world', false);
      }
    }));
    c.on('close', () => { if (c === conn) gone(); });
  }
  // A hidden tab stops drawing, and browsers slow its timers. A small worker keeps the shared world going.
  NET.keepTime = fn => {
    let last = performance.now(); const tick = () => { const n = performance.now(), d = n - last; last = n; if (document.hidden && NET.active) fn(Math.min(1500, d), n); };
    try { worker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),100)'], { type: 'text/javascript' }))); worker.onmessage = tick; worker.onerror = () => { worker = null; setInterval(tick, 250); }; } catch (e) { setInterval(tick, 250); }
  };
  addEventListener('pagehide', () => { if (conn && conn.open) try { conn.send('.' + JSON.stringify({ k: 'bye' })); } catch (e) { /* closing anyway */ } });
})(typeof window !== 'undefined' ? window : globalThis);
