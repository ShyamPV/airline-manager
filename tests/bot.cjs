// A simple player: node tests/bot.cjs [home] [weeks] [difficulty] [seed] [save file]
// It leases what the planner suggests, fills terminals, borrows a little, and prints how the airline grows.
const Sim = require('../js/sim.js');
const [home = 'AKL', weeks = 200, diff = 'normal', seed = 1] = process.argv.slice(2);
const S = Sim.newGame({ name: 'Bot', code: 'BT', livery: { p: '#000000', a: '#ffffff' }, home, diff, seed: +seed });
const m = n => (n / 1e6).toFixed(Math.abs(n) < 1e7 ? 2 : 0) + 'M';
const reserve = () => Math.max(1.2e6, Sim.overheadWeekly(S) * 4 + Sim.sum(S.planes, p => p.rate) * 3);
function grow() {
  for (let k = 0; k < 4; k++) {
    const money = S.cash - reserve(); if (money < 5e5) return;
    const hubs = Object.keys(S.hubs);
    // Terminal nearly full?
    for (const h of hubs) if (Sim.departures(S, h) > Sim.gateCap(S, h) * 0.75 && S.hubs[h].gates < 6 && Sim.facilityCost(S, h, 'gates') < money) { Sim.upgradeHub(S, h, 'gates'); return; }
    let best = null;
    for (const h of hubs) {
      if (Sim.gateCap(S, h) - Sim.departures(S, h) < 5) continue;
      for (const o of Sim.adviseRoutes(S, h, 3, money)) { const c = o.best.lease.deposit + Sim.routeCost(S, h, o.code); if (c < money && (!best || o.best.full / c > best.v)) best = { v: o.best.full / c, h, ...o }; }
      // or more capacity where flights are full
      for (const r of S.routes.filter(q => q.a === h && Sim.perfOf(S, q.id).lf.y > 0.86)) {
        const t = S.planes.find(p => p.rot.some(q => q.r === r.id)); if (!t) continue;
        const T = Sim.TYPE[t.type]; if (!Sim.leasable(S, T)) continue; const n = Math.min(Sim.maxTrips(S, T, Sim.dist(r.a, r.b)), Sim.gateCap(S, h) - Sim.departures(S, h));
        const as = Sim.assignsOf(S, r.id), L = Sim.leaseTerms(S, T), now = Sim.forecast(S, r, as).profit, r2 = { ...r, fare: Sim.bestFares(S, r, as.concat({ type: T, cfg: t.cfg, n, rate: L.rate, age: L.age })) };
        const gain = Sim.forecast(S, r2, as.concat({ type: T, cfg: t.cfg, n, rate: L.rate, age: L.age })).profit - now;
        if (gain > 0 && L.deposit < money && (!best || gain / L.deposit > best.v)) best = { v: gain / L.deposit, h, r, n, best: { type: T, cfg: t.cfg, lease: L } };
      }
    }
    if (!best || best.v < 0.02) { if (S.routes.length > 12 || week() - grew > 4 || (S.rights.lic === 4 && hubs.length < 3)) { const c = Sim.AIRPORTS.filter(a => !S.hubs[a.code] && Sim.permits.has(S, a.code)).sort((p, q) => q.pax - p.pax)[S.routes.length > 12 ? Object.keys(S.hubs).length : 0]; if (c && Sim.hubCost(S, c.code) < money * 0.6) { Sim.openHub(S, c.code); plog.push(`hub ${c.code}@${week()}`); grew = week(); continue; } } return; }
    let r = best.r;
    if (!r) { const o = Sim.openRoute(S, best.h, best.code, best.best.fare); if (!o.ok) return console.log(o.why); r = o.route; }
    const got = Sim.acquire(S, { type: best.best.type.id, cfg: best.best.cfg, how: 'lease', base: best.h }); if (!got.ok) return console.log(got.why);
    const a = Sim.assign(S, got.planes[0].id, r.id, best.n || best.best.n); if (!a.ok) console.log(a.why);
    Sim.optimiseFares(S, r.id); grew = week();
  }
}
let grew = 0;
// Licences as soon as they are on offer, the nearest region, and the countries that bring the most travellers for the money
function permits() {
  const P = Sim.permits, R = S.rights; if (R.free) return; const money = () => S.cash - reserve();
  if (P.canApply(S) && P.LICENCES[R.lic].cost < money() * 0.8) { P.apply(S); plog.push(`lic${R.lic + 1}@${week()}`); }
  const near = r => Math.min(...P.inRegion(r).map(L => P.nearest(S, L.iso).d)), l = P.openable(S).sort((a, b) => near(a) - near(b)); if (l.length) { P.openRegion(S, l[0]); plog.push(`${l[0]}@${week()}`); }
  if (Object.keys(S.hubs).every(h => Sim.departures(S, h) > Sim.gateCap(S, h) * 0.75)) return;      // no room for new routes: build first
  for (let i = 0; i < 3; i++) {
    let best = null; for (const L of Object.values(P.LAND)) { if (P.lands(S).has(L.iso) || !R.regions.includes(L.region)) continue; const cost = P.price(S, L.iso); if (cost > money() * (week() - grew > 3 ? 0.85 : 0.45)) continue; const w = P.worth(S, L.iso), v = w / Math.pow(cost, 0.8); if (w > 2500 && (!best || v > best.v)) best = { v, L }; }
    if (!best) return; P.buy(S, best.L.iso); plog.push(`${best.L.iso}@${week()}`);
  }
}
const plog = [], week = () => Math.round(S.t / 168);
const t0 = Date.now(), seen = {}, stars = [0, 0, 0, 0]; let worst = 0, claims = 0; Sim.onWorld = e => seen[e.id] = (seen[e.id] || 0) + 1; Sim.onAsk = q => seen['?' + q.kind] = (seen['?' + q.kind] || 0) + 1; Sim.onTrial = (z, T, g) => stars[g]++; Sim.onRival = k => seen[k] = (seen[k] || 0) + 1;
for (let w = 1; w <= +weeks && !S.over && Date.now() - t0 < 45e3; w++) {   // stops after 45 s
  permits(); grow(); for (const z of S.quests.slice()) if (z.done) { claims++; Sim.claim(S, z.id); } while (S.perkPts && Sim.perkOffer(S).length) Sim.pickPerk(S, S.perkOffer[0]);
  if (S.ask) { const o = Sim.question(S).opts; Sim.answer(S, Math.max(0, o.findIndex(q => !q.off))); } const T = Sim.trialOffer(S); if (T.length) Sim.startTrial(S, T[0].id);
  if (w % 4 === 0) for (const r of S.routes.slice()) { Sim.optimiseFares(S, r.id); if (r.hist.length > 6 && r.hist.slice(-5).every(v => v < 0)) { const ps = Sim.planesOn(S, r.id).map(o => o.p); Sim.closeRoute(S, r.id); for (const p of ps) if (!p.rot.length) Sim.disposePlane(S, p.id); } }
  if (!S.projNow) { const p = Object.keys(Sim.PROJECT).find(i => (S.proj[i] || 0) < Sim.PROJECT[i].cost.length && Sim.projCost(S, i) < (S.cash - reserve()) * 0.2); if (p) Sim.startProject(S, p); }
  const t1 = Date.now(); Sim.step(S, 168); worst = Math.max(worst, Date.now() - t1);
  if (w === 1 || w === 5 || w % 20 === 0) {
    const h = S.hist[S.hist.length - 1], L = Sim.league(S);
    console.log(`wk ${String(w).padStart(3)} cash ${m(S.cash).padStart(7)} rev ${m(Sim.total(h.rev)).padStart(6)} profit ${m(Sim.profitOf(h)).padStart(6)} planes ${String(S.planes.length).padStart(3)} routes ${String(S.routes.length).padStart(3)} hubs ${Object.keys(S.hubs).length} pax ${(h.pax / 1e3).toFixed(1)}K lf ${(h.pax / h.seats).toFixed(2)} late ${(h.late / h.flights).toFixed(2)} canx ${h.cancelled} rep ${S.rep.toFixed(0)} #${L.findIndex(a => a.you) + 1} credit ${Sim.creditScore(S)} licence ${S.rights.lic} regions ${S.rights.regions.length} countries ${S.rights.open.length} val ${m(h.value)} fuel ${S.fuel.price.toFixed(2)} goals ${S.done.length}`);
  }
}
const h = S.hist[S.hist.length - 1], T = Sim.total(h.rev);
console.log('cost share of revenue', Object.entries(h.cost).map(([k, v]) => `${k} ${(v / T * 100).toFixed(1)}%`).join(', '));
console.log('events', JSON.stringify(seen), '| challenges by stars 0-3', stars.join(' '), '| lost flights', (S.lost = Sim.sum(S.hist, w => w.cancelled) / Sim.sum(S.hist, w => w.flights + w.cancelled) * 100).toFixed(1) + '%');
const types = {}; S.planes.forEach(p => types[Sim.TYPE[p.type].name] = (types[Sim.TYPE[p.type].name] || 0) + 1); console.log(types);
console.log('permits', plog.join(' '));
console.log('level', S.lvl, Sim.rankOf(S.lvl), '| contracts claimed', claims, '| perks', JSON.stringify(S.perks), '| prizes', m(Sim.sum(S.hist, w => w.prize || 0)));
console.log('goals', S.done.join(' '), '| slowest week', worst, 'ms | total', Date.now() - t0, 'ms', S.over ? 'BANKRUPT' : '');
if (process.argv[6]) require('fs').writeFileSync(process.argv[6], Sim.save(S));
console.log(S.news.slice(0, 6).map(n => n.text).join('\n'));
