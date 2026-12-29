// Side views of every aircraft, drawn from its real dimensions and painted in the airline's livery.
// All measurements are metres: x runs from the nose, y is down from the middle of the fuselage.
(function (root) {
  let uid = 0;
  const f = n => +n.toFixed(2);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lum = hex => { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const inkOn = hex => (lum(hex) + 0.05) / 0.05 > 1.05 / (lum(hex) + 0.05) ? '#16191d' : '#ffffff';

  const BODIES = { sweep: 'Sweep', belly: 'Belly', cheat: 'Cheatline', plain: 'Plain white', full: 'Full colour' };
  const TAILS = { solid: 'Solid', band: 'Band', stripes: 'Stripes', sun: 'Disc', chevron: 'Chevron', tip: 'Tip' };

  // The fin pattern, clipped to whatever fin shape is in use. Box: x0..x1, y0 (top)..y1 (bottom).
  function finPaint(style, p, a, x0, x1, y0, y1) {
    const w = x1 - x0, h = y1 - y0, P = d => `<path d="${d}" fill="${a}"/>`;
    let s = `<rect x="${f(x0 - 1)}" y="${f(y0 - 1)}" width="${f(w + 2)}" height="${f(h + 2)}" fill="${p}"/>`;
    if (style === 'band') s += P(`M${f(x0)} ${f(y1)}L${f(x1)} ${f(y0 + h * 0.32)}V${f(y0 + h * 0.62)}L${f(x0 + w * 0.42)} ${f(y1)}Z`);
    if (style === 'stripes') for (let i = 0; i < 3; i++) s += P(`M${f(x0)} ${f(y0 + h * (0.42 + i * 0.22))}L${f(x1)} ${f(y0 + h * (0.2 + i * 0.22))}v${f(h * 0.1)}L${f(x0)} ${f(y0 + h * (0.52 + i * 0.22))}Z`);
    if (style === 'sun') s += `<circle cx="${f(x0 + w * 0.68)}" cy="${f(y0 + h * 0.5)}" r="${f(Math.min(w, h) * 0.27)}" fill="${a}"/>`;
    if (style === 'chevron') s += P(`M${f(x0)} ${f(y0 + h * 0.9)}L${f(x0 + w * 0.62)} ${f(y0 + h * 0.36)}L${f(x1 + 1)} ${f(y0 + h * 0.7)}V${f(y0 + h * 0.98)}L${f(x0 + w * 0.62)} ${f(y0 + h * 0.62)}L${f(x0 + w * 0.2)} ${f(y1 + 1)}H${f(x0)}Z`);
    if (style === 'tip') s += P(`M${f(x0)} ${f(y0 - 1)}H${f(x1 + 1)}V${f(y0 + h * 0.3)}L${f(x0)} ${f(y0 + h * 0.46)}Z`);
    return s;
  }

  function plane(t, liv, o = {}) {
    const A = t.art, id = 'pa' + (++uid), sst = A.eng === 'sst', deck = A.x.includes('deck'), hump = A.x.includes('hump'), big = A.x.includes('big');
    const L = A.L, D = deck ? 8.3 : A.D, prop = A.eng[0] === 'p', T = A.tail === 'T', cargo = t.cat === 'f';
    const finTop = -(A.H - D * 0.92), p = liv.p, a = liv.a, body = liv.body || 'sweep', full = body === 'full';
    const base = full ? p : '#fbfcfc', metal = '#c3cbd1', metalD = '#8f9aa3', dark = '#232a31';
    let under = '', over = '', s = '';

    // ---------- fuselage ----------
    let fus;
    if (sst) {
      fus = `M0 ${f(D * 0.34)}C${f(L * 0.05)} ${f(-D * 0.02)} ${f(L * 0.12)} ${f(-D * 0.36)} ${f(L * 0.2)} ${f(-D * 0.46)}C${f(L * 0.3)} ${f(-D * 0.52)} ${f(L * 0.7)} ${f(-D * 0.5)} ${f(L * 0.8)} ${f(-D * 0.42)}L${f(L)} ${f(-D * 0.06)}C${f(L * 0.9)} ${f(D * 0.34)} ${f(L * 0.76)} ${f(D * 0.5)} ${f(L * 0.62)} ${f(D * 0.5)}H${f(L * 0.2)}C${f(L * 0.12)} ${f(D * 0.5)} ${f(L * 0.05)} ${f(D * 0.44)} 0 ${f(D * 0.34)}Z`;
    } else {
      const n = prop && L < 18 ? 0.8 : 1, tc = Math.min(3.4 * D, L * 0.34), roof = -0.5 * D;
      const top = hump
        ? `C0 ${f(-0.2 * D)} ${f(0.35 * D)} ${f(-0.5 * D)} ${f(0.72 * D)} ${f(-0.66 * D)}C${f(0.95 * D)} ${f(-0.76 * D)} ${f(1.25 * D)} ${f(-0.79 * D)} ${f(1.6 * D)} ${f(-0.79 * D)}H${f(L * 0.27)}C${f(L * 0.32)} ${f(-0.79 * D)} ${f(L * 0.34)} ${f(roof)} ${f(L * 0.4)} ${f(roof)}`
        : deck
          ? `C0 ${f(-0.14 * D)} ${f(0.3 * D)} ${f(-0.34 * D)} ${f(0.58 * D)} ${f(-0.42 * D)}C${f(0.8 * D)} ${f(-0.49 * D)} ${f(1.05 * D)} ${f(roof)} ${f(1.35 * D)} ${f(roof)}`
          : `C0 ${f(-0.1 * D)} ${f(0.42 * D * n)} ${f(-0.24 * D)} ${f(0.68 * D * n)} ${f(-0.36 * D)}C${f(0.92 * D * n)} ${f(-0.46 * D)} ${f(1.25 * D * n)} ${f(roof)} ${f(1.65 * D * n)} ${f(roof)}`;
      fus = `M0 ${f(0.12 * D)}${top}H${f(L - tc * 0.8)}C${f(L - tc * 0.42)} ${f(roof)} ${f(L - tc * 0.16)} ${f(-0.41 * D)} ${f(L - D * 0.1)} ${f(-0.31 * D)}Q${f(L + D * 0.04)} ${f(-0.24 * D)} ${f(L - D * 0.08)} ${f(-0.15 * D)}C${f(L - tc * 0.28)} ${f(0.04 * D)} ${f(L - tc * 0.62)} ${f(0.5 * D)} ${f(L - tc)} ${f(0.5 * D)}H${f(1.45 * D * n)}C${f(0.75 * D * n)} ${f(0.5 * D)} 0 ${f(0.4 * D)} 0 ${f(0.12 * D)}Z`;
    }

    // ---------- fin ----------
    let fin, fx0, fx1;
    if (sst) { fx0 = L * 0.7; fx1 = L * 0.965; fin = `M${f(fx0)} ${f(-D * 0.44)}C${f(L * 0.79)} ${f(-D * 0.75)} ${f(L * 0.86)} ${f(finTop * 0.75)} ${f(L * 0.9)} ${f(finTop)}H${f(L * 0.945)}L${f(fx1)} ${f(-D * 0.2)}Z`; }
    else if (T) {
      const c = Math.max(D * 0.95, L * 0.085), h = -finTop, sw = prop ? h * 0.42 : h * 0.78, xe = L - D * (prop ? 0.25 : 0.12);
      fx0 = xe - c * 1.35 - sw; fx1 = xe + (prop ? 0 : sw * 0.28);
      fin = `M${f(fx0 - c * 0.7)} ${f(-0.47 * D)}Q${f(fx0 + c * 0.1)} ${f(-0.55 * D)} ${f(fx0 + c * 0.32)} ${f(-0.72 * D)}L${f(fx1 - c * 0.92)} ${f(finTop)}H${f(fx1)}L${f(xe - c * 0.12)} ${f(-0.3 * D)}Z`;
    } else {
      const h = -finTop - 0.4 * D, c = Math.max(h * 0.82, D * 0.9), old = A.x.includes('old'), sw = old ? h * 0.25 : prop ? h * 0.38 : h * 0.72, xe = L - D * 0.18;
      fx0 = xe - c - sw * 0.62; fx1 = xe + sw * 0.34;
      fin = `M${f(fx0 - c * 0.42)} ${f(-0.47 * D)}Q${f(fx0 + c * 0.02)} ${f(-0.55 * D)} ${f(fx0 + c * 0.2)} ${f(-0.78 * D)}L${f(fx1 - c * 0.4)} ${f(finTop + h * 0.03)}Q${f(fx1 - c * 0.35)} ${f(finTop)} ${f(fx1 - c * 0.28)} ${f(finTop)}H${f(fx1 - c * 0.02)}L${f(xe - c * 0.02)} ${f(-0.3 * D)}Z`;
    }
    s += `<defs><clipPath id="${id}f"><path d="${fus}"/></clipPath><clipPath id="${id}t"><path d="${fin}"/></clipPath>` +
      `<linearGradient id="${id}g" x1="0" y1="${f(-D / 2)}" x2="0" y2="${f(D / 2)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset=".62" stop-color="#0d1b26" stop-opacity="0"/><stop offset="1" stop-color="#0d1b26" stop-opacity=".3"/></linearGradient></defs>`;
    s += `<g clip-path="url(#${id}t)">${finPaint(liv.tail || 'band', p, a, fx0 - 1, fx1, finTop, -0.4 * D)}</g>`;

    // ---------- engines, wings, tailplane ----------
    const nacelle = (x, y, d, len, col) => `<path d="M${f(x)} ${f(y - d * 0.42)}Q${f(x + len * 0.35)} ${f(y - d * 0.56)} ${f(x + len * 0.72)} ${f(y - d * 0.38)}L${f(x + len * 0.8)} ${f(y - d * 0.3)}V${f(y + d * 0.3)}L${f(x + len * 0.72)} ${f(y + d * 0.4)}Q${f(x + len * 0.35)} ${f(y + d * 0.56)} ${f(x)} ${f(y + d * 0.42)}Q${f(x - d * 0.07)} ${f(y)} ${f(x)} ${f(y - d * 0.42)}Z" fill="${col}"/>` +
      `<path d="M${f(x + len * 0.8)} ${f(y - d * 0.27)}L${f(x + len)} ${f(y - d * 0.1)}V${f(y + d * 0.1)}L${f(x + len * 0.8)} ${f(y + d * 0.27)}Z" fill="${metalD}"/>` +
      `<path d="M${f(x)} ${f(y - d * 0.42)}Q${f(x - d * 0.07)} ${f(y)} ${f(x)} ${f(y + d * 0.42)}L${f(x + d * 0.13)} ${f(y + d * 0.46)}Q${f(x + d * 0.05)} ${f(y)} ${f(x + d * 0.13)} ${f(y - d * 0.46)}Z" fill="#e7ebee"/>` +
      `<path d="M${f(x + d * 0.15)} ${f(y + d * 0.2)}Q${f(x + len * 0.4)} ${f(y + d * 0.42)} ${f(x + len * 0.78)} ${f(y + d * 0.2)}V${f(y + d * 0.3)}L${f(x + len * 0.72)} ${f(y + d * 0.4)}Q${f(x + len * 0.35)} ${f(y + d * 0.56)} ${f(x + d * 0.13)} ${f(y + d * 0.46)}Z" fill="#0d1b26" opacity=".2"/>`;
    const eng = full ? a : p;
    const disc = (x, y, r) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r * 0.1)}" ry="${f(r)}" fill="${dark}" opacity=".16"/><path d="M${f(x)} ${f(y - r)}L${f(x + r * 0.07)} ${f(y)}L${f(x)} ${f(y + r)}L${f(x - r * 0.07)} ${f(y)}Z" fill="${dark}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.1)}" fill="${metal}"/>`;
    if (sst) {
      over += `<path d="M${f(L * 0.3)} ${f(D * 0.3)}C${f(L * 0.46)} ${f(D * 0.2)} ${f(L * 0.62)} ${f(D * 0.16)} ${f(L * 0.9)} ${f(D * 0.02)}L${f(L * 0.93)} ${f(D * 0.14)}L${f(L * 0.62)} ${f(D * 0.44)}Z" fill="${metal}"/><path d="M${f(L * 0.3)} ${f(D * 0.3)}L${f(L * 0.62)} ${f(D * 0.44)}L${f(L * 0.93)} ${f(D * 0.14)}L${f(L * 0.62)} ${f(D * 0.36)}Z" fill="${metalD}"/>`;
      over += `<path d="M${f(L * 0.63)} ${f(D * 0.36)}L${f(L * 0.655)} ${f(D * 0.78)}H${f(L * 0.8)}L${f(L * 0.86)} ${f(D * 0.62)}V${f(D * 0.26)}Z" fill="${metalD}"/><path d="M${f(L * 0.63)} ${f(D * 0.36)}L${f(L * 0.655)} ${f(D * 0.78)}H${f(L * 0.67)}L${f(L * 0.65)} ${f(D * 0.36)}Z" fill="${dark}"/>`;
    } else {
      // tailplane
      const hs = (x0, y, len, th) => `<path d="M${f(x0)} ${f(y)}L${f(x0 + len * 0.72)} ${f(y - th * 0.9)}H${f(x0 + len)}L${f(x0 + len * 0.82)} ${f(y + th * 0.5)}Z" fill="${metal}"/><path d="M${f(x0)} ${f(y)}L${f(x0 + len * 0.82)} ${f(y + th * 0.5)}L${f(x0 + len)} ${f(y - th * 0.9)}L${f(x0 + len * 0.8)} ${f(y + th * 0.1)}Z" fill="${metalD}"/>`;
      over += T ? hs(fx1 - Math.max(D * 1.05, L * 0.09), finTop + 0.12, Math.max(D * 1.25, L * 0.105), D * 0.13) : hs(L - D * (prop ? 1.5 : 1.75), -0.2 * D, D * (prop ? 1.3 : 1.85), D * 0.2);
      if (A.wing === 'high') {
        const x0 = L * 0.38, c = L * (A.eng === 'j4' ? 0.17 : 0.125), y = -0.5 * D;
        if (A.eng === 'j4') { const d = D * 0.4; over += nacelle(x0 - d * 0.3, y + d * 0.75, d, d * 1.9, eng) + nacelle(x0 + c * 0.55, y + d * 0.7, d, d * 1.9, eng); }
        if (A.eng === 'p2') { const r = Math.min(2.05, D * 0.78), x = x0 - c * 0.55; over += `<path d="M${f(x)} ${f(y - r * 0.1)}Q${f(x + c * 0.4)} ${f(y - r * 0.42)} ${f(x0 + c * 0.7)} ${f(y - r * 0.26)}L${f(x0 + c * 1.45)} ${f(y - r * 0.02)}L${f(x0 + c * 0.6)} ${f(y + r * 0.3)}Q${f(x + c * 0.3)} ${f(y + r * 0.34)} ${f(x)} ${f(y + r * 0.1)}Z" fill="${eng}"/><path d="M${f(x)} ${f(y + r * 0.1)}Q${f(x + c * 0.3)} ${f(y + r * 0.34)} ${f(x0 + c * 0.6)} ${f(y + r * 0.3)}L${f(x0 + c * 1.45)} ${f(y - r * 0.02)}L${f(x0 + c * 0.5)} ${f(y + r * 0.12)}Z" fill="#0d1b26" opacity=".25"/>` + disc(x - 0.12, y, r); }
        over += `<path d="M${f(x0)} ${f(y - D * 0.02)}Q${f(x0 + c * 0.1)} ${f(y - D * 0.13)} ${f(x0 + c * 0.35)} ${f(y - D * 0.12)}L${f(x0 + c)} ${f(y)}L${f(x0 + c * 0.4)} ${f(y + D * 0.05)}Z" fill="${metal}"/>`;
        if (L < 16.5) over += `<path d="M${f(x0 + c * 0.45)} ${f(y + D * 0.02)}L${f(x0 + c * 0.2)} ${f(D * 0.4)}" stroke="${metalD}" stroke-width="${f(D * 0.06)}"/>`;
        else if (A.eng === 'p2') over += `<path d="M${f(L * 0.4)} ${f(D * 0.46)}Q${f(L * 0.42)} ${f(D * 0.62)} ${f(L * 0.47)} ${f(D * 0.62)}H${f(L * 0.51)}Q${f(L * 0.55)} ${f(D * 0.62)} ${f(L * 0.58)} ${f(D * 0.44)}Z" fill="${full ? p : '#e6eaed'}"/><path d="M${f(L * 0.4)} ${f(D * 0.52)}Q${f(L * 0.42)} ${f(D * 0.62)} ${f(L * 0.47)} ${f(D * 0.62)}H${f(L * 0.51)}Q${f(L * 0.55)} ${f(D * 0.62)} ${f(L * 0.57)} ${f(D * 0.5)}Z" fill="#0d1b26" opacity=".2"/>`;
      } else {
        const rear = A.eng === 'r2' || A.eng === 'r3t', x0 = L * (rear ? 0.45 : prop ? 0.36 : 0.365), rc = L * (prop ? 0.15 : 0.2), y0 = 0.3 * D, up = prop ? D * 0.22 : Math.min(D * 0.62, L * 0.052);
        const tx = x0 + rc * (prop ? 0.75 : 1.12), tc = rc * (prop ? 0.4 : 0.2), wl = !prop && !rear && !A.x.includes('old') && !['b733', 'b744'].includes(t.id) ? D * (t.cat === 'wb' ? 0.22 : 0.44) : 0;
        if (A.eng[0] === 'j' || A.eng === 'r3') {
          const d = D * (deck ? 0.42 : hump ? 0.4 : A.eng === 'j4' ? (big ? 0.46 : 0.38) : big ? 0.58 : 0.47), len = d * 1.75;
          if (A.eng === 'j4') over += nacelle(x0 + rc * 0.5, y0 + d * 0.5, d * 0.92, len * 0.92, eng);
          over += nacelle(x0 - len * 0.52, y0 + d * 0.62, d, len, eng);
          over += `<path d="M${f(x0 - len * 0.05)} ${f(y0 + d * 0.16)}L${f(x0 + rc * 0.3)} ${f(y0 - D * 0.02)}V${f(y0 + d * 0.3)}L${f(x0 + len * 0.18)} ${f(y0 + d * 0.4)}Z" fill="${metalD}"/>`;
        }
        over += `<path d="M${f(x0)} ${f(y0)}Q${f(x0 + rc * 0.12)} ${f(y0 - D * 0.07)} ${f(x0 + rc * 0.3)} ${f(y0 - D * 0.07)}L${f(tx)} ${f(y0 - up)}H${f(tx + tc)}L${f(x0 + rc)} ${f(y0 + D * 0.07)}Q${f(x0 + rc * 0.4)} ${f(y0 + D * 0.12)} ${f(x0)} ${f(y0)}Z" fill="${metal}"/><path d="M${f(x0)} ${f(y0)}Q${f(x0 + rc * 0.4)} ${f(y0 + D * 0.12)} ${f(x0 + rc)} ${f(y0 + D * 0.07)}L${f(tx + tc)} ${f(y0 - up)}L${f(x0 + rc * 0.96)} ${f(y0 + D * 0.005)}Q${f(x0 + rc * 0.4)} ${f(y0 + D * 0.05)} ${f(x0)} ${f(y0)}Z" fill="${metalD}"/>`;
        if (wl) over += `<path d="M${f(tx)} ${f(y0 - up)}L${f(tx + tc * 0.62 + wl * 0.5)} ${f(y0 - up - wl)}H${f(tx + tc + wl * 0.5)}L${f(tx + tc)} ${f(y0 - up)}Z" fill="${full ? a : p}"/>`;
        if (A.eng === 'p2') { const r = Math.min(1.9, D * 0.74), x = x0 - rc * 0.5, y = y0 - D * 0.12; over += `<path d="M${f(x)} ${f(y - r * 0.12)}Q${f(x + rc * 0.4)} ${f(y - r * 0.42)} ${f(x0 + rc * 0.6)} ${f(y - r * 0.22)}L${f(x0 + rc * 1.05)} ${f(y + r * 0.1)}L${f(x0 + rc * 0.4)} ${f(y + r * 0.42)}Q${f(x + rc * 0.2)} ${f(y + r * 0.4)} ${f(x)} ${f(y + r * 0.12)}Z" fill="${eng}"/>` + disc(x - 0.1, y, r); }
        if (rear) { const d = D * (t.mtow > 60 ? 0.46 : 0.5), len = d * 2.7, x = L - Math.min(3.35 * D, L * 0.31); over += nacelle(x, -0.2 * D, d, len, eng); }
        if (A.eng === 'r3') { const d = D * 0.5; under += ''; over += nacelle(fx0 - D * 0.1, -0.5 * D - d * 0.52, d, (L + D * 0.18) - fx0, eng); }
        if (A.eng === 'r3t') { const d = D * 0.4; over += `<path d="M${f(fx0 - D * 0.55)} ${f(-0.48 * D)}L${f(fx0 - D * 0.5)} ${f(-0.48 * D - d)}Q${f(fx0 + D * 0.4)} ${f(-0.5 * D - d)} ${f(fx0 + D * 1.3)} ${f(-0.46 * D)}Z" fill="${eng}"/><ellipse cx="${f(fx0 - D * 0.52)}" cy="${f(-0.48 * D - d * 0.5)}" rx="${f(d * 0.13)}" ry="${f(d * 0.48)}" fill="${dark}"/>`; }
      }
      if (A.eng === 'p1') over += disc(-0.15, 0.06 * D, D * 0.7) + `<path d="M${f(L * 0.36)} ${f(D * 0.48)}V${f(D * 0.85)}M${f(L * 0.12)} ${f(D * 0.44)}V${f(D * 0.85)}" stroke="${metalD}" stroke-width=".12"/><circle cx="${f(L * 0.36)}" cy="${f(D * 0.9)}" r=".34" fill="${dark}"/><circle cx="${f(L * 0.12)}" cy="${f(D * 0.9)}" r=".28" fill="${dark}"/>`;
    }

    // ---------- paint ----------
    s += under + `<path d="${fus}" fill="${base}" stroke="#0d1b26" stroke-opacity=".3" stroke-width="${f(Math.max(0.1, L * 0.0022))}"/><g clip-path="url(#${id}f)">`;
    const xw = L - 3.3 * D;
    if (body === 'sweep') s += `<path d="M${f(xw - D * 1.2)} ${f(D)}C${f(xw + D * 0.6)} ${f(D * 0.3)} ${f(xw + D * 1.2)} ${f(-D * 0.1)} ${f(xw + D * 1.7)} ${f(-D)}H${f(xw + D * 1.25)}C${f(xw + D * 0.8)} ${f(-D * 0.2)} ${f(xw)} ${f(D * 0.3)} ${f(xw - D * 1.9)} ${f(D)}Z" fill="${a}"/><path d="M${f(xw - D * 0.9)} ${f(D)}C${f(xw + D * 0.9)} ${f(D * 0.3)} ${f(xw + D * 1.4)} ${f(-D * 0.1)} ${f(xw + D * 1.85)} ${f(-D)}H${f(L + 2)}V${f(D)}Z" fill="${p}"/>`;
    if (body === 'belly') s += `<path d="M-1 ${f(D * 0.22)}H${f(L * 0.55)}C${f(L * 0.78)} ${f(D * 0.22)} ${f(L * 0.88)} ${f(-D * 0.1)} ${f(L + 1)} ${f(-D * 0.4)}V${f(D)}H-1Z" fill="${p}"/><path d="M-1 ${f(D * 0.13)}H${f(L * 0.55)}C${f(L * 0.78)} ${f(D * 0.13)} ${f(L * 0.88)} ${f(-D * 0.18)} ${f(L + 1)} ${f(-D * 0.5)}V${f(-D * 0.4)}C${f(L * 0.88)} ${f(-D * 0.1)} ${f(L * 0.78)} ${f(D * 0.22)} ${f(L * 0.55)} ${f(D * 0.22)}H-1Z" fill="${a}"/>`;
    if (body === 'cheat') s += `<path d="M-1 ${f(D * 0.1)}C${f(D)} ${f(-D * 0.17)} ${f(D * 1.6)} ${f(-D * 0.17)} ${f(D * 2)} ${f(-D * 0.17)}H${f(L + 1)}V${f(D * 0.06)}H${f(D * 2)}C${f(D * 1.4)} ${f(D * 0.06)} ${f(D * 0.6)} ${f(D * 0.12)} -1 ${f(D * 0.2)}Z" fill="${p}"/><path d="M${f(D * 0.4)} ${f(D * 0.13)}H${f(L + 1)}v${f(D * 0.07)}H${f(D * 0.4)}Z" fill="${a}"/>`;
    if (full) s += `<path d="M${f(xw + D * 0.7)} ${f(D)}C${f(xw + D * 1.7)} ${f(D * 0.2)} ${f(xw + D * 1.9)} ${f(-D * 0.2)} ${f(xw + D * 2.3)} ${f(-D)}h${f(D * 0.42)}C${f(xw + D * 2.3)} ${f(-D * 0.2)} ${f(xw + D * 2.1)} ${f(D * 0.2)} ${f(xw + D * 1.2)} ${f(D)}Z" fill="${a}"/>`;
    s += `<rect x="-1" y="${f(-D)}" width="${f(L + 3)}" height="${f(2 * D)}" fill="url(#${id}g)"/></g>`;

    // ---------- windows, doors, titles ----------
    const win = full && inkOn(p) === '#ffffff' || body === 'cheat' ? '#eef3f6' : '#2b3640', w0 = sst ? L * 0.2 : hump ? D * 1.35 : D * (L < 18 ? 1.25 : 1.85), w1 = sst ? L * 0.74 : L - Math.min(3.1 * D, L * 0.3), wy = -0.1 * D;
    const row = (y, x0, x1) => `<path d="M${f(x0)} ${f(y)}H${f(x1)}" stroke="${win}" stroke-width="${sst ? 0.24 : f(Math.max(0.3, Math.min(0.46, D * 0.1)))}" stroke-dasharray="${L < 18 ? '.5 .5' : '.32 .5'}"/>`;
    if (!cargo) {
      s += deck ? row(-0.02 * D, D * 1.05, L - D * 2.1) + row(-0.27 * D, D * 1.2, L - D * 2.3) : row(wy, w0, w1);
      if (hump) s += row(-0.56 * D, D * 1.15, L * 0.3);
    }
    const door = x => `<rect x="${f(x)}" y="${f(-0.27 * D)}" width="${f(Math.max(0.75, D * 0.16))}" height="${f(Math.max(1.4, D * 0.36))}" rx=".15" fill="${base}" fill-opacity="${body === 'cheat' ? 0 : 0.92}" stroke="${full ? '#fff' : '#5a6670'}" stroke-opacity=".55" stroke-width=".09"/>`;
    if (!sst) { s += door(D * (L < 18 ? 1 : 1.42)); if (!cargo && L > 26 && body !== 'sweep') s += door(L - 2.75 * D); if (cargo) s += `<rect x="${f(L * 0.2)}" y="${f(-0.36 * D)}" width="${f(D * 0.85)}" height="${f(D * 0.52)}" rx=".2" fill="none" stroke="${full ? '#fff' : '#5a6670'}" stroke-opacity=".6" stroke-width=".1"/>`; }
    // cockpit
    if (sst) s += `<path d="M${f(L * 0.105)} ${f(-D * 0.28)}L${f(L * 0.128)} ${f(-D * 0.4)}L${f(L * 0.15)} ${f(-D * 0.4)}V${f(-D * 0.24)}Z" fill="${dark}"/>`;
    else if (hump) s += `<path d="M${f(0.73 * D)} ${f(-0.63 * D)}L${f(0.86 * D)} ${f(-0.7 * D)}H${f(1.02 * D)}V${f(-0.56 * D)}H${f(0.7 * D)}Z" fill="${dark}"/>`;
    else if (deck) s += `<path d="M${f(0.36 * D)} ${f(-0.22 * D)}L${f(0.5 * D)} ${f(-0.31 * D)}H${f(0.66 * D)}V${f(-0.2 * D)}Z" fill="${dark}"/>`;
    else { const n = prop && L < 18 ? 0.8 : 1; s += `<path d="M${f(0.5 * D * n)} ${f(-0.22 * D)}L${f(0.72 * D * n)} ${f(-0.36 * D)}H${f(1.0 * D * n)}L${f(1.03 * D * n)} ${f(-0.19 * D)}Z" fill="${dark}"/><path d="M${f(0.76 * D * n)} ${f(-0.37 * D)}L${f(0.79 * D * n)} ${f(-0.19 * D)}" stroke="${base}" stroke-width="${f(D * 0.022)}"/>`; }
    if (o.name) {
      const label = o.name + (cargo ? ' Cargo' : ''), hi = A.wing === 'high' && A.eng === 'p2', low = hi && (body === 'sweep' || body === 'plain' || full);
      let x = hump ? L * 0.4 : sst ? L * 0.24 : D * (L < 18 ? 1.6 : 1.95), y = deck ? -0.38 * D : sst ? -0.28 * D : body === 'cheat' ? -0.32 * D : -0.29 * D, size = sst ? D * 0.26 : D * (deck ? 0.16 : body === 'cheat' ? 0.22 : 0.27), max = hump ? L * 0.27 : L * 0.36;
      if (cargo && !hi) { x = L * 0.2 + D * 1.05; y = -0.2 * D; size = D * 0.34; max = L * (hump ? 0.44 : 0.47) - x; if (body === 'cheat') { y = -0.33 * D; size = D * 0.24; } }
      if (hi) { x = low ? D * (L < 18 ? 1.3 : 1.6) : L * 0.56; y = low ? 0.16 * D : -0.3 * D; size = D * 0.24; max = low ? L * 0.34 : L * 0.2; }
      size = Math.min(size, max / (label.length * 0.62));
      s += `<text x="${f(x)}" y="${f(y + size * 0.35)}" font-size="${f(size)}" fill="${full ? inkOn(p) === '#ffffff' ? '#fff' : '#16191d' : lum(p) > 0.5 ? '#2b3138' : p}" class="titles">${esc(label)}</text>`;
    }
    s += over;

    const x0 = A.eng === 'p1' ? -0.8 : -0.5, y0 = finTop - 0.8, H = -y0 + D * (A.eng === 'p1' ? 1.15 : A.eng[0] === 'j' || A.eng === 'r3' ? 0.98 : 0.8) + 0.3, W = L + 2.2 - x0;
    const size = o.scale ? ` width="${f(W * o.scale)}" height="${f(H * o.scale)}"` : '';
    return `<svg class="plane ${o.cls || ''}" viewBox="${f(x0)} ${f(y0)} ${f(W)} ${f(H)}"${size} role="img" aria-label="${esc(t.full || t.name)}">${s}</svg>`;
  }

  // The airline's mark: its own tail fin.
  function tail(liv, cls = '') {
    const id = 'pt' + (++uid), d = 'M3 30C10 28 13 25 16 20L25.500 3.500Q26.300 2 28 2H35.500Q37.200 2 36.800 3.700L31 30Z';
    return `<svg class="tail ${cls}" viewBox="0 0 40 32" aria-hidden="true"><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><g clip-path="url(#${id})">${finPaint(liv.tail || 'band', liv.p, liv.a, 3, 37, 2, 30)}</g></svg>`;
  }

  const out = { plane, tail, inkOn, lum, BODIES, TAILS };
  if (typeof module === 'object' && module.exports) module.exports = out; else root.Art = out;
})(this);
