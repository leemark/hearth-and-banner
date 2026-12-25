'use strict';
/* The story campaign: six linked missions for the Captain. No DOM; the state of a running mission lives in
   sim.mission = { id, k, got: {goal: tick}, seen: {goal: tick}, v: {} }, so a saved game carries it along. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const D = root.DATA || require('./data.js');
  const simOf = () => root.SIM || require('./sim.js');
  const SEC = 20, SCALE = { easy: .7, normal: 1, hard: 1.35 };

  const WHO = {
    wren: { n: 'Old Wren', t: 'villager', c: '#2f74d8' }, tam: { n: 'Tam the scout', t: 'scout', c: '#2f74d8' },
    ysolde: { n: 'Lady Ysolde', t: 'knight', c: '#e2a91c' }, maerwen: { n: 'Queen Maerwen', t: 'guard', c: '#8a4fc4' },
    garrick: { n: 'Red Garrick', t: 'hero', c: '#d23a2e', lv: 2 }, hask: { n: 'Baron Hask', t: 'hero', c: '#d23a2e', lv: 5 },
  };

  /* ---------- helpers for mission scripts ---------- */
  const home = s => s.blds.find(b => b.p === 0 && b.t === 'tc' && !b.dead);
  const units = (s, p, f) => s.units.filter(u => u.p === p && !u.dead && (!f || f(u)));
  const soldiers = s => units(s, 0, u => u.t !== 'villager' && u.t !== 'hero' && u.t !== 'scout');
  const built = (s, p, t) => s.blds.filter(b => b.p === p && b.t === t && b.done && !b.dead);
  const sec = s => s.tick / SEC;
  const say = (s, who, text) => s.emit('say', { who, text });
  const once = (s, k) => { const v = s.mission.v; if (v[k]) return false; v[k] = s.tick || 1; return true; };
  const since = (s, k) => (s.mission.v[k] ? (s.tick - s.mission.v[k]) / SEC : -1);
  const minutes = t => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const some = (s, n) => Math.max(1, Math.round(n * s.mission.k));
  function squad(s, p, list, x, y) { // 'footman*4 archer*2' around a spot
    const ids = [];
    for (const part of list.split(' ')) {
      const [t, n] = part.split('*');
      for (let i = 0; i < (+n || 1); i++) { const a = s.rand() * 6.283, r = .5 + s.rand() * 2.2, f = s.nearFree(x + Math.cos(a) * r, y + Math.sin(a) * r, p); if (f) ids.push(s.addUnit(t, p, f[0], f[1]).id); }
    }
    return ids;
  }
  function raid(s, p, list, text) { // a band that comes from the edge of the map and goes for the town
    const h = home(s); if (!h) return; const at = s.rim(h, p); if (!at) return; const m = s.mid(h), ids = squad(s, p, list, at[0], at[1]);
    for (const id of ids) s.ents.get(id).hunts = true;
    s.cmd(p, { c: 'amove', ids, x: m[0], y: m[1] }); s.reveal(at[0], at[1], 5); s.emit('raid', { x: at[0], y: at[1], p, text });
  }
  function put(s, p, t, x, y, R = 9) { // a finished building as near as possible to a corner
    const known = s.revealed; s.revealed = true; let best = null, bd = 1e9; // mission set-up may build where nobody has looked yet
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d < bd && s.canPlace(p, t, x + i, y + j)) { bd = d; best = [(x | 0) + i, (y | 0) + j]; } }
    s.revealed = known; return best && s.addBld(t, p, best[0], best[1], true);
  }
  const H2 = s => homes(s)[1];
  const homes = s => s.starts.map(q => [q.x + 2, q.y + 2]);
  function road(s, k) { // a point part of the way from your start to the other one
    const v = s.mission.v; if (!v.road) { const a = s.starts[0], b = s.starts[1], f = s.nearFree(a.x + 2, a.y + 5.5, 0), q = s.findPath(f[0], f[1], b.x, b.y, b.x + 4, b.y + 4, 2, 0).pts; v.road = [[a.x + 2, a.y + 2]]; for (let i = 0; i < q.length; i++) { const l = v.road[v.road.length - 1], n = Math.ceil(Math.hypot(q[i][0] - l[0], q[i][1] - l[1])); for (let j = 1; j <= n; j++) v.road.push([l[0] + (q[i][0] - l[0]) * j / n, l[1] + (q[i][1] - l[1]) * j / n]); } }
    return v.road[Math.min(v.road.length - 1, Math.round(k * (v.road.length - 1)))];
  }
  const looted = (s, t, p = 0) => s.sites.filter(c => c.t === t && c.done && c.by === p).length;
  const total = (s, t) => s.sites.filter(c => c.t === t).length;
  const spot = c => c && [c.x, c.y];
  const nearSite = (s, t) => { const h = s.heroOf(0) || s.units.find(u => u.p === 0); let b = null, bd = 1e9; if (h) for (const c of s.sites) if (c.t === t && !c.done && !(c.owner === 0)) { const d = Math.hypot(c.x - h.x, c.y - h.y); if (d < bd) { bd = d; b = c; } } return spot(b); };

  /* ---------- the missions ---------- */
  const MISSIONS = [
    {
      id: 'embers', guards: 1, n: 'Embers', map: 'green', size: 'small', seed: 41, cap: 2, mins: '10 to 15 min',
      brief: ['Thornhollow burned in the night. Reavers in the pay of Baron Hask took the winter hoard and left the hearth cold.', 'The villagers who came back have named you Captain. Raise the village again, then go and take back what is yours.'],
      win: 'The hoard is home and the hearth is lit. In the ashes of the camp lies a purse stamped with Baron Hask’s seal.',
      lose: 'Thornhollow has gone dark for good.',
      perks: ['cloak', 'blade'],
      players: [{}, { raid: true, name: 'Hask’s reavers', people: 'karhold' }],
      setup(s) {
        const H = homes(s), [x, y] = H[0]; s.wildPlayer(); s.mission.v.site = 0;
        s.putSite('chest', [], x, y, 12, 17, [H[0]]); s.putSite('chest', ['wolf', 'wolf'], x, y, 15, 22, [H[0]]);
        const c = s.putSite('camp', s.mission.k < 1 ? ['footman', 'footman', 'spearman'] : s.mission.k > 1 ? ['footman', 'footman', 'spearman', 'spearman', 'archer', 'archer'] : ['footman', 'footman', 'spearman', 'archer'], x, y, 25, 34, [H[0]]);
        s.mission.v.site = c.id;
      },
      goals: [
        { id: 'food', t: 'Gather 60 food', h: 'Select your villagers, then % the berries or sheep near the town centre.', done: s => s.players[0].stats.gathered.f >= 60, n: s => [s.players[0].stats.gathered.f, 60] },
        { id: 'folk', t: 'Train villagers until you have 7', h: 'Select the town centre and press the villager button. Each one costs 50 food.', done: s => units(s, 0, u => u.t === 'villager').length >= 7, n: s => [units(s, 0, u => u.t === 'villager').length, 7] },
        { id: 'house', t: 'Build a house', h: 'Select a villager, choose Build, then House. It makes room for five more people.', done: s => built(s, 0, 'house').length > 0 },
        { id: 'barracks', t: 'Build a barracks', h: 'It costs 150 wood, so send three or four villagers to the trees.', after: ['folk'], done: s => built(s, 0, 'barracks').length > 0 },
        { id: 'men', t: 'Train 4 footmen', h: 'Select the barracks. A footman costs 50 food and 20 gold.', after: ['barracks'], done: s => units(s, 0, u => u.t === 'footman').length >= 4, n: s => [units(s, 0, u => u.t === 'footman').length, 4] },
        { id: 'camp', t: 'Take back the hoard from the reaver camp', h: 'Select your Captain and soldiers, press Q for attack-move, then click the camp. Press U in the fight.', after: ['men'], at: s => spot(s.ents.get(s.mission.v.site)), done: s => { const c = s.ents.get(s.mission.v.site); return c && c.done && c.by === 0; } },
        { id: 'chests', opt: true, t: 'Open both lost chests', h: 'Send the Captain. Wolves guard one of them.', at: s => nearSite(s, 'chest'), done: s => looted(s, 'chest') >= 2, n: s => [looted(s, 'chest'), 2] },
      ],
      lost: s => (home(s) ? '' : 'The town centre has fallen.'),
      run(s) {
        const m = s.mission, h = s.starts[0];
        if (once(s, 'hello')) { say(s, 'wren', 'Captain. You’re on your feet. Good. There are four of us left who can work, and the berries are still on the bushes.'); say(s, 'tam', 'I’ve seen two chests the reavers dropped as they ran. Worth a look, if you can spare the walk.'); }
        if (m.got.house && once(s, 'house')) say(s, 'wren', 'A roof. That’s a start. People will come back when they see smoke from a chimney.');
        if (m.got.barracks && once(s, 'warn')) say(s, 'tam', 'Riders’ dust on the road! A few reavers are coming back for what they missed. Keep the villagers close.');
        if (m.v.warn && since(s, 'warn') > 45 && once(s, 'raid1')) raid(s, 1, `footman*${some(s, 2)} spearman*1`, 'Reavers are coming back');
        if (m.got.men && once(s, 'found')) { const c = s.ents.get(m.v.site); s.reveal(c.x, c.y, 6); s.emit('ping', { x: c.x, y: c.y }); say(s, 'tam', 'Found them, Captain. Tents, a red flag, and our hoard stacked beside the fire. I’ve marked it on your map.'); say(s, 'wren', 'Sound your War cry when the blades cross. It puts heart into frightened lads.'); }
        if (sec(s) > 540 && !m.got.men && once(s, 'raid2')) raid(s, 1, `footman*${some(s, 2)}`, 'More reavers on the road'); void h;
      },
      ended: s => !!s.mission.got.camp,
    },
    {
      id: 'road', guards: 1, n: 'The Bandit Road', map: 'amber', size: 'large', seed: 12, cap: 3, mins: '5 to 10 min',
      brief: ['The purse was only a first payment. Red Garrick’s band holds the forest road, and Hask pays them to keep it shut.', 'You march without a town at your back. Free the prisoners in each camp and they will march with you. If you fall out here, nobody is coming.'],
      win: 'The road is open. Garrick’s letters show where Hask’s army marches next: the mountain pass, and Lady Ysolde’s people beyond it.',
      lose: 'The road has kept its secret.',
      perks: ['horn', 'boots'],
      players: [{ bare: true }, { raid: true, name: 'Red Garrick', people: 'eshar' }],
      setup(s) {
        const m = s.mission, H = homes(s); s.wildPlayer(); s.players[0].age = 2; s.players[1].heroLv = m.k < 1 ? 2 : 3; s.uc = {};
        const [x, y] = H[0]; squad(s, 0, 'footman*6 archer*3 healer*2 scout*1', x, y);
        if (s.players[0].perks.includes('company')) squad(s, 0, 'guard*3', x, y);
        const g = [['footman', 'footman', 'spearman', 'spearman'], ['footman', 'spearman', 'archer', 'archer'], ['footman', 'footman', 'spearman', 'archer', 'archer', 'archer'], ['footman', 'footman', 'footman', 'spearman', 'spearman', 'archer', 'archer']]; if (m.k > 1) g.forEach(q => q.push('spearman')); if (m.k < 1) g.forEach(q => q.pop());
        m.v.camps = [.24, .42, .6, .78].map((k, i) => { const q = road(s, k), c = s.putSite('camp', g[i], q[0], q[1], 0, 6, [H[0]]); return c ? c.id : 0; }).filter(Boolean);
        const mid = road(s, .4); s.putSite('ruin', ['wolf', 'wolf', 'wolf'], mid[0], mid[1], 9, 20, [H[0]]); s.putSite('chest', ['wolf'], x, y, 10, 20, [[-99, -99]]); s.putSite('chest', ['wolf', 'wolf'], H[1][0], H[1][1], 14, 24, [H[0]]);
        const e = s.starts[1]; put(s, 1, 'barracks', e.x, e.y); if (m.k > 1) put(s, 1, 'tower', e.x + 4, e.y + 4); put(s, 1, 'house', e.x + 5, e.y - 1); put(s, 1, 'house', e.x - 2, e.y + 5);
        const f = s.nearFree(H[1][0] + 1.5, H[1][1] + 2.5, 1); m.v.boss = s.addHero(1, f[0], f[1]).id; squad(s, 1, `footman*${some(s, 4)} spearman*${some(s, 2)} archer*${some(s, 3)}`, H[1][0] + 1, H[1][1] + 3);
      },
      goals: [
        { id: 'camps', t: 'Clear the bandit camps along the road', h: 'Attack-move (Q, then click) keeps everyone fighting together. Rest between camps: your healer and the Captain mend.', at: s => nearSite(s, 'camp'), done: s => looted(s, 'camp') >= total(s, 'camp'), n: s => [looted(s, 'camp'), total(s, 'camp')] },
        { id: 'boss', t: 'Defeat Red Garrick in his hideout', h: 'He has a Captain’s skills too. Spread out when he raises his hammer.', at: s => spot(s.ents.get(s.mission.v.boss)) || homes(s)[1], done: s => !s.ents.has(s.mission.v.boss) },
        { id: 'ruin', opt: true, t: 'Explore the ruin in the woods', h: 'Only the Captain can go inside. It takes about five seconds.', at: s => nearSite(s, 'ruin'), done: s => looted(s, 'ruin') > 0 },
        { id: 'few', opt: true, end: true, t: 'Lose no more than 6 soldiers', h: 'Pull wounded soldiers back to the healer.', done: s => s.players[0].stats.lost <= 6, n: s => [s.players[0].stats.lost, 6] },
      ],
      lost: s => (s.players[0].heroAt ? 'The Captain fell on the road.' : ''),
      run(s) {
        const m = s.mission;
        if (once(s, 'hello')) { const c = s.ents.get(m.v.camps[0]); if (c) { s.reveal(c.x, c.y, 4); s.emit('ping', { x: c.x, y: c.y }); } say(s, 'tam', 'Four camps between us and Garrick, one after the other. The first is just ahead.'); say(s, 'wren', 'I packed bandages, not miracles. If you go down out here, Captain, that’s the end of it.'); }
        m.v.camps.forEach((id, i) => {
          const c = s.ents.get(id); if (!c || !c.done || !once(s, 'free' + i)) return;
          const f = squad(s, 0, ['footman*2 archer*1', 'spearman*2 archer*1', 'footman*2 healer*1', 'footman*2 archer*2'][i], c.x, c.y + 1); s.emit('trained', { t: 'footman', x: c.x, y: c.y, p: 0, id: f[0] });
          const n = s.ents.get(m.v.camps[i + 1]); if (n) { s.reveal(n.x, n.y, 4); s.emit('ping', { x: n.x, y: n.y }); }
          if (i === 0) say(s, 'tam', 'These were farmers a month ago. They’ve picked up the bandits’ own swords, and they want to come.');
          if (i === 1) say(s, 'garrick', 'So you’re the one cutting my tents down. Keep walking. I’ve a hammer here with your name on it.');
          if (i === 2) { const a = c.x, b = c.y, e = s.nearFree(a + (H2(s)[0] > a ? 9 : -9), b + (H2(s)[1] > b ? 9 : -9), 1); if (e) { const w = squad(s, 1, `scout*${some(s, 4)} footman*${some(s, 2)}`, e[0], e[1]); for (const id of w) s.ents.get(id).hunts = true; s.cmd(1, { c: 'amove', ids: w, x: a, y: b }); } s.emit('raid', { x: a, y: b, p: 1, text: 'Ambush' }); say(s, 'tam', 'It’s a trap, Captain! Riders in the trees!'); }
          if (i === 3) say(s, 'wren', 'That’s the last camp. Garrick is close now. Let everyone rest before we go in.');
        });
        const b = s.ents.get(m.v.boss); if (b && s.units.some(u => u.p === 0 && Math.hypot(u.x - b.x, u.y - b.y) < 11) && once(s, 'meet')) { s.reveal(b.x, b.y, 7); say(s, 'garrick', 'Hask pays by the head, Captain. Yours will buy me a hall.'); }
      },
      ended: s => !!s.mission.got.boss && !!s.mission.got.camps,
    },
    {
      id: 'pass', n: 'The Frozen Pass', map: 'frost', size: 'small', seed: 23, cap: 4, mins: '15 to 20 min',
      brief: ['Hask’s vanguard is climbing toward the pass. If it breaks through, every valley behind you burns.', 'Hold the old waystation against seven waves. Lady Ysolde’s people are on the road in the snow, so bring them in if you can.'],
      win: 'The seventh wave broke on your walls. Ysolde’s people are alive, and she has given you the lantern road into Hask’s own lands.',
      lose: 'The pass is open, and Hask’s army is pouring through.',
      perks: ['hammer', 'lantern'],
      players: [{ rich: true }, { raid: true, name: 'Hask’s vanguard', people: 'eshar' }],
      setup(s) {
        const m = s.mission, H = homes(s), h = s.starts[0]; s.wildPlayer(); s.players[0].age = 2; s.uc = {};
        put(s, 0, 'barracks', h.x - 4, h.y + 6); put(s, 0, 'range', h.x + 6, h.y - 4); put(s, 0, 'house', h.x - 3, h.y - 3); put(s, 0, 'house', h.x, h.y - 4); put(s, 0, 'tower', h.x + 7, h.y + 5);
        squad(s, 0, 'villager*5 spearman*3 archer*3', H[0][0], H[0][1] + 5); arrive(s);
        s.putSite('shrine', ['wolf', 'wolf', 'wolf'], H[0][0], H[0][1], 18, 26, [H[0]]); s.putSite('chest', ['wolf', 'wolf'], H[0][0], H[0][1], 14, 24, [H[0]]); s.putSite('ruin', ['footman', 'spearman'], H[0][0], H[0][1], 20, 30, [H[0]]);
        s.wave = { n: 0, total: 7, at: 240 * SEC, k: 1.15 * m.k };
      },
      goals: [
        { id: 'hold', t: 'Hold out against seven waves', h: 'Walls, towers and archers behind spearmen. Ring the town bell (G) when villagers are in danger.', done: s => !!(s.wave && s.wave.done), n: s => [s.wave.n, s.wave.total] },
        { id: 'folk', opt: true, t: 'Bring at least 5 of Ysolde’s people to your town centre', h: 'They follow your orders. Meet them with soldiers.', when: s => !!s.mission.v.folk, at: s => { const u = (s.mission.v.ids || []).map(i => s.ents.get(i)).find(u => u); return u ? [u.x, u.y] : null; }, done: s => (s.mission.v.safe || []).length >= 5, n: s => [(s.mission.v.safe || []).length, 5] },
        { id: 'shrine', opt: true, t: 'Light the hearth shrine', h: 'Hold it with soldiers for five seconds. It pays gold until someone takes it.', at: s => nearSite(s, 'shrine'), done: s => s.sites.some(c => c.t === 'shrine' && c.owner === 0) },
      ],
      lost: s => (home(s) ? '' : 'The waystation has fallen.'),
      run(s) {
        const m = s.mission, h = home(s);
        if (once(s, 'hello')) { say(s, 'tam', 'Seven warbands, Captain. I counted the fires twice. The first will be here in four minutes.'); say(s, 'wren', 'Stone, archers, and a warm kitchen. That’s how you hold a pass.'); }
        if (sec(s) > 330 && h && once(s, 'folk')) {
          const at = s.rim(h, 0) || s.starts[1] && homes(s)[1]; m.v.ids = squad(s, 0, 'villager*8', at[0], at[1]); m.v.safe = []; s.reveal(at[0], at[1], 6); s.emit('ping', { x: at[0], y: at[1] });
          const a = s.nearFree(at[0] + (at[0] > s.W / 2 ? -7 : 7), at[1], 1), w = a && squad(s, 1, `scout*${some(s, 2)}`, a[0], a[1]); if (w) for (const id of w) s.ents.get(id).hunts = true;
          s.cmd(0, { c: 'move', ids: m.v.ids, x: h.x + 2, y: h.y + 6 }); say(s, 'ysolde', 'Captain of Thornhollow! I have eight villagers here and riders behind us. Send someone, quickly.');
        }
        if (m.v.ids && h) for (const id of m.v.ids) { const u = s.ents.get(id); if (u && !m.v.safe.includes(id) && s.dist(h, u.x, u.y) < 6) m.v.safe.push(id); }
        if (m.got.folk && once(s, 'thanks')) { say(s, 'ysolde', 'You came out into the snow for us. I won’t forget it. Four of my own riders are yours.'); squad(s, 0, 'knight*4', h.x + 2, h.y + 6); }
        if (s.wave.n >= 4 && once(s, 'half')) say(s, 'hask', 'You’re the village Captain I keep hearing about. I had expected someone taller.');
        if (s.wave.n >= 7 && once(s, 'last')) say(s, 'tam', 'That’s the last of the fires, Captain. Everything he sent is on the road now.');
      },
      ended: s => !!s.mission.got.hold,
    },
    {
      id: 'fires', n: 'Three Fires', map: 'dune', size: 'small', seed: 31, cap: 5, mins: '15 to 25 min',
      brief: ['The desert people will follow whoever keeps the three hearth shrines burning. For now they burn for nobody.', 'Hask has sent his marshal Orsk to claim them. Hold all three together for ninety seconds, and the desert rides with you.'],
      win: 'Three fires burn in one night for the first time in a hundred years. Queen Maerwen has seen them, and her archers are on the march.',
      lose: 'The shrines burn red tonight.',
      perks: ['purse', 'company'],
      players: [{ people: 'thornwick' }, { rival: true, name: 'Marshal Orsk', people: 'eshar' }],
      setup(s) {
        const H = homes(s), W = s.W; s.wildPlayer(); s.players[1].rove = true; arrive(s); squad(s, 0, 'villager*2 spearman*2 footman*2', H[0][0], H[0][1] + 5);
        const c = W / 2, dx = H[1][0] - H[0][0], dy = H[1][1] - H[0][1], l = Math.hypot(dx, dy) || 1, g = s.mission.k < 1 ? ['footman', 'spearman'] : ['footman', 'spearman', 'archer'];
        s.putSite('shrine', g, c, c, 0, 9, H); for (const q of [-1, 1]) s.putSite('shrine', g, c - dy / l * W * .3 * q, c + dx / l * W * .3 * q, 0, 11, H);
        for (const [x, y] of H) { s.putSite('chest', ['wolf', 'wolf'], x, y, 14, 24, H); s.putSite('ruin', ['footman', 'spearman'], x, y, 18, 28, H); }
        s.reveal(c, c, 4);
      },
      goals: [
        { id: 'fires', t: 'Hold all three shrines for 90 seconds', h: 'Leave a few soldiers at each one. Orsk’s Captain will try to take them back.', at: s => nearSite(s, 'shrine'), done: s => (s.mission.v.lit || 0) >= 90, n: s => { const t = s.sites.filter(c => c.t === 'shrine'), n = t.filter(c => c.owner === 0).length; return n === t.length ? [Math.min(90, s.mission.v.lit || 0), 90, 's'] : [n, t.length]; } },
        { id: 'ruin', opt: true, t: 'Explore a desert ruin', h: 'The Captain has to go in person.', at: s => nearSite(s, 'ruin'), done: s => looted(s, 'ruin') > 0 },
        { id: 'orsk', opt: true, t: 'Break Orsk’s town', h: 'Bring rams from the Kingdom Age on.', at: s => homes(s)[1], done: s => s.players[1].out },
      ],
      lost: s => (s.players[0].out || !home(s) && !units(s, 0, u => u.t === 'villager').length ? 'Your camp in the desert is gone.' : ''),
      run(s) {
        const m = s.mission, t = s.sites.filter(c => c.t === 'shrine'), n = t.filter(c => c.owner === 0).length;
        if (once(s, 'hello')) { say(s, 'maerwen', 'So you are the one Hask can’t burn out. My people don’t follow promises, Captain. They follow fires.'); say(s, 'tam', 'One shrine stands in the middle, two on the flanks. Bandits sleep at all three.'); }
        if (n && once(s, 'one')) say(s, 'wren', 'Look at that. Blue flame, clear across the sand. Leave a guard or it’ll be red by morning.');
        if (n === t.length && t.length) { m.v.lit = (m.v.lit || 0) + 1; if (once(s, 'all')) say(s, 'maerwen', 'I see three fires. Keep them burning, and I will believe my own eyes.'); } else if (m.v.lit > 0) { m.v.lit = Math.max(0, m.v.lit - 2); if (m.v.lit > 8 && since(s, 'out') < 0 && once(s, 'out')) say(s, 'tam', 'One of the fires is out, Captain! Get someone back there.'); }
        if (sec(s) > 420 && sec(s) % 240 < 1) raid(s, 1, `footman*${some(s, 3)} scout*${some(s, 2)}`, 'Orsk’s raiders are on the way');
      },
      ended: s => !!s.mission.got.fires,
    },
    {
      id: 'keep', guards: 1, n: 'Hask’s Keep', map: 'amber', size: 'medium', seed: 8, cap: 5, mins: '20 to 30 min',
      brief: ['Hask has taken Lady Ysolde and locked her in Blackmoor Keep. She has until the bells ring for his crowning feast.', 'You have a siege camp, good stone and an army that trusts you. Break the walls and bring the castle down in time.'],
      win: 'Blackmoor has fallen and Ysolde walked out of the smoke. Hask got away through the kitchens and rode for the old capital.',
      lose: 'Blackmoor still stands, and the bells have rung.',
      perks: ['plate', 'oath'],
      players: [{ rich: true }, { raid: true, name: 'Blackmoor garrison', people: 'karhold' }],
      setup(s) {
        const m = s.mission, H = homes(s), h = s.starts[0], e = s.starts[1]; s.wildPlayer(); s.players[0].age = 3; s.players[1].age = 3; s.players[1].techs.mail = s.players[1].techs.blades = true; s.uc = {};
        put(s, 0, 'barracks', h.x - 4, h.y + 6); put(s, 0, 'smithy', h.x + 6, h.y - 4); put(s, 0, 'siege', h.x + 7, h.y + 5); for (const [i, j] of [[-3, -3], [0, -4], [3, -4], [-4, 1]]) put(s, 0, 'house', h.x + i, h.y + j);
        squad(s, 0, 'villager*8 footman*4 spearman*2 archer*4 healer*1', H[0][0], H[0][1] + 5); arrive(s);
        const c = put(s, 1, 'castle', e.x, e.y, 5); m.v.castle = c.id; const [x, y] = s.mid(c), R = 9; m.v.towers = [];
        for (const [i, j] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) { const t = put(s, 1, 'tower', x + i, y + j, 3); if (t) m.v.towers.push(t.id); }
        put(s, 1, 'barracks', x + 3, y - 5, 4); put(s, 1, 'stable', x - 6, y + 1, 4); put(s, 1, 'house', x + 4, y + 3, 3); put(s, 1, 'chapel', x - 2, y + 4, 4);
        for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.max(Math.abs(i), Math.abs(j)) === R) { const wx = Math.floor(x) + i, wy = Math.floor(y) + j, t = i === 0 || j === 0 ? 'gate' : 'wall'; if (wx > 1 && wy > 1 && wx < s.W - 2 && wy < s.W - 2 && s.free(wx, wy, -1)) s.addBld(t, 1, wx, wy, true); }
        for (const [i, j] of [[0, 4], [5, 0], [-4, 0], [0, -5]]) squad(s, 1, `footman*${some(s, 2)} archer*${some(s, 2)}`, x + i, y + j); squad(s, 1, `knight*${some(s, 3)} guard*${some(s, 3)}`, x, y + 4);
        m.v.end = (m.k < 1 ? 40 : m.k > 1 ? 27 : 32) * 60;
        const q = road(s, .45); s.putSite('camp', ['footman', 'footman', 'spearman', 'archer', 'archer'], q[0], q[1], 6, 18, H); s.putSite('shrine', ['footman', 'spearman'], H[0][0], H[0][1], 20, 32, H); s.putSite('chest', ['wolf', 'wolf'], H[0][0], H[0][1], 14, 26, H); s.putSite('ruin', ['footman', 'spearman'], H[0][0], H[0][1], 20, 34, H);
      },
      goals: [
        { id: 'castle', t: 'Bring down the castle', h: 'Rams break gates and walls. Keep soldiers beside them, and let archers deal with the men on foot.', at: s => { const c = s.ents.get(s.mission.v.castle); return c ? s.mid(c) : null; }, done: s => !s.ents.has(s.mission.v.castle) },
        { id: 'time', end: true, t: 'Do it before the feast bells ring', left: s => s.mission.v.end - sec(s), done: s => sec(s) < s.mission.v.end },
        { id: 'towers', opt: true, t: 'Destroy all of the watchtowers', h: 'They out-range everything except catapults.', done: s => s.mission.v.towers.every(i => !s.ents.has(i)), n: s => [s.mission.v.towers.filter(i => !s.ents.has(i)).length, s.mission.v.towers.length] },
        { id: 'ruin', opt: true, t: 'Search the ruin near your camp', h: 'Send the Captain.', at: s => nearSite(s, 'ruin'), done: s => looted(s, 'ruin') > 0 },
      ],
      lost: s => (sec(s) >= s.mission.v.end ? 'The feast bells rang before the walls came down.' : !home(s) && !soldiers(s).length ? 'Your siege camp has been overrun.' : ''),
      run(s) {
        const m = s.mission, c = s.ents.get(m.v.castle), left = m.v.end - sec(s);
        if (once(s, 'hello')) { if (c) { const q = s.mid(c); s.reveal(q[0], q[1], 4); s.emit('ping', { x: q[0], y: q[1] }); } say(s, 'ysolde', 'If this reaches you, Captain: the walls are thick, the cook is kind, and the feast is soon.'); say(s, 'wren', 'The siege workshop is up. Rams for the gate, and strong backs beside them.'); }
        if (sec(s) > 300 && sec(s) % 210 < 1) { const n = 1 + Math.floor(sec(s) / 600); raid(s, 1, `footman*${some(s, 2 + n)} archer*${some(s, 1 + n)} knight*${some(s, n)}`, 'Blackmoor sends out a sortie'); }
        if (c && c.hp < s.bs(1, 'castle').hp * .5 && once(s, 'half')) say(s, 'hask', 'My great-grandfather built that wall! Somebody stop them!');
        if (left < 600 && once(s, 'ten')) say(s, 'tam', 'Ten minutes to the bells, Captain. They’re carrying wine into the great hall.');
        if (left < 120 && once(s, 'two')) say(s, 'tam', 'Two minutes!');
      },
      ended: s => !!s.mission.got.castle,
    },
    {
      id: 'banner', n: 'The Last Banner', map: 'green', size: 'medium', seed: 66, cap: 5, mins: '25 to 40 min',
      brief: ['Baron Hask has raised his banner over the old capital. Once the crown is on his head, every lord in the land must kneel or fight.', 'Build a town, gather your friends and finish it. Ysolde and Maerwen are coming, but they are days apart on the road.'],
      win: 'Hask’s banner lies in the mud. They offered you the crown. You asked for timber instead, enough for forty roofs, and went home to Thornhollow to light the hearth.',
      lose: 'The crown is on Hask’s head, and the hearths go out one by one.',
      perks: [],
      players: [{}, { rival: true, name: 'Baron Hask', people: 'karhold', rich: true, lv: 4 }],
      setup(s) {
        const m = s.mission, H = homes(s), e = s.starts[1]; s.wilds(); s.players[1].age = 2; s.players[1].rove = true; s.uc = {}; arrive(s);
        for (const r of ['f', 'w', 'g', 's']) s.players[0].res[r] += 200; squad(s, 0, 'villager*4 footman*3 archer*2', H[0][0], H[0][1] + 5);
        const c = put(s, 1, 'castle', e.x + 6, e.y + 6, 9) || put(s, 1, 'castle', e.x - 6, e.y - 6, 12); m.v.castle = c.id; put(s, 1, 'barracks', e.x - 5, e.y + 4); squad(s, 1, `villager*3 footman*${some(s, 3)}`, H[1][0], H[1][1] + 5);
        m.v.end = (m.k < 1 ? 55 : 45) * 60;
      },
      goals: [
        { id: 'castle', t: 'Destroy Hask’s castle', h: 'Castles shrug off swords. Reach the Kingdom Age and bring rams.', at: s => { const c = s.ents.get(s.mission.v.castle); return c ? s.mid(c) : null; }, done: s => !s.ents.has(s.mission.v.castle) },
        { id: 'town', t: 'Break his town and scatter his army', h: 'Destroy his town centre and the buildings that train soldiers.', at: s => { const b = s.blds.find(b => b.p === 1 && b.t === 'tc'); return b ? s.mid(b) : homes(s)[1]; }, done: s => s.players[1].out || !s.blds.some(b => b.p === 1 && b.done && !b.dead && D.BUILDINGS[b.t].trains) },
        { id: 'time', end: true, t: 'Win before Hask is crowned', left: s => s.mission.v.end - sec(s), done: s => sec(s) < s.mission.v.end },
        { id: 'hask', opt: true, t: 'Strike down Baron Hask himself', h: 'He leads his army in person. Stun him with Earthbreaker.', done: s => !!s.mission.v.fell },
        { id: 'shrine', opt: true, t: 'Hold a hearth shrine', h: 'Steady gold wins long wars.', at: s => nearSite(s, 'shrine'), done: s => s.sites.some(c => c.t === 'shrine' && c.owner === 0) },
      ],
      lost: s => (s.players[0].out ? 'Your last banner has fallen.' : sec(s) >= s.mission.v.end ? 'Hask was crowned at sundown.' : ''),
      run(s) {
        const m = s.mission, h = home(s), left = m.v.end - sec(s);
        if (once(s, 'hello')) { say(s, 'hask', 'Every road you opened led you here, Captain. I did wonder when you would notice.'); say(s, 'wren', 'Let him talk. We’ve got fields to plant and walls to raise.'); }
        if (s.players[1].heroAt && once(s, 'fell')) say(s, 'hask', 'A scratch! Get me to the keep. Get me to the keep!');
        if (sec(s) > 540 && h && once(s, 'ysolde')) { const at = s.rim(h, 0) || [h.x, h.y + 6], ids = squad(s, 0, `knight*6 healer*1`, at[0], at[1]); s.cmd(0, { c: 'move', ids, x: h.x + 2, y: h.y + 7 }); s.reveal(at[0], at[1], 5); s.emit('ping', { x: at[0], y: at[1] }); say(s, 'ysolde', 'My riders are yours, Captain. I owe you a pass, a rescue and a very bad dinner.'); }
        if (sec(s) > 960 && h && once(s, 'maerwen')) { const at = s.rim(h, 0) || [h.x, h.y + 6], ids = squad(s, 0, `archer*9 guard*3`, at[0], at[1]); s.cmd(0, { c: 'move', ids, x: h.x + 2, y: h.y + 7 }); s.reveal(at[0], at[1], 5); s.emit('ping', { x: at[0], y: at[1] }); say(s, 'maerwen', 'Three fires, Captain. I counted them myself. My archers are at your side.'); }
        if (m.got.castle && !m.got.town && once(s, 'cracked')) say(s, 'tam', 'The castle is down! His people are running. One more push!');
        if (left < 600 && once(s, 'ten')) say(s, 'tam', 'The crown is on its way to the great hall. Ten minutes, Captain.');
      },
      ended: s => !!s.mission.got.castle && !!s.mission.got.town,
    },
  ];
  function arrive(s) { // what the keepsakes add at the start of a mission with a town
    const P = s.players[0], h = homes(s)[0];
    if (P.perks.includes('purse')) for (const r of ['f', 'w', 'g', 's']) P.res[r] += 300;
    if (P.perks.includes('company')) squad(s, 0, 'guard*3', h[0], h[1] + 6);
  }

  const byId = id => MISSIONS.find(m => m.id === id), indexOf = id => MISSIONS.findIndex(m => m.id === id);
  // o: { id, level, lv, xp, perks, people }
  function create(o) {
    const M = byId(o.id), level = SCALE[o.level] ? o.level : 'normal', S = simOf();
    const players = M.players.map((q, i) => (i ? Object.assign({}, q, { level: q.rival ? level : null }) : Object.assign({ people: 'thornwick', name: 'You' }, q, { lv: Math.min(M.cap, o.lv || 1), xp: o.xp || 0, perks: (o.perks || []).slice(), lvCap: M.cap })));
    const s = new S.Sim({ map: M.map, size: M.size, seed: M.seed, tame: true, players });
    M.players.forEach((q, i) => { if (q.rich) s.players[i].res = { f: 700, w: 700, g: 450, s: 450 }; });
    s.mission = { id: M.id, level, k: SCALE[level], guards: M.guards || 0, got: {}, seen: {}, v: {} };
    M.setup(s); s.flush(); s.count(); s.see(); return s;
  }
  const shown = (s, g) => (!g.after || g.after.every(k => s.mission.got[k])) && (!g.when || g.when(s));
  function run(s) { // once a second
    const m = s.mission, M = byId(m.id); if (!M || s.over) return;
    M.run(s);
    for (const g of M.goals) {
      if (!m.seen[g.id] && shown(s, g)) { m.seen[g.id] = s.tick; if (s.tick > 40) s.emit('goalnew', { id: g.id, text: g.t }); }
      if (g.end || m.got[g.id] || !m.seen[g.id]) continue;
      if (g.done(s)) { m.got[g.id] = s.tick; s.emit('goal', { id: g.id, text: g.t, opt: !!g.opt }); }
    }
    if (s.tick % 200 === 0) { for (let p = 1; p < s.players.length; p++) { const l = s.units.filter(u => u.p === p && u.hunts); if (l.length) s.hunt(l, p); } }
    const why = M.lost(s);
    if (M.ended(s)) { for (const g of M.goals) if (g.end && g.done(s)) m.got[g.id] = s.tick; m.text = M.win; s.end(0, 'mission'); } else if (why) { m.text = why; s.end(1, 'mission'); }
  }
  // What the goals panel shows.
  function goals(s) {
    const m = s.mission, M = byId(m.id);
    return M.goals.filter(g => m.seen[g.id] || (m.got[g.id])).map(g => ({ id: g.id, t: g.t, h: g.h || '', opt: !!g.opt, end: !!g.end, ok: !!m.got[g.id], n: g.n && !m.got[g.id] ? g.n(s) : null, left: g.left ? minutes(g.left(s)) : '', at: g.at && !m.got[g.id] ? g.at(s) : null }));
  }

  const CAMPAIGN = { MISSIONS, WHO, byId, indexOf, create, run, goals, SCALE };
  if (inNode) module.exports = CAMPAIGN; else root.CAMPAIGN = CAMPAIGN;
})(typeof window !== 'undefined' ? window : globalThis);
