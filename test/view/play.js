// node --experimental-websocket test/view/play.js [desk|touch|hero|campaign|peace|peacetouch] outPrefix : plays the real index.html through DevTools input events
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const mode = process.argv[2] || 'desk', out = process.argv[3], touch = /touch/.test(mode), peace = /^peace/.test(mode), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hbp')), port = 9400 + (process.pid % 500);
const ch = cp.spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-first-run', '--allow-file-access-from-files', '--user-data-dir=' + dir, '--remote-debugging-port=' + port, '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
const wait = ms => new Promise(r => setTimeout(r, ms)); const kill = setTimeout(() => { console.log('timeout'); ch.kill(); process.exit(1); }, 105000);
let ws, id = 0; const wtg = new Map(), errs = [];
const send = (method, params = {}) => new Promise((r, j) => { const i = ++id; wtg.set(i, m => m.error ? j(new Error(method + ' ' + m.error.message)) : r(m.result)); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: `(()=>{const s=GAME.sim,V=VIEW,own=t=>s.units.filter(u=>u.p===0&&(!t||u.t===t)),tc=s&&s.blds.find(b=>b.p===0&&b.t==='tc'),scr=e=>V.toScreen(e.x+(e.k==='b'?e.sz/2:e.k==='r'&&!['sheep','deer'].includes(e.t)?.5:0),e.y+(e.k==='b'?e.sz/2:e.k==='r'&&!['sheep','deer'].includes(e.t)?.5:0));${x}})()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description + ' in ' + x.slice(0, 120)); return r.result.value; };
let bad = 0; const T = (n, ok, more) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n + (more != null ? '  ' + JSON.stringify(more) : '')); };
const shot = async (n, clip) => { const r = await send('Page.captureScreenshot', { format: 'png', clip }); fs.writeFileSync(out + '-' + n + '.png', Buffer.from(r.data, 'base64')); };
const M = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', Object.assign({ type, x, y, button: type === 'mouseMoved' ? (o.held || 'none') : 'left', buttons: type === 'mousePressed' ? (o.button === 'right' ? 2 : 1) : o.held ? 1 : 0, clickCount: 1 }, o, { held: undefined }));
const click = async (p, o = {}) => { await M('mouseMoved', p.x, p.y, { modifiers: o.modifiers }); await M('mousePressed', p.x, p.y, o); await M('mouseReleased', p.x, p.y, o); await wait(90); };
const right = (p, o = {}) => click(p, Object.assign({ button: 'right' }, o));
const drag = async (a, b, o = {}, via) => { await M('mouseMoved', a.x, a.y); await M('mousePressed', a.x, a.y, o); for (const q of via || []) await M('mouseMoved', q.x, q.y, { held: 'left' }); for (let i = 1; i <= 5; i++) await M('mouseMoved', a.x + (b.x - a.x) * i / 5, a.y + (b.y - a.y) * i / 5, { held: 'left', modifiers: o.modifiers }); if (o.pre) await o.pre(); await M('mouseReleased', b.x, b.y, o); await wait(120); };
const key = async (k, code, modifiers = 0, vk) => { const o = { key: k, code, modifiers, windowsVirtualKeyCode: vk || k.toUpperCase().charCodeAt(0) }; await send('Input.dispatchKeyEvent', Object.assign({ type: modifiers || k.length > 1 ? 'rawKeyDown' : 'keyDown', text: modifiers || k.length > 1 ? undefined : k }, o)); await send('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, o)); await wait(90); };
const esc = () => key('Escape', 'Escape', 0, 27);
const tp = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })) });
const tap = async p => { await tp('touchStart', [p]); await wait(40); await tp('touchEnd', []); await wait(130); };
const swipe = async (a, b, hold) => { await tp('touchStart', [a]); if (hold) await wait(hold); for (let i = 1; i <= 6; i++) { await tp('touchMove', [{ x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 }]); await wait(16); } await tp('touchEnd', []); await wait(130); };
const btn = async sel => ev(`const e=${sel};if(!e)return null;e.scrollIntoView({block:'nearest',inline:'nearest'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}`);
const byText = t => `[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.textContent.trim().toLowerCase().includes('${t}'))`;
const press = async (sel, name) => { const p = await btn(sel); if (!p || !p.hit) { T('button ' + (name || sel), false, p); return; } await (touch ? tap(p) : click(p)); };
const cmdKey = (k, o) => key(k.toLowerCase(), 'Key' + k, o || 0);
// screen point where building t can be placed, clear of the HUD
const spot = (t, n = 0) => ev(`const z=DATA.BUILDINGS['${t}'].sz;let n=${n};for(let r=3;r<16;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;const x=tc.x+i,y=tc.y+j;if(!s.canPlace(0,'${t}',x,y))continue;const p=V.toScreen(x+z/2,y+z/2);if(document.elementFromPoint(p.x,p.y)!==document.getElementById('view'))continue;if(n-->0)continue;return Object.assign(p,{tx:x,ty:y});}return null`);
// open run of free tiles for walls: L from a to b
const run = () => ev(`const f=(x,y)=>{const p=V.toScreen(x+.5,y+.5);return s.canPlace(0,'palisade',x,y)&&document.elementFromPoint(p.x,p.y)===document.getElementById('view')};for(let r=4;r<14;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){const x=tc.x+i,y=tc.y+j;let ok=true;for(let k=0;k<6&&ok;k++)ok=f(x+k,y);for(let k=1;k<4&&ok;k++)ok=f(x+5,y+k);if(ok)return{a:V.toScreen(x+.5,y+.5),b:V.toScreen(x+5.5,y+.5),c:V.toScreen(x+5.5,y+3.5),mid:V.toScreen(x+2.5,y+.5),x,y};}return null`);
const ground = (dx, dy) => ev(`return V.toScreen(tc.x+${dx},tc.y+${dy})`);
const node = t => ev(`const l=s.nodes.filter(n=>n.t==='${t}'&&s.fog[(n.y|0)*s.W+(n.x|0)]).sort((a,b)=>Math.hypot(a.x-tc.x,a.y-tc.y)-Math.hypot(b.x-tc.x,b.y-tc.y));for(const n of l){const p=scr(n);p.y-=6;if(document.elementFromPoint(p.x,p.y)===document.getElementById('view')){const h=V.pick(p.x,p.y);if(h&&h.k==='r'&&h.t==='${t}')return Object.assign(p,{id:n.id});}}return null`);
const sel = () => ev(`return V.sel.map(i=>{const e=s.ents.get(i);return e&&e.t})`);
const ords = t => ev(`return own('${t}').map(u=>u.ord&&u.ord.t)`);
const at = (t, i = 0) => ev(`const e=own('${t}')[${i}];const p=scr(e);p.y-=12;return p`);
const home = z => ev(`V.centerOn(tc.x+2,tc.y+2);V.cam.z=${z}`).then(() => wait(150));
const pickIds = t => ev(`V.select(own('${t}').map(u=>u.id))`);
(async () => {
  for (let i = 0; i < 60; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json`)).json(), p = l.find(t => t.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) { } await wait(200); }
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', m => { m = JSON.parse(m.data); if (m.id) { const f = wtg.get(m.id); wtg.delete(m.id); f(m); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.description || a.value).join(' ')); });
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', touch ? { width: 390, height: 800, deviceScaleFactor: 2, mobile: true } : { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url: require('url').pathToFileURL(require('path').join(__dirname, '../../index.html')).href }); await wait(3500);
  await ev(`document.querySelector('[name=mode][value=${peace ? 'peace' : 'conquest'}]').click();return 1`); await shot('front'); await press('document.querySelector("#t-new")', 'new game'); await wait(300); await shot('menu'); await ev(`let a=${+process.env.SEED || 7};window.rnd=Math.random;Math.random=()=>(a=(a*16807)%2147483647)/2147483647;return 1`); await press('document.querySelector("#title .start")', 'start'); await wait(1800); await ev('Math.random=window.rnd;return 1'); // the same map every run (SEED=n for another)
  T('game started', await ev('return !GAME.demo&&!document.body.classList.contains("title")'));
  if (await ev('return GAME.demo')) throw new Error('did not start');
  if (!peace) await ev(`const P=s.players[0];P.res={f:5000,w:5000,g:5000,s:5000};P.age=2;const x=tc.x+5,y=tc.y+5;let n=0;for(let i=0;i<60&&n<7;i++){const a=x+(i%6)*.8,b=y+(i/6|0)*.8;if(s.free(a,b,0)){s.addUnit(['footman','footman','footman','archer','archer','healer','healer'][n],0,a,b);n++}}const e=s.addUnit('footman',1,tc.x+6,tc.y-2);e.hp=9999;window.foe=e`);
  await (mode === 'hero' ? require('./play-hero.js') : mode === 'campaign' ? require('./play-campaign.js') : peace ? require('./play-peace.js') : touch ? require('./play-touch.js') : require('./play-desk.js'))({ ev, T, shot, M, click, right, drag, key, esc, tp, tap, swipe, btn, byText, press, cmdKey, spot, run, ground, node, sel, ords, at, home, pickIds, wait });
})().catch(e => { bad++; console.log('CRASH ' + e.stack); }).finally(async () => { try { await shot('end'); } catch (e) { } console.log('errors', JSON.stringify(errs.slice(0, 6)), 'failed', bad); clearTimeout(kill); ch.kill(); setTimeout(() => process.exit(), 300); });
