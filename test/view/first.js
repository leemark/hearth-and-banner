// node test/view/first.js [desk|phone] [out] : the first minutes and the windows, with real clicks: the box round the camp, "Show me", what a refusal says, the cross on every window, a town as a file, and a game that breaks
const { chromium } = require('playwright'), path = require('path'), cp = require('child_process');
const phone = process.argv[2] === 'phone', out = process.argv[3], port = 8200 + (process.pid % 700); let bad = 0;
const T = (n, ok, more) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok || more == null ? '' : '  ' + JSON.stringify(more))); };
(async () => {
  const srv = cp.spawn(process.execPath, [path.join(__dirname, '../serve.js'), String(port)]); await new Promise(r => setTimeout(r, 400));
  const b = await chromium.launch(), c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 768 } }), p = await c.newPage(), errors = [];
  const hit = q => (phone ? p.tap(q) : p.click(q)), ev = (f, a) => p.evaluate(f, a), wait = n => p.waitForTimeout(n), shot = n => (out ? p.screenshot({ path: `${out}-${n}.png` }) : 0);
  p.on('pageerror', e => errors.push(e.message)); await p.goto(`http://localhost:${port}/index.html`); await p.waitForFunction(() => window.GAME && GAME.sim);
  await hit('#t-new'); await hit('#board button[type=submit]'); await p.waitForFunction(() => !GAME.demo); await wait(1200);
  const kinds = () => ev(() => [...new Set(VIEW.sel.map(i => GAME.sim.ents.get(i).t))].join());
  if (!phone) { // round everybody in the camp
    const r = await ev(() => { const l = GAME.sim.units.filter(u => u.p === 0).map(u => VIEW.toScreen(u.x, u.y)); return [Math.min(...l.map(q => q.x)) - 14, Math.min(...l.map(q => q.y)) - 34, Math.max(...l.map(q => q.x)) + 14, Math.max(...l.map(q => q.y)) + 10]; });
    await p.mouse.move(r[0], r[1]); await p.mouse.down(); await p.mouse.move(r[2], r[3], { steps: 6 }); await p.mouse.up(); await wait(150); T('a box round the camp picks the villagers', await kinds() === 'villager', await kinds()); await ev(() => VIEW.select([]));
  }
  await hit('#adviser .show'); await wait(700); T('Show me selects every idle villager', await ev(() => VIEW.sel.length === 4) && await kinds() === 'villager'); await shot('showme');
  const at = await ev(() => { const v = GAME.sim.ents.get(VIEW.sel[0]), l = GAME.sim.nodes.filter(n => n.t === 'berries').sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y)); for (const n of l) { const q = VIEW.toScreen(n.x + .5, n.y + .5), e = document.elementFromPoint(q.x, q.y - 6); if (e && e.id === 'view') return { x: q.x, y: q.y - 6 }; } return null; });
  T('the berries are in sight, clear of the panels', !!at); if (at) { if (phone) await p.touchscreen.tap(at.x, at.y); else await p.mouse.click(at.x, at.y, { button: 'right' }); await wait(200); T('and they gather', await ev(() => GAME.sim.units.filter(u => u.p === 0 && u.ord && u.ord.t === 'gather').length === 4)); }
  T('refusals say why', await ev(() => { const s = GAME.sim, t = s.blds.find(b => b.p === 0 && b.t === 'tc'), v = s.units.find(u => u.p === 0 && u.t === 'villager'), n = s.nodes.find(n => n.t === 'tree' && s.fog[(n.y | 0) * s.W + (n.x | 0)]), r = (x, y) => s.cmd(0, { c: 'build', ids: [v.id], t: 'house', x, y }); return /Another building/.test(r(t.x, t.y)) && /Trees are/.test(r(n.x | 0, n.y | 0)) && /not explored/.test(r(s.W - 6, s.W - 6)); }));
  T('names under the buttons on a phone only', await ev(() => { const e = document.querySelector('.cb:not(.empty) .cn'); return e ? getComputedStyle(e).display !== 'none' : null; }) === phone);
  await ev(() => VIEW.select([])); await hit('.rk'); await wait(150); T('discoveries say how long they take', await ev(() => { const l = [...document.querySelectorAll('.di i')].map(e => parseInt(e.textContent)); return l.length === 4 && l.every(n => n > 0 && n < 10); }), await ev(() => [...document.querySelectorAll('.di i')].map(e => e.textContent))); await hit('.dx');
  // every window: a cross that can be reached at once, and that closes it
  const back = () => ev(() => { UI.close(); GAME.pause(false); });
  for (const [n, open] of [['discoveries', '.rk'], ['realm', '.rn'], ['menu', '#b-menu'], ['sky', '#b-sky']]) {
    await hit(open); await wait(150); const q = await ev(() => { const e = document.querySelector('.dx'), r = e && e.getBoundingClientRect(); return !!r && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }); await hit('.dx'); await wait(120); let k = await ev(() => UI.dialog); if (k === 'pause') { await hit('.dx'); await wait(100); k = await ev(() => UI.dialog); }
    T(n + ' closes by its cross', q && !k && await ev(() => !GAME.paused), [q, k]); await back();
  }
  T('nothing sticks out sideways', await ev(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#hud > *')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1); })));
  const over = await ev(() => { const l = ['captain', 'realm', 'minibox', 'adviser', 'top'].map(i => [i, document.getElementById(i).getBoundingClientRect()]).filter(q => q[1].width), o = []; l.forEach(([a, r], i) => l.slice(i + 1).forEach(([b, s]) => { if (r.left < s.right - 1 && s.left < r.right - 1 && r.top < s.bottom - 1 && s.top < r.bottom - 1) o.push(a + '/' + b); })); return o; }); T('the panels do not cover each other', !over.length, over);
  // a town as a file
  T('a copy of a town opens as a new one', await ev(() => { GAME.save(); const n = GAME.towns().length, t = GAME.towns()[0], f = GAME.townFile(t.id); return GAME.addTown(f) === true && GAME.towns().length === n + 1 && new Set(GAME.towns().map(q => q.id)).size === n + 1; }));
  T('other files are turned away', await ev(() => { const n = GAME.towns().length, t = JSON.parse(GAME.townFile(GAME.towns()[0].id)); t.sim.players[1].name = '<img src=x onerror=alert(1)>'; return [ '', '{}', 'null', '{"v":1,"sim":{}}', JSON.stringify(t)].every(f => typeof GAME.addTown(f) === 'string') && GAME.towns().length === n; }));
  await hit('#b-menu'); await hit('[data-a=towns]'); await wait(150); const [d] = await Promise.all([p.waitForEvent('download'), hit('[data-copy]')]); T('Copy to a file downloads it', /^Hearth and Banner - .+\.json$/.test(d.suggestedFilename()), d.suggestedFilename()); await shot('towns');
  const n0 = await ev(() => GAME.towns().length); await p.setInputFiles('#dialog input[type=file]', await d.path()); await wait(300); T('and that file can be added again', await ev(() => GAME.towns().length) === n0 + 1); await back();
  // a game that keeps failing says so, and leaves the last good save alone
  T('no errors so far', !errors.length, errors); const was = await ev(() => { GAME.save(); return GAME.towns().find(t => t.here).saved; }); await ev(() => { GAME.sim.step = () => { throw new Error('on purpose'); }; }); await p.waitForFunction(() => UI.dialog === 'confirm', null, { timeout: 20000 }).catch(() => {});
  T('a broken game says so', await ev(() => /went wrong/.test(document.querySelector('#dialog').textContent))); T('and does not save itself', await ev(() => GAME.save() === false) && await ev(() => GAME.towns().find(t => t.here).saved) === was); await shot('broken');
  await hit('[data-a=reload]'); await p.waitForFunction(() => window.GAME && GAME.demo); await wait(400); await hit('#t-cont'); await wait(600); T('it carries on after loading the page again', await ev(() => !GAME.demo && GAME.sim.units.length > 4));
  console.log('failed', bad); await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
