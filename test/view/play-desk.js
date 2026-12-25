module.exports = async h => {
  const { ev, T, shot, M, click, right, drag, key, esc, press, cmdKey, spot, run, ground, node, sel, ords, at, home, pickIds, wait, byText } = h, count = t => ev(`return s.blds.filter(b=>b.p===0&&b.t==='${t}').length`);
  await home(1); let v, r, p, a, b;
  await drag(await ev('const l=own().map(scr);return{x:Math.min(...l.map(p=>p.x))-20,y:Math.min(...l.map(p=>p.y))-40}'), await ev('const l=own().map(scr);return{x:Math.max(...l.map(p=>p.x))+20,y:Math.max(...l.map(p=>p.y))+20}'));
  r = await sel(); T('box prefers soldiers', r.length >= 7 && !r.includes('villager'), r); await esc(); T('Escape clears', !(await sel()).length);
  // villagers
  p = await at('villager'); await click(p); r = await sel(); T('click villager', r[0] === 'villager', r); await wait(500); p = await at('villager'); await click(p); await M('mousePressed', p.x, p.y, { clickCount: 2 }); await M('mouseReleased', p.x, p.y, { clickCount: 2 }); await wait(100);
  r = await sel(); T('double-click selects all villagers', r.length === await ev('return own("villager").length'), r);
  p = await node('tree'); T('tree on screen', !!p); if (p) { await ev('window.cl=[];const f=GAME.cmd;GAME.cmd=o=>{const r=f(o);cl.push([JSON.stringify(o),r]);return r}'); await right(p); r = await ords('villager'); T('right-click tree gathers', r.every(o => o === 'gather'), [r, p, await ev('return cl')]); }
  // buildings through the panel
  await press(byText('build'), 'Build tab'); await cmdKey('Q'); r = await ev('return V.mode'); T('Build Q = house ghost', r && r.t === 'house', r);
  p = await ev('return V.toScreen(tc.x+2,tc.y+2)'); await M('mouseMoved', p.x, p.y); await wait(200); await shot('ghost-red'); await click(p); T('cannot place on the town centre', (await count('house')) === 0 && !!(await ev('return V.mode')));
  p = await spot('house', 6); await M('mouseMoved', p.x, p.y); await wait(200); await shot('ghost-green'); await click(p, { modifiers: 8 }); T('Shift place keeps the ghost', (await count('house')) === 1 && !!(await ev('return V.mode'))); p = await spot('house', 14); await click(p); T('second house ends placement', (await count('house')) === 2 && !(await ev('return V.mode')), await ords('villager'));
  await cmdKey('W'); r = await ev('return V.mode'); if (!r || r.t !== 'mill') { T('page stays on Build after placing', false, r); await esc(); await press(byText('build')); await cmdKey('W'); } p = await spot('mill', 9); await click(p); T('mill', (await count('mill')) === 1);
  // walls
  await pickIds('villager'); await wait(150); await press(byText('defence'), 'Defence tab'); await cmdKey('Q'); r = await ev('return V.mode'); T('Defence Q = palisade', r && r.t === 'palisade', r);
  const w = await run(); T('room for walls', !!w); if (w) {
    await drag(w.a, w.b); T('straight palisade', (await count('palisade')) === 6, await count('palisade')); await ev('s.blds.filter(b=>b.p===0&&b.t==="palisade").forEach(b=>s.cmd(0,{c:"delete",ids:[b.id]}))'); await wait(200);
    if (!(await ev('return V.mode'))) await cmdKey('Q'); await drag(w.a, w.c, { pre: async () => { await wait(150); await shot('wall-L'); } }); T('L palisade', (await count('palisade')) === 9, await count('palisade'));
    await ev('s.blds.filter(b=>b.p===0&&b.t==="palisade").forEach(b=>{b.done=true;b.prog=1;b.hp=220})'); await wait(150);
    await ev("V.setMode({m:'place',t:'gate'})"); await M('mouseMoved', w.mid.x, w.mid.y); await wait(150); await shot('gate'); await click(w.mid); T('gate replaces a wall section', (await count('gate')) === 1 && (await count('palisade')) === 8, [await count('gate'), await count('palisade')]); await esc();
  }
  // town centre
  await ev('V.setMode(null);V.select([])'); await wait(150); p = await ground(2, 2); await click(p); r = await sel(); T('click town centre', r[0] === 'tc', r); p = await node('tree'); await right(p); r = await ev('return tc.rally'); T('rally to a tree', r && await ev(`return s.ents.get(${r.id}).t==='tree'`), r); await wait(150); await shot('rally');
  // soldiers
  await pickIds('footman'); await wait(150); a = await ground(7, 8); await cmdKey('Q'); T('attack-move key', (await ev('return V.mode&&V.mode.m')) === 'amove'); await click(a); r = await ords('footman'); T('attack-move', r.every(o => o === 'amove' || o === 'attack'), r); T('mode ends', !(await ev('return V.mode')));
  await cmdKey('E'); T('patrol key', (await ev('return V.mode&&V.mode.m')) === 'patrol'); await click(a); r = await ords('footman'); T('patrol', r.every(o => o === 'patrol' || o === 'attack'), r); await cmdKey('A'); r = await ev('return own("footman").map(u=>!!u.hold)'); if (!r.every(Boolean)) { await cmdKey('S'); r = await ev('return own("footman").map(u=>!!u.hold)'); } T('hold', r.every(Boolean), r);
  await ev('s.cmd(0,{c:"hold",ids:own("footman").map(u=>u.id),on:false})'); await key('1', 'Digit1', 2); await esc(); await key('1', 'Digit1'); r = await sel(); T('control group', r.length === 3, r);
  await ev('V.centerOn(tc.x+12,tc.y-10)'); await wait(600); await key('1', 'Digit1'); await key('1', 'Digit1'); T('double tap centres', await ev('const f=own("footman")[0];return Math.hypot(V.cam.x-f.x,V.cam.y-f.y)<8')); await home(1);
  // healers
  await ev('V.select(own().filter(u=>["healer","archer"].includes(u.t)).map(u=>u.id));foe.x=foe.px=tc.x+7;foe.y=foe.py=tc.y+2'); await wait(200); p = await ev('const p=scr(foe);p.y-=12;return p'); await right(p); T('healers do not attack', (await ords('healer')).every(o => o !== 'attack') && (await ords('archer')).every(o => o === 'attack'), [await ords('healer'), await ords('archer')]);
  await ev('if(!foe.dead)s.killU(foe,-1)');
  // shelter
  await pickIds('archer'); p = await ground(2, 2); await right(p, { modifiers: 1 }); r = await ords('archer'); T('Alt right-click garrisons', r.every(o => o === 'garrison'), r); await pickIds('healer'); await wait(150); await ev("V.setMode({m:'garrison'})"); await click(p); r = await ords('healer'); T('garrison mode', r.every(o => o === 'garrison') && !(await ev('return V.mode')), r);
  for (let i = 0; i < 40 && (await ev('return (tc.gar||[]).length')) < 4; i++) await wait(250); T('inside', (await ev('return (tc.gar||[]).length')) === 4); const nv = await ev('return own("villager").length'); await ev('V.select([])'); await click(p); await wait(200); await shot('garrison'); await cmdKey('G');
  for (let i = 0; i < 60 && (await ev('return own("villager").length')); i++) await wait(250); T('bell brings villagers in', (await ev('return own("villager").length')) === 0, await ev('return own("villager").length')); await wait(150); await shot('bell'); await cmdKey('G'); await wait(300); T('all clear', (await ev('return own("villager").length')) === nv);
  if (!(await sel()).includes('tc')) await click(p); await wait(150); await press(byText('everyone out') + "||document.querySelector('#occ button')", 'let out'); await wait(200); T('coming out', (await ev('return (tc.gar||[]).length')) < 4, await ev('return (tc.gar||[]).length')); await ev('s.cmd(0,{c:"ungarrison",b:tc.id})'); await wait(200);
  // minimap
  await pickIds('footman'); const mr = await ev('const r=document.getElementById("mini").getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,W:s.W}'), mp = (x, y) => ({ x: mr.x + mr.w * (.5 + (x - y) / (2 * mr.W)), y: mr.y + mr.h * (x + y) / (2 * mr.W) });
  await click(mp(mr.W / 2, mr.W / 2)); r = await ev('return[V.cam.x,V.cam.y]'); T('minimap click', Math.hypot(r[0] - mr.W / 2, r[1] - mr.W / 2) < 1.5, r); const tcp = await ev('return[tc.x-2,tc.y+6]'); await right(mp(tcp[0], tcp[1])); r = await ords('footman'); T('minimap right-click moves', r.every(o => o === 'move' || !o) && r.some(Boolean), r); T('selection kept', (await sel()).length === 3);
  { // map controls: touchpad, pinch, right-button drag, buttons, keys
    const cam = () => ev('return[V.cam.x,V.cam.y,V.cam.z]'), W = (dx, dy, m = 0) => M('mouseWheel', 600, 350, { deltaX: dx, deltaY: dy, button: 'none', modifiers: m }), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    await home(1); let c0 = await cam(); for (let i = 0; i < 6; i++) { await W(7, 23); await wait(16); } await wait(300); let c1 = await cam(); T('two fingers move the map', far(c0, c1) > 1 && Math.abs(c1[2] - c0[2]) < .01, [c0, c1]);
    await home(1); c0 = await cam(); for (let i = 0; i < 6; i++) { await W(0, -9, 2); await wait(16); } await wait(500); c1 = await cam(); T('pinch zooms', c1[2] > 1.2, c1);
    await wait(300); await home(1); await M('mouseWheel', 600, 350, { deltaX: 0, deltaY: 120, button: 'none' }); await wait(600); c1 = await cam(); T('mouse wheel zooms out', c1[2] < .95, c1);
    await home(1); await pickIds('footman'); const o0 = JSON.stringify(await ev(`return own('footman').map(u=>u.ord)`)); c0 = await cam(); await drag({ x: 700, y: 400 }, { x: 560, y: 320 }, { button: 'right' }); c1 = await cam(); T('right drag moves the map', far(c0, c1) > 1, [c0, c1]); T('right drag gives no order', JSON.stringify(await ev(`return own('footman').map(u=>u.ord)`)) === o0);
    await home(1); await press('document.querySelector("#z-in")', 'zoom in'); await wait(500); c1 = await cam(); T('zoom button', c1[2] > 1.2, c1); await key('-', 'Minus', 0, 189); await wait(500); T('minus key', (await cam())[2] < c1[2]); await ev('V.setMode(null);V.select([])'); await home(1);
  }
  await home(1); a = await ev('return V.toWorld(500,300)'); await M('mouseWheel', 500, 300, { deltaX: 0, deltaY: -240, button: 'none' }); await wait(700); b = await ev('return Object.assign(V.toWorld(500,300),{z:V.cam.z})'); T('wheel zoom to cursor', b.z > 1.1 && Math.hypot(a.x - b.x, a.y - b.y) < .15, b);
  await ev('V.select(s.blds.filter(b=>b.p===0).map(b=>b.id));for(const b of s.blds)if(b.p===0){b.done=true;b.prog=1}V.cam.z=1'); await wait(400); await shot('bars'); await ev('V.select([])'); await esc(); T('Escape opens the pause menu', await ev('return !!GAME.paused')); await esc(); T('Escape resumes', !(await ev('return !!GAME.paused')));
};
