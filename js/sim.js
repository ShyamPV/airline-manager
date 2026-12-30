// The airline economy. No page code in here, so tests can run it in Node.
// The clock is in game hours since Monday 4 January 2027.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./airports.js'), require('./aircraft.js'), require('./content.js'), require('./live.js'), require('./permits.js'));
  else root.Sim = factory(root.AIRPORTS, root.FLEET, root.CONTENT, root.LIVE, root.PERMITS);
})(this, function (RAW, FLEET, CONTENT, LIVE, PERMITS) {
  let live, permits;                    // world events, decisions and challenges, from live.js; licences and traffic rights, from permits.js

  const WEEK = 168, EPOCH = Date.UTC(2027, 0, 4);
  const PLANE_HOURS = 140;              // flying + turnaround hours a week; the rest is cleaning, checks and curfews
  const LEASE_WEEKLY = 0.003;          // share of value per week
  const FARE_MIN = 0.5, FARE_MAX = 2;
  const K = ['y', 'j', 'f', 'c'];       // economy, business, first, cargo
  const UNIT = { y: 1, j: 2.4, f: 4.5 };// floor space per seat
  // beta: price sensitivity. gamma: quality sensitivity. ref: seats (or tonnes) on a typical flight.
  const CLS = {
    y: { name: 'Economy', beta: 2.8, gamma: 0.45, ref: 150, exp: 0.65 },
    j: { name: 'Business', beta: 1.5, gamma: 0.9, ref: 14, exp: 0.6 },
    f: { name: 'First', beta: 1.15, gamma: 1.1, ref: 6, exp: 0.6 },
    c: { name: 'Cargo', beta: 2.2, gamma: 0, ref: 12, exp: 0.85 },
  };
  const DOMESTIC = { US: 0.9, CN: 1.1, IN: 1.3, BR: 1.4, CA: 1.5 };
  const GATES = [0, 90, 200, 450, 1000, 2200, 5000];  // weekly departures per terminal level

  const AP = {};
  for (const [code, city, country, iso, region, lat, lon, rw, pax, lei, biz, cargo] of RAW)
    AP[code] = { code, city, country, iso, region, lat, lon, rw, pax, lei, biz, cargo };
  const AIRPORTS = Object.values(AP), N = AIRPORTS.length;
  AIRPORTS.forEach((a, i) => { a.i = i; });
  const TYPE = Object.fromEntries(FLEET.AIRCRAFT.map(t => [t.id, t]));
  const PROJECT = Object.fromEntries(CONTENT.PROJECTS.map(p => [p.id, p]));

  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  const sum = (a, f) => { let t = 0; for (const x of a) t += f(x); return t; };
  const ok = extra => ({ ok: true, ...extra });
  const no = why => ({ ok: false, why });

  // Seeded random numbers, kept in the save so a game replays the same way.
  function rnd(S) {
    let t = S.seed = (S.seed + 0x6D2B79F5) | 0;
    t = Math.imul(t ^ t >>> 15, 1 | t);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  const pick = (S, a) => a[Math.floor(rnd(S) * a.length)];
  const range = (S, lo, hi) => lo + rnd(S) * (hi - lo);

  // ---------- geography ----------
  const RAD = Math.PI / 180, distC = new Float64Array(N * N);
  const pair = (a, b) => { const i = AP[a].i, j = AP[b].i; return i < j ? i * N + j : j * N + i; };
  function dist(a, b) {
    const k = pair(a, b);
    if (distC[k]) return distC[k];
    const A = AP[a], B = AP[b];
    const s = Math.sin((B.lat - A.lat) * RAD / 2) ** 2 + Math.cos(A.lat * RAD) * Math.cos(B.lat * RAD) * Math.sin((B.lon - A.lon) * RAD / 2) ** 2;
    return (distC[k] = Math.round(12742 * Math.asin(Math.min(1, Math.sqrt(s)))));
  }

  // ---------- fares ----------
  const refFare = {
    y: d => 45 + 0.155 * Math.pow(d, 0.88),
    j: d => refFare.y(d) * (2.2 + Math.min(0.8, d / 10000)),
    f: d => refFare.y(d) * (3.6 + Math.min(2.4, d / 5000)),
    c: d => 400 + 0.3 * d,
  };

  // ---------- the market between two cities: people (and tonnes) per week, each way ----------
  const mktC = new Array(N * N);
  function market(a, b) {
    const k = pair(a, b);
    if (mktC[k]) return mktC[k];
    const A = AP[a], B = AP[b], d = dist(a, b);
    let T = 648 * Math.pow(A.pax * B.pax, 0.62) / Math.pow(1 + d / 1500, 1.3);
    T *= A.iso === B.iso ? (DOMESTIC[A.iso] || 1.7) : A.region === B.region ? 1.1 : 0.85;
    T *= clamp((d - 60) / 390, 0.04, 1) * (0.82 + 0.035 * Math.max(A.lei, B.lei));
    const biz = (A.biz + B.biz) / 20;
    const j = T * (0.03 + 0.09 * Math.pow(biz, 1.3)) * (d > 1500 ? 1 : 0.75);
    const f = T * 0.013 * biz * clamp((d - 1000) / 3000, 0.08, 1);
    // Freight follows passengers, plus a network of its own between the big cargo airports.
    const c = (T * 0.022 * (A.cargo + B.cargo + 1.5) / 8 + 16 * Math.pow(A.cargo * B.cargo, 1.1) / Math.pow(1 + d / 1500, 1.3) * clamp((d - 60) / 390, 0.04, 1)) * (1 + d / 4000);
    return (mktC[k] = { y: T - j - f, j, f, c, total: T });
  }
  // How well other airlines already cover a market. Thin routes are often nearly empty.
  const background = T => 0.2 + 0.4 * Math.min(1, T / 15000);

  function season(S, a, b) {
    const m = date(S).getUTCMonth() + 0.5;
    const one = c => {
      const A = AP[c], amp = A.lei / 10 * (Math.abs(A.lat) < 20 ? 0.1 : 0.28);
      const peak = A.lat < -20 ? 0.5 : A.lat < 20 ? 0.5 : 6.8;
      return 1 + amp * Math.cos((m - peak) / 12 * 2 * Math.PI);
    };
    return (one(a) + one(b)) / 2;
  }
  // The first swing in the freight market is always a boom, so everyone meets it early.
  const freshFreight = t => ({ id: 'steady', mult: 1, until: t + 24 * 45, next: 'boom' });
  const eventMult = (S, a, b) => { let m = 1; for (const e of S.events) if (e.mult && (e.city === a || e.city === b)) m *= e.mult; return m * live.factor(S, 'pax', a, b); };
  const eventCargo = (S, a, b) => { let m = 1; for (const e of S.events) if (e.cargo && (e.city === a || e.city === b)) m *= e.cargo; return m * live.factor(S, 'cargo', a, b); };
  const cargoSeason = S => 1 + 0.04 * Math.cos((date(S).getUTCMonth() + 0.5 - 11) / 12 * 2 * Math.PI);   // peaks before Christmas
  // How far each side of the business is from a normal week, worldwide
  const paxIndex = S => S.econ.mult, cargoIndex = S => S.frt.mult * cargoSeason(S);
  // What cargo pays between two cities today, against a normal week. Aircraft fill up fast, so a rush is mostly about price;
  // the extra tonnes are the smaller part of it.
  const cargoPay = (S, a, b) => Math.min(2.5, eventCargo(S, a, b) * cargoIndex(S));
  const rateFor = (S, a, b, k) => refFare[k](dist(a, b)) * (k === 'c' ? cargoPay(S, a, b) : 1);

  // ---------- cargo space ----------
  // Every aircraft has a hold. Freighters, and passenger aircraft with the seats taken out, also have a main deck:
  // room for the big pallets that never fit under a passenger cabin.
  const BOX = 0.085, BIG = 1.5, DECK = 1.2;   // tonnes a seat makes way for; extra freight and pull a main deck brings
  const mainDeck = (t, cfg) => !t.seats || !!(cfg && cfg.box);
  const cargoOf = (t, cfg) => cfg && cfg.box ? Math.round((t.cargo + t.seats * BOX) * 10) / 10 : t.cargo;
  const spaceOf = (o, k) => k === 'c' ? cargoOf(o.type, o.cfg) : o.cfg[k];
  // Travellers (or tonnes) a week in the market for one class, as it stands today
  const fame = S => 1 + 0.015 * perk(S, 'buzz') + 0.02 * (S.proj.icon || 0);
  function demandOf(S, m, a, b, k, assigns) {
    const all = fame(S);
    if (k !== 'c') return m[k] * eventMult(S, a, b) * S.econ.mult * all * (k === 'y' ? season(S, a, b) : 1);
    let deck = 0, tot = 0; for (const o of assigns) { const s = o.n * cargoOf(o.type, o.cfg); tot += s; if (mainDeck(o.type, o.cfg)) deck += s; }
    return m.c * Math.sqrt(cargoPay(S, a, b)) * all * (1 + 0.05 * perk(S, 'cargo')) * (1 + (tot ? BIG * deck / tot : 0));
  }
  const closed = (S, c) => S.events.some(e => e.closed && e.city === c) || live.shut(S, c);

  // ---------- derived data, rebuilt when the network changes ----------
  const cache = new WeakMap();
  function X(S) {
    let x = cache.get(S);
    if (!x) cache.set(S, x = { dirty: true });
    if (x.dirty) { x.dirty = false; rebuild(S, x); }
    return x;
  }
  const dirty = S => { const x = cache.get(S); if (x) x.dirty = true; };
  function rebuild(S, x) {
    x.route = new Map(S.routes.map(r => [r.id, r]));
    x.plane = new Map(S.planes.map(p => [p.id, p]));
    x.on = new Map(S.routes.map(r => [r.id, []]));
    for (const p of S.planes) for (const q of p.rot) { const l = x.on.get(q.r); if (l) l.push({ p, n: q.n }); }
    x.at = {};
    for (const r of S.routes) for (const c of [r.a, r.b]) (x.at[c] = x.at[c] || []).push(r);
    x.rival = {};
    for (const v of S.rivals) if (!v.dead) for (const q of v.routes) { const k = pair(q.a, q.b); (x.rival[k] = x.rival[k] || []).push({ v, q }); }
    x.freq = new Map(S.routes.map(r => [r.id, sum(x.on.get(r.id), o => o.n)]));
    x.dep = {};
    for (const r of S.routes) x.dep[r.a] = (x.dep[r.a] || 0) + x.freq.get(r.id);
    x.perf = new Map(); x.conn = new Map();
  }
  // Worked out the first time anyone asks after a change.
  function perfOf(S, id) {
    const x = X(S); let q = x.perf.get(id);
    if (!q && x.route.has(id)) x.perf.set(id, q = perf(S, x.route.get(id), x.on.get(id).map(o => ({ type: TYPE[o.p.type], cfg: o.p.cfg, plane: o.p, n: o.n })), x));
    return q;
  }
  const routeById = (S, id) => X(S).route.get(id);
  const planeById = (S, id) => X(S).plane.get(id);
  const planesOn = (S, id) => X(S).on.get(id) || [];
  const routesAt = (S, c) => X(S).at[c] || [];
  const findRoute = (S, a, b) => (X(S).at[a] || []).find(r => (r.a === a && r.b === b) || (r.a === b && r.b === a));
  const rivalsOn = (S, a, b) => X(S).rival[pair(a, b)] || [];
  const isHub = (S, c) => !!S.hubs[c];

  // ---------- quality and brand ----------
  const comfort = (type, cfg) => {
    const used = cfg.y + cfg.j * UNIT.j + cfg.f * UNIT.f;
    return used ? clamp(35 + (type.seats / used - 1) * 260, 20, 98) : 50;
  };
  const planeAge = (S, p) => p.age + (S.t - p.born) / 8766;
  const fleetScore = S => S.planes.length ? clamp(100 - sum(S.planes, p => planeAge(S, p) * 2.1 + (1 - p.cond) * 45) / S.planes.length, 5, 100) : 60;
  const serviceScore = S => clamp(14 + S.policy.service * 16 + (S.policy.pay - 100) * 0.6 + (S.proj.app || 0) * 4, 5, 100);
  function reputation(S) {
    const seated = S.planes.filter(p => !mainDeck(TYPE[p.type], p.cfg)), comf = seated.length ? sum(seated, p => comfort(TYPE[p.type], p.cfg)) / seated.length : 55;
    const parts = { service: serviceScore(S), punctual: clamp((S.otp - 0.5) * 220, 0, 100), comfort: comf, fleet: fleetScore(S) };
    return { parts, target: parts.service * 0.3 + parts.punctual * 0.3 + parts.comfort * 0.2 + parts.fleet * 0.2 };
  }
  const awareAt = (S, c) => S.aware[c] || 0.06;
  const brand = (S, a, b) => 0.45 + 0.75 * (awareAt(S, a) + awareAt(S, b)) / 2;
  function quality(S, type, cfg, plane, old = 0) {
    const age = plane ? planeAge(S, plane) : old;
    return 0.3 * serviceScore(S) + 0.3 * comfort(type, cfg) + 0.3 * S.rep + 0.1 * clamp(100 - age * 3, 10, 100);
  }

  // ---------- demand, load and fares on a route ----------
  // assigns: [{type, cfg, plane?, n}] with n round trips a week.
  function pull(S, a, b, k, fare, assigns) {
    const C = CLS[k]; let A = 0;
    for (const o of assigns) {
      const s = spaceOf(o, k);
      if (!s) continue;
      let q = Math.pow(s / C.ref, C.exp) * o.n;
      if (C.gamma) q *= Math.exp(C.gamma * (quality(S, o.type, o.cfg, o.plane, o.age) - 50) / 50);
      if (o.type.cat === 'sst') q *= 1.8;
      if (k === 'c' && mainDeck(o.type, o.cfg)) q *= DECK;
      A += q;
    }
    if (!A) return 0;
    A *= Math.exp(-C.beta * (fare - 1)) * brand(S, a, b);
    if (k === 'j' || k === 'f') A *= 1 + 0.12 * (lvl(S, a, 'lounge') + lvl(S, b, 'lounge')) + 0.06 * (S.proj.loyalty || 0);
    if (k === 'c') A *= 1 + 0.2 * (lvl(S, a, 'cargo') + lvl(S, b, 'cargo'));
    return A;
  }
  const holdOf = q => q.hold || q.seats * 0.03;      // tonnes a rival's flight has room for
  function rivalPull(S, x, a, b, k) {
    let A = 0;
    for (const { v, q } of x.rival[pair(a, b)] || []) {
      const s = k === 'y' ? q.seats * 0.9 : k === 'j' ? q.seats * 0.07 * v.prem : k === 'f' ? q.seats * 0.012 * v.prem : holdOf(q);
      A += q.freq * Math.pow(s / CLS[k].ref, CLS[k].exp) * Math.exp(-CLS[k].beta * (q.fare - 1)) * Math.exp(CLS[k].gamma * (v.quality - 50) / 50) * 0.9;
    }
    return A;
  }
  const lvl = (S, c, f) => S.hubs[c] ? S.hubs[c][f] : 0;

  // Passengers changing planes at your hub: for every pair of your routes that meet there.
  // Remembered until something in the network changes, because the planner asks for every aircraft type.
  function connections(S, r, freq, x) {
    const key = `${r.id}${r.a}${r.b}${Math.min(freq, 28)}`; let c = x.conn.get(key);
    if (!c) x.conn.set(key, c = connect(S, r, freq, x));
    return c;
  }
  function connect(S, r, freq, x) {
    const out = { y: 0, j: 0, yRev: 0, jRev: 0 };
    if (!freq) return out;
    const d1 = dist(r.a, r.b), boost = 1 + 0.15 * (S.proj.loyalty || 0);
    for (const hub of [r.a, r.b]) {
      if (!S.hubs[hub]) continue;
      const from = hub === r.a ? r.b : r.a;
      for (const o of x.at[hub] || []) {
        if (o.id === r.id) continue;
        const to = o.a === hub ? o.b : o.a, f2 = x.freq.get(o.id);
        if (to === from || !f2) continue;
        const dab = dist(from, to); if (dab < 350) continue;
        const d2 = dist(hub, to), detour = (d1 + d2) / dab; if (detour > 1.5) continue;
        const m = market(from, to);
        const A = Math.min(freq, f2, 28) * 0.24 * Math.exp(-4.5 * (detour - 1)) * brand(S, from, to) * boost;
        const base = m.total / CLS.y.ref, share = A / (A + base * (background(m.total) + 0.9) + rivalPull(S, x, from, to, 'y') + 1);
        const leg = d1 / (d1 + d2) * 0.9;
        const y = m.y * share, j = m.j * share;
        out.y += y; out.yRev += y * leg * refFare.y(dab); out.j += j; out.jRev += j * leg * refFare.j(dab);
      }
    }
    return out;
  }

  const spill = x => x <= 0 ? 0 : x / Math.pow(1 + Math.pow(x, 5), 0.2);  // demand/capacity -> share of seats sold

  // People pay about twice as much to fly supersonic
  const sstLift = assigns => assigns.some(o => o.type.cat === 'sst') ? sum(assigns, o => o.n * (o.type.cat === 'sst' ? 2.1 : 1)) / sum(assigns, o => o.n) : 1;

  // Everything the planner and the flights need to know about a route in a normal week.
  function perf(S, r, assigns, x) {
    x = x || X(S);
    const d = dist(r.a, r.b), m = market(r.a, r.b), freq = sum(assigns, o => o.n);
    const mult = eventMult(S, r.a, r.b) * S.econ.mult * (1 + 0.015 * perk(S, 'buzz')), sea = season(S, r.a, r.b);
    const conn = connections(S, r, freq, x);
    const out = { d, freq, demand: {}, cap: {}, lf: {}, fare: {}, share: {}, conn: conn.y + conn.j, market: m, season: sea };
    for (const k of K) {
      const cap = sum(assigns, o => o.n * spaceOf(o, k)), C = CLS[k];
      const T = demandOf(S, m, r.a, r.b, k, assigns), base = T / C.ref;
      const A = pull(S, r.a, r.b, k, r.fare[k], assigns);
      const riv = rivalPull(S, x, r.a, r.b, k);
      const local = A ? T * A / (A + riv + base * (background(m.total) + 0.3)) : 0;
      const cn = (k === 'y' ? conn.y : k === 'j' ? conn.j : 0) * mult, cnRev = (k === 'y' ? conn.yRev : k === 'j' ? conn.jRev : 0) * mult;
      const D = cap ? local + cn : 0;
      const sstM = sstLift(assigns);
      out.demand[k] = D; out.cap[k] = cap; out.lf[k] = cap ? spill(D / cap) : 0;
      out.fare[k] = D ? (local * r.fare[k] * rateFor(S, r.a, r.b, k) * (k === 'c' ? 1 : sstM) + cnRev * Math.min(1.1, r.fare[k])) / D : rateFor(S, r.a, r.b, k) * r.fare[k];
      out.share[k] = A ? A / (A + riv + base * background(m.total)) : 0;
    }
    return out;
  }

  // ---------- time and cost of a flight ----------
  const blockTime = (t, d) => d / t.speed + (t.cat === 'prop' ? 0.35 : 0.5);
  const turnTime = (S, t) => (0.3 + (t.seats || t.cargo * 5) / 340 + (t.mtow > 150 ? 0.4 : 0)) * (1 - 0.1 * (S.proj.turns || 0)) * (1 - 0.04 * perk(S, 'turn'));
  const cycleTime = (S, t, d) => 2 * (blockTime(t, d) + turnTime(S, t));
  const maxTrips = (S, t, d) => Math.floor(PLANE_HOURS / cycleTime(S, t, d));
  const fuelPrice = S => S.fuel.hedge && S.fuel.hedge.until > S.t ? S.fuel.hedge.price : S.fuel.price;
  // What each extra passenger (or tonne) adds to a flight's costs
  const PAX_FEE = 15, TONNE_FEE = 28, SERVICE = [0, 1, 3.5, 7, 13, 22];
  const feeCut = (S, a, b) => (1 - 0.03 * perk(S, 'fees')) * live.factor(S, 'fees', a, b);
  const serviceEach = (S, bt) => SERVICE[S.policy.service] * (0.6 + Math.min(2.4, bt / 4));
  // old: the age of an aircraft you don't have yet, because leased ones can arrive years old
  function flightCost(S, t, cfg, a, b, pax, tonnes, plane, old = 0) {
    const d = dist(a, b), bt = blockTime(t, d), age = plane ? planeAge(S, plane) : old;
    const pilots = 2 + (bt > 8 ? 1 : 0) + (bt > 12.5 ? 1 : 0), seats = cfg.y + cfg.j + cfg.f;
    const cabin = seats > 19 ? Math.ceil(seats / 45) * (bt > 8 ? 1.3 : 1) : 0;
    const pilotPay = t.mtow < 10 ? 60 : t.cat === 'prop' ? 140 : t.mtow > 120 ? 560 : 260;
    return {
      fuel: (d * t.burn + t.mtow * 9) * fuelPrice(S) * live.factor(S, 'fuel', a, b) * (1 - 0.03 * (S.proj.eco || 0)) * (1 - 0.04 * (S.proj.saf || 0)) * (1 - 0.02 * perk(S, 'fuel')) * (1 + Math.min(0.12, age * 0.004)),
      crew: bt * (pilots * pilotPay + cabin * 66) * S.policy.pay / 100 * (1 - 0.03 * perk(S, 'crew')) * (1 - 0.03 * (S.proj.acad || 0)),
      airport: (t.mtow * 7 * (0.7 + AP[b].pax / 90) + pax * PAX_FEE + tonnes * TONNE_FEE + 0.6 * Math.sqrt(t.mtow / 50) * d) * feeCut(S, a, b),
      maint: bt * 125 * Math.pow(t.mtow, 0.48) * (0.75 + age * 0.085) * (t.cat === 'sst' ? 3.5 : t.mtow < 10 ? 0.6 : 1) * (0.7 + 0.15 * S.policy.maint) * (1 - 0.03 * perk(S, 'care')) * live.factor(S, 'wear', a, b),
      service: pax * serviceEach(S, bt),
    };
  }
  const salesCut = S => 0.07 - 0.02 * (S.proj.app || 0);

  const leaseRate = (S, p) => p.rate;
  const hoursUsed = (S, p) => sum(p.rot, q => { const r = routeById(S, q.r); return r ? q.n * cycleTime(S, TYPE[p.type], dist(r.a, r.b)) : 0; });

  // Weekly forecast for a route with a given set of aircraft. Used by every planning screen.
  function forecast(S, r, assigns, x) {
    const p = perf(S, r, assigns, x), rev = {}, cost = { fuel: 0, crew: 0, airport: 0, maint: 0, service: 0, sales: 0, lease: 0 };
    let total = 0, pax = 0, seats = 0;
    for (const k of K) { rev[k] = 2 * p.cap[k] * p.lf[k] * p.fare[k]; total += rev[k]; }
    for (const o of assigns) {
      const n = o.cfg.y * p.lf.y + o.cfg.j * p.lf.j + o.cfg.f * p.lf.f, tn = cargoOf(o.type, o.cfg) * p.lf.c;
      const c1 = flightCost(S, o.type, o.cfg, r.a, r.b, n, tn, o.plane, o.age), c2 = flightCost(S, o.type, o.cfg, r.b, r.a, n, tn, o.plane, o.age);
      for (const k in c1) cost[k] += (c1[k] + c2[k]) * o.n;
      pax += 2 * n * o.n; seats += 2 * o.n * (o.cfg.y + o.cfg.j + o.cfg.f);
      const rate = o.plane ? (o.plane.own === 'lease' ? o.plane.rate : 0) : (o.rate === undefined ? o.type.price * LEASE_WEEKLY : o.rate);
      cost.lease += rate * Math.min(1, o.n * cycleTime(S, o.type, p.d) / PLANE_HOURS);
    }
    cost.sales = total * salesCut(S);
    const spend = sum(Object.values(cost), v => v);
    return { ...p, rev, cost, total, spend, profit: total - spend, pax, seats, load: seats ? pax / seats : p.lf.c };
  }

  // The best fare multiplier for each class: classes don't affect each other, so search them one by one.
  // This must count money exactly as perf() and forecast() do. People changing planes don't leave when the fare rises,
  // but they also never pay more than 1.1 times their own fare, so they can't justify a high fare for everyone else.
  function bestFares(S, r, assigns, x) {
    x = x || X(S);
    const best = { ...r.fare };
    const d = dist(r.a, r.b), conn = connections(S, r, sum(assigns, o => o.n), x), m = market(r.a, r.b);
    const mult = eventMult(S, r.a, r.b) * S.econ.mult * fame(S), sstM = sstLift(assigns);
    for (const k of K) {
      const cap = sum(assigns, o => o.n * spaceOf(o, k)); if (!cap) continue;
      const T = demandOf(S, m, r.a, r.b, k, assigns), O = rivalPull(S, x, r.a, r.b, k) + T / CLS[k].ref * (background(m.total) + 0.3);
      const A1 = pull(S, r.a, r.b, k, 1, assigns), cn = (k === 'y' ? conn.y : k === 'j' ? conn.j : 0) * mult;
      const cnRev = (k === 'y' ? conn.yRev : k === 'j' ? conn.jRev : 0) * mult, ref = rateFor(S, r.a, r.b, k) * (k === 'c' ? 1 : sstM), keep = 1 - salesCut(S);
      const cut = feeCut(S, r.a, r.b), unit = k === 'c' ? TONNE_FEE * cut : PAX_FEE * cut + sum(assigns, o => o.n * o.cfg[k] * serviceEach(S, blockTime(o.type, d))) / cap;
      const earns = f => {
        const A = A1 * Math.exp(-CLS[k].beta * (f - 1)), local = A ? T * A / (A + O) : 0, D = local + cn;
        return D ? cap * spill(D / cap) * ((local * f * ref + cnRev * Math.min(1.1, f)) / D * keep - unit) : 0;
      };
      // In steps of 5%, then 1% around the best one
      let top = -Infinity, at = 100;
      const tryAt = q => { const v = earns(q / 100); if (v > top) { top = v; at = q; } };
      for (let q = FARE_MIN * 100; q <= FARE_MAX * 100; q += 5) tryAt(q);
      for (let mid = at, q = Math.max(FARE_MIN * 100, mid - 4); q <= Math.min(FARE_MAX * 100, mid + 4); q++) tryAt(q);
      best[k] = at / 100;
    }
    return best;
  }

  // ---------- cabins ----------
  const PRESETS = {
    dense: { name: 'All economy, tight', f: 0, j: 0, fill: 1 },
    eco: { name: 'All economy', f: 0, j: 0, fill: 0.9 },
    two: { name: 'Two-class', f: 0, j: 0.2, fill: 0.92 },
    three: { name: 'Three-class', f: 0.07, j: 0.25, fill: 0.92 },
    prem: { name: 'Premium-heavy', f: 0.14, j: 0.46, fill: 0.88 },
    box: { name: 'Cargo cabin', box: true },
  };
  function presetCfg(t, id) {
    if (!t.seats) return { y: 0, j: 0, f: 0 };
    if (id === 'box') return { y: 0, j: 0, f: 0, box: true };
    const p = PRESETS[id], room = t.seats * p.fill;
    const f = Math.floor(room * p.f / UNIT.f), j = Math.floor(room * p.j / UNIT.j);
    return { f, j, y: Math.max(0, Math.floor(room - f * UNIT.f - j * UNIT.j)) };
  }
  const defaultCfg = t => presetCfg(t, t.cat === 'sst' || t.id === 'a35u' ? 'prem' : t.cat === 'wb' ? 'two' : t.cat === 'nb' ? 'two' : 'eco');
  const cfgUnits = c => c.y + c.j * UNIT.j + c.f * UNIT.f;
  const cfgOk = (t, c) => c.box ? t.seats > 0 && !(c.y + c.j + c.f) : cfgUnits(c) <= t.seats + 0.01 && (t.seats === 0 || c.y + c.j + c.f > 0) && ['y', 'j', 'f'].every(k => c[k] >= 0 && Number.isInteger(c[k]));

  // ---------- prices ----------
  const value = (t, age, cond) => t.price * Math.max(t.cat === 'sst' ? 0.45 : 0.07, Math.pow(0.95, age)) * (0.7 + 0.3 * cond);
  const planeValue = (S, p) => value(TYPE[p.type], planeAge(S, p), p.cond);
  const year = S => date(S).getUTCFullYear();
  const onSale = (S, t) => t.from <= year(S);
  const newBuild = (S, t) => onSale(S, t) && !t.to;
  // Types that went out of production recently can still be leased; you get the newest airframe left.
  // Older ones only turn up on the used market.
  const leasable = (S, t) => onSale(S, t) && (!t.to || year(S) - t.to <= 12) && t.cat !== 'sst';
  // Lessors trust an airline with a track record, and ask for a smaller deposit.
  const depositWeeks = S => clamp(34 - creditScore(S) * 0.3, 8, 26);
  const leaseAge = (S, t) => t.to ? Math.max(1, Math.min(28, year(S) - t.to + 1)) : 0;
  const leaseTerms = (S, t) => {
    const age = leaseAge(S, t), v = value(t, age, 0.95), rate = v * (LEASE_WEEKLY + age * 0.0001) * (1 - 0.03 * perk(S, 'lease'));
    return { age, rate, deposit: Math.round(rate * depositWeeks(S) / 1e3) * 1e3 };
  };
  const leadDays = t => ({ prop: 7, rj: 12, nb: 18, wb: 28, sst: 40, f: 20 })[t.cat];
  const bulk = n => n >= 10 ? 0.12 : n >= 5 ? 0.07 : n >= 3 ? 0.04 : 0;
  const routeCost = (S, a, b) => Math.round((25e3 + AP[b].pax * 3500 + dist(a, b) * 12) * thrift(S) / 1000) * 1000;
  const thrift = S => 1 - 0.06 * perk(S, 'build');
  const hubCost = (S, c) => Math.round((2.5e6 + AP[c].pax * 90e3) * thrift(S) * Math.pow(1.45, Object.keys(S.hubs).length - 1) / 1e5) * 1e5;
  const FACILITY = {
    gates: { name: 'Terminal', max: 6, base: 2.2e6, grow: 2.6 },
    lounge: { name: 'Lounge', max: 3, base: 1.8e6, grow: 3 },
    hangar: { name: 'Hangar', max: 3, base: 3e6, grow: 2.6 },
    cargo: { name: 'Cargo centre', max: 3, base: 2.4e6, grow: 2.8 },
  };
  const facilityCost = (S, c, f) => Math.round(FACILITY[f].base * Math.pow(FACILITY[f].grow, S.hubs[c][f] - (f === 'gates' ? 1 : 0)) * (0.7 + AP[c].pax / 90) * thrift(S) / 1e5) * 1e5;

  // ---------- books ----------
  const REV = ['y', 'j', 'f', 'c', 'other'], COST = ['fuel', 'crew', 'airport', 'maint', 'service', 'sales', 'lease', 'staff', 'ads', 'interest'];
  const blank = () => ({ rev: Object.fromEntries(REV.map(k => [k, 0])), cost: Object.fromEntries(COST.map(k => [k, 0])), invest: 0, pax: 0, tonnes: 0, seats: 0, flights: 0, late: 0, cancelled: 0, prize: 0 });
  const total = o => { let t = 0; for (const k in o) t += o[k]; return t; };
  const profitOf = w => total(w.rev) - total(w.cost);
  function pay(S, cat, amt) { S.cash -= amt; S.wk.cost[cat] += amt; }
  function earn(S, cat, amt) { S.cash += amt; S.wk.rev[cat] += amt; }
  function invest(S, amt) { S.cash -= amt; S.wk.invest += amt; }
  const debt = S => sum(S.loans, l => l.left);
  function netWorth(S) {
    return S.cash - debt(S) + sum(S.planes, p => p.own === 'owned' ? planeValue(S, p) : p.deposit || 0) + sum(S.orders, o => o.paid) + S.sunk * 0.5;
  }
  const lastProfits = (S, n) => { const h = S.hist.slice(-n); return h.length ? sum(h, w => total(w.rev) - total(w.cost)) / h.length : 0; };
  const airlineValue = S => Math.max(0, netWorth(S) + Math.max(0, lastProfits(S, 13)) * 104 * Math.min(1, S.hist.length / 13));
  function creditScore(S) {
    const worth = Math.max(1, netWorth(S)), lev = debt(S) / (debt(S) + Math.max(worth, 1e6));
    const prof = lastProfits(S, 8);
    return Math.round(clamp(46 - lev * 45 + (prof > 0 ? 14 : prof < 0 ? -14 : 0) + Math.min(40, S.hist.length * 0.5), 5, 100));
  }
  const creditLimit = S => Math.max(0, Math.round((6e6 * S.diff.credit + Math.max(0, netWorth(S)) * 0.6 + Math.max(0, lastProfits(S, 8)) * 40) / 1e5) * 1e5);
  const loanRate = (S, years) => 0.035 + (100 - creditScore(S)) / 100 * 0.09 + years * 0.0025;
  const loanRoom = S => Math.max(0, creditLimit(S) - debt(S));
  const overdraft = S => 2e6 + creditLimit(S) * 0.15;

  // ---------- calendar ----------
  const date = S => new Date(EPOCH + Math.floor(S.t) * 36e5);
  const day = S => Math.floor(S.t / 24);

  // ---------- new game ----------
  const DIFF = {
    easy: { id: 'easy', name: 'Backed', cash: 45e6, credit: 2.5, rival: 0.6, text: 'Wealthy investors and gentle rivals.' },
    normal: { id: 'normal', name: 'Start-up', cash: 14e6, credit: 1, rival: 1, text: 'Enough for a few leases and one good idea.' },
    hard: { id: 'hard', name: 'Shoestring', cash: 5e6, credit: 0.5, rival: 1.4, text: 'Aggressive rivals. Every seat counts.' },
    free: { id: 'free', name: 'Sandbox', cash: 5e9, credit: 100, rival: 0.7, text: 'Every country is open. Build whatever you like.' },
  };
  function newGame({ name, code, livery, home, diff = 'normal', seed }) {
    const S = {
      v: 1, seed: (seed === undefined ? Math.floor(Math.random() * 2 ** 31) : seed) | 0, t: 6, nextId: 1,
      name, code, livery, home, diff: DIFF[diff], cash: DIFF[diff].cash, sunk: 0,
      hubs: { [home]: { gates: 1, lounge: 0, hangar: 0, cargo: 0 } },
      routes: [], planes: [], orders: [], loans: [], used: [],
      aware: { [home]: 0.4 }, rep: 50, otp: 0.82,
      policy: { service: 3, pay: 100, maint: 2, ads: 0, autoCheck: true, checkAt: 0.5 },
      proj: {}, projNow: null,
      fuel: { price: 0.8, base: 0.8, hist: [0.8], hedge: null },
      econ: { mult: 1, id: 'steady', until: 24 * 120 }, frt: freshFreight(0), mkt: [],
      events: [], invites: [], news: [], rivals: [], done: [],
      wk: blank(), hist: [], broke: 0, over: false,
      stats: { pax: 0, tonnes: 0, flights: 0, earned: 0, longest: 0, visited: [home], ...live.freshStats() }, rights: permits.fresh(home, diff),
      ...freshGame(), ...live.fresh(0),
    };
    // Your home country starts out knowing you a little.
    for (const a of AIRPORTS) if (a.iso === AP[home].iso && a.code !== home) S.aware[a.code] = 0.22;
    seedRivals(S);
    refreshUsed(S, 14);
    news(S, 'good', `${name} is founded in ${AP[home].city}. The hangar is empty and the phones are quiet.`, { city: home });
    return S;
  }
  function news(S, kind, text, ref) { S.news.unshift({ id: S.nextId++, t: S.t, kind, text, ref: ref || null }); if (S.news.length > 90) S.news.length = 90; }

  // ---------- your decisions ----------
  const defaultFare = () => ({ y: 1, j: 1, f: 1, c: 1 });
  function whyNotFly(t, a, b) {
    const d = dist(a, b);
    if (t.range < d) return `Range is ${t.range.toLocaleString('en')} km; this route is ${d.toLocaleString('en')} km.`;
    for (const c of [a, b]) if (AP[c].rw < t.rw) return `Needs a ${t.rw.toLocaleString('en')} m runway; ${AP[c].city} has ${AP[c].rw.toLocaleString('en')} m.`;
    return '';
  }
  function canOpen(S, a, b) {
    if (!isHub(S, a)) return no(`Routes start from one of your hubs. ${AP[a].city} isn’t one.`);
    if (a === b) return no('Pick a different destination.');
    if (findRoute(S, a, b)) return no('You already fly this route.');
    if (dist(a, b) < 80) return no('These airports are too close together.');
    const q = permits.steps(S, a, b)[0]; if (q) return no(permits.say(S, q));
    if (S.cash < routeCost(S, a, b)) return no('Not enough cash for the launch costs.');
    return ok();
  }
  function openRoute(S, a, b, fare) {
    const c = canOpen(S, a, b); if (!c.ok) return c;
    invest(S, routeCost(S, a, b));
    const r = { id: S.nextId++, a, b, fare: { ...defaultFare(), ...fare }, opened: S.t, auto: !!S.proj.revenue, wk: rwk(), last: null, hist: [] };
    S.routes.push(r);
    S.aware[b] = Math.max(S.aware[b] || 0, 0.12);
    if (!S.stats.visited.includes(b)) { S.stats.visited.push(b); addXp(S, 50); }
    dirty(S);
    news(S, 'route', `Route opened: ${AP[a].city} to ${AP[b].city}.`, { route: r.id });
    const inv = S.invites.find(i => i.city === b && !i.took);
    if (inv) { inv.took = true; earn(S, 'other', inv.bonus); news(S, 'good', `${AP[b].city} airport pays its $${Math.round(inv.bonus / 1e3).toLocaleString('en')}K welcome bonus.`, { city: b }); S.invites = S.invites.filter(i => i !== inv); }
    return ok({ route: r });
  }
  const rwk = () => ({ rev: 0, cost: 0, pax: 0, seats: 0, tonnes: 0, flights: 0 });
  function closeRoute(S, id) {
    const r = routeById(S, id); if (!r) return no('No such route.');
    S.routes = S.routes.filter(q => q.id !== id);
    for (const p of S.planes) if (p.rot.some(q => q.r === id)) { p.rot = p.rot.filter(q => q.r !== id); replan(S, p); }
    dirty(S);
    news(S, 'route', `Route closed: ${AP[r.a].city} to ${AP[r.b].city}.`, { city: r.b });
    return ok();
  }
  function setFare(S, id, k, v) { const r = routeById(S, id); r.fare[k] = clamp(Math.round(v * 100) / 100, FARE_MIN, FARE_MAX); dirty(S); return ok(); }
  const assignsOf = (S, id) => planesOn(S, id).map(o => ({ type: TYPE[o.p.type], cfg: o.p.cfg, plane: o.p, n: o.n }));
  function optimiseFares(S, id) { const r = routeById(S, id); r.fare = bestFares(S, r, assignsOf(S, id)); dirty(S); return ok(); }

  const gateCap = (S, c) => GATES[S.hubs[c].gates];
  const departures = (S, c) => X(S).dep[c] || 0;
  // How many round trips a week this aircraft could add on this route, and what stops it adding more.
  function room(S, p, r) {
    const t = TYPE[p.type], why = whyNotFly(t, r.a, r.b);
    if (why) return { n: 0, why };
    if (p.base !== r.a && p.rot.length) return { n: 0, why: `Based in ${AP[p.base].city}, busy with other routes.` };
    const cur = (p.rot.find(q => q.r === r.id) || { n: 0 }).n;
    const cyc = cycleTime(S, t, dist(r.a, r.b)), free = PLANE_HOURS - hoursUsed(S, p) + cur * cyc;
    const byTime = Math.floor(free / cyc + 1e-6), byGate = gateCap(S, r.a) - departures(S, r.a) + cur;
    if (byTime < 1) return { n: 0, why: 'No hours left in its week.' };
    if (byGate < 1) return { n: 0, why: `${AP[r.a].city} terminal is full. Extend it in Hubs.` };
    return { n: Math.min(byTime, byGate), why: '' };
  }
  function assign(S, planeId, routeId, n) {
    const p = planeById(S, planeId), r = routeById(S, routeId);
    if (!p || !r) return no('That aircraft or route no longer exists.');
    n = Math.max(0, Math.round(n));
    if (n) {
      const q = room(S, p, r);
      if (!q.n) return no(q.why);
      n = Math.min(n, q.n);
      if (!p.rot.length) p.base = r.a;
    }
    const cur = p.rot.find(q => q.r === routeId);
    if (!n) p.rot = p.rot.filter(q => q.r !== routeId);
    else if (cur) cur.n = n; else p.rot.push({ r: routeId, n });
    replan(S, p); dirty(S);
    return ok({ n });
  }
  // A new timetable starts with the next departure; an aircraft in the air finishes its trip first.
  function replan(S, p) { delete p.cyc; if (p.leg && p.leg.out && S.t < p.leg.dep) p.leg = null; }

  const REG = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const regOf = S => { let n = S.nextId * 7919 % 13824, s = ''; for (let i = 0; i < 3; i++) { s += REG[n % 24]; n = Math.floor(n / 24); } return `${(S.code || 'AM').toUpperCase()}-${s}`; };
  function addPlane(S, o) {
    const p = { id: S.nextId++, reg: regOf(S), type: o.type, own: o.own, rate: o.rate || 0, deposit: o.deposit || 0, cfg: o.cfg, age: o.age || 0, born: S.t, cond: o.cond === undefined ? 1 : o.cond,
      base: o.base, rot: [], leg: null, free: S.t, check: null, wk: { rev: 0, cost: 0, hours: 0 }, last: null, total: 0 };
    S.planes.push(p); dirty(S);
    return p;
  }
  function acquire(S, { type, cfg, how, base, n = 1, route, trips }) {
    const t = TYPE[type];
    if (!onSale(S, t)) return no(`The ${t.name} enters service in ${t.from}.`);
    if (!isHub(S, base)) return no('Aircraft need a hub to live at.');
    if (!cfgOk(t, cfg)) return no('That cabin doesn’t fit.');
    if (how === 'lease') {
      if (!leasable(S, t)) return no(`Nobody leases out the ${t.name} any more. Look on the used market.`);
      const L = leaseTerms(S, t);
      if (S.cash < L.deposit * n) return no('Not enough cash for the deposit.');
      const planes = [];
      for (let i = 0; i < n; i++) { invest(S, L.deposit); planes.push(addPlane(S, { type, own: 'lease', rate: L.rate, deposit: L.deposit, cfg: { ...cfg }, age: L.age, cond: t.to ? 0.92 : 1, base })); }
      news(S, 'plane', n > 1 ? `${n} leased ${t.full}s arrive in ${AP[base].city}.` : `A leased ${t.full} arrives in ${AP[base].city}.`, { plane: planes[0].id });
      return ok({ planes });
    }
    if (!newBuild(S, t)) return no(`The ${t.name} is out of production. Lease one or look for a used one.`);
    const each = t.price * (1 - bulk(n));
    if (S.cash < each * n) return no('Not enough cash.');
    for (let i = 0; i < n; i++) { invest(S, each); S.orders.push({ id: S.nextId++, type, cfg: { ...cfg }, base, paid: each, route: route || 0, trips: trips || 0, eta: S.t + (leadDays(t) + i * 2) * 24 }); }
    news(S, 'plane', `${n} new ${t.full}${n > 1 ? 's' : ''} ordered. First delivery in ${leadDays(t)} days.`);
    return ok({});
  }
  function buyUsed(S, offerId, base) {
    const o = S.used.find(u => u.id === offerId); if (!o) return no('Someone else bought it.');
    if (S.cash < o.price) return no('Not enough cash.');
    invest(S, o.price); S.used = S.used.filter(u => u !== o);
    const p = addPlane(S, { type: o.type, own: 'owned', cfg: { ...o.cfg }, age: o.age, cond: o.cond, base });
    news(S, 'plane', `A used ${TYPE[o.type].full} joins the fleet as ${p.reg}.`, { plane: p.id });
    return ok({ plane: p });
  }
  function refreshUsed(S, n) {
    const pool = FLEET.AIRCRAFT.filter(t => t.from <= year(S) - 3 && t.id !== 'ovtr');
    while (S.used.length < n) {
      const t = pick(S, pool), last = t.to || year(S) - 3;
      const age = clamp(year(S) - range(S, Math.max(t.from, last - 14), last), 2, 45), cond = range(S, 0.45, 0.92);
      S.used.push({ id: S.nextId++, type: t.id, age: +age.toFixed(1), cond, cfg: presetCfg(t, t.cat === 'sst' ? 'prem' : pick(S, ['dense', 'eco', 'two'])),
        price: Math.round(value(t, age, cond) * range(S, 0.8, 1.12) / 1e4) * 1e4, until: S.t + range(S, 14, 60) * 24 });
    }
  }
  const salePrice = (S, p) => Math.round(planeValue(S, p) * 0.92 / 1e4) * 1e4;
  function disposePlane(S, id) {
    const p = planeById(S, id); if (!p) return no('No such aircraft.');
    if ((p.check || p.due || {}).kind === 'charter') return no('It’s out on charter. Wait until it’s home.');
    const t = TYPE[p.type]; let back;
    if (p.own === 'owned') { back = salePrice(S, p); S.cash += back; S.wk.invest -= back; }
    else { back = Math.round(p.deposit * clamp((p.cond - 0.2) / 0.5, 0, 1)); S.cash += back; S.wk.invest -= back; }
    S.planes = S.planes.filter(q => q !== p); dirty(S);
    news(S, 'plane', p.own === 'owned' ? `${p.reg}, a ${t.name}, is sold.` : `${p.reg}, a ${t.name}, goes back to the lessor.`);
    return ok({ back });
  }
  const buyoutPrice = (S, p) => Math.round(planeValue(S, p) * 1.03 / 1e4) * 1e4 - p.deposit;
  function buyout(S, id) {
    const p = planeById(S, id), cost = buyoutPrice(S, p);
    if (p.own !== 'lease') return no('You already own it.');
    if (S.cash < cost) return no('Not enough cash.');
    invest(S, cost); p.own = 'owned'; p.rate = 0; p.deposit = 0; dirty(S);
    return ok();
  }
  // Several leases at once: every one of them, or none
  function buyouts(S, ids) {
    const list = [...new Set(ids)].map(id => planeById(S, id)).filter(p => p && p.own === 'lease'), cost = sum(list, p => buyoutPrice(S, p)), saves = sum(list, p => p.rate);
    if (!list.length) return no('Choose at least one leased aircraft.');
    if (S.cash < cost) return no('Not enough cash for all of them.');
    for (const p of list) buyout(S, p.id);
    return ok({ n: list.length, cost, saves });
  }
  // Seats come out, and go back in, on rails: far cheaper than a new cabin.
  const swapCost = t => Math.round(t.seats * 300 / 1e3) * 1e3, SWAP_DAYS = 2;
  function swapCabin(S, id) {
    const p = planeById(S, id), t = TYPE[p.type], cost = swapCost(t);
    if (!t.seats) return no('Freighters have no seats to take out.');
    if (p.check || p.due) return no('Work is already planned.');
    if (S.cash < cost) return no('Not enough cash.');
    invest(S, cost); if (p.cfg.box) p.cfg = p.stow || defaultCfg(t); else { p.stow = p.cfg; p.cfg = presetCfg(t, 'box'); }
    p.due = { kind: 'refit', days: SWAP_DAYS }; dirty(S); startWork(S, p);
    return ok();
  }
  const refitCost = (cfg, t) => cfg.box ? swapCost(t) : Math.round((cfg.y * 1500 + cfg.j * 14e3 + cfg.f * 45e3) / 1e3) * 1e3;
  function refit(S, id, cfg) {
    const p = planeById(S, id), t = TYPE[p.type], cost = refitCost(cfg, t);
    if (!cfgOk(t, cfg)) return no('That cabin doesn’t fit.');
    if (p.check) return no('It’s already in the hangar.');
    if (S.cash < cost) return no('Not enough cash.');
    invest(S, cost); if (cfg.box && !p.cfg.box) p.stow = p.cfg; p.cfg = { ...cfg }; p.due = { kind: 'refit', days: cfg.box ? SWAP_DAYS : 3 }; dirty(S); startWork(S, p);
    return ok();
  }
  const checkCost = (S, p) => Math.round(TYPE[p.type].price * 0.009 * (1 + planeAge(S, p) * 0.02) * (1.1 - p.cond * 0.6) * (1 - 0.12 * lvl(S, p.base, 'hangar')) / 1e3) * 1e3;
  const checkDays = (S, p) => 5 - lvl(S, p.base, 'hangar') + live.slowWork(S);
  function sendCheck(S, id) {
    const p = planeById(S, id);
    if (p.check || p.due) return no('Work is already planned.');
    p.due = { kind: 'check', days: checkDays(S, p) }; startWork(S, p);
    return ok();
  }
  // Work starts as soon as the aircraft is home.
  function startWork(S, p) {
    if (!p.due || p.check) return;
    if (p.leg && !(p.leg.out && S.t < p.leg.dep)) return;
    p.leg = null;
    if (p.due.kind === 'check') pay(S, 'maint', checkCost(S, p));
    p.check = { kind: p.due.kind, until: S.t + p.due.days * 24 }; p.free = p.check.until; p.due = null;
  }

  function openHub(S, c) {
    if (isHub(S, c)) return no('Already a hub.'); if (!permits.has(S, c)) return no(`You need traffic rights for ${permits.the(AP[c].iso)} first.`);
    const cost = hubCost(S, c); if (S.cash < cost) return no('Not enough cash.');
    invest(S, cost); S.sunk += cost;
    S.hubs[c] = { gates: 1, lounge: 0, hangar: 0, cargo: 0 }; S.aware[c] = Math.max(S.aware[c] || 0, 0.3);
    if (!S.stats.visited.includes(c)) S.stats.visited.push(c);
    addXp(S, 200); dirty(S); news(S, 'good', `${AP[c].city} becomes a hub.`, { city: c });
    return ok();
  }
  function upgradeHub(S, c, f) {
    if (S.hubs[c][f] >= FACILITY[f].max) return no('Fully built.');
    const cost = facilityCost(S, c, f); if (S.cash < cost) return no('Not enough cash.');
    invest(S, cost); S.sunk += cost; S.hubs[c][f]++; dirty(S);
    news(S, 'good', `${AP[c].city}: ${FACILITY[f].name.toLowerCase()} extended to level ${S.hubs[c][f]}.`, { city: c });
    return ok();
  }
  function borrow(S, amount, years) {
    if (amount > loanRoom(S) + 1) return no('The bank won’t lend that much yet.');
    if (amount < 1e5) return no('The smallest loan is $100,000.');
    const rate = loanRate(S, years), weeks = years * 52, i = rate / 52;
    S.loans.push({ id: S.nextId++, amount, left: amount, rate, weekly: amount * i / (1 - Math.pow(1 + i, -weeks)) });
    S.cash += amount;
    return ok();
  }
  function repay(S, id, amount) {
    const l = S.loans.find(q => q.id === id); if (!l) return no('No such loan.');
    amount = Math.min(amount === undefined ? l.left : amount, l.left);
    if (S.cash < amount) return no('Not enough cash.');
    S.cash -= amount; l.left -= amount; S.loans = S.loans.filter(q => q.left > 1);
    return ok();
  }
  const campaignCost = c => Math.round((60e3 + AP[c].pax * 9e3) / 1e4) * 1e4;
  function campaign(S, c) {
    const cost = campaignCost(c); if (S.cash < cost) return no('Not enough cash.');
    pay(S, 'ads', cost); S.aware[c] = clamp(awareAt(S, c) + 0.22, 0, 1); dirty(S);
    news(S, 'good', `An advertising campaign starts in ${AP[c].city}.`, { city: c });
    return ok();
  }
  function setPolicy(S, k, v) {
    if (k === 'pay' && S.pact && S.pact.until > S.t) v = Math.max(v, S.pact.pay);   // what you promised your crews
    S.policy[k] = v; dirty(S); return ok(); }
  const adBudget = S => [0, 15e3, 45e3, 120e3, 300e3][S.policy.ads] * (0.4 + Math.sqrt(S.routes.length) / 3);
  const projCost = (S, id) => PROJECT[id].cost[S.proj[id] || 0];
  function startProject(S, id) {
    const P = PROJECT[id], l = S.proj[id] || 0;
    if (S.projNow) return no('One project at a time.');
    if (l >= P.cost.length) return no('Already finished.');
    if (S.cash < P.cost[l]) return no('Not enough cash.');
    invest(S, P.cost[l]); S.projNow = { id, from: S.t, until: S.t + P.days * 24 };
    return ok();
  }
  const hedgeCost = S => Math.max(5e4, fuelWeekly(S) * 0.35);
  const fuelWeekly = S => S.hist.length ? S.hist[S.hist.length - 1].cost.fuel : 0;
  function hedge(S) {
    const cost = hedgeCost(S);
    if (S.fuel.hedge && S.fuel.hedge.until > S.t) return no('You already have a fuel contract.');
    if (S.cash < cost) return no('Not enough cash.');
    pay(S, 'fuel', cost); S.fuel.hedge = { price: S.fuel.price, until: S.t + 26 * WEEK };
    return ok();
  }

  // ---------- rivals ----------
  function seedRivals(S) {
    for (const R of CONTENT.RIVALS) {
      const v = { id: R.id, name: R.name, code: R.code, hub: R.hub, hub2: R.hub2, style: R.style, color: R.color, quality: R.quality, prem: R.style === 'Low-cost' ? 0 : R.style === 'Premium' ? 1.8 : 1, routes: [], pax: 0, lf: 0.8, trend: 0, dead: false };
      S.rivals.push(v);
      fillRival(S, v, R.size);
    }
    addHaulers(S);
    scoreRivals(S);
  }
  // Gives a rival its first routes: the biggest markets from its hubs, with some luck
  // Cargo airlines have their own run of luck, so the rest of the world turns out the same with or without them
  function aside(S, id, f) { const keep = S.seed; let h = keep ^ 0x5bd1e995; for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193); S.seed = h | 0; f(); S.seed = keep; }
  function addHaulers(S, scale = 1) {
    for (const R of CONTENT.HAULERS) {
      if (S.rivals.some(v => v.id === R.id) || !AP[R.hub]) continue;
      const v = { id: R.id, name: R.name, code: R.code, hub: R.hub, hub2: R.hub2, style: R.style, color: R.color, quality: R.quality, prem: 0, cargo: true, routes: [], pax: 0, tonnes: 0, lf: 0.7, trend: 0, dead: false };
      S.rivals.push(v); aside(S, R.id, () => fillRival(S, v, R.size * scale));
    }
  }
  function fillRival(S, v, size) {
    for (const hub of [v.hub, v.hub2].filter(Boolean)) {
      const n = Math.round(size * (hub === v.hub ? 1 : 0.6));
      const list = AIRPORTS.filter(a => a.code !== hub && rivalFits(v, hub, a.code)).map(a => [a.code, market(hub, a.code)[v.cargo ? 'c' : 'total'] * range(S, 0.5, 1.5)]).sort((p, q) => q[1] - p[1]).slice(0, n);
      for (const [c] of list) rivalOpen(S, v, hub, c);
    }
  }
  const rivalFits = (v, a, b) => { const d = dist(a, b); return d > 200 && d < (v.style === 'Low-cost' ? 4500 : 13500) && !v.routes.some(q => pair(q.a, q.b) === pair(a, b)); };
  function rivalOpen(S, v, a, b) {
    if (v.cargo) { const c = market(a, b).c, hold = dist(a, b) < 1500 ? 24 : dist(a, b) < 4500 ? 55 : 105; v.routes.push({ a, b, seats: 0, hold, freq: clamp(Math.round(c * 0.3 * range(S, 0.7, 1.2) / hold / 0.7), 2, 70), fare: 1, lf: 0.7 }); return; }
    const d = dist(a, b), m = market(a, b).total, seats = d < 700 && m < 2500 ? 78 : d < 5000 ? 180 : 310;
    v.routes.push({ a, b, seats, freq: clamp(Math.round(m * 0.13 * range(S, 0.7, 1.2) / seats / 0.8), 2, 70), fare: v.style === 'Low-cost' ? 0.82 : v.style === 'Premium' ? 1.12 : 1, lf: 0.8 });
  }
  function scoreRivals(S) {
    dirty(S); const x = X(S);
    for (const v of S.rivals) {
      if (v.dead) continue;
      let pax = 0, seats = 0, tonnes = 0, hold = 0;
      for (const q of v.routes) {
        const m = market(q.a, q.b), you = findRoute(S, q.a, q.b), as = you && assignsOf(S, you.id);
        // Cargo: under the floor of a passenger aircraft, or a whole freighter full
        const room = holdOf(q), Tc = m.c * Math.sqrt(cargoIndex(S)), C = CLS.c, own = q.freq * Math.pow(room / C.ref, C.exp) * Math.exp(-C.beta * (q.fare - 1)) * 0.9;
        const full = spill(Tc * own / (rivalPull(S, x, q.a, q.b, 'c') + (you ? pull(S, you.a, you.b, 'c', you.fare.c, as) : 0) + Tc / C.ref * (background(m.total) + 0.3)) * (q.hold ? 1 + BIG : 1) / (q.freq * room));
        tonnes += full * q.freq * room * 2; hold += q.freq * room * 2; if (v.cargo) { q.drop = q.lf - full; q.lf = full; continue; }
        const T = m.total * S.econ.mult, base = T / CLS.y.ref;
        const mine = q.freq * Math.sqrt(q.seats * 0.9 / CLS.y.ref) * Math.exp(-CLS.y.beta * (q.fare - 1)) * Math.exp(CLS.y.gamma * (v.quality - 50) / 50) * 0.9;
        const A = you ? pull(S, you.a, you.b, 'y', you.fare.y, as) : 0;
        const D = T * mine / (rivalPull(S, x, q.a, q.b, 'y') + A + base * (background(m.total) + 0.3)) * 1.12;
        const was = q.lf; q.lf = spill(D / (q.freq * q.seats)); q.drop = was - q.lf;
        pax += q.lf * q.freq * q.seats * 2; seats += q.freq * q.seats * 2;
      }
      v.trend = v.cargo ? v.tonnes ? tonnes / v.tonnes - 1 : 0 : v.pax ? pax / v.pax - 1 : 0; v.pax = Math.round(pax); v.tonnes = Math.round(tonnes); v.lf = v.cargo ? hold ? tonnes / hold : 0 : seats ? pax / seats : 0;
      v.fleet = Math.max(1, Math.round(sum(v.routes, q => q.freq * (2 * dist(q.a, q.b) / 830 + 2.4)) / 105));
      v.value = Math.round(v.fleet * (v.style === 'Low-cost' ? 26e6 : v.cargo ? 58e6 : 42e6) + v.pax * 9000 + (v.cargo ? v.tonnes * 20000 : 0));
    }
  }
  function rivalsWeek(S) {
    const push = live.heat(S), front = new Set(S.rivals.filter(v => !v.dead && !v.cargo).sort((a, b) => b.pax - a.pax).slice(0, 5));
    const plan = v => {
      if (v.dead || rnd(S) > 0.75) return;
      for (let i = 0; i < 3 && v.routes.length; i++) {
        const q = pick(S, v.routes);
        if (q.lf > 0.86) q.freq = Math.min(110, q.freq + Math.ceil(q.freq * 0.08));
        else if (q.lf < 0.62) { q.freq = Math.floor(q.freq * 0.88); if (q.freq < 2) { v.routes = v.routes.filter(z => z !== q); if (findRoute(S, q.a, q.b)) news(S, 'good', `${v.name} gives up on ${AP[q.a].city} to ${AP[q.b].city}, a route you fly.`, { route: findRoute(S, q.a, q.b).id }); } }
      }
      if (rnd(S) < 0.16 * S.diff.rival * (front.has(v) ? push : 1) && v.lf > 0.7) {
        const hub = v.hub2 && rnd(S) < 0.4 ? v.hub2 : v.hub;
        const c = AIRPORTS.filter(a => a.code !== hub && rivalFits(v, hub, a.code)).map(a => [a.code, market(hub, a.code)[v.cargo ? 'c' : 'total'] * range(S, 0.4, 1.6)]).sort((p, q) => q[1] - p[1])[0];
        if (c) { rivalOpen(S, v, hub, c[0]); const you = findRoute(S, hub, c[0]); if (you) news(S, 'bad', `${v.name} starts flying ${v.cargo ? 'cargo from ' : ''}${AP[hub].city} to ${AP[c[0]].city} against you.`, { route: you.id }); }
      }
      // Where you hurt them, they fight back on price.
      for (const q of v.routes) {
        const you = findRoute(S, q.a, q.b);
        if (you && perfOf(S, you.id).share[v.cargo ? 'c' : 'y'] > 0.12 && q.fare > 0.74 && rnd(S) < 0.1 * S.diff.rival) {
          q.fare = +(q.fare - 0.06).toFixed(2); news(S, 'bad', `${v.name} cuts ${v.cargo ? 'cargo rates' : 'fares'} on ${AP[q.a].city} to ${AP[q.b].city}.`, { route: you.id });
        } else if (q.fare < 0.95 && !you && rnd(S) < 0.05) q.fare = +(q.fare + 0.04).toFixed(2);
      }
    };
    for (const v of S.rivals) if (!v.cargo) plan(v);
    for (const v of S.rivals) if (v.cargo) aside(S, v.id, () => plan(v));
    scoreRivals(S);
  }

  // ---------- flying ----------
  // A week's departures for one aircraft: trips on different routes are interleaved and evenly spaced.
  function cycles(S, p) {
    if (p.cyc) return p.cyc;
    const t = TYPE[p.type], list = [];
    for (const q of p.rot) {
      const r = routeById(S, q.r); if (!r) continue;
      const d = dist(r.a, r.b), bt = blockTime(t, d), tt = turnTime(S, t);
      for (let i = 0; i < q.n; i++) list.push({ r: q.r, a: r.a, b: r.b, d, bt, tt, dur: 2 * (bt + tt), key: (i + 0.5) / q.n });
    }
    list.sort((a, b) => a.key - b.key || a.r - b.r);
    const gap = list.length ? Math.max(0, WEEK - sum(list, c => c.dur)) / list.length : 0;
    let t0 = gap * ((p.id * 0.618) % 1);
    for (const c of list) { c.dep = t0; t0 += c.dur + gap; }
    Object.defineProperty(p, 'cyc', { value: list, configurable: true, enumerable: false, writable: true });
    return list;
  }
  function nextTrip(S, p, from) {
    const list = cycles(S, p); if (!list.length) return null;
    const wk = Math.floor(from / WEEK) * WEEK;
    for (let w = 0; w < 2; w++) for (const c of list) if (wk + w * WEEK + c.dep >= from - 1e-6) return { ...c, dep: wk + w * WEEK + c.dep };
    return null;
  }
  function advance(S, p) {
    for (let guard = 0; guard < 400; guard++) {
      if (p.check) { if (S.t < p.check.until) return; if (p.check.kind === 'check') p.cond = 1; p.free = p.check.until; p.check = null; dirty(S); }
      if (p.leg) {
        if (S.t < p.leg.arr) return;
        const L = p.leg; landed(S, p, L);
        const arr = L.arr;
        if (L.out) p.leg = { r: L.r, a: L.b, b: L.a, d: L.d, dep: arr + L.tt, arr: arr + L.tt + L.bt, bt: L.bt, tt: L.tt, out: false };
        else { p.leg = null; p.free = arr + L.tt; if (p.due) { startWork(S, p); return; } }
        continue;
      }
      if (p.due) { startWork(S, p); return; }
      const c = nextTrip(S, p, Math.max(p.free, S.t - 48));
      if (!c) return;
      p.leg = { r: c.r, a: c.a, b: c.b, d: c.d, dep: c.dep, arr: c.dep + c.bt, bt: c.bt, tt: c.tt, out: true };
    }
  }
  function landed(S, p, L) {
    const t = TYPE[p.type], r = routeById(S, L.r), q = r && perfOf(S, r.id);
    p.cond = Math.max(0.05, p.cond - (L.bt * 0.00011 + 0.0002) * (1.5 - S.policy.maint * 0.2) * (1 - 0.08 * perk(S, 'care')));
    p.wk.hours += L.bt;
    if (!q || !q.freq) return;
    const shut = closed(S, L.a) || closed(S, L.b), lost = (shut ? 1 : live.risk(S, 'cancel', L.a, L.b)) * live.exposed(S);
    if ((lost && rnd(S) < lost) || rnd(S) < 0.004 + Math.max(0, 0.4 - p.cond) * 0.12) { S.wk.cancelled++; S.otp = S.otp * 0.998 + (shut ? 0.7 : 0) * 0.002; return; }
    const late = rnd(S) > clamp(0.9 - Math.max(0, 0.7 - p.cond) * 0.5 + (S.policy.pay - 100) * 0.003 + (S.policy.maint - 2) * 0.02 + (S.proj.ops || 0) * 0.025 - live.risk(S, 'late', L.a, L.b) * live.exposed(S), 0.3, 0.985);
    const w = 1 / clamp(S.wk.flights + S.planes.length * 8, 60, 900); S.otp = S.otp * (1 - w) + (late ? 0 : 1) * w;
    const noise = 1 + (rnd(S) - 0.5) * 0.16, n = {}, cr = {};
    let rev = 0, pax = 0;
    for (const k of K) {
      const seats = k === 'c' ? cargoOf(t, p.cfg) : p.cfg[k];
      n[k] = Math.min(seats, k === 'c' ? seats * q.lf.c * noise : Math.round(seats * q.lf[k] * noise));
      const v = n[k] * q.fare[k]; if (v) { earn(S, k, v); rev += v; } if (k !== 'c') pax += n[k];
    }
    const c = flightCost(S, t, p.cfg, L.a, L.b, pax, n.c, p); c.sales = rev * salesCut(S);
    let cost = 0; for (const k in c) { pay(S, k, c[k]); cost += c[k]; }
    const seats = p.cfg.y + p.cfg.j + p.cfg.f;
    for (const o of [S.wk, r.wk]) { o.pax += pax; o.seats += seats; o.tonnes += n.c; o.flights++; }
    if (late) S.wk.late++;
    r.wk.rev += rev; r.wk.cost += cost; p.wk.rev += rev; p.wk.cost += cost; p.total += rev - cost;
    const by = p.wk.by || (p.wk.by = {}); by[r.id] = Math.round((by[r.id] || 0) + rev - cost);      // and what it made at each destination
    S.stats.pax += pax; S.stats.tonnes += n.c; S.stats.flights++; S.stats.earned += rev;
    if (L.d > S.stats.longest) S.stats.longest = L.d;
    addXp(S, (Math.sqrt(pax) * 0.4 + Math.sqrt(n.c) * 0.5) * Math.min(1, 0.2 + L.d / 2700));      // short hops teach you less
    if (!S.flown.includes(p.type)) { S.flown.push(p.type); addXp(S, 80); if (api.onFlown) api.onFlown(t); }
    for (const z of S.quests) if (!z.done) questFlight(S, z, L, p, pax, n.c, seats, late);
    live.flight(S, L, p, pax, n.c);
    if (api.onLand) api.onLand(p, L, rev - cost, pax);
  }

  // ---------- the clock ----------
  function step(S, hours) {
    const end = S.t + hours;
    while (S.t < end - 1e-9 && !S.over) {
      const next = Math.min(end, (Math.floor(S.t / 24 + 1e-9) + 1) * 24, S.t + 6);
      S.t = next;
      for (const p of S.planes) advance(S, p);
      if (Math.abs(S.t / 24 - Math.round(S.t / 24)) < 1e-9) daily(S);
    }
  }
  function overheadWeekly(S) {
    return (12e3 + S.planes.reduce((q, p) => q + 2500 + TYPE[p.type].mtow * 150, 0) * (1 + S.planes.length / 100) + S.routes.length * 2500 + Object.keys(S.hubs).reduce((t, c) => t + 9e3 * (S.hubs[c].gates + S.hubs[c].lounge + S.hubs[c].hangar + S.hubs[c].cargo), 0)) * S.policy.pay / 100;
  }
  function daily(S) {
    const d = day(S);
    // Deliveries
    for (const o of S.orders.filter(q => q.eta <= S.t)) {
      const p = addPlane(S, { type: o.type, own: 'owned', cfg: o.cfg, base: S.hubs[o.base] ? o.base : S.home });
      news(S, 'plane', `${p.reg}, a new ${TYPE[o.type].full}, is delivered to ${AP[p.base].city}.`, { plane: p.id });
      if (o.route && routeById(S, o.route)) assign(S, p.id, o.route, o.trips);
    }
    S.orders = S.orders.filter(q => q.eta > S.t);
    // Standing costs
    pay(S, 'lease', sum(S.planes, p => p.own === 'lease' ? p.rate : 0) / 7);
    pay(S, 'staff', overheadWeekly(S) / 7);
    pay(S, 'ads', adBudget(S) / 7);
    for (const l of S.loans) { const i = l.left * l.rate / 364, cap = Math.max(0, Math.min(l.left, l.weekly / 7 - i)); pay(S, 'interest', i); S.cash -= cap; l.left -= cap; }
    S.loans = S.loans.filter(l => l.left > 1);
    // Heavy checks
    if (S.policy.autoCheck) for (const p of S.planes) if (p.cond < S.policy.checkAt && !p.check && !p.due) { p.due = { kind: 'check', days: checkDays(S, p) }; startWork(S, p); }
    // How well people know you
    const x = X(S), dep = {};
    for (const r of S.routes) for (const c of [r.a, r.b]) dep[c] = (dep[c] || 0) + x.freq.get(r.id);
    for (const c of new Set([...Object.keys(S.aware), ...Object.keys(dep)])) {
      const target = dep[c] ? clamp(0.14 + 0.13 * Math.log(1 + dep[c] / 4) + (S.hubs[c] ? 0.15 : 0) + S.policy.ads * 0.055, 0, 1) : AP[c].iso === AP[S.home].iso ? 0.22 : 0.06;
      S.aware[c] = (S.aware[c] || 0.06) + (target - (S.aware[c] || 0.06)) * 0.014 * (1 + 0.2 * perk(S, 'fame'));
    }
    S.rep += (reputation(S).target - S.rep) * 0.03;
    // Projects
    if (S.projNow && S.projNow.until <= S.t) { const P = PROJECT[S.projNow.id]; S.proj[P.id] = (S.proj[P.id] || 0) + 1; S.projNow = null; if (P.id === 'revenue') for (const r of S.routes) r.auto = true; for (const p of S.planes) delete p.cyc; dirty(S); news(S, 'good', `${P.name} is finished.`); }
    // Fuel wanders around a slow-moving base
    S.fuel.base = clamp(S.fuel.base + (rnd(S) - 0.5) * 0.012, 0.55, 1.15);
    S.fuel.price = clamp(S.fuel.price + (S.fuel.base - S.fuel.price) * 0.03 + (rnd(S) - 0.5) * 0.026, 0.4, 1.7);
    events(S); live.daily(S); permits.daily(S);
    if (d % 7 === 0) weekly(S);
    goals(S); contracts(S);
    // Running out of money
    if (S.cash < -overdraft(S)) {
      S.broke++;
      if (S.broke === 1 || S.broke === 14) news(S, 'bad', `The overdraft is used up. Raise cash within ${28 - S.broke} days or the airline closes.`);
      if (S.broke >= 28) { S.over = true; news(S, 'bad', `${S.name} has run out of money.`); }
    } else S.broke = 0;
  }
  function weekly(S) {
    // Share each aircraft's lease between the routes it served.
    const lease = {};
    for (const p of S.planes) {
      const h = p.rot.map(q => { const r = routeById(S, q.r); return r ? q.n * cycleTime(S, TYPE[p.type], dist(r.a, r.b)) : 0; }), all = sum(h, v => v);
      if (p.own === 'lease' && all) p.rot.forEach((q, i) => { lease[q.r] = (lease[q.r] || 0) + p.rate * h[i] / Math.max(all, PLANE_HOURS * 0.999); });
      p.last = { ...p.wk, profit: p.wk.rev - p.wk.cost - p.rate }; p.wk = { rev: 0, cost: 0, hours: 0 };
    }
    const settled = S.t >= WEEK;
    for (const r of S.routes) {
      const w = r.wk; r.last = { ...w, lease: lease[r.id] || 0, profit: w.rev - w.cost - (lease[r.id] || 0) };
      r.hist.push(Math.round(r.last.profit)); if (r.hist.length > 26) r.hist.shift();
      r.wk = rwk();
    }
    if (settled) {
      const w = S.wk; S.hist.push({ t: S.t, ...w, cash: S.cash, debt: debt(S), rep: S.rep, value: 0 });
      S.hist[S.hist.length - 1].value = airlineValue(S);
      if (S.hist.length > 208) S.hist.shift();
      const pr = profitOf(w); S.streak = pr > 0 ? S.streak + 1 : 0; S.best = Math.max(S.best, pr);
      for (const z of S.quests) if (!z.done && z.kind === 'profit') { z.have = Math.max(z.have, Math.round(pr)); questCheck(S, z); }
      live.weekly(S, S.hist[S.hist.length - 1]);
    }
    S.wk = blank(); if (settled && S.streak) addXp(S, 30 + 10 * Math.min(10, S.streak));
    if (settled && api.onWeek) api.onWeek(S.hist[S.hist.length - 1]);
    S.mkt.push([+paxIndex(S).toFixed(3), +cargoIndex(S).toFixed(3)]); if (S.mkt.length > 104) S.mkt.shift();
    S.fuel.hist.push(+S.fuel.price.toFixed(3)); if (S.fuel.hist.length > 104) S.fuel.hist.shift();
    S.used = S.used.filter(u => u.until > S.t); refreshUsed(S, 12 + Math.floor(rnd(S) * 5));
    rivalsWeek(S);
    dirty(S);
    if (S.proj.revenue) for (const r of S.routes) if (r.auto && planesOn(S, r.id).length) r.fare = bestFares(S, r, assignsOf(S, r.id));
    dirty(S);
  }

  // ---------- things that happen ----------
  function events(S) {
    for (const e of S.events.filter(q => q.until <= S.t)) { if (e.end) news(S, 'info', e.end, { city: e.city }); }
    const n0 = S.events.length; S.events = S.events.filter(q => q.until > S.t); if (S.events.length !== n0) dirty(S);
    S.invites = S.invites.filter(i => i.until > S.t);
    const mine = [...new Set(S.routes.flatMap(r => [r.a, r.b]))];
    if (mine.length > 1 && rnd(S) < 0.03 + Math.min(0.03, mine.length * 0.001)) {
      const c = pick(S, mine.filter(q => !S.events.some(e => e.city === q)).concat(mine.slice(0, 1))), E = pick(S, CONTENT.CITY_EVENTS.filter(e => !e.hot || AP[c].lei >= 6));
      const e = { city: c, id: E.id, label: E.label, mult: E.mult || 0, closed: !!E.closed, until: S.t + Math.round(range(S, E.days[0], E.days[1])) * 24, end: E.end ? E.end.replace('{c}', AP[c].city) : '' };
      if (!S.events.some(q => q.city === c)) { S.events.push(e); dirty(S); news(S, E.closed || E.mult < 1 ? 'bad' : 'good', E.text.replace('{c}', AP[c].city), { city: c }); }
    }
    if (rnd(S) < 0.006) { const up = rnd(S) < 0.55; S.fuel.price = clamp(S.fuel.price * (up ? 1.28 : 0.78), 0.4, 1.7); S.fuel.base = clamp(S.fuel.base * (up ? 1.1 : 0.92), 0.55, 1.15); news(S, up ? 'bad' : 'good', up ? 'Oil supply fears push jet fuel up sharply.' : 'A glut of oil sends jet fuel prices down.'); }
    if (S.econ.until <= S.t) {
      const E = S.econ.id === 'steady' ? pick(S, CONTENT.ECONOMY.filter(e => e.id !== 'steady')) : CONTENT.ECONOMY.find(e => e.id === 'steady');
      S.econ = { id: E.id, mult: E.mult, until: S.t + Math.round(range(S, E.days[0], E.days[1])) * 24 }; dirty(S); news(S, E.mult < 1 ? 'bad' : 'good', E.text);
    }
    if (S.frt.until <= S.t) {
      const E = S.frt.next ? CONTENT.FREIGHT.find(e => e.id === S.frt.next) : S.frt.id === 'steady' ? pick(S, CONTENT.FREIGHT.filter(e => e.id !== 'steady')) : CONTENT.FREIGHT[0];
      S.frt = { id: E.id, mult: E.mult, until: S.t + Math.round(range(S, E.days[0], E.days[1])) * 24 }; dirty(S); news(S, E.mult < 1 ? 'bad' : 'good', E.text, { market: 1 });
    }
    // Cargo rushes, in cities you serve or could reach
    const rushes = S.events.filter(e => e.cargo).length;
    if (S.routes.length && rushes < 3 && rnd(S) < (rushes ? 0.02 : 0.045)) {
      const h = pick(S, Object.keys(S.hubs)), E = pick(S, CONTENT.CARGO_EVENTS), near = AIRPORTS.filter(a => a.code !== h && permits.may(S, h, a.code) && a.cargo >= Math.max(1, E.min) && dist(h, a.code) > 300 && dist(h, a.code) < 3500 + S.routes.length * 400 && !S.events.some(e => e.city === a.code));
      const c = near.length && (rnd(S) < 0.4 && pick(S, near.filter(a => mine.includes(a.code)).concat(null)) || pick(S, near));
      if (c) { S.events.push({ city: c.code, id: E.id, label: E.label, mult: 0, cargo: E.cargo, closed: false, until: S.t + Math.round(range(S, E.days[0], E.days[1])) * 24, end: E.end.replace('{c}', c.city) }); dirty(S); news(S, 'cargo', E.text.replace('{c}', c.city), { city: c.code }); }
    }
    if (S.routes.length > 1 && S.invites.length < 3 && rnd(S) < 0.035) {
      const hubs = Object.keys(S.hubs), h = pick(S, hubs);
      const c = pick(S, AIRPORTS.filter(a => a.pax >= 1 && !S.hubs[a.code] && permits.may(S, h, a.code) && !mine.includes(a.code) && dist(h, a.code) > 300 && dist(h, a.code) < 2500 + S.routes.length * 700 && !S.invites.some(i => i.city === a.code)));
      if (c) { const bonus = Math.round((1.5e5 + market(h, c.code).total * 260 + dist(h, c.code) * 60) / 1e4) * 1e4; S.invites.push({ city: c.code, hub: h, bonus, until: S.t + 40 * 24 }); news(S, 'info', `${c.city} airport offers a bonus if you start flying there within 40 days.`, { city: c.code }); }
    }
    if (S.policy.pay < 95 && S.planes.length > 3 && rnd(S) < (95 - S.policy.pay) * 0.0012) {
      const h = pick(S, Object.keys(S.hubs)); if (!S.events.some(e => e.city === h)) { S.events.push({ city: h, id: 'strike', label: 'Staff strike', closed: true, mult: 0, until: S.t + 72, end: `Staff in ${AP[h].city} go back to work.` }); dirty(S); news(S, 'bad', `Your staff in ${AP[h].city} walk out for three days over pay.`, { city: h }); }
    }
  }
  const MEDAL_XP = [0, 100, 200, 450, 1200];
  const medals = S => CONTENT.GOALS.filter(g => !g.when || g.when(S));      // the ones this airline can win
  const reached = (S, g) => g.at(S, api);
  // How far along a medal is, from 0 to 1
  const progress = (S, g) => S.done.includes(g.id) ? 1 : clamp(reached(S, g) / g.need, 0, 1);
  // What to aim for: the first steps in order, then whatever is closest to done
  function nextGoals(S, n = 1) {
    const left = medals(S).filter(g => !S.done.includes(g.id)), first = left.filter(g => g.g === 'start');
    return first.concat(left.filter(g => g.g !== 'start').map(g => [progress(S, g) - g.tier * 0.04, g]).sort((a, b) => b[0] - a[0]).map(o => o[1])).slice(0, n);
  }
  function goals(S) {
    if (!S.stats.flights && S.done.length > 1) return;
    for (const g of medals(S)) if (!S.done.includes(g.id) && reached(S, g) >= g.need) {
      S.done.push(g.id); prize(S, g.reward); addXp(S, MEDAL_XP[g.tier]);
      news(S, 'goal', `Goal reached: ${g.name}.${g.reward ? ` Investors add $${(g.reward / 1e6).toLocaleString('en')}M.` : ''}`);
      if (api.onGoal) api.onGoal(g);
    }
  }

  // ---------- levels, perks and contracts ----------
  const PERK = Object.fromEntries(CONTENT.PERKS.map(p => [p.id, p])), PERK_MAX = 5;
  function perk(S, id) { return S.perks[id] || 0; }
  const freshGame = () => ({ xp: 0, lvl: 1, perks: {}, perkPts: 0, perkOffer: null, quests: [], questAt: 0, flown: [], streak: 0, best: 0 });
  const xpNeed = l => Math.round(260 * Math.pow(1.27, l - 1) / 10) * 10;      // from level l to the next
  const levelCash = l => Math.round(5e4 * Math.pow(l, 1.5) / 1e4) * 1e4;
  const rankOf = l => CONTENT.RANKS.filter(r => r[0] <= l).pop()[1];
  function prize(S, amt) { S.cash += amt; S.wk.prize = (S.wk.prize || 0) + amt; }     // rewards aren't profit
  function addXp(S, n) {
    S.xp += n;
    while (S.xp >= xpNeed(S.lvl)) { S.xp -= xpNeed(S.lvl); S.lvl++; S.perkPts++; const c = levelCash(S.lvl); prize(S, c); if (api.onLevel) api.onLevel(S.lvl, c); }
  }
  function perkOffer(S) {
    if (S.perkPts < 1) return [];
    if (!S.perkOffer) { const left = CONTENT.PERKS.filter(p => perk(S, p.id) < PERK_MAX).map(p => p.id); S.perkOffer = []; while (S.perkOffer.length < 3 && left.length) S.perkOffer.push(left.splice(Math.floor(rnd(S) * left.length), 1)[0]); if (!S.perkOffer.length) { S.perkPts = 0; S.perkOffer = null; return []; } }
    return S.perkOffer;
  }
  function pickPerk(S, id) {
    if (!perkOffer(S).includes(id)) return no('Pick one of the three.');
    S.perks[id] = perk(S, id) + 1; S.perkPts--; S.perkOffer = null;
    if (id === 'turn') for (const p of S.planes) delete p.cyc;
    dirty(S); return ok();
  }
  const round2 = n => { const p = Math.pow(10, Math.max(1, Math.floor(Math.log10(Math.max(10, n))) - 1)); return Math.max(10, Math.round(n / p) * p); };
  function questCheck(S, z) { if (!z.done && z.have >= z.need) { z.have = z.need; z.done = true; if (api.onQuest) api.onQuest(z); } }
  function questFlight(S, z, L, p, pax, tonnes, seats, late) {
    const at = L.a === z.city || L.b === z.city;
    if (z.kind === 'city' && at) z.have += pax;
    else if (z.kind === 'open' && at) z.have = 1;
    else if (z.kind === 'cargo') z.have += tonnes;
    else if (z.kind === 'haul' && at) z.have += tonnes;
    else if (z.kind === 'full' && seats && pax / seats >= 0.85) z.have++;
    else if (z.kind === 'cat' && TYPE[p.type].cat === z.cat) z.have = 1;
    else if (z.kind === 'ontime' && !late) z.have++;
    else if (z.kind === 'area' && (AP[L.a].region === z.area || AP[L.b].region === z.area)) z.have += pax;
    else if (z.kind === 'far' && L.d >= 5000) z.have++;
    questCheck(S, z);
  }
  // Keeps three contracts on the board once you're flying.
  function contracts(S) {
    S.quests = S.quests.filter(z => z.done || z.until > S.t);
    if (!S.stats.flights || S.quests.length >= 3 || S.t < S.questAt) return;
    const x = X(S), wp = Math.max(0, lastProfits(S, 4)), fly = S.routes.filter(r => x.freq.get(r.id)), h = S.hist[S.hist.length - 1], have = new Set(S.quests.map(z => z.kind)), list = [];
    const pay = k => Math.round(clamp(Math.max(2.2e5, wp * 0.22) * k * range(S, 0.85, 1.15), 1e5, 5e7) / 1e4) * 1e4;
    const add = (kind, weeks, k, o) => { if (!have.has(kind)) list.push({ kind, have: 0, done: false, until: S.t + weeks * WEEK, cash: pay(k), ...o }); };
    if (fly.length) { const r = pick(S, fly), f = perfOf(S, r.id), n = round2(2 * (f.cap.y * f.lf.y + f.cap.j * f.lf.j + f.cap.f * f.lf.f) * 3 * 0.9); if (n > 50) add('city', 4, 1, { city: r.b, need: n, text: `Fly ${n.toLocaleString('en')} people on the ${AP[r.b].city} route` }); }
    const mine = new Set(S.routes.flatMap(r => [r.a, r.b])), hub = pick(S, Object.keys(S.hubs));
    const c = pick(S, AIRPORTS.filter(a => !S.hubs[a.code] && permits.may(S, hub, a.code) && !mine.has(a.code) && !S.stats.visited.includes(a.code) && dist(hub, a.code) > 300 && dist(hub, a.code) < 3000 + S.routes.length * 600 && market(hub, a.code).total > 250));
    if (c) add('open', 6, 1.5, { city: c.code, need: 1, text: `Start flying to ${c.city}` });
    if (h) {
      const goal = round2(Math.max(2.5e5, S.best * 1.15)); add('profit', 5, 1.4, { need: goal, text: `Make $${goal >= 1e6 ? +(goal / 1e6).toFixed(2) + 'M' : Math.round(goal / 1e3) + 'K'} profit in one week` });
      if (h.tonnes > 20) { const n = round2(h.tonnes * 3.2); add('cargo', 4, 1, { need: n, text: `Carry ${n.toLocaleString('en')} tonnes of cargo` }); }
      const n = round2(Math.max(20, h.flights * 0.8)); add('full', 4, 1, { need: n, text: `Fly ${n.toLocaleString('en')} flights at least 85% full` });
      const t = round2(Math.max(25, h.flights * 2.9)); add('ontime', 4, 1, { need: t, text: `Land ${t.toLocaleString('en')} flights on time` });
      const area = pick(S, [...new Set(S.routes.flatMap(r => [AP[r.a].region, AP[r.b].region]))]), near = sum(S.routes.filter(r => r.last && (AP[r.a].region === area || AP[r.b].region === area)), r => r.last.pax), q = round2(near * 3.3);
      if (near > 300) add('area', 4, 1.1, { area, need: q, text: `Fly ${q.toLocaleString('en')} people in, to or from ${live.REGION[area]}` });
      const far = sum(S.routes.filter(r => r.last && dist(r.a, r.b) >= 5000), r => r.last.flights), u = round2(Math.max(20, far * 3.4)); if (far > 3) add('far', 4, 1.2, { need: u, text: `Make ${u.toLocaleString('en')} flights of 5,000 km or more` });
    }
    // A cargo job for one city, sized to what one leased freighter could carry in about three weeks
    const rush = S.events.filter(e => e.cargo && e.until > S.t + 15 * 24 && permits.may(S, hub, e.city)).map(e => AP[e.city]), site = pick(S, rush.length ? rush : AIRPORTS.filter(a => a.cargo >= 3 && a.code !== hub && permits.may(S, hub, a.code) && dist(hub, a.code) > 300 && dist(hub, a.code) < 4000));
    const job = site && site.code !== hub && adviseTypes(S, hub, site.code, null, Math.max(2e6, S.cash), 'cargo')[0];
    if (job && job.full > 0) { const n = round2(Math.max(20, 6 * job.f.cap.c * job.f.lf.c * 0.8)); add('haul', 6, rush.length ? 1.7 : 1.4, { city: site.code, need: n, text: `Fly ${n.toLocaleString('en')} tonnes in or out of ${site.city}` }); }
    const cats = ['prop', 'rj', 'nb', 'wb', 'f'].filter(k => !S.planes.some(p => TYPE[p.type].cat === k)); if (cats.length && S.planes.length > 1) { const k = cats[S.planes.length < 6 ? 0 : Math.floor(rnd(S) * cats.length)]; add('cat', 8, 1.6, { cat: k, need: 1, text: `Put a ${{ prop: 'turboprop', rj: 'regional jet', nb: 'narrow-body', wb: 'wide-body', f: 'freighter' }[k]} to work` }); }
    if (!list.length) return;
    S.quests.push({ id: S.nextId++, ...pick(S, list) }); S.questAt = S.t + 24;
  }
  function claim(S, id) {
    const z = S.quests.find(q => q.id === id); if (!z || !z.done) return no('Not finished yet.');
    S.quests = S.quests.filter(q => q !== z); S.questAt = S.t + 24; S.stats.contracts++; const xp = questXp(S); prize(S, z.cash); addXp(S, xp);
    return ok({ cash: z.cash, xp });
  }
  const questXp = S => Math.round((60 + xpNeed(S.lvl) * 0.1) / 5) * 5;
  // How well a route is doing, S to D: half from how full it is, half from its margin.
  function grade(S, r) {
    const w = r.last; if (!w || !w.flights || !w.rev) return '';
    return gradeOf(w.seats ? w.pax / w.seats : perfOf(S, r.id).lf.c, w.profit / w.rev);
  }
  function gradeOf(load, margin) { const q = clamp((load - 0.45) / 0.42, 0, 1) + clamp((margin + 0.05) / 0.35, 0, 1); return margin < 0 ? (margin < -0.15 ? 'D' : 'C') : q > 1.68 ? 'S' : q > 1.25 ? 'A' : q > 0.8 ? 'B' : 'C'; }

  // ---------- advice ----------
  // Rank every aircraft on a route by weekly profit, as if leased.
  // carry: 'pax' or 'cargo' to compare only that kind of flying
  function adviseTypes(S, a, b, only, budget, carry) {
    const x = X(S), d = dist(a, b), list = [], old = findRoute(S, a, b), r = old ? { ...old } : { id: 0, a, b, fare: defaultFare() };
    const gate = S.hubs[a] ? Math.max(1, gateCap(S, a) - departures(S, a)) : 90;
    // On a route you already fly, an aircraft is worth what it adds to the ones there
    const own = old ? assignsOf(S, old.id) : []; let now = 0; if (own.length) { r.fare = bestFares(S, r, own, x); now = forecast(S, r, own, x).profit; }
    for (const t of only || FLEET.AIRCRAFT) {
      if ((carry === 'pax' && !t.seats) || !leasable(S, t) || whyNotFly(t, a, b)) continue;
      const max = Math.min(maxTrips(S, t, d), gate); if (max < 1) continue;
      const L = leaseTerms(S, t), box = carry === 'cargo' && t.seats, cfg = box ? presetCfg(t, 'box') : defaultCfg(t); let best = null;
      if (budget !== undefined && L.deposit > budget) continue;
      for (const n of new Set([Math.max(1, Math.ceil(max / 3)), Math.max(1, Math.ceil(max * 2 / 3)), max])) {
        const as = own.concat({ type: t, cfg, n, rate: L.rate, age: L.age }); r.fare = bestFares(S, r, as, x);
        const f = forecast(S, r, as, x), full = f.profit - now - L.rate * (1 - Math.min(1, n * cycleTime(S, t, d) / PLANE_HOURS));
        if (!best || full > best.full) best = { type: t, n, max, cfg, fare: r.fare, f, full, lease: L };
      }
      if (t.seats && !box) for (const id of (t.cat === 'wb' ? ['three', 'prem'] : []).concat(carry === 'pax' ? [] : 'box')) {
        const c2 = presetCfg(t, id), as = own.concat({ type: t, cfg: c2, n: best.n, rate: L.rate, age: L.age }); r.fare = bestFares(S, r, as, x);
        const f = forecast(S, r, as, x), full = f.profit - now - L.rate * (1 - Math.min(1, best.n * cycleTime(S, t, d) / PLANE_HOURS));
        if (full > best.full) Object.assign(best, { cfg: c2, fare: r.fare, f, full });
      }
      list.push(best);
    }
    return list.sort((p, q) => q.full - p.full);
  }
  // The aircraft that suit you: each one is the best, or close to it, on at least one route it could fly today for the money you have.
  // Looks at one route if you name a city, otherwise at a spread of short, long, busy and quiet ones from the hub.
  function idealTypes(S, hub, to) {
    if (gateCap(S, hub) - departures(S, hub) < 1) return [];
    let goals = [to];
    if (!to) {
      const worth = a => (market(hub, a.code).total * refFare.y(dist(hub, a.code)) + market(hub, a.code).c * rateFor(S, hub, a.code, 'c') * 1.6) / (1 + sum(rivalsOn(S, hub, a.code), o => o.q.freq) / 40);
      const all = AIRPORTS.filter(a => a.code !== hub && dist(hub, a.code) > 200 && permits.may(S, hub, a.code) && !findRoute(S, hub, a.code)).map(a => ({ c: a.code, d: dist(hub, a.code), s: worth(a) })).sort((p, q) => q.s - p.s), edge = [200, 1000, 2200, 4500, 7500, 11000, 21000];
      goals = edge.slice(1).flatMap((hi, i) => { const band = all.filter(o => o.d <= hi && o.d > edge[i]); return band.filter((o, j) => j < 6 || (j < 60 && j % 15 === 0)); }).map(o => o.c);
      goals.push(...S.routes.filter(r => r.a === hub && planesOn(S, r.id).length && perfOf(S, r.id).lf[perfOf(S, r.id).cap.y ? 'y' : 'c'] > 0.85).slice(0, 10).map(r => r.b));
    }
    const best = new Map();
    for (const c of goals) {
      const fee = findRoute(S, hub, c) ? 0 : routeCost(S, hub, c), list = adviseTypes(S, hub, c, null, S.cash - fee).filter(o => o.full > 0);
      list.forEach((o, i) => { if (o.full < list[0].full * (to ? 0.7 : 0.88) && !(to && i < 3)) return; const old = best.get(o.type.id); if (!old || o.full > old.full) best.set(o.type.id, { ...o, code: c, fee, pay: o.lease.deposit + fee }); });
    }
    return [...best.values()].sort((p, q) => q.full - p.full);
  }
  // Destinations worth a look from a hub.
  const QUICK = { pax: ['at72', 'e195', 'a20n', 'a21x', 'b789', 'a339'].map(i => TYPE[i]), cargo: ['at7f', 'b73f', 'a21f', 'b76f', 'b77f'].map(i => TYPE[i]) };
  QUICK.both = QUICK.pax.concat(QUICK.cargo);
  function adviseRoutes(S, hub, n = 8, budget, carry) {
    const quick = carry === 'pax' ? QUICK.pax : QUICK.both, px = carry === 'cargo' ? 0 : paxIndex(S), cx = carry === 'pax' ? 0 : 1.6;
    const cand = AIRPORTS.filter(a => a.code !== hub && dist(hub, a.code) > 200 && permits.may(S, hub, a.code) && !findRoute(S, hub, a.code))
      .map(a => ({ a, s: (market(hub, a.code).total * refFare.y(dist(hub, a.code)) * px * eventMult(S, hub, a.code) + market(hub, a.code).c * rateFor(S, hub, a.code, 'c') * cx) / (1 + sum(rivalsOn(S, hub, a.code), o => o.q.freq) / 40) })).sort((p, q) => q.s - p.s).slice(0, 34);
    return cand.map(({ a }) => { const b = adviseTypes(S, hub, a.code, quick, budget === undefined ? undefined : budget - routeCost(S, hub, a.code), carry)[0]; return b && { code: a.code, d: dist(hub, a.code), best: b }; }).filter(o => o && o.best.full > 0).sort((p, q) => q.best.full / (q.best.lease.deposit + 1e6) - p.best.full / (p.best.lease.deposit + 1e6)).slice(0, n);
  }

  // The hours an aircraft has left this week: how far it could go and be back in them, and the new cities that covers.
  function spare(S, p) {
    const t = TYPE[p.type], a = p.base, hours = Math.max(0, PLANE_HOURS - hoursUsed(S, p)), gate = S.hubs[a] ? Math.max(0, gateCap(S, a) - departures(S, a)) : 0, cities = new Set();
    let km = Math.min(t.range, permits.reach(S)); if (cycleTime(S, t, km) > hours) { let lo = 0; for (let i = 0; i < 18; i++) { const mid = (lo + km) / 2; if (cycleTime(S, t, mid) > hours) km = mid; else lo = mid; } km = lo; }
    if (gate && km >= 80) for (const o of AIRPORTS) { const d = dist(a, o.code); if (o.code !== a && d >= 80 && cycleTime(S, t, d) <= hours + 1e-6 && !whyNotFly(t, a, o.code) && permits.may(S, a, o.code) && !findRoute(S, a, o.code)) cities.add(o.code); }
    return { hours, gate, km, cities };
  }
  // New destinations for those hours, best first: how many trips fit and what they would add. Leaves out any that wouldn't earn back the launch fee in half a year.
  function fillRoutes(S, p, n = 8, room = spare(S, p)) {
    const x = X(S), t = TYPE[p.type], a = p.base, list = [], fly = k => [{ type: t, cfg: p.cfg, plane: p, n: k }];
    let goals = [...room.cities].map(c => { const d = dist(a, c), cyc = cycleTime(S, t, d); return { c, d, cyc, max: Math.min(Math.floor(room.hours / cyc + 1e-6), room.gate), r: { id: -1, a, b: c, fare: defaultFare() } }; });
    // From a big hub that can be 300 cities: a quick look at usual fares first, then the best of them properly
    if (goals.length > 40) { for (const o of goals) o.s = forecast(S, o.r, fly(o.max), x).profit; goals = goals.sort((u, v) => v.s - u.s).slice(0, 40); }
    for (const { c, d, cyc, max, r } of goals) {
      let best = null;
      for (const k of new Set([Math.ceil(max / 3), Math.ceil(max * 2 / 3), max])) { const as = fly(k); r.fare = bestFares(S, r, as, x); const f = forecast(S, r, as, x); if (!best || f.profit > best.f.profit) best = { n: k, f }; }
      if (best.f.profit * 26 > routeCost(S, a, c)) list.push({ code: c, d, n: best.n, max, hours: best.n * cyc, gain: best.f.profit, grade: gradeOf(best.f.load, best.f.profit / best.f.total) });
    }
    return list.sort((u, v) => v.gain - u.gain).slice(0, n);
  }

  // What an aircraft makes at each of its destinations in a normal week. Its lease is left out: that is owed wherever it flies.
  // at(k) is what the whole route makes if this aircraft flies it k times.
  const rentOf = p => p.own === 'lease' ? p.rate : 0;
  function stops(S, p) {
    const x = X(S), t = TYPE[p.type];
    return p.rot.map(q => ({ r: routeById(S, q.r), n: q.n })).filter(o => o.r).map(({ r, n }) => {
      const all = assignsOf(S, r.id), cyc = cycleTime(S, t, dist(r.a, r.b)), seen = new Map();
      const at = (k, tune) => {
        const key = tune ? k : -k - 1; if (seen.has(key)) return seen.get(key);
        const as = all.map(o => o.plane === p ? { ...o, n: k } : o).filter(o => o.n), v = as.length ? forecast(S, tune ? { ...r, fare: bestFares(S, r, as, x) } : r, as, x).profit + rentOf(p) * Math.min(1, k * cyc / PLANE_HOURS) : 0; seen.set(key, v); return v;
      };
      return { r, n, cyc, all, at };
    });
  }
  function earnings(S, p) {
    const x = X(S), t = TYPE[p.type];
    return stops(S, p).map(({ r, n, cyc, all, at }) => {
      const f = perf(S, r, all, x), me = { type: t, cfg: p.cfg }, pax = p.cfg.y * f.lf.y + p.cfg.j * f.lf.j + p.cfg.f * f.lf.f, tn = cargoOf(t, p.cfg) * f.lf.c, tune = !!r.auto;
      const net = n * (2 * sum(K, k => spaceOf(me, k) * f.lf[k] * f.fare[k]) * (1 - salesCut(S)) - total(flightCost(S, t, p.cfg, r.a, r.b, pax, tn, p)) - total(flightCost(S, t, p.cfg, r.b, r.a, pax, tn, p)));
      return { r, n, hours: n * cyc, net, hour: net / (n * cyc), trip: net / n, more: room(S, p, r).n > n ? at(n + 1, tune) - at(n, tune) : null, less: at(n - 1, tune) - at(n, tune), last: p.last && p.last.by ? p.last.by[r.id] : undefined };
    });
  }
  // The split of trips over its own destinations that makes the most, with fares to match. Every destination keeps at least one.
  function bestTrips(S, p) {
    const l = stops(S, p); if (!l.length) return null;
    const gate = gateCap(S, p.base) - departures(S, p.base) + sum(l, o => o.n), now = sum(l, o => o.at(o.n)), n = l.map(o => o.n), v = (i, k) => l[i].at(k, true);
    const fits = (hours, i) => Math.floor(hours / l[i].cyc + 1e-6), used = skip => l.reduce((h, o, i) => skip.includes(i) ? h : h + n[i] * o.cyc, 0), flown = skip => l.reduce((h, o, i) => skip.includes(i) ? h : h + n[i], 0);
    if (l.length === 1) { for (let k = 1, top = Math.min(fits(PLANE_HOURS, 0), gate); k <= top; k++) if (v(0, k) > v(0, n[0]) + 1) n[0] = k; }
    // Two at a time, trying every way to share the time between them, until nothing gets better
    for (let round = 0, better = true; better && round < 8 && l.length > 1; round++) {
      better = false;
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const h = PLANE_HOURS - used([i, j]), g = gate - flown([i, j]), top = []; let best = v(i, n[i]) + v(j, n[j]), pick = null;
        for (let b = 1, m = Math.min(fits(h - l[i].cyc, j), g - 1); b <= m; b++) top[b] = b > 1 && v(j, top[b - 1]) >= v(j, b) ? top[b - 1] : b;
        for (let a = 1, m = Math.min(fits(h - l[j].cyc, i), g - 1); a <= m; a++) { const b = top[Math.min(fits(h - a * l[i].cyc, j), g - a)]; if (b && v(i, a) + v(j, b) > best + 1) { best = v(i, a) + v(j, b); pick = [a, b]; } }
        if (pick) { [n[i], n[j]] = pick; better = true; }
      }
    }
    return { gain: sum(l.map((o, i) => v(i, n[i])), q => q) - now, moved: l.some((o, i) => o.n !== n[i]), trips: l.map((o, i) => ({ r: o.r, was: o.n, n: n[i] })) };
  }
  function tuneTrips(S, id) {
    const p = planeById(S, id), b = p && bestTrips(S, p); if (!b) return no('This aircraft has no routes yet.');
    for (const o of b.trips) p.rot.find(q => q.r === o.r.id).n = o.n; replan(S, p); dirty(S);
    for (const o of b.trips) optimiseFares(S, o.r.id);
    return ok(b);
  }

  // What one aircraft could earn on a route each way: the best passenger type against the best freighter.
  function pays(S, a, b) {
    const x = X(S), d = dist(a, b), r = { id: 0, a, b, fare: defaultFare() }, gate = S.hubs[a] ? Math.max(1, gateCap(S, a) - departures(S, a)) : 90, out = {};
    for (const side of ['pax', 'cargo']) for (const t of QUICK[side]) {
      if (!leasable(S, t) || whyNotFly(t, a, b)) continue;
      const n = Math.min(maxTrips(S, t, d), gate), { rate, age } = leaseTerms(S, t); if (n < 1) continue;
      const as = [{ type: t, cfg: defaultCfg(t), n, rate, age }]; r.fare = bestFares(S, r, as, x);
      const p = forecast(S, r, as, x).profit - rate * (1 - Math.min(1, n * cycleTime(S, t, d) / PLANE_HOURS)); if (out[side] === undefined || p > out[side]) out[side] = p;
    }
    return out;
  }
  // Would the aircraft on a route earn more with the seats out (or back in)? Counts every route they fly.
  function swapGain(S, id) {
    const on = planesOn(S, id).map(o => o.p).filter(p => TYPE[p.type].seats); if (!on.length) return null;
    const box = on.filter(p => p.cfg.box).length * 2 >= on.length, move = on.filter(p => !!p.cfg.box === box), ids = new Set(move.flatMap(p => p.rot.map(q => q.r))), x = X(S);
    const best = as => q => { const r = routeById(S, q), l = as(q); return forecast(S, { ...r, fare: bestFares(S, r, l, x) }, l, x).profit; };
    const now = sum(ids, best(q => assignsOf(S, q))), then = sum(ids, best(q => assignsOf(S, q).map(o => move.includes(o.plane) ? { ...o, cfg: box ? o.plane.stow || defaultCfg(o.type) : presetCfg(o.type, 'box') } : o)));
    return { to: box ? 'pax' : 'cargo', gain: then - now, now, then, planes: move, cost: sum(move, p => swapCost(TYPE[p.type])), busy: move.some(p => p.check || p.due), routes: [...ids] };
  }
  function swapRoute(S, id) {
    const g = swapGain(S, id); if (!g) return no('Nothing here can be switched.');
    if (g.busy) return no('Wait until the work on these aircraft is done.'); if (S.cash < g.cost) return no('Not enough cash.');
    for (const p of g.planes) swapCabin(S, p.id); for (const q of g.routes) optimiseFares(S, q); return ok(g);
  }

  // Where an aircraft is right now: {a, b, f} with f from 0 to 1, or parked at a city.
  function where(S, p, t) {
    t = t === undefined ? S.t : t;
    const L = p.leg;
    if (!L || t < L.dep) return { at: L ? L.a : p.base };
    return { a: L.a, b: L.b, f: clamp((t - L.dep) / (L.arr - L.dep), 0, 1), route: L.r, dep: L.dep, arr: L.arr };
  }
  // The world's airlines, by passengers or by tonnes of cargo a week. Cargo airlines only count in the second.
  function league(S, by = 'pax') {
    const you = { you: true, id: 'you', name: S.name, color: S.livery.p, hub: S.home, style: '', routes: S.routes, pax: S.hist.length ? S.hist[S.hist.length - 1].pax : S.wk.pax, tonnes: S.hist.length ? S.hist[S.hist.length - 1].tonnes || 0 : S.wk.tonnes, fleet: S.planes.length, value: airlineValue(S), quality: Math.round(S.rep), lf: S.hist.length && S.hist[S.hist.length - 1].seats ? S.hist[S.hist.length - 1].pax / S.hist[S.hist.length - 1].seats : 0 };
    return [...S.rivals.filter(v => !v.dead && (by === 'tonnes' || !v.cargo)), you].sort((a, b) => b[by] - a[by]);
  }

  // Medals added to the game later, handed out quietly to airlines that already deserve them
  function medalsDue(S) {
    const had = S.done.length; for (const g of medals(S)) if (!S.done.includes(g.id) && reached(S, g) >= g.need) { S.done.push(g.id); prize(S, g.reward); addXp(S, MEDAL_XP[g.tier]); }
    if (S.done.length > had) news(S, 'goal', `${S.done.length - had} new ${S.done.length - had === 1 ? 'medal matches' : 'medals match'} what you’ve already done. See them in Awards.`);
  }
  // Saves are plain JSON.
  const save = S => JSON.stringify(S);
  function load(text) {
    const S = JSON.parse(text);
    if (!S || S.v !== 1 || !AP[S.home] || !Array.isArray(S.planes) || !Array.isArray(S.routes)) throw new Error('Not an Airline Manager save.');
    for (const p of S.planes) if (!TYPE[p.type]) throw new Error('This save uses an unknown aircraft.');
    // Saves from before levels existed start with what they've already earned.
    if (S.lvl === undefined) {
      Object.assign(S, freshGame()); S.flown = [...new Set(S.planes.map(p => p.type))]; for (const w of S.hist) S.best = Math.max(S.best, profitOf(w));
      for (let i = S.hist.length - 1; i >= 0 && profitOf(S.hist[i]) > 0; i--) S.streak++;
      S.xp = S.stats.flights * 5 + S.stats.visited.length * 50 + S.done.length * 120; while (S.xp >= xpNeed(S.lvl)) { S.xp -= xpNeed(S.lvl); S.lvl++; S.perkPts++; }
    }
    if (!S.frt) { S.frt = freshFreight(S.t); S.mkt = []; }
    // Saves from before world events, decisions and challenges. The medals they deserve come last, below.
    const older = !S.world || !S.rights;
    if (!S.world) {
      Object.assign(S, live.fresh(Math.floor(S.t / 24) * 24)); S.stats = { ...live.freshStats(), ...S.stats };
    }
    // Saves from before licences and traffic rights
    if (!S.rights) permits.upgrade(S);
    // Saves from before cargo airlines: they come in as big as the other rivals have grown
    if (S.rivals.length && !S.rivals.some(v => v.cargo)) { const l = S.rivals.filter(v => !v.dead); addHaulers(S, clamp(sum(l, v => v.routes.length) / 800, 1, 2)); scoreRivals(S); }
    if (older) medalsDue(S);
    return S;
  }

  const api = {
    WEEK, PLANE_HOURS, K, CLS, UNIT, GATES, AP, AIRPORTS, TYPE, TYPES: FLEET.AIRCRAFT, CATS: FLEET.CATS, PRESETS, FACILITY, DIFF, PROJECT, REV, COST, FARE_MIN, FARE_MAX,
    clamp, sum, total, profitOf, dist, refFare, rateFor, cargoPay, market, background, season, date, day, year,
    newGame, save, load, step, dirty, X, routeById, planeById, planesOn, routesAt, findRoute, rivalsOn, isHub, assignsOf, perf, perfOf, forecast, bestFares,
    comfort, planeAge, planeValue, value, reputation, serviceScore, awareAt, quality, blockTime, turnTime, cycleTime, maxTrips, fuelPrice, flightCost, hoursUsed,
    mainDeck, cargoOf, paxIndex, cargoIndex, eventCargo, swapCost, SWAP_DAYS, swapCabin, swapGain, swapRoute, pays,
    presetCfg, defaultCfg, cfgUnits, cfgOk, onSale, newBuild, leasable, depositWeeks, leaseTerms, leaseAge, leadDays, bulk, routeCost, hubCost, facilityCost,
    debt, netWorth, airlineValue, creditScore, creditLimit, loanRate, loanRoom, overdraft, lastProfits, overheadWeekly, adBudget,
    whyNotFly, canOpen, openRoute, closeRoute, setFare, optimiseFares, gateCap, departures, room, assign, acquire, buyUsed, salePrice, disposePlane, buyoutPrice, buyout, buyouts, refitCost, refit, checkCost, checkDays, sendCheck,
    openHub, upgradeHub, borrow, repay, campaignCost, campaign, setPolicy, projCost, startProject, hedgeCost, hedge, cycles, where, league, idealTypes, adviseTypes, adviseRoutes, spare, fillRoutes, earnings, bestTrips, tuneTrips, closed, news, goals,
    PERK, PERK_MAX, perk, xpNeed, levelCash, rankOf, perkOffer, pickPerk, claim, questXp, grade, gradeOf, contracts, progress, reached, medals, nextGoals, MEDAL_XP,
    question: S => live.question(S), answer: (S, i) => live.answer(S, i), trialOffer: S => live.trialOffer(S), startTrial: (S, id) => live.startTrial(S, id), endTrial: S => live.endTrial(S),
    onLicence: null, onRegion: null, onLand: null, onGoal: null, onLevel: null, onQuest: null, onWeek: null, onFlown: null, onWorld: null, onRival: null, onAsk: null, onStar: null, onTrial: null,
  };
  live = api.live = LIVE({ api, AP, AIRPORTS, TYPE, TYPES: FLEET.AIRCRAFT, PROJECT, GATES, ok, no, rnd, pick, range, clamp, sum, total, profitOf, dist, date, year, value, dirty, news, earn, invest, prize, addXp, questXp, perk, round2,
    findRoute, rivalsOn, perfOf, planeById, departures, awareAt, facilityCost, startWork, addPlane, defaultCfg, lastProfits, league, scoreRivals, fillRival });
  permits = api.permits = PERMITS({ api, live, AP, AIRPORTS, ok, no, news, dirty, sum, dist, market, invest, addXp, planeAge, creditScore, airlineValue });
  for (const g of CONTENT.GOALS) if (g.all) g.need = g.all(api);
  return api;
});
