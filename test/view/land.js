'use strict';
// node test/view/land.js [desk|phone] [picture prefix] — use all five landscape tools on the map, offline.
const { chromium } = require('playwright'), assert = require('node:assert/strict'), path = require('node:path');
const phone = process.argv[2] === 'phone', out = process.argv[3], errors = [];
const url = require('node:url').pathToFileURL(path.resolve(__dirname, '../../index.html')).href;
(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 768 } });
    const hit = q => phone ? p.tap(q) : p.click(q), shot = n => out && p.screenshot({ path: `${out}-${n}.png` });
    const tap = ({ x, y }) => phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y);
    const tool = a => hit(`[data-land="${a}"]`), bar = '#land-tool', menu = '#grid .cb.landscape', apply = '#land-apply', cancel = '#mode button:last-child';
    const change = async a => { await hit(bar); await tool(a); await p.waitForSelector(bar); };
    const commit = async () => { await hit(apply + ':enabled'); await p.waitForFunction(() => !VIEW.mode.order); };
    const ready = () => p.waitForFunction(() => window.GAME && GAME.demo);
    const drag = async (a, b) => {
      if (phone) {
        const d = await p.context().newCDPSession(p);
        for (const [type, w] of [['touchStart', a], ['touchMove', b], ['touchEnd', null]])
          await d.send('Input.dispatchTouchEvent', { type, touchPoints: w ? [{ x: w.x, y: w.y }] : [] });
        await d.detach();
      } else { await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(b.x, b.y, { steps: 6 }); await p.mouse.up(); }
    };
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && /art error|TypeError/.test(m.text())) errors.push(m.text()); });
    p.setDefaultTimeout(30000);
    await p.route('https://**', r => r.abort()); await p.goto(url); await ready();
    await p.evaluate(() => {
      GAME.start({ map: 'green', size: 'small', opponents: 1, level: 'easy', people: 'thornwick', rich: true, mode: 'peace', seed: 7 });
      GAME.pause(true);
    });
    await p.keyboard.press('h'); await p.waitForSelector(menu); await shot('selected');
    await hit(menu); await p.waitForSelector('.land-tools'); await shot('locked');
    assert.equal(await p.locator('[data-land]:disabled').count(), 5); await hit('#dialog .dx');
    assert(await p.evaluate(() => GAME.paused));
    await p.evaluate(() => {
      const s = GAME.sim, P = s.players[0]; P.age = 3;
      const know = t => { for (const d of DATA.DISC[t].need) { P.disc[d] = 1; know(d); } };
      know('terraces'); P.study.got.terraces = DATA.DISC.terraces.cost - 1; s.uc = {};
    });
    await hit(menu); await hit('#land-study'); await p.waitForSelector('#dialog.tree');
    for (const d of ['terraces', 'botany', 'steam']) {
      const size = await p.locator('[data-d=' + d + ']').evaluate(el => [el.scrollHeight, el.clientHeight]);
      assert(size[0] <= size[1], d + ' fits in the tree ' + size);
    }
    await hit('[data-d=terraces]'); await hit('#dialog [data-a=resume]');
    await p.evaluate(() => {
      GAME.pause(true); const s = GAME.sim;
      for (let i = 0; i < 40 && !s.players[0].disc.terraces; i++) s.step();
    });
    await hit(menu); assert.equal(await p.locator('[data-land]:enabled').count(), 2); await hit('#dialog .dx');
    await p.evaluate(() => {
      const s = GAME.sim; Object.assign(s.players[0].disc, { botany: 2, steam: 3 }); s.players[0].age = 6; s.uc = {}; s.revealed = true; s.see();
    });
    if (phone) for (const [width, height] of [[320, 568], [640, 360], [390, 844]]) {
      await p.setViewportSize({ width, height }); await hit(menu); await tool('fill'); await p.waitForSelector(bar);
      await shot('controls-' + width);
      assert(await p.evaluate(() => document.querySelector('#mode').getBoundingClientRect().top > innerHeight / 2 + 60), 'Room to aim');
      for (const q of [bar, apply, cancel]) assert(await p.evaluate(q => {
        const el = document.querySelector(q), r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.height >= 44 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }, q), q + ' on ' + width);
      await hit(cancel); await p.waitForSelector('#mode', { state: 'hidden' });
    }
    await hit(menu); assert.equal(await p.locator('[data-land]:enabled').count(), 5); assert.equal(await p.locator('#land-study').count(), 0); await shot('menu');
    await tool('plant'); await p.waitForSelector(bar); assert(await p.isDisabled(apply));
    const tc = () => p.evaluate(() => {
      const s = GAME.sim, b = PEACE.town(s, s.me); VIEW.centerOn(...s.mid(b)); return VIEW.toScreen(...s.mid(b));
    });
    await tap(await tc()); await p.waitForSelector('#mode .land-no'); assert(await p.isDisabled(apply)); await shot('blocked');
    const spot = await p.evaluate(() => {
      const s = GAME.sim, c = PEACE.town(s, 0);
      for (let d = 5; d < 20; d++) for (let x = c.x + d; x >= c.x - d; x--) for (let y = c.y - d; y <= c.y + d; y++) {
        const plan = LAND.plan(s, 0, { a: 'plant', x, y, x2: x + 3, y2: y + 1 });
        if (!plan.no && plan.tiles.length === 8) return { x, y };
      }
    });
    assert(spot);
    const points = () => p.evaluate(({ x, y }) => {
      VIEW.centerOn(x + 2, y + 1);
      return [[0, 0], [2, 1], [3, 0]].map(([dx, dy]) => VIEW.toScreen(x + dx + .5, y + dy + .5));
    }, spot);
    const read = () => p.evaluate(({ x, y }) => {
      const s = GAME.sim, i = y * s.W + x, at = [i, i + 1, i + 2, i + 3, i + s.W, i + s.W + 1, i + s.W + 2];
      return { trees: at.map(k => s.nodeAt[k]), ground: at.map(k => s.terr[k]), res: s.players[0].res };
    }, spot);
    const before = await read();
    let [a, b, c] = await points();
    await drag(a, b); await p.waitForSelector(apply + ':enabled'); await shot('plant');
    assert.match(await p.innerText('#mode'), /6 trees.*30 food.*12 gold/); assert.deepEqual(await read(), before);
    if (phone) await hit(cancel); else await p.keyboard.press('Escape');
    await p.waitForSelector('#mode', { state: 'hidden' }); assert.deepEqual(await read(), before);
    console.log('ok   Discovery locks, invalid ground, a priced patch and Cancel');
    await hit(menu); await tool('plant'); await p.waitForSelector(bar); [a, b, c] = await points();
    await drag(a, b); await p.waitForSelector(apply + ':enabled');
    if (phone) {
      const r = await p.locator(apply).boundingBox();
      await drag({ x: r.x + r.width / 2, y: r.y + r.height / 2 }, { x: r.x - 30, y: r.y - 60 });
      assert.deepEqual(await read(), before, 'Touching Apply and sliding off does nothing');
      // Some touch browsers omit click just after a drag. Reproduce it on purpose.
      await p.evaluate(() => document.querySelector('#land-apply').addEventListener('click', e => e.stopImmediatePropagation(), { once: true, capture: true }));
    }
    await commit(); await shot('wood');
    const wood = await read(); assert.equal(wood.trees.filter(Boolean).length, 6);
    assert.deepEqual(wood.res, { ...before.res, f: before.res.f - 30, g: before.res.g - 12 });
    await change('move'); await tap(a); await p.waitForFunction(() => VIEW.mode.from?.id);
    await tap(c); await p.waitForSelector(apply + ':enabled'); await shot('move'); await commit();
    assert.equal((await read()).trees[3], wood.trees[0]); assert.equal((await read()).trees[0], 0);
    assert(await p.evaluate(({ id, spot }) => {
      const s = GAME.sim, tree = s.ents.get(id), original = { ...tree, ...spot, grove: undefined };
      return tree.grove === spot.y * s.W + spot.x && ART_TERRAIN.node(s, tree) === ART_TERRAIN.node(s, original);
    }, { id: wood.trees[0], spot }), 'The transplanted tree keeps its appearance');
    await drag(c, a); await commit(); assert.deepEqual(await read(), wood);
    await change('clear'); await drag(a, b); await p.waitForSelector(apply + ':enabled'); await shot('clear');
    assert.match(await p.innerText('#mode'), /6 trees.*No timber/); await commit();
    assert.deepEqual(await read(), { ...before, res: wood.res });
    console.log('ok   Planting, two ways to move a tree, then clearing with no extra wood');
    await change('dig'); await drag(a, b); await commit();
    assert.deepEqual((await read()).ground, [4, 4, 4, before.ground[3], 4, 4, 4]); await shot('pond');
    await change('fill'); await tap(a); await commit(); await shot('bank');
    const after = await read();
    assert.deepEqual(after.ground, [0, 4, 4, before.ground[3], 4, 4, 4]);
    assert.deepEqual(after.res, { ...wood.res, w: wood.res.w - 24, g: wood.res.g - 14, s: wood.res.s - 3 });
    await hit(cancel); await p.evaluate(() => GAME.save()); await p.reload(); await ready(); await hit('#t-cont');
    await p.waitForFunction(() => !GAME.demo); await p.evaluate(() => GAME.pause(true));
    assert.deepEqual((await read()).ground, after.ground);
    console.log('ok   A pond and its new bank survive a save and reload');
    await p.evaluate(() => { const s = GAME.sim; VIEW.select([s.units.find(u => !u.p && u.t === 'villager').id]); });
    await hit('#grid [aria-label="Town"]'); await hit(menu); await tool('dig'); await p.waitForSelector(bar);
    await p.evaluate(() => VIEW.select([PEACE.town(GAME.sim, 1).id]));
    assert.equal(await p.evaluate(() => VIEW.mode), null); assert.equal(await p.locator(menu).count(), 0);
    await p.evaluate(() => VIEW.select([GAME.sim.addBld('lumber', 0, 5, 5, true).id])); await hit(menu); await tool('move'); await p.waitForSelector(bar);
    await p.evaluate(() => {
      GAME.start({ map: 'green', size: 'small', opponents: 1, level: 'easy', people: 'thornwick', seed: 7 });
      GAME.pause(true); VIEW.select([GAME.sim.blds[0].id]);
    });
    assert.equal(await p.locator(menu).count(), 0); assert.deepEqual(errors, []);
    console.log('ok   Villager and lumber camp shortcuts, changing selection and a battle game');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
