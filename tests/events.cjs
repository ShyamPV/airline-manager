// World events, decisions, challenges and medals in the browser.
//   node tests/events.cjs [desktop|phone] [screenshot folder]
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), Sim = require('../js/sim.js');
const phone = process.argv[2] === 'phone', kind = phone ? 'phone' : 'desktop', out = process.argv[3];

const S = Sim.newGame({ name: 'Harbour Air Lines', code: 'HB', livery: { p: '#0b5563', a: '#ff9a3d' }, home: 'HKG', diff: 'easy', seed: 4 });
S.cash = 9e8; S.hubs.HKG.gates = 5; S.rights = Sim.permits.everything(); Sim.dirty(S);
for (const [c, type] of [['TPE', 'a20n'], ['OKA', 'a20n'], ['HND', 'a339'], ['SIN', 'a20n'], ['BKK', 'a20n'], ['SYD', 'b789'], ['PVG', 'a20n'], ['LHR', 'b789']]) {
  const r = Sim.openRoute(S, 'HKG', c).route, got = Sim.acquire(S, { type, cfg: Sim.defaultCfg(Sim.TYPE[type]), how: 'lease', base: 'HKG' }); Sim.assign(S, got.planes[0].id, r.id, 99); Sim.optimiseFares(S, r.id);
}
Sim.step(S, 24 * 24); S.world = []; S.events = []; S.eventAt = S.live.next = S.live.ask = S.live.merge = 1e9; S.ask = null; S.lvl = Math.max(S.lvl, 6); S.perkPts = 0;
const path1 = [[13, 141], [17, 134], [21, 127], [26, 124], [31, 128], [36, 137]];
Sim.live.begin(S, 'cyclone', { label: 'Typhoon Mina', path: path1, at: path1[0], km: 430, closed: true, cities: [], days: [8, 8], text: 'Typhoon Mina is on its way. Airports in its path will close as it passes.', end: 'Typhoon Mina has blown itself out.' });
Sim.live.begin(S, 'atc', { label: 'Controllers’ strike', place: 'Thailand', iso: 'TH', cancel: 0.38, late: 0.2, days: [9, 9], text: 'Air traffic controllers walk out in Thailand.', end: 'They are back at work.' });
Sim.live.begin(S, 'tour', { label: 'Travel boom', place: 'Europe', region: 'EU', pax: 1.22, days: [60, 60], text: 'Everybody wants to visit Europe this year.', end: 'It cools down.' });
for (const [id, label] of [['levy', 'Green levy'], ['parts', 'Parts shortage']]) Sim.live.begin(S, id, { label, place: 'Worldwide', all: true, fees: 1.1, days: [40, 40], text: label, end: label });
Sim.step(S, 24 * 3.2);

(async () => {
  const b = await chromium.launch(), c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 860 } }), p = await c.newPage(), bad = [];
  p.on('pageerror', e => bad.push('error: ' + e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (['error', 'warning'].includes(m.type())) bad.push(m.type() + ': ' + m.text()); });
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad.push(what); }, press = s => p.locator(s).first().click({ timeout: 4000 }), get = (f, x) => p.evaluate(f, x), wait = ms => p.waitForTimeout(ms);
  if (out) fs.mkdirSync(out, { recursive: true }); let n = 0; const shot = async name => { if (out) await p.screenshot({ path: path.join(out, `events-${kind}-${String(++n).padStart(2, '0')}-${name}.png`) }); };
  const wide = () => get(() => { const o = []; if (document.documentElement.scrollWidth > innerWidth) o.push('page'); for (const s of ['#dock', '#page', '#top', '#quests', '#dlg']) { const e = document.querySelector(s); if (e && !e.hidden && e.scrollWidth > e.clientWidth + 1) o.push(s); } return o.join(); });
  await p.addInitScript(s => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('airline-manager-save', s); } }, Sim.save(S));
  await p.goto('file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/')); await wait(500); await press('[data-do=resume]'); await wait(1300);

  // events on the map
  await shot('map'); check(await p.locator('.ev:not(.all)').count() === (phone ? 3 : 4) && await p.locator('.ev.all').count() === 1, 'the map lists what is going on and says how much more there is');
  await press('.ev.all'); await wait(200); check(await p.locator('.ev:not(.all)').count() === 5, 'the list opens to show everything'); await press('.ev.all'); await wait(150);
  if (!phone) check(await get(() => { const a = document.querySelector('.happen').getBoundingClientRect(), t = document.querySelector('#tools').getBoundingClientRect(); return a.bottom < t.top; }), 'the list stays clear of the map buttons');
  await press('.ev'); await wait(1200); const dock = p.locator('#dock'); await shot('storm'); check(/Typhoon Mina/.test(await dock.innerText()) && /closed now|closes/.test(await dock.innerText()) && /Okinawa|Taipei/.test(await dock.innerText()), 'a storm says which of your cities it closes and when'); check(!(await wide()), 'the event panel fits ' + await wide());
  await press('#dock .list .link[data-do=city]'); await wait(300); check(/Typhoon Mina\. \S+ (is closed|closes) .*reopens/.test(await dock.innerText()) && await p.locator('#dock .note[data-do=event]').count() >= 1, 'the city’s own panel mentions the storm');
  await get(() => { const r = game.S.routes.find(q => q.b === 'BKK'); act.route({ id: r.id }); drawAll(); }); await wait(300); check(/Controllers’ strike/.test(await dock.innerText()) && /38% of flights are cancelled/.test(await dock.innerText()), 'a route shows the strike that hits it'); await press('#dock .note[data-id]'); await wait(300); check(/What it does/.test(await dock.innerText()), 'and the note opens the event');
  await get(() => { act.event({ id: game.S.world.find(e => e.id === 'tour').n }); drawAll(); }); await wait(300); check(/22% more passengers/.test(await dock.innerText()) && /London/.test(await dock.innerText()), 'good news says what to gain'); await press('#dock .x'); await wait(300);

  // a decision
  const ask = k => get(k => { const S = game.S, d = Sim.live.ASKS[k].can(S); if (!d) throw Error('cannot ask ' + k); S.ask = { id: ++S.nextId, kind: k, d, until: S.t + 168 }; Sim.onAsk(S.ask); }, k);
  await ask('sponsor'); await wait(500); check(await p.locator('#dlg[open] .choices button').count() === 3, 'a decision opens by itself'); await shot('decision'); check(!(await wide()), 'the question fits ' + await wide());
  const t0 = await get(() => { game.speed = 3; return game.S.t; }); await wait(500); check(await get(() => game.S.t) === t0, 'time stands still while you decide'); await get(() => { game.speed = 0; });
  await p.keyboard.press('Escape'); await wait(300); check(await p.locator('#dlg[open]').count() === 0 && await p.locator('.askcard').count() === 1, 'you can put it off, and it waits on the map'); await press('.askcard'); await wait(300);
  const cash = await get(() => game.S.cash), cost = await get(() => Sim.question(game.S).opts[0].cost); await press('.choices button'); await wait(300); check(Math.abs(cash - cost - await get(() => game.S.cash)) < 1 && await p.locator('.askcard').count() === 0, 'choosing pays the price and settles it'); check(await get(() => [...document.querySelectorAll('.toast')].some(t => /knows your name/.test(t.textContent))), 'you hear how it went');
  await get(() => { game.keep = game.S.cash; game.S.cash = 1000; }); await ask('viral'); await wait(400); check(await p.locator('.choices button:disabled').count() === 2 && /Not enough cash/.test(await p.locator('#dlg').innerText()), 'choices you can’t pay for are switched off'); await press('.choices button:not(:disabled)'); await get(() => { game.S.cash = game.keep; }); await wait(300);
  await ask('charter'); await wait(400); await press('.choices button'); await get(() => Sim.step(game.S, 40)); const away = await get(() => (game.S.planes.find(q => q.check && q.check.kind === 'charter') || {}).id); await get(id => { act.plane({ id }); drawAll(); }, away); await wait(200); check(/Out on charter until/.test(await dock.innerText()), 'a chartered aircraft says where it is'); await get(() => { act.undock(); drawAll(); });
  await get(() => { game.prefs.ask = false; }); await ask('sick'); await wait(400); check(await p.locator('#dlg[open]').count() === 0 && await get(() => { drawAll(); return !!document.querySelector('.askcard'); }), 'with the setting off, questions wait quietly'); await get(() => { game.prefs.ask = true; Sim.answer(game.S, 1); drawAll(); });

  // challenges
  await press('#nav [data-v=journal]'); await wait(500); await get(() => { act.tab({ v: 'missions' }); drawAll(); }); await wait(200); check(await p.locator('.offers li').count() === 3, 'three challenges are on offer'); await p.locator('.offers').scrollIntoViewIfNeeded(); await shot('offers');
  await press('.offers .btn'); await wait(400); check(await p.locator('.trialcard .track em').count() === 3, 'a started challenge shows its three stars'); await get(() => { const z = game.S.trial; z.have = z.tiers[0]; z.got = 1; drawAll(); }); await wait(200); await p.locator('.trialcard').scrollIntoViewIfNeeded(); await shot('challenge'); check(!(await wide()), 'the challenge fits ' + await wide());
  await press('.trialcard [data-do=endtrial]'); await wait(300); check(/You take bronze/.test(await p.locator('#dlg').innerText()), 'stopping early says what you get'); await press('#dlg [data-do=yes]'); await wait(300); check(await get(() => !game.S.trial && game.S.stats.stars === 1) && await p.locator('.starlist li').count() === 1, 'and the star is yours');

  // medals
  await press('.sh [data-do=tab][data-v=medals]'); await wait(400); check(await p.locator('.medals li').count() === 12 && await p.locator('.medals .meter').count() >= 6, 'medals open on the closest ones, with progress'); await shot('medals');
  await press('[data-do=medalview][data-v=all]'); await wait(300); check(await p.locator('.medals li').count() === await get(() => Sim.medals(game.S).length) && await p.locator('.medalset').count() === 10, 'every medal is there, in groups'); check(!(await wide()), 'the medals fit ' + await wide()); await press('[data-do=medalview][data-v=got]'); await wait(300); check(await p.locator('.medals li:not(.got)').count() === 0 && await p.locator('.medals .got').count() === await get(() => game.S.done.length), 'and the earned ones have their own view');
  await press('#nav [data-v=company]'); await wait(400); check(/Weather desk/.test(await p.locator('#page').innerText()) && /Flagship terminal/.test(await p.locator('#page').innerText()) && !(await wide()), 'headquarters offers the new projects ' + await wide()); await shot('hq');

  // it survives a reload, and a busy fortnight at full speed
  await get(() => store()); await p.reload(); await wait(500); await press('[data-do=resume]'); await wait(700); check(await get(() => game.S.world.length >= 3 && game.S.stats.stars === 1), 'events and stars are saved');
  await get(() => { game.S.live.next = game.S.t; game.S.live.ask = game.S.t; game.speed = 3; }); for (let i = 0; i < 12; i++) { await wait(500); if (await p.locator('#dlg[open] .choices').count()) await p.locator('.choices button:not(:disabled)').last().click(); } check(await get(() => game.S.stats.asks >= 5 || game.S.ask !== undefined) && await get(() => Number.isFinite(game.S.cash)), 'two weeks at full speed run smoothly'); await shot('later');
  console.log(bad.length ? `${bad.length} problems\n${bad.join('\n')}` : 'all good'); await b.close(); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
