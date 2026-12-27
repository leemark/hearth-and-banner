// node test/sky.js : the sky never touches the rules, is the same for two people, and is never too dark or too sudden
const SIM = require('../js/sim.js'), SKY = require('../js/sky.js'), D = require('../js/data.js');
let bad = 0; const T = (n, ok, more) => { if (!ok) { bad++; console.log('FAIL ' + n + (more != null ? '  ' + JSON.stringify(more) : '')); } else console.log('ok   ' + n); };
const world = (map, seed) => new SIM.Sim({ map, size: 'small', seed, mode: 'peace', players: [{}, { level: 'normal' }] }), YEAR = SKY.SEASON * 4, lum = a => a[0] * .3 + a[1] * .59 + a[2] * .11;

{ const s = world('green', 7); for (let i = 0; i < 200; i++) s.step(); const a = JSON.stringify(s); for (let i = 0; i < 50; i++) SKY.at(s); T('looking at the sky changes nothing in the world', JSON.stringify(s) === a);
  const b = SIM.load(JSON.parse(a)); b.me = 1; T('a loaded world, and a friend’s, have the same sky', JSON.stringify(SKY.at(b)) === JSON.stringify(SKY.at(s))); }
for (const map of Object.keys(D.MAPS)) {
  const seen = new Set(), parts = new Set(), kinds = {}; let low = 9, jump = 0, odd = [], steps = new Set(), n = 0;
  for (const seed of [1, 7, 42, 1234567]) {
    const s = { map, seed, tick: 0 }; let was = null;
    for (let t = 0; t < YEAR * 2; t++) {
      s.tick = t * 20; const k = SKY.at(s), v = [...k.amb, k.dark, k.rain, k.snow, k.mist, k.dust]; n++; seen.add(k.name); parts.add(k.part); steps.add(k.look.key); kinds[k.now] = (kinds[k.now] || 0) + 1;
      low = Math.min(low, lum(k.amb)); if (v.some(x => !(x >= 0 && x <= 1))) odd.push([t, v]); if (was) jump = Math.max(jump, ...v.map((x, i) => Math.abs(x - was[i]))); was = v;
      if (map === 'dune' && k.snow) odd.push('snow in the desert'); if (map === 'green' && k.snow > .3 && k.look.snow < .1 && k.look.a !== 3 && k.look.b !== 3 && t % SKY.SEASON > 16) odd.push('snow in ' + k.name + ' ' + t);
    }
    s.tick = 0; const k = SKY.at(s); if (k.season !== SKY.HOME[map] || k.now !== 'fair' || k.part !== 'Morning' || lum(k.amb) < .99) odd.push('a game should open on a fair morning in its own season');
  }
  T(`${map}: four seasons, every part of the day`, seen.size === 4 && parts.size === 6, [[...seen], [...parts]]); T(`${map}: values in range, no weather out of place`, !odd.length, odd.slice(0, 3));
  T(`${map}: never too dark (${low.toFixed(2)}), never sudden (${jump.toFixed(3)} a second)`, low > .47 && jump < .13); T(`${map}: fair at least half of the time`, kinds.fair / n > .5 && kinds.fair / n < .9, kinds); T(`${map}: ${steps.size} looks of the land in a year`, steps.size === 40, steps.size);
}
{ const s = { map: 'green', seed: 7, tick: 0 }, off = { day: false, seasons: false, weather: false }; let same = true; for (let t = 0; t < YEAR; t += 5) { s.tick = t * 20; const k = SKY.at(s, off); if (k.look || k.dark || lum(k.amb) < .999 || k.rain + k.snow + k.mist + k.dust || k.long !== 1 || k.shade !== 1) same = false; } T('with everything off it is always the same fair day', same);
  let snow = 0; for (let t = 0; t < YEAR; t += 5) { s.tick = t * 20; snow += SKY.at(s, { day: true, seasons: false, weather: true }).snow; } T('without seasons it never snows on green land', !snow); }
console.log(bad ? bad + ' failed' : 'all well'); process.exit(bad ? 1 : 0);
