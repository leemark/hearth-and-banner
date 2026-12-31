'use strict';
/* The World Council. Repaint the numbers as the game runs. Leave the buttons, trade form,
   keyboard focus and chat draft alone until a choice changes. */
(function (root) {
  const D = root.DATA, C = D.COUNCIL, R = root.COUNCIL;
  const tabs = {
    plans: ['Plans', 'scroll', 'Choose an adventure and follow each town’s progress.'],
    works: ['Projects', 'build', 'Raise permanent landmarks at your town centres.'],
    festivals: ['Festivals', 'star', 'Invite visitors and host a festival.'],
    fields: ['Land', 'leaf', 'Send villagers to produce renewable goods.'],
    trade: ['Trade', 'cart', 'Agree on regular exchanges of goods.'],
  };
  const pending = (W, p) => W.deal && !W.deal.live && W.deal.q === p ? 'trade' :
    W.plan && ((!W.plan.live && W.plan.by !== p) || W.plan.leave === 1 - p) ? 'plans' : '';
  function brief(W, p) {
    if (!W) return '';
    const asking = pending(W, p), a = W.plan;
    if (asking) return asking === 'trade' ? 'Trade offer' : 'Plan to answer';
    if (!a) return '';
    if (!a.live) return 'Awaiting a reply';
    const j = a.jobs.find(t => t.p === p && t.got < t.n);
    if (!j) return 'Your part is ready ✓';
    const task = C.fields[j.k]?.n || { party: 'Host a festival', visitors: 'Visitors', trade: 'Trader visits', visit: 'Visit your friend',
      rail: 'Train arrivals', road: 'Join by road', study: 'Library study', sail: 'Bring a ship home' }[j.k];
    return task + (j.n > 1 ? ' · ' + j.got + '/' + j.n : '');
  }
  function mount({ s, p, start, open, close, action, town, cmd, esc, ic, press, tipOn, snd, chat }) {
    const two = R.shared(s), all = two ? [p, 1 - p] : [p], number = n => Math.floor(n).toLocaleString('en');
    const label = q => esc(town(q) || s.players[q].name);
    const money = cost => `<span class="wc-price">${D.RES.filter(r => cost[r]).map(r => `<span aria-label="${cost[r]} ${D.RES_NAME[r]}">${ic(r)}${number(cost[r])}</span>`).join('')}</span>`;
    const photo = id => `<canvas data-picture="${id}" width="560" height="180" class="wc-photo" aria-hidden="true"></canvas>`;
    const goods = (n, r) => n + ' ' + D.RES_NAME[r].toLowerCase();
    const names = () => all.map(q => `<span><i class="dot" style="background:${s.players[q].color}"></i>${label(q)}</span>`).join(' &amp; ');
    const when = end => { const t = Math.max(0, Math.ceil((end - s.tick) / 20)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
    let tab = start || pending(R.state(s), p) || 'plans', old = '', live = [], values = [], buttons = [], last = -1, nameText = '';
    const draft = { send: 'f', take: 'w', give: 100, get: 100, limit: 5 };
    const focusJobs = { party: 'festivals', visitors: 'festivals', s: 'fields', w: 'fields', g: 'fields', f: 'fields' };
    const jumps = { sail: 'Open the chart', study: 'Find a library', rail: 'Find the station', road: 'Lay a road', visit: 'Send your Captain', trade: two ? 'Gifts &amp; trade' : 'Find the market' };
    // The values that change every few ticks, separate from the markup.
    const num = x => `<span data-value="${values.push(String(x)) - 1}"></span>`;
    const bar = f => `<i class="pb"><u data-meter="${values.push(Math.min(100, 100 * f) + '%') - 1}"></u></i>`;
    const button = (a, title, hint, props = {}, cls = '', lock = '') => {
      const i = buttons.push({ a, props, hint: lock || hint }) - 1;
      return `<button type="button" class="${cls}" data-choice="${i}" data-do="${a}"${props.id ? ' data-item="' + props.id + '"' : ''}${lock ? ' disabled' : ''}>${title}</button>`;
    };
    const map = (id, text = 'Show on map') => button('map', text, 'Go to the site in your town.', { id }, 'wc-link');
    const note = text => text ? `<p class="wc-note">${text}</p>` : '';
    const header = (h, desc, extra = '') => `<div class="wc-intro"><div><h3>${h}</h3><p>${desc}</p></div>${extra}</div>`;
    const blank = desc => `<div class="wc-block">${desc}</div>`;
    const card = (id, inside) => `<article class="wc-card">${photo(id)}<div>${inside}</div></article>`;
    const cards = html => `<div class="wc-cards">${html}</div>`;
    const job = (j, active) => {
      const own = p === j.p, go = focusJobs[j.k], done = j.got >= j.n;
      const act = active && own && !done ? go ?
        button('open', 'Open ' + tabs[go][0], tabs[go][2], { tab: go }, 'wc-link') :
        button('go', jumps[j.k], 'Go to the next step of this plan.', { id: j.k }, 'wc-link') : '';
      return `<div class="wc-job"><strong>${two ? label(j.p) + (own ? ' (you)' : '') : 'Your town'}${done ? ' ✓' : ''}</strong>
        ${R.describe(j, two)}${active ? `<div class="wc-row">${bar(j.got / j.n)}${num(j.got + ' / ' + j.n)}</div>${act}` : ''}</div>`;
    };
    function plans(W) {
      const a = W.plan, why = R.ready(s), round = W.round, reward = `Earn ${C.prize} renown and a free festival${two ? ' for each town' : ''}. Take as long as you like.`;
      let html;
      if (!a) {
        html = header(two ? 'Choose an adventure together' : 'Choose an adventure', reward,
          button('more', 'Other plans', 'Draw three new invitations without spending anything.', { round }, 'wc-alt')) + note(why) +
          cards(R.offers(s, W).map(v => { const t = R.plans[v.id]; return card(v.id,
            `<h3>${t.n}</h3><p>${t.d}</p>${v.jobs.map(j => job(j, false)).join('')}` +
            button('propose', two ? 'Propose' : 'Begin', two ? 'Your friend can accept or pass. Both towns need to agree.' : 'Both jobs are yours.', { round, key: v.key, id: v.id }, 'wc-primary', why));
          }).join(''));
      } else {
        const t = R.plans[a.id], v = { round, key: a.key }, mine = a.by === p, leave = a.leave === p;
        const h = a.live ? 'Under way' : mine ? 'Waiting for ' + label(1 - p) : label(a.by) + ' proposes';
        let controls;
        if (!a.live) controls = (mine ? '' : button('agree', 'Agree and begin', 'Begin this adventure together.', v, 'wc-primary')) +
          button('decline', mine ? 'Withdraw' : 'Pass', 'Return to a fresh set of plans.', v);
        else if (a.leave == null) controls = button('leave', two ? 'Suggest a change' : 'Set aside', two ? 'Keep your progress unless your friend also wants to change plans.' : 'End this adventure and choose afresh.', v);
        else controls = note(leave ? 'Waiting for your friend. Your work still counts.' : 'Your friend would like to set this adventure aside.') +
          (leave ? '' : button('leave', 'Change plans', 'Set this adventure aside without a reward.', v)) + button('stay', 'Keep going', 'Keep this adventure and all progress.', v, 'wc-primary');
        html = header(h, reward) + `<article class="wc-feature">${photo(a.id)}<div><h3>${t.n}</h3><p>${t.d}</p>
          <div class="wc-pair">${a.jobs.map(j => job(j, a.live)).join('')}</div><div class="wc-actions">${controls}</div></div></article>`;
      }
      return html + (W.won ? `<p class="wc-recent">${ic('check')}<b>${W.won} complete</b>${W.recent.slice(0, 3).map(r => R.plans[r.id].n).join(' · ')}</p>` : '');
    }
    function workers(id, stage, space) {
      const count = R.crew(s, p, id).length, left = R.spare(s, p).length, project = stage != null;
      const n = Math.min(space - count, left, project ? C.crew : 1), who = project ? 'builder' : 'worker';
      const why = count >= space ? 'All places filled' : !left ? 'No free villagers' : '';
      return `<div class="wc-actions">${button('staff', why || 'Send ' + n + ' ' + who + (n > 1 ? 's' : ''), 'Send idle villagers first, then nearby gatherers.', { id, stage }, 'wc-primary', why)}
        ${count ? button('recall', 'Recall', 'Send everyone on this job back to their old work.', { id }, 'wc-alt') : ''}</div>`;
    }
    function works() {
      return header('World projects', two ? 'Each town pays for and builds its own half at home. Both halves must be ready to unlock the next stage.' : 'Build at your town centre in three stages. Each stage brings a lasting benefit.', map('gate', 'See your centre')) +
        cards(Object.entries(C.works).map(([id, t]) => {
          const w = R.works(s, id), stage = w.stage, st = C.stages[stage], why = R.buildLock(s, p, id), side = w.sides[p], crew = R.crew(s, p, id).length;
          const unit = id === 'gate' ? '% ' : ' ', effect = n => '+' + n * t.bonus + unit + t.gain;
          let detail = `<strong class="wc-done">Complete ✓</strong><p>${effect(stage)}</p>`;
          if (st) {
            const target = st.work * 20;
            const sides = all.map(q => {
              const a = w.sides[q], text = a.done >= target ? 'Ready' : !a.paid ? 'Unfunded' : Math.floor(100 * a.done / target) + '%';
              return `<div class="wc-side"><strong>${label(q)}${q === p && two ? ' (you)' : ''}</strong>${num(text)}${bar(a.done / target)}</div>`;
            }).join('');
            detail = `<p>${t.d} Each stage brings ${effect(1)}.</p><b>${stage + 1}/${C.stages.length} · ${t.parts[stage]}</b>${sides}` +
              (!side.paid ? money(st.cost) + note(why) + button('fund', 'Fund your share', 'Pay once from your own stores, then call builders.', { id, stage }, 'wc-primary', why) :
                side.done >= target ? note('Your work is done. Waiting for the other town.') :
                `<p>${crew} of ${C.hands} builders assigned</p>` + workers(id, stage, C.hands));
          }
          return card(id, `<h3>${t.n}</h3>${detail}`);
        }).join('')) + note('Send idle villagers or gatherers. They return to their previous work when your half is ready.');
    }

    function fieldsPage(W) {
      const t = W.towns[p], why = s.players[p].age < C.age ? 'Reach the ' + D.AGES[C.age] : '';
      return header('Renewable resources', `Send up to ${C.crew} villagers to each site. A worker brings in a fresh batch every ${C.batch} seconds, even on exhausted land.`) +
        note(why || 'Idle villagers go first, then nearby gatherers. Recall them at any time.') + `<div class="wc-plots">` + Object.entries(C.fields).map(([id, f]) => {
          const b = R.site(s, p, id), crew = R.crew(s, p, id), at = D.BUILDINGS[f.at].n;
          const loc = b ? map(id, D.BUILDINGS[b.t].n) : button('go', 'Build a ' + at.toLowerCase(), 'Select a villager and find the building.', { id: f.at }, 'wc-link');
          return `<article class="wc-plot"><div class="wc-row">${ic(id)}<h3>${f.n}</h3>${loc}</div><p>${f.d}</p>
            <b>${goods(R.yieldOf(s, p, id), id)} per worker</b>
            <div class="wc-row"><span>${crew.length} of ${C.crew} assigned</span>${num(number(t.stock[id] || 0) + ' produced')}</div>
            ${bar((t.crop[id] || 0) / (C.batch * 20))}${b && !why ? workers(id, null, C.crew) : ''}</article>`;
        }).join('') + '</div>';
    }
    function festivals(W) {
      const t = W.towns[p], f = t.party, other = W.towns[1 - p]?.party, { n, gold, sites, joint } = R.tourism(s, p);
      const why = s.players[p].age < C.age ? 'Reach the ' + D.AGES[C.age] : !PEACE.town(s, p) ? 'Build a town centre' : '';
      const info = t.gates ? `${n} guests bring ${gold} gold every ${C.every} seconds. Next group in ${num(when(t.next))}.` :
        'Welcome visitors at no cost. Each kind of fine place, wonder or great project draws another guest.';
      const welcome = header('Tourism', info, f ? map('gate', 'Visit festival') : button('gates', t.gates ? 'Close gates' : 'Open gates', 'Allow regular visits. There is no upkeep.', { open: !t.gates }, t.gates ? '' : 'wc-primary', why));
      const stats = `<div class="wc-stats">${[[sites + ' / ' + C.attraction, 'Attractions'], [number(t.visitors), 'Visitors'], [number(t.income), 'Gold earned'], [t.passes, 'Free festivals']].map(([v, l]) => `<div><b>${num(v)}</b>${l}</div>`).join('')}</div>`;
      const together = two ? note((other ? label(1 - p) + ' is hosting ' + C.holidays[other.id].n + '. ' : '') + (joint ? `Both towns draw ${C.together} extra guests per party!` : `Host different festivals at the same time for ${C.together} extra guests per party in both towns.`)) : '';
      if (f) return welcome + stats + `<article class="wc-feature">${photo(f.id)}<div><h3>${C.holidays[f.id].n}</h3><p>${C.holidays[f.id].d}</p>${bar(1 - (f.until - s.tick) / (C.time * 20))}
        <div class="wc-row"><b>${num(when(f.until))} left</b>${num(f.guests + ' guests · ' + f.gold + ' gold')}</div></div></article>` + together;
      return welcome + stats + note(why || `Festivals last ${C.time / 60} minutes. Your gates stay open until you close them. ${t.passes ? 'Your next festival is free.' : 'Complete a council plan for a free festival.'}`) +
        cards(Object.entries(C.holidays).map(([id, T]) => {
          const m = !t.passes && s.missing(p, T.cost), lock = why || (m && 'Not enough ' + D.RES_NAME[m].toLowerCase());
          return card(id, `<h3>${T.n}</h3><p>${T.d}</p>${t.passes ? '<b>Your free festival</b>' : money(T.cost)}` +
            button('host', m ? lock : 'Host festival', 'Begin this festival now. Visitors keep coming afterwards until you close the gates.', { id }, 'wc-primary', lock));
        }).join('')) + together + (t.last ? note(`${C.holidays[t.last.id].n} drew ${t.last.guests} guests and earned ${t.last.gold} gold.`) : '');
    }
    const select = (k, title, options) => `<label>${title}<select data-draft="${k}">${options.map(([v, text]) =>
      `<option value="${v}"${draft[k] === v ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`;
    function trade(W) {
      const serial = W.serial, d = W.deal, ps = R.partners(s, p);
      const lead = header('Trade agreement', `Trade a load each way every ${C.interval} seconds by road or on the next trader visit. Each town keeps at least ${C.keep} of the goods it sends.`,
        two ? button('go', 'Gifts &amp; trade', 'Train traders, make a gift or start a road.', { id: 'trade' }, 'wc-alt') : '');
      if (!d && !ps.length) return lead + blank(two ? 'Meet the other town first. Send your Captain to explore.' : 'Become allies with a computer neighbour to trade five equal loads.');
      if (!ps.includes(draft.q)) draft.q = ps[0];
      const q = d ? d.by === p ? d.q : d.by : draft.q, market = [p, q].find(i => !s.own(i, 'market', true)), missing = market != null ? label(market) + ' needs a market.' : '';
      let inside;
      if (!d) {
        const types = D.RES.map(r => [r, D.RES_NAME[r]]), amount = C.loads.map(n => [n, n]), match = draft.send === draft.take;
        const why = missing || (match ? 'Choose different goods for each town.' : '');
        inside = `<h3>${two ? 'Offer a trade to ' + label(q) : 'Trade with an ally'}</h3>${two ? '' : select('q', 'Neighbour', ps.map(i => [i, label(i)]))}
          <div class="wc-pair"><div>${select('send', 'You send', types)}${select('give', 'Amount', amount)}</div><div>
          ${select('take', 'You receive', types)}${two ? select('get', 'Amount', amount) : '<p>Equal amounts</p>'}</div></div>
          ${two ? select('limit', 'Duration', [[5, 'Five loads'], [0, 'Until cancelled']]) : note('Five loads in each direction.')}
          ${note(why)}${button('offer', two ? 'Send offer' : 'Start agreement', two ? 'Your friend must agree before anything changes hands.' : 'Your ally exchanges matching loads.', { serial }, 'wc-primary', why)}`;
      } else {
        const mine = d.by === p, n = mine ? d.give : d.get, r = mine ? d.send : d.take, count = mine ? d.get : d.give, k = mine ? d.take : d.send;
        inside = `<h3>${d.live ? 'Trading with ' : mine ? 'Waiting for ' : 'Offer from '}${label(q)}</h3>
          <div class="wc-pair"><div>You send${money({ [r]: n })}${D.RES_NAME[r]}</div><div>You receive${money({ [k]: count })}${D.RES_NAME[k]}</div></div>
          <b>${num(d.done)} ${d.limit ? 'of ' + d.limit + ' loads delivered' : 'loads delivered · Until cancelled'}</b>`;
        if (d.live) {
          const short = R.short(s, d), left = d.next - s.tick, linked = root.HOMES.connected(s, p, q);
          const status = d.held.some(Boolean) ? 'On hold by ' + d.held.map((v, i) => v ? label(i) : '').filter(Boolean).join(' &amp; ') :
            missing || (short ? label(short[0]) + ' needs ' + goods(short[2] + C.keep, short[1]) + ' in store.' : left > 0 ? 'Next load ready in ' + num(when(d.next)) : 'Load ready.');
          inside += `<p>${linked ? 'Connected by road.' : 'No connecting road. Send a trader or ' +
            button('go', 'lay a road', 'Connect your markets or town centres.', { id: 'road' }, 'wc-link') + '.'}</p>`;
          inside += `<p>${status}</p><div class="wc-actions">${button('hold', d.held[p] ? 'Resume trade' : 'Pause trade', 'Either town may put deliveries on hold.', { serial })}${button('end', 'End agreement', 'Stop future deliveries for both towns.', { serial })}</div>`;
        } else inside += `<div class="wc-actions">${mine ? '' : button('accept', 'Accept offer', 'Approve these terms for both towns.', { serial }, 'wc-primary')}${button('end', mine ? 'Withdraw offer' : 'Decline', 'Clear this proposal at no cost.', { serial })}</div>`;
      }
      return lead + `<article class="wc-feature wc-trade">${photo('trade')}<div>${inside}</div></article>` + note('No goods change hands when supplies run short. Completed exchanges so far: ' + num(W.shipments || 0) + '.');
    }

    const pages = { plans, works, festivals, fields: fieldsPage, trade };
    open(`<header><h2>World Council</h2><div class="wc-names"></div></header>
      <nav aria-label="Council business">${Object.entries(tabs).map(([id, t]) => `<button type="button" data-tab="${id}">${ic(t[1])}${t[0]}</button>`).join('')}</nav>
      <div class="wc-main"></div><footer><div class="wc-stores">${D.RES.map(r => `<span>${ic(r)}<b data-r="${r}"></b></span>`).join('')}</div>
      ${chat || ''}<button type="button" data-return>Back</button></footer>`);
    const d = document.getElementById('dialog'), box = d.querySelector('.wc-main'), nav = [...d.querySelectorAll('nav button')];
    const change = k => { tab = k; box.scrollTop = 0; update(true); };
    const bind = (el, fn, hint) => { press(el, fn); tipOn(el, () => `<p>${hint}</p>`); };
    for (const el of nav) bind(el, () => { snd('click'); change(el.dataset.tab); }, tabs[el.dataset.tab][2]);
    bind(d.querySelector('[data-return]'), close, 'Leave the World Council.');
    const notice = document.createElement('p'); notice.className = 'wc-notice'; notice.setAttribute('role', 'status'); box.before(notice);
    const say = text => { notice.textContent = text; clearTimeout(notice.timer); notice.timer = setTimeout(() => { notice.textContent = ''; }, 4800); };
    function act({ a, props }) {
      snd('click');
      if (a === 'open') return change(props.tab);
      if (a === 'map' || a === 'go') return action(a, props.id);
      const args = a === 'offer' ? { ...draft, get: two ? draft.get : draft.give } : {};
      const r = cmd({ c: 'council', a, ...props, ...args });
      if (typeof r === 'string') say(r);
      update(true);
    }
    function update(force) {
      // A paused game can still receive orders from the other player.
      const now = performance.now(); if (!force && now - last < 180) return;
      last = now;
      const W = R.state(s), plain = names(), need = pending(W, p);
      if (nameText !== plain) { nameText = plain; d.querySelector('.wc-names').innerHTML = plain; }
      for (const b of d.querySelectorAll('.wc-stores b')) {
        const n = number(s.players[p].res[b.dataset.r]); if (n !== b.textContent) b.textContent = n;
      }
      for (const el of nav) { const k = el.dataset.tab; el.setAttribute('aria-pressed', String(k === tab)); el.classList.toggle('ask', need === k && tab !== k); }
      values = []; buttons = [];
      const html = pages[tab](W);
      if (old !== html) {
        const focus = document.activeElement, had = box.contains(focus), pos = box.scrollTop;
        old = html; box.innerHTML = html;
        live = [...box.querySelectorAll('[data-value],[data-meter]')];
        for (const el of box.querySelectorAll('[data-choice]')) {
          const i = +el.dataset.choice; bind(el, () => act(buttons[i]), buttons[i].hint);
        }
        for (const el of box.querySelectorAll('[data-draft]')) el.addEventListener('change', () => {
          const k = el.dataset.draft; draft[k] = k === 'send' || k === 'take' ? el.value : +el.value;
          if (k === 'send' && draft.send === draft.take) draft.take = D.RES.find(r => r !== draft.send);
          update(true);
        });
        if (root.ART_COUNCIL) for (const cv of box.querySelectorAll('[data-picture]')) root.ART_COUNCIL.picture(cv, cv.dataset.picture, s.players[p].color);
        box.scrollTop = pos;
        if (had) {
          const el = [...box.querySelectorAll('button:not(:disabled),select')].find(b => b.tagName === focus.tagName && b.dataset.draft === focus.dataset.draft && b.dataset.do === focus.dataset.do && b.dataset.item === focus.dataset.item);
          (el || nav.find(b => b.dataset.tab === tab)).focus({ preventScroll: true });
        }
      }
      for (const el of live) {
        const meter = el.hasAttribute('data-meter'), v = values[+(meter ? el.dataset.meter : el.dataset.value)];
        if (v === el._val) continue;
        el._val = v; if (meter) el.style.width = v; else el.textContent = v;
      }
    }
    update(true);
    return { update, say };
  }
  root.COUNCIL_UI = { mount, pending, brief };
})(window);
