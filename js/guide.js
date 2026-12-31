'use strict';
/* The guide: every help page, and the search through them. No DOM.
   Pages about one unit, building, upgrade or discovery are written from js/data.js, so their numbers follow the balance.
   Page text is a small markup: "## heading", "- point", "1. step", "| table | row |", **bold**, `key`, [[page|link text]].
   {rc} is "right-click" with a mouse and "tap" by touch. test/guide.js checks links, coverage, numbers and searches. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const D = root.DATA || require('./data.js');
  const { UNITS, BUILDINGS, TECHS, DISC, SPELLS, PERKS, SITES, PEOPLES, MAPS, AGES, RES, RES_NAME, CHEAT, HERO_XP, CHARMS, BOOKS, BOONS, STORY_XP, HOMES, HOME_KEEP, ROAD, FRIENDSHIP: BOND, PROJECTS, PROJECT_MENU, PROJECT_REACH, PROJECT_FAME, FEAST, FINE_MENU, SHOW, VOYAGE, CRATES, CREW, LANDS, FINDS, RAIL, FACTORY, DOCK, FAIR, STEAM_MENU } = D; // BOOKS: what scholars write in libraries, in versions that have them

  const C = D.COUNCIL;
  const SKY = root.SKY || require('./sky.js');
  const ST = root.STORIES || (inNode ? require('./stories.js') : null);

  /* ---------- words made from the data ---------- */
  const low = s => s.toLowerCase();
  const cost = c => RES.filter(r => c && c[r]).map(r => c[r].toLocaleString('en') + ' ' + low(RES_NAME[r])).join(', ') || 'nothing';
  const and = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);
  const or = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' or ' + l[l.length - 1]);
  const link = (id, n) => `[[${id}|${n}]]`;
  const steps = t => { const n = Object.keys(TECHS).find(k => TECHS[k].req === t); return [t].concat(n ? steps(n) : []); }; // an upgrade and the ones that follow it
  const B = t => link('b-' + t, BUILDINGS[t].n), U = t => link('u-' + t, UNITS[t].n), T = t => link('t-' + t, TECHS[t].n), X = t => link('d-' + t, DISC[t].n);
  const bc = t => cost(BUILDINGS[t].cost), uc = t => cost(UNITS[t].cost);
  const row = (...c) => '| ' + c.join(' | ') + ' |';
  // Everything that has to be discovered on the way to one discovery, itself included, in a workable order.
  function path(id, seen = []) { DISC[id].need.forEach(k => path(k, seen)); if (!seen.includes(id)) seen.push(id); return seen; }
  const pathCost = id => path(id).reduce((n, k) => n + DISC[k].cost, 0);
  // Buildings that count toward the next age. Same rule as ageReq in sim.js.
  const COUNTS = a => Object.keys(BUILDINGS).filter(t => BUILDINGS[t].age === a && !BUILDINGS[t].fine && !['tc', 'house', 'farm', 'palisade', 'wall', 'gate', 'garden', 'fountain'].includes(t));
  const MARVELS = Object.keys(BUILDINGS).filter(t => BUILDINGS[t].marvel);
  const XP = { ruin: 45, camp: 30, shrine: 25, chest: 15, soldier: 8, strong: 12, hero: 40, wolf: 5, trade: 1 }; // experience, as given in sim.js and peace.js
  const isPeace = t => !!BUILDINGS[t].disc;

  const GROUPS = [['start', 'Getting started'], ['play', 'Controls and screen'], ['town', 'Your town'], ['peace', 'Peaceful games'], ['captain', 'Captain and exploring'], ['war', 'Fighting'], ['more', 'Story, friends and saving'], ['fix', 'When something is unclear'], ['ref', 'Everything in the game']];

  /* ---------- pages written by hand ---------- */
  // id, group, title, search words, text; ask: how it reads as a question on the first page; live: what the window shows about the game being played
  const PAGES = [
    { id: 'first', g: 'start', n: 'Your first ten minutes', ask: 'How do I start a town?', k: 'begin beginner tutorial new game opening basics build order what do i do first how to play', t: `
You begin with a town centre, four villagers, a scout and your Captain.
1. Select your villagers and {rc} the berries or sheep near the town centre. See [[gather|gathering]].
2. Select the town centre and train villagers. Each costs ${uc('villager')}. Keep it busy: around twenty villagers is a sound start.
3. Build a [[b-house|house]] before you run out of room. Each one makes room for ${BUILDINGS.house.pop} more people.
4. Send three or four villagers to the trees for wood.
5. Press \`Y\` for your Captain and [[explore|explore]] near home. Treasure chests are free food, wood and gold.
6. Put a [[b-mill|mill]] beside the food and a [[b-lumber|lumber camp]] beside the trees, so nobody walks far.
7. Save ${cost(TECHS.age2.cost)} and [[ages|move to the Village Age]].
In a peaceful game, also press \`K\` early and [[discoveries|choose a discovery]]. Your people think about it while they work.
The adviser at the top left follows the same steps and ticks them off. **Show me** selects who you need and points at the place. For food it points at berries first, or an animal if no berries are in sight.` },
    { id: 'ages', g: 'start', n: 'Moving to the next age', ask: 'How do I reach the next age?', k: 'advance age up upgrade town centre crown village kingdom enlightenment era level up town 2 different buildings steam industrial', t: `
A new age opens new buildings, people, upgrades and discoveries. There are six: ${AGES.slice(1).join(', ')}.
1. Finish **two different** buildings of the age you are in now. Two of the same kind count once.
2. Save up the cost.
3. Select the [[b-tc|town centre]] and press the crown button (\`T\`).
| To reach | Cost | Build two different ones of these |
${[2, 3, 4, 5, 6].map(a => row(AGES[a], cost(TECHS['age' + a].cost), or(COUNTS(a - 1).map(t => low(BUILDINGS[t].n)).concat(a === 4 ? 'a second town centre' : [])))).join('\n')}
Houses, farms, walls, gates, gardens, fountains and [[fine|fine places]] do not count. ${and(['library', 'statue', 'archive', 'orchard', 'exchange', 'observatory'].concat(PROJECT_MENU).map(t => BUILDINGS[t].n))} belong to peaceful games only.
While the town centre is working on the new age it does not train villagers, unless you have a second one.
The last two are described in [[enlightenment|the Enlightenment Age]] and [[steam|the Age of Steam]].` },
    { id: 'university', g: 'town', n: 'What the University teaches', ask: 'What is the University for?', k: 'university universities professors science ideas discoveries research study school upgrades use purpose teach learn', t: `
The ${B('university')} opens in the ${AGES[4]}. You pay for its ideas with goods, not with knowledge, and each one helps your whole town at once. Select it and press a button.
| Idea | What it does | From | Cost |
${Object.keys(TECHS).filter(t => TECHS[t].at === 'university').sort((a, b) => TECHS[a].age - TECHS[b].age).map(t => row(T(t), TECHS[t].d + (TECHS[t].peace ? ' Peaceful games only.' : ''), AGES[TECHS[t].age], cost(TECHS[t].cost))).join('\n')}
${T('languages')} appears once you have ${T('lectures')}.
In a peaceful game several of them ask for food, so they are a good use for full stores. They are not part of the [[discoveries|discovery tree]], and ${X('golden')} does not need them.` },
    { id: 'enlightenment', g: 'town', n: 'The Enlightenment Age', k: 'fifth age five enlightenment science university foundry guns gunpowder brick new late game', t: `
The fifth age. Your town turns to brick and slate, and new ideas arrive from all sides.
To get there, finish two different buildings of the ${AGES[4]}. In a peaceful game the ${B('university')} and the ${B('foundry')} are the cheapest two. Then pay ${cost(TECHS.age5.cost).replace(', ', ' and ')} at the town centre.
## In every game
- The ${B('university')} (${AGES[4]}) has ${and(Object.keys(TECHS).filter(t => TECHS[t].at === 'university' && !TECHS[t].peace).map(T))}. See [[university|what the University teaches]].
- The ${B('foundry')} (${AGES[4]}) casts tools that speed up all gathering, and later ${U('cannon').replace('Cannon]]', 'cannon]]')}. It is under **Defence**.
- The mill, lumber camp and mining camp each get one more upgrade: ${and(['seeddrill', 'watersaws', 'pumps'].map(T))}.
## In a peaceful game
- ${T('lectures')} and ${T('languages')} at the ${B('university')}.
- Five more [[discoveries|discoveries]]: ${and(Object.keys(DISC).filter(t => DISC[t].tier === 5).map(X))}. They lead on to those of [[steam|the Age of Steam]].
- ${X('steam')} opens the ${B('engine')}, the first step into the next age.
- Two more [[wonders|wonders]], the ${B('glasshouse')} and the ${B('opera')}.
- The ${B('coffee')}, a new kind of [[comforts|comfort]] that also brings knowledge.
## In a war
- ${U('musketeer')}s, ${U('dragoon')}s and ${U('cannon')}s. See [[fight|which soldiers beat which]].
- The ${B('bastion')}, a small fort with cannon on the roof.
Rivals can reach this age too, though not in the [[campaign|story campaign]]. Rivals on Easy never train soldiers with guns and do not build bastions.` },
    { id: 'steam', g: 'town', n: 'The Age of Steam', ask: 'What is new in the Age of Steam?', k: 'sixth age six last age steam engine industrial industry revolution railway factory steamship dock world fair landship repeating gun late game end new', t: `
The sixth and last age brings [[rails|railways]] you lay across the map, [[crates|factories]], steamships and the [[fair|World’s Fair]]. It works in peaceful games and in conquest.
1. In the ${AGES[5]}, build an ${B('engine')}. It makes all gathering 6% faster, and counts as one of the two buildings you need.
2. Finish one more building of that age and pay ${cost(TECHS.age6.cost).replace(', ', ' and ')} at the town centre.
3. Select a villager and press **Age of Steam**, or the **Steam** tab. Everything new is there.
| Building | Cost | What it is for |
${STEAM_MENU.map(t => row(B(t), bc(t), { engine: 'All gathering 6% faster', station: 'Trains stop here', factory: 'Villagers make crates of goods', dock: 'Ships bring what you ask for', fair: 'A way to win' }[t])).join('\n')}
In a **peaceful game** each of them waits for a [[discoveries|discovery]]: ${and(STEAM_MENU.map(t => X(BUILDINGS[t].idea)))}. In **conquest** you only need the age.
## A good way to begin
1. Build a ${B('station')} at home and another far away, perhaps beside a gold vein or a neighbour’s town.
2. Select one and press **Lay track to the next station**.
3. Build a ${U('train')}. It earns gold from the first trip.
4. Put a ${B('factory')} near one of the stations and send villagers in.
## Steam docks
A ${B('dock')} stands beside open water. Every ${DOCK.time} seconds a steamship brings ${and(RES.map(r => `${DOCK.load[r]} ${low(RES_NAME[r])}`)).replace(/ and ([^ ]+ [^ ]+)$/, ' or $1')}. Select the dock to choose which. You can have ${BUILDINGS.dock.most}, and their guns guard the shore.
## Upgrades
${and(Object.keys(TECHS).filter(t => TECHS[t].age === 6 && !TECHS[t].war && !TECHS[t].to).map(T))}. In a war also ${and(Object.keys(TECHS).filter(t => TECHS[t].age === 6 && TECHS[t].war).map(T))}.
## In a war
- The factory builds the ${U('landship')}, a fort on wheels, and the ${U('repeater')}, which holds a line against any number of soldiers. ${U('cannon')}s are the answer to both.
- Trains carry ${RAIL.places} soldiers at a time to the front. See [[rails|sending people by train]].
- Rivals on Normal and above reach this age and lay railways of their own. On Easy and in the [[campaign|story campaign]] they do not.` },
    { id: 'rails', g: 'town', n: 'Railways and trains', ask: 'How do I build a railway?', k: 'railway railways railroad rail rails track tracks train trains station stations locomotive engine lay draw link connect ride travel passengers travellers fare gold income send people soldiers transport remove track torn cut stop call', t: `
Trains run between your stations by themselves. They earn gold with every trip, bring crates to where they sell best, and carry your people across the map.
1. Build two ${B('station')}s (${bc('station')}), far apart.
2. Select one and press **Lay track to the next station**. It finds the way and shows the cost. You can also select one and right-click the other.
3. Press **Train train** (${uc('train')}). You can have ${RAIL.most} trains, and each takes one place of your population.
That is all. A train visits every station it can reach, one after the other.
## Drawing track yourself
Select a station and press **Draw track**, or a villager, then **Age of Steam** and **Railway track**. Drag from station to station, in any direction. Track costs ${cost(RAIL.cost)} a tile and is there at once.
- While you draw, stations that are linked have a green edge, and others a dashed yellow one.
- Track may touch any side of a station.
- It can cross your roads and run through your own gate, but not through trees, water, buildings or somebody else’s track.
- Drag along track to take it up. You do not get the cost back. Nothing can be built on track.
- To cross a line of trees, cut them first or let the button find a way round.
## What trains earn
Travellers gather at every linked station. Each pays ${RAIL.fare} gold and ${RAIL.far} more for every tile, up to ${RAIL.seats} on a train, so **long lines pay best**. [[crates|Crates]] bring far more. In a peaceful game a station within ${RAIL.near} tiles of a neighbour’s town centre counts as [[trade|trade]]: it earns more, warms your friendship, and the neighbour gets a share too.
A station also takes every kind of resource from your villagers.
## Sending people by train
Select villagers or soldiers and {rc} the station they should go **to**. On a touch screen, or for any building, press **Shelter** and choose the station. They walk to the nearest station on the line, wait for a train and step out at the other end. Up to ${RAIL.places} fit in one train. If the trip is quicker on foot, they walk.
## Telling a train what to do
- Select the train and {rc} a station, and it goes there next.
- **Call a train** on a station does the same.
- **Wait at the next station** holds it until you press **Run again**.
## In a war
- Enemies who stop on your track tear it up. Marching across does no harm. Your railwaymen lay it again after ${RAIL.mend} seconds, once the place is quiet.
- If a train is destroyed, the people aboard climb out, shaken but alive.
- ${T('armoured')} lets trains shoot at enemies beside the line, and ${T('express')} makes them faster.` },
    { id: 'crates', g: 'town', n: 'Factories and crates', ask: 'What does a factory do?', k: 'factory factories crate crates goods work workers workshop manufacture produce sell export industry assembly gold income', t: `
A ${B('factory')} turns food and wood into crates of goods, and trains sell them.
1. Build it within ${RAIL.reach} tiles of a ${B('station')}.
2. Select villagers and {rc} the factory, or press **Send a villager to work**. Up to ${BUILDINGS.factory.gar} work in one factory. **Back to work** sends them back to what they did before.
3. Trains fetch the crates by themselves, ${RAIL.crates} at a time, and sell them at another station.
One worker makes a crate every ${FACTORY.time} seconds, from ${cost(FACTORY.cost)}. ${T('assembly')} makes it half as fast again. A factory holds ${FACTORY.most} crates and then waits for a train.
## Where to sell
A crate brings ${FACTORY.sell} gold and ${FACTORY.far} more for every tile it has travelled. It brings half as much again where it goes abroad:
- at a station within ${RAIL.reach} tiles of one of your ${B('dock')}s
- in a peaceful game, at a station within ${RAIL.near} tiles of a neighbour’s town centre
Crates are also what the [[fair|World’s Fair]] is made of.` },
    { id: 'fair', g: 'town', n: 'The World’s Fair', ask: 'How do I hold a World’s Fair?', live: 'fair', k: 'world fair worlds fair world’s fair exhibition expo crystal palace glass hall big wheel ferris crates finale end win victory grand', t: `
The crowning work of the [[steam|Age of Steam]], and a way to win every kind of game but Last stand and the campaign.
1. Build it: ${bc('fair')}. It needs ${BUILDINGS.fair.sz} by ${BUILDINGS.fair.sz} clear tiles and many hands. In a peaceful game, learn ${X('telegraph')} first.
2. Have a ${B('station')} within ${RAIL.reach} tiles of it, linked with your [[crates|factories]].
3. Trains bring it **${FAIR.crates} crates**. They go there before anywhere else. The count is at the top of the screen.
4. When the last crate arrives, the gates open.
- **In a peaceful game** the whole world comes. You have won when the Fair ends after ${FAIR.fest / 60} minutes. It brings ${FAIR.fame + FAIR.fame / 3} [[renown|renown]] and warms every friendship. The great hall stays and pleases the homes around it.
- **In conquest** hold it for ${FAIR.open / 60} minutes and you win. Rivals will hurry to stop you. Until it opens, the Fair is only a building, so finish your defences before you bring the last crates.
Your rivals and neighbours do not build a World’s Fair.` },
    { id: 'win', g: 'start', n: 'Ways to win', ask: 'How do I win?', k: 'victory goal objective finish end game conquest wonder', t: `
## Peaceful games
Reach any one of these nine. You can keep building afterwards and go for the rest. Press \`N\` to see how far along you are.
- **A golden age:** work through the [[discoveries|discoveries]] to the last one.
- **City of wonders:** finish three of the seven [[wonders|wonders]].
- **One table:** become [[friends|allies]] with every neighbour.
- **Merchant town:** earn 3,000 gold from [[trade|trade routes]].
- **A town of renown:** reach 800 [[renown|renown]].
- **Works of a lifetime:** finish two [[projects|great projects]].
- **The edge of the map:** chart all nine lands across the sea on [[voyages|great voyages]].
- **The fairest town of all:** build every kind of [[fine|fine place]], nine of them.
- **The whole world came:** hold a [[fair|World’s Fair]] in the ${AGES[6]}.
Open the [[council|World Council]] for new plans after every victory.
## Conquest
Defeat every rival, or build the [[b-wonder|Wonder]] in the ${AGES[4]} and hold it for four minutes. A rival can win with a Wonder too. Or open a [[fair|World’s Fair]] in the ${AGES[6]} and hold it for ${FAIR.open / 60} minutes.
## Last stand
Outlive 12 waves of raiders. See [[stand|Last stand]].
## Story campaign
Each mission lists its goals at the top left. See [[campaign|the story campaign]].` },
    { id: 'modes', g: 'start', n: 'Kinds of game and settings', k: 'mode peaceful conquest last stand difficulty easy normal hard brutal map size opponents neighbours starting stores rich title screen new game', t: `
Choose **New game** on the title screen to pick these before you start.
- **Peaceful:** nobody attacks you. Discover, trade, build and make friends. See [[peace|how a peaceful game works]].
- **Conquest:** you against one to three rivals.
- **Last stand:** one town against [[stand|12 waves of raiders]].
- **Story campaign:** [[campaign|six linked missions]].
- **Play with a friend:** [[friend|two towns in one peaceful world]].
## Other choices
- **Map size:** on a small map neighbours are close and there is less to explore. On a large one trade routes are longer and pay more.
- **Starting stores:** Rich begins with 800 food, 800 wood, 500 gold and 500 stone, in place of 200, 200, 100 and 150.
- **Difficulty** is for Conquest and Last stand. On Easy, rivals leave you alone while you are still in the ${AGES[1]}, for up to 25 minutes, and their first attacks are small.
- **Land and people:** see [[lands|lands]] and [[peoples|peoples]].
- **Cheats:** every kind of game has [[cheats|free resources]] in its menu if you want them.` },

    { id: 'select', g: 'play', n: 'Selecting people and buildings', k: 'click drag box double click shift add remove select all same kind group control groups number', t: `
- **One:** click it.
- **Several:** drag a box around them. In a peaceful game it picks the villagers when there are any in the box. In a war it picks the soldiers, though your Captain and scout alone do not count as an army.
- **All of one kind on screen:** double-click one of them, or hold \`Ctrl\` and click.
- **Add or remove one:** hold \`Shift\` and click.
- **Clear the selection:** click empty ground or press \`Esc\`.
## Groups
Press \`Ctrl\` and a number from \`1\` to \`9\` to remember who is selected. Press the number to select them again, and press it twice to jump to them.
## Finding people
- \`.\` jumps to the next idle villager and \`,\` to the next idle soldier. Hold \`Shift\` to select all of them at once, also on the red button at the top.
- \`H\` selects your town centre, and \`Y\` your Captain.` },
    { id: 'orders', g: 'play', n: 'Giving orders', k: 'right click move command queue shift stop rally send tell how do i move', t: `
Select someone, then **right-click** where they should go or what they should do. On a touchpad, tap with two fingers. On a touch screen, just tap the target.
| Order on | What happens |
| Open ground | They walk there |
| Food, trees, gold, stone, your farm | Villagers gather it |
| Your unfinished or damaged building | Villagers build or repair it |
| A neighbour’s town | Traders start a [[trade|trade route]] |
| An enemy | Soldiers attack |
| A treasure, ruin, camp or shrine | They go there, ready to fight |
| One of your stations | They go there [[rails|by train]], if that is quicker |
| A library or factory | Villagers go in to study or work |
- Hold \`Shift\` to line up several orders, one after the other.
- The buttons at the bottom left do more. Point at one to read what it does; on a touch screen, hold it.
- The letter on a button is its key. The rows are \`Q\` \`W\` \`E\` \`R\` \`T\`, then \`A\` \`S\` \`D\` \`F\` \`G\`, then \`Z\` \`X\` \`C\` \`V\` \`B\`.` },
    { id: 'mapmove', g: 'play', n: 'Moving and zooming the map', ask: 'How do I move the map on a touchpad?', k: 'scroll pan camera touchpad trackpad two fingers pinch wheel mouse arrow keys edge minimap zoom in out speed controls settings', t: `
- **Touchpad:** slide two fingers to move the map, and pinch to zoom.
- **Mouse:** hold the right button and drag to move. The wheel zooms.
- **Keyboard:** the arrow keys move, \`+\` and \`−\` zoom.
- **Screen edge:** rest the pointer against an edge of the window.
- **Small map:** click or drag on it at the bottom right to jump there.
- **Touch screen:** drag to move, pinch to zoom, and hold before you drag to draw a selection box.
\`Space\` jumps to the last thing that needed your attention.
## Changing how it feels
Open the menu (\`Esc\`) and choose **Map controls**. You can choose what two fingers or the wheel do, how fast the map moves, and whether the screen edge moves it.` },
    { id: 'keys', g: 'play', n: 'All keys', k: 'keyboard shortcuts hotkeys buttons list', t: `
| Key | What it does |
| \`?\` or \`F1\` | Opens this guide |
| \`Y\` | Selects your Captain; twice jumps there |
| \`U\` \`I\` \`O\` | War cry, Earthbreaker, Hearthlight |
| \`K\` | Discoveries, in a peaceful game |
| \`N\` | Your realm: neighbours, renown, ways to win |
| \`Shift + N\` | [[council|World Council]] |
| \`J\` | The story of your town |
| \`L\` | The chart: ships, unknown lands and what they brought home, in a peaceful game |
| \`.\` and \`,\` | Next idle villager, next idle soldier. With \`Shift\`, all of them |
| \`H\` | Town centre |
| \`R\` while placing | [[building|Turn the building preview]] |
| \`X\` with one building selected | [[building|Turn it in place]] |
| \`Z\` with one finished building in peace | [[building|Move building]]. Use \`C\` at a barracks or \`V\` at a library |
| \`G\` | Town bell, unless a button on show uses G |
| \`Space\` | Jumps to the last alert |
| \`P\` | Pause |
| \`M\` | Sound on or off |
| \`+\` \`−\` and arrows | Zoom and move the map |
| \`Ctrl\` + \`1\` to \`9\` | Remembers a group; the number recalls it |
| \`Delete\` | Destroys what you have selected of your own; press twice |
| \`Esc\` | Goes back, clears the selection, or opens the menu |
| \`Enter\` | Talks, in a game with a friend |
With something selected, the letters on its buttons work first.` },
    { id: 'screen', g: 'play', n: 'What is on the screen', k: 'interface hud top bar numbers small number icons minimap diamonds dashed line adviser population clock colours', t: `
- **Top left:** your food, wood, gold and stone. The small number beside each is how many villagers are gathering it.
- **House icon:** people you have, and room for them.
- **Age and clock:** which age you are in, and how long you have played.
- **Person with a Z:** villagers with nothing to do. Press it to find them.
- **Sun, moon or cloud:** the hour, the season and the weather. Press it to choose what you see of [[sky|the sky]].
- **1×:** game speed. Press it to go faster.
- **Top right:** your Captain with the three skills. The thin line is experience toward the next level.
- **Under the Captain, in a peaceful game:** the discovery being studied, your renown, and each neighbour you have met.
- **Bottom left:** buttons for whatever is selected, and its details.
- **Bottom right:** the small map. Gold diamonds are treasure and ruins, orange ones bandit camps, and white ones shrines that nobody holds. Dashed lines are trade routes.
- **Top left panel:** the adviser, and later the ways to win. **Show me** does the first half of a step for you. If you hid it, bring it back from the menu.` },

    { id: 'gather', g: 'town', n: 'Gathering food, wood, gold and stone', ask: 'How do I get more gold, wood or food?', k: 'resources resource collect harvest mine chop berries sheep deer hunt fish trees economy faster more money gold wood food stone villager idle drop off', t: `
Select villagers and {rc} what they should gather. They carry it to the nearest drop-off and go back by themselves.
| What | Where it comes from | Drop-off |
| Food | Berries, sheep, deer, then [[farms|farms]] | ${B('mill')} |
| Wood | Trees | ${B('lumber')} |
| Gold | Gold veins | ${B('mine')} |
| Stone | Stone outcrops | ${B('mine')} |
The town centre takes everything. Running out of wood or stone in a peaceful game? Try [[council-land|renewable resources]].
## Getting more
- Build the drop-off right beside what you gather. Short walks matter most.
- Train more villagers.
- Research upgrades at the mill, lumber camp and mining camp once you are in the ${AGES[2]}.
- In peaceful games, several [[ref-discs|discoveries]] speed up gathering.
## Gold without mining
[[trade|Trade routes]], [[shrines|hearth shrines]], [[comforts|happy homes]], treasure, and [[market|selling at the market]]. In the ${AGES[6]}, [[rails|trains]] and [[crates|factories]] bring a great deal.` },
    { id: 'farms', g: 'town', n: 'Farms', k: 'food farm field replant bare fallow harvest farmer no more berries', t: `
A farm costs ${bc('farm')} and feeds one villager’s work for good.
- Build it next to a [[b-mill|mill]] or the town centre. The villager who builds it starts farming.
- One villager to a farm. Send several and they spread over free farms nearby.
- When a farm runs out it replants itself for 60 wood. If you see **A farm lies bare**, you had less than 60 wood; it recovers when you have it.
- ${T('plough')}, ${T('rotation')} and ${X('irrigation')} make farms last longer and food come faster.
Plan for farms early. Berries and animals run out.` },
    { id: 'houses', g: 'town', n: 'Houses and population', k: 'no room for more people population limit cap full house pop max 120 people', t: `
Everyone except your Captain takes one place. The number beside the house icon shows people and room.
- A [[b-house|house]] costs ${bc('house')} and has room for ${BUILDINGS.house.pop}.
- A town centre has room for ${BUILDINGS.tc.pop}, and a castle for ${BUILDINGS.castle.pop}.
- ${X('medicine')} makes room for one more in every house, in peaceful games.
- ${T('cleanwater')}, from the University, makes room for ${TECHS.cleanwater.fx[0].pop} more.
- The most you can have is ${D.POP_MAX}, or ${D.POP_MAX + TECHS.cleanwater.fx[0].pop} with ${T('cleanwater')}.
**No room for more people** means training waits until you build a house.
- In a peaceful game, homes in a good spot [[homes|grow into townhouses and manors]], which have room for ${HOMES[2].pop} and ${HOMES[3].pop} more.
In a peaceful game, where you put a house matters too. See [[comforts|happy homes]].` },
    { id: 'building', g: 'town', n: 'Building and repairing', k: 'construct place foundation cannot build there faster help builders repair damaged fix cancel delete destroy demolish remove line walls several rotate a building rotation turn building flip face facing direction mirror move building move a house relocate reposition move town centre rearrange move buildings', t: `
1. Select one or more villagers.
2. Press **Build** (\`Q\`) or **Defence** (\`W\`). In a peaceful game **Town** (\`R\`) has gardens, libraries and wonders, and **Great projects** (\`X\`) has the landmarks built in stages. **Fine places**, on the Town page, has what [[fine|gold alone]] can buy. From the ${AGES[5]} on, **Age of Steam** has engines, railways and factories.
3. Pick a building. Press **Turn** (\`R\`) to see it face the other way. Click or tap green ground to place it. On a phone you can slide to aim.
- To change it later, select one of your buildings and press **Turn building** (\`X\`, the two curved arrows). You can even turn a foundation. It costs nothing and work carries on.
- The two directions use the same ground. Both players see the turn and it stays in your save. Walls and gates line up by themselves.
- **Faster:** send more villagers. Five build about three and a half times as fast as one.
- **Several of the same:** hold \`Shift\` while you place them. Each keeps the direction you chose until you turn the preview again.
- **Walls:** drag to draw a line.
- **Repair:** select villagers and {rc} the damaged building, or press **Help build or repair** (\`E\`). Repairs cost a little of what it was built from.
- **Remove:** select it and press **Delete** twice. You only get something back if it was not finished.
## Move a building
In peaceful games, alone or together, select one finished building of yours. Press **Move building** (four arrows), then click or tap a green spot. On a phone, slide to aim and lift to place it. You can **Turn** the preview too. **Cancel** or \`Esc\` leaves everything as it was.
Moving is free. Everyone inside, upgrades and work in progress go with the building. A red spot tells you what is in the way. Try a clear spot on explored land, even one tile over.
Roads and track stay put. A gate can cross your own road or track and a town square can cover your road. Keep a connected station beside the same line and a harbour or dock beside open water. Check which homes gain or lose comforts before moving a garden.
If a tree or a bend in the river is in your way, try the [[landscape|landscape tools]].
## “Cannot build there”
Something is in the way: water, trees, gold or stone, another building, a treasure site, an animal or somebody else’s people. You also cannot build where you have never been. The message says which it is.` },
    { id: 'landscape', g: 'town', n: 'Landscape', ask: 'How do I move trees or change a river?', k: 'landscaping terrain terraform terraforming reshape forest woods plant trees move a tree transplant clear trees cut down dig water canal pond lake river waterways widen waterway fill water reclaim land drain banks', t: `
In a peaceful game, select your **town centre** or a **lumber camp** and press **Landscape**. With villagers selected, open **Town** and choose **Landscape**. Each town uses its own [[discoveries|discoveries]]. A saved game counts everything you already know.
## Make room to build
1. Choose a tool. The lock tells you which discovery you still need. Press **See discoveries** or use \`K\` on the map to choose what to study.
2. Click or tap a tile, or drag over up to ${D.LANDSCAPE.max} tiles. To move a tree, choose it and then its new spot, or drag it there.
3. Check the outline and price. Press **Apply** to change the land for everyone, or **Cancel** to leave it alone. Press the tool’s name to switch tools.
| Tool | Learn first | Cost per changed tile |
${Object.values(D.LANDSCAPE.tools).map(t => row(t.n, X(t.disc), cost(t.cost))).join('\n')}
## Trees
A moved tree keeps its looks and all its remaining wood. **Clear trees** gives no timber. Send [[gather|woodcutters]] if you want the wood, and let them finish before moving or clearing their trees. Plant on dry ground. Each new tree holds ${D.NODES.tree.amt} wood.
## Water
Use **Dig water** on clear ground to make a pond or extend a river. For a bend, dig the new channel first, then **Reclaim land** from the bank along the old one. Reclaimed ground can take buildings and roads.
## If the outline is red
Try a smaller patch of explored ground away from the edge. Leave room for people, animals, resources, buildings, sites, bridges, roads and track. Harbours and docks need water. People and traders need a way through. If a friend changed the same patch, mark it again.` },
    { id: 'training', g: 'town', n: 'Training people', k: 'train make create unit units soldiers villagers queue cancel gather point rally', t: `
Select a finished building and press a unit’s button.
- Hold \`Shift\` to train five at once.
- Up to 12 can wait in line. Click one in the line to cancel it and get the cost back.
- Several buildings of the same kind can be selected together, and they share the work.
## Gather point
With the building selected, {rc} the map to choose where new people go. Pick a tree, gold or berries, and new villagers start working there. On a touch screen, use the **Gather point** button.
## Where to train
${Object.keys(BUILDINGS).filter(t => BUILDINGS[t].trains).map(t => `- ${B(t)}: ${and(BUILDINGS[t].trains.map(U))}`).join('\n')}
- ${B('market')}: ${U('trader')}, in peaceful games` },
    { id: 'upgrades', g: 'town', n: 'Upgrades', k: 'research technology tech improve weapons weapon armour smithy better tools stronger troops soldiers', t: `
Upgrades are bought once and help everyone you have, now and later. Select the building and press the button.
${[...new Set(Object.values(TECHS).filter(t => !t.to).map(t => t.at))].map(b => `- ${B(b)}: ${and(Object.keys(TECHS).filter(t => TECHS[t].at === b && !TECHS[t].to).map(T))}`).join('\n')}
A good first set is ${T('axes')}, ${T('plough')} and ${T('carts')}.
## Stronger soldiers
The ${B('smithy')} makes weapons and armour for whole groups of soldiers. Many come in steps, and buying one shows the next.
${[['Swords, spears and lances', 'blades'], ['Bows and javelins', 'fletching'], ['Armour for every soldier', 'mail'], ['Shields for infantry', 'shields'], ['Coats for archers and skirmishers', 'padding'], ['Armour for horses', 'barding'], ['Muskets', 'rifling']].map(([n, t]) => `- **${n}:** ${and(steps(t).map(T))}`).join('\n')}
The barracks, archery range, stable, siege workshop, foundry, chapel and castle have upgrades for the people they train. The page of each soldier lists everything that helps them. Your Captain counts as infantry. Rivals on Easy buy only a few of these, so they are an edge for you.
## Good to know
Upgrades are different from [[discoveries|discoveries]], which belong to peaceful games and cost knowledge instead of resources. [[ruins|Ruins]] and [[friends|friends]] can give you an upgrade for free.` },
    { id: 'cheats', g: 'town', n: 'Cheats: free resources', ask: 'Are there cheats?', k: 'cheat code codes free extra unlimited resources give myself food wood gold stone conquest peaceful campaign sandbox', t: `
In any kind of game you can give yourself resources whenever you like.
- Open the menu (the button at the top right, or \`Esc\` with nothing selected) and press **Cheats**.
- Each press adds ${CHEAT.toLocaleString('en')} food, wood, gold or stone. **Of everything** adds that much of all four. Press as often as you want.
- Only your own town gets them. They do not count as gathered on the end screen, or toward [[campaign|campaign]] goals that ask you to gather something.
- In a peaceful game, cheated gold does not count toward the [[trade|trade]] you need for a merchant town.
- In a [[friend|game with a friend]], each of you can use them for your own town.` },
    { id: 'market', g: 'town', n: 'Buying and selling at the market', k: 'exchange buy sell price prices convert trade resources gold need stone', t: `
Select a [[b-market|market]] (${AGES[2]}, ${bc('market')}) to swap goods in lots of 100.
- Food and wood start at 115 gold to buy and bring 80 when you sell. Stone starts at 150 to buy and brings 104.
- Each purchase raises that price a little, and each sale lowers it.
- ${T('measures')}, from the University, makes buying cheaper and selling worth more.
- Hold \`Shift\` to trade five lots at once.
This is handy when one thing holds you up. To earn gold steadily, send [[trade|traders]] to a neighbour instead.` },

    { id: 'peace', g: 'peace', n: 'How a peaceful game works', ask: 'What do I do in a peaceful game?', k: 'peaceful mode peace nobody attacks relax calm what to do', t: `
Nobody attacks. The other towns are neighbours, and there is no hurry.
A good order of things:
1. Get food and wood coming in, as in [[first|your first ten minutes]].
2. Press \`K\` and choose a [[discoveries|discovery]].
3. Send your Captain to [[explore|explore]] and [[meet|meet the neighbours]].
4. Move to the ${AGES[2]}, build a market and start a [[trade|trade route]].
5. Put gardens, a fountain, a chapel and a library among your houses for [[comforts|happy homes]], and [[roads|lay roads]] so that they can [[homes|grow]].
6. Move on to the ${AGES[3]} and raise your first [[wonders|wonder]], or begin a [[projects|great project]].
Neighbours also tell you [[stories|stories]] and ask what you would do. There are [[win|nine ways to win]]. Pick the one you enjoy. For adventures together, open the [[council|World Council]].
Wolves and bandits still sit out in the wild, but they never come to your town, and they leave villagers and traders alone.` },
    { id: 'council', g: 'peace', n: 'The World Council', ask: 'What can we do after winning?', k: 'world council plans cooperative adventures co-op joint goals endless after winning keep playing endgame objectives multiplayer proposals vote', t: `
Open **World Council** from the menu or your realm (\`N\`), or press \`Shift + N\`. Your old town can join in. In a shared world both of you should refresh before reopening the same link.
## Pick a plan
1. Reach the ${AGES[C.age]}. If you play together, both towns must reach it and [[meet|find each other]].
2. Open **Plans**. Look for your town’s name on each card. **Other plans** draws a fresh set for everyone. You can ask as often as you like.
3. Press **Propose**. Your friend can **Agree and begin** or **Pass**. Alone, press **Begin** and do both jobs yourself.
4. Once you agree, work on your part. The bars show what each of you has done. A ship must come home, a trader must reach the other town and a scholar must be studying, not writing a book.
Finish both jobs for ${C.prize} [[renown|renown]] and a [[council-festivals|free festival]] each. Three fresh plans take their place, even after all [[win|nine victories]].
There is no time limit. If you change your minds, press **Suggest a change**. You keep your progress unless both of you agree to set the plan aside.
## While you work
Try a [[council-works|shared landmark]], renew your [[council-land|supplies]], welcome [[council-festivals|visitors]] or set up a [[agreement|trade agreement]]. All of these work without a plan too.` },
    { id: 'council-works', g: 'peace', n: 'World projects', ask: 'What can we build together?', k: 'world projects shared landmarks joint construction council builders fund share merchants gate glass arboretum lantern spires', t: `
Open the [[council|World Council]] and choose **Projects**. Each landmark grows on the town centre you already have. There is no need to make room.
1. **Fund your share** pays for your side of this stage. Your friend pays for their own side. The price below is for each town.
2. Send up to ${C.hands} builders. Villagers with no orders go first, then nearby gatherers. **Recall** brings them back without losing work.
3. When your part is ready the builders go back to their old work. Finish both sides to earn the benefit and open the next stage. In a solo game your side is enough.
| Stage | Age | Goods |
${C.stages.map((st, i) => row(i + 1, AGES[st.age], cost(st.cost))).join('\n')}
## Each stage adds
${Object.values(C.works).map((t, i) => '- **' + t.n + '** gives ' + t.bonus + (i ? ' ' : '% ') + t.gain + '.').join('\n')}
These landmarks are separate from the [[projects|great projects]] that win Works of a lifetime.` },
    { id: 'council-land', g: 'peace', n: 'Renewable resources', ask: 'What if I run out of trees or stone?', k: 'renewable wood food stone gold resources supplies exhausted mines deep mine stone yard coppice orchard land no trees left regrow', t: `
From the ${AGES[C.age]}, choose **Land** at the [[council|World Council]]. **Send** assigns a villager to a site. Press the building name to see where they work. You can send up to ${C.crew} to each job.
| Job | Place | Every ${C.batch} seconds per worker |
${Object.entries(C.fields).map(([r, t]) => row(t.n, B(t.at) + (r === 'w' ? ' or town centre' : ''), cost({ [r]: t.amt }))).join('\n')}
Time counts once your villagers arrive. They share the work on each batch and carry on until you **Recall** them or give them other orders. No trees or surface deposits are needed. Start at the town centre if you need wood for your first camp.
To plant a new wood for your villagers to cut, use [[landscape|Landscape]] after ${X('botany')}.
The [[council-works|Glass Arboretum]] improves every harvest. [[council-festivals|Harvest Home]] doubles your town’s yield for a while.` },
    { id: 'council-festivals', g: 'peace', n: 'Festivals and tourism', ask: 'How do I invite visitors?', k: 'festivals tourism visitors tourists celebration council gates guests lanterns harvest home travelling exhibition free festival', t: `
Choose **Festivals** at the [[council|World Council]] from the ${AGES[C.age]}. **Open gates** welcomes a group every ${C.every} seconds. Each guest brings ${C.fare} gold and a little renown. Different [[fine|fine places]], [[wonders|wonders]], [[projects|great projects]] and the [[fair|World’s Fair]] draw more guests, up to ${C.attraction} extra.
## Host a festival
Choose one to open your gates for a celebration lasting ${C.time / 60} minutes. Finish a council plan to cover the cost of your next one.
${Object.values(C.holidays).map(t => '- **' + t.n + '** (' + cost(t.cost) + '). ' + t.d).join('\n')}
If you and a friend hold **different** festivals at the same time, each group brings ${C.together} more guests to each town. Afterwards the visitors keep coming. Press **Close gates** to stop the visits.` },
    { id: 'agreement', g: 'peace', n: 'Trade agreements', ask: 'How do we exchange goods regularly?', k: 'trade agreement standing orders deliveries swap barter exchange resources supplies share loads regular automatic reserve pause council', t: `
1. [[meet|Meet]] the other town and build a [[b-market|market]] each. Open **Trade** in the [[council|World Council]].
2. Choose what to send and receive, in loads of ${or(C.loads)}. Choose five exchanges or **Until cancelled**. **Send offer** lets your friend check their side and accept or decline.
3. Join your markets or town centres by [[roads|road]] or send a [[trade|trader]]. The first load is ready after ${C.interval} seconds. A trader visit can deliver it in either direction.
Each exchange takes place in full. If either town would have less than ${C.keep} of the goods it sends, both keep their supplies until there is enough. At most one exchange takes place every ${C.interval} seconds.
Either of you can pause, resume or end the agreement. If both pause, both have to resume. A single agreement runs at a time. In a solo game, a computer [[friends|ally]] will trade five equal loads.` },
    { id: 'wonders', g: 'peace', n: 'Building wonders', ask: 'How do I build a wonder?', live: 'wonders', k: 'wonder wonders marvel great archive orchard exchange star tower observatory glass garden opera three wonders city of wonders', t: `
Wonders are the largest buildings in the game. In a peaceful game **three finished wonders win**, and nobody can knock them down.
1. Reach the ${AGES[3]}. See [[ages|moving to the next age]].
2. Learn the discovery the wonder needs. Press \`K\` and click it: your people study everything on the way there first.
3. Save up the cost.
4. Select a few villagers, press **Town** (\`R\`), choose the wonder and click the map.
5. Send more villagers to help. ${BUILDINGS.archive.time} seconds of work for one villager takes five about half a minute.
| Wonder | Age | Discover first | Cost |
${MARVELS.map(t => row(B(t), AGES[BUILDINGS[t].age].replace(' Age', ''), BUILDINGS[t].disc ? X(BUILDINGS[t].disc) : 'Nothing', bc(t))).join('\n')}
## What they do
${MARVELS.map(t => `- **${BUILDINGS[t].n}:** ${t === 'wonder' ? 'It has no other effect, but it counts as one of the three.' : BUILDINGS[t].d.replace('A wonder. ', '')}`).join('\n')}
Each finished wonder also brings 60 renown at once and 8 a minute, and pleases the homes around it. You can build one of each kind.
## The quickest way to three
${and(['archive', 'orchard', 'exchange'].map(B))} all belong to the ${AGES[3]}, so you do not need a later age. ${X('architecture')} makes building 40% faster, but it does need the ${AGES[4]}.
## In a conquest game
There is one [[b-wonder|Wonder]], in the ${AGES[4]}. Finish it and hold it for four minutes to win. It is under **Build**, and rivals will come for it.` },
    { id: 'projects', g: 'peace', n: 'Great projects', ask: 'What are great projects?', live: 'works', k: 'great project projects landmark landmarks stage stages phase cathedral square church harbour harbor port ship boat dock pier lighthouse water gardens park orangery late game food too much food spend use feast day feasts big build works of a lifetime', t: `
Great projects are landmarks that a town builds over a long time. Each one stands in four stages, and every stage changes how your town looks and what it can do. They are what the food of a large town is for. **Two finished projects win** a peaceful game.
1. Reach the ${AGES[3]} and learn the discovery the project needs.
2. Select a villager, press **Great projects** (\`X\`), choose one and click the map. This is the first stage, and it is built like any other building.
3. When you are ready, select it and press **Begin** for the next stage. The cost is paid once, at the start.
4. Send villagers. Press **Call five villagers**, or select some and {rc} the project. Nothing happens while nobody works on it, and nothing is ever lost by waiting.
Each finished stage goes on working while you build the next. You can have one of each project, and work on all three at the same time.
| Project | Discover first | Where |
${PROJECT_MENU.map(t => row(B(t), X(BUILDINGS[t].disc), BUILDINGS[t].shore ? 'Beside open water' : `Any clear ground, ${BUILDINGS[t].sz} by ${BUILDINGS[t].sz} tiles`)).join('\n')}
${PROJECT_MENU.map(t => `## ${BUILDINGS[t].n}\n| Stage | Cost | What it brings |\n${PROJECTS[t].stages.map((S, i) => row(`${i + 1}. ${S.n}`, cost(S.cost) + (S.age > 3 ? `. Needs the ${AGES[S.age]}` : ''), S.d)).join('\n')}`).join('\n')}
Every stage also brings renown: ${and(PROJECTS.cathedral.stages.map(S => S.fame))} when it is finished, and ${PROJECT_FAME} a minute from then on.
## Pleasing homes
A project is a [[comforts|comfort]] for the homes around it, and reaches ${PROJECT_REACH} tiles further with every stage. Later stages count as other kinds of comfort too, and the great bells please every home in your town. The panel shows how many homes it pleases.
## A place for the harbour
While you place the ${B('harbour')}, golden tiles show where its middle can go. If there are none, explore until you find a lake or a coast. Its pier and its ships look for the open water by themselves. From the first stage on, its ships can sail on [[voyages|great voyages]].
## Feast days
Once a project is finished, select it and press **Hold a feast day**. It costs ${FEAST.head} food for everybody in your town, and at least ${FEAST.least.toLocaleString('en')}. It brings ${FEAST.fame} [[renown|renown]] at once and warms your friendship with every neighbour you have met. You can hold one every ${FEAST.wait / 60} minutes.` },
    { id: 'fine', g: 'peace', n: 'Fine places', ask: 'What do I do with all this gold?', live: 'beauty', k: 'fine places place gold rich too much gold piles up late game spend use money lantern lamp square plaza bandstand music swan lake pond monument captain statue clock tower arch friendship palace people carousel merry go round fireworks rockets firework beautiful beauty decorate decoration design pretty fairest town', t: `
Fine places are what the gold of a rich town is for. They cost **gold and nothing else**, please the homes around them and bring [[renown|renown]] for as long as they stand. **Build every kind once** and you have won a peaceful game.
1. Reach the ${AGES[3]} and learn ${X('guilds')}, ${X('sculpture')} or ${X('terraces')}. Press \`K\` for the discoveries.
2. Select a villager, press **Town** (\`R\`), then **Fine places**. Or press **Fine places** straight away.
3. Choose one and click the map. Send more villagers to finish it faster.
| Place | Discover first | Gold | Renown a minute | For homes nearby |
${FINE_MENU.map(t => row(B(t), X(BUILDINGS[t].disc), BUILDINGS[t].cost.g.toLocaleString('en'), BUILDINGS[t].fine, CHARMS[BUILDINGS[t].charm])).join('\n')}
## What they do
${FINE_MENU.map(t => `- **${BUILDINGS[t].n}:** ${BUILDINGS[t].d}`).join('\n')}
What the first of a kind brings to the whole town, it brings only once. Renown and [[comforts|comfort]] come from every one.
## More than one
You can build as many as you like, except the palace. Each further one of the same kind costs half its first price more, and a lantern a tenth. The button shows the price of the next one.
A ${B('square')} lies flat: people walk across it, and you can draw a [[roads|road]] over it.
## Fireworks
Select the finished ${B('palace')} and press **Let off fireworks**. They cost ${SHOW.head} gold for everybody in your town, and at least ${SHOW.least.toLocaleString('en')}. They bring ${SHOW.fame} renown at once and warm your friendship with every neighbour you have met. You can hold them every ${SHOW.wait / 60} minutes. They are best after dark.
Your neighbours do not build fine places. They look at yours.` },
    { id: 'voyages', g: 'peace', n: 'Great voyages', ask: 'How do I send ships to unknown lands?', live: 'world', k: 'voyage voyages sail sailing sails ship ships boat boats sea seas ocean explore unknown land lands island islands chart map of the world crew captain sailor pilot cook carpenter naturalist merchant storyteller hold crate crates cargo supplies food timber trade goods treasure treasures animal animals plant plants puffin goat pony fox tortoise find finds log kittiwake evening star harbour l key', t: `
Ships from your ${B('harbour')} sail to lands that nobody at home has ever seen. They bring back treasures, new plants and animals, and a map of the wider world. **Chart all nine lands** and you have won a peaceful game.
1. Raise the first stage of a ${B('harbour')}. See [[projects|great projects]].
2. Press \`L\`, or select the harbour and press **Open the chart**. Choose a land with a **?** and press **Fit out a ship**.
3. Choose who goes and what they carry, then press **Set sail**.
4. When the ship meets something, it shows at the top right, and in your realm (\`N\`). Press it and choose what to do.
**Nothing can go badly wrong.** Every ship comes home, nobody is lost, and a ship waits for your answer as long as you like. The sailors live at the harbour, so no villager leaves town.
## Crew
| Who | Costs | What they do |
${Object.keys(CREW).map(k => row(`**${CREW[k].n}**, ${CREW[k].who}`, cost(CREW[k].cost), CREW[k].d)).join('\n')}
Each of them also has answers that nobody else can give.
## What to carry
${Object.keys(CRATES).map(k => `- **${CRATES[k].n}** (${cost(CRATES[k].cost)} a crate): ${low(CRATES[k].d[0]) + CRATES[k].d.slice(1)}`).join('\n')}
Food and timber that are left over go back into your stores. A ship needs ${VOYAGE.food.slice(1).join(', ').replace(/, (\d+)$/, ' or $1')} crates of food, depending on how far it goes. If it uses some up on the way, the voyage only takes longer. Trade goods bring ${VOYAGE.sell.slice(1).join(', ').replace(/, (\d+)$/, ' or $1')} gold a crate, more the further you go.
## Further out
| Stage of the harbour | Crates | Crew | Ships | Reaches |
${PROJECTS.harbour.stages.map((S, i) => row(S.n, VOYAGE.hold[i + 1], VOYAGE.berths[i + 1], VOYAGE.ships[i + 1], ['Nearby seas', 'Nearby seas', 'The open sea', 'The far ocean'][i])).join('\n')}
Most lands can only be found once a nearer one is on your chart.
## What they bring home
Every land has two finds. You can take one on each visit, or both with a naturalist aboard when one of them is alive, or for ${VOYAGE.both} crates of trade goods. Animals wander about your town, plants grow by your doors and gardens, and treasures stand at the town centre.
| Find | Kind | What it does |
${Object.keys(FINDS).map(f => row(FINDS[f].n, FINDS[f].kind[0].toUpperCase() + FINDS[f].kind.slice(1), FINDS[f].d)).join('\n')}
The chart (\`L\`) keeps your finds and the logs of your last voyages.` },
    { id: 'discoveries', g: 'peace', n: 'Discoveries', ask: 'How do discoveries work?', k: 'discover research study learn tech tree technology science knowledge k key book idea golden age', live: 'learning', t: `
Discoveries are the tree of ${Object.keys(DISC).length} ideas in a peaceful game. They cost knowledge, which comes in by itself.
1. Press \`K\`, or the book at the top right.
2. Click what you want. If it is far along, your people learn everything on the way first.
3. Carry on playing. When one is done, the next in line starts.
- Each column needs its age. You cannot study a ${AGES[3]} idea in the ${AGES[2]}.
- You can change your mind at any time. Progress is kept.
- If nothing is chosen, the book glows. A little knowledge is saved up while you decide.
- The last one, ${X('golden')}, wins the game. It needs all four ideas of the ${AGES[6]}.
See [[knowledge|getting knowledge faster]], [[landscape|the discoveries that let you shape trees and rivers]] and [[ref-discs|the full list]].` },
    { id: 'knowledge', g: 'peace', n: 'Getting knowledge faster', k: 'knowledge a minute research speed faster discoveries slow library libraries science study quicker', t: `
The number under the discovery tree (\`K\`) shows how much knowledge you get each minute, and from where.
| Source | Knowledge a minute |
| Your town | 3, plus about 1 for every 8 people |
| ${B('library')} | 4 each, up to three |
${BOOKS ? `| [[library|Scholars]] in libraries | ${D.SCHOLAR} each, up to ${D.SCHOLARS_MAX} |\n` : ''}| ${B('chapel')} | 1.5 each, up to two |
| ${B('university')} | 6, for the first one |
| ${T('lectures')} at the University | ${TECHS.lectures.fx[0].know} |
| ${B('coffee')} | 2 each, up to three |
| [[comforts|Happy homes]] | 0.1 for each comfort near each home |
| [[homes|Townhouses and manors]] | ${HOMES[2].know} and ${HOMES[3].know} each |
| [[friends|Friendships]] | 1.5 for each step with each neighbour |
| ${X('tally')} | 2 |
| ${B('glasshouse')} | 5 |
| The tall ships of the ${B('harbour')} | 6 |
| ${and(['lanternvine', 'tea'].map(f => FINDS[f].n))} from [[voyages|great voyages]] | ${FINDS.lanternvine.fx[0].know} and ${FINDS.tea.fx[0].know} |
On top of that, ${X('philosophy')} adds 15%, ${X('method')} 20%, the ${B('archive')} 40%, the ${B('observatory')} 25% and the finished ${B('watergarden')} 10%.
A good plan is ${X('tally')}, then ${X('writing')}, then three libraries.` },
    { id: 'library', g: 'peace', n: 'What libraries do', ask: 'What do libraries do?', k: 'library libraries scholar scholars study book books write writing knowledge use purpose for inside', t: `
A library makes discoveries come sooner. Learn ${X('writing')}, then find it under **Town** (${bc('library')}).
- It brings **4 knowledge a minute** by itself, for up to three libraries.
- It brings half a [[renown|renown]] a minute, also for up to three.
- It is a [[comforts|comfort]] for the homes around it.
- It counts as one of the two buildings you need for the ${AGES[3]}.${BOOKS ? `
## Sending villagers to study
Select villagers and {rc} a finished library, or select the library and press **Send a villager to study**. Up to ${BUILDINGS.library.gar} fit inside. You can also set the town centre’s gather point on a library.
Each scholar brings ${D.SCHOLAR} knowledge a minute, for up to ${D.SCHOLARS_MAX} scholars in all your libraries together. **Back to work** sends them back to what they did before. The town bell does not call villagers into libraries.
## Writing books
Select the library and choose a book. The scholars inside write it instead of studying, and nothing happens while nobody is inside. Every book brings ${D.BOOK_FAME} renown as well.
| Book | Cost | What it does | With four scholars |
${Object.values(BOOKS).map(b => row(b.n, cost(b.cost), b.d, b.work / 240 === 1 ? '1 minute' : b.work / 240 + ' minutes')).join('\n')}
${X('press')} makes the scholars write twice as fast.
Each is written once, except the copies. For those you need another finished book, and a neighbour you have met.` : ''}` },
    { id: 'comforts', g: 'peace', n: 'Happy homes and comforts', ask: 'What does “No comforts near” mean?', k: 'comfort comforts no comforts near happiness happy home homes house pleases more home charm garden fountain beautiful town design layout place houses of 4', t: `
In a peaceful game, houses like to be close to pleasant places. Each kind of pleasant place near a house is one **comfort**, and a house can have up to four.
When you place a house, the label tells you what that spot offers:
- **No comforts near** means there is nothing pleasant close by yet. You can still build there. The house works as usual and holds as many people.
- **2 of 4 comforts near** means it will have two from the start.
When you place a garden or another pleasant building, the homes it would please light up, and the label says **Pleases 3 more homes**.
## What counts as a comfort
| Kind | Any one of these |
${Object.keys(CHARMS).map(c => row(CHARMS[c][0].toUpperCase() + CHARMS[c].slice(1), or(Object.keys(BUILDINGS).filter(t => BUILDINGS[t].charm === c && !BUILDINGS[t].project).map(B).concat(PROJECT_MENU.flatMap(t => PROJECTS[t].stages.map((S, i) => S.charm === c && `${B(t)} from stage ${i + 1}`).filter(Boolean)))))).join('\n')}
They have to be **different kinds**. Two gardens count once. They reach about eight tiles, measured from the middle of one building to the middle of the other. [[projects|Great projects]] reach further.
## What you get
Every comfort of every house brings 0.4 gold, 0.1 knowledge and 0.1 renown a minute. Ten houses with four comforts each bring 16 gold, 4 knowledge and 4 renown.
## A simple plan
Learn ${X('pottery')} for gardens and ${X('stonecraft')} for fountains. Put a garden, a fountain, a chapel and a market in the middle and build houses around them. Houses you already have become happier as soon as something pleasant is finished nearby.
Select a house to see which comforts it has.
Comforts are also the first thing a house needs to [[homes|grow into a townhouse]].` },
    { id: 'homes', g: 'peace', n: 'Homes that grow: townhouses and manors', ask: 'How do houses grow?', k: 'home homes house houses grow growing bigger larger better upgrade improve cottage cottages townhouse townhouses manor manors mansion goods bread cloth books level spend food gold late game', t: `
In a peaceful game a house starts as a cottage. In a good spot it grows into a townhouse, and later into a manor.
| | Townhouse | Manor |
| From | ${AGES[HOMES[2].age]} | ${AGES[HOMES[3].age]} |
| [[comforts|Comforts]] near it | ${HOMES[2].comforts} | ${HOMES[3].comforts} |
| A [[roads|road]] | Yes | Yes |
| Bread | From a ${B('mill')} | From a ${B('mill')} |
| Cloth | From a ${B('market')} | From a ${B('market')} |
| Books | No | From a ${B('library')} |
| The goods cost, once | ${cost(HOMES[2].cost)} | ${cost(HOMES[3].cost)} |
| Room for more people than a cottage | ${HOMES[2].pop} | ${HOMES[3].pop} |
| Knowledge a minute | ${HOMES[2].know} | ${HOMES[3].know} |
| Renown a minute | ${HOMES[2].fame} | ${HOMES[3].fame} |
One mill, one market and one library anywhere in your town are enough for every home.
1. Put pleasant places near your houses.
2. Select a house and press **Lay a road from here**, or [[roads|draw a road]].
3. Wait. Homes that have everything grow by themselves, two at a time at most.
Select any house to read what it still needs.
## Who decides
- Homes only help themselves while your stores are well filled: ${HOME_KEEP.f} food and ${HOME_KEEP.g} gold always stay for you.
- **Grow** on a selected house starts at once, without that reserve. Double-click a house to select every one in view.
- Press **Homes grow by themselves** to make them wait for you, for example while you save for a wonder. Press it again to let them go on.
A home never shrinks again, even if you change what is around it. Your neighbours’ homes grow too.
## People in the streets
Townspeople walk from their homes to gardens, markets and other pleasant places, and prefer to follow roads. Larger homes send out more of them. They are only there to be looked at: they take no orders, and do not count as people in your town.` },
    { id: 'roads', g: 'peace', n: 'Laying roads', ask: 'How do I lay a road?', k: 'road roads street streets path paths pave paving lay draw build remove erase take up faster walk speed connect cobble', t: `
Roads belong to peaceful games. They cost ${cost(ROAD.cost)} a tile and nobody has to build them: they are there as soon as you let go.
## Drawing
1. Select a villager, press **Town** (\`R\`) and choose **Road**. Any house has the same button, **Draw roads**.
2. Drag on the map, in any direction. The label shows the cost. Red places are in the way and are left out.
3. Draw the next stretch, or press \`Esc\` when you are done. On a touch screen press **Cancel**.
While you draw, homes with a good road have a green edge, and homes without one a dashed yellow edge.
- **The quick way:** select a house and press **Lay a road from here**. It finds the shortest way.
- **Take a road up:** drag along it. You do not get the wood back.
- **Build over it:** any building may stand on a road and replaces it. A [[b-gate|gate]] keeps the road running through.
## What roads do
- A home needs one beside it to [[homes|grow]]. It has to lead to your town centre or a market.
- Everybody walks a quarter faster on a road, your villagers and traders too. ${X('roads')} is a discovery and adds to this wherever they walk.
Roads look like earth tracks at first, cobbles from the ${AGES[3]} and pale flagstones in the ${AGES[5]}.` },
    { id: 'meet', g: 'peace', n: 'Finding and meeting neighbours', k: 'find neighbour neighbor town other civilization civilisations explore met not met anybody yet where are they contact', t: `
You have to meet a neighbour before you can trade or make friends. When either player finds the other in a shared world, both can send gifts straight away. It happens by itself as soon as one of your people sees their town or one of their people, or when a trader of theirs reaches you.
1. Select your scout, or press \`Y\` for your Captain.
2. {rc} far away on the dark part of the map. Hold \`Shift\` to line up several places.
3. Towns are far apart, so try the opposite side of the map first.
When you meet, the neighbour greets you and appears at the top right. ${X('astronomy')} shows the whole map and introduces you to everyone, but that is late in the game.
Next: [[friends|making friends]] and [[trade|trade routes]].` },
    { id: 'friends', g: 'peace', n: 'Friendship, gifts and allies', ask: 'How do I become allies with a neighbour?', live: 'friends', k: 'ally allies alliance diplomacy friend friends gift gifts and trade how to give supplies ask for send it neighbour neighbor relations lady ysolde baron hask queen maerwen asks for request computer town quiet multiplayer connect towns', t: `
Open your realm (the crown, or \`N\`) to see each friendship. **Gifts & trade** is also in the menu when you play together.
## With another player
- When either of you [[meet|finds the other]], you can both **Give** or **Ask for** 100 of any resource. The top row shows your stores.
- Press **Send** under their request or give the goods they asked for. A request waits three minutes. You can give as often as you like. The first gift each minute earns friendship.
- [[trade|Trade]] alone can make you allies. Every trader visit counts in either direction. On **Gifts & trade**, train a trader for your friend or send one who is idle.
- **Show on map** takes you to your friend’s town centre. Press **Lay a road** and join your town centres or markets with one continuous [[roads|road]]. You can build it together. The link adds a point every ${BOND.roadEvery} seconds while it lasts.
## With a computer town
- **Gift** sends 100 gold. A request for supplies waits four minutes. Choose **Send it** if you want to help.
- You need **${ST.BOND_NEED}** [[stories|stories]] as well as 85 friendship to become allies. The numbers under each neighbour show your progress. Players never need stories with one another.
- Computer towns leave at least two minutes between new stories and requests. They wait while you have a story from them and stop asking for supplies once you are allies.
## Earning friendship
| What you do | Friendship |
| Answer a request | ${BOND.help} |
| Send a gift, once a minute each | ${BOND.gift} |
| Each trader visit between players | ${BOND.sharedVisit} |
| Each trader visit with a computer town | ${BOND.visit} |
| A story you share | 3 to 18 |
${X('envoys')} makes friendship grow half again as fast.
| Step | At | What they do for you |
| Good neighbours | 20 | Show you their town on the map |
| Friends | 50 | Teach you an upgrade, or send 200 gold |
| Allies | 85 | Send 250 of everything |
Every step also makes trade with them pay 15% more, and brings 1.5 knowledge and 1 renown a minute.
Being allies with **every** neighbour wins the game. Taking sides in a quarrel can cost a little friendship, but you never slip back a step.` },
    { id: 'stories', g: 'peace', n: 'Neighbours’ stories', ask: 'What are the stories neighbours tell?', k: 'story stories tale tales quest quests event events choice choices festival fair harvest caravan lost wagon bridge build together riddle wedding flock sheep beacon mine mason border stone quarrel winter scroll answer lasting thanks boon give up not now', t: `
Neighbours you have met tell you what is going on in their lives, and ask what you would do. There are ${Object.keys(ST.ALL).length} stories, and some come back later in the game.
1. A scroll with the story’s name appears under the neighbour at the top right. Press it, or click the neighbour’s words at the bottom of the screen. On a phone, open your realm.
2. Read it and choose an answer. Every answer shows what it costs and what it brings. You can also press its number.
3. Some answers start a small job. The scroll turns into an hourglass that says what to do.
Take your time. A story waits until you answer, and **Not now** costs nothing.
## The jobs
- **Find something:** press \`Y\` and send the Captain to the place. Press the story and then **Show me the place** if you cannot find it. The Captain earns ${STORY_XP} experience. Sometimes wolves are there first.
- **Work together:** select villagers and {rc} the bridge, mine or beacon. More villagers are quicker, and your neighbour’s people help while yours are there.
- **Plant a garden, or study:** build it anywhere in your town, or keep [[library|scholars]] in a library.
- **A fair or a feast:** it runs by itself once you have paid for it.
You can press the story and **Give this up**. What you paid is not returned.
## What you win
Friendship, [[renown|renown]], resources, knowledge, or new villagers. A bridge shortens the road for everybody and stays for good. Some answers bring **lasting thanks**:
| Thanks | What it does |
${Object.values(BOONS).map(b => row(b.n, b.d)).join('\n')}
What you chose can come back to you later in another story.
## Stories and allies
A computer neighbour becomes your ally only once you have shared **${ST.BOND_NEED} stories** with them, however good the friendship is. Any answer except Not now and giving up counts. A friend playing with you tells no stories and needs none.` },
    { id: 'trade', g: 'peace', n: 'Trade routes', ask: 'How do I set up a trade route?', live: 'trade', k: 'trade route routes trader traders caravan cart merchant market neighbour establish start set up gold income trader not moving idle merchant town 3000', t: `
A trader walks to a neighbour’s town and brings back gold, again and again, without more orders.
1. Reach the ${AGES[2]} and build a [[b-market|market]] (${bc('market')}).
2. [[meet|Meet a neighbour]]. You need to have found somebody to trade with.
3. Select the market and press **Train trader** (\`R\`, ${uc('trader')}).
4. That is all. The trader sets out alone and keeps going back and forth. Dashed lines on the small map show your routes.
For regular deliveries of goods, sign a [[agreement|trade agreement]] with your trading partner.
## Choosing where they go
In a shared world, open **Gifts & trade** (\`N\`). Once you have met, **Train a trader** sends a new trader from your market to your friend. **Send an idle trader** starts an existing one on that route. The numbers show how many traders each of you has sent.
Select a trader and press **Trade with** and the neighbour’s name. The number on the button is what one round trip brings. You can also {rc} the neighbour’s town.
## Earning more
- **Distance pays.** A town twice as far brings twice as much a trip. Put the market on the side of your town that faces away from the neighbour, if there is room.
- **Friendship pays.** Each step, from strangers to allies, adds 15%.
- ${X('coinage')} and ${X('caravans')} add 25% each, and the ${B('exchange')} 40%. The warehouses and the tall ships of the ${B('harbour')} add 10% and 20%.
- ${X('roads')} makes traders 15% faster.
- **More traders.** Each takes one place in your population.
The neighbour earns about a third as much from each visit, and you earn the same way when their traders visit you. Both count toward the 3,000 gold that wins the game.
## If a trader stands still
- You have not met anybody yet. It leaves by itself once you do.
- You pressed Stop. Give it a **Trade with** order.
- You are looking at another town’s trader. Yours has your colour.
Bandits and wolves leave traders alone in peaceful games.` },
    { id: 'renown', g: 'peace', n: 'Renown', k: 'fame renown score points reach 800 reputation', live: 'renown', t: `
Renown is how well known your town is. **800 renown wins** a peaceful game. It never goes down.
| Every minute | Renown |
| Each [[wonders|wonder]] | 8 |
| Each finished stage of a [[projects|great project]] | ${PROJECT_FAME} |
| Each [[fine|fine place]] | ${Math.min(...FINE_MENU.map(t => BUILDINGS[t].fine))} for a lantern, up to ${Math.max(...FINE_MENU.map(t => BUILDINGS[t].fine))} for the palace |
| Each [[shrines|shrine]] you hold | 2 |
| Each ${B('statue')}, up to four | 1 |
| Each step of [[friends|friendship]] | 1 |
| Each ${B('library')}, up to three | 0.5 |
| Each comfort of each [[comforts|happy home]] | 0.1 |
| Each [[homes|townhouse and manor]] | ${HOMES[2].fame} and ${HOMES[3].fame} |
| Each age after the first | 1 |
## All at once
| Deed | Renown |
| Finishing a wonder | 60 |
| Finishing a stage of a great project | ${PROJECTS.cathedral.stages.map(S => S.fame).join(', ').replace(/, (\d+)$/, ', then $1')} |
| A feast day | ${FEAST.fame} |
| [[fine|Fireworks]] | ${SHOW.fame} |
| Charting a new land on a [[voyages|voyage]] | ${VOYAGE.fame.slice(1).join(', ').replace(/, (\d+)$/, ' or $1')} |
| Bringing home a find | ${Math.min(...Object.values(FINDS).map(f => f.fame))} to ${Math.max(...Object.values(FINDS).map(f => f.fame))} |
| A new step of friendship | 15, 30, then 45 |
| Meeting a neighbour | 15 |
| A discovery | 5 to 25, more for later ones |
${BOOKS ? `| Finishing a [[library|book]] | ${D.BOOK_FAME}, and ${BOOKS.chronicle.fame} more for the chronicle |\n` : ''}| Sending what a neighbour asks for | 10 |
| A neighbour’s [[stories|story]] | Up to 90, for a feast |
| Treasure, camp or ruin | 8 |
| Each trader arriving | 1 |
Wonders are the strongest source. Press \`N\` to see what you earn now.` },

    { id: 'captain', g: 'captain', n: 'Your Captain', k: 'hero captain skills abilities spells war cry earthbreaker hearthlight fallen dead died returns respawn heal health', live: 'captain', t: `
Every game starts with one Captain, your best fighter and explorer. Press \`Y\` to select them, twice to jump there.
| Skill | Key | From level | What it does |
${Object.values(SPELLS).map((s, i) => row(`**${s.n}**`, '`' + 'UIO'[i] + '`', s.lv, `${s.d} Ready again after ${s.cd} seconds.`)).join('\n')}
- The Captain mends by themselves whenever they are not fighting, about 2 health a second.
- **If they fall,** they come back to your town centre after ${D.HERO_BACK} seconds at the same level. You lose nothing else.
- They do not take a place in your population and cannot be trained.
- Only the Captain can search [[ruins|ruins]].
See [[levels|how your Captain levels up]].` },
    { id: 'levels', g: 'captain', n: 'How your Captain levels up', ask: 'How does my Captain level up?', live: 'captain', k: 'level levels leveling levelling experience xp hero captain stronger peaceful mode gain earn max level 5', t: `
The Captain earns experience from exploring and fighting. In a peaceful game **exploring is the main way**.
| What | Experience |
| Searching a [[ruins|ruin]] | ${XP.ruin} |
| Clearing a [[camps|bandit camp]] | ${XP.camp} |
| Claiming a [[shrines|shrine]] | ${XP.shrine} |
| Picking up [[treasure|treasure]] | ${XP.chest} |
| Each bandit or ordinary soldier beaten | ${XP.soldier} |
| Each wolf beaten | ${XP.wolf} |
| Reaching the place in a neighbour’s [[stories|story]] | ${STORY_XP} |
| Each time a trader of yours reaches a neighbour | ${XP.trade} |
**The Captain has to be close by,** within about ten tiles, but does not have to do it alone. Anything your scout or soldiers do far away from the Captain teaches nothing. Trade is the exception: it counts wherever the Captain is.
| Level | Experience in all | New |
${[2, 3, 4, 5].map(l => { const s = Object.values(SPELLS).find(q => q.lv === l); return row(l, HERO_XP[l], s ? s.n : 'Stronger'); }).join('\n')}
Every level adds 30 health and 2.5 attack. The level is the number on the portrait at the top right, and the thin line is progress to the next one.
## In a peaceful game
1. Begin with treasure near home, then the ruins with two guards.
2. Bring four or five soldiers for bandit camps and shrines. You can train them even in a peaceful game.
3. Go early. Neighbours’ Captains look for the same places in the first ten minutes or so.
4. On a small map there is not quite enough out there for level 5. The rest comes from [[trade|trade]].
## In a battle
Enemy soldiers bring ${XP.soldier}, knights, guards and siege engines ${XP.strong}, an enemy Captain ${XP.hero}, and each enemy building 15.
In the story campaign the Captain keeps levels from mission to mission, and each mission has a highest level.` },
    { id: 'explore', g: 'captain', n: 'Exploring and what you can find', ask: 'What is out there to explore?', k: 'explore exploring scout fog dark map treasure site sites secrets diamonds rewards wilderness', t: `
Send the Captain with \`Y\`, then {rc} the dark part of the map. The scout is faster and sees far, but cannot search ruins.
| Place | Guarded by | What you get |
| [[treasure|Lost treasure]] | Nobody, or wolves | 90 to 150 food, wood or gold |
| [[camps|Bandit camp]] | Five bandits | 150 gold and 120 food or wood |
| [[ruins|Ancient ruin]] | Two or three bandits | A surprise. Captain only |
| [[shrines|Hearth shrine]] | Three bandits | About 36 gold a minute for as long as you hold it |
Places you have found show as diamonds on the small map. Villagers cannot claim any of them.` },
    { id: 'treasure', g: 'captain', n: 'Lost treasure', k: 'chest treasure loot wolves', t: `
${SITES.chest.d} Any soldier or scout will do, but the Captain earns ${XP.chest} experience for being there.
- There are two near every town. One is free to take, and two wolves guard the other.
- More lie further out, with three wolves.
- You get 90 to 150 food, wood or gold.` },
    { id: 'camps', g: 'captain', n: 'Bandit camps', k: 'bandits bandit camp fight hoard tents orange diamond dangerous too strong', t: `
Five bandits guard each camp. Beat them all and the hoard is yours: 150 gold and 120 food or wood.
- Early on five is too many for the Captain alone. Bring four or five [[u-footman|footmen]] or wait for level 2.
- Select everyone, press **Attack-move** (\`Q\`) and click the camp, so they all fight together.
- Use War cry (\`U\`) when they meet, and Earthbreaker (\`I\`) with bandits all around you.
- Step back if it goes badly. Bandits mend too, so come back stronger.
In a peaceful game bandits never leave to attack your town.` },
    { id: 'ruins', g: 'captain', n: 'Ancient ruins', k: 'ruin ruins explore search ancient writings free technology five seconds', t: `
Only the Captain can search a ruin. Beat the two or three bandits, then keep the Captain beside it for about five seconds.
You get one of these, and ${XP.ruin} experience:
- a free [[upgrades|upgrade]]
- three soldiers who join you
- 130 gold and 100 stone
- a map of the lands around, and 60 gold
If nothing happens, a guard is still alive or somebody else’s soldiers are standing there too.` },
    { id: 'shrines', g: 'captain', n: 'Hearth shrines', k: 'shrine shrines hold claim capture gold income flow keep white diamond', t: `
A shrine pays its keeper about 36 gold a minute, and 2 renown a minute in peaceful games.
1. Beat the three bandits.
2. Keep the Captain or a soldier beside it for about five seconds.
It stays yours after you leave, until somebody else claims it the same way. Other Captains do go looking, so leave a soldier or two there if you want to be sure. With people from two towns beside it, nobody can claim it.` },

    { id: 'fight', g: 'war', n: 'Fighting basics', ask: 'Which soldiers beat which?', k: 'combat battle attack war army soldiers counter counters beats strong against rock paper scissors attack-move patrol hold ground formation', t: `
| Soldier | Good against | Fears |
| ${U('spearman')} | Cavalry | Archers, footmen |
| ${U('footman')} | Spearmen, buildings | Archers, knights |
| ${U('archer')} | Infantry | Skirmishers, cavalry |
| ${U('skirmisher')} | Archers | Cavalry, footmen |
| ${U('knight')} | Nearly everything | Spearmen |
| ${U('ram')} | Buildings only | Soldiers on foot |
| ${U('catapult')} | Buildings and crowds | Anything that gets close |
| ${U('musketeer')} | Knights and most infantry | Skirmishers, royal guards, cannon |
| ${U('dragoon')} | Archers, catapults and cannon | Spearmen, knights, royal guards |
| ${U('cannon')} | Buildings, archers and musketeers | Cavalry, infantry up close |
| ${U('landship')} | Soldiers of every kind | Cannon, rams, catapults |
| ${U('repeater')} | Crowds of soldiers | Cannon, catapults, landships |
## Orders for soldiers
- **Attack-move** (\`Q\`, then click): march and fight everything on the way. Use this for armies. A plain move walks past enemies.
- **Patrol** (\`E\`): walk back and forth between two places and fight on the way.
- **Hold ground** (\`A\`): fight only what is in reach and never chase.
## Good habits
- Mix spearmen in front with archers behind.
- Buy [[upgrades|upgrades]] at the [[b-smithy|smithy]] for the soldiers you have most of, and look at the building that trains them too.
- Bring a [[u-healer|healer]] or two and keep them behind the line.
- A catapult’s rocks and a cannon’s iron balls hurt your own people as well.` },
    { id: 'defend', g: 'war', n: 'Defending your town', k: 'defend defence defense wall walls gate tower castle town bell shelter garrison raid under attack protect villagers', t: `
- **Town bell** (\`G\`, or the button at the town centre): every villager runs to the nearest shelter. Ring it again to send them back to work.
- **Shelter** (\`Z\`): send people into a town centre (${BUILDINGS.tc.gar} places), watchtower (${BUILDINGS.tower.gar}), castle (${BUILDINGS.castle.gar}) or gun bastion (${BUILDINGS.bastion.gar}). They heal inside, and villagers and archers add arrows. \`Alt\` and right-click does the same.
- **Walls:** a [[b-palisade|palisade]] costs ${bc('palisade')} a piece, a [[b-wall|stone wall]] ${bc('wall')}. Drag to draw a line, and put a [[b-gate|gate]] in it.
- **Watchtowers** shoot from range. A [[b-castle|castle]] does much more, and a [[b-bastion|gun bastion]] reaches further than a watchtower.
- Keep spearmen by the gate. Early raids often come on horseback.
\`Space\` jumps to where you are being attacked.` },
    { id: 'siege', g: 'war', n: 'Attacking a town', k: 'destroy enemy buildings castle walls siege ram catapult cannon conquest beat rival', t: `
- Soldiers barely scratch stone. Bring [[u-ram|battering rams]] from the ${AGES[3]}, [[u-catapult|catapults]] from the ${AGES[4]}, or [[u-cannon|cannon]] from the ${AGES[5]}.
- Rams hit only buildings, and swords kill them quickly. Keep soldiers beside them.
- Take down towers and the castle first, then buildings that train soldiers.
- Heal between fights. A [[u-healer|healer]] or Hearthlight (\`O\`) does it in the field.
A rival is beaten when nothing is left that can carry on. You do not have to hunt down the last villager.` },
    { id: 'stand', g: 'war', n: 'Last stand', k: 'waves raiders survive 12 waves twelve hold out', t: `
One town against 12 waves of raiders.
- The first wave comes after five minutes, then one about every two minutes. The time is shown at the top right.
- Archers and skirmishers join from wave 3, riders from wave 5, and knights and rams from wave 7. From wave 6 they come from two sides.
- \`Space\` shows where a wave is coming from.
- You win when the last wave is beaten.
Start walls and a barracks early, and see [[defend|defending your town]].` },

    { id: 'campaign', g: 'more', n: 'Story campaign', k: 'campaign story missions captain’s road mission goals keepsake replay', t: `
**The Captain’s Road** is six linked missions, from rebuilding a burned village to Baron Hask’s last stronghold. Open it with **Story campaign** on the title screen.
- Goals are at the top left. Click one to see where it is. Goals under **If you can** are extra.
- Choose Easy, Normal or Hard before each mission. You can change it every time.
- Your Captain keeps levels from one mission to the next, and gets at least one level from every mission won.
- After most missions you choose one of two [[ref-perks|keepsakes]].
- You can replay any mission you have won.` },
    { id: 'friend', g: 'more', n: 'Playing with a friend', ask: 'How do I play with a friend?', k: 'multiplayer two players online invite link join co-op coop together connect connection internet talk chat share shared world reopen rejoin return resume carry on alone recover friend lost seat sync multiplayer backup', t: `
Two people, each with a town of their own, in one peaceful world.
1. Choose **Play with a friend** on the title screen. Pick a name for yourself, a name for your town and your people. Make an invite link.
2. Send the link to your friend and keep the page open.
3. Your friend names their own town and presses **Join**. You both see each other’s names and town names in the menu and under **Gifts & trade** (\`N\`).
To rename your town while playing together, press your town’s name under the age at the top of the screen. Type a new name or roll the die, then press **Keep**. Your friend sees it straight away. The game keeps going.
Once either of you finds the other town, open **Gifts & trade** (\`N\`) to give, ask for supplies, send traders or lay a road. [[friends|An alliance]] takes 85 friendship. Trade alone can get you there. Press \`Enter\` to talk. Pause and speed are shared.
Open the [[council|World Council]] for a plan you can tackle together, even in a town you have played for years.
## Coming back later
- Each link has its own save in both browsers. Either player can reopen it from [[saving|Your towns]] on the title screen or the same link. Time waits for the other player.
- **Carry on alone for now** advances this shared world. If you both play on separately, you may have to choose together which copy to keep.
- For a separate solo town, press **Save and go to the title**, then **New game**.
## If one of you loses the game
One player with a save or a [[saving|backup file]] can bring both towns back. Open the world and send your friend the invite link. They press **Join** to get their own town back. Keep your file private. It opens your seat in the game.
## If it does not connect
Both of you should refresh the page, so you have the same version. Some office and mobile networks block direct connections; try another network. Joining lets each of you see the other’s internet address.` },
    { id: 'sky', g: 'play', n: 'Day and night, seasons and weather', ask: 'Does winter hurt my farms?', k: 'sky sun moon night dark darkness too dark day evening sunset sunrise dawn time hour season seasons spring summer autumn fall winter snow snowing rain raining mist fog foggy weather storm sand cloud clouds lantern lanterns lamp lamps windows stars fireflies northern lights turn off always day brighter crops cold freeze', t: `
The sun rises and sets over your town, the seasons turn, and the weather comes and goes. **All of it is only to look at.** Night, rain and winter never slow your people, spoil a field or cost you anything.
## What you will see
- **Day and night:** a day lasts about ${Math.round(SKY.DAY / 60)} minutes at normal speed. As it gets dark, windows light up, and lanterns come on along your [[roads|roads]].
- **Seasons:** each lasts about ${Math.round(SKY.SEASON / 60)} minutes, and turns slowly into the next. Woods blossom, change colour and stand bare, and snow settles on the roofs.
- **Weather:** rain, snow and drifting mist, with fair skies in between. The desert has blowing sand, and never snow.
Each land begins in a season of its own: ${Object.keys(MAPS).map(m => `${MAPS[m].n} in ${SKY.SEASONS[SKY.HOME[m]].toLowerCase()}`).join(', ')}.
## If you would rather not
Press the sun or moon at the top of the screen, or open the menu and choose **Sky and seasons**. You can keep it always day, and turn the seasons or the weather off. The choice is kept for all your games.
With a friend, you both have the same hour and the same weather, but each of you chooses what to see of it.` },
    { id: 'saga', g: 'more', n: 'The story of your town', ask: 'Can I look back at how my town grew?', k: 'story history book pages album diary journal chronicle remember memories past look back film movie video time-lapse timelapse replay watch grow growing beginning first cottage', t: `
Your town keeps a book about itself. It writes down the first cottage, each new age, every finished wonder and landmark, new friends, ships that come home and a good deal of small news, with a picture of the town as it was that day.
Press \`J\` to open it, or choose **The story of your town** in the menu (\`Esc\`), in your realm, or when a game is over.
## The book
- Turn the pages with **Back** and **Next**, the arrow keys, or a swipe on a touch screen.
- The names along the top jump to an age, and **Today** to the last page.
- You have nothing to write yourself, and it costs nothing.
## Watch your town grow
The red button plays your whole town from the first fire until now, in about a minute or less. Busy times pass more slowly than quiet ones. The years go by in one long day that ends at lamplight.
- **Pause** stops it, and you can drag the slider to any moment.
- \`Esc\` or **Close** goes back to where you were. Your game waits meanwhile, except in a game with a friend.
## Good to know
- The story is saved with your town. If you started the town before there was a book, its first years are pieced together from what still stands, so some dates say “about”, and what was pulled down is missing.
- With a [[friend|friend]], each of you has a book of your own town. The [[campaign|campaign]] has none, because it tells its own story.
- This is not the **Town chronicle**, which scholars write in a [[library|library]] for renown.` },

    { id: 'saving', g: 'more', n: 'Saving, your towns, pausing and speed', ask: 'Can I have more than one saved town?', k: 'saves saved town towns more than one multiple several rename name naming change random suggest die dice separate solo remove delete old earlier game back save load backup back up restore export import download copy file json text computer storage continue quit exit pause speed faster slow lost game autosave menu sound music volume mute', t: `
- The game saves itself every minute and when you leave the page. **Continue** opens your latest solo game. **Reopen** returns to your latest [[friend|shared world]].
- To save now, open the menu (\`Esc\`) and press **Save**.
- [[saga|The story of your town]] is saved with it.
## Your towns
In **New game**, type a **Town name** of up to 28 characters, roll the die for a suggestion or leave it blank for a surprise. You can give two towns the same name and keep both.
In a solo or [[friend|shared game]], press your town’s name beside the pencil under the age. Type a new name or roll the die, then press **Keep**. Press **Cancel** to keep the old name. Campaign missions keep their story titles.
Open **Your towns** on the title screen for **Worlds you share** and **Solo games**. The menu in a solo game lists your solo saves.
- **Open** goes to another town. The one you are in is saved first.
- **Rename** changes the name of the town you choose. If you rename while apart, your friend sees it when you next connect.
- **Remove** deletes it for good and asks once more before it does.
- **Go back to this save**, beside the town you are in, returns to how it was when it was last saved.
- A town stays on the list even if you leave before giving an order. Finished battles and missions are removed.
- Each [[campaign|campaign]] mission has one save, which is replaced when you start that mission again. Worlds shared with a [[friend|friend]] are listed under **Play with a friend**.
## Back up a game
Saves live in your browser. Clearing its site data removes them. If you see **On this page only**, make a copy before you close the page.
1. Choose **Copy to a file** in the menu or beside a game in **Your towns**. This downloads a plain text file ending in .json. It holds your progress up to that moment.
2. To restore, choose **Your towns** on the title screen, then **Add a town from a file**. If the list is empty, choose **Open a town from a file** first. You can do this on another computer.
3. Open your town. For a [[friend|shared world]], one backup brings both towns back. Keep the file private. Send your friend just the invite link.
If the link is already saved here, **Restore with a new link** keeps both copies. Share the new link to play the restored game.
## Pausing and speed
- Pause with \`P\`. This guide, the discoveries and your realm pause the game too, except in a game with a friend.
- Change the speed with the **1×** button at the top, up to three times as fast.
- **Full screen** is in the menu, in browsers that allow it.
- Sound and music have their own sliders in the menu. \`M\` turns both on or off.` },

    { id: 'messages', g: 'fix', n: 'What the game’s messages mean', k: 'message error warning needs not enough locked greyed out grey lock red cannot why can’t i', t: `
| Message | What it means |
| No comforts near | Nothing pleasant is close to where you are placing a house. You can still build. See [[comforts|happy homes]] |
| To become a townhouse it still needs … | What is missing before a [[homes|home can grow]] |
| A road that reaches your town centre or a market | There is a [[roads|road]], but it does not lead there yet |
| A road cannot go here | Trees, water, buildings or unexplored land are in the way |
| No room to save this game or shared world | Keep the page open. Make room under [[saving|Your towns]], then open and save again |
| Pleases 2 more homes | Two houses would gain a new [[comforts|comfort]] from this building |
| Needs the discovery … | Press \`K\` and study it. See [[discoveries|discoveries]] |
| Needs Village Age (or another) | [[ages|Move to that age]] first |
| Needs 2 different … buildings (1 of 2) | One more kind of building before the [[ages|next age]] |
| No room for more people | Build a [[houses|house]] |
| Not enough wood (or another) | [[gather|Gather]] or [[market|buy]] more |
| Needs to be linked with another station first | Lay [[rails|track]] to a second station before you build a train |
| Track cannot go there | Trees, water, a building or somebody else’s track is in the way |
| No track leads there | The [[rails|station]] is not on the same line |
| Raiders have torn up your track | It is laid again by itself once the place is quiet. See [[rails|railways]] |
| Cannot build there | Something is in the way, or you have not explored there; the rest of the message says which. See [[building|building]] |
| Only villagers can gather | You sent your Captain, a scout or soldiers to a resource. [[select|Select]] villagers first |
| Something went wrong | The game has stopped working. Your last save is untouched: load the page again and choose Continue. See [[saving|saving]] |
| A farm lies bare | You had less than 60 wood to replant. See [[farms|farms]] |
| You already have one | Only one of each [[wonders|wonder]] and each [[projects|great project]] |
| It has to stand beside open water | The ${B('harbour')} and the ${B('dock')} need a shore. Golden tiles show where it can go |
| Begin the next stage first | Select the [[projects|great project]] and press **Begin**, then send villagers |
| Nobody is working on it | Your villagers are elsewhere. Press **Call five villagers** |
| Nobody knows the way yet | Chart the land it names first. See [[voyages|great voyages]] |
| Too far for your ships | Raise the next stage of the ${B('harbour')} |
| They need at least … crates of food | Put more food aboard, or take a cook |
| The ship … Answer at the top right | A ship on a [[voyages|voyage]] waits for you. Press its line there, or in your realm (\`N\`) |
| Finish a great project first | [[projects|Feast days]] need one that stands complete |
| Finish the Palace of the People first | [[fine|Fireworks]] go up from its terrace |
| The next rockets are not ready | Fireworks once every ${SHOW.wait / 60} minutes |
| Everybody is still full | One feast day every ${FEAST.wait / 60} minutes |
| You have not met them yet | [[meet|Find their town]] first |
| They are still enjoying your last gift | One [[friends|gift]] a minute for each neighbour |
| Not ready yet | The Captain’s [[captain|skill]] is still recovering |
| Choose a discovery | Your people are studying nothing. Press \`K\` |
| You are at peace | You cannot attack neighbours in a peaceful game |` },
    { id: 'stuck', g: 'fix', n: 'If something is not working', k: 'stuck problem not working wrong bug help villagers idle nothing happens slow sound touchpad cannot', t: `
- **A button has a lock:** point at it. The red line says what is missing.
- **A cost is red:** you do not have enough of that yet.
- **Villagers stand around:** what they were gathering ran out. Press \`.\` to find them.
- **Nobody is being trained:** you are [[houses|out of room]], or something else is first in line.
- **A train stands still:** its track is cut, you told it to wait, or there is no other station on its line. See [[rails|railways]].
- **A trader stands still:** see [[trade|trade routes]].
- **The Captain earns nothing:** they have to be close when it happens. See [[levels|levelling up]].
- **The map is too dark, or too busy:** open **Sky and seasons** in the menu. You can keep it always day, and turn the seasons and the weather off.
- **Two fingers zoom instead of moving the map:** choose **Map controls** in the menu and set it to move.
- **Letters do something else:** with a unit or building selected, its buttons use the letters first. Press \`Esc\` to clear the selection.
- **No sound:** press \`M\`, or look at the sliders in the menu.
- **The game looks old after an update:** refresh the page. Your game is saved.` },
  ];

  /* ---------- pages made from the data ---------- */
  const CLS = { bld: 'buildings', cav: 'cavalry', spear: 'spearmen', arc: 'archers and skirmishers', inf: 'infantry', engine: 'landships' };
  const KIND = { u: 'Unit', b: 'Building', t: 'Upgrade', d: 'Discovery', s: 'Captain’s skill', p: 'Keepsake' };
  // What each building is for, in more words than its button has room for.
  const USES = {
    tc: 'The heart of your town. It trains villagers, takes every kind of resource, moves you to the next age, and rings the bell that calls villagers to safety. A second one lets you train villagers twice as fast and settle near distant gold or wood.',
    house: 'Gives your people somewhere to live. Without room, nobody new can be trained. In a peaceful game, houses near pleasant places also bring gold, knowledge and renown, and can grow into townhouses and manors.',
    mill: 'Villagers bring food here, so build it beside berries or animals and put your farms around it. It also has the farming upgrades.',
    lumber: 'Villagers bring wood here. Build it right against the trees, and build another when the forest has moved away. It also has the woodcutting upgrades.',
    mine: 'Villagers bring gold and stone here. Build it beside a gold vein or stone outcrop. It also has the mining upgrades.',
    farm: 'Food that never runs out, for one villager each. You need farms once the berries and animals are gone.',
    barracks: 'Trains soldiers on foot. In a peaceful game, a few footmen are enough to clear bandit camps with your Captain.',
    range: 'Trains soldiers who fight from a distance.',
    stable: 'Trains riders. Scout riders are the fastest way to explore, and knights are the strongest soldiers on open ground.',
    smithy: 'Makes every soldier you have hit harder and last longer. It trains nobody, so one is enough.',
    market: 'Swaps one resource for another. In a peaceful game it also trains traders, who bring gold from your neighbours, and it makes homes nearby happier.',
    chapel: 'Trains healers. In a peaceful game it also brings 1.5 knowledge a minute, for up to two chapels, and makes homes nearby happier.',
    tower: 'Watches a wide area and shoots at enemies. People can shelter inside, and villagers and archers in there add arrows.',
    palisade: 'A quick wooden wall, to slow raiders down. Drag to draw a line.',
    wall: 'A strong wall that only siege engines break quickly. Drag to draw a line.',
    gate: 'Lets your own people through a wall and nobody else. In a peaceful game everybody may pass. You can place it over a wall you already have.',
    siege: 'Builds the machines that break walls and castles. You only need it for war, but it counts toward the Crown Age.',
    university: 'Researches ideas that help the whole town. In a peaceful game your first one also brings 6 knowledge a minute, and it makes homes nearby happier, just as a library does. See [[university|what the University teaches]].',
    foundry: 'Casts iron: tools that speed up all gathering, and cannon once you reach the Enlightenment Age. You will find it on the Defence page.',
    bastion: 'A low, thick fort with cannon on the roof. It reaches further than a watchtower and hits groups of soldiers hard. People can shelter inside.',
    coffee: 'Brings 2 knowledge a minute, for up to three coffee houses, and gives homes nearby a kind of comfort nothing else does.',
    castle: 'A fortress that shoots, shelters 20 people, houses 15 and trains the Royal guard.',
    garden: 'The first and cheapest way to make homes happier.',
    fountain: 'Gives the homes around it fresh water, which makes them happier.',
    library: 'Brings your town 4 knowledge a minute, so discoveries come sooner. It also brings half a renown a minute and makes homes nearby happier. The first three count for knowledge and renown; more than that only please the homes near them.',
    cathedral: 'A square for the whole town, with a church that rises over the years: first the square, then the nave, two towers and at last a golden spire with bells. Homes nearby are happier, friendships grow faster, and in the end the bells please every home you have.',
    harbour: 'A quay on the water that grows into a port with warehouses, a lighthouse and tall ships. Homes nearby are happier, and trade brings more gold with nearly every stage.',
    watergarden: 'Lawns that become a long pool with fountains, a hall of glass for orange trees and a cascade. Homes nearby are happier, ten more people find room in your town, and in the end there are flowers at every door.',
    engine: 'The first steam engine in town. It pumps, saws and hoists for everybody, and is the cheapest way into the Age of Steam. You need only one.',
    station: 'Trains stop here. Build at least two, link them with track and build a train. Your villagers can bring any resource to a station, so it is also a fine outpost beside a distant gold vein.',
    factory: 'Up to six villagers turn food and wood into crates, and trains sell them far away. In a war it also builds landships and repeating guns.',
    dock: 'A steamship comes and goes by itself and brings the resource you choose. Crates that trains sell close to a dock go over the sea and bring half as much again. Its guns guard the shore in a war.',
    fair: 'A palace of glass and iron with a great wheel. Trains fill it with crates, then it opens to the whole world, and that is a way to win.',
    statue: 'Brings 1 renown a minute, for up to four statues, and makes homes nearby happier.',
  };
  const helps = t => Object.keys(TECHS).filter(k => (TECHS[k].fx || []).some(m => m.u && (m.u === t || UNITS[t].cls.includes(m.u)) && (!m.has || UNITS[t][m.has]) && !(t === 'hero' && m.k === 'time')));
  const facts = l => l.filter(Boolean).map(([a, b]) => row(a, b)).join('\n');
  function unitPage(t) {
    const u = UNITS[t], at = t === 'trader' ? ['market'] : Object.keys(BUILDINGS).filter(b => (BUILDINGS[b].trains || []).includes(t));
    return { id: 'u-' + t, g: 'ref', kind: 'u', art: ['u', t], n: u.n, k: 'unit train ' + (t === 'hero' ? 'hero' : '') + (UNITS[t].cls.includes('gun') ? 'gun guns gunpowder musket rifle' : ['cannon', 'landship'].includes(t) ? 'gun guns gunpowder artillery' + (t === 'landship' ? ' tank' : '') : '') + (t === 'trader' ? 'caravan merchant cart' : ''), t: `
${u.d}
${facts([at.length && ['Trained at', and(at.map(B))], at.length && ['Cost', cost(u.cost)], at.length && ['From', AGES[u.age]], at.length && ['Training', u.time + ' seconds'], ['Health', u.hp], u.heal ? ['Heals', u.heal + ' a second'] : u.atk ? ['Attack', u.atk] : null, u.rng && ['Range', u.rng + ' tiles'], ['Armour', `${u.ma} against blades, ${u.pa} against arrows`], ['Speed', u.spd], u.bonus && ['Extra damage', and(Object.keys(u.bonus).map(k => `${u.bonus[k]} against ${CLS[k]}`))], helps(t).length && ['Made stronger by', and(helps(t).map(T))]])}
${{ hero: 'See [[captain|your Captain]] and [[levels|how your Captain levels up]].', trader: 'Peaceful games only. See [[trade|trade routes]].', wolf: 'Wolves guard [[treasure|lost treasure]]. They stay where they are.', villager: 'See [[gather|gathering]] and [[building|building]].', train: 'See [[rails|railways and trains]].', landship: 'Built in the [[steam|Age of Steam]]. See [[fight|fighting basics]].' }[t] || 'These are the numbers before upgrades. See [[fight|fighting basics]].'}` };
  }
  function bldPage(t) {
    const b = BUILDINGS[t], techs = Object.keys(TECHS).filter(k => TECHS[k].at === t);
    return { id: 'b-' + t, g: 'ref', kind: 'b', art: ['b', t], n: b.n, k: 'building build' + (b.marvel ? ' wonder marvel' : '') + (b.charm ? ' comfort' : '') + (b.project ? ' great project landmark stage' : '') + (b.fine ? ' fine place gold' : ''), t: `
${t === 'wonder' ? 'In a conquest game, finish it and hold it for four minutes to win. In a peaceful game it is one of the seven wonders, and three of them win.' : USES[t] || b.d}
${facts([[b.project ? 'Cost of the first stage' : 'Cost', cost(b.cost)], ['From', t === 'tc' ? AGES[b.age] + ', or at any time if you have lost your last one' : AGES[b.age]], b.disc && ['Discover first', X(b.disc)], b.idea && ['In a peaceful game, discover first', X(b.idea)], ['Find it under', t === 'wonder' ? 'Build, or Town in a peaceful game' : STEAM_MENU.includes(t) ? 'Age of Steam' : D.CITY_MENU.includes(t) ? 'Town' : b.fine ? 'Town, then Fine places' : b.project ? 'Great projects' : D.WALL_MENU.includes(t) ? 'Defence' : 'Build'], ['Size', `${b.sz} by ${b.sz} tiles`], COUNTS(b.age).includes(t) && b.age < 5 && ['Counts toward', 'The ' + AGES[b.age + 1]], ['Building', b.time + ' seconds for one villager'], ['Health', b.hp.toLocaleString('en')], b.fine && ['Renown a minute', b.fine], b.more && ['Each further one', `${Math.round(b.cost.g * b.more / 10) * 10} gold more`], b.pop && ['Room for', b.pop + ' people'], b.gar && [t === 'library' ? 'Desks for scholars' : 'Shelter for', b.gar], b.atk && ['Attack', `${b.atk}, range ${b.rng} tiles`], (b.trains || t === 'market') && ['Trains', and((b.trains || ['trader']).map(U))], techs.length && ['Upgrades', and(techs.map(k => (TECHS[k].to ? link('ages', TECHS[k].n) : T(k))))], b.charm && ['Comfort', `${CHARMS[b.charm]}, for homes nearby`]])}
${b.disc ? 'Peaceful games only. ' : ''}${{ engine: 'See [[steam|the Age of Steam]].', station: 'See [[rails|railways and trains]].', factory: 'See [[crates|factories and crates]].', dock: 'See [[steam|the Age of Steam]].', fair: 'See [[fair|the World’s Fair]].' }[t] || ''}${STEAM_MENU.includes(t) ? '' : b.fine ? 'See [[fine|fine places]].' : b.project ? 'See [[projects|great projects]] for all four stages.' : b.marvel ? 'See [[wonders|building wonders]].' : t === 'library' ? 'See [[library|what libraries do]] and [[comforts|happy homes]].' : b.charm && b.charm !== 'market' ? 'See [[comforts|happy homes]].' : t === 'market' ? 'See [[trade|trade routes]] and [[market|buying and selling]].' : t === 'house' ? 'See [[houses|population]], [[comforts|happy homes]] and [[homes|homes that grow]].' : t === 'farm' ? 'See [[farms|farms]].' : t === 'tc' ? 'See [[ages|moving to the next age]].' : D.WALL_MENU.includes(t) ? 'See [[defend|defending your town]].' : 'See [[building|building and repairing]].'}` };
  }
  function techPage(t) {
    const q = TECHS[t], next = Object.keys(TECHS).filter(k => TECHS[k].req === t);
    return { id: 't-' + t, g: 'ref', kind: 't', icon: q.ic, n: q.n, k: 'upgrade research technology', t: `
${q.d}
${facts([['Researched at', B(q.at)], ['Cost', cost(q.cost)], ['From', AGES[q.age]], q.req && ['Needs', T(q.req)], ['Takes', q.time + ' seconds'], next.length && ['Leads to', and(next.map(T))]])}
${q.peace ? 'Peaceful games only. ' : ''}${q.at === 'university' ? 'See [[university|what the University teaches]].' : 'See [[upgrades|upgrades]].'}` };
  }
  function discPage(t) {
    const q = DISC[t], way = path(t), next = Object.keys(DISC).filter(k => DISC[k].need.includes(t));
    return { id: 'd-' + t, g: 'ref', kind: 'd', icon: q.ic, n: q.n, k: 'discovery discover study knowledge' + (q.opens ? ' ' + q.opens.map(b => BUILDINGS[b].n).join(' ') : ''), t: `
${q.d}
${facts([['Cost', q.cost + ' knowledge'], ['From', AGES[q.tier] || 'After all of the ' + AGES[6]], q.need.length && ['Needs', and(q.need.map(X))], q.opens && ['Opens', and(q.opens.map(B))], next.length && ['Leads to', and(next.map(X))], way.length > 1 && ['From the very start', `${way.length} discoveries, ${pathCost(t)} knowledge in all`]])}
${Object.values(D.LANDSCAPE.tools).some(a => a.disc === t) ? 'See [[landscape|Landscape]] at the town centre. ' : ''}${t === 'roads' ? 'This works everywhere, on [[roads|roads you lay]] and off them. ' : ''}Peaceful games only. Press \`K\` to study it. See [[discoveries|discoveries]].` };
  }
  const table = (head, l) => [row(...head)].concat(l).join('\n');
  const LISTS = [
    { id: 'ref-units', g: 'ref', n: 'All units', k: 'list table units soldiers cost people', t: '\n' + table(['Unit', 'Cost', 'Age'], Object.keys(UNITS).filter(t => !['hero', 'wolf'].includes(t)).map(t => row(U(t), uc(t), AGES[UNITS[t].age].replace(' Age', '')))) + `\nThe ${U('trader')} belongs to peaceful games. You also have your ${U('hero')}, and there are ${link('u-wolf', 'wolves')} in the wild.` },
    { id: 'ref-blds', g: 'ref', n: 'All buildings', k: 'list table buildings cost structures', t: '\n' + table(['Building', 'Cost', 'Age'], Object.keys(BUILDINGS).filter(t => !isPeace(t)).map(t => row(B(t), bc(t), AGES[BUILDINGS[t].age].replace(' Age', '')))) + '\n## Peaceful games only\n' + table(['Building', 'Cost', 'Discover first'], Object.keys(BUILDINGS).filter(isPeace).map(t => row(B(t), bc(t), X(BUILDINGS[t].disc)))) },
    { id: 'ref-techs', g: 'ref', n: 'All upgrades', k: 'list table upgrades research technology', t: '\n' + table(['Upgrade', 'What it does', 'At', 'Cost'], Object.keys(TECHS).filter(t => !TECHS[t].to).map(t => row(T(t), TECHS[t].d + (TECHS[t].peace ? ' Peaceful games only.' : ''), B(TECHS[t].at), cost(TECHS[t].cost)))) + '\nFor the six ages, see [[ages|moving to the next age]].' },
    { id: 'ref-discs', g: 'ref', n: 'All discoveries', k: 'list table discoveries tree', t: [1, 2, 3, 4, 5, 6, 7].map(a => `\n## ${AGES[a] || 'The end of the road'}\n` + table(['Discovery', 'What it does', 'Needs'], Object.keys(DISC).filter(t => DISC[t].tier === a).map(t => row(X(t), DISC[t].d, and(DISC[t].need.map(X)) || 'Nothing')))).join('') },
    { id: 'peoples', g: 'ref', n: 'Peoples', k: 'civilization civilisation faction nation choose people bonus ' + Object.values(PEOPLES).map(p => p.n).join(' '), t: `
You choose your people on the title screen. Each has one advantage, and everything else is the same.
${Object.values(PEOPLES).map(p => `- **${p.n}:** ${p.d}`).join('\n')}
For a peaceful game, Sunmere and Karhold are easy to like: food, gold and stone are what a growing town and its wonders need.` },
    { id: 'lands', g: 'ref', n: 'Lands', k: 'map maps terrain desert snow forest ' + Object.values(MAPS).map(m => m.n).join(' '), t: `
${Object.values(MAPS).map(m => `- **${m.n}:** ${low(m.d[0]) + m.d.slice(1)}.`).join('\n')}
The map is new every time, except in the story campaign.` },
    { id: 'ref-perks', g: 'ref', n: 'Keepsakes', k: 'perk perks campaign reward', t: `
You choose one of two after most missions of the [[campaign|story campaign]], and the Captain keeps it for the rest of the road.
${Object.values(PERKS).map(p => `- **${p.n}:** ${p.d}`).join('\n')}` },
  ];
  const ALL = PAGES.concat(LISTS, Object.keys(UNITS).map(unitPage), Object.keys(BUILDINGS).map(bldPage), Object.keys(TECHS).filter(t => !TECHS[t].to).map(techPage), Object.keys(DISC).map(discPage));
  const byId = Object.fromEntries(ALL.map(p => [p.id, p]));
  const label = p => KIND[p.kind] || GROUPS.find(g => g[0] === p.g)[1];

  /* ---------- text to HTML ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const words = (s, touch) => s.replace(/(^|\. |\n(?:\d+\. |- )?)\{rc\}/g, (_, a) => a + (touch ? 'Tap' : 'Right-click')).replace(/\{rc\}/g, touch ? 'tap' : 'right-click');
  const inline = s => esc(s).replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '<button type="button" class="gl" data-g="$1">$2</button>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<kbd>$1</kbd>');
  // Table cells are split on bars, but the bar inside a link is not one.
  const cells = l => l.slice(1, -1).replace(/\[\[([^|\]]+)\|/g, '[[$1\u0001').split('|').map(c => c.trim().replace(/\u0001/g, '|'));
  function html(p, touch) {
    const L = words(p.t, touch).trim().split('\n'), kind = l => (l[0] === '|' ? 'table' : /^- /.test(l) ? 'ul' : /^\d+\. /.test(l) ? 'ol' : /^## /.test(l) ? 'h4' : 'p'), plain = !!p.kind; let out = '';
    for (let i = 0; i < L.length;) {
      const k = kind(L[i]); let j = i; while (j < L.length && kind(L[j]) === k) j++; const run = L.slice(i, j); i = j;
      if (k === 'ul' || k === 'ol') out += `<${k}>${run.map(l => `<li>${inline(l.replace(/^(- |\d+\. )/, ''))}</li>`).join('')}</${k}>`;
      else if (k === 'table') { // a data page's facts have no heading row
        const R = run.map(cells); out += plain ? `<table class="gf"><tbody>${R.map(r => `<tr><th scope="row">${inline(r[0])}</th><td>${inline(r[1])}</td></tr>`).join('')}</tbody></table>` : `<div class="gt"><table><thead><tr>${R[0].map(c => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead><tbody>${R.slice(1).map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      } else out += run.filter(l => l.trim()).map(l => (k === 'h4' ? `<h4>${inline(l.slice(3))}</h4>` : `<p>${inline(l)}</p>`)).join('');
    }
    return out;
  }
  const text = p => words(p.t).replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1').replace(/\*\*|`/g, '');

  /* ---------- search ---------- */
  const STOP = new Set('a an and are as at be by can could do does for from get give has have how i if in into is it its many me mean means more much my of on or our should so that the their them then there they this to was we what when where which who why will with would you your'.split(' '));
  const ALIAS = { hero: 'captain', champion: 'captain', leader: 'captain', xp: 'experience', exp: 'experience', lvl: 'level', trackpad: 'touchpad', neighbor: 'neighbour', neighbors: 'neighbour', happiness: 'happy', horse: 'cavalry', horses: 'cavalry', worker: 'villager', workers: 'villager', peasant: 'villager', peasants: 'villager', citizen: 'villager', citizens: 'villager', money: 'gold', coins: 'gold', lumber: 'wood', defense: 'defence', armor: 'armour', multiplayer: 'friend', center: 'centre', gray: 'grey' };
  // Close enough to bring "levelling", "levels" and "level" together. Used on both sides, so it only has to be consistent.
  function stem(w) {
    if (w.length > 4 && w.endsWith('ies')) w = w.slice(0, -3) + 'y'; else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
    const m = /^(.{3,})ing$/.exec(w) || /^(.{4,})ed$/.exec(w); if (m) w = m[1].replace(/([^aeiouls])\1$/, '$1').replace(/ll$/, 'l');
    if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1); return w;
  }
  const split = s => low(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  function near(a, b) { // one slip of the finger apart: a letter missing, extra, wrong, or two swapped
    if (a === b) return true; const d = a.length - b.length; if (d > 1 || d < -1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++;
    if (!d) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return d > 0 ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  let index = null;
  function build() {
    const bag = s => { const m = new Map(); for (const w of split(s)) { const k = stem(w); m.set(k, (m.get(k) || 0) + 1); } return m; };
    index = ALL.map(p => ({ p, title: bag(p.n), ask: bag((p.ask || '') + ' ' + (p.k || '')), body: bag(text(p)), flat: low(p.n) }));
  }
  function hit(bag, t) { // how well one searched word is found: 1 whole, less for a beginning or a slip
    if (bag.has(t.s)) return 1; let best = 0;
    for (const w of bag.keys()) { if (t.s.length > 2 && w.startsWith(t.s)) best = Math.max(best, .7); else if (best < .45 && t.s.length > 4 && w.length > 3 && near(t.s, w)) best = .45; } return best;
  }
  function terms(q) { const l = split(q), keep = l.filter(w => !STOP.has(w)); return [...new Set((keep.length ? keep : l).map(w => stem(ALIAS[w] || w)))].map(s => ({ s })); }
  // Best pages first. Pages holding every word come before pages holding some of them.
  function search(q) {
    if (!index) build(); const ts = terms(q); if (!ts.length) return []; const flat = low(q).trim(), out = [];
    for (const e of index) {
      let score = 0, found = 0;
      for (const t of ts) { const a = hit(e.title, t), b = hit(e.ask, t), c = hit(e.body, t), v = a * 10 + b * 6 + c * 2 + (c === 1 ? Math.min(2, (e.body.get(t.s) || 0) * .25) : 0); if (v) { found++; score += v; } }
      if (!found) continue; const share = found / ts.length; score *= share * share; if (!e.p.kind && e.p.id.slice(0, 4) !== 'ref-') score *= 1.25;
      if (e.flat === flat) score += 40; else if (flat.length > 2 && e.flat.startsWith(flat)) score += 5;
      out.push({ p: e.p, score, share });
    }
    out.sort((a, b) => b.score - a.score); const best = out.length ? out[0].score : 0; return out.filter(r => r.score > best * .12).slice(0, 24).map(r => r.p);
  }
  // A line of the page around the first searched word, with the words marked. Returns HTML.
  function snippet(p, q) {
    const ts = terms(q), is = w => { const s = stem(split(w).join('')); return !!s && ts.some(t => s === t.s || (t.s.length > 2 && s.startsWith(t.s))); };
    const lines = text(p).split('\n').map(l => l.replace(/^(## |- |\d+\. )/, '').replace(/^\| | \|$/g, '').replace(/ \| /g, ', ').trim()).filter(Boolean);
    let best = lines[0] || '', bs = 0; if (!p.kind) for (const l of lines) { // a page about one thing is best told by its first line
      const n = new Set(l.split(/\s+/).filter(is).map(w => stem(split(w).join('')))).size; if (n > bs) { bs = n; best = l; } }
    const W = best.split(/\s+/); let a = Math.max(0, W.findIndex(is) - 6); if (W.length - a < 18) a = Math.max(0, W.length - 18);
    return (a ? '… ' : '') + W.slice(a, a + 18).map(w => (is(w) ? `<mark>${esc(w)}</mark>` : esc(w))).join(' ') + (a + 18 < W.length ? ' …' : '');
  }

  const GUIDE = { GROUPS, ALL, byId, label, html, text, search, snippet, path, COUNTS, XP, common: ['projects', 'wonders', 'levels', 'trade', 'comforts', 'homes', 'library', 'ages', 'win', 'discoveries', 'friends', 'gather', 'explore', 'mapmove', 'sky'] };
  if (inNode) module.exports = GUIDE; else root.GUIDE = GUIDE;
})(typeof window !== 'undefined' ? window : globalThis);
