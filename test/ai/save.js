// saves half way, reloads, and plays on
globalThis.DATA=require('../../js/data.js');globalThis.MAPGEN=require('../../js/mapgen.js');require('../../js/ai.js');const SIM=require('../../js/sim.js');
let s=new SIM.Sim({map:'green',size:'small',seed:11,players:[{people:'sunmere',level:'normal'},{people:'eshar',level:'brutal'}]});
for(let i=0;i<9*1200;i++){s.step();s.ev.length=0}
const j=JSON.stringify(s.toJSON());s=SIM.load(j);console.log('saved',(j.length/1024|0)+'KB ai',JSON.stringify(s.players[1].ai).length);
for(let i=0;i<4*1200;i++){s.step();s.ev.length=0}console.log('ok',s.tick,s.players.map(p=>[p.age,p.pop,p.ai.style]));
