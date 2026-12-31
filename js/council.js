'use strict';
/* The World Council. One table for the human towns in a peaceful world. Orders go through Sim.cmd,
   including votes and agreements. Opening a window must never create state, spend a resource or roll a die. */
(function (root) {
  const inNode = typeof module !== 'undefined', D = root.DATA || require('./data.js'), C = D.COUNCIL, SEC = 20;
  const PC = () => root.PEACE || require('./peace.js'), HM = () => root.HOMES || require('./homes.js');
  const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const own = (s, p, t) => s.blds.find(b => b.p === p && b.t === t && b.done && !b.dead);
  const seats = s => s.seers().map(P => P.p), shared = s => !!s.players[1]?.human;
  const home = () => ({ gates: false, next: 0, visitors: 0, income: 0, passes: 0, festivals: 0, crop: {}, stock: {} });
  const state = s => s.peace.council || { round: 1, won: 0, recent: [], plan: null, works: {}, towns: seats(s).map(home), deal: null, serial: 0 };
  const level = (s, id) => s.peace?.council?.works[id]?.stage || 0;
  const tell = (s, text, p) => s.emit('council', { text, p });
  const changed = 'That has changed. Have another look at the council.';
  const together = s => !shared(s) || !!(PC().of(s, 0).met[1] || PC().of(s, 1).met[0]);
  const ready = s => !together(s) ? 'Find each other on the map first' : seats(s).some(p => s.players[p].age < C.age) ? (shared(s) ? 'Both towns need the ' : 'Reach the ') + D.AGES[C.age] : null;

  // Each invitation pairs two jobs. Draw only from things these towns can do. The seed and round
  // choose roles and amounts. Once proposed the exact offer travels in the save, even if a site closes.
  const plans = {
    lights: { n: 'The lantern trail', ic: 'light', d: 'Lead the first guests through the streets by lamplight.', jobs: ['w', 'visitors'] },
    orchard: { n: 'The orchard picnic', ic: 'grain', d: 'Serve fruit from the new orchards to a company of travelling cooks.', jobs: ['f', 'visitors'] },
    stone: { n: 'The sculptors’ garden', ic: 's', d: 'Masons and gardeners are laying out a walk of carved animals.', jobs: ['s', 'w'] },
    keys: { n: 'The golden keys', ic: 'g', d: 'Mint keys for the guests of honour at the next festival.', jobs: ['g', 'party'] },
    relay: { n: 'The merchants’ relay', ic: 'cart', d: 'Welcome the caravans with a feast at the end of the road.', jobs: ['trade', 'party'] },
    letters: { n: 'The travelling library', ic: 'book', d: 'Scholars will lend their books to the traders for a travelling library.', jobs: ['study', 'trade'] },
    atlas: { n: 'The sailors’ atlas', ic: 'star', d: 'Bring back a chart and ask your scholars to copy it by hand.', jobs: ['sail', 'study'] },
    rail: { n: 'The midnight express', ic: 'train', d: 'Bring guests by rail to see the lights of the town.', jobs: ['rail', 'visitors'] },
    ports: { n: 'A cargo of stories', ic: 'ship', d: 'Sailors and merchants have promised to exchange tales at the quay.', jobs: ['sail', 'trade'] },
    reunion: { n: 'The captains’ reunion', ic: 'hands', d: 'Each Captain will visit the other town and carry home a banner.', jobs: ['visit', 'visit'] },
    circuit: { n: 'A travelling fair', ic: 'crown', d: 'Give the players a stage in each town. The shows can be days apart.', jobs: ['party', 'party'] },
    pilgrims: { n: 'The long walk', ic: 'road', d: 'Join the towns by road and send a Captain to walk the last mile.', jobs: ['road', 'visit'] },
    parade: { n: 'A parade of engines', ic: 'train', d: 'Bring in stone for a new platform and run a procession of trains.', jobs: ['s', 'rail'] },
    press: { n: 'The woodland press', ic: 'scroll', d: 'Gather timber for a printing press and prepare the first edition.', jobs: ['w', 'study'] },
  };
  const available = (s, p, k) => {
    if (k === 'rail') return s.own(p, 'station', true) >= 2 && s.units.some(u => !u.dead && u.p === p && u.t === 'train');
    if (k === 'sail') return !!own(s, p, 'harbour')?.stage;
    if (k === 'study') return !!own(s, p, 'library');
    if (k === 'trade') return !!own(s, p, 'market') && Object.keys(PC().of(s, p).met).length > 0;
    if (k === 'visit' || k === 'road') return shared(s) && together(s);
    return true;
  };
  function offers(s, W = state(s)) {
    // Make room for fresh stories after a win. Asking for other plans can bring a favourite straight back.
    const two = shared(s), l = [], last = W.recent[0]?.round === W.round - 1 ? W.recent.slice(0, 2).map(r => r.id) : [];
    let seed = (s.seed ^ Math.imul(W.round, 2654435761)) >>> 0;
    const roll = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * n); };
    for (const [id, T] of Object.entries(plans)) {
      const turn = roll(2), size = 2 + roll(3), rank = roll(10000) + (last.includes(id) ? 10000 : 0);
      if (!two && T.jobs[0] === T.jobs[1]) continue;
      for (const first of two ? [turn, 1 - turn] : [0]) {
        const jobs = T.jobs.map((k, i) => {
          const p = two ? (first + i) % 2 : 0, n = has(C.fields, k) ? C.fields[k].amt * size * 3 :
            ({ visitors: size * 10, study: size * 25, trade: size, rail: size, visit: 1, road: 1, party: 1, sail: 1 })[k];
          return { k, p, n, got: 0 };
        });
        if (jobs.every(j => available(s, j.p, j.k))) { l.push({ id, rank, jobs, key: id + '-' + first + '-' + size }); break; }
      }
    }
    return l.sort((a, b) => a.rank - b.rank).slice(0, 3);
  }
  function describe(j, two) {
    const n = j.n, k = j.k;
    if (has(C.fields, k)) return 'Produce ' + n + ' ' + D.RES_NAME[k].toLowerCase() + ' in the ' + C.fields[k].n.toLowerCase() + ' under Land';
    return {
      visitors: 'Welcome ' + n + ' visitors under Festivals', party: 'Host a council festival', trade: 'Send traders on ' + n + (two ? ' visits to the other player' : ' visits to a neighbour'),
      rail: 'Bring trains into stations ' + n + ' times', study: 'Study for ' + n + ' seconds in libraries. Each scholar adds a second at a time.',
      visit: 'Bring your Captain close to the other town centre', road: 'Join your towns by road', sail: 'Bring a ship home from a great voyage',
    }[k];
  }
  function progress(s, W, p, k, n = 1) {
    const a = W.plan; if (!a?.live) return;
    const job = a.jobs.find(j => j.k === k && j.p === p && j.got < j.n); if (!job) return;
    job.got = Math.min(job.n, job.got + n);
    if (!a.jobs.every(j => j.got === j.n)) return;
    W.won++; W.recent.unshift({ id: a.id, at: s.tick, round: W.round }); W.recent.length = Math.min(W.recent.length, C.history);
    W.round++; W.plan = null;
    for (const q of seats(s)) { W.towns[q].passes++; PC().fame(s, q, C.prize); s.emit('adventure', { p: q, id: a.id }); }
    tell(s, plans[a.id].n + ' complete. Each town earns a free festival and ' + C.prize + ' renown.');
  }
  function choose(s, W, p, o) {
    if (o.round !== W.round) return changed;
    const a = W.plan;
    if (o.a === 'more' && !a) { W.round++; return true; }
    if (o.a === 'propose' && !a) {
      const why = ready(s); if (why) return why;
      const pick = offers(s, W).find(v => v.key === o.key); if (!pick) return changed;
      W.plan = { ...pick, by: p, live: !shared(s) };
      if (shared(s)) tell(s, 'A new proposal at the World Council. Open Plans to answer.', 1 - p);
      return true;
    }
    if (!a || o.key !== a.key) return changed;
    if (!a.live && o.a === 'agree' && a.by !== p) { a.live = true; tell(s, plans[a.id].n + ' begins. See Plans at the World Council.'); return true; }
    if (!a.live && o.a === 'decline') { W.plan = null; W.round++; tell(s, 'The council has drawn up fresh plans.'); return true; }
    if (a.live && o.a === 'leave') {
      if (shared(s) && a.leave == null) { a.leave = p; tell(s, 'Your friend would like to change plans.', 1 - p); return true; }
      if (a.leave === p) return changed;
      W.plan = null; W.round++; return true;
    }
    if (a.live && o.a === 'stay' && a.leave != null) { delete a.leave; return true; }
    return changed;
  }

  // Real villagers build matching wings at the two centres. Neither town spends the other's stores.
  const part = () => ({ paid: false, done: 0 });
  const works = (s, id) => s.peace.council?.works[id] || { stage: 0, sides: seats(s).map(part) };
  function buildLock(s, p, id) {
    const w = works(s, id), st = C.stages[w.stage];
    if (!st) return 'Finished';
    if (!together(s)) return 'Find each other on the map first';
    if (!PC().town(s, p)) return 'Build a town centre';
    if (s.players[p].age < st.age) return 'Needs the ' + D.AGES[st.age];
    if (w.sides[p].paid) return 'Already paid';
    const m = s.missing(p, st.cost); return m ? 'Not enough ' + D.RES_NAME[m].toLowerCase() : null;
  }
  function fund(s, W, p, o) {
    if (!has(C.works, o.id) || o.stage !== level(s, o.id)) return changed;
    const why = buildLock(s, p, o.id); if (why) return why;
    const w = W.works[o.id] = works(s, o.id);
    s.pay(p, C.stages[w.stage].cost); w.sides[p].paid = true;
    if (shared(s) && !w.sides[1 - p].paid) tell(s, 'Your friend has begun ' + C.works[o.id].parts[w.stage].toLowerCase() + '. See Projects at the council.', 1 - p);
    return true;
  }
  const site = (s, p, id) => has(C.works, id) ? PC().town(s, p) : own(s, p, C.fields[id].at) || (id === 'w' ? PC().town(s, p) : null);
  const crew = (s, p, id) => s.units.filter(u => u.p === p && !u.dead && u.ord?.t === 'civic' && u.ord.job === id);
  const spare = (s, p) => s.units.filter(u => !u.dead && u.p === p && u.t === 'villager' && !u.q.length && (!u.ord || u.ord.t === 'gather'));
  function assign(s, W, p, o) {
    const id = o.id, field = has(C.fields, id);
    if (!field && !has(C.works, id)) return changed;
    const l = crew(s, p, id);
    if (o.a === 'recall') {
      if (!l.length) return 'Nobody is working there';
      for (const u of l) s.resume(u, u.ord);
      return true;
    }
    const b = site(s, p, id); if (!b) return field ? 'Build a ' + D.BUILDINGS[C.fields[id].at].n.toLowerCase() : 'Build a town centre';
    if (field && s.players[p].age < C.age) return 'Needs the ' + D.AGES[C.age];
    const w = W.works[id], st = w && C.stages[w.stage];
    if (!field && (!st || !w.sides[p].paid || w.stage !== o.stage || w.sides[p].done >= st.work * SEC)) return 'There is no work here just now';
    const room = (field ? C.crew : C.hands) - l.length;
    if (!room) return 'All the places are taken';
    const people = spare(s, p).filter(u => !o.ids || o.ids.includes(u.id));
    if (!people.length) return 'Choose idle villagers or gatherers without queued orders';
    const score = u => (u.ord ? 1000 : 0) + s.dist(b, u.x, u.y);
    for (const u of people.sort((a, b) => score(a) - score(b)).slice(0, Math.min(room, o.ids ? room : field ? 1 : C.crew))) {
      s.give(u, { t: 'civic', id: b.id, job: id, stage: field ? null : w.stage, prev: s.prevJob(u) });
    }
    return true;
  }
  const bonus = (s, id) => level(s, id) * C.works[id].bonus;
  const yieldOf = (s, p, r) => (C.fields[r].amt + bonus(s, 'glass')) * (s.peace.council?.towns[p]?.party?.id === 'harvest' ? 2 : 1);
  function work(s, u, o) {
    const W = s.peace?.council, p = u.p, id = o.job, b = s.ents.get(o.id), field = has(C.fields, id), w = W?.works[id], st = w && C.stages[w.stage];
    if (!W || !b || b.dead || b.p !== p || (!field && (!st || w.stage !== o.stage || w.sides[p].done >= st.work * SEC))) return s.resume(u, o);
    const r = s.goTo(u, b.x, b.y, b.x + b.sz, b.y + b.sz, 1.15);
    if (r < 0) return s.resume(u, o); if (!r) return;
    u.f = D.EXACT.atan2(b.y + b.sz / 2 - u.y, b.x + b.sz / 2 - u.x);
    u.st = 'work'; u.wk = field ? id : 'build';
    if (field) {
      const t = W.towns[p]; t.crop[id] = (t.crop[id] || 0) + 1;
      if (t.crop[id] >= C.batch * SEC) {
        const n = yieldOf(s, p, id); t.crop[id] -= C.batch * SEC; t.stock[id] = (t.stock[id] || 0) + n;
        s.players[p].res[id] += n; s.players[p].stats.gathered[id] += n; progress(s, W, p, id, n);
      }
      return;
    }
    if ((s.tick + u.id * 3) % 16 === 0) s.emit('hammer', { x: u.x, y: u.y, p });
    const t = w.sides[p], end = st.work * SEC;
    t.done = Math.min(end, t.done + s.hands(p)); if (t.done < end) return;
    for (const v of crew(s, p, id)) s.resume(v, v.ord);
    if (w.sides.some(v => v.done < end)) { tell(s, 'Your half of ' + C.works[id].n + ' is ready. Your builders have gone back to work.', p); return; }
    w.stage++; w.sides = seats(s).map(part);
    const done = w.stage === C.stages.length;
    tell(s, C.works[id].n + (done ? ' is complete!' : ' · ' + C.works[id].parts[w.stage - 1] + ' finished'));
    if (done) s.emit('worldwork', { id });
  }

  // Visitors count under the rules. The people strolling on the map are only a drawing of the party.
  function tourism(s, p) {
    const town = s.peace.council?.towns[p], f = town?.party, other = s.peace.council?.towns[1 - p]?.party;
    const all = new Set();
    for (const b of s.blds) if (b.p === p && b.done && !b.dead) {
      const T = D.BUILDINGS[b.t]; if (T.fine || T.marvel || T.project || b.t === 'fair') all.add(b.t);
    }
    const sites = Math.min(C.attraction, all.size), joint = !!(f && other && f.id !== other.id);
    const n = C.party + sites + bonus(s, 'spire') + (f ? C.holidays[f.id].extra : 0) + (joint ? C.together : 0);
    return { n, sites, joint, gold: n * C.fare * (f?.id === 'arts' ? 2 : 1) };
  }
  function welcome(s, W, p, o) {
    if (s.players[p].age < C.age) return 'Needs the ' + D.AGES[C.age];
    if (!PC().town(s, p)) return 'Build a town centre';
    const t = W.towns[p]; if (t.party) return 'The festival is still going on';
    if (o.a === 'gates') {
      if (typeof o.open !== 'boolean' || o.open === t.gates) return changed;
      t.gates = o.open; t.next = s.tick + C.every * SEC; return true;
    }
    if (!has(C.holidays, o.id)) return 'Choose a festival';
    const T = C.holidays[o.id], m = s.missing(p, T.cost);
    if (t.passes) t.passes--;
    else { if (m) return 'Not enough ' + D.RES_NAME[m].toLowerCase(); s.pay(p, T.cost); }
    t.party = { id: o.id, until: s.tick + C.time * SEC, guests: 0, gold: 0 };
    t.gates = true; t.next = s.tick + C.every * SEC; t.festivals++;
    const F = s.peace.fest = s.peace.fest || {}; F[p] = Math.max(F[p] || 0, t.party.until);
    s.emit('festival', { id: o.id, p }); tell(s, T.n + ' has begun!', p);
    if (shared(s)) tell(s, 'Your friend is hosting ' + T.n + '. Hold a different festival together for more guests.', 1 - p);
    progress(s, W, p, 'party'); return true;
  }
  function visit(s, W, p) {
    const t = W.towns[p], f = t.party;
    if (t.gates && t.next <= s.tick && PC().town(s, p)) {
      const { n, gold } = tourism(s, p); t.next = s.tick + C.every * SEC;
      t.visitors += n; t.income += gold; s.players[p].res.g += gold; PC().fame(s, p, n / 5);
      if (f) { f.guests += n; f.gold += gold; }
      progress(s, W, p, 'visitors', n);
    }
  }
  function close(s, W, p) {
    const t = W.towns[p], f = t.party;
    if (f && f.until <= s.tick) {
      t.last = f; delete t.party;
      tell(s, C.holidays[f.id].n + ' welcomed ' + f.guests + ' guests and earned ' + f.gold + ' gold.', p);
    }
  }

  // One standing agreement. Only exchange whole loads, at most once a minute. Neither town
  // parts with anything if the other is short, and a late click cannot sign a different offer.
  const partners = (s, p) => PC().others(s, p).filter(q => PC().of(s, p).met[q] && (shared(s) ? !!PC().of(s, q) : PC().rank(s, p, q) === 3));
  function agreement(s, W, p, o) {
    if (o.serial !== W.serial) return changed;
    const d = W.deal;
    if (!d) {
      if (o.a !== 'offer' || !partners(s, p).includes(o.q)) return 'Choose a trading partner you have met';
      if (!own(s, p, 'market') || !own(s, o.q, 'market')) return 'Both towns need a market';
      if (o.send === o.take || ![o.send, o.take].every(r => D.RES.includes(r)) || ![o.give, o.get].every(n => C.loads.includes(n)) || ![0, 5].includes(o.limit)) return 'Choose two different goods and a load for each';
      const two = shared(s); if (!two && (o.limit !== 5 || o.give !== o.get)) return 'An allied neighbour trades five equal loads';
      W.deal = { by: p, q: o.q, send: o.send, take: o.take, give: o.give, get: o.get, limit: o.limit, done: 0, live: !two, held: [false, false], next: s.tick + C.interval * SEC };
      if (two) tell(s, 'A trade agreement awaits your answer at the World Council.', o.q);
    } else if (o.a === 'accept' && p === d.q && !d.live) {
      d.live = true; d.next = s.tick + C.interval * SEC; tell(s, 'Both towns signed the trade agreement.');
    } else if (o.a === 'end') {
      W.deal = null; tell(s, d.live ? 'The trade agreement has ended.' : 'The offer has been taken off the table.');
    } else if (o.a === 'hold' && d.live) {
      d.held[p] = !d.held[p];
      if (shared(s)) tell(s, d.held.some(Boolean) ? 'The trade agreement is on hold.' : 'The trade agreement is running again.', 1 - p);
    } else return changed;
    W.serial++; return true;
  }
  function short(s, d) {
    return [[d.by, d.send, d.give], [d.q, d.take, d.get]].find(([p, r, n]) => s.players[p].res[r] < n + C.keep);
  }
  function exchange(s, W, trader) {
    const d = W.deal;
    if (!d?.live || d.next > s.tick || d.held.some(Boolean) || short(s, d)) return;
    const { by, q, send, take, give, get } = d;
    if (!own(s, by, 'market') || !own(s, q, 'market') || (!trader && !HM().connected(s, by, q))) return;
    const goods = { [send]: give, [take]: -get }; s.pay(by, goods); s.pay(q, goods, 1);
    d.next = s.tick + C.interval * SEC; d.done++; W.shipments = (W.shipments || 0) + 1;
    if (d.done === d.limit) { W.deal = null; W.serial++; tell(s, 'Five loads delivered. Both towns have kept their word.'); }
  }
  function trader(s, p, q) {
    const W = s.peace.council, d = W.deal;
    if (d && ((p === d.by && q === d.q) || (p === d.q && q === d.by))) exchange(s, W, true);
    if (!shared(s) || q === 1 - p) progress(s, W, p, 'trade');
  }
  function hear(s, e, o) {
    if (e === 'trainin') progress(s, s.peace.council, o.p, 'rail');
    if (e === 'voyage' && o.k === 'home') progress(s, s.peace.council, o.p, 'sail');
  }
  function run(s) {
    const W = s.peace.council;
    if (W.deal && s.tick % (5 * SEC) === 0) exchange(s, W, false);
    const ps = seats(s);
    for (const p of ps) visit(s, W, p);
    // Count both arrivals before either festival ends. They may be due on the same tick.
    for (const p of ps) close(s, W, p);
    if (!W.plan?.live) return;
    for (const { k, p, n, got } of W.plan.jobs) {
      if (got >= n) continue;
      if (k === 'study') progress(s, W, p, k, PC().scholars(s, p));
      if (k === 'visit') { const h = s.heroOf(p), b = PC().town(s, 1 - p); if (h && b && s.dist(b, h.x, h.y) <= 5) progress(s, W, p, k); }
      if (k === 'road' && s.tick % (5 * SEC) === 0 && HM().connected(s, 0, 1)) progress(s, W, p, k);
    }
  }
  function cmd(s, p, o) {
    if (!s.peace || !seats(s).includes(p)) return 'Only for players of a peaceful game';
    const W = state(s); let r;
    switch (o.a) {
      case 'propose': case 'more': case 'agree': case 'decline': case 'leave': case 'stay': r = choose(s, W, p, o); break;
      case 'fund': r = fund(s, W, p, o); break;
      case 'staff': case 'recall': r = assign(s, W, p, o); break;
      case 'gates': case 'host': r = welcome(s, W, p, o); break;
      case 'offer': case 'accept': case 'end': case 'hold': r = agreement(s, W, p, o); break;
      default: return 'Choose a council action';
    }
    if (r === true) s.peace.council = W;
    return r;
  }
  const API = { cmd, run, work, trader, hear, state, shared, ready, offers, describe, plans, level, works, buildLock, crew, spare, site, yieldOf, tourism, partners, short, bonus };
  if (inNode) module.exports = API; else root.COUNCIL = API;
})(typeof window !== 'undefined' ? window : globalThis);
