// Checks passengers against cargo in the browser, and the "show on the map" buttons.
//   node tests/cargo.cjs [desktop|phone] [screenshot folder]
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), Sim = require('../js/sim.js');
const phone = process.argv[2] === 'phone', kind = phone ? 'phone' : 'desktop', out = process.argv[3];

// A small airline with a full schedule and a cargo rush at one of its cities
const S = Sim.newGame({ name: 'Harbour Air Lines', code: 'HB', livery: { p: '#0b5563', a: '#ff9a3d' }, home: 'HKG', diff: 'easy', seed: 4 });
S.cash = 9e8; S.hubs.HKG.gates = 5; S.rights = Sim.permits.everything(); Sim.dirty(S);
for (const [c, type] of [['CGN', 'a339'], ['HND', 'a339'], ['SIN', 'a20n'], ['BKK', 'a20n'], ['SYD', 'b789'], ['PVG', 'a20n'], ['ANC', 'b77f'], ['DEL', 'a339']]) {
  const r = Sim.openRoute(S, 'HKG', c).route, got = Sim.acquire(S, { type, cfg: Sim.defaultCfg(Sim.TYPE[type]), how: 'lease', base: 'HKG' }); Sim.assign(S, got.planes[0].id, r.id, 99); Sim.optimiseFares(S, r.id);
}
Sim.acquire(S, { type: 'a20n', cfg: Sim.defaultCfg(Sim.TYPE.a20n), how: 'lease', base: 'HKG' });
for (let i = 0; i < 24 * 70; i++) Sim.step(S, 1);
S.events = [{ city: 'CGN', id: 'port', label: 'Port strike', mult: 0, cargo: 1.75, closed: false, until: S.t + 24 * 30, end: '' }, { city: 'KIX', id: 'factory', label: 'Factory rush', mult: 0, cargo: 1.6, closed: false, until: S.t + 24 * 30, end: '' }]; Sim.dirty(S);
const save = Sim.save(S);

(async () => {
  const b = await chromium.launch(), c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 860 } });
  const p = await c.newPage(), bad = []; let n = 0;
  p.on('pageerror', e => bad.push('error: ' + e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (['error', 'warning'].includes(m.type())) bad.push(m.text()); });
  if (out) fs.mkdirSync(out, { recursive: true });
  const shot = async name => { if (out) await p.screenshot({ path: path.join(out, `cargo-${kind}-${String(++n).padStart(2, '0')}-${name}.png`) }); };
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad.push(what); };
  const press = s => p.locator(s).first().click({ timeout: 5000 }), get = (f, x) => p.evaluate(f, x), wait = ms => p.waitForTimeout(ms);
  const wide = () => get(() => { const o = []; if (document.documentElement.scrollWidth > innerWidth) o.push('page'); for (const s of ['#dock', '#page', '#top']) { const e = document.querySelector(s); if (e && !e.hidden && e.scrollWidth > e.clientWidth + 1) o.push(s); } return o.join(); });
  await p.addInitScript(() => { if (!localStorage.getItem('airline-manager-prefs')) localStorage.setItem('airline-manager-prefs', '{"ask":false}'); });   // no pop-up questions in the middle of a check
  await p.goto('file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/')); await wait(1200);
  await get(s => { begin(Sim.load(s)); game.speed = 0; game.moments.length = 0; game.dirty = true; }, save); await wait(1500);
  if (await p.locator('#dock').isVisible()) await press('#dock [data-do=undock]');
  // Straight from the menus to the map
  await press('#nav [data-v=routes]'); await wait(700); await shot('routes'); check(await p.locator('.ticket + .pin').count() === 8 && !(await wide()), 'every ticket has a map button ' + await wide());
  check(await p.locator('.tw2').count() >= 1 && await p.locator('.chips [data-v=swap]').count() === 1, 'routes that would earn more the other way are marked');
  await press('.ticket + .pin'); await wait(1100); check(await get(() => game.page === 'map' && game.sel.kind === 'route'), 'it opens the map with that route chosen'); await shot('route-on-map');
  await press('#dock [data-do=undock]'); await press('#nav [data-v=fleet]'); await wait(600); await shot('fleet'); check(await p.locator('.bay + .pin').count() === 9, 'every aircraft has a map button');
  const flying = await get(() => game.S.planes.find(q => Sim.where(game.S, q).a).id); await press(`.bay + .pin[data-id="${flying}"]`); await wait(1100); check(await get(() => game.page === 'map' && game.sel.kind === 'plane') && await get(() => game.sel.id) === flying, 'it finds the aircraft in the air'); await shot('plane-on-map');
  const idle = await get(() => game.S.planes.find(q => !q.rot.length).id); await press('#dock [data-do=undock]'); await press('#nav [data-v=fleet]'); await press('#page [data-do=cards][data-v=list]'); await wait(300); await shot('fleet-list'); check(!(await wide()), 'the list fits ' + await wide());
  // owned and leased aircraft
  const rows = () => p.locator('table.fleet tbody tr').count(), held = v => press(`#page [data-do=held][data-v=${v}]`).then(() => wait(200)); await held('owned'); check(/don't own any/.test(await p.locator('#page .empty').innerText()), 'with nothing owned it says so'); await press('#page .empty [data-do=held]'); await wait(200); check(await rows() === 9, 'and one press shows all again');
  await get(() => { game.S.cash += 1e9; for (const q of game.S.planes.slice(0, 2)) { const r = Sim.buyout(game.S, q.id); if (!r.ok) throw Error(r.why); } game.dirty = true; }); await held('owned'); check(await rows() === 2 && /Worth/.test(await p.locator('.told').innerText()), 'the owned filter lists the two you bought'); await shot('fleet-owned');
  await held('lease'); check(await rows() === 7 && /a week/.test(await p.locator('.told').innerText()), 'the leased filter lists the other seven'); await press('#page [data-do=cards][data-v=cards]'); await wait(200); check(await p.locator('.bays .bay').count() === 7, 'the choice stays when you switch to bays');
  await press('#page [data-do=bay][data-v=idle]'); await wait(200); check(await p.locator('.bays .bay').count() === await get(() => game.S.planes.filter(q => q.own === 'lease' && !q.rot.length && !q.check).length), 'it combines with the other filters'); await get(() => { act.held({ v: 'all', all: 1 }); act.cards({ v: 'list' }); game.dirty = true; }); await wait(300);
  await press(`table.fleet .pin[data-id="${idle}"]`); await wait(1100); check(await get(() => game.sel.id) === idle, 'and one parked at an airport'); await shot('parked');
  await press('#dock [data-do=undock]'); await press('#nav [data-v=routes]'); await wait(300); await shot('routes-list'); await press('table.routes .pin'); await wait(300); check(await get(() => game.page === 'map' && game.sel.kind === 'route'), 'the route list has them too'); await press('#dock [data-do=undock]');
  // A rush makes the seats come out
  const r = await get(() => Sim.findRoute(game.S, 'HKG', 'CGN').id), P0 = await get(id => Sim.forecast(game.S, Sim.routeById(game.S, id), Sim.assignsOf(game.S, id)).profit, r);
  await get(id => { act.route({ id }); drawAll(); }, r); await wait(1100); check(await p.locator('#dock .note.cargo').count() === 1 && await p.locator('#dock .swap').count() === 1, 'a rush city says what cargo pays and offers a switch'); await shot('switch');
  await press('#dock [data-do=switchroute]'); await wait(400); const P1 = await get(id => Sim.forecast(game.S, Sim.routeById(game.S, id), Sim.assignsOf(game.S, id)).profit, r);
  check(await get(id => Sim.planesOn(game.S, id)[0].p.cfg.box === true, r) && P1 > P0, `switching to cargo raises the forecast (${Math.round(P0 / 1e3)}K to ${Math.round(P1 / 1e3)}K)`); check(await p.locator('#dock .swap').count() === 0, 'and the offer goes away'); await shot('switched');
  await get(() => { for (let i = 0; i < 24 * 5; i++) Sim.step(game.S, 1); game.dirty = true; }); const box = await get(id => Sim.planesOn(game.S, id)[0].p.id, r); await get(id => { act.plane({ id }); drawAll(); }, box); await wait(300); await p.locator('#dock [data-do=swapcabin]').scrollIntoViewIfNeeded(); await shot('cabin');
  await press('#dock [data-do=swapcabin]'); await wait(200); check(await get(id => !Sim.planeById(game.S, id).cfg.box, box), 'the seats go back in as they were'); await press('#dock [data-do=undock]');
  // Planning
  await get(() => { game.S.events[0].until = 1e9; act.city({ id: 'KIX' }); drawAll(); }); await wait(900); check(await p.locator('#dock .vs').count() === 2, 'a city compares passengers and cargo'); await p.locator('#dock .versus').scrollIntoViewIfNeeded(); await shot('city');
  await press('#dock .vs.cargo'); await wait(900); check(await get(() => game.plan.carry === 'cargo' && Sim.mainDeck(Sim.TYPE[game.plan.type], game.plan.cfg)), 'choosing cargo plans a cargo aircraft'); await shot('plan-cargo'); check(!(await wide()), 'the planner fits ' + await wide());
  await press('#dock .vs.pax'); await wait(300); check(await get(() => !Sim.mainDeck(Sim.TYPE[game.plan.type], game.plan.cfg)), 'and passengers a passenger one');
  await press('#dock .vs.cargo'); await press('#dock [data-do=plango]'); await wait(600); check(await get(() => { const q = Sim.findRoute(game.S, 'HKG', 'KIX'); return q && Sim.planesOn(game.S, q.id).length === 1; }), 'the cargo route opens'); await press('#dock [data-do=undock]');
  // The map, the market and ideas
  await press('.go'); await wait(900); check(await p.locator('#dock .giftic.box').count() >= 1, 'ideas list the cargo rushes'); await shot('ideas'); await press('#dock [data-do=carry][data-v=cargo]'); await wait(300); check(await p.locator('#dock .ideas .side.cargo').count() >= 3 && await p.locator('#dock .ideas .side.pax').count() === 0, 'and can show cargo only'); await press('#dock [data-do=undock]');
  await press('#tools [data-do=pays]'); await wait(1500); check(await get(() => GameMap.opt.pays.size > 900) && await p.locator('#legend').isVisible(), 'the map shows which side pays, city by city'); await shot('layer');
  await get(() => GameMap.focus('FRA', 3.2, 1)); await wait(500); await shot('layer-europe'); await press('#tools [data-do=globe]'); await wait(900); await shot('layer-flat'); await press('#tools [data-do=globe]'); await press('#tools [data-do=pays]'); await wait(300); check(await p.locator('#legend').isHidden(), 'and switches off again'); await get(() => GameMap.focus('FRA', 3.2, 1)); await wait(500); await shot('cities');
  await press('#nav [data-v=money]'); await wait(500); await p.locator('.mkt').scrollIntoViewIfNeeded(); check(await p.locator('.l2').count() === 2 && !(await wide()), 'the bank charts both markets ' + await wide()); await shot('bank');
  // Aircraft that suit this airline
  await press('#nav [data-v=shop]'); await wait(400); const all = await p.locator('.craft').count(); await press('.idl'); await wait(700); const few = await p.locator('.craft').count();
  check(all === 90 && few >= 3 && few < 45 && !(await wide()), `the ideal filter narrows ${all} aircraft to ${few} ` + await wide()); await shot('ideal');
  check(await get(() => { const l = shopList(), I = idealFor(game.S).list; return I.every(o => o.full > 0 && o.pay <= game.S.cash) && l[0] === I.slice().sort((a, b) => b.full - a.full)[0].type && game.pick === l[0].id; }), 'all pay their way, the best one first and on the turntable');
  await p.locator('[data-ch=idealsort]').selectOption('cheap'); await wait(200); check(await get(() => { const I = idealFor(game.S).list; return shopList()[0] === I.slice().sort((a, b) => a.pay - b.pay)[0].type; }), 'they can be sorted by what you pay today'); await p.locator('[data-ch=idealsort]').selectOption('profit');
  await p.locator('[data-ch=idealat]').selectOption('HKG-SIN'); await wait(400); check(await get(() => idealFor(game.S).to === 'SIN' && shopList().length >= 1) && /Singapore/.test(await p.locator('.buyrow').textContent()), 'or picked for one route'); await shot('ideal-route');
  await p.locator('[data-ch=idealat]').selectOption('HKG'); await wait(300); const want = await get(() => game.pick); await press('.buyrow [data-do=plan]'); await wait(900); check(await get(() => game.plan.how === 'lease' && game.plan.type) === want, 'and planned straight away'); await shot('ideal-plan');
  const n0 = await get(() => game.S.planes.length); await press('#dock [data-do=plango]'); await wait(400); check(await get(() => game.S.planes.length) === n0 + 1, 'which leases it'); await press('#dock [data-do=undock]');
  // Your own fleet, best fit first
  await get(() => { Sim.acquire(game.S, { type: 'at72', cfg: Sim.defaultCfg(Sim.TYPE.at72), how: 'lease', base: 'HKG' }); act.plan({ a: 'HKG', b: 'TPE' }); drawAll(); }); await wait(900); check(await get(() => { const f = fleetFit(game.S, 'HKG', 'TPE'); return game.plan.how === 'fleet' && f.length >= 2 && f.every((o, i) => !i || o.gain <= f[i - 1].gain) && game.plan.plane === f[0].p.id; }), 'the planner puts your best idle aircraft first'); await shot('own-fleet');
  // a long list stays open, and in place, when you open an aircraft from it
  await get(() => { select(null, true); const S = game.S; S.cash += 1e9; const r = Sim.acquire(S, { type: 'a20n', cfg: Sim.defaultCfg(Sim.TYPE.a20n), how: 'lease', base: 'HKG', n: 40 }); if (!r.ok) throw Error(r.why); act.page({ v: 'fleet' }); act.held({ v: 'all', all: 1 }); act.cards({ v: 'cards' }); drawAll(); }); await wait(300);
  await wait(400); await get(() => { ui.speed = 0; ui.moments.length = 0; const g = $('#page'); drawAll(); g.scrollTop = 1e6; }); await wait(300); check(await get(() => { const q = document.querySelector('#page [data-do=more]').getBoundingClientRect(), t = [...$('#toasts').children].map(e => e.getBoundingClientRect()).filter(r => r.height); return t.length > 0 && t.every(r => q.bottom <= r.top || q.top >= r.bottom || q.right <= r.left || q.left >= r.right); }), 'a message does not cover the last button');
  const every = await get(() => game.S.planes.length), long = '.bays .bay', first = await p.locator(long).count(); await press('#page [data-do=more][data-v=bays]'); await wait(200); check(first === 30 && await p.locator(long).count() === every, 'the hangar can show every aircraft');
  const far = p.locator(long).nth(36), top = () => far.evaluate(e => Math.round(e.getBoundingClientRect().top)); await get(() => { game.toasts = []; drawToasts(); }); await far.scrollIntoViewIfNeeded(); await wait(200); const was = await top(); const spot = await far.boundingBox(); await p.mouse.click(spot.x + 90, spot.y + 20); await wait(600); await shot('long-list');
  check(await p.locator(long).count() === every && await get(() => game.sel.kind) === 'plane', 'the list stays open when you open one'); check(Math.abs(await top() - was) < 12, `and it stays where it was (${was}, ${await top()})`);
  await press('#dock [data-do=undock]'); await wait(500); check(await p.locator(long).count() === every && Math.abs(await top() - was) < 12, 'also when you close the panel'); await press('#page [data-do=more][data-v=bays]'); await wait(200); check(await p.locator(long).count() === 30, 'and you can fold it up again');
  await b.close(); if (bad.length) { console.log('\nProblems:\n' + [...new Set(bad)].join('\n')); process.exit(1); } console.log('\nAll good.');
})().catch(e => { console.error(e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
