// node test/view/towns.js [desk|phone] [out]  Add LIVE=1 to have a second browser join through the real link.
const { chromium } = require('playwright'), path = require('path'), cp = require('child_process'), fs = require('node:fs'), assert = require('node:assert/strict');
const phone = process.argv[2] === 'phone', out = process.argv[3], live = process.env.LIVE === '1';
const port = 7400 + process.pid % 700, home = 'http://127.0.0.1:' + port + '/index.html';
const srv = cp.spawn(process.execPath, [path.join(__dirname, '../serve.js'), String(port)]);
let browser;
(async () => {
  const errors = [], hit = (p, q) => phone ? p.tap(q) : p.click(q), shot = (p, n) => out && p.screenshot({ path: out + '-' + n + '.png' });
  const open = async url => {
    const p = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 768 } });
    if (!live) await p.route('https://**', r => r.abort());
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url); await p.waitForFunction(() => window.GAME && GAME.demo); return p;
  };
  const quit = async (p, shared) => {
    if (!await p.evaluate(() => NET.resting)) await hit(p, '#b-menu');
    await hit(p, shared ? '[data-a=leave]' : '[data-a=doquit]'); await p.waitForFunction(() => GAME.demo);
  };
  const backup = async (p, q) => {
    const [download] = await Promise.all([p.waitForEvent('download'), hit(p, q)]);
    assert.match(download.suggestedFilename(), / - shared\.json$/);
    const file = fs.readFileSync(await download.path()), j = JSON.parse(file);
    assert.deepEqual(Object.keys(j.net.room), ['code']); assert.equal(j.net.room.code, code);
    return { name: download.suggestedFilename(), mimeType: 'application/json', buffer: file };
  };
  const both = async (a, b, town, other = 'Rosewood') => {
    for (const [p, seat, mine, theirs] of [[a, 0, town, other], [b, 1, other, town]]) {
      await p.waitForFunction(() => NET.state === 'playing' && !GAME.demo && !UI.dialog);
      assert.deepEqual(await p.evaluate(() => [GAME.sim.me, GAME.townName(), GAME.townName(1 - GAME.sim.me), ...GAME.sim.players.slice(0, 2).map(q => q.name)]), [seat, mine, theirs, 'Ash', 'Wren']);
      await hit(p, '.rn'); assert.equal(await p.textContent('#dialog h2'), mine); assert.ok((await p.innerText('#dialog')).includes(theirs));
      await shot(p, 'realm-' + seat); await hit(p, '#dialog .dx');
    }
  };
  browser = await chromium.launch();
  const a = await open(home), world = code => a.evaluate(c => localStorage.getItem('hearth-and-banner-shared-' + c), code);
  await hit(a, '#t-friend'); await a.fill('#f-name', 'Ash'); await a.fill('#f-town', 'Moreton & Co'); await hit(a, '#dialog [data-go]');
  const code = await a.evaluate(() => NET.room.code);
  let b;
  if (live) {
    await a.waitForFunction(() => NET.state === 'waiting'); b = await open(await a.inputValue('.lnk input'));
    await b.fill('#f-name', 'Wren'); await b.fill('#f-town', 'Rosewood'); await hit(b, '#dialog .folk label:nth-child(4)'); await hit(b, '#dialog [data-go]');
    await both(a, b, 'Moreton & Co'); assert.equal(await b.evaluate(() => GAME.sim.players[1].people), 'eshar');
  } else await hit(a, '[data-solo]');
  await a.waitForFunction(() => GAME.shared().length === 1);
  const edit = '#age .town-edit', field = '#new-town';
  await hit(a, edit); assert.equal(await a.inputValue(field), 'Moreton & Co');
  await a.fill(field, '    '); await hit(a, '#dialog [type=submit]');
  assert.ok(await a.isVisible(field)); await a.press(field, 'Escape');
  assert.equal(await a.evaluate(() => GAME.townName()), 'Moreton & Co');
  await hit(a, '#b-menu'); await hit(a, '#dialog .town-edit'); await hit(a, '#dialog [data-suggest]');
  assert.notEqual(await a.inputValue(field), 'Moreton & Co'); await hit(a, '[data-cancel]');
  assert.equal(await a.evaluate(() => UI.dialog), 'pause'); await hit(a, '.dx');
  await a.keyboard.press('h'); await hit(a, '[aria-label^="Train villager"]');
  await (b || a).waitForFunction(() => GAME.sim.blds.some(q => q.p === 0 && q.t === 'tc' && q.queue.length));
  await quit(a, true); if (b) { await b.waitForFunction(() => NET.resting); await quit(b, true); }
  const before = await world(code);
  assert.equal(JSON.parse(before).net.town, 'Moreton & Co');
  // The two new games even have the same name. One has no orders yet.
  for (let i = 0; i < 2; i++) {
    await hit(a, '#t-new'); assert.equal(await a.inputValue('#town-name'), '');
    await hit(a, '#board [data-suggest]'); const name = await a.inputValue('#town-name'); assert.ok(name);
    await hit(a, '#board [data-suggest]'); assert.notEqual(await a.inputValue('#town-name'), name);
    await a.fill('#town-name', '  Otter’s   <End>  '); await hit(a, '#board .start');
    await a.waitForFunction(() => !GAME.demo && document.querySelector('#age span').textContent === 'Otter’s <End>');
    if (!i) { await a.keyboard.press('h'); await hit(a, '[aria-label^="Train villager"]'); }
    await quit(a);
  }
  await a.reload(); await a.waitForFunction(() => window.GAME && GAME.demo);
  const towns = await a.evaluate(() => GAME.towns());
  assert.deepEqual(towns.map(t => t.name), ['Otter’s <End>', 'Otter’s <End>']); assert.notEqual(towns[0].id, towns[1].id);
  assert.ok(await world(code) === before, 'Solo play must leave the shared save untouched');
  console.log('ok   Two independent solo towns, shared save unchanged');
  await hit(a, '#t-towns'); assert.equal(await a.locator('.solo li').count(), 2); assert.equal(await a.locator('.shared li').count(), 1);
  // Rename the older of two identically named towns without moving its last saved moment.
  const read = id => a.evaluate(k => localStorage.getItem('hearth-and-banner-town-' + k), id);
  const twin = await read(towns[0].id), previous = JSON.parse(await read(towns[1].id));
  await hit(a, '.solo li:last-child [data-open]'); await hit(a, edit);
  assert.equal(await a.inputValue(field), 'Otter’s <End>');
  await a.fill(field, '  Fox   & <Fern>  '); await hit(a, '#dialog [type=submit]');
  assert.equal(await a.textContent(edit), 'Fox & <Fern>'); assert.equal(await a.evaluate(() => GAME.paused), false);
  assert.deepEqual(JSON.parse(await read(towns[1].id)), { ...previous, name: 'Fox & <Fern>' });
  assert.equal(await read(towns[0].id), twin);
  await a.keyboard.press('h'); assert.equal(await a.textContent('#one .town-edit'), 'Fox & <Fern>');
  await hit(a, '#one .town-edit'); await a.fill(field, 'Discard this'); await a.press(field, 'Escape');
  await hit(a, '.rn'); await hit(a, '#dialog .town-edit'); await hit(a, '[data-cancel]');
  assert.equal(await a.evaluate(() => UI.dialog), 'realm'); await hit(a, '.dx');
  await hit(a, '#b-menu'); await hit(a, '#dialog .town-edit'); await a.fill(field, 'Fern Crossing'); await a.press(field, 'Enter');
  assert.deepEqual(await a.evaluate(() => [UI.dialog, GAME.paused, GAME.townName()]), ['pause', true, 'Fern Crossing']);
  await hit(a, '[data-a=doquit]'); await a.reload(); await a.waitForFunction(() => window.GAME && GAME.demo);
  assert.equal(await a.textContent('#t-cont b'), 'Continue Fern Crossing'); await hit(a, '#t-towns');
  assert.equal(await read(towns[0].id), twin); assert.equal(JSON.parse(await read(towns[1].id)).name, 'Fern Crossing');
  assert.equal(await world(code), before);
  console.log('ok   The pencil changed only the open solo town, kept the previous save point and returned to the right window');
  await hit(a, '.solo [data-name]'); await a.fill('.rename input', 'Lantern Quay'); await a.press('.rename input', 'Enter');
  await hit(a, '.shared [data-name]'); await a.fill('.rename input', 'Willow <b>'); await hit(a, '.rename button');
  const renamed = JSON.parse(before); renamed.net.town = 'Willow <b>';
  assert.ok(await world(code) === JSON.stringify(renamed), 'Renaming must preserve the link, seat, date and world');
  assert.equal(await a.textContent('#t-cont b'), 'Continue Lantern Quay'); assert.equal(await a.textContent('#t-shared b'), 'Reopen Willow <b>');
  if (b) assert.ok((await a.innerText('.shared')).includes('Wren of Rosewood'));
  await shot(a, 'towns'); await hit(a, '.solo li:last-child [data-open]');
  assert.equal(await a.evaluate(() => GAME.townName()), 'Otter’s <End>'); await quit(a);
  const solo = () => a.evaluate(() => GAME.towns().map(t => GAME.townFile(t.id)).join()), kept = await solo();
  console.log('ok   Rename and reopen from the title, markup shown as text');
  // Add a second shared world, then return to the older one from the list.
  await hit(a, '#t-friend'); await a.fill('#f-town', 'Moreton'); await hit(a, '#dialog [data-go]'); await hit(a, '[data-solo]');
  await a.waitForFunction(() => GAME.shared().length === 2); await quit(a, true);
  await a.reload(); await a.waitForFunction(() => window.GAME && GAME.demo); await shot(a, 'title');
  if (b) {
    await b.reload(); await hit(b, '#t-shared'); await b.waitForFunction(() => NET.state === 'waiting' && NET.resting);
    assert.equal(await b.evaluate(() => GAME.sim.me), 1);
  }
  await hit(a, '#t-towns'); await shot(a, 'all'); await hit(a, '.shared li:last-child [data-open]');
  if (b) {
    await both(a, b, 'Willow <b>'); assert.equal(await a.evaluate(() => NET.role), 'guest');
    assert.equal(await b.evaluate(() => GAME.shared()[0].friendTown), 'Willow <b>');
    console.log('ok   First guest reopened as host, both kept their own town and saw the rename');
  } else {
    await a.waitForFunction(() => NET.resting); assert.equal(await a.evaluate(() => GAME.townName()), 'Willow <b>');
    await hit(a, '[data-alone]');
  }
  assert.equal(await a.evaluate(() => NET.room.code), code);
  assert.ok(await a.evaluate(() => GAME.sim.blds.some(q => q.p === 0 && q.t === 'tc' && q.queue.length) || GAME.sim.units.filter(u => u.p === 0 && u.t === 'villager').length > 4));
  // After switching hosts, rename both towns without leaving. The other screen may already be open.
  if (b) { await hit(b, '.rn'); await b.fill('.sayf input', 'See you by the bridge'); }
  const tick = await a.evaluate(() => GAME.sim.tick);
  await hit(a, edit); await a.waitForFunction(t => GAME.sim.tick > t, tick); await shot(a, 'rename');
  await a.fill(field, '  Lily  & <Bay> '); await a.press(field, 'Enter');
  assert.equal(await a.textContent(edit), 'Lily & <Bay>');
  assert.equal(JSON.parse(await world(code)).net.town, 'Lily & <Bay>');
  await a.keyboard.press('h'); await hit(a, '#one .town-edit'); assert.equal(await a.inputValue(field), 'Lily & <Bay>'); await hit(a, '.dx');
  if (b) {
    await b.waitForFunction(() => document.querySelector('.fr .other b').textContent === 'Ash of Lily & <Bay>');
    assert.equal(await b.inputValue('.sayf input'), 'See you by the bridge');
    await hit(a, '#b-menu'); await hit(b, '#dialog .town-edit');
    await b.fill(field, 'Rowan Hill'); await hit(b, '#dialog [type=submit]');
    assert.equal(await b.inputValue('.sayf input'), 'See you by the bridge');
    await a.waitForFunction(() => document.querySelector('#dialog .lead').textContent === 'Playing with Wren of Rowan Hill');
    for (const [p, mine, theirs, seat] of [[a, 'Lily & <Bay>', 'Rowan Hill', 0], [b, 'Rowan Hill', 'Lily & <Bay>', 1]]) {
      assert.deepEqual(await p.evaluate(() => {
        const n = JSON.parse(localStorage.getItem('hearth-and-banner-shared-' + NET.room.code)).net;
        return [NET.state, n.room.code, n.me, n.town, n.friendTown, ...GAME.sim.players.slice(0, 2).map(q => q.name)];
      }), ['playing', code, seat, mine, theirs, 'Ash', 'Wren']);
      await hit(p, '#dialog .dx');
    }
    assert.equal(await a.evaluate(() => NET.core.fixes), 0);
  }
  console.log('ok   Renamed during play, keeping the same link, progress and player names');
  await quit(a, true); if (b) await quit(b, true);
  assert.ok(await solo() === kept, 'Reopening a shared world must leave both solo saves untouched');
  assert.equal(await a.evaluate(() => GAME.shared().length), 2);
  console.log('ok   Reopened the older shared world with its progress, both solo saves unchanged');
  // Restoring to a browser that already has this link must never silently replace the original.
  const owner = live && phone ? b : a;
  await hit(owner, '#t-towns');
  const file = await backup(owner, '.shared [data-copy]'), j = JSON.parse(file.buffer);
  assert.equal(j.net.me, owner === a ? 0 : 1);
  const here = () => owner.evaluate(c => localStorage.getItem('hearth-and-banner-shared-' + c), code);
  const original = await here(), input = '#dialog input[type=file]';
  assert.ok(await owner.evaluate(text => {
    const bad = [q => q.net.me = 2, q => q.net.room.code = ' ', q => q.net.past = [['abc', 0, -1, 0]], q => q.net.past = [['abc', 1, q.sim.tick + 1, 0]],
      q => delete q.net, q => delete q.sim.tick, q => delete q.sim.fogs[1], q => q.sim.players[1].human = false, q => q.sim.players[0].color = 'bad'];
    return bad.every(change => { const q = JSON.parse(text); change(q); return typeof GAME.addTown(JSON.stringify(q)) === 'string'; });
  }, file.buffer.toString()), 'Malformed backups must be refused');
  assert.ok(await here() === original);
  await owner.setInputFiles(input, file); await hit(owner, '[data-separate]');
  assert.equal(await owner.evaluate(() => GAME.shared().length), owner === a ? 3 : 2);
  assert.notEqual(await owner.evaluate(() => GAME.shared()[0].code), code);
  assert.ok(await here() === original); await hit(owner, '.dx');
  console.log('ok   A shared backup can be restored as a separate world with its own link');
  if (live) {
    // Both copies are gone. Only one player kept a file. The other has only the invite.
    await a.context().close(); await b.context().close();
    const host = await open(home); await hit(host, '#t-towns'); await host.setInputFiles(input, file);
    await hit(host, '.shared [data-open]'); await host.waitForFunction(() => NET.state === 'waiting' && NET.resting);
    assert.deepEqual(await host.evaluate(() => [GAME.sim.me, GAME.sim.seed, GAME.sim.tick]), [j.net.me, j.sim.seed, j.sim.tick]);
    const url = await host.inputValue('.lnk input'); assert.ok(url.endsWith('#join=' + code));
    const guest = await open(url); await hit(guest, '#dialog [data-go]');
    await both(owner === a ? host : guest, owner === a ? guest : host, 'Lily & <Bay>', 'Rowan Hill');
    assert.equal(await guest.evaluate(() => GAME.sim.players[1].people), 'eshar');
    assert.equal(await guest.evaluate(() => GAME.shared().length), 1);
    const food = await host.evaluate(() => GAME.sim.players[1 - GAME.sim.me].res.f);
    await guest.keyboard.press('h'); await hit(guest, '[aria-label^="Train villager"]');
    await host.waitForFunction(before => GAME.sim.players[1 - GAME.sim.me].res.f < before, food);
    await hit(guest, '#b-menu'); const other = await backup(guest, '[data-a=file]');
    assert.equal(JSON.parse(other.buffer).net.me, 1 - j.net.me);
    assert.equal(await guest.evaluate(() => NET.core.fixes), 0);
    console.log('ok   One file restored both towns, names, people and orders in two fresh browsers');
  }
  if (!live) {
    // A save from before towns had names. Keep the last good copy when the browser runs out of room.
    const old = await a.evaluate(c => {
      const k = 'hearth-and-banner-shared-' + c, j = JSON.parse(localStorage.getItem(k));
      delete j.net.town; delete j.net.friendTown; localStorage.setItem(k, JSON.stringify(j));
      window.write = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
      return localStorage.getItem(k);
    }, code);
    await hit(a, '#t-towns'); await hit(a, '.shared li:nth-child(2) [data-open]'); await a.waitForFunction(() => NET.resting);
    assert.ok(await a.evaluate(() => GAME.townName() && GAME.save() === 'full')); await quit(a, true);
    assert.ok(await world(code) === old); assert.ok((await a.innerText('#t-shared')).includes('On this page only'));
    assert.ok(await a.evaluate(text => {
      const r = GAME.addTown(text, true), w = GAME.shared()[0]; if (r !== 'full' || !w.loose || !GAME.worldFile(w.code)) return false;
      GAME.dropShared(w.code); return true;
    }, file.buffer.toString()), 'A backup can be opened and downloaded again even with storage blocked');
    await hit(a, '#t-towns'); await hit(a, '.shared [data-name]'); await a.fill('.rename input', 'Rowan Bay'); await hit(a, '.rename button');
    await a.evaluate(() => { Storage.prototype.setItem = window.write; });
    await hit(a, '.shared [data-open]'); await a.waitForFunction(() => NET.resting); await quit(a, true);
    await a.reload(); await a.waitForFunction(() => window.GAME && GAME.demo);
    assert.deepEqual(await a.evaluate(() => GAME.shared().map(w => [w.town, w.loose])), [['Rowan Bay', false], ['Lily & <Bay>', false], ['Moreton', false]]);
    assert.ok(await solo() === kept);
    console.log('ok   Older shared save named and recovered after storage filled up');
  }
  assert.deepEqual(errors, []);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); srv.kill(); });
