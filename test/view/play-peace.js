// node --experimental-websocket test/view/play.js peace|peacetouch out : a peaceful game with real clicks: discoveries, neighbours, town building, trade, winning
module.exports = async h => {
  const { ev, T, shot, M, click, right, key, tap, wait, home, spot } = h, phone = await ev('return innerWidth<821'), hit = phone ? tap : click;
  const at = q => ev(`const e=document.querySelector(${JSON.stringify(q)});if(!e)return null;e.scrollIntoView({block:'nearest',inline:'nearest'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return{x,y,hit:e.contains(document.elementFromPoint(x,y))}`);
  const go = async (q, n) => { const p = await at(q); if (!p || !p.hit) { T('press ' + (n || q), false, p); return; } await hit(p); await wait(250); };
  T('peaceful game, normal neighbours', await ev(`return !!s.peace&&s.players[1].level==='normal'&&!s.players[1].wild`)); await shot('start');
  await go('.rk', 'discoveries'); T('tree opens and pauses', await ev(`return GAME.paused&&document.querySelectorAll('.dn').length===Object.keys(DATA.DISC).length`)); await shot('tree');
  await go('[data-d=writing]'); T('a far discovery plans the way', await ev(`return s.players[0].study.cur==='tally'&&s.players[0].study.plan.join()==='writing'`)); await shot('tree2');
  await go('#dialog .big'); T('back in the game', await ev(`return !GAME.paused&&document.querySelector('.rk b').textContent==='Tally marks'`));
  // a town to look at: every discovery but the last, all ages, stores full
  await ev(`s.peace.won.wonders=1;const P=s.players[0];P.res={f:5000,w:5000,g:5000,s:5000};P.age=4;for(const k in DATA.DISC)if(k!=='golden')P.disc[k]=1;s.uc={};P.study.cur=null;P.study.plan=[];const Q=['house','house','garden','market','library','house','fountain','house','statue','archive','orchard','chapel','exchange','observatory','house'];
    const ps=new Set();for(const t of Q){const z=DATA.BUILDINGS[t].sz;let best=null;for(let r=3;r<16&&!best;r++)for(let i=-r;i<=r&&!best;i++)for(let j=-r;j<=r;j++){if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;const x=tc.x+1+i,y=tc.y+1+j;let ok=true;for(let a=-1;a<=z&&ok;a++)for(let b=-1;b<=z&&ok;b++)if(s.block[(y+b)*s.W+x+a])ok=false;if(ok&&s.canPlace(0,t,x,y)){best=[x,y];break}}if(best){const b=s.addBld(t,0,best[0],best[1],true)}}s.count();return s.blds.filter(b=>b.p===0).length`).then(r => T('town laid out', r > 10, r));
  await home(phone ? .55 : .8); await wait(1600); await shot('town');
  // placing a garden shows which homes it pleases
  await ev(`const v=own('villager')[0];V.select([v.id])`); await wait(200);
  if (phone) await ev(`[...document.querySelectorAll('.cb')].find(b=>/^Town/.test(b.getAttribute('aria-label')||'')).click();return 1`); else await go('#tabs [data-p=town]');
  // every building of the page, and Road
  await wait(200); T('town page', await ev(`const l=[...document.querySelectorAll('.cb:not(.empty)')].map(b=>b.getAttribute('aria-label'));return l.length===DATA.CITY_MENU.length+2&&l[0]==='Garden'`), await ev(`return [...document.querySelectorAll('.cb:not(.empty)')].map(b=>b.getAttribute('aria-label'))`)); await shot('townpage');
  await go('.cb:not(.empty)', 'garden'); const p = await spot('garden'); if (!phone) { await M('mouseMoved', p.x, p.y); await wait(300); } await shot('hint'); await hit(p); await wait(200); T('garden placed', await ev(`return s.blds.some(b=>b.p===0&&b.t==='garden'&&!b.done)`)); if (!phone) await key('Escape', 'Escape', 0, 27);
  // meet the neighbour, send help, trade
  await ev(`const n=s.blds.find(b=>b.p===1&&b.t==='tc');s.reveal(n.x+2,n.y+2,6);n.seen=true;return 1`); await wait(1700); T('met', await ev(`return !!s.peace.met[1]`)); await shot('met');
  await ev(`s.peace.want[1]={r:'w',n:100,until:s.tick+99999};return 1`); await wait(300);
  if (phone) { await go('.rn', 'realm'); await shot('realm'); await go('#dialog [data-c=send]'); } else await go('#realm [data-c=send]'); T('help sent', await ev(`return s.peace.f['0-1']>=8&&!s.peace.want[1]`));
  if (phone) { await go('#dialog .big'); } else { await go('.rn', 'realm'); await shot('realm'); await key('Escape', 'Escape', 0, 27); await wait(200); } T('realm closes', await ev(`return !GAME.paused`));
  await ev(`V.select([s.blds.find(b=>b.p===0&&b.t==='market').id])`); await wait(250); await ev(`const b=[...document.querySelectorAll('.cb')].find(b=>/^Train trader/.test(b.getAttribute('aria-label')||''));b.id='trainer';return 1`); await go('#trainer', 'train trader'); T('trader in training', await ev(`return s.blds.find(b=>b.p===0&&b.t==='market').queue.length===1`)); await shot('market');
  await ev(`const m=s.blds.find(b=>b.p===0&&b.t==='market');m.queue[0].left=.1;return 1`); await wait(1800); T('it sets out by itself', await ev(`const u=own('trader')[0];return !!u&&u.ord&&u.ord.t==='route'&&u.ord.q===1`));
  if (!phone) { // by hand: a right click on the neighbour's town, never an attack
    await ev(`const n=s.blds.find(b=>b.p===1&&b.t==='tc');V.centerOn(n.x+2,n.y+2);V.select([own('trader')[0].id,own('hero')[0].id]);return 1`); await wait(500); const q = await ev(`const n=s.blds.find(b=>b.p===1&&b.t==='tc'),p=V.toScreen(n.x+2,n.y+2);p.y-=20;return p`); await M('mouseMoved', q.x, q.y); await wait(200); await right(q); T('right click trades, the Captain walks', await ev(`const u=own('trader')[0],H=own('hero')[0];return u.ord.t==='route'&&H.ord&&H.ord.t==='move'`), await ev(`return own('hero')[0].ord`)); await shot('neighbour');
  }
  await ev(`const u=own('trader')[0],n=s.blds.find(b=>b.p===1&&b.t==='tc'),f=s.nearFree(n.x-1,n.y+5,0);u.x=f[0];u.y=f[1];u.path=null;return 1`); await wait(3600); T('goods sold', await ev(`const u=own('trader')[0];return u.ord.back&&u.carry&&u.carry.n>5`), await ev(`return own('trader')[0].carry`));
  T('saves and loads', await ev(`GAME.save();GAME.load();return !!GAME.sim.peace.met[1]&&GAME.sim.units.some(u=>u.t==='trader')`)); await home(phone ? .55 : .8); await wait(300);
  await ev(`GAME.sim.players[0].study.cur='golden';GAME.sim.players[0].study.got.golden=DATA.DISC.golden.cost-.1;return 1`); await wait(2600); T('winning', await ev(`return !document.querySelector('#shade').hidden&&document.querySelector('#dialog h1').textContent.length>3`), await ev(`return document.querySelector('#dialog h1')&&document.querySelector('#dialog h1').textContent`)); await shot('won');
  for (let i = 0; i < 4 && await ev(`return !document.querySelector('#shade').hidden`); i++) await go('#dialog .big'); T('and playing on', await ev(`return !GAME.paused&&!GAME.sim.over`)); await wait(500); await shot('after');
};
