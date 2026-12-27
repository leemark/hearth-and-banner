/* AUDIO: every sound is synthesised here, no files.
   Effects are computed once into small buffers (several variants each, loudness-matched), so playing one costs
   a buffer source, a gain and a panner. Music is composed bar by bar and scheduled ahead of the audio clock. */
(function (root) {
  'use strict';
  const MAX_VOICES = 24;

  // Pure number crunching, no outside references: also runs in a worker built from its own source text
  function synth() {
  'use strict';
  const SR = 32000, TAU = Math.PI * 2;
  const R = Math.random;
  const rr = (a, b) => a + (b - a) * R();
  const pick = a => a[(R() * a.length) | 0];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  /* ---------- offline DSP into Float32Arrays ---------- */
  const mk = dur => new Float32Array(Math.ceil(dur * SR));

  // Sine with exponential decay. o: f1 end pitch, gl glide time, at attack
  function tone(b, t0, f, dec, amp, o) {
    o = o || {};
    const s = (t0 * SR) | 0, at = o.at || .001, f1 = o.f1 || f, gl = o.gl || dec;
    const n = Math.min(b.length - s, ((at + dec * 6) * SR) | 0);
    const na = Math.max(1, at * SR), ke = Math.exp(-1 / (dec * SR)), kg = Math.exp(-3 / (gl * SR)), w1 = TAU * f1 / SR;
    let ph = o.ph || 0, dw = TAU * (f - f1) / SR, e = amp;
    for (let i = 0; i < n; i++) {
      ph += w1 + dw; dw *= kg;
      if (i >= na) e *= ke;
      b[s + i] += Math.sin(ph) * (i < na ? amp * i / na : e);
    }
  }
  const modes = (b, t0, list, k, amp) => { for (const m of list) tone(b, t0, m[0] * k, m[2], m[1] * amp, { ph: R() * 6 }); };

  // Filtered noise burst. type lp|bp|hp, cutoff glides f0 -> f1. hold: raised-cosine shape instead of decay
  function nz(b, t0, dur, amp, type, f0, f1, q, o) {
    o = o || {};
    const s = (t0 * SR) | 0, n = Math.min(b.length - s, (dur * SR) | 0), at = o.at || .001, k = 1 / (q || .8);
    let a = 0, c = 0, g = 0, e = 0, e1 = 0; // filter and envelope move every 16 samples
    for (let i = 0; i < n; i++) {
      if (!(i & 15)) {
        const v = Math.min(1, (i + 16) / n), t = (i + 16) / SR;
        g = Math.tan(Math.PI * clamp(f0 * Math.pow(f1 / f0, v), 20, SR * .45) / SR);
        e = e1;
        e1 = o.hold ? Math.pow(Math.sin(Math.PI * Math.pow(v, o.skew || 1)), 1.3) || 0
          : (t < at ? t / at : Math.exp(-(t - at) * 5 / dur)) * Math.min(1, (1 - v) * 12);
      }
      const x = R() * 2 - 1, h = (x - (k + g) * a - c) / (1 + g * (g + k));
      const bp = g * h + a, lp = g * bp + c;
      a = g * h + bp; c = g * bp + lp;
      b[s + i] += (type === 'lp' ? lp : type === 'hp' ? h : bp * k) * amp * (e + (e1 - e) * (i & 15) / 16);
    }
  }

  // Band-limited saw through a gliding lowpass (brass) or three formants (voice)
  function saw(b, t0, f, dur, amp, o) {
    o = o || {};
    const s = (t0 * SR) | 0, n = Math.min(b.length - s, (dur * SR) | 0);
    const at = o.at || .03, rel = o.rel || .1, c0 = o.c0 || 400, c1 = o.c1 || 1600, form = o.form;
    const nf = form ? form.length : 2, z = new Float64Array(nf * 2 + 1), vib = o.vib || 0, vr = o.vr || 5;
    const vp = R() * 6, FG = form && form.map(q => { const k = q[2] || .12, g = Math.PI * q[0] / SR; return [g, k, 1 / (1 + g * (g + k)), k * q[1] * 3]; });
    let ph = R(), d = 0, g = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR, u = i / n, left = dur - t;
      const e = Math.min(1, t / at) * Math.min(1, left / rel);
      if (!(i & 15)) {
        const fr = f * Math.pow((o.f1 || f) / f, u) * (1 + vib * Math.min(1, t * 2) * Math.sin(TAU * vr * t + vp)) * (1 - (o.scoop || 0) * Math.exp(-t * 35));
        d = fr / SR; g = 1 - Math.exp(-TAU * (c0 + (c1 - c0) * e * (1 - .35 * u)) / SR);
      }
      ph += d; if (ph >= 1) ph -= 1;
      let x = 2 * ph - 1;
      if (ph < d) { const q = ph / d; x -= 2 * q - q * q - 1; } else if (ph > 1 - d) { const q = (ph - 1) / d; x -= q * q + 2 * q + 1; }
      let y = 0;
      if (form) {
        for (let j = 0; j < nf; j++) {
          const q = FG[j], g = q[0], h = (x - (q[1] + g) * z[j * 2] - z[j * 2 + 1]) * q[2];
          const bp = g * h + z[j * 2], lp = g * bp + z[j * 2 + 1];
          z[j * 2] = g * h + bp; z[j * 2 + 1] = g * bp + lp; y += bp * q[3];
        }
      } else {
        z[0] += g * (x - z[0]); z[1] += g * (z[0] - z[1]); z[2] += g * (z[1] - z[2]); y = z[2];
      }
      b[s + i] += y * amp * e;
    }
  }
  const horn = (b, t0, m, dur, amp, o) => {
    for (const d of [.9985, 1.0015]) saw(b, t0, hz(m) * d, dur, amp * .5, Object.assign({ at: .045, rel: Math.min(.18, dur * .4), c0: 250, c1: 1900, vib: .003, scoop: .03 }, o));
  };
  const AH = [[620, 1], [1080, .55], [2500, .16]], OO = [[350, 1], [760, .45], [2300, .07]];
  function choir(b, t0, ms, dur, amp, o) {
    for (const m of ms) for (const d of [.996, 1, 1.0045])
      saw(b, t0 + R() * .05, hz(m) * d, dur - .06, amp, Object.assign({ at: dur * .35, rel: dur * .4, form: AH, vib: .006, vr: rr(4.6, 5.6) }, o));
  }

  // Karplus-Strong string with tuned fractional delay and a picked-position comb
  function pluck(b, t0, m, amp, o) {
    o = o || {};
    const s0 = (t0 * SR) | 0, bright = o.bright === undefined ? .5 : o.bright;
    for (const cents of (o.single ? [0] : [-1.6, 1.6])) {
      const f = hz(m + cents / 100), sm = .5 - .32 * bright, P = SR / f - sm;
      const N = Math.floor(P - .1), fr = P - N, ap = (1 - fr) / (1 + fr);
      const loss = Math.pow(10, -3 / (f * (o.t60 || clamp(4.6 - (m - 40) * .06, 1.4, 4.6))));
      const d = new Float32Array(N), ex = new Float32Array(N), pos = Math.max(1, (N * .17) | 0);
      let lp = 0, mean = 0;
      for (let i = 0; i < N; i++) { lp += (.25 + .5 * bright) * (R() * 2 - 1 - lp); ex[i] = lp; }
      for (let i = 0; i < N; i++) { d[i] = ex[i] - ex[(i + N - pos) % N]; mean += d[i]; }
      for (let i = 0; i < N; i++) d[i] -= mean / N;
      const s = s0 + (cents > 0 ? 90 : 0);
      let p = 0, prev = 0, ax = 0, ay = 0;
      for (let i = s; i < b.length; i++) {
        const x = d[p], y = loss * ((1 - sm) * x + sm * prev); prev = x;
        const z = ap * y + ax - ap * ay; ax = y; ay = z;
        d[p] = z; if (++p >= N) p = 0;
        const t = i - s;
        b[i] += x * amp * (t < 24 ? t / 24 : 1);
      }
    }
  }

  // Trim level so the loudest 50 ms sits at `target` RMS with peaks rounded below .9
  function finish(b, target) { // negative target: a loop, so leave its ends alone
    const loop = target < 0; target = Math.abs(target);
    const w = (SR * .05) | 0;
    let dc = 0, px = 0, mx = 0, e = 0;
    for (let i = 0; i < b.length; i++) if (!loop) { const x = b[i]; dc = x - px + .9965 * dc; px = x; b[i] = dc; }
    for (let i = 0; i < b.length; i++) { e += b[i] * b[i]; if (i >= w) e -= b[i - w] * b[i - w]; if (e > mx) mx = e; }
    const g = target / Math.sqrt(mx / w + 1e-12), fade = Math.min(b.length, (SR * .012) | 0);
    for (let i = 0; i < b.length; i++) { const x = b[i] * g; b[i] = Math.abs(x) < .4 ? x : Math.sign(x) * (.4 + .5 * Math.tanh((Math.abs(x) - .4) / .5)); }
    if (!loop) for (let i = 0; i < fade; i++) b[b.length - 1 - i] *= i / fade;
    return b;
  }

  /* ---------- effect recipes ----------
     lv loudness, n variants, gap min seconds between plays, max simultaneous, pr priority, rv reverb send, pit pitch jitter, duck music */
  const D = (lv, n, gap, max, pr, dur, fn, o) => Object.assign({ lv, n, gap, max, pr, dur, fn, rv: 0, pit: .05 }, o);
  const thump = (b, t, f, dec, a) => tone(b, t, f * 1.7, dec, a, { f1: f, gl: .05 });
  const wood = (b, t, k, a) => modes(b, t, [[310, 1, .035], [545, .7, .025], [890, .45, .016], [1420, .25, .01]], k, a);
  const steel = (b, t, k, a, d) => modes(b, t, [[1130, .5, .1 * d], [1870, .8, .13 * d], [2710, .7, .1 * d], [3590, .5, .07 * d], [4830, .3, .05 * d], [6370, .15, .03 * d]], k, a);
  const crackle = (b, t0, t1, n, f0, f1, a) => { for (let i = 0; i < n; i++) nz(b, rr(t0, t1), rr(.01, .05), a * rr(.3, 1), 'bp', rr(f0, f1), rr(f0, f1), 2); };
  const hoof = (b, t, a) => { modes(b, t, [[420, 1, .02], [760, .5, .014]], rr(.9, 1.1), a); thump(b, t, 90, .03, a * .7); };

  const FX = {
    chop: D(.075, 5, .085, 5, 1, .24, b => { const k = rr(.85, 1.15); nz(b, 0, .03, 1, 'bp', 2400 * k, 900, 1); wood(b, .002, k, 1); thump(b, 0, 115 * k, .035, .8); }),
    mine: D(.055, 5, .09, 5, 1, .35, b => { const k = rr(.88, 1.14); nz(b, 0, .02, .8, 'bp', 3200, 1800, 1); modes(b, 0, [[1760, 1, .045], [2630, .6, .05], [4120, .3, .03]], k, .6); wood(b, 0, 1.3 * k, .5); crackle(b, .04, .16, 4, 1500, 3500, .22); }),
    dig: D(.045, 4, .11, 4, 1, .32, b => { nz(b, 0, .16, 1, 'bp', rr(700, 1000), 420, .8, { at: .02 }); crackle(b, .07, .22, 7, 900, 2600, .5); thump(b, .01, 85, .03, .5); }),
    hammer: D(.065, 5, .085, 5, 1, .22, b => { const k = rr(.9, 1.2); wood(b, 0, 1.45 * k, 1); nz(b, 0, .015, .8, 'bp', 3000, 1600, 1); modes(b, 0, [[2350, .25, .03]], k, 1); thump(b, 0, 150, .02, .5); }),
    clash: D(.075, 7, .06, 6, 2, .6, b => { const k = rr(.8, 1.25), d = rr(.5, 1.3); nz(b, 0, .025, .9, 'hp', 2500, 2000, .8); steel(b, 0, k, .5, d); if (R() < .45) steel(b, rr(.05, .1), k * rr(1.05, 1.2), .3, d * .6); if (R() < .4) nz(b, .02, .16, .35, 'bp', 3000, 5200, 3, { hold: 1 }); thump(b, 0, 170, .025, .7); }),
    bash: D(.085, 4, .08, 4, 2, .3, b => { const k = rr(.7, .95); wood(b, 0, k, 1); thump(b, 0, 95, .05, 1); nz(b, 0, .05, .7, 'bp', 1400, 600, .9); steel(b, 0, 1.1, .08, .4); }),
    ram: D(.16, 3, .16, 3, 3, .8, b => { thump(b, 0, 58, .13, 1.3); wood(b, 0, .5, 1); nz(b, 0, .2, .7, 'lp', 1500, 200, .8); crackle(b, .03, .3, 9, 500, 2200, .35); }, { rv: .15 }),
    shot: D(.05, 5, .06, 5, 1, .4, b => { const k = rr(.9, 1.15); tone(b, 0, 190 * k, .05, .8, { f1: 140 * k }); tone(b, 0, 392 * k, .025, .4); nz(b, 0, .012, .5, 'bp', 1800, 1200, 1); nz(b, .01, .25, .5, 'bp', 2900 * k, 1300, 1.6, { hold: 1, skew: .6 }); }),
    javelin: D(.045, 3, .07, 4, 1, .35, b => nz(b, 0, .3, 1, 'bp', rr(700, 950), rr(1700, 2100), 1.4, { hold: 1, skew: .7 })),
    thud: D(.07, 5, .06, 5, 1, .22, b => { const k = rr(.85, 1.2); thump(b, 0, 130 * k, .03, 1); nz(b, 0, .035, .8, 'bp', 1500 * k, 700, 1); modes(b, 0, [[640, .4, .025]], k, 1); }),
    launch: D(.12, 3, .15, 3, 3, 1, b => { crackle(b, 0, .09, 5, 500, 1300, .4); wood(b, .1, .55, 1.2); thump(b, .1, 72, .09, 1.2); tone(b, .1, 150, .12, .4, { f1: 90 }); nz(b, .12, .7, .45, 'bp', 480, 1100, 1.1, { hold: 1, skew: .6 }); }, { rv: .12 }),
    musket: D(.11, 5, .07, 6, 2, .6, b => { const k = rr(.88, 1.15); nz(b, 0, .014, 1, 'hp', 1900 * k, 1400, .7); nz(b, .004, .13, 1, 'bp', 1500 * k, 420, .7); thump(b, 0, 120 * k, .035, .8); nz(b, .05, .4, .22, 'lp', 1100, 260, .7); }, { rv: .16 }),
    cannon: D(.15, 3, .12, 3, 3, 1.4, b => { nz(b, 0, .02, .8, 'hp', 1300, 900, .7); thump(b, 0, 52, .2, 1.5); nz(b, 0, .3, 1, 'lp', 2100, 180, .7); nz(b, .1, .9, .3, 'lp', 600, 120, .7); }, { rv: .28 }),
    // the Age of Steam: a train leaving, a train letting off steam in the station, a ship's horn. Trains come and go all the time, so these are soft and never close together
    whistle: D(.045, 3, 9, 1, 2, 1.5, b => { const k = rr(.96, 1.04); for (const [t, d] of [[0, .32], [.42, .85]]) { for (const m of [72, 76, 79]) saw(b, t, hz(m) * k, d, .32, { f1: hz(m) * k * .985, at: .05, rel: .16, c0: 900, c1: 2600, vib: .004, vr: 6 }); nz(b, t, d, .28, 'bp', 1700, 1400, 1.2, { hold: 1, at: .04 }); } }, { rv: .4, pit: .02 }),
    steam: D(.04, 3, 3, 1, 1, 1.7, b => { nz(b, 0, 1.2, .8, 'hp', 1500, 2600, .7, { hold: 1, skew: .5 }); for (let i = 0; i < 4; i++) nz(b, .1 + i * (.24 + i * .05), .16, .9 - i * .17, 'bp', 520, 300, .9); steel(b, 0, .6, .08, 1); }, { rv: .12 }),
    shiphorn: D(.07, 2, 8, 1, 2, 2.2, b => { for (const m of [45, 52]) saw(b, 0, hz(m), 1.7, .5, { at: .12, rel: .5, c0: 200, c1: 900, vib: .002 }); nz(b, 0, 1.6, .1, 'bp', 700, 600, 1, { hold: 1 }); }, { rv: .45, pit: .02 }),
    impact: D(.17, 3, .12, 3, 3, 1.2, b => { thump(b, 0, 46, .17, 1.5); nz(b, 0, .4, 1, 'lp', 2400, 160, .7); crackle(b, .05, .75, 22, 500, 2600, .35); }, { rv: .2 }),
    treefall: D(.1, 3, .35, 2, 2, 1.9, b => { for (let i = 0; i < 7; i++) nz(b, .02 + i * .07 * rr(.8, 1.2), .05, .5, 'bp', rr(500, 1100), 500, 3); saw(b, 0, 70, .7, .22, { f1: 120, form: [[520, 1], [980, .6]], at: .1, rel: .3 }); nz(b, .45, .8, .55, 'bp', 900, 2600, .7, { hold: 1, skew: 1.5 }); thump(b, 1.08, 62, .12, 1.5); nz(b, 1.08, .45, .8, 'lp', 2600, 300, .7); }, { rv: .15 }),
    collapse: D(.18, 3, .3, 2, 4, 3, b => { nz(b, 0, 2.7, 1.3, 'lp', 420, 90, .8, { hold: 1, skew: .5 }); for (let i = 0; i < 9; i++) { const t = Math.pow(R(), 1.3) * 1.7; thump(b, t, rr(42, 75), .12, rr(.4, 1)); wood(b, t, rr(.4, .8), .5); } crackle(b, 0, 2.3, 60, 350, 2400, .4); }, { rv: .25 }),
    body: D(.05, 4, .1, 4, 2, .5, b => { const f = rr(105, 150); saw(b, 0, f, .2, .5, { f1: f * .62, form: [[560, 1, .25], [1050, .5, .25]], at: .015, rel: .12 }); thump(b, .2, 80, .05, .8); nz(b, .19, .12, .5, 'lp', 1100, 300, .8); }),
    horsefall: D(.06, 2, .2, 2, 2, .9, b => { saw(b, 0, 620, .5, .35, { f1: 330, vib: .07, vr: 13, form: [[900, 1, .3], [1900, .6, .3]], at: .04, rel: .25 }); hoof(b, .3, .7); hoof(b, .42, .5); thump(b, .5, 66, .08, 1.3); nz(b, .5, .2, .5, 'lp', 1100, 200, .8); }),
    wreck: D(.11, 2, .2, 2, 3, 1.2, b => { crackle(b, 0, .7, 22, 450, 2200, .6); wood(b, 0, .5, 1); thump(b, .02, 60, .1, 1); wood(b, .28, .65, .8); thump(b, .3, 72, .08, .7); }, { rv: .12 }),
    place: D(.07, 3, .12, 2, 3, .35, b => { thump(b, 0, 105, .045, 1); wood(b, 0, .75, .8); wood(b, .075, 1, .45); nz(b, 0, .1, .4, 'lp', 1400, 400, .8); }),
    built: D(.085, 2, .25, 2, 4, 1.7, b => { wood(b, 0, 1.2, .6); wood(b, .13, 1.35, .6); pluck(b, .27, 62, .45); pluck(b, .39, 69, .45); pluck(b, .51, 74, .5); }, { rv: .25, pit: .004 }),
    t_vil: D(.05, 2, .18, 2, 3, 1, b => { pluck(b, 0, 69, .5); pluck(b, .1, 74, .5); }, { rv: .2, pit: .01 }),
    t_inf: D(.055, 2, .18, 2, 3, 1.1, b => { nz(b, 0, .22, .3, 'bp', 2600, 5200, 3, { hold: 1, skew: 1.4 }); steel(b, .18, 1.1, .1, 1.3); pluck(b, .16, 62, .5); pluck(b, .27, 69, .4); }, { rv: .2, pit: .01 }),
    t_arc: D(.05, 2, .18, 2, 3, 1.1, b => { tone(b, 0, 200, .06, .5, { f1: 150 }); nz(b, .02, .2, .25, 'bp', 2700, 1400, 1.6, { hold: 1 }); pluck(b, .16, 74, .5); pluck(b, .26, 77, .4); }, { rv: .2, pit: .01 }),
    t_cav: D(.055, 2, .18, 2, 3, 1.3, b => { [0, .11, .2, .36, .47, .56].forEach((t, i) => hoof(b, t, i % 3 ? .5 : .8)); pluck(b, .5, 57, .5); pluck(b, .6, 64, .4); }, { rv: .15, pit: .01 }),
    t_siege: D(.06, 2, .18, 2, 3, 1.3, b => { saw(b, 0, 62, .4, .3, { f1: 95, form: [[430, 1], [900, .5]], at: .08, rel: .2 }); wood(b, .4, .6, .8); thump(b, .4, 75, .06, .8); pluck(b, .46, 50, .5); }, { rv: .15, pit: .01 }),
    tech: D(.075, 1, .4, 1, 5, 2.4, b => { [62, 69, 74, 78, 81].forEach((m, i) => pluck(b, i * .085, m, .4)); modes(b, .43, [[1174.7, .22, .5], [2349, .08, .3], [3230, .05, .2]], 1, 1); }, { rv: .35, pit: 0 }),
    age: D(.15, 1, 2, 1, 9, 4.2, b => {
      [[62, 0, .2], [62, .24, .1], [62, .36, .1], [69, .48, .42], [67, .96, .2], [69, 1.2, .2], [74, 1.44, 1.7]].forEach(n => { horn(b, n[1], n[0], n[2] + .04, .5); });
      [[57, .48, .42], [60, .96, .42], [66, 1.44, 1.7], [69, 1.44, 1.7], [50, 1.44, 1.7]].forEach(n => horn(b, n[1], n[0], n[2] + .04, .32));
      [0, .48, .96, 1.2, 1.44].forEach(t => { thump(b, t, 65, .13, .55); nz(b, t, .08, .15, 'lp', 1500, 400, .8); });
      steel(b, 1.44, 1.6, .06, 7);
    }, { rv: .4, pit: 0, duck: 4 }),
    farage: D(.03, 1, 2, 1, 6, 3, b => { [[62, 0, .3], [62, .36, .16], [69, .54, 1.3]].forEach(n => horn(b, n[1], n[0], n[2], .5, { c0: 160, c1: 520, at: .09 })); }, { rv: 1, pit: 0 }),
    alert: D(.13, 1, 0, 1, 9, 2.1, b => { horn(b, 0, 57, .42, .6, { c1: 1500 }); horn(b, .46, 62, 1.25, .6, { c1: 1700, rel: .5 }); horn(b, .46, 50, 1.25, .3, { c1: 900, rel: .5 }); }, { rv: .4, pit: 0, duck: 2 }),
    wonder: D(.13, 1, 3, 1, 9, 7, b => { choir(b, 0, [50, 57, 62, 66], 4.2, .2); choir(b, 2.4, [50, 62, 69, 74], 4.5, .2); [0, 2.4].forEach(t => modes(b, t, [[146.8, .5, 1.3], [294, .4, 1], [441, .2, .7], [702, .16, .5]], 1, .5)); }, { rv: .5, pit: 0, duck: 7 }),
    wonderlost: D(.12, 1, 3, 1, 8, 4, b => { thump(b, 0, 45, .3, .8); nz(b, 0, 1.2, .5, 'lp', 500, 90, .8); horn(b, .3, 62, .6, .4, { c1: 1000 }); horn(b, .95, 60, .6, .4, { c1: 900 }); horn(b, 1.6, 57, 1.7, .4, { c1: 800, rel: 1 }); }, { rv: .4, pit: 0, duck: 4 }),
    foeout: D(.09, 1, 2, 1, 8, 3.2, b => { [0, .22, .44].forEach(t => thump(b, t, 60, .14, .7)); horn(b, .44, 57, .4, .35, { c1: 1200 }); horn(b, .88, 62, 1.5, .35, { c1: 1300, rel: .7 }); horn(b, .88, 54, 1.5, .25, { c1: 1000, rel: .7 }); }, { rv: .4, pit: 0, duck: 3 }),
    victory: D(.16, 1, 5, 1, 10, 7.6, b => {
      [[62, 0, .3], [66, .34, .3], [69, .68, .3], [74, 1.02, .8], [72, 1.9, .28], [71, 2.2, .28], [72, 2.5, .28], [74, 2.9, 3.4]].forEach(n => horn(b, n[1], n[0], n[2] + .05, .45));
      [[50, 1.02, .8], [57, 1.02, .8], [48, 1.9, .9], [55, 1.9, .9], [64, 1.9, .9], [50, 2.9, 3.4], [57, 2.9, 3.4], [66, 2.9, 3.4], [69, 2.9, 3.4]].forEach(n => horn(b, n[1], n[0], n[2] + .05, .28));
      choir(b, 2.7, [62, 66, 69], 4.2, .1);
      [0, .34, .68, 1.02, 1.9, 2.5, 2.9, 3.2, 3.5, 3.8].forEach(t => { thump(b, t, 62, .15, .55); nz(b, t, .1, .14, 'lp', 1800, 400, .8); });
      steel(b, 2.9, 1.5, .07, 8);
    }, { rv: .4, pit: 0, duck: 9 }),
    defeat: D(.13, 1, 5, 1, 10, 7.4, b => {
      [[62, 0, .9], [60, 1, .9], [58, 2, .9], [57, 3, 3.6]].forEach(n => horn(b, n[1], n[0], n[2] + .1, .4, { c1: 900, at: .12, rel: .3 }));
      [[50, 0, 1.9], [46, 2, .9], [45, 3, 3.6], [52, 3, 3.6]].forEach(n => horn(b, n[1], n[0], n[2] + .1, .28, { c1: 650, at: .15, rel: .4 }));
      choir(b, 2.9, [45, 57, 64], 4.3, .09, { form: OO });
      [0, 1, 2, 3, 4.2].forEach(t => thump(b, t, 48, .28, .6));
    }, { rv: .5, pit: 0, duck: 9 }),
    // Captain and exploration
    c_cry: D(.13, 2, .3, 2, 7, 1.9, b => {
      horn(b, 0, 62, .16, .5); horn(b, .18, 69, .95, .5, { rel: .45 }); horn(b, .18, 57, .95, .3, { rel: .45 });
      for (let i = 0; i < 7; i++) { const f = rr(125, 210); saw(b, .2 + R() * .08, f, rr(.8, 1.1), .16, { f1: f * 1.18, at: .2, rel: .5, vib: .012, vr: rr(5, 8), form: [[680, 1, .2], [1150, .7, .2], [2500, .25, .15]] }); }
      nz(b, .2, 1, .14, 'bp', 900, 1500, .8, { hold: 1 }); thump(b, .18, 65, .12, .5);
    }, { rv: .3, pit: .015 }),
    c_strike: D(.18, 3, .2, 2, 6, 1.3, b => { nz(b, 0, .13, .4, 'bp', 700, 2200, 1.3, { hold: 1, skew: 1.6 }); thump(b, .11, 42, .2, 1.6); thump(b, .11, 88, .06, .8); nz(b, .11, .35, .9, 'lp', 2200, 140, .7); steel(b, .11, .75, .14, 1.6); crackle(b, .16, .7, 14, 450, 2000, .25); }, { rv: .25 }),
    c_light: D(.085, 2, .3, 2, 6, 3, b => {
      [74, 78, 81, 86, 90].forEach((m, i) => { const f = hz(m); for (const d of [.9985, 1.0015]) tone(b, i * .09, f * d, .55, .13, { at: .006 }); tone(b, i * .09, f * 2.76, .12, .03); });
      choir(b, .05, [62, 66, 69], 2.7, .07, { form: OO });
    }, { rv: .5, pit: .005 }),
    loot: D(.085, 2, .3, 2, 6, 2, b => {
      for (let i = 0; i < 9; i++) modes(b, .02 + i * .05 + R() * .03, [[2900, .5, .05], [4350, .35, .04], [6100, .15, .025]], rr(.85, 1.2), rr(.12, .28));
      [69, 74, 78, 81].forEach((m, i) => pluck(b, .36 + [0, .1, .2, .36][i], m, .45));
    }, { rv: .3, pit: 0 }),
    capture: D(.12, 1, .5, 2, 7, 3, b => {
      [0, .18, .36].forEach(t => { thump(b, t, 68, .13, .7); nz(b, t, .08, .15, 'lp', 1500, 400, .8); });
      [[.36, 1], [.78, 1.335]].forEach(q => modes(b, q[0], [[293.7, .5, .8], [587.3, .45, .7], [705, .2, .4], [881, .16, .4], [1175, .14, .3]], q[1], .6));
    }, { rv: .35, pit: 0 }),
    shrinelost: D(.11, 1, .5, 2, 7, 3, b => {
      [[0, 1.335], [.42, 1.122], [.84, .891]].forEach(q => modes(b, q[0], [[293.7, .5, .7], [587.3, .4, .5], [698, .2, .4], [881, .12, .3]], q[1], .6));
      thump(b, .84, 52, .22, .8); thump(b, 1.2, 48, .22, .5);
    }, { rv: .4, pit: 0 }),
    level: D(.1, 1, .4, 1, 7, 2.6, b => {
      [62, 66, 69, 74, 78].forEach((m, i) => pluck(b, i * .1, m, .4));
      horn(b, .5, 74, 1.1, .3, { rel: .6 }); horn(b, .5, 66, 1.1, .2, { rel: .6 }); modes(b, .5, [[1174.7, .12, .5], [1760, .06, .4]], 1, 1);
    }, { rv: .35, pit: 0, duck: 2 }),
    herodown: D(.13, 1, 2, 1, 9, 4.6, b => {
      [0, 1.35].forEach((t, i) => { modes(b, t, [[73.4, .4, .9], [146.8, .6, 1.1], [174.6, .3, .8], [220, .25, .7], [293.7, .22, .5], [440, .1, .35]], 1, i ? .5 : .7); thump(b, t, 46, .25, .5); });
      horn(b, .5, 57, .8, .2, { c1: 750, at: .15, rel: .4 }); horn(b, 1.35, 53, 1.8, .2, { c1: 650, at: .15, rel: 1 });
    }, { rv: .5, pit: 0, duck: 4 }),
    heroback: D(.13, 1, 1, 1, 8, 2, b => { [[62, 0, .15], [66, .17, .15], [69, .34, 1.1]].forEach(n => horn(b, n[1], n[0], n[2] + .03, .5, { rel: Math.min(.5, n[2]) })); horn(b, .34, 62, 1.1, .3, { rel: .5 }); thump(b, .34, 68, .14, .6); }, { rv: .35, pit: 0, duck: 2 }),
    noroom: D(.05, 1, 9, 1, 5, .8, b => { pluck(b, 0, 62, .5); pluck(b, .13, 60, .5); wood(b, 0, .8, .3); }, { rv: .15, pit: 0 }),
    farmdry: D(.045, 1, 6, 1, 4, .9, b => { nz(b, 0, .35, .4, 'bp', 1800, 3200, .8, { hold: 1 }); pluck(b, .15, 65, .5); pluck(b, .28, 62, .5); }, { rv: .15, pit: 0 }),
    click: D(.065, 3, .03, 2, 6, .1, b => { modes(b, 0, [[780, 1, .012], [1650, .5, .007]], rr(.97, 1.03), 1); thump(b, 0, 200, .012, .5); }, { pit: .02 }),
    select: D(.06, 3, .05, 2, 5, .3, b => { modes(b, 0, [[587, 1, .04], [1174, .3, .025], [2100, .12, .01]], 1, 1); nz(b, 0, .01, .3, 'bp', 2000, 1500, 1); }, { pit: .03 }),
    order: D(.055, 3, .07, 2, 5, .35, b => { hoof(b, 0, .35); modes(b, 0, [[440, 1, .035], [880, .25, .02]], 1, .7); modes(b, .065, [[587, 1, .05], [1174, .25, .03]], 1, .8); }, { pit: .03 }),
    error: D(.055, 2, .15, 1, 6, .4, b => { for (const t of [0, .11]) { tone(b, t, 165, .05, 1, { f1: 145 }); tone(b, t, 247, .03, .35); wood(b, t, .55, .4); } }, { pit: .01 }),
  };

  // Music notes by key: l<midi> lute, D0 d1 t2 drums, swell0/1, drone, air
  function note(key) {
    const k = key[0], m = +key.slice(1);
    let b, lv = .14;
    if (key === 'air') { b = mk(1.5); lv = .2; for (let i = 0; i < b.length; i++) b[i] = R() - .5; }
    else if (key === 'drone') {
      // All partials are multiples of 1/8 Hz, so an 8 s loop is seamless
      b = mk(8); lv = -.12;
      [[1, .5], [1.5, .42], [2, .4], [3, .22], [4, .12], [4.5, .06], [6, .04]].forEach(h => {
        for (const d of [-.125, .125]) {
          const w = TAU * Math.round((73.5 * h[0] + d) * 8) / 8 / SR;
          for (let i = 0; i < b.length; i++) b[i] += Math.sin(w * i + h[0]) * h[1];
        }
      });
    } else if (key.startsWith('swell')) {
      const n = key === 'swell1' ? 53 : 50; b = mk(4.2); lv = .1;
      horn(b, 0, n, 4, .5, { at: 1.6, rel: 1.6, c0: 160, c1: 700 }); horn(b, 0, n + 7, 4, .35, { at: 2, rel: 1.4, c0: 160, c1: 600 });
    } else if (k === 'l') {
      b = mk(clamp(3.4 - (m - 40) * .035, 1.6, 3.4)); lv = .12;
      pluck(b, 0, m, .5, { bright: .42 }); modes(b, 0, [[118, .05, .05], [215, .04, .04]], 1, 1); // body knock
    } else if (k === 'D') { b = mk(1.1); thump(b, 0, 52, .2, 1); tone(b, 0, 96, .09, .4); nz(b, 0, .12, .3, 'lp', 900, 200, .8); }
    else if (k === 'd') { b = mk(.5); thump(b, 0, 84, .09, 1); tone(b, 0, 151, .05, .35); nz(b, 0, .05, .25, 'lp', 1300, 400, .8); }
    else { b = mk(.3); modes(b, 0, [[330, .6, .035], [540, .4, .025], [810, .2, .018]], 1, 1); nz(b, 0, .045, .5, 'bp', 2300, 1500, .8); }
    return finish(b, lv);
  }
  const effect = name => { const d = FX[name], b = mk(d.dur); d.fn(b); return finish(b, d.lv); };
  return { SR, FX, note, effect };
  }
  const { SR, FX, note, effect } = synth();
  const TAU = Math.PI * 2, R = Math.random;
  const rr = (a, b) => a + (b - a) * R();
  const pick = a => a[(R() * a.length) | 0];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  /* ---------- engine: works on a live or an offline context ---------- */
  function Engine(ctx, live) {
    this.ctx = ctx; this.live = live;
    this.bufs = {}; this.last = {}; this.voices = []; this.notes = {}; this.heat = {};
    const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.master = g(1);
    const c = ctx.createDynamicsCompressor();
    c.threshold.value = -16; c.knee.value = 14; c.ratio.value = 5; c.attack.value = .004; c.release.value = .22;
    this.post = g(.9);
    this.master.connect(c); c.connect(this.post); this.post.connect(ctx.destination);
    this.sfx = g(1); this.sfx.connect(this.master);
    this.music = g(1); this.duckG = g(1); this.music.connect(this.duckG); this.duckG.connect(this.master);
    this.calm = g(1); this.tense = g(0); this.calm.connect(this.music); this.tense.connect(this.music);
    this.sfxRv = g(1); this.musRv = g(.42);
    this.rvS = this.verb(1.5); this.rvM = this.verb(2.3);
    this.sfxRv.connect(this.rvS); this.rvS.connect(this.sfx);
    this.calm.connect(this.musRv); this.tense.connect(this.musRv); this.musRv.connect(this.rvM); this.rvM.connect(this.music);
    this.next = 0; this.sec = null; this.isTense = false; this.tNext = 0; this.tBar = 0;
  }
  const E = Engine.prototype;
  E.verb = function (len) {
    const ctx = this.ctx, sr = ctx.sampleRate, n = (len * sr) | 0, b = ctx.createBuffer(2, n, sr), c = ctx.createConvolver();
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) {
        const u = i / n; lp += (.55 - .45 * u) * (R() * 2 - 1 - lp);
        d[i] = i < sr * .012 ? 0 : lp * Math.pow(1 - u, 1.5) * Math.exp(-4.2 * u);
      }
    }
    c.normalize = true; c.buffer = b; return c;
  };
  E.wrap = function (f) { const b = this.ctx.createBuffer(1, f.length, SR); b.getChannelData(0).set(f); return b; };
  E.render = function (name, i) {
    const set = this.bufs[name] || (this.bufs[name] = []);
    if (!set[i]) set[i] = this.wrap(effect(name));
    return set[i];
  };
  E.pan = function (p) {
    if (!this.ctx.createStereoPanner) return null;
    const n = this.ctx.createStereoPanner(); n.pan.value = p; return n;
  };
  E.play = function (name, vol, pan, at) {
    const d = FX[name]; if (!d) return false;
    const ctx = this.ctx, now = at === undefined ? ctx.currentTime : at;
    vol = clamp(num(vol, 1), 0, 1); pan = clamp(num(pan, 0), -1, 1);
    if (vol < .02) return false;
    // Crowds: the busier a sound is, the softer each hit, so sixty axes become a texture
    const h = this.heat[name] || (this.heat[name] = { v: 0, t: now });
    h.v = h.v * Math.exp(-Math.max(0, now - h.t) / .8) + 1; h.t = now;
    if (now - (this.last[name] === undefined ? -99 : this.last[name]) < d.gap * (d.pr < 3 ? rr(.8, 1.3) : 1)) return false;
    const vs = this.voices = this.voices.filter(v => v.end > now);
    let same = 0, low = null;
    for (const v of vs) { if (v.name === name) same++; if (!low || v.pr < low.pr || (v.pr === low.pr && v.end < low.end)) low = v; }
    if (same >= d.max) return false;
    if (vs.length >= MAX_VOICES) {
      if (low.pr >= d.pr) return false;
      try { low.g.gain.setTargetAtTime(0, now, .01); low.src.stop(now + .05); } catch (e) { /* already ended */ }
      vs.splice(vs.indexOf(low), 1);
    }
    this.last[name] = now;
    const src = ctx.createBufferSource(), g = ctx.createGain(), p = this.pan(pan * .8);
    src.buffer = this.render(name, (R() * d.n) | 0);
    const rate = src.playbackRate.value = 1 + rr(-d.pit, d.pit);
    const t = now + (d.pr < 3 ? R() * .045 : 0); // loosen the 50 ms simulation grid
    g.gain.value = vol * (d.pr < 3 ? rr(.75, 1) / Math.sqrt(1 + h.v * .06) : 1);
    src.connect(g);
    const out = p ? g.connect(p) && p : g;
    out.connect(this.sfx);
    let s = null;
    if (d.rv) { s = ctx.createGain(); s.gain.value = d.rv; out.connect(s); s.connect(this.sfxRv); }
    src.start(t);
    const v = { name, pr: d.pr, end: t + d.dur / rate, src, g };
    vs.push(v);
    src.onended = () => { g.disconnect(); if (p) p.disconnect(); if (s) s.disconnect(); };
    if (d.duck) this.duck(now, d.duck);
    return true;
  };
  E.duck = function (t, dur) {
    const g = this.duckG.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(.25, t, .12); g.setTargetAtTime(1, t + dur, 1.2);
  };

  /* ---------- music ---------- */
  const MODE = { dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10] };
  const PROG = { dor: [[0, 6, 3, 0], [0, 3, 6, 0], [0, 2, 6, 0], [0, 4, 6, 0], [0, 6, 2, 6]], mix: [[0, 6, 3, 0], [0, 3, 6, 0], [0, 4, 3, 0], [0, 6, 4, 0]] };
  // Rhythms as [step, length] in eighth notes
  const RHY = {
    6: [[[0, 2], [2, 1], [3, 2], [5, 1]], [[0, 3], [3, 1], [4, 1], [5, 1]], [[0, 2], [2, 2], [4, 2]], [[0, 4], [4, 2]], [[0, 1], [1, 1], [2, 1], [3, 3]]],
    8: [[[0, 3], [3, 1], [4, 2], [6, 2]], [[0, 2], [2, 2], [4, 4]], [[0, 4], [4, 1], [5, 1], [6, 2]], [[0, 2], [2, 1], [3, 1], [4, 2], [6, 2]]],
  };
  const ARP = { 6: [[0, 2, 3, 4, 3, 2], [0, -1, 2, 3, 4, 3], [0, 2, 4, 1, 3, 2], [0, -1, 3, -1, 2, 3]], 8: [[0, 2, 3, 4, 1, 3, 4, 2], [0, -1, 2, 3, 1, -1, 4, 3], [0, 3, 2, 4, 3, 2, 3, 2]] };
  const DRUM = { 6: ['d..t.t', 'd.td..', 'd..d.t'], 8: ['d..td.t.', 'd...t.t.', 'd.t..dt.'] };
  const WAR = ['D..dD.d.', 'D.ddD..d', 'D..dD.dd', 'Dd.dD.D.'];

  E.src = function (buf, t, amp, pan, bus, rate) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.pan(pan);
    s.buffer = buf; s.playbackRate.value = rate || 1; g.gain.value = amp;
    s.connect(g); if (p) { g.connect(p); p.connect(bus); } else g.connect(bus);
    s.start(Math.max(0, t));
    s.onended = () => { g.disconnect(); if (p) p.disconnect(); };
    return s;
  };
  E.note = function (key) { return this.notes[key] || (this.notes[key] = this.wrap(note(key))); };
  E.lute = function (m, t, amp, bus, pan) {
    const b = this.note('l' + m);
    this.src(b, t + rr(0, .012), amp * rr(.85, 1.05), pan === undefined ? -.18 : pan, bus || this.calm);
  };
  E.drum = function (k, t, amp, bus) {
    const b = this.note(k + ((R() * 3) | 0));
    this.src(b, t + rr(0, .01), amp * rr(.8, 1.05), .16, bus);
  };
  E.recorder = function (m, t, dur, amp) {
    const ctx = this.ctx, f = hz(m), o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(), p = this.pan(.22);
    if (!this.wave) this.wave = ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, .09, .16, .025, .04, .01]));
    o.setPeriodicWave(this.wave);
    o.frequency.setValueAtTime(f * .982, t); o.frequency.setTargetAtTime(f, t, .018);
    l.frequency.value = rr(4.5, 5.2); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(dur > .6 ? f * .0055 : 0, t + Math.min(dur, .9));
    l.connect(lg); lg.connect(o.frequency);
    const end = t + dur;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + .045);
    g.gain.linearRampToValueAtTime(amp * .82, Math.max(t + .05, end - .07)); g.gain.linearRampToValueAtTime(0, end + .05);
    const a = ctx.createBufferSource(), bq = ctx.createBiquadFilter(), ag = ctx.createGain();
    a.buffer = this.note('air'); a.loop = true; bq.type = 'bandpass'; bq.frequency.value = f * 2; bq.Q.value = 1.2; ag.gain.value = .12;
    a.connect(bq); bq.connect(ag); ag.connect(g); o.connect(g);
    if (p) { g.connect(p); p.connect(this.calm); } else g.connect(this.calm);
    for (const n of [o, l, a]) { n.start(t); n.stop(end + .08); }
    o.onended = () => { g.disconnect(); if (p) p.disconnect(); };
  };
  E.drone = function (m, t, dur, amp, bus) {
    const b = this.note('drone');
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; s.loop = true; s.playbackRate.value = hz(m) / 73.5;
    const a = Math.min(4, dur * .3);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + a);
    g.gain.setValueAtTime(amp, t + dur - a); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + .1);
    s.onended = () => g.disconnect();
    return s;
  };

  E.newSection = function () {
    const mode = R() < .6 ? 'dor' : 'mix', st = R() < .65 ? 6 : 8, old = this.sec;
    let rootM; do rootM = pick([50, 48, 43, 45]); while (old && old.root === rootM && R() < .8);
    const motif = () => { let d = pick([0, 2, 4]); return pick(RHY[st]).map(r => { const n = [r[0], r[1], d]; d = clamp(d + pick([-2, -1, -1, 1, 1, 2]), -3, 7); return n; }); };
    const phr = pick([2, 3, 3, 4]);
    // Voices per phrase: r recorder, l lute melody, - arpeggio only
    const lead = []; for (let i = 0; i < phr; i++) lead.push(i === 0 && R() < .6 ? '-' : pick(['r', 'r', 'l', '-']));
    if (!lead.some(x => x !== '-')) lead[phr - 1] = 'r';
    return {
      root: rootM, sc: MODE[mode], st, dt: 60 / rr(st === 6 ? 74 : 70, st === 6 ? 96 : 84) / 2 * 1.05, bar: 0, bars: phr * 4, lead,
      prog: pick(PROG[mode]), prog2: pick(PROG[mode]), A: motif(), B: motif(), C: motif(), arp: pick(ARP[st]), arp2: pick(ARP[st]),
      drum: R() < .5 ? pick(DRUM[st]) : null, drone: R() < .75,
    };
  };
  const deg = (S, d) => S.root + 12 * Math.floor(d / 7) + S.sc[((d % 7) + 7) % 7];
  E.calmBar = function (t) {
    const S = this.sec, len = S.st * S.dt, i = S.bar, ph = i >> 2, k = i & 3, two = ph % 3 === 1;
    if (i === 0 && S.drone) this.droneS = this.drone(S.root < 45 ? S.root : S.root - 12, t, S.bars * len + 3, .3, this.calm);
    const ch = (two ? S.prog2 : S.prog)[k], last = i === S.bars - 1, lead = S.lead[ph];
    let bass = deg(S, ch); while (bass > 52) bass -= 12; while (bass < 40) bass += 12;
    const up = n => { let m = deg(S, ch + n); while (m < 53) m += 12; while (m > 70) m -= 12; return m; };
    const tones = [bass, bass + 7, up(0), up(2), up(4)].sort((a, b) => a - b);
    if (last) { tones.forEach((m, j) => this.lute(m, t + j * .045, .5)); }
    else (two ? S.arp2 : S.arp).forEach((a, s) => { if (a >= 0 && !(lead === 'l' && s % 2 && R() < .6)) this.lute(tones[a], t + s * S.dt, s === 0 ? .55 : .36); });
    if (S.drum && ph > 0 && !last) for (let s = 0; s < S.st; s++) { const c = S.drum[s]; if (c !== '.' && R() < .93) this.drum(c, t + s * S.dt, c === 'd' ? .3 : .13, this.calm); }
    if (lead !== '-') {
      let n;
      if (k === 3) n = [[0, S.st - 1, last || R() < .6 ? 0 : 4]];
      else n = k === 1 ? S.B : (two ? S.C : S.A);
      n.forEach((x, j) => {
        let d = x[2] + (k === 2 && !two ? 1 : 0);
        if (x[0] % (S.st / 2) === 0) { // land on a chord tone on strong beats
          let best = d, bd = 9; for (let c = -7; c < 12; c++) { const r = (((c - ch) % 7) + 7) % 7; if ((r === 0 || r === 2 || r === 4) && Math.abs(c - d) < bd) { bd = Math.abs(c - d); best = c; } }
          d = best;
        }
        const at = t + x[0] * S.dt, dur = x[1] * S.dt;
        if (lead === 'r') this.recorder(deg(S, d) + 24, at + .01, dur * .9, .062 * rr(.85, 1));
        else { this.lute(deg(S, d) + 12, at, .62, this.calm, .1); if (j === 0) this.lute(deg(S, d), at, .25, this.calm, .1); }
      });
    }
    S.bar++;
    return len;
  };
  E.tenseBar = function (t) {
    const dt = .272, i = this.tBar++, w = i % 4 === 3 ? WAR[3] : WAR[(i >> 3) % 3], low = [38, 38, 41, 36][(i >> 1) % 4], B = this.tense;
    if (i % 8 === 0) this.tDrone = this.drone(38, t, dt * 64 + 3, .34, B);
    for (let s = 0; s < 8; s++) {
      const c = w[s];
      if (c !== '.') this.drum(c, t + s * dt, c === 'D' ? .75 : .4, B);
      if (s % 2 && R() < .6) this.drum('t', t + s * dt, .12, B);
      if (i > 0) { const n = [0, 12, 7, 12, 0, 10, 7, 3][s]; this.lute(low + (low === 41 && n === 3 ? 4 : n), t + s * dt, s % 4 ? .3 : .48, B); }
    }
    if (i % 8 === 4) this.src(this.note('swell' + ((i >> 3) & 1)), t, .4, -.3, B);
    return dt * 8;
  };
  E.setTense = function (on, t) {
    if (on === this.isTense) return;
    this.isTense = on;
    const c = this.calm.gain, x = this.tense.gain;
    c.cancelScheduledValues(t); x.cancelScheduledValues(t);
    c.setTargetAtTime(on ? 0 : 1, t + (on ? 0 : 2), on ? .7 : 1); x.setTargetAtTime(on ? 1 : 0, t, on ? .5 : 1.3);
    const stop = (s, d) => { if (s) try { s.stop(t + d); } catch (e) { /* ended */ } };
    if (on) { stop(this.droneS, 4); this.droneS = null; this.tNext = t + .08; this.tBar = 0; }
    else { stop(this.tDrone, 7); this.tDrone = null; this.sec = null; this.next = t + 4.5; }
  };
  // Schedule every bar that begins before `until`. A long stall skips ahead instead of bunching notes up.
  E.advance = function (now, until) {
    if (this.isTense) {
      if (this.tNext < now) this.tNext = now + .05;
      while (this.tNext < until) this.tNext += this.tenseBar(this.tNext);
      return;
    }
    if (this.next < now) this.next = now + .1;
    while (this.next < until) {
      if (this.sec && this.sec.bar >= this.sec.bars) {
        this.next += R() < .2 ? rr(18, 28) : rr(4, 11); this.sec = this.newSection();
        continue;
      }
      if (!this.sec) this.sec = this.newSection();
      this.next += this.calmBar(this.next);
    }
  };

  /* ---------- live control ---------- */
  let eng = null, dead = false, sfxV = .7, musV = .4, startedAt = 0, timer = 0;
  let hits = [], tenseTill = 0, lastAlert = -99, overAt = -99;
  const wall = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  const hidden = () => typeof document !== 'undefined' && document.hidden;
  const SFX_K = 1.15, MUS_K = 1.25;

  function levels(e, t) {
    e.sfx.gain.setTargetAtTime(sfxV * SFX_K, t, .03); e.music.gain.setTargetAtTime(musV * MUS_K, t, .08);
  }
  function tick() {
    if (!eng || eng.ctx.state !== 'running') return;
    const now = eng.ctx.currentTime;
    if (eng.isTense && now > tenseTill) eng.setTense(false, now);
    if (musV > .001) eng.advance(now, now + (hidden() ? 4 : 1.2));
  }
  function resume() {
    if (eng && eng.ctx.state !== 'running' && eng.ctx.state !== 'closed') { const p = eng.ctx.resume(); if (p && p.catch) p.catch(() => {}); }
  }
  // Compute everything in a worker; without one, in short slices. Anything needed sooner is made on demand.
  function prewarm(e) {
    const jobs = [];
    for (const n in FX) for (let i = 0; i < FX[n].n; i++) jobs.push([n, i, FX[n].dur]);
    for (let m = 36; m <= 84; m++) jobs.push(['l' + m, -1, m > 39 && m < 71 ? 0 : 1.5]);
    for (const k of ['drone', 'air', 'd0', 'd1', 'd2', 't0', 't1', 't2']) jobs.push([k, -1, 0]);
    for (const k of ['D0', 'D1', 'D2', 'swell0', 'swell1']) jobs.push([k, -1, 2]);
    jobs.sort((a, b) => a[2] - b[2]);
    const slices = () => {
      if (e !== eng || !jobs.length) return;
      const j = jobs.shift();
      try { if (j[1] < 0) e.note(j[0]); else if (j[2] < 2) e.render(j[0], j[1]); } catch (x) { /* made on demand */ }
      setTimeout(slices, 40);
    };
    try {
      const url = URL.createObjectURL(new Blob(['const S=(' + synth + ')();onmessage=m=>{for(const j of m.data){const f=j[1]<0?S.note(j[0]):S.effect(j[0]);postMessage([j[0],j[1],f],[f.buffer])}postMessage(0)}'], { type: 'text/javascript' }));
      const w = new Worker(url);
      w.onmessage = m => {
        const d = m.data;
        if (!d || e !== eng) { w.terminate(); URL.revokeObjectURL(url); return; }
        if (d[1] < 0) { if (!e.notes[d[0]]) e.notes[d[0]] = e.wrap(d[2]); }
        else { const set = e.bufs[d[0]] || (e.bufs[d[0]] = []); if (!set[d[1]]) set[d[1]] = e.wrap(d[2]); }
      };
      w.onerror = () => { w.terminate(); slices(); };
      w.postMessage(jobs);
    } catch (x) { slices(); }
  }
  function start() {
    if (dead) return;
    if (eng && eng.ctx.state !== 'closed') { resume(); return; }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) { dead = true; return; }
    try {
      const e = new Engine(new AC({ latencyHint: 'interactive' }), true);
      e.sfx.gain.value = sfxV * SFX_K; e.music.gain.value = musV * MUS_K; e.next = 1.2;
      startedAt = wall(); eng = e;
      hits = []; tenseTill = 0; lastAlert = overAt = -99;
      resume(); prewarm(e);
      if (!timer) {
        timer = setInterval(() => { try { tick(); } catch (x) { /* never let music break the game */ } }, 300);
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', () => { if (!hidden()) resume(); try { tick(); } catch (x) { /* as above */ } });
          for (const n of ['pointerdown', 'keydown']) document.addEventListener(n, resume, { capture: true, passive: true });
        }
      }
    } catch (x) { eng = null; dead = true; }
  }
  const ready = () => eng && (eng.ctx.state === 'running' || (eng.ctx.state === 'suspended' && wall() - startedAt < 1));
  const play = (n, v, p) => sfxV > .001 && eng.play(n, v, p);

  function unitCls(t) {
    const U = root.DATA && root.DATA.UNITS && root.DATA.UNITS[t], c = U && U.cls || [];
    return ['cav', 'siege', 'arc', 'inf'].find(k => c.includes(k)) || 'vil';
  }
  function danger(now) {
    hits.push(now); while (hits.length && now - hits[0] > 6) hits.shift();
    if (hits.length > 40) hits.shift();
    if (eng.isTense || hits.length >= 7) { tenseTill = Math.max(tenseTill, now + (eng.isTense ? 10 : 16)); if (!eng.isTense && musV > .001) eng.setTense(true, now); }
  }
  function handle(ev, vol, pan, me) { // me: the player at this screen, 1 for a friend who joined
    const now = eng.ctx.currentTime, mine = ev.p === me;
    const heard = Math.max(num(vol, 1), .5); // own news carries even when it happens off screen
    switch (ev.e) {
      case 'chop': case 'mine': case 'dig': case 'hammer': case 'treefall': case 'collapse': case 'impact': play(ev.e, vol, pan); break;
      case 'hit':
        if (mine) danger(now);
        play(ev.k === 'siege' ? 'ram' : ev.k === 'p' ? 'thud' : ev.b ? 'bash' : 'clash', vol, pan); break;
      case 'shot': play(ev.k === 'rock' ? 'launch' : ev.k === 'ball' ? 'cannon' : ev.k === 'bullet' ? 'musket' : ev.k === 'javelin' ? 'javelin' : 'shot', vol, pan); break;
      case 'death': { const c = unitCls(ev.t); play(c === 'cav' ? 'horsefall' : c === 'siege' ? 'wreck' : 'body', vol, pan); break; }
      case 'placed': if (ev.p === undefined || mine) play('place', vol, pan); break;
      case 'built': if (mine) play('built', heard, pan); break;
      case 'trained': if (mine) play('t_' + unitCls(ev.t), heard, pan); break;
      case 'tech': if (mine && !/^age\d/.test(ev.id || '')) play('tech'); break; // the fanfare covers ages
      case 'age': play(mine ? 'age' : 'farage'); break;
      case 'alert': if (mine && now - lastAlert > 12) { lastAlert = now; play('alert'); } break;
      case 'wonder': play('wonder', mine ? 1 : .6); break;
      case 'wonderlost': play('wonderlost', mine ? 1 : .7); break;
      case 'defeat': if (mine) finale(now, false); else if (ev.p !== undefined) play('foeout'); break;
      case 'over': finale(now, ev.winner === me); break;
      case 'cast': play('c_' + ev.a, vol, pan); break;
      case 'traingo': play('whistle', vol, pan); break;
      case 'trainin': play('steam', vol, pan); break;
      case 'ship': play('shiphorn', vol, pan); break;
      case 'crates': if (mine) play('loot', heard * .7, pan); break;
      case 'railcut': if (mine) play('alert'); break;
      case 'fair': if (ev.k === 'lost') play('wonderlost', mine ? 1 : .7); else if (ev.k !== 'end') play('wonder', mine ? 1 : .6); break;
      case 'loot': case 'level': if (mine) play(ev.e, heard, pan); break;
      case 'capture': if (mine) play('capture', heard, pan); else if (ev.from === me) play('shrinelost', heard, pan); break;
      case 'herodown': case 'heroback': if (mine) play(ev.e); break;
      case 'noroom': if (mine) play('noroom'); break;
      case 'farmdry': if (mine) play('farmdry', heard, pan); break;
    }
  }
  function finale(now, won) {
    if (now - overAt < 10) return;
    overAt = now; tenseTill = 0; hits = [];
    play(won ? 'victory' : 'defeat');
  }

  const AUDIO = {
    start,
    event(ev, vol, pan, me = 0) { if (ev && ready()) try { handle(ev, vol, pan, me); } catch (x) { /* sound must never stop the game */ } },
    ui(name) { if (ready() && ['click', 'select', 'order', 'error', 'place'].includes(name)) try { play(name); } catch (x) { /* as above */ } },
    setSfx(v) { sfxV = clamp(num(v, sfxV), 0, 1); if (eng) levels(eng, eng.ctx.currentTime); },
    setMusic(v) { musV = clamp(num(v, musV), 0, 1); if (eng) levels(eng, eng.ctx.currentTime); },
    _test: { Engine, FX, SR, SFX_K, MUS_K, vol: () => [sfxV, musV], engine: () => eng },
  };
  root.AUDIO = AUDIO;
  if (typeof module !== 'undefined') module.exports = AUDIO;
})(typeof window !== 'undefined' ? window : globalThis);
