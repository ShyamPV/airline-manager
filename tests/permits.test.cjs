// node --test tests/permits.test.cjs : licences, regions and traffic rights
const test = require('node:test'), assert = require('node:assert/strict');
const Sim = require('../js/sim.js'), P = Sim.permits, CONTENT = require('../js/content.js');
const LIV = { p: '#0b5563', a: '#ff9a3d', body: 'sweep', tail: 'solid' };
const fresh = (o = {}) => Sim.newGame({ name: 'Test Air', code: 'TA', livery: LIV, home: 'AKL', diff: 'normal', seed: 7, ...o });
const fly = (S, a, b, type = 'at72', n = 99) => { const r = Sim.openRoute(S, a, b); assert.ok(r.ok, r.why); const p = Sim.acquire(S, { type, cfg: Sim.defaultCfg(Sim.TYPE[type]), how: 'lease', base: a, n: 1 }); assert.ok(p.ok, p.why); const g = Sim.assign(S, p.planes[0].id, r.route.id, n); assert.ok(g.ok, g.why); Sim.optimiseFares(S, r.route.id); return r.route; };
// Makes an airline look as if it had done everything the inspectors ask for
const veteran = S => { Object.assign(S, { lvl: 45, streak: 99, rep: 95, cash: 1e12 }); S.stats.flights = 1e6; S.stats.tonnes = 1e6; S.hist = Array.from({ length: 80 }, (_, i) => { const w = JSON.parse(JSON.stringify(S.wk)); w.rev.y = 5e9; return { ...w, t: i * 168, flights: 1000, late: 10, cancelled: 0, pax: 1e6, seats: 1.1e6, cash: 0, debt: 0, rep: 95, value: 0 }; }); Sim.dirty(S); };

test('a new airline is domestic: its own country, short flights, nothing else', () => {
  const S = fresh(); assert.deepEqual(S.rights.open, ['NZ']); assert.deepEqual(S.rights.regions, []); assert.equal(P.reach(S), 1500);
  assert.ok(Sim.openRoute(S, 'AKL', 'WLG').ok); for (const c of ['SYD', 'NAN', 'LHR']) assert.equal(Sim.openRoute(S, 'AKL', c).ok, false, c);
  assert.equal(Sim.openHub(S, 'SYD').ok, false); assert.equal(P.buy(S, 'AU').ok, false); assert.equal(P.apply(S).ok, false); assert.equal(P.openRegion(S, 'EU').ok, false); assert.equal(S.rights.open.length, 1);
  const U = fresh({ home: 'JFK' }); assert.match(Sim.openRoute(U, 'JFK', 'LAX').why, /1,500 km/); assert.ok(Sim.openRoute(U, 'JFK', 'ORD').ok);
});
test('every step on the way to a far city is named, in order', () => {
  const S = fresh(); assert.deepEqual(P.steps(S, 'AKL', 'HND').map(q => [q.kind, q.id]), [['region', 'EA'], ['land', 'JP'], ['licence', 4]]); assert.deepEqual(P.steps(S, 'AKL', 'CHC'), []);
  for (const q of P.steps(S, 'AKL', 'HND')) assert.ok(P.say(S, q).length > 20);
});
test('every city in the world can be a home, with somewhere to go', () => {
  for (const a of Sim.AIRPORTS) { const s = P.start(a.code); assert.ok(s.cities >= 5, `${a.city}: ${s.cities}`); assert.ok(s.open[0] === a.iso && s.open.length <= 6 && s.km >= 1500 && s.km <= 4000, `${a.city} ${JSON.stringify(s)}`); }
  assert.ok(Sim.AIRPORTS.filter(a => P.start(a.code).open.length === 1).length > 500, 'most airlines start with their own country only');
  for (const h of ['SIN', 'NAN', 'DOH', 'PER', 'KEF', 'MRU']) { const S = fresh({ home: h }), l = Sim.adviseRoutes(S, h, 8, S.cash); assert.ok(l.length, `${h} has a route that pays`); for (const o of l) assert.ok(Sim.canOpen(S, h, o.code).ok, o.code); }
});
test('advice, contracts, bonuses and rushes stay inside your permits', () => {
  const S = fresh({ home: 'MEL', seed: 3 }); for (const c of ['SYD', 'ADL', 'HBA', 'CBR']) fly(S, 'MEL', c, 'e195', 14); S.cash = 1e8; const seen = { open: 0, haul: 0, invite: 0, rush: 0 }, ids = new Set();
  for (let w = 0; w < 40; w++) { Sim.step(S, 168); S.cash = Math.max(S.cash, 5e7);
    for (const z of S.quests) { if (z.city && !ids.has(z.id)) { ids.add(z.id); seen[z.kind] = (seen[z.kind] || 0) + 1; assert.ok(P.has(S, z.city) && Sim.dist('MEL', z.city) <= P.reach(S), `${z.kind} ${z.city}`); } }
    for (const i of S.invites) { seen.invite++; assert.ok(P.may(S, i.hub, i.city), i.city); } for (const e of S.events) if (e.cargo) { seen.rush++; assert.ok(P.has(S, e.city), e.city); }
    S.quests = S.quests.filter(z => !z.done); }
  assert.ok(seen.open && seen.invite && seen.rush, JSON.stringify(seen)); for (const o of Sim.idealTypes(S, 'MEL')) assert.ok(P.may(S, 'MEL', o.code), o.code);
});
test('a licence takes the right record, money and time, then opens the home region', () => {
  const S = fresh(); fly(S, 'AKL', 'CHC', 'a20n'); S.cash = 1e8; assert.equal(P.canApply(S), false); veteran(S); assert.ok(P.canApply(S)); S.cash = 1; assert.match(P.apply(S).why, /cash/);
  S.cash = 1e8; assert.ok(P.apply(S).ok); assert.equal(Math.round(1e8 - S.cash), P.LICENCES[1].cost); assert.equal(P.apply(S).ok, false, 'one at a time'); assert.equal(S.rights.lic, 1); Sim.step(S, 24 * 5); assert.equal(S.rights.lic, 1);
  Sim.step(S, 24 * 4); assert.equal(S.rights.lic, 2); assert.equal(P.reach(S), 3500); assert.deepEqual(S.rights.regions, ['OC']); assert.equal(P.has(S, 'SYD'), false, 'the region is open but its countries still have to be paid for');
  const cost = P.price(S, 'AU'), cash = S.cash, r = P.buy(S, 'AU'); assert.ok(r.ok, r.why); assert.equal(Math.round(cash - S.cash), cost); assert.equal(P.buy(S, 'AU').ok, false); assert.ok(Sim.openRoute(S, 'AKL', 'SYD').ok); assert.equal(Sim.openRoute(S, 'AKL', 'NAN').ok, false); assert.equal(Sim.openRoute(S, 'AKL', 'PER').ok, false, 'too far for this licence'); assert.ok(Sim.openHub(S, 'SYD').ok);
});
test('the ladder goes all the way up', () => {
  const S = fresh(); fly(S, 'AKL', 'CHC', 'a20n'); veteran(S); S.hubs.WLG = { gates: 1, lounge: 0, hangar: 0, cargo: 0 }; S.hubs.CHC = { gates: 1, lounge: 0, hangar: 0, cargo: 0 };
  while (S.planes.length < 40) Sim.acquire(S, { type: 'at72', cfg: Sim.defaultCfg(Sim.TYPE.at72), how: 'lease', base: 'AKL', n: 1 });
  for (let i = 2; i <= 5; i++) { S.hist.forEach(w => { w.late = 10; w.flights = 1000; }); S.rep = 95; S.lvl = 45; const a = P.apply(S); assert.ok(a.ok, `${i}: ${a.why}`); Sim.step(S, 24 * 29); assert.equal(S.rights.lic, i); }
  assert.equal(P.reach(S), Infinity); assert.equal(P.apply(S).ok, false); assert.equal(Sim.load(Sim.save(S)).rights.lic, 5); assert.ok(P.reach(Sim.load(Sim.save(S))) > 20000);
});
test('regions want more each time, and something of their own', () => {
  const S = fresh(); veteran(S); assert.equal(P.canOpen(S, 'SE'), false, 'not before the first licence'); S.rights.lic = 2; S.rights.regions = ['OC']; S.routes = [];
  const first = P.regionChecks(S, 'SE'); assert.ok(P.canOpen(S, 'SE')); assert.ok(P.openRegion(S, 'SE').ok); assert.equal(P.openRegion(S, 'SE').ok, false); const next = P.regionChecks(S, 'AF');
  for (const k of ['lvl', 'value']) assert.ok(next.find(q => q.kind === k).need > first.find(q => q.kind === k).need, k); assert.equal(P.lands(S).has('SG'), false);
  assert.equal(new Set(Object.values(P.REGIONS).map(r => r.ask[0])).size, 9, 'no two regions ask for the same thing'); S.lvl = 10; assert.equal(P.canOpen(S, 'AF'), false);
  for (const r in P.REGIONS) for (const q of P.regionChecks(S, r)) assert.ok(q.text && Number.isFinite(q.at) && q.need > 0 && q.of, r + q.kind);
});
test('country prices follow the size of the market and creep up', () => {
  const S = fresh(), p = i => P.price(S, i); assert.ok(p('AU') > p('FJ') * 5 && p('US') > p('JP') && p('WS') < 1e6); assert.ok(p('AU') < 15e6, 'the first big step is within reach'); const was = p('FR'); S.rights.bought = 20; assert.ok(p('FR') > was * 1.5); S.proj.gov = 3; assert.ok(p('FR') < was * 1.5); assert.ok(P.wait(S, 3) < P.LICENCES[2].days);
  for (const L of Object.values(P.LAND)) assert.ok(P.price(S, L.iso) > 1e5, L.name);
});
test('a government sometimes makes an offer', () => {
  const S = fresh(), A = Sim.live.ASKS.treaty; assert.equal(A.can(S), null, 'not before a region is open'); S.rights.lic = 2; S.rights.regions.push('OC'); S.cash = 1e8; const d = A.can(S); assert.ok(d); S.ask = { id: 1, kind: 'treaty', d, until: S.t + 99 }; assert.equal(Sim.question(S).opts.length, 3);
  const c = S.cash, full = P.price(S, d.iso); assert.ok(Sim.answer(S, 0).ok); assert.ok(P.lands(S).has(d.iso)); assert.ok(c - S.cash < full * 0.6 && c - S.cash > full * 0.4, 'nearly half price, paid once'); assert.equal(S.wk.cost.staff, 0);
});
test('a sandbox has every permit and no permit medals', () => {
  const S = fresh({ diff: 'free' }); assert.equal(P.lands(S).size, Object.keys(P.LAND).length); assert.ok(Sim.openRoute(S, 'AKL', 'LHR').ok); assert.equal(P.ready(S), 0); assert.ok(Sim.medals(S).length < CONTENT.GOALS.length); assert.ok(!Sim.medals(S).some(g => /^(lic|rights)/.test(g.id))); assert.equal(Sim.medals(fresh()).length, CONTENT.GOALS.length);
});
test('an airline from before permits keeps everywhere it has been', () => {
  const S = fresh({ diff: 'free', home: 'HKG' }); for (const [c, t] of [['BKK', 'a20n'], ['SIN', 'a20n'], ['LHR', 'b789'], ['SYD', 'b789']]) fly(S, 'HKG', c, t); Sim.step(S, 400); const o = JSON.parse(Sim.save(S)); delete o.rights; o.diff = { ...Sim.DIFF.normal };
  o.quests.push({ id: 9001, kind: 'open', city: 'GIG', need: 1, have: 0, until: 1e6, cash: 1, text: 'x', done: false }); o.invites.push({ city: 'GIG', hub: 'HKG', bonus: 1, until: 1e6 });
  const T = Sim.load(JSON.stringify(o)); for (const i of ['HK', 'TH', 'SG', 'GB', 'AU']) assert.ok(P.lands(T).has(i), i); assert.ok(!P.lands(T).has('BR')); assert.equal(T.rights.lic, 4); assert.ok(P.reach(T) >= Sim.dist('HKG', 'LHR')); for (const r of ['EA', 'SE', 'EU', 'OC']) assert.ok(T.rights.regions.includes(r)); assert.ok(!T.rights.regions.includes('NA'));
  assert.ok(!T.quests.some(z => z.city === 'GIG') && !T.invites.some(i => i.city === 'GIG')); assert.ok(T.done.includes('abroad') && T.done.includes('lic2')); assert.ok(T.news.some(n => /licences and traffic rights/.test(n.text))); const n = T.routes.length; Sim.step(T, 24 * 40); assert.equal(T.routes.length, n);
  const free = JSON.parse(Sim.save(S)); delete free.rights; assert.ok(Sim.load(JSON.stringify(free)).rights.free, 'a sandbox stays open');
  const home = fresh(); fly(home, 'AKL', 'CHC', 'a20n'); const h = JSON.parse(Sim.save(home)); delete h.rights; assert.equal(Sim.load(JSON.stringify(h)).rights.lic, 1);
});
