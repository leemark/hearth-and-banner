// Mock SIM/VIEW/GAME used only when the real ones are left out. Scenario in the URL hash.
(function(){
 const D=DATA, h=location.hash.slice(1)||'title'; let id=1; const ents=new Map();
 const add=o=>{o.id=id++;ents.set(o.id,o);return o};
 const players=[0,1,2].map(i=>({i,people:Object.keys(D.PEOPLES)[i],name:['You','Lord Aldric','Queen Maren'][i],color:D.COLORS[i],age:h=='castle'?3:2,res:{f:345,w:120,g:85,s:200},techs:{},pop:h=='full'?25:18,cap:25,stats:{kills:12,lost:7,razed:2,trained:41,gathered:{f:4200,w:3100,g:900,s:300}},price:{f:100,w:112,s:130}}));
 const units=[],blds=[];
 const U=(t,p,x)=>{const u=add(Object.assign({k:'u',t,p,x:20,y:20,hp:D.UNITS[t].hp*.7,f:1,st:'idle',ord:null,q:[]},x));units.push(u);return u};
 const B=(t,p,x)=>{const b=add(Object.assign({k:'b',t,p,x:10,y:10,sz:D.BUILDINGS[t].sz,hp:D.BUILDINGS[t].hp*.9,done:true,prog:1,queue:[],rally:null,food:120},x));blds.push(b);return b};
 const v=U('villager',0,{st:'work',wk:'w',carry:{r:'w',n:7}}), arr=[];for(let i=0;i<26;i++)arr.push(U(['footman','archer','spearman','knight'][i%4],0,{hp:10+i}));
 const en=U('knight',1), tc=B('tc',0,{queue:[{k:'u',id:'villager',left:4,total:12},{k:'u',id:'villager',left:12,total:12},{k:'t',id:'age3',left:30,total:60}]}), bar=B('barracks',0,{done:false,prog:.45}), mk=B('market',0), sm=B('smithy',0), rg=B('range',0), node=add({k:'r',t:'gold',x:5,y:5,n:410,max:700});
 if(h=='wonder')B('wonder',1,{wonderT:133});
 const sim={W:72,tick:9400,map:'green',units,blds,nodes:[node],ents,players,over:null,us:(p,t)=>D.UNITS[t],bs:(p,t)=>D.BUILDINGS[t],costOf:(k,i)=>({u:D.UNITS,b:D.BUILDINGS,t:D.TECHS})[k][i].cost,
  canTurn:t=>!D.BUILDINGS[t].wall&&t!=='gate',
  missing:(p,c)=>D.RES.find(r=>(c[r]||0)>players[0].res[r])||null,lock:(p,k,i)=>{const o=({u:D.UNITS,b:D.BUILDINGS,t:D.TECHS})[k][i];return o.age>players[0].age?'Needs '+D.AGES[o.age]:null},
  techsAt:(p,t)=>Object.keys(D.TECHS).filter(i=>D.TECHS[i].at==t&&!D.TECHS[i].req&&(!D.TECHS[i].to||D.TECHS[i].to==players[0].age+1)),workers:()=>({f:8,w:6,g:2,s:0,idle:3,build:1}),nearestNode:()=>node,cmd:()=>true,buyPrice:(p,r)=>Math.round(players[0].price[r]*1.15),sellPrice:(p,r)=>Math.round(players[0].price[r]*.8),most:()=>D.POP_MAX};
 delete sim.sellPrice;
 const S={vil:[v],build:[v],walls:[v],army:arr,sol:[arr[1]],tc:[tc],site:[bar],market:[mk],smithy:[sm],range:[rg],enemy:[en],node:[node],mode:[v],adv:[]};
 window.VIEW={sel:(S[h]||[v]).map(e=>e.id),mode:h=='mode'?{m:'place',t:'house'}:null,setMode(m){this.mode=m},select(i){this.sel=i;this.onSelect&&this.onSelect()},centerOn(){}};
 window.GAME={speed:1,setSpeed(s){this.speed=s},pause(b){this.paused=b},paused:false,save:()=>true,hasSave:()=>true,load:()=>true,quit(){},cmd:o=>sim.cmd(0,o),demo:h=='title',start(){}};
 addEventListener('load',()=>{
  const c=document.getElementById('view');c.width=innerWidth;c.height=innerHeight;const g=c.getContext('2d');g.fillStyle='#6f8a48';g.fillRect(0,0,c.width,c.height);g.fillStyle='#7d9552';for(let i=0;i<60;i++)g.fillRect((i*397)%c.width,(i*211)%c.height,70,22);
  UI.init();UI.setSim(sim);
  if(h=='title'||h=='thelp'){UI.showMenu();if(h=='thelp')document.querySelector('#t-help').click();}
  else{UI.hideMenu();UI.update(sim);
   const K=k=>UI.key({key:k,code:'Key'+k.toUpperCase(),target:document.body});
   if(h=='build'||h=='mode'){K('q')} if(h=='walls')K('w');
   if(h=='build')document.querySelectorAll('.cb')[6].dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
   if(h=='market'||h=='smithy')document.querySelectorAll('.cb')[1].dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
   if(h=='army'){UI.event({e:'alert',p:0,x:1,y:1,k:'bld'});UI.toast('Not enough gold','bad');UI.toast('Fletching is ready','good')}
   if(h=='pause')document.querySelector('#b-menu').click(); if(h=='help'){document.querySelector('#b-menu').click();document.querySelector('[data-a=help]').click()}
   if(h=='over'){sim.over={winner:0,why:'conquest'};UI.over(sim)}
   UI.update(sim);
  }
  document.title='ok';
 });
})();
