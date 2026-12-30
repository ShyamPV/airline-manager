// The panel on the right: a city, the route planner, a route, one aircraft, or an aircraft type.
const dockHead = (title, sub, extra = '') => `<header class="dh"><div><h2>${title}</h2><p>${sub}</p></div>${extra}<button type="button" class="x" data-do="undock" aria-label="Close">${icon('x')}</button></header>`;
const level = v => v >= 8 ? 'very strong' : v >= 6 ? 'strong' : v >= 4 ? 'fair' : v >= 2 ? 'weak' : 'very weak';
const CLASS_KEYS = ['y', 'j', 'f', 'c'];

function select(sel, keepPage) {
  ui.sel = sel; ui.dirty = true; for (const k of ['hubs', 'own', 'types']) delete ui.more[k];   // only the panel's own lists fold up again
  if (!sel || sel.kind !== 'plan') ui.plan = null;
  if (sel && !keepPage && ['city', 'plan', 'new', 'fill'].includes(sel.kind) && ui.page !== 'map') ui.page = 'map';
  if (sel) $('#dock').scrollTop = 0;
}
act.undock = () => { const from = ui.sel && (ui.sel.kind === 'fill' ? ui.sel.id : ui.sel.kind === 'plan' && ui.plan.fill); if (from) select({ kind: 'plane', id: from }, true); else if (ui.sel && ui.sel.kind === 'plan' && ui.plan.add) select({ kind: 'route', id: ui.plan.add }, true); else select(null, true); };
act.newroute = d => { const S = ui.S, c = d.id || (ui.sel && ui.sel.kind === 'city' && ui.sel.id); if (S.hubs[c]) ui.from = c; else if (!S.hubs[ui.from]) ui.from = S.home; select({ kind: 'new' }); GameMap.focus(ui.from, 1.35); };
act.city = d => { select({ kind: 'city', id: d.id }); GameMap.focus(d.id); };
act.route = d => { select({ kind: 'route', id: +d.id }, true); const r = Sim.routeById(ui.S, +d.id); if (r && ui.page === 'map') GameMap.fit([r.a, r.b], 1, 5); };
act.plane = d => select({ kind: 'plane', id: +d.id }, true);
act.showroute = d => { act.page({ v: 'map' }); act.route(d); };
act.showplane = d => { act.plane(d); act.follow(d); };
act.type = d => { const t = TYPE[d.id]; ui.buy = { cfg: Sim.defaultCfg(t), base: ui.S.home, n: 1, how: Sim.leasable(ui.S, t) ? 'lease' : 'buy' };
  if (ui.page === 'shop' && ui.filter.ideal) { const I = idealFor(ui.S), o = I.list.find(q => q.type === t); if (o) Object.assign(ui.buy, { cfg: { ...o.cfg }, base: I.hub }); }
  select({ kind: 'type', id: d.id }, true);
};
act.ref = d => { const r = JSON.parse(d.ref || 'null'); if (!r) return; if (r.permits) { act.page({ v: 'permits' }); if (r.region) act.region({ id: r.region }); } else if (r.world) act.event({ id: r.world }); else if (r.city) act.city({ id: r.city }); else if (r.route && Sim.routeById(ui.S, r.route)) act.route({ id: r.route }); else if (r.plane && Sim.planeById(ui.S, r.plane)) act.plane({ id: r.plane }); };

// ---------- passengers or cargo ----------
const marketStamp = S => [Math.floor(S.t / 168), S.routes.length, S.planes.length, S.frt.id, S.econ.id, S.events.map(e => e.city + e.id).join('.'), S.world.filter(e => !e.path).map(e => e.n).join('.'), Object.values(S.hubs).map(h => h.gates).join('')].join();
// Every aircraft that could fly between two cities, by what it makes with passengers and with cargo
const sides = (S, a, b) => cached('sides', [a, b, marketStamp(S)].join(), () => ({ pax: Sim.adviseTypes(S, a, b, null, undefined, 'pax'), cargo: Sim.adviseTypes(S, a, b, null, undefined, 'cargo') }));
const inReach = (S, a, b, list) => { const fee = Sim.findRoute(S, a, b) ? 0 : Sim.routeCost(S, a, b); return list.find(o => o.lease.deposit + fee <= S.cash) || list[0]; };
function bothWays(S, a, b) {
  const s = sides(S, a, b), p = inReach(S, a, b, s.pax), c = inReach(S, a, b, s.cargo), v = { pax: p ? p.full : null, cargo: c ? c.full : null };
  return { ...v, best: v.cargo === null || (v.pax !== null && v.pax >= v.cargo) ? 'pax' : 'cargo' };
}
const rateNote = (S, a, b) => { const r = Sim.cargoPay(S, a, b); const both = S.events.some(e => e.cargo && (e.city === a || e.city === b)) && Sim.cargoIndex(S) >= 1.08; return r >= 1.08 ? `Cargo pays ${Math.round((r - 1) * 100)}% more than usual here right now${both ? ', the rush and the world market combined' : ''}.` : r <= 0.92 ? `Cargo pays ${Math.round((1 - r) * 100)}% less than usual right now.` : ''; };
// Two buttons, one for each side, that show which pays more and pick it.
function versus(S, a, b, doIt, on) {
  const v = bothWays(S, a, b), top = Math.max(v.pax || 0, v.cargo || 0, 1); if (v.pax === null && v.cargo === null) return '';
  return `<div class="versus">${['pax', 'cargo'].map(k => `<button type="button" class="vs ${k}" data-do="${doIt}" data-a="${a}" data-b="${b}" data-v="${k}"${on ? ` aria-pressed="${on === k}"` : ''}${v[k] === null ? ' disabled' : ''}><span class="vh">${sideTag(k)}${SIDE[k][0]}</span><b class="${cls(Math.round(v[k] || 0))}">${v[k] === null ? 'Can’t fly it' : money(v[k], true)}</b>${meter((v[k] || 0) / top)}<small>${k === v.best && v[k] > 0 ? 'Pays more' : v[k] === null ? '' : v[k] > 0 ? 'a week' : 'Loses money'}</small></button>`).join('')}</div><p class="mute">${Sim.findRoute(S, a, b) ? 'What one more leased aircraft would add' : 'With one leased aircraft'}, after all costs. ${rateNote(S, a, b)}</p>`;
}
// Would swapping seats and cargo space on a route pay? Worked out bit by bit in the background, see swapTick.
function swapOf(S, r, stamp = marketStamp(S)) {
  const m = ui.swaps || (ui.swaps = new Map()), on = Sim.planesOn(S, r.id), key = `${stamp}|${on.map(o => `${o.p.id}${o.p.cfg.box ? 'b' : ''}${o.p.due ? 'd' : ''}x${o.n}`).join()}`, old = m.get(r.id);
  if (old && old.key === key) return old.g;
  const g = Sim.swapGain(S, r.id); m.set(r.id, { key, g }); return g;
}
// Small gains aren't worth two days in the workshop.
const worthIt = g => !!g && g.gain > 4000 && g.gain * 4 > g.cost && g.gain > Math.abs(g.now) * 0.05;
const swapKnown = r => { const o = ui.swaps && ui.swaps.get(r.id); return o && worthIt(o.g) ? o.g : null; };
function swapTick(S) {
  const t0 = performance.now(), n = S.routes.length, stamp = marketStamp(S); let fresh = 0;
  for (let i = 0; i < n && performance.now() - t0 < 2; i++) { const r = S.routes[ui.swapAt = ((ui.swapAt || 0) + 1) % n], old = ui.swaps && ui.swaps.get(r.id), was = old && old.key; swapOf(S, r, stamp); if (ui.swaps.get(r.id).key !== was) fresh++; }
  if (fresh && ui.page === 'routes') ui.dirty = true;
}
function swapBox(S, r) {
  const g = swapOf(S, r); if (!worthIt(g)) return ''; const cargo = g.to === 'cargo';
  return `<div class="swap ${g.to}">${sideTag(g.to)}<p><b>${SIDE[g.to][0]} would make ${money(g.gain)} more a week</b><small>${[cargo ? rateNote(S, r.a, r.b) : '', g.planes.length > 1 ? `Switches ${g.planes.length} aircraft.` : '', g.routes.length > 1 ? `Counts all ${g.routes.length} routes they fly.` : ''].filter(Boolean).join(' ')}</small></p>${btn(g.busy ? 'In the workshop' : cargo ? 'Take the seats out' : 'Put the seats back', 'switchroute', { id: r.id }, { cls: 'main wide', icon: 'refresh-cw', note: g.busy ? '' : `${money(g.cost)}, ${Sim.SWAP_DAYS} days`, off: g.busy || S.cash < g.cost })}</div>`;
}
act.switchroute = d => { const o = Sim.swapRoute(ui.S, +d.id); if (attempt(o, o.to === 'cargo' ? `The seats come out of ${many(o.planes ? o.planes.length : 0, 'aircraft', 'aircraft')}. Fares are set for cargo.` : 'The seats go back in. Fares are set for passengers.')) Sound.stamp(); };
act.swapcabin = d => { const p = Sim.planeById(ui.S, +d.id), box = p.cfg.box; if (attempt(Sim.swapCabin(ui.S, p.id), box ? 'The seats go back in next time it’s home.' : 'The seats come out next time it’s home.')) Sound.stamp(); };
const eventNote = (S, e, place) => { const bad = e.closed || (e.mult && e.mult < 1); return `<p class="note ${bad ? 'bad' : e.cargo ? 'cargo' : ''}">${icon(bad ? 'triangle-alert' : e.cargo ? 'package' : 'sparkles')}<span><b>${e.label}${place}.</b> ${e.closed ? 'The airport is closed' : e.cargo ? `Cargo pays ${Math.round((e.cargo - 1) * 100)}% more` : `Demand ${e.mult > 1 ? 'up' : 'down'} ${Math.round(Math.abs(e.mult - 1) * 100)}%`} until ${when(S, e.until)}.</span></p>`; };

// ---------- which hub to fly from ----------
// Every hub that could fly to this city, most profitable first, with what the planner would suggest there.
function hubOffers(S, code) {
  const rank = o => o.route ? 1 : o.barred ? 3 : o.best ? 0 : 2;
  return Object.keys(S.hubs).filter(c => c !== code).map(c => {
    const route = Sim.findRoute(S, c, code), full = Sim.departures(S, c) >= Sim.gateCap(S, c);
    const best = route ? null : cached('from' + c, [code, marketStamp(S), Math.round(Math.log2(Math.max(1, S.cash)) * 3)].join(), () => { const l = Sim.adviseTypes(S, c, code), cost = Sim.routeCost(S, c, code); return l.find(o => o.lease.deposit + cost <= S.cash) || l[0] || null; });
    return { c, d: Sim.dist(c, code), route, best, full, barred: barredFrom(S, c, code) };
  }).sort((p, q) => rank(p) - rank(q) || (p.best && q.best ? q.best.full - p.best.full : p.d - q.d));
}
// The hub used last stays chosen, unless nothing can fly from there.
const originOf = (S, code, offers) => { const last = offers.find(o => o.c === ui.from); return last && !last.barred && (last.route || last.best) ? last : offers[0]; };
function hubPicker(S, offers, on) {
  const some = ui.more.hubs || offers.length <= 5 ? offers : offers.slice(0, 5).concat(offers.slice(5).filter(o => o === on));
  return `<ul class="ideas">${some.map(o => `<li><button type="button" data-do="fromhub" data-id="${o.c}" ${(o.route || o.best) && !o.barred ? `aria-pressed="${o === on}"` : 'disabled'}>${o.barred ? `<span class="giftic plain">${icon('lock')}</span>` : o.best ? gradeTag(Sim.gradeOf(o.best.f.load, o.best.full / o.best.f.total)) : `<span class="giftic plain">${icon(o.route ? 'route' : 'x')}</span>`}<span><b>${esc(city(o.c))}</b><small>${o.best ? sideTag(sideOf(o.best.type, o.best.cfg)) : ''}${km(o.d)}${o.best ? `, ${esc(o.best.type.name)}` : ''}</small></span><span class="r">${o.route ? '<small>You fly this</small>' : o.barred ? '<small>Beyond your<br>licence</small>' : !o.best ? '<small>No aircraft<br>can make it</small>' : o.full ? '<small class="down">Terminal full</small>' : `${signed(o.best.full)}<small>a week</small>`}</span></button></li>`).join('')}</ul>${some.length < offers.length ? btn(`Show all ${offers.length} hubs`, 'more', { v: 'hubs' }, { cls: 'text' }) : ''}`;
}
const goButton = (o, code, label) => o.route ? btn('Open route details', 'route', { id: o.route.id }, { cls: 'main wide', icon: 'route' }) : o.best ? btn(label, 'plan', { a: o.c, b: code }, { cls: 'main wide', icon: 'route' }) : `<p class="note">${icon('info')}<span>No aircraft on the market can fly this. It’s too far, or a runway is too short.</span></p>`;
act.fromhub = d => { const code = ui.sel.id; ui.from = d.id; ui.fromFor = code; GameMap.fit([d.id, code], 1, 5); };

// ---------- a city ----------
dockView.city = (S, code) => {
  const A = AP[code], hub = S.hubs[code], offers = hubOffers(S, code), o = originOf(S, code, offers), from = o && o.c;
  const shut = !hub && !offers.some(q => !q.barred), mine = Sim.routesAt(S, code), ev = S.events.find(e => e.city === code), inv = S.invites.find(i => i.city === code);
  const riv = []; for (const v of S.rivals) { const n = v.routes.filter(q => q.a === code || q.b === code).length; if (n) riv.push([v, n]); } riv.sort((a, b) => b[1] - a[1]);
  const aware = Sim.awareAt(S, code), tripRows = o && [['Distance from ' + esc(city(from)), km(o.d)], ['Travellers a week, each way', num(Sim.market(from, code).total), 'Everyone who flies between these two cities, on any airline.'], ['Rivals on the route', Sim.rivalsOn(S, from, code).map(v => esc(v.v.name)).join(', ') || 'None']], trip = o && facts(tripRows);
  let h = dockHead(esc(A.city), `${esc(A.country)} · ${code}${hub ? ' · Your hub' : ''}`);
  if (shut) h += lockBox(S, code);
  if (ev) h += eventNote(S, ev, '');
  h += cityWorld(S, code).map(e => worldNote(S, e, [code])).join('');
  if (inv) h += `<p class="note">${icon('gift')}<span><b>${money(inv.bonus)} welcome bonus</b> if you open a route here before ${when(S, inv.until)}.</span></p>`;
  if (shut) { const v = o && o.best ? bothWays(S, from, code) : null; h += `<section><h3>What it could bring</h3>${v ? facts([...tripRows, ['One aircraft with passengers', v.pax === null ? 'Can’t fly it' : `${signed(v.pax)} a week`], ['One aircraft with cargo', v.cargo === null ? 'Can’t fly it' : `${signed(v.cargo)} a week`]]) : `${trip}<p class="mute">No aircraft on the market can fly it from ${esc(city(from))} yet.</p>`}</section>`; }
  else if (!hub) {
    h += offers.length > 1 ? `<section><h3>Fly here from</h3>${hubPicker(S, offers, o)}${goButton(o, code, `Plan a route from ${esc(city(from))}`)}${trip}</section>` : `<section>${trip}${goButton(o, code, 'Plan a route here')}</section>`;
    if (o && o.best) h += `<section><h3>What pays from ${esc(city(from))}</h3>${versus(S, from, code, 'plan')}</section>`;
  } else {
    const dep = Sim.departures(S, code), cap = Sim.gateCap(S, code);
    h += `<section><h3>Terminal</h3><p class="line"><span>${num(dep)} of ${num(cap)} weekly departures used</span></p>${meter(dep / cap, { cls: dep / cap > 0.9 ? 'warn' : '' })}${btn('Manage hub', 'page', { v: 'hubs' }, { cls: 'wide' })}</section>`;
    h += `<section>${btn('Find a destination', 'newroute', { id: code }, { cls: 'main wide', icon: 'route' })}</section>`;
    if (o) h += `<section><h3>Fly here from another hub</h3>${hubPicker(S, offers, o)}${goButton(o, code, `Plan a route from ${esc(city(from))}`).replace('btn main', 'btn')}</section>`;
  }
  h += `<section><h3>About the airport</h3>${facts([['Passengers a year', `${num(A.pax, 1)} million`], ['Longest runway', `${num(A.rw)} m`, 'Big aircraft need long runways.'], ['Holiday demand', level(A.lei)], ['Business demand', level(A.biz)], ['Cargo demand', level(A.cargo)]])}</section>`;
  if (!shut) h += `<section><h3>How well people know you</h3><p class="line"><span>${pct(aware)} awareness</span></p>${meter(aware)}<p class="mute">Grows with flights here and company advertising. Better known airlines fill more seats.</p>${btn('Run a local campaign', 'campaign', { id: code }, { cls: 'wide', icon: 'megaphone', note: money(Sim.campaignCost(code)), off: S.cash < Sim.campaignCost(code) || aware > 0.97 })}</section>`;
  if (mine.length) h += `<section><h3>Your routes here</h3><ul class="list">${mine.slice(0, 14).map(r => routeRow(S, r, code)).join('')}</ul></section>`;
  if (riv.length) h += `<section><h3>Rivals here</h3><ul class="list plain">${riv.slice(0, 6).map(([v, n]) => `<li><span><i class="dot" style="background:${v.color}"></i>${esc(v.name)}</span><span>${many(n, 'route')}</span></li>`).join('')}</ul></section>`;
  if (!hub && Permits.has(S, code)) h += `<section>${btn('Open a hub here', 'openhub', { id: code }, { cls: 'wide', icon: 'warehouse', note: money(Sim.hubCost(S, code)), off: S.cash < Sim.hubCost(S, code), tip: 'Routes can only start from a hub. A second one lets you base aircraft on another continent.' })}</section>`;
  return h;
};
// ---------- where to fly next ----------
dockView.new = S => {
  const hubs = Object.keys(S.hubs), from = S.hubs[ui.from] ? ui.from : (ui.from = S.home);
  const carry = ui.view.carry || '', list = cached('adv' + from, [carry, marketStamp(S), Math.round(Math.log2(Math.max(1, S.cash)) * 3)].join(), () => { const n = {}; return Sim.adviseRoutes(S, from, 34, Math.max(1.5e6, S.cash), carry || undefined).filter(o => (n[o.best.type.id] = (n[o.best.type.id] || 0) + 1) <= 3).slice(0, 8).sort((a, b) => b.best.full - a.best.full); });
  const gifts = [...S.invites.map(i => ({ c: i.city, t: `${money(i.bonus)} welcome bonus` })), ...S.quests.filter(z => z.kind === 'open' && !z.done).map(z => ({ c: z.city, t: `${money(z.cash)} contract` }))];
  let h = dockHead('Where next?', 'Pick one of these, or click any city on the globe.');
  const rush = S.events.filter(e => e.cargo && e.city !== from).sort((p, q) => Sim.dist(from, p.city) - Sim.dist(from, q.city));
  if (hubs.length > 1) h += `<section><label class="field"><span>Flying from</span><select data-ch="from">${hubs.map(c => `<option value="${c}"${c === from ? ' selected' : ''}>${esc(city(c))}</option>`).join('')}</select></label></section>`;
  if (gifts.length) h += `<section><h3>Someone is paying you to go</h3><ul class="ideas">${gifts.map(g => `<li><button type="button" data-do="city" data-id="${g.c}"><span class="giftic">${icon('gift')}</span><span><b>${esc(city(g.c))}</b><small>${km(Sim.dist(from, g.c))}</small></span><span class="r gold">${g.t}</span></button></li>`).join('')}</ul></section>`;
  if (rush.length) h += `<section><h3>Cargo rushes</h3><ul class="ideas">${rush.map(e => `<li><button type="button" data-do="${S.hubs[e.city] || Sim.findRoute(S, from, e.city) ? 'city' : 'plan'}" data-id="${e.city}" data-a="${from}" data-b="${e.city}" data-v="cargo"><span class="giftic box">${icon('package')}</span><span><b>${esc(city(e.city))}</b><small>${e.label}, ${km(Sim.dist(from, e.city))}</small></span><span class="r"><b class="up">+${Math.round((e.cargo - 1) * 100)}%</b><small>until ${when(S, e.until).replace(/ \d+$/, '')}</small></span></button></li>`).join('')}</ul></section>`;
  return h + `<section><h3>Best bets from ${esc(city(from))}</h3>${seg('carry', [['', 'Best'], ['pax', 'Passengers'], ['cargo', 'Cargo']], carry)}<ul class="ideas">${list.map(o => `<li><button type="button" data-do="plan" data-a="${from}" data-b="${o.code}" data-v="${sideOf(o.best.type, o.best.cfg)}">${gradeTag(Sim.gradeOf(o.best.f.load, o.best.full / o.best.f.total))}<span><b>${esc(city(o.code))}</b><small>${sideTag(sideOf(o.best.type, o.best.cfg))}${km(o.d)}, ${esc(o.best.type.name)}${o.best.cfg.box ? ', seats out' : ''}</small></span><span class="r">${signed(o.best.full)}<small>a week</small></span></button></li>`).join('') || `<li class="mute">${S.rights.free ? 'Nothing looks profitable right now. Try a smaller aircraft on a thinner route, or come back with more cash.' : 'Nothing new looks profitable within your permits. More countries or a better licence would open new routes.'}</li>`}</ul><p class="mute">Forecasts use one aircraft you could lease today.</p></section>${licenceNote(S)}`;
};
const routeRow = (S, r, from) => { const o = r.a === from ? r.b : r.a; return `<li><button type="button" data-do="route" data-id="${r.id}"><span><b>${esc(city(o))}</b><small>${many(Sim.X(S).freq.get(r.id), 'trip')} a week</small></span><span class="r">${r.last && r.last.flights ? signed(r.last.profit) : '<span class="mute">New</span>'}</span></button>${pin('route', r.id, `${city(r.a)} to ${city(r.b)}`)}</li>`; };
input.from = v => { ui.from = v; };
act.carry = d => { ui.view.carry = d.v; };
act.campaign = d => attempt(Sim.campaign(ui.S, d.id));
act.openhub = d => confirmBox(`Open a hub in ${esc(city(d.id))}?`, `It costs ${money(Sim.hubCost(ui.S, d.id))} and starts with a small terminal. You can then base aircraft here and open routes from it.`, 'Open the hub', () => { if (attempt(Sim.openHub(ui.S, d.id))) { ui.from = d.id; Sound.stamp(); Fx.confetti(null, 90); moment({ art: gicon('hubs'), title: `${city(d.id)} is now a hub`, sub: 'Base aircraft here and open routes from it.' }); } });

// ---------- the route planner ----------
act.plan = d => {
  const S = ui.S, a = d.a, b = d.b, old = Sim.findRoute(S, a, b), own = d.p && Sim.planeById(S, +d.p);
  if (barredFrom(S, a, b)) { act.city({ id: b }); return; }      // its panel says what to do about it
  ui.plan = { a, b, add: old ? old.id : 0, how: 'lease', type: null, plane: 0, preset: null, n: 0, qty: 1, fare: old ? { ...old.fare } : { y: 1, j: 1, f: 1, c: 1 }, auto: true, fill: own ? own.id : 0, carry: d.v || (own ? sideOf(TYPE[own.type], own.cfg) : bothWays(S, a, b).best) };
  const pseudo = old || { id: -1, a, b }, idle = S.planes.filter(p => !p.rot.length && (!d.v || sideOf(TYPE[p.type], p.cfg) === d.v) && Sim.room(S, p, pseudo).n);
  if (own) { ui.plan.how = 'fleet'; ui.plan.plane = own.id; }
  else if (d.t) ui.plan.type = d.t;
  else if (idle.length) { ui.plan.how = 'fleet'; ui.plan.plane = fleetFit(S, a, b).find(o => idle.includes(o.p)).p.id; }
  select({ kind: 'plan' }); planPick(); if (own && +d.n) ui.plan.n = +d.n; GameMap.fit([a, b], 1, 5);
};
act.planother = () => { ui.plan.fill = 0; ui.plan.plane = 0; planPick(); };
// Your own aircraft with room for this route, the one that would add most first
const fleetFit = (S, a, b) => cached('fit' + a + b, Sim.X(S), () => {
  const old = Sim.findRoute(S, a, b), r = old || { id: -1, a, b, fare: { y: 1, j: 1, f: 1, c: 1 } }, on = old ? Sim.assignsOf(S, old.id) : [], seen = new Map();
  const makes = as => as.length ? Sim.forecast(S, { ...r, fare: Sim.bestFares(S, r, as) }, as).profit : 0;
  return S.planes.map(p => ({ p, n: Sim.room(S, p, r).n })).filter(o => o.n).map(o => {
    const { p, n } = o, here = on.some(q => q.plane === p), key = here ? p.id : [p.type, JSON.stringify(p.cfg), p.rate, n].join();
    if (!seen.has(key)) { const rest = on.filter(q => q.plane !== p); seen.set(key, makes(rest.concat({ type: TYPE[p.type], cfg: p.cfg, plane: p, n })) - makes(rest)); }
    return { p, n, gain: seen.get(key) };
  }).sort((u, v) => v.gain - u.gain);
});
const advice = (S, P) => sides(S, P.a, P.b)[P.carry];
const planRoute = (S, P) => P.add ? Sim.routeById(S, P.add) : { id: -1, a: P.a, b: P.b, fare: P.fare };
function planPick() {
  const S = ui.S, P = ui.plan, r = planRoute(S, P);
  if (P.how === 'fleet') { const p = Sim.planeById(S, P.plane) || (fleetFit(S, P.a, P.b)[0] || {}).p; if (!p) { P.how = 'lease'; return planPick(); } P.plane = p.id; P.carry = sideOf(TYPE[p.type], p.cfg); const cur = p.rot.find(q => q.r === r.id); P.n = cur ? Math.min(Sim.room(S, p, r).n, cur.n + 1) : Sim.room(S, p, r).n; return; }
  const list = planTypes(S, P), can = o => (P.how === 'lease' ? o.lease.deposit : o.type.price) + (P.add ? 0 : Sim.routeCost(S, P.a, P.b)) <= S.cash;
  const pick = list.find(o => o.type.id === P.type) || list.find(can) || list[0];
  P.type = pick ? pick.type.id : null; if (pick) { P.n = pick.n; P.preset = P.preset || null; P.cfg = P.preset ? Sim.presetCfg(pick.type, P.preset) : pick.cfg; }
}
const planTypes = (S, P) => P.how === 'buy' ? advice(S, P).filter(o => Sim.newBuild(S, o.type)) : advice(S, P);
function planState(S, P) {
  const r = planRoute(S, P), d = Sim.dist(P.a, P.b); let t, cfg, plane = null, cost = P.add ? 0 : Sim.routeCost(S, P.a, P.b), rate, age;
  if (P.how === 'fleet') { plane = Sim.planeById(S, P.plane); if (!plane) return null; t = TYPE[plane.type]; cfg = plane.cfg; }
  else { if (!P.type) return null; t = TYPE[P.type]; cfg = P.cfg; const L = Sim.leaseTerms(S, t); rate = P.how === 'lease' ? L.rate : 0; age = P.how === 'lease' ? L.age : 0; cost += P.how === 'lease' ? L.deposit * P.qty : t.price * (1 - Sim.bulk(P.qty)) * P.qty; }
  const gate = S.hubs[P.a] ? Sim.gateCap(S, P.a) - Sim.departures(S, P.a) : 0;
  const max = plane ? Sim.room(S, plane, r).n : Math.min(Sim.maxTrips(S, t, d), Math.floor(gate / P.qty));
  P.n = Math.max(max ? 1 : 0, Math.min(P.n, max));
  const before = P.add ? Sim.assignsOf(S, P.add).filter(o => o.plane !== plane) : [], mine = plane ? [{ type: t, cfg, plane, n: P.n }] : Array.from({ length: P.qty }, () => ({ type: t, cfg, n: P.n, rate, age }));
  const all = P.n ? before.concat(mine) : before, trial = { ...r, fare: P.fare };
  if (P.auto && all.length) trial.fare = P.fare = Sim.bestFares(S, trial, all);
  const f = all.length ? Sim.forecast(S, trial, all) : null;
  return { r, d, t, cfg, plane, cost, max, gate, f, before, rate, was: P.add ? Sim.forecast(S, r, Sim.assignsOf(S, P.add)) : null };
}
dockView.plan = S => {
  const P = ui.plan, r = planRoute(S, P), d = Sim.dist(P.a, P.b), m = Sim.market(P.a, P.b), riv = Sim.rivalsOn(S, P.a, P.b), st = planState(S, P);
  const own = P.fill && P.how === 'fleet' && P.plane === P.fill && Sim.planeById(S, P.fill);      // filling the week of one aircraft
  let h = dockHead(`${esc(city(P.a))} to ${esc(city(P.b))}`, `${own ? `${P.add ? 'More trips' : 'New route'} for ${own.reg}` : P.add ? 'Add aircraft' : 'New route'} · ${km(d)}`, st && st.f ? gradeTag(Sim.gradeOf(st.f.load, st.f.profit / st.f.total), 1) : '');
  const origins = P.add || own ? [] : Object.keys(S.hubs).filter(c => c !== P.b);
  h += `<section>${origins.length > 1 ? `<label class="field"><span>Flying from</span><select data-ch="planfrom">${origins.map(c => { const old = Sim.findRoute(S, c, P.b), no = barredFrom(S, c, P.b); return `<option value="${c}"${c === P.a ? ' selected' : ''}${old || no ? ' disabled' : ''}>${esc(city(c))}, ${old ? 'you fly this' : km(Sim.dist(c, P.b)) + (no ? ', beyond your licence' : '')}</option>`; }).join('')}</select></label>` : ''}${facts([['Travellers a week, each way', num(m.total), `${num(m.y)} economy, ${num(m.j)} business, ${num(m.f)} first`], ['Cargo a week, each way', `${num(m.c)} t`], ['Rivals', riv.length ? riv.map(o => `${esc(o.v.name)} (${o.q.freq} a week)`).join(', ') : 'None on this route']])}</section>`;
  if (!own) h += `<section><h3>What to carry</h3>${versus(S, P.a, P.b, 'plancarry', P.carry)}</section>`;
  const fleet = fleetFit(S, P.a, P.b), ownOn = fleet.slice(0, ui.more.own ? 200 : 5); if (P.how === 'fleet' && !ownOn.some(o => o.p.id === P.plane)) ownOn.push(...fleet.filter(o => o.p.id === P.plane));
  h += own ? `<section><h3>Aircraft</h3><ul class="picks">${pickRow('planplane', own.id, true, TYPE[own.type], `${own.reg}, ${own.rot.length ? `${Math.floor(spareOf(S, own).hours)} hours free` : 'idle'}`, '', own.cfg)}</ul>${btn('Use another aircraft', 'planother', {}, { cls: 'text' })}` : `<section><h3>Aircraft</h3>${seg('planhow', [['fleet', `Your fleet (${fleet.length})`, !fleet.length], ['lease', 'Lease'], ['buy', 'Buy new']], P.how)}`;
  if (own);
  else if (P.how === 'fleet') h += `<ul class="picks">${ownOn.map(({ p, n, gain }) => pickRow('planplane', p.id, P.plane === p.id, TYPE[p.type], `${p.reg}, ${p.rot.length ? `room for ${n}` : 'idle'}`, signed(gain), p.cfg)).join('')}</ul>${fleet.length > 5 && !ui.more.own ? btn(`Show all ${fleet.length}`, 'more', { v: 'own' }, { cls: 'text' }) : ''}`;
  else {
    const list = planTypes(S, P);
    h += list.length ? `<ul class="picks">${(ui.more.types ? list : list.slice(0, 5).concat(list.slice(5).filter(o => o.type.id === P.type))).map(o => pickRow('plantype', o.type.id, P.type === o.type.id, o.type, P.how === 'lease' ? `${money(o.lease.deposit)} deposit` : `${money(o.type.price)}, ${Sim.leadDays(o.type)} days`, signed(P.how === 'lease' ? o.full : o.full + o.lease.rate), o.cfg)).join('')}</ul>${list.length > 5 ? btn(ui.more.types ? 'Show fewer' : `Show all ${list.length} that can fly this`, 'more', { v: 'types' }, { cls: 'text' }) : ''}`
      : `<p class="mute">${S.hubs[P.a] && st === null && !advice(S, P).length ? 'No aircraft on the market can fly this route. It may be too far, or a runway too short.' : 'Nothing available.'}</p>`;
  }
  h += '</section>';
  if (!st) return h;
  if (st.max < 1) h += `<p class="note bad">${icon('triangle-alert')}<span>${st.gate < 1 ? `Your ${esc(city(P.a))} terminal has no free departures. Extend it in Hubs.` : 'This aircraft has no hours left in its week.'}</span></p>`;
  else {
    h += `<section><h3>Schedule</h3><label class="sl"><span>Round trips a week${P.how !== 'fleet' && P.qty > 1 ? ', each' : ''}</span><b>${P.n}</b>${slider('plann', P.n, 1, st.max, 1, { label: 'Round trips a week' })}</label><p class="mute">Each round trip takes ${hrs(Sim.cycleTime(S, st.t, d))}${st.plane && st.plane.rot.length ? '.' : `, so one aircraft can fly up to ${Sim.maxTrips(S, st.t, d)} a week.`}</p>`;
    if (st.plane) { const w = weekWith(S, st.plane, st.r, P.n); h += `<p class="line"><span>Its week with this route</span><b>${w} of ${Sim.PLANE_HOURS} hours</b></p>${meter(w / Sim.PLANE_HOURS)}`; }
    if (P.how !== 'fleet') h += `<p class="line"><span>Number of aircraft</span>${stepper('planqty', {}, P.qty, 20, 'aircraft').replace(/data-v="0"/, 'data-v="1" disabled')}</p>`;
    if (st.cfg.box) h += `<p class="mute">Seats out: ${num(Sim.cargoOf(st.t, st.cfg), 1)} t of cargo each way. You can put seats back later.</p>`;
    else if (P.how !== 'fleet' && st.t.seats) h += `<label class="field"><span>Cabin</span><select data-ch="planpreset">${P.preset ? '' : `<option value="" selected>Suggested</option>`}${Object.entries(Sim.PRESETS).filter(([k]) => k !== 'box').map(([k, v]) => `<option value="${k}"${P.preset === k ? ' selected' : ''}>${v.name}</option>`).join('')}</select></label><p class="mute">${cabin(st.cfg)}</p>`;
    h += '</section>';
    h += `<section><h3>Fares</h3>${fareRows(S, P.a, P.b, P.fare, st.f, 'planfare')}<label class="check"><input type="checkbox" data-ch="planauto"${P.auto ? ' checked' : ''}><span>Set the most profitable fares for me</span></label></section>`;
    h += forecastBox(st.f, st.was, P.how === 'buy');
  }
  const afford = S.cash >= st.cost, label = P.add ? (P.how === 'fleet' ? 'Assign aircraft' : P.how === 'buy' ? `Order ${P.qty > 1 ? P.qty + ' aircraft' : 'aircraft'}` : `Lease and assign`) : 'Open route';
  h += `<footer>${st.f && st.max > 0 ? `<p class="line cast2"><span>Forecast each week</span><b class="${cls(st.f.profit)}">${money(st.f.profit, true)}</b></p>` : ''}${st.cost ? `<p class="line"><span>To pay now</span><b>${money(st.cost)}</b></p>` : ''}${!afford ? `<p class="line down"><span>You’re ${money(st.cost - S.cash)} short.</span>${btn('Borrow', 'page', { v: 'money' }, { cls: 'text' })}</p>` : ''}${btn(label, 'plango', {}, { cls: 'main wide', off: !afford || st.max < 1, icon: 'plane' })}</footer>`;
  return h;
};
const pickRow = (doIt, v, on, t, sub, right, cfg) => `<li><button type="button" data-do="${doIt}" data-v="${v}" aria-pressed="${on}"><span class="pic">${planePic(t, { name: '' })}</span><span><b>${esc(t.name)}</b><small>${cfg && cfg.box ? `Seats out, ${num(Sim.cargoOf(t, cfg))} t` : t.seats ? `${t.seats} seats max` : `${t.cargo} t`} · ${sub}</small></span><span class="r">${right}${right ? '<small>a week</small>' : ''}</span></button></li>`;
function fareRows(S, a, b, fare, f, name) {
  return CLASS_KEYS.filter(k => f && f.cap[k]).map(k => { const v = fare[k], rel = Math.round((v - 1) * 100); return `<label class="sl fare"><span>${Sim.CLS[k].name}</span><b>$${num(Sim.rateFor(S, a, b, k) * v)}${k === 'c' ? '<small>/t</small>' : ''}</b>${slider(name, v, Sim.FARE_MIN, Sim.FARE_MAX, 0.01, { data: { c: k }, label: `${Sim.CLS[k].name} fare` })}<small>${rel === 0 ? 'Market average' : `${Math.abs(rel)}% ${rel > 0 ? 'above' : 'below'} average`}</small><small class="r">${pct(f.lf[k])} full</small></label>`; }).join('');
}
function forecastBox(f, was, bought) {
  if (!f) return '';
  const c = f.cost;
  return `<section class="cast"><h3>A normal week</h3><p class="big ${cls(f.profit)}">${money(f.profit, true)}</p>${was ? `<p class="mute">Now ${money(was.profit, true)}, so a change of ${signed(f.profit - was.profit)}</p>` : ''}${facts([['Seats sold', f.seats ? `${pct(f.load)}, ${num(f.pax)} people` : `${pct(f.lf.c)} of cargo space`], f.conn > 1 && ['Changing planes at your hub', `${num(f.conn * 2)} people`, 'Passengers connecting from your other routes.'], ['Your share of travellers', pct(f.share[f.cap.y ? 'y' : 'c'])], ['Revenue', money(f.total)], ['Fuel', money(c.fuel)], ['Crew', money(c.crew)], ['Airports and air traffic control', money(c.airport)], ['Maintenance', money(c.maint)], ['Service and sales', money(c.service + c.sales)], c.lease > 0 && ['Aircraft lease', money(c.lease)]])}${bought ? '<p class="mute">Owned aircraft have no lease, but they lose about 5% of their value a year.</p>' : ''}</section>`;
}
input.planfrom = v => { ui.from = v; act.plan({ a: v, b: ui.plan.b }); };
act.planhow = d => { ui.plan.how = d.v; ui.plan.qty = 1; ui.plan.preset = null; planPick(); };
act.plancarry = d => {
  const S = ui.S, P = ui.plan, r = planRoute(S, P); P.carry = d.v; P.type = P.preset = null;
  if (P.how === 'fleet') { const p = S.planes.find(q => !q.rot.length && sideOf(TYPE[q.type], q.cfg) === d.v && Sim.room(S, q, r).n); if (p) P.plane = p.id; else P.how = 'lease'; }
  planPick();
};
act.plantype = d => { ui.plan.type = d.v; ui.plan.preset = null; planPick(); };
act.planplane = d => { ui.plan.plane = +d.v; planPick(); };
act.planqty = d => { ui.plan.qty = Math.max(1, Math.min(20, +d.v)); };
act.more = d => { ui.more[d.v] = !ui.more[d.v]; };
input.plann = v => { ui.plan.n = +v; };
input.planfare = (v, d) => { ui.plan.auto = false; ui.plan.fare = { ...ui.plan.fare, [d.c]: +v }; };
input.planauto = (v, d, el) => { ui.plan.auto = el.checked; };
input.planpreset = v => { ui.plan.preset = v || null; ui.plan.cfg = Sim.presetCfg(TYPE[ui.plan.type], v); };
act.plango = () => {
  const S = ui.S, P = ui.plan, st = planState(S, P); if (!st || S.cash < st.cost) return;
  let r = P.add && Sim.routeById(S, P.add);
  if (!r) { const o = Sim.openRoute(S, P.a, P.b, P.fare); if (!attempt(o)) return; r = o.route; }
  if (P.how === 'fleet') { if (!attempt(Sim.assign(S, P.plane, r.id, P.n))) return; }
  else { const o = Sim.acquire(S, { type: P.type, cfg: st.cfg, how: P.how, base: P.a, n: P.qty, route: r.id, trips: P.n }); if (!attempt(o)) return; if (o.planes) for (const p of o.planes) Sim.assign(S, p.id, r.id, P.n); }
  const own = P.fill && P.how === 'fleet' && P.plane === P.fill && Sim.planeById(S, P.fill);
  r.fare = { ...P.fare }; Sim.dirty(S); Sound.stamp(); if (!P.add) { moment({ art: gicon('routes'), title: `${city(P.a)} to ${city(P.b)}`, sub: own ? `New route. ${own.reg} now flies ${Math.round(Sim.hoursUsed(S, own))} of ${Sim.PLANE_HOURS} hours a week` : 'New route. Ready for boarding.' }); Fx.confetti($('#dock .btn.main'), 40); }
  if (own) select({ kind: 'plane', id: own.id }, true); else select({ kind: 'route', id: r.id });      // back to the aircraft, which may have hours left
  if (!ui.speed) act.speed({ v: 1 });
};

// ---------- what an aircraft makes at each destination, and the best way to share its trips ----------
const madeBy = (S, p) => cached('made', [p.id, JSON.stringify(p.rot), JSON.stringify(p.cfg), Sim.departures(S, p.base), p.rate, p.rot.map(q => { const r = Sim.routeById(S, q.r); return r ? [Sim.X(S).freq.get(r.id), Object.values(r.fare).join('/'), r.auto ? 1 : 0].join(':') : ''; }).join(), marketStamp(S)].join('|'), () => ({ list: Sim.earnings(S, p), best: Sim.bestTrips(S, p) }));
const small = (v, sign) => { const a = Math.abs(v); return a >= 99500 ? money(v, sign) : `${v < 0 ? '−' : sign ? '+' : ''}$${a >= 9950 ? num(a / 1e3) + 'K' : a >= 995 ? num(a / 1e3, 1) + 'K' : num(a)}`; };      // one decimal more than money(), to compare small amounts
function destList(S, p) {
  if (!p.rot.length) return ''; const t = TYPE[p.type], E = madeBy(S, p), top = Math.max(1, ...E.list.map(o => o.hour)), all = Sim.sum(E.list, o => o.net), rent = p.own === 'lease' ? p.rate : 0, B = E.best, several = E.list.length > 1, worth = B && B.gain > Math.max(500, Math.abs(all) * 0.005);
  const tint = v => `<b class="${cls(Math.round(v))}">${small(v, true)}</b>`, next = o => o.more !== null ? `One more trip: ${tint(o.more)}` : o.n > 1 ? `One fewer: ${tint(o.less)}` : '';
  let h = `<ul class="list plain dests">${E.list.map(o => `<li><button type="button" class="link" data-do="route" data-id="${o.r.id}"><b>${esc(city(o.r.b))}</b><small>${hrs(Sim.blockTime(t, Sim.dist(o.r.a, o.r.b)))} each way</small></button><span class="rt">${pin('route', o.r.id, `${city(o.r.a)} to ${city(o.r.b)}`)}${stepper('trips', { p: p.id, r: o.r.id }, o.n, Sim.room(S, p, o.r).n, 'trips')}</span>
    <div class="made" data-tip="In a normal week, after fuel, crew, airport and service costs, before the lease.${o.last === undefined ? '' : ` Last week it made ${money(o.last)} here.`}"><b>${signed(o.net)}<small>a week</small></b>${several ? meter(Math.max(0, o.hour) / top) : ''}<span class="${o.hour < 0 ? 'down' : ''}">${small(o.hour)}<small>an hour</small></span><p>${next(o)}</p></div></li>`).join('')}</ul>`;
  h += `<div class="sums">${rent ? `<p class="line"><span>Lease</span><span>${money(-rent, true)}</span></p>` : ''}<p class="line"><b>This aircraft makes, a week</b><b class="${cls(all - rent)}">${money(all - rent, true)}</b></p></div>`;
  if (worth) { const moves = B.trips.filter(o => o.n !== o.was).map(o => `${esc(city(o.r.b))} ${o.was} to ${o.n}`); h += `${btn('Set the best trips', 'besttrips', { id: p.id }, { cls: 'wide', icon: 'trending-up', note: `${money(B.gain, true)} a week` })}<p class="mute">${moves.length ? `Trips: ${moves.join(', ')}. Fares change to match.` : 'The trips are right, but better fares would earn more.'}</p>`; }
  else if (several) h += `<p class="mute">${icon('circle-check')}Its trips are already split the best way.</p>`;
  return h;
}
act.besttrips = d => { const r = Sim.tuneTrips(ui.S, +d.id); if (attempt(r)) { Sound.pay(); toast(`Trips and fares set. That’s about ${money(r.gain, true)} a week.`, 'good'); } };

// ---------- new destinations for the hours an aircraft has left ----------
const weekWith = (S, p, r, n) => { const cyc = Sim.cycleTime(S, TYPE[p.type], Sim.dist(r.a, r.b)), cur = p.rot.find(q => q.r === r.id); return Math.round(Sim.hoursUsed(S, p) + (n - (cur ? cur.n : 0)) * cyc); };
const spareOf = (S, p) => cached('spare', [p.id, p.base, JSON.stringify(p.cfg), JSON.stringify(p.rot), Sim.departures(S, p.base), rightsStamp(S), marketStamp(S)].join(), () => { const F = Sim.spare(S, p); return { ...F, list: Sim.fillRoutes(S, p, 40, F) }; });
const fillRows = (p, F, list) => `<ul class="ideas fills">${list.map(o => `<li><button type="button" data-do="fillto" data-p="${p.id}" data-b="${o.code}">${gradeTag(o.grade)}<span><b>${esc(city(o.code))}</b><small>${km(o.d)}, ${many(o.n, 'trip')}</small></span><span class="r">${signed(o.gain)}<small>a week</small></span><span class="fits">${meter(o.hours / F.hours)}<small>${Math.min(Math.round(o.hours), Math.floor(F.hours))} of ${Math.floor(F.hours)} h</small></span></button></li>`).join('')}</ul>`;
const gateFull = p => `<p class="note">${icon('warehouse')}<span>Your ${esc(city(p.base))} terminal has no free departures, so nothing more can fly from it.</span></p>${btn('Extend the terminal', 'terminal', { id: p.base }, { cls: 'wide' })}`;
// In the aircraft's own panel
function spareBox(S, p) {
  const F = spareOf(S, p), idle = !p.rot.length, left = Math.floor(F.hours), could = S.routes.filter(r => r.a === p.base && !p.rot.some(q => q.r === r.id) && Sim.room(S, p, r).n);
  const box = html => `<section><h3>${idle ? 'Give it a route' : `Fill its ${many(left, 'spare hour')}`}</h3>${html}</section>`;
  if (!F.gate) return idle || left >= SPARE ? box(gateFull(p)) : '';
  if (!F.cities.size && !could.length) return idle ? box('<p class="mute">Nowhere new is within its range and your permits.</p>') + licenceNote(S) : '';
  const flown = could.length ? `<label class="field"><span>${F.cities.size ? 'Or add a route you already fly' : 'Add a route you already fly'}</span><select data-ch="addrot"><option value="">Choose…</option>${could.map(r => `<option value="${r.id}">${esc(city(r.b))} (up to ${Sim.room(S, p, r).n})</option>`).join('')}</select></label>` : '';
  if (!F.cities.size) return box(flown);
  return box(`<p class="mute">${F.list.length ? `New destinations it can reach${idle ? '' : ' and be back from in time'}.` : `${F.cities.size === 1 ? 'One new city fits' : `${num(F.cities.size)} new cities fit`}, but ${F.cities.size === 1 ? 'it doesn’t look' : 'none looks'} worth opening right now.`}</p>${fillRows(p, F, F.list.slice(0, 3))}${btn(F.list.length > 3 ? 'More on the map' : 'Choose on the map', 'fill', { id: p.id }, { cls: 'wide', icon: 'map' })}${flown}`);
}
// On the map: only the cities that fit stay bright
dockView.fill = (S, id) => {
  const p = Sim.planeById(S, id); if (!p) return null;
  const F = spareOf(S, p), idle = !p.rot.length, by = ui.view.fillby || 'gain', list = by === 'hours' ? [...F.list].sort((a, b) => Math.round(b.hours) - Math.round(a.hours) || b.gain - a.gain) : F.list, cap = ui.more.fills ? 40 : 8;
  let h = dockHead(idle ? 'Where to?' : `Fill ${many(Math.floor(F.hours), 'hour')}`, `${p.reg}, ${esc(TYPE[p.type].name)}, based in ${esc(city(p.base))}`);
  if (!idle) h += `<section><p class="line"><span>Hours used this week</span><b>${Math.round(Sim.hoursUsed(S, p))} of ${Sim.PLANE_HOURS}</b></p>${meter(Sim.hoursUsed(S, p) / Sim.PLANE_HOURS)}</section>`;
  if (!F.gate) return h + `<section>${gateFull(p)}</section>`;
  if (!F.cities.size) return h + `<section><p>${idle ? 'Nowhere new is within its range and your permits.' : 'No new city fits in the time left. Its week is as good as full.'}</p></section>${licenceNote(S)}`;
  return h + `<section><p>${F.list.length ? 'Pick one of these, or click any bright city on the globe.' : 'None of the cities it could reach looks worth opening right now. You can still click a bright one on the globe.'} ${F.cities.size === 1 ? 'One new city fits' : `${num(F.cities.size)} new cities fit`}${idle ? '' : ' in the time left'}.</p>${F.list.length > 1 ? seg('fillby', [['gain', 'Earns most'], ['hours', 'Fills most hours']], by) : ''}${fillRows(p, F, list.slice(0, cap))}${list.length > 8 && !ui.more.fills ? btn(`Show all ${list.length}`, 'more', { v: 'fills' }, { cls: 'text' }) : ''}</section>${licenceNote(S)}`;
};
act.fillby = d => { ui.view.fillby = d.v; };
act.fill = d => { const S = ui.S, p = Sim.planeById(S, +d.id), F = spareOf(S, p); ui.from = p.base; select({ kind: 'fill', id: p.id }); GameMap.fit([p.base, ...F.list.slice(0, 8).map(o => o.code)], 1.2, 5); };
act.terminal = d => { ui.view.hub = d.id; act.page({ v: 'hubs' }); };
// Why this aircraft can't add trips to a city, or nothing if it can
function cantFill(S, p, b) {
  if (b === p.base) return 'That’s where it’s based.'; if (barredFrom(S, p.base, b)) return `${lockLine(S, p.base, b)}.`;
  const old = Sim.findRoute(S, p.base, b), cur = old && p.rot.find(q => q.r === old.id), q = Sim.room(S, p, old || { id: -1, a: p.base, b }), cyc = Sim.cycleTime(S, TYPE[p.type], Sim.dist(p.base, b)), left = Sim.PLANE_HOURS - Sim.hoursUsed(S, p);
  if (Sim.whyNotFly(TYPE[p.type], p.base, b)) return q.why; if (cyc > left + 1e-6) return `One round trip to ${city(b)} takes ${hrs(cyc)}, and ${p.reg} has ${hrs(left)} left.`;
  return q.n > (cur ? cur.n : 0) ? '' : q.why || `${city(p.base)} terminal is full. Extend it in Hubs.`;
}
act.fillto = d => {
  const S = ui.S, p = Sim.planeById(S, +d.p); if (!p) return; const why = cantFill(S, p, d.b); if (why) { toast(esc(why), 'no'); return; }
  const o = spareOf(S, p).list.find(q => q.code === d.b); act.plan({ a: p.base, b: d.b, p: p.id, n: o ? o.n : 0 });
};

// ---------- a route ----------
dockView.route = (S, id) => {
  const r = Sim.routeById(S, id); if (!r) return null;
  const on = Sim.planesOn(S, id), as = Sim.assignsOf(S, id), f = as.length ? Sim.forecast(S, r, as) : null, riv = Sim.rivalsOn(S, r.a, r.b), wait = S.orders.filter(o => o.route === id);
  let h = dockHead(`${esc(city(r.a))} to ${esc(city(r.b))}`, `${codes(r.a, r.b)} · ${km(Sim.dist(r.a, r.b))} · since ${when(S, r.opened)}`, (Sim.grade(S, r) ? gradeTag(Sim.grade(S, r), 1) : '') + pin('route', id, `${city(r.a)} to ${city(r.b)}`));
  for (const c of [r.a, r.b]) { const e = S.events.find(q => q.city === c); if (e) h += eventNote(S, e, ` in ${esc(city(c))}`); }
  h += routeWorld(S, r).map(e => worldNote(S, e, [r.a, r.b])).join('');
  h += swapBox(S, r);
  if (r.last && r.last.flights) h += `<section><h3>Last week</h3><p class="big ${cls(r.last.profit)}">${money(r.last.profit, true)}</p>${bars(r.hist)}${facts([r.last.seats > 0 && ['Passengers', num(r.last.pax)], r.last.seats > 0 && ['Seats sold', pct(r.last.pax / r.last.seats)], ['Cargo', `${num(r.last.tonnes)} t`], ['Revenue', money(r.last.rev)], ['Flight costs', money(r.last.cost)], r.last.lease > 0 && ['Aircraft leases', money(r.last.lease)]])}</section>`;
  h += `<section><h3>Aircraft</h3>${on.length || wait.length ? `<ul class="list plain">${on.map(({ p, n }) => `<li><button type="button" class="link" data-do="plane" data-id="${p.id}"><b>${p.reg}</b><small>${sideTag(sideOf(TYPE[p.type], p.cfg))}${esc(TYPE[p.type].name)}</small></button><span class="rt">${pin('plane', p.id, p.reg)}${stepper('trips', { p: p.id, r: id }, n, Sim.room(S, p, r).n || n, 'trips')}</span></li>`).join('')}${wait.map(o => `<li><span><b>${esc(TYPE[o.type].name)}</b><small>arrives ${inDays(S, o.eta)}</small></span><span>${o.trips} trips</span></li>`).join('')}</ul><p class="mute">Round trips a week.</p>` : '<p class="mute">No aircraft fly this route yet, so it earns nothing.</p>'}${btn('Add aircraft', 'plan', { a: r.a, b: r.b }, { cls: on.length ? 'wide' : 'main wide', icon: 'plus' })}</section>`;
  if (f) {
    h += `<section><h3>Fares</h3>${fareRows(S, r.a, r.b, r.fare, f, 'fare')}${r.auto ? `<p class="mute">The revenue desk resets these every Monday.</p>` : ''}<div class="row">${btn('Set the best fares', 'bestfare', { id }, { icon: 'tags' })}${S.proj.revenue ? `<label class="check"><input type="checkbox" data-ch="autofare"${r.auto ? ' checked' : ''}><span>Automatic</span></label>` : ''}</div></section>`;
    h += forecastBox(f);
  }
  const sh = f ? f.share.y || f.share.c : 0, rivTot = Sim.sum(riv, o => o.q.freq);
  h += `<section><h3>Competition</h3>${riv.length ? `<ul class="list plain">${riv.map(({ v, q }) => `<li><span><i class="dot" style="background:${v.color}"></i>${esc(v.name)}<small>${v.style}</small></span><span>${q.freq} a week<small>fares ${q.fare === 1 ? 'average' : `${Math.round(Math.abs(q.fare - 1) * 100)}% ${q.fare > 1 ? 'above' : 'below'}`}</small></span></li>`).join('')}</ul>` : '<p class="mute">No big rival flies this route. Small local airlines carry whoever you don’t.</p>'}${f ? `<p class="line"><span>Your share of travellers</span><b>${pct(sh)}</b></p>${meter(sh)}` : ''}</section>`;
  h += `<section>${btn('Close this route', 'closeroute', { id }, { cls: 'wide quiet' })}</section>`;
  return h;
};
// Small profit history: columns above and below a zero line.
function bars(list) {
  if (!list || list.length < 2) return ''; const hi = Math.max(1, ...list), lo = Math.min(0, ...list), H = 44, z = H * hi / (hi - lo), w = Math.min(14, 340 / list.length);
  return `<svg class="bars" preserveAspectRatio="xMinYMid" viewBox="0 0 340 ${H}" height="${H}" role="img" aria-label="Weekly profit, last ${list.length} weeks">${list.map((v, i) => { const y = H * Math.abs(v) / (hi - lo); return `<rect class="${v < 0 ? 'neg' : ''}" x="${(i * w).toFixed(1)}" y="${(v < 0 ? z : z - y).toFixed(1)}" width="${(w - 2).toFixed(1)}" height="${Math.max(1, y).toFixed(1)}" data-tip="${money(v, true)}, ${i === list.length - 1 ? 'last week' : `${list.length - i} weeks ago`}"/>`; }).join('')}<path d="M0 ${z.toFixed(1)}H340"/></svg>`;
}
input.fare = (v, d) => { Sim.setFare(ui.S, ui.sel.id, d.c, +v); };
input.autofare = (v, d, el) => { Sim.routeById(ui.S, ui.sel.id).auto = el.checked; };
act.bestfare = d => { Sim.optimiseFares(ui.S, +d.id); };
act.trips = d => attempt(Sim.assign(ui.S, +d.p, +d.r, +d.v));
act.closeroute = d => { const r = Sim.routeById(ui.S, +d.id); confirmBox(`Close ${esc(city(r.a))} to ${esc(city(r.b))}?`, 'Its aircraft go idle at their hub until you give them another route. Opening the route again costs the launch fee again.', 'Close route', () => { attempt(Sim.closeRoute(ui.S, +d.id)); select(null, true); }, true); };

// ---------- one aircraft ----------
const AWAY = { inspect: 'Being inspected', repair: 'Having its engine replaced', charter: 'Out on charter', rescue: 'On a rescue mission' };
dockView.plane = (S, id) => {
  const p = Sim.planeById(S, id); if (!p) return null;
  const t = TYPE[p.type], age = Sim.planeAge(S, p), w = Sim.where(S, p), used = Sim.hoursUsed(S, p), work = p.check || p.due;
  let h = dockHead(p.reg, `${esc(full(t))} · based in ${esc(city(p.base))}`, pin('plane', id, p.reg)) + `<div class="hang">${planePic(t)}</div>`;
  h += `<section><p class="line"><span>${p.check ? `${AWAY[p.check.kind] || 'In the hangar'} until ${when(S, p.check.until)}` : w.a ? `Flying ${esc(city(w.a))} to ${esc(city(w.b))}` : `On the ground in ${esc(city(w.at))}`}</span>${w.a ? `<span>${hrs(Math.max(0, w.arr - S.t))} to go</span>` : ''}</p>${w.a ? meter(w.f) : ''}</section>`;
  h += `<section><h3>This week</h3>${p.rot.length ? weekStrip(S, p, true) : '<p class="mute">Nothing scheduled. An idle aircraft still costs money.</p>'}<p class="line"><span>${Math.round(used)} of ${Sim.PLANE_HOURS} hours used</span></p>${meter(used / Sim.PLANE_HOURS)}${destList(S, p)}`;
  h += '</section>' + spareBox(S, p);
  h += `<section><h3>Condition</h3><p class="line"><span>${pct(p.cond)}</span><span class="mute">${p.cond > 0.7 ? 'Good' : p.cond > 0.45 ? 'Due a check soon' : 'Overdue: delays and cancellations rise'}</span></p>${meter(p.cond, { cls: p.cond < 0.45 ? 'warn' : '' })}${btn(work ? 'Work already planned' : 'Send for a heavy check', 'check', { id }, { cls: 'wide', icon: 'wrench', note: work ? '' : `${money(Sim.checkCost(S, p))}, ${Sim.checkDays(S, p)} days`, off: !!work })}</section>`;
  h += `<section><h3>Cabin</h3>${t.seats ? `${p.cfg.box ? `<p>${sideTag('cargo')}Seats out, ${num(Sim.cargoOf(t, p.cfg), 1)} t of cargo</p>` : `<p>${cabin(p.cfg)}</p><p class="line"><span>Comfort</span><b>${Math.round(Sim.comfort(t, p.cfg))} of 100</b></p>`}${btn(p.cfg.box ? 'Put the seats back' : 'Take the seats out for cargo', 'swapcabin', { id }, { cls: 'wide', icon: 'refresh-cw', note: work ? '' : `${money(Sim.swapCost(t))}, ${Sim.SWAP_DAYS} days`, off: !!work || S.cash < Sim.swapCost(t) })}${btn('Change the cabin', 'refit', { id }, { cls: 'wide', icon: 'armchair', off: !!work })}` : `<p>Freighter, ${t.cargo} t of cargo.</p>`}</section>`;
  h += `<section><h3>Money</h3>${facts([['Last week', p.last ? signed(p.last.profit) : 'No full week yet', 'Income less flight costs and lease.'], ['Since it joined', signed(p.total)], ['Age', `${age.toFixed(1)} years`], p.own === 'lease' ? ['Lease', `${money(p.rate)} a week`] : ['Value', money(Sim.planeValue(S, p))]])}<div class="row">${p.own === 'lease' ? btn('Buy it', 'buyout', { id }, { note: money(Sim.buyoutPrice(S, p)), off: S.cash < Sim.buyoutPrice(S, p) }) + btn('Return it', 'dispose', { id }, { cls: 'quiet' }) : btn('Sell it', 'dispose', { id }, { cls: 'quiet', note: money(Sim.salePrice(S, p)) })}</div></section>`;
  return h;
};
input.addrot = (v, d, el) => { if (v) { const S = ui.S, p = Sim.planeById(S, ui.sel.id); attempt(Sim.assign(S, p.id, +v, 99)); el.value = ''; } };
act.follow = d => { act.page({ v: 'map' }); const w = Sim.where(ui.S, Sim.planeById(ui.S, +d.id)); GameMap.fit(w.a ? [w.a, w.b] : [w.at], 1, 4); };
act.check = d => attempt(Sim.sendCheck(ui.S, +d.id), 'Booked in for a heavy check.');
act.buyout = d => attempt(Sim.buyout(ui.S, +d.id), 'It’s yours. No more lease payments.');
act.dispose = d => { const S = ui.S, p = Sim.planeById(S, +d.id); confirmBox(p.own === 'lease' ? `Return ${p.reg}?` : `Sell ${p.reg}?`, p.own === 'lease' ? 'It leaves today. You get back as much of the deposit as its condition allows.' : `You get ${money(Sim.salePrice(S, p))}. Its flights stop today.`, p.own === 'lease' ? 'Return it' : 'Sell it', () => { const r = Sim.disposePlane(S, p.id); attempt(r, `${money(r.back)} received.`); select(null, true); }, true); };

// ---------- cabin designer, shared by the shop and refits ----------
function cabinEditor(t, cfg, name) {
  const presets = `<div class="chips">${Object.entries(Sim.PRESETS).map(([k, v]) => `<button type="button" data-do="${name}preset" data-v="${k}"${k === 'box' ? ` aria-pressed="${!!cfg.box}"` : ''}>${v.name}</button>`).join('')}</div>`;
  if (cfg.box) return `<p>${sideTag('cargo')}<b>Seats out.</b> Room for ${num(Sim.cargoOf(t, cfg), 1)} t of cargo, up from ${t.cargo} t.</p>${presets}<p class="mute">Pick any other cabin to bring the seats back.</p>`;
  const used = Sim.cfgUnits(cfg), room = k => Math.floor((t.seats - used + cfg[k] * Sim.UNIT[k]) / Sim.UNIT[k] + 1e-6);
  const w = k => (cfg[k] * Sim.UNIT[k] / t.seats * 100).toFixed(1);
  return `<div class="cabin" role="img" aria-label="${cabin(cfg)}"><i class="f" style="width:${w('f')}%"></i><i class="j" style="width:${w('j')}%"></i><i class="y" style="width:${w('y')}%"></i></div>` +
    ['f', 'j', 'y'].map(k => `<label class="sl"><span>${Sim.CLS[k].name}</span><b>${cfg[k]}</b>${slider(name, cfg[k], 0, Math.max(cfg[k], room(k)), 1, { data: { c: k }, label: `${Sim.CLS[k].name} seats` })}</label>`).join('') +
    `${presets}<p class="line"><span>Comfort</span><b>${Math.round(Sim.comfort(t, cfg))} of 100</b></p>${meter(Sim.comfort(t, cfg) / 100)}<p class="mute">Space you leave empty becomes legroom.</p>`;
}
act.refit = d => { const p = Sim.planeById(ui.S, +d.id); ui.refit = { id: p.id, cfg: { ...p.cfg } }; drawRefit(); };
function drawRefit() { const p = Sim.planeById(ui.S, ui.refit.id), t = TYPE[p.type], cost = Sim.refitCost(ui.refit.cfg, t), html = `<h2>New cabin for ${p.reg}</h2>${cabinEditor(t, ui.refit.cfg, 'refitc')}<div class="row end">${btn('Cancel', 'close')}${btn('Refit', 'refitgo', {}, { cls: 'main', note: `${money(cost)}, ${ui.refit.cfg.box ? Sim.SWAP_DAYS : 3} days`, off: ui.S.cash < cost || !Sim.cfgOk(t, ui.refit.cfg) })}</div>`; if ($('#dlg').open) morph($('#dlg'), html); else dialog(html); }
input.refitc = (v, d) => { ui.refit.cfg[d.c] = +v; drawRefit(); };
act.refitcpreset = d => { ui.refit.cfg = Sim.presetCfg(TYPE[Sim.planeById(ui.S, ui.refit.id).type], d.v); drawRefit(); };
act.refitgo = () => { closeDialog(); attempt(Sim.refit(ui.S, ui.refit.id, ui.refit.cfg), 'The new cabin goes in next time it’s home.'); };

// ---------- an aircraft type, from the shop ----------
dockView.type = (S, id) => {
  const t = TYPE[id], B = ui.buy, sale = Sim.onSale(S, t), lease = Sim.leasable(S, t), fresh = Sim.newBuild(S, t), L = lease && Sim.leaseTerms(S, t), hubs = Object.keys(S.hubs), used = S.used.filter(u => u.type === id);
  if (B.how === 'lease' && !lease) B.how = 'buy';
  const each = t.price * (1 - Sim.bulk(B.n)), cost = B.how === 'lease' ? (L ? L.deposit * B.n : 0) : each * B.n;
  let h = dockHead(esc(full(t)), Sim.CATS[t.cat]) + (ui.page === 'shop' ? '' : `<div class="hang">${planePic(t)}</div>`) + `<section><p>${esc(t.note)}</p>`;
  if (ui.page !== 'shop') h += facts([t.seats ? ['Seats', `up to ${t.seats}`] : null, ['Cargo', `${t.cargo} t`], ['Range', km(t.range)], ['Cruise speed', `${num(t.speed)} km/h`], ['Fuel', `${t.burn} kg per km`, t.seats ? `${(t.burn / t.seats * 1000).toFixed(1)} g per seat per km` : `${(t.burn / t.cargo * 1000).toFixed(0)} g per tonne per km`], ['Runway needed', `${num(t.rw)} m`], ['Length', `${t.art.L} m`], ['Built', t.to ? `${t.from} to ${t.to}` : `since ${t.from}`]]);
  h += '</section>';
  if (!sale) return h + `<p class="note">${icon('calendar-days')}<span>Enters service in ${t.from}. You can order it from then.</span></p>`;
  if (used.length) h += `<section><h3>On the used market</h3><ul class="list">${used.map(u => `<li><button type="button" data-do="used" data-id="${u.id}"><span><b>${Math.round(u.age)} years old</b><small>${pct(u.cond)} condition, ${cabin(u.cfg)}</small></span><span class="r"><b>${money(u.price)}</b></span></button></li>`).join('')}</ul></section>`;
  if (!lease && !fresh) return h + `<p class="note">${icon('info')}<span>Out of production and no longer leased. ${used.length ? '' : 'Watch the used market: new offers appear every week.'}</span></p>`;
  if (t.seats) h += `<section><h3>Cabin</h3>${cabinEditor(t, B.cfg, 'buyc')}</section>`;
  h += `<section><h3>Get one</h3>${seg('buyhow', [['lease', 'Lease', !lease], ['buy', 'Buy new', !fresh]], B.how)}`;
  h += B.how === 'lease' ? facts([['Weekly payment', money(L.rate)], ['Deposit', money(L.deposit), 'Refundable. It shrinks as your credit rating improves.'], ['Arrives', 'today'], L.age ? ['Age', `${L.age} years`] : null])
    : facts([['Price', `${money(each)}${Sim.bulk(B.n) ? ` (${Math.round(Sim.bulk(B.n) * 100)}% off)` : ''}`, 'Order 3 or more for a discount: 4%, then 7% from five and 12% from ten.'], ['First delivery', `in ${Sim.leadDays(t)} days`]]);
  h += `${hubs.length > 1 ? `<label class="field"><span>Based in</span><select data-ch="buybase">${hubs.map(c => `<option value="${c}"${c === B.base ? ' selected' : ''}>${esc(city(c))}</option>`).join('')}</select></label>` : ''}<p class="line"><span>How many</span>${stepper('buyn', {}, B.n, 30, 'aircraft').replace(/data-v="0"/, 'data-v="1" disabled')}</p></section>`;
  return h + `<footer><p class="line"><span>To pay now</span><b>${money(cost)}</b></p>${btn(B.how === 'lease' ? `Lease ${B.n > 1 ? B.n + ' aircraft' : ''}` : `Order ${B.n > 1 ? B.n + ' aircraft' : ''}`, 'buygo', { id }, { cls: 'main wide', off: S.cash < cost || !Sim.cfgOk(t, B.cfg) })}</footer>`;
};
input.buyc = (v, d) => { ui.buy.cfg = { ...ui.buy.cfg, [d.c]: +v }; };
input.buybase = v => { ui.buy.base = v; };
act.buycpreset = d => { ui.buy.cfg = Sim.presetCfg(TYPE[ui.sel.id], d.v); };
act.buyhow = d => { ui.buy.how = d.v; }; act.buyn = d => { ui.buy.n = Math.max(1, +d.v); };
act.buygo = d => { const B = ui.buy, o = Sim.acquire(ui.S, { type: d.id, cfg: B.cfg, how: B.how, base: B.base, n: B.n }); if (attempt(o)) { Sound.pay(); Fx.confetti($('#dock .btn.main'), 45); if (o.planes) select({ kind: 'plane', id: o.planes[0].id }, true); } };
act.used = d => { const S = ui.S, u = S.used.find(q => q.id === +d.id); if (!u) return; const t = TYPE[u.type]; confirmBox(`Buy this ${esc(t.name)}?`, `${Math.round(u.age)} years old, ${pct(u.cond)} condition, ${cabin(u.cfg).toLowerCase()}. It costs ${money(u.price)} and arrives in ${esc(city(ui.from && S.hubs[ui.from] ? ui.from : S.home))} today.`, 'Buy it', () => { const o = Sim.buyUsed(S, u.id, ui.from && S.hubs[ui.from] ? ui.from : S.home); if (attempt(o)) { Sound.pay(); Fx.confetti(null, 45); select({ kind: 'plane', id: o.plane.id }, true); } }); };
