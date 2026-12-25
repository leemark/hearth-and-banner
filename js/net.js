'use strict';
/* Playing together. The host's browser keeps the world's clock; the guest's browser runs the same simulation and is
   told, for every tick, which orders were given. A friend who joins (or comes back, or drifts) is sent the whole world.
   Host -> guest: world, f (ticks and orders), no (an order was refused), rate, say, hi, full, ver
   Guest -> host: hello, c (an order), a (still here, and how far), bad (worlds differ), rate, say, bye
   HOST and GUEST know nothing about networks, so tests can join them with a plain function. */
(function (root) {
  const inNode = typeof module !== 'undefined', STEP = 50, CHECK = 100, PIECE = 15000;
  const copy = o => JSON.parse(JSON.stringify(o));

  class HOST {
    constructor(sim, send, on = {}) { this.sim = sim; this.send = send; this.on = on; this.log = []; this.live = false; this.sent = -1; this.acc = 0; this.h = null; this.heard = 0; this.at = 0; this.fixed = -1e9; this.speed = 1; this.paused = false; }
    cmd(p, o) { // applied at once here, and by the guest at the same tick
      o = copy(o); let r; const c = JSON.stringify(o); try { r = this.sim.cmd(p, o); } catch (e) { r = 'That did not work'; } if (this.live) this.log.push([this.sim.tick, p, JSON.parse(c)]); return r;
    }
    world(now) { const j = copy(this.sim.toJSON()); this.sim.adopt(j); this.log = []; this.live = true; this.sent = this.sim.tick; this.at = this.sim.tick; this.heard = now; this.h = null; this.send({ k: 'world', sim: j, speed: this.speed, paused: this.paused }); }
    lost() { this.live = false; this.log = []; }
    rate(speed, paused, by) { this.speed = [1, 1.5, 2, 3].includes(speed) ? speed : this.speed; this.paused = !!paused; this.send({ k: 'rate', speed: this.speed, paused: this.paused, by }); }
    get waiting() { return this.live && this.sim.tick - this.at > 160; } // the friend's computer has fallen behind
    advance(ms, now, budget = 24) {
      if (this.live && now - this.heard > 9000) { this.lost(); if (this.on.quiet) this.on.quiet(); }
      if (this.paused || this.waiting) this.acc = 0;
      else {
        this.acc += ms * this.speed; const t0 = Date.now(); let n = 0;
        while (this.acc >= STEP) { this.sim.step(); this.acc -= STEP; if (this.live && this.sim.tick % CHECK === 0) { this.flush(); this.h = [this.sim.tick, this.sim.hash()]; } if (++n > 2 && Date.now() - t0 > budget) { this.acc = Math.min(this.acc, STEP); break; } }
      }
      this.flush(); return Math.min(1, this.acc / STEP);
    }
    flush() { if (!this.live || (!this.log.length && this.sim.tick === this.sent)) return; const m = { k: 'f', t: this.sent = this.sim.tick }; if (this.log.length) { m.c = this.log; this.log = []; } if (this.h) { m.h = this.h; this.h = null; } this.send(m); }
    hear(m, now) {
      this.heard = now;
      if (m.k === 'c') { if (!this.live) return; const r = this.cmd(1, m.o || {}); if (typeof r === 'string') this.send({ k: 'no', t: r }); }
      else if (m.k === 'a') { if (!this.live) { if (this.on.back) this.on.back(); return; } this.at = Math.max(this.at, +m.t || 0); }
      else if (m.k === 'bad') { if (now - this.fixed > 4000) { this.fixed = now; this.world(now); } }
      else if (m.k === 'rate') { this.rate(m.speed, m.paused, 1); if (this.on.rate) this.on.rate(1); }
    }
  }

  class GUEST {
    constructor(send, on = {}) { this.sim = null; this.send = send; this.on = on; this.speed = 1; this.paused = false; this.fixes = 0; this.wipe(); }
    wipe() { this.limit = 0; this.q = []; this.hs = []; this.acc = 0; this.asked = false; }
    cmd(o) { this.send({ k: 'c', o }); return true; }
    rate(speed, paused) { this.send({ k: 'rate', speed, paused }); }
    get lag() { return this.limit - this.sim.tick; }
    hear(m, make) {
      if (m.k === 'world') { const first = !this.sim; if (first) this.sim = make(m.sim); else this.sim.adopt(m.sim); this.wipe(); this.limit = this.sim.tick; this.speed = m.speed; this.paused = m.paused; this.send({ k: 'a', t: this.sim.tick }); if (this.on.world) this.on.world(first); }
      else if (!this.sim) return;
      else if (m.k === 'f') { this.limit = m.t; if (m.c) for (const c of m.c) this.q.push(c); if (m.h) this.hs.push(m.h); this.due(); }
      else if (m.k === 'rate') { this.speed = m.speed; this.paused = m.paused; if (this.on.rate) this.on.rate(m.by); }
      else if (m.k === 'no') { if (this.on.no) this.on.no(m.t); }
    }
    due() { while (this.q.length && this.q[0][0] <= this.sim.tick) { const [, p, o] = this.q.shift(); try { this.sim.cmd(p, o); } catch (e) { /* it failed the same way for the host */ } } }
    advance(ms, budget = 24) {
      if (!this.sim) return 1; const lag = this.lag;
      if (!this.paused || lag > 3) { // stay a tick or two behind the newest news, and hurry when further back
        this.acc += ms * this.speed * (lag > 4 ? Math.min(12, 1 + (lag - 4) * .12) : lag < 1 ? .85 : 1); const t0 = Date.now(); let n = 0;
        while (this.acc >= STEP && this.sim.tick < this.limit) {
          this.due(); this.sim.step(); this.acc -= STEP; const t = this.sim.tick;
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
  if (inNode) { module.exports = { HOST, GUEST, cut, joiner }; return; }

  /* ---------- the link between two browsers ---------- */
  const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
  const SITE = 'https://leemark.github.io/hearth-and-banner/', PRE = 'hearthbanner-', V = 1;
  const code = n => { const A = 'abcdefghjkmnpqrstuvwxyz23456789', r = new Uint8Array(n); crypto.getRandomValues(r); return [...r].map(v => A[v % A.length]).join(''); };
  const mark = () => { let h = 7; const s = V + SIM.Sim.toString() + JSON.stringify(DATA) + Object.values(PEACE).join() + AI.think; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return h; }; // both must run the same rules
  const lib = () => new Promise((ok, no) => { if (root.Peer) return ok(); const s = document.createElement('script'); s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous'; s.onload = () => (root.Peer ? ok() : no()); s.onerror = no; document.head.append(s); });
  const clean = (t, n) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, n);
  let peer = null, conn = null, retry = 0, beat = 0, life = 0, worker = null;

  const NET = root.NET = {
    role: null, state: 'off', why: '', room: null, friend: '', core: null, on: () => { }, // state: off, opening, waiting, joining, playing, lost
    get active() { return !!NET.role && !!NET.core && !!NET.core.sim; },
    get together() { return NET.state === 'playing'; },
    link() { const l = root.location, here = l.protocol === 'https:' && /github\.io$/.test(l.hostname) || /^(localhost|127\.0\.0\.1)$/.test(l.hostname); return (here ? l.href.split('#')[0] : SITE) + '#join=' + NET.room.code; },
    newRoom: () => ({ code: code(12), token: code(16), fid: null }),
    // Opens the door. begin(hello) must return the world, and is called when a friend first arrives if there is none yet.
    host(room, name, sim, begin) { NET.leave(); NET.role = 'host'; NET.room = room; NET.name = name; NET.begin = begin; if (sim) NET.world(sim); open(PRE + room.code, room.token); },
    world(sim) { const c = NET.core = new HOST(sim, post, { quiet: () => gone(), back: () => c.world(performance.now()), rate: by => NET.on('rate', by) }); },
    join(c, name, people) { NET.leave(); NET.role = 'guest'; NET.room = { code: c }; NET.name = name; NET.people = people; NET.core = new GUEST(post, { world: first => { set('playing'); NET.on('world', first); }, rate: by => NET.on('rate', by), no: t => NET.on('no', t) }); open(null, null); },
    cmd(p, o) { return NET.role === 'host' ? NET.core.cmd(p, o) : NET.state === 'playing' ? NET.core.cmd(o) : 'The connection is down'; },
    rate(speed, paused) { if (NET.role === 'host') { NET.core.rate(speed, paused, 0); NET.on('rate', 0); } else NET.core.rate(speed, paused); },
    say(t) { t = clean(t, 200); if (t) { post({ k: 'say', t }); NET.on('say', { mine: true, t }); } },
    advance(ms, now, budget) { return NET.role === 'host' ? NET.core.advance(ms, now, budget) : NET.core.advance(ms, budget); },
    leave() {
      if (conn && conn.open) try { conn.send('.' + JSON.stringify({ k: 'bye' })); } catch (e) { /* already gone */ }
      life++; clearTimeout(retry); clearInterval(beat); const p = peer, c = conn; peer = conn = null; setTimeout(() => { if (c) c.close(); if (p) p.destroy(); }, 150); NET.role = null; NET.core = null; NET.state = 'off'; NET.why = ''; NET.friend = ''; NET.people = null;
    },
  };
  function set(state, why = '') { const was = NET.state; NET.state = state; NET.why = why; if (was !== state || why) NET.on('state', was); }
  function post(m) { if (conn && conn.open) try { for (const s of cut(JSON.stringify(m))) conn.send(s); } catch (e) { /* the close event follows */ } }
  function gone() { // the other side is not there any more
    if (NET.core && NET.core.lost) NET.core.lost(); const c = conn; conn = null; if (c) try { c.close(); } catch (e) { /* fine */ }
    if (NET.role === 'host') { if (NET.state === 'playing') set('waiting', 'gone'); } else if (NET.role === 'guest') { set('lost', 'gone'); again(2500); }
  }
  function again(ms) { clearTimeout(retry); const l = life; retry = setTimeout(() => { if (l === life && NET.state !== 'playing') { if (NET.role === 'guest') call(); else open(PRE + NET.room.code, NET.room.token); } }, ms); }
  async function open(id, token) {
    const l = life; set(NET.role === 'host' ? 'opening' : NET.core && NET.core.sim ? 'lost' : 'joining');
    try { await lib(); } catch (e) { if (l === life) set('off', 'blocked'); return; } if (l !== life) return;
    if (peer) { peer.destroy(); peer = null; } const p = peer = id ? new Peer(id, { token }) : new Peer();
    p.on('open', () => { if (p !== peer) return; if (NET.role === 'host') { if (NET.state !== 'playing') set('waiting'); } else call(); });
    p.on('connection', c => { if (p === peer) greet(c); });
    p.on('disconnected', () => { setTimeout(() => { if (p === peer && !p.destroyed && p.disconnected) try { p.reconnect(); } catch (e) { /* tried */ } }, 3000); });
    p.on('error', e => {
      if (p !== peer) return; const t = e && e.type;
      if (t === 'peer-unavailable') { if (NET.role === 'guest') { set(NET.core.sim ? 'lost' : 'joining', 'away'); again(5000); } }
      else if (t === 'unavailable-id') { set('opening', 'taken'); again(6000); }
      else if (t === 'browser-incompatible') set('off', 'browser');
      else if (NET.state !== 'playing') { set(NET.state, 'service'); if (p.destroyed || p.disconnected) again(8000); }
    });
    clearInterval(beat); beat = setInterval(() => { if (NET.role === 'guest' && NET.core && NET.core.sim) { post({ k: 'a', t: NET.core.sim.tick }); if (NET.state === 'playing' && performance.now() - NET.heard > 9000) gone(); } else if (NET.role === 'host') post({ k: 'hi' }); }, 1000);
  }
  function call() { // the guest knocks
    if (!peer || peer.destroyed) return open(null, null); if (peer.disconnected) { try { peer.reconnect(); } catch (e) { /* next time */ } return again(3000); }
    if (conn) { const o = conn; conn = null; try { o.close(); } catch (e) { /* fine */ } }
    const c = conn = peer.connect(PRE + NET.room.code, { reliable: true, serialization: 'raw' }); let fid = ''; try { fid = localStorage.getItem('hearth-and-banner-friend'); if (!fid) localStorage.setItem('hearth-and-banner-friend', fid = code(16)); } catch (e) { fid = NET.fid = NET.fid || code(16); }
    const l = life, slow = setTimeout(() => { if (l === life && c === conn && !c.open) { set(NET.state, 'route'); again(1500); } }, 20000);
    c.on('open', () => { clearTimeout(slow); if (c !== conn) return; NET.heard = performance.now(); post({ k: 'hello', v: mark(), name: NET.name, people: NET.people, fid }); });
    c.on('data', joiner(m => {
      if (c !== conn) return; NET.heard = performance.now();
      if (m.k === 'full' || m.k === 'ver') { const k = m.k; NET.leave(); set('off', k); return; }
      if (m.k === 'bye') { gone(); return; } if (m.k === 'say') { NET.on('say', { t: clean(m.t, 200) }); return; }
      if (m.k === 'name') { NET.friend = clean(m.n, 20); return; }
      NET.core.hear(m, j => { const s = SIM.load(j); s.me = 1; return s; });
    }));
    c.on('close', () => { clearTimeout(slow); if (c === conn) gone(); }); c.on('error', () => { if (c === conn) { set(NET.state, 'route'); gone(); } });
  }
  function greet(c) { // the host answers the door
    let in_ = false; const drop = k => { try { c.send('.' + JSON.stringify({ k })); } catch (e) { /* gone */ } setTimeout(() => c.close(), 500); };
    c.on('data', joiner(m => {
      const now = performance.now();
      if (m.k === 'hello') {
        if (m.v !== mark()) return drop('ver'); const R = NET.room, fid = clean(m.fid, 40);
        if (conn && conn !== c && conn.open && NET.core && NET.core.live && fid !== R.fid) return drop('full');
        const old = conn; conn = c; in_ = true; if (old && old !== c) try { old.close(); } catch (e) { /* fine */ }
        R.fid = fid; NET.friend = clean(m.name, 20) || 'Your friend'; const first = !NET.core;
        if (first) NET.world(NET.begin({ name: NET.friend, people: DATA.PEOPLES[m.people] ? m.people : null })); else if (NET.core.sim.players[1]) NET.core.sim.players[1].name = NET.friend;
        post({ k: 'name', n: NET.name }); NET.core.world(now); set('playing'); return;
      }
      if (!in_ || c !== conn || !NET.core) return;
      if (m.k === 'bye') return gone(); if (m.k === 'say') { NET.core.heard = now; NET.on('say', { t: clean(m.t, 200) }); return; }
      NET.core.hear(m, now);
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
