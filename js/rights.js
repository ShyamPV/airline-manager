// Permits on screen: the licence ladder, the nine regions, the countries that sell traffic rights, and what stands between you and a locked city.
const Permits = Sim.permits, LANDS = Permits.LAND, LIC = Permits.LICENCES;
const licName = i => LIC[i - 1].name, aLic = i => `${/^[AEIOU]/.test(licName(i)) ? 'an' : 'a'} ${licName(i)} licence`;
const upTo = d => d === Infinity ? 'any distance' : `up to ${km(d)}`;
const rightsStamp = S => [S.rights.open.length, S.rights.regions.length, S.rights.lic, S.rights.apply ? 1 : 0, Object.keys(S.hubs).join('')].join();
const homeRegion = S => AP[S.home].region;
// Cities you could open a route to today, from any hub
const openSet = S => cached('openset', rightsStamp(S), () => { const hubs = Object.keys(S.hubs), far = Permits.reach(S); return new Set([...Permits.lands(S)].flatMap(i => LANDS[i].codes).filter(c => S.hubs[c] || hubs.some(h => Sim.dist(h, c) <= far))); });
const openCities = S => openSet(S).size - Object.keys(S.hubs).filter(h => Object.keys(S.hubs).length === 1 || !Object.keys(S.hubs).some(q => q !== h && Sim.dist(q, h) <= Permits.reach(S))).length;
const permitsReady = S => cached('ready', [Math.floor(S.t / 12), rightsStamp(S), LIC[S.rights.lic] && S.cash >= LIC[S.rights.lic].cost].join(), () => Permits.ready(S));

// ---------- the maps ----------
// Land is painted once into pictures, so the page itself stays small. Everything that changes is dots on top.
let coasts = null; const coastList = () => coasts || (coasts = WORLD.land.map(d => { const p = []; let x = 0, y = 0, lo = 1e9, hi = -1e9; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; p.push(x / 100, y / 100); lo = Math.min(lo, x / 100); hi = Math.max(hi, x / 100); } return { p, lo, hi }; }));
const paintLandOn = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; draw(g); return c.toDataURL(); };
const sheet = id => $('#' + id) || document.head.appendChild(Object.assign(document.createElement('style'), { id }));
const turn = (lon, mid) => ((lon - mid + 540) % 360 + 360) % 360 - 180;
const regionBox = {};
function boxOf(r) {
  if (regionBox[r]) return regionBox[r];
  const A = Sim.AIRPORTS.filter(a => a.region === r), rad = Math.PI / 180, mid = Math.atan2(Sim.sum(A, a => Math.sin(a.lon * rad)), Sim.sum(A, a => Math.cos(a.lon * rad))) / rad;
  const X = A.map(a => turn(a.lon, mid)), Y = A.map(a => a.lat), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), c = Math.cos((y0 + y1) / 2 * rad);
  const k = Math.max(((x1 - x0) * c * 1.12 + 3) / 200, ((y1 - y0) * 1.16 + 3) / 100), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return (regionBox[r] = { mid: mid + cx, c, k, cy, at: a => [100 + (turn(a.lon, mid) - cx) * c / k, 50 - (a.lat - cy) / k] });
}
function drawRegions() {
  if ($('#regionland')) return;
  sheet('regionland').textContent = Object.keys(Permits.REGIONS).map(r => { const b = boxOf(r), half = 100 * b.k / b.c; return `.l-${r}{background-image:url(${paintLandOn(600, 300, g => { for (const o of coastList()) for (const s of [-360, 0, 360]) { if (o.hi + s < b.mid - half || o.lo + s > b.mid + half) continue; g.beginPath(); for (let i = 0; i < o.p.length; i += 2) g.lineTo(3 * (100 + (o.p[i] + s - b.mid) * b.c / b.k), 3 * (50 - (o.p[i + 1] - b.cy) / b.k)); g.fill(); } })})}`; }).join('\n');
}
const dots = (list, k) => list.length ? `<path class="${k}" d="${list.map(([x, y]) => `M${x.toFixed(1)} ${y.toFixed(1)}h0`).join('')}"/>` : '';
function regionMap(S, r) {
  drawRegions();
  return cached('map' + r, [S.rights.open.length, S.rights.regions.length].join(), () => { const A = Sim.AIRPORTS.filter(a => a.region === r), at = boxOf(r).at, on = S.rights.regions.includes(r); return `<span class="rmap"><i class="l-${r}"></i><svg viewBox="0 0 200 100" aria-hidden="true">${dots(A.filter(a => !Permits.has(S, a.code)).map(at), on ? 'sale' : 'shut')}${dots(A.filter(a => Permits.has(S, a.code)).map(at), 'mine')}</svg></span>`; });
}
// The whole world around your home. Straight up is north, and the rings are licences. Distances far away are squeezed to fit.
const DISC = 197, FAR = 20015, out = d => DISC * Math.pow(Math.min(1, d / FAR), 0.55);
function polar(home) {
  const v = (lon, lat) => { const a = lon * Math.PI / 180, b = lat * Math.PI / 180; return [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)]; }, H = AP[home], a = H.lon * Math.PI / 180, b = H.lat * Math.PI / 180;
  const Z = v(H.lon, H.lat), E = [-Math.sin(a), Math.cos(a), 0], N = [-Math.sin(b) * Math.cos(a), -Math.sin(b) * Math.sin(a), Math.cos(b)], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  return (lon, lat) => { const q = v(lon, lat), t = Math.atan2(dot(E, q), dot(N, q)), r = out(Math.acos(Math.max(-1, Math.min(1, dot(Z, q)))) * 6371); return [200 + r * Math.sin(t), 200 - r * Math.cos(t)]; };
}
function drawDisc(home) {
  const el = sheet('discland'); if (el.dataset.home === home) return; el.dataset.home = home;
  const at = polar(home), alon = turn(AP[home].lon + 180, 0), alat = -AP[home].lat;
  const holds = o => { let hit = false; for (const s of [-360, 0, 360]) { const x = alon + s; if (x < o.lo || x > o.hi) continue; const p = o.p; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > alat) !== (p[j + 1] > alat) && x < (p[j] - p[i]) * (alat - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) hit = !hit; } return hit; };
  el.textContent = `.reachmap{background-image:url(${paintLandOn(800, 800, g => {
    g.scale(2, 2); g.beginPath(); g.arc(200, 200, DISC, 0, 7); g.clip();
    for (const o of coastList()) {
      const p = o.p; g.beginPath(); let x = p[0], y = p[1]; g.moveTo(...at(x, y));
      for (let i = 2; i < p.length; i += 2) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(p[i] - x), Math.abs(p[i + 1] - y)) / 2)); for (let k = 1; k <= n; k++) g.lineTo(...at(x + (p[i] - x) * k / n, y + (p[i + 1] - y) * k / n)); x = p[i]; y = p[i + 1]; }
      g.closePath(); if (holds(o)) { g.moveTo(420, 200); g.arc(200, 200, 220, 0, 7); }      // land on the far side of the world wraps round the edge
      g.fill('evenodd');
    }
  })})}`;
}
function reachMap(S) {
  drawDisc(S.home);
  return cached('reach', rightsStamp(S) + S.home, () => {
    const at = polar(S.home), far = Permits.reach(S), A = Sim.AIRPORTS.filter(a => a.code !== S.home), xy = a => at(a.lon, a.lat), on = a => Permits.has(S, a.code), rings = LIC.map((l, i) => ({ i: i + 1, km: i ? l.km : Math.max(l.km, S.rights.base) })).filter(o => o.km < Infinity && (o.i === 1 || o.km > S.rights.base));
    return `<div class="reachmap" role="img" aria-label="The world around ${esc(city(S.home))}. Your licence covers ${upTo(far)}."><svg viewBox="0 0 400 400" aria-hidden="true"><circle class="held" cx="200" cy="200" r="${far === Infinity ? DISC : out(far).toFixed(1)}"/>${rings.map(o => `<circle class="ring${o.i === S.rights.lic + 1 ? ' soon' : ''}" cx="200" cy="200" r="${out(o.km).toFixed(1)}"/>`).join('')}${dots(A.filter(a => !on(a) && !S.rights.regions.includes(a.region)).map(xy), 'shut')}${dots(A.filter(a => !on(a) && S.rights.regions.includes(a.region)).map(xy), 'sale')}${dots(A.filter(on).map(xy), 'mine')}${dots(Object.keys(S.hubs).map(c => xy(AP[c])), 'hub')}${rings.map(o => `<text x="200" y="${(200 - out(o.km) + 4).toFixed(1)}"${o.i === S.rights.lic + 1 ? ' class="soon"' : ''}>${km(o.km)}</text>`).join('')}</svg></div>`;
  });
}

// ---------- checklists ----------
const checks = l => `<ul class="checks">${l.map(q => `<li${q.done ? ' class="done"' : ''}>${icon(q.done ? 'circle-check' : 'target')}<span><b>${q.text}</b>${q.done || q.flag ? '' : `${meter(q.at / q.need)}<small>${q.now} of ${q.of}</small>`}</span></li>`).join('')}</ul>`;
const doneOf = l => `${l.filter(q => q.done).length} of ${l.length}`;
const slow = (S, key, make) => cached(key, [Math.floor(S.t / 6), rightsStamp(S), S.lvl, S.planes.length, S.routes.length].join(), make);     // worked out a few times a day at most
const licAsks = S => slow(S, 'licasks', () => Permits.licChecks(S)), regAsks = (S, r) => slow(S, 'regasks' + r, () => Permits.regionChecks(S, r));
const canOpenNow = (S, r) => !S.rights.regions.includes(r) && r !== homeRegion(S) && Permits.met(regAsks(S, r));

// ---------- the permits scene ----------
function ladder(S) {
  const R = S.rights;
  return `<ol class="lics">${LIC.map((l, k) => {
    const i = k + 1, reach = i === 1 ? Math.max(l.km, R.base) : l.km;
    if (i <= R.lic) return `<li class="held"><i>${icon('check')}</i><div><b>${l.name}</b><small>${upFirst(upTo(reach))}${i === R.lic ? '. This is the one you hold.' : ''}</small></div></li>`;
    if (i > R.lic + 1) return `<li><i>${i}</i><div><b>${l.name}</b><small>${upFirst(upTo(reach))}, ${money(l.cost).replace(/\.0+(?=[MB])/, '')}</small></div></li>`;
    const q = licAsks(S), extra = i === 2 ? ` It also opens ${esc(CONTENT.REGIONS[homeRegion(S)])}, your home region.` : '';
    if (R.apply) return `<li class="upnext"><i>${i}</i><div><b>${l.name}</b><small>${upFirst(upTo(reach))}.${extra}</small>${meter((S.t - R.apply.from) / (R.apply.until - R.apply.from))}<p>The inspectors are checking your airline. You hear from them ${inDays(S, R.apply.until)}.</p></div></li>`;
    return `<li class="upnext"><i>${i}</i><div><b>${l.name}</b><small>${upFirst(upTo(reach))}.${extra}</small>${checks(q)}${btn(Permits.met(q) ? 'Apply' : 'Not ready yet', 'applylic', {}, { cls: 'main', icon: 'stamp', note: `${money(l.cost)}, ${Permits.wait(S, i)} days`, off: !Permits.met(q) || S.cash < l.cost })}${Permits.met(q) && S.cash < l.cost ? `<small class="down">You’re ${money(l.cost - S.cash)} short.</small>` : ''}</div></li>`;
  }).join('')}</ol>`;
}
// Your own region first, then the rest by how near they are: that is roughly the order you will reach them.
const regionOrder = S => cached('regorder', S.home, () => { const near = {}; for (const a of Sim.AIRPORTS) { const d = a.region === homeRegion(S) ? -1 : Sim.dist(S.home, a.code); near[a.region] = Math.min(near[a.region] === undefined ? 1e9 : near[a.region], d); } return Object.keys(near).sort((a, b) => near[a] - near[b]); });
function regionTile(S, r) {
  const l = Permits.inRegion(r), mine = l.filter(L => Permits.lands(S).has(L.iso)).length, open = S.rights.regions.includes(r), home = r === homeRegion(S), q = open || home ? [] : regAsks(S, r), go = !open && !home && Permits.met(q);
  return `<li data-k="${r}"><button type="button" class="rtile ${open ? 'open' : go ? 'ready' : 'shut'}" data-do="region" data-id="${r}" aria-pressed="${!!ui.sel && ui.sel.kind === 'region' && ui.sel.id === r}">${regionMap(S, r)}<span class="rname"><b>${CONTENT.REGIONS[r]}</b>${open || go ? '' : icon('lock')}</span>${open ? meter(mine / l.length) : home ? '' : pips(q.filter(z => z.done).length, q.length, 'Conditions met')}<small>${open ? mine === l.length ? 'Every country is open to you' : `${mine} of ${many(l.length, 'country', 'countries')}` : go ? 'Ready to open' : home ? 'Opens with your Regional licence' : `${doneOf(q)} conditions met`}</small></button></li>`;
}
// Countries within your licence, the most travellers for the money first
const bestBuys = S => cached('buys', [marketStamp(S), rightsStamp(S), S.proj.gov || 0].join(), () => { const have = Permits.lands(S), far = Permits.reach(S); return Object.values(LANDS).filter(L => S.rights.regions.includes(L.region) && !have.has(L.iso)).map(L => ({ L, near: Permits.nearest(S, L.iso) })).filter(o => o.near.d <= far).map(o => ({ ...o, worth: Permits.worth(S, o.L.iso), price: Permits.price(S, o.L.iso) })).sort((a, b) => b.worth / b.price - a.worth / a.price).slice(0, 8); });
pageView.permits = S => {
  const R = S.rights, n = openCities(S), all = Object.keys(LANDS).length, buys = R.free ? [] : bestBuys(S);
  return sceneHead('permits', 'Permits', R.free ? 'This is a sandbox airline, so every country is open to you.' : `You can fly to ${many(n, 'city', 'cities')} today, ${upTo(Permits.reach(S))} from a hub, in ${R.open.length} of ${all} countries.`) +
    `<section class="permit"><div>${reachMap(S)}<ul class="mapkey"><li><i class="mine"></i>Open to you</li><li><i class="sale"></i>Rights for sale</li><li><i class="shut"></i>Region closed</li></ul></div><div><h2>Licences</h2><p class="mute">A licence sets how far a flight may go.</p>${ladder(S)}</div></section>
    <section class="regs"><h2>Regions</h2><p class="mute">Meet a region’s conditions to open it, then buy traffic rights country by country.</p><ul class="rtiles">${regionOrder(S).map(r => regionTile(S, r)).join('')}</ul></section>
    ${buys.length ? `<section class="regs"><h2>Worth buying next</h2><p class="mute">Within your licence, with the most travellers for the money.</p><ul class="lands wide">${buys.map(o => landRow(S, o)).join('')}</ul></section>` : ''}`;
};
const firstRegion = S => regionOrder(S).find(r => canOpenNow(S, r)) || regionOrder(S).filter(r => S.rights.regions.includes(r)).find(r => Permits.inRegion(r).some(L => !Permits.lands(S).has(L.iso))) || homeRegion(S);

// ---------- one region, in the side panel ----------
const roughly = n => num(n >= 1e4 ? Math.round(n / 1e3) * 1e3 : Math.round(n / 100) * 100);
function landRow(S, { L, near, worth, price }) {
  const far = near.d > Permits.reach(S), one = L.codes.length === 1;
  return `<li data-k="${L.iso}"><span><b>${esc(L.name)}</b><small>${one ? esc(city(L.big)) : many(L.codes.length, 'city', 'cities')}, ${one ? '' : 'from '}${km(near.d)} away</small>${far ? `<small class="gold">Needs ${aLic(Permits.licFor(S, near.d))}</small>` : worth >= 50 ? `<small>${roughly(worth)} travellers a week</small>` : ''}</span><span class="rt"><button type="button" class="pin" data-do="showland" data-id="${L.iso}" aria-label="Show ${esc(L.name)} on the map" data-tip="Show on the map">${icon('map-pin')}</button>${btn('Buy', 'buyland', { id: L.iso }, { note: money(price), off: S.cash < price, aria: `Buy traffic rights for ${L.name}, ${money(price)}` })}</span></li>`;
}
const LAND_SORT = { near: (a, b) => a.near.d - b.near.d, busy: (a, b) => b.worth - a.worth || b.L.pax - a.L.pax, cheap: (a, b) => a.price - b.price };
dockView.region = (S, r) => {
  const name = CONTENT.REGIONS[r], l = Permits.inRegion(r), have = l.filter(L => Permits.lands(S).has(L.iso)), open = S.rights.regions.includes(r), home = r === homeRegion(S);
  let h = dockHead(name, open ? `${have.length} of ${many(l.length, 'country', 'countries')} open to you` : have.length ? `Closed, apart from ${many(have.length, 'country', 'countries')}` : 'Closed to you for now') + regionMap(S, r).replace('"rmap"', '"rmap tall"');
  if (!open) {
    if (home) h += `<section><h3>Opens with your Regional licence</h3><p class="mute">${S.rights.apply ? `The inspectors are checking your airline. You hear from them ${inDays(S, S.rights.apply.until)}.` : 'It’s your home region, so the licence is all you need.'}</p>${S.rights.apply ? '' : checks(licAsks(S))}${ui.page === 'permits' ? '' : btn('See licences', 'page', { v: 'permits' }, { cls: 'wide', icon: 'stamp' })}</section>`;
    else { const q = regAsks(S, r), go = Permits.met(q); h += `<section><h3>What they want to see</h3><p class="mute">${Permits.REGIONS[r].why}</p>${checks(q)}${btn(go ? `Open ${name}` : `${doneOf(q)} conditions met`, 'openregion', { id: r }, { cls: 'main wide', icon: go ? 'globe' : 'lock', off: !go })}<p class="mute">Opening it is free. Every region you open raises the bar for the next one.</p></section>`; }
  }
  const sale = l.length - have.length, k = ui.view.land || 'near', list = sale ? cached('sale' + r, [marketStamp(S), rightsStamp(S), S.proj.gov || 0].join(), () => l.filter(L => !Permits.lands(S).has(L.iso)).map(L => ({ L, near: Permits.nearest(S, L.iso), worth: Permits.worth(S, L.iso), price: Permits.price(S, L.iso) }))) : [];
  if (open && sale) h += `<section><h3>Traffic rights for sale</h3>${sale > 3 ? seg('landsort', [['near', 'Nearest'], ['busy', 'Busiest'], ['cheap', 'Cheapest']], k) : ''}<ul class="lands">${list.slice().sort(LAND_SORT[k]).map(o => landRow(S, o)).join('')}</ul><p class="mute">You pay once and keep them for good. Each country you buy makes the next one a little dearer.</p></section>`;
  else if (sale) { const p = list.map(o => o.price).sort((a, b) => a - b); h += `<section><h3>What it costs after that</h3><p>${sale === 1 ? `One country sells traffic rights, for ${money(p[0])}.` : `${sale} countries sell traffic rights, from ${money(p[0])} to ${money(p[p.length - 1])}.`}</p></section>`; }
  if (have.length) h += `<section><h3>Open to you</h3><ul class="lands held">${have.slice().sort((a, b) => b.pax - a.pax).map(L => `<li data-k="${L.iso}"><span><b>${esc(L.name)}</b><small>${L.codes.length === 1 ? esc(city(L.big)) : many(L.codes.length, 'city', 'cities')}</small></span><button type="button" class="pin" data-do="showland" data-id="${L.iso}" aria-label="Show ${esc(L.name)} on the map" data-tip="Show on the map">${icon('map-pin')}</button></li>`).join('')}</ul></section>`;
  return h;
};
act.region = d => { select({ kind: 'region', id: d.id }, true); if (ui.page === 'map') GameMap.fit(Sim.AIRPORTS.filter(a => a.region === d.id).map(a => a.code), 1, 3); };
act.landsort = d => { ui.view.land = d.v; };
act.showland = d => { const L = LANDS[d.id]; act.page({ v: 'map' }); select({ kind: 'city', id: L.big }); GameMap.fit(L.codes, 1, 4); };
act.applylic = () => { const S = ui.S, days = many(Permits.wait(S, S.rights.lic + 1), 'day'); if (attempt(Permits.apply(S), ui.speed ? `The inspectors are on their way. You hear from them in ${days}.` : `The inspectors need ${days}. Press play to start the clock.`)) { ui.seen = S.news[0].id; Sound.stamp(); } };
act.openregion = d => { const S = ui.S; if (attempt(Permits.openRegion(S, d.id))) { ui.seen = S.news[0].id; Sound.stamp(); Fx.confetti(null, 90); } };
act.buyland = d => {
  const S = ui.S, L = LANDS[d.id], cost = Permits.price(S, d.id), n = L.codes.length, where = n === 1 ? city(L.big) : `${n} cities`;
  const go = () => { if (!attempt(Permits.buy(S, d.id))) return; ui.seen = S.news[0].id; Sound.stamp(); Fx.confetti(null, 70); GameMap.burst(L.codes); if (ui.page === 'map') GameMap.fit(L.codes, 1, 4); moment({ art: gicon('permits'), title: `You can fly to ${Permits.the(d.id)}`, sub: `${where} ${n === 1 ? 'is' : 'are'} open to you.`, to: 'permits' }); };
  if (cost > S.cash * 0.3) confirmBox(`Buy traffic rights for ${esc(Permits.the(d.id))}?`, `It costs ${money(cost)}, and you have ${money(S.cash)}. You pay once, keep them for good, and can fly to ${esc(where)}.`, 'Buy the rights', go); else go();
};

// ---------- a city you can't fly to yet ----------
const nearestHub = (S, c) => Object.keys(S.hubs).filter(h => h !== c).sort((a, b) => Sim.dist(a, c) - Sim.dist(b, c))[0];
// What to do about it, step by step, each with its own button
function lockBox(S, code) {
  const from = nearestHub(S, code); if (!from) return ''; const A = AP[code], home = A.region === homeRegion(S), name = CONTENT.REGIONS[A.region], L = LANDS[A.iso], open = S.rights.regions.includes(A.region), q = Permits.steps(S, from, code);
  const step = { region: () => { if (home) return [`Get your Regional licence`, `It opens ${name}, your home region.`, btn('See how', 'region', { id: A.region })]; const c = regAsks(S, A.region), go = Permits.met(c); return [`Open ${name}`, go ? 'You meet every condition.' : `${doneOf(c)} conditions met.`, go ? btn('Open', 'openregion', { id: A.region }, { cls: 'main' }) : btn('See how', 'region', { id: A.region })]; },
    land: () => { const p = Permits.price(S, A.iso), sub = L.codes.length === 1 ? 'You pay once and keep them for good.' : `You pay once and can fly to all ${L.codes.length} cities there.`; return [`Buy traffic rights for ${esc(Permits.the(A.iso))}`, open ? sub : `${money(p)} at today’s price.`, open ? btn('Buy', 'buyland', { id: A.iso }, { cls: 'main', note: money(p), off: S.cash < p }) : '']; },
    licence: o => [`Get ${aLic(o.id)}`, `It’s ${km(o.d)} from ${esc(city(from))}, and yours covers ${km(Permits.reach(S))}.`, btn('See how', 'page', { v: 'permits' })] };
  const l = q.filter(o => !(o.kind === 'licence' && o.id === 2 && home && q[0].kind === 'region')).map(o => step[o.kind](o));
  return `<section class="lockbox"><h3>${icon('lock')}You can’t fly here yet</h3><ol>${l.map(([t, s, b], i) => `<li>${l.length > 1 ? `<i>${i + 1}</i>` : ''}<span><b>${t}</b><small>${s}</small></span>${b}</li>`).join('')}</ol></section>`;
}
// One line for the hover box
const lockLine = (S, from, c) => { const q = Permits.steps(S, from, c)[0]; return !q ? '' : q.kind === 'region' ? `Locked: ${CONTENT.REGIONS[q.id]} is closed to you` : q.kind === 'land' ? `Locked: traffic rights cost ${money(Permits.price(S, q.id))}` : `Beyond your licence, which covers ${km(Permits.reach(S))}`; };
// Which hub, if any, may open a route to this city
const barredFrom = (S, h, c) => !Sim.findRoute(S, h, c) && !Permits.may(S, h, c);
const licenceNote = S => S.rights.free || (S.rights.lic === LIC.length && S.rights.open.length === Object.keys(LANDS).length) ? '' : `<section><button type="button" class="note" data-do="page" data-v="permits">${icon('stamp')}<span><b>${licName(S.rights.lic)} licence.</b> You can fly ${upTo(Permits.reach(S))}${Permits.reach(S) < Infinity ? ', the dotted ring on the map,' : ''} to ${many(openCities(S), 'city', 'cities')} in ${many(S.rights.open.length, 'country', 'countries')}. See what opens next.</span></button></section>`;

// ---------- your next permit, among the goals on the map ----------
function permitRow(S) {
  const R = S.rights; if (R.free) return '';
  const row = (ic, title, body, b, done) => `<li data-k="permit" class="quest${done ? ' done' : ''}"><span class="qi">${icon(ic)}</span><div><b>${title}</b>${body}</div>${b}</li>`, see = `<button type="button" class="pin" data-do="page" data-v="permits" aria-label="Open Permits" data-tip="Open Permits">${icon('chevron-right')}</button>`;
  if (permitsReady(S)) return regionOrder(S).some(r => canOpenNow(S, r)) ? row('globe', 'You can open a new region', '<small>Choose which one.</small>', btn('Choose', 'page', { v: 'permits' }, { cls: 'claim' }), 1) : row('stamp', `${licName(R.lic + 1)} licence`, '<small>You meet every condition.</small>', btn('Apply', 'page', { v: 'permits' }, { cls: 'claim' }), 1);
  if (R.apply) return row('stamp', `${licName(R.apply.to)} licence`, `${meter((S.t - R.apply.from) / (R.apply.until - R.apply.from))}<small>The inspectors decide ${inDays(S, R.apply.until)}</small>`, see);
  if (R.lic >= LIC.length) return ''; const q = licAsks(S), next = q.find(o => !o.done);
  return row('stamp', `${licName(R.lic + 1)} licence`, `${meter(Sim.sum(q, o => Math.min(1, o.at / o.need)) / q.length)}<small>${next ? `${next.text}, ${next.now} so far` : `Save up ${money(LIC[R.lic].cost)}`}</small>`, see);
}

// ---------- choosing a home ----------
const startNote = D => { if (D.diff === 'free') return ''; const s = Permits.start(D.home), names = s.open.map(i => Permits.the(i)); return `<p class="note">${icon('stamp')}<span><b>You start with ${many(s.cities, 'city', 'cities')}</b> in ${esc(names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more countries` : Permits.and(names))}, up to ${km(s.km)} away. ${s.busy >= 6 ? 'Plenty of busy routes to begin with.' : s.busy >= 3 ? 'A few good routes to begin with.' : 'Few people travel here, so the first months are slow.'} The rest of the world opens as you grow.</span></p>`; };
const showStart = c => { const s = Permits.start(c); GameMap.opt.range = { code: c, km: s.km }; GameMap.opt.open = new Set(s.open.flatMap(i => LANDS[i].codes).filter(q => Sim.dist(c, q) <= s.km)); };

// ---------- what the engine tells us ----------
Sim.onLicence = (i, L) => moment({ art: gicon('permits'), title: `${L.name} licence granted`, sub: L.km === Infinity ? 'You can fly any distance.' : `You can now fly up to ${km(L.km)}.`, to: 'permits', ms: 4200, fx: el => { Sound.level(); Fx.confetti(el, 90); } });
Sim.onRegion = (r, n) => moment({ art: gicon('permits'), title: `${CONTENT.REGIONS[r]} is open`, sub: n ? `${many(n, 'country sells', 'countries sell')} traffic rights.` : 'You already have rights to every country there.', to: 'permits', ms: 3600, fx: el => { chime([523, 659, 784, 1047]); Fx.confetti(el, 60); } });
