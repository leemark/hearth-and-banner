'use strict';
/* Peaceful games: nobody attacks. Towns learn discoveries, send traders to each other, build wonders and
   make friends. sim.peace holds all state as plain JSON; run() is called once a second by the sim.
   sim.peace = { f: {'0-1': friendship 0..100}, met: {1: tick}, want: {1: {r, n, until}}, won: {goal: tick},
                 fame: [per player], earned: [per player], rate: [knowledge a minute], charm: [per player], gift: {1: tick} }
   met, want, won, gift and next are the first player's. When a friend plays too, theirs are in sim.peace.of[their number];
   of(s, p) gives the right ones. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const D = root.DATA || require('./data.js');
  const getHomes = () => root.HOMES || require('./homes.js');
  const getProjects = () => root.PROJECTS || require('./projects.js');
  const getCouncil = () => root.COUNCIL || require('./council.js');
  const { UNITS, BUILDINGS, DISC, BOOKS, FINE_MENU: FINE, SHOW, FRIENDSHIP: B } = D, { hyp, atan2 } = D.EXACT;
  const TALES = () => root.STORIES || (inNode ? require('./stories.js') : null);
  const getVoyages = () => root.VOYAGES || (inNode ? require('./voyages.js') : null);
  const SEC = 20, REACH = .8, CHARM_R = 7.5;
  const STEPS = [0, 20, 50, 85], RANK = ['Strangers', 'Good neighbours', 'Friends', 'Allies'];
  const WHO = { 'Lady Ysolde': 'ysolde', 'Baron Hask': 'hask', 'Queen Maerwen': 'maerwen' };
  const TALK = {
    ysolde: { meet: 'So there is somebody beyond the hills! Send your traders. We have more cloth than we can wear.', 1: 'My people speak well of yours. Come and go as you please.', 2: 'You have been a true friend. Let my masters teach yours a craft.', 3: 'Our two towns are one table now. Take this with our love.' },
    hask: { meet: 'Hm. Smoke on the horizon, and no spears. Good. I have no use for war, but I do like a bargain.', 1: 'You keep your word. I notice such things.', 2: 'I do not say this often. You are welcome in my hall. My smiths will show you something.', 3: 'Ally. There, I have said it. My stores are open to you.' },
    maerwen: { meet: 'Welcome, neighbour. A town with gardens is a town worth knowing.', 1: 'Your carts are a welcome sight on our road.', 2: 'Friends share what they know. My scholars are on their way.', 3: 'Let the bells ring in both our towns tonight.' },
  };
  const ASK = { f: 'Our stores are low and the winter is long.', w: 'We are raising new roofs and the forest is far.', g: 'Our mint stands idle.', s: 'Our masons have run out of stone.' };

  const GOALS = [
    { id: 'learning', n: 'A golden age', t: 'Work through the discoveries to the last one', now: (s, p = 0) => [Object.keys(s.players[p].disc || {}).length, Object.keys(DISC).length], ok: (s, p = 0) => !!(s.players[p].disc || {}).golden, win: 'Every question your people asked has led to a better one. Travellers come from far away just to listen.' },
    { id: 'wonders', n: 'City of wonders', t: 'Build three wonders', now: (s, p = 0) => [marvels(s, p).length, 3], win: 'Three wonders stand over your rooftops, and nobody who has seen them forgets where they are.' },
    { id: 'friends', n: 'One table', t: 'Become allies with every neighbour', now: (s, p = 0) => { const l = others(s, p); return [l.filter(q => rank(s, p, q) >= 3).length, l.length]; }, win: 'There is no border left that anybody bothers to guard. The roads are full of friends.' },
    { id: 'trade', n: 'Merchant town', t: 'Earn 3,000 gold from trade routes', now: (s, p = 0) => [Math.floor(s.peace.earned[p]), 3000], win: 'Your coins are taken everywhere and your carts are known on every road.' },
    { id: 'renown', n: 'A town of renown', t: 'Reach 800 renown', now: (s, p = 0) => [Math.floor(s.peace.fame[p]), 800], win: 'They sing about your town in places you have never heard of.' },
    { id: 'works', n: 'Works of a lifetime', t: 'Finish two great projects', now: (s, p = 0) => [getProjects().finished(s, p).length, 2], win: 'Children who carried stones for the first stage bring their own children to see the last. Your town will be remembered for this.' },
    { id: 'world', n: 'The edge of the map', t: 'Chart all nine lands across the sea', now: (s, p = 0) => [getVoyages().charted(s, p), Object.keys(D.LANDS).length], win: 'There is no blank place left on your chart. Somewhere on every shore there is a child who can point to where your town is.' },
    { id: 'beauty', n: 'The fairest town of all', t: 'Build every kind of fine place', now: (s, p = 0) => [FINE.filter(t => s.own(p, t, true)).length, FINE.length], win: 'Travellers used to ask the way through your town. Now they ask if there is a room for the night, and then for another.' },
    { id: 'fair', n: 'The whole world came', t: 'Hold a World’s Fair', now: (s, p = 0) => { const f = s.blds.find(b => b.p === p && b.t === 'fair' && b.done && !b.dead); return s.players[p].fair ? [D.FAIR.crates, D.FAIR.crates] : [f ? f.got || 0 : 0, D.FAIR.crates]; }, ok: (s, p = 0) => !!s.players[p].fair, win: 'They came by rail and by steamer, with trunks and children and questions. When the last lamp went out, everybody had seen something they will tell their grandchildren about.' },
  ];
  const met = (g, s, p) => { if (g.ok) return g.ok(s, p); const [a, b] = g.now(s, p); return b > 0 && a >= b; };

  const key = (a, b) => Math.min(a, b) + '-' + Math.max(a, b);
  const others = (s, p) => s.players.filter(P => P.p !== p && !P.wild && !P.raid && !P.out).map(P => P.p);
  const friend = (s, a, b) => s.peace.f[key(a, b)] || 0;
  const rankOf = v => (v >= STEPS[3] ? 3 : v >= STEPS[2] ? 2 : v >= STEPS[1] ? 1 : 0);
  const rank = (s, a, b) => rankOf(friend(s, a, b));
  const marvels = (s, p) => s.blds.filter(b => b.p === p && b.done && !b.dead && BUILDINGS[b.t].marvel);
  const sum = (s, p, k) => { let n = 0; for (const m of s.fx(p)) if (m[k]) n += m[k]; return n; };
  const fineFame = (s, p) => s.blds.reduce((n, b) => n + (b.p === p && b.done && !b.dead && BUILDINGS[b.t].fine || 0), 0); // renown a minute from fine places
  const mul = (s, p, k) => { let n = 1; for (const m of s.fx(p)) if (m[k]) n *= m[k]; return n; };
  const of = (s, p) => (p === 0 ? s.peace : (s.peace.of || {})[p]); // what one person has met, been asked for and won; nothing for computer players
  const computer = (s, q) => !of(s, q) && !!s.players[q].level; // a bot can also play a human seat in a test
  const who = (s, q) => WHO[s.players[q].name] || 'ysolde';
  const say = (s, p, q, text, more) => { const P = s.players[q]; if (computer(s, q)) s.emit('say', Object.assign({ p, who: who(s, q), text, col: P.color, name: P.name }, more)); };
  const town = (s, q) => s.blds.find(b => b.p === q && b.t === 'tc' && b.done && !b.dead);
  const knows = (s, p, q) => !of(s, p) || !!of(s, p).met[q];

  function setup(s) {
    s.peace = { f: {}, met: {}, want: {}, won: {}, fame: s.players.map(() => 0), earned: s.players.map(() => 0), rate: s.players.map(() => 0), charm: s.players.map(() => 0), gift: {}, next: 0 };
    for (const P of s.seers()) if (P.p) (s.peace.of = s.peace.of || {})[P.p] = { met: {}, want: {}, won: {}, gift: {}, next: 0 };
    for (const P of s.players) { P.disc = {}; P.study = { cur: null, got: {}, spare: 4 }; }
  }
  function fame(s, p, n) { if (s.peace.fame[p] != null) s.peace.fame[p] += n; }

  /* ---------- friendship ---------- */
  const gain = (s, a, b, n) => n * Math.max(mul(s, a, 'warm'), mul(s, b, 'warm'));
  function quiet(s, E) { // A minute to build after a greeting, a decision or a request that just ran out.
    const t = s.tick + B.quiet * SEC;
    E.taleAt = Math.max(E.taleAt || 0, t); E.next = Math.max(E.next || 0, t);
  }
  function warm(s, a, b, n) {
    const k = key(a, b), was = rankOf(s.peace.f[k] || 0); if (n > 0) n = gain(s, a, b, n);
    const old = s.peace.f[k] || 0, shy = old < STEPS[3] && [[a, b], [b, a]].some(([p, q]) => of(s, p) && TALES().short(s, p, q)); // allies have shared a few stories first
    const v = s.peace.f[k] = Math.max(0, Math.min(shy ? STEPS[3] - .1 : 100, old + n)), now = rankOf(v); if (now <= was) return;
    for (const p of [a, b]) fame(s, p, 15 * now);
    for (const p of [a, b]) if (of(s, p)) closer(s, p, p === a ? b : a, now);
  }
  function closer(s, p, q, now) { // what a neighbour does for somebody at the screen
    const P = s.players[p], t = town(s, q), line = (TALK[WHO[s.players[q].name]] || TALK.ysolde)[now]; let gift = '';
    if (now === 1 && t) { s.reveal(t.x + 2, t.y + 2, 15, p); gift = 'You can see their town on the map'; }
    if (now === 2) {
      const l = Object.keys(D.TECHS).filter(id => !D.TECHS[id].to && ['tc', 'lumber', 'mill', 'mine'].includes(D.TECHS[id].at) && !s.lock(p, 't', id)), h = town(s, p);
      if (l.length && h) { const id = l[s.rand() * l.length | 0]; s.learn(p, id, h); gift = 'They teach you ' + D.TECHS[id].n; } else { P.res.g += 200; gift = 'They send 200 gold'; }
    }
    if (now === 3) { for (const r of D.RES) P.res[r] += 250; gift = 'They send 250 of everything'; }
    say(s, p, q, line); s.emit('friends', { q, p, rank: now, text: `${RANK[now]} with ${s.players[q].name}`, gift });
  }

  /* ---------- trade routes ---------- */
  const dropAt = (s, p, x, y) => { let b = null, bd = 1e9; for (const c of s.blds) if (c.p === p && (c.t === 'market' || c.t === 'exchange' || c.t === 'tc') && c.done && !c.dead) { const d = s.dist(c, x, y) + (c.t === 'tc' ? 6 : 0); if (d < bd) { bd = d; b = c; } } return b; };
  const worth = (s, p, a, b) => { const A = s.mid(a), B = s.mid(b), d = hyp(A[0] - B[0], A[1] - B[1]), gate = s.peace.council && of(s, p) ? getCouncil().bonus(s, 'gate') : 0; return Math.max(5, Math.round(d * .6 * (1 + .15 * rank(s, a.p, b.p)) * mul(s, p, 'trade') * (1 + gate / 100))); };
  function send(s, u, b, q) { // A new order cannot count the same visit again. Bring the gold home first.
    const o = { t: 'route', id: b.id, q: b.p, back: !!u.carry && !(q && u.ord) }; s.give(u, o, q); u.went = true;
  }
  function auto(s, u) { // a new trader sets out for the best town it knows
    let b = null, best = -1; for (const q of others(s, u.p)) { if (!knows(s, u.p, q)) continue; const t = town(s, q); if (!t) continue; const v = 100 - s.units.filter(o => o.p === u.p && o.ord && o.ord.t === 'route' && o.ord.q === q).length * 40 + rank(s, u.p, q) * 5 + (of(s, q) ? 12 : 0); if (v > best) { best = v; b = t; } }
    if (b) send(s, u, b); return !!b;
  }
  function route(s, u, o) { // one step of a trader's round
    const goal = o.back ? (o.h && s.ents.get(o.h)) || (() => { const b = dropAt(s, u.p, u.x, u.y); if (b) o.h = b.id; return b; })() : s.ents.get(o.id);
    if (!goal || goal.dead) { if (o.back) { o.h = 0; return; } const t = town(s, o.q); if (t && t.id !== o.id) { o.id = t.id; return; } u.went = false; return s.next(u); }
    if (o.rest > s.tick) { u.st = 'idle'; return; }
    const r = s.goTo(u, goal.x, goal.y, goal.x + goal.sz, goal.y + goal.sz, REACH + .2); if (r < 0) { u.fail = 0; u.rt = s.tick + 60; return; } if (!r) return;
    const m = s.mid(goal); u.f = atan2(m[1] - u.y, m[0] - u.x); o.rest = s.tick + 24;
    if (!o.back) {
      const h = dropAt(s, u.p, u.x, u.y); if (!h) return; const n = worth(s, u.p, h, goal); u.carry = { r: 'g', n }; o.back = true; o.h = h.id;
      const Q = s.players[goal.p]; if (Q) { const g = Math.round(n * .35); Q.res.g += g; if (s.peace.earned[goal.p] != null) s.peace.earned[goal.p] += g; if (of(s, goal.p)) s.emit('traded', { p: goal.p, x: u.x, y: u.y, n: g }); }
      meet(s, u.p, goal.p); meet(s, goal.p, u.p); warm(s, u.p, goal.p, of(s, u.p) && of(s, goal.p) ? B.sharedVisit : B.visit); fame(s, u.p, 1); s.learnXp(u.p, 1);
      if (s.peace.council) getCouncil().trader(s, u.p, goal.p);
    } else {
      if (u.carry) { const n = u.carry.n; s.deposit(u); s.peace.earned[u.p] += n; if (of(s, u.p)) s.emit('traded', { p: u.p, x: u.x, y: u.y, n }); }
      o.back = false; o.h = 0; if (u.q.length) s.next(u);
    }
  }
  function meet(s, p, q) {
    const E = of(s, p); if (!E || E.met[q]) return; E.met[q] = s.tick || 1; fame(s, p, 15); const t = town(s, q), P = s.players[q];
    say(s, p, q, (TALK[WHO[P.name]] || TALK.ysolde).meet); if (t) s.reveal(t.x + 2, t.y + 2, 4, p);
    s.emit('met', { q, p, x: t ? t.x + 2 : null, y: t ? t.y + 2 : null, text: `You have met ${P.name} of ${D.PEOPLES[P.people].n}` });
    if (of(s, q)) meet(s, q, p); // Both people can share as soon as one finds the other.
    else { quiet(s, E); E.next = Math.max(E.next, s.tick + B.storyWait * SEC); }
  }

  /* ---------- discoveries ---------- */
  function lock(s, p, id) {
    const P = s.players[p], T = DISC[id]; if (P.disc[id]) return 'Already known'; if (T.tier > P.age && D.AGES[T.tier]) return 'Needs ' + D.AGES[T.tier];
    const miss = T.need.filter(k => !P.disc[k]); return miss.length ? 'Needs ' + miss.map(k => DISC[k].n).join(' and ') : null;
  }
  function learned(s, p, id) {
    const P = s.players[p], T = DISC[id], h = town(s, p); P.disc[id] = s.tick || 1; delete P.study.got[id]; if (P.study.cur === id) P.study.cur = null; s.uc = {}; s.count(); fame(s, p, 5 * T.tier);
    if (T.map && of(s, p)) { const F = s.fogs[p]; for (let i = 0; i < F.length; i++) if (!F[i]) F[i] = 1; for (const e of s.sites.concat(s.blds)) e.seen |= 1 << p; for (const q of others(s, p)) meet(s, p, q); }
    if (of(s, p)) { const next = P.study.plan && P.study.plan.find(k => !lock(s, p, k)); if (next) { P.study.cur = next; P.study.plan = P.study.plan.filter(k => k !== next); } }
    s.emit('found', { id, p, x: h ? h.x + 2 : null, y: h ? h.y + 2 : null });
  }
  /* ---------- scholars and books ---------- */
  // Villagers inside a library study, or write the first book in its queue (an ordinary queue entry with k 'w').
  const writing = b => !!b.queue.length && b.queue[0].k === 'w';
  const scholars = (s, p) => Math.min(D.SCHOLARS_MAX, s.blds.reduce((n, b) => n + (b.p === p && b.t === 'library' && b.done && !b.dead && b.gar && !writing(b) ? b.gar.length : 0), 0));
  function bookLock(s, p, id) {
    const T = BOOKS[id], P = s.players[p], B = P.books || {}; if (!T.again && B[id]) return 'Already written';
    if (s.blds.some(b => b.p === p && !b.dead && b.queue.some(q => q.k === 'w' && q.id === id))) return 'Being written';
    if (T.warm) { if (!Object.keys(B).length) return 'Write another book first'; if (!others(s, p).some(q => knows(s, p, q))) return 'You have not met a neighbour yet'; }
    return null;
  }
  function wrote(s, p, id, b) {
    const T = BOOKS[id], P = s.players[p]; if (!T.again) { (P.books = P.books || {})[id] = s.tick || 1; s.uc = {}; }
    fame(s, p, D.BOOK_FAME + (T.fame || 0)); if (T.warm) for (const q of others(s, p)) if (knows(s, p, q)) warm(s, p, q, T.warm);
    s.emit('book', { id, p, x: b.x + b.sz / 2, y: b.y + b.sz / 2, b: b.id });
  }

  // knowledge a minute, with the parts the panel lists
  function sources(s, p) {
    const P = s.players[p], has = t => s.own(p, t, true), L = [['Your people', 3 + P.pop * .12]], add = (n, v) => { if (v) L.push([n, v]); };
    const talks = P.techs.lectures ? D.TECHS.lectures.fx[0].know : 0; const airs = FINE.reduce((n, t) => n + (s.own(p, t, true) ? (BUILDINGS[t].works || []).reduce((a, m) => a + (m.know || 0), 0) : 0), 0); add('Discoveries', sum(s, p, 'know') - talks - airs); add('Fine places', airs); add('Public lectures', talks); add('Libraries', Math.min(3, has('library')) * 4); add('Scholars', scholars(s, p) * D.SCHOLAR); add('University', Math.min(1, has('university')) * 6); add('Coffee houses', Math.min(3, has('coffee')) * 2); add('Chapels', Math.min(2, has('chapel')) * 1.5); add('Happy homes', s.peace.charm[p] * .1); add('Townhouses and manors', getHomes().sum(s, p, 'know'));
    add('Friendships', others(s, p).reduce((n, q) => n + rank(s, p, q) * 1.5, 0)); const k = mul(s, p, 'knowx'); if (k > 1) add('Wonders and philosophy', L.reduce((n, l) => n + l[1], 0) * (k - 1)); return L;
  }
  const study = (s, p, dt) => {
    const P = s.players[p], r = s.peace.rate[p] = sources(s, p).reduce((n, l) => n + l[1], 0); let id = P.study.cur;
    if (id && lock(s, p, id)) { P.study.plan = (P.study.plan || []).concat(id); id = P.study.cur = null; } // an older save may be studying something that needs more now
    if (!id && P.study.plan && P.study.plan.length) { plan(s, p, P.study.plan[P.study.plan.length - 1]); id = P.study.cur; } // carry on once a new age allows it
    if (!id && P.level) { const l = Object.keys(DISC).filter(k => !lock(s, p, k)).sort((a, b) => DISC[a].cost - DISC[b].cost); id = P.study.cur = l[0] || null; }
    if (!id) { P.study.spare = Math.min(15, (P.study.spare || 0) + r * dt / 60); return; } // thoughts are kept for a while
    const g = P.study.got; g[id] = (g[id] || 0) + r * dt / 60 + (P.study.spare || 0); P.study.spare = 0; if (g[id] >= DISC[id].cost) learned(s, p, id);
  };

  /* ---------- happy homes ---------- */
  // Different kinds of pleasant places near a home; four are enough for anybody.
  function charmOf(s, b) {
    const x = b.x + b.sz / 2, y = b.y + b.sz / 2, k = new Set();
    for (const c of s.blds) { const t = BUILDINGS[c.t].charm; if (c.stage) { if (c.p === b.p && !c.dead) { const far = hyp(c.x + c.sz / 2 - x, c.y + c.sz / 2 - y) - c.sz / 2; for (const q of getProjects().charms(c)) if (far <= getProjects().reach(c, q)) k.add(q); } } else if (t && c.p === b.p && c.done && !c.dead && !k.has(t) && hyp(c.x + c.sz / 2 - x, c.y + c.sz / 2 - y) <= CHARM_R + c.sz / 2) k.add(t); }
    return [...k].slice(0, 4);
  }
  function charm(s, p) { let n = 0; for (const b of s.blds) if (b.p === p && b.t === 'house' && b.done && !b.dead) { b.ch = charmOf(s, b); n += b.ch.length; } s.peace.charm[p] = n; }

  function fameRate(s, p) {
    const P = s.players[p], n = t => s.own(p, t, true);
    return s.peace.charm[p] * .1 + getHomes().sum(s, p, 'fame') + Math.min(3, n('library')) * .5 + Math.min(4, n('statue')) + marvels(s, p).length * 8 + fineFame(s, p) + getProjects().raised(s, p) * D.PROJECT_FAME + (P.age - 1) + s.sites.filter(t => t.t === 'shrine' && t.owner === p).length * 2 + others(s, p).reduce((k, q) => k + rank(s, p, q), 0);
  }

  /* ---------- once a second ---------- */
  function run(s) {
    const E = s.peace, all = s.players.filter(P => !P.wild && !P.out);
    for (const P of all) {
      const p = P.p; if ((s.tick / SEC + p) % 5 === 0) charm(s, p); getHomes().run(s, P); study(s, p, 1); E.fame[p] += fameRate(s, p) / 60; P.res.g += E.charm[p] * .4 / 60;
      if (P.level && (s.tick / SEC + p) % 12 === 0) neighbour(s, P);
    }
    for (const u of s.units) if (u.t === 'trader' && !u.ord && !u.went && !u.dead) auto(s, u);
    for (const P of s.seers()) if (!P.out) person(s, P.p, of(s, P.p));
  }
  function person(s, p, E) {
    const F = s.fogs[p], bit = 1 << p; for (const q of others(s, p)) if (!E.met[q]) {
      if ((of(s, q) && of(s, q).met[p]) || s.blds.some(b => b.p === q && b.seen & bit) || s.units.some(u => u.p === q && F[(u.y | 0) * s.W + (u.x | 0)] === 2)) meet(s, p, q);
    }
    // A road is shared. Count it once for the pair, even if both people laid tiles.
    if (s.tick % (B.roadEvery * SEC) === 0) for (const q of others(s, p)) {
      if (q > p && of(s, q) && E.met[q] && friend(s, p, q) < 100 && getHomes().connected(s, p, q)) warm(s, p, q, 1);
    }
    // A story gets the first turn. Nobody asks for goods while their story is waiting or after becoming an ally.
    for (const q in E.want) if (E.want[q].until < s.tick || s.players[q].out) {
      if (computer(s, +q)) quiet(s, E);
      delete E.want[q];
    }
    TALES().run(s, p, E);
    if (s.tick >= (E.next || B.storyWait * SEC)) {
      const l = others(s, p).filter(q => computer(s, q) && E.met[q] && !E.want[q] && !E.tales[q] && rank(s, p, q) < 3);
      E.next = s.tick + 30 * SEC;
      if (l.length) {
        const q = l[s.rand() * l.length | 0], age = s.players[p].age, r = D.RES[s.rand() * (age > 1 ? 4 : 2) | 0], n = 50 + 25 * age;
        E.next = s.tick + Math.round(B.askWait + s.rand() * B.askExtra) * SEC;
        E.taleAt = Math.max(E.taleAt, s.tick + B.gap * SEC);
        E.want[q] = { r, n, until: s.tick + 240 * SEC }; say(s, p, q, `${ASK[r]} Could you spare ${n} ${D.RES_NAME[r].toLowerCase()}?`); s.emit('want', { q, p });
      }
    }
    getVoyages().run(s, p);
    for (const g of GOALS) if (!E.won[g.id] && met(g, s, p)) { E.won[g.id] = s.tick; s.emit('peacewin', { id: g.id, p, n: Object.keys(E.won).length }); }
  }
  function neighbour(s, P) { // rivals keep a couple of traders on the road
    const m = s.blds.find(b => b.p === P.p && b.t === 'market' && b.done && !b.dead); if (!m || m.queue.length || !others(s, P.p).length) return;
    if (s.units.filter(u => u.p === P.p && u.t === 'trader').length < Math.min(4, P.age) && P.pop < P.cap) s.cmd(P.p, { c: 'train', b: m.id, id: 'trader' });
  }

  /* ---------- fireworks from the palace ---------- */
  const showCost = (s, p) => ({ g: Math.max(SHOW.least, s.players[p].pop * SHOW.head) });
  function showLock(s, p) {
    if (!s.own(p, 'palace', true)) return 'Finish the Palace of the People first'; const t = (s.players[p].show || 0) - s.tick;
    return t > 0 ? `The next rockets are not ready. Ask again in ${t > 60 * SEC ? Math.ceil(t / 60 / SEC) + ' minutes' : 'a minute'}` : null;
  }

  /* ---------- orders ---------- */
  function cmd(s, p, o, U) {
    const P = s.players[p], E = of(s, p), q = o.q, Q = s.players[q];
    if (o.c === 'fireworks') {
      const why = showLock(s, p), c = showCost(s, p); if (why) return why; if (s.missing(p, c)) return 'Not enough gold';
      s.pay(p, c); P.show = s.tick + SHOW.wait * SEC; fame(s, p, SHOW.fame); for (const r of others(s, p)) if (knows(s, p, r)) warm(s, p, r, SHOW.warm);
      const L = s.peace.sky = s.peace.sky || {}, b = s.blds.find(b => b.p === p && b.t === 'palace' && b.done && !b.dead); L[p] = s.tick + SHOW.time * SEC; s.emit('fireworks', { p, id: b.id, x: b.x + 2.5, y: b.y + 2.5 }); return true;
    }
    if (o.c === 'route') {
      const b = s.ents.get(o.id), l = U.filter(u => u.t === 'trader'); if (!l.length) return 'Only traders can do that'; if (!b || b.k !== 'b' || b.p === p || s.peace.fame[b.p] == null) return 'Choose a neighbour’s town';
      const t = b.t === 'market' && b.done ? b : town(s, b.p); if (!t) return 'They have nowhere to trade'; for (const u of l) send(s, u, t, o.shift); return true;
    }
    if (o.c === 'study') { const T = DISC[o.id]; if (!T) return 'Unknown discovery'; const why = lock(s, p, o.id); if (why && !/^Needs [^,]*$/.test(why)) return why; if (why === 'Already known') return why; plan(s, p, o.id); return true; }
    if (o.c === 'write') {
      const b = s.ents.get(o.b), T = Object.prototype.hasOwnProperty.call(BOOKS, o.id) && BOOKS[o.id]; if (!b || b.p !== p || b.t !== 'library' || !b.done || !T) return 'Books are written in a library';
      const why = bookLock(s, p, o.id) || (b.queue.length >= 6 ? 'The queue is full' : null); if (why) return why; const m = s.missing(p, T.cost); if (m) return 'Not enough ' + D.RES_NAME[m].toLowerCase();
      s.pay(p, T.cost); b.queue.push({ k: 'w', id: o.id, left: T.work, total: T.work }); return true;
    }
    if (!E || !others(s, p).includes(q) || !E.met[q]) return 'You have not met them yet';
    const w = E.want[q];
    // Giving the requested goods by hand should answer the request too.
    if (o.c === 'send' || (o.c === 'gift' && of(s, q) && w && w.r === o.r && w.n === 100)) {
      if (!w) return 'They need nothing just now'; if (P.res[w.r] < w.n) return 'Not enough ' + D.RES_NAME[w.r].toLowerCase();
      P.res[w.r] -= w.n; Q.res[w.r] += w.n; delete E.want[q]; fame(s, p, 10);
      if (of(s, q)) s.emit('gifted', { q: p, p: q, text: `${P.name} sends you ${w.n} ${D.RES_NAME[w.r].toLowerCase()}` }); else quiet(s, E);
      s.emit('thanks', { q, p, text: Q.name + ' thanks you for your help' }); warm(s, p, q, B.help); return true;
    }
    if (of(s, q)) { // the neighbour is a person: share anything, and ask for anything
      const r = D.RES.includes(o.r) ? o.r : 'g', what = '100 ' + D.RES_NAME[r].toLowerCase(), F = of(s, q);
      if (o.c === 'gift') { if (P.res[r] < 100) return 'Not enough ' + D.RES_NAME[r].toLowerCase(); P.res[r] -= 100; Q.res[r] += 100; s.emit('thanks', { q, p, text: `You sent ${Q.name} ${what}` }); s.emit('gifted', { q: p, p: q, text: `${P.name} sends you ${what}` }); if (!((E.gift[q] || 0) > s.tick)) { E.gift[q] = s.tick + B.giftWait * SEC; warm(s, p, q, B.gift); } return true; }
      if (o.c === 'ask') { if (F.want[p]) return `${Q.name} has not answered your last request yet`; if (!F.met[p]) return `${Q.name} has not met you yet`; F.want[p] = { r, n: 100, until: s.tick + 180 * SEC }; s.emit('gifted', { q: p, p: q, ask: 1, text: `${P.name} asks for ${what}` }); s.emit('thanks', { q, p, text: `You asked ${Q.name} for ${what}` }); return true; }
    }
    if (o.c === 'gift') { if ((E.gift[q] || 0) > s.tick) return 'They are still enjoying your last gift'; if (P.res.g < 100) return 'Not enough gold'; if (friend(s, p, q) >= 100) return 'You could not be closer'; P.res.g -= 100; s.players[q].res.g += 100; E.gift[q] = s.tick + B.giftWait * SEC; s.emit('thanks', { q, p, text: s.players[q].name + ' is pleased with your gift' }); warm(s, p, q, B.gift); return true; }
    return 'Unknown order';
  }
  // Choosing a far discovery studies everything on the way to it first.
  function plan(s, p, id) {
    const P = s.players[p], L = [], walk = k => { if (P.disc[k] || L.includes(k)) return; DISC[k].need.forEach(walk); L.push(k); }; walk(id);
    const first = L.find(k => !lock(s, p, k)); if (!first) { P.study.plan = L; return; } P.study.cur = first; P.study.plan = L.filter(k => k !== first);
    if (P.study.spare) { P.study.got[first] = (P.study.got[first] || 0) + P.study.spare; P.study.spare = 0; }
  }
  const PEACE = { fineFame, showCost, showLock, say, who, scholars, writing, bookLock, wrote, of, computer, setup, run, route, cmd, lock, charm, charmOf, sources, fameRate, friend, rank, rankOf, others, marvels, town, worth, GOALS, RANK, STEPS, CHARM_R, mul, sum, gain, quiet, warm, meet, fame };
  if (inNode) module.exports = PEACE; else root.PEACE = PEACE;
})(typeof window !== 'undefined' ? window : globalThis);
