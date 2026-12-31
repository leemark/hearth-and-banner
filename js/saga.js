'use strict';
/* The story of a town: what is written down while people play, the words of its book, and the town as it was at any moment.
   No DOM. The code calls it SAGA, because "stories" are the neighbours' and the Town chronicle is a book in a library.
   Every person's town has one, in every kind of game except the campaign. It is only a record: no rule may read it. But it is
   written by the sim, saved with it, and sent to a friend with it, so writing it must repeat exactly, like the rules.

   sim.saga = { [person]: L } (null in a mission), and all times in it are whole seconds of play:
     old    when the writing began, in a town saved before December 27th 2026; what came before is worked out (see `recall`)
     b      buildings [id, type, x, y, placed, finished (-1 not yet), gone (0 still standing), ...times it grew or got a stage]
     turns  optional lists of seconds by building id. Each entry reverses the picture, including a turn at placement
     moves  optional lists of [second, x, y] by building id. The original place stays in b
     m      moments [second, kind, ...facts], in order; TELL below has the words for each kind
     cut    trees and mines that are used up, and planted trees. The kind after DUG means a tree was added.
            Higher kinds record the original grove of a transplanted tree when it leaves this tile
     land   optional [second, tile, previous terrain] for each tile dug out or reclaimed
     road   road tiles that were laid or taken up (each entry changes it over).
            Both are flat lists of places, and a negative number -(t + 1) says that what follows happened at second t
     rail   the same for railway track (missing in towns saved before the Age of Steam)
     pop    how many of FOLK have been reached
   Writing: begin, run (once a second), hear (events), cut, turn, move. Reading: pages (the book), ghost (the town at any second), film. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const D = root.DATA || require('./data.js');
  const { BUILDINGS, NODES, AGES } = D;
  const getSky = () => root.SKY || require('./sky.js'), getStories = () => root.STORIES || (inNode ? require('./stories.js') : null), getPeace = () => root.PEACE || (inNode ? require('./peace.js') : null);
  const FOLK = [25, 50, 75, 100, 125], DUG = ['tree', 'gold', 'stone', 'berries'], MANY = 1600, LONG = 420;
  const now = s => Math.floor(s.tick / 20);

  /* ---------- writing ---------- */
  const minds = new WeakMap(); // what is remembered about each record while the page is open: standing buildings by id, and the roads as last seen
  function mind(s, L) {
    let M = minds.get(L); if (M) return M; M = { by: new Map(), V: -1, road: new Uint8Array(s.W * s.W), R: 0, rail: new Uint8Array(s.W * s.W) }; minds.set(L, M); for (const v of L.rail || []) if (v >= 0) M.rail[v] ^= 1; if (L.rail) M.R = -1;
    for (const r of L.b) if (!r[6]) M.by.set(r[0], r); for (const v of L.road) if (v >= 0) M.road[v] ^= 1; return M;
  }
  function stamp(L, k, t) { // notes the time in a flat list, unless it is still the same
    for (let i = L[k].length - 1; i >= 0; i--) if (L[k][i] < 0) { if (L[k][i] === -t - 1) return; break; } L[k].push(-t - 1);
  }
  const grown = b => (b.stage ? b.stage - 1 : (b.lv || 1) - 1);
  const blank = () => ({ b: [], m: [], cut: [], road: [], pop: 0 });

  function noteTurn(L, id, t) { // two turns in the same second cancel out, even with the clock stopped
    if (!L.turns) L.turns = {};
    const a = L.turns[id] || (L.turns[id] = []);
    if (a[a.length - 1] === t) a.pop(); else a.push(t);
    if (!a.length) delete L.turns[id];
  }
  function turn(s, b) {
    const L = s.saga[b.p];
    if (L && mind(s, L).by.has(b.id)) noteTurn(L, b.id, now(s)); // look records the initial direction when the site first appears
  }
  function move(s, b) {
    const L = s.saga[b.p]; if (!L || !mind(s, L).by.has(b.id)) return;
    if (!L.moves) L.moves = {};
    const a = L.moves[b.id] || (L.moves[b.id] = []), t = now(s);
    if (a.length && a[a.length - 1][0] === t) a.pop(); // only the last spot at this second appears in the film
    a.push([t, b.x, b.y]);
  }
  function forget(L, r) { L.b.splice(L.b.indexOf(r), 1); if (L.turns) delete L.turns[r[0]]; if (L.moves) delete L.moves[r[0]]; }

  function begin(s) { // a new world
    s.saga = {}; for (const P of s.seers()) { const L = s.saga[P.p] = blank(); L.m.push([0, 'founded']); look(s, P.p, L, 0); }
  }
  function look(s, p, L, t) { // compares the town with what is written, and writes down what is new
    const M = mind(s, L); let n = 0;
    for (const b of s.blds) {
      if (b.p !== p || b.dead) continue; n++; let r = M.by.get(b.id);
      if (!r) { r = [b.id, b.t, b.x, b.y, t, -1, 0]; L.b.push(r); M.by.set(b.id, r); if (b.flip) noteTurn(L, b.id, t); }
      if (b.done && r[5] < 0) { r[5] = t; const B = BUILDINGS[b.t]; if (t && !B.marvel && !B.project && !B.wall && b.t !== 'gate' && !L.m.some(m => m[1] === 'first' && m[2] === b.t)) L.m.push([t, 'first', b.t, b.id]); }
      if (b.done) for (let g = grown(b); r.length - 7 < g;) r.push(t);
    }
    if (n < M.by.size) for (const [id, r] of M.by) { const b = s.ents.get(id); if (b && !b.dead) continue; M.by.delete(id); if (r[5] < 0) forget(L, r); else r[6] = Math.max(1, t); }
    if (L.b.length > MANY) { const r = L.b.find(r => r[6]); if (r) forget(L, r); } // a long war: forget the oldest ruins
    if (M.V !== s.roadV) { M.V = s.roadV; let any = 0; for (let i = 0; i < s.road.length; i++) { const on = s.road[i] === p + 1 ? 1 : 0; if (on === M.road[i]) continue; if (!any++) stamp(L, 'road', t); L.road.push(i); M.road[i] = on; if (on && !L.m.some(m => m[1] === 'road')) L.m.push([t, 'road', i]); } }
    if (M.R !== s.railV) { M.R = s.railV; let any = 0; for (let i = 0; i < s.rail.length; i++) { const on = s.rail[i] === p + 1 ? 1 : 0; if (on === M.rail[i]) continue; if (!L.rail) L.rail = []; if (!any++) stamp(L, 'rail', t); L.rail.push(i); M.rail[i] = on; if (on && !L.m.some(m => m[1] === 'rail')) L.m.push([t, 'rail', i]); } }
    if (L.pop < FOLK.length && s.players[p].pop >= FOLK[L.pop]) L.m.push([t, 'folk', FOLK[L.pop++]]);
  }
  function run(s) {
    if (s.mission) { s.saga = null; return; } if (s.over) return; // a mission has a story of its own
    for (const p in s.saga) look(s, +p, s.saga[p], now(s));
  }
  function removed(s, n) {
    const k = n.grove == null ? DUG.indexOf(n.t) : DUG.length + 1 + n.grove;
    return k * s.W * s.W + n.y * s.W + n.x;
  }
  function cut(s, p, n) {
    const k = DUG.indexOf(n.t); if (k < 0) return;
    // A wood planted by one town can be harvested by the other.
    for (const L of (s.peace && n.t === 'tree' ? Object.values(s.saga) : [s.saga[p]])) {
      if (!L) continue; stamp(L, 'cut', now(s)); L.cut.push(removed(s, n));
    }
  }
  function land(s, a, tiles, start) {
    const t = now(s);
    for (const L of Object.values(s.saga)) {
      if (a === 'dig' || a === 'fill') {
        if (!L.land) L.land = [];
        for (const i of tiles) L.land.push([t, i, s.terr[i]]);
      } else {
        stamp(L, 'cut', t);
        if (a === 'move') L.cut.push(removed(s, s.ents.get(s.nodeAt[start])));
        for (const i of tiles) L.cut.push(a === 'clear' ? removed(s, s.ents.get(s.nodeAt[i])) : DUG.length * s.W * s.W + i);
      }
    }
  }

  // Which events are written down, for whom, and with which facts. `one`: only the first with the same facts.
  const all = s => Object.keys(s.saga).map(Number), one = (...a) => { a.one = 1; return a; };
  const HEAR = {
    adventure: o => [o.p, 'adventure', o.id], festival: o => one(o.p, 'festival', o.id), worldwork: o => [null, 'worldwork', o.id],
    age: o => [o.p, 'age', o.age], marvel: o => [o.p, 'marvel', o.t, o.id], stage: o => [o.p, 'stage', o.t, o.n, o.id],
    wonder: (o, s) => [o.p, 'marvel', 'wonder', (s.blds.find(b => b.p === o.p && b.t === 'wonder') || {}).id || 0], wonderlost: o => [o.p, 'fallen'],
    met: o => [o.p, 'met', o.q], friends: o => (o.rank > 1 ? [o.p, 'friends', o.q, o.rank] : null), tale: o => (o.k === 'end' ? [o.p, 'tale', o.id, o.q] : null),
    raised: o => (['bridge', 'beacon'].includes(o.t) ? [o.p, 'raised', o.t, Math.floor(o.x), Math.floor(o.y)] : null),
    found: o => [o.p, 'found', o.id], book: o => one(o.p, 'book', o.id), peacewin: o => [o.p, 'won', o.id], feast: o => one(o.p, 'feast'), fireworks: o => one(o.p, 'show', o.id), grown: (o, s, L) => (L(o.p) && L(o.p).m.some(m => m[1] === 'grown' && m[2] === o.lv) ? null : [o.p, 'grown', o.lv, o.id]),
    loot: o => one(o.p, 'loot', o.t), capture: o => [o.p, 'shrine'], level: o => (o.lv === 5 ? one(o.p, 'level') : null), herodown: o => one(o.p, 'fell'), alert: o => one(o.p, 'raid'),
    wave: o => [null, 'wave', o.n, o.total], defeat: o => [null, 'beaten', o.p], over: o => [null, 'over', o.why, o.winner],
    fair: o => (o.k === 'open' || o.k === 'end' ? [o.p, 'fair', o.k, o.id] : null),
    voyage: o => (o.k === 'home' ? [o.p, 'voyage', o.to, o.fresh ? 1 : 0] : null), // ships, in versions that have them
  };
  const SMALL = new Set(['found', 'book', 'loot', 'shrine', 'tale', 'voyage', 'adventure']); // these can go on for ever, so a very long story stops collecting them
  function hear(s, e, o) {
    const f = HEAR[e]; if (!f || s.mission) return; const r = f(o, s, p => s.saga[p]); if (!r) return; const [p, ...rest] = r;
    for (const q of p == null ? all(s) : [p]) {
      const L = s.saga[q]; if (!L || (L.m.length > LONG && SMALL.has(rest[0])) || (rest[0] === 'beaten' && rest[1] === q)) continue;
      const t = now(s), last = L.m[L.m.length - 1]; if (r.one && L.m.some(m => m[1] === rest[0] && m[2] === rest[1])) continue; if (last && last[0] === t && last[1] === 'wave' && rest[0] === 'wave') continue; // from two sides at once
      L.m.push([t, ...rest]);
    }
  }

  /* A town that was saved before anybody wrote. Ids only ever grow, so they tell in which order things were built and roughly when;
     some moments were kept by the peaceful rules. Everything guessed is marked with a last fact '~'. */
  function recall(s) {
    s.saga = null; if (s.mission) return; s.saga = {}; const T = now(s);
    for (const P of s.seers()) {
      const p = P.p, L = s.saga[p] = blank(), own = s.blds.filter(b => b.p === p && !b.dead).sort((a, b) => a.id - b.id), a = own.length ? own[0].id : 1, when = id => { const k = Math.max(0, Math.min(1, (id - a) / Math.max(1, s.nid - a))); return Math.round(T * k * k * Math.sqrt(k)); }; // early days make many new things, late ones few
      L.old = T; const G = [[0, 'founded']]; let age = 1, tc = own.find(b => b.t === 'tc') || own[0];
      for (const b of own) {
        if (b.flip) noteTurn(L, b.id, when(b.id));
        const t = when(b.id), d = b.done ? (t ? Math.min(T, t + 20) : 0) : -1, r = [b.id, b.t, b.x, b.y, t, d, 0], n = b.done ? grown(b) : 0, B = BUILDINGS[b.t]; for (let i = 1; i <= n; i++) r.push(Math.round(d + (T - d) * i / (n + 1))); L.b.push(r); if (d < 0) continue;
        while (b.t !== 'tc' && age < Math.min(P.age, B.age || 1)) G.push([Math.max(0, t - 5), 'age', ++age, '~']);
        if (B.marvel) G.push([d, 'marvel', b.t, b.id, '~']); else if (B.project) { for (let i = 0; i <= n; i++) G.push([i ? r[6 + i] : d, 'stage', b.t, i + 1, b.id, '~']); } else if (d && !B.wall && b.t !== 'gate' && !G.some(m => m[1] === 'first' && m[2] === b.t)) G.push([d, 'first', b.t, b.id, '~']);
      }
      while (age < P.age) { age++; G.push([Math.round(T * (.5 + .4 * age / 5)), 'age', age, '~']); }
      const tiles = []; for (let i = 0; i < s.road.length; i++) if (s.road[i] === p + 1) tiles.push([tc ? Math.max(Math.abs(i % s.W - tc.x), Math.abs(Math.floor(i / s.W) - tc.y)) : 0, i]); tiles.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      tiles.forEach(([, i], k) => { const t = Math.round(T * (.35 + .55 * Math.floor(k / 8) * 8 / tiles.length)); stamp(L, 'road', t); L.road.push(i); if (!k) G.push([t, 'road', i, '~']); });
      const E = s.peace && getPeace() && getPeace().of(s, p); if (E) { for (const id in E.won || {}) if (E.won[id] > 1) G.push([Math.floor(E.won[id] / 20), 'won', id]); for (const id in E.told || {}) if (E.told[id] && E.told[id].at) G.push([Math.floor(E.told[id].at / 20), 'tale', id, E.told[id].q]);
        for (const l in (E.sea || {}).been || {}) { const at = ((D.LANDS[l] || {}).finds || []).map(f => (P.finds || {})[f]).filter(Boolean); if (D.LANDS[l]) G.push([at.length ? Math.floor(Math.min(...at) / 20) : Math.round(T * .9), 'voyage', l, 1]); } } // the first find came home with the first ship
      while (L.pop < FOLK.length && P.pop >= FOLK[L.pop]) L.pop++;
      L.m = G.map((m, i) => [m, i]).sort((x, y) => x[0][0] - y[0][0] || x[1] - y[1]).map(x => x[0]); L.m.push([T, 'pen']);
    }
  }

  /* ---------- the words ---------- */
  const low = t => t[0].toLowerCase() + t.slice(1), cap = t => t[0].toUpperCase() + t.slice(1), an = t => (/^(?!uni)[aeiou]/i.test(t) ? 'an ' : 'a ') + t;
  const TH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'], NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const num = n => NUM[n] || String(n), some = (n, w, ws) => `${num(n)} ${n === 1 ? w : ws || w + 's'}`;
  // {town} is its name. {of} is the season: "spring". A list offers several ways to say it, and each town has its own.
  const FIRST = {
    house: ['A roof of our own', ['The first cottage was finished in {of}. It had one room, one window and a door that stuck, and everybody came to look at it.', 'Until now we had slept beside the wagons. In {of} the first cottage was finished, and we drew lots for who would sleep under a roof.']],
    farm: ['The first field', ['The berries would not last, so we ploughed. The first furrow was crooked, and nobody has ever straightened it.', 'We put seed in the ground in {of} and then stood looking at the bare earth, wondering if we had done it right.']],
    market: ['Market day', ['Four stalls and a great deal of shouting: {town} had a market. By noon somebody had sold the same goose twice.', 'The market opened in {of}. People who had only ever shared things learned to haggle, and found that they liked it.']],
    library: ['A house for books', ['The library opened with eleven books and forty empty shelves. “Room to grow,” said the scholar, and lit the lamp.', 'We built a house with nothing in it but books, and for a while some thought it a waste of good timber. Then the lamp began to burn all night.']],
    chapel: ['The chapel', ['The chapel was finished in {of}. It is quiet in there, even on market day.', 'We gave the best stone to the chapel. Its bell can be heard in the furthest field, and people set their day by it.']],
    university: ['The University', ['Scholars came from places we had never heard of, with one bag of clothes and six of books. {town} had a university.', 'The day the University opened, two professors were already arguing on the steps. We took it as a good sign.']],
    castle: ['Walls of stone', ['The castle took longer than anybody had promised. From its highest tower you can see every chimney in {town}.']],
    barracks: ['The watch', ['We built a barracks, and the first watch marched out of it in step, more or less.']],
    garden: ['Something beautiful', ['The first garden fed nobody and kept off no rain. It was the first thing we built only because it was lovely.', 'Somebody planted flowers where a shed was meant to go. We let them stay, and called it a garden.']],
    fountain: ['Fresh water', ['Water came to the middle of {town} in {of}, and the buckets went into the shed. Children have been falling into the fountain ever since.']],
    statue: ['A face in stone', ['We put up a statue. Nobody agrees on who it is meant to be, and everybody is sure that it looks like their grandmother.']],
    coffee: ['The coffee house', ['The coffee house opened, and suddenly everybody had an opinion. Most of the good ideas since then began at the table by its window.']],
    smithy: ['The forge', ['The smith lit the forge in {of}. You can hear the hammer all over {town}, and we sleep better for it.']],
  };
  const AGE = {
    2: ['A camp no longer', ['One morning in {of} we noticed that nobody called it the camp any more. {town} was a village, with a street and somebody to complain about it.', 'We took down the last of the tents in {of}. {town} was a village now, and it had the mud to prove it.']],
    3: ['The banner goes up', ['The Kingdom Age began in {of}. We raised a banner over the town centre, taller than it needed to be, so that travellers would see it from the ridge.', 'Messengers came with ribbons on their hats. {town} was on the maps of the kingdom, and only a little in the wrong place.']],
    4: ['The Crown Age', ['There were people in {town} now who had never seen a tent. In {of} the Crown Age began, and we built in stone, as if we meant to stay for ever.', 'In {of} we put slates on the old roofs and gilded the weathercock. {town} had reached the Crown Age, and wished to look the part.']],
    5: ['The lamps of learning', ['The Enlightenment came to {town} in {of}. People began to ask why, and then would not stop.', 'In {of} the windows of the library stayed bright till dawn. The Enlightenment Age had begun, and nobody in {town} wanted to sleep through it.']],
  };
  AGE[6] = ['Steam', ['In {of} a whistle blew in {town}, and every dog answered it. The Age of Steam had begun, and nothing was ever quite as quiet again.', 'The kettle had been trying to tell us for years. In {of} somebody finally listened, and put wheels on it. So the Age of Steam came to {town}.']];
  Object.assign(FIRST, {
    engine: ['A new kind of horse', ['The engine house was lit in {of}. It eats coal, drinks from the well and never asks for a Sunday.']],
    station: ['The station', ['{town} has a station, with a clock. For the first time we can all be late by exactly the same amount.', 'We built the platform before we had a train. In {of} people stood on it all the same, looking along the line.']],
    factory: ['The factory', ['The factory opened its doors in {of}. By evening it had made more boxes than our grandparents had owned.']],
    dock: ['A ship without sails', ['A ship came in against the wind in {of}, trailing smoke. The old sailors shook their heads, and then asked to see the engine.']],
    fair: ['The glass palace', ['They built it like a greenhouse and as large as a cathedral. When the sun came through the roof in {of}, somebody said that now we would have to fill it.']],
  });
  Object.assign(FIRST, { // what the gold of a rich town was spent on
    lantern: ['Light in the street', ['Somebody asked why a lamp needed gold on it. Then it got dark, and nobody asked again.']],
    square: ['A place in the middle', ['We paved a square in {of}, with a star in it. Children walk along its points, and never touch the ground between.']],
    bandstand: ['The band', ['The band played for the first time in {of}. It knew four tunes, and we asked for all of them twice.']],
    pond: ['The swans', ['We dug a lake, and in {of} two swans came to look at it. They have behaved ever since as if they had paid for it.']],
    monument: ['The Captain in gold', ['We put the Captain on a column, in gold. The Captain says it is far too much, and walks past it every day.']],
    clock: ['What time it is', ['The clock struck for the first time in {of}. All over {town} people looked up and found that they were late.']],
    arch: ['The arch', ['It is a gate without a fence. You could walk around it, and in all these years nobody has.']],
    palace: ['The Palace of the People', ['There is no king in it. On the first day we all went through the golden rooms in our good shoes, and in the evening we came back in our old ones.']],
    carousel: ['Round and round', ['The first ride was meant for the children. In {of} the queue was mostly grandmothers.']],
  });
  const STAGE = {
    cathedral: ['Cathedral Square', 'We marked out a square with string and pegs, and then dared to build something as large as the string.', 'The square was finished in {of}, down to the last bell. When they rang together for the first time, nobody in {town} spoke until they had stopped.'],
    harbour: ['The Grand Harbour', 'The first piles went into the water in {of}. {town} had a door to the sea.', 'The harbour was finished in {of}, lighthouse and all. On a clear night it is the last thing sailors see of us, and the first.'],
    watergarden: ['The Water Gardens', 'We dug the first pool in {of}, and it filled overnight. In the morning there was already a duck.', 'The Water Gardens were finished in {of}. People come from three days away to walk there and say nothing.'],
  };
  const MARVEL = { archive: 'Every letter, map and song that anybody would lend us is kept there now, and copied fair.', orchard: 'It is an orchard with stairs. In {of} the blossom falls four floors.', exchange: 'Merchants cross two kingdoms to stand under that roof and shout at one another.', observatory: 'From the top you can see the rings of a star, if you hold your breath.', glasshouse: 'Lemons grow in it while snow lies on the roof.', opera: 'On the first night the whole town came, and half of it sang along.', wonder: 'Travellers stop on the ridge when they see it, and forget what they were saying.' };

  /* What each kind of moment becomes. c: { s, p, m (the moment), t, town (its name, or "the town"), of (season), who(q), pick(list), P }.
     A page: { h: heading, x: text, pic }. A line in the margin: { note }. pic: { at: id of a building or [x, y], z: how close, folk: people to draw,
     fair: tables and flags, sea: a scene of art-voyages.js }. Without `at` it is the whole town. */
  const TELL = {
    adventure: c => ({ note: (root.COUNCIL || require('./council.js')).plans[c.m[2]].n + ' earned us a festival. We kept the invitation.' }),
    festival: c => ({ h: D.COUNCIL.holidays[c.m[2]].n, x: c.pick(['We counted guests until we ran out of fingers. By supper we had made room at every table.', 'The last visitors meant to leave before dark. We lent them lanterns for the road.']), pic: { at: 'tc', z: 1.2, folk: 'crowd', fair: 1 } }),
    worldwork: c => ({ h: D.COUNCIL.works[c.m[2]].n, x: c.s.players[1]?.human ? 'We sent word that the last stone was in place. Halfway down the road our messenger met theirs, carrying the same news.' : 'The builders came down from the scaffolding and looked up to see what they had made. It was a fine sight.', pic: { at: 'tc', z: 1.3, folk: 'crowd' } }),
    founded: c => ({ h: 'The first fire', x: c.pick([`We came in ${c.of} with four pairs of hands, a scout, and a Captain who said that this was the place. We lit a fire to see if it was. This is the story of ${c.town}.`, `It was ${c.of}, and we had walked for eleven days. The Captain put down the pack and said, “Here.” Nobody argued. That was the beginning of ${c.town}.`]), pic: { at: 'tc', z: 1.25, folk: 'start' } }),
    age: c => { const A = AGE[c.m[2]] || [AGES[c.m[2]] || 'A new age', ['A new age began in {of}.']]; return { h: A[0], x: c.say(A[1]), pic: {}, big: 1 }; },
    first: c => { const F = FIRST[c.m[2]], n = low(BUILDINGS[c.m[2]].n); return F ? { h: F[0], x: c.say(F[1]), pic: { at: c.m[3], z: 1.5, folk: 'near' } } : { note: c.m[2] === 'tc' ? 'We lit a second hearth, with a town centre around it.' : `We built our first ${n}.` }; },
    road: c => ({ h: 'A street', x: c.pick([`We laid the first road in ${c.of}. It did not go far, but for the first time you could cross ${c.town} with dry feet.`, `Everybody had been walking the same way through the grass, so in ${c.of} we made it a road.`]), pic: { at: [c.m[2] % c.s.W + .5, Math.floor(c.m[2] / c.s.W) + .5], z: 1.2, folk: 'near' } }),
    rail: c => ({ h: 'The iron road', x: c.pick([`We laid the first rails in ${c.of}. They run dead straight until they meet a tree with friends.`, `Two lines of iron, side by side, going somewhere. In ${c.of} the children of ${c.town} walked along them with their arms out.`]), pic: { at: [c.m[2] % c.s.W + .5, Math.floor(c.m[2] / c.s.W) + .5], z: 1.2, folk: 'near' } }),
    fair: c => (c.m[2] === 'open' ? { h: 'The World’s Fair', x: `The World’s Fair opened in ${c.of}. There were machines, and elephants made of soap, and a queue as far as the station.`, pic: { at: c.m[3], z: .95, folk: 'crowd', fair: 1 }, big: 1 } : { h: 'The last lamp', x: `The Fair closed its doors. The whole world had been to ${c.town}, and had left one glove behind.`, pic: { at: c.m[3], z: 1.1, folk: 'near' } }),
    grown: c => (c.m[2] === 2 ? { h: 'A second floor', x: `One of the cottages grew a second floor in ${c.of}, with a proper chimney. The neighbours admired it loudly, and began to measure their own.`, pic: { at: c.m[3], z: 1.6, folk: 'near' } } : { h: 'The first manor', x: `We remember that house when it had one room. In ${c.of} it became a manor, the first in ${c.town}, with glass in every window.`, pic: { at: c.m[3], z: 1.5, folk: 'near' } }),
    folk: c => ({ h: `${cap({ 25: 'twenty-five', 50: 'fifty', 75: 'seventy-five', 100: 'one hundred', 125: 'more than a hundred and twenty' }[c.m[2]])} of us`, x: { 25: `Somebody counted at supper, and there were twenty-five of us. We counted again to be sure. ${cap(c.town)} no longer fits around one table.`, 50: `We were fifty in ${c.of}. You can now meet somebody in ${c.town} and have to ask their name.`, 75: `Seventy-five people live here. The oldest of them still tells the others what it was like with four, whether they ask or not.`, 100: `The hundredth of us arrived in ${c.of}, and was given a cake and a great many handshakes, and looked rather alarmed.`, 125: `We have stopped counting out loud. There are more than a hundred and twenty of us, and ${c.town} hums from morning till night.` }[c.m[2]], pic: { z: 1, folk: 'crowd', at: 'tc' } }),
    marvel: c => ({ h: BUILDINGS[c.m[2]].n, x: c.say([`The last scaffolding came down in {of}, and there it stood. ${MARVEL[c.m[2]] || ''}`]), pic: { at: c.m[3], z: 1.15, folk: 'near' }, big: 1 }),
    fallen: () => ({ note: 'Our Wonder fell. We do not like to write about it.' }),
    stage: c => { const S = STAGE[c.m[2]], n = c.m[3], L = D.PROJECTS[c.m[2]].stages, T = L[n - 1], end = n === L.length; if (!S) return { note: `${BUILDINGS[c.m[2]].n}: ${T.n}.` }; return n === 1 || end ? { h: end ? S[0] : 'A great project begins', x: c.say([end ? S[2] : S[1]]), pic: { at: c.m[4], z: end ? .95 : 1.1, folk: 'near' }, big: end } : { note: `${S[0]} grew: ${low(T.n)}.` }; },
    met: c => ({ h: 'Neighbours', x: c.pick([`We are not alone. In ${c.of} we met ${c.who(c.m[2])}, whose town had been there all the time. Both sides were very polite, and stared.`, `Beyond the trees there was smoke, and under the smoke a town. That is how we met ${c.who(c.m[2])} in ${c.of}.`]), pic: { at: 'tc', z: 1.5, folk: 'meet', q: c.m[2] } }),
    friends: c => (c.m[3] > 2 ? { h: 'Allies', x: c.pick([`${c.who(c.m[2])} and ${c.town} are allies. There was a treaty, with seals and ribbons, but the hand was shaken first.`, `In ${c.of} ${c.who(c.m[2])} rode over with the whole household, and we signed our names under one another’s. Whatever comes now, it comes to both of us.`]), pic: { at: 'tc', z: 1.35, folk: 'meet', q: c.m[2], fair: 1 }, big: 1 } : { h: 'A true friend', x: c.pick([`We used to say “the neighbours”. Since ${c.of} we say “our friends”. ${c.who(c.m[2])} came to visit without needing anything at all.`, `${c.who(c.m[2])} came to supper in ${c.of} and stayed for three days. There is a chair here now that nobody else sits in.`]), pic: { at: 'tc', z: 1.5, folk: 'meet', q: c.m[2] } }),
    tale: c => { const S = getStories(), A = S && S.ALL[c.m[2]]; return A ? { note: `With ${c.who(c.m[3])}: ${low(A.n)}.` } : null; },
    raised: c => (c.m[2] === 'bridge' ? { h: 'The bridge', x: 'It took two towns to build it, one from each side, and there was a moment in the middle when nobody was sure that it would meet. It met.', pic: { at: [c.m[3], c.m[4]], z: 1.3, folk: 'near' } } : { h: 'A light on the hill', x: 'The beacon was lit at dusk. Far away, after a while, somebody answered.', pic: { at: [c.m[3], c.m[4]], z: 1.4, folk: 'near' } }),
    found: c => (c.m[2] === 'golden' ? null : { note: `We learned ${D.DISC[c.m[2]].n.startsWith('The ') ? low(D.DISC[c.m[2]].n) : 'about ' + low(D.DISC[c.m[2]].n)}.` }),
    book: c => ({ note: `Our scholars finished ${c.m[2] === 'copies' ? 'copies of our books for the neighbours' : c.m[2] === 'chronicle' ? 'a Town chronicle for the library' : 'the ' + low(D.BOOKS[c.m[2]].n)}.` }),
    feast: c => ({ h: 'A feast day', x: `We put every table in ${c.town} end to end, and it was still not enough. There was a great deal of singing, and some of it was good.`, pic: { at: 'tc', z: 1.15, folk: 'crowd', fair: 1 } }),
    show: c => ({ h: 'Lights in the sky', x: `That night in ${c.of} there were fireworks over ${c.town}. The dogs hid, the babies stared, and the old people held hands.`, pic: { at: c.m[2], z: .95, folk: 'crowd' } }),
    loot: c => ({ note: { chest: 'The Captain came home with a lost treasure.', camp: 'The Captain cleared a bandit camp.', ruin: 'The Captain searched an ancient ruin, and came back with cobwebs and ideas.' }[c.m[2]] || 'The Captain found something.' }),
    shrine: () => ({ note: 'We lit a hearth shrine out in the wild.' }), level: () => ({ note: 'Our Captain had learned everything there is to learn, and was impossible for a week.' }), fell: () => ({ note: 'Our Captain fell, and came back to us. We had kept supper warm.' }),
    raid: c => ({ h: 'The alarm bell', x: `In ${c.of} we rang the bell because we had to. Strangers had come, and not to trade. We held on to one another, and to ${c.town}.`, pic: { at: 'tc', z: 1.2, folk: 'guard' } }),
    wave: c => (c.m[2] === 1 || c.m[2] === c.m[3] ? { h: c.m[2] === 1 ? 'They came' : 'The last wave', x: c.m[2] === 1 ? `We saw their dust long before we heard them. The first raiders came in ${c.of}, and we stood where we were.` : `They came one last time, with everything they had. We had nothing left to say to them, and shut the gate.`, pic: { at: 'tc', z: 1.1, folk: 'guard' } } : { note: `Wave ${c.m[2]} came, and went.` }),
    beaten: c => ({ h: 'A banner comes down', x: `${c.who(c.m[2])} is beaten. We walked through the empty gate in ${c.of}, and nobody cheered as loudly as they had thought they would.`, pic: { at: 'tc', z: 1.1, folk: 'guard' } }),
    over: c => (c.m[3] === c.p ? { h: 'Still here', x: `It is over, and ${c.town} still stands. The bell is ringing, and this time it is good news.`, pic: { folk: 'crowd' }, big: 1 } : { h: 'The hearth goes cold', x: `This is the last page. ${cap(c.town)} is gone, but we carried a coal from the hearth away with us, in a pot. It is still warm.`, pic: { back: 30 }, big: 1 }),
    won: c => { const g = getPeace().GOALS.find(g => g.id === c.m[2]); return g ? { h: g.n, x: g.win.replace(/\b(y)our\b/gi, (w, y) => (y === 'Y' ? 'Our' : 'our')).replace(/\byou\b/g, 'we').replace(/\bYou\b/g, 'We'), pic: { folk: 'crowd' }, big: 1 } : null; },
    voyage: c => { const l = (D.LANDS || {})[c.m[2]]; if (!l) return null; const n = low(l.n[0]) === 't' && l.n.startsWith('The ') ? low(l.n) : l.n; return c.m[3] ? { h: l.n, x: c.pick([`A ship came home in ${c.of} from ${n}, where nobody from ${c.town} had ever been. We were on the pier before the ropes were.`, `They have been to ${n}, and drew it on the chart with a very steady hand. In ${c.of} we listened to them until the candles were gone.`]), pic: { sea: c.m[2] } } : { note: `A ship came home from ${n} again.` }; },
    pen: c => ({ h: 'Somebody finds a pen', x: `Nobody had written anything down until now. The pages before this one are from memory: the order is right, but do not ask us for the day. From here on it is all true.`, pic: { z: 1, at: 'tc', folk: 'near' } }),
  };
  // By then the town had...
  function tally(s, p, t) {
    const L = s.saga[p], n = {}; for (const r of L.b) if (r[5] >= 0 && r[5] <= t && (!r[6] || r[6] > t)) n[r[1]] = (n[r[1]] || 0) + 1; return n;
  }
  function seen(n) { // "nine homes, four fields and a market"
    const l = []; if (n.house) l.push(some(n.house, 'home')); if (n.farm) l.push(some(n.farm, 'field')); const rest = Object.keys(n).filter(t => ['library', 'market', 'chapel', 'university', 'castle'].includes(t)).slice(0, 2); for (const t of rest) l.push(n[t] > 1 ? num(n[t]) + ' ' + low(BUILDINGS[t].n).replace(/y$/, 'ie') + 's' : an(low(BUILDINGS[t].n)));
    return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0] || '';
  }

  const YEAR = s => getSky().SEASON * 4, sky = (s, t) => getSky().at({ tick: t * 20, seed: s.seed, map: s.map });
  const clock = t => (t >= 3600 ? Math.floor(t / 3600) + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0') : Math.floor(t / 60)) + ':' + String(t % 60).padStart(2, '0');
  function date(s, t) { const y = Math.floor(t / YEAR(s)) + 1; return `${sky(s, t).name}, the ${TH[y] || y + 'th'} year`; }

  /* The book: [{ t, date, h, x, pic, chapter (age), start (first page of a chapter), notes: [[second, words]], last }]. Small news is gathered
     on a page of its own at the end of each chapter. */
  function pages(s, p, name) {
    const L = s.saga && s.saga[p]; if (!L) return []; const out = [], town = name || 'the town', hash = getSky().hash; let age = 1, notes = []; const nth = {};
    const flush = () => { for (let i = 0; i < notes.length; i += 9) out.push({ t: notes[i][0], date: AGES[age], h: i ? 'More small news' : 'Small news', x: '', notes: notes.slice(i, i + 9), chapter: age }); notes = []; };
    for (const m of L.m) {
      const f = TELL[m[1]]; if (!f) continue; const t = m[0], of = low(sky(s, t).name), about = m[m.length - 1] === '~';
      const many = nth[m[1]] = (nth[m[1]] || 0) + 1, pick = l => l[(Math.floor(hash(s.seed, m[1].length * 7 + m[1].charCodeAt(1), 21) * 60) + many) % l.length], fill = x => x.replace(/\{of\}/g, of).replace(/(^|[.!?] )\{town\}/g, (q, a) => a + cap(town)).replace(/\{town\}/g, town);
      const who = q => { const P = s.players[q]; return P ? P.name : 'a stranger'; };
      const r = f({ s, p, m, t, town, of, who, pick, say: l => fill(pick(l)), P: s.players[p] }); if (!r) continue;
      if (r.note) { notes.push([t, r.note]); continue; }
      if (m[1] === 'age') { flush(); age = m[2]; const n = seen(tally(s, p, t)); if (n) r.x += ` By then we had ${n}.`; }
      if (m[1] === 'over') flush();
      out.push({ t, date: (about ? 'About ' : '') + (about ? low(date(s, t)) : date(s, t)), h: r.h, x: r.x, pic: r.pic, chapter: age, start: m[1] === 'age' || m[1] === 'founded' ? 1 : 0, big: r.big ? 1 : 0, kind: m[1] });
    }
    flush();
    if (!s.over) { const t = now(s), n = seen(tally(s, p, t)); out.push({ t, date: date(s, t), h: 'Today', x: `${cap(town)} has ${s.players[p].pop} people${n ? (/,| and /.test(n) ? ', ' : ' and ') + n : ''}. The next page is still empty.`, pic: { folk: 'near' }, chapter: age, last: 1, kind: 'today' }); }
    return out;
  }

  /* ---------- the town as it was ----------
     ghost(sim, p) is a world to look at, never to step: it borrows everything from the real one except this person's town, which seek(t)
     sets to second t. It returns what changed on the way there: [['built' | 'grown' | 'gone' | 'age', building or age]]. */
  function ghost(s, p) {
    const L = s.saga[p], W = s.W, g = Object.create(s), P = Object.assign({}, s.players[p]), objs = new Map(), end = now(s), mem = s.fogs[p] || s.fogs[0], w = p + 1;
    const own = k => (v => Object.defineProperty(g, k, { value: v, writable: true, enumerable: true, configurable: true })), set = (k, v) => own(k)(v);
    set('film', true); set('me', p); set('units', []); set('proj', []); set('ev', []); set('uc', {}); set('ents', new Map()); set('blds', []); set('nodes', []); set('tick', s.tick); set('skyFrom', 0); set('hour', null); set('roadV', 1); set('road', new Uint8Array(W * W));
    set('players', s.players.map((q, i) => (i === p ? P : q))); set('peace', { fest: {}, f: {}, met: {}, want: {}, won: {}, of: {} }); g.peace.of[p] = g.peace; set('fogs', []); g.fogs[p] = mem.map(v => (v ? 2 : 0)); // what is known by now can be seen, so that nothing stays grey
    const cuts = [], land = L.land || []; let t = 0;
    for (const v of L.cut) {
      if (v < 0) { t = -v - 1; continue; }
      const k = Math.floor(v / (W * W)), i = v % (W * W), kind = k > DUG.length ? 'tree' : DUG[k];
      const n = kind && { id: -2e6 - cuts.length, k: 'r', t: kind, x: i % W, y: Math.floor(i / W), n: NODES[kind].amt, max: NODES[kind].amt };
      if (k > DUG.length) n.grove = k - DUG.length - 1;
      cuts.push([t, i, n]);
    }
    const lays = []; for (const v of L.road) if (v < 0) t = -v - 1; else lays.push([t, v]);
    const rails = []; for (const v of L.rail || []) if (v < 0) t = -v - 1; else rails.push([t, v]); set('railV', 1); set('rail', new Uint8Array(W * W)); let run = 0;
    const ages = L.m.filter(m => m[1] === 'age'), raised = L.m.filter(m => m[1] === 'raised'), rise = c => { const m = raised.find(m => m[3] === Math.floor(c.x) && m[4] === Math.floor(c.y)); return m ? m[0] : 0; };
    const sites = s.sites.filter(c => !c.tale || c.done).map(c => [rise(c), c]), still = s.nodes.filter(n => !NODES[n.t].animal);
    let at = -1, cutN = -1, dug = -1, laid = 0;
    set('seek', to => {
      const news = [], fwd = at >= 0 && to >= at; at = to; g.tick = to * 20;
      const age = ages.reduce((a, m) => (m[0] <= to ? Math.max(a, m[2]) : a), 1); if (age !== P.age) { if (fwd && age > P.age) news.push(['age', age]); P.age = age; g.uc = {}; }
      if (P.finds) { P.finds = {}; const F = s.players[p].finds; for (const k in F) if (F[k] <= to * 20) P.finds[k] = F[k]; }
      const was = g.ents, on = new Map(), blds = [];
      for (const r of L.b) {
        if (r[4] > to || (r[6] && r[6] <= to)) { if (fwd && r[6] && was.has(r[0])) news.push(['gone', objs.get(r[0])]); continue; }
        let b = objs.get(r[0]); if (!b) { const real = s.ents.get(r[0]); objs.set(r[0], b = { id: r[0], k: 'b', t: r[1], p, x: r[2], y: r[3], sz: BUILDINGS[r[1]].sz, hp: 1e9, queue: [], rally: null, seen: 255, nb: 0, done: false, prog: 0, last: real && !real.done ? real.prog : 0 }); }
        const done = r[5] >= 0 && r[5] <= to; let n = 0; for (let i = 7; i < r.length; i++) if (r[i] <= to) n++;
        const turns = L.turns?.[b.id];
        if (turns) { let i = 0; while (i < turns.length && turns[i] <= to) i++; b.flip = i % 2 === 1; }
        const moves = L.moves?.[b.id];
        if (moves) { let i = 0; while (i < moves.length && moves[i][0] <= to) i++; b.x = i ? moves[i - 1][1] : r[2]; b.y = i ? moves[i - 1][2] : r[3]; }
        if (fwd && done && !b.done) news.push(['built', b]); else if (fwd && done && b.n < n) news.push(['grown', b]);
        b.done = done; b.n = n; b.prog = done ? 1 : r[5] >= 0 ? Math.max(.05, (to - r[4]) / Math.max(1, r[5] - r[4])) : b.last; if (BUILDINGS[b.t].project) b.stage = done ? n + 1 : 0; else if (b.t === 'house') b.lv = n + 1; blds.push(b); on.set(b.id, b);
      }
      g.blds = blds; g.ents = on;
      // Unwind later edits in reverse order. A tree can move, be harvested and be replaced on the same tile.
      let c = 0; while (c < cuts.length && cuts[c][0] <= to) c++;
      let d = 0; while (d < land.length && land[d][0] <= to) d++;
      if (c !== cutN) {
        const nodes = new Map(still.map(n => [n.y * W + n.x, n]));
        for (let i = cuts.length - 1; i >= c; i--) { const [, tile, n] = cuts[i]; if (n) nodes.set(tile, n); else nodes.delete(tile); }
        g.nodes = Array.from(nodes.values());
      }
      if (dug !== d) {
        g.terr = s.terr.slice();
        for (let i = land.length - 1; i >= d; i--) g.terr[land[i][1]] = land[i][2];
        dug = d;
      }
      cutN = c;
      if (laid && lays[laid - 1][0] > to) { laid = 0; g.road = new Uint8Array(W * W); } const l0 = laid; while (laid < lays.length && lays[laid][0] <= to) { const i = lays[laid++][1]; g.road[i] = g.road[i] ? 0 : w; } if (laid !== l0 || !l0) g.roadV++;
      if (run && rails[run - 1][0] > to) { run = 0; g.rail = new Uint8Array(W * W); g.railV++; } while (run < rails.length && rails[run][0] <= to) { const i = rails[run++][1]; g.rail[i] = g.rail[i] ? 0 : w; g.railV++; }
      g.sites = sites.filter(q => q[0] <= to).map(q => q[1]); return news;
    });
    set('end', end); set('sites', []); g.seek(0); return g;
  }

  /* The film: how the seconds of play are spread over it, so that busy days take longer than quiet ones.
     { secs: how long it runs, at(k): second of play for k from 0 to 1, marks: [{ k, t, h, date }] the moments to name on the way } */
  function film(s, p) {
    const L = s.saga[p], over = L.m.find(m => m[1] === 'over'), end = Math.max(1, over ? over[0] - (over[3] === p ? 0 : 1) : now(s)), N = 240, W = new Float64Array(N); // a town that fell is last seen standing
    const hit = (t, w) => { const i = Math.min(N - 1, Math.floor(t / end * N)); for (let j = Math.max(0, i - 3); j <= Math.min(N - 1, i + 1); j++) W[j] += w / 5; }; let n = 0;
    for (const r of L.b) { if (r[5] >= 0 && r[5] <= end) { hit(r[5], BUILDINGS[r[1]].wall ? .15 : 1); n += BUILDINGS[r[1]].wall ? .1 : 1; } for (let i = 7; i < r.length; i++) { hit(r[i], .5); n += .5; } }
    const P = pages(s, p, '').filter(q => q.t <= end && !q.notes && (q.big || (q.start && q.kind !== 'founded') || ['marvel', 'stage', 'raised'].includes(q.kind))); for (const q of P) hit(q.t, 2.5);
    let sum = 0; for (const v of W) sum += v; const C = [0]; for (let i = 0; i < N; i++) C.push(C[i] + .4 / N + .6 * (sum ? W[i] / sum : 1 / N)); const all = C[N];
    const at = k => { const v = Math.max(0, Math.min(1, k)) * all; let i = 0, j = N; while (j - i > 1) { const m = (i + j) >> 1; if (C[m] <= v) i = m; else j = m; } return Math.min(end, (i + (v - C[i]) / (C[i + 1] - C[i])) / N * end); };
    const back = t => { const x = Math.min(1, t / end) * N, i = Math.min(N - 1, Math.floor(x)); return (C[i] + (C[i + 1] - C[i]) * (x - i)) / all; };
    return { end, secs: Math.round(Math.max(16, Math.min(75, 12 + n * .42))), at, back, marks: P.map(q => ({ k: back(q.t), t: q.t, h: q.h, date: q.date })) };
  }

  const API = { begin, run, hear, cut, land, turn, move, recall, pages, ghost, film, date, clock, tally, sky, TELL, FIRST, HEAR };
  root.SAGA = API; if (inNode) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
