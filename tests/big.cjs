// Opens a save in a browser and measures how smoothly a large airline runs.
//   node tests/big.cjs <save file> [screenshot folder]      (make a save with tests/bot.cjs)
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const save = fs.readFileSync(process.argv[2], 'utf8'), out = process.argv[3];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 860 } }), bad = [];
  p.on('pageerror', e => bad.push(e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (m.type() === 'error') bad.push(m.text()); });
  const url = 'file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/');
  await p.goto(url); await p.evaluate(s => { window.removeEventListener('pagehide', store); game.S = null; localStorage.setItem('airline-manager-save', s); }, save); await p.goto(url + '?2'); await p.waitForTimeout(500); await p.click('[data-do=resume]'); await p.waitForTimeout(1600);
  const shot = async n => { if (out) await p.screenshot({ path: path.join(out, `big-${n}.png`) }); };
  const S = await p.evaluate(() => ({ planes: game.S.planes.length, routes: game.S.routes.length })); console.log(JSON.stringify(S));
  const run = ms => p.evaluate(ms => new Promise(done => { const t = []; let last = performance.now(); const end = last + ms; const f = n => { t.push(n - last); last = n; n < end ? requestAnimationFrame(f) : done((t.sort((a, b) => a - b), { frames: t.length, median: Math.round(t[t.length >> 1]), p95: Math.round(t[Math.floor(t.length * 0.95)]), worst: Math.round(t[t.length - 1]) })); }; requestAnimationFrame(f); }), ms);
  await shot('map');
  for (const [v, n] of [[1, 'normal'], [2, 'fast'], [3, 'max']]) { await p.evaluate(v => act.speed({ v }), v); console.log(n, JSON.stringify(await run(3000))); }
  await p.evaluate(() => act.speed({ v: 0 })); await p.waitForTimeout(300); await shot('map-later');
  for (const v of ['routes', 'fleet', 'shop', 'hubs', 'permits', 'money', 'company', 'world']) { const ms = await p.evaluate(v => { const t = performance.now(); act.page({ v }); drawAll(); return Math.round(performance.now() - t); }, v); await p.waitForTimeout(260); console.log(v, ms, 'ms'); await shot(v); }
  await p.evaluate(() => { act.page({ v: 'fleet' }); act.speed({ v: 3 }); }); console.log('fleet page at max', JSON.stringify(await run(3000)));
  await b.close(); if (bad.length) { console.log('Problems:\n' + [...new Set(bad)].join('\n')); process.exit(1); }
})();
