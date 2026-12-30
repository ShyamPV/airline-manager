// World events, decisions, challenges, medals and rival mergers.  node --test tests/live.test.cjs
const test = require('node:test'), assert = require('node:assert/strict');
const Sim = require('../js/sim.js'), CONTENT = require('../js/content.js'), L = Sim.live;
const LIV = { p: '#0b5563', a: '#ff9a3d', body: 'sweep', tail: 'solid' };
const fresh = (o = {}) => Sim.newGame({ name: 'Test Air', code: 'TA', livery: LIV, home: 'HKG', diff: 'free', seed: 11, ...o });
const fly = (S, to, type) => { const r = Sim.openRoute(S, S.home, to).route, p = Sim.acquire(S, { type, cfg: Sim.defaultCfg(Sim.TYPE[type]), how: 'lease', base: S.home, n: 1 }).planes[0], g = Sim.assign(S, p.id, r.id, 99); assert.ok(g.ok, to + ' ' + g.why); Sim.optimiseFares(S, r.id); return r; };
const co = (o = {}) => { const S = fresh(o); S.hubs[S.home].gates = 5; Sim.dirty(S); for (const [c, t] of [['TPE', 'a20n'], ['SIN', 'a20n'], ['OKA', 'a20n'], ['LHR', 'b789'], ['HND', 'a339'], ['BKK', 'a20n'], ['SYD', 'b789'], ['CAN', 'at72']]) fly(S, c, t); Sim.step(S, 24 * 8); quiet(S); return S; };
const quiet = S => { S.world = []; S.ask = null; S.live.next = S.live.ask = S.live.merge = 1e9; S.events = []; S.eventAt = 1e9; Sim.dirty(S); };
const put = (S, id, o) => L.begin(S, id, { label: id, days: [10, 10], text: id, end: id + ' over', ...o });

test('every kind of world event can happen, says what it does, and ends', () => {
  const S = co(), seen = new Set(), month0 = S.t;
  for (let m = 0; m < 12; m++) { S.t = month0 + m * 730; for (const [id, W] of Object.entries(L.WORLD)) for (let i = 0; i < 4; i++) { const e = W.make(S); if (!e) continue; seen.add(id); assert.ok(e.label && e.text && e.end && e.days[0] > 0 && W.tip && W.icon, id); assert.ok(!/undefined|null|NaN/.test(JSON.stringify(e)), id + JSON.stringify(e)); assert.ok(e.closed || ['pax', 'cargo', 'fuel', 'fees', 'wear', 'cancel', 'late'].some(k => e[k]), id + ' changes something'); } }
  assert.equal(seen.size, Object.keys(L.WORLD).length, 'missing: ' + Object.keys(L.WORLD).filter(k => !seen.has(k)));
});
test('events change demand, costs and flights only where they should', () => {
  const S = co(), r = S.routes.find(q => q.b === 'LHR'), other = S.routes.find(q => q.b === 'BKK'), f = q => Sim.forecast(S, q, Sim.assignsOf(S, q.id)), a = f(r), b = f(other);
  put(S, 'tour', { region: 'EU', pax: 1.3 }); const up = f(r); assert.ok(up.pax.y >= a.pax.y && up.rev.pax !== a.rev.pax || up.profit > a.profit, 'a boom helps'); assert.ok(Math.abs(f(other).profit - b.profit) < 1, 'and only there'); quiet(S);
  put(S, 'space', { region: 'EU', long: 3500, fuel: 1.2 }); assert.ok(Math.abs(f(r).cost.fuel / a.cost.fuel - 1.2) < 0.01, 'detours burn fuel'); assert.ok(Math.abs(f(other).cost.fuel - b.cost.fuel) < 1); quiet(S);
  put(S, 'levy', { region: 'EU', fees: 1.3 }); const c = f(r).cost, k = Object.keys(c).find(q => c[q] > a.cost[q] * 1.05); assert.ok(k, 'fees go up'); quiet(S);
  put(S, 'parts', { all: true, wear: 1.35, slow: true }); assert.ok(f(r).cost.maint > a.cost.maint * 1.3); assert.equal(L.slowWork(S), 3); quiet(S); assert.ok(Math.abs(f(r).profit - a.profit) < 1, 'back to normal afterwards');
});
test('strikes and ash cancel flights, and the weather desk saves some of them', () => {
  const lost = met => { const S = co(); S.proj.met = met; put(S, 'ash', { all: true, cancel: 0.6, days: [60, 60] }); const h = S.hist.length; Sim.step(S, 168 * 5); const w = S.hist.slice(h); return Sim.sum(w, q => q.cancelled) / Sim.sum(w, q => q.cancelled + q.flights); };
  const none = lost(0), full = lost(3); assert.ok(none > 0.5 && none < 0.7, none); assert.ok(full > 0.25 && full < 0.42, full);
});
test('a storm moves, closes airports on its way and lets them reopen', () => {
  const S = co(), path = [[13, 141], [17, 134], [21, 127], [26, 124], [31, 128], [36, 137]], e = put(S, 'cyclone', { path, at: path[0], km: 430, closed: true, cities: [], days: [8, 8] }), shut = [], seen = L.landfall(S, e).map(o => o.c); let gone = 0;
  S.hist.length = S.hist.length; for (let d = 0; d < 9; d++) { Sim.step(S, 24); shut.push(L.shut(S, 'OKA')); assert.ok(!L.shut(S, 'LHR')); } gone = S.world.length;
  assert.ok(seen.includes('OKA') && !seen.includes('SYD'), seen.join()); assert.ok(shut.includes(true) && !shut[0] && !shut[8], shut.join()); assert.equal(gone, 0); assert.ok(S.stats.storms === 1 && S.stats.lived === 1);
});
test('every decision has a choice you can afford, and each choice does something and keeps the books straight', () => {
  const kinds = new Set();
  for (const kind of Object.keys(L.ASKS)) for (let i = 0; i < 3; i++) {
    const S = co({ seed: 20 + i }); S.projNow = { id: 'eco', from: S.t, until: S.t + 40 * 24 }; S.rivals[0].routes.push({ a: 'HKG', b: 'TPE', seats: 180, freq: 20, fare: 1, lf: 0.8 }, { a: 'HKG', b: 'SIN', seats: 180, freq: 20, fare: 1, lf: 0.8 }); fly(S, 'MNL', 'a20n'); Sim.step(S, 24 * 21); quiet(S); S.t = Math.max(S.t, 24 * 7 * 12); S.projNow = { id: 'eco', from: S.t, until: S.t + 40 * 24 };
    if (kind === 'treaty') S.rights = { lic: 4, base: 1500, apply: null, regions: ['EA', 'SE', 'EU', 'OC'], open: ['HK', 'TW', 'SG', 'JP', 'GB', 'TH', 'AU', 'CN', 'PH'], bought: 5, told: {} };
    const d = L.ASKS[kind].can(S); if (!d) continue; kinds.add(kind); S.ask = { id: 1, kind, d, until: S.t + 168 }; const q = Sim.question(S); if (i >= q.opts.length) continue;
    assert.ok(q.title && q.text && !/undefined|NaN|null/.test(JSON.stringify(q)), kind + JSON.stringify(q)); const cash = S.cash; S.cash = 0; const poor = Sim.question(S).opts; assert.ok(!poor[poor.length - 1].off, kind + ': the last choice is always open'); S.cash = cash;
    const spent = Sim.total(S.wk.cost), r = Sim.answer(S, i); assert.ok(r.ok && r.text && !/undefined|NaN/.test(r.text), kind + ' ' + JSON.stringify(r)); assert.equal(S.ask, null); assert.equal(S.stats.asks, 1); if (q.opts[i].cost && !/charter/.test(kind)) assert.ok(Math.abs(cash - S.cash - q.opts[i].cost) < 1, kind + ' costs what it says');
    const bill = Sim.total(S.wk.cost) - spent; assert.ok(bill <= Math.max(6e5, Sim.total(S.hist[S.hist.length - 1].rev) * 0.4), `${kind} ${i} adds ${Math.round(bill)} to one week`);
    Sim.step(S, 24 * 70); const T = Sim.load(Sim.save(S)); assert.ok(Number.isFinite(T.cash) && !S.planes.some(p => p.check && ['charter', 'repair', 'inspect', 'rescue'].includes(p.check.kind) && p.check.until < S.t), kind);
  }
  assert.equal(kinds.size, Object.keys(L.ASKS).length, 'never asked: ' + Object.keys(L.ASKS).filter(k => !kinds.has(k)));
});
test('a question nobody answers settles itself after a week', () => {
  const S = co(); Sim.step(S, 24 * 14); quiet(S); S.live.ask = S.t; S.live.asked = Object.keys(L.ASKS).filter(k => k !== 'sponsor'); let asked = 0; Sim.onAsk = () => asked++; Sim.step(S, 24); Sim.onAsk = null; assert.equal(asked, 1); assert.equal(S.ask.kind, 'sponsor'); Sim.step(S, 24 * 8); assert.ok(!S.ask); assert.equal(S.stats.asks, 0); assert.ok(S.news.some(n => /answer in time/.test(n.text)));
});
test('challenges can be started, won and given up', () => {
  const S = co(); S.lvl = 6; Sim.step(S, 24 * 21); quiet(S); const l = Sim.trialOffer(S); assert.equal(l.length, 3); for (const o of l) assert.ok(o.tiers[0] < o.tiers[1] && o.tiers[1] < o.tiers[2], o.id + o.tiers);
  for (const [id, T] of Object.entries(L.TRIALS)) { S.trial = null; S.trialAt = 0; if (T.can && !T.can(S)) continue; const tiers = T.tiers(S); assert.ok(tiers.length === 3 && tiers.every(n => n > 0 && Number.isFinite(n)) && tiers[0] <= tiers[1] && tiers[1] <= tiers[2], id + tiers); assert.ok(T.how(S) && T.tip && T.unit && T.weeks); S.trialOffer = { t: S.t, l: [{ id, tiers }] }; const r = Sim.startTrial(S, id); assert.ok(r.ok, id); Sim.step(S, 24 * 15); if (S.trial) { assert.ok(Number.isFinite(S.trial.have), id); Sim.endTrial(S); } }
  S.trialAt = 0; S.trial = null; S.trialOffer = { t: S.t, l: [{ id: 'crowd', tiers: [100, 200, 300] }] }; const cash = S.cash, was = S.stats.stars, perks = S.perkPts, lvl = S.lvl; Sim.startTrial(S, 'crowd'); Sim.step(S, 24 * 2); assert.equal(S.trial, null); assert.equal(S.stars.crowd, 3); assert.equal(S.stats.stars, was + 3); assert.ok(S.cash > cash && S.perkPts >= perks + 1); assert.ok(S.lvl >= lvl);
});
test('rivals merge and new ones appear, and the league stays whole', () => {
  const S = co(), n = S.rivals.filter(v => !v.dead).length, routes = Sim.sum(S.rivals, v => v.routes.length); assert.ok(L.merge(S)); assert.equal(S.rivals.filter(v => !v.dead).length, n - 1); assert.ok(Sim.sum(S.rivals, v => v.routes.length) > routes * 0.8);
  L.newcomer(S); const v = S.rivals[S.rivals.length - 1]; assert.equal(S.rivals.filter(q => !q.dead).length, n); assert.ok(v.routes.length > 5 && v.pax > 0, v.name + v.routes.length); assert.equal(Sim.league(S).filter(a => a.you).length, 1); Sim.step(S, 168 * 4); assert.ok(L.heat(S) >= 1);
});
test('medals: ids are unique, targets make sense, and each can be reached', () => {
  const G = CONTENT.GOALS, S = co(); assert.ok(G.length >= 100); assert.equal(new Set(G.map(g => g.id)).size, G.length); assert.equal(new Set(G.map(g => g.name)).size, G.length);
  for (const id of ['route', 'plane', 'fly', 'black', 'three', 'jet', 'region', 'm1', 'fleet10', 'long', 'rep', 'hub2', 'mil', 'm10', 'cities50', 'world', 'top10', 'giant', 'first', 'freight', 'kt50', 'both']) assert.ok(G.some(g => g.id === id), 'the old medal ' + id);
  for (const g of G) { assert.ok(CONTENT.GROUPS[g.g] && g.tier >= 1 && g.tier <= 4 && g.how && g.need > 0, g.id); const v = Sim.reached(S, g), p = Sim.progress(S, g); assert.ok(Number.isFinite(v) && p >= 0 && p <= 1, g.id + v); const N = Sim.newGame({ name: 'N', code: 'N', livery: LIV, home: 'AKL', diff: 'normal', seed: 1 }); assert.ok(Number.isFinite(Sim.reached(N, g)) && Sim.reached(N, g) < g.need, g.id + ' isn’t given away'); }
  const most = Sim.sum(Object.values(Sim.PROJECT), p => p.cost.length), of = id => G.find(g => g.id === id); assert.equal(of('techall').need, most); assert.equal(of('goldall').need, Object.keys(L.TRIALS).length); assert.equal(of('typesall').need, Sim.TYPES.length); assert.equal(of('passall').need, Sim.AIRPORTS.length); assert.ok(of('fleet800') && Sim.nextGoals(S, 5).length === 5);
});
test('a save from before all this opens, keeps its medals and gets the ones it deserves', () => {
  const S = co(); Sim.step(S, 168 * 10); const o = JSON.parse(Sim.save(S)); for (const k of ['world', 'ask', 'live', 'trial', 'trialOffer', 'trialAt', 'stars', 'calm', 'top', 'pact']) delete o[k]; for (const k of Object.keys(L.freshStats())) delete o.stats[k]; o.done = ['route', 'plane'];
  const T = Sim.load(JSON.stringify(o)); assert.ok(T.done.includes('route') && T.done.length > 5, T.done.join()); assert.deepEqual(T.world, []); let n = 0; Sim.onGoal = () => n++; Sim.goals(T); Sim.onGoal = null; assert.equal(n, 0, 'nothing pops up at once'); Sim.step(T, 168 * 12); assert.ok(Number.isFinite(T.cash)); assert.ok(T.live.next > T.t - 24 * 30);
});
test('two years of play stay healthy, with plenty going on', () => {
  const S = co({ seed: 5 }), kinds = new Set(); S.live.next = S.live.ask = S.t; S.live.merge = S.t + 168 * 46; S.eventAt = S.t; let asks = 0; Sim.onWorld = e => kinds.add(e.id); Sim.onAsk = () => asks++;
  for (let w = 0; w < 104; w++) { Sim.step(S, 168); if (S.ask) Sim.answer(S, S.cash > 0 && !Sim.question(S).opts[0].off ? 0 : Sim.question(S).opts.length - 1); assert.ok(Number.isFinite(S.cash) && S.world.every(e => e.until > S.t - 24)); assert.ok(S.world.length <= 8, S.world.length + ' at once'); }
  Sim.onWorld = Sim.onAsk = null; assert.ok(kinds.size >= 10, [...kinds].join()); assert.ok(asks > 20 && asks < 50, asks); assert.ok(S.live.merged >= 1);
});
test('nothing happens before a new airline has found its feet', () => {
  for (const seed of [1, 2, 3]) { const S = Sim.newGame({ name: 'N', code: 'N', livery: LIV, home: 'AKL', diff: 'normal', seed }); fly(S, 'CHC', 'a20n'); Sim.step(S, 24 * 16); assert.equal(S.world.length, 0); assert.equal(S.ask, null); }
});
