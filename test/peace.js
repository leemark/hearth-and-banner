// node test/peace.js [seed] [size] [rivals] [level] : a bot plays a peaceful game and prints what it reached and when
const SIM = require('../js/sim.js'), D = require('../js/data.js'), PEACE = require('../js/peace.js'), HOMES = require('../js/homes.js');
const [seed = 5, size = 'small', rivals = 1, level = 'normal'] = process.argv.slice(2), PPL = ['thornwick', 'eshar', 'sunmere', 'karhold'], NAMES = ['You', 'Lady Ysolde', 'Baron Hask', 'Queen Maerwen'];
let s = new SIM.Sim({ map: 'green', size, seed: +seed, mode: 'peace', level: 'normal', players: PPL.slice(0, +rivals + 1).map((people, i) => ({ people, level: i ? 'normal' : level, name: NAMES[i] })) });
const m = () => (s.tick / 1200).toFixed(1), log = [], t0 = Date.now(), P = () => s.players[0]; let hurt = 0; const grown = [];
for (let i = 0; i < 20 * 60 * 70 && Date.now() - t0 < 52000; i++) {
  s.step(); for (const e of s.ev) { if (e.e === 'found' && e.p === 0) log.push(m() + ' ' + e.id); if (e.e === 'grown' && e.p === 0) grown.push(m() + (e.lv > 2 ? 'M' : 't')); if (e.e === 'peacewin') log.push(m() + ' ***' + e.id); if (e.e === 'marvel') log.push(m() + ' wonder ' + e.t + ' p' + e.p); if (e.e === 'friends') log.push(m() + ' ' + e.text); if (e.e === 'met') log.push(m() + ' met ' + e.q); if (e.e === 'age' && e.p === 0) log.push(m() + ' AGE' + e.age); if (e.e === 'over') log.push(m() + ' OVER ' + e.why); if (e.e === 'death' && !s.players[e.p].wild && !e.food) hurt++; }
  s.ev = []; if (i === 9000) s = SIM.load(JSON.stringify(s));
  if (s.tick % 200) continue; for (const q in s.peace.want) s.cmd(0, { c: 'send', q: +q }); if (P().res.g > 600) for (const q of PEACE.others(s, 0)) s.cmd(0, { c: 'gift', q });
  const h = s.heroOf(0), r = s.starts[1]; if (h && !Object.keys(s.peace.met).length && !h.ord) s.cmd(0, { c: 'move', ids: [h.id], x: r.x + 6, y: r.y + 6 });
}
console.log('seed', seed, size, 'stopped at', m() + 'm', 'real', ((Date.now() - t0) / 1000).toFixed(0) + 's', '| deaths outside the wild:', hurt, '\n ', log.join(' | '));
for (const p of s.players) if (!p.wild) console.log('  p' + p.p, 'age', p.age, 'pop', p.pop, 'res', JSON.stringify(p.res, (k, v) => typeof v === 'number' ? Math.round(v) : v), 'disc', Object.keys(p.disc).length, 'renown', s.peace.fame[p.p].toFixed(0), 'earned', s.peace.earned[p.p].toFixed(0), 'know/m', s.peace.rate[p.p].toFixed(1), 'charm', s.peace.charm[p.p], 'homes', HOMES.counts(s, p.p).slice(1).join('/'), 'road', s.road.reduce((n, v) => n + (v === p.p + 1 ? 1 : 0), 0), 'traders', s.units.filter(u => u.p === p.p && u.t === 'trader').length, 'army', s.units.filter(u => u.p === p.p && D.UNITS[u.t].atk && u.t !== 'villager').length, 'civic', D.CITY_MENU.map(t => s.own(p.p, t)).join(''));
console.log('  homes grown:', grown.join(' '));
console.log('  friendship', JSON.stringify(s.peace.f));
