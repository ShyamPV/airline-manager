// node --test tests/world.test.cjs    Every part of the world and every kind of aircraft should be worth playing.
const test = require('node:test'), assert = require('node:assert/strict');
const Sim = require('../js/sim.js');
const fresh = home => Sim.newGame({ name: 'Test Air', code: 'TA', livery: { p: '#0b5563', a: '#ff9a3d' }, home, diff: 'normal', seed: 3 });
const HOMES = ['AKL', 'LHR', 'JFK', 'GRU', 'JNB', 'DEL', 'HND', 'CMB', 'REK', 'KEF', 'NAN', 'LIM', 'NBO', 'ANC', 'PER', 'SUV'].filter(c => Sim.AP[c]);
test('a new airline can find a profitable first route from any kind of home', () => {
  for (const h of HOMES) { const S = fresh(h), l = Sim.adviseRoutes(S, h, 8, S.cash); assert.ok(l.length >= 1 && l[0].best.full > 0, `${h}: ${l.length}`); }
});
test('different routes suit different aircraft', () => {
  const best = new Set(), S = fresh('AKL'); S.hubs.LHR = S.hubs.MEM = S.hubs.JFK = { gates: 3, lounge: 0, hangar: 0, cargo: 0 }; Sim.dirty(S);
  for (const [a, b] of [['AKL', 'WLG'], ['AKL', 'NPE'], ['AKL', 'ZQN'], ['AKL', 'SYD'], ['AKL', 'NAN'], ['AKL', 'LAX'], ['LHR', 'JFK'], ['LHR', 'EDI'], ['LHR', 'IOM'], ['LHR', 'DXB'], ['MEM', 'ANC'], ['JFK', 'BOS'], ['JFK', 'BTV']]) if (Sim.AP[b]) { const o = Sim.adviseTypes(S, a, b)[0]; if (o) best.add(o.type.id); }
  assert.ok(best.size >= 6, [...best].join());
});
test('cargo airlines have a league of their own and stay out of the other one', () => {
  const S = Sim.newGame({ name: 'Test Air', code: 'TA', livery: { p: '#0b5563', a: '#ff9a3d' }, home: 'HKG', diff: 'normal', seed: 7 }), H = S.rivals.filter(v => v.cargo), pax = Sim.league(S), all = Sim.league(S, 'tonnes');
  assert.equal(H.length, 6); assert.ok(!pax.some(v => v.cargo)); assert.equal(all.length, pax.length + 6); assert.ok(all.slice(0, 3).every(v => v.cargo), 'they lead it'); all.forEach((v, i) => assert.ok(!i || v.tonnes <= all[i - 1].tonnes));
  for (const v of H) { assert.ok(v.routes.length > 15 && v.tonnes > 1e4 && v.pax === 0 && v.fleet > 5 && v.value > 0 && v.lf > 0.4 && v.lf <= 1, v.name); assert.ok(v.routes.every(q => q.hold > 0 && q.seats === 0)); }
  for (const v of S.rivals) assert.ok(Number.isFinite(v.tonnes) && Number.isFinite(v.trend) && (v.cargo || v.tonnes > 0), v.name); const was = H.map(v => v.tonnes); Sim.step(S, 168 * 40); assert.equal(S.rivals.filter(v => v.cargo && !v.dead).length, 6, 'nobody buys them'); assert.ok(H.reduce((n, v) => n + v.tonnes, 0) > was.reduce((n, v) => n + v, 0), 'and they grow');
});
test('cargo rivals take cargo, not passengers', () => {
  const S = Sim.newGame({ name: 'Test Air', code: 'TA', livery: { p: '#0b5563', a: '#ff9a3d' }, home: 'HKG', diff: 'free', seed: 7 }), q = S.rivals.find(v => v.id === 'pearl').routes.filter(z => z.a === 'HKG').sort((a, b) => b.freq * b.hold - a.freq * a.hold)[0]; assert.ok(q);
  const t = Sim.TYPE.a339, as = [{ type: t, cfg: Sim.defaultCfg(t), n: 7 }], r = { id: -1, a: q.a, b: q.b, fare: { y: 1, j: 1, f: 1, c: 1 } }, one = Sim.forecast(S, r, as), keep = q.freq; q.freq = 0; Sim.dirty(S); const two = Sim.forecast(S, r, as); q.freq = keep; Sim.dirty(S); assert.ok(two.share.c > one.share.c, 'cargo share'); assert.ok(Math.abs(two.share.y - one.share.y) < 1e-9, 'seats are not touched');
});
test('a save from before cargo airlines gets them, and keeps everything else', () => {
  const S = Sim.newGame({ name: 'Test Air', code: 'TA', livery: { p: '#0b5563', a: '#ff9a3d' }, home: 'AKL', diff: 'normal', seed: 7 }); Sim.step(S, 168 * 3); const o = JSON.parse(Sim.save(S)), at = o.S || o; at.rivals = at.rivals.filter(v => !v.cargo); for (const v of at.rivals) delete v.tonnes; const pax = at.rivals.map(v => v.routes.length), seed = at.seed;
  const T = Sim.load(JSON.stringify(o)); assert.equal(T.rivals.filter(v => v.cargo).length, 6); assert.deepEqual(T.rivals.filter(v => !v.cargo).map(v => v.routes.length), pax); assert.equal(T.seed, seed); assert.ok(Sim.league(T, 'tonnes').every(v => Number.isFinite(v.tonnes))); Sim.step(T, 400); const U = Sim.load(Sim.save(T)); assert.equal(U.rivals.filter(v => v.cargo).length, 6, 'only once');
});
