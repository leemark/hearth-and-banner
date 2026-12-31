'use strict';
// node test/view/move.js [desk|phone] [picture prefix] — move a working town centre in a solo save, offline.
const { chromium } = require('playwright'), assert = require('node:assert/strict'), path = require('node:path');
const phone = process.argv[2] === 'phone', out = process.argv[3], errors = [];
const url = require('node:url').pathToFileURL(path.resolve(__dirname, '../../index.html')).href;
(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 768 } });
    const hit = q => phone ? p.tap(q) : p.click(q), shot = n => out && p.screenshot({ path: `${out}-${n}.png` });
    const tap = ({ x, y }) => phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y);
    const move = '#grid [aria-label="Move building"]', cancel = '#mode button:last-child', turn = '#turn-place';
    const ready = () => p.waitForFunction(() => window.GAME && GAME.demo);
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && /art error|TypeError/.test(m.text())) errors.push(m.text()); });
    p.setDefaultTimeout(25000);
    await p.route('https://**', r => r.abort());
    await p.goto(url); await ready();
    await p.evaluate(() => {
      GAME.start({ map: 'green', size: 'small', opponents: 1, level: 'easy', people: 'thornwick', rich: true, mode: 'peace', seed: 7 });
      GAME.pause(true);
      const s = GAME.sim, tc = PEACE.town(s, s.me);
      GAME.cmd({ c: 'train', b: tc.id, id: 'villager' });
      for (let i = 0; i < 40; i++) s.step();
      GAME.cmd({ c: 'turn', id: tc.id });
    });
    await p.keyboard.press('h'); await p.waitForSelector(move); await shot('selected');
    const snapshot = () => p.evaluate(() => {
      const s = GAME.sim, b = PEACE.town(s, s.me);
      return { b, count: s.blds.length, res: s.players[s.me].res, hash: s.hash() };
    });
    const before = await snapshot(), { b } = before; assert(b.flip && b.queue.length === 1);
    const aim = (x, y) => p.evaluate(([x, y]) => {
      VIEW.centerOn(x, y); return VIEW.toScreen(x, y);
    }, [x, y]);
    const spot = await p.evaluate(() => {
      const s = GAME.sim, b = PEACE.town(s, s.me);
      for (let y = b.y - 4; y > 0; y--) for (let x = b.x; x < b.x + 4; x++)
        if (!s.moveError(s.me, b, x, y)) return { x, y };
    });
    assert(spot); const centre = () => aim(spot.x + b.sz / 2, spot.y + b.sz / 2);
    await hit(move); await p.waitForSelector('#place-pic.flipped');
    await hit(turn); await p.waitForSelector('#place-pic:not(.flipped)'); assert.deepEqual(await snapshot(), before);
    await tap(await aim(b.x + b.sz / 2, b.y + b.sz / 2));
    await p.waitForFunction(() => document.querySelector('#toasts').innerText.includes('Choose a new spot'));
    assert.equal(await p.evaluate(() => VIEW.mode.move), b.id); assert.deepEqual(await snapshot(), before);
    if (phone) await hit(cancel); else await p.keyboard.press('Escape');
    await p.waitForSelector('#mode', { state: 'hidden' }); assert.deepEqual(await snapshot(), before);
    console.log('ok   An invalid spot leaves the preview open and Cancel discards a turn too');
    if (phone) {
      for (const [width, height] of [[320, 568], [640, 360], [390, 844]]) {
        await p.setViewportSize({ width, height }); await p.waitForSelector(move);
        const reachable = q => p.evaluate(q => {
          const el = document.querySelector(q), r = el.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth && r.height >= 44 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }, q);
        assert(await reachable(move), 'Move on ' + width);
        await hit(move); await p.waitForSelector(turn); await shot('preview-' + width);
        assert(await reachable(turn) && await reachable(cancel), 'Turn and Cancel on ' + width);
        await hit(cancel); await p.waitForSelector('#mode', { state: 'hidden' });
      }
    } else {
      await p.keyboard.press('z'); await p.waitForSelector(turn);
      const pt = await centre(); await p.mouse.click(pt.x, pt.y, { button: 'right' });
      assert.deepEqual(await snapshot(), before); assert.equal(await p.evaluate(() => VIEW.mode), null);
    }
    await hit(move); await p.waitForSelector('#place-pic.flipped');
    const dest = await centre();
    if (!phone) await p.mouse.move(dest.x, dest.y);
    await shot('preview'); await tap(dest); await p.waitForFunction(() => !VIEW.mode);
    const after = await snapshot();
    assert.deepEqual(after.b, { ...b, ...spot }); assert.deepEqual(before.res, after.res);
    assert.equal(before.count, after.count); assert.notEqual(before.hash, after.hash);
    assert.deepEqual(await p.evaluate(() => VIEW.sel), [b.id]); await shot('moved');
    await p.evaluate(() => GAME.save()); await p.reload(); await ready(); await hit('#t-cont');
    await p.waitForFunction(() => !GAME.demo);
    const saved = await snapshot(); assert.equal(saved.b.x, spot.x); assert.equal(saved.b.y, spot.y); assert(saved.b.flip);
    console.log('ok   Kept the town centre, facing, queue, cost and selection, and reopened the same save');
    await p.evaluate(() => {
      GAME.pause(true); const s = GAME.sim; VIEW.select([PEACE.town(s, s.me).id]);
    });
    await hit(move); await p.waitForSelector(turn);
    await p.evaluate(() => VIEW.select([GAME.sim.units.find(u => !u.p && u.t === 'villager').id]));
    assert.equal(await p.evaluate(() => VIEW.mode), null);
    const hidden = () => p.locator(move).count().then(n => assert.equal(n, 0));
    await hidden();
    for (const kind of ['friend', 'foundation', 'several', 'combat']) {
      await p.evaluate(kind => {
        const s = GAME.sim, tc = PEACE.town(s, s.me);
        if (kind === 'friend') VIEW.select([PEACE.town(s, 1).id]);
        if (kind === 'foundation') VIEW.select([s.addBld('house', 0, 3, 3, false).id]);
        if (kind === 'several') VIEW.select([tc.id, s.addBld('house', 0, 5, 5, true).id]);
        if (kind === 'combat') { GAME.start({ map: 'green', size: 'small', opponents: 1, level: 'easy', people: 'thornwick', seed: 7 }); GAME.pause(true); VIEW.select([GAME.sim.blds[0].id]); }
      }, kind);
      await hidden();
    }
    assert.deepEqual(errors, []); console.log('ok   A new selection cancels, and only one finished building of yours in peace can move');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
