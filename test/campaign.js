// node test/campaign.js mission level : a simple bot plays a mission; prints the result and the goals it met
const C = require('../js/campaign.js'), SIM = require('../js/sim.js'), D = require('../js/data.js');
const [id, level = 'normal', lv = '', perks = ''] = process.argv.slice(2), i = C.indexOf(id), M = C.byId(id);
let s = C.create({ id, level, lv: +lv || Math.min(M.cap, i + 1), xp: D.HERO_XP[+lv || Math.min(M.cap, i + 1)], perks: perks ? perks.split(',') : C.MISSIONS.slice(0, i).map(m => m.perks[0]) });
const t0 = Date.now(), log = [], P = () => s.players[0], town = !M.players[0].bare; if (town) { P().level = level === 'easy' ? 'normal' : 'hard'; P().rove = id === 'embers'; s.uc = {}; }
const d = (a, b) => Math.hypot(a.x - b[0], a.y - b[1]);
while (!s.over && s.tick < 20 * 60 * 60 && Date.now() - t0 < 52000) {
  s.step(); for (const e of s.ev) if (['goal', 'raid', 'wave', 'herodown'].includes(e.e) && (e.e !== 'herodown' || e.p === 0)) log.push((s.tick / 1200).toFixed(1) + ' ' + (e.id || e.e)); s.ev = [];
  if (s.tick === 4000) s = SIM.load(JSON.stringify(s));
  if (s.tick % 100) continue;
  const h = s.heroOf(0), army = s.units.filter(u => u.p === 0 && !['villager', 'scout', 'healer'].includes(u.t)), G = C.goals(s).filter(g => !g.ok && g.at && (town ? true : !g.opt));
  if (!army.length || !G.length) continue; if (s.mission.v.ids && P().level) for (const u of s.units) if (s.mission.v.ids.includes(u.id) && !s.mission.v.safe.includes(u.id) && s.tick % 400 === 0) { const b = s.blds.find(b => b.p === 0 && b.t === 'tc'); if (b) s.cmd(0, { c: 'move', ids: [u.id], x: b.x + 2, y: b.y + 6 }); }
  if (!town) { // march together, rest when hurt
    const all = army.concat(s.units.filter(u => u.p === 0 && u.t === 'healer')), g = G[0].at, c = [all.reduce((a, u) => a + u.x, 0) / all.length, all.reduce((a, u) => a + u.y, 0) / all.length];
    const foe = s.units.some(u => u.p !== 0 && !u.dead && d(u, c) < 9), hurt = h && h.hp < s.us(0, 'hero').hp * .8;
    if (h && foe) for (const a of ['cry', 'strike', 'light']) if (a !== 'light' || hurt) s.cmd(0, { c: 'cast', id: h.id, a });
    if (h && foe && h.hp < s.us(0, 'hero').hp * .4) { const q = s.starts[0], l = d(h, [q.x, q.y]) || 1; s.cmd(0, { c: 'move', ids: [h.id], x: h.x + (q.x - h.x) / l * 8, y: h.y + (q.y - h.y) / l * 8 }); all.splice(all.indexOf(h), 1); } // a hurt Captain steps back, as a player would
    if (!foe && hurt) continue; const slow = all.filter(u => d(u, c) > 6).length > all.length * .2 && !foe;
    if (h && !foe && d(h, g) < d({ x: c[0], y: c[1] }, g) - 1) { s.cmd(0, { c: 'move', ids: [h.id], x: c[0], y: c[1] }); all.splice(all.indexOf(h), 1); } // the Captain does not run ahead
    s.cmd(0, { c: 'amove', ids: all.filter(u => !u.ord || slow).map(u => u.id), x: slow ? c[0] : g[0], y: slow ? c[1] : g[1] });
  } else if (['embers', 'fires', 'keep'].includes(id) && s.tick % 200 === 0) { // the computer runs the town; the bot sends the army
    const main = G.filter(g => !g.opt)[0], need = id === 'embers' ? 4 : id === 'keep' ? 26 : 10; if (!main) continue;
    if (army.length >= need || (s.go && army.length > need / 3)) { s.go = 1; const idle = army.filter(u => !u.ord && d(u, main.at) > 2.4); s.cmd(0, { c: 'amove', ids: idle.map(u => u.id), x: main.at[0], y: main.at[1] }); } else s.go = 0;
  }
}
const m = s.mission; console.log(id, level, s.over ? (s.over.winner === 0 ? 'WON' : 'LOST ' + m.text) : 'undecided', (s.tick / 1200).toFixed(1) + 'm', '| met', Object.keys(m.got).join(','), '| missing', M.goals.filter(g => !m.got[g.id]).map(g => g.id + (m.seen[g.id] ? '' : '(hidden)')).join(','), '| lost', P().stats.lost, 'kills', P().stats.kills, 'captain lv', P().heroLv, '|', log.slice(-14).join('; '));
