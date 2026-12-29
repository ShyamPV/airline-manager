// Rivals, projects, events and goals. Everything here is safe to edit.
(function (root) {
  // size = how many routes they start with from their main hub. quality 0-100.
  const RIVALS = [
    { id: 'tasman', name: 'Tasman Blue', code: 'TB', hub: 'SYD', hub2: 'MEL', style: 'Low-cost', size: 13, quality: 48, color: '#2f7fb8' },
    { id: 'straits', name: 'Straits International', code: 'SX', hub: 'SIN', style: 'Premium', size: 30, quality: 86, color: '#b98a1d' },
    { id: 'mekong', name: 'Mekong Jet', code: 'MJ', hub: 'SGN', hub2: 'HAN', style: 'Low-cost', size: 16, quality: 42, color: '#c9432e' },
    { id: 'sakura', name: 'Sakura Skyways', code: 'SK', hub: 'HND', hub2: 'KIX', style: 'Premium', size: 30, quality: 84, color: '#c2447f' },
    { id: 'lantern', name: 'Red Lantern Airlines', code: 'RL', hub: 'PVG', hub2: 'CAN', style: 'Full-service', size: 34, quality: 58, color: '#a62a2a' },
    { id: 'hanriver', name: 'Han River Air', code: 'HR', hub: 'ICN', style: 'Full-service', size: 28, quality: 74, color: '#3a7ca5' },
    { id: 'monsoon', name: 'Monsoon Express', code: 'MX', hub: 'DEL', hub2: 'BLR', style: 'Low-cost', size: 24, quality: 44, color: '#5a57b0' },
    { id: 'dune', name: 'Golden Dune', code: 'GD', hub: 'DXB', style: 'Premium', size: 44, quality: 85, color: '#9a7a2f' },
    { id: 'rift', name: 'Rift Valley Airways', code: 'RV', hub: 'ADD', hub2: 'JNB', style: 'Full-service', size: 20, quality: 55, color: '#3f8a4f' },
    { id: 'albion', name: 'Albion Airways', code: 'AB', hub: 'LHR', style: 'Full-service', size: 42, quality: 68, color: '#2c4a8a' },
    { id: 'rhine', name: 'Rhine Continental', code: 'RC', hub: 'FRA', hub2: 'MUC', style: 'Full-service', size: 38, quality: 71, color: '#c08a10' },
    { id: 'presto', name: 'Presto', code: 'PR', hub: 'BCN', hub2: 'MXP', style: 'Low-cost', size: 30, quality: 40, color: '#d2691e' },
    { id: 'bosphor', name: 'Bosphorus Airlines', code: 'BZ', hub: 'IST', style: 'Full-service', size: 40, quality: 70, color: '#b8323f' },
    { id: 'northstar', name: 'Northstar Airlines', code: 'NS', hub: 'ORD', hub2: 'JFK', style: 'Full-service', size: 40, quality: 60, color: '#38598b' },
    { id: 'sunbelt', name: 'Sunbelt Air', code: 'SB', hub: 'DFW', hub2: 'DEN', style: 'Low-cost', size: 32, quality: 52, color: '#d98324' },
    { id: 'pacgate', name: 'Pacific Gate', code: 'PG', hub: 'LAX', hub2: 'SEA', style: 'Full-service', size: 32, quality: 62, color: '#2b8a86' },
    { id: 'pampa', name: 'Pampa Austral', code: 'PA', hub: 'GRU', hub2: 'SCL', style: 'Full-service', size: 24, quality: 57, color: '#4b8f3a' },
    { id: 'andes', name: 'Andes Azul', code: 'AZ', hub: 'BOG', hub2: 'PTY', style: 'Full-service', size: 22, quality: 60, color: '#4a6fc4' },
  ];

  const PROJECTS = [
    { id: 'eco', name: 'Fuel-saving programme', text: 'Lighter seats, better flight plans, cleaner engines.', gain: 'Fuel burn −3% per stage', days: 30, cost: [2e6, 7e6, 22e6, 60e6] },
    { id: 'turns', name: 'Faster turnarounds', text: 'More ground staff and boarding by both doors.', gain: 'Time at the gate −10% per stage', days: 25, cost: [1.5e6, 6e6, 20e6] },
    { id: 'app', name: 'Own website and app', text: 'Sell direct instead of paying agents.', gain: 'Sales costs −2 points of revenue per stage, better service', days: 30, cost: [2.5e6, 14e6] },
    { id: 'revenue', name: 'Revenue desk', text: 'Analysts reprice every route each Monday.', gain: 'All fares set automatically, every week', days: 20, cost: [4e6] },
    { id: 'loyalty', name: 'Frequent flyer programme', text: 'Points, status and a very small plastic card.', gain: '+15% connecting passengers, +6% premium demand per stage', days: 35, cost: [3e6, 12e6, 45e6] },
    { id: 'ops', name: 'Operations centre', text: 'One room that sees every delay coming.', gain: 'Punctuality +2.5 points per stage', days: 30, cost: [3e6, 11e6, 32e6] },
  ];

  const CITY_EVENTS = [
    { id: 'games', label: 'International games', mult: 1.6, days: [16, 28], text: '{c} hosts an international sports tournament. Demand jumps.', end: 'The tournament in {c} is over.' },
    { id: 'festival', label: 'Festival season', mult: 1.35, days: [10, 24], text: 'Festival season begins in {c}. Everyone wants a ticket.' },
    { id: 'expo', label: 'Trade expo', mult: 1.3, days: [8, 16], text: 'A big trade expo fills every hotel in {c}.' },
    { id: 'viral', label: 'Trending destination', mult: 1.45, days: [30, 60], hot: true, text: 'A hit TV series filmed in {c} sends bookings soaring.', end: 'The world has moved on from {c}. Bookings return to normal.' },
    { id: 'slump', label: 'Quiet season', mult: 0.72, days: [20, 40], text: 'Hotels in {c} report an unusually quiet season.' },
    { id: 'works', label: 'Runway works', mult: 0.8, days: [14, 30], text: 'Runway works in {c} cause long queues. Some passengers stay away.' },
    { id: 'storm', label: 'Storm closure', closed: true, days: [1, 3], text: 'A severe storm closes {c} airport. Flights are cancelled.', end: '{c} airport reopens after the storm.' },
    { id: 'fog', label: 'Fog closure', closed: true, days: [1, 2], text: 'Thick fog shuts {c} airport.', end: 'The fog lifts and {c} airport reopens.' },
  ];

  // Cargo rushes: big, local and temporary. They lift what cargo pays and leave passengers alone.
  const CARGO_EVENTS = [
    { id: 'factory', label: 'Factory rush', cargo: 1.6, days: [28, 49], min: 3, text: 'Factories in {c} are racing to ship a big order. Cargo rates there jump 60%.', end: 'The factory rush in {c} is over.' },
    { id: 'harvest', label: 'Fresh harvest', cargo: 1.5, days: [28, 42], min: 0, text: 'A bumper harvest in {c} has to fly out while it’s fresh. Cargo rates there jump 50%.', end: 'The last of the harvest has left {c}.' },
    { id: 'port', label: 'Port strike', cargo: 1.75, days: [21, 35], min: 2, text: 'Dock workers strike in {c}. Everything urgent goes by air, at 75% over the usual rate.', end: 'The port of {c} is working again.' },
    { id: 'launch', label: 'Product launch', cargo: 1.5, days: [21, 35], min: 4, text: 'A new phone ships from {c}, and every shop wants it first. Cargo rates there jump 50%.', end: 'The launch rush in {c} has passed.' },
    { id: 'relief', label: 'Relief flights', cargo: 1.6, days: [28, 49], min: 0, text: 'Aid agencies are flying supplies through {c}. They pay 60% more for every tonne.', end: 'The relief effort in {c} winds down.' },
  ];
  // The world freight market: what every tonne pays. It moves on its own, so cargo can boom while passengers stay home.
  const FREIGHT = [
    { id: 'steady', label: 'Steady', mult: 1, days: [60, 130], text: 'Air freight rates settle back to normal.' },
    { id: 'boom', label: 'Freight boom', mult: 1.3, days: [70, 130], text: 'Ships are queuing outside every port. Air cargo rates jump 30% worldwide.' },
    { id: 'peak', label: 'Parcel peak', mult: 1.15, days: [50, 90], text: 'Online orders hit a record. Air cargo pays 15% more worldwide.' },
    { id: 'glut', label: 'Freight slump', mult: 0.85, days: [50, 100], text: 'Container ships slash their prices. Air cargo rates fall 15% worldwide.' },
  ];

  const ECONOMY = [
    { id: 'steady', mult: 1, days: [150, 320], text: 'The world economy settles down. Travel demand is back to normal.' },
    { id: 'boom', mult: 1.14, days: [90, 200], text: 'The world economy is booming. More people are flying everywhere.' },
    { id: 'slow', mult: 0.86, days: [80, 160], text: 'A global slowdown begins. Fewer people are flying.' },
  ];

  // One pick per level. Each can be taken up to five times.
  const PERKS = [
    { id: 'fuel', name: 'Lean flying', text: 'Every flight burns 2% less fuel.', icon: 'fuel' },
    { id: 'crew', name: 'Happy crews', text: 'Crew costs fall 3%.', icon: 'users' },
    { id: 'fees', name: 'Friends at the airport', text: 'Airport and air traffic fees fall 3%.', icon: 'building-2' },
    { id: 'care', name: 'Golden spanner', text: 'Aircraft wear 8% slower and cost 3% less to maintain.', icon: 'wrench' },
    { id: 'buzz', name: 'Talk of the town', text: 'Demand on all your routes rises 1.5%.', icon: 'megaphone' },
    { id: 'lease', name: 'Smooth talker', text: 'New leases cost 3% less, and so do their deposits.', icon: 'banknote' },
    { id: 'turn', name: 'Pit crew', text: 'Turnarounds are 4% quicker, so aircraft can fly more.', icon: 'clock' },
    { id: 'fame', name: 'Household name', text: 'New cities get to know you 20% faster.', icon: 'star' },
    { id: 'cargo', name: 'Heavy lifters', text: 'Cargo demand rises 5% on every route.', icon: 'package' },
    { id: 'build', name: 'Master builder', text: 'Hubs, extensions and route launches cost 6% less.', icon: 'warehouse' },
  ];
  // The title you hold from each level.
  const RANKS = [[1, 'Bush operator'], [3, 'Local airline'], [6, 'Regional carrier'], [10, 'National carrier'], [15, 'International airline'], [20, 'Flag carrier'], [26, 'Global giant'], [33, 'Living legend']];

  const last = S => S.hist[S.hist.length - 1];
  const profit = (S, Sim) => S.hist.length ? Sim.profitOf(last(S)) : 0;
  const regions = (S, Sim) => new Set(S.routes.flatMap(r => [Sim.AP[r.a].region, Sim.AP[r.b].region])).size;
  const GOALS = [
    { id: 'route', name: 'Open your first route', how: 'Click a city on the globe, then Plan a route.', test: S => S.routes.length > 0, reward: 0 },
    { id: 'plane', name: 'Get your first aircraft', how: 'The route planner suggests which ones would do well.', test: S => S.planes.length > 0, reward: 0 },
    { id: 'fly', name: 'Carry 1,000 passengers', how: 'Put an aircraft on a route and let time run.', test: S => S.stats.pax >= 1000, reward: 3e5 },
    { id: 'black', name: 'Finish a week in profit', how: 'Watch load factors in Routes, and keep aircraft busy.', test: (S, Sim) => S.hist.length > 0 && profit(S, Sim) > 0, reward: 5e5 },
    { id: 'three', name: 'Fly three routes', how: 'Use the spare hours of an aircraft you already have.', test: S => S.routes.filter(r => r.last && r.last.flights).length >= 3, reward: 5e5 },
    { id: 'jet', name: 'Fly a jet', how: 'Any regional jet, narrow-body or larger.', test: (S, Sim) => S.planes.some(p => Sim.TYPE[p.type].cat !== 'prop' && p.rot.length), reward: 5e5 },
    { id: 'freight', name: 'Put freight first', how: 'Fly a freighter, or take the seats out of a passenger jet.', test: (S, Sim) => S.planes.some(p => p.rot.length && Sim.mainDeck(Sim.TYPE[p.type], p.cfg)), reward: 1e6 },
    { id: 'region', name: 'Reach a second region', how: 'Open a route to another part of the world.', test: (S, Sim) => regions(S, Sim) >= 2, reward: 1e6 },
    { id: 'm1', name: 'Earn $1M profit in a week', how: 'Bigger aircraft on busier routes.', test: (S, Sim) => profit(S, Sim) >= 1e6, reward: 2e6 },
    { id: 'fleet10', name: 'Run ten aircraft', how: 'Leasing is quick. Buying is cheaper in the long run.', test: S => S.planes.length >= 10, reward: 2e6 },
    { id: 'long', name: 'Fly 10,000 km non-stop', how: 'You’ll need a wide-body and a big city at each end.', test: S => S.stats.longest >= 10000, reward: 2e6 },
    { id: 'rep', name: 'Reach a reputation of 70', how: 'Better service, comfort and punctuality at headquarters.', test: S => S.rep >= 70, reward: 3e6 },
    { id: 'hub2', name: 'Open a second hub', how: 'Pick any city and press Open a hub.', test: S => Object.keys(S.hubs).length >= 2, reward: 5e6 },
    { id: 'mil', name: 'Carry a million passengers', how: 'Keep growing.', test: S => S.stats.pax >= 1e6, reward: 1e7 },
    { id: 'm10', name: 'Earn $10M profit in a week', how: 'A connected hub feeds every route on it.', test: (S, Sim) => profit(S, Sim) >= 1e7, reward: 1.5e7 },
    { id: 'kt50', name: 'Carry 50,000 tonnes of cargo', how: 'Chase the cargo rushes on the map.', test: S => S.stats.tonnes >= 5e4, reward: 8e6 },
    { id: 'both', name: 'Earn $5M from cargo in a week', how: 'Freighters between big cargo cities, above all in a boom.', test: S => S.hist.length > 0 && last(S).rev.c >= 5e6, reward: 1e7 },
    { id: 'cities50', name: 'Serve 50 cities', how: 'Smaller cities need smaller aircraft.', test: S => new Set(S.routes.flatMap(r => [r.a, r.b])).size >= 50, reward: 2e7 },
    { id: 'world', name: 'Fly to all nine regions', how: 'Oceania, three parts of Asia, the Middle East, Africa, Europe and both Americas.', test: (S, Sim) => regions(S, Sim) >= 9, reward: 3e7 },
    { id: 'top10', name: 'Enter the world top ten', how: 'Ranked by passengers a week in World.', test: (S, Sim) => S.hist.length > 0 && Sim.league(S).findIndex(a => a.you) < 10, reward: 3e7 },
    { id: 'giant', name: 'Run a hundred aircraft', how: 'You’ll want more than one hub.', test: S => S.planes.length >= 100, reward: 5e7 },
    { id: 'first', name: 'Become the world’s biggest airline', how: 'Carry more passengers than any rival.', test: (S, Sim) => S.hist.length > 0 && Sim.league(S)[0].you, reward: 0 },
  ];

  const REGIONS = { OC: 'Oceania', SE: 'Southeast Asia', EA: 'East Asia', SA: 'South and Central Asia', ME: 'Middle East', AF: 'Africa', EU: 'Europe', NA: 'North America', LA: 'Latin America' };

  // main colour, accent, name
  const LIVERIES = [
    ['#0b5563', '#ff9a3d', 'Kingfisher'],
    ['#b3261e', '#ffc94a', 'Vermilion'],
    ['#5b2166', '#ff8fa3', 'Aubergine'],
    ['#155c38', '#c9e265', 'Fern'],
    ['#1b3f9c', '#6fd3ff', 'Cobalt'],
    ['#a8124f', '#ffd0dc', 'Fuchsia'],
    ['#8a3c12', '#ffd27a', 'Copper'],
    ['#2b3138', '#ff6b45', 'Graphite'],
    ['#40308f', '#c3b3ff', 'Iris'],
    ['#4c5a12', '#f4d84f', 'Olive'],
  ];

  const out = { RIVALS, PROJECTS, CITY_EVENTS, CARGO_EVENTS, FREIGHT, ECONOMY, GOALS, REGIONS, LIVERIES, PERKS, RANKS };
  if (typeof module === 'object' && module.exports) module.exports = out; else root.CONTENT = out;
})(this);
