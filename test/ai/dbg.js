globalThis.DATA=require('../../js/data.js');globalThis.MAPGEN=require('../../js/mapgen.js');require('../../js/ai.js');const SIM=require('../../js/sim.js');
const sim=new SIM.Sim({map:'amber',size:'small',seed:2,players:[{people:'karhold',level:'normal'},{people:'eshar',level:'normal'}]});
const P=Object.keys(DATA.PEOPLES);sim.players[0].people=P[2];sim.players[1].people=P[3];
const st={};let shown=0;
for(let i=0;i<20*1200;i++){sim.step();sim.ev.length=0;for(const u of sim.units)if(u.t==='villager'&&u.ord&&u.ord.ret&&u.st==='idle'){st[u.id]=(st[u.id]||0)+1;if(st[u.id]===200&&shown++<5){const b=sim.dropFor(u.p,u.carry.r,u.x,u.y);console.log((i/1200).toFixed(1),u.id,'p'+u.p,u.x.toFixed(2),u.y.toFixed(2),'fail',u.fail,'rt',u.rt-sim.tick,'path',!!u.path,'drop',b.t,b.x,b.y,b.sz,'free',sim.free(u.x,u.y,u.p),JSON.stringify(u.ord));
 const r=sim.findPath(u.x,u.y,b.x,b.y,b.x+b.sz,b.y+b.sz,.8,u.p);console.log(r.part,JSON.stringify(r.pts));
 for(let y=(u.y|0)-6;y<=(u.y|0)+6;y++){let s='';for(let x=(u.x|0)-8;x<=(u.x|0)+8;x++){const k=y*sim.W+x;const bb=sim.bldAt[k]&&sim.ents.get(sim.bldAt[k]);s+=x===(u.x|0)&&y===(u.y|0)?'@':bb?(bb.t==='farm'?'f':bb.t[0].toUpperCase()):sim.nodeAt[k]?'t':sim.block[k]?'#':'.'}console.log(s)}}}else if(u.t==='villager')st[u.id]=0}
