# Adding and changing things

Recipes, each with the places that are easy to miss. Names in `code` can be searched for. Most omissions do not cause an error: the game falls back to other art or simply hides a button, and the tests still pass. So follow the whole list, then look at the result in the page.

## A unit

1. `UNITS` in `js/data.js`. The class list `cls` decides which upgrades, bonuses and sounds apply (`inf`, `arc`, `cav`, `siege`, `spear`, `gun`, and so on). Optional fields: `min` (shortest range), `area` (splash), `only: 'b'` (attacks buildings only), `shell` (projectile), `heal`, `trade`.
2. Its building's `trains` list in `BUILDINGS`. The button and its key follow by themselves. The first upgrade button starts at the sixth slot, so train at most five units per building.
3. Art in `js/art-units.js`: a drawing function, then `get()` picks it. People on foot go in `FOOT`; anything not named in `get()` is drawn as a **rider**. Check `corpseParts` too. If the unit is a new kind of rider or engine, add it to `isCav` or `isSiege` in `js/view.js`.
4. A new projectile needs a speed in `SPEED` (`js/sim.js`), drawing in `drawProj` (`js/view.js`) and a sound in `handle` (`js/audio.js`).
5. Rivals: the AI trains only what the `mix` of its style in `STYLE`, or `mixFor`, gives a weight to (`js/ai.js`). A unit with no weight is **never trained**.
6. Experience for defeating it: `killU` in `js/sim.js` has a short list of strong units. `XP` in `js/guide.js` repeats the amounts.
7. Guide: the page is made from the data, but check the search words in `unitPage` and mention the unit where a reader would look for it.

## A building

1. `BUILDINGS` in `js/data.js`. `sz` is its side in tiles, `drop` the resources it accepts, `gar` how many fit inside, `pop` the room it gives.
2. A menu page: `BUILD_MENU`, `WALL_MENU` (the Defence tab) or `CITY_MENU` (the Town tab, peaceful games only; one slot is left). A page has **15 slots** and `BUILD_MENU` is full, so a sixteenth entry would never be seen.
3. Art in `js/art-buildings.js`: a function in `B`, an entry in `META` (height, masses for the scaffolding, smoke, flags, shadow), and `MIN_AGE`. Without `META` it is drawn as a **house**. Give it a look for every age it can stand in. Lit windows and snowy roofs come by themselves if you use the shared helpers for windows, lamps and roofs; check with `sky=night` and `sky=snow` on the sheet ([TESTING.md](TESTING.md)).
4. `USES` in `js/guide.js`: a sentence or two on what it is for.
5. Rivals build only what `js/ai.js` names: `HANDS` (how many builders), `military`, `civics` or the `order` of a style.
6. Advancing needs two different buildings of the present age. If yours should not count, exclude it in `ageReq` (`js/sim.js`) **and** `COUNTS` (`js/guide.js`).
7. For peaceful games only: `disc` (the discovery that opens it), and perhaps `charm` (what homes like about it, from `CHARMS`) and `marvel: 1` with `fx` for a wonder. Knowledge comes from `sources`, and renown from `fameRate`, in `js/peace.js`.

## A larger home, or a comfort

- **Another step for homes:** an entry in `HOMES` in `data.js`, whose `goods` name the building behind each good. Then a sprite with its `META`, `MIN_AGE` and `SZ` in `art-buildings.js`, its name in `HOME` (`view.js`), and the loop over steps in `run` (`homes.js`). The realm window, the house panel and the guide pages `homes` and `houses` name the steps.
- **Another comfort:** `CHARMS` in `data.js` and `charm` on the building. A manor needs four, so more kinds make manors easier.
- Play it with `node test/peace.js 5 medium 2` and look at "homes grown".

## A great project, or a stage of one

1. **The building:** an entry in `BUILDINGS` in `data.js` with `project: 1`, `disc` and `charm` (that of the first stage), and its name in `PROJECT_MENU`. `shore: 1` makes it stand beside open water.
2. **Its stages** in `PROJECTS` in `data.js`. Every stage should change something the player can see and something they can use. A stage can bring a `charm`, `fx` and `pop`; the panel, the guide tables and the win count follow by themselves. The hint in `d` has to say what `fx` does.
3. **Art** in `art-buildings.js`: one function that takes the stage, and sprites named with the stage number (`harbour1` to `harbour4`), each with its `META`; its name in `PROJECT`, and its size in `SZ` when it is not 6. While `bare` is on, draw only the new part unfinished. The code around `artOf` counts on four stages.
4. **Words:** `USES` in `guide.js`. Its drawing extras, such as the harbour's boats, are in the "life around the great projects" part of `view.js`.
5. `node test/peace.js 5 medium 2`, then the same with `NOWORKS=1`, shows how much food it takes and when stages are finished.

## A fine place (bought with gold)

1. An entry beside the others in `BUILDINGS` in `data.js`: a cost of gold only, `fine` (renown a minute), `more` (how much dearer each further one gets), `disc`, `charm`, and perhaps `works` for an effect that counts once. Its name in `FINE_MENU`, which has room for 15, and in `opens` and the words of its discovery.
2. Never let one bring gold, or trade income: they exist to use it up.
3. Art beside the others in `art-buildings.js`, with `META` and `MIN_AGE`. Anything with `walk: 1` has to lie flat, because people are drawn on top of it.
4. Its first page in the story: `FIRST` in `saga.js`. The guide's page `fine` follows by itself, but the number nine is written out in the guide, the README and `docs/DECISIONS.md`.
5. `node test/peace.js 5 medium 2`, then the same with `NOFINE=1`, shows how much gold it takes.

## An upgrade

1. `TECHS` in `js/data.js`: `at` is the building, `req` an earlier upgrade, `ic` an icon from `I` in `js/ui.js` (a missing one shows a shield). `peace: 1` keeps it out of conquest games.
2. Effects in `fx`, read by `us`, `bs`, `eco`, `hands`, `cap` and `farmFood` in `js/sim.js`:

   | Effect | Meaning |
   |---|---|
   | `{ u, k, a }` or `{ u, k, x }` | Add to, or multiply, stat `k` of a unit type or class. Additions come first. `has` limits it to units with that field |
   | `{ u, vs, a }` | Extra damage against a class |
   | `{ g, x }` | Gathering speed for a resource |
   | `{ b, x }` | Multiply a building stat |
   | `{ shot: 1 }` | One damage and half a tile of range for buildings that shoot |
   | `{ carry }`, `{ farm }`, `{ build }` | Load a villager carries, food in a farm, building speed |
   | `{ know }`, `{ knowx }`, `{ trade }`, `{ warm }` | Peaceful games: knowledge a minute, knowledge, trade income, friendship |
   | `{ fair }`, `{ pop }` | Taken off the market's fee both when buying and selling; room for more people, which also raises the limit of `POP_MAX` |

   Peoples, discoveries, books and wonders use the same effects.
3. Rivals: `TECH_ORDER` for everyone, or `WAR_TECHS` for rivals above Easy in ordinary conquest games.
4. Count the buttons. A building's upgrades share its 15 slots with what it trains and its own orders.

## An age

Rare, but the fifth and sixth ages touched: `AGES` and the `ageN` upgrade in `data.js`; the arrays indexed by age in `ai.js` (`BASE`, `SOFT`, `ageVils`, `vilGoal`); wall, roof and clothing art; the clamps `min(5, …)` in both art files (the sixth age still uses the walls, roofs and clothes of the fifth); the discovery tree in `ui.js`; and the guide's Ages pages. Campaign rivals stop at the fourth age on purpose, and Easy rivals in conquest at the fifth (`ageUp`). A discovery of the last age has to come before `golden`, whose tier is always one more than the last age. A building that is free to everybody in a war but waits for a discovery in peace has `idea`, not `disc`.

## A discovery or a book (peaceful games)

- **Discovery:** `DISC` in `data.js`. `tier` is the age it needs, `row` its height in the tree, `need` what comes first. Name anything it unlocks in `opens`, and put the discovery's id in that building's `disc`. If it belongs before the end, add it to what `golden` needs. Then open the tree (`K`) and check that lines and boxes do not overlap.
- **Book:** `BOOKS` in `data.js`. `work` is seconds for one scholar. The library page shows them from the sixth slot on.
- `test/view/play-peace.js` and `test/sim.test.js` name some discoveries, so update them if you rename or move those.

## A neighbour's story (peaceful games)

1. An entry in `ALL` in `js/stories.js`. The comment above it lists every field; copy the closest existing story. Every opening ends with `OFF`, so that the person can say Not now.
2. Keep to what the other stories do: nothing is ever lost by waiting, an answer never costs a whole step of friendship, and every answer brings something or leads somewhere.
3. A job at a new kind of place: `SITES` in `data.js`, a drawing in `SITE` and `SITE_SZ` (`art-buildings.js`), its size in `SITE_R` (`view.js`).
4. A lasting reward: `BOONS` in `data.js`, with the effects of upgrades. The guide and the realm window list it by themselves.
5. `node test/stories.js` plays every answer to its end, and `node test/peace.js 5 medium 2` shows when it turns up in a whole game.

The rules, orders and events are under "Neighbour stories" in [CONTRACT.md](../CONTRACT.md).

## A land, something at sea, a find (great voyages)

- **Something at sea:** an entry in `SEA` in `js/voyages.js`. `sea` is the nearest and furthest sea where it can happen, `sc` a scene in `SCENES` (`js/art-voyages.js`). Give it at least one answer that needs neither crew nor crates, and let every answer bring something.
- **A land:** `LANDS` in `data.js` (its place on the chart, how far it is, what has to be charted first, two finds), its words in `LAND`, a scene with its id in `SCENES` and a small picture in `ISLE`. The number nine is written out in the README, in the goal in `peace.js` and in `docs/DECISIONS.md`.
- **A find:** `FINDS` in `data.js`, with the effects of upgrades in `fx`, and a drawing in `THINGS`. Animals need a pace in `SLOW` (`js/folk.js`). The guide lists it by itself.
- `node test/voyages.js` plays every answer. Look at the pictures in `test/voyages/sheet.html`.

## A moment in the story of the town

1. `HEAR` in `js/saga.js` turns an event into a moment: return `[person, kind, ...facts]`, with whole numbers, ids or short names, or null. The event has to exist already (see "An event" below).
2. `TELL` has the words for the kind: `{ h, x, pic }` for a page or `{ note }` for a line of small news. The comment above it lists the fields. Give two or three versions with `c.pick`, keep to one to three warm sentences, and write as the townspeople ("we").
3. If it can happen again and again, add the kind to `SMALL`, so that a very long story stops collecting it.
4. `node test/saga.js` fails when a kind is never tried or its words have a gap. Add the event to its list of samples.

A new building or wonder needs nothing: it is written down by itself. For words of its own on the first one, add it to `FIRST`.

## A map, a people, a level of difficulty

- **Map:** `MAPS` in `data.js`, `THEME` in `mapgen.js`, and the tables keyed by map in `art-terrain.js` and `mapArt` in `ui.js`. For its light, seasons and weather: `HOME`, `NIGHT`, `LOOK` and `ODDS` in `sky.js`. Add it to the list in `test/world/mapgen.test.js`, which checks fair starts.
- **People:** `PEOPLES` in `data.js`, a crest in `CREST` (`ui.js`), and a leaning in `LEAN` (`ai.js`).
- **Difficulty:** `LEVELS` in `data.js`. `calm` and `raids` make Easy gentle. Last stand and the campaign have scales of their own (`this.wave.k` in `sim.js`, `SCALE` in `campaign.js`).

## A campaign mission

An entry in `MISSIONS` in `js/campaign.js`: `setup(s)` builds the scene, `goals` are data with small functions, `run(s)` is called once a second, and `ended` and `lost` decide the result. Copy the closest existing mission.

- Keep the mission's own state in `s.mission.v`, as plain JSON, so that saves carry it. Use `once` for things that happen once.
- `%` in a hint becomes "right-click" or "tap".
- Then: `node test/sim.test.js campaign`, and the bot in `test/campaign.js` at all three levels. The bot has its own list of missions where it leads an army.
- The number six is written out in the README, the title screen and the guide.

## An order

A `case` in `cmd` (`js/sim.js`), or in `js/peace.js` for peaceful games. Check everything before changing anything, return `true` or a sentence such as "Not enough wood", and never trust ids: they can belong to someone else or be gone. Add a button in `build` (`js/ui.js`) that calls `GAME.cmd`, and a line in CONTRACT.md. In a shared world a refusal arrives later as a message, so do not rely on the return value there.

If the order can last, `unit()` needs a `case` for it, and `give`, `next` and `resume` handle the queue. Add a check to `test/sim.test.js`, and use the order in `test/net.js` if people can give it in a shared world.

## An event

`this.emit('name', { x, y, p, … })` in the sim, then whichever of these should react: `onEvent` in `view.js`, `UI.event` in `ui.js`, `handle` in `audio.js` (or `SOFT` in `main.js`, to borrow an existing sound). Unknown events are ignored. If it is news for one person, add it to the list at the top of `UI.event`, so that a friend does not see it.

## A screen or a message

- Windows are made with `openDialog(kind, html)` in `ui.js`. Buttons with `data-a` go through `act`. Decide what Escape does for your kind of window in `UI.key`. A map tool that stays on, like drawing roads, is a `VIEW.mode`: handle mouse and touch in `view.js`, and give it a Cancel button.
- `UI.update` runs about ten times a second. Change only what differs (the `set` helper does this) and never rebuild a button under the pointer.
- Text from a person, such as a friend's name, goes through `esc`.
- Every control needs an accessible name, a tooltip through `tipOn`, and a form that works by touch. Phone layouts are in the media queries of `style.css`; 820 pixels wide is the main limit.
- Peaceful, conquest and two-player games have different menus (`pauseMenu` and `netMenu`).

## The guide

Pages in `PAGES` are written by hand; pages for units, buildings, upgrades and discoveries come from the data. In the text, `[[id|words]]` is a link, `{rc}` becomes "right-click" or "tap", and numbers should come from `DATA`, not be typed. `k` holds the words people might search for. `live` names a block in `guideNow` (`ui.js`) that shows the present game. When a question should find a page, add it to `ASK` in `test/guide.js`.

## Windows and panels

- `openDialog(kind, html, cls)` adds the cross. If a new kind of window should go somewhere other than the menu when it closes, say so in `leave`. If it needs an answer, add it to the kinds without a cross.
- Colours, edges and keys come from `--panel`, `--edge`, `--key` and `--key-edge` at the top of `style.css`. Use `--body` for text and headings; `--title` is for great moments.
- A new step of the adviser needs a line in `MORE` (its guide page) and, if something can be pointed at, in `SHOW`.
