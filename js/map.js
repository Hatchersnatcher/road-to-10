// Hole maps. Positions are yards on the hole: x right of the tee-to-green line, y toward the green.
// Where a hole has real coordinates, every spot also converts to latitude and longitude.
(() => {
const HoleMap = {}, rad = d => d * Math.PI / 180, hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const YLAT = 121300, r1 = v => Math.round(v * 10) / 10;
HoleMap.dist = hyp;

// Shape of a hole from whatever is known: a traced path, a pinned satellite picture, or just the card.
HoleMap.shape = (course, n, yds, bend) => {
  const h = course.holes?.[n] || {};
  if (h.t && h.g) {                                                                               // pinned to the ground: tee, bends and green in latitude and longitude
    const o = h.t, brg = Geo.brg(o, h.g), G = {kind:'real', id:course.id, origin:o, geo:{lat:o[0], lon:o[1], brg}, water:[], sand:[], trees:[]};
    G.path = [o, ...(h.b || []), h.g].map(ll => HoleMap.local(G, ll)); G.green = G.path.at(-1); G.path[0] = [0, 0];
    const base = course.tees?.[course.map?.tee || 'White']?.[n - 1], len = hyp([0, 0], G.path[1]); G.start = course.map && base ? [0, 1].map(i => -G.path[1][i] / len * Math.max(-60, Math.min(90, yds - base))) : [0, 0]; return G;
  }
  if (h.path) return {kind:'traced', path:h.path, green:h.path.at(-1), geo:h.geo, water:h.water || [], sand:h.sand || [], trees:h.trees || []};
  const ph = course.photo;
  if (ph && h.pinTee && h.pinGreen) {
    const k = ph.ydPerPx || yds / hyp(h.pinTee, h.pinGreen), t = h.pinTee, g = h.pinGreen, a = Math.atan2(g[0] - t[0], t[1] - g[1]);
    const loc = ([px, py]) => { const e = (px - t[0]) * k, no = (t[1] - py) * k; return [r1(e * Math.cos(a) - no * Math.sin(a)), r1(e * Math.sin(a) + no * Math.cos(a))]; };
    const path = [[0, 0], ...(h.pinBend ? [loc(h.pinBend)] : []), loc(g)], ref = course.geoRef;
    const geo = {brg:(a * 180 / Math.PI + 360) % 360};
    if (ref) { geo.lat = ref.lat + (ref.y - t[1]) * k / YLAT; geo.lon = ref.lon + (t[0] - ref.x) * k / (YLAT * Math.cos(rad(ref.lat))); }
    return {kind:'photo', path, green:path.at(-1), geo, water:[], sand:[], trees:[], photo:{url:ph.url, w:ph.w, h:ph.h, k, t, a}};
  }
  const b = bend || h.bend || '', s = b === 'L' ? -1 : 1;
  let path = [[0, 0], [0, yds]];
  if (b) { const A = yds * .58, B = yds * .42, w = rad(32), e = [s * B * Math.sin(w), A + B * Math.cos(w)], L = Math.hypot(...e), c = e[1] / L, q = e[0] / L; path = [[0, 0], [r1(-A * q), r1(A * c)], [0, r1(L)]]; }
  return {kind:'drawn', path, green:path.at(-1), geo:h.brg != null ? {brg:h.brg} : null, water:[], sand:[], trees:[]};
};
HoleMap.local = (G, ll) => { const a = rad(G.geo.brg), [e, n] = Geo.en(G.origin || [G.geo.lat, G.geo.lon], ll); return [r1(e * Math.cos(a) - n * Math.sin(a)), r1(e * Math.sin(a) + n * Math.cos(a))]; };
HoleMap.latlon = (G, p) => {
  if (!G.geo || G.geo.lat == null) return null;
  const a = rad(G.geo.brg), e = p[0] * Math.cos(a) + p[1] * Math.sin(a), n = -p[0] * Math.sin(a) + p[1] * Math.cos(a); if (window.Geo) return Geo.fromEn([G.geo.lat, G.geo.lon], e, n);
  return [+(G.geo.lat + n / YLAT).toFixed(6), +(G.geo.lon + e / (YLAT * Math.cos(rad(G.geo.lat)))).toFixed(6)];
};
// The spot on the hole's line that is `d` yards from the ball, as far along as possible.
HoleMap.along = (G, from, d) => {
  if (hyp(from, G.green) <= d) return {p:G.green, dir:norm(from, G.green)};
  let best = null; const P = G.path;
  for (let i = 1; i < P.length; i++) for (let k = 0; k <= 40; k++) { const p = [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k / 40, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k / 40]; if (hyp(from, p) <= d && (!best || i * 41 + k > best.i)) best = {i:i * 41 + k, p}; }
  if (!best || hyp(best.p, from) < d * .6) { const u = norm(from, G.green); return {p:[from[0] + u[0] * d, from[1] + u[1] * d], dir:u}; }
  return {p:best.p, dir:norm(from, best.p)};
};
const norm = (a, b) => { const d = hyp(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
HoleMap.aimPoint = (G, from, d, off, toGreen) => { const t = toGreen ? {p:G.green, dir:norm(from, G.green)} : HoleMap.along(G, from, d); return [t.p[0] + t.dir[1] * off, t.p[1] - t.dir[0] * off]; };
// Left or right of the line the shot was meant to go on.
HoleMap.side = (G, from, to, toGreen) => {
  const t = toGreen ? {p:G.green, dir:norm(from, G.green)} : HoleMap.along(G, from, hyp(from, to)), o = (to[0] - t.p[0]) * t.dir[1] - (to[1] - t.p[1]) * t.dir[0];
  return {off:Math.round(o), side:o > (toGreen ? 7 : 13) ? 'R' : o < -(toGreen ? 7 : 13) ? 'L' : 'C', past:Math.round((to[0] - t.p[0]) * t.dir[0] + (to[1] - t.p[1]) * t.dir[1])};
};
HoleMap.surf = (G, p) => G.kind === 'real' && Geo.hasMap(G.id) ? Geo.surface(G.id, HoleMap.latlon(G, p)) : null;
// Front and back of the green on the line from the ball.
HoleMap.depth = (G, from) => { if (G.kind !== 'real' || !Geo.hasMap(G.id)) return null; const d = hyp(from, G.green), u = norm(from, G.green); let a = null, b = null; for (let k = -28; k <= 28; k++) if (HoleMap.surf(G, [G.green[0] + u[0] * k, G.green[1] + u[1] * k]) === 'green') { a ??= k; b = k; } return a == null || b - a < 8 ? null : [Math.round(d + a), Math.round(d + b)]; };
HoleMap.guessEnd = (G, from, to) => {
  const z = HoleMap.surf(G, to); if (z === 'green' || z === 'water' || z === 'trees' || z === 'sand') return z === 'green' && hyp(to, G.green) > 30 ? 'rough' : z;
  if (hyp(to, G.green) <= 15) return 'green';
  if (G.kind === 'traced') { const inE = ([x, y, a, b]) => ((to[0] - x) / (a + 3)) ** 2 + ((to[1] - y) / (b + 3)) ** 2 <= 1; if (G.water.some(inE)) return 'water'; if (G.sand.some(q => hyp(q, to) < 10)) return 'sand'; if (G.trees.some(inE)) return 'trees'; }
  let d = 1e9; for (let i = 1; i < G.path.length; i++) for (let k = 0; k <= 20; k++) d = Math.min(d, hyp(to, [G.path[i - 1][0] + (G.path[i][0] - G.path[i - 1][0]) * k / 20, G.path[i - 1][1] + (G.path[i][1] - G.path[i - 1][1]) * k / 20]));
  return d <= 17 ? 'fairway' : 'rough';
};

const f = v => v.toFixed(1), esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Pictures under a pinned hole, turned so the green is up: the height-scan map kept in the app, with the live satellite picture on top once it loads.
HoleMap.layers = (G, par, live, r = 0) => {
  const c = G.course || {}, m = c.map; let s = ''; const rot = `rotate(${f(-G.geo.brg)})`;
  if (m) { const [e, n] = Geo.en(G.origin, [m.lat, m.lon]); s += `<image href="${esc(m.jpg)}" x="${f(e + m.x0 / .9144)}" y="${f(-n + m.y0 / .9144)}" width="${f(m.cols * m.step / .9144)}" height="${f(m.rows * m.step / .9144)}" preserveAspectRatio="none"/>`; }
  if (live) { const mid = HoleMap.latlon(G, r ? G.green : [G.green[0] / 2, G.green[1] / 2]), R = r || Math.ceil(hyp([0, 0], G.green) / 2 / 20) * 20 + 80, pic = Geo.picture(mid, R, R, r ? 900 : 1500), [e, n] = Geo.en(G.origin, mid); s += `<image class="live" href="${esc(pic.url)}" x="${f(e + pic.e)}" y="${f(-n - pic.n)}" width="${f(pic.w)}" height="${f(pic.h)}" preserveAspectRatio="none" onerror="this.remove()"/>`; }
  return (!m ? `<polyline points="${G.path.map(p => f(p[0]) + ',' + f(-p[1])).join(' ')}" fill="none" stroke="#74c257" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="${f(G.green[0])}" cy="${f(-G.green[1])}" rx="13" ry="15" fill="#b6ec7a"/>` : '') + `<g transform="${rot}">${s}</g>`;
};
// o: {G, w, h, ball, shots, past, draft, aim, land, spread, trouble, lie}
HoleMap.svg = o => {
  const {G} = o, ratio = o.w / o.h, far = hyp(o.ball, G.green);
  const lo = Math.min(o.ball[1], ...(o.me && hyp(o.me, o.ball) < 60 ? [o.me[1]] : [])) - Math.min(46, far * .14 + 8), hi = Math.max(G.green[1] + Math.min(34, far * .14 + 16), ...(o.draft ? [o.draft[1] + 12] : []));
  const xs = [...G.path.filter(p => p[1] >= lo - 5).map(p => p[0]), o.ball[0], G.green[0], ...(o.draft ? [o.draft[0]] : []), ...(o.aim ? [o.aim[0]] : [])], x0 = Math.min(...xs), x1 = Math.max(...xs);
  let H = Math.max(hi - lo, 60), W = H * ratio; const need = x1 - x0 + 44; if (W < need) { W = need; H = W / ratio; }
  const cx = (x0 + x1) / 2, top = hi + (H - (hi - lo)) / 2, vb = [cx - W / 2, -top, W, H], u = H / o.h, X = p => f(p[0]), Y = p => f(-p[1]);
  const pts = P => P.map(p => X(p) + ',' + Y(p)).join(' '), line = (P, w, c, x = '') => `<polyline points="${pts(P)}" fill="none" stroke="${c}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
  let s = `<rect x="${f(vb[0])}" y="${f(vb[1])}" width="${f(W)}" height="${f(H)}" fill="#2c7a3f"/>`;
  if (G.kind === 'real') s += HoleMap.layers(G, o.par, o.live);
  else if (G.kind === 'photo') { const {url, w, h, k, t, a} = G.photo; s += `<g transform="rotate(${f(-a * 180 / Math.PI)}) scale(${k}) translate(${-t[0]} ${-t[1]})"><image href="${esc(url)}" width="${w}" height="${h}" preserveAspectRatio="none"/></g>`; }
  else {
    const fw = G.path, d0 = Math.min(90, hyp(fw[0], G.green) * .28), a = HoleMap.along(G, fw[0], d0).p, body = [a, ...fw.slice(1, -1).filter(p => hyp(p, fw[0]) > d0), fw.at(-1)];
    s += line(fw, 78, '#378a48');
    s += G.trees.map(([x, y, p, q]) => `<ellipse cx="${f(x)}" cy="${f(-y)}" rx="${f(p + 4)}" ry="${f(q + 4)}" fill="#1c5a30"/>`).join('');
    if (o.par > 3) s += line(body, 34, '#74c257') + line(body, 11, '#86d067');
    s += G.water.map(([x, y, p, q]) => `<ellipse cx="${f(x)}" cy="${f(-y)}" rx="${f(p)}" ry="${f(q)}" fill="#2a83c4"/>`).join('');
    s += `<ellipse cx="${X(G.green)}" cy="${Y(G.green)}" rx="13" ry="15" fill="#b6ec7a"/>`;
    s += G.sand.map(p => `<ellipse cx="${X(p)}" cy="${Y(p)}" rx="8" ry="6" fill="#f6e3b0"/>`).join('');
    s += `<rect x="-7" y="-4" width="14" height="8" rx="2" fill="#86d067"/>`;
  }
  // trouble sides
  for (const side of o.trouble || '') { const e = side === 'L' ? vb[0] : vb[0] + W - 16 * u; s += `<rect x="${f(e)}" y="${f(vb[1])}" width="${f(16 * u)}" height="${f(H)}" fill="url(#trb)"/>`; }
  const txt = (p, t, c = '#fff', size = 13, anchor = 'middle', w = 700) => `<text x="${f(p[0])}" y="${f(p[1])}" text-anchor="${anchor}" font-size="${f(size * u)}" font-weight="${w}" fill="${c}" stroke="#0f2417" stroke-width="${f(3 * u)}" paint-order="stroke">${esc(t)}</text>`;
  // yards left, as rings round the green
  for (const d of [100, 150, 200, 250]) if (d < far - 18 && far > 130) { const p = HoleMap.along({path:[...G.path].reverse(), green:G.path[0]}, G.green, d).p; s += `<path d="M${f(p[0] - 17)} ${Y(p)}H${f(p[0] + 17)}" stroke="#fff" stroke-width="${f(1.4 * u)}" stroke-dasharray="${f(3 * u)} ${f(3 * u)}" opacity=".85"/>` + txt([p[0] + 20, -p[1] + 4 * u], d, '#fff', 12, 'start'); }
  s += (o.past || []).map(q => `<circle cx="${f(q.to[0])}" cy="${f(-q.to[1])}" r="${f(4 * u)}" fill="${Caddie.inPlay(q) ? '#fff' : '#ff6a4d'}" opacity=".75"/>`).join('');
  if (o.aim) { const sp = o.spread || 14; s += line([o.ball, o.aim], 2 * u, '#ffd21f') + `<ellipse cx="${X(o.aim)}" cy="${Y(o.aim)}" rx="${f(sp)}" ry="${f(sp * .8)}" fill="#ffd21f" opacity=".28"/><circle cx="${X(o.aim)}" cy="${Y(o.aim)}" r="${f(5 * u)}" fill="#ffd21f" stroke="#0f2417" stroke-width="${f(1.5 * u)}"/>`; }
  (o.shots || []).forEach((q, i) => { s += line([q.from, q.to], 1.6 * u, '#fff', `opacity=".9" ${q.measured ? '' : `stroke-dasharray="${f(4 * u)} ${f(3 * u)}"`}`) + `<circle cx="${f(q.to[0])}" cy="${f(-q.to[1])}" r="${f(8 * u)}" fill="${q.end === 'lost' || q.end === 'water' ? '#ff6a4d' : '#fff'}" ${q.measured ? '' : 'fill-opacity=".6"'}/>` + `<text x="${f(q.to[0])}" y="${f(-q.to[1] + 4 * u)}" text-anchor="middle" font-size="${f(11 * u)}" font-weight="700" fill="#0f2417">${i + 1}</text>`; });
  s += `<path d="M${X(G.green)} ${Y(G.green)}v${f(-24 * u)}l${f(15 * u)} ${f(6 * u)}l${f(-15 * u)} ${f(6 * u)}" fill="#ffd21f" stroke="#0f2417" stroke-width="${f(1.4 * u)}" stroke-linejoin="round"/>`;
  s += `<circle cx="${X(o.ball)}" cy="${Y(o.ball)}" r="${f(5.5 * u)}" fill="#fff" stroke="#0f2417" stroke-width="${f(2 * u)}"/>`;
  s += (o.stops || []).map(q => `<circle cx="${X(q)}" cy="${Y(q)}" r="${f(8 * u)}" fill="none" stroke="#2b7bff" stroke-width="${f(3 * u)}"/>`).join('');
  if (o.me) s += `<g id="me"><circle cx="${X(o.me)}" cy="${Y(o.me)}" r="${f(11 * u)}" fill="#2b7bff" opacity=".3"/><circle cx="${X(o.me)}" cy="${Y(o.me)}" r="${f(6 * u)}" fill="#2b7bff" stroke="#fff" stroke-width="${f(2 * u)}"/></g>`;
  if (o.draft) s += line([o.ball, o.draft], 2 * u, '#fff') + `<circle cx="${X(o.draft)}" cy="${Y(o.draft)}" r="${f(18 * u)}" fill="none" stroke="#fff" stroke-width="${f(2.5 * u)}"/><circle cx="${X(o.draft)}" cy="${Y(o.draft)}" r="${f(4 * u)}" fill="#fff"/>` + txt([o.draft[0], -o.draft[1] - 24 * u], Math.round(hyp(o.ball, o.draft)) + ' yds', '#fff', 15);
  const dfs = `<defs><pattern id="trb" width="${f(9 * u)}" height="${f(9 * u)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${f(4.5 * u)}" height="${f(9 * u)}" fill="#ff5a3c"/></pattern></defs>`;
  return `<svg id="map" viewBox="${vb.map(f).join(' ')}" width="${o.w}" height="${o.h}" role="img" aria-label="Map of the hole, green at the top. Tap where your ball finished.">${dfs}${s}</svg>`;
};
HoleMap.point = (svg, ev) => { const m = svg.getScreenCTM(); if (!m) return null; const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse()); return [Math.round(p.x), Math.round(-p.y)]; };
window.HoleMap = HoleMap;
})();
