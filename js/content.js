// Rivals, projects, city events, markets, perks and ranks. Everything here is safe to edit.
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
  // Cargo airlines carry no passengers. They fly between the big cargo airports and lead the cargo league.
  const HAULERS = [
    { id: 'nightowl', name: 'Night Owl Express', code: 'NX', hub: 'MEM', hub2: 'CGN', style: 'Cargo', size: 44, quality: 70, color: '#6a4fb3' },
    { id: 'pearl', name: 'Pearl Freight', code: 'PF', hub: 'HKG', hub2: 'PVG', style: 'Cargo', size: 30, quality: 66, color: '#1f8f8a' },
    { id: 'kestrel', name: 'Kestrel Cargo', code: 'KC', hub: 'LEJ', hub2: 'LUX', style: 'Cargo', size: 38, quality: 64, color: '#8a5a2b' },
    { id: 'caravan', name: 'Caravan Air Cargo', code: 'CV', hub: 'DOH', hub2: 'NBO', style: 'Cargo', size: 32, quality: 62, color: '#b0713a' },
    { id: 'polar', name: 'Polar Freight', code: 'PL', hub: 'ANC', hub2: 'ICN', style: 'Cargo', size: 24, quality: 60, color: '#4b7fa8' },
    { id: 'tucano', name: 'Tucano Cargo', code: 'TC', hub: 'MIA', hub2: 'VCP', style: 'Cargo', size: 22, quality: 55, color: '#3f9a5a' },
  ];

  const PROJECTS = [
    { id: 'eco', name: 'Fuel-saving programme', text: 'Lighter seats, better flight plans, cleaner engines.', gain: 'Fuel burn −3% per stage', days: 30, cost: [2e6, 7e6, 22e6, 60e6] },
    { id: 'turns', name: 'Faster turnarounds', text: 'More ground staff and boarding by both doors.', gain: 'Time at the gate −10% per stage', days: 25, cost: [1.5e6, 6e6, 20e6] },
    { id: 'app', name: 'Own website and app', text: 'Sell direct instead of paying agents.', gain: 'Sales costs −2 points of revenue per stage, better service', days: 30, cost: [2.5e6, 14e6] },
    { id: 'revenue', name: 'Revenue desk', text: 'Analysts reprice every route each Monday.', gain: 'All fares set automatically, every week', days: 20, cost: [4e6] },
    { id: 'loyalty', name: 'Frequent flyer programme', text: 'Points, status and a very small plastic card.', gain: '+15% connecting passengers, +6% premium demand per stage', days: 35, cost: [3e6, 12e6, 45e6] },
    { id: 'ops', name: 'Operations centre', text: 'One room that sees every delay coming.', gain: 'Punctuality +2.5 points per stage', days: 30, cost: [3e6, 11e6, 32e6] },
    { id: 'met', name: 'Weather desk', text: 'Your own forecasters plan a way round trouble.', gain: 'Flights lost to storms, strikes and other events −15% per stage', days: 40, cost: [6e6, 45e6, 300e6] },
    { id: 'gov', name: 'Government affairs', text: 'People who know which door to knock on.', gain: 'Traffic rights cost 8% less and licences are approved 20% sooner per stage', days: 35, cost: [5e6, 50e6, 400e6] },
    { id: 'acad', name: 'Flight academy', text: 'Train your own pilots and look after them.', gain: 'Crew costs −3% per stage, and strikes over pay are less likely', days: 55, cost: [12e6, 90e6, 600e6] },
    { id: 'saf', name: 'Clean fuel plant', text: 'Turn waste into jet fuel, by the tonne.', gain: 'Fuel costs −4% per stage', days: 80, cost: [120e6, 700e6, 3e9] },
    { id: 'icon', name: 'Flagship terminal', text: 'A building so good that people fly just to see it.', gain: 'Demand on all your routes +2% per stage', days: 100, cost: [250e6, 1.5e9, 6e9] },
  ];

  const CITY_EVENTS = [
    { id: 'games', label: 'International games', mult: 1.6, days: [16, 28], text: '{c} hosts an international sports tournament. Demand jumps.', end: 'The tournament in {c} is over.' },
    { id: 'festival', label: 'Festival season', mult: 1.35, days: [10, 24], text: 'Festival season begins in {c}. Everyone wants a ticket.' },
    { id: 'expo', label: 'Trade expo', mult: 1.3, days: [8, 16], text: 'A big trade expo fills every hotel in {c}.' },
    { id: 'viral', label: 'Trending destination', mult: 1.45, days: [30, 60], hot: true, text: 'A hit TV series filmed in {c} sends bookings soaring.', end: 'The world has moved on from {c}. Bookings return to normal.' },
    { id: 'slump', label: 'Quiet season', mult: 0.72, days: [20, 40], text: 'Hotels in {c} report an unusually quiet season.' },
    { id: 'works', label: 'Runway works', mult: 0.8, days: [14, 30], text: 'Runway works in {c} cause long queues. Some passengers stay away.' },
    { id: 'storm', label: 'Storm closure', closed: true, days: [1, 3], text: 'A severe storm closes {c} airport. Flights are cancelled.', end: '{c} airport reopens after the storm.' },
    { id: 'concert', label: 'Stadium concerts', mult: 1.5, days: [4, 8], text: 'The biggest band in the world plays a week of shows in {c}. Flights are filling up.', end: 'The last encore in {c} is over.' },
    { id: 'cruise', label: 'Cruise season', mult: 1.22, days: [40, 70], text: 'Cruise ships start sailing from {c}, and passengers fly in to meet them.' },
    { id: 'summit', label: 'World summit', mult: 1.28, days: [5, 10], text: 'Leaders meet in {c}. So do their staff, the press and everyone else.' },
    { id: 'unrest', label: 'Street protests', mult: 0.62, days: [6, 14], text: 'Large protests in {c} make travellers think twice.', end: 'Things are calm again in {c}.' },
    { id: 'power', label: 'Power cut', closed: true, days: [1, 1], text: 'The lights go out at {c} airport. Nothing can take off or land.', end: 'The power is back in {c}.' },
    { id: 'flood', label: 'Flooding', closed: true, days: [2, 4], text: 'Heavy rain floods the runway in {c}.', end: 'The runway in {c} is dry again.' },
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
    { id: 'calm', name: 'Cool head', text: 'Paying your way out of a tricky decision costs 8% less.', icon: 'scale' },
    { id: 'wx', name: 'Storm riders', text: '6% fewer flights are lost to storms, strikes and other events.', icon: 'tornado' },
    { id: 'build', name: 'Master builder', text: 'Hubs, extensions and route launches cost 6% less.', icon: 'warehouse' },
  ];
  // The title you hold from each level.
  const RANKS = [[1, 'Bush operator'], [3, 'Local airline'], [6, 'Regional carrier'], [10, 'National carrier'], [15, 'International airline'], [20, 'Flag carrier'], [26, 'Global giant'], [33, 'Living legend'], [39, 'Empire of the air'], [45, 'Ruler of the skies']];

  // The medals live in goals.js
  const { GOALS, GROUPS } = typeof module === 'object' && module.exports ? require('./goals.js') : root.MEDALS;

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

  const out = { RIVALS, HAULERS, PROJECTS, CITY_EVENTS, CARGO_EVENTS, FREIGHT, ECONOMY, GOALS, GROUPS, REGIONS, LIVERIES, PERKS, RANKS };
  if (typeof module === 'object' && module.exports) module.exports = out; else root.CONTENT = out;
})(this);
