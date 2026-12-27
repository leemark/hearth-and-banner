'use strict';
/* Great voyages of peaceful games: ships that leave the Grand Harbour for unknown lands. No DOM.
   The numbers are in data.js (VOYAGE, CRATES, CREW, LANDS, FINDS). This file holds what happens on the way, as words and choices
   (SEA for the open water, LAND for each landfall), and the engine that runs it. "Great voyages" in CONTRACT.md explains both.

   One person's voyages live beside their other peaceful state, PEACE.of(sim, p).sea, as plain JSON, and are missing in older saves:
     been  {land: times}   lands on the chart, and how often a ship has come home from each
     met   {id: times}     what has happened at sea, so that the next voyage tells something new
     ships [voyage]        ships that are out now
     logs  [voyage]        the last voyages that came home, newest first, with their logs
     n                     voyages begun
   What was brought home is player.finds {id: tick}, whose effects count in sim.fx.
   voyage = { n (which ship, 0 or 1), to, crew [ids], hold {food, timber, goods}, leg 'out'|'home', left, all (seconds of this leg), marks [parts of the leg at
     which something happens], ask {k: 'sea'|'land', id, node} or null, at (tick of the last change), log [entries], got {fame, know, res, finds, folk} }
   log entry = { k, id, node, i (choice), ok (false when luck was against them), finds } or { k: 'hungry', n } or { k: 'sold', n, g }.
   A voyage cannot fail, and nobody is ever lost. Whatever the ship meets waits until it is answered.
   Everything here is part of the rules, so it must repeat exactly. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const D = root.DATA || require('./data.js');
  const PC = () => root.PEACE || require('./peace.js');
  const { VOYAGE: V, CRATES, CREW, LANDS, FINDS, RES_NAME, PROJECTS } = D;
  const SEC = 20, HOLD = Object.keys(CRATES), LOGS = 12, SHIPS = ['the Kittiwake', 'the Evening Star'];
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);

  /* ---------- what happens at sea ----------
     Entry: n title, sc the picture (SCENES in art-voyages.js), sea [nearest, farthest] where it can happen, text, choices.
     Choice: t label, who (somebody of the crew who has to be aboard), cost (crates), say (how it went), gain, and for a gamble
       luck (chance that it goes well) with or: {say, gain} for when it does not.
     Gain: fast, slow (seconds), food, timber, goods (crates), fame, know, res, folk (a villager who comes home with the ship). */
  const SEA = {
    whales: { n: 'Islands that breathe', sc: 'whales', sea: [1, 3], text: 'At first light there are three new islands off the bow. Then one of them sighs, and a fountain goes up as high as the mast. The whales look at the ship the way cows look at a gate.', choices: [
      { t: 'Follow them for a while', gain: { fast: 15, fame: 5 }, say: 'They know a warm current that is on no chart. The ship slides along it like a sledge.' },
      { t: 'Sit still and draw them', who: 'naturalist', gain: { know: 20, fame: 10 }, say: 'Dorothea fills nineteen pages, and gets a tail in the face on the twentieth.' },
      { t: 'Sing back to them', who: 'teller', gain: { fame: 25 }, say: 'Corin holds one low note. There is a long silence, and then all three answer. Nobody aboard says anything until supper.' }] },
    fog: { n: 'Fog like wool', sc: 'fog', sea: [1, 3], text: 'The bow has vanished. So has the cook’s left hand, she says. Somewhere ahead, water is talking to rocks.', choices: [
      { t: 'Drop anchor and wait', cost: { food: 1 }, gain: { fame: 5 }, say: 'They wait a night and half a day, and play cards by feel. When the fog lifts, the rocks are a biscuit’s throw away.' },
      { t: 'Creep on, ringing the bell', luck: .6, gain: { fast: 15 }, say: 'Ring, listen, ring, listen. They come out into sunshine, a whole day ahead.', or: { gain: { slow: 25 }, say: 'They creep in a perfect circle, and meet their own rubbish from breakfast.' } },
      { t: 'Let the pilot steer by smell', who: 'pilot', gain: { fast: 15, fame: 5 }, say: 'Tamsin closes her eyes. “Seaweed, left. Goats, right. Straight on.” There are, it turns out, goats.' }] },
    storm: { n: 'A black line in the west', sc: 'storm', sea: [1, 3], text: 'The wind has dropped, and the gulls have all gone somewhere sensible. Along the west lies a black line, and it is getting thicker.', choices: [
      { t: 'Reef the sails and ride it out', cost: { food: 1 }, gain: { fame: 10 }, say: 'It is a long, wet, sideways night. By morning everybody is a little prouder than before, and nobody wants porridge.' },
      { t: 'Run before it', luck: .55, gain: { fast: 25, fame: 10 }, say: 'The ship flies. The mast hums like a bee, and two days go by in one.', or: { gain: { slow: 30, fame: 5 }, say: 'A sail splits from top to bottom. They sew all the next day, and use words that are not in any dictionary.' } },
      { t: 'Brace the mast with a new beam', cost: { timber: 1 }, gain: { fast: 10, fame: 10 }, say: 'The old beam creaks, the new one does not. The storm tries both and goes away offended.' },
      { t: 'Ask Bram what he thinks', who: 'carpenter', gain: { fast: 15, fame: 10 }, say: 'Bram braced the mast yesterday. “It looked like weather,” he says, and goes back to his tea.' }] },
    calm: { n: 'Not a breath of wind', sc: 'calm', sea: [1, 3], text: 'The sea is a plate and the ship is a pea. The flag has given up. Somebody has started to whistle, and somebody else has asked them to stop.', choices: [
      { t: 'Take turns at the oars', gain: { slow: 10, fame: 5 }, say: 'It is slow, but it is forward. By evening they have a rowing song with forty verses, most of them about rowing.' },
      { t: 'Use the time to mend and measure', cost: { food: 1 }, gain: { know: 15 }, say: 'They drop a line to find how deep it is. They run out of line. That is worth writing down.' },
      { t: 'Hold a feast on deck', who: 'cook', cost: { food: 1 }, gain: { fast: 10, fame: 20 }, say: 'Marta fries everything that can be fried. In the middle of the dancing, the wind comes to see what the noise is.' }] },
    bottle: { n: 'A letter in a bottle', sc: 'bottle', sea: [1, 3], text: 'The letter is dry and the writing is very neat. “To whoever finds this. I have gone to my sister’s. Please water the beans.” There is an address, and it is not far off the way.', choices: [
      { t: 'Go and water the beans', gain: { slow: 15, goods: 2, fame: 10 }, say: 'The beans have taken over the porch. The neighbours, who had been afraid to go near, press two crates of good cloth on the crew.' },
      { t: 'Answer it, and throw it back', gain: { fame: 10 }, say: '“Dear madam. We hope the beans are well.” Everybody signs, even the ship’s cat, more or less.' },
      { t: 'Work out how it got here', gain: { know: 15 }, say: 'If it was dropped there, and found here, then the whole sea is going round in a ring. Is it? It is.' }] },
    wreck: { n: 'A ship with nobody aboard', sc: 'wreck', sea: [1, 3], text: 'She lies on a sandbank with her sails neatly folded. The table is laid for six. There is no sign of trouble, and no sign of six people.', choices: [
      { t: 'Take the good timber', gain: { timber: 2 }, say: 'Two crates of sound oak. They leave a note, to be polite.' },
      { t: 'Search the captain’s cabin', luck: .65, gain: { know: 30 }, say: 'Behind the bunk is a roll of charts, drawn by somebody who could really draw.', or: { gain: { food: 1 }, say: 'There is only a hen, and she is furious. She also lays every day from then on.' } },
      { t: 'Tow her to the nearest harbour', gain: { slow: 20, fame: 25 }, say: 'Six very embarrassed people are waiting on the quay. They had only gone ashore for mustard.' }] },
    castaway: { n: 'Smoke on a small rock', sc: 'rock', sea: [1, 3], text: 'The rock is about the size of a barn, and on it are a hut, a fire and a man with a splendid beard. He waves. He does not look worried. “I am not lost,” he calls. “I am just not home.”', choices: [
      { t: 'Offer him a place aboard', cost: { food: 1 }, gain: { folk: 1, fame: 10 }, say: 'He thinks about it for as long as it takes to fetch his hat. He is a good hand with a saw, and he would like to see your town.' },
      { t: 'Leave him some supplies', cost: { food: 1 }, gain: { fame: 25 }, say: 'He gives them a pebble in return. It is a very good pebble. The story gets around.' },
      { t: 'Ask him the way', gain: { fast: 15 }, say: 'He has watched the tides for eleven years, and draws them on the deck in chalk. It saves a whole day.' }] },
    strangers: { n: 'A sail from somewhere else', sc: 'strangers', sea: [1, 3], text: 'Her sails are striped, and nobody aboard your ship has ever seen a hull like that. A woman in a yellow coat leans over the rail and holds up a cheese, with a question on her face.', choices: [
      { t: 'Trade a crate of goods', cost: { goods: 1 }, gain: { res: { g: 200 }, food: 1 }, say: 'It takes an hour of pointing and nodding. Both ships sail off sure that they got the better of it.' },
      { t: 'Compare charts', gain: { know: 20 }, say: 'Her chart has an island where yours has a tea stain. Yours has a coast where hers has a drawing of a duck. Both are put right.' },
      { t: 'Let the merchant do the talking', who: 'merchant', cost: { goods: 1 }, gain: { res: { g: 380 } }, say: 'Idris admires the cheese, walks away twice, and comes back with a purse. The woman in the yellow coat is laughing too.' },
      { t: 'Swap stories instead', who: 'teller', gain: { fame: 30 }, say: 'Corin tells the one about the miller’s goat with nothing but his hands and eyebrows. They will be telling it on her side of the sea for years.' }] },
    glow: { n: 'The sea is full of light', sc: 'glow', sea: [1, 3], text: 'It is long past midnight, and the water is blue fire. Every fish leaves a trail. When somebody dips an oar, it comes up dripping stars.', choices: [
      { t: 'Stop, and wake everybody up', gain: { slow: 10, fame: 20 }, say: 'They hang over the rail in their nightshirts until the sun comes up. Nobody is cross about it.' },
      { t: 'Fill a jar with it', luck: .5, gain: { know: 30 }, say: 'It is still glowing when they reach home, and the scholars will not go to bed.', or: { gain: { fame: 5 }, say: 'By morning it is a jar of sea water. They keep it anyway.' } },
      { t: 'Put a drop under Dorothea’s glass', who: 'naturalist', gain: { know: 35 }, say: '“They are alive,” she says. “Every spark of it. Oh, they are all alive.”' }] },
    stowaway: { n: 'The crate that sneezed', sc: 'deck', sea: [1, 3], text: 'Behind the flour sit a girl of about eleven and a large grey cat. She has packed a compass, a spare pair of socks and half a pie. She would like it known that the cat had the idea.', choices: [
      { t: 'Give her a job', gain: { fame: 15, fast: 5 }, say: 'She is up the mast before anybody has finished the sentence. She has the best eyes on the ship. She writes to her mother every day.' },
      { t: 'Take her home first', gain: { slow: 25, fame: 30 }, say: 'Her mother hugs her, shouts at her and hugs her again. Then she packs the crew a hamper the size of a bed.' },
      { t: 'Send her to Marta in the galley', who: 'cook', gain: { food: 1, fame: 15 }, say: 'By the end of the week she can make bread, and the cat has gained some weight. Nothing is wasted any more.' }] },
    leak: { n: 'Wet feet', sc: 'deck', sea: [1, 3], text: 'The cook has asked why there is a fish in the onions. The answer is a hole about as big as a fist, low down on the left, and the sea is interested in it.', choices: [
      { t: 'Patch it with timber', cost: { timber: 1 }, gain: { fame: 10 }, say: 'Ten minutes with a hammer, and dry socks for everybody. The fish goes back where it came from.' },
      { t: 'Bail in turns until they find land', gain: { slow: 25, fame: 5 }, say: 'Bucket, bucket, bucket. They stop on a beach to mend it, and sleep for a day and a half.' },
      { t: 'Call the carpenter', who: 'carpenter', gain: { fame: 10, fast: 5 }, say: 'Bram puts his thumb in it while he thinks. Then he makes a plug from a chair leg. The chair is better too, he says.' }] },
    turtle: { n: 'An island with eyelids', sc: 'turtle', sea: [2, 3], text: 'There is grass on it, and a small tree. It is not on the chart. Just as the boat is lowered, the near end of the island opens one enormous, sleepy eye.', choices: [
      { t: 'Offer it a crate of cabbages', cost: { food: 1 }, gain: { fast: 30, fame: 15 }, say: 'It chews for a very long time. Then it takes the anchor rope gently in its beak, and swims the way you were going.' },
      { t: 'Land for a picnic, politely', luck: .5, gain: { fame: 35 }, say: 'They have tea on the back of the oldest thing in the sea. It hums while they eat.', or: { gain: { slow: 20, fame: 10 }, say: 'It decides to dive. Everybody can swim, luckily. The sandwiches cannot.' } },
      { t: 'Draw it, and row away softly', gain: { know: 25 }, say: 'On the chart they write: “Island. Please do not wake.”' }] },
    reef: { n: 'Bells under the water', sc: 'reef', sea: [2, 3], text: 'It is quite clear, and it is coming from below: a slow bell, and then another. Down there, between the coral, are roofs.', choices: [
      { t: 'Dive for what is there', luck: .55, gain: { goods: 2, fame: 10 }, say: 'They come up with their arms full of silver plates, hardly scratched. An octopus had been keeping them clean.', or: { gain: { slow: 15, fame: 5 }, say: 'The octopus is not giving anything back. It keeps one boot as well.' } },
      { t: 'Mark the reef for other ships', gain: { know: 25, fame: 10 }, say: 'Nobody will ever run aground here again, and nobody will ever know how close they came.' },
      { t: 'Ring the ship’s bell in answer', gain: { fame: 20 }, say: 'They ring once. A moment later, very far down, so does somebody else.' }] },
    icefield: { n: 'The sea goes white', sc: 'floes', sea: [3, 3], text: 'Ice from one side of the world to the other, creaking to itself. Straight ahead a channel runs into it, narrow and very blue.', choices: [
      { t: 'Go the long way round', cost: { food: 1 }, gain: { fame: 5 }, say: 'It is cold and dull and safe. Everybody knits.' },
      { t: 'Take the blue channel', luck: .5, gain: { fast: 30, fame: 15 }, say: 'Walls of blue glass go by on both sides, close enough to touch. Then there is open sea, and everybody breathes out.', or: { gain: { slow: 30, fame: 10 }, say: 'It is a dead end, with a seal in it. It takes a day to turn the ship around, and the seal watches all of it.' } },
      { t: 'Break a way through with beams', cost: { timber: 1 }, gain: { fast: 15, fame: 10 }, say: 'They push the ice aside with long poles, floe by floe, and sing to keep time.' },
      { t: 'Send the pilot up the mast', who: 'pilot', gain: { fast: 25, fame: 10 }, say: '“Left at the one like a castle,” Tamsin calls. “Right at the one like my aunt.”' }] },
    stars: { n: 'Stars that nobody knows', sc: 'stars', sea: [3, 3], text: 'The Plough has gone under the edge of the sea. Up here the sky is full of strangers, very bright, and not one of them has a name.', choices: [
      { t: 'Name them after people at home', gain: { fame: 30 }, say: 'There is a Baker now, and a Three Sisters, and a small red one called Mind the Step.' },
      { t: 'Write down where each one stands', gain: { know: 35 }, say: 'It takes four nights and all the ink. A scholar at home will cry when she sees it.' },
      { t: 'Steer by them', who: 'pilot', gain: { fast: 25 }, say: 'Tamsin lies on her back on the deck for an hour. “That one does not move,” she says. “That one will do.”' }] },
  };

  /* ---------- the nine lands ----------
     first: what happens the first time, with choices as at sea. again: what is told on later visits. bring: the question at the end. */
  const LAND = {
    gulls: { text: 'White towers stand straight up out of the sea, and every ledge is somebody’s front door. A hundred thousand birds are all talking at once. One of them has landed on the captain’s hat, and will not discuss it.', choices: [
      { t: 'Climb to the top', gain: { fame: 10, know: 10 }, say: 'From up there you can see three new coasts and the curve of the world. You can also see your ship, which has turned white.' },
      { t: 'Row into the singing cave', gain: { fame: 15 }, say: 'The waves breathe in and out, and the whole cave hums one deep note. They sit in the boat and listen until the tide turns.' },
      { t: 'Count the birds', who: 'naturalist', gain: { know: 30 }, say: '“Ninety-eight thousand, four hundred and six,” says Dorothea. “Seven. No. I shall start again.”' }], again: 'The birds remember the ship, or at least the biscuits. The towers are as loud as ever.', bring: 'What shall we take home from the stacks?' },
    reeds: { text: 'A whole village stands on legs in the shallow water. The streets are boats, and the market comes to your door. They have been watching your sails since Tuesday, and there is soup.', choices: [
      { t: 'Stay for the soup', gain: { fame: 10, food: 1 }, say: 'It is eel, and it is wonderful. There is so much left over that they send it along in a crate.' },
      { t: 'Help them set a new post', cost: { timber: 1 }, gain: { fame: 25 }, say: 'Everybody stands in the mud to their waists and pushes. The house on top stops leaning for the first time in thirty years.' },
      { t: 'Trade songs with the ferrywomen', who: 'teller', gain: { fame: 25, know: 10 }, say: 'They have one about a wall of painted horses, far to the east. Corin makes them sing it twice, and writes down the way.' }], again: 'Lamps come out on the water to meet you. Somebody has kept your bowls.', bring: 'They press things into your hands. What shall we take?' },
    orchard: { text: 'Row after row of old apple trees, heavy with fruit, and nobody. There are gates, neatly shut, and a path that somebody has swept. Up on the hill, something woolly is looking down at you.', choices: [
      { t: 'Find out who sweeps the path', gain: { fame: 15, know: 5 }, say: 'It is the goats. They like the leaves. They walk up and down it all day, dragging their wool behind them.' },
      { t: 'Pick apples for the voyage home', gain: { food: 2 }, say: 'Two crates of them, red and cold and sharp. The ship smells like a kitchen in October.' },
      { t: 'Bake a pie, and wait', who: 'cook', cost: { food: 1 }, gain: { fame: 35 }, say: 'By sunset a very old man has come out of the woods with a spoon. He planted all of it, and he has not had a pie since.' }], again: 'The gates are shut and the path is swept. There are more apples than ever.', bring: 'What shall we take home from the orchard?' },
    lanterns: { text: 'Thirty small islands, and on each of them lights are climbing up the trees by themselves. The people here work at night and sleep through the heat of the day. They have just had breakfast, and it is dark.', choices: [
      { t: 'Join the night market', cost: { goods: 1 }, gain: { res: { g: 260 }, fame: 10 }, say: 'You can sell anything here, if you can sell it in a whisper. The children are asleep. No, they are not.' },
      { t: 'Play the harbour master at chess', luck: .5, gain: { fame: 45 }, say: 'It takes all night. He looks at the board for a long time, and then he laughs and rings the harbour bell for you.', or: { gain: { fame: 15 }, say: 'It takes nine moves. He is very kind about it.' } },
      { t: 'Ask how the lights grow', gain: { know: 25 }, say: 'You feed them ash, and you must never, ever thank them out loud. Nobody can say why.' }], again: 'The lamps are lit, and the harbour master has set up the board.', bring: 'The islanders have two parting gifts to offer. Which shall we take?' },
    cliffs: { text: 'The wall runs for miles, and it is covered with horses. They are painted in red and black, thousands of them, galloping. The newest is still wet. There is a boy on a rope with a brush in his teeth, trying to look as if he lives here.', choices: [
      { t: 'Paint your ship on the wall', gain: { fame: 30 }, say: 'He shows them how to hold the brush. Your little ship sails along under the horses now, and it will do so for ten thousand years.' },
      { t: 'Learn how to make the red', gain: { know: 30 }, say: 'Crushed stone, egg, and something he will only call grandmother’s secret. It does not wash off. The whole crew can confirm it.' },
      { t: 'Build him a proper scaffold', cost: { timber: 1 }, gain: { fame: 30, know: 10 }, say: 'He can reach the empty part at the top now. His people have been wondering about it for six hundred years.' }], again: 'There are new horses on the wall, and one of them is looking at your ship.', bring: 'The painters come down to say goodbye. What shall we take?' },
    tortoise: { text: 'A long green shore, and a great many round boulders. One of the boulders is eating a bush. A lady with a teapot is sitting on another. She has been expecting you, she says, but there is no rush. There is never any rush.', choices: [
      { t: 'Sit down and have some tea', gain: { fame: 20, slow: 10 }, say: 'It seems like an hour. It was three days. Nobody can remember being so well rested.' },
      { t: 'Ask the oldest tortoise a question', gain: { know: 35 }, say: 'It thinks until the evening. Then it draws one slow line in the sand, and the scholars at home will argue about that line for years.' },
      { t: 'Race one', luck: .3, gain: { fame: 50 }, say: 'It wins by a nose, because you stopped to tie your shoe. No, wait. You won! Nobody has ever won. They carry you round the tea garden.', or: { gain: { fame: 15 }, say: 'It is the old story. You stopped for a rest.' } }], again: 'The lady has kept the pot warm. The boulders have moved about a yard.', bring: 'She will not let you leave with empty hands. What shall we take?' },
    ice: { text: 'Behind the last wall of ice there is steam. Hot springs run through the snow, and wherever they run there are flowers. It is winter on your left hand and summer on your right. Something small and white has just run off with a glove.', choices: [
      { t: 'Bathe in the warm springs', gain: { fame: 25 }, say: 'They sit up to their chins while snow settles on their hats. The ship’s boy asks if they could all just live here.' },
      { t: 'Measure how warm the ground is', gain: { know: 45 }, say: 'There is a fire under the whole world, and here the lid is thin. It takes six pages to say so properly.' },
      { t: 'Follow the glove', luck: .6, gain: { fame: 45 }, say: 'It leads to a den lined with four hundred gloves, not one of them a pair, and six cubs asleep on top.', or: { gain: { fame: 15 }, say: 'It is a very fast little thief. The other glove goes too.' } }], again: 'Snow on the left, flowers on the right. Everybody has brought spare gloves.', bring: 'The hold is cold, but it can be warmed. What shall we take?' },
    mountain: { text: 'It mutters in its sleep. By day there is a thread of smoke, and by night the clouds above it glow red. The people who live on its side are very cheerful, and never put anything heavy on a high shelf.', choices: [
      { t: 'Climb up and look in', gain: { fame: 45 }, say: 'It is like looking into the sun’s kitchen. They come down with no eyebrows, and with a story that nobody will ever be able to better.' },
      { t: 'Help them move the village lower', cost: { timber: 2 }, gain: { fame: 60, know: 10 }, say: 'Forty houses in five days, and the bakery first. That night the mountain clears its throat. Nobody is there to hear it.' },
      { t: 'Ask what it says in its sleep', who: 'teller', gain: { fame: 30, know: 25 }, say: 'An old woman puts her ear to the ground. “It is counting,” she says. “It has a long way to go yet. Have a bun.”' }], again: 'It is still muttering. The village has a new bakery, and the buns are cooked on the mountain itself.', bring: 'They tie flowers to your mast. What shall we take?' },
    city: { text: 'It is real. The towers come up out of the morning one after another, white and gold, and a thousand boats come out to meet you. A very small girl in a very large hat reads out a speech. Your town, she says, is in their old songs. They had begun to think that somebody made it up.', choices: [
      { t: 'Tell them about your town', gain: { fame: 60 }, say: 'You tell them about the hearth, and the first cottage, and the bread on market days. The whole square is silent. Then a man at the back asks how you make the bread.' },
      { t: 'Spend a week in the great library', gain: { know: 80 }, say: 'There is a book about every single thing. There is an empty shelf as well, with a little brass sign. It has the name of your town on it.' },
      { t: 'Bring gifts for everybody', cost: { goods: 3 }, gain: { fame: 90, res: { g: 300 } }, say: 'It is only honest cloth and honest pots. They put them behind glass, and hold a holiday.' }], again: 'The girl’s hat nearly fits her now. She has written a longer speech.', bring: 'The city gives every ship one thing to remember it by. What shall we take?' },
  };

  /* ---------- the harbour ---------- */
  const harbour = (s, p) => s.blds.find(b => b.p === p && b.t === 'harbour' && b.stage && !b.dead) || null;
  const stage = (s, p) => { const b = harbour(s, p); return b ? Math.min(4, b.stage) : 0; };
  const state = (s, p) => { const E = PC().of(s, p); if (!E) return null; const S = E.sea = E.sea || {}; for (const k of ['been', 'met']) if (!S[k]) S[k] = {}; for (const k of ['ships', 'logs']) if (!S[k]) S[k] = []; S.n = S.n || 0; return S; }; // missing in older saves
  const peek = (s, p) => { const E = PC().of(s, p); return (E && E.sea) || { been: {}, met: {}, ships: [], logs: [], n: 0 }; }; // the same for looking, which must not change anything
  const charted = (s, p) => Object.keys(LANDS).filter(l => peek(s, p).been[l]).length;
  const finds = (s, p) => s.players[p].finds || {};
  const need = (sea, crew) => V.food[sea] - (crew.includes('cook') ? V.cook[sea] : 0); // crates of food for the whole way
  const time = (sea, crew, P) => Math.round(V.leg[sea] * (crew.includes('pilot') ? V.pilot : 1) * (P && P.disc && P.disc.steamships ? D.DISC.steamships.sea : 1)); // seconds each way, if nothing happens
  const price = (crew, hold) => { const c = {}, add = (q, n) => { for (const r in q) c[r] = (c[r] || 0) + q[r] * n; }; for (const k of crew) add(CREW[k].cost, 1); for (const k of HOLD) if (hold[k]) add(CRATES[k].cost, hold[k]); return c; };
  function lock(s, p, id) { // why no ship can go there; null when one can
    const L = LANDS[id], S = peek(s, p), n = stage(s, p); if (!n) return 'Needs a Grand Harbour';
    if (L.from && !L.from.some(k => S.been[k])) return 'Nobody knows the way yet. Chart ' + L.from.map(k => LANDS[k].n).join(' or ').replace(/ or (?=.* or )/g, ', ') + ' first';
    if (n < V.stage[L.sea]) return `Too far for your ships. Finish ${PROJECTS.harbour.stages[V.stage[L.sea] - 1].n.toLowerCase()} at the harbour first`;
    if (S.ships.some(v => v.to === id)) return 'A ship is on its way there already';
    return S.ships.length >= V.ships[n] ? (S.ships.length > 1 ? 'Both your ships are at sea' : 'Your ship is at sea') : null;
  }

  /* ---------- the voyage ---------- */
  function marks(n) { return Array.from({ length: n }, (_, i) => (i + 1) / (n + 1)); }
  function leg(s, v, dir, p) { // sets out; half of the food is eaten on each leg
    const L = LANDS[v.to], all = need(L.sea, v.crew), eat = dir === 'out' ? Math.ceil(all / 2) : Math.floor(all / 2), short = Math.max(0, eat - v.hold.food);
    v.hold.food = Math.max(0, v.hold.food - eat); v.leg = dir; v.left = v.all = time(L.sea, v.crew, s.players[p]) + short * V.hungry; v.marks = marks(dir === 'out' ? V.out[L.sea] : V.back[L.sea]); if (short) v.log.push({ k: 'hungry', n: short });
  }
  function run(s, p) { // once a second
    const E = PC().of(s, p); if (!E.sea || !E.sea.ships.length) return; const S = state(s, p);
    for (const v of S.ships.slice()) {
      if (v.ask) continue; v.left--;
      if (v.marks.length && 1 - v.left / v.all >= v.marks[0]) { v.marks.shift(); const id = event(s, S, v); if (id) { S.met[id] = (S.met[id] || 0) + 1; ask(s, p, v, 'sea', id, 'first'); continue; } }
      if (v.left <= 0) { if (v.leg === 'out') ask(s, p, v, 'land', v.to, S.been[v.to] ? 'bring' : 'first'); else home(s, p, S, v); }
    }
  }
  function event(s, S, v) { // something that has happened least often so far
    const sea = LANDS[v.to].sea, l = Object.keys(SEA).filter(id => SEA[id].sea[0] <= sea && SEA[id].sea[1] >= sea && !v.log.some(e => e.id === id)); if (!l.length) return null;
    const few = Math.min(...l.map(id => S.met[id] || 0)), m = l.filter(id => (S.met[id] || 0) === few); return m[s.rand() * m.length | 0];
  }
  function ask(s, p, v, k, id, node) { v.ask = { k, id, node }; v.at = s.tick; s.emit('voyage', { p, n: v.n, k: 'ask', text: `${name(v)}: ${title(v.ask)}` }); }
  const name = v => SHIPS[v.n].replace(/^t/, 'T'), title = a => (a.k === 'sea' ? SEA[a.id].n : LANDS[a.id].n);

  function choices(s, p, v) { // what can be answered now: { t, who, cost, luck, gain, say, or, find }
    const a = v.ask; if (a.k === 'sea') return SEA[a.id].choices; if (a.node === 'first') return LAND[a.id].choices;
    const L = LANDS[a.id], out = peek(s, p).ships.flatMap(o => o.got.finds), left = L.finds.filter(f => !finds(s, p)[f] && !out.includes(f)), one = left.map(f => ({ t: FINDS[f].n, find: [f] }));
    if (left.length > 1) { const free = v.crew.includes('naturalist') && left.some(f => FINDS[f].kind !== 'treasure'); one.push({ t: 'Both of them', find: left, cost: free ? null : { goods: V.both }, free }); }
    if (!left.length) one.push({ t: 'Learn all we can', gain: { know: V.know[L.sea] }, say: 'They come back to the ship with full notebooks.' }, { t: 'Give a feast for old friends', cost: { food: 1 }, gain: { fame: V.fame[L.sea] }, say: 'It goes on until somebody falls in the harbour.' }, { t: 'Just trade, and sail', gain: {}, say: 'Quick handshakes all round, and out with the tide.' });
    return one;
  }
  function why(v, C) { // why this answer is not possible
    if (C.who && !v.crew.includes(C.who)) return `Needs a ${CREW[C.who].n.toLowerCase()} aboard`;
    for (const k in C.cost || {}) if (v.hold[k] < C.cost[k]) return `Needs ${crates(C.cost[k], k)}`; return null;
  }
  const crates = (n, k) => `${n} ${n === 1 ? 'crate' : 'crates'} of ${CRATES[k].n.toLowerCase()}`;
  function take(v, g) { // what an answer brings. Goods and renown come home with the ship
    for (const k of HOLD) if (g[k]) v.hold[k] += g[k]; const d = (g.slow || 0) - (g.fast || 0); if (d && v.left > 0) { v.left = Math.max(4, v.left + d); v.all = Math.max(v.all, v.left); } else if (d) v.late = (v.late || 0) + d; // in port it counts for the way home
    for (const k of ['fame', 'know', 'folk']) if (g[k]) v.got[k] = (v.got[k] || 0) + g[k]; for (const r in g.res || {}) v.got.res[r] = (v.got.res[r] || 0) + g.res[r];
  }
  function answer(s, p, v, i) {
    const a = v.ask, C = choices(s, p, v)[i], ok = C.luck == null || s.rand() < C.luck, R = ok ? C : C.or, e = { k: a.k, id: a.id, node: a.node, i, ok };
    for (const k in C.cost || {}) v.hold[k] -= C.cost[k]; if (C.find) { e.finds = C.find.slice(); v.got.finds.push(...C.find); } else if (a.node === 'bring') e.t = C.t; take(v, R.gain || {}); v.log.push(e); v.ask = null; v.at = s.tick;
    s.emit('voyage', { p, n: v.n, k: 'said' }); if (a.k !== 'land') return; if (a.node === 'first') return ask(s, p, v, 'land', a.id, 'bring');
    if (v.hold.goods) { const n = v.hold.goods, g = Math.round(n * V.sell[LANDS[v.to].sea] * (v.crew.includes('merchant') ? V.merchant : 1)); v.hold.goods = 0; v.got.res.g = (v.got.res.g || 0) + g; v.log.push({ k: 'sold', n, g }); }
    leg(s, v, 'home', p); if (v.late) { v.left = v.all = Math.max(10, v.all + v.late); delete v.late; }
  }
  function home(s, p, S, v) { // everything is carried ashore
    const P = s.players[p], g = v.got, sea = LANDS[v.to].sea, fresh = !S.been[v.to]; S.been[v.to] = (S.been[v.to] || 0) + 1; S.ships.splice(S.ships.indexOf(v), 1);
    if (fresh) { g.fame = (g.fame || 0) + V.fame[sea]; g.know = (g.know || 0) + V.know[sea]; } for (const f of g.finds) g.fame = (g.fame || 0) + FINDS[f].fame; if (v.crew.includes('teller')) g.fame = Math.round((g.fame || 0) * V.teller);
    v.fresh = fresh; v.home = s.tick; if (g.fame) PC().fame(s, p, g.fame);
    if (g.know) { const T = P.study; if (T.cur) T.got[T.cur] = (T.got[T.cur] || 0) + g.know; else T.spare = (T.spare || 0) + g.know; }
    for (const r in g.res) P.res[r] += g.res[r]; for (const k of ['food', 'timber']) if (v.hold[k]) for (const r in CRATES[k].cost) { const n = v.hold[k] * CRATES[k].cost[r]; P.res[r] += n; (g.left = g.left || {})[r] = n; } // what was not needed goes back into the stores
    if (g.finds.length) { P.finds = P.finds || {}; for (const f of g.finds) P.finds[f] = s.tick || 1; s.uc = {}; s.count(); }
    const b = harbour(s, p), t = PC().town(s, p), at = b || t; for (let k = 0; at && k < (g.folk || 0); k++) { const f = s.nearFree(at.x + at.sz / 2 + k, at.y + at.sz + .7, p, 20); if (f) { const u = s.addUnit('villager', p, f[0], f[1]); s.emit('trained', { t: 'villager', x: u.x, y: u.y, p, id: u.id }); } }
    for (const k of ['ask', 'marks', 'left', 'all', 'leg']) delete v[k]; S.logs.unshift(v); if (S.logs.length > LOGS) S.logs.pop();
    s.emit('voyage', { p, n: v.n, k: 'home', to: v.to, fresh, x: at ? at.x + at.sz / 2 : null, y: at ? at.y + at.sz / 2 : null, text: `${name(v)} is home from ${LANDS[v.to].n.replace(/^The /, 'the ')}` });
  }

  /* ---------- orders ---------- */
  function cmd(s, p, o) {
    const S = PC().of(s, p) && state(s, p); if (!S) return 'Only in peaceful games';
    if (o.c === 'helm') { // {c: 'helm', n, i, at}: answer i to what ship n has met. at guards against answering a later question by mistake
      const v = S.ships.find(q => q.n === o.n); if (!v || !v.ask) return 'The ship needs no answer just now'; if (o.at != null && o.at !== v.at) return 'The ship has sailed on'; const C = Number.isInteger(o.i) && choices(s, p, v)[o.i]; if (!C) return 'Choose an answer';
      const no = why(v, C); if (no) return no; answer(s, p, v, o.i); return true;
    }
    // {c: 'sail', to, crew: [ids], hold: {food, timber, goods}}
    if (!has(LANDS, o.to)) return 'Choose a land'; const no = lock(s, p, o.to); if (no) return no; const n = stage(s, p), sea = LANDS[o.to].sea, crew = Array.isArray(o.crew) ? o.crew : [], hold = {};
    if (crew.some((k, i) => !has(CREW, k) || crew.indexOf(k) !== i)) return 'Choose a crew'; if (crew.length > V.berths[n]) return `There are berths for only ${V.berths[n]}`;
    const busy = crew.find(k => S.ships.some(v => v.crew.includes(k))); if (busy) return `${CREW[busy].who} is at sea already`;
    for (const k of HOLD) { const c = o.hold && o.hold[k]; hold[k] = Number.isInteger(c) && c > 0 ? c : 0; } if (HOLD.reduce((t, k) => t + hold[k], 0) > V.hold[n]) return `The hold takes only ${V.hold[n]} crates`;
    if (hold.food < need(sea, crew)) return `They need at least ${crates(need(sea, crew), 'food')}`;
    const c = price(crew, hold), m = s.missing(p, c); if (m) return 'Not enough ' + RES_NAME[m].toLowerCase(); s.pay(p, c);
    const v = { n: S.ships.some(q => q.n === 0) ? 1 : 0, to: o.to, crew: crew.slice(), hold, log: [], got: { finds: [], res: {} }, ask: null, at: s.tick }; leg(s, v, 'out', p); S.ships.push(v); S.n++;
    s.emit('voyage', { p, n: v.n, k: 'sail', to: v.to, text: `${name(v)} has set sail` }); return true;
  }

  /* ---------- words for the interface ---------- */
  function gainText(g) {
    const L = []; if (!g) return ''; if (g.fast) L.push('a quicker voyage'); if (g.slow) L.push('a longer voyage'); for (const k of HOLD) if (g[k]) L.push(crates(g[k], k)); if (g.fame) L.push(`${g.fame} renown`); if (g.know) L.push(`${g.know} knowledge`);
    for (const r in g.res || {}) if (g.res[r]) L.push(`${g.res[r].toLocaleString('en')} ${RES_NAME[r].toLowerCase()}`); if (g.folk) L.push(g.folk === 1 ? 'a villager joins you' : `${g.folk} villagers join you`); const t = L.join(', '); return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function entry(e) { // one line of a ship's log: { n (heading), sc, did, say, gain, ok }, or null for something this version does not know
    if (e.k === 'hungry') return { n: 'Short of food', say: `They were ${crates(e.n, 'food')} short, and stopped to fish. It took longer.` }; if (e.k === 'sold') return { n: 'Trade', say: `They sold ${crates(e.n, 'goods')} for ${e.g.toLocaleString('en')} gold.` };
    const T = e.k === 'sea' ? SEA[e.id] : LAND[e.id]; if (!T || (e.k === 'land' && !LANDS[e.id])) return null; const n = e.k === 'sea' ? T.n : LANDS[e.id].n, sc = e.k === 'sea' ? T.sc : e.id;
    if (e.node === 'bring') { const l = (e.finds || []).filter(f => FINDS[f]); return { n, sc, finds: l, did: l.length ? 'Brought aboard: ' + l.map(f => FINDS[f].n.replace(/^The /, 'the ')).join(' and ') : e.t, say: '', ok: true }; }
    const C = T.choices[e.i]; if (!C) return null; const R = e.ok === false ? C.or || C : C; return { n, sc, did: C.t, say: R.say, gain: gainText(R.gain), ok: e.ok !== false };
  }
  function view(s, p, n) { // what the window shows about ship n, or null when it is in port
    const S = peek(s, p), v = S.ships.find(q => q.n === n); if (!v) return null; const L = LANDS[v.to], o = { n, name: name(v), to: v.to, land: L.n, known: !!S.been[v.to] || v.leg === 'home' || (v.ask && v.ask.k === 'land'), leg: v.leg, left: v.left, part: v.ask && v.ask.k === 'land' ? 1 : 1 - v.left / v.all, crew: v.crew, hold: v.hold, got: v.got, log: v.log, at: v.at, ask: null };
    if (v.ask) {
      const a = v.ask, bring = a.node === 'bring', more = bring && choices(s, p, v).some(C => C.find);
      o.ask = { title: title(a), sc: a.k === 'sea' ? SEA[a.id].sc : a.id, bring, text: a.k === 'sea' ? SEA[a.id].text : bring ? (S.been[a.id] ? LAND[a.id].again + ' ' : '') + (more ? LAND[a.id].bring : 'Everything there was to bring home is home already. How shall we spend the visit?') : LAND[a.id].text,
        choices: choices(s, p, v).map((C, i) => ({ i, t: C.t, who: C.who || null, cost: C.cost || null, luck: C.luck || null, find: C.find || null, lock: why(v, C), gain: C.find ? C.find.map(f => FINDS[f].d).join(' ') : C.luck ? `With luck: ${gainText(C.gain).toLowerCase()}. Without: ${gainText(C.or.gain).toLowerCase()}` : gainText(C.gain) })) };
    }
    return o;
  }
  const asks = (s, p) => peek(s, p).ships.filter(v => v.ask).length;

  const VOYAGES = { SEA, LAND, SHIPS, HOLD, harbour, stage, peek, charted, finds, need, time, price, lock, run, cmd, choices, gainText, entry, view, asks, crates, name };
  if (inNode) module.exports = VOYAGES; else root.VOYAGES = VOYAGES;
})(typeof window !== 'undefined' ? window : globalThis);
