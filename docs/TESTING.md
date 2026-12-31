# Testing

All tests are plain Node scripts. There is nothing to install, and no test runner. Run them from the top folder of the repository. Node 22 works.

## Always

| Command | Checks | Takes |
|---|---|---|
| `node test/sim.test.js` | The rules, saving, peaceful games, cheats, every mission's start | 3 s |
| `node test/land.js` | Landscaping, protected sites and routes, prices, simultaneous edits, old saves and both films | 1 s |
| `node test/council.js` | Old saves, votes, workers, depleted land, projects, tourism, trade, solo and 150 adventures | 10 s |
| `node test/friendship.js` | Two people and a computer neighbour, gifts, trader orders through a save, shared roads, the pace of requests and becoming allies | 3 s |
| `node test/stories.js` | Every answer of every neighbour story, and building a bridge | 3 s |
| `node test/voyages.js` | Every answer of every great voyage, what the harbour allows, saves, effects of the finds | 2 s |
| `node test/rails.js` | The Age of Steam: laying and mending track, trains, passengers, crates, steamships, the Fair, old saves | 5 s |
| `node test/saga.js` | The story of the town: what is written down, that it changes no rules, old saves, every kind of page, the film | 8 s |
| `node test/guide.js` | Guide links, coverage, what searches find, numbers repeated from the rules | 2 s |
| `node test/sky.js` | The sky changes no rules, is the same for two people, never too dark or sudden, no snow in the desert | 1 s |
| `node test/net.js [seed] [minutes]` | Two worlds joined by a slow pretend line stay identical, notice drift and repair it | 2 s |

`node test/sim.test.js peace library` runs only those checks, and `node test/sim.test.js not campaign` runs all but that one. The names are the functions in the file.

## When the change calls for it

These print results to compare with those from before your change. Most do not fail by themselves. Each stops itself within about a minute.

| Command | Use it for |
|---|---|
| `node test/world/mapgen.test.js [seeds]` | Maps: fair starts, everything reachable. This one does fail |
| `node test/campaign.js embers easy` | A bot plays a mission: `embers`, `road`, `pass`, `fires`, `keep` or `banner`, at `easy`, `normal` or `hard` |
| `node test/games.js green small normal,normal 5` | One computer-versus-computer game: map, size, levels, seed |
| `bash test/ai/batch.sh [minutes]` | Six such games, two at a time, with ages, idle time and thinking time |
| `node test/ai/run.js levels=normal,hard map=dune seed=3 min=30` | The same in detail, with what rivals own and spend. `v=0` prints only the summary |
| `node test/ai/save.js` | Saves half way through a game, loads and plays on |
| `node test/peace.js 5` | A bot plays a peaceful game: when discoveries, wonders, stories, larger homes, great projects, feast days and wins come. More: seed, size, neighbours, as in `5 medium 2`; `SAVE=town.json` before it writes the grown town to a file, `NOTALES=1` leaves the stories unanswered, `NOWORKS=1` leaves great projects out, `NOFINE=1` fine places, and `NOSEA=1` great voyages |
| `node test/stand.js easy hard 3` | A computer player survives Last stand: strength of the waves, of the player, seed |
| `node test/perf.js`, `node test/profile.js 14` | Time for each tick in a big battle, and where the time goes |

When rivals, costs or effects change, play several seeds before and after. One game says little.

`test/ai/BUGS.md` is a note from early in the project. The first problem in it, units freezing at corners, is fixed (`corners` in `sim.test.js`), and so is the second (`o.d` in `gather`).

## In a browser

Anything on the screen needs a look at the real page, at desktop size (1366 by 768) and phone size (390 by 844, with touch). `node test/serve.js 8080` serves the folder; opening `index.html` as a file works too. In the page's console `GAME`, `VIEW`, `UI`, `DATA` and `GAME.sim` are all within reach, so a script can set up any scene.

`node test/view/council.js [outPrefix]` reopens a saved world, uses the Council and restores backups. With `LIVE=1` it connects a desktop and a touch phone through PeerJS, switches hosts, reconnects mid-project and recovers both players from one file. Set `BEFORE=/path/to/a/previous/checkout` to make the saves in that version and reopen them on the same origin in this one. When the previous checkout has different rules, `CHECK_VERSION=1` also checks that it cannot join a newer host. Optionally pass `WORLD=/path/to/test-world.json` with a generated, late, two-seat `sim.toJSON()` from that version (seed 42, markets, free villagers, one computer neighbour). Keep test files and screenshots outside the repo. Use fictitious towns.

Where Playwright is installed, this starts a game, runs it on for a while, and takes a picture. Save it outside the repository.

```js
// node look.js /path/to/hearth-and-banner out.png
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } }), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto('file://' + process.argv[2] + '/index.html');
  await p.waitForFunction(() => window.GAME && GAME.sim);
  await p.evaluate(() => {
    GAME.start({ map: 'green', size: 'small', opponents: 1, level: 'easy', people: 'thornwick', rich: true, seed: 77, mode: 'peace' });
    const s = GAME.sim; for (let i = 0; i < 600; i++) s.step(); // half a minute of play at once
    VIEW.select([s.blds.find(b => b.p === 0 && b.t === 'tc').id]);
  });
  await p.waitForTimeout(800); await p.screenshot({ path: process.argv[3] });
  console.log('errors', errors); await b.close();
})();
```

Saved towns need a look too when `main.js` changes: start a second game, quit, and open both from **Your towns**; put an old `hearth-and-banner-save` in localStorage and reload; fill localStorage and save. On `file://` with phone emulation, Playwright's Chromium sometimes loses all of localStorage on a reload. Serve the folder instead before blaming the game.

To look at an hour or a season, set `GAME.sim.skyFrom = seconds - GAME.sim.tick * .05` and wait a few seconds for the ground to be repainted. On the green land 150 is afternoon, 225 sunset, 330 night, 900 summer, 1400 autumn and 2100 winter. Look at night, at snow and at rain whenever you add something people have to find or read on the map.

### Scripts that click through the real page

| Command | What it plays |
|---|---|
| `node test/view/turns.js desk\|phone [out]` | Offline Playwright. Turn the preview, a foundation, a working mill and a town centre. Check the portrait, Cancel, a save and a narrow phone. The live Council test also turns both players’ existing buildings and checks reconnects and backup recovery. |
| `node test/view/move.js desk\|phone [out]` | Offline Playwright. Move a working town centre in peace, check invalid taps and cancelling, change selection, reload a save, and keep the controls in reach on narrow screens. For multiplayer, move a building from each seat in an earlier save, reconnect, and reopen a backup from the other seat. |
| `node --experimental-websocket test/view/play.js MODE out` | `desk`, `touch`, `hero`, `campaign`, `peace` or `peacetouch`, with real mouse and touch input. Pictures go to `out-*.png` |
| `node --experimental-websocket test/view/friend.js out [phone\|again]` | Two browsers meet through a real invite link. Needs the internet: the PeerJS library and its public service |
| `node test/view/first.js desk\|phone [out]` | The first minutes and the windows: the box round the camp, Show me, reasons for refusals, the cross on every window, panels that must not overlap, towns as files, and a game that breaks. Uses Playwright and fails by itself |
| `node test/view/friendship.js [out]` | A desktop and touch browser connected through PeerJS with one computer town. Uses Playwright to check gifts, requests, an unfinished message, finding the other town, training traders for one another, the road tool and the narrowest screen. Pass a path prefix for screenshots |
| `node test/view/towns.js desk\|phone [out]` | Uses Playwright to create and rename two solo towns and two shared worlds. The pencil must change only the open town, even with two names alike, and keep the last solo save point. The offline run also restores a backup and checks full storage. Set `LIVE=1` for real PeerJS invites, switching hosts, renaming during play with chat open and getting both renamed towns back in fresh browsers from a single file. Run `desk` for the first player’s backup and `phone` for the second player’s |
| `node test/view/land.js desk\|phone [out]` | Offline Playwright. Check discovery locks, patches, prices, two ways to transplant a tree, clearing, a pond, bank, cancellation and reopening. For multiplayer, restore an earlier backup and try all five tools from both seats, then reconnect and open a fresh backup. |
| `node test/view/rt.js out` | Frame rate. Only means something on a computer with a graphics chip |
| `node test/view/play-steam.js conquest\|peace desk\|touch out` | The Age of Steam with real clicks: track drawn by hand, trains, a factory, a dock and the Fair. Uses Playwright, not Chrome's Windows path. `DPR=2` for sharp pictures |
| `node test/audio/run.js` | Loudness and length of every sound, and that each of two people hears only their own news |
| `node test/ui/shoot.js folder town@1366x768 real:town@390x844` | Pictures of the interface, with pretend (`town`) or real game data. It rewrites `test/ui/mock.html` and `real.html` from `index.html` |

In `play.js`, look at the last line: `errors [] failed 0`. The script ends normally even when checks fail.

All six modes should end with `failed 0`. Two checks have each failed once and passed when run again: "garden placed" in `peace`, and "select a site" in `hero`, where the click found a tree, a deer or another resource instead. Run a failing mode again before looking for a bug.

### Away from Windows

These scripts start Chrome from its usual Windows path. Elsewhere, put a small stand-in at that same path, inside a **copy** of the repository, and run them from there:

```sh
cp -r . /tmp/hb && cd /tmp/hb
D="C:/Program Files/Google/Chrome/Application"; mkdir -p "$D"
cat > "$D/chrome.exe" <<'EOF'
#!/bin/sh
for x in "$@"; do shift; case "$x" in --use-angle=*) ;; *) set -- "$@" "$x" ;; esac; done
exec "${CHROME:-/opt/pw-browsers/chromium}" --no-sandbox "$@"
EOF
chmod +x "$D/chrome.exe"
node --experimental-websocket test/view/play.js desk /tmp/hb/desk
```

Set `CHROME` to your own Chrome or Chromium. The default is where Claude Code's cloud containers keep it. `friend.js` cannot connect from a container whose network blocks `cdn.jsdelivr.net` or the PeerJS service; `test/net.js` covers the shared world without a connection.

### Sheets for looking at art

Open these as files, or load them with Playwright and take a picture after a few seconds. The `shot.sh` scripts beside them do that on Windows.

| Page | Options |
|---|---|
| `test/buildings/sheet.html` | `?t=castle,house&a=5&z=2`: types, age, zoom. `&sky=snow` for winter roofs, `&sky=night` for lit windows |
| `test/units/sheet.html` | `?t=knight&a=3&st=walk&z=3`: types, age, `idle`, `walk`, `attack` or `work`, zoom |
| `test/world/page.html` | `?map=frost&s=5&z=1`: a map, its seed, zoom |
| `test/rails/sheet.html` | Every piece of track, and trains in eight directions |
| `test/voyages/sheet.html` | Every scene, face and find of the great voyages, and the chart |
| `test/view/index.html` | `#town,green,7`: a scene (`town`, `battle`, `fire`, `fog`, `place`, `input`, `perf`), map, seed |
