// node test/view/friendship.js [out] : desktop and phone, with a real PeerJS invite and one computer neighbour.
const { chromium } = require('playwright'), path = require('node:path'), cp = require('node:child_process'), assert = require('node:assert/strict');
const port = 7700 + process.pid % 300, srv = cp.spawn(process.execPath, [path.join(__dirname, '../serve.js'), String(port)]);
const out = process.argv[2], errors = [];
let browser;
(async () => {
  browser = await chromium.launch();
  const open = async (url, phone) => {
    const p = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } });
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url); await p.waitForFunction(() => window.GAME && GAME.demo); return p;
  };
  const shot = async (p, n) => { if (out) { await p.mouse.move(0, 0); await p.screenshot({ path: `${out}-${n}.png` }); } };
  const a = await open(`http://127.0.0.1:${port}/index.html`);
  await a.click('#t-friend'); await a.fill('#f-name', 'Rowan'); await a.fill('#f-town', 'Briar Glen');
  await a.click('#dialog label:has([name=extra][value="1"])'); await a.click('#dialog [data-go]');
  await a.waitForFunction(() => NET.state === 'waiting');
  const b = await open(await a.inputValue('.lnk input'), true);
  await b.fill('#f-name', 'Mira'); await b.fill('#f-town', 'Rosewood'); await b.tap('#dialog [data-go]');
  for (const p of [a, b]) await p.waitForFunction(() => NET.state === 'playing' && !GAME.demo && GAME.sim.players[2].level);
  await a.click('#b-menu'); await a.click('[data-a=friendship]'); await a.click('[data-find]');
  assert.ok(await a.evaluate(() => VIEW.sel.includes(GAME.sim.heroOf(0).id)));
  await b.tap('.rn'); assert.ok(await b.isVisible('[data-explore]')); assert.ok(!await b.isVisible('[data-f=gift]'));
  // Skip the walk. Meet through the rules and send the updated world down the same line as on rejoining.
  await a.evaluate(() => {
    const s = GAME.sim;
    PEACE.meet(s, 1, 0); PEACE.meet(s, 0, 2); PEACE.meet(s, 1, 2);
    NET.core.world(performance.now());
  });
  await b.waitForSelector('[data-f=gift]'); await a.click('#realm [data-share]');
  assert.match(await b.innerText('.npc'), /0\/4 stories/);
  assert.ok(await b.evaluate(() => document.querySelector('[data-f=gift]').getBoundingClientRect().bottom < innerHeight));
  await b.fill('.sayf input', 'Meet at the bridge');
  await a.click('[data-f=gift][data-r=w]');
  await b.waitForFunction(() => document.querySelector('[data-stock=w]').textContent === '300');
  assert.ok(await a.isEnabled('[data-f=gift][data-r=w]')); // the last 100 wood is still available
  await a.click('[data-f=gift][data-r=w]');
  await a.waitForFunction(() => document.querySelector('[data-f=gift][data-r=w]').disabled);
  await b.tap('[data-f=ask][data-r=s]'); await a.waitForSelector('[data-reply]'); await a.click('[data-reply]');
  await b.waitForFunction(() => GAME.sim.players[1].res.s === 250 && !document.querySelector('[data-f=ask]').disabled);
  assert.equal(await b.innerText('.fr .thanks'), 'Rowan sends you 100 stone');
  await a.click('[data-f=ask][data-r=f]'); await b.waitForSelector('[data-reply]'); await shot(b, 'request');
  await b.tap('[data-f=gift][data-r=f]');
  for (const p of [a, b]) await p.waitForFunction(() => PEACE.friend(GAME.sim, 0, 1) === 20 && document.querySelector('.ranks b').textContent === 'Good neighbours');
  assert.equal(await a.innerText('.fr .thanks'), 'Mira sends you 100 food');
  assert.ok(!await b.isVisible('[data-reply]')); assert.equal(await b.inputValue('.sayf input'), 'Meet at the bridge');
  console.log('ok   Gifts, requests and the shared bar update on both screens without clearing a message');
  await b.tap('[data-visit]');
  assert.ok(await b.evaluate(() => {
    const s = GAME.sim, [x, y] = s.mid(PEACE.town(s, 0)), target = VIEW.toScreen(x, y);
    return target.x > 0 && target.x < innerWidth && target.y > 0 && target.y < innerHeight;
  }));
  await b.tap('.rn'); await b.tap('[data-road]'); await b.waitForFunction(() => VIEW.mode?.m === 'road');
  await b.keyboard.press('Escape'); await b.tap('.rn');
  // Give both towns a working market. A trader ordered on this screen must go to the other person.
  await a.evaluate(() => {
    const s = GAME.sim;
    for (const p of [0, 1]) {
      const c = s.starts[p]; s.players[p].age = 2; s.players[p].res.w += 250;
      for (let y = c.y - 7; y < c.y + 8 && !s.own(p, 'market'); y++) for (let x = c.x - 7; x < c.x + 8; x++) {
        if (s.canPlace(p, 'market', x, y)) { s.addBld('market', p, x, y, true); break; }
      }
      if (!s.own(p, 'market', true)) throw Error('No room for the market');
    }
    s.uc = {}; NET.core.world(performance.now()); GAME.setSpeed(3);
  });
  for (const p of [a, b]) await p.waitForFunction(() => document.querySelector('[data-route]').textContent.startsWith('Train a trader'));
  await a.click('[data-route]'); await b.tap('[data-route]');
  for (const p of [a, b]) await p.waitForFunction(() => [0, 1].every(i => GAME.sim.units.some(u => u.p === i && u.t === 'trader' && u.ord?.q === 1 - i)));
  await a.evaluate(() => GAME.setSpeed(1));
  await b.waitForFunction(() => document.querySelector('[data-traders]').textContent.includes('1 yours, 1 theirs'));
  for (const p of [a, b]) await p.waitForFunction(() => document.querySelector('.realm-goals').innerText.includes('Renown: ' + Math.floor(GAME.sim.peace.fame[GAME.sim.me])));
  await shot(a, 'desk'); await shot(b, 'phone');
  await b.setViewportSize({ width: 320, height: 568 });
  assert.ok(await b.evaluate(() => document.querySelector('#dialog').scrollWidth <= document.querySelector('#dialog').clientWidth + 1));
  await shot(b, 'small'); assert.equal(await b.evaluate(() => NET.core.fixes), 0);
  assert.deepEqual(errors, []);
  console.log('ok   Two trader orders target the human towns, both screens agree and the small screen fits');
})().catch(e => { console.error(e.stack, errors); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); srv.kill(); });
