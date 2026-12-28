// The green, close up. Tap the hole, then each spot you putt from. Lengths and misses come from the taps.
(() => {
const Green = {}, FT = 3, f = v => (+v).toFixed(3), hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
Green.ft = (a, b) => Math.max(1, Math.round(hyp(a, b) * FT));
// Where a putt finished next to the hole, seen from where it was hit.
Green.miss = (from, pin, to) => {
  const d = hyp(from, pin) || 1, u = [(pin[0] - from[0]) / d, (pin[1] - from[1]) / d], v = [to[0] - pin[0], to[1] - pin[1]], along = (v[0] * u[0] + v[1] * u[1]) * FT, off = (v[0] * u[1] - v[1] * u[0]) * FT, o = [];
  if (Math.abs(along) >= 1.5) o.push(Math.round(Math.abs(along)) + ' ft ' + (along < 0 ? 'short' : 'long')); if (Math.abs(off) >= 1.5) o.push(off > 0 ? 'right' : 'left'); return o.join(', ') || 'close';
};
// o: {w, h, pin, putts:[{p}], zoom, photo}. Units are yards from the middle of the green, same way up as the hole map.
Green.svg = (o, G) => {
  const W = o.zoom ? 16 : 40, H = W * o.h / o.w, c = o.zoom && o.pin ? o.pin : [0, 0], u = W / o.w, X = p => f(p[0]), Y = p => f(-p[1]), vb = [c[0] - W / 2, -c[1] - H / 2, W, H];
  let s = `<rect x="${f(vb[0])}" y="${f(vb[1])}" width="${f(W)}" height="${f(H)}" fill="#378a48"/>`;
  if (G?.kind === 'real' && (G.course?.map || o.live)) s += `<g transform="translate(${f(-G.green[0])} ${f(G.green[1])})">${HoleMap.layers(G, 4, o.live, 30)}</g>`;
  else if (G?.kind === 'photo') { const {url, w, h, k, t, a} = G.photo; s += `<g transform="translate(${-G.green[0]} ${G.green[1]}) rotate(${f(-a * 180 / Math.PI)}) scale(${k}) translate(${-t[0]} ${-t[1]})"><image href="${String(url).replace(/[&<>"]/g, '')}" width="${w}" height="${h}" preserveAspectRatio="none"/></g>`; }
  else s += '<ellipse rx="13.5" ry="15" fill="#a7e06c"/><ellipse rx="13.5" ry="15" fill="none" stroke="#74c257" stroke-width="1.4"/>';
  const lab = (p, t, dy = 0, size = 15) => `<text x="${X(p)}" y="${f(-p[1] + dy)}" text-anchor="middle" font-size="${f(size * u)}" font-weight="700" fill="#0f2417" stroke="#fff" stroke-width="${f(4 * u)}" paint-order="stroke">${t}</text>`;
  if (o.pin) for (const r of o.zoom ? [3, 6, 9] : [10, 20, 30]) s += `<circle cx="${X(o.pin)}" cy="${Y(o.pin)}" r="${f(r / FT)}" fill="none" stroke="#0f2417" stroke-opacity=".32" stroke-width="${f(1.2 * u)}" stroke-dasharray="${f(4 * u)} ${f(4 * u)}"/>` + `<text x="${X(o.pin)}" y="${f(-o.pin[1] + r / FT + 11 * u)}" text-anchor="middle" font-size="${f(11 * u)}" fill="#0f2417" fill-opacity=".7">${r} ft</text>`;
  (o.putts || []).forEach((q, i) => { const to = o.putts[i + 1]?.p || o.pin; if (to) s += `<path d="M${X(q.p)} ${Y(q.p)}L${X(to)} ${Y(to)}" stroke="#0f2417" stroke-width="${f(2 * u)}"/>`; });
  (o.putts || []).forEach((q, i) => { s += `<circle cx="${X(q.p)}" cy="${Y(q.p)}" r="${f(10 * u)}" fill="#fff" stroke="#0f2417" stroke-width="${f(2 * u)}"/><text x="${X(q.p)}" y="${f(-q.p[1] + 4.5 * u)}" text-anchor="middle" font-size="${f(13 * u)}" font-weight="700" fill="#0f2417">${i + 1}</text>` + lab(q.p, q.ft + ' ft', 25 * u); });
  if (o.pin) s += `<circle cx="${X(o.pin)}" cy="${Y(o.pin)}" r="${f(4 * u)}" fill="#0f2417"/><path d="M${X(o.pin)} ${Y(o.pin)}v${f(-34 * u)}l${f(18 * u)} ${f(7 * u)}l${f(-18 * u)} ${f(7 * u)}" fill="#ffd21f" stroke="#0f2417" stroke-width="${f(1.6 * u)}" stroke-linejoin="round"/>`;
  return `<svg id="green" viewBox="${vb.map(f).join(' ')}" width="${o.w}" height="${o.h}" role="img" aria-label="Map of the green. ${o.pin ? 'Tap where you putt from.' : 'Tap where the hole is.'}">${s}</svg>`;
};
Green.point = (svg, ev) => { const m = svg.getScreenCTM(); if (!m) return null; const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse()); return [+p.x.toFixed(2), +(-p.y).toFixed(2)]; };
window.Green = Green;
})();
