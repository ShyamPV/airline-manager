// Starting a game, the heads-up display, contracts, the clock, saving, and everything that ties the page together.
const SAVE = 'airline-manager-save';
const SPEEDS = [0, 1, 3, 10];      // game hours per second
const NAV = [['routes', 'Routes'], ['fleet', 'Hangar'], ['shop', 'Showroom'], ['hubs', 'Hubs'], ['permits', 'Permits'], ['map', 'New route'], ['money', 'Bank'], ['company', 'HQ'], ['world', 'League'], ['journal', 'Awards']];

// ---------- the start screens ----------
const NAMES = ['Aotea Air', 'Meridian', 'Blue Heron', 'Longitude', 'Kestrel Airways', 'Halcyon', 'Tern & Tide', 'Morepork Air', 'Pohutukawa', 'Wayfarer', 'Southerly', 'Juniper Jet', 'Lodestar', 'Skylark', 'Compass Rose', 'Albatross Air'];
const codeOf = name => (name.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2) || 'AM').padEnd(2, (name.replace(/[^A-Za-z]/g, '')[1] || 'X')).toUpperCase();
function newDraft() { const l = CONTENT.LIVERIES[Math.floor(Math.random() * CONTENT.LIVERIES.length)], b = Object.keys(Art.BODIES), t = Object.keys(Art.TAILS); return { name: NAMES[Math.floor(Math.random() * NAMES.length)], home: 'AKL', diff: 'normal', livery: { p: l[0], a: l[1], body: b[Math.floor(Math.random() * b.length)], tail: t[Math.floor(Math.random() * t.length)] } }; }
const swatches = L => `<div class="sw" role="group" aria-label="Colours">${CONTENT.LIVERIES.map(l => `<button type="button" data-do="colour" data-p="${l[0]}" data-a="${l[1]}" aria-pressed="${l[0] === L.p && l[1] === L.a}" aria-label="${l[2]}" data-tip="${l[2]}"><i style="background:${l[0]}"></i><i style="background:${l[1]}"></i></button>`).join('')}</div><div class="own"><label>Main <input type="color" data-in="lp" value="${L.p}"></label><label>Accent <input type="color" data-in="la" value="${L.a}"></label></div>
  <div class="field"><span>Body</span><div class="chips">${Object.entries(Art.BODIES).map(([k, v]) => `<button type="button" data-do="body" data-v="${k}" aria-pressed="${L.body === k}">${v}</button>`).join('')}</div></div><div class="field"><span>Tail</span><div class="tails">${Object.entries(Art.TAILS).map(([k, v]) => `<button type="button" data-do="tail" data-v="${k}" aria-pressed="${L.tail === k}" aria-label="${v}" data-tip="${v}">${Art.tail({ ...L, tail: k })}</button>`).join('')}</div></div>`;
const DEMAND = [['Holiday', 'lei'], ['Business', 'biz'], ['Cargo', 'cargo']];
const STEPS = ['paint', 'home', 'money'];
const savedGame = () => { try { const t = localStorage.getItem(SAVE); return ui.back || (t ? ui.peek || (ui.peek = Sim.load(t)) : null); } catch (e) { return null; } };
function drawSetup() {
  const D = ui.draft, st = ui.step; $('#app').dataset.step = st; GameMap.opt.plain = st === 'title' || st === 'paint';
  if (st === 'title') {
    const S = savedGame();
    morph($('#setup'), `<div class="title"><h1><span>Airline</span> <span>Manager</span></h1><p>One hangar, one good idea, and the whole world to fly to.</p>
      <div class="menu">${S && !S.over ? `<button type="button" class="btn main big2" data-do="resume">${Art.tail(S.livery)}<span>Continue ${esc(S.name)}<small>Level ${S.lvl}, ${many(S.routes.length, 'route')}, ${money(S.cash)}</small></span></button>` : ''}${btn(S && !S.over ? 'New airline' : 'Start an airline', 'step', { v: 'paint' }, { cls: S && !S.over ? 'big2' : 'main big2', icon: 'plane' })}${btn('Load a backup', 'import', {}, { cls: 'text' })}</div></div>`);
  } else {
    const A = AP[D.home], base = CONTENT.RIVALS.filter(r => r.hub === D.home || r.hub2 === D.home).map(r => r.name), i = STEPS.indexOf(st);
    morph($('#setup'), `<div class="maker"><header><h1>${['Paint your airline', 'Choose your home', 'How will you start?'][i]}</h1><span class="dots" aria-label="Step ${i + 1} of 3">${STEPS.map((q, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</span></header><div class="body">${
      st === 'paint' ? `<label class="field"><span>Airline name</span><input type="text" data-in="name" maxlength="26" value="${esc(D.name)}" autocomplete="off" spellcheck="false"></label><div class="field"><span>Colours</span>${swatches(D.livery)}</div>`
      : st === 'home' ? `<p class="mute">Click a city on the globe, or search. Your first routes all start here.</p><div class="find">${searchBox()}</div><div class="card homecard"><h2>${esc(A.city)}</h2><p>${esc(A.country)}, ${D.home}</p><dl class="demand">${DEMAND.map(([n, k]) => `<div><dt>${n}</dt><dd>${blocks(A[k] / 10)}</dd></div>`).join('')}</dl><p class="mute">${num(A.pax, 1)} million passengers a year. ${base.length ? `${esc(base.join(' and '))} ${base.length > 1 ? 'are' : 'is'} based here too.` : 'No big rival is based here.'}</p></div>${startNote(D)}<div class="field"><span>Or try</span><div class="chips">${['AKL', 'SIN', 'LHR', 'JFK', 'DXB', 'NAN'].filter(c => AP[c]).map(c => `<button type="button" data-do="home" data-id="${c}" aria-pressed="${c === D.home}">${esc(city(c))}</button>`).join('')}</div></div>`
      : `<div class="diffs">${Object.values(Sim.DIFF).map((d, k) => `<button type="button" data-do="diff" data-v="${d.id}" aria-pressed="${D.diff === d.id}">${coin()}<span><b>${d.name}</b><strong>${money(d.cash).replace(/\.0+M/, 'M').replace(/\.0+B/, 'B')}</strong><small>${d.text}</small></span></button>`).join('')}</div>`}</div>
      <footer>${btn('Back', 'step', { v: i ? STEPS[i - 1] : 'title' }, { icon: 'arrow-left' })}${i < 2 ? btn('Next', 'step', { v: STEPS[i + 1] }, { cls: 'main', off: !D.name.trim() }) : btn('Start flying', 'start', {}, { cls: 'main', icon: 'plane', off: !D.name.trim() })}</footer></div>`);
  }
  morph($('#hero'), planePic(TYPE.a21n));
  const phone = innerWidth < 820; GameMap.setInset(st === 'title' || phone ? 0 : 470, phone ? innerHeight * 0.5 : st === 'title' ? innerHeight * 0.06 : 0);
}
act.step = d => {
  ui.step = d.v; if (d.v === 'home') { GameMap.opt.idle = false; GameMap.opt.sel = { city: ui.draft.home }; showStart(ui.draft.home); GameMap.focus(ui.draft.home, 1.5, 1100); } else { GameMap.opt.idle = true; GameMap.opt.sel = GameMap.opt.range = GameMap.opt.open = null; }
  if (d.v === 'title') GameMap.go(174, -8, 1, 1100); drawSetup(); const h = $('#setup'); h.scrollTop = 0; const f = $('#setup [data-in=name]'); if (d.v === 'paint' && f && innerWidth > 820) f.focus();
};
act.home = d => pickHome(d.id);
const redraft = () => { paint(ui.draft.livery); drawSetup(); };
act.colour = d => { Object.assign(liveryNow(), { p: d.p, a: d.a }); liveryChanged(); };
act.body = d => { liveryNow().body = d.v; liveryChanged(); }; act.tail = d => { liveryNow().tail = d.v; liveryChanged(); };
input.lp = v => { liveryNow().p = v; liveryChanged(); }; input.la = v => { liveryNow().a = v; liveryChanged(); };
const liveryNow = () => ui.S ? ui.repaint : ui.draft.livery;
const liveryChanged = () => ui.S ? drawLivery() : redraft();
input.name = v => { ui.draft.name = v; drawSetup(); };
act.diff = d => { ui.draft.diff = d.v; drawSetup(); };
act.livery = () => { ui.repaint = { ...ui.S.livery }; drawLivery(); };
function drawLivery() { const html = `<h2>Repaint the fleet</h2><div class="hang">${Art.plane(TYPE.a21n, ui.repaint, { name: ui.S.name })}</div>${swatches(ui.repaint)}<div class="row end">${btn('Cancel', 'close')}${btn('Repaint', 'repaint', {}, { cls: 'main', note: 'Free' })}</div>`; if ($('#dlg').open) morph($('#dlg'), html); else dialog(html, true); }
act.repaint = () => { ui.S.livery = ui.repaint; closeDialog(); paint(ui.S.livery); Fx.confetti(null, 90); Sound.stamp(); };

act.start = () => {
  const go = () => { const D = ui.draft; begin(Sim.newGame({ name: D.name.trim(), code: codeOf(D.name), livery: { ...D.livery }, home: D.home, diff: D.diff })); select({ kind: 'new' }); GameMap.focus(D.home, 1.5, 1600); store(); Sound.level(); Fx.confetti(null, 110); moment({ art: Art.tail(D.livery), title: `${D.name.trim()} is cleared for take-off`, sub: D.diff === 'free' ? `Level 1: ${Sim.rankOf(1)}` : `Domestic licence, ${upTo(Permits.reach(ui.S))}`, ms: 4200 }); };
  const S = savedGame(); if (S && !S.over) confirmBox('Replace your saved airline?', `Starting again overwrites ${esc(S.name)}. Save a backup from Settings first if you want to keep it.`, 'Start new', go, true); else go();
};
act.resume = () => { const S = savedGame(); if (S) begin(S); else toast('That save could not be opened.', 'no'); };
function begin(S) {
  ui.S = S; ui.back = ui.peek = null; ui.sel = null; ui.plan = null; ui.picks = null; ui.page = 'map'; ui.speed = 0; ui.last = 1; ui.cache = {}; ui.toasts = []; ui.moments = []; ui.shown = S.cash; ui.seen = S.news.length ? S.news[0].id : 0; ui.read = ui.seen; ui.from = S.home; ui.told = false; ui.view = { hub: S.home }; ui.askNow = !!S.ask && ui.prefs.ask !== false; ui.trialSeen = -1;
  $('#app').className = 'play'; GameMap.opt.plain = false; morph($('#setup'), ''); morph($('#hero'), ''); GameMap.opt.idle = false; GameMap.opt.open = null; GameMap.state = S; GameMap.opt.night = ui.prefs.night; GameMap.opt.rivals = ui.prefs.rivals; paint(S.livery); GameMap.setMode(ui.prefs.globe ? 'globe' : 'flat'); GameMap.focus(S.home, 1.4, 1200); ui.dirty = true;
}
function openSetup() {
  ui.back = ui.S; ui.S = null; ui.sel = null; ui.moments = []; ui.draft = newDraft(); ui.step = 'title'; GameMap.state = null; GameMap.setMode('globe'); GameMap.opt.idle = true; GameMap.opt.sel = GameMap.opt.preview = GameMap.opt.range = GameMap.opt.open = null; $('#app').className = 'setup';
  for (const s of ['#top', '#nav', '#find', '#tools', '#legend', '#quests', '#toasts', '#dock', '#page', '#banner']) morph($(s), ''); $('#dock').hidden = $('#page').hidden = true; GameMap.go(174, -8, 1, 1200);
  const S = savedGame(); paint(S && !S.over ? S.livery : ui.draft.livery); drawSetup(); if (!(S && !S.over)) redraft();
}

// ---------- saving ----------
function store() { if (ui.S) try { localStorage.setItem(SAVE, Sim.save(ui.S)); ui.savedAt = performance.now(); } catch (e) { if (!ui.warned) { ui.warned = true; toast('The browser won’t let the game save. Use a backup in Settings.', 'no'); } } }
act.settings = () => dialog(`<h2>Settings</h2>${[['night', 'Show day and night'], ['sound', 'Sound'], ['rivals', 'Show rival routes on the map'], ['ask', 'Pause and ask when a decision comes up']].map(([k, v]) => `<label class="check"><input type="checkbox" data-ch="pref" data-v="${k}"${ui.prefs[k] ? ' checked' : ''}><span>${v}</span></label>`).join('')}
  <h3>Backup</h3><p class="mute">The game saves in this browser by itself. A backup file lets you move it or keep a copy.</p><div class="row">${btn('Save a backup file', 'export')}${btn('Load a backup', 'import')}</div>
  <h3>Keys</h3><p class="keys"><kbd>Space</kbd> pause <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> speed <kbd>/</kbd> find <kbd>N</kbd> new route <kbd>M</kbd> map <kbd>G</kbd> globe or flat <kbd>Esc</kbd> close</p>
  <h3>Credits</h3><p class="mute">Map: Natural Earth. Airports: OurAirports. Typeface: Archivo. Icons: Lucide. Rival airlines are invented, and traffic and money figures are simplified.</p>
  <div class="row end">${btn('Main menu', 'fresh', {}, { cls: 'quiet' })}${btn('Done', 'close', {}, { cls: 'main' })}</div>`);
input.pref = (v, d, el) => { ui.prefs[d.v] = el.checked; savePrefs(); GameMap.opt.night = ui.prefs.night; GameMap.opt.rivals = ui.prefs.rivals; GameMap.redraw(); };
act.fresh = () => { closeDialog(); store(); openSetup(); act.step({ v: 'title' }); };
act.export = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Sim.save(ui.S)], { type: 'application/json' })); a.download = `airline-manager-${ui.S.name.replace(/[^\w]+/g, '-').toLowerCase()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
act.import = () => { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.onchange = async () => { try { const S = Sim.load(await f.files[0].text()); closeDialog(); begin(S); store(); toast('Backup loaded.', 'good'); } catch (e) { closeDialog(); if (ui.S) toast('That file isn’t an Airline Manager backup.', 'no'); else alert('That file isn’t an Airline Manager backup.'); } }; f.click(); };

// ---------- search ----------
const searchBox = () => {
  const q = (ui.q || '').trim().toLowerCase(), S = ui.S; let hits = [];
  if (q) {
    hits = Sim.AIRPORTS.map(a => { const n = a.city.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), s = a.code.toLowerCase() === q ? 5 : n.startsWith(q) || a.city.toLowerCase().startsWith(q) ? 4 : n.includes(q) ? 2 : a.country.toLowerCase().startsWith(q) ? 1 : 0; return [s ? s * 1000 + a.pax : 0, a]; }).filter(h => h[0]).sort((a, b) => b[0] - a[0]).slice(0, 7).map(([, a]) => ({ d: `data-do="findcity" data-id="${a.code}"`, t: a.city, s: `${a.country}, ${a.code}`, i: !S ? 'map' : S.hubs[a.code] ? 'warehouse' : openSet(S).has(a.code) ? 'map' : 'lock' }));
    if (S) hits.push(...S.planes.filter(p => p.reg.toLowerCase().includes(q)).slice(0, 3).map(p => ({ d: `data-do="findplane" data-id="${p.id}"`, t: p.reg, s: TYPE[p.type].name, i: 'plane' })));
  }
  return `<div class="search">${icon('search')}<input type="text" id="q" data-in="q" value="${esc(ui.q || '')}" placeholder="${S ? 'Find a city or aircraft' : 'Search cities'}" aria-label="Find a city" autocomplete="off" spellcheck="false">${q ? `<ul>${hits.map(h => `<li><button type="button" ${h.d}>${icon(h.i)}<b>${esc(h.t)}</b><small>${esc(h.s)}</small></button></li>`).join('') || '<li class="mute">No match. The game covers ${Sim.AIRPORTS.length} airports.</li>'}</ul>` : ''}</div>`;
};
input.q = v => { ui.q = v; ui.S ? morph($('#find'), searchBox()) : drawSetup(); };
act.findcity = d => { ui.q = ''; const i = $('#q'); if (i) { i.value = ''; i.blur(); } if (ui.S) { morph($('#find'), searchBox()); act.city(d); } else pickHome(d.id); };
act.findplane = d => { ui.q = ''; const i = $('#q'); i.value = ''; i.blur(); morph($('#find'), searchBox()); act.plane(d); act.follow(d); };
function pickHome(c) { ui.draft.home = c; if (ui.step !== 'home') return; GameMap.opt.idle = false; GameMap.opt.sel = { city: c }; showStart(c); GameMap.focus(c, 1.7); drawSetup(); }

// ---------- big moments: one at a time, top and centre ----------
function moment(m) { const q = ui.moments, l = q[q.length - 1]; if (m.goal && l && l.goal && q.length > 1) { l.goal += m.goal; l.title = `${l.goal} medals earned`; l.sub = 'See them all in Awards.'; return; } if (q.length < 5) q.push({ id: Math.random(), ms: 2600, ...m }); }
function runMoments(now) {
  const q = ui.moments, m = q[0], el = $('#banner'); if (!m) { if (el.firstChild) morph(el, ''); return; }
  if (!m.t0) { m.t0 = now; morph(el, ''); morph(el, `<button type="button" class="moment" data-do="${m.act || 'page'}" data-v="${m.to || (m.act ? '' : ui.page)}" data-tab="${m.tab || ''}"><span class="ma">${m.art}</span><span><b>${esc(m.title)}</b>${m.sub ? `<small>${esc(m.sub)}</small>` : ''}</span></button>`); if (m.fx) m.fx(el); }
  const ms = m.ms * (ui.speed === 3 || q.length > 2 ? 0.65 : 1); if (now - m.t0 > ms) q.shift(); else if (now - m.t0 > ms - 260 && el.firstChild) el.firstChild.classList.add('out');
}

// ---------- the heads-up display ----------
act.speed = d => { ui.speed = +d.v; if (ui.speed) ui.last = ui.speed; };
act.zoom = d => GameMap.zoom(+d.v);
act.globe = () => { ui.prefs.globe = !ui.prefs.globe; savePrefs(); GameMap.setMode(ui.prefs.globe ? 'globe' : 'flat'); };
act.rivals = () => { ui.prefs.rivals = !ui.prefs.rivals; savePrefs(); GameMap.opt.rivals = ui.prefs.rivals; GameMap.redraw(); };
act.market = () => { act.page({ v: 'money' }); drawAll(); const c = $('.mkey'); if (c) c.closest('.card').scrollIntoView({ block: 'center' }); };
act.pays = () => { ui.prefs.pays = !ui.prefs.pays; savePrefs(); };
// Colours every city by what pays best from one hub, a few dozen cities a frame.
const payFrom = S => ui.sel && ui.sel.kind === 'plan' && ui.plan ? ui.plan.a : S.hubs[ui.from] ? ui.from : S.home;
function payTick(S) {
  const o = GameMap.opt; if (!ui.prefs.pays) { o.pays = null; ui.payKey = ''; return; }
  const from = payFrom(S), key = [from, S.rights.open.length, S.rights.lic, S.frt.id, S.econ.id, S.hubs[from].gates, Sim.date(S).getUTCMonth(), S.events.map(e => e.city + e.id).join('.'), S.world.filter(e => !e.path).map(e => e.n).join('.')].join();
  if (ui.payKey !== key) { if (!o.pays || ui.payHub !== from) o.pays = new Map(); ui.payKey = key; ui.payHub = from; ui.payAt = 0; }
  const list = ui.payList || (ui.payList = Sim.AIRPORTS.slice().sort((a, b) => b.pax + b.cargo - a.pax - a.cargo));
  for (let k = 0; k < 30 && ui.payAt < list.length; k++) { const c = list[ui.payAt++].code; if (c === from) continue; if (barredFrom(S, from, c)) { o.pays.delete(c); continue; } const v = Sim.pays(S, from, c), p = v.pax || 0, q = v.cargo || 0; o.pays.set(c, p <= 0 && q <= 0 ? 'none' : q > p ? 'cargo' : 'pax'); }
}
act.quests = () => { ui.questsOpen = !ui.questsOpen; };
function drawFrame() {
  const S = ui.S, d = Sim.date(S), last = S.hist[S.hist.length - 1], prof = last ? Sim.profitOf(last) : 0, L = cached('league', Math.floor(S.t / 24) + '' + S.hist.length, () => Sim.league(S)), rank = L.findIndex(a => a.you) + 1, haul = cached('league2', Math.floor(S.t / 24) + '' + S.hist.length, () => Sim.league(S, 'tonnes').findIndex(a => a.you) + 1), need = Sim.xpNeed(S.lvl), dow = Math.floor(S.t / 24) % 7;
  const LV = { ...S.livery };
  morph($('#top'), `<button type="button" class="crest" data-do="${S.perkPts ? 'perks' : 'page'}" data-v="journal" data-tab="missions" data-tip="${num(S.xp)} of ${num(need)} XP to level ${S.lvl + 1}">${levelBadge(S)}<span class="who"><strong>${esc(S.name)}</strong>${meter(S.xp / need, { cls: 'xp' })}<small>${S.perkPts ? `<b class="gold">${S.perkPts > 1 ? `${S.perkPts} perks to choose` : 'Choose a perk'}</b>` : Sim.rankOf(S.lvl)}</small></span></button>
    <div class="clock"><div class="when"><b><i>${dayName(d)}</i> ${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} <i>${d.getUTCFullYear()}</i></b><span class="payday" data-tip="Payday is on Monday, ${dow === 6 ? 'tomorrow' : `in ${7 - dow} days`}">${Array.from({ length: 7 }, (_, i) => `<i class="${i < dow ? 'on' : i === dow ? 'now' : ''}"></i>`).join('')}${coin()}</span></div>
      <div class="speed" role="group" aria-label="Speed">${[['pause', 'Pause (Space)'], ['play', 'Normal speed (1)'], ['fast-forward', 'Fast (2)']].map(([i, t], v) => `<button type="button" data-do="speed" data-v="${v}" aria-pressed="${ui.speed === v}" aria-label="${t}" data-tip="${t}">${icon(i)}</button>`).join('')}<button type="button" class="max" data-do="speed" data-v="3" aria-pressed="${ui.speed === 3}" aria-label="Very fast (3)" data-tip="Very fast (3)">Max</button></div></div>
    <div class="res"><button type="button" class="cash${S.cash < 0 ? ' neg' : ''}" data-do="page" data-v="money" data-tip="This week so far: ${money(Sim.profitOf(S.wk), true)}">${coin()}<b data-live="cash"></b>${last ? `<small class="${cls(prof)}">${money(prof, true)}</small>` : ''}</button><button type="button" class="stat mk" data-do="market" data-tip="World market against a normal week\nPassenger demand ${vsNormal(Sim.paxIndex(S))}\nCargo rates ${vsNormal(Sim.cargoIndex(S))}" aria-label="Passenger demand ${vsNormal(Sim.paxIndex(S))}, cargo rates ${vsNormal(Sim.cargoIndex(S))}">${sideTag('pax')}<b>${vsNormal(Sim.paxIndex(S))}</b>${sideTag('cargo')}<b>${vsNormal(Sim.cargoIndex(S))}</b></button><button type="button" class="stat" data-do="page" data-v="company" data-tip="Reputation, ${(S.rep / 20).toFixed(1)} of 5 stars">${icon('star')}<b>${(S.rep / 20).toFixed(1)}</b></button><button type="button" class="stat" data-do="page" data-v="world" data-tip="World league: ${rank}${nth(rank)} by passengers, ${haul}${nth(haul)} by cargo">${icon('trophy')}<b>${rank}</b></button><button type="button" class="gear" data-do="settings" aria-label="Settings" data-tip="Settings">${icon('settings')}</button></div>`);
  const idle = S.planes.filter(p => !p.rot.length && !p.check).length, full = Object.keys(S.hubs).some(c => Sim.departures(S, c) >= Sim.gateCap(S, c) * 0.97), ready = S.quests.filter(z => z.done).length + (S.perkPts ? 1 : 0) + (!S.trial && S.trialOffer && Live.trialOpen(S) && ui.trialSeen !== S.trialOffer.t ? 1 : 0), map = ui.page === 'map';
  morph($('#nav'), NAV.map(([id, name]) => {
    if (id === 'map') return map ? `<button type="button" class="go" data-do="newroute" aria-label="New route">${gicon('newroute')}<span>New route</span></button>` : `<button type="button" class="go" data-do="page" data-v="map" aria-label="Back to the map">${gicon('map')}<span>World</span></button>`;
    const n = id === 'fleet' ? idle : id === 'journal' ? ready : id === 'permits' ? permitsReady(S) : 0;
    return `<button type="button" data-do="page" data-v="${id}"${ui.page === id ? ' aria-current="page"' : ''}>${gicon(id)}<span>${name}</span>${n ? `<em aria-label="${id === 'fleet' ? n + ' idle' : id === 'permits' ? 'Ready for you' : n + ' to collect'}">${id === 'permits' ? '!' : n > 99 ? '99+' : n}</em>` : id === 'hubs' && full ? '<em aria-label="Terminal full">!</em>' : ''}</button>`;
  }).join(''));
  $('#find').hidden = $('#tools').hidden = $('#quests').hidden = !map; $('#legend').hidden = !map || !ui.prefs.pays;
  if (map && ui.prefs.pays) morph($('#legend'), `<b>From ${esc(city(payFrom(S)))}</b>${['pax', 'cargo'].map(k => `<span><i class="dot2 ${k}"></i>${SIDE[k][0]} pay${k === 'cargo' ? 's' : ''} more</span>`).join('')}<span><i class="dot2"></i>Neither pays</span>`);
  if (map) {
    if (!$('#find').firstChild) morph($('#find'), searchBox());
    morph($('#tools'), `<button type="button" data-do="zoom" data-v="1.5" aria-label="Zoom in">${icon('plus')}</button><button type="button" data-do="zoom" data-v="0.667" aria-label="Zoom out">${icon('minus')}</button><button type="button" data-do="globe" aria-label="${ui.prefs.globe ? 'Flat map' : 'Globe'} (G)" data-tip="${ui.prefs.globe ? 'Flat map' : 'Globe'} (G)">${icon(ui.prefs.globe ? 'map' : 'globe')}</button><button type="button" data-do="rivals" aria-pressed="${ui.prefs.rivals}" aria-label="Rival routes" data-tip="Rival routes">${icon('eye')}</button><button type="button" data-do="pays" aria-pressed="${!!ui.prefs.pays}" aria-label="Passengers or cargo, city by city" data-tip="Passengers or cargo, city by city">${icon('package')}</button>`);
    const N = nextGoal(S), g = N && N.g, pr = permitRow(S), qs = S.quests.slice().sort((a, b) => b.done - a.done);
    morph($('#quests'), `${askCard(S)}<ul class="quests${ui.questsOpen ? ' open' : ''}">${qs.filter(z => z.done).map(z => questRow(S, z)).join('')}${permitsReady(S) ? pr : ''}${g ? `<li class="quest goal" data-k="g${g.id}"><span class="qi">${icon('target')}</span><div><b>${g.name}</b>${N.m || `<small>${g.how}</small>`}</div>${g.reward ? `<span class="prize">${coin()}${money(g.reward)}</span>` : ''}</li>` : ''}${permitsReady(S) ? '' : pr}${trialRow(S)}${qs.filter(z => !z.done).map(z => questRow(S, z)).join('')}</ul><div class="qbar">${qs.length || S.trial ? `<button type="button" class="moreq" data-do="quests" aria-expanded="${!!ui.questsOpen}">${ui.questsOpen ? 'Show one' : `${many(qs.length + (g ? 1 : 0) + (S.trial ? 1 : 0) + (pr ? 1 : 0), 'goal')}`}${icon(ui.questsOpen ? 'chevron-up' : 'chevron-down')}</button>` : ''}${eventList(S)}</div>`);
  }
}
// Opening or closing the side panel changes how many cards fit in a row. Keep the one you clicked where it is on screen.
let marked = 0;
function holdPlace(page, open) {
  if (ui.page === 'map' || page.dataset.v !== ui.page || $('#app').classList.contains('docked') === open) return () => {};
  const box = page.getBoundingClientRect(), seen = e => { const r = e && e.getBoundingClientRect(); return r && r.height && r.bottom > box.top + 90 && r.top < box.bottom - 90; };
  if (ui.sel) marked = ui.sel.id; let el = page.querySelector(`[data-k="${marked}"]`); if (!seen(el)) el = [...page.querySelectorAll('.tk, tr[data-k]')].find(seen); if (!el) return () => {};
  const y = el.getBoundingClientRect().top; return () => { if (el.isConnected) page.scrollTop += el.getBoundingClientRect().top - y; };
}
function drawAll() {
  const S = ui.S; if (!S) return;
  ui.wide = innerWidth >= 1080; const phone = innerWidth < 820;
  if (ui.page === 'shop' && ui.shopTab === 'new' && ui.wide && !(ui.sel && ui.sel.kind === 'type' && ui.sel.id === ui.pick)) act.type({ id: ui.pick });
  drawFrame();
  // the side panel
  const dock = $('#dock'), sel = ui.sel; let html = null;
  if (sel) html = sel.kind === 'plan' ? (ui.plan ? dockView.plan(S) : null) : dockView[sel.kind](S, sel.id);
  if (sel && html === null) ui.sel = null;
  dock.hidden = !html; const key = html ? sel.kind + (sel.id || '') : '';
  if (html) { if (dock.dataset.kind !== key) { const same = dock.dataset.kind && sel.kind === 'type'; dock.dataset.kind = key; if (!same) { dock.classList.remove('in'); void dock.offsetWidth; dock.classList.add('in'); } } morph(dock, html); } else { morph(dock, ''); dock.dataset.kind = ''; }
  const settle = holdPlace($('#page'), !!html), c = $('#app').classList; c.toggle('docked', !!html); c.toggle('onmap', ui.page === 'map'); $('#app').dataset.page = ui.page;
  GameMap.setInset(html && ui.page === 'map' && !phone ? 420 : 0, html && ui.page === 'map' && phone ? innerHeight * 0.48 : 0);
  // the scene
  const page = $('#page'); page.hidden = ui.page === 'map';
  if (ui.page !== 'map') { if (page.dataset.v !== ui.page) { page.dataset.v = ui.page; page.classList.remove('in'); void page.offsetWidth; page.classList.add('in'); } morph(page, pageView[ui.page](S)); } else if (page.dataset.v) { morph(page, ''); page.dataset.v = ''; }
  settle();
  // map
  const o = GameMap.opt, filling = ui.sel && Sim.planeById(S, ui.sel.kind === 'fill' ? ui.sel.id : ui.sel.kind === 'plan' && ui.plan ? ui.plan.fill : 0); o.sel = ui.sel ? ui.sel.kind === 'new' ? { city: ui.from } : ui.sel.kind === 'fill' ? { plane: ui.sel.id } : { [ui.sel.kind]: ui.sel.id } : null; o.preview = null; o.range = null; o.strict = false; o.open = S.rights.free ? null : openSet(S); o.calm = ui.speed === 3; o.event = ui.sel && ui.sel.kind === 'event' ? eventAbout(S, ui.sel.id) : null;
  if (ui.sel && ui.sel.kind === 'plan' && ui.plan) { const P = ui.plan, t = P.how === 'fleet' ? (Sim.planeById(S, P.plane) || {}).type : P.type; o.sel = P.add ? { route: P.add } : null; o.preview = { a: P.a, b: P.b }; if (t) o.range = { code: P.a, km: TYPE[t].range }; }
  if (ui.sel && (ui.sel.kind === 'new' || (ui.sel.kind === 'city' && S.hubs[ui.sel.id])) && Permits.reach(S) < Infinity) o.range = { code: ui.sel.kind === 'new' ? ui.from : ui.sel.id, km: Permits.reach(S) };      // how far the licence goes
  if (filling) { const F = spareOf(S, filling); o.open = F.cities; o.strict = true; o.range = { code: filling.base, km: F.km }; }      // what fits in the hours it has left
  // After choosing a hub in a city's panel, draw the route it would make
  if (ui.sel && ui.sel.kind === 'city' && ui.fromFor === ui.sel.id && S.hubs[ui.from] && ui.from !== ui.sel.id && !Sim.findRoute(S, ui.from, ui.sel.id)) o.preview = { a: ui.from, b: ui.sel.id };
  if (S.over && !ui.told) { ui.told = true; ui.speed = 0; dialog(`<h2>${esc(S.name)} has closed</h2><p>The money ran out at level ${S.lvl}. You carried ${num(S.stats.pax)} passengers on ${num(S.stats.flights)} flights and reached ${many(S.stats.visited.length, 'city', 'cities')}.</p><div class="row end">${btn('Start a new airline', 'fresh2', {}, { cls: 'main' })}</div>`); }
}
act.fresh2 = () => { closeDialog(); localStorage.removeItem(SAVE); openSetup(); ui.back = ui.peek = null; redraft(); };

// ---------- events from the page ----------
document.addEventListener('click', e => {
  const t = e.target.closest('[data-do]'); if (!t || t.disabled) return;
  if (t.nodeName === 'TR' && e.target.closest('button')) return;
  const f = act[t.dataset.do]; if (f) { if (t.closest('#nav')) Sound.open(); else if (!['speed', 'zoom', 'claim', 'plango'].includes(t.dataset.do)) Sound.tap(); f({ ...t.dataset }, t); if (ui.S) Sim.goals(ui.S); ui.dirty = true; hideTip(); if (ui.S) drawAll(); }
});
const onInput = e => { const n = e.target.dataset && (e.type === 'input' ? e.target.dataset.in : e.target.dataset.ch); if (n && input[n]) { input[n](e.target.value, e.target.dataset, e.target); ui.dirty = true; if (e.target.type === 'range') e.target.style.setProperty('--f', (e.target.value - e.target.min) / (e.target.max - e.target.min || 1) * 100 + '%'); if (ui.S) drawAll(); } };
document.addEventListener('input', onInput); document.addEventListener('change', onInput);
document.addEventListener('keydown', e => {
  const typing = e.target.matches('input[type=text],select');
  if (e.key === 'Enter' && e.target.id === 'q') { const b = e.target.parentElement.querySelector('ul button'); if (b) b.click(); return; }
  if (e.key === 'Enter' && e.target.nodeName === 'TR') { e.target.click(); return; }
  if (!ui.S || $('#dlg').open) return;
  if (e.key === 'Escape') { if (ui.q) { input.q(''); $('#q').value = ''; } else if (typing) e.target.blur(); else if (ui.picks) { act.buyouts(); drawAll(); } else if (ui.sel && ui.sel.kind !== 'type') { act.undock(); drawAll(); } else if (ui.page !== 'map') { act.page({ v: 'map' }); drawAll(); } return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ' && !e.target.closest('button')) { act.speed({ v: ui.speed ? 0 : ui.last }); e.preventDefault(); }
  else if ('123'.includes(e.key)) act.speed({ v: e.key });
  else if (e.key === '/') { act.page({ v: 'map' }); drawAll(); $('#q').focus(); e.preventDefault(); }
  else if (e.key === 'm') act.page({ v: 'map' }); else if (e.key === 'g') act.globe(); else if (e.key === 'n') act.newroute({}); else if (ui.page === 'shop' && ['ArrowLeft', 'ArrowRight'].includes(e.key) && !e.target.matches('input')) { act.turn({ v: e.key === 'ArrowLeft' ? -1 : 1 }); e.preventDefault(); } else return;
  drawAll();
});

// ---------- the map's own events ----------
GameMap.on.click = t => {
  if (!ui.S) { if (t && t.city) pickHome(t.city); return; }
  if (!t) { if (ui.sel && ui.sel.kind !== 'plan' && ui.sel.kind !== 'fill') select(null, true); }
  else if (t.city) { const P = ui.plan, fill = ui.sel && (ui.sel.kind === 'fill' ? ui.sel.id : ui.sel.kind === 'plan' && P && P.fill); if (fill) act.fillto({ p: fill, b: t.city }); else if (ui.sel && ui.sel.kind === 'plan' && P && !P.add && t.city !== P.a && !ui.S.hubs[t.city]) act.plan({ a: P.a, b: t.city }); else if (ui.sel && ui.sel.kind === 'new' && !ui.S.hubs[t.city] && !Sim.findRoute(ui.S, ui.from, t.city)) act.plan({ a: ui.from, b: t.city }); else select({ kind: 'city', id: t.city }); }
  else if (t.event) act.event({ id: t.event }); else if (t.plane) select({ kind: 'plane', id: t.plane }); else if (t.route) select({ kind: 'route', id: t.route });
  Sound.tap(); drawAll();
};
GameMap.on.hover = (t, x, y) => {
  if (!t) { hideTip(); return; }
  const S = ui.S, r = $('#map').getBoundingClientRect(); let h = '';
  if (t.city) {
    const A = AP[t.city]; h = `<b>${esc(A.city)}</b> ${t.city}<br>${esc(A.country)}`;
    const own = S && ui.sel && Sim.planeById(S, ui.sel.kind === 'fill' ? ui.sel.id : ui.sel.kind === 'plan' && ui.plan ? ui.plan.fill : 0);
    if (own) { const why = cantFill(S, own, t.city), o = spareOf(S, own).list.find(q => q.code === t.city), cyc = Sim.cycleTime(S, TYPE[own.type], Sim.dist(own.base, t.city)); h += t.city === own.base ? `<br>${own.reg} is based here` : why ? `<br><b>${esc(why)}</b>` : `<br>${km(Sim.dist(own.base, t.city))}, ${hrs(cyc)} there and back${o ? `<br><b>${many(o.n, 'trip')} a week: ${money(o.gain, true)}</b>` : Sim.findRoute(S, own.base, t.city) ? '<br>You already fly here' : '<br>Doesn’t look worth opening'}`; }
    else if (S) { const hub = S.hubs[t.city], from = hub ? null : ui.from && S.hubs[ui.from] ? ui.from : S.home, e = S.events.find(q => q.city === t.city), old = from && Sim.findRoute(S, from, t.city); h += hub ? '<br>Your hub' : `<br>${km(Sim.dist(from, t.city))} from ${esc(city(from))}, ${num(Sim.market(from, t.city).total)} travellers a week`; if (old) h += `<br>You fly here ${Sim.X(S).freq.get(old.id)} times a week`; if (!hub && !old && barredFrom(S, from, t.city)) h += `<br><b>${esc(lockLine(S, from, t.city))}</b>`; if (e) h += `<br>${e.label}${e.cargo ? `: cargo pays ${Math.round((e.cargo - 1) * 100)}% more` : ''}`; for (const q of cityWorld(S, t.city)) h += `<br>${esc(q.label)}`; if (!hub && !old && !barredFrom(S, from, t.city)) { const v = Sim.pays(S, from, t.city), say = (n, q) => q === undefined ? '' : `<br>${n} ${money(q, true)} a week`; h += v.pax === undefined && v.cargo === undefined ? '<br>Too far for any aircraft from there' : say('Passengers', v.pax) + say('Cargo', v.cargo); } }
    else h += `<br>${num(A.pax, 1)} million passengers a year`;
  } else if (t.event) { const e = eventAbout(S, t.event); if (e) h = `<b>${esc(e.label)}</b><br>${daysLeft(S, e.until)}`; }
  else if (t.plane) { const p = Sim.planeById(S, t.plane), w = p && Sim.where(S, p); if (p) h = `<b>${p.reg}</b> ${esc(TYPE[p.type].name)}${w.a ? `<br>${esc(city(w.a))} to ${esc(city(w.b))}<br>${hrs(Math.max(0, w.arr - S.t))} to go` : ''}`; }
  else if (t.route) { const q = Sim.routeById(S, t.route); h = `<b>${esc(city(q.a))} to ${esc(city(q.b))}</b><br>${Sim.X(S).freq.get(q.id)} trips a week${q.last && q.last.flights ? `<br>${money(q.last.profit, true)} last week` : ''}`; }
  showTip(h, x + r.left, y + r.top);
};
Sim.onLand = (p, L, net) => { if (ui.page === 'map' && ui.speed < 3 && (ui.S.planes.length < 25 || Math.random() < 20 / ui.S.planes.length)) GameMap.float(L.b, money(net, true), net); };
Sim.onGoal = g => { moment({ goal: 1, art: medal(g, true), title: g.name, sub: g.reward ? `Medal earned. Investors add ${money(g.reward)}` : 'Medal earned', to: 'journal', tab: 'medals', fx: el => { chime([523, 659, 784, 1047]); Fx.confetti(el, 50); } }); };
Sim.onLevel = (l, cash) => { const m = { art: levelBadge(ui.S), title: `Level ${l}: ${Sim.rankOf(l)}`, sub: `${money(cash)} bonus. Tap to choose a perk.`, act: 'perks', ms: 4200, fx: el => { Sound.level(); Fx.confetti(el, 110); Fx.coins(el, 12); } }, q = ui.moments.findIndex((z, i) => i && z.act === 'perks'); if (q > 0) ui.moments[q] = { ...ui.moments[q], ...m }; else moment(m); };
Sim.onQuest = z => { Sound.open(); toast(`Contract done: ${z.text}. Collect ${money(z.cash)}.`, 'goal'); };
Sim.onFlown = t => { if (ui.S.flown.length > 1) moment({ art: `<span class="mini">${planePic(t, { name: '' })}</span>`, title: `${full(t)} joins your album`, sub: `${ui.S.flown.length} of ${Sim.TYPES.length} types flown, +80 XP`, to: 'journal', tab: 'album' }); };
Sim.onWeek = h => { const S = ui.S, pr = Sim.profitOf(h), best = pr > 0 && pr >= S.best && S.hist.length > 2; moment({ art: coin(), title: `Payday ${money(pr, true)}`, sub: pr <= 0 ? 'A losing week. Check your weakest routes.' : best ? 'Your best week yet.' : S.streak > 1 ? `${S.streak} profitable weeks in a row.` : 'In profit.', to: 'money', ms: 2300, fx: el => { if (pr > 0) { Sound.pay(); Fx.coins(el, best ? 18 : 9); if (best) Fx.confetti(el, 35); } else Sound.no(); } }); };

// ---------- the loop ----------
let prev = 0, drawn = 0, cashText = '';
function frame(now) {
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
  const S = ui.S;
  if (S) {
    if (ui.speed && !S.over && !$('#dlg').open) Sim.step(S, dt * SPEEDS[ui.speed]);
    askTick(S); swapTick(S); if (ui.page === 'map') payTick(S);
    if (S.news.length && S.news[0].id > ui.seen) { for (const n of S.news.filter(q => q.id > ui.seen).slice(0, 3).reverse()) if (!['route', 'goal'].includes(n.kind) && (ui.speed < 3 || n.kind === 'bad')) toast(n.text, n.kind, n.ref); ui.seen = S.news[0].id; }
    const busy = S.planes.length > 200 ? 700 : 260;
    if (ui.dirty || (ui.speed && now - drawn > busy)) { drawn = now; ui.dirty = false; drawAll(); }
    ui.shown += (S.cash - ui.shown) * Math.min(1, dt * 7); if (Math.abs(S.cash - ui.shown) < 500) ui.shown = S.cash;
    const el = $('#top [data-live=cash]'), t = money(ui.shown); if (el && (t !== cashText || !el.firstChild)) el.textContent = cashText = t;
    runMoments(now);
    if (now - (ui.savedAt || 0) > 15000) store();
  }
  if (ui.toasts.length && ui.toasts[0].until < now) drawToasts();
  if (ui.page === 'map' || !S) GameMap.render(now);
  requestAnimationFrame(frame);
}
addEventListener('pagehide', store); document.addEventListener('visibilitychange', () => { if (document.hidden) store(); }); addEventListener('resize', () => { ui.dirty = true; if (!ui.S) drawSetup(); });

GameMap.init(...document.querySelectorAll('#map canvas'));
openSetup();
requestAnimationFrame(frame);
window.game = ui;
