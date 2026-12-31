'use strict';
/* All game balance lives here: units, buildings, technologies, peoples, maps.
   Resources: f = food, w = wood, g = gold, s = stone. Times are seconds, distances are tiles. */
(function (root) {
  const RES = ['f', 'w', 'g', 's'];
  const CHEAT = 1000; // what one press on the Cheats page gives, in any kind of game
  const RES_NAME = { f: 'Food', w: 'Wood', g: 'Gold', s: 'Stone' };
  const COLORS = ['#2f74d8', '#d23a2e', '#e2a91c', '#8a4fc4'];
  const COLOR_NAME = ['Blue', 'Red', 'Gold', 'Violet'];
  const AGES = [null, 'Camp Age', 'Village Age', 'Kingdom Age', 'Crown Age', 'Enlightenment Age', 'Age of Steam'];

  // ty: m = melee, p = pierce. bonus: extra damage against a class.
  const UNITS = {
    villager: { n: 'Villager', hp: 30, atk: 3, cd: 1.5, ty: 'm', ma: 0, pa: 0, rng: 0, spd: 1.3, los: 6, rad: .24, cost: { f: 50 }, time: 12, age: 1, cls: ['vil'], d: 'Gathers, builds and repairs. The heart of your economy.' },
    footman: { n: 'Footman', hp: 48, atk: 6, cd: 1.4, ty: 'm', ma: 0, pa: 1, rng: 0, spd: 1.2, los: 6, rad: .26, cost: { f: 50, g: 20 }, time: 13, age: 1, cls: ['inf'], bonus: { bld: 3 }, d: 'Reliable swordsman. Good against spearmen and buildings.' },
    spearman: { n: 'Spearman', hp: 46, atk: 4, cd: 1.6, ty: 'm', ma: 0, pa: 0, rng: 0, spd: 1.25, los: 6, rad: .26, cost: { f: 35, w: 25 }, time: 13, age: 2, cls: ['inf', 'spear'], bonus: { cav: 16 }, d: 'Cheap, and deadly to anything on horseback.' },
    archer: { n: 'Archer', hp: 32, atk: 5, cd: 1.7, ty: 'p', ma: 0, pa: 0, rng: 4.6, spd: 1.25, los: 7, rad: .25, cost: { w: 25, g: 45 }, time: 15, age: 2, cls: ['arc'], bonus: { spear: 3 }, d: 'Strikes from range. Beats infantry, fears skirmishers and cavalry.' },
    skirmisher: { n: 'Skirmisher', hp: 34, atk: 3, cd: 1.8, ty: 'p', ma: 0, pa: 4, rng: 4.8, spd: 1.3, los: 7, rad: .25, cost: { f: 25, w: 35 }, time: 13, age: 2, cls: ['arc'], bonus: { arc: 5, spear: 2 }, d: 'Javelin thrower with a shield. Counters archers.' },
    scout: { n: 'Scout rider', hp: 52, atk: 4, cd: 1.6, ty: 'm', ma: 0, pa: 2, rng: 0, spd: 2.3, los: 9, rad: .36, cost: { f: 80 }, time: 17, age: 2, cls: ['cav'], d: 'Fast horse with long sight. Explore and harass.' },
    knight: { n: 'Knight', hp: 110, atk: 11, cd: 1.6, ty: 'm', ma: 2, pa: 2, rng: 0, spd: 2, los: 7, rad: .38, cost: { f: 60, g: 75 }, time: 20, age: 3, cls: ['cav'], d: 'Heavy cavalry. Strong against nearly everything but spears.' },
    guard: { n: 'Royal guard', hp: 85, atk: 13, cd: 1.4, ty: 'm', ma: 2, pa: 2, rng: 0, spd: 1.35, los: 6, rad: .27, cost: { f: 70, g: 50 }, time: 14, age: 3, cls: ['inf'], bonus: { bld: 5, inf: 3 }, d: 'Elite greatsword of your castle.' },
    musketeer: { n: 'Musketeer', hp: 48, atk: 17, cd: 3, ty: 'p', ma: 0, pa: 1, rng: 5.4, spd: 1.2, los: 8, rad: .26, cost: { f: 60, g: 55 }, time: 16, age: 5, cls: ['arc', 'gun'], bonus: { inf: 3 }, shell: 'bullet', d: 'Slow to load, but one shot goes through armour that stops an arrow. Fears skirmishers and cannon.' },
    dragoon: { n: 'Dragoon', hp: 105, atk: 15, cd: 2.2, ty: 'p', ma: 1, pa: 2, rng: 3.6, spd: 2.05, los: 8, rad: .38, cost: { f: 75, g: 75 }, time: 20, age: 5, cls: ['cav', 'gun'], shell: 'bullet', d: 'Rides like a knight and shoots from the saddle. Runs down archers, fears spears and heavy infantry.' },
    healer: { n: 'Healer', hp: 36, atk: 0, cd: 1, ty: 'm', ma: 0, pa: 1, rng: 0, spd: 1.2, los: 7, rad: .25, cost: { g: 85 }, time: 18, age: 2, cls: ['healer'], heal: 3, hr: 4, d: 'Follows your soldiers and mends the wounded. Cannot fight.' },
    hero: { n: 'Captain', hp: 150, atk: 10, cd: 1.3, ty: 'm', ma: 2, pa: 2, rng: 0, spd: 1.6, los: 9, rad: .3, cost: {}, time: 1, age: 1, cls: ['inf', 'hero'], d: 'Your champion. Explores ruins, grows with every victory and returns to the town centre a minute after falling.' },
    trader: { n: 'Trader', hp: 60, atk: 0, cd: 1, ty: 'm', ma: 0, pa: 2, rng: 0, spd: 1.55, los: 7, rad: .36, cost: { f: 40, w: 60 }, time: 18, age: 2, cls: ['trade'], trade: 1, d: 'Carries goods to a neighbour’s town and brings back gold. The longer the road, the better the price.' },
    wolf: { n: 'Wolf', hp: 26, atk: 4, cd: 1.3, ty: 'm', ma: 0, pa: 0, rng: 0, spd: 1.9, los: 5, rad: .28, cost: {}, time: 1, age: 1, cls: ['beast'], d: 'Guards its hunting ground.' },
    ram: { n: 'Battering ram', hp: 190, atk: 4, cd: 3, ty: 'm', ma: -2, pa: 150, rng: 0, spd: .8, los: 5, rad: .6, cost: { w: 160, g: 75 }, time: 26, age: 3, cls: ['siege'], bonus: { bld: 110 }, only: 'b', d: 'Wrecks buildings and shrugs off arrows. Hits nothing else.' },
    catapult: { n: 'Catapult', hp: 65, atk: 34, cd: 4.5, ty: 'm', ma: 0, pa: 6, rng: 7, min: 2, spd: .85, los: 9, rad: .55, cost: { w: 160, g: 120 }, time: 32, age: 4, cls: ['siege'], bonus: { bld: 45 }, area: 1.1, shell: 'rock', d: 'Hurls rocks that hit everyone nearby, your own side included.' },
    cannon: { n: 'Cannon', hp: 90, atk: 36, cd: 5, ty: 'm', ma: 0, pa: 6, rng: 8.5, min: 2, spd: .9, los: 10, rad: .55, cost: { w: 160, g: 200 }, time: 34, age: 5, cls: ['siege'], bonus: { bld: 85, engine: 60 }, area: .8, shell: 'ball', d: 'Fires iron balls that knock down walls from far away. Mind your own people near the target.' },
    landship: { n: 'Landship', hp: 320, atk: 42, cd: 4.4, ty: 'm', ma: 5, pa: 10, rng: 6, spd: 1, los: 9, rad: .6, cost: { w: 150, g: 260 }, time: 38, age: 6, cls: ['siege', 'engine'], bonus: { bld: 60 }, area: .7, shell: 'ball', d: 'A fort on wheels, with a boiler and a gun. Bullets and arrows bounce off. Fears cannon and anyone who gets close with a blade in numbers.' },
    repeater: { n: 'Repeating gun', hp: 85, atk: 10, cd: .75, ty: 'p', ma: 0, pa: 3, rng: 6, spd: .95, los: 9, rad: .5, cost: { w: 120, g: 170 }, time: 30, age: 6, cls: ['siege', 'gun'], bonus: { inf: 2 }, shell: 'bullet', d: 'Fires faster than anyone can count. Holds a line against any number of soldiers, but cannon and landships outlast it.' },
    train: { n: 'Train', hp: 280, atk: 0, cd: 1, ty: 'p', ma: 3, pa: 8, rng: 5.5, spd: 3.3, los: 7, rad: .5, cost: { w: 150, g: 150 }, time: 24, age: 6, cls: ['train'], d: 'Runs between your stations by itself, with travellers, crates and anybody you send for a ride.' },
  };

  const BUILDINGS = {
    tc: { n: 'Town centre', sz: 4, hp: 2000, ma: 2, pa: 8, cost: { w: 275, s: 100 }, time: 85, age: 3, pop: 10, los: 9, atk: 5, rng: 6.5, cd: 1, gar: 15, trains: ['villager'], drop: 'fwgs', d: 'Trains villagers, accepts every resource and advances the age.' },
    house: { n: 'House', sz: 2, hp: 450, ma: 0, pa: 6, cost: { w: 30 }, time: 14, age: 1, pop: 5, los: 4, d: 'Room for five more people.' },
    mill: { n: 'Mill', sz: 2, hp: 600, ma: 0, pa: 6, cost: { w: 80 }, time: 18, age: 1, los: 5, drop: 'f', d: 'Food drop-off. Researches farming.' },
    lumber: { n: 'Lumber camp', sz: 2, hp: 600, ma: 0, pa: 6, cost: { w: 80 }, time: 18, age: 1, los: 5, drop: 'w', d: 'Wood drop-off. Build it against a forest.' },
    mine: { n: 'Mining camp', sz: 2, hp: 600, ma: 0, pa: 6, cost: { w: 80 }, time: 18, age: 1, los: 5, drop: 'gs', d: 'Gold and stone drop-off.' },
    farm: { n: 'Farm', sz: 3, hp: 200, ma: 0, pa: 4, cost: { w: 60 }, time: 8, age: 1, los: 2, food: 260, walk: 1, d: 'Endless food for one villager. Replants itself for 60 wood.' },
    barracks: { n: 'Barracks', sz: 3, hp: 1200, ma: 1, pa: 7, cost: { w: 150 }, time: 30, age: 1, los: 6, trains: ['footman', 'spearman', 'musketeer'], d: 'Trains soldiers on foot.' },
    range: { n: 'Archery range', sz: 3, hp: 1200, ma: 1, pa: 7, cost: { w: 160 }, time: 30, age: 2, los: 6, trains: ['archer', 'skirmisher'], d: 'Trains archers and skirmishers.' },
    stable: { n: 'Stable', sz: 3, hp: 1200, ma: 1, pa: 7, cost: { w: 160 }, time: 30, age: 2, los: 6, trains: ['scout', 'knight', 'dragoon'], d: 'Trains cavalry.' },
    smithy: { n: 'Smithy', sz: 3, hp: 1200, ma: 1, pa: 7, cost: { w: 140 }, time: 28, age: 2, los: 5, d: 'Improves weapons and armour.' },
    market: { n: 'Market', sz: 3, hp: 1200, ma: 1, pa: 7, cost: { w: 160 }, time: 30, age: 2, los: 5, d: 'Buy and sell resources for gold.' },
    chapel: { n: 'Chapel', sz: 3, hp: 1100, ma: 1, pa: 7, cost: { w: 150 }, time: 28, age: 2, los: 6, trains: ['healer'], d: 'Trains healers, who mend wounded units.' },
    tower: { n: 'Watchtower', sz: 1, hp: 850, ma: 1, pa: 8, cost: { w: 25, s: 110 }, time: 32, age: 2, los: 9, atk: 6, rng: 7, cd: 1.5, gar: 5, d: 'Shoots at enemies in range.' },
    palisade: { n: 'Palisade', sz: 1, hp: 220, ma: 0, pa: 5, cost: { w: 3 }, time: 4, age: 1, los: 2, wall: 1, d: 'Cheap wooden wall. Drag to place a line.' },
    wall: { n: 'Stone wall', sz: 1, hp: 950, ma: 3, pa: 9, cost: { s: 5 }, time: 7, age: 2, los: 2, wall: 1, d: 'Strong wall. Drag to place a line.' },
    gate: { n: 'Gate', sz: 1, hp: 900, ma: 3, pa: 9, cost: { s: 25 }, time: 12, age: 2, los: 3, d: 'Opens for your people only. Can replace a wall section.' },
    siege: { n: 'Siege workshop', sz: 3, hp: 1200, ma: 1, pa: 7, cost: { w: 200 }, time: 34, age: 3, los: 5, trains: ['ram', 'catapult'], d: 'Builds rams and catapults.' },
    castle: { n: 'Castle', sz: 4, hp: 3800, ma: 4, pa: 11, cost: { s: 500 }, time: 110, age: 3, pop: 15, los: 11, atk: 11, rng: 8, cd: .7, gar: 20, trains: ['guard'], d: 'A fortress that trains the Royal guard.' },
    university: { n: 'University', sz: 4, hp: 1800, ma: 2, pa: 9, cost: { w: 250, g: 150, s: 100 }, time: 50, age: 4, los: 6, d: 'Professors and their experiments. Researches new ideas for the whole town.' },
    foundry: { n: 'Foundry', sz: 3, hp: 1500, ma: 2, pa: 8, cost: { w: 200, s: 100 }, time: 40, age: 4, los: 5, trains: ['cannon'], d: 'Casts iron tools, and cannon in the Enlightenment Age.' },
    bastion: { n: 'Gun bastion', sz: 2, hp: 2600, ma: 4, pa: 11, cost: { w: 100, g: 100, s: 220 }, time: 60, age: 5, los: 11, atk: 24, rng: 8.5, cd: 2.4, gar: 8, shell: 'ball', d: 'A low stone fort with cannon on the roof. Outranges a watchtower and hits much harder.' },
    wonder: { n: 'Wonder', sz: 5, hp: 4500, ma: 3, pa: 10, cost: { w: 900, g: 900, s: 700 }, time: 200, age: 4, los: 8, d: 'Defend it for four minutes to win the game.' },
  };
  /* The Age of Steam, in every kind of game (js/rails.js). idea: the discovery that opens it in a peaceful game; in conquest the age is enough.
     desks: villagers inside do its work, so it is no shelter. works: effects in every kind of game, once. most: how many one town can have. */
  Object.assign(BUILDINGS, {
    engine: { n: 'Engine house', sz: 2, hp: 900, ma: 1, pa: 7, cost: { w: 180, g: 120, s: 60 }, time: 36, age: 5, los: 5, idea: 'steam', most: 1, works: ['f', 'w', 'g', 's'].map(g => ({ g, x: 1.06 })), d: 'The first steam engine in town. It pumps, saws and hoists for everybody: all gathering is 6% faster.' },
    station: { n: 'Station', sz: 3, hp: 1300, ma: 1, pa: 7, cost: { w: 200, g: 100 }, time: 34, age: 6, los: 7, idea: 'railways', drop: 'fwgs', gar: 20, trains: ['train'], d: 'Trains stop here. Link two stations with track, and trains earn gold and carry your people. Accepts every resource.' },
    factory: { n: 'Factory', sz: 3, hp: 1500, ma: 2, pa: 8, cost: { w: 250, g: 200, s: 100 }, time: 44, age: 6, los: 5, idea: 'manufacture', gar: 6, desks: 1, trains: ['landship', 'repeater'], d: 'Up to six workers turn food and wood into crates of goods. Trains fetch them from here and sell them at another station.' },
    dock: { n: 'Steam dock', sz: 3, hp: 1800, ma: 2, pa: 9, cost: { w: 300, g: 200 }, time: 46, age: 6, los: 10, idea: 'steamships', shore: 1, most: 3, atk: 22, rng: 9, cd: 3, shell: 'ball', d: 'A steamship brings food, wood, gold or stone from over the sea, whichever you ask for. Its guns guard the shore. It has to stand beside open water.' },
    fair: { n: 'World’s Fair', sz: 6, hp: 4000, ma: 3, pa: 10, cost: { f: 2000, w: 1000, g: 1200, s: 400 }, time: 220, age: 6, los: 9, idea: 'telegraph', most: 1, charm: 'art', d: 'A palace of glass and iron. Fill it with crates by train, and the whole world comes to see. The crowning work of the Age of Steam, and a way to win.' },
  });
  const RAIL = { n: 'Railway track', cost: { w: 3, g: 1 }, // for one tile
    stop: 60, reach: 8, near: 14, // ticks a train waits in a station, tiles to a factory, dock or Fair that a station serves, tiles to a neighbour's town centre
    most: 6, places: 12, crates: 10, // trains in one town; people you send and crates that fit in one train
    seats: 16, folk: .4, fare: .5, far: .035, // travellers that fit, how many come to each station every second, gold for one of them, and more for every tile
    mend: 30 }; // seconds until track that enemies tore up is laid again
  const FACTORY = { cost: { f: 15, w: 5 }, time: 30, most: 24, sell: 8, far: .35, export: 1.5 }; // one crate: what it needs, seconds for one worker, how many fit, gold for it, more for every tile, and at a dock or a neighbour's town
  const DOCK = { time: 75, load: { f: 120, w: 110, g: 80, s: 70 } };
  const FAIR = { crates: 50, open: 180, fest: 120, fame: 150, warm: 10 }; // crates it needs, seconds to hold it in conquest and to celebrate in peace, renown, friendship
  const STEAM_MENU = ['engine', 'station', 'factory', 'dock', 'fair'];
  // Peaceful games only. disc: the discovery that opens it. charm: what it brings to homes nearby. marvel: a wonder.
  Object.assign(BUILDINGS, {
    garden: { n: 'Garden', sz: 2, hp: 300, ma: 0, pa: 5, cost: { f: 40, w: 40 }, time: 14, age: 1, los: 3, disc: 'pottery', charm: 'garden', d: 'Flowers and fruit trees. Homes nearby are happier.' },
    fountain: { n: 'Fountain', sz: 2, hp: 600, ma: 2, pa: 8, cost: { s: 80 }, time: 18, age: 2, los: 3, disc: 'stonecraft', charm: 'water', d: 'Fresh water for everybody. Homes nearby are happier.' },
    library: { n: 'Library', sz: 3, hp: 1100, ma: 1, pa: 7, cost: { w: 140, g: 40 }, time: 32, age: 2, los: 5, disc: 'writing', charm: 'learning', gar: 4, d: 'Brings 4 knowledge a minute, up to three libraries. Up to four villagers can go inside to study, or to write books. Homes nearby are happier.' },
    statue: { n: 'Statue', sz: 1, hp: 500, ma: 3, pa: 9, cost: { s: 90, g: 40 }, time: 20, age: 3, los: 3, disc: 'sculpture', charm: 'art', d: 'Brings renown, up to four statues. Homes nearby are happier.' },
    archive: { n: 'Grand Archive', sz: 4, hp: 3000, ma: 3, pa: 10, cost: { w: 500, g: 300, s: 250 }, time: 110, age: 3, los: 7, disc: 'philosophy', charm: 'learning', marvel: 1, fx: [{ knowx: 1.4 }], d: 'A wonder. All your knowledge comes in 40% faster.' },
    orchard: { n: 'Hanging Orchard', sz: 4, hp: 3000, ma: 3, pa: 10, cost: { f: 500, w: 300, s: 300 }, time: 110, age: 3, los: 7, disc: 'terraces', charm: 'garden', marvel: 1, fx: [{ g: 'f', x: 1.25 }], d: 'A wonder. Food comes in 25% faster everywhere.' },
    exchange: { n: 'Great Exchange', sz: 4, hp: 3000, ma: 3, pa: 10, cost: { w: 400, g: 500, s: 150 }, time: 110, age: 3, los: 7, disc: 'caravans', charm: 'market', marvel: 1, fx: [{ trade: 1.4 }], d: 'A wonder. Trade routes bring 40% more gold, and traders can unload here.' },
    observatory: { n: 'Star Tower', sz: 3, hp: 3000, ma: 3, pa: 10, cost: { w: 300, g: 500, s: 500 }, time: 130, age: 4, los: 14, disc: 'astronomy', charm: 'learning', marvel: 1, fx: [{ knowx: 1.25 }, { u: 'trader', k: 'spd', x: 1.15 }], d: 'A wonder. Knowledge comes in 25% faster and traders travel 15% faster by the stars.' },
    coffee: { n: 'Coffee house', sz: 2, hp: 700, ma: 1, pa: 7, cost: { w: 120, g: 80 }, time: 26, age: 5, los: 4, disc: 'press', charm: 'company', d: 'Newspapers, arguments and new ideas. Brings 2 knowledge a minute, up to three coffee houses. Homes nearby are happier.' },
    glasshouse: { n: 'Glass Garden', sz: 4, hp: 3000, ma: 3, pa: 10, cost: { f: 400, w: 400, g: 700 }, time: 130, age: 5, los: 7, disc: 'botany', charm: 'garden', marvel: 1, fx: [{ g: 'f', x: 1.2 }, { know: 5 }], d: 'A wonder. Plants from every shore under one roof. Food comes in 20% faster, with 5 more knowledge a minute.' },
    opera: { n: 'Grand Opera', sz: 4, hp: 3000, ma: 3, pa: 10, cost: { w: 400, g: 700, s: 500 }, time: 130, age: 5, los: 7, disc: 'freetrade', charm: 'art', marvel: 1, fx: [{ warm: 1.3 }, { trade: 1.2 }], d: 'A wonder. People travel far to listen. Friendships grow 30% faster and trade routes bring 20% more gold.' },
  });
  /* Great projects of peaceful games (js/projects.js): landmarks raised in four stages. The first stage is the building's own cost and time.
     charm: what a stage adds for homes nearby. fx: effects as for discoveries. pop: room for more people. fame: renown when the stage is done. */
  const PROJECTS = {
    cathedral: { stages: [
      { n: 'The square', age: 3, cost: { f: 1200, w: 300, s: 150 }, time: 140, fame: 30, charm: 'art', d: 'A paved square with lime trees and a tall column, where everybody meets.' },
      { n: 'The nave', age: 3, cost: { f: 3000, w: 600, g: 400, s: 150 }, time: 220, fame: 45, charm: 'faith', d: 'A great hall with a rose window. Homes in reach count it as a chapel.' },
      { n: 'The twin towers', age: 4, cost: { f: 6000, g: 900, s: 200 }, time: 300, fame: 60, fx: [{ warm: 1.2 }], d: 'Seen from every road, so visitors find their way. Friendships grow 20% faster.' },
      { n: 'The great bells', age: 4, cost: { f: 10000, w: 400, g: 1500 }, time: 380, fame: 90, charm: 'bells', d: 'A golden spire and bells that please every home in your town, however far away.' }] },
    harbour: { stages: [
      { n: 'The quay', age: 3, cost: { f: 1200, w: 500 }, time: 140, fame: 30, charm: 'market', d: 'A timber quay with fishing boats. Homes in reach count it as a market.' },
      { n: 'The warehouses', age: 3, cost: { f: 3000, w: 900, g: 300 }, time: 220, fame: 45, fx: [{ trade: 1.1 }], d: 'Brick stores and a crane. Trade routes bring 10% more gold.' },
      { n: 'The lighthouse', age: 4, cost: { f: 6000, w: 600, g: 800, s: 200 }, time: 300, fame: 60, charm: 'company', fx: [{ u: 'trader', k: 'spd', x: 1.1 }], d: 'A light for ships and an inn for sailors. Traders travel 10% faster, and homes in reach have company.' },
      { n: 'The tall ships', age: 4, cost: { f: 10000, w: 1500, g: 1200 }, time: 380, fame: 90, fx: [{ trade: 1.2 }, { know: 6 }], d: 'Ships from far shores, with goods and new ideas. Trade routes bring 20% more gold, and there is 6 more knowledge a minute.' }] },
    watergarden: { stages: [
      { n: 'The lawns', age: 3, cost: { f: 1500, w: 200, g: 100 }, time: 140, fame: 30, charm: 'garden', d: 'Lawns, flower beds and avenues of trees.' },
      { n: 'The long pool', age: 3, cost: { f: 3500, w: 300, s: 150 }, time: 220, fame: 45, charm: 'water', d: 'A pool with a row of fountains. Homes in reach have fresh water.' },
      { n: 'The orangery', age: 4, cost: { f: 6500, w: 500, g: 800 }, time: 300, fame: 60, pop: 10, d: 'Orange trees under glass. People move to your town for it: there is room for 10 more.' },
      { n: 'The cascade', age: 4, cost: { f: 11000, g: 1200, s: 200 }, time: 380, fame: 90, charm: 'art', fx: [{ knowx: 1.1 }], d: 'Water falls from terrace to terrace, and every home in town is given flowers. Knowledge comes in 10% faster.' }] },
  };
  const PROJECT_REACH = 3, PROJECT_FAME = 3; // tiles further that each stage pleases homes, renown a minute for each stage
  const FEAST = { head: 60, least: 1000, time: 80, wait: 240, fame: 40, warm: 4 }; // food for each person and at least, how long it lasts, seconds until the next, renown, friendship
  const PROJECT_MENU = ['cathedral', 'harbour', 'watergarden'];
  Object.assign(BUILDINGS, {
    cathedral: { n: 'Cathedral Square', sz: 6, hp: 4500, ma: 3, pa: 10, age: 3, los: 8, disc: 'sculpture', charm: 'art', project: 1, d: 'A great project in four stages: a square, a nave, twin towers and a golden spire with bells. Homes nearby are happier, and in the end every home in town.' },
    harbour: { n: 'Grand Harbour', sz: 5, hp: 4500, ma: 3, pa: 10, age: 3, los: 10, disc: 'caravans', charm: 'market', project: 1, shore: 1, d: 'A great project in four stages: a quay, warehouses, a lighthouse and tall ships. It has to stand beside open water. Trade brings more gold.' },
    watergarden: { n: 'Water Gardens', sz: 6, hp: 3000, ma: 2, pa: 8, age: 3, los: 6, disc: 'terraces', charm: 'garden', project: 1, d: 'A great project in four stages: lawns, a long pool, an orangery and a cascade. Homes nearby are happier, and more people can live in your town.' },
  });
  for (const t of PROJECT_MENU) { const S = PROJECTS[t].stages[0]; BUILDINGS[t].cost = S.cost; BUILDINGS[t].time = S.time; }
  /* Fine places of peaceful games (js/peace.js): what the gold of a rich town is for. They cost gold and nothing else.
     fine: renown a minute. more: how much dearer each further one gets, as a part of the first price. works: effects, once however many there are. */
  Object.assign(BUILDINGS, {
    lantern: { n: 'Golden lantern', sz: 1, hp: 300, ma: 1, pa: 8, cost: { g: 120 }, time: 8, age: 3, los: 3, disc: 'guilds', charm: 'art', fine: .5, more: .1, d: 'A gilded lamp post with flowers at its foot. It lights the streets at night, and homes nearby are happier.' },
    square: { n: 'Town square', sz: 3, hp: 900, ma: 3, pa: 9, cost: { g: 500 }, time: 30, age: 3, los: 4, disc: 'guilds', charm: 'company', walk: 1, fine: 1, more: .5, d: 'A paved square with a star in the middle. People walk across it, and a road may too. Homes nearby have company.' },
    bandstand: { n: 'Bandstand', sz: 2, hp: 700, ma: 1, pa: 8, cost: { g: 700 }, time: 36, age: 3, los: 4, disc: 'sculpture', charm: 'company', fine: 2, more: .5, works: [{ know: 3 }], d: 'Music on warm evenings, and talk between the tunes. The first one brings 3 knowledge a minute. Homes nearby have company.' },
    pond: { n: 'Swan lake', sz: 4, hp: 900, ma: 1, pa: 8, cost: { g: 1000 }, time: 50, age: 3, los: 5, disc: 'terraces', charm: 'water', fine: 2, more: .5, works: [{ pop: 5 }], d: 'A small lake with swans and a rowing boat. People move to your town for it: the first one makes room for 5 more. Homes nearby have fresh water.' },
    monument: { n: 'Captain’s monument', sz: 2, hp: 1200, ma: 3, pa: 10, cost: { g: 1400 }, time: 60, age: 4, los: 6, disc: 'architecture', charm: 'art', fine: 4, more: .5, d: 'Your Captain in gold, on a tall column. It brings more renown than any statue, and homes nearby are happier.' },
    clock: { n: 'Clock tower', sz: 2, hp: 1400, ma: 3, pa: 10, cost: { g: 1800 }, time: 70, age: 4, los: 9, disc: 'architecture', charm: 'learning', fine: 3, more: .5, works: [{ u: 'villager', k: 'spd', x: 1.08 }], d: 'Now everybody knows how late they are. With the first one your villagers walk 8% faster. Homes nearby count it as learning.' },
    arch: { n: 'Arch of friendship', sz: 3, hp: 1800, ma: 3, pa: 10, cost: { g: 2400 }, time: 80, age: 4, los: 6, disc: 'envoys', charm: 'art', fine: 4, more: .5, works: [{ warm: 1.1 }], d: 'A great arch to welcome visitors. With the first one, friendships grow 10% faster. Homes nearby are happier.' },
    palace: { n: 'Palace of the People', sz: 5, hp: 4500, ma: 3, pa: 10, cost: { g: 8000 }, time: 220, age: 5, los: 9, disc: 'freetrade', charm: 'learning', fine: 10, most: 1, works: [{ know: 8 }, { pop: 10 }], d: 'Golden rooms and paintings, open to everybody. It brings 8 knowledge a minute and makes room for 10 more people, and from its terrace you can let off fireworks over the town.' },
    carousel: { n: 'Carousel', sz: 3, hp: 1000, ma: 1, pa: 8, cost: { g: 3500 }, time: 70, age: 6, los: 5, disc: 'manufacture', charm: 'company', fine: 4, more: .5, works: [{ pop: 5 }], d: 'Painted horses that go round by steam. Families move here for it: the first one makes room for 5 more. Homes nearby have company.' },
  });
  const FINE_MENU = ['lantern', 'square', 'bandstand', 'pond', 'monument', 'clock', 'arch', 'palace', 'carousel'];
  const SHOW = { head: 25, least: 1000, time: 45, wait: 240, fame: 40, warm: 3 }; // fireworks: gold for each person and at least, how long they last, seconds until the next, renown, friendship
  /* Great voyages of peaceful games (js/voyages.js holds the rules and the words). A ship sails from the Grand Harbour to one of nine lands.
     Arrays are by how far a land lies (sea 1, 2, 3) or by the stage of the harbour; the first entry is never used. A hold is counted in crates. */
  const VOYAGE = {
    stage: [0, 1, 3, 4],            // stage of the harbour needed for each sea
    hold: [0, 6, 9, 11, 14], berths: [0, 2, 2, 3, 4], ships: [0, 1, 1, 1, 2], // what each stage of the harbour allows
    food: [0, 3, 5, 7], cook: [0, 1, 2, 3], // crates eaten on the way there and back, and how many of them a cook saves
    leg: [0, 50, 70, 90], pilot: .8, hungry: 20, // seconds at sea each way, how much of that a pilot needs, seconds lost for each crate of food that is missing
    out: [0, 1, 1, 2], back: [0, 0, 1, 1], // how often something happens on the way there and on the way home
    sell: [0, 110, 170, 240], merchant: 1.3, both: 3, // gold for a crate of trade goods over there, what a merchant makes of it, crates of goods that buy the second find
    fame: [0, 20, 35, 60], know: [0, 10, 20, 35], teller: 1.5, // for a land that is new on the chart; what a storyteller makes of a voyage's renown
  };
  const CRATES = { food: { n: 'Food', ic: 'f', cost: { f: 300 }, d: 'For the crew. What is left over can help in a tight spot.' }, timber: { n: 'Timber', ic: 'w', cost: { w: 80 }, d: 'For mending what the sea breaks.' }, goods: { n: 'Trade goods', ic: 'g', cost: { g: 70 }, d: 'Sold over there for much more than they cost here.' } };
  const CREW = {
    pilot: { n: 'Pilot', who: 'Tamsin Reed', cost: { g: 90 }, d: 'Sails a fifth faster, and is not afraid of fog.' },
    cook: { n: 'Cook', who: 'Marta Pell', cost: { g: 50 }, d: 'Makes the food last, so the ship needs less of it.' },
    carpenter: { n: 'Carpenter', who: 'Bram Oakley', cost: { g: 60 }, d: 'Mends things before anybody else has noticed.' },
    naturalist: { n: 'Naturalist', who: 'Dorothea Finch', cost: { g: 80 }, d: 'Brings home both finds of a land when one of them is alive.' },
    merchant: { n: 'Merchant', who: 'Idris Vale', cost: { g: 80 }, d: 'Sells your trade goods for 30% more.' },
    teller: { n: 'Storyteller', who: 'Corin Lark', cost: { g: 50 }, d: 'Makes friends anywhere. The voyage brings half as much renown again.' },
  };
  // at: place on the chart in hundredths. from: any one of these has to be charted before anybody knows the way.
  const LANDS = {
    gulls: { n: 'The Gull Stacks', sea: 1, at: [27, 24], from: null, finds: ['puffins', 'shell'], hint: 'Fishermen see white towers there on a clear day.' },
    reeds: { n: 'Reedwater', sea: 1, at: [38, 56], from: null, finds: ['tulips', 'bell'], hint: 'Somebody out there lights lamps at night.' },
    orchard: { n: 'The Empty Orchard', sea: 1, at: [25, 82], from: null, finds: ['goats', 'sunflowers'], hint: 'The wind from there smells of apples.' },
    lanterns: { n: 'The Lantern Isles', sea: 2, at: [52, 17], from: ['gulls', 'reeds'], finds: ['lanternvine', 'chess'], hint: 'The birds of the stacks fly this way at dusk, toward a glow.' },
    cliffs: { n: 'The Painted Cliffs', sea: 2, at: [60, 46], from: ['reeds', 'orchard'], finds: ['ponies', 'lion'], hint: 'An old song in Reedwater is about a wall of horses.' },
    tortoise: { n: 'Tortoise Shore', sea: 2, at: [50, 83], from: ['orchard', 'reeds'], finds: ['tortoises', 'tea'], hint: 'Nobody hurries there, the sailors say, and nobody has said why.' },
    ice: { n: 'The Ice Gardens', sea: 3, at: [77, 15], from: ['lanterns', 'cliffs'], finds: ['foxes', 'poppies'], hint: 'Warm mist rises there from a white sea.' },
    mountain: { n: 'The Smoking Mountain', sea: 3, at: [74, 77], from: ['tortoise', 'cliffs'], finds: ['skystone', 'palms'], hint: 'On still nights there is a red light under the clouds.' },
    city: { n: 'The City at the End of the Sea', sea: 3, at: [90, 45], from: ['cliffs', 'ice', 'mountain'], finds: ['pheasants', 'globe'], hint: 'Everybody has heard of it. Nobody has met anybody who has been.' },
  };
  // What ships bring home, each once. kind: animal (walks about your town), plant (grows beside your gardens and homes) or treasure. fx: as for discoveries.
  const FINDS = {
    puffins: { n: 'Puffins', kind: 'animal', fame: 15, d: 'They show your people where the fish are. Food is gathered 4% faster.', fx: [{ g: 'f', x: 1.04 }] },
    shell: { n: 'The singing shell', kind: 'treasure', fame: 40, d: 'Hold it to your ear and it hums a tune, never the same one twice. People queue to listen.' },
    tulips: { n: 'Flame tulips', kind: 'plant', fame: 15, d: 'Every town wants bulbs. Trade routes bring 6% more gold.', fx: [{ trade: 1.06 }] },
    bell: { n: 'The drowned bell', kind: 'treasure', fame: 15, d: 'It rang under the water for a hundred years. Friendships grow 8% faster.', fx: [{ warm: 1.08 }] },
    goats: { n: 'Cloud goats', kind: 'animal', fame: 15, d: 'Mostly wool. They carry baskets without being asked, so villagers carry 2 more.', fx: [{ carry: 2 }] },
    sunflowers: { n: 'Giant sunflowers', kind: 'plant', fame: 15, d: 'As tall as a door, and full of seed. Food is gathered 5% faster.', fx: [{ g: 'f', x: 1.05 }] },
    lanternvine: { n: 'Lantern vine', kind: 'plant', fame: 25, d: 'It glows after dark, and people read by its light. Two more knowledge every minute.', fx: [{ know: 2 }] },
    chess: { n: 'The whalebone chess set', kind: 'treasure', fame: 65, d: 'One piece is missing. A pepper pot has taken its place, and plays well.' },
    ponies: { n: 'Striped ponies', kind: 'animal', fame: 25, d: 'Traders borrow them, and travel 8% faster.', fx: [{ u: 'trader', k: 'spd', x: 1.08 }] },
    lion: { n: 'The green stone lion', kind: 'treasure', fame: 25, d: 'It sits by the counting house and looks at people. Buying and selling at the market costs 3% less.', fx: [{ fair: .03 }] },
    tortoises: { n: 'Giant tortoises', kind: 'animal', fame: 25, d: 'They were old before your town had a name. Knowledge comes in 5% faster.', fx: [{ knowx: 1.05 }] },
    tea: { n: 'Tea bushes', kind: 'plant', fame: 25, d: 'Nobody can remember how anything was decided before. Three more knowledge every minute.', fx: [{ know: 3 }] },
    foxes: { n: 'Snow foxes', kind: 'animal', fame: 40, d: 'They steal only gloves, and visitors adore them. Friendships grow 10% faster.', fx: [{ warm: 1.1 }] },
    poppies: { n: 'Blue poppies', kind: 'plant', fame: 40, d: 'The healers make a syrup from them. There is room for 5 more people.', fx: [{ pop: 5 }] },
    skystone: { n: 'The stone that fell', kind: 'treasure', fame: 40, d: 'It is still a little warm. Your smiths made tools from the chips, and everything is built 10% faster.', fx: [{ build: 1.1 }] },
    palms: { n: 'Honey palms', kind: 'plant', fame: 40, d: 'The sap tastes of toffee. Food is gathered 6% faster.', fx: [{ g: 'f', x: 1.06 }] },
    pheasants: { n: 'Lyre pheasants', kind: 'animal', fame: 90, d: 'They can copy any sound, and have learned your town bell. Nobody is ever on time.' },
    globe: { n: 'The brass globe', kind: 'treasure', fame: 40, d: 'It shows the whole world, and turns by itself. Knowledge comes in 8% faster.', fx: [{ knowx: 1.08 }] },
  };
  BUILDINGS.chapel.charm = 'faith'; BUILDINGS.market.charm = 'market'; BUILDINGS.wonder.charm = 'art'; BUILDINGS.wonder.marvel = 1; BUILDINGS.university.charm = 'learning';
  const CHARMS = { garden: 'a garden', water: 'fresh water', learning: 'learning', faith: 'a chapel', market: 'a market', art: 'something beautiful', company: 'a coffee house', bells: 'the great bells' };
  /* Homes in peaceful games: cottage, townhouse, manor. To become one: age, comforts near, a road, a building that makes each of
     the goods, and the cost once. What it brings: pop (more room than a house has), know (knowledge) and fame (renown) a minute. */
  const HOMES = [null, { n: 'Cottage' },
    { n: 'Townhouse', age: 2, comforts: 2, goods: { bread: 'mill', cloth: 'market' }, cost: { f: 100, g: 60 }, time: 20, pop: 2, know: .1, fame: .1 },
    { n: 'Manor', age: 3, comforts: 4, goods: { bread: 'mill', cloth: 'market', books: 'library' }, cost: { f: 350, g: 250 }, time: 35, pop: 5, know: .3, fame: .3 }];
  const HOME_KEEP = { f: 300, g: 200 }; // homes growing by themselves leave this much in the stores
  const ROAD = { n: 'Road', cost: { w: 2 }, speed: 1.25, max: 60 }; // cost of one tile, how much faster people walk on it, longest stretch drawn at once
  // Friendship points and time in game seconds. The two people can earn an alliance without waiting for stories.
  const FRIENDSHIP = { visit: .6, sharedVisit: 2, roadEvery: 30, gift: 4, help: 8, giftWait: 60, askWait: 360, askExtra: 120, storyWait: 180, storyExtra: 60, gap: 120, quiet: 60 };
  // The World Council. Times in game seconds. Each town builds its own half at its town centre.
  const COUNCIL = {
    age: 2, prize: 60, history: 6, crew: 3, hands: 6, batch: 20, keep: 200, interval: 60, loads: [50, 100, 200],
    fields: {
      w: { n: 'Coppice', at: 'lumber', amt: 10, d: 'Cut the tall stems and let fresh shoots grow from the roots.' },
      f: { n: 'Orchard', at: 'mill', amt: 12, d: 'Tend fruit trees beside the mill. There is a new crop every harvest.' },
      s: { n: 'Stone yard', at: 'mine', amt: 7, d: 'Crush offcuts and cast new blocks at the mining camp.' },
      g: { n: 'Deep mine', at: 'mine', amt: 6, d: 'Follow the seam underground, even after the surface vein has gone.' },
    },
    works: {
      gate: { n: 'Merchants’ Gate', parts: ['Paved approach', 'Stone arch', 'Golden scales'], d: 'Raise a trading arch at each town centre.', gain: 'more gold on trader routes', bonus: 10 },
      glass: { n: 'Glass Arboretum', parts: ['Terraces', 'Iron ribs', 'Glass canopy'], d: 'Grow a nursery under glass in each town.', gain: 'extra goods per worker each harvest', bonus: 2 },
      spire: { n: 'Lantern Spires', parts: ['Tower footings', 'Belfries', 'Signal lights'], d: 'Guide travellers home with a chain of lights.', gain: 'extra visitors in each party', bonus: 2 },
    },
    stages: [
      { age: 3, cost: { f: 600, g: 200 }, work: 120 },
      { age: 4, cost: { f: 1800, g: 550, w: 120 }, work: 300 },
      { age: 5, cost: { f: 4000, g: 1100, s: 150 }, work: 540 },
    ],
    holidays: {
      lanterns: { n: 'Festival of a Thousand Lanterns', ic: 'light', cost: { f: 500, g: 150 }, extra: 5, d: 'A procession of lights draws the biggest crowds.' },
      harvest: { n: 'Harvest Home', ic: 'grain', cost: { f: 1200 }, extra: 2, d: 'Share the harvest. Your renewable fields yield twice as much.' },
      arts: { n: 'Travelling Exhibition', ic: 'book', cost: { f: 300, g: 300 }, extra: 2, d: 'The guilds exhibit their finest work. Guests spend twice as much.' },
    },
    party: 4, fare: 4, every: 20, time: 120, together: 4, attraction: 8,
  };
  const CITY_MENU = ['garden', 'fountain', 'statue', 'library', 'archive', 'orchard', 'exchange', 'observatory', 'wonder', 'coffee', 'glasshouse', 'opera'];

  // Discoveries of a peaceful game. tier = age that allows it (one more than the last age: only what it needs), row = place in the tree, cost = knowledge.
  const DISC = {
    tally: { n: 'Tally marks', tier: 1, row: 0, need: [], cost: 10, ic: 'book', d: 'Two more knowledge every minute.', fx: [{ know: 2 }] },
    herbs: { n: 'Herb lore', tier: 1, row: 1, need: [], cost: 10, ic: 'leaf', d: 'Food is gathered 10% faster.', fx: [{ g: 'f', x: 1.1 }] },
    wheel: { n: 'The wheel', tier: 1, row: 2.5, need: [], cost: 10, ic: 'cart', d: 'Villagers carry 3 more.', fx: [{ carry: 3 }] },
    pottery: { n: 'Pottery', tier: 1, row: 4, need: [], cost: 10, ic: 'pot', d: 'You can plant gardens.', opens: ['garden'] },
    writing: { n: 'Writing', tier: 2, row: 0, need: ['tally'], cost: 30, ic: 'scroll', d: 'You can build libraries.', opens: ['library'] },
    irrigation: { n: 'Irrigation', tier: 2, row: 1, need: ['herbs'], cost: 30, ic: 'grain', d: 'Food is gathered 15% faster and farms last longer.', fx: [{ g: 'f', x: 1.15 }, { farm: 120 }] },
    coinage: { n: 'Coinage', tier: 2, row: 2, need: ['wheel', 'tally'], cost: 30, ic: 'g', d: 'Trade routes bring 25% more gold.', fx: [{ trade: 1.25 }] },
    roads: { n: 'Paved roads', tier: 2, row: 3, need: ['wheel'], cost: 30, ic: 'road', d: 'Villagers and traders walk 15% faster.', fx: [{ u: 'villager', k: 'spd', x: 1.15 }, { u: 'trader', k: 'spd', x: 1.15 }] },
    stonecraft: { n: 'Stonecraft', tier: 2, row: 4, need: ['pottery'], cost: 30, ic: 's', d: 'You can build fountains, and stone is quarried 20% faster.', fx: [{ g: 's', x: 1.2 }], opens: ['fountain'] },
    philosophy: { n: 'Philosophy', tier: 3, row: 0, need: ['writing'], cost: 55, ic: 'book', d: 'Knowledge comes in 15% faster. You can build the Grand Archive.', fx: [{ knowx: 1.15 }], opens: ['archive'] },
    terraces: { n: 'Terraced fields', tier: 3, row: 1, need: ['irrigation', 'stonecraft'], cost: 55, ic: 'leaf', d: 'Gather food 10% faster. Move or clear trees, build the Hanging Orchard, begin the Water Gardens and dig a swan lake.', brief: 'Move or clear trees. Food +10%. Orchard, Water Gardens and swan lake.', fx: [{ g: 'f', x: 1.1 }], opens: ['orchard', 'watergarden', 'pond'] },
    guilds: { n: 'Guilds', tier: 3, row: 2, need: ['coinage'], cost: 55, ic: 'men', d: 'Wood and gold are gathered 15% faster. You can lay out town squares and put up golden lanterns.', fx: [{ g: 'w', x: 1.15 }, { g: 'g', x: 1.15 }], opens: ['lantern', 'square'] },
    caravans: { n: 'Caravans', tier: 3, row: 3, need: ['coinage', 'roads'], cost: 55, ic: 'horse', d: 'Trade routes bring 25% more gold. You can build the Great Exchange and begin the Grand Harbour.', fx: [{ trade: 1.25 }], opens: ['exchange', 'harbour'] },
    sculpture: { n: 'Sculpture', tier: 3, row: 4, need: ['stonecraft'], cost: 55, ic: 'star', d: 'You can raise statues and bandstands, and begin Cathedral Square.', opens: ['statue', 'cathedral', 'bandstand'] },
    astronomy: { n: 'Astronomy', tier: 4, row: 0, need: ['philosophy'], cost: 90, ic: 'star', d: 'Shows the whole map. You can build the Star Tower.', map: 1, opens: ['observatory'] },
    medicine: { n: 'Medicine', tier: 4, row: 1, need: ['philosophy', 'terraces'], cost: 90, ic: 'light', d: 'Every house has room for one more person.', room: 1 },
    envoys: { n: 'Envoys', tier: 4, row: 2.5, need: ['guilds', 'caravans'], cost: 90, ic: 'hands', d: 'Friendships grow half again as fast. You can build an arch of friendship.', fx: [{ warm: 1.5 }], opens: ['arch'] },
    architecture: { n: 'Architecture', tier: 4, row: 4, need: ['sculpture', 'guilds'], cost: 90, ic: 'tower', d: 'Everything is built 40% faster, wonders too. You can build clock towers and monuments.', fx: [{ build: 1.4 }], opens: ['monument', 'clock'] },
    method: { n: 'The scientific method', tier: 5, row: 0, need: ['astronomy'], cost: 130, ic: 'flask', d: 'Ask, test and write it down. Knowledge comes in 20% faster.', fx: [{ knowx: 1.2 }] },
    botany: { n: 'Botany', tier: 5, row: 1, need: ['medicine'], cost: 130, ic: 'leaf', d: 'Plant trees and build the Glass Garden. Gather food 15% faster.', fx: [{ g: 'f', x: 1.15 }], opens: ['glasshouse'] },
    press: { n: 'The printing press', tier: 5, row: 2, need: ['astronomy', 'envoys'], cost: 130, ic: 'scroll', d: 'Books are written twice as fast. You can open coffee houses.', books: 2, opens: ['coffee'] },
    freetrade: { n: 'Free trade', tier: 5, row: 3, need: ['envoys'], cost: 130, ic: 'g', d: 'Trade routes bring 25% more gold. You can build the Grand Opera and the Palace of the People.', fx: [{ trade: 1.25 }], opens: ['opera', 'palace'] },
    steam: { n: 'Steam engines', tier: 5, row: 4, need: ['architecture'], cost: 130, ic: 'gear', d: 'Dig waterways, reclaim land and build an engine house. Gather wood, gold and stone 20% faster.', brief: 'Dig and fill waterways. Engine house. Wood, gold and stone +20%.', fx: [{ g: 'w', x: 1.2 }, { g: 'g', x: 1.2 }, { g: 's', x: 1.2 }], opens: ['engine'] },
    telegraph: { n: 'The telegraph', tier: 6, row: 0, need: ['method', 'press'], cost: 170, ic: 'star', d: 'Friendships grow 20% faster, and you can call the whole world to a World’s Fair.', fx: [{ warm: 1.2 }], opens: ['fair'] },
    steamships: { n: 'Steamships', tier: 6, row: 1, need: ['botany', 'freetrade'], cost: 170, ic: 'ship', d: 'No more waiting for the wind. Great voyages are a third faster, and you can build steam docks.', sea: .67, opens: ['dock'] },
    manufacture: { n: 'Manufacture', tier: 6, row: 2.5, need: ['steam', 'freetrade'], cost: 170, ic: 'gear', d: 'Many hands, one wheel. You can build factories and a carousel.', opens: ['factory', 'carousel'] },
    railways: { n: 'Railways', tier: 6, row: 4, need: ['steam'], cost: 170, ic: 'rail', d: 'Iron roads. You can build stations and lay track between them.', opens: ['station'] },
    golden: { n: 'A golden age', tier: 7, row: 2, need: ['telegraph', 'steamships', 'manufacture', 'railways'], cost: 200, ic: 'crown', d: 'Everything your people know, put to good use. Reaching it wins the game.', fx: [{ knowx: 1.25 }, { trade: 1.25 }] },
  };

  // Peaceful landscaping. Costs apply only to the tiles that change.
  const LANDSCAPE = { max: 64, tools: {
    move: { n: 'Move tree', disc: 'terraces', ic: 'relocate', cost: {}, d: 'Keep its look and all the wood it has left.' },
    clear: { n: 'Clear trees', disc: 'terraces', ic: 'axe', cost: {}, d: 'Make room to build. Send woodcutters instead if you want the timber.' },
    plant: { n: 'Plant trees', disc: 'botany', ic: 'leaf', cost: { f: 5, g: 2 }, d: 'Grow a new wood. Villagers can cut the trees for timber.' },
    dig: { n: 'Dig water', disc: 'steam', ic: 'water', cost: { w: 4, g: 2 }, d: 'Dig a canal, make a pond or widen a river on clear ground.' },
    fill: { n: 'Reclaim land', disc: 'steam', ic: 'pick', cost: { s: 3, g: 2 }, d: 'Fill water from the bank to make room for paths or buildings.' },
  } };

  /* What scholars (villagers inside a library) can write. work = seconds for one scholar; four are four times as fast.
     Each is written once, except the one marked again. While a library writes, its scholars bring no extra knowledge. */
  const SCHOLAR = 1.5, SCHOLARS_MAX = 12, BOOK_FAME = 10; // knowledge a minute from one scholar, how many count, renown for a finished book
  const BOOKS = {
    fields: { n: 'Book of fields', cost: { g: 60 }, work: 480, ic: 'grain', d: 'Food is gathered 10% faster from then on.', fx: [{ g: 'f', x: 1.1 }] },
    crafts: { n: 'Book of crafts', cost: { g: 80 }, work: 480, ic: 'axe', d: 'Wood, gold and stone are gathered 8% faster from then on.', fx: [{ g: 'w', x: 1.08 }, { g: 'g', x: 1.08 }, { g: 's', x: 1.08 }] },
    journeys: { n: 'Book of journeys', cost: { g: 80 }, work: 480, ic: 'cart', d: 'Trade routes bring 15% more gold from then on.', fx: [{ trade: 1.15 }] },
    builders: { n: 'Book of builders', cost: { g: 80 }, work: 480, ic: 'tower', d: 'Everything is built 15% faster from then on, wonders too.', fx: [{ build: 1.15 }] },
    chronicle: { n: 'Town chronicle', cost: { g: 100 }, work: 480, ic: 'crown', d: 'The story of your town, told far and wide. Brings 40 more renown.', fame: 40 },
    copies: { n: 'Copies for neighbours', cost: { g: 60 }, work: 240, ic: 'hands', d: 'Sends copies of your books to every neighbour you have met, which warms each friendship by 5. Can be done again and again.', warm: 5, again: 1 },
  };

  const BUILD_MENU = ['house', 'mill', 'lumber', 'mine', 'farm', 'barracks', 'range', 'stable', 'smithy', 'market', 'chapel', 'siege', 'tc', 'wonder', 'university'];
  const WALL_MENU = ['palisade', 'wall', 'gate', 'tower', 'castle', 'foundry', 'bastion'];

  // Effects. u: unit type or class, k: stat, a: add, x: multiply. vs: class that a counts as extra damage against. g: gather multiplier. b: building stat.
  // peace: only in peaceful games. fair: taken off the market's fee both ways. pop: more room, and a higher limit.
  const TECHS = {
    age2: { n: 'Village Age', at: 'tc', age: 1, to: 2, cost: { f: 400 }, time: 45, d: 'Unlocks archers, cavalry, the smithy, market and stone defences.' },
    age3: { n: 'Kingdom Age', at: 'tc', age: 2, to: 3, cost: { f: 700, g: 200 }, time: 60, d: 'Unlocks knights, siege, castles and extra town centres.' },
    age4: { n: 'Crown Age', at: 'tc', age: 3, to: 4, cost: { f: 1000, g: 700 }, time: 75, d: 'Unlocks catapults, the university, the foundry and the Wonder.' },
    age5: { n: 'Enlightenment Age', at: 'tc', age: 4, to: 5, cost: { f: 1400, g: 1000 }, time: 90, d: 'Unlocks musketeers, dragoons, cannon, gun bastions and the last upgrades.' },
    age6: { n: 'Age of Steam', at: 'tc', age: 5, to: 6, cost: { f: 1800, g: 1400 }, time: 100, d: 'Unlocks railways, factories, steam docks, landships and the World’s Fair.' },
    cloth: { n: 'Sturdy cloth', at: 'tc', age: 1, cost: { g: 40 }, time: 15, ic: 'armor', d: 'Villagers have 15 more health.', fx: [{ u: 'villager', k: 'hp', a: 15 }] },
    carts: { n: 'Handcarts', at: 'tc', age: 2, cost: { f: 150, w: 75 }, time: 30, ic: 'cart', d: 'Villagers walk 12% faster and carry 5 more.', fx: [{ u: 'villager', k: 'spd', x: 1.12 }, { carry: 5 }] },
    axes: { n: 'Broad axes', at: 'lumber', age: 2, cost: { f: 100, w: 50 }, time: 22, ic: 'axe', d: 'Wood is cut 20% faster.', fx: [{ g: 'w', x: 1.2 }] },
    saws: { n: 'Two-man saws', at: 'lumber', age: 3, req: 'axes', cost: { f: 150, w: 100 }, time: 30, ic: 'axe', d: 'Wood is cut another 20% faster.', fx: [{ g: 'w', x: 1.2 }] },
    plough: { n: 'Heavy plough', at: 'mill', age: 2, cost: { f: 75, w: 75 }, time: 22, ic: 'grain', d: 'Food is gathered 15% faster and farms last longer.', fx: [{ g: 'f', x: 1.15 }, { farm: 120 }] },
    rotation: { n: 'Crop rotation', at: 'mill', age: 3, req: 'plough', cost: { f: 125, w: 125 }, time: 32, ic: 'grain', d: 'Food is gathered another 15% faster.', fx: [{ g: 'f', x: 1.15 }, { farm: 120 }] },
    watersaws: { n: 'Water-driven saws', at: 'lumber', age: 5, req: 'saws', cost: { f: 300, w: 200 }, time: 40, ic: 'gear', d: 'Wood is cut another 20% faster.', fx: [{ g: 'w', x: 1.2 }] },
    seeddrill: { n: 'Seed drill', at: 'mill', age: 5, req: 'rotation', cost: { f: 200, w: 300 }, time: 42, ic: 'grain', d: 'Food is gathered another 15% faster and farms last longer.', fx: [{ g: 'f', x: 1.15 }, { farm: 160 }] },
    picks: { n: 'Iron picks', at: 'mine', age: 2, cost: { f: 100, w: 75 }, time: 22, ic: 'pick', d: 'Gold and stone are mined 20% faster.', fx: [{ g: 'g', x: 1.2 }, { g: 's', x: 1.2 }] },
    shafts: { n: 'Deep shafts', at: 'mine', age: 3, req: 'picks', cost: { f: 200, w: 150 }, time: 32, ic: 'pick', d: 'Gold and stone are mined another 20% faster.', fx: [{ g: 'g', x: 1.2 }, { g: 's', x: 1.2 }] },
    pumps: { n: 'Steam pumps', at: 'mine', age: 5, req: 'shafts', cost: { f: 350, w: 250 }, time: 42, ic: 'gear', d: 'Gold and stone are mined another 20% faster.', fx: [{ g: 'g', x: 1.2 }, { g: 's', x: 1.2 }] },
    blades: { n: 'Forged blades', at: 'smithy', age: 2, cost: { f: 120 }, time: 26, ic: 'sword', d: 'Infantry and cavalry deal 1 more damage.', fx: [{ u: 'inf', k: 'atk', a: 1 }, { u: 'cav', k: 'atk', a: 1 }] },
    steel: { n: 'Tempered steel', at: 'smithy', age: 3, req: 'blades', cost: { f: 220, g: 120 }, time: 38, ic: 'sword', d: 'Infantry and cavalry deal 2 more damage.', fx: [{ u: 'inf', k: 'atk', a: 2 }, { u: 'cav', k: 'atk', a: 2 }] },
    fletching: { n: 'Fletching', at: 'smithy', age: 2, cost: { f: 100, g: 50 }, time: 26, ic: 'bow', d: 'Archers, towers and castles gain damage and range.', fx: [{ u: 'arc', k: 'atk', a: 1 }, { u: 'arc', k: 'rng', a: .5 }, { shot: 1 }] },
    bodkin: { n: 'Bodkin points', at: 'smithy', age: 3, req: 'fletching', cost: { f: 200, g: 100 }, time: 34, ic: 'bow', d: 'More damage and range for everything that shoots.', fx: [{ u: 'arc', k: 'atk', a: 1 }, { u: 'arc', k: 'rng', a: .5 }, { shot: 1 }] },
    mail: { n: 'Chain mail', at: 'smithy', age: 2, cost: { f: 130 }, time: 28, ic: 'armor', d: 'Soldiers gain 1 armour.', fx: ['inf', 'cav', 'arc'].flatMap(u => [{ u, k: 'ma', a: 1 }, { u, k: 'pa', a: 1 }]) },
    plate: { n: 'Plate armour', at: 'smithy', age: 4, req: 'mail', cost: { f: 280, g: 200 }, time: 42, ic: 'armor', d: 'Soldiers gain 2 more armour.', fx: ['inf', 'cav', 'arc'].flatMap(u => [{ u, k: 'ma', a: 2 }, { u, k: 'pa', a: 1 }]) },
    masterwork: { n: 'Master-forged blades', at: 'smithy', age: 4, req: 'steel', cost: { f: 320, g: 240 }, time: 46, ic: 'sword', d: 'Infantry and cavalry deal another 2 damage.', fx: [{ u: 'inf', k: 'atk', a: 2 }, { u: 'cav', k: 'atk', a: 2 }] },
    broadheads: { n: 'Steel broadheads', at: 'smithy', age: 4, req: 'bodkin', cost: { w: 260, g: 220 }, time: 44, ic: 'bow', d: 'Archers and skirmishers deal 2 more damage.', fx: [{ u: 'arc', k: 'atk', a: 2 }] },
    shields: { n: 'Iron-bound shields', at: 'smithy', age: 2, cost: { f: 90, w: 60 }, time: 26, ic: 'shield', d: 'Infantry gain 1 armour against arrows.', fx: [{ u: 'inf', k: 'pa', a: 1 }] },
    towershields: { n: 'Tower shields', at: 'smithy', age: 3, req: 'shields', cost: { f: 180, w: 140 }, time: 36, ic: 'shield', d: 'Infantry gain 2 more armour against arrows.', fx: [{ u: 'inf', k: 'pa', a: 2 }] },
    padding: { n: 'Padded jackets', at: 'smithy', age: 2, cost: { f: 80, w: 60 }, time: 26, ic: 'armor', d: 'Archers and skirmishers gain 6 health and 1 armour against arrows.', fx: [{ u: 'arc', k: 'hp', a: 6 }, { u: 'arc', k: 'pa', a: 1 }] },
    brigandine: { n: 'Brigandine coats', at: 'smithy', age: 3, req: 'padding', cost: { f: 160, g: 90 }, time: 34, ic: 'armor', d: 'Archers and skirmishers gain 6 more health and 1 armour.', fx: [{ u: 'arc', k: 'hp', a: 6 }, { u: 'arc', k: 'ma', a: 1 }, { u: 'arc', k: 'pa', a: 1 }] },
    barding: { n: 'Horse armour', at: 'smithy', age: 3, cost: { f: 180, g: 80 }, time: 34, ic: 'horse', d: 'Cavalry gain 1 armour.', fx: [{ u: 'cav', k: 'ma', a: 1 }, { u: 'cav', k: 'pa', a: 1 }] },
    platebarding: { n: 'Plate barding', at: 'smithy', age: 4, req: 'barding', cost: { f: 300, g: 200 }, time: 44, ic: 'horse', d: 'Cavalry gain 1 more armour against blades and 2 against arrows.', fx: [{ u: 'cav', k: 'ma', a: 1 }, { u: 'cav', k: 'pa', a: 2 }] },
    drill: { n: 'Marching drill', at: 'barracks', age: 2, cost: { f: 120 }, time: 26, ic: 'men', d: 'Infantry, and your Captain, walk 10% faster.', fx: [{ u: 'inf', k: 'spd', x: 1.1 }] },
    pikes: { n: 'Long pikes', at: 'barracks', age: 3, cost: { f: 140, w: 140 }, time: 32, ic: 'sword', d: 'Spearmen deal 8 more damage to cavalry.', fx: [{ u: 'spearman', vs: 'cav', a: 8 }] },
    muster: { n: 'Muster rolls', at: 'barracks', age: 3, cost: { f: 200, g: 100 }, time: 34, ic: 'scroll', d: 'Infantry, archers and cavalry are trained 20% faster.', fx: ['inf', 'arc', 'cav'].map(u => ({ u, k: 'time', x: .8 })) },
    veterans: { n: 'Veteran infantry', at: 'barracks', age: 3, cost: { f: 200, g: 80 }, time: 34, ic: 'shield', d: 'Footmen and spearmen gain 20 health and 2 attack.', fx: ['footman', 'spearman'].flatMap(u => [{ u, k: 'hp', a: 20 }, { u, k: 'atk', a: 2 }]) },
    longbows: { n: 'Longbows', at: 'range', age: 3, cost: { w: 150, g: 120 }, time: 34, ic: 'bow', d: 'Archers gain 10 health, 1 attack and range.', fx: [{ u: 'archer', k: 'hp', a: 10 }, { u: 'archer', k: 'atk', a: 1 }, { u: 'archer', k: 'rng', a: 1 }] },
    javelins: { n: 'Barbed javelins', at: 'range', age: 3, cost: { f: 130, w: 130 }, time: 32, ic: 'bow', d: 'Skirmishers gain 8 health, 1 attack and half a tile of range.', fx: [{ u: 'skirmisher', k: 'hp', a: 8 }, { u: 'skirmisher', k: 'atk', a: 1 }, { u: 'skirmisher', k: 'rng', a: .5 }] },
    horseshoes: { n: 'Iron horseshoes', at: 'stable', age: 2, cost: { f: 130, g: 40 }, time: 28, ic: 'horse', d: 'Cavalry ride 10% faster.', fx: [{ u: 'cav', k: 'spd', x: 1.1 }] },
    outriders: { n: 'Outriders', at: 'stable', age: 3, cost: { f: 180, g: 60 }, time: 32, ic: 'horse', d: 'Scout riders gain 25 health and 3 attack.', fx: [{ u: 'scout', k: 'hp', a: 25 }, { u: 'scout', k: 'atk', a: 3 }] },
    destriers: { n: 'Destriers', at: 'stable', age: 4, cost: { f: 300, g: 200 }, time: 42, ic: 'horse', d: 'Knights gain 35 health and 3 attack.', fx: [{ u: 'knight', k: 'hp', a: 35 }, { u: 'knight', k: 'atk', a: 3 }] },
    frames: { n: 'Iron-shod frames', at: 'siege', age: 3, cost: { w: 200, g: 100 }, time: 36, ic: 'shield', d: 'Rams, catapults and cannon have 30% more health.', fx: [{ u: 'siege', k: 'hp', x: 1.3 }] },
    counterweights: { n: 'Counterweights', at: 'siege', age: 4, cost: { w: 250, g: 200 }, time: 42, ic: 'tower', d: 'Catapults reach 1 tile further and deal 20 more damage to buildings.', fx: [{ u: 'catapult', k: 'rng', a: 1 }, { u: 'catapult', vs: 'bld', a: 20 }] },
    remedies: { n: 'Field remedies', at: 'chapel', age: 3, cost: { f: 120, g: 120 }, time: 32, ic: 'heal', d: 'Healers mend wounds 50% faster and gain 10 health.', fx: [{ u: 'healer', k: 'heal', x: 1.5 }, { u: 'healer', k: 'hp', a: 10 }] },
    armoury: { n: 'Royal armoury', at: 'castle', age: 4, cost: { f: 300, g: 250 }, time: 44, ic: 'crown', d: 'Royal guards gain 20 health, 3 attack and 1 armour.', fx: [{ u: 'guard', k: 'hp', a: 20 }, { u: 'guard', k: 'atk', a: 3 }, { u: 'guard', k: 'ma', a: 1 }, { u: 'guard', k: 'pa', a: 1 }] },
    surveying: { n: 'Surveying', at: 'university', age: 4, cost: { w: 200, g: 100 }, time: 36, ic: 'road', d: 'Everything is built and repaired 25% faster.', fx: [{ build: 1.25 }] },
    inoculation: { n: 'Inoculation', at: 'university', age: 5, cost: { f: 350, g: 250 }, time: 46, ic: 'heal', d: 'Villagers, infantry, archers and cavalry have 10% more health.', fx: ['vil', 'inf', 'arc', 'cav'].map(u => ({ u, k: 'hp', x: 1.1 })) },
    ballistics: { n: 'Ballistics', at: 'university', age: 5, cost: { w: 300, g: 300 }, time: 46, ic: 'flask', d: 'Catapults and cannon reach 1 tile further. Towers, castles and bastions gain damage and range.', fx: [{ u: 'siege', k: 'rng', a: 1, has: 'min' }, { shot: 1 }, { shot: 1 }] },
    schooling: { n: 'Village schools', at: 'university', age: 4, cost: { f: 300, g: 100 }, time: 36, ic: 'men', d: 'New villagers are trained 25% faster, and every villager carries 4 more.', fx: [{ u: 'villager', k: 'time', x: .75 }, { carry: 4 }] },
    almanacs: { n: 'Almanacs', at: 'university', age: 4, cost: { w: 250, g: 100 }, time: 36, ic: 'leaf', d: 'Farmers know when to sow. Food is gathered 10% faster and farms last longer.', fx: [{ g: 'f', x: 1.1 }, { farm: 160 }] },
    optics: { n: 'Optics', at: 'university', age: 4, cost: { f: 150, g: 200 }, time: 36, ic: 'light', d: 'With ground lenses, all your people and buildings see a quarter further.', fx: ['vil', 'inf', 'arc', 'cav', 'siege', 'healer', 'trade'].map(u => ({ u, k: 'los', x: 1.25 })).concat({ b: 'los', x: 1.25 }) },
    lectures: { n: 'Public lectures', at: 'university', age: 4, peace: 1, cost: { f: 400, g: 200 }, time: 40, ic: 'book', d: 'Anyone may come and listen. Brings 5 more knowledge every minute.', fx: [{ know: 5 }] },
    measures: { n: 'Standard measures', at: 'university', age: 5, cost: { w: 200, g: 250 }, time: 42, ic: 'g', d: 'The same pound and yard for everyone. At the market you pay less when you buy and get more when you sell.', fx: [{ fair: .1 }] },
    cleanwater: { n: 'Clean water', at: 'university', age: 5, cost: { f: 600, s: 200 }, time: 50, ic: 'pot', d: 'Wells and drains keep a large town healthy. There is room for 10 more people, and the most you can ever have rises by 10 too.', fx: [{ pop: 10 }] },
    languages: { n: 'Modern languages', at: 'university', age: 5, peace: 1, req: 'lectures', cost: { f: 500, g: 250 }, time: 46, ic: 'hands', d: 'Friendships grow 25% faster and trade routes bring 15% more gold.', fx: [{ warm: 1.25 }, { trade: 1.15 }] },
    irontools: { n: 'Cast-iron tools', at: 'foundry', age: 4, cost: { w: 200, g: 150 }, time: 36, ic: 'pick', d: 'Everything is gathered 8% faster.', fx: ['f', 'w', 'g', 's'].map(g => ({ g, x: 1.08 })) },
    grapeshot: { n: 'Grapeshot', at: 'foundry', age: 5, cost: { w: 250, g: 300 }, time: 46, ic: 'cannon', d: 'Cannon hit a wider area and deal 8 more damage.', fx: [{ u: 'cannon', k: 'area', a: .4 }, { u: 'cannon', k: 'atk', a: 8 }] },
    flintlocks: { n: 'Flintlocks', at: 'barracks', age: 5, cost: { f: 250, g: 250 }, time: 42, ic: 'musket', d: 'Musketeers and dragoons load 20% faster.', fx: [{ u: 'gun', k: 'cd', x: .8 }] },
    bayonets: { n: 'Bayonets', at: 'barracks', age: 5, cost: { f: 250, g: 150 }, time: 40, ic: 'sword', d: 'Musketeers gain 12 health and deal 8 more damage to cavalry.', fx: [{ u: 'musketeer', k: 'hp', a: 12 }, { u: 'musketeer', vs: 'cav', a: 8 }] },
    rifling: { n: 'Rifled barrels', at: 'smithy', age: 5, cost: { w: 250, g: 300 }, time: 46, ic: 'musket', d: 'Musketeers and dragoons deal 3 more damage and reach 1 tile further.', fx: [{ u: 'gun', k: 'atk', a: 3 }, { u: 'gun', k: 'rng', a: 1 }] },
    masonry: { n: 'Masonry', at: 'castle', age: 3, cost: { f: 150, s: 150 }, time: 34, ic: 'tower', d: 'All buildings have 25% more health.', fx: [{ b: 'hp', x: 1.25 }] },
    // The Age of Steam. war: of no use in a peaceful game, so it is not offered there.
    steamsaws: { n: 'Steam sawmill', at: 'lumber', age: 6, req: 'watersaws', cost: { f: 400, g: 200 }, time: 46, ic: 'gear', d: 'Wood is cut another 20% faster.', fx: [{ g: 'w', x: 1.2 }] },
    threshing: { n: 'Threshing machines', at: 'mill', age: 6, req: 'seeddrill', cost: { w: 400, g: 200 }, time: 46, ic: 'grain', d: 'Food is gathered another 15% faster and farms last longer.', fx: [{ g: 'f', x: 1.15 }, { farm: 200 }] },
    hoists: { n: 'Steam hoists', at: 'mine', age: 6, req: 'pumps', cost: { f: 400, w: 300 }, time: 46, ic: 'pick', d: 'Gold and stone are mined another 20% faster.', fx: [{ g: 'g', x: 1.2 }, { g: 's', x: 1.2 }] },
    express: { n: 'Express engines', at: 'station', age: 6, cost: { w: 300, g: 250 }, time: 44, ic: 'gear', d: 'Trains run 30% faster.', fx: [{ u: 'train', k: 'spd', x: 1.3 }] },
    armoured: { n: 'Armoured trains', at: 'station', age: 6, war: 1, cost: { w: 250, g: 350 }, time: 48, ic: 'shield', d: 'Trains have 220 more health and shoot at enemies beside the line.', fx: [{ u: 'train', k: 'hp', a: 220 }, { u: 'train', k: 'atk', a: 12 }] },
    assembly: { n: 'The assembly line', at: 'factory', age: 6, cost: { f: 300, g: 350 }, time: 46, ic: 'men', d: 'Factories fill crates 50% faster.', fx: [{ crate: 1.5 }] },
    plating: { n: 'Steel plating', at: 'factory', age: 6, war: 1, cost: { w: 300, g: 350 }, time: 48, ic: 'armor', d: 'Landships have 30% more health.', fx: [{ u: 'landship', k: 'hp', x: 1.3 }] },
    smokeless: { n: 'Smokeless powder', at: 'barracks', age: 6, war: 1, req: 'flintlocks', cost: { f: 350, g: 350 }, time: 48, ic: 'musket', d: 'Musketeers, dragoons and repeating guns deal 3 more damage.', fx: [{ u: 'gun', k: 'atk', a: 3 }] },
  };

  const PEOPLES = {
    thornwick: { n: 'Thornwick', d: 'Forest folk. Wood comes in 15% faster and archers shoot further.', fx: [{ g: 'w', x: 1.15 }, { u: 'archer', k: 'rng', a: .5 }] },
    sunmere: { n: 'Sunmere', d: 'River farmers. Food comes in 15% faster and farms last longer.', fx: [{ g: 'f', x: 1.15 }, { farm: 100 }] },
    karhold: { n: 'Karhold', d: 'Mountain masons. Buildings are 20% tougher and mining is 15% faster.', fx: [{ b: 'hp', x: 1.2 }, { g: 'g', x: 1.15 }, { g: 's', x: 1.15 }] },
    eshar: { n: 'Eshar', d: 'Riders of the plain. Cavalry has 15% more health and trains faster.', fx: [{ u: 'cav', k: 'hp', x: 1.15 }, { u: 'cav', k: 'time', x: .8 }] },
  };

  // Palettes: base ground, second ground, shore, water deep/shallow.
  const MAPS = {
    green: { n: 'Greenmarch', d: 'Meadows, lakes and scattered woods', water: .30, forest: .60, trees: ['oak', 'oak', 'pine'], pal: { a: [104, 138, 62], b: [139, 152, 78], c: [150, 128, 84], sand: [205, 183, 128], w1: [63, 132, 150], w2: [30, 82, 112] } },
    amber: { n: 'Amberwood', d: 'Dense autumn forest, tight passes', water: .25, forest: .53, trees: ['autumn', 'autumn2', 'oak'], pal: { a: [141, 128, 62], b: [168, 134, 70], c: [128, 100, 66], sand: [196, 170, 120], w1: [74, 122, 132], w2: [38, 74, 92] } },
    dune: { n: 'Dunesea', d: 'Open desert, wood is scarce', water: .27, forest: .68, trees: ['palm', 'palm', 'scrub'], pal: { a: [214, 180, 118], b: [201, 160, 98], c: [178, 134, 84], sand: [226, 200, 144], w1: [58, 156, 160], w2: [24, 104, 124] } },
    frost: { n: 'Frostfell', d: 'Snowfields and pine forest', water: .29, forest: .57, trees: ['snowpine', 'snowpine', 'pine'], pal: { a: [222, 230, 236], b: [200, 212, 220], c: [160, 160, 148], sand: [186, 190, 184], w1: [104, 152, 176], w2: [48, 92, 126] } },
  };
  const SIZES = { small: { n: 'Small', w: 72 }, medium: { n: 'Medium', w: 96 }, large: { n: 'Large', w: 120 } };
  // calm: seconds a rival waits for you to reach the Village Age before it attacks; raids: how many first attacks are small and go home again
  const LEVELS = {
    easy: { n: 'Easy', rate: .75, vils: 22, first: 960, wave: 5, think: 40, army: 20, calm: 1500, raids: 3 },
    normal: { n: 'Normal', rate: 1, vils: 34, first: 540, wave: 9, think: 24, army: 40 },
    hard: { n: 'Hard', rate: 1.1, vils: 46, first: 400, wave: 12, think: 14, army: 60 },
    brutal: { n: 'Brutal', rate: 1.35, vils: 52, first: 330, wave: 14, think: 10, army: 70 },
  };
  const NODES = {
    tree: { n: 'Tree', r: 'w', amt: 100, rate: .52 },
    gold: { n: 'Gold vein', r: 'g', amt: 700, rate: .46 },
    stone: { n: 'Stone outcrop', r: 's', amt: 400, rate: .43 },
    berries: { n: 'Berry bush', r: 'f', amt: 130, rate: .6 },
    sheep: { n: 'Sheep', r: 'f', amt: 100, rate: .72, animal: 1 },
    deer: { n: 'Deer', r: 'f', amt: 140, rate: .72, animal: 1 },
  };
  // Captain's abilities. cd in seconds, lv = level that unlocks it.
  const SPELLS = {
    cry: { n: 'War cry', lv: 1, cd: 45, r: 5.5, d: 'Your soldiers nearby hit 40% harder and move 25% faster for 12 seconds.' },
    strike: { n: 'Earthbreaker', lv: 2, cd: 30, r: 2.8, d: 'Slams the ground: heavy damage to enemies around the Captain, who are stunned for 2 seconds.' },
    light: { n: 'Hearthlight', lv: 3, cd: 50, r: 5.5, d: 'Heals the Captain and everyone friendly nearby.' },
  };
  const HERO_XP = [0, 0, 60, 160, 320, 560], HERO_BACK = 60; // xp needed for each level (max 5), seconds until a fallen Captain returns
  // Places worth leaving town for.
  const SITES = {
    chest: { n: 'Lost treasure', d: 'Walk a soldier or the Captain up to it to claim the riches.' },
    camp: { n: 'Bandit camp', d: 'Defeat the bandits to take their hoard.' },
    ruin: { n: 'Ancient ruin', d: 'Only your Captain can explore it. Nobody knows what waits inside.' },
    shrine: { n: 'Hearth shrine', d: 'Hold it with soldiers to claim it. Its keeper earns a steady flow of gold.' },
  };
  const FARM_RATE = .5, POP_MAX = 120, WONDER_TIME = 240;

  // Keepsakes the Captain can win between campaign missions, one of each pair.
  const PERKS = {
    cloak: { n: 'Wolfskin cloak', d: 'The Captain has 60 more health.', fx: { hp: 60 }, ic: 'armor' },
    blade: { n: 'Sword of the hollow', d: 'The Captain hits for 5 more damage.', fx: { atk: 5 }, ic: 'sword' },
    horn: { n: 'Garrick’s horn', d: 'War cry lasts 20 seconds instead of 12.', ic: 'cry' },
    boots: { n: 'Road boots', d: 'The Captain walks and runs a quarter faster.', fx: { spd: .4 }, ic: 'cart' },
    hammer: { n: 'Hammer of the pass', d: 'Earthbreaker stuns for four seconds instead of two.', ic: 'strike' },
    lantern: { n: 'Ysolde’s lantern', d: 'Hearthlight heals 60% more.', ic: 'light' },
    purse: { n: 'War chest', d: 'Later missions start with 300 more of everything.', ic: 'g' },
    company: { n: 'Sworn company', d: 'Three Royal guards march with you in later missions.', ic: 'men' },
    plate: { n: 'Castle plate', d: 'The Captain has 3 more armour against everything.', fx: { ma: 3, pa: 3 }, ic: 'armor' },
    oath: { n: 'Hearth oath', d: 'A fallen Captain returns in 25 seconds instead of 60.', ic: 'light' },
  };
  // Lasting thanks from neighbour stories (js/stories.js), kept in player.boons. fx work like those of discoveries.
  const STORY_XP = 20; // experience for the Captain on reaching the place in a story
  const BOONS = {
    seeds: { n: 'Old hill seeds', ic: 'grain', d: 'Food is gathered 8% faster.', fx: [{ g: 'f', x: 1.08 }] },
    masons: { n: 'The masons’ guild', ic: 'tower', d: 'Everything is built 12% faster.', fx: [{ build: 1.12 }] },
    dyes: { n: 'Thunder-plum cloth', ic: 'cart', d: 'Trade routes bring 12% more gold.', fx: [{ trade: 1.12 }] },
    miners: { n: 'The shouting foreman', ic: 'pick', d: 'Gold and stone are mined 10% faster.', fx: [{ g: 'g', x: 1.1 }, { g: 's', x: 1.1 }] },
    teachers: { n: 'A second teacher', ic: 'book', d: 'Two more knowledge every minute.', fx: [{ know: 2 }] },
    beacon: { n: 'The light on the hill', ic: 'light', d: 'Traders travel 12% faster.', fx: [{ u: 'trader', k: 'spd', x: 1.12 }] },
    school: { n: 'One school for two towns', ic: 'scroll', d: 'Knowledge comes in 10% faster.', fx: [{ knowx: 1.1 }] },
  };
  // Places that belong to a story.
  Object.assign(SITES, {
    caravan: { n: 'Broken wagon', d: 'Your neighbour’s lost wagon. Send your Captain here.' },
    fold: { n: 'Stray flock', d: 'Your neighbour’s sheep, enjoying themselves. Send your Captain here.' },
    outcrop: { n: 'Strange stones', d: 'They are purple right through. Send your Captain here.' },
    stone: { n: 'Old border stone', d: 'Two names are carved under the moss.' },
    mine: { n: 'Flooded mine', d: 'Send villagers here to dig a drain.' },
    beacon: { n: 'Beacon', d: 'A light on the hill between two towns.' },
    bridge: { n: 'Bridge', d: 'Built together by two towns.' },
  });

  /* Browsers round sin, cos, atan2 and hypot differently in the last digit. Two people in one world need every
     digit the same, so the simulation uses these, built only from exact operations. */
  const PI = Math.PI, hyp = (x, y) => Math.sqrt(x * x + y * y);
  const sin = x => { x -= Math.round(x / (2 * PI)) * 2 * PI; if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x; const q = x * x; return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156 * (1 - q / 210))))))); };
  const cos = x => sin(x + PI / 2);
  const atan = z => { z = z / (1 + Math.sqrt(1 + z * z)); z = z / (1 + Math.sqrt(1 + z * z)); const q = z * z; return 4 * z * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q * (1 / 11 - q * (1 / 13 - q / 15))))))); };
  const atan2 = (y, x) => { if (!x && !y) return 0; if (Math.abs(x) >= Math.abs(y)) { const a = atan(y / x); return x > 0 ? a : y >= 0 ? a + PI : a - PI; } return (y > 0 ? PI / 2 : -PI / 2) - atan(x / y); };
  const EXACT = { hyp, sin, cos, atan2 };

  const DATA = { EXACT, LANDSCAPE, RES, RES_NAME, CHEAT, COLORS, COLOR_NAME, AGES, UNITS, BUILDINGS, BUILD_MENU, WALL_MENU, TECHS, PEOPLES, MAPS, SIZES, LEVELS, NODES, SPELLS, HERO_XP, HERO_BACK, PERKS, SITES, BOONS, STORY_XP, DISC, BOOKS, SCHOLAR, SCHOLARS_MAX, BOOK_FAME, CHARMS, HOMES, HOME_KEEP, ROAD, FRIENDSHIP, COUNCIL, RAIL, FACTORY, DOCK, FAIR, STEAM_MENU, CITY_MENU, FINE_MENU, SHOW, PROJECTS, PROJECT_REACH, PROJECT_FAME, PROJECT_MENU, FEAST, VOYAGE, CRATES, CREW, LANDS, FINDS, FARM_RATE, POP_MAX, WONDER_TIME };
  if (typeof module !== 'undefined') module.exports = DATA; else root.DATA = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
