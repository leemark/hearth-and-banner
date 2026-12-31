# Hearth & Banner: module contract

The technical reference: what each file owns, its fields, orders, events and functions. New here? Read [AGENTS.md](AGENTS.md) first; [docs/ADDING.md](docs/ADDING.md) has step-by-step recipes. The parts follow the order the game was built in, and a later part adds to the earlier ones.

Isometric RTS for the browser, for one player or for two in a shared peaceful world, inspired by the classic genre. All art, names and sound are original and made in code.
No build step, no libraries. Classic `<script>` files (NOT ES modules: the game must open by double-clicking index.html from file://).
Each file is wrapped in an IIFE with 'use strict' and exposes ONE global. Files without DOM use also set module.exports so node can run them (see js/data.js, the balance data: READ IT FIRST).
The script order is data, mapgen, sim, saga, ai, campaign, homes, land, projects, peace, council, stories, voyages, rails, sky, guide, front, art-terrain, art-buildings, art-roads, art-rails, art-units, art-saga, sky-art, art-voyages, art-council, folk, audio, view, council-ui, ui, book, net, main.

| file | global | what it does | runs in node |
|---|---|---|---|
| js/data.js | DATA | every number and name of the game | yes |
| js/mapgen.js | MAPGEN | makes maps | yes |
| js/sim.js | SIM | the rules, the clock, saving and loading | yes |
| js/ai.js | AI | computer players | yes |
| js/saga.js | SAGA | the story of each person's town: writing it down, its pages, the town as it was at any second | yes |
| js/campaign.js | CAMPAIGN | the six missions | yes |
| js/homes.js | HOMES | homes that grow, and roads (peaceful games) | yes |
| js/land.js | LAND | landscape tools, permissions, previews, access and costs (peaceful games) | yes |
| js/projects.js | PROJECTS | great projects built in stages, and feast days (peaceful games) | yes |
| js/peace.js | PEACE | peaceful games: discoveries, friendship, trade, renown | yes |
| js/stories.js | STORIES | the stories neighbours tell in peaceful games | yes |
| js/voyages.js | VOYAGES | ships that sail to unknown lands, and what they meet (peaceful games) | yes |
| js/rails.js | RAILS | the Age of Steam: railways, factories, steamships, the World's Fair (every kind of game) | yes |
| js/guide.js | GUIDE | help pages and their search | yes |
| js/front.js | FRONT | `stage(map)` -> { sim, home }: the grown town behind the opening screen, a peaceful game nobody plays | yes |
| js/art-terrain.js, js/art-buildings.js, js/art-roads.js, js/art-units.js | ART_TERRAIN, ART_BUILDINGS, ART_ROADS, ART_UNITS | paint sprites and ground, and cache them | no |
| js/art-rails.js | ART_RAILS | track, engines, coaches and wagons | no |
| js/sky.js | SKY | the hour, season and weather, worked out from the sim; only for the eye | yes |
| js/sky-art.js | ART_SKY | rain, snow, mist, dust, the light of the hour, glowing windows | no |
| js/art-voyages.js | ART_VOYAGES | pictures of the voyages: scenes, the chart, the crew, the finds | no |
| js/art-saga.js | ART_SAGA | the pictures in the book | no |
| js/folk.js | FOLK | townspeople out for a stroll, and animals from the voyages; only for the eye | no |
| js/audio.js | AUDIO | makes and plays all sound and music | no |
| js/view.js | VIEW | camera, drawing, fog, minimap, map input | no |
| js/ui.js, index.html, style.css | UI | panels, menus, windows, tooltips, keys | no |
| js/book.js | BOOK | the book and the film of the town | no |
| js/net.js | NET | playing with a friend | for its test |
| js/main.js | GAME | the frame loop, starting, saving, passing on events | no |

Test pages and scripts live in test/, one folder per module.
The browser tab icon is icons/favicon.svg (a banner with a hearth fire). favicon-48.png (for browsers without SVG icons) and apple-touch-icon.png (180 px on wine wood, for phone home screens) are rendered from it: remake both when it changes.

## Coordinates
World = tile floats (x,y), map is W x W. Screen iso at zoom 1: sx=(x-y)*32, sy=(x+y)*16 (tile 64x32). Height z in tiles raises by z*26 px.
Screen right = world (+x,-y). Light comes from the screen LEFT: faces toward lower-left (+y side) are light, faces toward lower-right (+x side) are darker. Shadows fall to screen right.
Depth sort key: x+y of an entity's CENTRE. In a game for one the person is p=0. In a shared world the second person is p=1, and `sim.me` says who is at this screen.

## Look
Opening screen: `#front` (the menu) or `#board` (the choices for a new game), never both; `UI.showMenu()` always opens the menu. `GAME.startDemo(map)` puts up the town behind it, on the land last chosen (`UI.land()`), and choosing another land shows that one. While `GAME.demo` is true nothing on the map has bars. Its panels are plain and dark, with the body font; the blackletter is kept for the game's name.
Rich, painterly, warm storybook miniatures with crisp dark-brown soft outlines (rgba(40,22,14,.6)), like a hand-painted 1990s isometric RTS seen at retina resolution. Never flat clip-art. Player colour is on cloth, banners, trims, shields, roof edges.
HUD: dark wine wood (#34182a / #4a2438), brass (#d9a441), bone text (#f1e6cf). Title font "Grenze Gotisch", body "Alegreya Sans" (Google Fonts link, with local fallbacks, must work offline).

## MAPGEN.generate({map:'green', W, seed, players:n}) -> {terr:Uint8Array(W*W), nodes:[{t,x,y}], starts:[{x,y}]}
terr: 0 ground a, 1 ground b, 2 earth c, 3 sand, 4 water (blocks); the sim adds 5, a bridge over water (see Neighbour stories). Index y*W+x. starts = integer top-left tile of each 4x4 town centre.
Nodes with integer tile x,y for tree/gold/stone/berries (block their tile); sheep/deer have float centre positions. Deterministic from seed. Fair starts, all land-connected.

## SIM (js/sim.js)  20 ticks per second, SIM.DT=0.05
`sim = new SIM.Sim({map,size,seed,players:[{people,level|null,name,human}],rich:bool,mode,level,revealed,tame})` (level null = a person; `human` marks a person other than player 0; mode 'peace', 'stand' or, for conquest, anything else; `level` at the top is the strength of the Last stand waves; `tame` leaves out the wilds). `sim.step()`; `sim.toJSON()`; `SIM.load(json)`.
Fields: W, tick, map (theme key), terr, block (0 free,1 blocked,2 gate), nodeAt (Int32Array tile -> node id or 0), blds arrays below, fog (Uint8Array for whoever is looking; `sim.fogs[p]` for each person: 0 unexplored,1 explored,2 visible), over (null or {winner:p, why:'conquest'|'wonder'|'fair'|'stand'|'mission'}), revealed (bool: no fog).
sim.units, sim.blds, sim.nodes: arrays. sim.ents: Map id->entity. sim.proj: projectiles. sim.players: array.
- unit {id,k:'u',t,p,x,y,px,py (previous-tick position, interpolate),hp,f (facing, radians, world atan2(dy,dx)),st:'idle'|'walk'|'attack'|'work', at (tick the last swing started), wk ('w','g','s','f','farm','build': kind of work when st='work'), carry:{r,n}|null, ord:{t,...}|null, q:[]}
- building {id,k:'b',t,p,x,y (integer top-left tile),sz,hp,done:bool,prog 0..1,flip (optional true for the other facing direction),queue:[{k:'u'|'t',id,left,total}],rally:{x,y,id}|null,food (farm),seen (one bit for each person who has seen it; ask `sim.saw(e)`), wonderT, hurt (tick last hit)}
- node {id,k:'r',t,x,y,n (left),max}  (animals: float centre x,y, plus px,py,f; others integer tile)
- projectile {x,y,tx,ty,sx,sy (start),k:'arrow'|'javelin'|'rock'|'bullet'|'ball' (a unit's or building's `shell`, else by class; speeds in SPEED, sim.js),t (0..1 progress),dist}
- player {i,p:index,people,level,name,color (hex),res:{f,w,g,s},age 1..6,techs:{id:true},pop,cap,out:bool,stats:{kills,lost,razed,trained,gathered:{f,w,g,s}},ai:{} (free for AI, plain JSON),price:{f,w,s} (gold per 100),alert:{x,y,tick}|null (last time hit)}
Queries: sim.us(p,type) final unit stats {hp,atk,ma,pa,rng,spd,time,...}; sim.bs(p,type) building stats {hp,...}; sim.costOf('u'|'b'|'t',id) -> cost; sim.whyNot(p,type,x,y) a sentence when canPlace says no; sim.afford(p,cost); sim.most(p) largest population allowed; sim.buyPrice(p,r) and sim.sellPrice(p,r) gold for 100 at the market; sim.missing(p,cost)->res key or null; sim.canPlace(p,type,x,y)->bool (people: explored ground only); sim.free(x,y,p) tile walkable; sim.lock(p,'u'|'b'|'t',id) -> null if available, else short reason string (e.g. "Needs Kingdom Age"); sim.techsAt(p,btype) -> tech ids not yet done and not superseded; sim.enemyNear(p,x,y,r) -> nearest visible enemy unit; sim.workers(p) -> {f,w,g,s,idle,build}; sim.dist(entity,x,y); sim.nearestNode(kindRes or type,x,y,maxR) reachable node; sim.dropFor(p,res,x,y) nearest drop building.
Commands: `sim.cmd(p, o)` returns true or an error string. ids = unit ids, q = append to the order queue (later parts add more orders):
{c:'move',ids,x,y,q} {c:'amove',ids,x,y,q} {c:'attack',ids,id,q} {c:'gather',ids,id,q} (node or own farm) {c:'build',ids,t,x,y,q,flip?} places a foundation, pays, sends builders {c:'help',ids,id,q} build or repair {c:'drop',ids} return cargo {c:'stop',ids} {c:'delete',ids:[any own]} {c:'train',b,id} {c:'research',b,id} {c:'cancel',b,i} {c:'rally',ids:[buildings],x,y,id} {c:'trade',buy:'f'|'w'|'s'} (100 for price gold) {c:'trade',sell:..}
Events: sim.ev array of {e,x,y,p,...}, drained by GAME each frame and given to VIEW.event, AUDIO.event, UI.event:
hit{x,y,p(victim),k:'m'|'p'|'siege',b:bool building} shot{k} chop|mine|dig|hammer (work strokes, x,y) death{t,x,y,p,f} collapse{t,x,y,sz,p} treefall{x,y} placed{t,x,y,sz} built{t,x,y,sz,p,id} trained{t,x,y,p,id} tech{id,p} age{age,p} alert{x,y,p,k:'unit'|'bld'} wonder{p,x,y} (completed, not in peaceful games) wonderlost{p} defeat{p} over{winner,why} noroom{p} farmdry{p} impact{x,y} (rock lands)

`{c:'turn',id}` reverses one living building owned by the issuing player. This works from the foundation onwards. `sim.canTurn(type)` excludes walls and gates, which follow the neighbouring walls. The optional `flip` field lives on the building and participates in `sim.hash()`. The preview changes only `VIEW.mode.flip` until the build order. A missing field gives the original picture in existing saves. Draw buildings, their attached details and lit windows reflected about the north corner’s screen X. The occupied tiles, routes, resources and work all stay in place.

`{c:'relocate',id,x,y,flip?}` moves a single finished building of the issuing player in peaceful games. Coordinates are integer tiles at the top corner. `sim.moveError(p,b,x,y)` returns a reason or null for the preview and the order. `plotError` is shared with ordinary placement. Only a move can overlap the building itself. Moves cannot replace walls, displace people or remove roads and rails. The same object keeps its id, occupants, queue, work, facing and rally point. An explicit boolean `flip` can change the facing with the move. The two positions are stamped in order, paths to the building are dropped, sight and local comforts refreshed, and `relocated{id,p,t,x,y,sz}` invalidates screen caches. The hash includes building coordinates. `VIEW.mode` uses `{m:'place',t,move:id,flip}` for this one placement, including a single wall segment.

## AI: `AI.think(sim, p)` called by SIM once every 10 ticks per computer player (it staggers itself more by level). Uses only sim queries and sim.cmd. State in sim.players[p].ai (plain JSON).

## ART (all return cached canvases, drawn at 2x: `ss`=2)
sprite = {c:canvas, ax, ay, w, h}: logical px sizes; draw with ctx.drawImage(c, sx-ax, sy-ay, w, h).
- ART_TERRAIN.chunk(sim, cx, cy) -> canvas for screen rect [cx*512, cy*512] size 512x512 logical iso px at zoom 1 (plus 1px bleed is caller's job), organic ground with soft blends, grass tufts, flowers, shoreline foam; transparent outside the map. null if no land there.
- ART_TERRAIN.node(sim, node) -> sprite, anchor = ground point at tile CENTRE (animals: feet centre). Trees have several variants by position hash; gold/stone/berries shrink with n/max. ART_TERRAIN.stump(theme) -> sprite. ART_TERRAIN.water(ctx, sim, t, view{x0,y0,x1,y1 in iso px}) draws cheap animated glints. ART_TERRAIN.color(sim,i) -> css colour for the minimap tile.
- ART_BUILDINGS.get(type, color, age, opts{prog 0..1 (1=done), seed, food 0..1 (farm), nb (walls: bitmask of joined neighbours 1=-x 2=+x 4=-y 8=+y), icon}) -> sprite, anchor = the footprint's TOP corner tile point (x,y). prog<1 shows staged scaffolding. ART_BUILDINGS.rubble(sz)->sprite. ART_BUILDINGS.fx(type) -> {smoke:[[dx,dy]] , flag:[[dx,dy]]} logical px offsets from the anchor for chimney smoke and waving flags (VIEW animates them), ART_BUILDINGS.shadow(type) -> height in tiles for ground shadow.
- ART_UNITS.get(type, color, age, f (world facing), st, frame, extra{carry:'f'|'w'|'g'|'s'|null, wk}) -> sprite, anchor = feet centre. ART_UNITS.frames(st) -> number of frames (idle 1+, walk 8, attack 6, work 6). ART_UNITS.corpse(type,color,f) -> sprite. Humans are about 27px tall at zoom 1, cavalry about 38, siege about 60 wide.
- ART_*.icon use: UI draws get(...) sprites scaled into buttons.

## VIEW: `VIEW.init(canvas, miniCanvas)`, `VIEW.setSim(sim)`, `VIEW.draw(alpha, now, sim)`, `VIEW.event(ev)`, `VIEW.cam {x,y,z}` (world tile centre, zoom .5..2.2), `VIEW.centerOn(x,y)`, `VIEW.pick(sx,sy)` -> entity|null, `VIEW.toWorld(sx,sy)` -> {x,y}. Owns rendering, particles, fog, minimap, selection rings, hp bars, mouse/touch/keyboard camera and map input.
State shared with UI: `VIEW.sel` (array of ids; entities can die), `VIEW.mode` (null | {m:'place',t,flip?} | {m:'amove'} | {m:'rally'}, {m:'road'}, and two more below), `VIEW.setMode(m)`, `VIEW.select(ids)`, `VIEW.onSelect` callback, `VIEW.say(text)` = UI.toast. `VIEW.inputOn` bool. Also `VIEW.toScreen(x,y)`, `VIEW.ping(x,y,colour)`, `VIEW.zoom(factor)`, `VIEW.prefs {scroll,speed,edge}` (the Map controls), `VIEW.fresh()` (the same world was sent again) and `VIEW.quality` (.65 to 1, lowered by itself when frames are slow).
## UI: `UI.init()`, `UI.setSim(sim)`, `UI.update(sim)` (called ~10x/s; cheap diffing, never rebuild a button under the pointer), `UI.event(ev)`, `UI.toast(text,kind)`, `UI.showMenu()`, `UI.hideMenu()`, `UI.over(sim)`, `UI.broken(saved)` (the frame loop failed about 60 times in a row: `main.js` stops saving and this window offers to load the page again), `UI.key(e)` -> true if handled. Calls GAME.
DOM ids made by index.html: #view (full-window canvas), #mini (minimap canvas), #hud. The map canvas is full-window under the HUD.
## AUDIO: `AUDIO.start()` (from first click), `AUDIO.event(ev, vol 0..1, pan -1..1, me)` (`me` is `sim.me`, the player at this screen: it decides whose news is heard, and is 0 when left out), `AUDIO.ui(name:'click'|'select'|'order'|'error'|'place')`, `AUDIO.setSfx(0..1)`, `AUDIO.setMusic(0..1)`.
## GAME (main.js): `GAME.start(opts)`, `GAME.sim`, `GAME.speed` (1,1.5,2,3), `GAME.setSpeed`, `GAME.pause(bool)`, `GAME.paused`, `GAME.save()`->true, 'full' (the browser has no room; the town is kept in memory until the page closes) or false, `GAME.townFile(id)` or `GAME.worldFile(code)` the solo or shared backup as text (current game if omitted), `GAME.addTown(text,separate=false)` -> true, `'full'` for a temporary copy, a sentence for an unreadable file, or false for a duplicate shared link, `GAME.hasSave()`, `GAME.load(id)`->bool (the latest town without an id), `GAME.towns()` (the list, latest first), `renameTown`, `dropTown`, `townName` (see Saving), `GAME.quit()` (to title), `GAME.cmd(o)` -> sim.cmd(sim.me,o) with error toast + sound, `GAME.demo` (bool: title-screen backdrop is running). In a shared world `GAME.cmd`, `setSpeed` and `pause` go through NET. Also `startMission(i,level)`, `missionWon(sim)`, `pickPerk(i,k)`, `progress()` (campaign), `hostNew(opts)`, `hostNow()`, `joinShared(code,name,people,town)`, `shared()`, `loadShared(code)`, `renameShared(code,name)`, `dropShared(code)` (with a friend), `resign()`, `startDemo()`.
opts: {map,size,opponents:1..3,level,people,rich,mode,seed?,town?}

## Second round (binding)
- data.js: new building `chapel` (3x3, trains `healer`), new unit `healer` (cls 'healer', heals nearby own units; st 'work' with wk 'heal'). BUILD_MENU has 15 entries, which is all a page can show. WALL_MENU is the "Defence" tab: palisade, wall, gate, tower, castle, foundry, bastion.
- Sheltering: BUILDINGS[t].gar = capacity (tc 15, tower 5, castle 20, bastion 8). b.gar = array of unit objects inside (not in sim.units/ents). Each archer or villager inside adds an arrow (up to 5). They heal inside.
  sim.cmd: {c:'garrison',ids,id,q} walk in; {c:'ungarrison',b} everyone out (they return to their old job); {c:'ungarrison',b,i} just one; {c:'bell'} = all villagers shelter, or if the bell is already rung (player.bell true) all come out and go back to work.
- {c:'patrol',ids,x,y} walks between here and there, attacking on the way. {c:'hold',ids,on:bool} sets u.hold: fights only what is in reach, never chases.
- VIEW.mode adds {m:'garrison'} (click own shelter), {m:'patrol'} (click ground). Alt+right-click a shelter = garrison.
- Events: garrison{p,x,y,id} bell{p,on} heal{x,y,p} (small, about once a second per healer).
- Mode 'stand' (Last stand): sim.wave {n,total,at}; players[1].raid; event wave{n,total,x,y,p}; over.why 'stand'. GAME.start opts.mode 'conquest'|'stand'|'peace'.

## Third round: Captain and exploration (binding)
data.js: units `hero` (the Captain) and `wolf`; SPELLS (cry, strike, light), HERO_XP, HERO_BACK, SITES (chest, camp, ruin, shrine).
- Every real player starts with one hero. hero unit extra fields: lv 1..5, xp, cds:{cry,strike,light} = tick when ready again. player.heroId = id or 0; player.heroAt = tick when a fallen hero returns (0 if alive). Heroes cannot be trained.
- `sim.cmd(p,{c:'cast',id,a:'cry'|'strike'|'light'})` -> true or error string ("Not ready yet", "Needs level 2").
- Any unit may have `buff` = tick until which War cry works on it, and `stun` = tick until which it is stunned (compare with sim.tick).
- Sites: `sim.sites` array and in sim.ents: {id,k:'s',t:'chest'|'camp'|'ruin'|'shrine',x,y (float centre, feet), done:bool (looted/explored; shrines never), owner:p|-1 (shrine), cap:{p,v 0..1}|null (capture or exploring progress), seen (bits, as for buildings), by:p (who took it), guard:[ids]}. They do not block; not attackable, not selectable for orders except being looked at. Right-click a site = move there (amove for soldiers).
- A neutral player exists as the LAST entry of sim.players: {wild:true, name:'The wilds', color:'#8b7f6c'}; owns wolves and bandits (footman/spearman/archer). Never show it in tables, scores or opponent lists. It has no town.
- Events: cast{a,x,y,p,id,r} loot{t:'chest'|'camp'|'ruin',x,y,p,text} (text is a ready sentence for the player, e.g. "The Captain found 150 gold") capture{x,y,p,from} level{x,y,p,lv,id} herodown{x,y,p} heroback{x,y,p,id}
- ART_BUILDINGS.site(t, color|null, done) -> sprite (anchor = ground centre). ART_UNITS.get handles 'hero' (extra.lv 1..5 richer gear) and 'wolf' (idle, walk, attack); hero st 'work' wk 'cast' = weapon raised high.

## Peaceful mode (js/peace.js, `mode:'peace'`)
`sim.peace` (plain JSON: friendship `f`, `met`, `want`, `won`, renown `fame`, trade `earned`) exists only in this mode, so `if (sim.peace)` is the test everywhere. `sim.foe(p,q)` answers who may fight whom; nothing else should compare owners for hostility. Players carry `disc` (known) and `study` (current, progress, plan). Commands: `route {ids,id}` (traders to a neighbour's town), `study {id}` (a far one plans the way), `send {q}` (what neighbour q asked for), `gift {q}` (100 gold; to a person, 100 of `r`), `ask {q,r}` (a person only), `write {b,id}` (a book from DATA.BOOKS). Events: found{id,p} book{id,p,b} marvel{t,p,id} met{q,p,text} friends{q,p,rank,text,gift} want{q,p} thanks{q,p,text} gifted{q,p,text} (from the other person) traded{p,x,y,n} peacewin{id,p,n}. Reaching a way to win does not set `sim.over`. Discoveries and charms live in DATA (`DISC`, `CHARMS`, `CITY_MENU`); goals and ranks in PEACE.

- `PEACE.of(s,p)` identifies a player’s seat. `PEACE.computer(s,q)` identifies a computer neighbour even when a test bot plays one of the human seats.
- Each pair shares one friendship score. `PEACE.meet` introduces both human players when either finds the other, including an older save where only one had made contact. At 85 points the players are allies. Computer neighbours still require four completed stories each.
- `DATA.FRIENDSHIP` sets the pace. A trader earns 2 points on a visit between people and 0.6 with a computer town. Changing a loaded trader’s route brings the gold home before the next visit. `train {b,id:'trader',q?}` can name a known neighbour. The queue keeps the optional seat as `to` until the trader leaves the market. Ordinary traders still pick their own route.
- Each half minute a road between the two players adds one point, counted once for the pair. `PEACE.gain` applies the best friendship multiplier of the two players. Sending the requested resource through Give is the same as answering the request. The gift and help bonuses do not stack on one transfer.
- `PEACE.of(s,p).next` is the next time a computer town can ask that player for goods. Requests are at least six minutes apart, with two minutes between a request and a new story. `PEACE.quiet` allows a minute after meeting or finishing a question. Existing saves already store `next` and `taleAt`.

Libraries have `gar` (4 villagers, sent in with `garrison`, out with `ungarrison`). Scholars add `DATA.SCHOLAR` knowledge a minute each, up to `SCHOLARS_MAX`, unless their library is writing: a queue entry `{k:'w',id,left,total}` whose `left` is seconds of one scholar's work. Finished books are in `player.books` (missing in older saves). Libraries are not shelters for the town bell.

## World Council (js/council.js, `COUNCIL`)

`DATA.COUNCIL` holds the prices, benefits, times in seconds and limits. Only in peaceful games, and only the human seats in `sim.seers()`. The rules work identically for either host. `COUNCIL.state(s)` returns a temporary starting table until the first successful order. Never store it just for opening the window. Once present, `sim.peace.council` is plain JSON inside `peace` in both local saves and v1 backups. An older town has no such field. Existing victory flags, town names, seats, buildings and discoveries are independent.

All orders have `c:'council'` and an action `a`. The sim checks ownership, costs and the current round, stage or serial. The UI never supplies a goal, a reward or another player’s vote.

- `propose {round,key}` takes one of `offers(s)`, `more {round}` draws again, `agree` and `decline` answer a proposal. `leave` suggests ending a live plan and `stay` cancels that suggestion. All answers carry `{round,key}`. The deterministic draw uses seed, round and available activities without advancing `s.rng`. A plan stores `by,live,id,key,jobs[{k,p,n,got}]` and an optional `leave`. One job per seat or both jobs in a solo town. `won` counts completions and `recent` keeps at most six. The Council observes actual arrivals (`trainin`, `voyage` home, `PEACE.route`), library scholars, roads, Captains, harvests and visitors.
- `fund {id,stage}` pays for one side of a work. `works[id]={stage,sides:[{paid,done}]}`, progress in ticks of work. `staff {id,stage}` sends builders. Each stage waits for all sides and gives a permanent bonus to the players. `staff {id}` with a resource key assigns a renewable job instead. Optional `ids` limits the choice to the player’s spare villagers. `recall {id}` releases that crew. A villager’s `{t:'civic',id:buildingId,job,stage,prev}` walks to the site and returns to its old orders when released. The drawing has no separate building or footprint.
- `gates {open}` controls tourism and `host {id}` spends a pass or goods. `towns[p]` holds gates, next arrival, visitors, income, passes, festivals, optional current and previous parties, harvest progress (`crop`) and total production (`stock`). Times are absolute ticks. `run(s)` follows `PEACE.run` once a second. Both towns receive the joint bonus before either celebration ends.
- `offer {serial,q,send,give,take,get,limit}` proposes a swap of two loads (`send,take` are resource keys, `give,get` amounts). `limit` is 5 or 0 for open-ended. `accept`, `hold` and `end` need `serial` too. There is one `deal`, with `by,q,live,held,next,done` and the terms, and a count of `shipments`. No partial swaps. A road between markets or centres, or a visit along this pair’s trade route, can deliver after the interval. Solo deals are five equal loads with a computer ally.
- Events are `council {text,p?}` (no `p` means both), `adventure {p,id}`, `festival {p,id}`, `worldwork {id}`. The last three go in the town story. `COUNCIL_UI.mount` handles the five tabs, chat and live meters. `ART_COUNCIL.picture` paints invitations and `centre` draws completed stages and scaffolds. `FOLK` touring parties are decorative. `sim.hash()` includes Council state and current crew assignments. The rules mark includes `COUNCIL` and its list of plans. A paused guest finishes stepping to the host’s last tick so votes on that tick can be applied.

## Trees and waterways (js/land.js, `LAND`)

- `{c:'land',a,x,y,x2?,y2?,id?,expected?}` works in peace. `a` is `move`, `clear`, `plant`, `dig` or `fill`. `DATA.LANDSCAPE` lists the discovery per tool, cost per changed tile and maximum rectangle area. Coordinates are integer tiles. The rectangle includes both corners and defaults to one tile. A move uses the first point and `id` for a specific tree and the second for its destination, with no distance limit.
- `LAND.lock(s,p,a)` checks the town’s own discoveries. `LAND.plan(s,p,order)` returns `{tiles,cost,no,expected?}`. `no` is null on success or a reason to show. `tiles` are row-major indices. `expected` is the list of tile indices (tree ids for clearing) joined by commas. The preview in `VIEW.mode` sends that list back on **Apply**. The host plans again and rejects a changed selection before charging anything.
- The plan checks explored ground, people, woodcutters, structures, roads, track, deposits, sites and bridge approaches. Before adding obstacles it compares the connected ground around people and places, including other towns. Filling starts at a bank and checks `PROJECTS.shore` on the resulting coast.
- `LAND.cmd` updates the existing terrain and resource records, payment, `nodeAt` and `block`. A transplant keeps the node id and the remaining wood. Walkers keep their orders and take fresh paths around obstacles. The sim forgets cached computer routes. A moved tree stores its original tile in the optional `grove` field (sixth element of its compact node array) so its appearance travels with it. No new top-level save fields are needed. Peaceful hashes include terrain and trees, and `mark()` in net.js includes the landscape rules.
- `landscaped{p,a,tiles,start}` marks the changed ground, including the source index `start` for a transplant. The terrain array changes identity to refresh shore and woodland shading. The view redraws nearby chunks and the minimap.

## Homes and roads (js/homes.js, `HOMES`)
Peaceful games only. `PEACE.run` calls `HOMES.run(sim, P)` once a second for each town. The numbers are `HOMES`, `HOME_KEEP` and `ROAD` in data.js (`DATA.HOMES` is the table, the global `HOMES` is the module).
- **House fields:** `lv` (missing or 1 cottage, 2 townhouse, 3 manor), `grow` (seconds of work left on the next step), `noway` (computer towns: how many buildings there were when no road was found), `ch` (the comforts near it, kept by peace.js). A home never shrinks. `player.stay` means homes wait to be asked.
- **A step needs** the age, enough comforts, a road that reaches the town centre or a market, a finished building for each of `goods`, and food and gold paid once. `needs(sim, b)` returns `{to, list:[{ok,t}], ready, short}`, or null for a manor. The words in `list` are shown to the player. At most two homes at a time begin by themselves, and only while `HOME_KEEP` stays in the stores (twice that for computer towns).
- **Brings:** `pop` through `room` in `sim.count()`, `know` and `fame` through `sum` in `sources` and `fameRate` (peace.js).
- **Roads:** `sim.road` is a Uint8Array of owner + 1 for each tile, and `sim.roadV` goes up with every change so that VIEW can cache. They block nothing, a building placed on one removes it (gates do not), and units go `ROAD.speed` times as fast on them, whoever laid them. Saved as `roads`, a flat list of index and owner + 1. Not on water or bridges, trees, or another town's road.
- **Commands:** `road {x,y,x2,y2}` a straight line in any direction, up to `ROAD.max` tiles; it lays what is missing as far as the wood goes, or takes the road up when there is nothing to lay. `lane {ids}` lays the shortest road from these homes. `grow {ids}`. `stay {on}`.
- **Event:** `grown{id,p,lv,x,y}`.
- **For the screen:** `sketch` says what a drag would do, `linked(sim,p)` which of the player’s road tiles reach the town, `connected(sim,p,q)` whether a continuous road made of either player’s tiles joins completed markets or town centres, `beside(sim, b, on)` 0 no road, 1 one that leads nowhere, 2 a good one.
- **Computer towns** `pave` one pleasant home every 12 seconds.
- **Drawing:** `ART_ROADS.get(mask, look)`, with `look(age)` earth, cobbles or flagstones; bit n of the mask is the n-th of `ART_ROADS.DIR`. Larger homes are the sprites `townhouse` and `manor` in art-buildings.js, chosen by `artOf(b)` in view.js; they are not entries in BUILDINGS.
- **Townspeople:** `FOLK.update(sim, seconds, sees)` returns the people to draw. They are not saved, cannot be selected, and differ between two friends' screens.
- **Tests:** `homes` in sim.test.js; `test/net.js` lays roads in a shared world; `test/peace.js` prints homes and roads.

## Fine places (js/peace.js)
Town pieces of peaceful games that cost gold alone. They are ordinary entries in `BUILDINGS`, listed in `FINE_MENU`, with these fields:
- **`fine`:** renown a minute for each one (`PEACE.fineFame`). A building with `fine` never counts toward the next age.
- **`more`:** how much dearer each further one of the kind gets, as a part of the first price. `sim.costOf('b', t, p)` gives what the next one costs player `p`; without `p` it is the first price. A foundation that cost more keeps it in `b.paid`, for the refund.
- **`works`:** effects for the whole town, once for each kind, as for the engine house.
- **`walk: 1`** on the square: like a farm it blocks nobody and is drawn under people. A road may cross it (`canRoad`), and roads under it stay.
- **Fireworks:** `fireworks` needs a finished `palace`, costs `showCost` (numbers in `SHOW`) and sets `player.show`, the tick from which the next are allowed. `showLock` says why not. `sim.peace.sky[p]` is the tick until which rockets go up; view.js draws them (`rockets`). Event: `fireworks{p,id,x,y}`.
- **Winning:** one of every kind is the goal `beauty`. Computer towns do not build fine places.
- **Tests:** `fine` in sim.test.js; `test/net.js` lays out a square and lets off fireworks in a shared world; `test/peace.js` prints the gold in the stores every ten minutes and what was spent on them.

## Great projects (js/projects.js, `PROJECTS`)
Landmarks of peaceful games, raised in four stages by villagers. The numbers are `PROJECTS`, `PROJECT_REACH`, `PROJECT_FAME`, `PROJECT_MENU` and `FEAST` in data.js (`DATA.PROJECTS` is the table, the global `PROJECTS` is the module). The building itself is an entry in `BUILDINGS` with `project: 1`, whose cost and time are those of the first stage.
- **Building fields:** `stage` (stages finished, 1 to 4; set when the foundation is done) and `step` (0 to 1 while people work on the next one, missing otherwise). `!b.done` is still only the first stage. Code that asks "does this need builders" has to look at `!b.done || b.step != null`.
- **A stage** has `n`, `age`, `cost` (paid once when it begins), `time` (seconds of one villager), `fame` (renown at once) and any of `charm` (a comfort from `CHARMS`), `fx` (as for discoveries, added in `sim.fx`) and `pop` (added by `room` in `sim.count()`). What earlier stages bring stays while the next is built.
- **Comforts** come from `charms(b)` and reach `reach(b, kind)` tiles from its edge, further with every stage. `bells` reach the whole map.
- **Shore:** a building with `shore: 1` may only stand where `shore(sim, x, y, sz)` finds open water: it returns the side the water is on (0 +x, 1 +y, 2 -x, 3 -y) or -1.
- **Commands:** `stage {b}` begins the next stage; `help {ids, id}` sends builders, as for a foundation. `feast` holds a feast day: it needs a finished project, costs `feastCost` and sets `player.feast`, the tick from which the next is allowed.
- **Events:** `stage{p,id,t,n,last,x,y}` a stage is finished, `feast{p}`. A later stage that begins sends `placed`, as a foundation does.
- **Winning:** two finished projects are the sixth goal, `works`. Computer towns do not build projects.
- **Drawing:** the sprites are `cathedral1` to `cathedral4` and so on, chosen by `artOf(b)` in view.js; the plain name gives the finished one, for icons and placing. Work in progress shows the next stage with scaffolding around the new part only. `haven(b)` in view.js finds room for the harbour's pier (`ART_BUILDINGS.pier`), its moored boats and the ship that sails out and back (`ART_BUILDINGS.ship(kind, side, color)`). These, the birds and the flowers at the doors (`bloom`) are only drawn: the rules know nothing of them, nobody can walk on the pier, and two friends may see the ship in different places. A feast uses the drawing of a fair, `sim.peace.fest`.
- **Tests:** `projects` in sim.test.js; `test/net.js` finishes one and holds a feast in a shared world; `test/peace.js` prints stages and feast days.

## Great voyages (js/voyages.js, `VOYAGES`)
Peaceful games only. Ships sail from a Grand Harbour (any finished stage) to lands that are not on the map. The numbers and names are `VOYAGE`, `CRATES`, `CREW`, `LANDS` and `FINDS` in data.js; the words are `SEA` (things met at sea) and `LAND` in voyages.js, where a comment lists every field. A ship is not a unit: it is plain JSON, moved on by `PEACE.run` once a second.
- **State:** `PEACE.of(sim, p).sea = {been: {land: visits}, met: {id: times}, ships, logs, n}` and `player.finds = {id: tick}`. Both may be missing in a save. `peek` reads the state and never changes it, so the screen uses that.
- **A ship:** `{n (0 or 1), to, crew, hold, leg: 'out'|'home', left, all, marks, ask, at, log, got}`. `ask {k: 'sea'|'land', id, node}` waits for an answer, for ever, and nothing moves meanwhile. A ship that is home becomes a log (`home`, `fresh`, `got`), of which the last twelve are kept.
- **Commands:** `sail {to, crew, hold: {food, timber, goods}}`, `helm {n, i, at}` answers ship n; `at` guards against answering a later question by mistake.
- **Event:** `voyage{p,n,k,text,to,fresh,x,y}` with k `sail`, `ask`, `said` (an answer was given; its outcome is the end of the log) or `home`.
- **Nothing is lost:** no ship sinks, nobody dies, and short food costs only time. Goods, renown, knowledge and finds count when the ship is home.
- **Effects:** `FINDS[id].fx`, as for discoveries, added in `sim.fx`. Charting every land is the seventh goal, `world`. Computer towns do not sail.
- **For the screen:** `view(sim, p, n)` a ship and its question, `entry(e)` a line of a log in words, `lock(sim, p, land)` why no ship can go, `price`, `need`, `time`.
- **Drawing:** `ART_VOYAGES.scene(canvas, key, color)`; each `sc` in `SEA` and each land has a key, and `open` is the open sea. `chart`, `face`, `find`, and `sprite(id, left, frame)` for the map. In view.js `sea(b)` draws the ship that leaves and returns, and `finds` the plants and treasures; `FOLK.pets` moves the animals. The rules know nothing of any of these.
- **Tests:** `node test/voyages.js`; `test/net.js` sails in a shared world; `test/peace.js` prints voyages (`NOSEA=1` leaves them out). `test/voyages/sheet.html` shows every picture.

## The Age of Steam (js/rails.js, `RAILS`; js/art-rails.js, `ART_RAILS`)

- `RAILS.moveError(s,b,x,y)` checks that a station with track stays beside the same line and incoming trains can reach it. `RAILS.moved(s,b)` brings waiting trains to the new platform and replans incoming trips to the same station. The track itself stays in place.
The sixth age, in every kind of game. The numbers are `RAIL`, `FACTORY`, `DOCK`, `FAIR` and `STEAM_MENU` in data.js. In a peaceful game a building with `idea` waits for that discovery; elsewhere only its age counts. (`disc` is different: such a building exists only in peaceful games.) `most` limits how many of a building one player may have.
- **Track** is not a building. `sim.rail[tile]` holds owner + 1, `sim.railV` changes with it, and it blocks nobody, but nothing except your own gate may be built on it. `sim.torn` lists what enemies tore up and the railwaymen will mend. `joined(sim, x, y, dx, dy)` says whether two tiles are linked, and both the trains and the drawing ask it.
- **Trains** are units of type `train` that never use `findPath`. The head of rails.js lists their fields (`way`, `s`, `run`, `to`, `at`, `on`, `folk`, `load`, `stay`, `next`) and those of stations, factories, docks and the Fair. People aboard are out of `sim.units`' way as they are inside a building, and step out alive if the train is destroyed.
- **Asking:** `stations(s, p)`, `trains(s, p)`, `linked(s, b)` (stations that trains from b can reach), `link(s, p, b, to)` (the tiles a button would lay), `sketch(...)` (what dragging would lay), `riders(s, p, b, units)` (who would be quicker by train), `works(s, b)`, `fairAt(s, b)`, `docks(s, b)`, `price`, `fare`.
- **Commands:** `rail {x, y, x2, y2, off}` lays or takes up a stretch, `link {b, to}` lays track from a station to the nearest unlinked one or to `to`, `line {ids, id}` sends trains to a station next, `stop {ids}` holds a train and `stop {ids, go: true}` lets it run again, `ride {ids, id}` sends people to a station by rail, `want {b, r}` chooses what the steamship brings. `garrison` puts villagers to work in a factory, as in a library.
- **Events:** `traingo{id,p}` and `trainin{id,p}` a train leaves and arrives, `crates{p}` sold or delivered, `ship{p,r,n}` a steamship has unloaded, `railcut{p}` track was torn up, `fair{p,k}` with k `built`, `open`, `end` (peaceful games: it was held) or `lost`.
- **The Fair:** `b.got` crates of `FAIR.crates`; `open(s, f)` starts `b.openT`, the seconds left. In conquest `sim.over.why` is `fair` when they are gone. In a peaceful game `player.fair` is set, the goal `fair` is met, and the building stays with `shut`.
- **Computer players:** `steam(S)` in ai.js builds stations, links them, runs trains, fills a factory and builds a dock. It never builds a Fair. Easy rivals in conquest and all rivals in the campaign stop before this age (`ageUp`). An open Fair is attacked like a Wonder.
- **Drawing:** `ART_RAILS.get(mask)` is one tile of track, `car(kind, color, dx, dy, load)` an engine, armoured engine, coach or wagon. In view.js `drawRails`, `addTrain`, `packet` (the steamship at a dock) and `platform` (waiting travellers). The ship and the travellers are only drawn.
- **Saves:** `rail`, `railV` and `torn` are in `toJSON` and `load`; a save without them gets empty ones. The story of the town keeps track in `saga.rail`, like `road`.
- **Tests:** `test/rails.js`; `test/net.js` runs trains and Fairs in a shared world; `test/peace.js` builds a Fair.

## Neighbour stories (js/stories.js, `STORIES`)
Small tales with choices, told by computer-run towns in peaceful games. No DOM, and exactly repeatable like the rest of the sim. `PEACE.run` calls `STORIES.run(sim, p, E)` once a second for each person.
- **The words and choices are data** in `ALL`; the comment above it lists every field. To add a story, add an entry: `nodes.start` with a `line` (spoken), a `text` and 2 to 4 `choices` (ending with `OFF`, so the person can say Not now). A choice either ends the story (`gain` and `say`), or leads on (`to`), and may first need a `job`. Then run `node test/stories.js`, which plays every answer of every story to its end. New lasting rewards go in `DATA.BOONS`, new places in `DATA.SITES` plus a drawing in `SITE` and `SITE_SZ` (art-buildings.js) and a size in `SITE_R` (view.js).
- **State** is in `PEACE.of(sim, p)`: `tales`, `told`, `later`, `bond`, `taleAt` (described at the top of the file), and `player.boons`, whose `fx` count in `sim.fx`. All are missing in older saves and made on first use. `sim.peace.fest = {town: tick}` says where a fair is on, for VIEW only.
- **Pace:** allow 180 to 240 seconds between new stories, twice as long after all known computer towns have shared four stories each. One at a time from each neighbour, starting with whoever has told least. A neighbour with a request waiting cannot start a story. Follow-ups first, then stories not heard yet, then those with `again`. Unanswered stories wait for ever.
- **Allies:** `PEACE.warm` holds friendship just under the last step until `BOND_NEED` stories are shared with that neighbour. `STORIES.short` says how many are missing. It does not apply between two people, or to those who were allies in an older save.
- **Commands:** `tale {q, i, at}` answers neighbour q with choice i (`i: -1` gives up a job; `at` = `view().at`, so a late click in a shared world cannot answer the next part). `aid {ids, id, q}` sends villagers to work at a site with `work`.
- **Events:** `tale{p,q,k:'ask'|'end',text}`, `raised{p,x,y,t}` (a job at a place is done), and `say` with `tale: q` when a click on the words should open the story. `STORIES.view(sim, p, q)` has everything the window shows; `story(q)` in ui.js draws it.
- **Sites of a story** have `tale: {p, q}`. `siteTick` and computer Captains leave them alone. Work sites have `work` (villager-seconds) and `prog` 0..1 until finished. All but the bridge, beacon and border stone disappear afterwards.
- **Bridges:** `terr` value **5** is water with a bridge over it: walkable, never buildable, painted as water. The site has `box` [x0,y0,x1,y1] and `ax`. `crossing()` looks for water two tiles wide and up to eight long with a long way around; the story is skipped where there is none. VIEW draws bridges (`decks`) before units, because people walk on them.
- **Tests:** `node test/stories.js`; `node test/peace.js 5 medium 2` lets a bot answer stories in a whole game (`NOTALES=1` leaves them unanswered); `node test/net.js` answers them in a shared world.

## The guide (js/guide.js, `GUIDE`)
Help pages and search, no DOM. Hand-written pages are in `PAGES`; every unit, building, upgrade and discovery gets a page from data.js by itself. `GUIDE.search(q)` returns pages, best first; `GUIDE.html(page, touch)` renders one. ui.js draws the window (`guide(id)`). A new rule, message or button needs a line in the right page, and a new building a line in `USES`. Costs and effects are read from DATA; experience amounts live in sim.js and are repeated in `XP`, which `node test/guide.js` checks against the rules.

## Cheats
`sim.cmd(p, {c:'cheat', r})` adds DATA.CHEAT of one resource, or of all four without `r`. It works in every kind of game and does not count as gathered. The page is `cheats()` in ui.js, opened from both menus (`pauseMenu` and, with a friend, `netMenu`).

## Playing together (js/net.js)
- The host's browser owns the clock. It applies every order at once, logs `[tick, player, order]` and streams it; the guest runs the same sim and steps only up to the newest tick it has heard of. Joining, rejoining and repair all send the whole world (`sim.adopt`). A hash every 100 ticks finds drift.
- Both people save the world under `hearth-and-banner-shared-CODE`, with their seat (`me`) and its past. Either can reopen it: whoever claims the code first is the host, whatever their seat, and the other one calls. `compare()` in net.js picks the copy to go on with from the two pasts, or asks both people. A reopened world rests until both are there, unless someone carries on alone (`NET.alone`).
- `NET.town` is always this browser’s town. `NET.friendTown` is the last name received from the other browser. The guest sends its own `town` in `hello`, the host in `name`. Both are optional, plain text and separate from the player name, people, sim and world history. Either side can rename while away and keep that name whichever copy wins. When `hello` has no local past and the host has a returning player’s seat, `name` sends the saved `home` and `player` back too. Both towns can therefore return from a single copy.
- During play, `NET.rename(town)` sends `{k:'town', town}` to the other browser. A connected friend can update only `NET.friendTown`. Both sides save immediately. The message carries no seat or orders and works while paused. Reconnecting still exchanges both names.
- So the sim must be exactly repeatable: no `Math.random`, `Date`, `Math.sin/cos/atan2/hypot` or viewer state in sim/ai/peace/council/homes/land/projects/stories. Use `DATA.EXACT` and `sim.rand()`. (mapgen and campaign do use `Math.cos` and the like. That is safe only because the host makes the map and sends the whole world, and missions are for one player.)
- `sim.me` is who is looking (0, or 1 for a guest) and is never saved. Never assume player 0 in ui/view/main. `sim.fog` is the viewer's; rules use `sim.fogs[p]` and `sim.saw(e)`. `players[i].human` marks a person other than player 0. `PEACE.of(sim, p)` is a person's own goals, meetings and requests.
- All orders go through `GAME.cmd`. In a shared world it can only report a refusal later, as a toast.
- Tests: `node test/net.js [seed] [minutes]`, and `node --experimental-websocket test/view/friend.js outPrefix [phone|again]` (two browser profiles through the real service).

## The living world: day, night, seasons, weather

Only for the eye. **No rule may read any of this**, nothing of it is saved, and `test/sky.js` checks that looking at it changes nothing.

- **`SKY.at(sim, prefs)`** works everything out from `sim.tick`, `sim.seed` and `sim.map`, so two people in a shared world see the same sky, and pausing or changing the speed carries it along. `prefs` is `{day, seasons, weather}`; leave it out for all on. `sim.skyFrom` (seconds, never saved) moves the clock, for the title screen and for pictures.
- **What it returns:** `amb` [r,g,b] multiplies the finished picture, `dark` 0..1 lights lamps and windows, `grey` is how overcast it is, `long` and `shade` are the length and strength of shadows; `rain`, `snow`, `mist`, `dust` 0..1; `part`, `name` (the season) and `now`/`say` (the weather) are words for the interface; `day` and `season` count.
- **`look`** says how the ground is painted: `a` and `b` are the season it is and the one it turns into, `q` how far, plus `tone`, `bloom`, `snow`, `thaw`, `under` and `roof`. It moves in ten steps, and `look.key` names the step, so that sprites and ground can be cached under it. It is null when seasons are off, which gives the land as it always was.
- **Numbers** are at the top of `sky.js`: `DAY` 420 s, `SEASON` 600 s, `SPELL` 100 s of one weather, `HOME` the season each land begins in, `LIGHT` the colours through the day, `NIGHT` the darkest each land may get, `LOOK` each land in each season, `ODDS` the weather.
- **ART_TERRAIN** `chunk`, `node`, `color` and `warm` take `look` as a last argument. **ART_BUILDINGS** `get` takes `snow` and `dark` (the painting with its lights out) among its options. `glow(type, color, age, o)` -> `{c,x,y,w,h,n}` or null is what the windows add: the normal painting minus the dark one, so lights painted in a new building glow without more work. `street(snow)` is a lantern post.
- **ART_SKY** `weather(ctx,E)`, `light(ctx,E,lamps,clouds)`, `glow(ctx,E,order)`, `sparks(ctx,E)`, called by VIEW in that order after everything on the ground and before the fog of the unexplored, health bars and marks, so those stay bright. `E` holds the sky, the sim and the camera.
- **VIEW:** `VIEW.sky` is the player's `prefs`, `VIEW.now` the last answer from `SKY.at`. When `look.key` changes, one piece of ground is repainted about every 140 ms and faded in. Lantern posts stand along roads from the second age.
- **UI:** `#b-sky` in the top bar and **Sky and seasons** in the menu open the dialog `sky`; `data-k` names the preference.

## The story of the town (js/saga.js, `SAGA`; js/art-saga.js; js/book.js, `BOOK`)
Every person's town keeps a story, in every mode but the campaign. The code says SAGA, because STORIES are the neighbours' and the Town chronicle is a library book. Players read "The story of your town".
- **`sim.saga`** = `{ [person]: L }`, null in a mission, saved with the sim. The fields of L (buildings, moments, used-up trees and mines, roads) are listed at the top of saga.js. Times are whole seconds of play. The sim writes it and **no rule reads it**; `sim.hash()` leaves it out, so it cannot part two worlds. It takes about 10 KB after 70 minutes. The kinds in `SMALL` stop being collected when a story is very long.
- **Writing:** `begin(s)` (end of the constructor), `run(s)` (once a second: buildings, roads, population), `hear(s, e, o)` (every `emit`; `HEAR` turns an event into a moment), `cut(s, p, node)` (a tree or mine used up). `recall(s)` runs in `Sim.load` for saves without `saga`: order and time are guessed from the ids of what still stands, guesses are marked `'~'` and read "About spring", and `L.old` is the second at which the writing began. `saga: null` in a save means none, and is left alone.
- **Reading:** `pages(s, p, townName)` -> [{ t, date, h, x | notes, pic, chapter, kind, start, last, big }], built from `TELL` (words for each kind, more than one version, chosen by how often it has come up). `date(s, sec)` "Spring, the first year".
- **Building directions.** `turn(s, b)` records later turns in `L.turns[b.id]`, an optional array of seconds. The first sight of a reversed building records its initial direction too. Two turns in one second cancel. An odd number of turns by the chosen second means the film and the page illustration show the reflected picture.
- **Building positions.** `move(s, b)` appends `[second, x, y]` to the optional `L.moves[b.id]`, keeping only the last spot in a second. The first coordinates stay in `L.b` so seeking backwards restores the earlier layout.
- **Landscapes.** `land(s,a,tiles,start)` writes to both towns’ films before each edit. Optional `L.land` records `[second,tile,previousTerrain]` for digging and filling. In `L.cut`, the kind after the last resource in `DUG` marks a planted tree. Higher kinds encode the grove of a removed tree as `DUG.length + 1 + grove`. Moving records a removal and a planting. Either town can harvest the tree. Seeking undoes later changes in reverse order.
- **`ghost(s, p)`** -> a sim to look at and never step: it borrows from the real one (`Object.create`) and replaces this person's town. `ghost.seek(sec)` sets it to that second and returns `[['built'|'grown'|'gone'|'age', building or age]]`. It has no units, and `film: true`.
- **`film(s, p)`** -> { secs 16 to 75, end, at(k), back(t), marks }: 40% of the film is spread evenly over the time played and 60% over how much was going on.
- **`ART_SAGA.paint(canvas, ghost, page, done)`** queues a picture; `fit(ghost, w, h, min, max)` finds the camera that holds the whole town; `clear()` empties the queue.
- **`BOOK.open(sim, p, { name, back, film })`**, `BOOK.close()`, `BOOK.film` (the running film or null). It uses `UI.open(kind, html, cls)`, `UI.close()`, `UI.dialog` and `UI.icon(name)`.
- **`GAME.showFilm({ sim, step(ms), gone() })`** gives VIEW another sim to draw, stops the interface, input and autosave, and keeps the camera and selection; `GAME.endFilm()` puts them back, and so does starting or loading a game. `GAME.show` is what is showing. A solo game stands still meanwhile, and a shared world goes on.
- **For the eye:** `sim.hour` (0 to 1) overrides the hour of day in sky.js. `sim.film` turns weather and bars off in view.js and keeps things moving although the game is paused.
- **Test:** `node test/saga.js`. `SAVE=town.json node test/peace.js 5` writes a grown town to look at.

## Campaign
js/campaign.js (CAMPAIGN, no DOM, loaded after ai.js) holds the six missions as data plus small scripts. `CAMPAIGN.create({id,level,lv,xp,perks})` returns a Sim whose `sim.mission = {id,level,k,guards,got,seen,v}` is saved with the game. `sim.step` calls `CAMPAIGN.run(sim)` once a second; the mission alone decides `sim.over` (why 'mission', words in `mission.text`). `CAMPAIGN.goals(sim)` is what the goals panel draws. Events: say{who,text} raid{x,y,p,text} ping{x,y} goal{id,text,opt} goalnew{id,text}. Player fields: perks, lvCap, rove; `bare` players start without a town. Progress lives in localStorage under `hearth-and-banner-campaign` (GAME.progress, startMission, missionWon, pickPerk).

## Saving
`sim.toJSON()` and `SIM.load(json)` carry a whole world; paths, caches and fog helpers are rebuilt. The fields of the sim itself are listed by name in both, so a new one has to be added to both. Units, buildings and players are saved whole. main.js wraps the world as `{v:1, sim, opts, cam, speed}`, and shared worlds add `net` (room, names, seat, past). `saga` (the story of the town) is worked out for saves that do not have it.

A new game may supply `town` (up to 28 characters). Blank uses `GAME.suggestTown(skip)`, which looks for an unused name. Names are labels, so several games may have the same one. `GAME.townName(p = sim.me)` returns the name visible to this browser for the given player or an empty string. Escape it when drawing HTML. `renameTown(id,name)` and `renameShared(code,name)` preserve the key and time played. Both work on the title screen and during play. For the current shared world, `renameShared` updates the live name and saves the current world, including any progress since the last autosave.

`GAME.canRename` is true for a named town in an ongoing game outside the campaign. The in-game pencil calls `GAME.renameCurrent(name)`. It uses the active solo save’s id or the shared world’s invite code. A solo rename changes the label on screen and in the save, leaving the last saved moment available under **Go back to this save**.

`GAME.shared()` returns `{code,friend,town,friendTown,saved,map,age,secs,loose}` for each link, newest first. The title lists these separately from `GAME.towns()`. Old shared saves without a town name get one on opening, or the player can choose one in the list. If storage is full, `mem` holds the latest solo copies and `pending` the latest shared copies for this page. Both lists flag such games as `loose`. The next successful save clears that flag.

Backups are version 1 JSON. A shared file has only the invite code in `net.room`. It gives the holder the exporting player’s seat and both towns, so it should stay private. On import, `NET.fromFile` supplies a fresh connection token. If the link is already here, the UI offers a second world with a fresh link (`separate=true`). The original stays untouched. `readFile` checks the world and tests loading it before storage. It takes the two human names from the file’s plain text fields, which must be escaped just like names from the network.

| localStorage key | What |
|---|---|
| `hearth-and-banner-town-ID` | One game: the world, with its `id`, `name` and time `saved`. A mission is `mission-` and its id, so each mission has one save. Even a town left before the first order is kept. Finished battles and missions are removed |
| `hearth-and-banner-towns` | The list for the title screen (name, kind, map, age, time). Made again from the towns if it is lost |
| `hearth-and-banner-save` | The single save of older versions. `moveIn()` in main.js turns it into a town the first time |
| `hearth-and-banner-shared-CODE` | One world per invite link. Its `net` holds `{room,name,friend,town,friendTown,me,past,saved}` |
| `hearth-and-banner-campaign` | Missions won, keepsakes, the Captain's experience |
| `hearth-and-banner-friend` | A random id, so that a host can tell one friend from another |
| `hb.sky` | `{day, seasons, weather}`, each true or false; missing means on |
| `hb.prefs`, `hb.cam`, `hb.form`, `hb.name`, `hb.adviser` | Sound, map controls, last choices on the title screen, your name, adviser on or off |
