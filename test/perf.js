const SIM=require('../js/sim.js');const s=new SIM.Sim({map:'amber',size:'large',seed:3,players:[0,1,2,3].map(()=>({people:'eshar'}))});
for(let p=0;p<4;p++){const c=s.starts[p];for(let i=0;i<100;i++)s.addUnit(['footman','archer','knight','spearman'][i%4],p,c.x+4.5+(i%10)*.5,c.y+4.5+(i/10|0)*.5);s.cmd(p,{c:'amove',ids:s.units.filter(u=>u.p===p&&u.t!=='villager').map(u=>u.id),x:60,y:60});}
let mx=0,t=Date.now();for(let i=0;i<1200;i++){const a=performance.now();s.step();s.ev=[];mx=Math.max(mx,performance.now()-a);}
console.log('avg ms/tick',(Date.now()-t)/1200,'max',mx,'left',s.units.length, s.players.map(p=>p.stats.kills+'/'+p.stats.lost));
let where={};for(const u of s.units)where[u.st]=(where[u.st]||0)+1;console.log(where);
if(process.argv[2]){const s=new SIM.Sim({map:'amber',size:'large',seed:3,players:[0,1,2,3].map(()=>({people:'eshar'}))});
for(let p=0;p<4;p++){const c=s.starts[p];for(let i=0;i<100;i++)s.addUnit(['footman','archer','knight','spearman'][i%4],p,c.x+4.5+(i%10)*.5,c.y+4.5+(i/10|0)*.5);s.cmd(p,{c:'amove',ids:s.units.filter(u=>u.p===p&&u.t!=='villager').map(u=>u.id),x:60,y:60});}
const slow=[];for(let i=0;i<1200;i++){const a=performance.now();s.step();s.ev=[];const d=performance.now()-a;if(d>12)slow.push([i,d|0,s.pathWork]);if(i%300==299){const o=[0,1,2,3].map(p=>{const q=s.units.filter(u=>u.p===p&&u.t!=='villager');return [q.length,(q.reduce((a,u)=>a+u.x,0)/q.length)|0,(q.reduce((a,u)=>a+u.y,0)/q.length)|0,q.filter(u=>u.st==='idle').length+'idle',q.filter(u=>!u.ord).length+'noord',q.filter(u=>u.part).length+'part'].join(' ')});console.log(i,o)}}
console.log(slow.length,JSON.stringify(slow.slice(0,40)));}
