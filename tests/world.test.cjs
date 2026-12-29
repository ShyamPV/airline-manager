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
