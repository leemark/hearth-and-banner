# Decisions and open questions

What was chosen, so that nobody undoes it by accident. "Owner" marks a request or choice made by the owner of the game. The rest were judgement calls made while building, and can be changed for a good reason. Dates are from December 2026.

## Direction (owner)

- Hands-on town building comes first: directing individual villagers, gathering, building and designing a town, with a peaceful sense of progress through discoveries and wonders.
- No visible tile grid, and no constant need to defend. Peaceful is the mode chosen on the title screen by default.
- It has to be comfortable on a touchpad, and Easy has to be gentle.
- Nothing that costs money, such as a paid server, without asking first.
- Merging to `main` publishes the game, so merging waits for the owner's yes.

## What was built, in order

Each `#` is a pull request. Its description says what was checked and what was not. #8 and #9 show as closed, not merged, because #10 contained them.

| When | What | Notes |
|---|---|---|
| 25th | The game, the Captain, exploration, the campaign | The owner chose a hero and places to explore, and left out random surprise events |
| 25th | Touchpad controls and a gentler Easy | On Easy, rivals wait (`calm`), first attacks are small raids (`raids`), and rival Captains never outgrow yours |
| 25th | Peaceful games | Requested with rival civilisations and trade routes. Neighbours never attack; bandits stay in their camps |
| 25th | Playing with a friend | Peaceful games only, two people. Direct connection between browsers, with the world saved in both |
| 25th | Searchable guide (#2) | Replaced the single help page |
| 25th | Libraries with scholars and books (#1) | The owner asked for something active to do with libraries. Computer neighbours do not use scholars or books |
| 26th | Cheats (#3, #6) | First for conquest, then for every mode at the owner's request. Cheated goods do not count as gathered, so goals and the trade win stay honest |
| 26th | 18 troop upgrades (#4) | Rivals on Easy, in the campaign and in peaceful games do not buy them |
| 26th | A fifth age, the Enlightenment (#5) | The owner chose a full age for both kinds of game |
| 26th | Neighbours' stories (#9) | The owner asked for small stories with choices, such as a festival, a lost caravan or a bridge to build together, because later in a peaceful game there was little left to do with neighbours |
| 26th | Homes that grow, roads, strolling townspeople, more than one saved town (#10) | The owner chose these three improvements together with the stories. The details below were judgement calls |
| 26th | Browser tab icon (#7) | A red banner with a hearth fire |
| 26th | Documents for whoever works on it next (#8) | The owner wants everything documented in the repository, so every change updates them |
| 26th | The second player hears their own sounds (#11) | Until then, a friend who joined heard the host's news |
| 27th | Great projects (#13) | Asked what to improve next in peaceful games, the owner chose landmarks built in stages that use up late food and goods and change the town. Offered too, and not chosen for now: more pieces for designing a town, such as squares and avenues |
| 27th | Seven more ideas at the University | The owner asked for a few more University discoveries. Which ones was a judgement call |
| 27th | A new opening screen | The owner asked for it to look more professional. One long form became a short menu and a page for a new game, the wood and rivets went, and a grown town replaced two computer players starting out, whose raiders, health bars and black map corners showed. The town is laid out by hand in `front.js` |
| 27th | Day and night, seasons and weather | Asked how to make the game more epic, the owner chose three additions, to be built one after another: this living world, then great voyages from the Grand Harbour, then an illustrated story of your town |
| 27th | Great voyages | The second of those three additions. The owner asked for ships from the Grand Harbour to unknown lands, with a crew and supplies to choose, choices along the way, and treasures, plants, animals and maps to bring home. The rest were judgement calls, below |
| 27th | The story of your town | The last of those three additions. The owner asked for an illustrated record of the first cottage, each new age, finished landmarks and new friends, ending in a time-lapse of the town growing. The rest were judgement calls, below |
| 27th | The Age of Steam | Asked what to build next, the owner chose a sixth age with railways laid across the map, steamships, factories and a World's Fair as its finale, and asked that it work in conquest too. The rest were judgement calls, below. Offered too, and not chosen for now: a realm of several towns, great people, and pieces for designing a capital |
| 27th | Playtest and polish | The owner asked for a playtest, a UX audit and a polished, production-ready game. What to change was a judgement call, below under The screen |
| 27th | Fine places | The owner asked for something to do with the gold that piled up late in peaceful games. That it should be pieces for designing a town, rather than less income, was a judgement call, below |
| 29th | Named towns and shared backups (#22) | The owner wanted to keep several games, switch between solo and shared worlds, see each other’s town names and bring both towns back from one file |
| 29th | Gifts, trade and quieter neighbours | After playing with a friend and a computer town, the owner found the computer asked too often and it was hard to tell how to help the other player |
| 31st | World Council | The owner wanted peaceful towns to have something to work towards together after completing the ages and buildings, including in existing multiplayer saves. |

## Choices behind the rules

- **The Wonder stays in the Crown Age**, although there is a later age.
- **A golden age needs all four discoveries of the Age of Steam,** so that it is still the end of the road. The fifth age moved that win from about 31 to 37 minutes in bot games, the sixth to between 40 and 44.
- **University ideas are bought with goods and do not count toward a golden age.** They are extra help for a late town, not more steps to that win. Several cost food, because food is what piles up. Rivals and neighbours do not buy the seven newer ones, so their strength is unchanged.
- **Clean water raises the population limit** from 120 to 130, because a town that late is often full.
- **On Easy, rivals never train soldiers with guns or build bastions.** Campaign rivals stop at the Crown Age, so that the missions stay as they were tuned.
- **Computer towns still need four completed stories** (`BOND_NEED` in `stories.js`) and 85 friendship. The owner chose to keep this after playing. Allies in older saves stay allies.
- **Two people can become allies just by trading.** A trader visiting the other player adds 2 friendship. A continuous road between town centres or markets adds 1 every 30 seconds, whoever laid each stretch. Homes still need their own town’s roads. Five small maps with a trader each way and no gifts reached 85 in about 19 to 22 minutes. Before, the same routes reached only 29 to 34 in 25 minutes.
- **Give the player time to build.** The computer leaves at least two game minutes between new requests and stories and at least a minute after an answer. It waits while its story is open and stops asking for supplies after an alliance. In those five games with one computer town, each player saw 9 or 10 new requests and stories in 25 minutes. Before, it was 16 to 19, sometimes only seconds apart.
- **Put Gifts & trade first on a phone.** Both people can share as soon as one meets the other. Show the stores, what friendship brings next and how to send traders to this particular town. Giving what somebody asked for counts as an answer.
- **A crowded town can look near its other town centre.** In a small peaceful game on Greenmarch (seed 42), both bots spent the last half of the game unable to fit a university or foundry near the first centre. Trying the same search around their second centre let both reach the Age of Steam. The usual space and cost checks still apply.
- **Stories never punish.** They wait for ever, Not now is free, and a quarrel cannot cost a whole step of friendship. Only bandit country and wolves can hurt anybody.
- **Stories ask for food where they can**, because peaceful towns pile it up. They only dent it; great projects and feast days are what uses it up.
- **Homes never shrink,** even when a comfort or road goes. Losing something you built is what the owner dislikes about defending.
- **Goods are buildings, not stores.** Bread, cloth and books only ask for a mill, a market and a library. A stock to manage for each would have made the town a chore.
- **Homes grow by themselves,** keeping some food and gold back, and a button on any house stops that.
- **Roads need no builders,** are cheap, and go in any direction, so that laying them feels like drawing. They are drawn as ribbons because a visible grid is not wanted. They exist only in peaceful games.
- **A stage is paid for once, when it begins,** and there is no upkeep. Nothing decays and no stage can be lost, for the same reason that homes never shrink.
- **Every stage works by itself.** A project left at two stages is still worth having, so stopping is never a mistake.
- **Projects cost mostly food,** some wood and gold, and little stone, because food is what piles up. In the first bot games more stone stopped the building altogether.
- **A feast day costs food for each person,** so that it still means something to a large town. It needs a finished project, and waits four minutes for the next.
- **Two finished projects win, not three,** so that somebody without a shore nearby is not left out.
- **Late gold gets something to buy instead of being cut.** Traders and trains are fun because they pay. In bot games a town of 70 minutes now holds about 3,000 gold instead of 23,000 to 59,000.
- **Fine places cost gold and nothing else.** Stone and wood are short late in a game, and a price in those had stopped the great projects in early tests.
- **Each further one of a kind costs half the first price more** (a lantern a tenth), so that gold never runs out of meaning, and a mixed town is cheaper than a row of the same thing.
- **None of them brings gold,** or they would feed the pile they are meant to use up. What they do bring counts once for each kind.
- **They do not count toward the next age,** or gold alone would buy it.
- **One of every kind wins, nine in all,** for about 19,000 gold. The bot that does most trade gets there at about 52 minutes, close to the World's Fair; slower ones had not by 70.
- **Fireworks are to gold what feast days are to food:** they cost gold for each person and can be repeated every four minutes.
- **Computer neighbours do not build fine places.** Their gold still piles up, which nobody sees.
- **Computer neighbours do not build projects,** so the landmarks on the map are yours.
- **The pier and the ships are only drawn.** There are no boats to command. Real ships would need their own rules for moving on water.
- **Voyages cannot fail.** No ship sinks and nobody is lost, a ship waits for ever for an answer, and too little food costs only time. Luck decides how good an outcome is, never whether there is one.
- **The sailors live at the harbour,** and the Captain stays at home, so sending a ship never takes hands from the town.
- **Voyages happen on a chart, not on the map.** Ships on the map would need water that joins up, which many maps do not have. The ship you see leaving is only drawn.
- **Charting all nine lands is a seventh way to win.** It needs a complete harbour and about nine voyages of two to three minutes. In bot games it comes after the other wins, and the times of those did not change.
- **Computer neighbours do not sail,** so the discoveries are yours.
- **Finds bring small, lasting help** (3 to 10 per cent), so that no single one has to be fetched first. Some bring only renown, and are there to be looked at.
- **Taking up a road gives no wood back,** and dragging along it is the only way. There is no separate tool.
- **Townspeople are not part of the rules.** Counting them as people would slow the sim and could make shared worlds differ.
- **The sky is scenery only.** Night, rain and winter change nothing in the rules, for the same reason that homes never shrink. A harvest that failed or soldiers who saw less far would punish a town for the calendar.
- **The sky is worked out, not stored.** It comes from the tick and the seed alone, so shared worlds agree, old saves have it at once, and the sim knows nothing of it.
- **Night stays readable.** The picture never falls below about half its brightness, and health bars, marks and the unexplored dark are drawn after the light. A day is seven minutes, with about a minute and a half of full darkness.
- **Each land begins on a fair morning in its own season:** Frostfell in winter, the desert in summer, the amber land in autumn, the green land in spring, so that the first look is still the one it was designed for. Fair weather holds more than half of the time.
- **It can be switched off in three parts,** for people who want a bright map or have a slow computer.
- **Weather is silent for now.** Rain and night sounds were left out because nobody could judge them by ear.
- **The story of the town is only a record.** The sim writes it, so that both people in a shared world have it and it survives saving, but no rule reads it.
- **It stores buildings and dates, not pictures.** The pictures and the film are painted again from them. A long game takes about 10 KB this way, where a single picture would take more.
- **Firsts get a page, repeats become small news.** Otherwise a long game would be hundreds of pages of cottages.
- **Older towns get a story too,** pieced together from what still stands. It says "about" where it guesses, rather than pretending to know.
- **The film is one long day** that falls over all the years, because real days would flicker by several times a second. It shows at most eight seasons for the same reason, and no weather.
- **Neighbours' towns are left out of the film,** and people too. It is about your town, and nobody's walking was recorded.
- **No story in the campaign,** which tells one of its own.
- **Track is drawn, not built,** like roads, and for the same reasons: cheap, in any direction, there at once. One button lays a whole line for those who would rather not draw.
- **Trains run by themselves.** Nobody has to write a timetable. They visit every station they can reach, and crates decide where they go first.
- **Long lines pay best,** so that a railway crosses the map instead of circling the town.
- **The engine house opens the age in both kinds of game.** It gives conquest a second building of the fifth age beside the bastion; before it there was only one, so nobody could have moved on.
- **Marching over enemy track does no harm. Stopping on it does,** and railwaymen mend it once the place is quiet. Otherwise every passing army would leave a chore behind. In a peaceful game track cannot be hurt at all.
- **People aboard survive a destroyed train.** Losing twelve soldiers at one blow would make nobody use it.
- **A Fair in conquest is a Wonder that needs an economy.** It opens only when 50 crates have arrived and stands for three minutes, not four. Until then rivals ignore it, so its owner chooses the moment.
- **Rivals build no Fair.** Losing to one that fills up out of sight would feel unfair. They use everything else of the age. Easy rivals stop at the Enlightenment, and those in the campaign at the Crown Age as before.
- **Six trains and three docks** at most, so that gold late in a game still has some meaning. A dock that could be built without end would replace mining.
- **The steamship at a dock is only drawn,** like the ships of the Grand Harbour.
- **The sixth age keeps the brick and slate of the fifth.** What changes the town is the railway, the chimneys and the glass hall, not another coat of paint on every house.
- **Every solo game has its own save.** Nothing is ever dropped to make room: when the browser is full the player is told and chooses. A large late town takes about 250 KB of the usual 5 MB.
- **Town names belong to the players.** Each player can choose one at the start and see the other’s in the game. The name is a label. A solo save still has its own id and a shared world its invite link, even when two names are the same. Each browser supplies its own town name on reconnect so it survives a change of host or a choice between two copies.
- **Your towns lists both kinds of game on the title screen.** Continue and Reopen are shortcuts to the latest of each. It matters that New game makes a separate town, since carrying on alone advances the shared world.
- **Libraries are not shelters.** The town bell leaves scholars at their desks.
- **A peaceful game goes on after a win.** Reaching a goal never sets `sim.over`.
- **The Council waits for the players.** No automatic proposals, deadlines, penalties for taking a break or extra demands from computer neighbours. The nine wins still stand. Each plan pairs two jobs, one for each player. Both agree to begin it or give it up. A solo player can do both. Previous adventures can return with different roles and amounts.
- **A crowded town must have room.** The three landmarks use existing town centres and real workers. Their costs favour food and spare wealth. A coppice can start at a town centre without wood, so even an exhausted map can supply its next camp. Visitors walking in the street are decorative, with the count and takings calculated in the sim.
- **One signed agreement at a time.** Paired loads avoid one-sided losses. Each town can stop deliveries, both have a reserve, and there is no rush of back payments when a broken route reopens. A computer town still needs the four stories for an alliance.
- **The host's browser owns the clock** in a shared world, and both browsers run the whole simulation. This needs no game server, and it is why the sim must repeat exactly.
- **The view lowers its resolution when frames are slow** (`adapt` in `view.js`) and puts it back when that did not help.
- **All sound is synthesised** in `audio.js`. There are no sound files.

## Trees and waterways

- **Use existing discoveries (owner).** Terraced fields lets people move or clear a tree for a building plot. Botany brings harvestable woods and Steam engines brings digging and reclamation. A town that has already made a discovery gets its tools straight away. Landscaping is available in peaceful solo and shared worlds. Changing the battlefield would also change the balance of a siege.
- **Give each town control of explored land.** The landscape is shared. A preview shows the cost and requires Apply, with a second check when the order arrives. Preserve the remaining wood when moving a tree. Instant clearing pays nothing so gathering still takes work. Planting costs food and gold, digging uses wood and gold and filling uses stone and gold. Price only changed tiles. A limit of 64 tiles bounds accidental edits and keeps costs legible.
- **Keep a way through.** A pond may surround an empty island. Protect existing access to people, buildings and sites even across a narrow gate. Keep the water a harbour or dock needs, and protect both approaches to a bridge from the time it is proposed.

## The screen

- **Move finished buildings in peaceful solo and shared worlds (owner).** Each person can rearrange their own town for free, even in existing saves. Keep the building and all its work. A move must leave roads, railways, other buildings and people unharmed. Allow a shift of one tile and use the original orientation unless the player turns the preview. Homes keep their level and start counting comforts and road access at their new address. Stations with track must stay on their line so passengers can still get there. Restrict moves to peaceful games so defences cannot jump across a battlefield.

- **Turn a building before or after placing it (owner).** Two directions use the original isometric picture and its reflection. Each player can change their own town at any time for free, including in older saves. Preserve the square footprint and keep doors, work and paths independent. Walls and gates still join automatically, and a pier follows the shore. The small preview lets touch players see the direction before putting a finger on the map. In the command grid `X` is free for buildings, while `R` is already in use at several of them.

From the playtest of the 27th. Each of these answers something that went wrong for a new player, or on a phone.

- **A box round the first camp picks the villagers.** It used to pick the Captain and the scout, as in most games of this kind, and the first order of every new game then did nothing. In a peaceful game villagers always come first. In a war soldiers do, but the Captain and a scout alone are not an army.
- **Nothing is refused without a reason.** "Cannot build there" says what is in the way, and soldiers sent to a berry bush say that only villagers gather.
- **Show me does half of a step, never the whole.** It selects, opens the page and points. The order is the player's, because giving it is what they are learning. Point at berries first when asking for berries. On a phone the map must put the target between the adviser and the orders.
- **The adviser folds itself away** when it has nothing left to teach.
- **The windows look like the opening screen:** plain dark panels and the reading face. Blackletter is left for the name of the game, victories and other great moments, the book, the film and the chart. The wood grain, rivets and gold frames are gone, because text on them was hard to read.
- **Every window has a cross that stays in sight,** and Escape does the same (`leave` in `ui.js`). Windows that need an answer have none.
- **Discoveries show minutes, not a price in knowledge,** because nobody can judge a price they never pay. Only for ideas within reach: further ones would look much slower than they turn out to be.
- **On a phone every button has its name under it,** because nobody finds out that a long press explains it.
- **Towns can be copied to a file.** Some browsers clear the storage of pages by themselves after a while, and until then a town had no other home. A file is checked before it is stored, since it may come from anybody.
- **One private backup can restore both towns.** A shared file belongs to the player who downloaded it. Their friend needs only the invite link, even on a new computer. The file keeps the link but leaves out the connection token and browser identifiers. A duplicate link calls for a choice before restoring a separate world.
- **Save and go to the title keeps the town even before the first order.** A full browser keeps the latest copy on the page and offers a download. There is no server copy to fall back on.
- **A game that keeps failing stops saving** and says so, so that the last good save survives.

## Known problems

Not fixed yet:

- **Food can still pile up very late in a peaceful game.** The Council adds shared building work, festivals and trade for players with full stores. Computer towns do not take part in plans or start these projects.
- **Browser test scripts look for Chrome only at its Windows path.** [TESTING.md](TESTING.md) has a way round it.

## Not judged by a person yet

- Sounds have only been measured, never tuned by ear. That includes muskets and cannon.
- The sky: how dark the nights feel, how long days and seasons should be, and how smoothly it runs on a real graphics chip or a phone. Drawn by the processor alone, a night in the big title town takes about twice as long a frame as the plain day did, and a winter's day a little longer; the view lowers its resolution by itself when that is too slow.
- The Age of Steam: prices and earnings of trains, factories and docks, how strong landships and repeating guns feel, and drawing track by hand on a real touchpad. In bot games rivals reach it at 35 to 44 minutes, and a peaceful town holds its Fair at about 52 to 56, five to seven minutes after beginning it.
- The story of the town: the writing, whether the film has the right pace and length, and how smoothly it runs on a real graphics chip or a phone.
- Fine places: whether the prices feel right, and how smoothly the fireworks run on a phone.
- Two-player games have not been tried between two different networks, and the second player's sounds not between two real computers.
- Touch and touchpad control was tested with simulated gestures, not on a phone or a real touchpad. Drawing roads and reading the guide are the parts most worth trying.
- Balance and pace: campaign difficulty, how strong a fully upgraded army feels, the length of the last age, how much scholars and books bring, how quickly discoveries come, how often neighbours tell a story, how soon homes grow (from about 12 to 17 minutes in bot games), and whether great projects cost the right amount (bots finish the first stage at about 21 minutes, a whole project at about 35, and win by them between 45 and 57).
