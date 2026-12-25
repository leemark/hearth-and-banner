// node test/games.js map size levels seed people : one computer game, prints the result and any fault
const SIM=require('../js/sim.js');const [map,size,lv,seed,ppl='thornwick,eshar,karhold,sunmere']=process.argv.slice(2);const P=ppl.split(',');
let s=new SIM.Sim({map,size,seed:+seed,players:lv.split(',').map((level,i)=>({level,people:P[i%4]}))});const t=Date.now();const log=[];
for(let i=0;i<20*60*45&&!s.over&&Date.now()-t<52000;i++){s.step();s.ev=[];if(i===12000)s=SIM.load(JSON.stringify(s));if(i%200===0)for(const p of s.players)for(const k in p.res)if(!(p.res[k]>=0))throw Error('bad resource '+k+' '+p.res[k]);if(s.tick%7200===0)log.push((s.tick/1200)+'m '+s.players.map(p=>p.out?'out':'A'+p.age+'/'+p.pop).join(' '));}
console.log(map,size,lv,'->',s.over?'winner '+s.over.winner+' at '+(s.tick/1200).toFixed(1)+'m':'undecided at '+(s.tick/1200).toFixed(1)+'m','|',log.join(' | '));

console.log('  sites', s.sites.map(c=>c.t+':'+(c.t==='shrine'?c.owner:c.done?c.by:'-')).join(' '),'| captains',s.players.filter(p=>p.heroLv).map(p=>'lv'+p.heroLv+(p.heroAt?' (down)':'')).join(', '),'| wild left',s.units.filter(u=>s.players[u.p].wild).length);
