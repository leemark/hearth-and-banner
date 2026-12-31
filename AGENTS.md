# Working on Hearth & Banner

Start here if you are an agent, or a person, about to change this game. It is a real-time strategy game for the browser in the spirit of the 1990s classics, with original art, names and sound, all made in code. It is live at https://leemark.github.io/hearth-and-banner/.

| Read | When |
|---|---|
| [README.md](README.md) | What the game is, from the player's side: controls, modes, ways to win |
| [CONTRACT.md](CONTRACT.md) | How the files fit together: fields, orders, events and the functions each file offers. Read the parts you touch |
| [docs/ADDING.md](docs/ADDING.md) | Before adding or changing a unit, building, upgrade, discovery, map, mission, order, event or screen |
| [docs/TESTING.md](docs/TESTING.md) | Before running tests, and for driving the real page in a browser |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Before changing balance, modes or direction: what was decided and why, and what is still open |
| `js/data.js` | Always. Every cost, time and effect is there, and it is the quickest way to learn the game |

Start from the newest `main`: several agents have worked here at the same time, and an old copy is soon behind. For why something was built the way it was, read the description of its pull request on GitHub. The numbers are in [docs/DECISIONS.md](docs/DECISIONS.md).

## The code in one minute

- **No build step and no dependencies.** Plain `<script>` files, loaded in order by `index.html`. The game must keep working when someone double-clicks `index.html`, so no ES modules and no `fetch` of local files. Fonts and, for two-player games, PeerJS come from the web when needed.
- **Rules are separate from the screen.** `data`, `mapgen`, `sim`, `ai`, `peace`, `council`, `homes`, `projects`, `stories`, `voyages`, `rails`, `campaign`, `saga`, `sky`, `guide` and `front` never touch the DOM and also run in Node. `view`, `folk`, `ui`, `council-ui`, `audio`, `net`, `book`, `main`, `sky-art` and the `art-*` files are for the browser (`net.js` also loads in Node for its test).
- **One direction of flow.** The screen gives orders through `GAME.cmd(o)`, which reaches `sim.cmd(player, o)`. The sim answers with `true` or a sentence for the player. The sim reports what happened by pushing events to `sim.ev`; `main.js` hands them to the view, the interface and the sound.
- **20 steps a second.** `sim.step()` advances the world by 0.05 seconds. Times in `data.js` are seconds; times stored in the sim are usually ticks.

Quick look around without a browser:

```sh
node -e "const S=require('./js/sim.js');const s=new S.Sim({map:'green',size:'small',seed:1,mode:'peace',players:[{},{level:'normal'}]});for(let i=0;i<1200;i++)s.step();console.log(s.players[1].res,s.units.length)"
```

## Rules that are easy to break

1. **The simulation must repeat exactly.** Two-player games run the same sim in both browsers. In code that runs during play (`sim`, `ai`, `peace`, `council`, `homes`, `projects`, `stories`, `voyages`, `rails`, and what `saga` writes) use `sim.rand()` and `DATA.EXACT`, never `Math.random`, `Math.sin/cos/atan2/hypot`, `Date`, or who is looking (`sim.me`). `folk.js` and `sky-art.js` may be random because they only draw; they must never change the sim. The hour, season and weather are worked out from `sim.tick` and `sim.seed` in `sky.js`, and no rule may depend on them. The story of the town (`sim.saga`) is a record: the sim writes it, and no rule may read it.
2. **Clear the cache of worked-out stats.** `sim.us`, `sim.bs`, `sim.eco` and others remember their answers in `sim.uc`. After changing techs, discoveries, books, perks or the Captain's level by hand, set `sim.uc = {}`. `sim.learn()` does it for you.
3. **Old saves must still load.** Games live in players' browsers. A new field may be missing in a save, so read it with a fallback or fill it in inside `Sim.load`. Anything kept on the sim itself must be listed in both `toJSON` and `load`. Keep saved state plain JSON.
4. **`sim.peace` is the test for a peaceful game**, and `sim.foe(p, q)` is the only test for who may fight whom.
5. **Player 0 is not always the person at the screen.** In `ui`, `view` and `main` use `sim.me` (`ME`), and in `audio` the `me` that `main` passes along. A friend who joins is player 1.
6. **The last player is "The wilds"** (`P.wild`), who owns wolves and bandits. In Last stand and some missions there is also a player with `raid: true`. Leave both out of scores and lists of opponents.
7. **The guide changes with the game.** Any new rule, message or button needs its words in `js/guide.js` in the same pull request.
8. **Both players of a shared world need the same rules.** `mark()` in `net.js` compares the sim, the data, `PEACE`, `COUNCIL`, `HOMES`, `PROJECTS`, the stories, the voyages, `RAILS` and `AI.think`. It does not see the helper functions around `AI.think` or inside `council.js`, `homes.js`, `projects.js`, `stories.js`, `voyages.js` and `rails.js`, or methods added to `Sim.prototype` after the class. If you change only those, raise `V` in `net.js`.

## Style

- Match the code around you: compact, two-space indents, short local names, and comments that say why. Long lines are normal here, so search by function name; line numbers move quickly.
- Words a player sees are plain, warm British English ("armour", "neighbour"), in short sentences that say what to do next. Typographic apostrophes (’) are used in much of the text.
- `js/art-buildings.js`, `js/art-terrain.js` and `js/mapgen.js` have Windows line endings (CRLF) and the rest have LF. Keep each file as it is, or the whole file shows up as changed and merges conflict.
- Everything is original. No names, art or sound from other games.

## Before you finish

```sh
node test/sim.test.js     # rules
node test/council.js      # the World Council, existing saves, crews, trade, tourism and repeat play
node test/stories.js      # every answer of every neighbour story
node test/voyages.js      # every answer of every great voyage
node test/rails.js        # railways, factories, steamships, the World's Fair
node test/saga.js         # the story of the town: what is written, old saves, the film
node test/guide.js        # guide pages, links, searches and numbers
node test/net.js          # two worlds stay identical
node test/sky.js          # the sky changes no rules, and is never too dark
```

Where Playwright is installed, also `node test/view/first.js desk` and `phone` after any change to the screen.

These take a few seconds each. Changes to balance or rivals also need computer-versus-computer games, and changes to the screen need a look at the real page at desktop and phone size. [docs/TESTING.md](docs/TESTING.md) has both.

Update the documents your change makes out of date: README for players, CONTRACT for fields, orders and events, `docs/DECISIONS.md` for choices a later reader would question.

## Publishing

`main` is published by GitHub Pages: **merging is releasing**, usually within minutes. There is no staging copy. Work on a branch, open a pull request, and merge only when the owner has said yes. Earlier pull requests were squash-merged. After a merge, the "pages build and deployment" run in the Actions tab shows whether it went out. If the address ever changes, change `SITE` in `js/net.js` too, because invite links use it. People with the page open keep the old version until they refresh, and both players of a shared world have to refresh after a rules change.

This repository is public, so keep private details about people out of it.
