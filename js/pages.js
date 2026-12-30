// Full-screen scenes: routes, hangar, showroom, hubs, bank, headquarters, league and awards.
const sceneHead = (ic, title, sub, extra = '') => `<header class="sh">${gicon(ic)}<div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="row">${extra}</div><button type="button" class="x" data-do="page" data-v="map" aria-label="Back to the map">${icon('x')}</button></header>`;
// Long lists stay open until you fold them again
const showAll = (v, n, cap, cls) => n > cap ? btn(ui.more[v] ? 'Show fewer' : `Show all ${n}`, 'more', { v }, { cls }) : '';
function table(name, cols, rows, o = {}) {
  const [key, dir] = ui.sort[name] || [], col = cols.find(c => c.k === key);
  if (col && col.v) rows = rows.slice().sort((a, b) => { const x = col.v(a), y = col.v(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir; });
  const cap = ui.more[name] ? 1e9 : o.cap || 60, all = rows.length; rows = rows.slice(0, cap);
  return `<div class="tw"><table class="${name}"><thead><tr>${cols.map(c => `<th class="${c.r ? 'r' : ''}"${c.k === key ? ` aria-sort="${dir > 0 ? 'ascending' : 'descending'}"` : ''}>${c.v && !o.fixed ? `<button type="button" data-do="sort" data-t="${name}" data-v="${c.k}"${c.tip ? ` data-tip="${esc(c.tip)}"` : ''}>${c.h}${c.k === key ? icon(dir > 0 ? 'chevron-up' : 'chevron-down') : ''}</button>` : c.h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr data-k="${o.id(r)}"${o.row ? ` data-do="${o.row}" data-id="${o.id(r)}" tabindex="0"` : ''} class="${o.cls ? o.cls(r) : ''}">${cols.map(c => `<td class="${c.r ? 'r' : ''}">${c.c(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${showAll(name, all, o.cap || 60, 'text')}`;
}
act.sort = d => { const c = ui.sort[d.t] || []; ui.sort[d.t] = [d.v, c[0] === d.v ? -c[1] : ['reg', 'name', 'type', 'base'].includes(d.v) ? 1 : -1]; };
act.page = d => {
  ui.page = d.v; if (d.tab) ui.tab = d.tab; ui.picks = null;
  if (ui.sel && (d.v !== 'map' && ['city', 'plan', 'new'].includes(ui.sel.kind) || ['type', 'region'].includes(ui.sel.kind))) select(null, true);
  if (d.v === 'permits' && !ui.sel && innerWidth >= 1080) select({ kind: 'region', id: firstRegion(ui.S) }, true);
  $('#page').scrollTop = 0; if (d.v === 'journal') ui.read = ui.S.news.length ? ui.S.news[0].id : 0;
};
act.cards = d => { ui.prefs.cards = d.v === 'cards'; savePrefs(); };
const viewSwitch = names => seg('cards', [['cards', names[0]], ['list', names[1]]], ui.prefs.cards ? 'cards' : 'list');
const empty = (title, text, b) => `<div class="empty"><h2>${title}</h2><p>${text}</p>${b}</div>`;
const chipRow = (name, list, cur) => `<div class="chips">${list.map(([v, l, n]) => `<button type="button" data-do="${name}" data-v="${v}" aria-pressed="${v === cur}">${l}${n === undefined ? '' : `<small>${n}</small>`}</button>`).join('')}</div>`;

// ---------- filters shared by routes and the hangar ----------
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tally = l => { const m = new Map(); for (const k of l) m.set(k, (m.get(k) || 0) + 1); return m; };
const loadOf = v => SIDE[v] ? v : 'all';
const loadSeg = (name, cur, count) => seg(name, [['all', 'Both'], ['pax', SIDE.pax[0]], ['cargo', SIDE.cargo[0]]].map(([v, l]) => [v, `${l}<small>${count(v)}</small>`]), cur);
// Aircraft types in one list, grouped by kind. You can pick a whole kind ("cat:wb") or one model.
const KINDS = { prop: 'turboprops', rj: 'regional jets', nb: 'narrow-bodies', wb: 'wide-bodies', sst: 'supersonic jets', f: 'freighters' };
const isType = (v, id) => !v || (v.startsWith('cat:') ? TYPE[id].cat === v.slice(4) : id === v);
function typePick(name, count, cur) {
  const ids = [...count.keys()], total = c => ids.reduce((n, id) => n + (TYPE[id].cat === c ? count.get(id) : 0), 0), opt = (v, label) => `<option value="${v}"${v === cur ? ' selected' : ''}>${label}</option>`;
  if (cur && !cur.startsWith('cat:') && !count.has(cur)) { ids.push(cur); count.set(cur, 0); }
  return `<select data-ch="${name}" aria-label="Aircraft type">${opt('', 'Any aircraft type')}${Object.keys(KINDS).filter(c => ids.some(id => TYPE[id].cat === c) || cur === 'cat:' + c).map(c => { const l = ids.filter(id => TYPE[id].cat === c); return `<optgroup label="${upFirst(KINDS[c])}">${l.length > 1 || cur === 'cat:' + c ? opt('cat:' + c, `All ${KINDS[c]} (${total(c)})`) : ''}${l.sort((a, b) => TYPE[a].name.localeCompare(TYPE[b].name, 'en', { numeric: true })).map(id => opt(id, `${esc(TYPE[id].name)} (${count.get(id)})`)).join('')}</optgroup>`; }).join('')}</select>`;
}

// ---------- routes: a wall of boarding passes ----------
const seatsSold = (S, r) => { const q = Sim.perfOf(S, r.id); return q.cap.y || q.cap.j ? (q.cap.y * q.lf.y + q.cap.j * q.lf.j + q.cap.f * q.lf.f) / (q.cap.y + q.cap.j + q.cap.f) : q.lf.c; };
const wk = (r, k) => r.last ? r.last[k] : 0;
const flown = r => r.last && r.last.flights;
const TICKET_SORT = { profit: ['Most profit', (a, b) => wk(b, 'profit') - wk(a, 'profit')], worst: ['Needs attention', (a, b) => wk(a, 'profit') - wk(b, 'profit')], newest: ['Newest', (a, b) => b.opened - a.opened || b.id - a.id], far: ['Longest', (a, b) => Sim.dist(b.a, b.b) - Sim.dist(a.a, a.b)] };
function ticket(S, r) {
  const x = Sim.X(S), on = x.on.get(r.id), n = x.freq.get(r.id), lf = n ? seatsSold(S, r) : 0, g = Sim.grade(S, r), wait = S.orders.some(o => o.route === r.id);
  const name = `${city(r.a)} to ${city(r.b)}`, g2 = swapKnown(r);
  return `<div class="tk" data-k="${r.id}"><button type="button" class="ticket${ui.sel && ui.sel.kind === 'route' && ui.sel.id === r.id ? ' on' : ''}" data-do="route" data-id="${r.id}"><span class="tm"><span class="tb"><span>${esc(S.name)}</span><span>${on.length ? sideTag(sideOf(TYPE[on[0].p.type], on[0].p.cfg)) + esc(TYPE[on[0].p.type].name) + (on.length > 1 ? ` +${on.length - 1}` : '') : wait ? 'On order' : 'No aircraft'}</span></span>
    <span class="tc"><b>${r.a}</b><span class="tl">${icon('plane')}</span><b>${r.b}</b></span><span class="tn"><span>${esc(city(r.a))}</span><span>${esc(city(r.b))}</span></span>
    <span class="tf"><span>${n ? `${many(n, 'trip')} a week` : 'Grounded'}</span><span>${n ? `${pct(lf)} full` : ''}</span></span>${meter(lf)}${g2 ? `<span class="tw2">${sideTag(g2.to)}${SIDE[g2.to][0]} would pay ${money(g2.gain)} more</span>` : ''}</span>
    <span class="ts">${gradeTag(g)}${flown(r) ? `${signed(r.last.profit)}<small>last week</small>` : '<small>First week</small>'}</span></button>${pin('route', r.id, name)}</div>`;
}
const ROUTES = { all: ['Any state', () => true], loss: ['Losing money', (S, r) => wk(r, 'profit') < 0], thin: ['Under 60% full', (S, r) => Sim.X(S).freq.get(r.id) > 0 && seatsSold(S, r) < 0.6], none: ['No aircraft', (S, r) => !Sim.X(S).on.get(r.id).length], swap: ['Worth switching', (S, r) => !!swapKnown(r)] };
// What a route carries and which aircraft fly it, taken from the aircraft on it today
function routeFilter(S) {
  if (S.routes.length < 4) return { list: S.routes.slice(), bar: '', none: '', state: 'all' };
  const V = ui.view, on = r => Sim.X(S).on.get(r.id), load = loadOf(V.rload), type = V.rtype && S.routes.some(r => on(r).some(o => isType(V.rtype, o.p.type))) ? V.rtype : '', hub = S.hubs[V.rhub] ? V.rhub : '', state = ROUTES[V.rstate] ? V.rstate : 'all', q = plain((V.rq || '').trim()), hubs = Object.keys(S.hubs);
  const named = c => plain(AP[c].city).includes(q) || plain(AP[c].country).startsWith(q) || c.toLowerCase() === q;
  const flies = (r, l, t) => (l === 'all' && !t) || on(r).some(o => (l === 'all' || sideOf(TYPE[o.p.type], o.p.cfg) === l) && isType(t, o.p.type));
  const is = o => { const f = { load, type, hub, state, ...o }; return S.routes.filter(r => (!f.hub || r.a === f.hub || r.b === f.hub) && (!q || named(r.a) || named(r.b)) && flies(r, f.load, f.type) && ROUTES[f.state][1](S, r)); }, list = is({}), some = load !== 'all' || type || hub || q || state !== 'all';
  const kinds = tally(is({ type: '' }).flatMap(r => [...new Set(on(r).filter(o => load === 'all' || sideOf(TYPE[o.p.type], o.p.cfg) === load).map(o => o.p.type))])), sort = TICKET_SORT[V.ticket] ? V.ticket : 'profit';
  return { list, state, sort, bar: `<div class="sifts"><div class="sift">${loadSeg('rload', load, l => is({ load: l }).length)}${typePick('rtype', kinds, type)}${hubs.length > 1 ? `<select data-ch="rhub" aria-label="Hub"><option value="">Any hub</option>${hubs.map(c => `<option value="${c}"${c === hub ? ' selected' : ''}>${esc(city(c))} (${is({ hub: c }).length})</option>`).join('')}</select>` : ''}<input type="text" data-in="rq" value="${esc(V.rq || '')}" placeholder="City or country" aria-label="Find a route by city or country" autocomplete="off" spellcheck="false"></div>
    <div class="sift">${chipRow('rstate', Object.entries(ROUTES).map(([v, o]) => [v, o[0], is({ state: v }).length]).filter(c => c[0] === 'all' || c[2] || c[0] === state), state)}${some && list.length ? `<span class="told">${money(Sim.sum(list, r => wk(r, 'profit')), true)} last week</span>` : ''}${ui.prefs.cards && state !== 'swap' ? `<label class="sorter"><span>Sort by</span><select data-ch="ticketsort" aria-label="Sort routes by">${Object.entries(TICKET_SORT).map(([v, l]) => `<option value="${v}"${v === sort ? ' selected' : ''}>${l[0]}</option>`).join('')}</select></label>` : ''}</div></div>`,
    none: list.length ? '' : empty('No routes match', 'Try another filter.', btn('Show every route', 'allroutes')) };
}
act.rload = d => { ui.view.rload = d.v; }; act.rstate = d => { ui.view.rstate = d.v; }; act.allroutes = () => { for (const k of ['rload', 'rtype', 'rhub', 'rstate', 'rq']) delete ui.view[k]; };
input.rtype = v => { ui.view.rtype = v; }; input.rhub = v => { ui.view.rhub = v; }; input.rq = v => { ui.view.rq = v; }; input.ticketsort = v => { ui.view.ticket = v; };
pageView.routes = S => {
  if (!S.routes.length) return sceneHead('routes', 'Routes') + empty('No boarding passes yet', 'Every route you open is printed as a ticket and graded each Monday. Pick a city on the globe to print your first.', btn('Open a route', 'newroute', {}, { cls: 'main', icon: 'route' }));
  const x = Sim.X(S), tot = Sim.sum(S.routes, r => wk(r, 'profit')), lose = S.routes.filter(r => wk(r, 'profit') < 0).length;
  let h = sceneHead('routes', 'Routes', `${many(S.routes.length, 'route')} made ${money(tot)} last week${lose ? `. ${many(lose, 'route')} lost money` : ''}.`, btn('Best fares everywhere', 'allfares', {}, { icon: 'tags' }) + viewSwitch(['Tickets', 'List']));
  const F = routeFilter(S); h += F.bar + F.none; if (F.none) return h;
  if (ui.prefs.cards) {
    const cap = ui.more.tickets ? 1e9 : 36, list = F.state === 'swap' ? F.list.sort((p, q) => swapKnown(q).gain - swapKnown(p).gain) : F.list.sort(TICKET_SORT[F.sort || 'profit'][1]);
    return h + `<div class="tickets">${list.slice(0, cap).map(r => ticket(S, r)).join('')}</div>${showAll('tickets', list.length, 36)}`;
  }
  return h + table('routes', [
    { k: 'grade', h: 'Grade', v: r => -'SABCD'.indexOf(Sim.grade(S, r) || 'D'), c: r => gradeTag(Sim.grade(S, r)) },
    { k: 'name', h: 'Route', v: r => city(r.b), c: r => `<span class="pinned"><span><b>${esc(city(r.a))} to ${esc(city(r.b))}</b><small>${codes(r.a, r.b)} ${km(Sim.dist(r.a, r.b))}</small></span>${pin('route', r.id, `${city(r.a)} to ${city(r.b)}`)}</span>` },
    { k: 'planes', h: 'Aircraft', v: r => x.on.get(r.id).length, c: r => { const l = x.on.get(r.id), wait = S.orders.some(o => o.route === r.id); const g = swapKnown(r); return l.length ? `${sideTag(sideOf(TYPE[l[0].p.type], l[0].p.cfg))}${esc(TYPE[l[0].p.type].name)}<small>${l.length > 1 ? `and ${l.length - 1} more` : l[0].p.reg}${g ? `. <b class="up">${SIDE[g.to][0]}: ${money(g.gain, true)}</b>` : ''}</small>` : wait ? '<span class="mute">On order</span>' : '<b class="down">None</b>'; } },
    { k: 'freq', h: 'Trips a week', r: 1, v: r => x.freq.get(r.id), c: r => x.freq.get(r.id) },
    { k: 'load', h: 'Seats sold', v: r => seatsSold(S, r), c: r => `${pct(seatsSold(S, r))}${meter(seatsSold(S, r))}`, tip: 'In a normal week, at today’s fares.' },
    { k: 'rev', h: 'Revenue', r: 1, v: r => wk(r, 'rev'), c: r => flown(r) ? money(r.last.rev) : '<span class="mute">New</span>', tip: 'Last week' },
    { k: 'profit', h: 'Profit', r: 1, v: r => wk(r, 'profit'), c: r => flown(r) ? signed(r.last.profit) : '', tip: 'Last week, after flight costs and leases' },
    { k: 'trend', h: 'Last 26 weeks', c: r => bars(r.hist) },
  ], F.list, { id: r => r.id, row: 'route', cls: r => ui.sel && ui.sel.kind === 'route' && ui.sel.id === r.id ? 'on' : '' });
};
act.allfares = () => { const S = ui.S; for (const r of S.routes) if (Sim.planesOn(S, r.id).length) r.fare = Sim.bestFares(S, r, Sim.assignsOf(S, r.id)); Sim.dirty(S); Sound.pay(); toast('Fares updated on every route.', 'good'); };

// ---------- the hangar ----------
const bayArt = t => `<span class="art" style="--w:${Math.round(38 + 56 * Math.min(1, t.art.L / 76))}%">${planePic(t)}</span>`;
function planeStatus(S, p) { if (p.check) return ['care', `${AWAY[p.check.kind] || 'In the workshop'} until ${when(S, p.check.until)}`]; if (!p.rot.length) return ['idle', 'Idle. Give it a route']; const w = Sim.where(S, p); return w.a ? ['fly', `Flying ${w.a} to ${w.b}`] : ['ground', `At the gate in ${city(w.at)}`]; }
const SPARE = 8, spareHours = (S, p) => Sim.PLANE_HOURS - Sim.hoursUsed(S, p);      // enough for one more short return trip
const BAYS = { all: ['All', () => true], idle: ['Idle', (S, p) => !p.rot.length && !p.check], spare: ['Spare hours', (S, p) => p.rot.length && !p.check && spareHours(S, p) >= SPARE], care: ['Worn', (S, p) => p.cond < 0.6 || !!p.check], loss: ['Losing money', (S, p) => p.last && p.last.profit < 0] };
// All of these work together, in both views
const HELD = { all: ['All', () => true], owned: ['Owned', p => p.own === 'owned'], lease: ['Leased', p => p.own === 'lease'] };
function fleetFilter(S) {
  const V = ui.view, bay = BAYS[V.bay] ? V.bay : 'all', own = ui.picks ? 'lease' : HELD[V.own] ? V.own : 'all', load = loadOf(V.load), type = V.type && S.planes.some(p => isType(V.type, p.type)) ? V.type : '';
  const is = o => { const f = { bay, own, load, type, ...o }; return S.planes.filter(p => HELD[f.own][1](p) && BAYS[f.bay][1](S, p) && (f.load === 'all' || sideOf(TYPE[p.type], p.cfg) === f.load) && isType(f.type, p.type)); }, list = is({}); if (ui.picks) list.sort((p, q) => payback(S, p) - payback(S, q)); else if (bay === 'spare') list.sort((p, q) => spareHours(S, q) - spareHours(S, p));
  const sum = f => list.reduce((n, p) => n + f(p), 0), told = !list.length ? '' : bay === 'spare' ? `${many(Math.round(sum(p => spareHours(S, p))), 'hour')} to fill` : own === 'owned' ? `Worth ${money(sum(p => Sim.planeValue(S, p)))}` : own === 'lease' ? `Leases cost ${money(sum(p => p.rate))} a week` : bay !== 'all' || load !== 'all' || type ? `${money(sum(p => p.last ? p.last.profit : 0), true)} last week` : '';
  const none = own !== 'all' && !S.planes.some(HELD[own][1]) ? own === 'owned' ? ['You don\'t own any aircraft yet', 'Everything you fly is leased. Buy one in the showroom, or open a leased aircraft to buy it out.'] : ['Nothing is leased', 'You own every aircraft you fly.'] : ['No aircraft match', 'Try another filter.'];
  return { list, bar: `<div class="sifts"><div class="sift">${ui.picks ? '' : seg('held', Object.entries(HELD).map(([v, h]) => [v, `${h[0]}<small>${is({ own: v }).length}</small>`]), own)}${loadSeg('load', load, l => is({ load: l }).length)}${typePick('ftype', tally(is({ type: '' }).map(p => p.type)), type)}</div>
    <div class="sift">${chipRow('bay', Object.entries(BAYS).map(([v, b]) => [v, v === 'all' ? 'Any state' : b[0], is({ bay: v }).length]).filter(c => c[0] === 'all' || c[2] || c[0] === bay), bay)}${ui.picks ? list.length ? `<span class="told quick">${btn(`Choose all ${list.length}`, 'pickall', {})}${btn('As many as I can afford', 'pickall', { v: 'cash' })}</span>` : '' : told ? `<span class="told">${told}</span>` : ''}</div></div>`, none: list.length || !S.planes.length ? '' : empty(none[0], none[1], btn('Show every aircraft', 'held', { v: 'all', all: 1 })) };
}
act.held = d => { ui.view.own = d.v; if (d.all) for (const k of ['bay', 'load', 'type']) delete ui.view[k]; };
act.load = d => { ui.view.load = d.v; }; input.ftype = v => { ui.view.type = v; };
// ---------- buying several leased aircraft at once ----------
const payback = (S, p) => Sim.buyoutPrice(S, p) / Math.max(1, p.rate);      // weeks of lease the price stands for
const inYears = w => w < 100 ? many(Math.max(1, Math.round(w)), 'week') : `${num(w / 52, 1)} years`;
const chosen = S => S.planes.filter(p => ui.picks.has(p.id) && p.own === 'lease');
function buyBar(S) {
  const list = chosen(S), cost = Sim.sum(list, p => Sim.buyoutPrice(S, p)), saves = Sim.sum(list, p => p.rate), short = cost - S.cash;
  return `<div class="buybar"><div><b>${list.length ? `${many(list.length, 'aircraft', 'aircraft')} for ${money(cost)}` : 'Choose the aircraft you want to buy'}</b><small>${list.length ? short > 0 ? `<span class="down">You’re ${money(short)} short.</span>` : `Saves ${money(saves)} of leases a week. Pays for itself in ${inYears(cost / Math.max(1, saves))}.` : `You have ${money(S.cash)}. The best value comes first.`}</small></div>${list.length ? btn('Clear', 'pickall', { v: 'none' }) : ''}${btn('Cancel', 'buyouts')}${btn(list.length ? `Buy ${list.length}` : 'Buy', 'buypicks', {}, { cls: 'main', icon: 'badge-check', off: !list.length || short > 0 })}</div>`;
}
act.buyouts = () => { if (ui.picks) ui.picks = null; else { select(null, true); ui.picks = new Set(); ui.page = 'fleet'; $('#page').scrollTop = 0; } };
act.tickoff = d => { const id = +d.id; ui.picks.has(id) ? ui.picks.delete(id) : ui.picks.add(id); };
act.pickall = d => {
  const S = ui.S; if (d.v === 'none') { ui.picks.clear(); return; } const list = fleetFilter(S).list; if (d.v !== 'cash') { for (const p of list) ui.picks.add(p.id); return; }
  let left = S.cash; ui.picks.clear(); for (const p of list) { const c = Sim.buyoutPrice(S, p); if (c <= left) { left -= c; ui.picks.add(p.id); } } if (!ui.picks.size) toast('You can’t afford any of these yet.', 'no');
};
act.buypicks = () => {
  const S = ui.S, list = chosen(S), cost = Sim.sum(list, p => Sim.buyoutPrice(S, p)), saves = Sim.sum(list, p => p.rate); if (!list.length) return;
  confirmBox(`Buy ${many(list.length, 'aircraft', 'aircraft')} for ${money(cost)}?`, `You keep ${money(S.cash - cost)}, and your leases cost ${money(saves)} a week less. Owned aircraft lose about 5% of their value a year.`, `Buy ${list.length}`, () => {
    const r = Sim.buyouts(S, list.map(p => p.id)); if (!attempt(r)) return; ui.picks = null; ui.view.own = 'owned'; Sound.pay(); Fx.confetti(null, 60);
    moment({ art: gicon('fleet'), title: `${many(r.n, 'aircraft is', 'aircraft are')} now yours`, sub: `No more leases on ${r.n === 1 ? 'it' : 'them'}: ${money(r.saves)} a week saved` });
  });
};
pageView.fleet = S => {
  if (!S.planes.length && !S.orders.length) return sceneHead('fleet', 'Hangar') + empty('An empty hangar', 'Lease an aircraft to fly today, or order a new one and watch for the delivery.', btn('Visit the showroom', 'page', { v: 'shop' }, { cls: 'main', icon: 'plane' }));
  let h = ui.picks ? sceneHead('fleet', 'Buy leased aircraft', 'Tick as many as you like. The lease on each one stops the day you buy it.', viewSwitch(['Bays', 'List'])) : sceneHead('fleet', 'Hangar', `${many(S.planes.length, 'aircraft', 'aircraft')} in your colours${S.orders.length ? `, ${S.orders.length} on the way` : ''}.`, btn('Get another', 'page', { v: 'shop' }, { cls: 'main', icon: 'plus' }) + (S.planes.some(HELD.lease[1]) ? btn('Buy leased aircraft', 'buyouts', {}, { icon: 'badge-check' }) : '') + viewSwitch(['Bays', 'List']));
  if (S.orders.length && !ui.picks) h += `<p class="note">${icon('calendar-days')}<span><b>On order:</b> ${S.orders.slice(0, 8).map(o => `${esc(TYPE[o.type].name)} ${inDays(S, o.eta)}`).join(', ')}${S.orders.length > 8 ? ` and ${S.orders.length - 8} more` : ''}.</span></p>`;
  const { list, bar, none } = fleetFilter(S), buy = ui.picks, foot = buy ? buyBar(S) : ''; h += bar + none; if (none) return h + foot;
  if (ui.prefs.cards && buy) {
    const cap = ui.more.bays ? 1e9 : 30;
    return h + `<div class="bays">${list.slice(0, cap).map(p => { const t = TYPE[p.type]; return `<div class="tk" data-k="${p.id}"><button type="button" class="bay pick" data-do="tickoff" data-id="${p.id}" aria-pressed="${buy.has(p.id)}"><span class="tick">${icon('check')}</span>${bayArt(t)}<span class="bi"><span class="bh"><b>${sideTag(sideOf(t, p.cfg))}${esc(t.name)}</b><span class="reg">${p.reg}</span></span><span class="say">Saves ${money(p.rate)} a week, pays back in ${inYears(payback(S, p))}</span><span class="say">${Sim.planeAge(S, p).toFixed(1)} years old, condition ${pct(p.cond)}</span></span><span class="bp">${money(Sim.buyoutPrice(S, p))}</span></button></div>`; }).join('')}</div>${showAll('bays', list.length, 30)}${foot}`;
  }
  if (ui.prefs.cards) {
    const cap = ui.more.bays ? 1e9 : 30;
    return h + `<div class="bays">${list.slice(0, cap).map(p => { const t = TYPE[p.type], [st, now] = planeStatus(S, p), say = ui.view.bay === 'spare' ? `<b>${many(Math.floor(spareHours(S, p)), 'hour')} free</b>, based in ${esc(city(p.base))}` : now; return `<div class="tk" data-k="${p.id}"><button type="button" class="bay ${st}${ui.sel && ui.sel.kind === 'plane' && ui.sel.id === p.id ? ' on' : ''}" data-do="plane" data-id="${p.id}">${bayArt(t)}<span class="bi"><span class="bh"><b>${sideTag(sideOf(t, p.cfg))}${esc(t.name)}</b><span class="reg">${p.reg}</span></span><span class="say">${p.own === 'lease' ? '' : '<b class="mine">Owned</b>'}${say}</span><span class="gauges"><span data-tip="Condition ${pct(p.cond)}">${icon('wrench')}${meter(p.cond, { cls: p.cond < 0.45 ? 'warn' : '' })}</span><span data-tip="${Math.round(Sim.hoursUsed(S, p))} of ${Sim.PLANE_HOURS} hours used this week">${icon('clock')}${meter(Sim.hoursUsed(S, p) / Sim.PLANE_HOURS)}</span></span></span><span class="bp">${p.last ? signed(p.last.profit) : 'New'}</span></button>${pin('plane', p.id, p.reg)}</div>`; }).join('')}</div>${showAll('bays', list.length, 30)}`;
  }
  if (buy) return h + table('fleet', [
    { k: 'pick', h: '', c: p => `<span class="tick${buy.has(p.id) ? ' on' : ''}">${icon('check')}</span>` },
    { k: 'type', h: 'Aircraft', v: p => TYPE[p.type].name, c: p => `<span class="pic">${planePic(TYPE[p.type], { name: '' })}</span><span class="nm"><b>${esc(TYPE[p.type].name)}</b><small>${sideTag(sideOf(TYPE[p.type], p.cfg))}${p.reg}, ${esc(city(p.base))}</small></span>` },
    { k: 'price', h: 'To buy', r: 1, v: p => Sim.buyoutPrice(S, p), c: p => `<b>${money(Sim.buyoutPrice(S, p))}</b>` },
    { k: 'rate', h: 'Lease saved', r: 1, v: p => p.rate, c: p => `${money(p.rate)}<small>a week</small>` },
    { k: 'back', h: 'Pays back in', r: 1, v: p => payback(S, p), c: p => inYears(payback(S, p)) },
    { k: 'age', h: 'Age', r: 1, v: p => Sim.planeAge(S, p), c: p => `${Sim.planeAge(S, p).toFixed(1)}<small>years</small>` },
    { k: 'cond', h: 'Condition', v: p => p.cond, c: p => `${pct(p.cond)}${meter(p.cond, { cls: p.cond < 0.45 ? 'warn' : '' })}` },
    { k: 'profit', h: 'Last week', r: 1, v: p => p.last ? p.last.profit : 0, c: p => p.last ? signed(p.last.profit) : '<span class="mute">New</span>', tip: 'Income less flight costs and lease' },
  ], list, { id: p => p.id, row: 'tickoff', cap: 40, cls: p => buy.has(p.id) ? 'on' : '' }) + foot;
  return h + table('fleet', [
    { k: 'type', h: 'Aircraft', v: p => TYPE[p.type].name, c: p => `<span class="pic">${planePic(TYPE[p.type], { name: '' })}</span><span class="pinned"><span class="nm"><b>${esc(TYPE[p.type].name)}</b><small>${sideTag(sideOf(TYPE[p.type], p.cfg))}${p.reg}, ${esc(city(p.base))}</small></span>${pin('plane', p.id, p.reg)}</span>` },
    { k: 'week', h: 'This week', tip: 'Trips to each destination, and what it made there last week before the lease', v: p => Sim.hoursUsed(S, p), c: p => p.check ? `<span class="mute">In the hangar until ${when(S, p.check.until)}</span>` : p.rot.length ? weekStrip(S, p) + `<small>${p.rot.map(q => { const r = Sim.routeById(S, q.r); const m = p.last && p.last.by && p.last.by[q.r]; return r ? `<span class="nb">${r.b} ×${q.n}${m === undefined || m === null ? '' : ` ${signed(m)}`}</span>` : ''; }).join(', ')}${p.last && p.last.by && p.rot.some(q => p.last.by[q.r] !== undefined) ? ' last week' : ''}</small>` : '<b class="down">Idle</b>' },
    { k: 'use', h: 'Hours', r: 1, v: p => Sim.hoursUsed(S, p), c: p => `${Math.round(Sim.hoursUsed(S, p))}<small>of ${Sim.PLANE_HOURS}</small>` },
    { k: 'cond', h: 'Condition', v: p => p.cond, c: p => `${pct(p.cond)}${meter(p.cond, { cls: p.cond < 0.45 ? 'warn' : '' })}` },
    { k: 'age', h: 'Age', r: 1, v: p => Sim.planeAge(S, p), c: p => `${Sim.planeAge(S, p).toFixed(1)}<small>years</small>` },
    { k: 'own', h: 'Ownership', v: p => p.own === 'lease' ? p.rate : -Sim.planeValue(S, p), c: p => p.own === 'lease' ? `Leased<small>${money(p.rate)} a week</small>` : `<b class="mine">Owned</b><small>worth ${money(Sim.planeValue(S, p))}</small>` },
    { k: 'profit', h: 'Last week', r: 1, v: p => p.last ? p.last.profit : 0, c: p => p.last ? signed(p.last.profit) : '<span class="mute">New</span>', tip: 'Income less flight costs and lease' },
  ], list, { id: p => p.id, row: 'plane', cap: 40, cls: p => ui.sel && ui.sel.kind === 'plane' && ui.sel.id === p.id ? 'on' : '' });
};
act.bay = d => { ui.view.bay = d.v; };

// ---------- the showroom ----------
const SORTS = { seats: ['Seats', t => t.seats || t.cargo * 4], range: ['Range', t => -t.range], price: ['Price', t => t.price], fuel: ['Fuel per seat', t => t.burn / (t.seats || t.cargo * 5)] };
// "Ideal for you": aircraft that suit one hub or one of your routes, and that you can pay for today
const IDEAL_SORTS = { profit: ['Most profit', (a, b) => b.full - a.full], value: ['Best value', (a, b) => b.full / b.pay - a.full / a.pay], cheap: ['Least to pay', (a, b) => a.pay - b.pay] };
function idealFor(S) {
  const [a, b] = (ui.filter.at || '').split('-'), hub = S.hubs[a] ? a : S.hubs[ui.from] ? ui.from : S.home, to = b && Sim.findRoute(S, hub, b) ? b : '';
  return { hub, to, full: Sim.departures(S, hub) >= Sim.gateCap(S, hub), list: cached('ideal', [hub, to, marketStamp(S), Math.round(Math.log2(Math.max(1, S.cash)) * 6)].join(), () => Sim.idealTypes(S, hub, to || undefined)).filter(o => o.pay <= S.cash) };
}
const shopList = () => { const F = ui.filter, q = F.q.trim().toLowerCase(), hit = t => (F.cat === 'all' || t.cat === F.cat) && (!q || full(t).toLowerCase().includes(q)); if (F.ideal) return idealFor(ui.S).list.filter(o => hit(o.type)).sort(IDEAL_SORTS[ui.sort.ideal][1]).map(o => o.type); const s = SORTS[ui.sort.shop][1], cats = Object.keys(Sim.CATS); return Sim.TYPES.filter(t => hit(t) && t.range >= F.range).sort((a, b) => (F.cat === 'all' && ui.sort.shop === 'seats' ? cats.indexOf(a.cat) - cats.indexOf(b.cat) : 0) || s(a) - s(b)); };
const eff = t => t.burn / (t.seats || t.cargo * 5);
const STAT = (() => { const T = Sim.TYPES, n = (f, lo, hi) => t => Math.max(0.04, Math.min(1, (f(t) - lo) / (hi - lo))); return [['Seats', t => t.seats ? num(t.seats) : 'None', n(t => Math.sqrt(t.seats), 0, Math.sqrt(853))], ['Cargo', t => `${t.cargo} t`, n(t => Math.sqrt(t.cargo), 0, Math.sqrt(Math.max(...T.map(t => t.cargo))))], ['Range', t => km(t.range), n(t => t.range, 0, 17500)], ['Speed', t => `${num(t.speed)} km/h`, t => t.cat === 'sst' ? 1 : n(t => t.speed, 200, 1050)(t)], ['Economy', t => t.seats ? `${(eff(t) * 1000).toFixed(0)} g a seat-km` : `${(t.burn / t.cargo * 1000).toFixed(0)} g a tonne-km`, t => Math.max(0.05, Math.min(1, 1.35 - eff(t) * 1000 / 24))], ['Short runways', t => `${num(t.rw)} m`, n(t => -t.rw, -3700, -500)]]; })();
function dealOn(S, t) {
  const lease = Sim.leasable(S, t), us = S.used.filter(u => u.type === t.id);
  if (!Sim.onSale(S, t)) return ['far', `From ${t.from}`]; if (lease) return ['', `Lease ${money(Sim.leaseTerms(S, t).rate)} a week`]; if (Sim.newBuild(S, t)) return ['', money(t.price)]; return us.length ? ['', `${us.length} used from ${money(Math.min(...us.map(u => u.price)))}`] : ['far', 'Used only'];
}
pageView.shop = S => {
  const F = ui.filter, tabs = seg('shoptab', [['new', 'Showroom'], ['used', `Used market (${S.used.length})`]], ui.shopTab);
  if (ui.shopTab === 'used') return sceneHead('shop', 'Used market', 'Offers change every week. Older aircraft are cheap to buy, but burn more fuel and wear faster.', tabs) + `<div class="bays">${S.used.slice().sort((a, b) => a.price - b.price).map(u => { const t = TYPE[u.type]; return `<button type="button" class="bay offer" data-k="${u.id}" data-do="used" data-id="${u.id}">${bayArt(t)}<span class="bi"><span class="bh"><b>${esc(full(t))}</b></span><span class="say">${Math.round(u.age)} years old, ${t.seats ? `${Sim.sum(Object.values(u.cfg), v => v)} seats` : `${t.cargo} t freighter`}, ${km(t.range)}</span><span class="gauges"><span data-tip="Condition ${pct(u.cond)}">${icon('wrench')}${meter(u.cond, { cls: u.cond < 0.45 ? 'warn' : '' })}</span><span>${icon('clock')}Ends ${inDays(S, u.until)}</span></span></span><span class="bp${S.cash < u.price ? ' down' : ''}">${money(u.price)}</span></button>`; }).join('')}</div>`;
  const list = shopList(), t = TYPE[ui.pick], [far, deal] = dealOn(S, t), mine = S.planes.filter(p => p.type === t.id).length, I = F.ideal ? idealFor(S) : null, pool = I ? I.list.map(o => o.type) : Sim.TYPES, fit = I && I.list.find(o => o.type === t);
  const flying = Object.keys(S.hubs).map(h => [h, S.routes.filter(r => r.a === h).sort((p, q) => city(p.b).localeCompare(city(q.b)))]);
  return sceneHead('shop', 'Showroom', I ? `Top earners from ${esc(city(I.hub))}${I.to ? ` to ${esc(city(I.to))}` : ''} that you can afford today.` : '', tabs) + `<div class="show"><div class="stage" data-k="${t.id}"><i class="beam"></i><i class="beam b2"></i><div class="model" style="--w:${Math.round(34 + 62 * Math.min(1, t.art.L / 76))}%">${planePic(t)}<span class="mirror" aria-hidden="true">${planePic(t)}</span></div><i class="disc"></i>
      <button type="button" class="arrow prev" data-do="turn" data-v="-1" aria-label="Previous aircraft">${icon('arrow-left')}</button><button type="button" class="arrow next" data-do="turn" data-v="1" aria-label="Next aircraft">${icon('arrow-right')}</button>
      <div class="plate"><h2>${esc(full(t))}</h2><p>${Sim.CATS[t.cat]}, ${t.to ? `built ${t.from} to ${t.to}` : `built since ${t.from}`}, ${t.art.L} m long${mine ? `. You fly ${mine}` : ''}</p></div>
      <div class="buyrow">${fit ? `<b>${sideTag(sideOf(t, fit.cfg))}${money(fit.full, true)} a week</b>${btn(Sim.findRoute(S, I.hub, fit.code) ? `Add to ${esc(city(fit.code))}` : `Plan route to ${esc(city(fit.code))}`, 'plan', { a: I.hub, b: fit.code, v: sideOf(t, fit.cfg), t: t.id }, { cls: 'main', icon: 'route' })}` : `<b>${deal}</b>${btn(far && !S.used.some(u => u.type === t.id) ? 'See details' : 'Get this aircraft', 'type', { id: t.id }, { cls: 'main', icon: 'plane' })}`}</div></div>
    <div class="specs">${STAT.map(([n, say, v]) => `<div><span>${n}</span>${blocks(v(t), 12)}<b>${say(t)}</b></div>`).join('')}</div>
    <div class="rack"><div class="chips cats"><button type="button" class="idl" data-do="ideal" aria-pressed="${!!I}" data-tip="Only aircraft that suit your routes and your budget">${icon('sparkles')}Ideal for you${I ? `<small>${I.list.length}</small>` : ''}</button>${chipRow('cat', [['all', 'All', pool.length], ...Object.entries(Sim.CATS).map(([k, v]) => [k, v, pool.filter(q => q.cat === k).length])].filter(c => !I || c[2] || c[0] === F.cat), F.cat).replace(/^<div class="chips">|<\/div>$/g, '')}</div>
      <div class="tools2">${I ? `<select data-ch="idealat" class="at" aria-label="For which route">${flying.map(([h, l]) => `<option value="${h}"${h === I.hub && !I.to ? ' selected' : ''}>Any route from ${esc(city(h))}</option>${l.map(r => `<option value="${h}-${r.b}"${h === I.hub && r.b === I.to ? ' selected' : ''}>${esc(city(h))} to ${esc(city(r.b))}</option>`).join('')}`).join('')}</select><select data-ch="idealsort" aria-label="Sort by">${Object.entries(IDEAL_SORTS).map(([k, v]) => `<option value="${k}"${ui.sort.ideal === k ? ' selected' : ''}>${v[0]}</option>`).join('')}</select>` : `<select data-ch="minrange" aria-label="Range">${[0, 3000, 6000, 10000, 13000, 15000].map(v => `<option value="${v}"${F.range === v ? ' selected' : ''}>${v ? `${num(v)} km or more` : 'Any range'}</option>`).join('')}</select><select data-ch="shopsort" aria-label="Sort by">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}"${ui.sort.shop === k ? ' selected' : ''}>By ${v[0].toLowerCase()}</option>`).join('')}</select>`}<input type="text" data-in="shopq" value="${esc(F.q)}" placeholder="A320, Boeing…" aria-label="Find an aircraft"></div>
      <div class="film">${list.length ? list.map((q, i) => { const o = I && I.list.find(z => z.type === q), [f, d] = o ? ['', `${money(o.full, true)} a week`] : dealOn(S, q), own = S.planes.filter(p => p.type === q.id).length; return `<button type="button" class="craft ${f}" data-k="${q.id}" data-do="pick" data-id="${q.id}" aria-pressed="${q.id === t.id}"><span class="art" style="--w:${Math.round(30 + 66 * Math.min(1, q.art.L / 76))}%">${planePic(q, { name: '' })}</span><b>${esc(q.name)}</b><small>${o ? `${sideTag(sideOf(q, o.cfg))}${esc(city(o.code))}` : `${q.seats ? `${q.seats} seats` : `${q.cargo} t`}, ${km(q.range)}`}</small><span class="pr${o ? ' earn' : ''}">${d}</span>${own ? `<em aria-label="You have ${own}">${own}</em>` : ''}${o && !i ? `<i class="top1">${IDEAL_SORTS[ui.sort.ideal][0]}</i>` : ''}</button>`; }).join('') : I && I.full ? empty('This terminal is full', `Every departure from ${esc(city(I.hub))} is taken, so another aircraft has nowhere to go. Extend the terminal first.`, btn('Manage hub', 'page', { v: 'hubs' }, { cls: 'main' })) : I && !I.list.length ? empty('Nothing fits right now', I.to ? 'No aircraft you can afford would add profit on this route. Try another one.' : 'No aircraft you can afford would make money from here today. Save up, or look at every aircraft.', btn('Show every aircraft', 'clearfilter')) : empty('Nothing matches', 'Try a shorter range or another category.', btn('Clear filters', 'clearfilter'))}</div></div></div>`;
};
const showPick = () => { const c = $('.craft[data-id="' + ui.pick + '"]'); if (c) c.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); };
act.pick = d => { ui.pick = d.id; if (ui.wide) act.type({ id: d.id }); };
act.turn = d => { const l = shopList(); if (!l.length) return; const i = l.findIndex(t => t.id === ui.pick); act.pick({ id: l[(i + +d.v + l.length) % l.length].id }); drawAll(); showPick(); };
act.shoptab = d => { ui.shopTab = d.v; if (d.v === 'used' && ui.sel) select(null, true); };
act.cat = d => { ui.filter.cat = d.v; pickFirst(); };
const pickFirst = () => { const l = shopList(); if (l.length && !l.some(t => t.id === ui.pick)) act.pick({ id: l[0].id }); const f = $('.film'); if (f) f.scrollLeft = 0; };
act.ideal = () => { const F = ui.filter; F.ideal = !F.ideal; F.cat = 'all'; F.q = ''; const l = shopList(); if (F.ideal && l.length) act.pick({ id: l[0].id }); drawAll(); if (F.ideal) { const f = $('.film'); if (f) f.scrollLeft = 0; } else showPick(); };
input.idealat = v => { ui.filter.at = v; const l = shopList(); if (l.length) act.pick({ id: l[0].id }); }; input.idealsort = v => { ui.sort.ideal = v; const l = shopList(); if (l.length) act.pick({ id: l[0].id }); };
act.clearfilter = () => { ui.filter = { cat: 'all', range: 0, q: '', ideal: false, at: '' }; };
input.minrange = v => { ui.filter.range = +v; }; input.shopsort = v => { ui.sort.shop = v; }; input.shopq = v => { ui.filter.q = v; const l = shopList(); if (l.length && !l.some(t => t.id === ui.pick)) act.pick({ id: l[0].id }); };

// ---------- hubs ----------
const FAC_TEXT = { gates: l => `${num(Sim.GATES[l])} departures a week`, lounge: l => l ? `+${l * 12}% business and first demand` : 'Attracts business and first class', hangar: l => l ? `Checks ${l * 12}% cheaper and ${many(l, 'day')} shorter` : 'Makes heavy checks cheaper and quicker', cargo: l => l ? `+${l * 20}% cargo demand` : 'Attracts more freight' };
const FAC_ICON = { gates: 'building-2', lounge: 'armchair', hangar: 'wrench', cargo: 'package' };
pageView.hubs = S => {
  const hubs = Object.keys(S.hubs), c = S.hubs[ui.view.hub] ? ui.view.hub : hubs[0], dep = Sim.departures(S, c), cap = Sim.gateCap(S, c);
  const could = Sim.AIRPORTS.filter(a => !S.hubs[a.code] && Permits.has(S, a.code)).sort((a, b) => b.pax + b.biz * 5 - a.pax - a.biz * 5), first = could.slice(0, 40).filter((a, i, l) => l.findIndex(q => q.region === a.region) === i), near = first.concat(could.filter(a => !first.includes(a))).slice(0, 6);
  return sceneHead('hubs', esc(city(c)), `${many(Sim.routesAt(S, c).length, 'route')} and ${many(S.planes.filter(p => p.base === c).length, 'aircraft', 'aircraft')} based here.`, btn('Show on the map', 'city', { id: c }, { icon: 'map' }) + btn('New route', 'newroute', { id: c }, { cls: 'main', icon: 'route' })) + (hubs.length > 1 ? chipRow('hub', hubs.map(h => [h, esc(city(h))]), c) : '') +
    `<div class="view">${airportArt(S, c)}</div><div class="gatebar"><span>Departures a week</span>${meter(dep / cap, { cls: dep / cap > 0.9 ? 'warn' : '' })}<b>${num(dep)} of ${num(cap)}</b></div>
    <ul class="builds">${Object.entries(Sim.FACILITY).map(([f, F]) => { const l = S.hubs[c][f], top = l >= F.max, cost = top ? 0 : Sim.facilityCost(S, c, f); return `<li>${icon(FAC_ICON[f])}<div><b>${F.name}</b>${pips(l, F.max)}<small>${FAC_TEXT[f](l)}</small></div>${top ? '<span class="maxed">Complete</span>' : btn(l ? 'Extend' : 'Build', 'upgrade', { c, f }, { note: money(cost), off: S.cash < cost, cls: S.cash >= cost ? 'main' : '', tip: `Next: ${FAC_TEXT[f](l + 1)}` })}</li>`; }).join('')}</ul>
    ${near.length ? `<section class="next"><h2>Plant your flag somewhere new</h2><p class="mute">Any city you may fly to can be a hub. Each one costs more than the last.</p><ul class="flags">${near.map(a => `<li><button type="button" data-do="city" data-id="${a.code}"><b>${esc(a.city)}</b><small>${CONTENT.REGIONS[a.region]}</small><span class="${S.cash < Sim.hubCost(S, a.code) ? 'mute' : 'gold'}">${money(Sim.hubCost(S, a.code))}</span></button></li>`).join('')}</ul></section>` : ''}`;
};
act.hub = d => { ui.view.hub = d.v; };
act.upgrade = (d, el) => { if (attempt(Sim.upgradeHub(ui.S, d.c, d.f))) { Sound.stamp(); Fx.confetti(el, 45); const v = $('.view'); if (v) { v.classList.remove('built'); void v.offsetWidth; v.classList.add('built'); } } };

// ---------- money ----------
const REV_NAMES = { y: 'Economy tickets', j: 'Business tickets', f: 'First class tickets', c: 'Cargo', other: 'Airport bonuses' };
const COST_NAMES = { fuel: 'Fuel', crew: 'Crew', airport: 'Airports and air traffic control', maint: 'Maintenance', service: 'Onboard service', sales: 'Sales and booking fees', lease: 'Aircraft leases', staff: 'Staff and offices', ads: 'Advertising', interest: 'Loan interest' };
function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v || 1))); return [1, 1.5, 2, 3, 4, 5, 7.5, 10].map(k => k * p).find(k => k >= v); }
function columns(rows, val, label) {
  const W = innerWidth < 820 ? 400 : 760, H = 210, L = 58, B = 22, n = rows.length, v = rows.map(val), hi = niceMax(Math.max(1, ...v)), lo = Math.min(0, ...v), bot = lo < 0 ? -niceMax(-lo) : 0, y = q => 8 + (H - B - 8) * (hi - q) / (hi - bot), bw = (W - L) / Math.max(n, 12), t = Math.min(24, bw - 2);
  const ticks = bot < 0 ? [hi, 0, bot] : [hi, hi / 2, 0];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${ticks.map(q => `<path class="grid${q === 0 ? ' zero' : ''}" d="M${L} ${y(q)}H${W}"/><text x="${L - 8}" y="${y(q) + 4}" text-anchor="end">${money(q)}</text>`).join('')}${rows.map((r, i) => { const x = L + i * bw + (bw - t) / 2, h = Math.max(1, Math.abs(y(v[i]) - y(0))), rd = Math.min(4, t / 2, h), up = v[i] >= 0, d = up ? `M${x.toFixed(1)} ${y(0).toFixed(1)}v${(-h + rd).toFixed(1)}q0-${rd} ${rd}-${rd}h${(t - 2 * rd).toFixed(1)}q${rd} 0 ${rd} ${rd}v${(h - rd).toFixed(1)}z` : `M${x.toFixed(1)} ${y(0).toFixed(1)}v${(h - rd).toFixed(1)}q0 ${rd} ${rd} ${rd}h${(t - 2 * rd).toFixed(1)}q${rd} 0 ${rd}-${rd}v${(-h + rd).toFixed(1)}z`; return `<g data-tip="Week to ${when(ui.S, r.t)}\nProfit ${money(v[i], true)}\nRevenue ${money(Sim.total(r.rev))}\nCosts ${money(Sim.total(r.cost))}"><rect class="hit" x="${(L + i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H - B}"/><path class="${up ? '' : 'neg'}" d="${d}"/></g>`; }).join('')}<text x="${L}" y="${H - 4}">${when(ui.S, rows[0].t)}</text>${n > 6 ? `<text x="${(L + n * bw).toFixed(0)}" y="${H - 4}" text-anchor="end">${when(ui.S, rows[n - 1].t)}</text>` : ''}</svg>`;
}
function lineChart(list, fmt, label, ref) {
  const W = 420, H = 120, L = 46, lo = Math.min(...list) * 0.94, hi = Math.max(...list) * 1.04, n = Math.max(2, list.length), x = i => L + (W - L - 10) * i / (n - 1), y = v => 6 + (H - 14) * (hi - v) / (hi - lo || 1);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${[hi, (hi + lo) / 2, lo].map(v => `<path class="grid" d="M${L} ${y(v).toFixed(1)}H${W}"/><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${fmt(v)}</text>`).join('')}${ref ? `<path class="ref" d="M${L} ${y(ref).toFixed(1)}H${W}"/>` : ''}<path class="ln" d="M${list.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}"/><circle class="end" cx="${x(list.length - 1).toFixed(1)}" cy="${y(list[list.length - 1]).toFixed(1)}" r="4.5"/>${list.map((v, i) => `<rect class="hit" x="${(x(i) - (W - L) / n / 2).toFixed(1)}" y="0" width="${((W - L) / n).toFixed(1)}" height="${H}" data-tip="${fmt(v)}, ${i === list.length - 1 ? 'latest' : `${list.length - 1 - i} weeks ago`}"/>`).join('')}</svg>`;
}
// Passenger demand and cargo rates on one scale, where 100% is a normal week.
function marketChart(list) {
  const W = 420, H = 150, L = 46, R = 8, all = list.flat(), lo = Math.min(0.9, ...all) - 0.03, hi = Math.max(1.1, ...all) + 0.03, n = list.length, x = i => L + (W - L - R) * i / (n - 1), y = v => 8 + (H - 16) * (hi - v) / (hi - lo), ln = k => list.map((v, i) => `${x(i).toFixed(1)} ${y(v[k]).toFixed(1)}`).join('L');
  const ticks = [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4].filter(v => v > lo && v < hi && (hi - lo < 0.35 || Math.round(v * 10) % 2 === 0));
  return `<svg class="chart mkt" viewBox="0 0 ${W} ${H}" role="img" aria-label="Passenger demand and cargo rates over ${n} weeks. Latest: passengers ${vsNormal(list[n - 1][0])}, cargo ${vsNormal(list[n - 1][1])}.">${ticks.map(v => `<path class="grid${v === 1 ? ' zero' : ''}" d="M${L} ${y(v).toFixed(1)}H${W}"/><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v === 1 ? 'Normal' : vsNormal(v)}</text>`).join('')}${['pax', 'cargo'].map((k, i) => `<path class="l2 ${k}" d="M${ln(i)}"/><circle class="e2 ${k}" cx="${x(n - 1).toFixed(1)}" cy="${y(list[n - 1][i]).toFixed(1)}" r="4.5"/>`).join('')}${list.map((v, i) => `<rect class="hit" x="${(x(i) - (W - L - R) / (n - 1) / 2).toFixed(1)}" y="0" width="${((W - L - R) / (n - 1)).toFixed(1)}" height="${H}" data-tip="${i === n - 1 ? 'Latest week' : `${n - 1 - i} weeks ago`}\nPassengers ${vsNormal(v[0])}\nCargo ${vsNormal(v[1])}"/>`).join('')}</svg>`;
}
act.worthswitch = () => { act.page({ v: 'routes' }); ui.prefs.cards = true; ui.view.ticket = 'swap'; };
pageView.money = S => {
  const last = S.hist[S.hist.length - 1], n4 = S.hist.slice(-4), avg = (g, k) => Sim.sum(n4, w => w[g][k]) / (n4.length || 1), room = Sim.loanRoom(S), L = ui.loan || (ui.loan = { v: 0.5, years: 5 });
  const amt = Math.round(room * L.v / 1e5) * 1e5, rate = Sim.loanRate(S, L.years), wkly = amt * (rate / 52) / (1 - Math.pow(1 + rate / 52, -L.years * 52));
  let h = sceneHead('money', 'Bank', S.streak > 1 ? `${S.streak} profitable weeks in a row.` : 'The books close every Monday.') + `<div class="vault"><p class="purse">${coin()}<b>${money(S.cash)}</b></p><dl>${[['Airline value', money(Sim.airlineValue(S)), 'What you own, less debt, plus two years of recent profit.'], ['Debt', money(Sim.debt(S))], ['Credit rating', `${Sim.creditScore(S)} of 100`, 'Rises with profitable weeks and time in business. Falls with debt. It sets your loan rate and lease deposits.'], ['Leases', `${money(Sim.sum(S.planes, p => p.rate))} a week`], ['Best week', S.best ? money(S.best) : 'Still to come']].map(([k, v, t]) => `<div${t ? ` data-tip="${esc(t)}"` : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`;
  if (S.cash < 0) h += `<p class="note bad">${icon('triangle-alert')}<span><b>You’re overdrawn.</b> The bank allows ${money(Sim.overdraft(S))}. Go past that for 28 days and the airline closes.</span></p>`;
  h += '<div class="two"><div>';
  if (last) {
    const rev = Sim.total(last.rev), cost = Sim.total(last.cost), row = (name, v, a, base) => v || a ? `<tr><td>${name}</td><td class="r">${money(v)}</td><td class="r mute">${money(a)}</td><td class="sh2">${meter(v / (base || 1))}</td></tr>` : '';
    h += `<section class="card"><h2>Profit by week</h2>${columns(S.hist.slice(-52), w => Sim.profitOf(w), 'Weekly profit')}</section>
      <section class="card"><h2>Last week</h2><div class="tw"><table class="books"><thead><tr><th>Income</th><th class="r">Last week</th><th class="r">4-week average</th><th>Share of income</th></tr></thead><tbody>${Object.keys(REV_NAMES).map(k => row(REV_NAMES[k], last.rev[k], avg('rev', k), rev)).join('')}<tr class="tot"><td>Total income</td><td class="r">${money(rev)}</td><td></td><td></td></tr></tbody><thead><tr><th>Costs</th><th></th><th></th><th></th></tr></thead><tbody>${Object.keys(COST_NAMES).map(k => row(COST_NAMES[k], last.cost[k], avg('cost', k), rev)).join('')}<tr class="tot"><td>Total costs</td><td class="r">${money(cost)}</td><td></td><td></td></tr><tr class="tot"><td>Profit</td><td class="r">${signed(rev - cost)}</td><td></td><td></td></tr></tbody></table></div><p class="mute">Not counted as profit: you ${last.invest >= 0 ? 'spent' : 'got back'} ${money(Math.abs(last.invest))} on aircraft, deposits, routes, permits and buildings${last.prize ? `, and won ${money(last.prize)} in rewards` : ''}.</p></section>`;
  } else h += '<section class="card"><h2>Profit by week</h2><p class="mute">Your first payday is on Monday.</p></section>';
  h += `</div><div><section class="card"><h2>Borrow</h2>${room >= 1e5 ? `<label class="sl"><span>Amount</span><b>${money(amt)}</b>${slider('loanv', L.v, 0.05, 1, 0.05, { label: 'Loan amount' })}</label>${seg('loany', [['2', '2 years'], ['5', '5 years'], ['10', '10 years']], String(L.years))}${facts([['Interest', `${(rate * 100).toFixed(1)}% a year`], ['Weekly repayment', money(wkly)], ['The bank will lend up to', money(room)]])}${btn(`Borrow ${money(amt)}`, 'borrow', {}, { cls: 'main wide', icon: 'landmark', off: amt < 1e5 })}` : '<p class="mute">You’ve borrowed as much as the bank allows. The limit grows with your airline’s value and profit.</p>'}
    ${S.loans.length ? `<ul class="list plain">${S.loans.map(l => `<li><span><b>${money(l.left)} left</b><small>${money(l.weekly)} a week at ${(l.rate * 100).toFixed(1)}%</small></span>${btn('Pay off', 'repay', { id: l.id }, { off: S.cash < l.left })}</li>`).join('')}</ul>` : ''}</section>`;
  const F = CONTENT.FREIGHT.find(f => f.id === S.frt.id), pi = Sim.paxIndex(S), ci = Sim.cargoIndex(S), swaps = S.routes.filter(swapKnown).length;
  h += `<section class="card"><h2>Passengers and cargo</h2><p class="mute">${ci > 1.08 ? 'Cargo is paying well worldwide. Freighters and seats-out aircraft earn more than usual.' : ci < 0.92 ? 'Cargo is cheap right now. Seats usually pay better until rates recover.' : 'The world market against a normal week. It swings a few times a year, and the two sides move separately.'}</p><p class="mkey"><span>${sideTag('pax')}Passenger demand <b>${vsNormal(pi)}</b></span><span>${sideTag('cargo')}Cargo rates <b>${vsNormal(ci)}</b></span></p>${S.mkt.length > 2 ? marketChart(S.mkt.slice(-52)) : ''}${swaps ? btn(`See ${many(swaps, 'route')} worth switching`, 'worthswitch', {}, { cls: 'wide', icon: 'refresh-cw' }) : ''}</section>`;
  const H = S.fuel.hedge && S.fuel.hedge.until > S.t ? S.fuel.hedge : null;
  h += `<section class="card"><h2>Fuel</h2><p class="line"><span>Jet fuel today</span><b>$${(S.fuel.price * 1000).toFixed(0)} a tonne</b></p>${S.fuel.hist.length > 2 ? lineChart(S.fuel.hist, v => '$' + Math.round(v * 1000), 'Fuel price by week', H ? H.price : 0) : ''}${H ? `<p>You pay a fixed <b>$${(H.price * 1000).toFixed(0)}</b> until ${when(S, H.until)}.</p>` : `<p class="mute">Fix today’s price for 26 weeks. Worth it if you think fuel is cheap now.</p>${btn('Fix the price', 'hedge', {}, { cls: 'wide', icon: 'fuel', note: money(Sim.hedgeCost(S)), off: S.cash < Sim.hedgeCost(S) })}`}</section></div></div>`;
  return h;
};
input.loanv = v => { ui.loan.v = +v; }; act.loany = d => { ui.loan.years = +d.v; };
act.borrow = () => { const L = ui.loan, S = ui.S; attempt(Sim.borrow(S, Math.round(Sim.loanRoom(S) * L.v / 1e5) * 1e5, L.years), 'The loan is in your account.'); };
act.repay = d => attempt(Sim.repay(ui.S, +d.id), 'Loan paid off.'); act.hedge = () => attempt(Sim.hedge(ui.S), 'Fuel price fixed for 26 weeks.');


// ---------- headquarters ----------
const SERVICE = ['', 'Water only', 'Snacks', 'Meals', 'Full service', 'Lavish'];
const PROJ_ICON = { eco: 'fuel', turns: 'clock', app: 'shopping-cart', revenue: 'tags', loyalty: 'star', ops: 'eye', met: 'tornado', acad: 'users', saf: 'leaf', icon: 'building-2', gov: 'handshake' };
pageView.company = S => {
  const R = Sim.reputation(S), P = S.policy, dir = R.target - S.rep, names = { service: ['Service', 'Set by the onboard service and staff pay below.'], punctual: ['Punctuality', 'Drops with worn aircraft, low pay and thin maintenance.'], comfort: ['Comfort', 'Depends on how much legroom your cabins have.'], fleet: ['Fleet', 'Newer, well-kept aircraft score higher.'] };
  return sceneHead('company', 'Headquarters', `${num(S.stats.pax)} passengers and ${num(S.stats.flights)} flights since you opened in ${esc(city(S.home))}.`, btn('Repaint the fleet', 'livery', {}, { icon: 'pencil' })) + `<div class="two"><div>
    <section class="card"><h2>Reputation</h2><p class="repstars">${starRow(S.rep / 20)}<span>${Math.abs(dir) < 1.5 ? 'Holding steady' : dir > 0 ? `Rising towards ${(R.target / 20).toFixed(1)} stars` : `Falling towards ${(R.target / 20).toFixed(1)} stars`}</span></p><ul class="rep">${Object.entries(R.parts).map(([k, v]) => `<li data-tip="${names[k][1]}"><span>${names[k][0]}</span>${blocks(v / 100, 14)}<b>${Math.round(v)}</b></li>`).join('')}</ul><p class="mute">Passengers choose better airlines, above all in business and first.</p></section>
    <section><h2>Research</h2><ul class="tech">${Object.values(Sim.PROJECT).map(q => { const l = S.proj[q.id] || 0, done = l >= q.cost.length, now = S.projNow && S.projNow.id === q.id; return `<li class="${done ? 'done' : now ? 'now' : ''}"><span class="ti">${icon(PROJ_ICON[q.id])}</span><div><b>${q.name}</b>${pips(l, q.cost.length, 'Stage')}<p>${q.text}</p><small>${q.gain}</small></div>${done ? `<span class="maxed">Complete</span>` : now ? `<span class="working">${meter((S.t - S.projNow.from) / (S.projNow.until - S.projNow.from))}<small>Ready ${inDays(S, S.projNow.until)}</small></span>` : btn('Start', 'project', { id: q.id }, { note: `${money(q.cost[l])}, ${q.days} days`, off: !!S.projNow || S.cash < q.cost[l] })}</li>`; }).join('')}</ul></section></div><div>
    <section class="card"><h2>House rules</h2>
      <label class="sl"><span>Onboard service</span><b>${SERVICE[P.service]}</b>${slider('service', P.service, 1, 5, 1, { label: 'Onboard service' })}<small>Costs $${[0, 1, 3.5, 7, 13, 22][P.service]} or more a passenger, rising with flight time.</small></label>
      <label class="sl"><span>Staff pay</span><b>${P.pay === 100 ? 'Industry average' : `${Math.abs(P.pay - 100)}% ${P.pay > 100 ? 'above' : 'below'} average`}</b>${slider('pay', P.pay, 85, 125, 5, { label: 'Staff pay' })}<small>${S.pact && S.pact.until > S.t ? `You promised your crews at least this much until ${when(S, S.pact.until)}.` : P.pay < 95 ? 'Staff may go on strike.' : P.pay > 100 ? 'Happier crews: better service and fewer delays.' : 'No strikes, no surprises.'}</small></label>
      <label class="sl"><span>Routine maintenance</span><b>${['', 'Minimum', 'Standard', 'Thorough', 'Gold-plated'][P.maint]}</b>${slider('maint', P.maint, 1, 4, 1, { label: 'Routine maintenance' })}<small>More care costs more per flight, but aircraft wear slower and run on time.</small></label>
      <label class="sl"><span>Advertising</span><b>${Sim.adBudget(S) ? `${money(Sim.adBudget(S))} a week` : 'None'}</b>${slider('ads', P.ads, 0, 4, 1, { label: 'Advertising' })}<small>Raises awareness everywhere you fly.</small></label>
      <label class="check"><input type="checkbox" data-ch="autocheck"${P.autoCheck ? ' checked' : ''}><span>Send aircraft for a heavy check automatically below ${pct(P.checkAt)} condition</span></label>${P.autoCheck ? slider('checkat', P.checkAt, 0.3, 0.8, 0.05, { label: 'Condition that triggers a check' }) : ''}
    </section></div></div>`;
};
for (const k of ['service', 'pay', 'maint', 'ads']) input[k] = v => Sim.setPolicy(ui.S, k, +v);
input.checkat = v => Sim.setPolicy(ui.S, 'checkAt', +v); input.autocheck = (v, d, el) => Sim.setPolicy(ui.S, 'autoCheck', el.checked);
act.project = d => { if (attempt(Sim.startProject(ui.S, d.id))) Sound.stamp(); };

// ---------- the league ----------
const fin = a => Art.tail(a.you ? ui.S.livery : { p: a.color, a: '#ffffff', tail: ['band', 'stripes', 'sun', 'chevron', 'tip'][a.name.length % 5] });
// Two tables: people, and tonnes of cargo
const TABLES = { pax: { k: 'pax', unit: 'passengers', one: 'passenger', other: 'tonnes', by: 'Ranked by passengers carried last week.', top: 'You’re the biggest airline in the world', none: 'Fly your first full week to start climbing.' }, cargo: { k: 'tonnes', unit: 'tonnes', one: 'tonne', other: 'pax', by: 'Ranked by tonnes of cargo carried last week, in freighters and under passenger cabins.', top: 'You’re the biggest cargo airline in the world', none: 'Every aircraft has a hold, so your first full week already counts.' } };
pageView.world = S => {
  const side = SIDE[ui.view.league] ? ui.view.league : 'pax', T = TABLES[side], v = o => Math.round(o[T.k] || 0), L = Sim.league(S, T.k), at = L.findIndex(o => o.you), you = L[at], up = L[at - 1], pod = [L[1], L[0], L[2]].filter(Boolean);
  const places = { pax: Sim.league(S).findIndex(o => o.you) + 1, cargo: Sim.league(S, 'tonnes').findIndex(o => o.you) + 1 }, col = (n, unit) => `<span class="v">${n ? num(n) : '–'}<small>${unit}</small></span>`, gap = up ? v(up) - v(you) + 1 : 0;
  return sceneHead('world', 'World league', T.by, btn(ui.prefs.rivals ? 'Hide rivals on the map' : 'Show rivals on the map', 'rivals', {}, { icon: 'eye' })) +
    `<div class="lg ${side}"><div class="tables">${seg('league', ['pax', 'cargo'].map(k => [k, `${sideTag(k)}${SIDE[k][0]}<small>You’re ${places[k]}${nth(places[k])}</small>`]), side)}</div>
    <div class="podium">${pod.map(o => { const n = L.indexOf(o) + 1; return `<div class="pd p${n}${o.you ? ' you' : ''}">${fin(o)}<b>${esc(o.name)}</b><small>${num(v(o))}${side === 'cargo' ? ' t' : ''} a week</small><span class="step2">${n}</span></div>`; }).join('')}</div>
    ${up ? `<div class="chase"><span class="pos">${at + 1}</span><div><b>${esc(up.name)} is next</b><p>${v(you) ? `Carry ${num(gap)} more ${gap === 1 ? T.one : T.unit} a week to take place ${at}.${side === 'pax' && at < 10 ? ' The leaders add flights faster now that you’re close.' : side === 'cargo' && up.cargo ? ' Big freighters between busy cargo cities count most.' : ''}` : T.none}</p>${meter(v(you) / (v(up) || 1))}</div>${fin(up)}</div>` : `<div class="chase"><span class="pos">1</span><div><b>${T.top}</b><p>${esc(L[1].name)} is ${num(v(you) - v(L[1]))} ${T.unit} behind, and still growing.</p></div></div>`}
    <ol class="ladder">${L.map((o, i) => `<li data-k="${o.id}" class="${o.you ? 'you' : ''}"><b class="n">${i + 1}</b>${fin(o)}<span class="who"><b>${esc(o.name)}</b><small>${o.you ? 'You' : o.cargo ? 'Cargo only' : o.style}, ${esc(city(o.hub))}</small></span>${meter(v(o) / (v(L[0]) || 1), { cls: o.you ? '' : 'dim' })}${col(v(o), T.unit)}${col(Math.round(o[T.other] || 0), TABLES[side === 'pax' ? 'cargo' : 'pax'].unit)}<span class="v">${o.routes.length}<small>routes</small></span><span class="v">${num(o.fleet)}<small>aircraft</small></span><span class="v">${money(o.value)}<small>value</small></span></li>`).join('')}</ol></div>`;
};
act.league = d => { ui.view.league = d.v; };

// ---------- contracts, medals, album, passport and news ----------
const QUEST_ICON = { haul: 'package', city: 'users', open: 'map', profit: 'trending-up', cargo: 'package', full: 'armchair', cat: 'plane', ontime: 'clock', area: 'globe', far: 'globe' };
const questRow = (S, z) => `<li data-k="q${z.id}" class="quest${z.done ? ' done' : ''}"><span class="qi">${icon(z.done ? 'check' : QUEST_ICON[z.kind] || 'target')}</span><div><b>${esc(z.text)}</b>${z.done ? '' : meter(z.have / z.need)}<small>${z.done ? 'Done. Collect your reward.' : `${z.need > 1 ? `${z.kind === 'profit' ? `best ${money(z.have)}` : `${num(Math.min(z.have, z.need))} of ${num(z.need)}`}, ` : ''}ends ${inDays(S, z.until)}`}</small></div>${z.done ? `<button type="button" class="btn claim" data-do="claim" data-id="${z.id}">${coin()}<span>${money(z.cash)}</span></button>` : `<span class="prize">${coin()}${money(z.cash)}</span>`}</li>`;
act.claim = (d, el) => { const S = ui.S, r = Sim.claim(S, +d.id); if (!attempt(r)) return; Fx.coins(el, 14); Sound.coin(); moment({ art: coin(), title: `${money(r.cash)} collected`, sub: `Contract complete, +${num(r.xp)} XP`, ms: 1800 }); };
act.perks = () => {
  const S = ui.S, offer = Sim.perkOffer(S); if (!offer.length) return;
  dialog(`<div class="lvl">${levelBadge(S)}<div><h2>Level ${S.lvl}: ${Sim.rankOf(S.lvl)}</h2><p>Choose a perk. It lasts for good.${S.perkPts > 1 ? ` You have ${S.perkPts} to pick.` : ''}</p></div></div><div class="perks">${offer.map(id => { const p = Sim.PERK[id], l = Sim.perk(S, id); return `<button type="button" class="perk" data-do="pickperk" data-id="${id}"><span class="pi">${icon(p.icon)}</span><b>${p.name}</b><p>${p.text}</p>${pips(l + 1, Sim.PERK_MAX, 'Becomes level')}</button>`; }).join('')}</div>`, true);
};
act.pickperk = (d, el) => { const S = ui.S; if (!attempt(Sim.pickPerk(S, d.id))) return; Fx.confetti(el, 40); Sound.stamp(); toast(`${Sim.PERK[d.id].name} is now level ${S.perks[d.id]}.`, 'good'); if (S.perkPts) act.perks(); else closeDialog(); };
const levelBadge = S => `<span class="badge"><svg viewBox="0 0 48 52" aria-hidden="true"><path d="M24 2 45 9v18c0 12-9 19-21 23C12 46 3 39 3 27V9Z" class="b1"/><path d="M24 6.500 41 12v15c0 9.500-7 15.500-17 19-10-3.500-17-9.500-17-19V12Z" class="b2"/></svg><b>${S.lvl}</b></span>`;
act.tab = d => { ui.tab = d.v; $('#page').scrollTop = 0; };
pageView.journal = S => {
  const T = ui.tab, need = Sim.xpNeed(S.lvl), nr = CONTENT.RANKS.find(r => r[0] > S.lvl), done = S.quests.filter(z => z.done).length;
  let h = sceneHead('journal', 'Awards', '', seg('tab', [['missions', `Contracts${done ? ` (${done})` : ''}`], ['medals', 'Medals'], ['album', 'Album'], ['passport', 'Passport'], ['news', 'News']], T));
  if (T === 'missions') {
    const own = Object.keys(S.perks);
    h += `<div class="lvlcard">${levelBadge(S)}<div><h2>${Sim.rankOf(S.lvl)}</h2><p>${num(S.xp)} of ${num(need)} XP to level ${S.lvl + 1}${nr ? `. You become ${/^[aeiou]/i.test(nr[1]) ? 'an' : 'a'} ${nr[1].toLowerCase()} at level ${nr[0]}` : ''}.</p>${meter(S.xp / need, { cls: 'xp' })}<p class="mute">Earn XP by flying people, opening cities, winning medals, finishing contracts and staying in profit. Next level pays ${money(Sim.levelCash(S.lvl + 1))} and a perk.</p></div>${S.perkPts ? btn('Choose a perk', 'perks', {}, { cls: 'main', icon: 'gift' }) : ''}</div>
      <div class="two"><div><section><h2>On the board</h2>${S.quests.length ? `<ul class="quests">${S.quests.map(z => questRow(S, z)).join('')}</ul>` : `<p class="mute">${S.stats.flights ? 'A new contract arrives within a day.' : 'Contracts arrive once you’re flying.'}</p>`}</section>${challengeBoard(S)}</div><div><section class="card"><h2>Your perks</h2>${own.length ? `<ul class="own2">${own.map(id => `<li>${icon(Sim.PERK[id].icon)}<span><b>${Sim.PERK[id].name}</b><small>${Sim.PERK[id].text}</small></span>${pips(S.perks[id], Sim.PERK_MAX)}</li>`).join('')}</ul>` : '<p class="mute">You choose one each time you level up.</p>'}</section></div></div>`;
  } else if (T === 'medals') h += cached('medals', [Math.floor(S.t / 24), S.done.length, ui.view.medals, S.routes.length, S.planes.length, S.lvl].join(), () => medalPage(S));
  else if (T === 'album') h += `<p class="count">${S.flown.length} of ${Sim.TYPES.length} aircraft flown. Every new type is worth 80 XP.</p>${Object.entries(Sim.CATS).map(([k, n]) => { const l = Sim.TYPES.filter(t => t.cat === k), g = l.filter(t => S.flown.includes(t.id)).length; return `<section class="shelf"><h2>${n.replace(/y$/, 'ie')}s <small>${g} of ${l.length}</small></h2><ul>${l.map(t => { const got = S.flown.includes(t.id); return `<li class="${got ? 'got' : ''}"><button type="button" data-do="showtype" data-id="${t.id}"><span class="art" style="--w:${Math.round(34 + 60 * Math.min(1, t.art.L / 76))}%">${planePic(t, { name: '' })}</span><b>${esc(t.name)}</b></button></li>`; }).join('')}</ul></section>`; }).join('')}`;
  else if (T === 'passport') { const v = S.stats.visited, by = Object.entries(CONTENT.REGIONS).map(([k, n]) => [n, v.filter(c => AP[c].region === k).length, Sim.AIRPORTS.filter(a => a.region === k).length]); h += `<p class="count">${v.length} of ${Sim.AIRPORTS.length} cities stamped.</p><div class="passport"><div class="pages">${v.slice(0, ui.more.stamps ? 400 : 60).map((c, i) => stamp(AP[c], i)).join('')}</div><ul class="regions">${by.map(([n, a, b]) => `<li><span>${n}</span>${meter(a / b)}<b>${a} of ${b}</b></li>`).join('')}</ul></div>${v.length > 60 && !ui.more.stamps ? btn(`Show all ${v.length} stamps`, 'more', { v: 'stamps' }) : ''}`; }
  else { const ic = { good: 'trending-up', bad: 'triangle-alert', plane: 'plane', route: 'route', goal: 'trophy', info: 'info', cargo: 'package' }; h += `<ol class="news">${S.news.slice(0, ui.more.news ? 90 : 30).map(n => `<li data-k="${n.id}" class="${n.kind}">${icon(ic[n.kind] || 'info')}<div>${n.ref ? `<button type="button" class="link" data-do="ref" data-ref='${esc(JSON.stringify(n.ref))}'>${esc(n.text)}</button>` : esc(n.text)}<small>${when(S, n.t)}</small></div></li>`).join('')}</ol>${S.news.length > 30 && !ui.more.news ? btn('Show older', 'more', { v: 'news' }) : ''}`; }
  return h;
};
act.showtype = d => { ui.shopTab = 'new'; act.clearfilter(); ui.pick = d.id; act.page({ v: 'shop' }); drawAll(); showPick(); };
