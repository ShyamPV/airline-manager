// Checks the hours an aircraft has left, and the new destinations that fill them, in the browser.
//   node tests/fleet.cjs [desktop|phone] [screenshot folder]
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), Sim = require('../js/sim.js');
const phone = process.argv[2] === 'phone', kind = phone ? 'phone' : 'desktop', out = process.argv[3];

// A domestic airline with one full aircraft, one half empty and one idle, and an open world for the rest
const S = Sim.newGame({ name: 'Kea Air', code: 'KE', livery: { p: '#1f6f54', a: '#ffd23f' }, home: 'AKL', diff: 'normal', seed: 9 });
S.cash = 9e8; S.hubs.AKL.gates = 4; S.rights = Sim.permits.everything(); Sim.dirty(S);
for (const [c, type, n] of [['SYD', 'a20n', 99], ['WLG', 'a20n', 14], ['CHC', 'at72', 99], ['SIN', 'b789', 99]]) { const r = Sim.openRoute(S, 'AKL', c).route, got = Sim.acquire(S, { type, cfg: Sim.defaultCfg(Sim.TYPE[type]), how: 'lease', base: 'AKL' }); Sim.assign(S, got.planes[0].id, r.id, n); Sim.optimiseFares(S, r.id); }
Sim.acquire(S, { type: 'a21x', cfg: Sim.defaultCfg(Sim.TYPE.a21x), how: 'lease', base: 'AKL' });
for (let i = 0; i < 24 * 9; i++) Sim.step(S, 1);
S.events = []; S.world = []; Sim.dirty(S);
const save = Sim.save(S);

(async () => {
  const b = await chromium.launch(), c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 860 } });
  const p = await c.newPage(), bad = []; let n = 0;
  p.on('pageerror', e => bad.push('error: ' + e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (['error', 'warning'].includes(m.type())) bad.push(m.text()); });
  if (out) fs.mkdirSync(out, { recursive: true });
  const shot = async name => { if (out) await p.screenshot({ path: path.join(out, `fleet-${kind}-${String(++n).padStart(2, '0')}-${name}.png`) }); };
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad.push(what); };
  const press = s => p.locator(s).first().click({ timeout: 5000 }), get = (f, x) => p.evaluate(f, x), wait = ms => p.waitForTimeout(ms), text = s => p.locator(s).first().innerText();
  const wide = () => get(() => { const o = []; if (document.documentElement.scrollWidth > innerWidth) o.push('page'); for (const s of ['#dock', '#page', '#top']) { const e = document.querySelector(s); if (e && !e.hidden && e.scrollWidth > e.clientWidth + 1) o.push(s); } return o.join(); });
  p.setDefaultTimeout(6000); await p.addInitScript(() => localStorage.setItem('airline-manager-prefs', '{"ask":false}'));
  await p.goto('file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/')); await wait(1000);
  await get(s => { begin(Sim.load(s)); game.speed = 0; game.moments.length = 0; game.dirty = true; }, save); await wait(1000);
  if (await p.locator('#dock').isVisible()) await press('#dock [data-do=undock]');
  // Aircraft with time left
  await press('#nav [data-v=fleet]'); await wait(300); await press('#page [data-do=bay][data-v=spare]'); await wait(300);
  const half = await get(() => game.S.planes.find(q => q.rot.length && Sim.routeById(game.S, q.rot[0].r).b === 'WLG').id);
  check(await get(() => { const ids = [...document.querySelectorAll('.bays .tk')].map(e => +e.dataset.k), left = id => 140 - Sim.hoursUsed(game.S, Sim.planeById(game.S, id)); return ids.length > 0 && ids.every((id, i) => left(id) >= 8 && (!i || left(id) <= left(ids[i - 1]))); }) && +await p.locator('.bays .tk').first().getAttribute('data-k') === half, 'the hangar lists aircraft with spare hours, the emptiest first'); await shot('spare'); check(/hours free/.test(await text('.bays .say')) && /hours to fill/.test(await text('.told')), 'and says how many');
  await press(`.bay[data-id="${half}"]`); await wait(500); const left = await get(id => Math.floor(140 - Sim.hoursUsed(game.S, Sim.planeById(game.S, id))), half);
  check((await text('#dock')).includes(`Fill its ${left} spare hours`) && await p.locator('#dock .fills li').count() === 3, `its panel offers new cities for the ${left} hours left`); await p.locator('#dock .fills').scrollIntoViewIfNeeded(); await shot('panel'); check(!(await wide()), 'the panel fits ' + await wide());
  // On the map
  await press('#dock [data-do=fill]'); await wait(1300); await shot('map'); check(await get(id => game.page === 'map' && game.sel.kind === 'fill' && GameMap.opt.strict && GameMap.opt.open.size === Sim.spare(game.S, Sim.planeById(game.S, id)).cities.size && GameMap.opt.range.code === 'AKL', half), 'the map lights only the cities that fit'); check(!(await wide()), 'the list fits ' + await wide());
  await press('#dock [data-do=fillby][data-v=hours]'); await wait(200); check(await get(() => { const h = [...document.querySelectorAll('#dock .fits small')].map(e => parseInt(e.textContent)); return h.length > 3 && h.every((v, i) => !i || v <= h[i - 1]); }), 'they can be sorted by the hours they fill');
  await get(() => { GameMap.on.click({ city: 'LHR' }); drawAll(); }); check(await get(() => game.sel.kind) === 'fill' && /Range is/.test(await text('#toasts')), 'a city too far away says why and keeps your place');
  await get(() => { game.toasts = []; drawToasts(); GameMap.on.click(null); drawAll(); }); check(await get(() => game.sel && game.sel.kind) === 'fill', 'so does a click on the sea');
  const to = await get(id => { const c = spareOf(game.S, Sim.planeById(game.S, id)).list[1].code; GameMap.on.click({ city: c }); drawAll(); return c; }, half); await wait(1200);
  check(await get(([id, c]) => game.sel.kind === 'plan' && game.plan.how === 'fleet' && game.plan.plane === id && game.plan.b === c, [half, to]) && !(await p.locator('#dock .versus').count()), 'a click on a bright city plans it with this aircraft'); check(/Its week with this route/.test(await text('#dock')), 'and shows how full the week gets'); await shot('plan'); check(!(await wide()), 'the plan fits ' + await wide());
  await get(id => { const c = spareOf(game.S, Sim.planeById(game.S, id)).list[0].code; GameMap.on.click({ city: c }); drawAll(); }, half); await wait(300); check(await get(id => game.plan.fill === id && game.plan.b === spareOf(game.S, Sim.planeById(game.S, id)).list[0].code, half), 'another click changes the city, not the aircraft');
  const was = await get(() => ({ r: game.S.routes.length, c: game.S.cash })), plan = await get(() => ({ n: game.plan.n, b: game.plan.b, said: parseInt([...document.querySelectorAll('#dock .line b')].find(e => / of 140/.test(e.textContent)).textContent) }));
  await press('#dock [data-do=plango]'); await wait(500); await shot('opened'); check(await get(([id, w, q]) => { const S = game.S, p = Sim.planeById(S, id), r = Sim.findRoute(S, 'AKL', q.b); return S.routes.length === w.r + 1 && p.rot.length === 2 && p.rot[1].r === r.id && p.rot[1].n === q.n && S.cash < w.c && Math.abs(Sim.hoursUsed(S, p) - q.said) < 1; }, [half, was, plan]), 'the route opens with the trips and hours it promised'); check(await get(id => game.sel.kind === 'plane' && game.sel.id === id, half), 'and you are back at the aircraft to fill the rest');
  // Backing out, an idle aircraft, and a full terminal
  await get(() => { game.speed = 0; game.moments.length = 0; const q = game.S.planes.find(q => !q.rot.length); act.plane({ id: q.id }); drawAll(); }); await wait(300); check(/Give it a route/.test(await text('#dock')) && await p.locator('#dock .fills li').count() === 3, 'an idle aircraft gets ideas for its first route'); const idle = await get(() => game.sel.id);
  await press('#dock .fills button'); await wait(900); await press('#dock [data-do=undock]'); await wait(200); check(await get(id => game.sel.kind === 'plane' && game.sel.id === id, idle), 'closing the plan goes back to the aircraft');
  await press('#dock .fills button'); await wait(500); await press('#dock [data-do=planother]'); await wait(200); check(await p.locator('#dock .versus').count() === 1 && await p.locator('#dock [data-do=planhow]').count() === 3, 'you can switch to any other aircraft'); await press('#dock [data-do=undock]');
  await get(id => { game.S.hubs.AKL.gates = 0; Sim.dirty(game.S); const r = game.S.planes[0].rot[0]; r.n = 5000; Sim.dirty(game.S); act.plane({ id }); drawAll(); }, idle); await wait(200); check(/no free departures/.test(await text('#dock')), 'a full terminal says so'); await press('#dock [data-do=terminal]'); await wait(300); check(await get(() => game.page) === 'hubs', 'and leads to the hub');
  await b.close(); if (bad.length) { console.log('\nProblems:\n' + [...new Set(bad)].join('\n')); process.exit(1); } console.log('\nAll good.');
})().catch(e => { console.error(e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
