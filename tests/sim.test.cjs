// node --test tests/sim.test.cjs
const test = require('node:test'), assert = require('node:assert/strict');
const Sim = require('../js/sim.js');
const LIV = { p: '#0b5563', a: '#ff9a3d', body: 'sweep', tail: 'solid' };
// With every permit, so these tests can fly anywhere. The permits have tests of their own in permits.test.cjs.
const fresh = (o = {}) => { const S = Sim.newGame({ name: 'Test Air', code: 'TA', livery: LIV, home: 'AKL', diff: 'normal', seed: 7, ...o }); S.rights = Sim.permits.everything(); return S; };
const start = (S, to, type, n = 99) => { const r = Sim.openRoute(S, S.home, to); assert.ok(r.ok, r.why); const a = Sim.acquire(S, { type, cfg: Sim.defaultCfg(Sim.TYPE[type]), how: 'lease', base: S.home, n: 1 }); assert.ok(a.ok, a.why); const g = Sim.assign(S, a.planes[0].id, r.route.id, n); assert.ok(g.ok, g.why); return { r: r.route, p: a.planes[0] }; };

test('airports and aircraft are complete and sane', () => {
  assert.equal(new Set(Sim.AIRPORTS.map(a => a.code)).size, Sim.AIRPORTS.length); assert.ok(Sim.AIRPORTS.length >= 300);
  for (const a of Sim.AIRPORTS) assert.ok(a.lat > -60 && a.lat < 80 && Math.abs(a.lon) <= 180 && a.rw > 900 && a.pax > 0 && a.city && a.country, a.code);
  assert.equal(new Set(Sim.TYPES.map(t => t.id)).size, 90);
  for (const t of Sim.TYPES) { assert.ok(t.range > 500 && t.speed > 200 && t.burn > 0 && t.price > 0 && t.rw > 400 && t.art.L > 8, t.id); assert.ok(t.seats || t.cargo, t.id); assert.ok(Sim.cfgOk(t, Sim.defaultCfg(t)), t.id); }
});
test('distances match the real world', () => {
  for (const [a, b, km] of [['AKL', 'SYD', 2160], ['LHR', 'JFK', 5540], ['SIN', 'JFK', 15340], ['DXB', 'LAX', 13420]]) assert.ok(Math.abs(Sim.dist(a, b) - km) < 40, `${a}-${b} ${Sim.dist(a, b)}`);
});
test('a route with an aircraft earns money and the accounts add up', () => {
  const S = fresh(); start(S, 'SYD', 'a20n');
  for (let w = 0; w < 8; w++) {
    const cash = S.cash, n = S.hist.length, had = S.wk.prize; Sim.step(S, 168); const h = S.hist[S.hist.length - 1]; assert.equal(S.hist.length, n + 1);
    const goals = h.prize + S.wk.prize - had;
    if (w > 0) assert.ok(Math.abs(S.cash - cash - Sim.profitOf(h) + h.invest - goals) < 6e4, `week ${w}: cash ${Math.round(S.cash - cash)}, profit ${Math.round(Sim.profitOf(h))}, invest ${Math.round(h.invest)}, goals ${goals}`);
  }
  assert.ok(S.stats.pax > 15000); assert.ok(Sim.profitOf(S.hist[S.hist.length - 1]) > 0);
});
test('small steps and big steps give the same airline', () => {
  const A = fresh(), B = fresh(); start(A, 'SYD', 'a20n'); start(B, 'SYD', 'a20n');
  for (let i = 0; i < 336 * 4; i++) Sim.step(A, 0.25); Sim.step(B, 336);
  assert.ok(Math.abs(A.cash - B.cash) < A.cash * 0.001, `${A.cash} ${B.cash}`); assert.equal(A.stats.flights, B.stats.flights);
});
test('range, runways, hubs and terminals set limits', () => {
  const S = fresh({ diff: 'free' }), no = (t, a, b) => !!Sim.whyNotFly(Sim.TYPE[t], a, b);
  assert.ok(no('at72', 'AKL', 'LAX')); assert.ok(!no('b789', 'AKL', 'LAX')); assert.ok(no('a388', 'AKL', 'ZQN'));
  assert.equal(Sim.openRoute(S, 'SYD', 'LAX').ok, false); assert.equal(Sim.openRoute(S, 'AKL', 'AKL').ok, false);
  const r = Sim.openRoute(S, 'AKL', 'SYD'); assert.ok(r.ok); assert.equal(Sim.openRoute(S, 'AKL', 'SYD').ok, false);
  const got = Sim.acquire(S, { type: 'a20n', cfg: Sim.defaultCfg(Sim.TYPE.a20n), how: 'lease', base: 'AKL', n: 8 }); assert.ok(got.ok, got.why);
  for (const p of got.planes) Sim.assign(S, p.id, r.route.id, 99);
  assert.ok(Sim.departures(S, 'AKL') <= Sim.gateCap(S, 'AKL')); assert.ok(Sim.upgradeHub(S, 'AKL', 'gates').ok); assert.equal(Sim.gateCap(S, 'AKL'), Sim.GATES[2]);
});
test('no aircraft is given more than a week of flying', () => {
  const S = fresh({ diff: 'free' }), { p } = start(S, 'SYD', 'a20n'); const r2 = Sim.openRoute(S, 'AKL', 'MEL').route; Sim.assign(S, p.id, r2.id, 50);
  assert.ok(Sim.hoursUsed(S, p) <= Sim.PLANE_HOURS + 0.01);
  const c = Sim.cycles(S, p).sort((a, b) => a.dep - b.dep); for (let i = 1; i < c.length; i++) assert.ok(c[i].dep >= c[i - 1].dep + 2 * c[i - 1].bt + c[i - 1].tt - 0.01);
});
test('new aircraft arrive later and start on their route by themselves', () => {
  const S = fresh({ diff: 'free' }), r = Sim.openRoute(S, 'AKL', 'SYD').route, t = Sim.TYPE.a21n;
  const o = Sim.acquire(S, { type: 'a21n', cfg: Sim.defaultCfg(t), how: 'buy', base: 'AKL', n: 2, route: r.id, trips: 10 }); assert.ok(o.ok, o.why); assert.equal(S.planes.length, 0); assert.equal(S.orders.length, 2);
  Sim.step(S, (Sim.leadDays(t) + 120) * 24); assert.equal(S.orders.length, 0); assert.equal(S.planes.length, 2); assert.equal(Sim.planesOn(S, r.id).length, 2); assert.ok(S.planes.every(p => p.own === 'owned' && p.rot[0].n === 10));
});
test('higher fares mean emptier seats', () => {
  const S = fresh(), { r } = start(S, 'SYD', 'a20n'), lf = f => Sim.forecast(S, { ...r, fare: { y: f, j: f, f, c: f } }, Sim.assignsOf(S, r.id)).lf.y;
  assert.ok(lf(0.7) >= lf(1)); assert.ok(lf(1) > lf(1.5)); assert.ok(lf(1.5) > lf(2));
  const best = Sim.bestFares(S, r, Sim.assignsOf(S, r.id)), p = f => Sim.forecast(S, { ...r, fare: f }, Sim.assignsOf(S, r.id)).profit; assert.ok(p(best) >= p({ y: 1, j: 1, f: 1, c: 1 }) - 1);
});
test('loans, selling, returning, refits and checks work', () => {
  const S = fresh({ diff: 'easy' }), { p, r } = start(S, 'SYD', 'a20n'); const c0 = S.cash, l = Sim.borrow(S, 5e6, 5); assert.ok(l.ok, l.why); assert.equal(Math.round(S.cash - c0), 5e6); assert.ok(Sim.repay(S, S.loans[0].id).ok); assert.equal(S.loans.length, 0);
  assert.ok(Sim.refit(S, p.id, Sim.presetCfg(Sim.TYPE.a20n, 'dense')).ok); Sim.step(S, 24 * 9); assert.equal(p.cfg.j, 0);
  assert.ok(Sim.sendCheck(S, p.id).ok); Sim.step(S, 24 * 12); assert.ok(p.cond > 0.9, String(p.cond));
  const back = Sim.disposePlane(S, p.id); assert.ok(back.ok && back.back > 0); assert.equal(S.planes.length, 0); assert.ok(Sim.closeRoute(S, r.id).ok); assert.equal(S.routes.length, 0);
});
test('a save loads back exactly and carries on the same way, and rubbish is refused', () => {
  const S = fresh(); start(S, 'SYD', 'a20n'); Sim.step(S, 300); const T = Sim.load(Sim.save(S)); assert.equal(Sim.save(T), Sim.save(S)); Sim.dirty(S); Sim.step(S, 400); Sim.step(T, 400); assert.equal(Sim.save(T), Sim.save(S));
  for (const bad of ['', 'hello', '{}', '{"v":1}', 'null', '[]']) assert.throws(() => Sim.load(bad));
});
test('levels, perks and contracts pay out', () => {
  const S = fresh(), { r } = start(S, 'SYD', 'a20n'); for (let i = 0; i < 26 && !S.quests.some(z => z.done); i++) Sim.step(S, 168);
  assert.ok(S.lvl > 1 && S.perkPts === S.lvl - 1); const offer = Sim.perkOffer(S); assert.equal(new Set(offer).size, 3); assert.equal(Sim.pickPerk(S, 'nope').ok, false); assert.ok(Sim.pickPerk(S, offer[0]).ok); assert.equal(S.perks[offer[0]], 1);
  const z = S.quests.find(q => q.done); assert.ok(z, 'a contract gets finished'); const cash = S.cash, un = S.quests.find(q => !q.done); if (un) assert.equal(Sim.claim(S, un.id).ok, false); const c = Sim.claim(S, z.id); assert.ok(c.ok); assert.ok(S.cash >= cash + z.cash); assert.equal(Sim.claim(S, z.id).ok, false);
  assert.ok('SABCD'.includes(Sim.grade(S, r)));
});
test('every perk does what it says', () => {
  const S = fresh(), { r } = start(S, 'SYD', 'a20n'), t = Sim.TYPE.a20n, f = () => Sim.forecast(S, r, Sim.assignsOf(S, r.id)), look = { fuel: () => -f().cost.fuel / f().pax, crew: () => -f().cost.crew, fees: () => -f().cost.airport / f().pax, care: () => -f().cost.maint, buzz: () => f().demand.y, lease: () => -Sim.leaseTerms(S, t).rate, turn: () => -Sim.cycleTime(S, t, 2000), cargo: () => f().demand.c, build: () => -Sim.hubCost(S, 'SYD') };
  for (const id in look) { const a = look[id](); S.perks = { [id]: 3 }; Sim.dirty(S); assert.ok(look[id]() > a, id); S.perks = {}; Sim.dirty(S); }
});
test('a save from before levels still opens', () => {
  const S = fresh(); start(S, 'SYD', 'a20n'); Sim.step(S, 168 * 6); const old = JSON.parse(Sim.save(S)); for (const k of ['xp', 'lvl', 'perks', 'perkPts', 'perkOffer', 'quests', 'questAt', 'flown', 'streak', 'best']) delete old[k]; delete old.wk.prize;
  const T = Sim.load(JSON.stringify(old)); assert.ok(T.lvl > 1 && T.flown.includes('a20n')); Sim.step(T, 400); assert.ok(T.cash > 0);
});
test('an airline that never earns closes in the end', () => {
  const S = fresh({ diff: 'hard' }), a = Sim.acquire(S, { type: 'a20n', cfg: Sim.defaultCfg(Sim.TYPE.a20n), how: 'lease', base: 'AKL', n: 1 }); assert.ok(a.ok, a.why);
  for (let w = 0; w < 150 && !S.over; w++) Sim.step(S, 168); assert.ok(S.over);
});

test('the automatic fares are the best ones there are', () => {
  const S = Sim.newGame({ name: 'Hub', code: 'HB', livery: { p: '#000000', a: '#ffffff' }, home: 'LHR', diff: 'free', seed: 4 });
  S.aware.LHR = 0.8; Sim.upgradeHub(S, 'LHR', 'gates');
  for (const [c, id] of [['JFK', 'b789'], ['LAX', 'a359'], ['CDG', 'a20n'], ['FCO', 'a21n'], ['DXB', 'b789'], ['SIN', 'a359']]) {
    S.aware[c] = 0.6; const o = Sim.openRoute(S, 'LHR', c); assert.ok(o.ok, o.why);
    const cfg = Sim.presetCfg(Sim.TYPE[id], 'three'), a = Sim.acquire(S, { type: id, cfg, how: 'lease', base: 'LHR' }); assert.ok(a.ok, a.why); Sim.assign(S, a.planes[0].id, o.route.id, 4);
  }
  const check = (r, as) => {
    const auto = Sim.bestFares(S, r, as), profit = f => Sim.forecast(S, { ...r, fare: f }, as).profit, top = { ...auto };
    for (const k of Sim.K) { let m = -Infinity; for (let q = 50; q <= 200; q++) { const v = profit({ ...auto, [k]: q / 100 }); if (v > m) { m = v; top[k] = q / 100; } } }
    assert.ok(profit(auto) >= profit(top) - 1, `${r.a}-${r.b}: ${JSON.stringify(auto)} makes ${Math.round(profit(auto))}, ${JSON.stringify(top)} makes ${Math.round(profit(top))}`);
  };
  for (const service of [0, 3, 5]) { S.policy.service = service; Sim.dirty(S); for (const r of S.routes) { assert.ok(Sim.perfOf(S, r.id).conn > 0, 'people change planes here'); check(r, Sim.assignsOf(S, r.id)); } }
  const sst = Sim.TYPES.find(t => t.cat === 'sst'); check(Sim.findRoute(S, 'LHR', 'JFK'), [{ type: sst, cfg: Sim.defaultCfg(sst), n: 3, rate: 0 }]);
});

// ---------- passengers and cargo ----------
const cargoCo = () => { const S = fresh({ home: 'HKG', diff: 'free' }); S.hubs.HKG.gates = 5; Sim.dirty(S); return S; };
const rush = (S, city, cargo) => { S.events.push({ city, id: 'port', label: 'Port strike', mult: 0, cargo, closed: false, until: S.t + 24 * 60, end: '' }); Sim.dirty(S); };
test('booms and rushes lift cargo and leave passengers alone, and the other way round', () => {
  const S = cargoCo(); start(S, 'CGN', 'a339'); const r = S.routes[0], now = () => Sim.forecast(S, r, Sim.assignsOf(S, r.id)), a = now();
  rush(S, 'CGN', 1.75); const b = now(); assert.ok(b.rev.c > a.rev.c * 1.6, 'a rush pays'); assert.equal(Math.round(b.rev.y), Math.round(a.rev.y)); S.events = []; Sim.dirty(S);
  S.frt.mult = 1.3; Sim.dirty(S); const c = now(); assert.ok(c.rev.c > a.rev.c * 1.25 && c.rev.c < a.rev.c * 1.6); assert.equal(Math.round(c.rev.j), Math.round(a.rev.j)); S.frt.mult = 1;
  S.events.push({ city: 'CGN', id: 'games', label: 'Games', mult: 1.6, closed: false, until: S.t + 500, end: '' }); Sim.dirty(S); const d = now(); assert.ok(d.demand.y > a.demand.y * 1.15); assert.equal(Math.round(d.demand.c), Math.round(a.demand.c));
});
test('seats come out for cargo and go back in as they were', () => {
  const S = cargoCo(); start(S, 'CGN', 'a339'); const p = S.planes[0], t = Sim.TYPE.a339, was = { ...p.cfg }, cash = S.cash, cost = Sim.swapCost(t);
  assert.ok(cost > 0 && cost < Sim.refitCost(Sim.defaultCfg(t), t), 'cheaper than a new cabin'); assert.ok(Sim.swapCabin(S, p.id).ok); assert.equal(Math.round(cash - S.cash), cost); assert.ok(!Sim.swapCabin(S, p.id).ok, 'one job at a time');
  assert.ok(Sim.mainDeck(t, p.cfg) && Sim.cargoOf(t, p.cfg) > t.cargo * 2); Sim.optimiseFares(S, S.routes[0].id); Sim.step(S, 24 * 7); const before = { ...S.stats }; Sim.step(S, 24 * 14);
  assert.equal(S.stats.pax, before.pax, 'nobody flies without a seat'); assert.ok(S.stats.tonnes > before.tonnes + 100); assert.ok(!p.due && !p.check);
  assert.ok(Sim.swapCabin(S, p.id).ok); assert.deepEqual(p.cfg, was); start(S, 'ANC', 'b77f'); assert.ok(!Sim.swapCabin(S, S.planes[1].id).ok, 'freighters have no seats');
});
test('the switch advice is right, and following it pays', () => {
  const S = cargoCo(); start(S, 'CGN', 'a339'); start(S, 'BKK', 'a20n'); for (const r of S.routes) Sim.optimiseFares(S, r.id);
  const [r, q] = S.routes, f = z => Sim.forecast(S, z, Sim.assignsOf(S, z.id)).profit; assert.ok(Sim.swapGain(S, q.id).gain < 0, 'a busy holiday route keeps its seats');
  rush(S, 'CGN', 1.75); const g = Sim.swapGain(S, r.id), old = f(r); assert.equal(g.to, 'cargo'); assert.ok(g.gain > 1e5); assert.ok(Sim.swapRoute(S, r.id).ok);
  assert.ok(Math.abs(f(r) - g.then) < 1 && f(r) > old + 1e5, 'the forecast was kept'); assert.equal(Sim.swapGain(S, r.id).to, 'pax'); assert.ok(Sim.swapGain(S, r.id).gain < 0, 'and it doesn’t ask to switch straight back');
});
test('the automatic cargo fare is the best one, in a rush too', () => {
  const S = cargoCo(); start(S, 'ANC', 'b77f'); start(S, 'CGN', 'a339'); S.planes[1].cfg = Sim.presetCfg(Sim.TYPE.a339, 'box'); Sim.dirty(S);
  for (const boost of [0, 1.75]) { if (boost) { rush(S, 'ANC', boost); rush(S, 'CGN', boost); } for (const r of S.routes) { const as = Sim.assignsOf(S, r.id), at = c => Sim.forecast(S, { ...r, fare: { ...r.fare, c } }, as).profit, auto = at(Sim.bestFares(S, r, as).c); for (let v = 0.5; v <= 2; v += 0.01) assert.ok(at(v) <= auto + 1); } }
});
test('cargo is worth it on some routes in normal times and on most in a rush', () => {
  let steady = 0, hot = 0, all = 0;
  for (const home of ['LHR', 'HKG', 'ORD', 'GRU', 'SIN']) { const S = fresh({ home, diff: 'free' }); S.hubs[home].gates = 5; Sim.dirty(S);
    for (const a of Sim.AIRPORTS.filter((a, i) => a.code !== home && a.cargo >= 2 && i % 13 === 0)) { const n = Sim.pays(S, home, a.code); if (!(Math.max(n.pax || 0, n.cargo || 0) > 0)) continue; all++; if ((n.cargo || 0) > (n.pax || 0)) steady++; S.events = []; rush(S, a.code, 1.6); const h = Sim.pays(S, home, a.code); if ((h.cargo || 0) > (h.pax || 0)) hot++; S.events = []; Sim.dirty(S); } }
  assert.ok(all > 60 && steady / all > 0.1 && steady / all < 0.55 && hot / all > 0.6, `${steady} then ${hot} of ${all}`);
});
test('the freight market moves, rushes come and go, and cargo contracts pay', () => {
  const S = cargoCo(); start(S, 'CGN', 'a339'); start(S, 'ANC', 'b77f'); S.cash = 5e8; const states = new Set(), kinds = new Set(); let hauls = 0, done = 0;
  for (let w = 0; w < 80; w++) { Sim.step(S, 168); states.add(S.frt.id); for (const e of S.events) if (e.cargo) { kinds.add(e.id); assert.ok(e.until > S.t && e.cargo > 1); } for (const z of S.quests.slice()) { if (z.kind === 'haul') hauls++; if (z.done) { if (z.kind === 'haul') done++; Sim.claim(S, z.id); } } }
  assert.ok(states.size >= 3, [...states].join()); assert.ok(kinds.size >= 3, [...kinds].join()); assert.ok(hauls > 0, 'some contracts ask for cargo'); assert.ok(S.mkt.length >= 78 && S.mkt.length <= 104);
  const z = { id: 999, kind: 'haul', city: 'CGN', need: 50, have: 0, until: S.t + 1e4, cash: 1e5, xp: 10, text: 'Fly 50 tonnes in or out of Cologne' }; S.quests.push(z); Sim.step(S, 24 * 14); assert.ok(z.done, `${z.have} tonnes`);
});
test('a save from before the freight market still opens', () => {
  const S = cargoCo(); start(S, 'CGN', 'a339'); Sim.step(S, 400); const o = JSON.parse(Sim.save(S)), at = o.S || o; delete at.frt; delete at.mkt; const T = Sim.load(JSON.stringify(o)); assert.equal(T.frt.id, 'steady'); Sim.step(T, 24 * 60); assert.equal(T.frt.id, 'boom'); assert.ok(T.mkt.length > 5);
});
// The lease is due for the hours an aircraft stands still, too
const spare = (S, o, r) => o.lease.rate * (1 - Math.min(1, o.n * Sim.cycleTime(S, o.type, Sim.dist(r.a, r.b)) / Sim.PLANE_HOURS));
test('ideal aircraft are affordable, make money and suit their route', () => {
  const S = fresh(), l = Sim.idealTypes(S, 'AKL'); assert.ok(l.length >= 5 && l.length < 50, `${l.length} types`); assert.equal(new Set(l.map(o => o.type.id)).size, l.length);
  for (const o of l) { assert.ok(o.pay <= S.cash && o.full > 0 && Sim.leasable(S, o.type), o.type.name); const top = Sim.adviseTypes(S, 'AKL', o.code, null, S.cash - o.fee)[0]; assert.ok(o.full >= top.full * 0.88 - 1, `${o.type.name} to ${o.code}`); }
  assert.ok(new Set(l.map(o => o.type.cat)).size >= 3, 'small and large ones'); const o = l[0], cash = S.cash, r = Sim.openRoute(S, 'AKL', o.code).route, got = Sim.acquire(S, { type: o.type.id, cfg: o.cfg, how: 'lease', base: 'AKL' }); assert.ok(got.ok); assert.ok(Math.abs(cash - S.cash - o.pay) < 1, 'the price is right');
  Sim.assign(S, got.planes[0].id, r.id, o.n); Sim.optimiseFares(S, r.id); const real = Sim.forecast(S, r, Sim.assignsOf(S, r.id)).profit - spare(S, o, r); assert.ok(real > o.full - 2e4 && real < o.full * 1.12, `the profit is right, or a little better because opening the route makes you known there: ${Math.round(o.full)} promised, ${Math.round(real)} real`);
});
test('on a route you already fly, an aircraft counts for what it adds', () => {
  const S = fresh({ diff: 'free' }); start(S, 'WLG', 'a20n'); const r = S.routes[0]; Sim.optimiseFares(S, r.id); const was = Sim.forecast(S, r, Sim.assignsOf(S, r.id)).profit, o = Sim.adviseTypes(S, 'AKL', 'WLG', [Sim.TYPE.a20n], undefined, 'pax')[0];
  const as = Sim.assignsOf(S, r.id).concat({ type: o.type, cfg: o.cfg, n: o.n, rate: o.lease.rate, age: o.lease.age }), then = Sim.forecast(S, { ...r, fare: Sim.bestFares(S, r, as) }, as).profit; assert.ok(Math.abs(then - was - spare(S, o, r) - o.full) < 2e4, `${Math.round(then - was)} and ${Math.round(o.full)}`);
});
test('the planner tells the truth about older leased aircraft', () => {
  for (const [to, id] of [['PVG', 'a333'], ['BNE', 'a321'], ['NSN', 'at72']]) {
    const S = fresh({ diff: 'free' }), o = Sim.adviseTypes(S, 'AKL', to, [Sim.TYPE[id]])[0]; assert.ok(o, id); assert.ok(id !== 'a333' || o.lease.age > 0, 'this one is not new');
    const r = Sim.openRoute(S, 'AKL', to).route, p = Sim.acquire(S, { type: id, cfg: o.cfg, how: 'lease', base: 'AKL' }).planes[0]; Sim.assign(S, p.id, r.id, o.n); r.fare = { ...o.fare }; Sim.dirty(S);
    const f = Sim.forecast(S, r, Sim.assignsOf(S, r.id)); for (const k of ['fuel', 'maint', 'crew', 'lease']) assert.ok(Math.abs(f.cost[k] - o.f.cost[k]) <= 0.02 * f.cost[k], `${id} ${k}: ${Math.round(o.f.cost[k])} promised, ${Math.round(f.cost[k])} real`);
  }
});
test('new destinations for spare hours fit the week and pay what they promise', () => {
  const S = fresh({ diff: 'free' }); start(S, 'WLG', 'a20n', 12); const p = S.planes[0], room = Sim.spare(S, p), list = Sim.fillRoutes(S, p, 40, room); S.hubs.AKL.gates = 5; Sim.dirty(S);
  assert.ok(Math.abs(room.hours + Sim.hoursUsed(S, p) - Sim.PLANE_HOURS) < 1e-6); assert.ok(room.hours > 60 && list.length >= 5, `${room.hours} hours, ${list.length} cities`);
  for (const c of room.cities) { assert.ok(!Sim.findRoute(S, 'AKL', c) && Sim.dist('AKL', c) <= room.km + 1, c); assert.ok(Sim.room(S, p, { id: -1, a: 'AKL', b: c }).n >= 1, `${c} fits`); }
  for (const a of Sim.AIRPORTS) if (a.code !== 'AKL' && a.code !== 'WLG' && !room.cities.has(a.code) && Sim.dist('AKL', a.code) >= 80) assert.equal(Sim.room(S, p, { id: -1, a: 'AKL', b: a.code }).n, 0, `${a.code} does not`);
  list.forEach((o, i) => { assert.ok(o.n >= 1 && o.n <= o.max && o.hours <= room.hours + 1e-6 && o.gain > 0, o.code); assert.ok(!i || o.gain <= list[i - 1].gain); });
  const o = list[0], r = Sim.openRoute(S, 'AKL', o.code).route, got = Sim.assign(S, p.id, r.id, o.n); assert.equal(got.n, o.n); Sim.optimiseFares(S, r.id); const real = Sim.forecast(S, r, Sim.assignsOf(S, r.id)).profit; assert.ok(real > o.gain * 0.97 && real < o.gain * 1.25, `${Math.round(o.gain)} promised, ${Math.round(real)} real`);
  assert.ok(Math.abs(Sim.spare(S, p).hours - (room.hours - o.hours)) < 1e-6, 'and the week is that much fuller');
});
test('spare hours stay within your permits, and need free departures', () => {
  const S = Sim.newGame({ name: 'Test Air', code: 'TA', livery: LIV, home: 'AKL', diff: 'normal', seed: 7 }); start(S, 'WLG', 'at72', 8); const p = S.planes[0], room = Sim.spare(S, p); assert.ok(room.cities.size > 0);
  for (const c of room.cities) assert.equal(Sim.AP[c].country, 'New Zealand', c); const full = Sim.gateCap(S, 'AKL'), r = S.routes[0]; const keep = p.rot[0].n; p.rot[0].n = full; Sim.dirty(S); assert.equal(Sim.spare(S, p).cities.size, 0); assert.equal(Sim.fillRoutes(S, p).length, 0); p.rot[0].n = keep; Sim.dirty(S);
});
test('several leased aircraft can be bought together, all or none', () => {
  const S = fresh({ diff: 'free' }); start(S, 'WLG', 'a20n'); const got = Sim.acquire(S, { type: 'at72', cfg: Sim.defaultCfg(Sim.TYPE.at72), how: 'lease', base: 'AKL', n: 3 }); assert.ok(got.ok); const ids = S.planes.map(p => p.id), cost = Sim.sum(S.planes, p => Sim.buyoutPrice(S, p)), rate = Sim.sum(S.planes, p => p.rate);
  S.cash = cost - 1; assert.equal(Sim.buyouts(S, ids).ok, false); assert.ok(S.planes.every(p => p.own === 'lease') && S.cash === cost - 1, 'nothing changes when you are short'); assert.equal(Sim.buyouts(S, []).ok, false);
  S.cash = cost + 5e6; const r = Sim.buyouts(S, [ids[0], ids[1], ids[1], 987654]); assert.ok(r.ok && r.n === 2, 'each counts once, unknown ones are skipped'); assert.equal(S.planes.filter(p => p.own === 'owned').length, 2);
  const r2 = Sim.buyouts(S, ids); assert.ok(r2.ok && r2.n === 2); assert.ok(Math.abs(S.cash - 5e6) < 1 && Math.abs(r.cost + r2.cost - cost) < 1 && Math.abs(r.saves + r2.saves - rate) < 1); assert.ok(S.planes.every(p => p.own === 'owned' && p.rate === 0 && p.deposit === 0));
});
test('an aircraft knows what it makes at each destination', () => {
  const S = fresh({ diff: 'free' }); start(S, 'WLG', 'a20n', 10); start(S, 'CHC', 'a20n', 9); const [p, o] = S.planes, wlg = S.routes[0], chc = S.routes[1], nan = Sim.openRoute(S, 'AKL', 'NAN').route; assert.ok(Sim.assign(S, p.id, nan.id, 4).ok && Sim.assign(S, p.id, chc.id, 3).ok);
  const e = Sim.earnings(S, p); assert.deepEqual(e.map(q => q.r.b), ['WLG', 'NAN', 'CHC']); for (const q of e) { assert.ok(Math.abs(q.net / q.n - q.trip) < 1e-6 && Math.abs(q.net / q.hours - q.hour) < 1e-6); assert.ok(q.less < 0 || q.net < 0 || q.r === chc, 'fewer trips earn less'); }
  const f = Sim.forecast(S, chc, Sim.assignsOf(S, chc.id)), both = [p, o].reduce((s, z) => s + Sim.earnings(S, z).find(q => q.r === chc).net, 0); assert.ok(Math.abs(both - f.profit - f.cost.lease) < 1, 'two aircraft share a route fairly');
  const more = e[1].more; Sim.assign(S, p.id, nan.id, 5); const f5 = Sim.forecast(S, nan, Sim.assignsOf(S, nan.id)); assert.ok(Math.abs(f5.profit + f5.cost.lease - e[1].net - more) < 1, 'one more trip adds what it says');
  Sim.step(S, 168 * 2); const by = p.last.by; assert.ok(Math.abs(Object.values(by).reduce((a, b) => a + b, 0) - (p.last.rev - p.last.cost)) < 10, 'last week adds up'); assert.equal(Object.keys(by).length, 3); assert.equal(Sim.earnings(S, p)[1].last, by[nan.id]); assert.deepEqual(JSON.parse(Sim.save(S)).planes ? Sim.load(Sim.save(S)).planes[0].last.by : by, by);
});
test('the best trips beat every other split of the week', () => {
  for (const [type, dests, gates] of [['a20n', ['WLG', 'SYD'], 3], ['a20n', ['CHC', 'NAN', 'BNE'], 3], ['at72', ['WLG', 'CHC', 'NSN'], 1], ['a21f', ['SYD'], 3]]) {
    const S = fresh({ diff: 'free' }); S.hubs.AKL.gates = gates; Sim.dirty(S); const p = Sim.acquire(S, { type, cfg: Sim.defaultCfg(Sim.TYPE[type]), how: 'lease', base: 'AKL' }).planes[0]; for (const d of dests) { const r = Sim.openRoute(S, 'AKL', d).route; assert.ok(Sim.assign(S, p.id, r.id, 2).ok); }
    const before = Sim.sum(Sim.earnings(S, p), q => q.net), b = Sim.bestTrips(S, p), t = Sim.TYPE[type], cyc = b.trips.map(o => Sim.cycleTime(S, t, Sim.dist(o.r.a, o.r.b))), memo = cyc.map(() => []);
    const val = (i, n) => { if (memo[i][n] === undefined) { const r = b.trips[i].r, as = [{ type: t, cfg: p.cfg, plane: p, n }], f = Sim.forecast(S, { ...r, fare: Sim.bestFares(S, r, as) }, as); memo[i][n] = f.profit + f.cost.lease; } return memo[i][n]; };
    let top = -Infinity; const go = (i, h, g, s) => { if (i === cyc.length) { top = Math.max(top, s); return; } for (let n = 1; n * cyc[i] <= h + 1e-6 && n <= g; n++) go(i + 1, h - n * cyc[i], g - n, s + val(i, n)); }; go(0, Sim.PLANE_HOURS, Sim.gateCap(S, 'AKL'), 0);
    const mine = Sim.sum(b.trips.map((o, i) => val(i, o.n)), v => v); assert.ok(mine > top - 5, `${type} ${dests}: ${Math.round(mine)} of ${Math.round(top)}`); assert.ok(Math.abs(b.gain - (mine - before)) < 1, 'the gain is right');
    const r = Sim.tuneTrips(S, p.id); assert.ok(r.ok); assert.deepEqual(p.rot.map(q => q.n), b.trips.map(o => o.n)); assert.ok(Sim.hoursUsed(S, p) <= Sim.PLANE_HOURS + 1e-6 && Sim.departures(S, 'AKL') <= Sim.gateCap(S, 'AKL')); assert.ok(Sim.sum(Sim.earnings(S, p), q => q.net) >= before + b.gain * 0.95, 'and it comes true'); assert.ok(Sim.bestTrips(S, p).gain < Math.max(50, b.gain * 0.02), 'after that there is nothing left to gain');
  }
  const S = fresh(); Sim.acquire(S, { type: 'at72', cfg: Sim.defaultCfg(Sim.TYPE.at72), how: 'lease', base: 'AKL' }); assert.equal(Sim.bestTrips(S, S.planes[0]), null); assert.equal(Sim.tuneTrips(S, S.planes[0].id).ok, false);
});
