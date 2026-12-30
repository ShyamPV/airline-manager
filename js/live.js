// What happens around you: world events, decisions that need an answer, challenges and rival takeovers.
// No page code. sim.js hands over its own tools as E and calls daily(), weekly() and flight().
(function (root) {
  const REGION = { OC: 'Oceania', SE: 'Southeast Asia', EA: 'East Asia', SA: 'South and Central Asia', ME: 'the Middle East', AF: 'Africa', EU: 'Europe', NA: 'North America', LA: 'Latin America' };
  const THE = /^(United|Netherlands|Philippines|Maldives|Bahamas|Czech R|Dominican|Democratic|Central African|Gambia|Ivory|Solomon|Marshall|Cook|Cayman|Faroe|Seychelles|Comoros|Isle)/;
  const land = n => (THE.test(n) ? 'the ' : '') + n;

  const VOLCANOES = [['Katla', 63.6, -19], ['Etna', 37.7, 15], ['Klyuchevskoy', 56, 160.6], ['Merapi', -7.5, 110.4], ['Taal', 14, 121], ['Sakurajima', 31.6, 130.7], ['Villarrica', -39.4, -71.9], ['Cotopaxi', -0.7, -78.4], ['Popocatépetl', 19, -98.6], ['Ruapehu', -39.3, 175.6], ['Redoubt', 60.5, -152.7], ['Nyiragongo', -1.5, 29.2], ['Rainier', 46.9, -121.8]];
  // Where big storms form, in which months, and the way they usually travel
  const BASINS = [
    ['Typhoon', [6, 7, 8, 9, 10], [[13, 141], [17, 134], [21, 127], [26, 124], [31, 128], [36, 137]]],
    ['Typhoon', [7, 8, 9, 10, 11], [[11, 138], [14, 129], [16, 121], [18, 113], [21, 107]]],
    ['Hurricane', [6, 7, 8, 9, 10, 11], [[14, -52], [17, -62], [20, -71], [23, -78], [27, -81], [33, -79], [39, -73]]],
    ['Hurricane', [7, 8, 9, 10], [[14, -75], [18, -82], [23, -88], [28, -91], [32, -90]]],
    ['Cyclone', [12, 1, 2, 3, 4], [[-13, 158], [-17, 151], [-21, 151], [-26, 153], [-31, 156], [-35, 166], [-38, 176]]],
    ['Cyclone', [12, 1, 2, 3], [[-12, 62], [-17, 58], [-21, 55], [-25, 47]]],
    ['Cyclone', [4, 5, 10, 11], [[10, 88], [14, 85], [18, 86], [22, 89]]],
  ];
  const STORM_NAMES = ['Ana', 'Bruno', 'Celia', 'Dario', 'Elena', 'Faro', 'Gita', 'Hugo', 'Iris', 'Joel', 'Kira', 'Leo', 'Mina', 'Nilo', 'Opal', 'Pedro', 'Quinn', 'Rosa', 'Sami', 'Tala', 'Uma', 'Vera', 'Wade', 'Yara', 'Zeno'];
  const NEWCOMERS = [
    { id: 'zephyr', name: 'Zephyr', code: 'ZP', hub: 'AMS', style: 'Low-cost', quality: 47, color: '#1f9e89' }, { id: 'southx', name: 'Southern Cross Jet', code: 'SJ', hub: 'BNE', style: 'Full-service', quality: 66, color: '#7a4fb0' },
    { id: 'copper', name: 'Copperline', code: 'CL', hub: 'ATL', style: 'Low-cost', quality: 50, color: '#b0632a' }, { id: 'jasmine', name: 'Jasmine Air', code: 'JM', hub: 'BKK', style: 'Premium', quality: 80, color: '#b04a8a' },
    { id: 'savanna', name: 'Savanna Wings', code: 'SW', hub: 'NBO', style: 'Full-service', quality: 58, color: '#8a8a2a' }, { id: 'glacier', name: 'Glacier Air', code: 'GL', hub: 'ARN', style: 'Premium', quality: 78, color: '#5a8fb8' },
    { id: 'orinoco', name: 'Orinoco', code: 'OR', hub: 'LIM', style: 'Low-cost', quality: 45, color: '#2f8f5a' }, { id: 'saffron', name: 'Saffron Airways', code: 'SF', hub: 'BOM', style: 'Full-service', quality: 63, color: '#d07a1a' },
  ];

  const make = E => {
    const { AP, AIRPORTS, TYPE, dist, rnd, pick, range, clamp, sum, news, dirty, ok, no } = E, WEEK = 168;
    const RAD = Math.PI / 180, week = S => S.t / WEEK, month = S => E.date(S).getUTCMonth() + 1, hubs = S => Object.keys(S.hubs);
    const gap = (lat, lon, c) => { const A = AP[c], s = Math.sin((A.lat - lat) * RAD / 2) ** 2 + Math.cos(A.lat * RAD) * Math.cos(lat * RAD) * Math.sin((A.lon - lon) * RAD / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(s))); };
    const near = (lat, lon, km) => AIRPORTS.filter(a => gap(lat, lon, a.code) < km).map(a => a.code);
    const served = S => [...new Set(S.routes.flatMap(r => [r.a, r.b]))];
    // Trouble finds your hubs more often than any other city
    const target = (S, l) => { const own = l.filter(c => S.hubs[c]); return own.length && rnd(S) < 0.42 ? pick(S, own) : l.length ? pick(S, l) : null; };
    const nice = n => { const p = Math.pow(10, Math.max(4, Math.floor(Math.log10(Math.max(1e4, n))) - 1)); return Math.round(n / p) * p; };
    // Sums that grow with your airline: a share of last week's income
    const income = S => S.hist.length ? E.total(S.hist[S.hist.length - 1].rev) : 1.5e6;
    const share = (S, k) => nice(Math.max(1.2e5, income(S) * k) * (1 - 0.08 * E.perk(S, 'calm')));
    const cash = n => `$${n >= 1e6 ? +(n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : Math.round(n / 1e3) + 'K'}`;
    const days = n => `${n} day${n === 1 ? '' : 's'}`;

    // ---------- world events ----------
    // Where an event reaches: everywhere, a region, a country, some cities, or only flights between two regions.
    const sets = new WeakMap(), setOf = l => { let s = sets.get(l); if (!s) sets.set(l, s = new Set(l)); return s; };
    const covers = (e, c) => !!(e.all || (e.region && AP[c].region === e.region) || (e.iso && AP[c].iso === e.iso) || (e.cities && setOf(e.cities).has(c)));
    function hits(e, a, b) {
      if (e.link) { const p = AP[a].region, q = AP[b].region; return (p === e.link[0] && q === e.link[1]) || (p === e.link[1] && q === e.link[0]); }
      return (covers(e, a) || covers(e, b)) && (!e.short || dist(a, b) < e.short) && (!e.long || dist(a, b) > e.long);
    }
    // pax, cargo, fuel, fees and wear multiply; cancel and late are chances
    function factor(S, key, a, b) { let m = 1; for (const e of S.world) if (e[key] && hits(e, a, b)) m *= e[key]; return m; }
    function risk(S, key, a, b) { let q = 1; for (const e of S.world) if (e[key] && hits(e, a, b)) q *= 1 - e[key]; return 1 - q; }
    const shut = (S, c) => S.world.some(e => e.closed && covers(e, c));
    // How much of a disruption still gets through once your weather desk has done its work
    const exposed = S => (1 - 0.15 * (S.proj.met || 0)) * (1 - 0.06 * E.perk(S, 'wx'));
    const slowWork = S => S.world.some(e => e.slow) ? 3 : 0;
    // A storm's position right now, on the way along its track
    function storm(e, t) {
      const f = clamp((t - e.from) / (e.until - e.from), 0, 1) * (e.path.length - 1), i = Math.min(e.path.length - 2, Math.floor(f)), k = f - i, p = e.path[i], q = e.path[i + 1];
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    }

    // Which of your cities a storm will still cross, and when
    function landfall(S, e) {
      const mine = served(S), out = new Map();
      for (let t = S.t; t <= e.until; t += 6) { const at = storm(e, t); for (const c of mine) if (gap(at[0], at[1], c) < e.km) { const o = out.get(c); if (o) o.to = t; else out.set(c, { c, from: t, to: t }); } }
      return [...out.values()].sort((a, b) => a.from - b.from);
    }

    // from: the first week it can happen. w: how often, against the others.
    const WORLD = {
      cyclone: { icon: 'tornado', w: 2.4, from: 2, tip: 'It moves on every day. Airports reopen once it has passed.', make(S) {
        const mine = served(S), l = BASINS.filter(b => b[1].includes(month(S)) && mine.some(c => b[2].some(p => gap(p[0], p[1], c) < 420))); if (!l.length) return null;
        const b = pick(S, l), jig = () => range(S, -0.9, 0.9), name = `${b[0]} ${STORM_NAMES[S.live.storm++ % STORM_NAMES.length]}`, path = b[2].map(p => [p[0] + jig(), p[1] + jig()]);
        return { label: name, path, at: path[0], km: Math.round(range(S, 330, 460)), closed: true, cities: [], days: [path.length + 0.5, path.length + 2], text: `${name} is on its way. Airports in its path will close as it passes.`, end: `${name} has blown itself out.` };
      } },
      ash: { icon: 'mountain', w: 0.8, from: 6, tip: 'There is nothing to do but wait for the wind to change.', make(S) {
        const mine = served(S), l = VOLCANOES.filter(v => mine.some(c => gap(v[1], v[2], c) < 1500)); if (!l.length) return null;
        const v = pick(S, l), km = Math.round(range(S, 1100, 1750)); return { label: `Ash from ${v[0]}`, at: [v[1], v[2]], km, cities: near(v[1], v[2], km), cancel: 0.62, days: [3, 6], text: `${v[0]} erupts. Ash drifts across the sky and grounds most flights nearby.`, end: `The ash from ${v[0]} has cleared.` };
      } },
      freeze: { icon: 'snowflake', w: 1.5, from: 2, tip: 'Thorough maintenance and a weather desk keep more flights on time.', make(S) {
        const m = month(S), l = served(S).filter(c => [12, 1, 2].includes(m) ? AP[c].lat > 38 : [6, 7, 8].includes(m) && AP[c].lat < -41); if (!l.length) return null;
        const c = AP[target(S, l)]; return { label: 'Deep freeze', place: c.city, at: [c.lat, c.lon], km: 950, cities: near(c.lat, c.lon, 950), cancel: 0.2, late: 0.3, days: [5, 10], text: `Snow and ice settle around ${c.city}. Expect delays and cancelled flights.`, end: `The snow around ${c.city} is melting.` };
      } },
      heat: { icon: 'sun', w: 1, from: 3, tip: 'Flights run late in the afternoon heat. It passes by itself.', make(S) {
        const m = month(S), l = served(S).filter(c => [6, 7, 8].includes(m) ? AP[c].lat > 24 && AP[c].lat < 48 : [12, 1, 2].includes(m) && AP[c].lat < -22 && AP[c].lat > -40); if (!l.length) return null;
        const c = AP[target(S, l)]; return { label: 'Heatwave', place: c.city, at: [c.lat, c.lon], km: 1000, cities: near(c.lat, c.lon, 1000), cancel: 0.06, late: 0.2, days: [7, 14], text: `A heatwave settles over ${c.city}. Hot, thin air keeps aircraft on the ground longer.`, end: `Cooler air reaches ${c.city}.` };
      } },
      atc: { icon: 'tower', w: 1.3, from: 3, tip: 'Flights to other countries are not affected.', make(S) {
        const c = AP[target(S, served(S))]; return { label: 'Controllers’ strike', place: c.country, iso: c.iso, cancel: 0.38, late: 0.2, days: [2, 5], text: `Air traffic controllers walk out in ${land(c.country)}. More than a third of flights are cancelled.`, end: `Air traffic controllers in ${land(c.country)} are back at work.` };
      } },
      bags: { icon: 'luggage', w: 1.1, from: 2, tip: 'Only flights to and from this city run late.', make(S) {
        const c = AP[target(S, served(S).filter(q => AP[q].pax >= 8))]; if (!c) return null; return { label: 'Baggage chaos', place: c.city, cities: [c.code], cancel: 0.04, late: 0.42, days: [4, 9], text: `The baggage system fails in ${c.city}. Nothing leaves on time.`, end: `Bags are moving again in ${c.city}.` };
      } },
      tour: { icon: 'trending-up', good: 1, w: 1.1, from: 5, tip: 'A good time to add seats there, or to raise fares.', make(S) {
        const r = AP[pick(S, served(S))].region; return { label: 'Travel boom', place: REGION[r], region: r, pax: 1.22, days: [50, 100], text: `Everybody wants to visit ${REGION[r]} this year. 22% more people are booking.`, end: `The travel boom in ${REGION[r]} cools down.` };
      } },
      flu: { icon: 'activity', w: 0.6, from: 22, tip: 'Cargo pays more meanwhile. Seats can come out and go back in later.', make(S) {
        const r = AP[pick(S, served(S))].region; return { label: 'Health scare', place: REGION[r], region: r, pax: 0.7, cargo: 1.25, days: [42, 75], text: `A health scare in ${REGION[r]} keeps 30% of passengers at home. Medical supplies fill the holds.`, end: `The health scare in ${REGION[r]} is over and people are booking again.` };
      } },
      sky: { icon: 'globe', good: 1, w: 1, from: 8, tip: 'New long routes between the two pay best while it lasts.', make(S) {
        const a = AP[pick(S, hubs(S))].region, l = Object.keys(REGION).filter(r => r !== a && S.rights.open.some(i => E.api.permits.LAND[i].region === r)); if (!l.length) return null; const b = pick(S, l); return { label: 'Open skies deal', place: `${REGION[a]} and ${REGION[b]}`, link: [a, b], pax: 1.3, days: [120, 210], text: `${REGION[a].replace(/^t/, 'T')} and ${REGION[b]} sign an open skies deal. 30% more people fly between them.`, end: `The open skies deal between ${REGION[a]} and ${REGION[b]} runs out.` };
      } },
      rail: { icon: 'train', w: 0.7, from: 12, tip: 'Aircraft on short hops may earn more on longer routes.', make(S) {
        const l = ['EU', 'EA', 'NA', 'SE'].filter(r => S.routes.some(q => AP[q.a].region === r && AP[q.b].region === r && dist(q.a, q.b) < 750)); if (!l.length) return null;
        const r = pick(S, l); return { label: 'High-speed trains', place: REGION[r], region: r, short: 750, pax: 0.72, days: [150, 300], text: `Cheap high-speed trains tempt travellers in ${REGION[r]}. Flights under 750 km lose 28% of their passengers.`, end: `The cheap train tickets in ${REGION[r]} have gone. People return to short flights.` };
      } },
      space: { icon: 'shield', w: 0.8, from: 10, tip: 'Only flights of more than 3,500 km take the long way round.', make(S) {
        const l = [...new Set(S.routes.filter(q => dist(q.a, q.b) > 3500).flatMap(q => [AP[q.a].region, AP[q.b].region]))]; if (!l.length) return null;
        const r = pick(S, l); return { label: 'Airspace closed', place: REGION[r], region: r, long: 3500, fuel: 1.18, days: [40, 80], text: `Part of the sky near ${REGION[r]} is closed. Long flights take a detour and burn 18% more fuel.`, end: `The airspace near ${REGION[r]} reopens.` };
      } },
      dry: { icon: 'fuel', w: 0.9, from: 4, tip: 'Routes from your other hubs still fill up at the normal price.', make(S) {
        const c = AP[pick(S, hubs(S))]; return { label: 'Fuel shortage', place: c.city, cities: [c.code], fuel: 1.45, days: [10, 21], text: `A refinery fire leaves ${c.city} short of jet fuel. It costs 45% more there.`, end: `Fuel is flowing again in ${c.city}.` };
      } },
      parts: { icon: 'wrench', w: 0.8, from: 9, tip: 'Heavy checks take three days longer until parts arrive.', make: () => ({ label: 'Parts shortage', place: 'Worldwide', all: true, wear: 1.35, slow: true, days: [40, 75], text: 'Spare parts run short worldwide. Maintenance costs 35% more and heavy checks take three days longer.', end: 'Spare parts are back in stock.' }) },
      levy: { icon: 'leaf', w: 0.7, from: 14, tip: 'Fuller flights spread the charge over more people.', make(S) {
        const r = AP[pick(S, served(S))].region; return { label: 'Green levy', place: REGION[r], region: r, fees: 1.3, days: [120, 240], text: `Governments in ${REGION[r]} bring in a green levy. Airport and air traffic fees there rise 30%.`, end: `The green levy in ${REGION[r]} is scrapped.` };
      } },
    };
    const describe = e => WORLD[e.id] || { icon: e.icon || 'info', tip: e.tip || '' };
    const isGood = e => !!describe(e).good;
    const touched = (S, e) => S.routes.filter(r => e.path ? e.path.some(p => gap(p[0], p[1], r.a) < e.km || gap(p[0], p[1], r.b) < e.km) : hits(e, r.a, r.b));
    function begin(S, id, o) {
      const span = Math.round(range(S, o.days[0], o.days[1]) * 24), e = { n: S.nextId++, id, from: S.t, until: S.t + span, ...o }; delete e.days;
      S.world.push(e); dirty(S); news(S, isGood(e) ? 'good' : 'bad', e.text, { world: e.n }); if (E.api.onWorld) E.api.onWorld(e); return e;
    }
    function worldDay(S) {
      const over = S.world.filter(e => e.until <= S.t);
      if (over.length) { S.world = S.world.filter(e => e.until > S.t); dirty(S); for (const e of over) { if (e.end) news(S, 'info', e.end); if (WORLD[e.id]) S.stats.lived++; if (e.id === 'cyclone' && e.hit) S.stats.storms++; } }
      // Storms move on: some airports reopen while others close
      for (const e of S.world) if (e.path) {
        const at = storm(e, S.t), l = near(at[0], at[1], e.km); e.at = at;
        if (l.join() !== e.cities.join()) { const mine = served(S), now = l.filter(c => mine.includes(c) && !e.cities.includes(c)); e.cities = l; dirty(S); if (now.length) { e.hit = true; news(S, 'bad', `${e.label} closes ${now.length > 2 ? `${now.length} of your airports` : now.map(c => AP[c].city).join(' and ')}.`, { world: e.n }); } }
      }
      if (S.t < S.live.next || !S.routes.length || !S.stats.flights) return;
      const big = Math.min(1, S.planes.length / 60); S.live.next = S.t + range(S, 9, 20) * (1.6 - 0.75 * big) * 24;
      if (S.world.filter(e => WORLD[e.id]).length >= 3 + Math.round(big * 2)) return;
      const left = Object.keys(WORLD).filter(k => week(S) >= WORLD[k].from && !S.world.some(e => e.id === k) && S.live.last !== k);
      while (left.length) {
        let q = rnd(S) * sum(left, k => WORLD[k].w), i = 0; while (i < left.length - 1 && (q -= WORLD[left[i]].w) > 0) i++;
        const id = left.splice(i, 1)[0], o = WORLD[id].make(S); if (o) { S.live.last = id; begin(S, id, o); return; }
      }
    }

    // ---------- rivals join forces, and new ones appear ----------
    function merge(S) {
      const l = S.rivals.filter(v => !v.dead && !v.cargo).sort((a, b) => b.pax - a.pax); if (l.length < 10) return false;
      const a = l[Math.floor(rnd(S) * 3)], b = l.slice(3, 11).sort((p, q) => p.trend - q.trend)[Math.floor(rnd(S) * 3)];
      for (const q of b.routes) { const old = a.routes.find(z => (z.a === q.a && z.b === q.b) || (z.a === q.b && z.b === q.a)); if (old) old.freq = Math.min(110, old.freq + q.freq); else a.routes.push(q); }
      a.quality = Math.round((a.quality * 2 + b.quality) / 3); a.hub2 = a.hub2 || b.hub; b.dead = true; b.routes = []; b.pax = 0; S.live.merged++;
      E.scoreRivals(S); news(S, 'info', `${a.name} buys ${b.name}. Together they carry ${Math.round(a.pax / 1e3).toLocaleString('en')},000 people a week.`); if (E.api.onRival) E.api.onRival('merge', a, b); return true;
    }
    function newcomer(S) {
      const R = NEWCOMERS.find(n => !S.rivals.some(v => v.id === n.id) && AP[n.hub]); if (!R) return;
      const v = { ...R, prem: R.style === 'Low-cost' ? 0 : R.style === 'Premium' ? 1.8 : 1, routes: [], pax: 0, lf: 0.8, trend: 0, dead: false }; S.rivals.push(v); E.fillRival(S, v, Math.round(range(S, 14, 24)));
      E.scoreRivals(S); news(S, 'info', `A new airline takes off: ${v.name} opens ${v.routes.length} routes from ${AP[v.hub].city}.`, { city: v.hub }); if (E.api.onRival) E.api.onRival('new', v);
    }
    // The closer you get to the top, the harder the leaders push back
    function heat(S) { if (!S.hist.length) return 1; const at = E.league(S).findIndex(a => a.you); return at < 3 ? 2.2 : at < 6 ? 1.6 : at < 10 ? 1.25 : 1; }

    // ---------- decisions ----------
    const rep = (S, n) => { S.rep = clamp(S.rep + n, 5, 100); };
    const spend = (S, n) => { S.cash -= n; S.wk.cost.staff += n; };
    const free = p => !p.check && !p.due;
    const busiest = S => hubs(S).sort((a, b) => E.departures(S, b) - E.departures(S, a))[0];
    const strike = (S, c, n) => { S.events = S.events.filter(e => e.city !== c); S.events.push({ city: c, id: 'strike', label: 'Staff strike', closed: true, mult: 0, until: S.t + n * 24, end: `Staff in ${AP[c].city} go back to work.` }); dirty(S); };
    const ground = (S, l, kind, n) => { for (const p of l) if (free(p)) { p.due = { kind, days: n }; E.startWork(S, p); } dirty(S); };
    const weekOf = p => p.last ? Math.max(0, p.last.profit) : 0;
    const say = (good, text) => ({ good, text });
    // can(): what it is about, or null if it doesn't fit now. opts(): the choices. pick(): what each one does.
    // The last option is what happens when nobody answers in time.
    const ASKS = {
      inspect: { icon: 'shield', from: 5, w: 1.3,
        can(S) { const n = {}; for (const p of S.planes) if (free(p)) n[p.type] = (n[p.type] || 0) + 1; const l = Object.keys(n).filter(k => n[k] >= 2); if (!l.length) return null; const t = pick(S, l); return { t, n: n[t], cost: nice(n[t] * TYPE[t].price * 0.0025) }; },
        title: (S, d) => `Cracks found in the ${TYPE[d.t].name}`, text: (S, d) => `Another airline found hairline cracks in a wing. The safety authority wants all ${d.n} of your ${TYPE[d.t].full}s inspected.`,
        opts: (S, d) => [{ label: 'Ground them now', text: `All ${d.n} are out of service for 3 days. Passengers like that you’re careful.` }, { label: 'Inspect at night', text: 'Extra engineers work while the aircraft rest. No flights are lost.', cost: d.cost }, { label: 'Ask for more time', text: 'About an even chance. If they refuse, all of them stand still for 6 days and your reputation suffers.' }],
        pick(S, d, i) { const l = S.planes.filter(p => p.type === d.t), T = TYPE[d.t].name; if (i === 0) { ground(S, l, 'inspect', 3); rep(S, 2); return say(1, `Your ${T}s go in for inspection. They’re back in three days.`); } if (i === 1) return say(1, `The night shift clears every ${T}. Not a flight was lost.`); if (rnd(S) < 0.5) return say(1, `The authority gives you time. Your ${T}s are inspected at their next check.`); ground(S, l, 'inspect', 6); rep(S, -6); return say(0, `The authority says no. Every ${T} is grounded for six days.`); } },
      pay: { icon: 'users', from: 8, w: 1.2,
        can: S => S.planes.length >= 4 && S.policy.pay <= 115 && !(S.pact && S.pact.until > S.t) ? { hub: busiest(S), cost: share(S, 0.07) } : null,
        title: () => 'Your crews want more pay', text: (S, d) => `Pilots and cabin crew ask for 5% more. If talks fail they could close ${AP[d.hub].city} for three days.`,
        opts: (S, d) => [{ label: 'Agree to 5% more', text: 'Costs more every week, for at least half a year. Service and punctuality improve.' }, { label: 'Pay a one-off bonus', text: 'Settles it for now.', cost: d.cost }, { label: 'Say no', text: `${Math.round(50 - 12 * (S.proj.acad || 0))}% chance of a strike.` }],
        pick(S, d, i) { if (i === 0) { S.policy.pay = Math.min(125, S.policy.pay + 5); S.pact = { pay: S.policy.pay, until: S.t + 26 * WEEK }; dirty(S); return say(1, 'Hands are shaken. Your crews get 5% more.'); } if (i === 1) return say(1, 'The bonus is paid and everyone gets back to work.'); if (rnd(S) < 0.5 - 0.12 * (S.proj.acad || 0)) { strike(S, d.hub, 3); rep(S, -3); return say(0, `Your crews walk out. ${AP[d.hub].city} is closed for three days.`); } return say(1, 'They grumble, but nobody walks out.'); } },
      viral: { icon: 'video', from: 3, w: 1, can: S => S.stats.flights > 60 ? { c: pick(S, served(S)), a: share(S, 0.03), b: share(S, 0.08) } : null,
        title: () => 'A passenger’s video goes viral', text: (S, d) => `Ten million people have watched a family sleep on the floor in ${AP[d.c].city} after a missed connection. With your airline.`,
        opts: (S, d) => [{ label: 'Apologise and refund', text: 'The story fades within days.', cost: d.a }, { label: 'Fly the family round the world', text: 'Bold. People may love it, or call it a stunt.', cost: d.b }, { label: 'Say nothing', text: 'Free, but your reputation takes a knock.' }],
        pick(S, d, i) { if (i === 0) { rep(S, -1); return say(1, 'The apology is accepted and the story fades.'); } if (i === 1) { if (rnd(S) < 0.62) { rep(S, 6); return say(1, 'The family’s trip charms the internet. Your reputation soars.'); } rep(S, -3); return say(0, 'People call it a stunt. Your reputation slips.'); } rep(S, -7); return say(0, 'The silence makes it worse. Your reputation drops.'); } },
      charter: { icon: 'plane', from: 3, w: 1.5,
        can(S) { const l = S.planes.filter(p => free(p) && TYPE[p.type].seats >= 40 && !p.cfg.box); if (!l.length) return null; const p = pick(S, l), n = Math.round(range(S, 4, 10)); return { p: p.id, n, who: pick(S, ['A film crew', 'A national football team', 'A rock band on tour', 'A polar expedition', 'A travel club', 'A car maker']), fee: nice(Math.max(TYPE[p.type].price * 0.0011 * n, weekOf(p) / 7 * n * range(S, 0.9, 2.3))) }; },
        ok: (S, d) => { const p = E.planeById(S, d.p); return !!p && free(p); },
        title: (S, d) => `${d.who} wants to charter ${E.planeById(S, d.p).reg}`, text: (S, d) => { const p = E.planeById(S, d.p); return `They need the ${TYPE[p.type].name} for ${days(d.n)}. In that time it would normally make you about ${cash(nice(Math.max(1e4, weekOf(p) / 7 * d.n)))}.`; },
        opts: (S, d) => [{ label: `Take ${cash(d.fee)}`, text: `The aircraft misses ${days(d.n)} of its normal flights.` }, { label: `Ask for ${cash(nice(d.fee * 1.5))}`, text: 'About an even chance they agree. Otherwise they walk away.' }, { label: 'Turn them down', text: 'Your timetable stays as it is.' }],
        pick(S, d, i) { const p = E.planeById(S, d.p), go = fee => { ground(S, [p], 'charter', d.n); E.earn(S, 'other', fee); return say(1, `${p.reg} leaves on charter for ${days(d.n)}. ${cash(fee)} is in the bank.`); }; if (i === 0) return go(d.fee); if (i === 1) return rnd(S) < 0.5 ? go(nice(d.fee * 1.5)) : say(0, 'Too expensive, they say, and call another airline.'); return say(1, `${p.reg} keeps to its timetable.`); } },
      damage: { icon: 'wrench', from: 4, w: 1.3,
        can(S) { const l = S.planes.filter(p => free(p) && p.rot.length); if (l.length < 2) return null; const p = pick(S, l), v = TYPE[p.type].price; return { p: p.id, a: nice(v * 0.011), b: nice(v * 0.0035) }; }, ok: (S, d) => { const p = E.planeById(S, d.p); return !!p && free(p); },
        title: (S, d) => `Bird strike on ${E.planeById(S, d.p).reg}`, text: (S, d) => `Everyone is safe, but the ${TYPE[E.planeById(S, d.p).type].name} needs a new engine before it flies again.`,
        opts: (S, d) => [{ label: 'Rush the repair', text: 'A team works through the night. Back in 2 days.', cost: d.a }, { label: 'Repair it the normal way', text: 'Back in 9 days.', cost: d.b, always: true }],
        pick(S, d, i) { const p = E.planeById(S, d.p); ground(S, [p], 'repair', i ? 9 : 2); return say(1, i ? `${p.reg} waits its turn for a new engine.` : `${p.reg} will be flying again in two days.`); } },
      outage: { icon: 'monitor-x', from: 6, w: 1, can: S => ({ cost: share(S, 0.04), n: Math.round(range(S, 4, 7)) }),
        title: () => 'The booking system is down', text: () => 'Nobody can buy a ticket. Your own technicians think they can fix it, slowly.',
        opts: (S, d) => [{ label: 'Call in the experts', text: 'Fixed today.', cost: d.cost }, { label: 'Fix it ourselves', text: `40% fewer passengers for about ${days(d.n)}.` }],
        pick(S, d, i) { if (i === 0) return say(1, 'The experts have tickets on sale again within the hour.'); S.world.push({ n: S.nextId++, id: 'outage', icon: 'monitor-x', label: 'Booking system down', place: 'Your airline', tip: 'Sales recover as soon as it is fixed.', all: true, pax: 0.6, from: S.t, until: S.t + d.n * 24, end: 'The booking system works again.' }); dirty(S); return say(0, 'Your technicians get to work. Bookings slow to a trickle.'); } },
      war: { icon: 'swords', from: 7, w: 1.4,
        can(S) { const l = S.rivals.filter(v => !v.dead && !v.cargo).map(v => ({ v, q: v.routes.filter(z => z.fare > 0.72 && E.findRoute(S, z.a, z.b)) })).filter(o => o.q.length >= 2); if (!l.length) return null; const o = pick(S, l); return { v: o.v.id, n: o.q.length, a: share(S, 0.05), b: share(S, 0.12) }; }, ok: (S, d) => S.rivals.some(v => v.id === d.v && !v.dead),
        title: (S, d) => `${S.rivals.find(v => v.id === d.v).name} is after your passengers`, text: (S, d) => `They plan to cut fares on ${d.n} routes you both fly. Word has reached you a week early.`,
        opts: (S, d) => [{ label: 'Advertise first', text: 'You win the argument before it starts. They drop the plan.', cost: d.a }, { label: 'Go all in', text: 'Free upgrades, new uniforms, the works. 60% chance they give up a third of their flights on those routes.', cost: d.b }, { label: 'Hold your nerve', text: 'Their fares fall 10% and stay low for a while.' }],
        pick(S, d, i) { const v = S.rivals.find(z => z.id === d.v), q = v.routes.filter(z => E.findRoute(S, z.a, z.b)), cut = k => { for (const z of q) z.fare = Math.max(0.6, +(z.fare - k).toFixed(2)); }; dirty(S);
          if (i === 0) { for (const z of q) for (const c of [z.a, z.b]) S.aware[c] = clamp(E.awareAt(S, c) + 0.08, 0, 1); return say(1, `Your posters are everywhere. ${v.name} drops the plan.`); } if (i === 1 && rnd(S) < 0.6) { for (const z of q) z.freq = Math.max(2, Math.floor(z.freq * 0.66)); return say(1, `${v.name} backs off and cuts its flights on your routes by a third.`); } cut(i === 1 ? 0.12 : 0.1); return say(0, `${v.name} cuts its fares on ${d.n} of your routes.`); } },
      treaty: { icon: 'handshake', from: 9, w: 1.4,
        can(S) { const P = E.api.permits; if (S.rights.free) return null; const l = Object.values(P.LAND).filter(L => S.rights.regions.includes(L.region) && !P.lands(S).has(L.iso) && P.price(S, L.iso) * 0.55 < S.cash * 0.6 && P.worth(S, L.iso) > 1500); if (!l.length) return null; const L = pick(S, l); return { iso: L.iso, cost: nice(P.price(S, L.iso) * 0.55), n: E.round2(P.worth(S, L.iso)) }; },
        ok: (S, d) => !E.api.permits.lands(S).has(d.iso),
        title: (S, d) => { const n = E.api.permits.the(d.iso); return `${n[0].toUpperCase() + n.slice(1)} invites you in`; }, text: (S, d) => `The government offers you its traffic rights at 45% off. About ${d.n.toLocaleString('en')} people a week want to fly there from your hubs.`,
        opts: (S, d) => [{ label: 'Sign the treaty', text: `You can fly to ${E.api.permits.LAND[d.iso].codes.length === 1 ? AP[E.api.permits.LAND[d.iso].big].city : `its ${E.api.permits.LAND[d.iso].codes.length} cities`} at once.`, cost: d.cost, build: true }, { label: 'Push for a better deal', text: `About an even chance. They either take ${cash(nice(d.cost * 0.55))} or walk away.`, off: S.cash < nice(d.cost * 0.55) }, { label: 'Not now', text: 'You can still buy the rights later, at the normal price.' }],
        pick(S, d, i) { const P = E.api.permits, n = P.the(d.iso); if (i === 2) return say(1, `You leave the offer from ${n} on the table.`); if (i === 1 && rnd(S) > 0.5) return say(0, `The talks with ${n} break down. Their price is back to normal.`); P.buy(S, d.iso, i ? nice(d.cost * 0.55) : 0, true); return say(1, `You sign a treaty with ${n}${i ? ` for just ${cash(nice(d.cost * 0.55))}` : ''}. You can start flying there today.`); } },
      sponsor: { icon: 'megaphone', from: 2, w: 1, can(S) { const c = pick(S, served(S)); return { c, what: pick(S, ['marathon', 'film festival', 'football club', 'food festival', 'museum', 'jazz week']), a: share(S, 0.05), b: share(S, 0.018) }; },
        title: (S, d) => `The ${AP[d.c].city} ${d.what} needs a sponsor`, text: (S, d) => `Your name on every banner in ${AP[d.c].city}, and on television across ${land(AP[d.c].country)}.`,
        opts: (S, d) => [{ label: 'Be the main sponsor', text: `Many more people in ${AP[d.c].city} get to know you, and some across the country.`, cost: d.a }, { label: 'Buy one banner', text: `A few more people in ${AP[d.c].city} get to know you.`, cost: d.b }, { label: 'Not this year', text: 'Nothing changes.' }],
        pick(S, d, i) { const up = (c, n) => { S.aware[c] = clamp(E.awareAt(S, c) + n, 0, 1); }; if (i === 2) return say(1, 'They find another sponsor.'); up(d.c, i ? 0.12 : 0.3); if (!i) { for (const c of served(S)) if (c !== d.c && AP[c].iso === AP[d.c].iso) up(c, 0.08); rep(S, 2); } dirty(S); return say(1, i ? `Your banner goes up in ${AP[d.c].city}.` : `All of ${AP[d.c].city} knows your name.`); } },
      sick: { icon: 'activity', from: 5, w: 1, can: S => S.planes.length >= 3 ? { cost: share(S, 0.05) } : null,
        title: () => 'A bug goes round your crews', text: () => 'One in six pilots called in sick this morning.',
        opts: (S, d) => [{ label: 'Hire temporary crews', text: 'Every flight goes ahead.', cost: d.cost }, { label: 'Thin out the timetable', text: 'About 18% of flights are cancelled for a week.' }],
        pick(S, d, i) { if (i === 0) return say(1, 'Temporary crews step in and nobody notices.'); S.world.push({ n: S.nextId++, id: 'sick', icon: 'activity', label: 'Crews off sick', place: 'Your airline', tip: 'It passes within a week.', all: true, cancel: 0.18, from: S.t, until: S.t + WEEK, end: 'Your crews are well again.' }); dirty(S); return say(0, 'You thin out the timetable until everyone is well.'); } },
      noise: { icon: 'volume-2', from: 9, w: 1, can(S) { const c = busiest(S); return E.departures(S, c) >= 25 ? { c, cost: share(S, 0.05) } : null; },
        title: (S, d) => `${AP[d.c].city} can’t sleep`, text: (S, d) => `People living near ${AP[d.c].city} airport want fewer flights at night. The mayor agrees with them.`,
        opts: (S, d) => [{ label: 'Pay for quieter windows', text: 'The neighbours are happy and so is the mayor.', cost: d.cost }, { label: 'See them in court', text: 'About an even chance. Lose, and a quarter of flights there are cut for 4 weeks.' }, { label: 'Drop some night flights', text: 'About 14% of flights there are cancelled for 3 weeks.' }],
        pick(S, d, i) { const cut = (k, n) => { S.world.push({ n: S.nextId++, id: 'curfew', icon: 'moon', label: 'Night curfew', place: AP[d.c].city, tip: 'Other hubs fly as normal.', cities: [d.c], cancel: k, from: S.t, until: S.t + n * WEEK, end: `The night curfew in ${AP[d.c].city} is lifted.` }); dirty(S); }; if (i === 0) { rep(S, 1.5); return say(1, `New windows go in all over ${AP[d.c].city}. The complaints stop.`); } if (i === 1) { if (rnd(S) < 0.5) return say(1, 'The judge sides with you. Every flight stays.'); cut(0.25, 4); return say(0, `The judge sides with ${AP[d.c].city}. A quarter of your flights there are cut for four weeks.`); } cut(0.14, 3); return say(0, `Some night flights from ${AP[d.c].city} are dropped for three weeks.`); } },
      wing: { icon: 'building-2', from: 6, w: 0.9, can(S) { const l = hubs(S).filter(c => S.hubs[c].gates < 6 && E.facilityCost(S, c, 'gates') * 0.55 < S.cash * 0.6); if (!l.length) return null; const c = pick(S, l); return { c, cost: nice(E.facilityCost(S, c, 'gates') * 0.55), l: S.hubs[c].gates }; }, ok: (S, d) => S.hubs[d.c] && S.hubs[d.c].gates === d.l,
        title: (S, d) => `A terminal wing for sale in ${AP[d.c].city}`, text: (S, d) => `The builder needs money fast and offers the next terminal extension in ${AP[d.c].city} at 45% off.`,
        opts: (S, d) => [{ label: 'Buy it', text: `Terminal level ${d.l + 1}: up to ${E.GATES[d.l + 1].toLocaleString('en')} departures a week.`, cost: d.cost, build: true }, { label: 'Let it go', text: 'You can still extend at the normal price.' }],
        pick(S, d, i) { if (i) return say(1, 'Someone else buys the wing.'); S.hubs[d.c].gates++; S.sunk += d.cost; dirty(S); return say(1, `${AP[d.c].city} has a new terminal wing, at almost half price.`); } },
      rescue: { icon: 'flag', from: 5, w: 1.1, can(S) { const l = S.planes.filter(p => free(p) && TYPE[p.type].seats >= 60 && !p.cfg.box); if (l.length < 2) return null; const p = pick(S, l); return { p: p.id, n: Math.round(range(S, 3, 6)), cost: share(S, 0.02), c: pick(S, AIRPORTS.filter(a => a.pax >= 0.5 && a.pax < 6)).code }; }, ok: (S, d) => { const p = E.planeById(S, d.p); return !!p && free(p); },
        title: (S, d) => `People are stranded in ${AP[d.c].city}`, text: (S, d) => `Floods have cut ${AP[d.c].city} off. The government asks airlines to help bring people out.`,
        opts: (S, d) => [{ label: `Send ${E.planeById(S, d.p).reg}`, text: `It misses ${days(d.n)} of flights and earns nothing. Your reputation and experience grow.` }, { label: 'Send money', text: 'A small lift to your reputation.', cost: d.cost }, { label: 'Say you can’t', text: 'Your reputation slips a little.' }],
        pick(S, d, i) { if (i === 0) { const p = E.planeById(S, d.p); ground(S, [p], 'rescue', d.n); rep(S, 6); E.addXp(S, E.questXp(S)); return say(1, `${p.reg} flies out to ${AP[d.c].city}. People won’t forget it.`); } if (i === 1) { rep(S, 2); return say(1, 'Your donation pays for blankets and hot meals.'); } rep(S, -2); return say(0, 'The papers print a list of airlines that didn’t help.'); } },
      sale: { icon: 'tags', from: 10, w: 0.9, can(S) { const l = E.TYPES.filter(t => t.seats >= 70 && t.cat !== 'sst' && t.from <= E.year(S) - 6 && (!t.to || t.to >= E.year(S) - 12) && hubs(S).some(c => AP[c].rw >= t.rw)); const t = pick(S, l); if (!t) return null; const n = Math.round(range(S, 2, 5)), age = +range(S, 6, 13).toFixed(1), cond = 0.75, cost = nice(E.value(t, age, cond) * n * 0.62); return cost < S.cash * 0.5 ? { t: t.id, n, age, cond, cost, c: hubs(S).find(c => AP[c].rw >= t.rw) } : null; },
        title: (S, d) => `${d.n} ${TYPE[d.t].name}s, going cheap`, text: (S, d) => `An airline is closing down. It offers you ${d.n} ${TYPE[d.t].full}s, about ${Math.round(d.age)} years old, for 38% less than they’re worth.`,
        opts: (S, d) => [{ label: `Buy all ${d.n}`, text: `They’re yours outright and arrive in ${AP[d.c].city} today.`, cost: d.cost, build: true }, { label: 'No, thank you', text: 'Nothing changes.' }],
        pick(S, d, i) { if (i) return say(1, 'The aircraft go to another airline.'); for (let k = 0; k < d.n; k++) E.addPlane(S, { type: d.t, own: 'owned', cfg: E.defaultCfg(TYPE[d.t]), age: d.age, cond: d.cond, base: d.c }); return say(1, `${d.n} ${TYPE[d.t].name}s land in ${AP[d.c].city}. Give them routes.`); } },
      expert: { icon: 'sparkles', from: 4, w: 0.8, can: S => S.projNow && S.projNow.until - S.t > 8 * 24 ? { id: S.projNow.id, cost: nice(Math.max(2e5, E.PROJECT[S.projNow.id].cost[S.proj[S.projNow.id] || 0] * 0.12)) } : null, ok: (S, d) => S.projNow && S.projNow.id === d.id,
        title: () => 'A rival’s best engineer calls', text: (S, d) => `She has seen your work on “${E.PROJECT[d.id].name}” and wants to lead it.`, opts: (S, d) => [{ label: 'Hire her', text: 'The project finishes in half the time that’s left.', cost: d.cost, build: true }, { label: 'Keep the team as it is', text: 'Nothing changes.' }],
        pick(S, d, i) { if (i) return say(1, 'She stays where she is.'); S.projNow.until = Math.ceil((S.t + (S.projNow.until - S.t) / 2) / 24) * 24; return say(1, `She starts at once. “${E.PROJECT[d.id].name}” will be ready in half the time.`); } },
      trader: { icon: 'fuel', from: 6, w: 0.9, can(S) { if ((S.fuel.hedge && S.fuel.hedge.until > S.t) || !S.hist.length) return null; const f = S.hist[S.hist.length - 1].cost.fuel; return f > 1e5 ? { price: +(S.fuel.price * 0.86).toFixed(3), cost: nice(Math.max(1.2e5, f * 0.3)) } : null; },
        title: () => 'A fuel trader makes an offer', text: (S, d) => `He’ll sell you 13 weeks of jet fuel at $${Math.round(d.price * 1000)} a tonne, 14% below today’s price.`, opts: (S, d) => [{ label: 'Shake on it', text: 'Pays off unless fuel gets much cheaper.', cost: d.cost }, { label: 'Decline', text: 'You keep paying the daily price.' }],
        pick(S, d, i) { if (i) return say(1, 'You keep buying fuel day by day.'); S.fuel.hedge = { price: d.price, until: S.t + 13 * WEEK }; return say(1, `Your fuel price is fixed at $${Math.round(d.price * 1000)} a tonne for 13 weeks.`); } },
    };
    function askDay(S) {
      const q = S.ask;
      if (q && ASKS[q.kind].ok && !ASKS[q.kind].ok(S, q.d)) { S.ask = null; return; }
      if (q && q.until <= S.t) { const i = options(S).length - 1, r = settle(S, i); news(S, r.good ? 'info' : 'bad', `You didn’t answer in time. ${r.text}`); return; }
      if (q || S.t < S.live.ask || !S.routes.length || !S.stats.flights) return;
      S.live.ask = S.t + range(S, 15, 29) * 24;
      const left = Object.keys(ASKS).filter(k => week(S) >= ASKS[k].from && !S.live.asked.includes(k));
      while (left.length) {
        let z = rnd(S) * sum(left, k => ASKS[k].w), i = 0; while (i < left.length - 1 && (z -= ASKS[left[i]].w) > 0) i++;
        const kind = left.splice(i, 1)[0], d = ASKS[kind].can(S); if (!d) continue;
        S.ask = { id: S.nextId++, kind, d, until: S.t + 7 * 24 }; S.live.asked.push(kind); if (S.live.asked.length > 6) S.live.asked.shift(); if (E.api.onAsk) E.api.onAsk(S.ask); return;
      }
    }
    // The choices, with the ones you can't pay for switched off. There is always one you can take.
    const options = S => ASKS[S.ask.kind].opts(S, S.ask.d).map(o => ({ ...o, off: !!o.off || (!!o.cost && !o.always && S.cash < o.cost) }));
    const question = S => S.ask && { icon: ASKS[S.ask.kind].icon, title: ASKS[S.ask.kind].title(S, S.ask.d), text: ASKS[S.ask.kind].text(S, S.ask.d), opts: options(S), until: S.ask.until, id: S.ask.id };
    function settle(S, i) {
      const { kind, d } = S.ask, o = options(S)[i]; if (o.cost) { if (o.build) E.invest(S, o.cost); else spend(S, o.cost); }
      const r = ASKS[kind].pick(S, d, i); S.ask = null; return r;
    }
    function answer(S, i) {
      if (!S.ask) return no('That has already been settled.'); const o = options(S)[i]; if (!o) return no('Pick one of the options.'); if (o.off) return no('Not enough cash.');
      const r = settle(S, i); S.stats.asks++; news(S, r.good ? 'good' : 'bad', r.text); return ok(r);
    }

    // ---------- challenges: long, optional, with three stars to win ----------
    const lastWeek = S => S.hist[S.hist.length - 1], steps = (n, a) => a.map(k => E.round2(n * k));
    const people = n => n.toLocaleString('en');
    const TRIALS = {
      punctual: { name: 'On the dot', icon: 'clock', weeks: 10, tiers: () => [4, 6, 9], unit: 'weeks', how: () => 'Weeks with at least 88% of flights on time.', tip: 'Better pay, thorough maintenance and the operations centre all help.', week: (S, w) => w.flights >= 10 && 1 - w.late / w.flights >= 0.88 ? 1 : 0 },
      steady: { name: 'Nothing cancelled', icon: 'circle-check', weeks: 10, tiers: () => [4, 6, 9], unit: 'weeks', how: () => 'Weeks with fewer than 1 in 100 flights cancelled.', tip: 'Send worn aircraft for checks early.', week: (S, w) => w.flights >= 10 && w.cancelled / (w.flights + w.cancelled) < 0.01 ? 1 : 0 },
      full: { name: 'Full house', icon: 'armchair', weeks: 10, tiers: () => [3, 6, 9], unit: 'weeks', how: () => 'Weeks with at least 85% of your seats sold.', tip: 'Smaller aircraft or lower fares fill more seats.', can: S => lastWeek(S).seats > 0, week: (S, w) => w.seats && w.pax / w.seats >= 0.85 ? 1 : 0 },
      lean: { name: 'Lean machine', icon: 'trending-up', weeks: 10, tiers: () => [3, 6, 9], unit: 'weeks', how: () => 'Weeks when you keep at least 25% of what you earn.', tip: 'Set the best fares and drop routes graded C or D.', week: (S, w) => E.profitOf(w) / Math.max(1, E.total(w.rev)) >= 0.25 ? 1 : 0 },
      cities: { name: 'Pins on the map', icon: 'map-pin', weeks: 12, tiers: S => [3, 6, 10].map(k => Math.round(k * (1 + Math.min(1.5, S.routes.length / 60)))), unit: 'cities', how: () => 'Fly to cities you have never served.', tip: 'Airports with a gift on the map pay you to come. New traffic rights open up more cities.', can: S => AIRPORTS.filter(a => E.api.permits.has(S, a.code) && !S.stats.visited.includes(a.code)).length >= 12, now: S => S.stats.visited.length, base: S => S.stats.visited.length },
      debut: { name: 'Something new', icon: 'plane', weeks: 16, tiers: () => [2, 4, 7], unit: 'types', how: () => 'Fly aircraft types you have never flown.', tip: 'Leases are quick, and you can return them later.', can: S => S.flown.length < E.TYPES.length - 25, now: S => S.flown.length, base: S => S.flown.length },
      crowd: { name: 'Rush hour', icon: 'users', weeks: 10, tiers: S => steps(Math.max(4000, lastWeek(S).pax * 10), [1.1, 1.35, 1.7]), unit: 'passengers', how: () => 'Carry as many people as you can.', tip: 'Add seats on routes that fly full.', flight: (L, p, pax) => pax },
      tonnes: { name: 'Freight season', icon: 'package', weeks: 10, tiers: S => steps(Math.max(300, lastWeek(S).tonnes * 10), [1.12, 1.4, 1.9]), unit: 'tonnes', how: () => 'Move as much cargo as you can.', tip: 'Freighters, or passenger aircraft with the seats out.', flight: (L, p, pax, t) => t },
      small: { name: 'Small is beautiful', icon: 'map', weeks: 10, tiers: S => steps(6000 + S.planes.length * 500, [1, 2, 3.5]), unit: 'passengers', how: () => 'Carry people on turboprops and regional jets.', tip: 'They do best on quiet routes under 1,500 km.', flight: (L, p, pax) => ['prop', 'rj'].includes(TYPE[p.type].cat) ? pax : 0 },
      far: { name: 'Long haul club', icon: 'globe', weeks: 10, tiers: S => steps(60 + S.planes.length * 6, [1, 2, 3.5]), unit: 'flights', how: () => 'Make flights of 7,000 km or more.', tip: 'Wide-bodies between big cities.', can: S => S.planes.length >= 6 && E.api.permits.reach(S) >= 7000, flight: L => L.d >= 7000 ? 1 : 0 },
      share: { name: 'Take them on', icon: 'swords', weeks: 14, tiers: S => { const n = Math.max(2, Math.round(S.routes.length * 0.12)); return [n, n * 2, n * 3]; }, unit: 'routes', how: () => 'Win over 30% of travellers on routes a rival flies too, at the end of a week.', tip: 'More flights a day, lower fares and a better name win people over.', can: S => S.routes.length >= 5, now: S => S.routes.filter(r => { const q = E.rivalsOn(S, r.a, r.b).length && E.perfOf(S, r.id); return q && q.freq && q.share.y >= 0.3; }).length, abs: true },
      stars: { name: 'Five-star service', icon: 'star', weeks: 16, tiers: S => [4, 8, 13].map(k => Math.round(Math.min(96, S.rep + k * (1.15 - S.rep / 130)))), unit: 'reputation', how: () => 'Raise your reputation, out of 100.', tip: 'Service, comfort, punctuality and young aircraft, all at headquarters.', can: S => S.rep < 82, now: S => Math.floor(S.rep), abs: true },
      climb: { name: 'Up the league', icon: 'trophy', weeks: 20, tiers: () => [1, 2, 4], unit: 'places', how: () => 'Climb the world league by passengers carried.', tip: 'Big aircraft on busy routes count most.', can: S => E.league(S).findIndex(a => a.you) > 4, now: S => -E.league(S).findIndex(a => a.you), base: S => -E.league(S).findIndex(a => a.you) },
      grow: { name: 'Growth spurt', icon: 'layers', weeks: 14, tiers: S => steps(Math.max(1500, lastWeek(S).pax), [1.15, 1.35, 1.65]), unit: 'in a week', how: () => 'Carry this many people in a single week.', tip: 'Ten weeks of steady growth beats one big order.', now: S => lastWeek(S).pax, abs: true },
      rush: { name: 'First on the scene', icon: 'package', weeks: 14, tiers: S => steps(200 + S.planes.length * 45, [1, 2.2, 4.5]), unit: 'tonnes', how: () => 'Fly cargo to or from cities with a cargo rush.', tip: 'Look for the orange pins on the map.', flight: (L, p, pax, t, S) => S.events.some(e => e.cargo && (e.city === L.a || e.city === L.b)) ? t : 0 },
    };
    const TRIAL_LEVEL = 4;
    const trialOpen = S => S.lvl >= TRIAL_LEVEL && S.hist.length >= 3 && S.t >= S.trialAt;
    // Three to choose from, renewed once a month so the targets keep up with you
    function trialOffer(S) {
      if (S.trial || !trialOpen(S)) return [];
      if (!S.trialOffer || S.t - S.trialOffer.t > 4 * WEEK) {
        const left = Object.keys(TRIALS).filter(k => !TRIALS[k].can || TRIALS[k].can(S)), l = []; left.sort((a, b) => (S.stars[a] || 0) - (S.stars[b] || 0) || a.localeCompare(b));
        while (l.length < 3 && left.length) { const id = left.splice(Math.floor(rnd(S) * Math.min(left.length, 7)), 1)[0]; l.push({ id, tiers: TRIALS[id].tiers(S) }); } S.trialOffer = { t: S.t, l };
      }
      return S.trialOffer.l;
    }
    const purse = (S, star) => nice(Math.max(4e5, Math.max(0, E.lastProfits(S, 4)) * 0.35) * [0, 1, 2.5, 5][star]);
    const trialXp = (S, star) => Math.round(E.questXp(S) * [0, 1, 2.5, 5][star] / 5) * 5;
    function startTrial(S, id) {
      const o = trialOffer(S).find(q => q.id === id); if (!o) return no('That challenge isn’t on offer.'); const T = TRIALS[id];
      S.trial = { id, tiers: o.tiers, from: S.t, until: S.t + T.weeks * WEEK, have: 0, got: 0, zero: T.abs ? T.now(S) : 0, base: T.base ? T.base(S) : 0, pay: [0, 1, 2, 3].map(k => purse(S, k)) }; S.trialOffer = null; progress(S); return ok();
    }
    function progress(S) {
      const z = S.trial, T = TRIALS[z.id]; if (T.now && S.hist.length) z.have = Math.max(z.have, T.now(S) - z.base);
      while (z.got < 3 && z.have >= z.tiers[z.got]) { z.got++; if (E.api.onStar) E.api.onStar(z, T); }
      if (z.got === 3) endTrial(S);
    }
    function endTrial(S) {
      const z = S.trial; if (!z) return no('No challenge is running.'); const T = TRIALS[z.id], g = z.got, xp = trialXp(S, g); S.trial = null; S.trialAt = S.t + 5 * 24;
      if (g) { S.stats.stars += g; S.stars[z.id] = Math.max(S.stars[z.id] || 0, g); E.prize(S, z.pay[g]); E.addXp(S, xp); if (g === 3) S.perkPts++; }
      news(S, 'goal', g ? `Challenge finished: ${T.name}, ${['', 'bronze', 'silver', 'gold'][g]}. You win ${cash(z.pay[g])}${g === 3 ? ' and a perk' : ''}.` : `Challenge over: ${T.name}. No star this time.`); if (E.api.onTrial) E.api.onTrial(z, T, g, z.pay[g], xp); return ok({ stars: g });
    }

    // ---------- called by the engine ----------
    function flight(S, L, p, pax, tonnes) {
      const z = S.trial; if (z && TRIALS[z.id].flight) { z.have += TRIALS[z.id].flight(L, p, pax, tonnes, S); if (z.have >= z.tiers[z.got]) progress(S); }
      if (tonnes > 0) for (const e of S.events) if (e.cargo && !e.flown && (e.city === L.a || e.city === L.b)) { e.flown = true; S.stats.rushes++; }
    }
    function daily(S) {
      worldDay(S); askDay(S); trialOffer(S);
      if (S.trial) { if (!TRIALS[S.trial.id].abs) progress(S); if (S.trial && S.trial.until <= S.t) endTrial(S); }
      if (S.t >= S.live.merge && S.live.merged < 7) { merge(S); S.live.merge = S.t + range(S, 20, 32) * WEEK; S.live.fresh = S.t + range(S, 5, 14) * WEEK; }
      if (S.live.fresh && S.t >= S.live.fresh) { S.live.fresh = 0; newcomer(S); }
    }
    function weekly(S, w) {
      const z = S.trial, T = z && TRIALS[z.id]; if (z) { if (T.week) z.have += T.week(S, w); progress(S); }
      S.calm = w.flights >= 20 && 1 - w.late / w.flights >= 0.92 ? S.calm + 1 : 0; S.top = w.pax && E.league(S)[0].you ? S.top + 1 : 0;
      // A slowdown counts as beaten when it ends and no week in it lost money
      if (S.econ.id === 'slow') S.live.slow = S.live.slow === 'lost' || E.profitOf(w) <= 0 ? 'lost' : 'fine'; else { if (S.live.slow === 'fine') S.stats.slumps++; S.live.slow = ''; }
    }
    // What a new game starts with. Older saves get the same from the day they are opened.
    const fresh = t => ({ world: [], ask: null, live: { next: t + 20 * 24, ask: t + 17 * 24, storm: 0, last: '', asked: [], merge: t + 46 * WEEK, merged: 0, fresh: 0, slow: '' }, trial: null, trialOffer: null, trialAt: 0, stars: {}, calm: 0, top: 0, pact: null });
    const freshStats = () => ({ lived: 0, storms: 0, asks: 0, rushes: 0, stars: 0, contracts: 0, slumps: 0 });

    return { REGION, land, WORLD, ASKS, TRIALS, TRIAL_LEVEL, covers, hits, factor, risk, shut, exposed, slowWork, storm, landfall, describe, isGood, touched, begin, merge, newcomer, heat, question, answer, trialOffer, trialOpen, startTrial, endTrial, purse, trialXp, flight, daily, weekly, fresh, freshStats };
  };
  if (typeof module === 'object' && module.exports) module.exports = make; else root.LIVE = make;
})(this);
