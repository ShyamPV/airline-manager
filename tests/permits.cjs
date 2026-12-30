// Licences, regions and traffic rights in the browser: start at home, get a licence, open a region, buy a country, fly there.
//   node tests/permits.cjs [desktop|phone] [screenshot folder]
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const phone = process.argv[2] === 'phone', kind = phone ? 'phone' : 'desktop', out = process.argv[3];
(async () => {
  const b = await chromium.launch(), c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 860 } }), p = await c.newPage(), bad = [];
  p.on('pageerror', e => bad.push('error: ' + e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (['error', 'warning'].includes(m.type())) bad.push(m.text()); });
  if (out) fs.mkdirSync(out, { recursive: true });
  let n = 0; const shot = async name => { if (out) await p.screenshot({ path: path.join(out, `permits-${kind}-${String(++n).padStart(2, '0')}-${name}.png`) }); };
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad.push(what); }, press = s => p.locator(s).first().click({ timeout: 4000 }), get = (f, x) => p.evaluate(f, x), wait = ms => p.waitForTimeout(ms), text = s => p.locator(s).first().textContent({ timeout: 4000 }), many = s => p.locator(s).count();
  const wide = () => get(() => { const o = []; if (document.documentElement.scrollWidth > innerWidth) o.push('page'); for (const s of ['#dock', '#page', '#top', '#setup']) { const e = document.querySelector(s); if (e && !e.hidden && e.scrollWidth > e.clientWidth + 1) o.push(s); } return o.join(); });
  const fits = async what => { const w = await wide(); check(!w, `${what} fits ${w}`); }, find = async q => { if (await p.locator('#dock').isVisible()) await press('#dock [data-do=undock]'); if (await p.locator('#page').isVisible()) await press('#nav .go'); if (await p.locator('#dock').isVisible()) await press('#dock [data-do=undock]'); await p.fill('#q', q); };
  const calm = () => get(() => { game.moments.length = 0; game.toasts.length = 0; game.dirty = true; });
  await p.addInitScript(() => { if (!localStorage.getItem('airline-manager-prefs')) localStorage.setItem('airline-manager-prefs', '{"ask":false,"sound":false}'); });
  const url = 'file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/'); await p.goto(url); await wait(500);

  // choosing a home
  await press('#setup [data-do=step][data-v=paint]'); await press('#setup footer [data-v=home]'); await wait(200); check(/You start with 12 cities in New Zealand, up to 1,500 km/.test(await text('.maker .note')), 'the home card says where you may fly at first'); await fits('the home step');
  await press('.maker [data-do=home][data-id=NAN]'); check(/Fiji, New Zealand and Australia/.test(await text('.maker .note')), 'a small country starts with its neighbours'); await press('.maker [data-do=home][data-id=AKL]');
  await press('#setup footer [data-v=money]'); await press('[data-do=start]'); await wait(700);
  check(/Domestic licence/.test(await text('#dock .note')), 'the first panel explains the licence'); check(await get(() => [...document.querySelectorAll('#dock .ideas [data-do=plan]')].every(e => Sim.AP[e.dataset.b].iso === 'NZ')), 'and only suggests cities at home'); check(await get(() => GameMap.opt.range.km) === 1500, 'the map draws how far it goes');

  // a locked city
  await find('sydney'); await shot('search'); check(await get(() => document.querySelector('#find li button svg').innerHTML === document.createRange().createContextualFragment(icon('lock')).firstChild.innerHTML), 'a locked city has a padlock in the search list'); await p.keyboard.press('Enter'); await wait(500);
  check(/can’t fly here yet/.test(await text('#dock .lockbox')) && await many('.lockbox li') === 2 && !await many('#dock [data-do=plan]') && !await many('#dock [data-do=openhub]'), 'a locked city lists what is missing and offers no route'); await shot('locked'); await fits('the locked city');
  await get(() => { act.plan({ a: 'AKL', b: 'SYD' }); drawAll(); }); check(await get(() => !game.plan && game.sel.kind === 'city'), 'planning a route there leads back to that list');
  await press('.lockbox [data-do=region]'); check(/Oceania/.test(await text('#dock h2')) && await get(() => game.page) === 'map' && !await many('#dock [data-do=openregion]'), 'the first step shows the home region without leaving the map');

  // the licence
  await press('#nav [data-v=permits]'); await wait(400); check(await many('.lics > li') === 5 && await many('.rtile') === 9, 'five licences and nine regions'); check(await p.locator('[data-do=applylic]').isDisabled(), 'the next licence can’t be bought before you qualify'); await shot('page'); await fits('the permits page');
  if (!phone) check(await p.locator('#dock').isVisible(), 'a wide screen opens a region beside it');
  await get(() => { const S = game.S; S.lvl = 10; S.stats.flights = 600; S.streak = 4; S.cash = 3e8; S.t += 6; Sim.goals(S); game.dirty = true; }); await wait(400);
  check(/!/.test(await text('#nav [data-v=permits] em')), 'the menu shows that something is ready'); if (await p.locator('#dock').isVisible()) await press('#dock [data-do=undock]');
  const c0 = await get(() => game.S.cash); await press('[data-do=applylic]'); await wait(200); check(await get(() => !!game.S.rights.apply) && c0 - await get(() => game.S.cash) === 1.5e6 && /inspectors are checking/.test(await text('.lics .upnext')), 'applying costs the fee and starts the inspection'); await shot('applied');
  await get(() => { for (let i = 0; i < 24 * 8; i++) Sim.step(game.S, 1); game.dirty = true; }); await wait(400); check(await get(() => game.S.rights.lic === 2 && game.S.rights.regions.join() === 'OC') && await many('.lics .held') === 2, 'a week later the licence is there and the home region opens'); await shot('granted'); await calm();

  // buying a country
  await press('.rtile[data-id=OC]'); await wait(400); check(await many('#dock [data-do=buyland]') === 18, 'every other country in the region sells its rights'); await fits('the region panel'); await shot('region');
  for (const [v, k] of [['cheap', 'price'], ['near', 'd']]) { await press(`#dock [data-do=landsort][data-v=${v}]`); check(await get(k => { const S = game.S, l = [...document.querySelectorAll('#dock [data-do=buyland]')].map(e => k === 'price' ? Sim.permits.price(S, e.dataset.id) : Sim.permits.nearest(S, e.dataset.id).d); return l.every((x, i) => !i || x >= l[i - 1]); }, k), `sorted by ${v}`); }
  const c1 = await get(() => game.S.cash), cost = await get(() => Sim.permits.price(game.S, 'FJ')); await press('#dock [data-do=buyland][data-id=FJ]'); await wait(200); check(c1 - await get(() => game.S.cash) === cost && await get(() => Sim.permits.has(game.S, 'NAN')), 'buying Fiji costs its price and opens it'); check(!await many('#dock [data-do=buyland][data-id=FJ]') && await many('#dock [data-do=buyland]') === 17, 'and it leaves the list'); await shot('bought');
  await get(() => { game.S.cash = Sim.permits.price(game.S, 'AU') * 1.5; game.dirty = true; }); await wait(400); await press('#dock [data-do=buyland][data-id=AU]'); check(/Australia/.test(await text('#dlg h2')), 'a purchase that takes much of your cash asks first'); await press('#dlg [data-do=yes]'); check(await get(() => Sim.permits.has(game.S, 'SYD')), 'and then goes through');
  await get(() => { game.S.cash = 3e8; }); await calm(); await press('#dock .lands.held [data-do=showland][data-id=FJ]'); await wait(700); check(await get(() => game.page === 'map' && game.sel.id === 'NAN') && await many('#dock [data-do=plan]') > 0, 'its city can be found on the map and planned'); await shot('open-city');
  await press('#dock [data-do=plan]'); await wait(400); await press('[data-do=plango]'); await wait(300); check(await get(() => game.S.routes.length === 1 && game.S.routes[0].b === 'NAN'), 'and the first flight abroad opens');

  // another region
  await find('paris'); await p.keyboard.press('Enter'); await wait(400); check(await many('.lockbox li') === 3, 'Paris needs a region, a country and a longer licence'); await press('.lockbox [data-do=region]'); await wait(300); check(/Europe/.test(await text('#dock h2')) && await p.locator('#dock [data-do=openregion]').isDisabled() && await many('#dock .checks li') === 4, 'a closed region lists four conditions'); await shot('europe');
  await get(() => { const S = game.S; S.lvl = 40; S.cash = 2e11; S.t += 6; game.dirty = true; }); await wait(400); await press('#dock [data-do=openregion]'); await wait(300); check(await get(() => game.S.rights.regions.includes('EU')) && await many('#dock [data-do=buyland]') === 45, 'meeting them opens it, and its countries go on sale'); check(/Needs a/.test(await text('#dock .lands .gold')), 'countries that are too far away say which licence they need'); await shot('europe-open'); await calm();
  await get(() => { Sim.permits.buy(game.S, 'FR'); act.city({ id: 'CDG' }); game.dirty = true; }); await calm(); await wait(400); check(await many('.lockbox li') === 1 && /Get an Ultra-long-haul licence/.test(await text('.lockbox')), 'with the country bought, only the licence is missing');
  await get(() => { game.S.cash = 3e10; Sim.openHub(game.S, 'CDG'); act.city({ id: 'MRS' }); game.dirty = true; }); await wait(400); check(!await many('.lockbox') && await p.locator('#dock [data-do=fromhub][data-id=AKL]').isDisabled() && await get(() => !!document.querySelector('#dock [data-do=plan][data-a=CDG]')), 'a hub there reaches the neighbours, and the far hub is greyed out'); await shot('two-hubs');
  await press('#nav [data-v=permits]'); await wait(400); check(await many('.lands.wide li') === 8, 'the page suggests eight countries worth buying'); await p.locator('.lands.wide').scrollIntoViewIfNeeded(); await wait(200); await shot('suggestions'); await fits('the page with suggestions');
  await get(() => { act.ref({ ref: JSON.stringify({ permits: 1, region: 'EU' }) }); drawAll(); }); check(/Europe/.test(await text('#dock h2')) && await get(() => game.page) === 'permits', 'news about permits opens the right region');

  // saves from before permits, and the sandbox
  check(await get(() => { const S = JSON.parse(Sim.save(game.S)); delete S.rights; begin(Sim.load(JSON.stringify(S))); drawAll(); const R = game.S.rights; return R.open.includes('FJ') && R.open.includes('FR') && R.lic >= 2 && R.regions.includes('OC'); }), 'an airline from before permits keeps the countries it flies to'); await press('#nav [data-v=permits]'); await fits('its permits page');
  await get(() => { begin(Sim.newGame({ name: 'Sand', code: 'SA', livery: { p: '#ffe600', a: '#0a2a66' }, home: 'LHR', diff: 'free' })); act.page({ v: 'permits' }); drawAll(); }); await wait(300); check(await many('.lics .held') === 5 && !await many('[data-do=buyland]') && !await many('#nav [data-v=permits] em'), 'in the sandbox everything is open'); await shot('sandbox'); await fits('the sandbox page');
  check(await get(() => { act.city({ id: 'SYD' }); drawAll(); return !document.querySelector('.lockbox') && !!document.querySelector('#dock [data-do=plan]') && !GameMap.opt.open; }), 'and no city is locked');
  await b.close(); if (bad.length) { console.log('\nProblems:\n' + [...new Set(bad)].join('\n')); process.exit(1); } console.log('\nAll good.');
})().catch(e => { console.error(e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
