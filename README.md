# Airline Manager

Start a small airline at home, paint it, and work your way up to flying anywhere. 971 airports, 90 aircraft types and 18 rival airlines, in a page that runs offline.

The globe is the game board. Everything else is a place you visit: the hangar, the showroom, your hub airports, the bank, headquarters, the world league and your awards.

**Play it now:** https://shyampv.github.io/airline-manager/

To play offline, download the files and open `index.html` in a browser. There is nothing to install.

## How to play

1. Name your airline, choose its colours and pick a home city on the globe. That city is your first hub. The card shows where you may fly at first.
2. Press **New route** for the best ideas from your hub, or click any open city and press **Plan a route here**. The planner lists every aircraft that can fly it, with a grade and a profit estimate. Once you have several hubs, a city's panel compares flying there from each of them. The planner also shows what the route makes with passengers and with cargo, and which pays more.
3. Lease an aircraft (it arrives today) or buy one (cheaper in the long run, but you wait for delivery). Set trips and fares, then press **Open route**.
4. Start the clock. Monday is payday.
5. Grow: fill spare hours in the fleet, extend the terminal when departures run out, earn the permits to fly further, and open hubs on other continents.

Where you may fly (the **Permits** page):

- **You start as a domestic airline.** You can fly at home, up to 1,500 km. Airlines from small countries also get rights to a neighbour or two, and those from large, empty ones may fly a little further.
- **Licences set how far.** Regional covers 3,500 km, Medium-haul 6,500 km, Long-haul 11,500 km, and Ultra-long-haul any distance. Each one asks for things like a level, a number of flights or good punctuality, then costs a fee and takes a few weeks of inspections.
- **Regions open one at a time.** The Regional licence opens your home region. Every other region has conditions of its own: Europe wants young aircraft, East Asia wants flights on time, the Middle East wants a good name. Each region you open raises the bar for the next.
- **Countries sell traffic rights.** An open region is only a shop window. You pay once for each country, and then you can fly to all of its cities. Busy countries cost more. Government affairs, a project at HQ, brings the price down.
- **On the map,** dim cities are locked. Click one to see what is missing, step by step.
- The Sandbox start has every country open.

Rewards:

- **Levels.** Flying people, opening cities, finishing contracts and staying in profit earn XP. Every level pays a bonus and lets you choose one of three perks, such as cheaper fuel or quicker turnarounds. Each perk goes up to five.
- **Contracts.** Up to three at a time, most with a deadline. Collect the reward when one is done.
- **Challenges.** From level 4 you can take on one of 15 longer challenges at a time. Each has a bronze, a silver and a gold star, and gold also gives a perk.
- **Grades.** Every route is marked S, A, B, C or D each week, from its load and its margin.
- **Medals.** 115 of them, from bronze to diamond, with a bar that shows how close you are. Awards opens on the closest ones.
- **Collections.** A passport stamp for every city and an album of the aircraft types you have flown.

The world doesn't stand still:

- **World events.** Typhoons cross the map and close airports on their way, volcanoes ground flights, controllers strike, airspace closes, fuel and parts run short, and travel booms bring extra passengers. The list on the left of the map shows what is going on. Click one to see what it does, which of your routes it touches and what helps.
- **Decisions.** Now and then the game stops and asks: a pay claim, a charter, a rival's price war, aircraft going cheap. You have a week to answer. If you don't, the last option happens. In Settings you can stop them from opening by themselves.
- **Rivals.** From the second year they buy each other and new ones appear, and the leaders grow faster as you get close to them.
- **The league** has two tables: passengers, and tonnes of cargo. Six cargo airlines lead the second one and compete with you for freight.
- **The weather desk** at HQ saves some of the flights that events would cost you.

Things that matter:

- **Range and runways.** A big jet can't use a short runway, and a small one can't cross an ocean.
- **The right size.** A half-empty wide-body loses money on a route where a turboprop does well. In the Showroom, **Ideal for you** shows only aircraft that suit your hub or one of your routes and that you can pay for today. In the Hangar you can filter by owned or leased, passengers or cargo, aircraft type and state. Routes has the same filters, plus hub and city.
- **Spare hours.** An aircraft has 140 hours a week. Open one that isn't full (the Hangar has a **Spare hours** filter) and it suggests new destinations it can reach and be back from in the time left, with how many trips fit and what they would earn. **More on the map** lights every city that fits.
- **Trips.** An aircraft's panel shows what it makes at each destination in a normal week and for every hour it spends on it, and what one more trip there would add. **Set the best trips** works out the most profitable split of its week and sets the fares to match. The lease is a line of its own, because it is owed wherever the aircraft flies. The Hangar list shows last week's money by destination.
- **Hubs.** Passengers change planes at your hubs, so routes help each other.
- **Awareness and reputation.** People book airlines they know and trust. See HQ for service, pay, maintenance and advertising.
- **Lease or own.** Leasing is quick, owning is cheaper in the long run. **Buy leased aircraft** in the Hangar lets you tick as many as you like, or everything you can afford, and shows what the lot costs and saves.
- **Condition.** Worn aircraft run late and get cancelled. Heavy checks fix that.
- **Passengers or cargo.** Both markets swing, and not together. A freight boom lifts what every tonne pays worldwide; a rush (a port strike, a harvest, a product launch) lifts it far more in one city for a few weeks. You can send a freighter, or take the seats out of a passenger jet in two days and put them back later. Blue means passengers and orange means cargo everywhere: the top bar shows both markets, orange pins mark rushes, tickets say when a route would earn more the other way, and the box button on the map colours every city by what pays best from your hub.
- **Fuel and the economy.** Both move. You can fix the fuel price for 26 weeks at the Bank.

The pin button beside any route or aircraft shows it on the map.

Keys: `Space` pause, `1` `2` `3` speed, `N` new route, `/` find a city, `M` map, `G` globe or flat map, `Esc` close.

The game saves in the browser by itself. Settings can write a backup file and load it again. Saves from older versions still open, and an airline from before permits keeps every country it has flown to.

## Files

| File | What it holds |
|---|---|
| `js/sim.js` | The whole simulation: demand, rivals, flights, money. Has no page code. |
| `js/aircraft.js` | The 90 aircraft |
| `js/airports.js`, `js/world.js` | Airports and coastlines, made by `tools/build-data.cjs` from `tools/airport-list.txt` |
| `js/live.js` | World events, decisions, challenges and rival takeovers. Has no page code. |
| `js/permits.js` | Licences, regions and traffic rights: what they ask, what they cost, and where each airline starts. Has no page code. |
| `js/goals.js` | The medals |
| `js/content.js` | Rivals, projects, perks, ranks, city events, cargo rushes, colour schemes |
| `js/map.js` | The globe and the flat map |
| `js/planeart.js` | Draws each aircraft to scale in the airline's colours |
| `js/gameart.js` | Icons, medals, stamps, coins and the airport scene |
| `js/fx.js` | Coins, confetti and sounds |
| `js/ui.js`, `js/dock.js`, `js/pages.js`, `js/main.js` | The interface: shared parts, side panel, scenes, start screens and clock |
| `js/newsroom.js` | The interface for events, decisions, challenges and medals |
| `js/rights.js` | The interface for permits |

To change the difficulty, look at `DIFF` in `js/sim.js`. To change how fast the world opens, look at `LICENCES`, `REGIONS` and `RISE` in `js/permits.js`. To add an aircraft, add a row to `js/aircraft.js`.

## Tests

```
node --test tests/sim.test.cjs tests/world.test.cjs     rules and money
node --test tests/live.test.cjs                         events, decisions, challenges and medals
node --test tests/permits.test.cjs                      licences, regions and traffic rights
node tests/permits.cjs desktop                          the same in a browser (also: phone)
node tests/events.cjs desktop                           events, decisions, challenges and medals in a browser (also: phone)
node tests/play.cjs desktop                             plays the game in a browser (also: phone)
node tests/actions.cjs                                  presses the remaining buttons
node tests/cargo.cjs desktop                            passengers against cargo, and the map buttons (also: phone)
node tests/fleet.cjs desktop                            spare hours, trips by destination, buying out leases, the fixed menu (also: phone)
node tests/big.cjs <save file>                          frame rate with a large airline
node tests/bot.cjs AKL 45 normal 1 <save file>          a robot airline, to check the balance
```

The browser tests need [Playwright](https://playwright.dev). If it is installed elsewhere, set `PLAYWRIGHT` to its folder.

`previous-look.zip` holds the whole game as it was before the redesign.

## Credits

Airports: [OurAirports](https://ourairports.com/data/) (public domain). Coastlines: [Natural Earth](https://www.naturalearthdata.com) (public domain). Icons: [Lucide](https://lucide.dev) (ISC). Typeface: Archivo (SIL Open Font License, in `fonts/`).

Aircraft names belong to their makers. The rival airlines are invented. Passenger numbers, prices and aircraft figures are approximations made for the game.
