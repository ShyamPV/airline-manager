// What’s going on: world events and decisions on the map, the panel that explains an event, and the challenge board.
const Live = Sim.live;
const brief = n => n >= 1e6 ? `${+(n / 1e6).toFixed(n < 1e7 ? 1 : 0)}M` : n >= 1e5 ? `${Math.round(n / 1e3)}K` : num(n);
const daysLeft = (S, t) => { const d = Math.max(1, Math.ceil((t - S.t) / 24)); return d > 13 ? `${Math.round(d / 7)} weeks left` : `${many(d, 'day')} left`; };
const upFirst = s => s[0].toUpperCase() + s.slice(1);

// ---------- world events ----------
// What an event does, in words. The share of lost flights already counts your weather desk.
const eventEffects = (S, e) => {
  const more = (v, n) => `${Math.round(Math.abs(v - 1) * 100)}% ${v > 1 ? 'more' : 'fewer'} ${n}`, up = (v, n) => `${n} cost ${Math.round((v - 1) * 100)}% more`, x = Live.exposed(S);
  return [e.closed && 'airports in its path close', e.cancel && `${Math.round(e.cancel * x * 100)}% of flights are cancelled`, e.late && `${Math.round(e.late * x * 100)}% more flights run late`, e.pax && more(e.pax, 'passengers'), e.cargo && `cargo pays ${Math.round((e.cargo - 1) * 100)}% more`, e.fuel && `fuel costs ${Math.round((e.fuel - 1) * 100)}% more`, e.fees && up(e.fees, 'airport and air traffic fees'), e.wear && `maintenance costs ${Math.round((e.wear - 1) * 100)}% more`, e.slow && 'heavy checks take 3 days longer'].filter(Boolean);
};
const eventAbout = (S, id) => S.world.find(e => e.n === +id);
// The worst news first, then whatever ends soonest
const happening = S => S.world.slice().sort((a, b) => !!b.path - !!a.path || Live.isGood(a) - Live.isGood(b) || a.until - b.until);
const eventRow = (S, e) => `<li data-k="w${e.n}"><button type="button" class="ev${Live.isGood(e) ? ' good' : ''}" data-do="event" data-id="${e.n}"${ui.sel && ui.sel.kind === 'event' && ui.sel.id === e.n ? ' aria-current="true"' : ''} aria-label="${esc(e.label)}${e.place ? `, ${esc(e.place)}` : ''}, ${daysLeft(S, e.until)}"><i>${icon(Live.describe(e).icon)}</i><span><b>${esc(e.label)}</b><small>${e.place ? `${esc(upFirst(e.place))}, ` : ''}${daysLeft(S, e.until)}</small></span></button></li>`;
function eventList(S) {
  const l = happening(S), fit = innerWidth < 820 ? 3 : 4, top = ui.more.world ? l : l.slice(0, fit); if (!l.length) return '';
  return `<ul class="happen" aria-label="World events">${top.map(e => eventRow(S, e)).join('')}${l.length > fit ? `<li><button type="button" class="ev all" data-do="more" data-v="world" aria-expanded="${!!ui.more.world}">${ui.more.world ? innerWidth < 820 ? 'Less' : 'Show fewer' : innerWidth < 820 ? `+${l.length - fit}` : `${l.length - fit} more`}</button></li>` : ''}</ul>`;
}
// A line about one event, for the city and route panels. It opens the event.
const stormAt = (S, e, l) => e.path && Live.landfall(S, e).find(o => l.includes(o.c));
const stormSays = (S, o) => `${esc(city(o.c))} ${o.from <= S.t ? 'is closed' : `closes ${inDays(S, o.from)}`} and reopens ${inDays(S, o.to + 24)}`;
const worldNote = (S, e, l) => { const good = Live.isGood(e); return `<button type="button" class="note ${good ? 'good' : 'bad'}" data-do="event" data-id="${e.n}">${icon(Live.describe(e).icon)}<span><b>${esc(e.label)}.</b> ${e.path ? stormSays(S, stormAt(S, e, l)) : upFirst(eventEffects(S, e).join(', '))}. ${e.path ? '' : `<small>${daysLeft(S, e.until)}</small>`}</span></button>`; };
const cityWorld = (S, c) => S.world.filter(e => e.path ? stormAt(S, e, [c]) : Live.covers(e, c) && !e.all);
const routeWorld = (S, r) => S.world.filter(e => e.path ? stormAt(S, e, [r.a, r.b]) : Live.hits(e, r.a, r.b));

act.event = d => {
  const S = ui.S, e = eventAbout(S, d.id); if (!e) return; select({ kind: 'event', id: e.n }, true); if (ui.page !== 'map') return;
  const mine = Live.touched(S, e), ends = [...new Set(mine.flatMap(r => [r.a, r.b]))].filter(c => e.link || Live.covers(e, c));
  if (e.at) GameMap.go(e.at[1], e.at[0], e.km > 700 ? 2.1 : 2.8); else if (ends.length) GameMap.fit(ends.slice(0, 60), 1, 3.2);
};
dockView.event = (S, id) => {
  const e = eventAbout(S, id); if (!e) return null;
  const D = Live.describe(e), mine = Live.touched(S, e).sort((a, b) => (b.last ? b.last.profit : 0) - (a.last ? a.last.profit : 0)), good = Live.isGood(e), fx = eventEffects(S, e), some = ui.more.touched ? mine : mine.slice(0, 7);
  let h = dockHead(esc(e.label), `${e.place ? `${esc(upFirst(e.place))} · ` : ''}until ${when(S, e.until)}`);
  h += `<div class="evhead ${good ? 'good' : ''}"><i>${icon(D.icon)}</i>${e.text ? `<p>${esc(e.text)}</p>` : ''}</div>${meter((S.t - e.from) / (e.until - e.from))}`;
  h += `<section><h3>What it does</h3><ul class="fx">${fx.map(t => `<li>${icon(good ? 'trending-up' : 'triangle-alert')}<span>${upFirst(t)}${e.short ? ` on flights under ${num(e.short)} km` : e.long ? ` on flights over ${num(e.long)} km` : ''}</span></li>`).join('')}</ul>${D.tip ? `<p class="mute">${esc(D.tip)}</p>` : ''}</section>`;
  if (e.path) {
    const l = Live.landfall(S, e);
    h += `<section><h3>Your cities in its way</h3>${l.length ? `<ul class="list plain">${l.map(o => `<li><button type="button" class="link" data-do="city" data-id="${o.c}"><b>${esc(city(o.c))}</b></button><span>${o.from <= S.t ? 'closed now' : `closes ${inDays(S, o.from)}`}<small>reopens ${inDays(S, o.to + 24)}</small></span></li>`).join('')}</ul>` : '<p class="mute">It has passed all of your cities.</p>'}</section>`;
  }
  h += `<section><h3>${mine.length ? `${many(mine.length, 'route')} of yours ${mine.length === 1 ? 'is' : 'are'} affected` : 'None of your routes are affected'}</h3>${mine.length ? `<ul class="list plain">${some.map(r => `<li><button type="button" class="link" data-do="route" data-id="${r.id}"><b>${esc(city(r.a))} to ${esc(city(r.b))}</b></button><span class="rt">${r.last && r.last.flights ? `${signed(r.last.profit)}` : '<small>new</small>'}${pin('route', r.id, `${city(r.a)} to ${city(r.b)}`)}</span></li>`).join('')}</ul>${mine.length > 7 ? btn(ui.more.touched ? 'Show fewer' : `Show all ${mine.length}`, 'more', { v: 'touched' }, { cls: 'text' }) : '<p class="mute">Profit last week.</p>'}` : ''}</section>`;
  if ((e.cancel || e.late || e.closed) && WORLD_DESK(S) < 3) h += `<section>${btn('Weather desk at headquarters', 'page', { v: 'company' }, { cls: 'wide', icon: 'tornado', tip: 'Each stage saves 15% of the flights that events would cost you.' })}</section>`;
  return h;
};
const WORLD_DESK = S => S.proj.met || 0;

// ---------- decisions ----------
const askCard = S => { const q = Live.question(S); return q ? `<button type="button" class="askcard" data-do="ask" data-k="ask${q.id}"><i>${icon(q.icon)}</i><span><b>${esc(q.title)}</b><small>Your decision, ${daysLeft(S, q.until)}</small></span>${icon('chevron-right')}</button>` : ''; };
act.ask = () => {
  const S = ui.S, q = S && Live.question(S); ui.askNow = false; if (!q) return;
  dialog(`<div class="askhead"><i>${icon(q.icon)}</i><h2>${esc(q.title)}</h2></div><p>${esc(q.text)}</p><div class="choices">${q.opts.map((o, i) => `<button type="button" data-do="answer" data-v="${i}" data-id="${q.id}"${o.off ? ' disabled' : ''}><span><b>${esc(o.label)}</b><small>${esc(o.text)}</small></span>${o.cost ? `<span class="prize${o.off ? ' off' : ''}">${o.off ? 'Not enough cash' : `${coin()}${money(o.cost)}`}</span>` : ''}</button>`).join('')}</div><div class="row end asklater"><small>You have ${money(S.cash)}. If you don’t answer by ${when(S, q.until)}, the last option happens.</small>${btn('Decide later', 'close', {}, { cls: 'quiet' })}</div>`);
};
act.answer = d => {
  const S = ui.S; if (!S.ask || S.ask.id !== +d.id) { closeDialog(); return; }
  const r = Live.answer(S, +d.v); if (!attempt(r)) return; closeDialog(); Sim.goals(S);
  ui.seen = S.news[0].id; toast(r.text, r.good ? 'good' : 'bad'); r.good ? Sound.stamp() : Sound.no();
};
// The question opens by itself, but never while you're dragging, typing, or reading another window
let held = false; addEventListener('pointerdown', () => { held = true; }, true); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { held = false; }, true);
function askTick(S) { if (!ui.askNow || !S.ask) return; const a = document.activeElement; if (held || $('#dlg').open || (a && a.matches('input[type=text],select')) || S.over) return; act.ask(); Sound.open(); }

// ---------- challenges ----------
const STAR = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m10 1.500 2.600 5.300 5.900.8-4.300 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800L1.500 7.600l5.900-.8Z"/></svg>';
const STAR_NAME = ['no star yet', 'bronze', 'silver', 'gold'];
const tierStars = n => `<span class="trio" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">${STAR}</i>`).join('')}</span>`;
const trialValue = (T, n) => brief(Math.floor(n));
// Progress towards gold, with a star where each prize is won
function track(z, T) {
  const top = z.tiers[2], lo = z.zero || 0, at = v => Math.max(0, Math.min(1, (v - lo) / (top - lo || 1))) * 100;
  return `<div class="track"><span class="meter"><i style="width:${at(z.have).toFixed(1)}%"></i></span>${z.tiers.map((t, i) => `<em class="${z.got > i ? 'on' : ''}" style="left:${at(t).toFixed(1)}%">${STAR}<small>${brief(t)}</small></em>`).join('')}</div>`;
}
const trialRow = S => { const z = S.trial; if (!z) return ''; const T = Live.TRIALS[z.id], next = z.tiers[z.got]; return `<li data-k="trial" class="quest trial"><span class="qi">${icon(T.icon)}</span><div><b>${T.name}</b>${meter((z.have - (z.zero || 0)) / (next - (z.zero || 0) || 1))}<small>${trialValue(T, z.have)} of ${brief(next)} ${T.unit} for ${STAR_NAME[z.got + 1]}, ends ${inDays(S, z.until)}</small></div></li>`; };
function challengeBoard(S) {
  const z = S.trial, best = Object.keys(Live.TRIALS).filter(k => S.stars[k]), won = Sim.sum(Object.values(S.stars), n => n), all = Object.keys(Live.TRIALS).length * 3;
  let h = `<section><h2>Challenge <small>${won} of ${all} stars</small></h2>`;
  if (z) {
    const T = Live.TRIALS[z.id];
    h += `<div class="card trialcard"><div class="trialtop"><span class="qi">${icon(T.icon)}</span><div><b>${T.name}</b><p>${T.how(S)}</p></div>${tierStars(z.got)}</div>${track(z, T)}<p class="line"><span><b>${trialValue(T, z.have)}</b> ${T.unit} so far</span><span>ends ${inDays(S, z.until)}</span></p><p class="mute">${T.tip}</p><p class="line"><span class="pays">${[1, 2, 3].map(i => `<span data-tip="${upFirst(STAR_NAME[i])}">${tierStars(i)} ${money(z.pay[i])}${i === 3 ? ' and a perk' : ''}</span>`).join('')}</span></p><div class="row end">${btn(z.got ? `Stop and take ${STAR_NAME[z.got]}` : 'Give up', 'endtrial', {}, { cls: 'quiet' })}</div></div>`;
  } else if (S.lvl < Live.TRIAL_LEVEL) h += `<p class="mute">Challenges start at level ${Live.TRIAL_LEVEL}. Each one runs for a few months and has three stars to win.</p>`;
  else {
    const l = Live.trialOpen(S) ? Sim.trialOffer(S) : []; ui.trialSeen = S.trialOffer ? S.trialOffer.t : 0;
    h += l.length ? `<p class="mute">Pick one. You can run one at a time, and the prizes grow with your airline.</p><ul class="offers">${l.map(o => { const T = Live.TRIALS[o.id]; return `<li data-k="${o.id}"><span class="qi">${icon(T.icon)}</span><div><b>${T.name}</b>${S.stars[o.id] ? tierStars(S.stars[o.id]) : ''}<p>${T.how(S)}</p><small>${T.weeks} weeks. ${o.tiers.map(brief).join(', ')} ${T.unit} for bronze, silver, gold.</small></div><span class="go2"><span class="prize">${coin()}${money(Live.purse(S, 1))} to ${money(Live.purse(S, 3))}</span>${btn('Start', 'starttrial', { id: o.id }, { cls: 'main' })}</span></li>`; }).join('')}</ul>` : `<p class="mute">New challenges arrive ${S.trialAt > S.t ? inDays(S, S.trialAt) : 'once you’ve flown for three weeks'}.</p>`;
  }
  if (best.length) h += `<ul class="starlist">${best.sort((a, b) => S.stars[b] - S.stars[a]).map(k => `<li><span>${Live.TRIALS[k].name}</span>${tierStars(S.stars[k])}</li>`).join('')}</ul>`;
  return h + '</section>';
}
act.starttrial = (d, el) => { if (attempt(Sim.startTrial(ui.S, d.id))) { Sound.stamp(); Fx.confetti(el, 24); } };
act.endtrial = () => { const z = ui.S.trial; if (!z) return; confirmBox(z.got ? 'Stop this challenge?' : 'Give up this challenge?', z.got ? `You take ${STAR_NAME[z.got]} and ${money(z.pay[z.got])}. ${z.got < 3 ? `There’s still time to reach ${STAR_NAME[z.got + 1]}.` : ''}` : 'You haven’t won a star yet, so there’s no prize.', z.got ? `Take ${STAR_NAME[z.got]}` : 'Give up', () => Sim.endTrial(ui.S), !z.got); };

// ---------- medals ----------
const goalValue = (g, n) => g.cash ? money(Math.max(0, n)) : g.pct ? `${n}%` : brief(Math.floor(Math.max(0, n)));
const goalMeter = (S, g) => { const at = Sim.reached(S, g); return g.need > 1 ? `${meter(at / g.need)}<small>${goalValue(g, Math.min(at, g.need))} of ${goalValue(g, g.need)}</small>` : ''; };
const nextGoal = S => cached('next', [Math.floor(S.t / 12), S.done.length, S.routes.length, S.planes.length, S.lvl].join(), () => { const g = Sim.nextGoals(S, 1)[0]; return g ? { g, m: goalMeter(S, g) } : null; });
function medalPage(S) {
  const G = CONTENT.GOALS, F = ui.view.medals || 'close', has = new Set(S.done), li = g => { const d = has.has(g.id); return `<li data-k="${g.id}" class="${d ? 'got' : ''}">${medal(g, d)}<b>${g.name}</b><small>${d ? 'Earned' : g.how}</small>${d ? '' : goalMeter(S, g)}${g.reward && !d ? `<span class="prize">${coin()}${money(g.reward)}</span>` : ''}</li>`; };
  const tiers = [1, 2, 3, 4].map(t => [t, G.filter(g => g.tier === t && has.has(g.id)).length, G.filter(g => g.tier === t).length]);
  let h = `<div class="sift">${seg('medalview', [['close', 'Closest'], ['all', `All ${G.length}`], ['got', `Earned (${S.done.length})`]], F)}<ul class="tiers">${tiers.map(([t, a, b]) => `<li class="t${t}"><i></i>${['', 'Bronze', 'Silver', 'Gold', 'Diamond'][t]} <b>${a} of ${b}</b></li>`).join('')}</ul></div>`;
  if (F === 'close') { const l = Sim.nextGoals(S, 12); return h + (l.length ? `<ul class="medals">${l.map(li).join('')}</ul>` : '<div class="empty"><h2>Every medal is yours</h2><p>There is nothing left to win. Nobody can say you didn’t try.</p></div>'); }
  if (F === 'got' && !S.done.length) return h + '<div class="empty"><h2>No medals yet</h2><p>The first ones come quickly once you open a route.</p></div>';
  return h + Object.entries(CONTENT.GROUPS).map(([k, n]) => { const l = G.filter(g => g.g === k), got = l.filter(g => has.has(g.id)), show = F === 'got' ? got : l; return show.length ? `<section class="medalset"><h2>${n} <small>${got.length} of ${l.length}</small></h2><ul class="medals">${show.map(li).join('')}</ul></section>` : ''; }).join('');
}
act.medalview = d => { ui.view.medals = d.v; };

// ---------- what the engine tells us ----------
Sim.onAsk = () => { if (ui.prefs.ask !== false) ui.askNow = true; ui.dirty = true; };
Sim.onStar = (z, T) => moment({ art: `<span class="bigstar s${z.got}">${STAR}</span>`, title: `${upFirst(STAR_NAME[z.got])} in ${T.name}`, sub: z.got < 3 ? `${brief(z.tiers[z.got])} ${T.unit} for ${STAR_NAME[z.got + 1]}` : 'You did it all. A perk is yours.', to: 'journal', tab: 'missions', fx: el => { chime([523, 659, 784]); Fx.confetti(el, 40); } });
Sim.onTrial = (z, T, g, cash) => moment({ art: `<span class="bigstar s${g}">${STAR}</span>`, title: g ? `${T.name}: ${STAR_NAME[g]}` : `${T.name} is over`, sub: g ? `${money(cash)} prize${g === 3 ? ' and a perk' : ''}` : 'No star this time. It will come round again.', to: 'journal', tab: 'missions', ms: 3400, fx: el => { if (g) { Sound.pay(); Fx.coins(el, 6 + g * 4); } } });
Sim.onRival = (kind, a, b) => moment({ art: fin(a), title: kind === 'merge' ? `${a.name} buys ${b.name}` : `${a.name} takes off`, sub: kind === 'merge' ? 'One bigger rival instead of two.' : `A new airline from ${city(a.hub)}.`, to: 'world', ms: 3400 });
