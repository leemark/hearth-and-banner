// file://.../test/view/index.html#scene,map,seed   scenes: town battle fog place input perf
const [scene = 'town', map = 'green', seed = '7'] = location.hash.slice(1).split(',');
const L = t => { document.getElementById('log').textContent += t + '\n'; };
const s = new SIM.Sim({ map, size: 'small', seed: +seed, rich: true, revealed: scene !== 'fog' && scene !== 'input', players: [{ people: 'sunmere', level: scene === 'input' ? null : 'hard', name: 'A' }, { people: 'karhold', level: 'hard', name: 'B' }] });
window.UI = { toast: t => L('toast ' + t), key: () => false };
VIEW.init(document.getElementById('view'), document.getElementById('mini')); VIEW.setSim(s);
let now = 1000, al = 1;
const flush = () => { const e = s.ev; s.ev = []; e.forEach(VIEW.event); };
const step = n => { for (let i = 0; i < n; i++) { s.step(); if (n - i < 300) flush(); else s.ev = []; } };
const draw = n => { for (let i = 0; i < n; i++) { now += 16.7; if (i % 3 === 0) { s.step(); flush(); } al = (i % 3) / 3; VIEW.draw(al, now, s); } };
const st = s.starts[0], add = (t, p, x, y) => s.addUnit(t, p, x, y);
VIEW.centerOn(st.x + 2, st.y + 2);
const mev = (type, x, y, o = {}) => document.getElementById('view').dispatchEvent(new PointerEvent(type, Object.assign({ clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0 }, o)));
const click = (x, y, o) => { mev('pointermove', x, y, o); mev('pointerdown', x, y, o); mev('pointerup', x, y, o); draw(2); };
const at = e => VIEW.toScreen(e.x + (e.sz || 0) / 2, e.y + (e.sz || 0) / 2);
const D0 = (t, b) => (b ? DATA.BUILDINGS : DATA.UNITS)[t];
const T = (n, ok) => L((ok ? 'ok   ' : 'FAIL ') + n);
try {
  if (scene === 'town' || scene === 'fog') { step(+(location.hash.split(',')[3] || 9000)); VIEW.cam.z = 1.1; draw(90); VIEW.select(s.units.filter(u => u.p === 0).slice(0, 6).map(u => u.id).concat(s.blds.filter(b => b.p === 0 && b.t === 'tc').map(b => b.id))); draw(60); }
  if (scene === 'battle') {
    const x = st.x + 9, y = st.y + 6; VIEW.centerOn(x, y); VIEW.cam.z = 1.3;
    ['footman', 'spearman', 'archer', 'skirmisher', 'knight', 'scout', 'guard', 'catapult', 'ram'].forEach((t, i) => { for (let k = 0; k < 3; k++) { add(t, 0, x - 3 - k, y - 4 + i); add(t, 1, x + 3 + k, y - 4 + i); } });
    s.cmd(0, { c: 'amove', ids: s.units.filter(u => u.p === 0 && u.t !== 'villager').map(u => u.id), x: x + 4, y }); s.cmd(1, { c: 'amove', ids: s.units.filter(u => u.p === 1 && u.t !== 'villager').map(u => u.id), x: x - 4, y });
    draw(260);
  }
  if (scene === 'place') { step(9000); s.revealed = true; VIEW.cam.z = 1.2; draw(60); for (const b of s.blds) if (b.p === 0 && b.sz > 2) { b.hp *= .3; } VIEW.setMode({ m: 'place', t: 'wall' }); mev('pointermove', 300, 200); mev('pointerdown', 300, 200); mev('pointermove', 700, 330); draw(90); }
  if (scene === 'fire') { step(9000); for (const b of s.blds) { if (b.p === 0 && b.sz > 1) b.hp *= .1 + (b.id % 5) * .1; } VIEW.cam.z = 1.5; draw(20); s.players[0].res.s = s.players[0].res.w = 5000; const tc = s.blds[0]; for (let i = 0; i < 9; i++) for (const [x, y, t] of [[tc.x - 3 + i, tc.y + 9, i === 4 ? 'gate' : 'wall'], [tc.x + 6, tc.y + 1 + i, 'palisade']]) if (s.canPlace(0, t, x, y)) { s.cmd(0, { c: 'build', ids: [], t, x, y }); const b = s.blds[s.blds.length - 1]; b.done = true; b.prog = 1; b.hp = 9999; } VIEW.setMode({ m: 'place', t: 'castle' }); mev('pointermove', 900, 250); draw(120); }
  if (scene === 'perf') {
    VIEW.cam.z = .8; const x = s.W / 2, y = s.W / 2; for (let i = 0; i < 300; i++) add(['footman', 'archer', 'knight', 'villager'][i % 4], i & 1, x + (i % 20) * .6 - 6, y + (i / 20 | 0) * .6 - 5); VIEW.centerOn(x, y); draw(40);
    const c = document.getElementById('view').getContext('2d'), t = performance.now(); for (let i = 0; i < 60; i++) { now += 16.7; VIEW.draw(.5, now, s); } L('js only ' + ((performance.now() - t) / 60).toFixed(2)); c.getImageData(0, 0, 1, 1); L('frame ms ' + ((performance.now() - t) / 60).toFixed(2) + ' ' + JSON.stringify(VIEW.stats()));
  }
  if (scene === 'input') {
    draw(40); const v = s.units.filter(u => u.p === 0 && u.t === 'villager'), sc = s.units.find(u => u.p === 0 && u.t !== 'villager'), tc = s.blds.find(b => b.p === 0);
    let p = at(v[0]); click(p.x, p.y - 12); T('click villager', VIEW.sel.length === 1 && s.ents.get(VIEW.sel[0]).t === 'villager');
    draw(30); p = at(s.ents.get(VIEW.sel[0])); click(p.x, p.y - 12, { ctrlKey: true }); T('ctrl click all villagers ' + VIEW.sel.length, VIEW.sel.length === v.length);
    const n = s.nodes.filter(n => n.t === "tree" && s.fog[n.y * s.W + n.x]).sort((a, b) => Math.hypot(a.x - tc.x, a.y - tc.y) - Math.hypot(b.x - tc.x, b.y - tc.y))[0]; VIEW.centerOn(n.x, n.y); draw(3);
    p = at({ x: n.x + .5, y: n.y + .5 }); mev('pointerdown', p.x, p.y - 8, { button: 2 }); draw(3); T('gather order ' + (v[0].ord && v[0].ord.t) + ' sel ' + VIEW.sel.length + ' pick ' + JSON.stringify(VIEW.pick(p.x, p.y - 8)), v.some(u => u.ord && u.ord.t === 'gather'));
    VIEW.centerOn(tc.x + 2, tc.y + 2); draw(3); p = at(tc); click(p.x, p.y - 20); T('click tc', VIEW.sel[0] === tc.id);
    mev('pointerdown', p.x + 220, p.y + 60, { button: 2 }); draw(2); T('rally', !!tc.rally);
    mev('pointermove', 5, 5); mev('pointerdown', 5, 5); mev('pointermove', innerWidth - 5, innerHeight - 5); draw(1); mev('pointerup', innerWidth - 5, innerHeight - 5); T('box ' + VIEW.sel.length + (sc ? ' has soldier' : ''), VIEW.sel.length > 0 && VIEW.sel.every(i => s.ents.get(i).p === 0 && s.ents.get(i).k === 'u'));
    const key = (k, code, o) => dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: k, code, bubbles: true }, o)));
    VIEW.select(v.map(u => u.id)); key('1', 'Digit1', { ctrlKey: true }); key('Escape', 'Escape'); T('escape clears', !VIEW.sel.length); key('1', 'Digit1'); T('group recall', VIEW.sel.length === v.length);
    s.players[0].res.w = 900; VIEW.setMode({ m: 'place', t: 'house' }); let done = false;
    for (let y = 100; y < innerHeight - 200 && !done; y += 40) for (let x = 100; x < innerWidth - 300 && !done; x += 60) { const w = VIEW.toWorld(x, y); if (s.canPlace(0, 'house', Math.round(w.x - 1), Math.round(w.y - 1))) { click(x, y); done = true; } }
    T('place house', s.blds.some(b => b.p === 0 && b.t === 'house' && !b.done) && !VIEW.mode);
    VIEW.setMode({ m: 'place', t: 'palisade' }); const n0 = s.blds.length; mev('pointerdown', 400, 200); mev('pointermove', 620, 230); draw(2); mev('pointerup', 620, 230); T('wall line +' + (s.blds.length - n0), s.blds.length > n0 + 1);
    const z = VIEW.cam.z, w0 = VIEW.toWorld(300, 300); document.getElementById('view').dispatchEvent(new WheelEvent('wheel', { deltaY: -200, clientX: 300, clientY: 300, cancelable: true })); draw(40); const w1 = VIEW.toWorld(300, 300); T('zoom to cursor', VIEW.cam.z > z && Math.hypot(w0.x - w1.x, w0.y - w1.y) < .1);
    { const real = s.cmd, seen = []; s.cmd = (p, o) => { seen.push(o); return true; }; const foe = add('footman', 1, tc.x + 6, tc.y + 6), h = D0('healer') ? add('healer', 0, tc.x + 5, tc.y + 7) : null, f = add('footman', 0, tc.x + 4, tc.y + 7); VIEW.centerOn(tc.x + 3, tc.y + 3); draw(2);
      const rc = (e, o) => { const p = at(e); seen.length = 0; mev('pointerdown', p.x, p.y - 12, Object.assign({ button: 2 }, o)); };
      VIEW.select([f.id].concat(h ? [h.id] : [])); rc(foe); T('attack without healers ' + seen.map(o => o.c + o.ids.length), seen[0].c === 'attack' && seen[0].ids.join() === '' + f.id && (!h || seen[1].c === 'move'));
      const sh = D0('tc', 1).gar; D0('tc', 1).gar = 15; rc(tc, { altKey: true }); T('alt right-click shelters', seen[0] && seen[0].c === 'garrison' && seen[0].id === tc.id);
      VIEW.setMode({ m: 'garrison' }); seen.length = 0; let p = at(tc); click(p.x, p.y - 20); T('garrison mode', seen[0] && seen[0].c === 'garrison' && !VIEW.mode); VIEW.setMode({ m: 'patrol' }); seen.length = 0; click(p.x + 200, p.y + 90); T('patrol mode', seen[0] && seen[0].c === 'patrol' && !VIEW.mode);
      D0('tc', 1).gar = sh; s.cmd = real; tc.gar = [v[1], v[2], v[3]]; VIEW.event({ e: 'heal', x: f.x, y: f.y, p: 0 }); }
    const c0 = VIEW.cam.x, th = { pointerType: 'touch', pointerId: 5 }; mev('pointerdown', 500, 300, th); mev('pointermove', 460, 300, th); mev('pointerup', 460, 300, th); T('touch pan', VIEW.cam.x > c0);
    VIEW.select([v[0].id]); mev('pointerdown', 700, 300, th); mev('pointerup', 700, 300, th); draw(1); T('touch order ' + (v[0].ord && v[0].ord.t), !!v[0].ord); VIEW.centerOn(tc.x + 2, tc.y + 2); draw(40); VIEW.event({ e: 'heal', x: tc.x + 4, y: tc.y + 7, p: 0 }); draw(20);
  }
} catch (e) { L(e.stack); }
L(scene + ' ' + JSON.stringify(VIEW.stats()) + ' units ' + s.units.length + ' tick ' + s.tick);
{ const c = document.getElementById('view'), g = c.getContext('2d'); L('lost ' + (g.isContextLost && g.isContextLost()) + ' px ' + g.getImageData(700, 300, 1, 1).data + ' real ms ' + performance.now().toFixed(0)); const i = new Image(); i.src = c.toDataURL(); i.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:0'; c.after(i); }
