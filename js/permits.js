// Where you may fly. A licence sets how far, a region opens when you qualify for it, and every country sells its own traffic rights.
// No page code. sim.js hands over its own tools as E. The numbers in LICENCES, REGIONS and RISE are safe to edit.
(function (root) {
  // asks: what the authority wants to see, as [what, how much]. See ASK below.
  const LICENCES = [
    { name: 'Domestic', km: 1500, asks: [] },
    { name: 'Regional', km: 3500, cost: 1.5e6, days: 7, asks: [['lvl', 10], ['flights', 500], ['streak', 4]] },
    { name: 'Medium-haul', km: 6500, cost: 15e6, days: 14, asks: [['lvl', 15], ['flights', 2500], ['ontime', 80]] },
    { name: 'Long-haul', km: 11500, cost: 90e6, days: 21, asks: [['lvl', 21], ['flights', 12000], ['fleet', 35], ['rep', 70]] },
    { name: 'Ultra-long-haul', km: Infinity, cost: 500e6, days: 28, asks: [['lvl', 27], ['flights', 50000], ['hubs', 3], ['ontime', 88]] },
  ];
  // Each region cares about something of its own
  const REGIONS = {
    OC: { ask: ['far', 5], why: 'Everything here is a long way from everything else.' },
    SE: { ask: ['week', 20000], why: 'Millions of people here fly for the first time every year.' },
    EA: { ask: ['ontime', 85], why: 'A late flight is a serious matter here.' },
    SA: { ask: ['cities', 20], why: 'They want airlines that serve small cities too.' },
    ME: { ask: ['rep', 72], why: 'Passengers here expect the very best.' },
    AF: { ask: ['tonnes', 10000], why: 'Fresh goods have to reach the market in time.' },
    EU: { ask: ['young', 80], why: 'Old and noisy aircraft aren’t welcome.' },
    NA: { ask: ['credit', 70], why: 'They read your accounts before anything else.' },
    LA: { ask: ['streak', 10], why: 'Too many airlines came here and went broke.' },
  };
  // What each new region wants on top of that, as [level, airline value]. Every region you open raises the bar for the next.
  const RISE = [[14, 250e6], [17, 1e9], [20, 3e9], [23, 7e9], [26, 14e9], [30, 26e9], [33, 45e9], [37, 70e9]];
  const START = 3, BUSY = 4000;     // every airline starts with rights to at least three cities that 4,000 people a week want to fly to

  const make = E => {
    const { AP, AIRPORTS, dist, ok, no, news, dirty, sum } = E, count = n => n.toLocaleString('en');
    const LAND = {};
    for (const a of AIRPORTS) { const L = LAND[a.iso] || (LAND[a.iso] = { iso: a.iso, name: a.country, region: a.region, codes: [], pax: 0, big: a.code }); L.codes.push(a.code); L.pax += a.pax; if (a.pax > AP[L.big].pax) L.big = a.code; }
    const REGION = E.live.REGION, the = iso => E.live.land(LAND[iso].name), and = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;

    // ---------- what you hold ----------
    // Every pin on the map asks this, so the list is kept as a set.
    const sets = new WeakMap();
    function lands(S) { let c = sets.get(S.rights); if (!c || c.n !== S.rights.open.length) sets.set(S.rights, c = { n: S.rights.open.length, set: new Set(S.rights.open) }); return c.set; }
    const has = (S, code) => lands(S).has(AP[code].iso);
    const reach = S => Math.max(LICENCES[S.rights.lic - 1].km, S.rights.base);
    const may = (S, a, b) => has(S, b) && dist(a, b) <= reach(S);
    // The first licence that covers a distance
    const licFor = (S, d) => { let i = S.rights.lic; while (i < LICENCES.length && LICENCES[i - 1].km < d) i++; return i; };
    // Everything that still stands between you and a route, in the order to deal with it
    function steps(S, a, b) {
      const { iso, region } = AP[b], d = dist(a, b), l = [];
      if (!lands(S).has(iso)) { if (!S.rights.regions.includes(region)) l.push({ kind: 'region', id: region }); l.push({ kind: 'land', id: iso }); }
      if (d > reach(S)) l.push({ kind: 'licence', id: licFor(S, d), d });
      return l;
    }
    const say = (S, q) => q.kind === 'region' ? `${up(REGION[q.id])} isn’t open to you yet.` : q.kind === 'land' ? `You need traffic rights for ${the(q.id)} first.` : `Your licence covers flights up to ${count(reach(S))} km. This one is ${count(q.d)} km.`;
    const up = s => s[0].toUpperCase() + s.slice(1);

    // ---------- what they ask for ----------
    const last4 = S => S.hist.slice(-4), share = (l, f) => { const n = sum(l, w => w.flights); return n ? sum(l, f) / n : 0; }, stars = v => (Math.floor(v / 2) / 10).toFixed(1), cash = n => n >= 1e9 ? `$${Math.floor(n / 1e8) / 10}B` : `$${Math.floor(n / 1e6)}M`;
    const ASK = {
      licence: { at: S => S.rights.lic, text: n => `Hold a ${LICENCES[n - 1].name} licence`, flag: true },
      lvl: { at: S => S.lvl, text: n => `Reach level ${n}` },
      flights: { at: S => S.stats.flights, text: n => `Make ${count(n)} flights` },
      value: { at: S => E.airlineValue(S), text: n => `Be worth ${cash(n)}`, show: v => cash(v) },
      week: { at: S => S.hist.length ? S.hist[S.hist.length - 1].pax : 0, text: n => `Carry ${count(n)} passengers in a week` },
      rep: { at: S => S.rep, text: n => `Earn a reputation of ${stars(n)} stars`, show: stars },
      ontime: { at: S => Math.floor((1 - share(last4(S), w => w.late)) * (last4(S).length ? 100 : 0)), text: n => `Land ${n}% of flights on time over four weeks`, show: v => `${v}%` },
      fleet: { at: S => S.planes.length, text: n => `Run ${n} aircraft` },
      hubs: { at: S => Object.keys(S.hubs).length, text: n => `Have ${n} hubs` },
      cities: { at: S => new Set(S.routes.flatMap(r => [r.a, r.b])).size, text: n => `Serve ${n} cities` },
      far: { at: S => S.routes.filter(r => dist(r.a, r.b) >= 1500 && r.last && r.last.flights).length, text: n => `Fly ${n} routes of 1,500 km or more` },
      tonnes: { at: S => S.stats.tonnes, text: n => `Carry ${count(n)} tonnes of cargo` },
      young: { at: S => S.planes.length ? Math.floor(S.planes.filter(p => E.planeAge(S, p) < 12).length / S.planes.length * 100) : 0, text: n => `Have ${n}% of your fleet under 12 years old`, show: v => `${v}%` },
      credit: { at: S => E.creditScore(S), text: n => `Have a credit rating of ${n}` },
      streak: { at: S => S.streak, text: n => `Make a profit ${n} weeks in a row` },
    };
    const check = (S, asks) => asks.map(([k, need]) => { const A = ASK[k], at = A.at(S); return { kind: k, need, at, done: at >= need, text: A.text(need), flag: !!A.flag, now: (A.show || (v => count(Math.floor(v))))(Math.min(at, need)), of: (A.show || count)(need) }; });
    const abroad = S => S.rights.regions.filter(r => r !== AP[S.home].region).length;     // regions you opened besides your own
    const regionAsks = (S, r) => { if (r === AP[S.home].region) return [['licence', 2]]; const [l, p] = RISE[Math.min(RISE.length - 1, abroad(S))]; return [['licence', 2], ['lvl', l], ['value', p], REGIONS[r].ask]; };
    const licChecks = (S, i = S.rights.lic + 1) => LICENCES[i - 1] ? check(S, LICENCES[i - 1].asks) : [], regionChecks = (S, r) => check(S, regionAsks(S, r));
    const met = l => l.every(q => q.done);
    const canApply = S => S.rights.lic < LICENCES.length && !S.rights.apply && met(licChecks(S));
    const canOpen = (S, r) => !S.rights.regions.includes(r) && r !== AP[S.home].region && met(regionChecks(S, r));
    const openable = S => Object.keys(REGIONS).filter(r => canOpen(S, r));

    // ---------- buying and applying ----------
    const office = S => S.proj.gov || 0, tidy = n => { const p = Math.pow(10, Math.max(4, Math.floor(Math.log10(n)) - 1)); return Math.round(n / p) * p; };
    // Big markets cost more, other regions cost double, and every country you add makes the next one a little dearer.
    const price = (S, iso) => tidy((0.25 + 0.32 * Math.pow(LAND[iso].pax, 0.7)) * 1e6 * (LAND[iso].region === AP[S.home].region ? 1 : 2) * (1 + 0.04 * S.rights.bought) * (1 - 0.08 * office(S)));
    const wait = (S, i) => Math.round(LICENCES[i - 1].days * (1 - 0.2 * office(S)));
    function apply(S) {
      const R = S.rights, L = LICENCES[R.lic]; if (!L) return no('You hold the highest licence there is.'); if (R.apply) return no('Your application is being checked.');
      const l = licChecks(S).find(q => !q.done); if (l) return no(`Not yet: ${l.text[0].toLowerCase()}${l.text.slice(1)}.`); if (S.cash < L.cost) return no('Not enough cash.');
      E.invest(S, L.cost); R.apply = { to: R.lic + 1, from: S.t, until: S.t + wait(S, R.lic + 1) * 24 }; news(S, 'info', `Inspectors start checking your airline for the ${L.name} licence.`, { permits: 1 }); return ok({ until: R.apply.until });
    }
    function openRegion(S, r) {
      if (S.rights.regions.includes(r)) return no('This region is already open.'); const l = regionChecks(S, r).find(q => !q.done); if (l) return no(`Not yet: ${l.text[0].toLowerCase()}${l.text.slice(1)}.`);
      welcome(S, r); E.addXp(S, 400); return ok();
    }
    function welcome(S, r) { S.rights.regions.push(r); dirty(S); const n = inRegion(r).filter(L => !lands(S).has(L.iso)).length; if (n) news(S, 'goal', `${up(REGION[r])} opens to you. ${n === 1 ? 'One country there sells' : `${n} countries there sell`} traffic rights.`, { permits: 1, region: r }); if (E.api.onRegion) E.api.onRegion(r, n); }
    const inRegion = r => Object.values(LAND).filter(L => L.region === r);
    function grant(S, iso) { if (!S.rights.open.includes(iso)) S.rights.open.push(iso); dirty(S); }
    function buy(S, iso, cost = price(S, iso), quiet) {
      const L = LAND[iso]; if (!L) return no('No such country.'); if (lands(S).has(iso)) return no(`You already have traffic rights for ${the(iso)}.`); if (!S.rights.regions.includes(L.region)) return no(say(S, { kind: 'region', id: L.region })); if (S.cash < cost) return no('Not enough cash.');
      E.invest(S, cost); S.rights.bought++; grant(S, iso); E.addXp(S, 60); if (!quiet) news(S, 'good', `You have traffic rights for ${the(iso)}. ${L.codes.length === 1 ? `${AP[L.big].city} is` : `${L.codes.length} cities are`} now open to you.`, { city: L.big }); return ok({ cost, land: L });
    }

    // ---------- looking at a country ----------
    // The city closest to one of your hubs
    function nearest(S, iso) { let b = null; for (const h in S.hubs) for (const c of LAND[iso].codes) { const d = dist(h, c); if (!b || d < b.d) b = { h, c, d }; } return b; }
    // Travellers a week, each way, between your hubs and the cities there that your licence reaches
    const worth = (S, iso) => { const km = reach(S); return sum(LAND[iso].codes, c => Math.max(0, ...Object.keys(S.hubs).filter(h => h !== c && dist(h, c) <= km).map(h => E.market(h, c).total))); };

    // ---------- where an airline starts ----------
    // An airline needs three cities with enough travellers to live on. In most countries those are at home. One from a huge, empty country
    // may fly further, and one from a small country starts with rights to its neighbours as well.
    const starts = {};
    function start(home) {
      if (starts[home]) return starts[home];
      const A = AP[home], open = [A.iso], up100 = d => Math.ceil(d / 100) * 100, all = AIRPORTS.filter(a => a !== A && (a.iso !== 'KP' || A.iso === 'KP')).map(a => ({ c: a.code, iso: a.iso, d: dist(home, a.code) })).filter(o => o.d >= 80 && o.d <= 4000);
      for (const o of all) o.m = E.market(home, o.c).total;
      const top = all.map(o => o.m).sort((p, q) => q - p), bar = Math.min(BUSY, (top[Math.min(4, top.length - 1)] || 0) * 0.9), far = o => o.d + (o.iso === A.iso ? -1500 : AP[o.c].region === A.region ? 0 : 500);
      const busy = all.filter(o => o.m >= bar).sort((p, q) => far(p) - far(q)); let km = LICENCES[0].km;
      for (const o of busy) { if (busy.filter(q => q.d <= km && open.includes(q.iso)).length >= START) break; if (!open.includes(o.iso)) open.push(o.iso); km = Math.max(km, up100(o.d)); }
      const mine = () => all.filter(o => o.d <= km && open.includes(o.iso));
      for (const o of all.slice().sort((p, q) => far(p) - far(q))) { if (mine().length >= 5) break; if (!open.includes(o.iso)) open.push(o.iso); km = Math.max(km, up100(o.d)); }
      return (starts[home] = { open, km, cities: mine().length, busy: mine().filter(o => o.m >= 5000).length });
    }
    const everything = () => ({ lic: LICENCES.length, base: 1500, apply: null, regions: Object.keys(REGIONS), open: Object.keys(LAND), bought: 0, free: true, told: {} });
    const fresh = (home, diff) => { if (diff === 'free') return everything(); const s = start(home); return { lic: 1, base: s.km, apply: null, regions: [], open: s.open.slice(), bought: 0, told: {} }; };
    // Airlines from before permits keep every country they have ever flown to, and a licence for their longest route.
    function upgrade(S) {
      const R = S.rights = fresh(S.home, S.diff.id); if (R.free) return;
      for (const c of [...Object.keys(S.hubs), ...S.routes.flatMap(r => [r.a, r.b]), ...S.stats.visited]) if (!R.open.includes(AP[c].iso)) R.open.push(AP[c].iso);
      R.bought = Math.floor((R.open.length - 1) / 2);
      const d = Math.max(0, ...S.routes.map(r => dist(r.a, r.b))), out = R.open.some(i => !start(S.home).open.includes(i)); R.lic = licFor(S, d); if (out || R.lic > 1) R.lic = Math.max(2, R.lic);
      if (R.lic > 1) R.regions = [...new Set([AP[S.home].region, ...R.open.map(i => LAND[i].region)])];
      S.invites = S.invites.filter(i => has(S, i.city)); S.quests = S.quests.filter(z => z.done || !z.city || has(S, z.city));
      news(S, 'info', `New rules: airlines now need licences and traffic rights. Yours keeps all ${R.open.length} countries it has flown to.`, { permits: 1 });
    }

    // ---------- called by the engine ----------
    function daily(S) {
      const R = S.rights; if (R.free) return;
      if (R.apply && R.apply.until <= S.t) {
        const L = LICENCES[R.apply.to - 1]; R.lic = R.apply.to; R.apply = null; dirty(S); news(S, 'goal', `The inspectors are satisfied. You now hold a ${L.name} licence.`, { permits: 1 }); E.addXp(S, 150 * R.lic); if (E.api.onLicence) E.api.onLicence(R.lic, L);
        const h = AP[S.home].region; if (R.lic >= 2 && !R.regions.includes(h)) welcome(S, h);
      }
      const tell = (k, text) => { if (!R.told[k]) { R.told[k] = 1; news(S, 'good', text, { permits: 1 }); } };
      if (canApply(S)) tell('L' + R.lic, `You qualify for a ${LICENCES[R.lic].name} licence. Apply for it in Permits.`);
      const n = openable(S).length; if (n) tell('R' + R.regions.length, 'You qualify to open a new region. Choose one in Permits.');
    }
    // What is waiting for you: a licence you can pay for, or a region you can open
    const ready = S => S.rights.free ? 0 : (canApply(S) && S.cash >= LICENCES[S.rights.lic].cost ? 1 : 0) + (openable(S).length ? 1 : 0);

    return { LICENCES, REGIONS, RISE, LAND, the, and, lands, has, reach, may, steps, say, licChecks, regionChecks, canApply, canOpen, openable, met, abroad, inRegion, price, wait, apply, openRegion, buy, nearest, worth, start, fresh, upgrade, daily, ready, everything, licFor };
  };
  if (typeof module === 'object' && module.exports) module.exports = make; else root.PERMITS = make;
})(this);
