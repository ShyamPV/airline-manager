// The medals. Each one counts something: at() is where you are, need is where you have to get.
// tier 1 bronze, 2 silver, 3 gold, 4 diamond. reward is cash from investors. when: leaves a medal out of games where it can't be won. Safe to edit; keep the ids of medals people already have.
(function (root) {
  const last = S => S.hist[S.hist.length - 1];
  const profit = (S, Sim) => S.hist.length ? Sim.profitOf(last(S)) : 0;
  const ends = S => S.routes.flatMap(r => [r.a, r.b]);
  const cities = S => new Set(ends(S)).size;
  const regions = (S, Sim) => new Set(ends(S).map(c => Sim.AP[c].region)).size;
  const lands = (S, Sim) => new Set(S.stats.visited.map(c => Sim.AP[c].iso)).size;
  const haul = (S, Sim) => S.hist.length ? Sim.league(S, 'tonnes').findIndex(a => a.you) + 1 : 99;
  const place = (S, Sim) => S.hist.length ? Sim.league(S).findIndex(a => a.you) + 1 : 99;
  const rights = S => S.rights.open.length, earned = S => !S.rights.free;      // a sandbox airline has every permit from the start, so there is nothing to win
  const busy = S => S.planes.filter(p => p.rot.length);
  const decks = (S, Sim) => busy(S).filter(p => Sim.mainDeck(Sim.TYPE[p.type], p.cfg)).length;
  const graded = (S, Sim, g) => S.routes.filter(r => Sim.grade(S, r) === g).length;
  const flying = (S, Sim, f) => S.routes.some(r => r.last && r.last.flights && f(r, Sim)) ? 1 : 0;
  const stages = S => Object.values(S.proj).reduce((a, b) => a + b, 0);
  const M = 1e6, B = 1e9;

  const GROUPS = { start: 'First steps', people: 'Passengers', money: 'Money', map: 'Network', fleet: 'Fleet', cargo: 'Cargo', name: 'Good name', live: 'Weathering it', tasks: 'Contracts and challenges', top: 'The top' };
  const GOALS = [
    // First steps, in the order most people reach them
    { g: 'start', id: 'route', tier: 1, name: 'Open your first route', how: 'Click a city on the globe, then Plan a route.', at: S => S.routes.length, need: 1, reward: 0 },
    { g: 'start', id: 'plane', tier: 1, name: 'Get your first aircraft', how: 'The route planner suggests which ones would do well.', at: S => S.planes.length, need: 1, reward: 0 },
    { g: 'start', id: 'fly', tier: 1, name: 'Carry 1,000 passengers', how: 'Put an aircraft on a route and let time run.', at: S => S.stats.pax, need: 1000, reward: 3e5 },
    { g: 'start', id: 'black', tier: 2, name: 'Finish a week in profit', how: 'Watch load factors in Routes, and keep aircraft busy.', at: (S, Sim) => profit(S, Sim) > 0 ? 1 : 0, need: 1, reward: 5e5 },
    { g: 'start', id: 'three', tier: 2, name: 'Fly three routes', how: 'Use the spare hours of an aircraft you already have.', at: S => S.routes.filter(r => r.last && r.last.flights).length, need: 3, reward: 5e5 },
    { g: 'start', id: 'jet', tier: 2, name: 'Fly a jet', how: 'Any regional jet, narrow-body or larger.', at: (S, Sim) => busy(S).filter(p => Sim.TYPE[p.type].cat !== 'prop').length, need: 1, reward: 5e5 },
    { g: 'start', id: 'freight', tier: 2, name: 'Put freight first', how: 'Fly a freighter, or take the seats out of a passenger jet.', at: decks, need: 1, reward: M },
    { g: 'start', id: 'lic2', tier: 2, name: 'Get a Regional licence', how: 'Permits shows what the inspectors want to see.', at: S => S.rights.lic, need: 2, reward: M, when: earned },
    { g: 'start', id: 'abroad', tier: 2, name: 'Fly abroad', how: 'Buy traffic rights for another country in Permits, then open a route to it.', at: (S, Sim) => ends(S).some(c => Sim.AP[c].iso !== Sim.AP[S.home].iso) ? 1 : 0, need: 1, reward: M },
    { g: 'start', id: 'region', tier: 2, name: 'Reach a second region', how: 'Permits shows what each part of the world asks for.', at: regions, need: 2, reward: M },

    { g: 'people', id: 'mil', tier: 2, name: 'Carry a million passengers', how: 'Keep growing.', at: S => S.stats.pax, need: M, reward: 1e7 },
    { g: 'people', id: 'pax10', tier: 2, name: 'Carry 10 million passengers', how: 'That’s everyone in Portugal.', at: S => S.stats.pax, need: 10 * M, reward: 1e7 },
    { g: 'people', id: 'pax50', tier: 3, name: 'Carry 50 million passengers', how: 'A handful of busy hubs gets you there.', at: S => S.stats.pax, need: 50 * M, reward: 2e7 },
    { g: 'people', id: 'pax250', tier: 3, name: 'Carry 250 million passengers', how: 'Years of full flights.', at: S => S.stats.pax, need: 250 * M, reward: 5e7 },
    { g: 'people', id: 'pax1b', tier: 4, name: 'Carry a billion passengers', how: 'One in eight people on Earth.', at: S => S.stats.pax, need: B, reward: 1e8 },
    { g: 'people', id: 'fl1k', tier: 1, name: 'Make 1,000 flights', how: 'Every take-off counts.', at: S => S.stats.flights, need: 1000, reward: M },
    { g: 'people', id: 'fl50k', tier: 3, name: 'Make 50,000 flights', how: 'Every take-off counts.', at: S => S.stats.flights, need: 5e4, reward: 1e7 },
    { g: 'people', id: 'fl500k', tier: 4, name: 'Make 500,000 flights', how: 'Every take-off counts.', at: S => S.stats.flights, need: 5e5, reward: 5e7 },
    { g: 'people', id: 'week1m', tier: 3, name: 'Carry a million people in a week', how: 'About as many as a big national airline.', at: S => S.hist.length ? last(S).pax : 0, need: M, reward: 3e7 },
    { g: 'people', id: 'week4m', tier: 4, name: 'Carry four million people in a week', how: 'About as many as the biggest airlines on Earth.', at: S => S.hist.length ? last(S).pax : 0, need: 4 * M, reward: 1e8 },

    { g: 'money', id: 'm1', tier: 2, name: 'Earn $1M profit in a week', how: 'Bigger aircraft on busier routes.', at: (S, Sim) => Math.max(S.best, profit(S, Sim)), need: M, reward: 2e6, cash: 1 },
    { g: 'money', id: 'm10', tier: 3, name: 'Earn $10M profit in a week', how: 'A connected hub feeds every route on it.', at: (S, Sim) => Math.max(S.best, profit(S, Sim)), need: 10 * M, reward: 1.5e7, cash: 1 },
    { g: 'money', id: 'm100', tier: 3, name: 'Earn $100M profit in a week', how: 'Several big hubs, all of them full.', at: S => S.best, need: 100 * M, reward: 3e7, cash: 1 },
    { g: 'money', id: 'm1000', tier: 4, name: 'Earn $1B profit in a week', how: 'The whole world has to play along.', at: S => S.best, need: B, reward: 1e8, cash: 1 },
    { g: 'money', id: 'run10', tier: 1, name: 'Ten good weeks', how: 'Make a profit ten weeks in a row.', at: S => S.streak, need: 10, reward: M },
    { g: 'money', id: 'run52', tier: 3, name: 'A golden year', how: 'Make a profit 52 weeks in a row.', at: S => S.streak, need: 52, reward: 1e7 },
    { g: 'money', id: 'run260', tier: 4, name: 'Five golden years', how: 'Make a profit 260 weeks in a row.', at: S => S.streak, need: 260, reward: 1e8 },
    { g: 'money', id: 'worth1', tier: 3, name: 'A billion-dollar airline', how: 'Your airline’s value, at the Bank.', at: (S, Sim) => Sim.airlineValue(S), need: B, reward: 1e7, cash: 1 },
    { g: 'money', id: 'worth50', tier: 4, name: 'Worth $50 billion', how: 'Own more of your aircraft and pay off your loans.', at: (S, Sim) => Sim.airlineValue(S), need: 50 * B, reward: 5e7, cash: 1 },
    { g: 'money', id: 'worth250', tier: 4, name: 'Worth $250 billion', how: 'Every good week and every aircraft you own adds to it.', at: (S, Sim) => Sim.airlineValue(S), need: 250 * B, reward: 0, cash: 1 },

    { g: 'map', id: 'hub2', tier: 3, name: 'Open a second hub', how: 'Pick any city and press Open a hub.', at: S => Object.keys(S.hubs).length, need: 2, reward: 5e6 },
    { g: 'map', id: 'hub5', tier: 3, name: 'Run five hubs', how: 'Each one opens up a new part of the world.', at: S => Object.keys(S.hubs).length, need: 5, reward: 2e7 },
    { g: 'map', id: 'hub12', tier: 4, name: 'Run twelve hubs', how: 'Each hub costs more than the one before.', at: S => Object.keys(S.hubs).length, need: 12, reward: 1e8 },
    { g: 'map', id: 'empire', tier: 4, name: 'The sun never sets', how: 'Have hubs in six regions of the world.', at: (S, Sim) => new Set(Object.keys(S.hubs).map(c => Sim.AP[c].region)).size, need: 6, reward: 5e7 },
    { g: 'map', id: 'lic4', tier: 3, name: 'Get a Long-haul licence', how: 'It covers flights up to 11,500 km.', at: S => S.rights.lic, need: 4, reward: 1e7, when: earned },
    { g: 'map', id: 'lic5', tier: 4, name: 'No limits', how: 'Get the Ultra-long-haul licence and fly any distance.', at: S => S.rights.lic, need: 5, reward: 5e7, when: earned },
    { g: 'map', id: 'rights10', tier: 2, name: 'Rights to ten countries', how: 'Countries sell traffic rights once their region is open.', at: rights, need: 10, reward: 3e6, when: earned },
    { g: 'map', id: 'rights50', tier: 3, name: 'Rights to 50 countries', how: 'Government affairs at headquarters brings the price down.', at: rights, need: 50, reward: 2e7, when: earned },
    { g: 'map', id: 'rights120', tier: 4, name: 'Rights to 120 countries', how: 'Every country you add makes the next one a little dearer.', at: rights, need: 120, reward: 1e8, when: earned },
    { g: 'map', id: 'rightsall', tier: 4, name: 'Welcome everywhere', how: 'Hold traffic rights for every country on Earth.', at: rights, need: 0, all: Sim => Object.keys(Sim.permits.LAND).length, reward: 0, when: earned },
    { g: 'map', id: 'cities15', tier: 1, name: 'Serve 15 cities', how: 'Welcome bonuses on the map help pay for new routes.', at: cities, need: 15, reward: 2e6 },
    { g: 'map', id: 'cities50', tier: 3, name: 'Serve 50 cities', how: 'Smaller cities need smaller aircraft.', at: cities, need: 50, reward: 2e7 },
    { g: 'map', id: 'cities150', tier: 3, name: 'Serve 150 cities', how: 'Smaller cities need smaller aircraft.', at: cities, need: 150, reward: 3e7 },
    { g: 'map', id: 'cities350', tier: 4, name: 'Serve 350 cities', how: 'Very few airlines ever get this far.', at: cities, need: 350, reward: 1e8 },
    { g: 'map', id: 'world', tier: 4, name: 'Fly to all nine regions', how: 'Oceania, three parts of Asia, the Middle East, Africa, Europe and both Americas.', at: regions, need: 9, reward: 3e7 },
    { g: 'map', id: 'lands50', tier: 3, name: 'Land in 50 countries', how: 'Your passport remembers every one.', at: lands, need: 50, reward: 1e7 },
    { g: 'map', id: 'lands120', tier: 4, name: 'Land in 120 countries', how: 'Your passport remembers every one.', at: lands, need: 120, reward: 5e7 },
    { g: 'map', id: 'pass500', tier: 4, name: 'Half a passport', how: 'Collect 500 city stamps.', at: S => S.stats.visited.length, need: 500, reward: 5e7 },
    { g: 'map', id: 'passall', tier: 4, name: 'Every city on the map', how: 'Collect every stamp in your passport. All of them.', at: S => S.stats.visited.length, need: 0, all: Sim => Sim.AIRPORTS.length, reward: 0 },
    { g: 'map', id: 'long', tier: 3, name: 'Fly 10,000 km non-stop', how: 'You’ll need a wide-body and a big city at each end.', at: S => S.stats.longest, need: 10000, reward: 2e6 },
    { g: 'map', id: 'ultra', tier: 3, name: 'Fly 15,000 km non-stop', how: 'Only a few aircraft can stay up that long.', at: S => S.stats.longest, need: 15000, reward: 1e7 },
    { g: 'map', id: 'hop', tier: 1, name: 'Barely worth sitting down', how: 'Fly a route shorter than 200 km.', at: (S, Sim) => flying(S, Sim, r => Sim.dist(r.a, r.b) < 200), need: 1, reward: 5e5 },
    { g: 'map', id: 'arctic', tier: 2, name: 'Above the Arctic Circle', how: 'Fly to a city north of 66.5 degrees.', at: (S, Sim) => flying(S, Sim, r => Math.max(Sim.AP[r.a].lat, Sim.AP[r.b].lat) > 66.5), need: 1, reward: 2e6 },
    { g: 'map', id: 'strip', tier: 2, name: 'Short and sweet', how: 'Fly to a city with a runway under 1,500 m.', at: (S, Sim) => flying(S, Sim, r => Math.min(Sim.AP[r.a].rw, Sim.AP[r.b].rw) < 1500), need: 1, reward: 2e6 },
    { g: 'map', id: 'mono', tier: 3, name: 'All to yourself', how: 'Fly 25 routes that no big rival flies.', at: (S, Sim) => S.routes.filter(r => r.last && r.last.flights && !Sim.rivalsOn(S, r.a, r.b).length).length, need: 25, reward: 5e6 },

    { g: 'fleet', id: 'fleet10', tier: 2, name: 'Run ten aircraft', how: 'Leasing is quick. Buying is cheaper in the long run.', at: S => S.planes.length, need: 10, reward: 2e6 },
    { g: 'fleet', id: 'fleet40', tier: 2, name: 'Run 40 aircraft', how: 'Extend your terminal when departures run out.', at: S => S.planes.length, need: 40, reward: 1e7 },
    { g: 'fleet', id: 'giant', tier: 4, name: 'Run a hundred aircraft', how: 'You’ll want more than one hub.', at: S => S.planes.length, need: 100, reward: 5e7 },
    { g: 'fleet', id: 'fleet300', tier: 4, name: 'Run 300 aircraft', how: 'You’ll want several big hubs.', at: S => S.planes.length, need: 300, reward: 5e7 },
    { g: 'fleet', id: 'fleet800', tier: 4, name: 'Run 800 aircraft', how: 'Only a few airlines on Earth are this big.', at: S => S.planes.length, need: 800, reward: 1e8 },
    { g: 'fleet', id: 'own10', tier: 2, name: 'Own ten aircraft', how: 'Buy new or used, or buy out a lease.', at: S => S.planes.filter(p => p.own === 'owned').length, need: 10, reward: 5e6 },
    { g: 'fleet', id: 'own150', tier: 4, name: 'Own 150 aircraft', how: 'Buy new or used, or buy out a lease.', at: S => S.planes.filter(p => p.own === 'owned').length, need: 150, reward: 5e7 },
    { g: 'fleet', id: 'types10', tier: 2, name: 'Fly ten types', how: 'Your album in Awards shows which ones are missing.', at: S => S.flown.length, need: 10, reward: 5e6 },
    { g: 'fleet', id: 'types35', tier: 3, name: 'Fly 35 types', how: 'Your album in Awards shows which ones are missing.', at: S => S.flown.length, need: 35, reward: 2e7 },
    { g: 'fleet', id: 'typesall', tier: 4, name: 'The complete album', how: 'Fly every aircraft in the game. Some only turn up used.', at: S => S.flown.length, need: 0, all: Sim => Sim.TYPES.length, reward: 0 },
    { g: 'fleet', id: 'sst', tier: 4, name: 'Faster than sound', how: 'Fly a supersonic airliner.', at: (S, Sim) => S.flown.filter(t => Sim.TYPE[t].cat === 'sst').length, need: 1, reward: 2e7 },
    { g: 'fleet', id: 'dbl', tier: 3, name: 'Two full decks', how: 'Fly an A380.', at: S => S.flown.includes('a388') ? 1 : 0, need: 1, reward: 5e6 },
    { g: 'fleet', id: 'old', tier: 2, name: 'They don’t make them like that', how: 'Keep an aircraft of 30 years or older flying.', at: (S, Sim) => Math.max(0, ...busy(S).map(p => Math.floor(Sim.planeAge(S, p)))), need: 30, reward: 2e6 },
    { g: 'fleet', id: 'prop15', tier: 2, name: 'Propeller head', how: 'Run 15 turboprops at once.', at: (S, Sim) => busy(S).filter(p => Sim.TYPE[p.type].cat === 'prop').length, need: 15, reward: 5e6 },

    { g: 'cargo', id: 'kt50', tier: 3, name: 'Carry 50,000 tonnes of cargo', how: 'Chase the cargo rushes on the map.', at: S => S.stats.tonnes, need: 5e4, reward: 8e6 },
    { g: 'cargo', id: 'mt1', tier: 3, name: 'Carry a million tonnes', how: 'Thousands of full jumbo freighters.', at: S => S.stats.tonnes, need: M, reward: 2e7 },
    { g: 'cargo', id: 'mt10', tier: 4, name: 'Carry ten million tonnes', how: 'Years of booms, rushes and full holds.', at: S => S.stats.tonnes, need: 10 * M, reward: 1e8 },
    { g: 'cargo', id: 'both', tier: 3, name: 'Earn $5M from cargo in a week', how: 'Freighters between big cargo cities, above all in a boom.', at: S => S.hist.length ? last(S).rev.c : 0, need: 5 * M, reward: 1e7, cash: 1 },
    { g: 'cargo', id: 'c100', tier: 4, name: 'Earn $100M from cargo in a week', how: 'A fleet of big freighters in a freight boom.', at: S => S.hist.length ? last(S).rev.c : 0, need: 100 * M, reward: 5e7, cash: 1 },
    { g: 'cargo', id: 'haul10', tier: 3, name: 'Enter the cargo top ten', how: 'Ranked by tonnes a week in League.', at: (S, Sim) => haul(S, Sim) <= 10 ? 1 : 0, need: 1, reward: 2e7 },
    { g: 'cargo', id: 'haul3', tier: 4, name: 'Stand on the cargo podium', how: 'Reach the top three of the cargo league. Cargo airlines hold it now.', at: (S, Sim) => haul(S, Sim) <= 3 ? 1 : 0, need: 1, reward: 5e7 },
    { g: 'cargo', id: 'haul1', tier: 4, name: 'Move the world', how: 'Carry more cargo than any other airline.', at: (S, Sim) => haul(S, Sim) === 1 ? 1 : 0, need: 1, reward: 0 },
    { g: 'cargo', id: 'box10', tier: 2, name: 'Fly ten cargo aircraft', how: 'Freighters, or jets with the seats out.', at: decks, need: 10, reward: 5e6 },
    { g: 'cargo', id: 'rush5', tier: 2, name: 'Fly to five cargo rushes', how: 'Orange pins on the map mark them.', at: S => S.stats.rushes, need: 5, reward: 3e6 },
    { g: 'cargo', id: 'rush40', tier: 4, name: 'Fly to 40 cargo rushes', how: 'Orange pins on the map mark them.', at: S => S.stats.rushes, need: 40, reward: 3e7 },

    { g: 'name', id: 'rep', tier: 3, name: 'Reach a reputation of 70', how: 'Better service, comfort and punctuality at headquarters.', at: S => Math.floor(S.rep), need: 70, reward: 3e6 },
    { g: 'name', id: 'rep85', tier: 3, name: 'Reach a reputation of 85', how: 'Lavish service, roomy cabins and young aircraft.', at: S => Math.floor(S.rep), need: 85, reward: 2e7 },
    { g: 'name', id: 'rep93', tier: 4, name: 'The best airline in the world', how: 'Reach a reputation of 93.', at: S => Math.floor(S.rep), need: 93, reward: 1e8 },
    { g: 'name', id: 'calm8', tier: 3, name: 'Like clockwork', how: 'Eight weeks in a row with 92% of flights on time.', at: S => S.calm, need: 8, reward: 1e7 },
    { g: 'name', id: 'calm40', tier: 4, name: 'You could set your watch by it', how: 'Forty weeks in a row with 92% of flights on time.', at: S => S.calm, need: 40, reward: 5e7 },
    { g: 'name', id: 'sup5', tier: 2, name: 'Five superb routes', how: 'Get five routes to grade S at once.', at: (S, Sim) => graded(S, Sim, 'S'), need: 5, reward: 3e6 },
    { g: 'name', id: 'sup60', tier: 4, name: 'Sixty superb routes', how: 'Get 60 routes to grade S at once.', at: (S, Sim) => graded(S, Sim, 'S'), need: 60, reward: 5e7 },
    { g: 'name', id: 'full90', tier: 3, name: 'No empty seats', how: 'Sell 95% of your seats in a week with 100 flights or more.', at: S => S.hist.length && last(S).flights >= 100 && last(S).seats ? Math.floor(last(S).pax / last(S).seats * 100) : 0, need: 95, pct: 1, reward: 5e6 },
    { g: 'name', id: 'tech8', tier: 2, name: 'Forward thinking', how: 'Finish eight stages of research at headquarters.', at: stages, need: 8, reward: 5e6 },
    { g: 'name', id: 'techall', tier: 4, name: 'Nothing left to invent', how: 'Finish all the research at headquarters.', at: stages, need: 0, all: Sim => Object.values(Sim.PROJECT).reduce((n, p) => n + p.cost.length, 0), reward: 0 },

    { g: 'live', id: 'ask3', tier: 1, name: 'The boss decides', how: 'Make three decisions when the game asks you.', at: S => S.stats.asks, need: 3, reward: M },
    { g: 'live', id: 'ask25', tier: 3, name: 'Steady hand', how: 'Make 25 decisions.', at: S => S.stats.asks, need: 25, reward: 1e7 },
    { g: 'live', id: 'ask100', tier: 4, name: 'Seen it all', how: 'Make 100 decisions.', at: S => S.stats.asks, need: 100, reward: 5e7 },
    { g: 'live', id: 'live5', tier: 1, name: 'Interesting times', how: 'Come through five world events.', at: S => S.stats.lived, need: 5, reward: 2e6 },
    { g: 'live', id: 'live40', tier: 3, name: 'Unshakeable', how: 'Come through 40 world events.', at: S => S.stats.lived, need: 40, reward: 2e7 },
    { g: 'live', id: 'live150', tier: 4, name: 'Rock of ages', how: 'Come through 150 world events.', at: S => S.stats.lived, need: 150, reward: 1e8 },
    { g: 'live', id: 'storm1', tier: 2, name: 'Eye of the storm', how: 'Have a typhoon, hurricane or cyclone close one of your airports.', at: S => S.stats.storms, need: 1, reward: 2e6 },
    { g: 'live', id: 'storm12', tier: 4, name: 'Storm chaser', how: 'Come through 12 big storms that close your airports.', at: S => S.stats.storms, need: 12, reward: 3e7 },
    { g: 'live', id: 'slump1', tier: 3, name: 'Slowdown? What slowdown?', how: 'Come through a world slowdown without a losing week.', at: S => S.stats.slumps, need: 1, reward: 1e7 },

    { g: 'tasks', id: 'con5', tier: 1, name: 'True to your word', how: 'Finish five contracts.', at: S => S.stats.contracts, need: 5, reward: M },
    { g: 'tasks', id: 'con40', tier: 3, name: 'Reliable partner', how: 'Finish 40 contracts.', at: S => S.stats.contracts, need: 40, reward: 1e7 },
    { g: 'tasks', id: 'con200', tier: 4, name: 'Signed, sealed, delivered', how: 'Finish 200 contracts.', at: S => S.stats.contracts, need: 200, reward: 1e8 },
    { g: 'tasks', id: 'star1', tier: 2, name: 'First star', how: 'Win a star in a challenge.', at: S => S.stats.stars, need: 1, reward: 2e6 },
    { g: 'tasks', id: 'star15', tier: 3, name: 'Fifteen stars', how: 'Win 15 stars in challenges.', at: S => S.stats.stars, need: 15, reward: 2e7 },
    { g: 'tasks', id: 'star50', tier: 4, name: 'Fifty stars', how: 'Win 50 stars in challenges.', at: S => S.stats.stars, need: 50, reward: 1e8 },
    { g: 'tasks', id: 'gold4', tier: 3, name: 'All-rounder', how: 'Win gold in four different challenges.', at: S => Object.values(S.stars).filter(n => n === 3).length, need: 4, reward: 2e7 },
    { g: 'tasks', id: 'goldall', tier: 4, name: 'Gold in everything', how: 'Win gold in every challenge there is.', at: S => Object.values(S.stars).filter(n => n === 3).length, need: 0, all: Sim => Object.keys(Sim.live.TRIALS).length, reward: 0 },

    { g: 'top', id: 'top10', tier: 4, name: 'Enter the world top ten', how: 'Ranked by passengers a week in League.', at: (S, Sim) => place(S, Sim) <= 10 ? 1 : 0, need: 1, reward: 3e7 },
    { g: 'top', id: 'top3', tier: 4, name: 'Stand on the podium', how: 'Reach the top three of the world league.', at: (S, Sim) => place(S, Sim) <= 3 ? 1 : 0, need: 1, reward: 5e7 },
    { g: 'top', id: 'first', tier: 4, name: 'Become the world’s biggest airline', how: 'Carry more passengers than any rival. They won’t make it easy.', at: (S, Sim) => place(S, Sim) === 1 ? 1 : 0, need: 1, reward: 0 },
    { g: 'top', id: 'reign52', tier: 4, name: 'A year at the top', how: 'Stay the biggest airline for 52 weeks in a row.', at: S => S.top, need: 52, reward: 0 },
    { g: 'top', id: 'reign208', tier: 4, name: 'Dynasty', how: 'Stay the biggest airline for four years in a row.', at: S => S.top, need: 208, reward: 0 },
    { g: 'top', id: 'double', tier: 4, name: 'No contest', how: 'Carry twice as many people as the next airline.', at: (S, Sim) => { if (!S.hist.length) return 0; const L = Sim.league(S); return L[0].you && L[0].pax >= 2 * L[1].pax ? 1 : 0; }, need: 1, reward: 0 },
    { g: 'top', id: 'lvl10', tier: 2, name: 'Reach level 10', how: 'National carrier.', at: S => S.lvl, need: 10, reward: 5e6 },
    { g: 'top', id: 'lvl20', tier: 3, name: 'Reach level 20', how: 'Flag carrier.', at: S => S.lvl, need: 20, reward: 1e7 },
    { g: 'top', id: 'lvl33', tier: 4, name: 'Reach level 33', how: 'Living legend.', at: S => S.lvl, need: 33, reward: 5e7 },
    { g: 'top', id: 'lvl45', tier: 4, name: 'Reach level 45', how: 'Ruler of the skies.', at: S => S.lvl, need: 45, reward: 0 },
    { g: 'top', id: 'decade', tier: 4, name: 'Ten years in the air', how: 'Keep your airline flying for ten years.', at: S => S.hist.length ? Math.floor(S.t / 8766) : 0, need: 10, reward: 0 },
  ];
  const out = { GOALS, GROUPS };
  if (typeof module === 'object' && module.exports) module.exports = out; else root.MEDALS = out;
})(this);
