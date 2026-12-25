// node --experimental-websocket test/view/play.js campaign out : the campaign screens and a mission from start to win, with real clicks
module.exports = async h => {
  const { ev, T, shot, click, wait } = h, at = q => ev(`const e=document.querySelector(${JSON.stringify(q)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}`);
  await ev(`localStorage.removeItem('hearth-and-banner-campaign');GAME.quit();const R=GAME.progress();R.done=0;R.perks=[];R.xp=[0];R.met={};UI.showMenu();return 1`); await wait(400);
  await click(await at('#t-camp')); await wait(300); T('campaign opens', await ev(`return document.querySelectorAll('.road button').length===6&&document.querySelectorAll('.road button:disabled').length===5`)); await shot('camp');
  await click(await at('[data-l=easy]')); await click(await at('[data-go]')); await wait(2500); T('mission starts', await ev(`return GAME.sim.mission&&GAME.sim.mission.id==='embers'&&GAME.sim.mission.level==='easy'`));
  T('someone speaks', await ev(`return !document.querySelector('#talk').hidden`)); await click(await at('#talk')); await wait(200); T('a click brings the next line', await ev(`return document.querySelector('#talk b').textContent==='Tam the scout'`));
  T('saves', await ev(`return GAME.save()`)); await ev(`GAME.load();return 1`); await wait(600); T('loads into the mission', await ev(`return !!GAME.sim.mission&&!document.querySelector('#adviser').hidden`));
  await ev(`const S=GAME.sim,m=S.mission;for(const g of ['food','folk','house','barracks','men'])m.got[g]=S.tick;return 1`); await wait(2300); await click(await at('#adviser li[data-g=camp]')); await wait(300);
  T('a goal shows its place', await ev(`const S=GAME.sim,c=S.ents.get(S.mission.v.site);return Math.hypot(VIEW.cam.x-c.x,VIEW.cam.y-c.y)<6`)); await shot('goal');
  await ev(`const S=GAME.sim,c=S.ents.get(S.mission.v.site),H=S.heroOf(0);for(const g of c.guard){const u=S.ents.get(g);u&&S.killU(u,0)}H.x=c.x;H.y=c.y;H.ord=null;H.path=null;return 1`); await wait(2500);
  T('won', await ev(`return GAME.sim.over.winner===0&&GAME.progress().done===1`)); await click(await at('[data-p=blade]')); T('keepsake kept', await ev(`return GAME.progress().perks[0]==='blade'`)); await shot('won');
  await click(await at('[data-next]')); await wait(300); T('next mission offered', await ev(`return document.querySelector('.brief h3').textContent==='The Bandit Road'`)); await click(await at('[data-go]')); await wait(2000);
  T('second mission, level and keepsake carried over', await ev(`const S=GAME.sim;return S.mission.id==='road'&&S.heroOf(0).lv===2&&S.players[0].perks[0]==='blade'`)); await shot('road');
};
