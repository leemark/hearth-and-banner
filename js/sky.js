'use strict';
/* The sky over the town: the hour, the season and the weather. It is only to look at. Nothing here is a rule and nothing is saved.
   Everything is worked out from the age of the world (`tick`) and its `seed`, so two friends in a shared world see the same sunset
   and the same shower, and a saved town opens at the hour it was left. This file must never change the sim.
   SKY.at(sim, prefs) -> what the sky is like now; the fields are described where they are made. The drawing is in sky-art.js. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const DAY = 420, SEASON = 600, SPELL = 100;   // seconds of play in a day, a season, and one spell of weather
  const FROM = .13, TURN = .3, STEPS = 10;      // a game begins in the morning; the last part of a season turns, in steps, into the next
  const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const HOME = { green: 0, amber: 2, dune: 1, frost: 3 }; // each land begins in the season it was painted for
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, mixc = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const hash = (a, b, c) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 668265263); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

  // The light through a day, from one sunrise (0) to the next (1). Night is short, blue, and never too dark to play.
  const LIGHT = [[0, [1, .80, .70]], [.05, [1, .92, .82]], [.11, [1, 1, 1]], [.55, [1, 1, 1]], [.62, [1, .90, .73]], [.68, [.96, .72, .60]], [.73, [.68, .58, .76]], [.78, [.47, .54, .84]], [.92, [.47, .54, .84]], [.965, [.70, .64, .82]], [1, [1, .80, .70]]];
  const NIGHT = [.42, .49, .74]; // the darkest it ever gets, weather and all
  const light = f => { for (let i = 1; i < LIGHT.length; i++) if (f <= LIGHT[i][0]) { const a = LIGHT[i - 1], b = LIGHT[i]; return mixc(a[1], b[1], (f - a[0]) / (b[0] - a[0])); } return LIGHT[0][1].slice(); };
  const PART = [[.07, 'Dawn'], [.28, 'Morning'], [.40, 'Midday'], [.56, 'Afternoon'], [.74, 'Evening'], [.95, 'Night'], [1.01, 'Dawn']];

  /* What each season does to the land. tone: colours multiplied over the ground; snow: how much of the ground and the roofs it covers;
     thaw: how much of the snowfields melts, down to `under`; bloom: flowers, against the usual number. */
  const ONE = [1, 1, 1], LOOK = {
    green: [{ tone: ONE, bloom: 1.5 }, { tone: [1.09, 1.02, .84] }, { tone: [1.17, .97, .78], bloom: .3 }, { tone: [1.08, 1, .9], snow: .95, bloom: 0 }],
    amber: [{ tone: [.80, 1.10, .84], bloom: 2 }, { tone: [.86, 1.08, .8], bloom: 1.2 }, { tone: ONE }, { tone: [.92, .92, .98], snow: .9, bloom: 0 }],
    dune: [{ tone: [.89, 1.0, .80], bloom: 7 }, { tone: ONE }, { tone: [1.03, .96, .88] }, { tone: [.92, .96, 1.06], bloom: .5 }],
    frost: [{ tone: ONE, thaw: .45, under: [132, 146, 92], bloom: 3 }, { tone: ONE, thaw: .62, under: [116, 142, 82], bloom: 5 }, { tone: ONE, thaw: .4, under: [166, 138, 84] }, { tone: ONE }],
  };
  function look(map, a, b, q) { // season a on its way to season b
    const A = LOOK[map][a], B = LOOK[map][b], g = (o, k, d) => (o[k] == null ? d : o[k]), num = (k, d) => mix(g(A, k, d), g(B, k, d), q);
    const thaw = num('thaw', 0), under = A.under && B.under ? mixc(A.under, B.under, q) : A.under || B.under || null, snow = num('snow', 0);
    return { key: [map, a, Math.round(q * STEPS)].join(), a, b, q, tone: mixc(A.tone, B.tone, q), snow, thaw, under, bloom: num('bloom', 1), roof: map === 'frost' ? clamp(1 - thaw * 1.5, 0, 1) : sm(.15, .85, snow) };
  }

  // The chance of each kind of weather, by land and season. Whatever is left over is a fair day with a few clouds.
  const ODDS = {
    green: [{ rain: .30, mist: .10 }, { rain: .14 }, { rain: .24, mist: .20 }, { snow: .42, mist: .06 }],
    amber: [{ rain: .30, mist: .10 }, { rain: .16 }, { rain: .22, mist: .26 }, { snow: .42, mist: .08 }],
    dune: [{ rain: .12, dust: .10 }, { dust: .20 }, { dust: .24 }, { rain: .10, dust: .08, mist: .08 }],
    frost: [{ snow: .26, mist: .14 }, { rain: .16, mist: .10 }, { snow: .26, mist: .14 }, { snow: .44, mist: .08 }],
  };
  const KINDS = ['rain', 'snow', 'mist', 'dust'], SAY = { rain: 'Rain', snow: 'Snowfall', mist: 'Mist', dust: 'Blowing sand', fair: 'Fair weather' };
  // sim.hour: the film of a town's story sets its own hour, so that a whole evening can fall over many years
  const secs = sim => sim.tick * .05 + (sim.skyFrom || 0); // skyFrom: the town behind the opening screen starts at a chosen hour
  function season(sim, t) { const n = t / SEASON, i = Math.floor(n); return { i: ((HOME[sim.map] || 0) + i) & 3, k: n - i }; }
  function spell(sim, n) { // the weather of one spell. Every game opens under a fair sky.
    if (n < 1) return 'fair'; const O = ODDS[sim.map] || ODDS.green, s = season(sim, (n + .5) * SPELL), W = O[s.i]; let r = hash(sim.seed, n, 5);
    for (const k of KINDS) { r -= W[k] || 0; if (r < 0) return k; } return 'fair';
  }
  function weather(sim, t) { // how much of each there is, 0 to 1, easing in and out between spells
    const n = Math.floor(t / SPELL), into = t - n * SPELL, out = { rain: 0, snow: 0, mist: 0, dust: 0 }, now = spell(sim, n), before = spell(sim, n - 1), e = sm(0, 16, into), most = i => .6 + .4 * hash(sim.seed, i, 6);
    if (now !== 'fair') out[now] += most(n) * e; if (before !== 'fair') out[before] += most(n - 1) * (1 - e); out.now = e > .5 ? now : before; return out;
  }

  const ON = { day: true, seasons: true, weather: true };
  function at(sim, prefs) {
    const P = prefs || ON, t = secs(sim), f = P.day ? (sim.hour != null ? sim.hour : (FROM + t / DAY) % 1) : .3, map = LOOK[sim.map] ? sim.map : 'green';
    const s = P.seasons ? season(sim, t) : { i: HOME[map], k: 0 }, turn = clamp((s.k - (1 - TURN)) / TURN, 0, 1), q = Math.floor(turn * STEPS + 1e-6) / STEPS;
    const w = P.weather ? weather(sim, t) : { rain: 0, snow: 0, mist: 0, dust: 0, now: 'fair' };
    if (!P.seasons) { const h = w.snow; if (map !== 'frost' && h) { w.snow = 0; w.rain = Math.max(w.rain, h); if (w.now === 'snow') w.now = map === 'dune' ? 'dust' : 'rain'; } } // no snowfall on a land that always stays green
    const dark = P.day ? sm(.62, .77, f) * (1 - sm(.93, 1, f)) : 0, grey = Math.max(w.rain, w.snow * .8, w.mist * .6);
    let amb = light(f); amb = [amb[0] * (1 - w.rain * .22 - w.snow * .08), amb[1] * (1 - w.rain * .17 - w.snow * .05), amb[2] * (1 - w.rain * .10 - w.dust * .10)].map((v, i) => Math.max(NIGHT[i], v));
    const low = P.day ? Math.max(1 - sm(0, .13, f), sm(.50, .70, f)) * (1 - dark) : 0; // how low the sun stands
    return {
      f, part: PART.find(p => f < p[0])[1], day: Math.floor(FROM + t / DAY) + 1,        // f: 0 at sunrise, 1 at the next
      season: turn > .5 ? (s.i + 1) & 3 : s.i, name: SEASONS[turn > .5 ? (s.i + 1) & 3 : s.i], look: P.seasons ? look(map, s.i, (s.i + 1) & 3, q) : null, // null: the land as it was painted
      rain: w.rain, snow: w.snow, mist: w.mist, dust: w.dust, now: w.now, say: SAY[w.now],
      amb, dark, grey, long: 1 + low * 1.1, shade: (1 - grey * .55) * (1 - dark * .45),   // amb: colour of the light; dark: 0..1, when lamps are lit; long, shade: shadows
    };
  }
  root.SKY = { at, DAY, SEASON, SPELL, SEASONS, HOME, NIGHT, ON, spell, hash }; if (inNode) module.exports = root.SKY;
})(typeof globalThis !== 'undefined' ? globalThis : this);
