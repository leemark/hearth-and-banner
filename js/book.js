'use strict';
/* The story of a town on the screen: a book to leaf through, and a film of the town growing. What they show comes from saga.js.
   BOOK.open(sim, person, { name, back, film }): `back` is called when it is closed, and `film` goes straight to the film.
   The book is a window of ui.js (kind 'book'). The film is played by VIEW on the map itself, with a ghost of the town; main.js lets it. */
(function () {
  const $ = q => document.querySelector(q), G = () => window.GAME, wide = () => innerWidth > 820 && innerHeight > 520, touch = () => matchMedia('(pointer:coarse)').matches;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), snd = n => { try { if (window.AUDIO) AUDIO.ui(n); } catch (e) { /* optional */ } };
  let B = null; // the open book: { sim, p, name, back, pages, ghost, at }
  const left = new WeakMap(); // where each story was last closed
  const own = n => (n ? 'The story of ' + n : 'The story of your town');

  function open(sim, p, o) {
    B = { sim, p, name: o.name || '', back: o.back, ghost: SAGA.ghost(sim, p), at: 0 }; const l = SAGA.pages(sim, p, o.name), last = l[l.length - 1]; B.pages = [{ cover: 1, t: last ? last.t : 0, chapter: 0, pic: { folk: '' } }].concat(l); B.at = Math.min(left.get(sim.saga[p]) || 0, B.pages.length - 1);
    if (o.film) film(true); else show();
  }
  function show() {
    const ch = []; B.pages.forEach((q, i) => { if (q.start || q.last || q.kind === 'over') ch.push([i, q.last ? 'Today' : q.kind === 'over' ? 'The end' : DATA.AGES[q.chapter].replace(' Age', '')]); });
    UI.open('book', `<div class="bkh"><h2>${esc(own(B.name))}</h2><button type="button" data-x aria-label="Close the book">${UI.icon('x')}</button></div>
      <nav class="bkc" aria-label="Chapters">${ch.map(([i, n]) => `<button type="button" class="plain" data-to="${i}">${n}</button>`).join('')}</nav><div class="spread"></div>
      <div class="bkf"><button type="button" data-turn="-1">Back</button><button type="button" class="big" data-film data-first>Watch your town grow</button><button type="button" data-turn="1">Next</button></div><p class="bkn" role="status"></p>`, 'book');
    const d = $('#dialog'); d.querySelector('[data-x]').addEventListener('click', () => { snd('click'); close(); }); d.querySelector('[data-film]').addEventListener('click', () => { snd('click'); film(); });
    d.querySelectorAll('[data-to]').forEach(b => b.addEventListener('click', () => { snd('click'); go(+b.dataset.to); })); d.querySelectorAll('[data-turn]').forEach(b => b.addEventListener('click', () => { snd('click'); turn(+b.dataset.turn); }));
    let from = null; const s = d.querySelector('.spread'); s.addEventListener('pointerdown', e => { from = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY]; }); s.addEventListener('pointerup', e => { if (!from) return; const x = e.clientX - from[0], y = e.clientY - from[1]; from = null; if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.6) turn(x < 0 ? 1 : -1); });
    draw();
  }
  const step = () => (wide() ? 2 : 1);
  function go(i) { B.at = Math.max(0, Math.min(B.pages.length - 1, i)); draw(true); }
  function turn(n) { const s = step(), a = B.at - B.at % s + n * s; if (a >= 0 && a < B.pages.length) go(a); }
  function leaf(q, i) {
    if (!q) return '<article class="leaf blank"></article>';
    if (q.cover) return `<article class="leaf cover"><p>The story of</p><h3>${esc(B.name || 'our town')}</h3><canvas width="900" height="600" data-i="${i}" aria-hidden="true"></canvas><p>written down by the people who live there</p></article>`;
    const body = q.notes ? `<ul>${q.notes.map(n => `<li>${esc(n[1])}</li>`).join('')}</ul>` : `<p class="tx">${esc(q.x)}</p>`;
    return `<article class="leaf">${q.pic ? `<canvas width="900" height="600" data-i="${i}" aria-hidden="true"></canvas>` : ''}<p class="dt">${esc(q.start ? DATA.AGES[q.chapter] + '. ' + q.date : q.date)}</p><h3>${esc(q.h)}</h3>${body}<i class="no">${i}</i></article>`;
  }
  function draw(turned) {
    const d = $('#dialog'), s = step(), a = B.at - B.at % s, box = d.querySelector('.spread'); left.set(B.sim.saga[B.p], B.at); box.classList.toggle('one', s === 1); box.innerHTML = B.pages.slice(a, a + s).map((q, i) => leaf(q, a + i)).join('') + (s === 2 && a + 1 >= B.pages.length ? leaf() : '');
    d.querySelector('[data-turn="-1"]').disabled = a === 0; d.querySelector('[data-turn="1"]').disabled = a + s >= B.pages.length; let now = null; d.querySelectorAll('[data-to]').forEach(b => { b.removeAttribute('aria-current'); if (+b.dataset.to < a + s) now = b; }); if (now) { now.setAttribute('aria-current', 'true'); const n = now.parentNode; n.scrollLeft = now.offsetLeft - n.clientWidth / 2 + now.offsetWidth / 2; }
    if (turned) d.querySelector('.bkn').textContent = `Page ${a}${s === 2 && a + 1 < B.pages.length ? ' and ' + (a + 1) : ''} of ${B.pages.length - 1}`; if (d.contains(document.activeElement) && document.activeElement.disabled) d.querySelector('[data-film]').focus({ preventScroll: true });
    box.querySelectorAll('canvas').forEach(c => ART_SAGA.paint(c, B.ghost, B.pages[+c.dataset.i], () => c.classList.add('dry')));
  }
  function close() { const b = B; B = null; ART_SAGA.clear(); UI.close(); if (b && b.back) b.back(); }
  function key(e) { // the arrows turn the pages; Escape comes from ui.js
    if (F) return filmKey(e); if (!B || UI.dialog !== 'book') return; const k = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key]; if (k) turn(k); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(B.pages.length - 1); else return; e.preventDefault(); e.stopPropagation();
  }
  addEventListener('keydown', key, true); let was = 0; addEventListener('resize', () => { if (!B || F || UI.dialog !== 'book' || was === step()) return; was = step(); draw(); });

  /* ---------- the film ---------- */
  let F = null; // { M (SAGA.film), k: 0..1, on: playing, straight: opened without the book, said, cam }
  const HOURS = [.03, .735]; // one long day, from first light until the lamps are lit
  function film(straight) {
    const M = SAGA.film(B.sim, B.p), g = SAGA.ghost(B.sim, B.p); UI.close(); let el = $('#film');
    if (!el) {
      el = document.createElement('section'); el.id = 'film'; el.setAttribute('aria-label', 'Your town growing'); document.body.append(el);
      el.innerHTML = `<div class="fh"><b></b><span></span></div><div class="fc" role="status" aria-live="polite"><b></b><span></span></div><div class="fe" hidden><p></p><button type="button" class="plain" data-f="book">Read the book</button></div><div class="fb"><button type="button" class="plain" data-f="play"></button><input type="range" min="0" max="1000" value="0" aria-label="Time in the story"><button type="button" class="plain" data-f="end">Close</button></div>`;
      el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b || !F) return; snd('click'); const a = b.dataset.f; if (a === 'play') play(F.k >= 1 ? 'again' : !F.on); else stop(a === 'book'); });
      el.querySelector('input').addEventListener('input', e => { if (!F) return; F.on = false; F.k = e.target.value / 1000; F.jump = true; buttons(); });
    }
    F = { M, g, k: 0, on: true, straight, jump: true, said: -1, ground: null }; el.querySelector('.fh b').textContent = B.name || 'Your town'; document.body.classList.add('film'); el.hidden = false; buttons();
    G().showFilm({ sim: g, step: advance, gone() { F = null; document.body.classList.remove('film'); $('#film').hidden = true; } }); el.querySelector('[data-f=play]').focus({ preventScroll: true });
  }
  function play(a) { if (a === 'again') { F.k = 0; F.jump = true; F.on = true; F.said = -1; } else F.on = a; buttons(); }
  function buttons() { const el = $('#film'), end = F.k >= 1, b = el.querySelector('[data-f=play]'); b.textContent = end ? 'Again' : F.on ? 'Pause' : 'Play'; el.classList.toggle('ended', end); const e = el.querySelector('.fe'); if (e.hidden === end) { e.hidden = !end; if (end) finale(e); } }
  function finale(e) { const n = SAGA.tally(B.sim, B.p, F.M.end), c = Object.values(n).reduce((a, b) => a + b, 0), P = B.sim.players[B.p]; e.querySelector('p').textContent = `It began with four villagers around a fire. ${B.sim.over && B.sim.over.winner !== B.p ? (c > 1 ? `It grew to ${c} buildings.` : 'It ended there too.') : `Now ${P.pop} people live here` + (c > 1 ? `, among ${c} buildings.` : ', and there is plenty of room.')}`; }
  function advance(ms) {
    const el = $('#film'), g = F.g, M = F.M; if (F.on && F.k < 1) { F.k = Math.min(1, F.k + ms / 1000 / M.secs); if (F.k >= 1) { F.on = false; buttons(); } } else if (F.k < 1 && el.classList.contains('ended')) buttons();
    const t = M.at(F.k), jump = F.jump, SE = SKY.SEASON, n = Math.floor(t / SE), last = Math.floor(M.end / SE), by = Math.ceil((last + 1) / 8), shown = Math.max(0, last - Math.ceil((last - n) / by) * by); // at most eight seasons, so that the ground has time to change
    const news = g.seek(t); g.hour = HOURS[0] + (HOURS[1] - HOURS[0]) * F.k; g.skyFrom = (shown + .3) * SE - t;
    if (!jump) for (const [k, b] of news.slice(0, 12)) { if (k === 'age') VIEW.event({ e: 'age', p: B.p, age: b }); else if (b) VIEW.event({ e: { built: 'built', grown: 'grown', gone: 'collapse' }[k], id: b.id, t: b.t, x: b.x, y: b.y, sz: b.sz, p: B.p }); }
    const c = VIEW.cam, low = innerWidth < 700 ? .5 : .55, f = ART_SAGA.fit(g, innerWidth, innerHeight * .8, low, 1.45), x = (f.x / 32 + f.y / 16) / 2, y = (f.y / 16 - f.x / 32) / 2, up = innerHeight * .035 / f.S / 32, q = jump ? 1 : 1 - Math.exp(-ms / 900); c.x += (x + up - c.x) * q; c.y += (y + up - c.y) * q; c.z += (f.S - c.z) * q; F.jump = false;
    let i = -1; M.marks.forEach((m, j) => { if (F.k >= m.k - 1e-6) i = j; }); const cap = el.querySelector('.fc'); if (i !== F.said) { F.said = i; const m = M.marks[i]; cap.classList.remove('on'); if (m) { cap.querySelector('b').textContent = m.h; cap.querySelector('span').textContent = m.date; void cap.offsetWidth; cap.classList.add('on'); if (F.on) try { AUDIO.event({ e: 'tech', p: B.p }, .3, 0, B.p); } catch (e) { /* optional */ } } }
    const d = by > 1 ? SAGA.date(B.sim, Math.floor(t)).replace(/^\w+, t/, 'T') : SAGA.date(B.sim, Math.floor(t)), h = el.querySelector('.fh span'); if (h.textContent !== d) h.textContent = d; const r = el.querySelector('input'); if (document.activeElement !== r || F.on) r.value = Math.round(F.k * 1000);
  }
  function stop(book) { const straight = F.straight; G().endFilm(); if (straight && !book) close(); else show(); }
  function filmKey(e) { if (!$('#shade').hidden) return; const r = e.target.type === 'range'; if (e.key === 'Escape') stop(); else if (e.key === ' ' && e.target.tagName !== 'BUTTON') play(F.k >= 1 ? 'again' : !F.on); else if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || (r && /^(Arrow|Home|End|Page)/.test(e.key))) { e.stopPropagation(); return; } else if (/^F\d+$/.test(e.key) || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopPropagation(); }

  window.BOOK = { open, close, get film() { return F; } };
})();
