(async () => {
  const errs = []; addEventListener('error', e => errs.push(e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno)); const ce = console.error; console.error = (...a) => { errs.push(a.map(x => x && x.stack || x).join(' ')); ce(...a); };
  const post = (u, b) => fetch(u, { method: 'POST', body: b }), wait = ms => new Promise(r => setTimeout(r, ms)), raf = () => new Promise(requestAnimationFrame), cv = document.getElementById('view');
  const gl = document.createElement('canvas').getContext('webgl'), dbg = gl && gl.getExtension('WEBGL_debug_renderer_info'); let log = 'gpu ' + (dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) + '\n';
  const acc = {}; const wrap = (o, n, k) => { const f = o[n]; o[n] = function () { const t = performance.now(), r = f.apply(this, arguments); acc[k || n] = (acc[k || n] || 0) + performance.now() - t; return r; }; };
  wrap(VIEW, 'draw'); wrap(ART_UNITS, 'get', 'unit'); wrap(ART_TERRAIN, 'node'); wrap(ART_TERRAIN, 'water'); wrap(ART_TERRAIN, 'chunk'); wrap(ART_BUILDINGS, 'get', 'bld'); wrap(UI, 'update', 'ui'); { const P = CanvasRenderingContext2D.prototype; for (const k of ['drawImage', 'fill', 'stroke', 'getImageData', 'putImageData', 'fillRect']) wrap(P, k); }
  const measure = async (name, n) => { for (const k in acc) acc[k] = 0; const t = performance.now(); let worst = 0, l = t; for (let i = 0; i < n; i++) { const x = await raf(), q = performance.now(); worst = Math.max(worst, q - l); l = q; } const d = performance.now() - t; log += name + ' q ' + VIEW.quality + ' fps ' + (n / d * 1000).toFixed(1) + ' worst ' + worst.toFixed(0) + 'ms  per frame: ' + Object.entries(acc).map(([k, v]) => k + ' ' + (v / n).toFixed(2)).join(', ') + ' ' + JSON.stringify(VIEW.stats()) + '\n'; };
  try {
    await wait(3000); GAME.start({ map: 'green', size: 'medium', opponents: 1, level: 'easy', people: 'sunmere', rich: true, seed: 11 }); await wait(2500);
    await measure('start', 90); await raf(); await post('/img-start', cv.toDataURL());
    const s = GAME.sim, x = s.starts[0].x + 2, y = s.starts[0].y + 2; let n = 0; for (let i = 0; i < 900 && n < 300; i++) { const a = x - 11 + (i % 30) * .75, b = y - 11 + (i / 30 | 0) * .75; if (s.free(a, b, 0)) { s.addUnit(['footman', 'archer', 'knight', 'villager', 'spearman'][n % 5], 0, a, b); n++; } }
    s.cmd(0, { c: 'move', ids: s.units.filter(u => u.p === 0).map(u => u.id), x: x + 6, y: y + 6 }); await wait(4000); await measure('300 units moving', 120);
    s.revealed = true; VIEW.cam.z = .6; await wait(4000); await measure('zoomed out', 90); await raf(); await post('/img-out', cv.toDataURL());
    VIEW.setSim(s); await measure('cold start', 60);
  } catch (e) { errs.push(e.stack); }
  await post('/done', log + 'errors ' + JSON.stringify(errs.slice(0, 8), null, 1));
})();
