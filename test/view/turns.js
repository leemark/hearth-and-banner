'use strict';
// node test/view/turns.js [desk|phone] [picture prefix] — real controls with a seeded solo town, offline.
const { chromium } = require('playwright'), assert = require('node:assert/strict'), path = require('node:path');
const phone = process.argv[2] === 'phone', out = process.argv[3], errors = [];
const url = require('node:url').pathToFileURL(path.resolve(__dirname, '../../index.html')).href;
(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 768 } });
    const hit = q => phone ? p.tap(q) : p.click(q), shot = n => out && p.screenshot({ path: `${out}-${n}.png` });
    const tap = ({ x, y }) => phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y);
    const order = name => hit(`#grid [aria-label="${name}"]`);
    const turn = '#grid [aria-label="Turn building"]';
    const ready = () => p.waitForFunction(() => window.GAME && GAME.demo);
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && /art error|TypeError/.test(m.text())) errors.push(m.text()); });
    p.setDefaultTimeout(15000);
    await p.route('https://**', r => r.abort());
    await p.goto(url); await ready();
    await p.evaluate(() => {
      GAME.start({ map: 'green', size: 'small', opponents: 1, level: 'easy', people: 'thornwick', rich: true, mode: 'peace', seed: 7 });
      GAME.pause(true);
      const s = GAME.sim;
      VIEW.select(s.units.filter(u => u.p === s.me && u.t === 'villager').map(u => u.id));
    });
    await order('Build'); await order('Mill');
    await p.waitForSelector('#turn-place');
    await p.waitForSelector('#clock.paused');
    const plot = await p.evaluate(() => {
      const s = GAME.sim, c = s.starts[0];
      for (let r = 5; r < 12; r++) for (let i = -r; i < r; i++) {
        const x = c.x + i, y = c.y + r;
        if (!s.canPlace(0, 'mill', x, y) || s.units.some(u => Math.hypot(x + 1 - u.x, y + 1 - u.y) < 2)) continue;
        VIEW.centerOn(x + 2, y + 2); return { x, y };
      }
    });
    assert(plot);
    const centre = () => p.evaluate(({ x, y }) => VIEW.toScreen(x + 1, y + 1), plot);
    const aim = await centre();
    if (!phone) await p.mouse.move(aim.x, aim.y);
    await shot('preview');
    if (phone) await hit('#turn-place'); else await p.keyboard.press('r');
    await p.waitForSelector('#place-pic.flipped');
    assert.equal(await p.getAttribute('#turn-place', 'aria-pressed'), 'true');
    assert.equal(await p.evaluate(() => VIEW.mode.t === 'mill' && !GAME.sim.blds.some(b => b.t === 'mill' && !b.p)), true);
    await shot('turned');
    await tap(await centre());
    await p.waitForFunction(() => !VIEW.mode);
    const id = await p.evaluate(({ x, y }) => GAME.sim.bldAt[x + GAME.sim.W * y], plot);
    const facing = () => p.evaluate(i => !!GAME.sim.ents.get(i)?.flip, id);
    assert(await facing()); console.log('ok   Turn the preview and place it on the same tiles');
    await p.evaluate(() => VIEW.select([]));
    await tap(await centre()); await p.waitForSelector(turn);
    await hit(turn); assert.equal(await facing(), false);
    if (phone) await hit(turn); else await p.keyboard.press('x');
    assert(await facing());
    await p.evaluate(() => { for (let i = 0; i < 900; i++) GAME.sim.step(); });
    assert(await p.evaluate(i => GAME.sim.ents.get(i).done, id));
    await p.waitForSelector('#one canvas.flipped'); await shot('mill');
    await hit(turn); assert.equal(await facing(), false);
    await p.waitForSelector('#one canvas:not(.flipped)'); await shot('mill-back');
    console.log('ok   Turn a foundation and a working mill, keeping its builders and portrait');
    await hit(turn);
    await p.evaluate(() => GAME.save()); await p.reload(); await ready(); await hit('#t-cont');
    await p.waitForFunction(() => !GAME.demo); assert(await facing());
    await p.evaluate(() => { GAME.pause(true); VIEW.select([GAME.sim.units.find(u => !u.p && u.t === 'villager').id]); });
    await order('Build'); await order('House'); await p.waitForSelector('#turn-place');
    await hit('#turn-place'); await hit('#mode button:last-child'); await p.waitForSelector('#pausedflag');
    await order('House'); await p.waitForSelector('#turn-place[aria-pressed=false]');
    if (phone) {
      for (const [width, height] of [[320, 568], [640, 360], [844, 390]]) {
        await p.setViewportSize({ width, height }); await shot('small-' + width);
        assert(await p.evaluate(() => ['#turn-place', '#mode button:last-child'].every(q => {
          const e = document.querySelector(q), b = e.getBoundingClientRect();
          return b.left >= 0 && b.right <= innerWidth && b.height >= 44 && e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
        }) && document.elementFromPoint(innerWidth / 2, innerHeight / 2).id === 'view'), 'can aim and reach both buttons at ' + width);
      }
      await p.setViewportSize({ width: 390, height: 844 });
    } else {
      await p.keyboard.press('r'); await p.keyboard.down('Shift');
      for (let n = 1; n <= 2; n++) {
        const point = await p.evaluate(() => {
          const s = GAME.sim, c = s.starts[0];
          for (let r = 4; r <= 12; r++) for (let i = -r; i < r; i++) {
            const x = c.x + i, y = c.y + r;
            if (!s.canPlace(0, 'house', x, y)) continue;
            VIEW.centerOn(x + 1, y + 1); return VIEW.toScreen(x + 1, y + 1);
          }
        });
        await tap(point);
        assert.equal(await p.evaluate(() => GAME.sim.blds.filter(b => !b.p && b.t === 'house' && b.flip).length), n);
      }
      await p.keyboard.up('Shift'); console.log('ok   Shift places several buildings facing the same way');
    }
    await p.keyboard.press('h'); await p.waitForSelector(turn); await hit(turn);
    assert.equal(await p.evaluate(() => VIEW.mode), null);
    await p.waitForSelector('#one canvas.flipped');
    await shot('centre');
    console.log('ok   Kept in a solo save, fresh preview after Cancel, town centre turns too');
    await p.evaluate(() => {
      const s = GAME.sim, c = s.starts[0], w = s.addBld('palisade', 0, c.x - 3, c.y, true);
      VIEW.select([w.id]);
    });
    assert.equal(await p.locator(turn).count(), 0);
    await p.evaluate(() => VIEW.select([GAME.sim.blds.find(b => b.p === 1).id]));
    assert.equal(await p.locator(turn).count(), 0);
    console.log('ok   No turn order for a wall or a neighbour’s building');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(e => { console.error(e, errors); process.exitCode = 1; });
