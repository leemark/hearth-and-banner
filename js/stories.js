'use strict';
/* Neighbour stories: small tales with choices, told by the computer-run towns of a peaceful game. No DOM.
   This file holds the stories as data (ALL) and the little engine that runs them; "Neighbour stories" in CONTRACT.md explains both.

   One person's stories live beside their other peaceful state, PEACE.of(sim, p), as plain JSON, and are missing in older saves:
     tales  {q: tale}     the story neighbour q is telling now
     told   {id: {n, at, q, pick}}  stories that have ended: how often, when, with whom, and the last choice made
     later  {id: tick}    put off with "Not now" until then
     bond   {q: n}        stories shared with q. BOND_NEED of them are needed to become allies
     taleAt tick          when the next story may begin
   tale = { id, p (whose), node, v (variant), o (another neighbour in it), at, job }.
   job  = { c (index of the choice that began it), k, left | need, got | base | site }, or null while an answer is awaited. */
(function (root) {
  const inNode = typeof module !== 'undefined';
  const D = root.DATA || require('./data.js');
  const PC = () => root.PEACE || require('./peace.js');
  const { BUILDINGS, BOONS, RES, RES_NAME, STORY_XP, FRIENDSHIP: B } = D, { hyp } = D.EXACT;
  const SEC = 20, MIN = 60 * SEC, BOND_NEED = 4;
  const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

  /* ---------- the stories ----------
     Story: n title, age (first age it may come in), who (only these neighbours tell it), again (minutes before it may return; without it, once a game),
       after [story, choices that lead here], ok(s, p, q) another condition, at(s, p, q) a place that has to exist, two (needs another neighbour you know),
       vars (number of variants), nodes {start, ...}.
     Node: line (what the neighbour says out loud), text (what the window tells), choices. A node may be a function of (tale, times told before).
       Words may be one string, or one for each neighbour: {ysolde, hask, maerwen}. {other} is the other neighbour in the tale.
     Choice: t label, cost, need(s, p) reason it is not possible, job (something to do first), to (the node that follows), or
       gain and say (how it ends); hide keeps the reward a surprise; off puts the story off.
     Job k: find (the Captain walks to a place), work (villagers build at a place), build (finish a building b), study (seconds of scholars' time), wait, fair.
     Gain: warm (friendship), others (friendship with every other neighbour), fame, know, res, boon (see BOONS in data.js), folk, sheep, xp, cool (the other neighbour likes you less). */
  const OFF = { t: 'Not now', off: 1 };
  const room = n => (s, p) => (s.players[p].pop + n > s.players[p].cap ? `Needs room for ${n} more` : null);
  const RIDDLES = [
    ['I have a bed and never sleep, and a mouth and never eat.', ['A miller', 'A river', 'An empty house'], 1],
    ['The more you take away from me, the bigger I grow.', ['A hole', 'A debt', 'A loaf'], 0],
    ['I run all the way around the town and never move a foot.', ['A rumour', 'The night watch', 'The town wall'], 2],
    ['I speak every tongue there is, but only when somebody speaks first.', ['A parrot', 'An echo', 'A good servant'], 1],
    ['I am lighter than a feather, yet the strongest smith cannot hold me for ten minutes.', ['A breath', 'A spark', 'A promise'], 0],
  ];
  const ALL = {
    caravan: { n: 'The lost caravan', age: 1, again: 14, nodes: {
      start: { line: 'One of our wagons never came home.', text: { ysolde: 'Six bolts of blue cloth and my best driver, gone since the last market day. The road is long and I have nobody left to send. Would your Captain look for them?', hask: 'A wagon of mine is overdue. The driver is never late. I dislike asking, so I shall ask once. Will your Captain look?', maerwen: 'We sent a wagon of saplings and books, and no word has come back. The driver has two small children. Could your Captain search for them?' }, choices: [
        { t: 'Send the Captain to look', job: { k: 'find', t: 'caravan', guard: 1, d: 'Send your Captain to the broken wagon' }, to: 'found' },
        { t: 'Send food for the family instead', cost: { f: 80 }, gain: { warm: 4, fame: 5 }, say: 'That was kindly done. We will keep looking.' }, OFF] },
      found: { line: 'Your Captain has found our wagon!', text: 'The axle is broken, but the driver is safe under the canvas, and cross about the rain. The cargo is still good. It could be home by nightfall with a new axle.', choices: [
        { t: 'Mend the axle and see it home', cost: { w: 60 }, gain: { warm: 12, fame: 15 }, say: 'Home, and not one crate missing! I will not forget it.' },
        { t: 'Send it home, and keep a share for your trouble', gain: { warm: 5, res: { g: 200 } }, say: 'A fair price for the finding. Fair enough.' }] } } },

    bridge: { n: 'A bridge between us', age: 2, at: crossing, nodes: {
      start: { line: 'Must we always walk around the water?', text: 'Our carts go the long way around that water every single day. There is a narrow place where a bridge could stand. Your villagers and mine could raise it together, and it would be there for our grandchildren.', choices: [
        { t: 'Build it together', cost: { w: 200, s: 100 }, job: { k: 'work', t: 'bridge', work: 220, d: 'Send villagers to build the bridge' }, to: 'name' },
        { t: 'Pay for a ferry boat', cost: { g: 80 }, gain: { warm: 5, fame: 5 }, say: 'A boat will do for now. The goats will not like it.' }, OFF] },
      name: { line: 'It stands! Now, what shall we call it?', text: 'The last stone is in and the first cart has already crossed. Both towns came to look. Somebody has to choose a name before the masons carve one of their own.', choices: [
        { t: 'Name it after your neighbour', gain: { warm: 18, fame: 15 }, say: 'After me? Well. I shall have to cross it every day now.' },
        { t: 'Name it after your own town', gain: { warm: 10, fame: 40 }, say: 'It is a good name. Everybody who crosses will know who built it.' },
        { t: 'Name it after the oldest mason', gain: { warm: 12, fame: 10, boon: 'masons' }, say: 'She wept, you know. Her whole guild wants to work for you.' }] } } },

    fair: { n: 'The harvest fair', age: 2, again: 10, nodes: {
      start: (t, n) => ({ line: 'The harvest is in. Shall we have a fair?', text: n ? 'People still talk about the last fair. They want another, and they want it bigger: more tables, more lanterns, and somebody has promised a dancing bear that is really two cousins in a coat.' : 'The barns are full and everybody is tired of working. One of our towns should hold a fair, with long tables, music and lanterns in the trees. The question is where.', choices: [
        { t: 'Hold it in your town', cost: { f: 250 * (n + 1), g: 60 * (n + 1) }, job: { k: 'fair', sec: 90, d: 'The fair is on in your town' }, gain: { warm: 12, others: 5, fame: 30 + 10 * Math.min(5, n) }, say: 'My feet ache and my voice is gone. What a fair!' },
        { t: 'Travel to theirs with gifts', cost: { f: 80 * (n + 1) }, job: { k: 'fair', sec: 60, there: 1, d: 'Your people are at the fair' }, gain: { warm: 10, fame: 8 }, say: 'Your people danced until morning. Come again next year!' }, OFF] }) } },

    travellers: { n: 'Folk on the road', age: 1, nodes: {
      start: { line: 'There are families on the road tonight.', text: 'A river burst its banks in the hill country, and three families have walked for nine days with all they own on their backs. My houses are full. They are asking whether there is room by your fires.', choices: [
        { t: 'Take them in', need: room(3), gain: { warm: 6, fame: 10, folk: 3 }, say: 'They are on their way to you. Be good to them.' },
        { t: 'Send them off with food and blankets', cost: { f: 120 }, gain: { warm: 7, fame: 8 }, say: 'It will see them to the coast. Thank you.' }, OFF] } } },
    thanks: { n: 'What the travellers carried', age: 1, after: ['travellers', [0, 1]], nodes: {
      start: { line: 'Do you remember the families from the hills?', text: 'They have found their feet, and their eldest wants to thank you. She carried two things through the flood: a pouch of seed from the old terraces, and a very long song about them. She would like you to choose.', choices: [
        { t: 'Ask for the seeds', gain: { warm: 4, boon: 'seeds' }, say: 'She has planted the first row for you already.' },
        { t: 'Ask for the song', gain: { warm: 4, fame: 40 }, say: 'Your name is in the last verse now. It is a long verse.' }] } } },

    flock: { n: 'A flock astray', age: 1, nodes: {
      start: { line: 'Has anybody seen forty sheep?', text: { ysolde: 'Our shepherd fell asleep in the sun, and the whole flock walked off without him. That wool was to be our winter cloth.', hask: 'My flock has wandered off. Forty sheep. How does one lose forty sheep? Do not answer that.', maerwen: 'The gate was left open and the flock has gone to see the world. The little shepherd is crying in my kitchen.' }, choices: [
        { t: 'Send the Captain after them', job: { k: 'find', t: 'fold', d: 'Send your Captain to the stray flock' }, to: 'found' },
        { t: 'Send wood for a better gate', cost: { w: 70 }, gain: { warm: 5 }, say: 'A gate that closes. What a thought. Thank you.' }, OFF] },
      found: { line: 'You found them!', text: 'There they are, in a hollow full of clover, not sorry at all. Your Captain counts forty, and then four lambs that were not there before.', choices: [
        { t: 'Bring every last one home', gain: { warm: 12, fame: 10 }, say: 'Forty and four! The shepherd has kissed every one of them.' },
        { t: 'Ask to keep the lambs', gain: { warm: 6, sheep: 4 }, say: 'Take them, you have earned them. Mind the gate.' }] } } },

    wedding: { n: 'A garden for a wedding', age: 1, ok: (s, p) => !s.lock(p, 'b', 'garden'), nodes: {
      start: { line: 'We have a wedding, and nowhere pretty to hold it.', text: 'My cook’s daughter is marrying one of your carters. They met over a dropped crate of eggs. They would like to be married in your town, somewhere with flowers.', choices: [
        { t: 'Plant them a new garden', job: { k: 'build', b: 'garden', d: 'Plant a new garden in your town' }, gain: { warm: 11, fame: 25 }, say: 'Not a dry eye. The garden smelled of roses and spilled cider.' },
        { t: 'Send a cake', cost: { f: 100 }, gain: { warm: 6, fame: 5 }, say: 'Four layers! They saved you a slice. Most of a slice.' }, OFF] } } },

    riddle: { n: 'A riddle for a purse', age: 1, who: ['hask'], again: 7, vars: RIDDLES.length, nodes: {
      start: t => ({ line: 'You look clever. Prove it.', text: `One riddle. If you know it, 150 gold is yours. If you do not, you owe me nothing but the look on your face. “${RIDDLES[t.v][0]}” What am I?`, choices: RIDDLES[t.v][1].map((a, i) => (i === RIDDLES[t.v][2] ? { t: a, hide: 1, gain: { warm: 8, res: { g: 150 } }, say: 'Hm! Correct. Here is your purse. I shall find a harder one.' } : { t: a, hide: 1, gain: { warm: 4 }, say: `Ha! No. It was ${RIDDLES[t.v][1][RIDDLES[t.v][2]].toLowerCase()}. That face was worth the asking.` })).concat(OFF) }) } },

    dyes: { n: 'The colour nobody has', age: 2, who: ['ysolde'], nodes: {
      start: { line: 'I have dreamed of a colour, and I must have it.', text: 'It is somewhere between plum and thunder. My dyers can make it from a stone that is only found out in the wild, or we could buy powder at a wicked price from a man with one eyebrow.', choices: [
        { t: 'Send the Captain for the stone', job: { k: 'find', t: 'outcrop', guard: 1, d: 'Send your Captain to the strange stones' }, to: 'found' },
        { t: 'Pay the man with one eyebrow', cost: { g: 150 }, gain: { warm: 8, fame: 10 }, say: 'It is perfect. He asked after you. I would not write back.' }, OFF] },
      found: { line: 'That is it! That is the colour!', text: 'The stones are purple right through, and your Captain’s gloves will never be the same. There is enough here for two towns.', choices: [
        { t: 'Share the secret, and sell the cloth together', gain: { warm: 9, boon: 'dyes' }, say: 'Every market will want it, from both of us.' },
        { t: 'Give it all to Ysolde', gain: { warm: 15, fame: 15 }, say: 'All of it? Then the first cloak is yours.' }] } } },

    mine: { n: 'Water in the mine', age: 2, who: ['hask'], nodes: {
      start: { line: 'My best mine is full of water.', text: 'The miners broke into a spring. It needs a new drain, dug by people who are not afraid of getting wet. Mine are afraid. Lend me your villagers, or lend me your purse.', choices: [
        { t: 'Lend him villagers', cost: { w: 80 }, job: { k: 'work', t: 'mine', work: 160, d: 'Send villagers to drain the mine' }, to: 'dry' },
        { t: 'Lend him the purse', cost: { g: 160 }, gain: { warm: 9 }, say: 'You will have it back. Not soon. But you will be thanked now.' }, OFF] },
      dry: { line: 'Dry as a bone. Your people dig well.', text: 'The water is gone, and behind it is a seam nobody knew about. The Baron is almost smiling. He says you may have a cartload of what is down there, or his foreman for a month to teach your miners.', choices: [
        { t: 'Take the cartload', gain: { warm: 8, res: { g: 220, s: 220 } }, say: 'Heavy, is it not? Good.' },
        { t: 'Take the foreman', gain: { warm: 8, boon: 'miners' }, say: 'He shouts. Do not mind it. Listen to what he shouts.' }] } } },

    question: { n: 'The queen’s question', age: 2, who: ['maerwen'], nodes: {
      start: { line: 'My scholars cannot agree. Will you settle it?', text: 'We have one teacher and forty children. Half my court says to teach the four quickest everything we know. The other half says to teach all forty to read. They have stopped speaking at supper. What would you do?', choices: [
        { t: 'Teach all forty to read', gain: { warm: 8, fame: 30 }, say: 'So we shall. The butcher’s boy has already read us the menu.' },
        { t: 'Teach the four everything', gain: { warm: 8, know: 25 }, say: 'Then the first thing they shall do is write to your scholars.' },
        { t: 'Lend her a second teacher', need: (s, p) => (s.own(p, 'library', true) ? null : 'Needs a library'), job: { k: 'study', sec: 240, d: 'Keep villagers studying in a library' }, gain: { warm: 14, boon: 'teachers' }, say: 'Two teachers! Now they argue about who has the better one.' }, OFF] } } },

    quarrel: { n: 'Two sides of a fence', age: 2, two: 1, again: 16, nodes: {
      start: { line: 'I must complain to you about {other}.', text: 'There is a pear tree on the border. The trunk is on my side, and the pears fall on theirs. {other} calls them a gift from heaven. I call them my pears. We have agreed on one thing only, which is to ask you.', choices: [
        { t: 'The pears belong to the tree', gain: { warm: 12, cool: 6 }, say: 'Justice! I knew you had good sense.' },
        { t: 'The pears belong to whoever sweeps them up', gain: { warm: -4, otherWarm: 12 }, say: 'I see. I shall try to like that answer.' },
        { t: 'Invite both to supper, with pear tart', cost: { f: 200, g: 60 }, gain: { warm: 8, otherWarm: 8, fame: 15 }, say: 'It was a good tart. We may have been a little foolish.' }] } } },

    border: { n: 'The old border stone', age: 2, nodes: {
      start: { line: 'My grandfather hid something out there.', text: 'Long ago our two lands quarrelled over a line on a map, and somebody set up a great stone to mark it. Nobody remembers where. I would like to know what it says.', choices: [
        { t: 'Send the Captain to find it', job: { k: 'find', t: 'stone', keep: 1, d: 'Send your Captain to the old stone' }, to: 'found' }, OFF] },
      found: { line: 'You found it? What does it say?', text: 'Under the moss are two names, and under those, in smaller letters, “We were both wrong about the river.” The stone still stands straight.', choices: [
        { t: 'Carve today’s two names beside theirs', cost: { s: 60 }, gain: { warm: 12, fame: 25 }, say: 'So that somebody finds us, one day. I like that.' },
        { t: 'Clean it, and leave it as it is', gain: { warm: 9, know: 15 }, say: 'Yes. They said it better than we could.' }] } } },

    winter: { n: 'A thin winter', age: 2, again: 12, nodes: {
      start: (t, n) => { const f = 250 * (n + 1); return { line: 'The frost took half our grain.', text: 'We have counted the sacks three times and the answer does not improve. It will be a thin winter here. I would rather ask a friend than ration the children.', choices: [
        { t: 'Give them grain', cost: { f }, gain: { warm: 14, fame: 20 }, say: 'Nobody went to bed hungry. We will tell our children why.' },
        { t: 'Lend it until spring', cost: { f }, job: { k: 'wait', sec: 180, d: 'Waiting for spring, and your grain' }, gain: { warm: 6, res: { f: Math.round(f * 1.3) } }, say: 'As agreed, and a few sacks over. You trusted us.' }, OFF] }; } } },

    beacon: { n: 'A light on the hill', age: 3, nodes: {
      start: { line: 'Three wagons got lost in the fog this month.', text: 'If there were a light on the hill between us, no carter would ever lose the road again. It wants a stone tower, a good fire, and somebody stubborn to keep it burning. We have somebody stubborn.', choices: [
        { t: 'Raise the beacon together', cost: { w: 150, s: 220 }, job: { k: 'work', t: 'beacon', work: 260, d: 'Send villagers to raise the beacon' }, gain: { warm: 14, fame: 35, boon: 'beacon' }, say: 'I can see it from my window. I sleep better for it.' },
        { t: 'Hang lanterns along the road', cost: { g: 120 }, gain: { warm: 7, fame: 10 }, say: 'It looks like a string of stars. The owls are furious.' }, OFF] } } },

    apprentice: { n: 'The runaway apprentice', age: 2, nodes: {
      start: { line: 'Is there a boy with a hammer in your town?', text: 'My mason’s apprentice has run away to you. He says your buildings are better. My mason is wounded, and I am a little wounded myself. What shall we do with him?', choices: [
        { t: 'Let him stay and learn', need: room(1), gain: { warm: 3, folk: 1 }, say: 'Then teach him well. And make him write to his mother.' },
        { t: 'Send him home with a letter of praise', gain: { warm: 9 }, say: 'My mason has framed the letter. The boy polishes the frame.' }, OFF] } } },
    master: { n: 'The apprentice comes of age', age: 3, after: ['apprentice', [0, 1]], nodes: {
      start: { line: 'Do you remember the boy with the hammer?', text: 'He is a master now, with a beard, more or less. He would like to give something back to the town that believed in him first.', choices: [
        { t: 'Ask him to train your builders', gain: { warm: 5, boon: 'masons' }, say: 'He has already found fault with your scaffolding.' },
        { t: 'Ask him to carve your story', gain: { warm: 5, fame: 45 }, say: 'He put you on a horse. I hope you do not mind.' }] } } },

    star: { n: 'The star with a tail', age: 3, nodes: {
      start: { line: 'There is a star with a tail over my town!', text: 'Half my people think it means the end of the world, and the other half are selling them hats. If your scholars and mine measured it together from both towns, we might learn what it really is.', choices: [
        { t: 'Set your scholars to measuring', need: (s, p) => (s.own(p, 'library', true) ? null : 'Needs a library'), job: { k: 'study', sec: 300, d: 'Keep villagers studying in a library' }, gain: { warm: 10, know: 70, fame: 15 }, say: 'It is very far away, and it will be back. Is that not wonderful?' },
        { t: 'Hold a night of watching', cost: { f: 300 }, job: { k: 'fair', sec: 60, d: 'Your people are watching the sky' }, gain: { warm: 10, fame: 35 }, say: 'Nobody was afraid, with everybody there together.' },
        { t: 'Buy a hat', cost: { g: 40 }, gain: { warm: 5 }, say: 'It suits you. It will not help, but it suits you.' }, OFF] } } },

    school: { n: 'A school for both towns', age: 4, nodes: {
      start: { line: 'Our children should know each other.', text: 'We fight less than our grandparents did because we know each other’s names. Let us make sure of the next lot. One school, for both towns, and nobody allowed to sit beside their own cousin.', choices: [
        { t: 'Pay for all of it', cost: { f: 900, w: 500, g: 400 }, gain: { warm: 16, fame: 70, boon: 'school' }, say: 'They have already learned each other’s rude words. It is working.' },
        { t: 'Send books and a teacher', cost: { g: 200 }, gain: { warm: 9, fame: 20 }, say: 'The books arrived. The teacher is resting.' }, OFF] } } },

    feast: { n: 'The long table', age: 4, again: 9, nodes: {
      start: (t, n) => ({ line: 'How long a table could we make?', text: n ? 'The last table ran from your gate to the old oak. Our carpenters have been talking. They believe in a longer one.' : 'I have had a foolish idea and I cannot be rid of it. One table, running through the streets, with a place for every person from every town. Everybody brings a chair.', choices: [
        { t: 'Fill the whole table', cost: { f: 2000 * (n + 1), g: 400 * (n + 1) }, job: { k: 'fair', sec: 120, d: 'The long table is laid in your town' }, gain: { warm: 15, others: 12, fame: 90 }, say: 'I sat between a shepherd and a judge. I have never eaten so well.' },
        { t: 'Fill one end of it', cost: { f: 700 * (n + 1) }, job: { k: 'fair', sec: 60, d: 'The long table is laid in your town' }, gain: { warm: 9, fame: 25 }, say: 'We were elbow to elbow. It was the best part.' }, OFF] }) } },
  };

  /* ---------- places ---------- */
  // The narrowest useful water between two towns: two tiles wide, two to eight long, where walking around takes a good while.
  function crossing(s, p, q) {
    const W = s.W, a = s.starts[p], b = s.starts[q], L = [], A = [a.x + 2, a.y + 2], B = [b.x + 2, b.y + 2], far = hyp(A[0] - B[0], A[1] - B[1]);
    const land = (x, y) => x > 1 && y > 1 && x < W - 2 && y < W - 2 && !s.block[y * W + x] && s.terr[y * W + x] !== 5, wet = (x, y) => s.terr[y * W + x] === 4;
    for (const ax of ['x', 'y']) {
      const X = (i, j) => (ax === 'x' ? i : j), Y = (i, j) => (ax === 'x' ? j : i), both = (f, i, j) => f(X(i, j), Y(i, j)) && f(X(i, j + 1), Y(i, j + 1)), some = (i, j) => (wet(X(i, j), Y(i, j)) || wet(X(i, j + 1), Y(i, j + 1))) && both((x, y) => wet(x, y) || land(x, y), i, j);
      for (let j = 3; j < W - 4; j++) for (let i = 3; i < W - 11; i++) {
        if (!some(i, j) || !both(land, i - 1, j) || !both(land, i - 2, j)) continue; let n = 1; while (n < 9 && some(i + n, j)) n++;
        if (n < 2 || n > 8 || !both(land, i + n, j) || !both(land, i + n + 1, j)) continue;
        const w = ax === 'x' ? n : 2, h = ax === 'x' ? 2 : n, x = X(i, j), y = Y(i, j), cx = x + w / 2, cy = y + h / 2, way = hyp(A[0] - cx, A[1] - cy) + hyp(B[0] - cx, B[1] - cy);
        if (way < far * 1.5 + 10 && !s.sites.some(c => hyp(c.x - cx, c.y - cy) < 5)) L.push({ ax, x, y, w, h, way: way + n, from: Y(i - 1, j) * W + X(i - 1, j), to: Y(i + n, j) * W + X(i + n, j), n });
      }
    }
    L.sort((m, n) => m.way - n.way || m.from - n.from || m.to - n.to); const tried = [];
    for (const c of L) {
      if (tried.length >= 20) break; if (tried.some(o => hyp(o.x - c.x, o.y - c.y) < 4)) continue; tried.push(c);
      if (walk(s, c.from, c.to, c.n + 9)) return { ax: c.ax, box: [c.x, c.y, c.x + c.w, c.y + c.h] };
    }
    return null;
  }
  function walk(s, from, to, most) { // is it at least `most` steps on foot from one bank to the other? Both have to be reachable
    const W = s.W, seen = new Uint8Array(W * W); let ring = [from], d = 0; seen[from] = 1;
    while (ring.length) { const next = []; for (const i of ring) { if (i === to) return d >= most; for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < W * W && !seen[j] && !s.block[j]) { seen[j] = 1; next.push(j); } } ring = next; d++; }
    return false;
  }
  function place(s, p, q, t, J) { // puts the site of a job on the map, and shows it to the person
    let c = null; const w = { p, q };
    if (J.t === 'bridge') { const b = t.place; if (!b) return null; c = { id: s.nid++, k: 's', t: 'bridge', x: (b.box[0] + b.box[2]) / 2, y: (b.box[1] + b.box[3]) / 2, ax: b.ax, box: b.box, done: false, owner: -1, cap: null, seen: 0, by: -1, guard: [] }; s.sites.push(c); s.ents.set(c.id, c); }
    else {
      const H = [p].concat(s.players.filter(P => P.p !== p && s.starts[P.p] && !P.wild).map(P => P.p)).map(i => [s.starts[i].x + 2, s.starts[i].y + 2]), a = H[0], b = [s.starts[q].x + 2, s.starts[q].y + 2];
      const guard = J.guard && s.players[p].age > 1 && s.rand() < .5 ? ['wolf', 'wolf'] : [], [cx, cy] = J.t === 'mine' ? b : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      c = s.putSite(J.t, guard, cx, cy, J.t === 'mine' ? 17 : 0, J.t === 'mine' ? 26 : s.W * .22, H) || s.putSite(J.t, guard, s.W / 2, s.W / 2, 0, s.W * .45, H); if (!c) return null;
    }
    c.tale = w; if (J.work) { c.work = J.work; c.prog = 0; } s.reveal(c.x, c.y, 4, p); c.seen |= 1 << p; s.emit('ping', { x: c.x, y: c.y, p }); return c;
  }
  function clear(s, id) { const c = s.ents.get(id); if (!c) return; s.ents.delete(id); s.sites = s.sites.filter(o => o !== c); }

  /* ---------- telling ---------- */
  const words = (v, s, q, t) => { let x = v; if (x && typeof x === 'object') x = x[PC().who(s, q)] || x.ysolde; return (x || '').replace(/\{other\}/g, t.o != null && s.players[t.o] ? s.players[t.o].name : 'my other neighbour'); };
  const nodeOf = (E, t) => { const T = ALL[t.id], N = T.nodes[t.node]; return typeof N === 'function' ? N(t, E.told && E.told[t.id] ? E.told[t.id].n : 0) : N; };
  const tellers = (s, p, E) => PC().others(s, p).filter(q => PC().computer(s, q) && E.met[q]);
  const speak = (s, p, q, t, line) => PC().say(s, p, q, words(line, s, q, t), { tale: ALL[t.id] && !t.over ? q : null });

  function begin(s, p, E) { // the neighbour who has told least begins the next story that fits
    const met = tellers(s, p, E), free = met.filter(q => !E.tales[q] && !E.want[q]).sort((a, b) => (E.bond[a] || 0) - (E.bond[b] || 0) || a - b), P = s.players[p]; E.taleAt = s.tick + 30 * SEC;
    for (const q of free) {
      const who = PC().who(s, q), fits = id => {
        const T = ALL[id], was = E.told[id]; if (T.age > P.age || (T.who && !T.who.includes(who)) || (E.later[id] || 0) > s.tick || Object.values(E.tales).some(t => t.id === id)) return false;
        if (was && (!T.again || s.tick < was.at + T.again * MIN)) return false; if (T.two && met.length < 2) return false;
        if (T.after) { const w = E.told[T.after[0]]; if (!w || w.q !== q || !T.after[1].includes(w.pick) || s.tick < w.at + 4 * MIN) return false; }
        return !T.ok || T.ok(s, p, q);
      };
      const can = Object.keys(ALL).filter(fits), rank = id => (ALL[id].after ? 0 : E.told[id] ? 2 : 1);
      while (can.length) {
        const best = Math.min(...can.map(rank)), l = can.filter(id => rank(id) === best), id = l[s.rand() * l.length | 0], T = ALL[id], t = { id, node: 'start', p, v: 0, at: s.tick, job: null };
        if (T.at && !(t.place = T.at(s, p, q))) { can.splice(can.indexOf(id), 1); E.later[id] = s.tick + 15 * MIN; continue; }
        if (T.vars) t.v = (E.told[id] ? E.told[id].v + 1 : s.rand() * T.vars | 0) % T.vars;
        if (T.two) { const o = met.filter(k => k !== q); t.o = o[s.rand() * o.length | 0]; }
        // Leave space for the player to build. Once everyone has shared four stories, tell them half as often.
        const pace = met.some(k => (E.bond[k] || 0) < BOND_NEED) ? 1 : 2;
        E.tales[q] = t; E.taleAt = s.tick + Math.round(B.storyWait + s.rand() * B.storyExtra) * pace * SEC;
        E.next = Math.max(E.next || 0, s.tick + B.gap * SEC);
        ask(s, p, q, t); return true;
      }
    }
    return false;
  }
  function ask(s, p, q, t) { speak(s, p, q, t, nodeOf(own(PC().of(s, p), 'told') ? PC().of(s, p) : {}, t).line); s.emit('tale', { p, q, k: 'ask', text: `${s.players[q].name}: ${ALL[t.id].n}` }); }

  /* ---------- once a second, for each person ---------- */
  function ready(E) { for (const k of ['tales', 'told', 'later', 'bond']) if (!E[k]) E[k] = {}; return E; } // older saves have none of this
  function run(s, p, E) {
    ready(E); if (E.taleAt == null) E.taleAt = s.tick + 60 * SEC;
    for (const k of Object.keys(E.tales)) {
      const q = +k, t = E.tales[k]; if (!ALL[t.id] || s.players[q].out) { if (t.job && t.job.site) clear(s, t.job.site); delete E.tales[k]; continue; }
      if (t.job && step(s, p, q, t)) follow(s, p, q, t);
    }
    if (s.tick >= E.taleAt && tellers(s, p, E).length) begin(s, p, E);
  }
  function step(s, p, q, t) { // true once the job is done
    const j = t.job, c = j.site ? s.ents.get(j.site) : null;
    if (j.k === 'find') { if (!c) return true; if (c.guard.some(g => s.ents.has(g))) return false; const h = s.heroOf(p); if (!h || hyp(h.x - c.x, h.y - c.y) > 2) return false; s.learnXp(p, STORY_XP, c.x, c.y); return true; }
    if (j.k === 'work') {
      if (!c) return true; const hands = s.units.filter(u => u.p === p && u.ord && u.ord.t === 'aid' && u.ord.id === c.id && u.st === 'work').length;
      if (hands) c.prog += (1 + s.players[q].age * .5) / c.work; if (c.prog < 1) return false; c.prog = 1; return true; // the neighbour's people work alongside yours
    }
    if (j.k === 'build') return s.own(p, j.b, true) > j.base;
    if (j.k === 'study') { j.got += PC().scholars(s, p); return j.got >= j.need; }
    return --j.left <= 0;
  }
  function follow(s, p, q, t) { // the job is done: finish the place, then the next part or the end
    const E = PC().of(s, p), i = t.job.c, C = nodeOf(E, t).choices[i], c = t.job.site ? s.ents.get(t.job.site) : null, J = C.job;
    if (c) {
      if (J.k === 'work' || J.keep) { c.done = true; c.by = p; delete c.work; if (c.t === 'bridge') open(s, c); if (c.t === 'beacon') s.reveal(c.x, c.y, 16, p); if (c.t === 'mine') clear(s, c.id); } else clear(s, c.id);
      s.emit('raised', { p, x: c.x, y: c.y, t: c.t });
    }
    t.job = null; if (C.to) { t.node = C.to; t.at = s.tick; ask(s, p, q, t); } else end(s, p, q, t, i, C);
  }
  function open(s, c) { const [x0, y0, x1, y1] = c.box; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (s.terr[y * s.W + x] === 4) { s.terr[y * s.W + x] = 5; s.block[y * s.W + x] = 0; } } // terr 5: water with a bridge over it

  /* ---------- rewards ---------- */
  function end(s, p, q, t, i, C) {
    const E = PC().of(s, p), P = s.players[p], g = C.gain || {}, was = E.told[t.id]; t.over = 1;
    delete E.tales[q]; E.told[t.id] = { n: (was ? was.n : 0) + 1, at: s.tick, q, pick: i, v: t.v }; E.bond[q] = (E.bond[q] || 0) + 1; PC().quiet(s, E);
    if (C.say) speak(s, p, q, t, C.say); s.emit('tale', { p, q, k: 'end', text: gainText(g, s, t), id: t.id });
    for (const r in g.res || {}) P.res[r] += g.res[r]; if (g.fame) PC().fame(s, p, g.fame);
    if (g.know) { const S = P.study; if (S.cur) S.got[S.cur] = (S.got[S.cur] || 0) + g.know; else S.spare = (S.spare || 0) + g.know; }
    if (g.boon) { (P.boons = P.boons || {})[g.boon] = s.tick || 1; s.uc = {}; }
    const h = PC().town(s, p), at = k => s.nearFree(h.x + 1 + k, h.y + h.sz + 1.5, p, 20);
    if (h) { for (let k = 0; k < (g.folk || 0); k++) { const f = at(k); if (f) { const u = s.addUnit('villager', p, f[0], f[1]); s.emit('trained', { t: 'villager', x: u.x, y: u.y, p, id: u.id }); } } for (let k = 0; k < (g.sheep || 0); k++) { const f = at(k); if (f) { s.addNode('sheep', f[0], f[1]); s.dirty = true; } } }
    if (t.o != null) { if (g.cool) cool(s, p, t.o, g.cool); if (g.otherWarm) PC().warm(s, p, t.o, g.otherWarm); }
    if (g.others) for (const o of tellers(s, p, E)) if (o !== q) PC().warm(s, p, o, g.others);
    if (g.warm < 0) cool(s, p, q, -g.warm); else if (g.warm) PC().warm(s, p, q, g.warm);
  }
  function cool(s, p, q, n) { const f = s.peace.f, k = Math.min(p, q) + '-' + Math.max(p, q), v = f[k] || 0; f[k] = Math.max(PC().STEPS[PC().rankOf(v)], v - n); } // nobody ever slips back a whole step
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function gainText(g, s, t) {
    const o = s && t && t.o != null && s.players[t.o] ? s.players[t.o].name : 'the other', L = [];
    if (g.warm > 0) L.push(`friendship +${g.warm}`); if (g.warm < 0) L.push(`friendship ${String(g.warm).replace('-', '−')}`); if (g.otherWarm) L.push(`${o} +${g.otherWarm}`); if (g.cool) L.push(`${o} −${g.cool}`); if (g.others && !(s && t && tellers(s, t.p, PC().of(s, t.p)).length < 2)) L.push(`other neighbours +${g.others}`);
    if (g.fame) L.push(`${g.fame} renown`); if (g.know) L.push(`${g.know} knowledge`); for (const r in g.res || {}) L.push(`${g.res[r].toLocaleString('en')} ${RES_NAME[r].toLowerCase()}`);
    if (g.folk) L.push(count(g.folk, 'villager joins you', 'villagers join you')); if (g.sheep) L.push(count(g.sheep, 'sheep', 'sheep')); if (g.boon) L.push(`${BOONS[g.boon].n}: ${BOONS[g.boon].d.replace(/\.$/, '').replace(/^./, c => c.toLowerCase())}`);
    const x = L.join(', '); return x.charAt(0).toUpperCase() + x.slice(1);
  }

  /* ---------- orders ---------- */
  function cmd(s, p, o) { // {c: 'tale', q, i, at}: choice i of the story neighbour q is telling. i -1 gives up a job. at guards against answering a later part by mistake
    const E = PC().of(s, p), t = E && E.tales && own(E.tales, o.q), q = +o.q; if (!t) return 'They have no story to tell just now'; if (o.at != null && o.at !== t.at) return 'The story has moved on';
    if (o.i === -1) { if (!t.job) return 'There is nothing to give up'; if (t.job.site) clear(s, t.job.site); off(s, E, q, t); return true; }
    if (t.job) return t.job.d || 'You have already answered'; const C = nodeOf(E, t).choices[o.i]; if (!C) return 'Choose an answer'; if (C.off) { off(s, E, q, t); return true; }
    const why = lock(s, p, C); if (why) return why; if (C.cost) s.pay(p, C.cost); t.pick = o.i; if (!C.job) { t.at = s.tick; if (C.to) { t.node = C.to; ask(s, p, q, t); } else end(s, p, q, t, o.i, C); return true; }
    const J = C.job, j = t.job = { c: o.i, k: J.k, d: J.d }; t.at = s.tick;
    if (J.t) { const c = place(s, p, q, t, J); if (c) j.site = c.id; else { j.k = 'wait'; j.left = 20; } } // no room anywhere on the map: it sorts itself out
    if (J.k === 'build') { j.b = J.b; j.base = s.own(p, J.b, true); } if (J.k === 'study') { j.need = J.sec; j.got = 0; } if (J.k === 'wait' || J.k === 'fair') j.left = j.all = J.sec;
    if (J.k === 'fair') (s.peace.fest = s.peace.fest || {})[J.there ? q : p] = s.tick + J.sec * SEC;
    return true;
  }
  function off(s, E, q, t) { delete E.tales[q]; E.later[t.id] = s.tick + 8 * MIN; PC().quiet(s, E); }
  function lock(s, p, C) { const w = C.need && C.need(s, p); if (w) return w; const m = C.cost && s.missing(p, C.cost); return m ? 'Not enough ' + RES_NAME[m].toLowerCase() : null; }

  /* ---------- for the interface ---------- */
  function view(s, p, q) { // what the window shows for neighbour q's story, or null
    const E = PC().of(s, p), t = E && E.tales && E.tales[q]; if (!t || !ALL[t.id]) return null; const N = nodeOf(E, t), j = t.job, c = j && j.site ? s.ents.get(j.site) : null, v = { n: ALL[t.id].n, at: t.at, line: words(N.line, s, q, t), text: words(N.text, s, q, t), job: null, choices: [] };
    if (!j) { v.choices = N.choices.map((C, i) => ({ i, t: C.t, off: !!C.off, cost: C.cost || null, lock: C.off ? null : lock(s, p, C), first: C.job ? C.job.d : '', gain: C.hide ? 'Is that your answer?' : C.gain ? gainText(C.gain, s, t) : C.to ? 'Then there is a choice to make' : '' })); return v; }
    v.job = { d: j.d, x: c ? c.x : null, y: c ? c.y : null, k: j.k, wolves: !!(c && c.guard.some(g => s.ents.has(g))), part: j.k === 'work' && c ? c.prog : j.k === 'study' ? Math.min(1, j.got / j.need) : j.all ? 1 - j.left / j.all : null }; return v;
  }
  const asks = (s, p) => { const E = PC().of(s, p); return E && E.tales ? Object.values(E.tales).filter(t => !t.job).length : 0; };
  const short = (s, p, q) => { const E = PC().of(s, p); return !E || !PC().computer(s, q) ? 0 : Math.max(0, BOND_NEED - ((E.bond || {})[q] || 0)); }; // stories still needed before q can become an ally

  const STORIES = { ALL, BOND_NEED, RIDDLES, run, cmd, view, asks, short, gainText, crossing };
  if (inNode) module.exports = STORIES; else root.STORIES = STORIES;
})(typeof window !== 'undefined' ? window : globalThis);
