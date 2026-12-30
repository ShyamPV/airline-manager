// Shared pieces of the interface: formatting, small components, DOM updates, tooltips and dialogs.
const $ = (s, el) => (el || document).querySelector(s);
const ui = {
  S: null, speed: 0, last: 1, page: 'map', sel: null, plan: null, dirty: true,
  sort: { routes: ['profit', -1], fleet: ['reg', 1], shop: 'seats', ideal: 'profit' }, filter: { cat: 'all', range: 0, q: '', ideal: false, at: '' }, shopTab: 'new', more: {}, toasts: [], seen: 0, cache: {},
  view: {}, moments: [], shown: 0, pick: 'a21n', tab: 'missions',
  prefs: Object.assign({ night: true, sound: true, globe: true, rivals: false, cards: true, ask: true }, JSON.parse(localStorage.getItem('airline-manager-prefs') || '{}')),
};
const act = {}, input = {}, dockView = {}, pageView = {};     // filled in by dock.js, pages.js and main.js
const AP = Sim.AP, TYPE = Sim.TYPE;

// ---------- words and numbers ----------
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n, d = 0) => Number(n).toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: 0 });
function money(n, sign) {
  const a = Math.abs(n), s = n < 0 && a >= 0.5 ? '−' : sign && n > 0 ? '+' : '';
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(a < 1e10 ? 2 : 1)}B`;
  if (a >= 999500) return `${s}$${(a / 1e6).toFixed(a < 1e7 ? 2 : a < 1e8 ? 1 : 0)}M`;
  if (a >= 1000) return `${s}$${Math.round(a / 1e3)}K`;
  return `${s}$${Math.round(a)}`;
}
const cls = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const signed = n => `<b class="${cls(Math.round(n))}">${money(n, true)}</b>`;
const pct = n => `${Math.round(n * 100)}%`;
const km = n => `${num(n)} km`;
const hrs = h => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
const nth = n => n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
const many = (n, one, more) => `${num(n)} ${n === 1 ? one : more || one + 's'}`;
const dayName = d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
const when = (S, t) => { const d = new Date(Date.UTC(2027, 0, 4) + t * 36e5); return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const inDays = (S, t) => { const d = Math.max(0, Math.ceil((t - S.t) / 24)); return d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`; };
const city = c => AP[c].city;
const full = t => t.full;
const cabin = c => c.box ? 'Seats out, all cargo' : [c.f && `${c.f} first`, c.j && `${c.j} business`, c.y && `${c.y} economy`].filter(Boolean).join(', ') || 'Freight only';

// ---------- small components ----------
const btn = (label, doIt, data = {}, o = {}) => `<button type="button" class="btn ${o.cls || ''}" data-do="${doIt}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}${o.off ? ' disabled' : ''}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''}${o.tip ? ` data-tip="${esc(o.tip)}"` : ''}>${o.icon ? icon(o.icon) : ''}${label ? `<span>${label}</span>` : ''}${o.note ? `<small>${o.note}</small>` : ''}</button>`;
const meter = (v, o = {}) => `<span class="meter ${o.cls || ''}" ${o.tip ? `data-tip="${esc(o.tip)}"` : ''}><i style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></i></span>`;
const facts = rows => `<dl class="facts">${rows.filter(Boolean).map(([k, v, tip]) => `<div${tip ? ` data-tip="${esc(tip)}"` : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const seg = (name, list, cur) => `<div class="seg" role="group">${list.map(([v, label, off]) => `<button type="button" data-do="${name}" data-v="${v}" aria-pressed="${v === cur}"${off ? ' disabled' : ''}>${label}</button>`).join('')}</div>`;
const stepper = (doIt, data, n, max, label) => { const d = Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join(''); return `<span class="step"><button type="button" data-do="${doIt}"${d} data-v="${n - 1}" aria-label="Fewer ${label}"${n <= 0 ? ' disabled' : ''}>${icon('minus')}</button><b>${n}</b><button type="button" data-do="${doIt}"${d} data-v="${n + 1}" aria-label="More ${label}"${n >= max ? ' disabled' : ''}>${icon('plus')}</button></span>`; };
const slider = (name, v, min, max, step, o = {}) => `<input type="range" data-in="${name}"${Object.entries(o.data || {}).map(([k, q]) => ` data-${k}="${esc(q)}"`).join('')} min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${esc(o.label || name)}" style="--f:${((v - min) / (max - min || 1) * 100).toFixed(1)}%"${max <= min ? ' disabled' : ''}>`;
const blocks = (v, n = 10) => { const on = Math.round(Math.max(0, Math.min(1, v)) * n); return `<span class="blocks">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</span>`; };
const pips = (l, max, label) => `<span class="pips" aria-label="${label || 'Level'} ${l} of ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span>`;
const GRADE_TIP = 'S is superb, D loses money. Half the grade is how full the flights are, half is how much of the income you keep.';
const gradeTag = (g, tip) => g ? `<span class="grade g${g}" aria-label="Grade ${g}"${tip ? ` data-tip="${GRADE_TIP}"` : ''}>${g}</span>` : `<span class="grade gN" aria-label="No grade yet">?</span>`;
const planeCache = new Map();
function planePic(t, o = {}) {
  const liv = ui.S ? ui.S.livery : ui.draft.livery, name = o.name === undefined ? (ui.S ? ui.S.name : ui.draft.name) : o.name;
  const key = [t.id, liv.p, liv.a, liv.body, liv.tail, name, o.scale || ''].join('|');
  let s = planeCache.get(key); if (!s) { if (planeCache.size > 600) planeCache.clear(); planeCache.set(key, s = Art.plane(t, liv, { name, scale: o.scale })); }
  return s;
}
// Finds a route or an aircraft on the map, straight from any list
const pin = (kind, id, name) => `<button type="button" class="pin" data-do="show${kind}" data-id="${id}" aria-label="Show ${esc(name)} on the map" data-tip="Show on the map">${icon('map-pin')}</button>`;
// The two sides of the business. Colour and icon always go together.
const SIDE = { pax: ['Passengers', 'users'], cargo: ['Cargo', 'package'] };
const sideOf = (t, cfg) => Sim.mainDeck(t, cfg) ? 'cargo' : 'pax';
const sideTag = k => `<i class="side ${k}" role="img" aria-label="${SIDE[k][0]}" data-tip="${SIDE[k][0]}">${icon(SIDE[k][1])}</i>`;
const vsNormal = v => { const n = Math.round((v - 1) * 100); return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}%`; };
const codes = (a, b) => `${a}<span class="to">${icon('arrow-right')}</span>${b}`;
const cached = (key, stamp, make) => { const c = ui.cache[key]; if (c && c.stamp === stamp) return c.v; const v = make(); ui.cache[key] = { stamp, v }; return v; };

// One week of an aircraft's timetable. Tall version names each destination.
function weekStrip(S, p, tall) {
  const list = Sim.cycles(S, p), now = S.t % 168, days = [1, 2, 3, 4, 5, 6].map(i => `M${i * 24} 0V10`).join('');
  if (!tall) {
    const d = list.map(c => `M${c.dep.toFixed(1)} 2h${c.bt.toFixed(1)}v6h-${c.bt.toFixed(1)}zM${(c.dep + c.bt + c.tt).toFixed(1)} 2h${c.bt.toFixed(1)}v6h-${c.bt.toFixed(1)}z`).join('');
    return `<svg class="strip" viewBox="0 0 168 10" preserveAspectRatio="none" aria-hidden="true"><path class="g" d="${days}"/><path class="b" d="${d}"/><path class="n" d="M${now.toFixed(1)} 0V10"/></svg>`;
  }
  return `<div class="week"><div class="days">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('')}</div>${p.rot.map(q => {
    const r = Sim.routeById(S, q.r); if (!r) return '';
    const mine = list.filter(c => c.r === q.r);
    return `<div class="lane"><b>${r.b}</b><svg viewBox="0 0 168 10" preserveAspectRatio="none" aria-hidden="true"><path class="g" d="${days}"/><path class="b" d="${mine.map(c => `M${c.dep.toFixed(1)} 1.5h${c.bt.toFixed(1)}v7h-${c.bt.toFixed(1)}z`).join('')}"/><path class="b r" d="${mine.map(c => `M${(c.dep + c.bt + c.tt).toFixed(1)} 1.5h${c.bt.toFixed(1)}v7h-${c.bt.toFixed(1)}z`).join('')}"/><path class="n" d="M${now.toFixed(1)} 0V10"/></svg></div>`;
  }).join('')}<p class="key"><i></i>Outbound <i class="r"></i>Return</p></div>`;
}

// ---------- updating the page without losing focus, scroll or hover ----------
function morph(el, html) {
  if (el.__html === html) return; el.__html = html;
  const t = document.createElement('template'); t.innerHTML = html; sync(el, t.content);
}
function sync(a, b) {
  const A = a.childNodes, B = [...b.childNodes];
  for (let i = 0; i < B.length; i++) {
    const x = A[i], y = B[i];
    if (!x) { a.appendChild(y); continue; }
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.dataset && y.dataset && x.dataset.k !== y.dataset.k)) { a.replaceChild(y, x); continue; }
    if (x.nodeType === 3) { if (x.data !== y.data) x.data = y.data; continue; }
    if (x.nodeType !== 1 || x.isEqualNode(y)) { if (x.nodeName === 'INPUT' && x !== document.activeElement && x.value !== y.value) x.value = y.value; continue; }
    if (x.nodeName.toLowerCase() === 'svg') { a.replaceChild(y, x); continue; }
    const live = x.dataset && x.dataset.live !== undefined;      // its text is animated elsewhere
    for (const { name } of [...x.attributes]) if (!y.hasAttribute(name)) x.removeAttribute(name);
    for (const { name, value } of [...y.attributes]) if (x.getAttribute(name) !== value) x.setAttribute(name, value);
    if (live) continue;
    if (x.nodeName === 'INPUT') { if (x !== document.activeElement || x.type === 'checkbox') x.value = y.getAttribute('value') || ''; if (x.type === 'checkbox') x.checked = y.hasAttribute('checked'); continue; }
    if (x.nodeName === 'SELECT') { sync(x, y); const o = [...x.options].find(q => q.hasAttribute('selected')); if (o && x !== document.activeElement) x.value = o.value; continue; }
    sync(x, y);
  }
  while (A.length > B.length) a.removeChild(a.lastChild);
}

// ---------- colours: the whole interface wears the airline's livery ----------
const mixTo = (hex, to, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(to.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const lift = (hex, min) => { for (let i = 0; i < 20 && Art.lum(hex) < min; i++) hex = mixTo(hex, '#ffffff', 0.12); return hex; };
function paint(liv) {
  const r = document.documentElement.style;
  // A light main colour with a dark accent (yellow and navy, say) lets the accent colour the night sky instead.
  let safe = Art.lum(liv.p) > 0.4 && Art.lum(liv.a) < 0.12 && Art.lum(liv.a) > 0.004 ? liv.a : liv.p; for (let i = 0; i < 20 && 1.05 / (Art.lum(safe) + 0.05) < 4.6; i++) safe = mixTo(safe, '#000000', 0.12);
  // Buttons use whichever livery colour stands out on dark panels.
  const cta = Art.lum(liv.a) >= 0.24 ? liv.a : Art.lum(liv.p) >= 0.24 ? liv.p : lift(liv.a, 0.24), hi = lift(cta, 0.32);
  for (const [k, v] of Object.entries({ p: liv.p, pi: Art.inkOn(liv.p), a: liv.a, ai: Art.inkOn(liv.a), ps: safe, cta, ctai: Art.inkOn(cta), hi })) r.setProperty('--' + k, v);
  GameMap.palette = { p: safe, line: hi };
}

// ---------- tooltip, dialog, toasts, sound ----------
const tip = $('#tip');
function showTip(html, x, y) { tip.innerHTML = html; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x + 14)) + 'px'; tip.style.top = (y + 18 + r.height > innerHeight - 8 ? Math.max(8, y - r.height - 12) : y + 18) + 'px'; }
const hideTip = () => { tip.hidden = true; };
document.addEventListener('pointerover', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && e.pointerType === 'mouse') showTip(esc(t.dataset.tip).replace(/\n/g, '<br>'), e.clientX, e.clientY); else if (e.target.closest && !e.target.closest('#map')) hideTip(); });
document.addEventListener('focusin', e => { const t = e.target.closest('[data-tip]'); if (t && e.target.matches(':focus-visible')) { const r = t.getBoundingClientRect(); showTip(esc(t.dataset.tip).replace(/\n/g, '<br>'), r.left, r.bottom - 14); } else hideTip(); });

function dialog(html, wide) { const d = $('#dlg'); d.className = wide ? 'wide' : ''; d.__html = null; d.innerHTML = html; if (!d.open) d.showModal(); }
const closeDialog = () => { const d = $('#dlg'); if (d.open) d.close(); };
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') closeDialog(); });
let onYes = null;
function confirmBox(title, text, yes, fn, danger) { onYes = fn; dialog(`<h2>${title}</h2><p>${text}</p><div class="row end">${btn('Cancel', 'close')}${btn(yes, 'yes', {}, { cls: danger ? 'danger' : 'main' })}</div>`); }
act.close = closeDialog; act.yes = () => { closeDialog(); const f = onYes; onYes = null; if (f) f(); };

function toast(text, kind = 'info', ref) { ui.toasts.push({ id: Math.random(), text, kind, ref, until: performance.now() + 6500 }); if (ui.toasts.length > 3) ui.toasts.shift(); drawToasts(); }
function drawToasts() {
  const now = performance.now(); ui.toasts = ui.toasts.filter(t => t.until > now);
  const ic = { good: 'trending-up', bad: 'triangle-alert', plane: 'plane', route: 'route', goal: 'trophy', info: 'info', no: 'triangle-alert', cargo: 'package' };
  morph($('#toasts'), ui.toasts.map(t => `<button type="button" class="toast ${t.kind}" data-k="${t.id}" data-do="ref" data-ref='${esc(JSON.stringify(t.ref || null))}'>${icon(ic[t.kind] || 'info')}<span>${esc(t.text)}</span></button>`).join(''));
}
// Runs an action, and says why if it can't be done.
function attempt(res, good) { if (!res.ok) { toast(res.why, 'no'); Sound.no(); } else if (good) toast(good, 'good'); ui.dirty = true; return res.ok; }
const savePrefs = () => localStorage.setItem('airline-manager-prefs', JSON.stringify(ui.prefs));
