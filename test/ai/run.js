// node test/ai/run.js levels=normal,normal map=green size=small seed=1 min=40 step=3
const o={levels:'normal,normal',map:'green',size:'small',seed:1,min:40,step:3,people:'',v:1};
for(const a of process.argv.slice(2)){const[k,v]=a.split('=');o[k]=v}
globalThis.DATA=require('../../js/data.js');globalThis.MAPGEN=require('../../js/mapgen.js');
const AI=globalThis.AI=require('../../js/ai.js');const SIM=require('../../js/sim.js');
if(!/pts\.length === 1/.test(require('fs').readFileSync(__dirname+'/../../js/sim.js','utf8'))){const fp=SIM.Sim.prototype.findPath;SIM.Sim.prototype.findPath=function(x,y,...a){const r=fp.call(this,x,y,...a);if(!r.part&&!r.pts.length)r.pts.push([(x|0)+.5,(y|0)+.5]);return r}}
let tt=0,tn=0,mx=0;const t0=AI.think;AI.think=(s,p)=>{const a=process.hrtime.bigint();t0(s,p);const d=Number(process.hrtime.bigint()-a)/1e6;tt+=d;tn++;if(d>mx)mx=d};
const P=Object.keys(DATA.PEOPLES),pp=o.people?o.people.split(','):[];
const lv=o.levels.split(',');const sim=new SIM.Sim({map:o.map,size:o.size,seed:+o.seed,players:lv.map((l,i)=>({people:pp[i]||P[(i+ +o.seed)%4],level:l,name:'P'+i}))});
const N=sim.players,ages=N.map(()=>[]),idle=N.map(()=>0),vt=N.map(()=>0),lastAge=N.map(()=>1),long={};const W0=Date.now();
const spent=N.map(()=>({})),vl=N.map(()=>0);const op=sim.pay;sim.pay=function(p,c,m=-1){const t=Object.keys(c).reduce((a,k)=>a-c[k]*m,0);let n='rep';for(const G of ['UNITS','BUILDINGS','TECHS'])for(const i in DATA[G])if(DATA[G][i].cost===c)n=i;spent[p][n]=Math.round((spent[p][n]||0)+t);return op.call(this,p,c,m)};
const f=t=>(t/1200).toFixed(1);let out='';
for(let i=0;i<o.min*1200&&!sim.over;i++){sim.step();
 if(sim.ev)for(const e of sim.ev){if(e.e==='death'&&e.t==='villager')vl[e.p]++;if(+o.v>1&&(e.e==='defeat'||e.e==='noroom'))console.log(f(i),e.e,e.p)}
 if(sim.ev)sim.ev.length=0;
 if(i%20===0){sim.players.forEach((p,k)=>{if(p.age!==lastAge[k]){ages[k].push(f(i));lastAge[k]=p.age}});
  for(const u of sim.units)if(u.t==='villager'){vt[u.p]++;if(u.st==='idle'&&!u.ord){idle[u.p]++;long[u.id]=(long[u.id]||0)+1;if(long[u.id]===25&&+o.v>1)console.log('LONGIDLE',f(i),'p'+u.p,u.id,u.x.toFixed(1),u.y.toFixed(1))}else long[u.id]=0}}
 if(+o.v===3&&i%1200===600){let a={};for(const u of sim.units)if(u.t==='villager'&&u.p===0&&u.ord&&u.ord.farm){const k=(u.ord.ret?'ret-':'')+u.st;a[k]=(a[k]||0)+1;const F=sim.ents.get(u.ord.id),d=sim.dropFor(0,'f',F.x+1.5,F.y+1.5);a.dd=(a.dd||0)+sim.dist(d,F.x+1.5,F.y+1.5)}const g=sim.players[0].stats.gathered.f;console.log('farm',f(i),J(a),'food/min',g-(globalThis.lg||0));globalThis.lg=g}
 if(i%(o.step*1200)===0&&+o.v){console.log(f(i)+' '+sim.players.map((p,k)=>{let v=0,c={},b={};for(const u of sim.units)if(u.p===k){if(u.t==='villager')v++;else c[u.t.slice(0,4)]=(c[u.t.slice(0,4)]||0)+1}for(const x of sim.blds)if(x.p===k)b[x.t.slice(0,3)]=(b[x.t.slice(0,3)]||0)+1;const w=sim.workers(k);
  return p.out?'OUT':`P${k}[a${p.age} v${v} pop${p.pop}/${p.cap} ${R(p.res)} w${w.f}/${w.w}/${w.g}/${w.s}/i${w.idle}/b${w.build} ${J(c)} | ${J(b)} wv${p.ai.waveN||0}]`}).join('\n     '))}
}
function R(r){return ['f','w','g','s'].map(k=>k+Math.round(r[k])).join(' ')}function J(c){return Object.keys(c).map(k=>k+c[k]).join(' ')}
if(+o.v)sim.players.forEach((p,k)=>console.log('P'+k,'gath',R(p.stats.gathered),'trained',p.stats.trained,'lost',p.stats.lost,'spent',J(spent[k]),'vlost',vl[k]));
console.log(`== ${o.map} s${o.seed} ${o.levels} styles ${sim.players.map(p=>p.ai.style)} ages ${ages.map(a=>a.join('/')).join(' | ')} over ${sim.over?JSON.stringify(sim.over)+'@'+f(sim.tick):'no'} idle% ${idle.map((x,k)=>(100*x/vt[k]).toFixed(1))} ai avg ${(tt/tn).toFixed(2)}ms max ${mx.toFixed(1)} wall ${((Date.now()-W0)/1000).toFixed(0)}s kills ${sim.players.map(p=>p.stats.kills+'/'+p.stats.razed)}`);
