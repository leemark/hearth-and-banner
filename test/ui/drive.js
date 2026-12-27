// Drives the real game for a screenshot. Hash: demo | town | build | mid | tc
addEventListener('load',()=>{const h=location.hash.slice(1);if(h==='demo')return;
 if(h==='standform'){document.querySelector('[name=mode][value=stand]').click();return}
 if(h==='stand'||h==='fell'){document.querySelector('[name=mode][value=stand]').click();document.querySelector('[name=size][value=small]').click();document.querySelector('.start').click();const s=GAME.sim;
  while(s.wave.n<1&&s.tick<6000)s.step();for(let i=0;i<30;i++)s.step();const ob=UI.banner;UI.banner=(...a)=>{console.log('BANNER '+a.join(' | '));VIEW.cam.x=0;document.body.dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true}));(()=>{console.log('JUMP '+VIEW.cam.x.toFixed(1)+','+VIEW.cam.y.toFixed(1))})();ob(...a)};console.log('WAVE '+JSON.stringify(s.ev.filter(e=>e.e==='wave'))+JSON.stringify(s.wave)+' '+s.tick);if(h==='fell'){s.wave.n=4;s.over={winner:1,why:'conquest'}}return}
 try{localStorage.clear()}catch(e){}
 GAME.start({map:'green',size:'small',opponents:1,level:'easy',people:'thornwick',rich:true,seed:77});
 const s=GAME.sim;for(let i=0;i<(h==='mid'?3000:200);i++){s.step()}s.ev=[];
 const v=s.units.filter(u=>u.p===0&&u.t==='villager'),tc=s.blds.find(b=>b.p===0&&b.t==='tc');
 const K=(k,c,x)=>document.body.dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:k,code:c||'Key'+k.toUpperCase(),bubbles:true},x)));
 if(h==='tc'){VIEW.select([tc.id]);K('q',0,{shiftKey:true});}
 else if(h==='build'){VIEW.select([v[0].id]);K('q');}
 else if(h==='mid'){VIEW.select(v.map(u=>u.id));}
 else if(h==='town'){VIEW.select(v.map(u=>u.id));K('s');}
 if(h==='flow'){const L=[],ok=(n,b)=>L.push((b?'ok ':'FAIL ')+n),$=q=>document.querySelector(q),B=i=>document.querySelectorAll('.cb')[i];
  VIEW.select([tc.id]);B(0).click();ok('train click',tc.queue.length===1);K('q',0,{shiftKey:true});ok('shift train',tc.queue.length>=5);UI.update(s);$('.q').click();ok('cancel',tc.queue.length>=4&&tc.queue.length<6);
  VIEW.select([v[0].id]);K('q');K('q');ok('place mode',VIEW.mode&&VIEW.mode.t==='house');K('Escape','Escape');ok('esc mode',!VIEW.mode);K('Escape','Escape');ok('esc page keeps sel',VIEW.sel.length===1);
  K('d');ok('gather gold',v[0].ord&&v[0].ord.t==='gather');K('t');ok('stop',!v[0].ord);
  VIEW.select([]);K('.','Period');ok('idle',VIEW.sel.length===1);K('h');ok('h',VIEW.sel[0]===tc.id);
  const n=s.units.length;VIEW.select([v[3].id]);K('Delete','Delete');ok('armed',v[3].hp>0);K('Delete','Delete');s.step();ok('deleted',!s.ents.get(v[3].id)||v[3].hp<=0);
  K('p');ok('pause',GAME.paused);K('p');ok('unpause',!GAME.paused);K('Escape','Escape');if(VIEW.sel.length===0&&!GAME.paused)K('Escape','Escape');ok('menu',GAME.paused&&!$('#shade').hidden);
  $('[data-a=save]').click();ok('save '+$('.note').textContent,GAME.hasSave());$('[data-a=towns]').click();$('.towns .here [data-open]').click();$('.towns .here [data-open]').click();ok('load',GAME.sim!==s&&!GAME.paused&&$('#shade').hidden);
  $('#b-menu').click();$('[data-a=resign]').click();$('[data-a=doresign]').click();
  const z=GAME.sim;let k=0;while(!z.over&&k<200){z.step();k++}ok('conquest after '+k+' ticks',z.over);console.log('FLOW1 '+L.join(' | '));setTimeout(()=>{ok('resign over',GAME.sim.over&&!$('#shade').hidden&&/Defeat/.test($('#dialog').textContent));$('[data-a=doquit]').click();ok('title',GAME.demo&&document.body.classList.contains('title'));console.log('FLOW '+L.join(' | '))},4500);return}
 if(h==='bell'||h==='hist'){const L=[],ok=(n,b)=>L.push((b?'ok ':'FAIL ')+n),P=s.players[0],sc=s.units.filter(u=>u.p===0&&u.t!=='villager').map(u=>u.id);
  const err=UI.toast;VIEW.select(sc);K('a');ok('hold',sc.length&&s.ents.get(sc[0]).hold);K('a');ok('unhold',!s.ents.get(sc[0]).hold);K('e');ok('patrol mode',VIEW.mode&&VIEW.mode.m==='patrol');K('Escape','Escape');K('z');ok('garrison mode',VIEW.mode&&VIEW.mode.m==='garrison');K('Escape','Escape');
  VIEW.select([]);K('g');ok('bell',P.bell);for(let i=0;i<300;i++)s.step();VIEW.select([tc.id]);K('q');UI.update(s);ok('inside '+(tc.gar||[]).length,(tc.gar||[]).length===v.length);
  const n=tc.gar.length;document.querySelector('#occ .q').click();ok('one out',tc.gar.length===n-1);
  if(h==='hist'){K('c');ok('all out',!tc.gar.length);K('g');ok('bell toggles '+P.bell,true);
   s.players.forEach((p,j)=>{p.hist=[];for(let t=0;t<25;t++)p.hist.push({t,v:t,a:t,s:Math.round(t*t*(j?1.6:2.1)+40*Math.sin(t/2+j)+60)})});s.over={winner:0,why:'conquest'};s.told=true;UI.over(s)}
  console.log('BELL '+L.join(' | '));return}
 setTimeout(()=>console.log('STATE '+JSON.stringify({sel:VIEW.sel.length,mode:VIEW.mode,q:tc.queue.length,res:s.players[0].res,ords:v.map(u=>u.ord&&u.ord.t)})),500);
});
