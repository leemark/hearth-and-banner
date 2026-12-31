// node test/view/council.js [out]. LIVE=1 joins over PeerJS. BEFORE=/path/to/old/checkout runs the upgrade in place.
// WORLD can point to a plain Sim.toJSON test fixture made with that checkout. Only use generated worlds.
const { chromium } = require('playwright'), fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..'), before = path.resolve(process.env.BEFORE || root), live = process.env.LIVE === '1', out = process.argv[2];
const port = 8600 + process.pid % 500, home = 'http://127.0.0.1:' + port + '/index.html';
const serve = (dir, n) => cp.spawn(process.execPath, [path.join(dir, 'test/serve.js'), String(n)]);
const srv = serve(root, port), earlier = before !== root && serve(before, port + 1);
function fixture() {
  if (process.env.WORLD) return JSON.parse(fs.readFileSync(process.env.WORLD));
  const SIM = require(path.join(before, 'js/sim.js')), P = require(path.join(before, 'js/peace.js'));
  const s = new SIM.Sim({ seed: 42, size: 'small', map: 'green', mode: 'peace', players: [
    { name: 'Aubrey', people: 'thornwick' }, { name: 'Ash', human: true, people: 'eshar' }, { name: 'Lady Ysolde', level: 'normal', people: 'karhold' }] });
  for (let i = 0; i < 1200; i++) s.step();
  for (const p of [0, 1]) {
    const t = s.starts[p], player = s.players[p]; player.age = 6; P.of(s, p).met[1 - p] = 1;
    for (const r in player.res) player.res[r] += 4000;
    put: for (let x = t.x - 5; x <= t.x + 5; x++) for (let y = t.y - 5; y <= t.y + 5; y++)
      if (s.canPlace(p, 'market', x, y)) { s.addBld('market', p, x, y, true); break put; }
    assert(s.own(p, 'market', true));
  }
  return JSON.parse(JSON.stringify(s));
}
const problem = [], desk = { viewport: { width: 1366, height: 768 } }, phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
let browser;
(async () => {
  browser = await chromium.launch();
  const open = async (url, size, old) => {
    const p = await browser.newPage(size); p.setDefaultTimeout(60000);
    if (!live) await p.route('https://**', r => r.abort());
    if (old && earlier) await p.route('http://127.0.0.1:' + port + '/**', r => r.continue({ url: r.request().url().replace(':' + port + '/', ':' + (port + 1) + '/') }));
    p.on('pageerror', e => { console.error(e); problem.push(e.message); });
    await p.goto(url, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.GAME && GAME.demo); return p;
  };
  const shot = (p, n) => out && p.screenshot({ path: out + '-' + n + '.png' });
  const a = await open(home, desk, true), j = fixture();
  assert(!j.peace.council); await a.click('#t-friend'); await a.fill('#f-name', 'Aubrey'); await a.fill('#f-town', 'Linden & Lake');
  await a.click('#dialog label:has([name=extra][value="1"])'); await a.click('[data-go]');
  const code = await a.evaluate(() => NET.room.code), play = p => p.waitForFunction(() => NET.state === 'playing' && !GAME.demo && !UI.dialog);
  let b;
  if (live) {
    await a.waitForFunction(() => NET.state === 'waiting'); b = await open(await a.inputValue('.lnk input'), phone, true);
    await b.fill('#f-name', 'Ash'); await b.fill('#f-town', 'Juniper Vale'); await b.tap('[data-go]'); await Promise.all([play(a), play(b)]);
  } else await a.click('[data-solo]');
  await a.waitForFunction(() => !GAME.demo && NET.active);
  await a.evaluate(data => {
    GAME.pause(true, true); const H = NET.core; H.sim.adopt(data); NET.friend = 'Ash'; NET.friendTown = 'Juniper Vale';
    H.stretch(2); H.past.at(-1)[2] = data.tick; if (H.live) H.world(performance.now());
    VIEW.setSim(GAME.sim); VIEW.centerOn(...GAME.sim.mid(PEACE.town(GAME.sim, 0)));
  }, j);
  const both = live ? [a, b] : [a], each = fn => Promise.all(both.map(fn));
  await each(p => p.waitForFunction(t => GAME.paused && GAME.sim.tick === t, j.tick));
  const files = await each(p => p.evaluate(() => GAME.worldFile()));
  for (const [i, text] of files.entries()) {
    const f = JSON.parse(text); assert.equal(f.v, 1); assert.equal(f.net.me, i); assert.equal(f.net.room.code, code);
    assert.equal(f.sim.blds.length, j.blds.length); assert(!f.sim.peace.council);
  }
  await each(p => p.evaluate(() => GAME.quit()));
  await each(async p => {
    if (earlier) await p.unroute('http://127.0.0.1:' + port + '/**');
    await p.goto(home); await p.waitForFunction(() => window.GAME && GAME.demo && window.COUNCIL_UI);
    assert.equal(await p.evaluate(() => GAME.shared()[0].code), code);
  });
  const owner = b || a;
  await owner.locator('#t-shared').click();
  await owner.waitForFunction(() => NET.resting);
  assert.deepEqual(await owner.evaluate(() => {
    const s = GAME.sim; return [s.tick, s.seed, s.blds.map(x => x.id), s.units.map(x => x.id), s.players.map(p => p.res), s.peace.f, s.peace.won, s.peace.council || null];
  }), [j.tick, j.seed, j.blds.map(x => x.id), j.units.map(x => x.id), j.players.map(p => p.res), j.peace.f, j.peace.won, null]);
  console.log('ok   Reopened existing v1 world before play', j.tick / 1200, 'min,', j.blds.length, 'buildings. Original link, people, achievements, friendships and stores.');
  if (live) {
    await b.waitForFunction(() => NET.state === 'waiting');
    if (earlier && process.env.CHECK_VERSION === '1') {
      const stale = await open(await b.inputValue('.lnk input'), desk, true);
      await stale.click('[data-go]'); await stale.waitForFunction(() => NET.why === 'ver');
      assert.equal(await b.evaluate(() => GAME.sim.tick), j.tick); await stale.context().close();
      console.log('ok   Previous rules refused, original save still at the same tick');
    }
    await a.click('#t-shared'); await Promise.all([play(b), play(a)]);
    assert.deepEqual(await each(p => p.evaluate(() => [GAME.sim.me, GAME.townName(), NET.role])), [[0, 'Linden & Lake', 'guest'], [1, 'Juniper Vale', 'host']]);
  } else await a.click('[data-alone]');
  await owner.evaluate(() => GAME.pause(true, true)); await each(p => p.waitForFunction(() => GAME.paused));
  const allTheSame = async () => {
    if (live) {
      await a.waitForFunction(() => NET.core.lag === 0);
      const [x, y] = await each(p => p.evaluate(() => [GAME.sim.tick, GAME.sim.hash(), GAME.sim.peace.council]));
      assert.deepEqual(x, y); assert.equal(await a.evaluate(() => NET.core.fixes), 0);
    }
  };
  const turned = () => both.map((_, i) => j.blds.find(b => b.p === i && b.t === 'tc').id);
  await each(p => p.keyboard.press('h'));
  const turn = '#grid [aria-label="Turn building"]';
  await a.click(turn); if (b) await b.tap(turn);
  await each(p => p.waitForFunction(ids => ids.every(i => GAME.sim.ents.get(i).flip), turned()));
  await allTheSame(); console.log('ok   Turned the existing town centres on pause');
  await a.click('#realm .wc-enter');
  if (b) { await b.tap('#b-menu'); await b.tap('[data-a=council]'); }
  await each(async (p, i) => {
    await p.waitForSelector('[data-do=propose]'); assert.match(await p.innerText('.wc-names'), /Linden & Lake/);
    await shot(p, 'plans-' + i);
    for (const tab of ['works', 'fields', 'festivals', 'trade', 'plans']) {
      await p.locator('[data-tab=' + tab + ']').click();
      assert(await p.evaluate(() => {
        const d = document.getElementById('dialog'), x = d.querySelector('.wc-main');
        return d.scrollWidth <= d.clientWidth && x.scrollWidth <= x.clientWidth && x.clientHeight > 200;
      }), tab + ' fits');
    }
  });
  const answer = async (q, o) => {
    if (b) await b.tap(q); else assert.equal(await a.evaluate(o => GAME.sim.cmd(1, { c: 'council', ...o }), o), true);
  };
  for (let i = 0; i < 30 && !await a.locator('[data-item=circuit]').count(); i++) {
    const round = await a.evaluate(() => COUNCIL.state(GAME.sim).round); await a.click('[data-do=more]');
    await a.waitForFunction(r => COUNCIL.state(GAME.sim).round > r, round);
  }
  await a.click('[data-do=propose][data-item=circuit]'); await a.waitForSelector('[data-do=decline]');
  const plan = await a.evaluate(() => { const W = GAME.sim.peace.council; return { key: W.plan.key, round: W.round }; });
  await answer('[data-do=agree]', { a: 'agree', ...plan }); await each(p => p.waitForSelector('[data-do=leave]'));
  await allTheSame(); console.log('ok   Two votes on the paused tick');
  await each(p => p.click('[data-tab=works]')); await a.click('[data-do=fund][data-item=glass]'); await a.click('[data-do=staff][data-item=glass]');
  await answer('[data-do=fund][data-item=glass]', { a: 'fund', id: 'glass', stage: 0 });
  await answer('[data-do=staff][data-item=glass]', { a: 'staff', id: 'glass', stage: 0 });
  await each(p => p.waitForFunction(() => [0, 1].every(q => COUNCIL.crew(GAME.sim, q, 'glass').length)));
  await each(p => p.click('[data-tab=fields]')); await a.click('[data-do=staff][data-item=w]');
  await a.waitForFunction(() => COUNCIL.crew(GAME.sim, 0, 'w').length);
  await each(p => p.click('[data-tab=trade]')); await a.selectOption('[data-draft=give]', '50'); await a.selectOption('[data-draft=limit]', '0');
  if (b) {
    await b.fill('.sayf input', 'Ready to trade?'); await b.tap('.sayf button'); await a.waitForFunction(() => document.querySelector('.wc-notice').textContent.includes('Ready to trade?'));
    assert.equal(await a.inputValue('[data-draft=give]'), '50');
  }
  await a.click('[data-do=offer]'); await a.waitForFunction(() => !!GAME.sim.peace.council.deal);
  await answer('[data-do=accept]', { a: 'accept', serial: 1 }); await each(p => p.waitForSelector('[data-do=hold]'));
  await each(p => p.click('[data-tab=festivals]')); await a.click('[data-do=host][data-item=harvest]');
  await answer('[data-do=host][data-item=lanterns]', { a: 'host', id: 'lanterns' });
  await each(p => p.waitForFunction(() => GAME.sim.peace.council.won === 1 && COUNCIL.tourism(GAME.sim, GAME.sim.me).joint));
  await allTheSame(); await each((p, i) => shot(p, 'festivals-' + i));
  console.log('ok   Both crews, a worker, a signed trade, two festivals, one finished plan and two free festivals');
  const saved = await owner.evaluate(() => GAME.worldFile()), fresh = JSON.parse(saved);
  assert(fresh.sim.peace.council.towns.every(t => t.passes === 1)); assert.equal(fresh.sim.peace.council.deal.give, 50);
  if (b) {
    await a.evaluate(() => GAME.save()); await a.reload({ waitUntil: 'domcontentloaded' });
    await a.waitForFunction(() => window.GAME && (NET.active || GAME.demo));
    if (await a.evaluate(() => GAME.demo)) await a.click('#t-shared');
    await Promise.all([play(a), b.waitForFunction(() => NET.state === 'playing' && NET.core.live)]);
    await allTheSame(); assert(await a.evaluate(ids => ids.every(i => GAME.sim.ents.get(i).flip), turned()));
    console.log('ok   Reconnected with active work, building directions and the same ledger');
  }
  await owner.evaluate(() => { GAME.setSpeed(3); GAME.pause(false, true); });
  await each(p => p.waitForFunction(() => GAME.sim.peace.council.towns.every(t => t.visitors > 0) && GAME.sim.peace.council.towns[0].stock.w > 0, null, { timeout: 120000 }));
  await owner.evaluate(() => GAME.pause(true, true)); await each(p => p.waitForFunction(() => GAME.paused)); await allTheSame();
  await each(p => p.context().close());
  for (const [i, text] of [files[0], saved].entries()) {
    const host = await open(home, desk); await host.click('#t-towns');
    await host.setInputFiles('#dialog input[type=file]', { name: 'Town.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await host.click('.shared [data-open]'); await host.waitForFunction(() => NET.resting);
    const f = JSON.parse(text);
    assert.deepEqual(await host.evaluate(ids => ids.map(id => !!GAME.sim.ents.get(id).flip), turned()), turned().map(() => !!i));
    assert.deepEqual(await host.evaluate(() => [GAME.sim.tick, GAME.sim.me, NET.room.code, GAME.sim.peace.council || null]), [f.sim.tick, f.net.me, code, f.sim.peace.council || null]);
    if (live && i) {
      await host.waitForFunction(() => NET.state === 'waiting');
      const freshSeat = await open(await host.inputValue('.lnk input'), phone); await freshSeat.tap('[data-go]');
      await Promise.all([play(host), play(freshSeat)]);
      assert(await freshSeat.evaluate(ids => ids.every(i => GAME.sim.ents.get(i).flip), turned()));
      assert.deepEqual(await freshSeat.evaluate(() => [GAME.sim.me, GAME.townName(), GAME.townName(1), GAME.sim.peace.council.won, NET.core.fixes]), [0, 'Linden & Lake', 'Juniper Vale', 1, 0]);
      await freshSeat.context().close();
    }
    await host.context().close();
  }
  assert.deepEqual(problem, []); console.log('ok   Old and new backups, restored from a single file' + (live ? ' and rejoined from a blank browser' : ''));
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); srv.kill(); if (earlier) earlier.kill(); });
