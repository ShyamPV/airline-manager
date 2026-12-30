// The world: a globe you can spin, or a flat map. Two canvases: land underneath, everything that moves on top.
(function (root) {
  const RAD = Math.PI / 180, DEG = 180 / Math.PI, TAU = Math.PI * 2;
  const LAND = '#a5cf78', COAST = '#eaf3c9', ICE = '#f1f7fb', BORDER = 'rgba(52,92,40,.34)', GRID = 'rgba(255,255,255,.1)', INK = '#0a1628', CASE = 'rgba(6,18,38,.6)';
  let base, top, bctx, tctx, w = 0, h = 0, dpr = 1, S = null, pal = { p: '#0b5563', ink: '#ffffff', line: '#ff9a3d' };
  const view = { mode: 'globe', lon: 10, lat: 25, k: 1 }, inset = { r: 0, b: 0, tr: 0, tb: 0 };
  let dirty = true, anim = null, spin = null, hover = null, floats = [], bursts = [];
  const opt = { night: true, rivals: false, traffic: true, sel: null, preview: null, range: null, focusPlane: null };
  const on = {};
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
  const miller = lat => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * RAD)) * DEG;
  const unmiller = y => 2.5 * (Math.atan(Math.exp(0.8 * y * RAD)) - Math.PI / 4) * DEG;
  const vec = (lon, lat) => { const c = Math.cos(lat * RAD); return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)]; };

  // ---------- geometry, prepared once ----------
  const prep = list => list.map(d => {
    const n = d.length / 2, g = new Float32Array(n * 3), m = new Float32Array(n * 2);
    let x = 0, y = 0, lo = 1e9, hi = -1e9;
    for (let i = 0; i < n; i++) {
      x += d[i * 2]; y += d[i * 2 + 1];
      const lon = x / 100, lat = clamp(y / 100, -89.9, 89.9), v = vec(lon, lat);
      g.set(v, i * 3); m[i * 2] = lon; m[i * 2 + 1] = miller(lat); lo = Math.min(lo, lon); hi = Math.max(hi, lon);
    }
    let my = 0; for (let i = 0; i < n; i++) my += Math.asin(g[i * 3 + 2]) * DEG / n;
    const mx = (lo + hi) / 2;
    return { n, g, m, lo, hi, ice: my < -62 || (my > 60 && mx > -60 && mx < -22 && n > 60) };
  });
  const land = prep(WORLD.land), borders = prep(WORLD.borders);
  const grid = [];
  for (let lon = -180; lon < 180; lon += 30) { const g = []; for (let lat = -80; lat <= 80; lat += 5) g.push(...vec(lon, lat)); grid.push({ g, lon }); }
  for (let lat = -60; lat <= 60; lat += 30) { const g = []; for (let lon = -180; lon <= 180; lon += 5) g.push(...vec(lon, lat)); grid.push({ g, lat }); }
  const APS = Sim.AIRPORTS.map(a => ({ a, v: vec(a.lon, a.lat), my: miller(a.lat), x: 0, y: 0, vis: false }));
  const byCode = Object.fromEntries(APS.map(o => [o.a.code, o]));
  // City lights for the night side: a scatter of points around every airport, more of them where more people fly.
  const lights = []; { let q = 7; const rn = () => (q = (q * 16807) % 2147483647) / 2147483647; for (const o of APS) { if (o.a.pax < 1) continue; const n = o.a.pax < 3 ? 1 : 2 + Math.round(Math.sqrt(o.a.pax) * 0.9); for (let i = 0; i < n; i++) { const d = i ? Math.pow(rn(), 1.6) * (0.5 + Math.sqrt(o.a.pax) * 0.32) : 0, t = rn() * TAU, lat = o.a.lat + Math.sin(t) * d, lon = o.a.lon + Math.cos(t) * d / Math.max(0.3, Math.cos(o.a.lat * RAD)); lights.push({ v: vec(lon, lat), lon, my: miller(lat), s: 1 + rn() * 1.1 + (i ? 0 : 0.8), w: 0.45 + rn() * 0.55 }); } } }
  const stars = []; { let q = 99; const rn = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 260; i++) stars.push([rn(), rn(), 0.5 + rn() * 1.1, 0.2 + rn() * 0.7]); }

  const arcs = {};
  function arc(a, b) {
    const key = a + b; if (arcs[key]) return arcs[key];
    const A = byCode[a].v, B = byCode[b].v, om = Math.acos(clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1)), so = Math.sin(om) || 1e-6;
    const at = t => { const p = Math.sin((1 - t) * om) / so, q = Math.sin(t * om) / so; return [A[0] * p + B[0] * q, A[1] * p + B[1] * q, A[2] * p + B[2] * q]; };
    const n = 14 + Math.round(om * DEG / 2.2), pts = [], lift = 0.006 + om / Math.PI * 0.11;
    let last = null;
    for (let i = 0; i <= n; i++) {
      const v = at(i / n), lat = Math.asin(clamp(v[2], -1, 1)) * DEG; let lon = Math.atan2(v[1], v[0]) * DEG;
      if (last !== null) lon = last + wrap(lon - last); last = lon;
      const l = 1 + lift * Math.sin(Math.PI * i / n);
      pts.push([v[0] * l, v[1] * l, v[2] * l, lon, miller(lat)]);
    }
    return (arcs[key] = { at, pts, lift, om });
  }

  // ---------- projection ----------
  let R = 1, cx = 0, cy = 0, ppd = 1, E, N, U, ym0 = 0;
  function setup() {
    cx = (w - inset.r) / 2; cy = (h - inset.b) / 2;
    if (view.mode === 'globe') {
      R = Math.min(w - inset.r, h - inset.b) * 0.445 * view.k; ppd = R * RAD;
      const l = view.lon * RAD, f = view.lat * RAD, sl = Math.sin(l), cl = Math.cos(l), sf = Math.sin(f), cf = Math.cos(f);
      E = [-sl, cl, 0]; N = [-sf * cl, -sf * sl, cf]; U = [cf * cl, cf * sl, sf];
    } else {
      ppd = Math.max(w / 360, h / 176) * view.k;
      const half = h / 2 / ppd, lo = miller(-58) + half, hi = miller(83) - half;
      ym0 = clamp(miller(view.lat), Math.min(lo, hi), Math.max(lo, hi)); view.lat = unmiller(ym0);
    }
  }
  // Returns [x, y, visible]
  function project(v, lon, my) {
    if (view.mode === 'globe') {
      const x = E[0] * v[0] + E[1] * v[1], y = N[0] * v[0] + N[1] * v[1] + N[2] * v[2], z = U[0] * v[0] + U[1] * v[1] + U[2] * v[2];
      return [cx + R * x, cy - R * y, z > 0 || x * x + y * y > 1];
    }
    return [cx + wrap(lon - view.lon) * ppd, cy - (my - ym0) * ppd, true];
  }
  function unproject(px, py) {
    if (view.mode === 'globe') {
      const x = (px - cx) / R, y = (cy - py) / R, q = x * x + y * y; if (q > 1) return null;
      const z = Math.sqrt(1 - q), v = [0, 1, 2].map(i => E[i] * x + N[i] * y + U[i] * z);
      return { lon: Math.atan2(v[1], v[0]) * DEG, lat: Math.asin(clamp(v[2], -1, 1)) * DEG };
    }
    return { lon: wrap(view.lon + (px - cx) / ppd), lat: unmiller(ym0 + (cy - py) / ppd) };
  }

  // ---------- the land layer ----------
  function drawBase() {
    const c = bctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.lineJoin = 'round';
    if (view.mode === 'globe') {
      c.fillStyle = '#fff'; for (const t of stars) { c.globalAlpha = t[3]; const x = ((t[0] * w - view.lon * t[2] * 1.2) % w + w) % w; c.fillRect(x, t[1] * h, t[2], t[2]); } c.globalAlpha = 1;
      const air = c.createRadialGradient(cx, cy, R * 0.97, cx - R * 0.02, cy - R * 0.03, R * 1.13);
      air.addColorStop(0, 'rgba(150,215,255,.75)'); air.addColorStop(0.25, 'rgba(110,190,255,.34)'); air.addColorStop(1, 'rgba(90,170,255,0)');
      c.fillStyle = air; c.beginPath(); c.arc(cx, cy, R * 1.14, 0, TAU); c.fill();
      const sea = c.createRadialGradient(cx - R * 0.34, cy - R * 0.4, R * 0.1, cx, cy, R);
      sea.addColorStop(0, '#4db4e6'); sea.addColorStop(0.55, '#2b8ecb'); sea.addColorStop(1, '#175d99');
      c.fillStyle = sea; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
      c.save(); c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.clip();
      c.strokeStyle = GRID; c.lineWidth = 1; c.beginPath();
      for (const q of grid) { let pen = false; for (let i = 0; i < q.g.length; i += 3) { const x = E[0] * q.g[i] + E[1] * q.g[i + 1], y = N[0] * q.g[i] + N[1] * q.g[i + 1] + N[2] * q.g[i + 2], z = U[0] * q.g[i] + U[1] * q.g[i + 1] + U[2] * q.g[i + 2]; if (z < 0) { pen = false; continue; } pen ? c.lineTo(cx + R * x, cy - R * y) : c.moveTo(cx + R * x, cy - R * y); pen = true; } }
      c.stroke();
      paintLand(c, (q, r) => globeRing(q, r), 'evenodd');
      c.strokeStyle = BORDER; c.lineWidth = 0.8; c.beginPath();
      for (const r of borders) { const g = r.g; let pen = false; for (let i = 0; i < r.n * 3; i += 3) { if (U[0] * g[i] + U[1] * g[i + 1] + U[2] * g[i + 2] < 0) { pen = false; continue; } const x = cx + R * (E[0] * g[i] + E[1] * g[i + 1]), y = cy - R * (N[0] * g[i] + N[1] * g[i + 1] + N[2] * g[i + 2]); pen ? c.lineTo(x, y) : c.moveTo(x, y); pen = true; } }
      c.stroke();
      const sh = c.createRadialGradient(cx - R * 0.3, cy - R * 0.36, R * 0.35, cx, cy, R * 1.01);
      sh.addColorStop(0, 'rgba(255,255,255,.2)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(0.82, 'rgba(6,30,70,.14)'); sh.addColorStop(1, 'rgba(4,20,56,.52)');
      c.fillStyle = sh; c.fillRect(cx - R, cy - R, R * 2, R * 2); c.restore();
    } else {
      c.fillStyle = '#2b8ecb'; c.fillRect(0, 0, w, h);
      c.strokeStyle = GRID; c.lineWidth = 1; c.beginPath();
      for (const q of grid) { if (q.lat !== undefined) { const y = cy - (miller(q.lat) - ym0) * ppd; c.moveTo(0, y); c.lineTo(w, y); } else { const x = cx + wrap(q.lon - view.lon) * ppd; c.moveTo(x, 0); c.lineTo(x, h); } }
      c.stroke();
      paintLand(c, (q, r) => flatLines(q, [r], true), 'nonzero');
      c.beginPath(); flatLines(c, borders, false); c.strokeStyle = BORDER; c.lineWidth = 0.8; c.stroke();
    }
    if (opt.rivals && S) {
      c.lineWidth = 0.8; c.globalAlpha = 0.75;
      for (const v of S.rivals) { if (v.dead) continue; c.strokeStyle = v.color; c.beginPath(); for (const q of v.routes) arcPath(c, q.a, q.b); c.stroke(); }
      c.globalAlpha = 1;
    }
  }
  // Land sits a little above the sea: a shadow first, then the ground, then a sandy coast.
  function paintLand(c, trace, rule) {
    const green = new Path2D(), ice = new Path2D(); for (const r of land) trace(r.ice ? ice : green, r);
    const z = clamp(view.k, 1, 4);
    for (const [p, col] of [[green, LAND], [ice, ICE]]) { c.save(); c.translate(0, 1.6 * z); c.fillStyle = 'rgba(6,44,84,.34)'; c.fill(p, rule); c.restore(); c.fillStyle = col; c.fill(p, rule); c.strokeStyle = col === ICE ? '#fff' : COAST; c.lineWidth = Math.min(2, 0.8 + z * 0.25); c.stroke(p); }
  }
  function globeRing(c, r) {
    const g = r.g, n = r.n * 3; let any = false;
    for (let i = 0; i < n; i += 9) if (U[0] * g[i] + U[1] * g[i + 1] + U[2] * g[i + 2] > -0.05) { any = true; break; }
    if (!any) return;
    for (let i = 0; i < n; i += 3) {
      let x = E[0] * g[i] + E[1] * g[i + 1], y = N[0] * g[i] + N[1] * g[i + 1] + N[2] * g[i + 2];
      if (U[0] * g[i] + U[1] * g[i + 1] + U[2] * g[i + 2] < 0) { const m = 1 / Math.max(1e-6, x * x + y * y); x *= m; y *= m; }   // behind the globe: mirror it outside the edge
      i ? c.lineTo(cx + R * x, cy - R * y) : c.moveTo(cx + R * x, cy - R * y);
    }
    c.closePath();
    // A coastline around the point directly behind us ends up inside out, so a circle round everything flips it back.
    if (inRing(r, view.lon + 180, miller(-view.lat))) { c.moveTo(cx + R * 1.5, cy); c.arc(cx, cy, R * 1.5, 0, TAU); }
  }
  function inRing(r, lon, y) {
    const m = r.m, n = r.n * 2; let hit = false;
    while (lon > r.hi) lon -= 360; while (lon < r.lo) lon += 360; if (lon > r.hi) return false;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) if ((m[i + 1] > y) !== (m[j + 1] > y) && lon < (m[j] - m[i]) * (y - m[i + 1]) / (m[j + 1] - m[i + 1]) + m[i]) hit = !hit;
    return hit;
  }
  function flatLines(c, list, close) {
    const half = w / 2 / ppd + 2, off = cx - w / 2;
    for (const sh of [-720, -360, 0, 360, 720]) for (const r of list) {
      const lo = r.lo + sh - view.lon, hi = r.hi + sh - view.lon;
      if (hi < -half - off / ppd - 2 || lo > half - off / ppd + 2) continue;
      const m = r.m; for (let i = 0; i < r.n * 2; i += 2) { const x = cx + (m[i] + sh - view.lon) * ppd, y = cy - (m[i + 1] - ym0) * ppd; i ? c.lineTo(x, y) : c.moveTo(x, y); }
      if (close) c.closePath();
    }
  }

  function arcPath(c, a, b) {
    const q = arc(a, b).pts;
    if (view.mode === 'globe') {
      let pen = false;
      for (const v of q) {
        const x = E[0] * v[0] + E[1] * v[1], y = N[0] * v[0] + N[1] * v[1] + N[2] * v[2], z = U[0] * v[0] + U[1] * v[1] + U[2] * v[2];
        if (z < 0 && x * x + y * y < 1) { pen = false; continue; }
        pen ? c.lineTo(cx + R * x, cy - R * y) : c.moveTo(cx + R * x, cy - R * y); pen = true;
      }
    } else {
      const d0 = wrap(q[0][3] - view.lon) - q[0][3], ends = d0 + q[q.length - 1][3];
      for (const sh of ends > 180 ? [0, -360] : ends < -180 ? [0, 360] : [0]) q.forEach((v, i) => { const x = cx + (v[3] + d0 + sh) * ppd, y = cy - (v[4] - ym0) * ppd; i ? c.lineTo(x, y) : c.moveTo(x, y); });
    }
  }

  // ---------- night ----------
  const nc = document.createElement('canvas'), nx = nc.getContext('2d'); let nkey = '', sun = null;
  function night() {
    const d = Sim.date(S), hr = S.t % 24, doy = (d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
    const lonS = 180 - hr * 15, dec = -23.44 * Math.cos(TAU * (doy + 10) / 365.25), sv = sun = vec(lonS, dec);
    const st = 7, W = Math.ceil(w / st), H = Math.ceil(h / st), key = [W, H, view.mode, view.lon.toFixed(2), view.lat.toFixed(2), view.k.toFixed(3), cx, Math.round(lonS), Math.round(dec)].join();
    if (key !== nkey) {
      nkey = key; if (nc.width !== W || nc.height !== H) { nc.width = W; nc.height = H; }
      const im = nx.createImageData(W, H), D = im.data;
      const put = (i, s) => { const t = clamp((0.1 - s) / 0.3, 0, 1); D[i] = 5; D[i + 1] = 14; D[i + 2] = 44; D[i + 3] = t * t * (3 - 2 * t) * 158; };
      if (view.mode === 'globe') {
        const a = E[0] * sv[0] + E[1] * sv[1], b = N[0] * sv[0] + N[1] * sv[1] + N[2] * sv[2], c = U[0] * sv[0] + U[1] * sv[1] + U[2] * sv[2];
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = (i * st + st / 2 - cx) / R, y = (cy - j * st - st / 2) / R, q = x * x + y * y; if (q < 1.1) put((j * W + i) * 4, a * x + b * y + c * Math.sqrt(Math.max(0, 1 - q))); }
      } else for (let j = 0; j < H; j++) { const lat = unmiller(ym0 + (cy - j * st - st / 2) / ppd) * RAD, sl = Math.sin(lat) * sv[2], cl = Math.cos(lat) * Math.cos(dec * RAD); for (let i = 0; i < W; i++) put((j * W + i) * 4, sl + cl * Math.cos((view.lon + (i * st + st / 2 - cx) / ppd - lonS) * RAD)); }
      nx.putImageData(im, 0, 0);
    }
    const c = tctx; c.save(); if (view.mode === 'globe') { c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.clip(); }
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(nc, 0, 0, W * st, H * st); c.restore();
    const z = clamp(Math.pow(ppd / 7, 0.35), 0.8, 2); c.fillStyle = '#ffd98a';
    for (const l of lights) {
      const s = l.v[0] * sun[0] + l.v[1] * sun[1] + l.v[2] * sun[2]; if (s > -0.03) continue;
      if (view.mode === 'globe' && U[0] * l.v[0] + U[1] * l.v[1] + U[2] * l.v[2] < 0.05) continue;
      const q = project(l.v, l.lon, l.my); if (q[0] < 0 || q[1] < 0 || q[0] > w || q[1] > h) continue;
      c.globalAlpha = Math.min(1, -s * 5) * l.w; const k = l.s * z; c.fillRect(q[0] - k / 2, q[1] - k / 2, k, k);
    }
    c.globalAlpha = 1;
  }

  // ---------- aircraft seen from above, nose to the right, one unit long ----------
  const shape = d => new Path2D(d);
  const JET = shape('M.5 0C.5-.035.44-.055.38-.055L.14-.058-.09-.46-.17-.46-.07-.055-.32-.045-.41-.19-.47-.19-.43 0-.47.19-.41.19-.32.045-.07.055-.17.46-.09.46.14.058.38.055C.44.055.5.035.5 0Z');
  const QUAD = shape('M.5 0C.5-.045.44-.07.38-.07L.17-.07.1-.19.15-.19.15-.24.06-.24.01-.32.06-.32.06-.37-.02-.37-.09-.5-.17-.5-.06-.07-.31-.055-.41-.2-.48-.2-.43 0-.48.2-.41.2-.31.055-.06.07-.17.5-.09.5-.02.37.06.37.06.32.01.32.06.24.15.24.15.19.1.19.17.07.38.07C.44.07.5.045.5 0Z');
  const PROP = shape('M.48 0C.48-.05.42-.07.34-.07L.16-.07.15-.16.24-.17.24-.23.14-.24.11-.52.03-.52-.02-.07-.32-.045-.35-.2-.44-.2-.45 0-.44.2-.35.2-.32.045-.02.07.03.52.11.52.14.24.24.23.24.17.15.16.16.07.34.07C.42.07.48.05.48 0Z');
  const DELTA = shape('M.52 0L.3-.03.05-.06-.3-.27-.42-.27-.4-.03-.47 0-.4.03-.42.27-.3.27.05.06.3.03Z');
  const glyph = t => t.cat === 'sst' ? [DELTA, 26] : t.art.eng === 'j4' ? [QUAD, t.cat === 'wb' || t.cat === 'f' ? 29 : 20] : t.cat === 'prop' || t.art.eng[0] === 'p' ? [PROP, 17] : [JET, t.mtow > 150 ? 26 : t.mtow > 60 ? 21 : 18];

  // ---------- the moving layer ----------
  const hitPlanes = [];
  function drawTop(now) {
    const c = tctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    for (const o of APS) { const q = project(o.v, o.a.lon, o.my); o.x = q[0]; o.y = q[1]; o.vis = q[2] && (view.mode !== 'globe' || U[0] * o.v[0] + U[1] * o.v[1] + U[2] * o.v[2] > 0.02) && o.x > -40 && o.x < w + 40 && o.y > -30 && o.y < h + 30; }
    hitPlanes.length = 0;
    if (!S) { if (opt.range && !opt.plain) rangeRing(c, opt.range); return airports(c, null, now); }
    if (opt.night && opt.calm !== true) night();
    c.lineCap = 'round'; c.lineJoin = 'round';
    const x = Sim.X(S), sel = opt.sel || {}, dim = sel.route || sel.plane || opt.preview;
    const selPlane = sel.plane && x.plane.get(sel.plane), hot = id => sel.route === id || (selPlane && selPlane.rot.some(q => q.r === id)) || (sel.city && !dim && (r => r && (r.a === sel.city || r.b === sel.city))(x.route.get(id)));
    const anyHot = dim || (sel.city && (x.at[sel.city] || []).length);
    // Your routes, cased in dark so they read over land, sea and night
    const draw = (list, width, alpha) => {
      if (!list.length) return;
      c.globalAlpha = alpha; c.strokeStyle = CASE; c.lineWidth = width + 2.6; c.beginPath(); for (const r of list) arcPath(c, r.a, r.b); c.stroke();
      c.globalAlpha = alpha; c.strokeStyle = pal.line; c.lineWidth = width; c.beginPath(); for (const r of list) if (x.freq.get(r.id)) arcPath(c, r.a, r.b); c.stroke();
      const idle = list.filter(r => !x.freq.get(r.id)); if (idle.length) { c.setLineDash([2, 6]); c.beginPath(); for (const r of idle) arcPath(c, r.a, r.b); c.stroke(); c.setLineDash([]); }
      c.globalAlpha = 1;
    };
    const many = S.routes.length > 60 ? 0.75 : 1, cold = S.routes.filter(r => !hot(r.id)), warm = S.routes.filter(r => hot(r.id));
    draw(cold.filter(r => x.freq.get(r.id) < 14), 1.3 * many, anyHot ? 0.28 : 0.95); draw(cold.filter(r => x.freq.get(r.id) >= 14), 2 * many, anyHot ? 0.28 : 0.95); draw(warm, 3.2, 1);
    if (warm.length && warm.length < 80) { c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.setLineDash([3, 15]); c.lineDashOffset = -now / 38; c.globalAlpha = 0.9; c.beginPath(); for (const r of warm) if (x.freq.get(r.id)) arcPath(c, r.a, r.b); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    if (opt.range) rangeRing(c, opt.range);
    if (opt.preview) {
      c.strokeStyle = CASE; c.lineWidth = 7; c.beginPath(); arcPath(c, opt.preview.a, opt.preview.b); c.stroke();
      c.strokeStyle = '#fff'; c.lineWidth = 3; c.setLineDash([7, 7]); c.lineDashOffset = -now / 45; c.beginPath(); arcPath(c, opt.preview.a, opt.preview.b); c.stroke(); c.setLineDash([]);
    }
    weather(c, x, now);
    airports(c, x, now);
    // Aircraft
    const z = clamp(Math.pow(ppd / 7, 0.3), 0.75, 1.7);
    if (opt.traffic || selPlane) for (const p of S.planes) {
      if (!opt.traffic && p !== selPlane) continue;
      const q = Sim.where(S, p); if (!q.a) { if (p === selPlane) parked(c, byCode[q.at], p, z); continue; }
      const A = arc(q.a, q.b), v = A.at(q.f), v2 = A.at(Math.min(1, q.f + 0.004)), v1 = q.f > 0.995 ? A.at(q.f - 0.004) : null;
      const l = view.mode === 'globe' ? 1 + A.lift * Math.sin(Math.PI * q.f) : 1, P = u => project([u[0] * l, u[1] * l, u[2] * l], Math.atan2(u[1], u[0]) * DEG, miller(Math.asin(clamp(u[2], -1, 1)) * DEG));
      const s = P(v); if (!s[2] || s[0] < -20 || s[0] > w + 20 || s[1] < -20 || s[1] > h + 20) continue;
      const e = v1 ? P(v1) : P(v2), ang = v1 ? Math.atan2(s[1] - e[1], s[0] - e[0]) : Math.atan2(e[1] - s[1], e[0] - s[0]);
      const [g, size] = glyph(Sim.TYPE[p.type]), me = p === selPlane, k = size * 1.22 * z * (me ? 1.35 : 1) * (S.planes.length > 120 ? 0.75 : 1);
      hitPlanes.push([s[0], s[1], p.id]);
      if (me) { c.fillStyle = 'rgba(255,255,255,.22)'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(s[0], s[1], k * 0.82, 0, TAU); c.fill(); c.stroke(); }
      const high = Math.sin(Math.PI * q.f) * 9 * z + 2; c.save(); c.globalAlpha = 0.28; c.translate(s[0] + high * 0.35, s[1] + high); c.rotate(ang); c.scale(k * 0.94, k * 0.94); c.fillStyle = '#041022'; c.fill(g); c.restore();
      c.save(); c.globalAlpha = anyHot && !me && !hot(q.route) ? 0.35 : 1; c.translate(s[0], s[1]); c.rotate(ang); c.scale(k, k); c.lineWidth = 3.6 / k; c.strokeStyle = pal.p; c.stroke(g); c.fillStyle = '#fff'; c.fill(g); c.restore();
      if (me) opt.at = s;
    }
    // Money floating up from arrivals
    floats = floats.filter(f => now - f.t0 < 1700); c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '800 15px Archivo, sans-serif';
    for (const f of floats) {
      const o = byCode[f.c]; if (!o.vis) continue; const t = (now - f.t0) / 1700, y = o.y - 20 - 34 * (1 - Math.pow(1 - t, 3)), pop = Math.min(1, t * 9), tw = c.measureText(f.s).width, x0 = o.x - (tw + 18) / 2;
      c.globalAlpha = t > 0.65 ? (1 - t) / 0.35 : 1; c.save(); c.translate(o.x, y); c.scale(pop, pop); c.translate(-o.x, -y);
      if (f.v >= 0) { c.beginPath(); c.arc(x0 + 6, y, 7, 0, TAU); c.fillStyle = '#ffcf4a'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#a86a00'; c.stroke(); }
      c.lineWidth = 4; c.strokeStyle = 'rgba(6,18,38,.8)'; c.lineJoin = 'round'; c.strokeText(f.s, x0 + 18, y); c.fillStyle = f.v < 0 ? '#ff9d8f' : '#fff'; c.fillText(f.s, x0 + 18, y); c.restore();
    }
    c.textBaseline = 'alphabetic';
    c.globalAlpha = 1;
  }

  // The chosen aircraft while it stands at an airport
  function parked(c, o, p, z) {
    if (!o || !o.vis) return; const [g, size] = glyph(Sim.TYPE[p.type]), k = size * 1.5 * z, y = o.y - k * 0.82 - 15;
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(o.x, y + k * 0.82); c.lineTo(o.x, o.y - 4); c.stroke();
    c.fillStyle = 'rgba(8,24,48,.72)'; c.beginPath(); c.arc(o.x, y, k * 0.82, 0, TAU); c.fill(); c.stroke();
    c.save(); c.translate(o.x, y); c.rotate(-Math.PI / 4); c.scale(k, k); c.lineWidth = 3.6 / k; c.strokeStyle = pal.p; c.stroke(g); c.fillStyle = '#fff'; c.fill(g); c.restore(); hitPlanes.push([o.x, y, p.id]);
  }
  function rangeRing(c, r) {
    const o = byCode[r.code], ang = r.km / 6371; if (ang >= Math.PI * 0.98) return;
    const v = o.v, up = Math.abs(v[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nm = a => { const l = Math.hypot(...a); return a.map(q => q / l); };
    const e = nm(cr(up, v)), n = cr(v, e); c.beginPath(); let pen = false, lx = 0;
    for (let i = 0; i <= 120; i++) {
      const t = i / 120 * TAU, q = [0, 1, 2].map(k => v[k] * Math.cos(ang) + (e[k] * Math.cos(t) + n[k] * Math.sin(t)) * Math.sin(ang));
      const s = project(q, Math.atan2(q[1], q[0]) * DEG, miller(clamp(Math.asin(clamp(q[2], -1, 1)) * DEG, -85, 85)));
      const vis = view.mode !== 'globe' || U[0] * q[0] + U[1] * q[1] + U[2] * q[2] > 0;
      if (!vis || (pen && view.mode === 'flat' && Math.abs(s[0] - lx) > w / 2)) { pen = false; if (!vis) continue; }
      pen ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); pen = true; lx = s[0];
    }
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2; c.setLineDash([2, 7]); c.stroke(); c.setLineDash([]);
  }

  // A filled circle of a given size on the ground, in either view. Returns false if its middle is out of sight.
  const spot = (lat, lon) => { const a = lat * RAD, b = lon * RAD, v = [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)]; return { v, s: project(v, lon, miller(lat)) }; };
  function disc(c, v, km) {
    const ang = km / 6371, up = Math.abs(v[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nm = a => { const l = Math.hypot(...a); return a.map(q => q / l); }, e = nm(cr(up, v)), n = cr(v, e);
    c.beginPath(); let lx = null;
    for (let i = 0; i < 48; i++) { const t = i / 48 * TAU, q = [0, 1, 2].map(k => v[k] * Math.cos(ang) + (e[k] * Math.cos(t) + n[k] * Math.sin(t)) * Math.sin(ang)), s = project(q, Math.atan2(q[1], q[0]) * DEG, miller(clamp(Math.asin(clamp(q[2], -1, 1)) * DEG, -85, 85))); if (lx !== null && view.mode === 'flat' && Math.abs(s[0] - lx) > w / 2) s[0] += s[0] < lx ? 360 * ppd : -360 * ppd; i ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); lx = s[0]; }
    c.closePath();
  }
  const SKY = { cyclone: ['140,190,255', 0.2], ash: ['96,84,78', 0.5], freeze: ['225,242,255', 0.3], heat: ['255,150,60', 0.24] };
  let hitEvents = [];
  function weather(c, x, now) {
    hitEvents = []; if (!S.world) return; const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const e of S.world) {
      if (!e.at) continue; const at = e.path ? Sim.live.storm(e, S.t) : e.at, P = spot(at[0], at[1]), [rgb, op] = SKY[e.id] || SKY.heat, on = opt.event === e;
      if (e.path) {   // where it is going, one dot a day
        c.lineWidth = 2.5; c.strokeStyle = `rgba(255,255,255,${on ? 0.95 : 0.6})`; c.setLineDash([2, 7]); c.lineCap = 'round'; c.beginPath(); let l = null;
        for (let t = S.t; t <= e.until; t += 6) { const q = Sim.live.storm(e, t), s = spot(q[0], q[1]).s; if (s[2]) l && Math.abs(s[0] - l[0]) < w / 2 ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); l = s[2] ? s : null; } c.stroke(); c.setLineDash([]);
        c.fillStyle = '#fff'; for (let t = (Math.floor(S.t / 24) + 1) * 24; t <= e.until; t += 24) { const q = Sim.live.storm(e, t), s = spot(q[0], q[1]).s; if (s[2]) { c.beginPath(); c.arc(s[0], s[1], 2.6, 0, TAU); c.fill(); } }
      }
      if (!P.s[2]) continue;
      disc(c, P.v, e.km); c.fillStyle = `rgba(${rgb},${op + (on ? 0.12 : 0)})`; c.fill(); c.lineWidth = on ? 2.5 : 1.5; c.strokeStyle = `rgba(${rgb},.95)`; c.stroke();
      hitEvents.push([P.s[0], P.s[1], e.n]);
      if (e.path) {   // the storm itself: two arms turning the right way for its half of the world
        const r = Math.max(15, e.km / 111 * ppd * 0.62), way = at[0] < 0 ? 1 : -1; c.save(); c.translate(P.s[0], P.s[1]); if (!still) c.rotate(way * now / 900); c.scale(way * r / 20, r / 20); c.lineCap = 'round';
        for (const [col, lw] of [['rgba(6,20,42,.55)', 8.5], ['#fff', 5]]) { c.strokeStyle = col; c.lineWidth = lw; for (const k of [0, Math.PI]) { c.save(); c.rotate(k); c.beginPath(); c.moveTo(6, 0); c.bezierCurveTo(8, 9, -2, 17, -15, 13); c.stroke(); c.restore(); } c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.stroke(); } c.restore();
      }
    }
  }

  const BUB = { gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7S10 2 7.5 3.5 9 7 12 7M12 7s2-5 4.5-3.500S15 7 12 7', up: 'M12 20V5M5 12l7-7 7 7', down: 'M12 4v15M5 12l7 7 7-7', shut: 'M6 6l12 12M18 6L6 18', box: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9', flag: 'M6 21V4M6 4h12l-3.500 4 3.500 4H6' };
  for (const k in BUB) BUB[k] = new Path2D(BUB[k]);
  function bubble(c, x, y, [ic, col, ink]) {
    c.fillStyle = 'rgba(4,16,34,.4)'; c.beginPath(); c.arc(x, y + 2, 15, 0, TAU); c.fill();
    c.fillStyle = col; c.beginPath(); c.arc(x, y, 14, 0.8, Math.PI - 0.8, true); c.lineTo(x, y + 21); c.closePath(); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = col === '#fff' ? 0 : 2; if (c.lineWidth) c.stroke();
    c.save(); c.translate(x - 8.4, y - 8.6); c.scale(0.7, 0.7); c.strokeStyle = ink; c.lineWidth = 2.9; c.lineCap = c.lineJoin = 'round'; c.stroke(BUB[ic]); c.restore();
  }
  const PAY = { pax: '#3987e5', cargo: '#d95926', none: '#8494a6' };
  function airports(c, x, now) {
    // Bigger cities first. Smaller ones start as specks and grow into full dots as you zoom in.
    const min = ppd < 5 ? 30 : ppd < 8 ? 15 : ppd < 13 ? 6 : ppd < 22 ? 2 : 0, speck = opt.pays ? min / 12 : min / 6, sel = opt.sel || {}, able = opt.open, few = !!able && able.size < 90;
    const list = [];
    for (const o of APS) {
      o.show = false; if (!o.vis) continue;
      const code = o.a.code, hub = S && S.hubs[code], mine = x && x.at[code], picked = sel.city === code || (opt.preview && (opt.preview.a === code || opt.preview.b === code)) || hover === code;
      const news = S && (S.invites.some(i => i.city === code) || S.quests.some(q => q.city === code && !q.done) || S.events.some(e => e.cargo && e.city === code)), struck = opt.event && mine && !opt.event.all && Sim.live.covers(opt.event, code);
      if (opt.plain) continue;
      o.shut = !!able && !hub && (opt.strict || !mine) && !able.has(code); const near = few && !o.shut && ppd > 3.5;      // while there are only a few places to go, show them all
      o.speck = !hub && !mine && !picked && !news && !near && o.a.pax < min; if (o.speck && o.a.pax < speck) continue;
      o.near = near; o.show = true; o.pr = (picked ? 1000 : 0) + (hub ? 600 : 0) + (mine ? 200 : 0) + (near ? 150 : 0) + (o.shut ? o.a.pax * 0.2 : o.a.pax); o.hub = hub; o.mine = mine; o.picked = picked; o.struck = struck; list.push(o);
    }
    list.sort((p, q) => p.pr - q.pr);
    // All the specks of one colour in a single pass: there can be hundreds
    const sets = { rim: new Path2D(), dim: new Path2D(), city: new Path2D(), pax: new Path2D(), cargo: new Path2D(), none: new Path2D() };
    for (const o of list) if (o.speck) { o.bub = null; const pay = opt.pays && opt.pays.get(o.a.code), s = pay ? 2.6 : 1.5; sets.rim.rect(o.x - s - 1, o.y - s - 1, s * 2 + 2, s * 2 + 2); sets[o.shut ? 'dim' : pay || 'city'].rect(o.x - s, o.y - s, s * 2, s * 2); }
    c.fillStyle = 'rgba(4,16,34,.5)'; c.fill(sets.rim); c.fillStyle = 'rgba(214,226,240,.5)'; c.fill(sets.dim); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill(sets.city); for (const k in PAY) { c.fillStyle = PAY[k]; c.fill(sets[k]); }
    for (const o of list) {
      if (o.speck) continue;
      const code = o.a.code, pay = opt.pays && !o.hub && opt.pays.get(code);
      const r = o.hub ? 9.5 : pay ? 5 : o.mine ? 5 : clamp(1.8 + Math.sqrt(o.a.pax) * 0.2, 2.2, 4.2);
      if (o.picked) { const pulse = 4 + Math.sin(now / 260) * 2; c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(o.x, o.y, r + 6 + pulse, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(o.x, o.y, r + 5, 0, TAU); c.stroke(); }
      if (o.shut) { c.beginPath(); c.arc(o.x, o.y, r * 0.9 + 0.6, 0, TAU); c.fillStyle = 'rgba(14,32,56,.62)'; c.fill(); c.lineWidth = 1.4; c.strokeStyle = 'rgba(226,236,247,.62)'; c.stroke(); }
      else { c.beginPath(); c.arc(o.x, o.y + 1.5, r + 2.4, 0, TAU); c.fillStyle = 'rgba(4,16,34,.45)'; c.fill();
      const sq = pay === 'cargo'; c.beginPath(); if (sq) c.rect(o.x - r - 1.5, o.y - r - 1.5, r * 2 + 3, r * 2 + 3); else c.arc(o.x, o.y, r + 2, 0, TAU); c.fillStyle = '#fff'; c.fill();
      if (o.hub) { c.beginPath(); c.arc(o.x, o.y, r, 0, TAU); c.fillStyle = pal.p; c.fill(); c.save(); c.translate(o.x, o.y); c.rotate(-Math.PI / 4); c.scale(14, 14); c.fillStyle = '#fff'; c.fill(JET); c.restore(); }
      else { c.beginPath(); if (sq) c.rect(o.x - r + 0.5, o.y - r + 0.5, r * 2 - 1, r * 2 - 1); else c.arc(o.x, o.y, r, 0, TAU); c.fillStyle = pay ? PAY[pay] : o.mine ? pal.line : '#40566d'; c.fill(); } }
      if (o.struck && !o.picked) { c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(o.x, o.y, r + 5, 0, TAU); c.stroke(); }
      o.bub = null; if (!S) continue; const shut = (o.mine || o.hub) && S.world && Sim.live.shut(S, code);
      const ev = S.events.find(e => e.city === code), inv = S.invites.find(i => i.city === code), z = S.quests.find(q => q.city === code && !q.done);
      const b = shut ? ['shut', '#d8372a', '#fff'] : inv ? ['gift', '#ffcf4a', INK] : ev ? ev.closed ? ['shut', '#d8372a', '#fff'] : ev.cargo ? ['box', PAY.cargo, '#fff'] : ev.mult < 1 ? ['down', '#c2590a', '#fff'] : ['up', '#12834c', '#fff'] : z ? ['flag', '#fff', INK] : null;
      if (b) o.bub = [o.x, o.y - r - 23 + Math.sin(now / 420 + o.a.lon) * 2.5, b];
    }
    for (const o of list) if (o.bub) bubble(c, ...o.bub);
    // Labels: the most important ones first, skipping any that would overlap
    const boxes = list.filter(o => o.bub).map(o => [o.bub[0] - 13, o.y - 48, o.bub[0] + 13, o.y - 12]); c.textAlign = 'left'; c.textBaseline = 'middle'; let n = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i], strong = o.hub || o.picked; if (o.speck) continue; if (!strong && !o.mine && !o.near && o.a.pax < min * (o.shut ? 2.5 : 1.5) && ppd < 22) continue; if (n > 70) break;
      c.font = `${strong ? 800 : o.mine ? 700 : 600} ${strong ? 14 : 12}px Archivo, sans-serif`;
      const tw = o.tw && o.tf === c.font ? o.tw : (o.tf = c.font, o.tw = c.measureText(o.a.city).width);
      const r = o.hub ? 15 : 9; let hit = true, bx, by;
      for (const [dx, dy] of [[r, 0], [-r - tw, 0], [-tw / 2, -r - 7], [-tw / 2, r + 8]]) { bx = o.x + dx; by = o.y + dy; if (!boxes.some(b => bx < b[2] && bx + tw > b[0] && by - 7 < b[3] && by + 7 > b[1])) { hit = false; break; } }
      if (hit) { if (!o.picked) continue; bx = o.x + r; by = o.y; }
      boxes.push([bx - 3, by - 8, bx + tw + 3, by + 8]); n++;
      c.lineWidth = 3.4; c.strokeStyle = 'rgba(6,20,42,.72)'; c.strokeText(o.a.city, bx, by); c.fillStyle = strong || o.mine ? '#fff' : o.shut ? 'rgba(218,229,242,.72)' : '#e4eef7'; c.fillText(o.a.city, bx, by);
    }
    c.textBaseline = 'alphabetic';
    // Rings that spread from cities you have just opened
    bursts = bursts.filter(b => now - b.t0 < 2600);
    for (const b of bursts) for (const code of b.codes) { const o = byCode[code]; if (!o.vis) continue; for (const lag of [0, 0.28]) { const t = (now - b.t0) / 2600 * 1.28 - lag; if (t <= 0 || t >= 1) continue; const e = 1 - Math.pow(1 - t, 3); c.globalAlpha = 1 - t; c.strokeStyle = '#ffcf4a'; c.lineWidth = 3 * (1 - t) + 0.8; c.beginPath(); c.arc(o.x, o.y, 5 + e * (b.codes.length > 12 ? 13 : 30), 0, TAU); c.stroke(); } }
    c.globalAlpha = 1;
  }

  // ---------- frame ----------
  let lastNow = 0;
  function render(now) {
    const dt = Math.min(60, now - lastNow); lastNow = now;
    if (inset.r !== inset.tr || inset.b !== inset.tb) { const e = 1 - Math.pow(0.0001, dt / 420); inset.r += (inset.tr - inset.r) * e; inset.b += (inset.tb - inset.b) * e; if (Math.abs(inset.r - inset.tr) < 0.6) inset.r = inset.tr; if (Math.abs(inset.b - inset.tb) < 0.6) inset.b = inset.tb; dirty = true; }
    if (anim) { const t = clamp((now - anim.t0) / anim.ms, 0, 1), e = 1 - Math.pow(1 - t, 4); view.lon = wrap(anim.lon0 + wrap(anim.lon1 - anim.lon0) * e); view.lat = anim.lat0 + (anim.lat1 - anim.lat0) * e; view.k = anim.k0 * Math.pow(anim.k1 / anim.k0, e); dirty = true; if (t >= 1) anim = null; }
    else if (spin && !drag) { view.lon = wrap(view.lon + spin.x * dt); view.lat = clamp(view.lat + spin.y * dt, -80, 80); const f = Math.pow(0.004, dt / 1000); spin.x *= f; spin.y *= f; dirty = true; if (Math.hypot(spin.x, spin.y) < 0.0012) spin = null; }
    else if (opt.idle && !drag && !matchMedia('(prefers-reduced-motion: reduce)').matches) { view.lon = wrap(view.lon + dt * 0.0035); dirty = true; }
    if (dirty) { setup(); drawBase(); dirty = false; }
    drawTop(now);
  }
  function resize() {
    const b = top.parentElement.getBoundingClientRect(); if (!b.width || !b.height) return;
    w = b.width; h = b.height; dpr = Math.min(2, root.devicePixelRatio || 1);
    for (const c of [base, top]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; }
    dirty = true;
  }

  // ---------- pointer, wheel, keys ----------
  const minK = () => view.mode === 'globe' ? 0.75 : 1, maxK = () => view.mode === 'globe' ? 16 : 14;
  let drag = null; const ptrs = new Map(); let pinch = 0;
  function pick(x, y, fine) {
    let best = null, bd = fine ? 13 : 22;
    for (const o of APS) if (o.show) { const d = Math.min(Math.hypot(o.x - x, o.y - y) - (o.hub ? 6 : o.mine ? 3 : o.speck ? -5 : 0), o.bub ? Math.hypot(o.bub[0] - x, o.bub[1] - y) - 5 : 99); if (d < bd) { bd = d; best = { city: o.a.code }; } }
    let pd = fine ? 13 : 18; for (const p of hitPlanes) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < pd && (!best || d < bd - 3)) { pd = d; best = { plane: p[2] }; } }
    if (!best) for (const q of hitEvents) if (Math.hypot(q[0] - x, q[1] - y) < 26) return { event: q[2] };
    if (best || !S) return best;
    let rd = 7; for (const r of S.routes) {
      const q = arc(r.a, r.b).pts; let l = null;
      for (const v of q) { const s = project(v, v[3], v[4]); if (l && l[2] && s[2] && Math.abs(s[0] - l[0]) < w / 2) { const dx = s[0] - l[0], dy = s[1] - l[1], t = clamp(((x - l[0]) * dx + (y - l[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(l[0] + t * dx - x, l[1] + t * dy - y); if (d < rd) { rd = d; best = { route: r.id }; } } l = s; }
    }
    return best;
  }
  function zoomAt(f, x, y) {
    const before = x === undefined ? null : unproject(x, y); anim = null; spin = null;
    view.k = clamp(view.k * f, minK(), maxK()); setup();
    if (before) { const after = unproject(x, y); if (after) { view.lon = wrap(view.lon + wrap(before.lon - after.lon) * (view.mode === 'globe' ? 0.9 : 1)); view.lat = clamp(view.lat + (before.lat - after.lat) * (view.mode === 'globe' ? 0.9 : 1), -80, 80); } }
    dirty = true;
  }
  function pan(dx, dy) { view.lon = wrap(view.lon - dx / ppd / (view.mode === 'globe' ? Math.max(0.35, Math.cos(view.lat * RAD)) : 1)); view.lat = view.mode === 'globe' ? clamp(view.lat + dy / ppd, -80, 80) : unmiller(ym0 + dy / ppd); dirty = true; }
  function init(b, t) {
    base = b; top = t; bctx = b.getContext('2d'); tctx = t.getContext('2d');
    new ResizeObserver(resize).observe(t.parentElement); resize(); setup();
    const pos = e => { const r = top.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    top.addEventListener('pointerdown', e => { top.setPointerCapture(e.pointerId); const p = pos(e); ptrs.set(e.pointerId, p); drag = { x: p[0], y: p[1], x0: p[0], y0: p[1], moved: false, t: performance.now(), vx: 0, vy: 0 }; anim = null; spin = null; if (ptrs.size === 2) { const q = [...ptrs.values()]; pinch = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); } });
    top.addEventListener('pointermove', e => {
      const p = pos(e);
      if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
      if (ptrs.size === 2) { const q = [...ptrs.values()], d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); if (pinch) zoomAt(d / pinch, (q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2); pinch = d; if (drag) drag.moved = true; return; }
      if (drag) {
        if (!drag.moved && Math.hypot(p[0] - drag.x0, p[1] - drag.y0) < 5) return;
        const now = performance.now(), dt = Math.max(1, now - drag.t), lon = view.lon, lat = view.lat; drag.moved = true; top.style.cursor = 'grabbing';
        pan(p[0] - drag.x, p[1] - drag.y); setup(); drag.vx = drag.vx * 0.6 + wrap(view.lon - lon) / dt * 0.4; drag.vy = drag.vy * 0.6 + (view.lat - lat) / dt * 0.4; drag.x = p[0]; drag.y = p[1]; drag.t = now;
        if (on.hover) on.hover(null); return;
      }
      const t = pick(p[0], p[1], e.pointerType === 'mouse'); hover = t && t.city || null; top.style.cursor = t ? 'pointer' : 'grab';
      if (on.hover && e.pointerType === 'mouse') on.hover(t, p[0], p[1]);
    });
    const end = e => {
      const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId); pinch = 0; top.style.cursor = 'grab';
      if (drag && !drag.moved && p && e.type === 'pointerup') { const t = pick(p[0], p[1], e.pointerType === 'mouse'); if (on.click) on.click(t); }
      else if (drag && drag.moved && performance.now() - drag.t < 60 && Math.hypot(drag.vx, drag.vy) > 0.01) spin = { x: clamp(drag.vx, -0.25, 0.25), y: clamp(drag.vy, -0.2, 0.2) };
      if (!ptrs.size) drag = null;
    };
    top.addEventListener('pointerup', end); top.addEventListener('pointercancel', end);
    top.addEventListener('pointerleave', () => { hover = null; if (on.hover) on.hover(null); });
    top.addEventListener('wheel', e => { e.preventDefault(); const p = pos(e); zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), p[0], p[1]); }, { passive: false });
    top.addEventListener('keydown', e => { const k = { ArrowLeft: [70, 0], ArrowRight: [-70, 0], ArrowUp: [0, 70], ArrowDown: [0, -70] }[e.key]; if (k) { pan(...k); e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoomAt(1.35); else if (e.key === '-') zoomAt(0.74); else return; e.stopPropagation(); });
  }
  function go(lon, lat, k, ms = 900) { spin = null; anim = { t0: performance.now(), ms: matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : ms, lon0: view.lon, lat0: view.lat, k0: view.k, lon1: lon, lat1: clamp(lat, -75, 75), k1: clamp(k, minK(), maxK()) }; }
  function fit(codes, min = 1, max = 5) {
    const v = [0, 0, 0]; for (const c of codes) for (let i = 0; i < 3; i++) v[i] += byCode[c].v[i];
    const l = Math.hypot(...v) || 1, m = v.map(q => q / l); let far = 0.05;
    for (const c of codes) far = Math.max(far, Math.acos(clamp(m[0] * byCode[c].v[0] + m[1] * byCode[c].v[1] + m[2] * byCode[c].v[2], -1, 1)));
    const k = view.mode === 'globe' ? 0.8 / Math.max(0.12, Math.sin(Math.min(far * 1.25, Math.PI / 2))) : 100 / Math.max(14, far * DEG * 2.3);
    go(Math.atan2(m[1], m[0]) * DEG, Math.asin(m[2]) * DEG, clamp(k, min, max));
  }

  root.GameMap = {
    init, render, opt, on, view, fit, go,
    set state(s) { S = s; dirty = true; }, set palette(p) { pal = p; dirty = true; },
    focus: (code, k, ms) => go(byCode[code].a.lon, byCode[code].a.lat, k === undefined ? Math.max(view.k, 2) : k, ms),
    setMode(m) { if (view.mode !== m) { const c = unproject(cx, cy); view.mode = m; view.k = 1; if (c) { view.lon = c.lon; view.lat = c.lat; } anim = null; spin = null; dirty = true; } },
    setInset(r, b = 0) { inset.tr = r; inset.tb = b; }, zoom: f => zoomAt(f), redraw() { dirty = true; },
    float(code, s, v) { if (floats.length < 14) floats.push({ c: code, s, v, t0: performance.now() }); },
    burst(codes) { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) bursts.push({ codes, t0: performance.now() }); },
    screenOf: code => [byCode[code].x, byCode[code].y, byCode[code].vis],
  };
})(this);
