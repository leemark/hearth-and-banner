// node test/stand.js waveLevel aiLevel seed : a computer player tries to survive the Last stand
const SIM=require('../js/sim.js');const [lv,ai,seed]=process.argv.slice(2);const s=new SIM.Sim({map:'green',size:'medium',seed:+seed,mode:'stand',level:lv,players:[{people:'thornwick'}]});s.players[0].level=ai;s.uc={};const t=Date.now(),log=[];let n=0;
while(!s.over&&s.tick<20*60*32&&Date.now()-t<52000){s.step();s.ev=[];if(s.wave.n!==n){n=s.wave.n;const u=s.units.filter(u=>u.p===0);log.push(n+':v'+u.filter(u=>u.t==='villager').length+'a'+u.filter(u=>u.t!=='villager').length+'r'+s.units.filter(u=>u.p===1).length);}}
console.log(lv,'waves v',ai,JSON.stringify(s.over),(s.tick/1200).toFixed(1)+'m',log.join(' '),'kills',s.players[0].stats.kills);
