// Plays the game in a real browser: found an airline, plan a route, lease, fly, collect rewards, open every scene.
//   node tests/play.cjs [desktop|phone] [screenshot folder]
// Needs Playwright. Set PLAYWRIGHT to its folder if it isn't installed here.
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const kind = process.argv[2] || 'desktop', out = process.argv[3];
const phone = kind === 'phone';
(async () => {
  const b = await chromium.launch(), c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 860 } });
  const p = await c.newPage(), bad = [], net = [];
  p.on('pageerror', e => bad.push('error: ' + e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (['error', 'warning'].includes(m.type())) bad.push(m.type() + ': ' + m.text()); });
  p.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) net.push(r.url()); });
  if (out) fs.mkdirSync(out, { recursive: true });
  let n = 0; const shot = async name => { if (out) await p.screenshot({ path: path.join(out, `${kind}-${String(++n).padStart(2, '0')}-${name}.png`) }); };
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad.push(what); };
  const press = s => p.locator(s).first().click({ timeout: 5000 });
  const wide = () => p.evaluate(() => { const o = []; if (document.documentElement.scrollWidth > innerWidth) o.push('page'); for (const s of ['#dock', '#page', '#top', '#setup']) { const e = document.querySelector(s); if (e && !e.hidden && e.scrollWidth > e.clientWidth + 1) o.push(s); } return o.join(); });
  await p.addInitScript(() => { if (!localStorage.getItem('airline-manager-prefs')) localStorage.setItem('airline-manager-prefs', '{"ask":false}'); });   // no pop-up questions in the middle of a check
  await p.goto('file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/')); await p.waitForTimeout(1500);
  await shot('title'); check(!(await wide()), 'the title screen fits the window ' + await wide());
  await press('#setup [data-do=step][data-v=paint]'); await p.waitForTimeout(500); await p.fill('[data-in=name]', 'Harbour Air Lines'); await press('[data-do=colour] >> nth=0'); await shot('paint'); check(!(await wide()), 'the paint shop fits ' + await wide());
  await press('#setup footer [data-v=home]'); await p.fill('#setup #q', 'auckland'); await press('[data-do=findcity]'); await p.waitForTimeout(900); await shot('home'); check(await p.locator('.homecard h2').textContent() === 'Auckland', 'a home city can be found by name');
  await press('#setup footer [data-v=money]'); await p.waitForTimeout(200); await press('[data-do=start]'); await p.waitForTimeout(1800);
  await shot('start'); check(/Where next/.test(await p.locator('#dock h2').first().textContent()) && await p.locator('#dock .ideas button').count() >= 5, 'the game opens with ideas for a first route');
  await press('#dock [data-do=undock]'); await p.fill('#q', 'christchurch'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await shot('city');
  await press('#dock [data-do=plan]'); await p.waitForTimeout(1100); await shot('plan'); check(!(await wide()), 'planner fits ' + await wide());
  const before = await p.evaluate(() => game.S.cash); await press('[data-do=plango]'); await p.waitForTimeout(900);
  const S1 = await p.evaluate(() => ({ r: game.S.routes.length, n: game.S.planes.length, cash: game.S.cash, trips: game.S.planes[0] && game.S.planes[0].rot[0].n, medal: game.S.done.includes('first') || game.S.done.length > 0 }));
  check(S1.r === 1 && S1.n === 1 && S1.trips > 0 && S1.cash < before, 'opening a route leases an aircraft and schedules it'); check(S1.medal, 'and earns the first medal straight away'); await shot('route');
  await press('.speed [data-v="2"]'); await p.waitForTimeout(1500); await shot('flying');
  await press('.speed [data-v="3"]'); await p.waitForTimeout(2500);
  await p.evaluate(() => { for (let i = 0; i < 24 * 28; i++) Sim.step(game.S, 1); game.dirty = true; }); await p.waitForTimeout(500);
  check(await p.evaluate(() => game.S.hist.length >= 3 && game.S.stats.pax > 1000 && game.S.lvl > 1), 'passengers fly, the books close and the airline levels up');
  await press('.speed [data-v="0"]'); if (await p.locator('#dock').isVisible()) await press('#dock [data-do=undock]');
  // Rewards: finish a contract, collect it, then spend a perk
  await p.evaluate(() => { const S = game.S, z = S.quests[0]; if (z) { z.have = z.need; z.done = true; } game.moments.length = 0; game.dirty = true; }); await p.waitForTimeout(400); await shot('contract');
  const c0 = await p.evaluate(() => game.S.cash); await press('#quests [data-do=claim]'); await p.waitForTimeout(300); check(await p.evaluate(() => game.S.cash) > c0, 'a finished contract pays out'); await shot('coins');
  const k0 = await p.evaluate(() => game.S.perkPts); await press('#top .crest'); await p.waitForTimeout(400); if (!await p.locator('#dlg .perk').count()) await press('[data-do=perks]'); await p.waitForTimeout(600); await shot('perks'); check(await p.locator('#dlg .perk').count() === 3, 'three perks to choose from');
  await press('#dlg .perk'); await p.waitForTimeout(300); check(await p.evaluate(() => game.S.perkPts) === k0 - 1, 'choosing a perk spends the point'); await p.evaluate(() => { closeDialog(); game.moments.length = 0; });
  for (const v of ['routes', 'fleet', 'shop', 'hubs', 'permits', 'money', 'company', 'world', 'journal']) { await press(`#nav [data-v=${v}]`); await p.waitForTimeout(450); await shot(v); const w = await wide(); check(await p.locator('#page h1').count() === 1 && !w, `${v} scene opens and fits ${w}`); }
  for (const t of ['medals', 'album', 'passport', 'news']) { await press(`#page [data-do=tab][data-v=${t}]`); await p.waitForTimeout(200); await shot(t); const w = await wide(); check(!w, `${t} fits ${w}`); }
  await press('#nav [data-v=fleet]'); await press('.bay'); await p.waitForTimeout(450); await shot('plane'); await press('#dock [data-do=refit]'); await p.waitForTimeout(300); await shot('refit'); await press('#dlg [data-do=close]'); await press('#dock [data-do=undock]');
  await press('#nav [data-v=shop]'); await p.waitForTimeout(300); await press('.craft[data-id=b789]'); await p.waitForTimeout(450); check(/787-9/.test(await p.locator('.plate h2').textContent()), 'picking an aircraft rolls it onto the turntable'); await press('.stage .next'); await p.waitForTimeout(300); check(!/787-9/.test(await p.locator('.plate h2').textContent()), 'and the arrows turn to the next one'); await shot('type');
  await press('.go'); await p.waitForTimeout(300); check(await p.locator('#page').isHidden(), 'the big button returns to the world');
  if (await p.locator('#dock').isVisible()) await press('#dock [data-do=undock]');
  await press('[data-do=settings]'); await p.waitForTimeout(300); await shot('settings'); await press('#dlg [data-do=close]');
  await press('#tools [data-do=globe]'); await p.waitForTimeout(1300); await shot('flat'); await press('#tools [data-do=globe]');
  await p.evaluate(() => dispatchEvent(new Event('pagehide'))); const cash = await p.evaluate(() => Math.round(game.S.cash));
  await p.reload(); await p.waitForTimeout(900); await shot('continue'); await press('[data-do=resume]'); await p.waitForTimeout(300); check(await p.evaluate(() => game.S && Math.round(game.S.cash)) === cash, 'the airline is still there after a reload');
  check(!net.length, 'nothing is loaded from the network ' + net.join(' ')); await b.close();
  if (bad.length) { console.log('\nProblems:\n' + [...new Set(bad)].join('\n')); process.exit(1); } console.log('\nAll good.');
})().catch(e => { console.error(e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
