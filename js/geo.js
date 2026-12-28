// Everything about the real world: heights and surfaces from public height scans, GPS, live pictures and live weather.
(() => {
const rad = d => d * Math.PI / 180, YD = 0.9144, MLAT = 111132.9, MLON = 111319.5, R = 6378137;
const Geo = {};
Geo.yds = (a, b) => Math.hypot((b[0] - a[0]) * MLAT, (b[1] - a[1]) * MLON * Math.cos(rad(a[0]))) / YD;
// yards east and north of point o
Geo.en = (o, p) => [(p[1] - o[1]) * MLON * Math.cos(rad(o[0])) / YD, (p[0] - o[0]) * MLAT / YD];
Geo.fromEn = (o, e, n) => [+(o[0] + n * YD / MLAT).toFixed(6), +(o[1] + e * YD / (MLON * Math.cos(rad(o[0])))).toFixed(6)];
Geo.brg = (a, b) => { const [e, n] = Geo.en(a, b); return (Math.atan2(e, n) * 180 / Math.PI + 360) % 360; };

// ---- Heights and surfaces ------------------------------------------------------------------
// maps/<id>.dem: gzip of row-differenced centimetres, then one surface byte per cell. 0 grass, 1 trees, 2 water, 3 sand, 4 green, 5 building.
const T = {}, SURF = ['grass', 'trees', 'water', 'sand', 'green', 'building'];
Geo.loadMap = async course => {
  const m = course?.map; if (!m || T[course.id]) return T[course?.id] || null;
  try {
    const res = await fetch(m.dem), raw = new Uint8Array(await res.arrayBuffer()), buf = raw[0] === 0x1f ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw.buffer;
    const n = m.cols * m.rows, d = new Int16Array(buf, 0, n), kind = new Uint8Array(buf, n * 2, n), z = new Float32Array(n);
    for (let r = 0; r < m.rows; r++) { let a = 0; for (let c = 0; c < m.cols; c++) { a += d[r * m.cols + c]; z[r * m.cols + c] = a / 100; } }
    return T[course.id] = {m, z, kind};
  } catch { return null; }
};
Geo.hasMap = id => !!T[id];
const cell = (t, ll) => { const {m} = t; return [((ll[1] - m.lon) * MLON * Math.cos(rad(m.lat)) - m.x0) / m.step - .5, ((m.lat - ll[0]) * MLAT - m.y0) / m.step - .5]; };
Geo.height = (id, ll) => { const t = T[id]; if (!t || !ll) return null; const [x, y] = cell(t, ll), {cols, rows} = t.m; if (x < 0 || y < 0 || x > cols - 1.01 || y > rows - 1.01) return null; const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, k = j * cols + i, z = t.z; return (z[k] * (1 - a) + z[k + 1] * a) * (1 - b) + (z[k + cols] * (1 - a) + z[k + cols + 1] * a) * b; };
Geo.surface = (id, ll) => { const t = T[id]; if (!t || !ll) return null; const [x, y] = cell(t, ll).map(Math.round), {cols, rows} = t.m; return x < 0 || y < 0 || x >= cols || y >= rows ? null : SURF[t.kind[y * cols + x]]; };
// Yards uphill (+) or downhill (−) from a to b.
Geo.climb = (id, a, b) => { const p = Geo.height(id, a), q = Geo.height(id, b); return p == null || q == null ? null : (q - p) / YD; };
// Big tilt only: rise over the putt, and which way the ground falls across it. Small breaks near the cup are past what the scan can show.
Geo.putt = (id, from, pin) => {
  const d = Geo.yds(from, pin); if (!T[id] || d < 2) return null; const n = Math.max(4, Math.round(d)), h0 = Geo.height(id, from), h1 = Geo.height(id, pin); if (h0 == null || h1 == null) return null;
  const [e, no] = Geo.en(from, pin), u = [e / d, no / d]; let side = 0, w = 0;
  for (let i = 0; i <= n; i++) { const f = i / n, c = [e * f, no * f], L = Geo.height(id, Geo.fromEn(from, c[0] - u[1] * 2, c[1] + u[0] * 2)), Q = Geo.height(id, Geo.fromEn(from, c[0] + u[1] * 2, c[1] - u[0] * 2)); if (L == null || Q == null) return null; const k = .6 + f; side += k * (L - Q) / (4 * YD); w += k; }
  return {rise:(h1 - h0) * 39.37, grade:(h1 - h0) / (d * YD), cross:side / w, ft:d * 3};   // cross + means the left side is higher, so it breaks right
};
Geo.puttWords = p => {
  if (!p) return ''; const c = Math.abs(p.cross), g = p.grade, side = p.cross > 0 ? 'right' : 'left', a = c < .008 ? 'Pretty straight' : c < .018 ? `Breaks a little ${side}` : c < .032 ? `Breaks ${side}` : `Breaks hard ${side}`, r = Math.round(Math.abs(p.rise));
  return a + (Math.abs(g) < .008 || r < 2 ? ', about level' : g > 0 ? `, uphill ${r} inches` : `, downhill ${r} inches`) + '.';
};

// ---- GPS -----------------------------------------------------------------------------------
const Gps = {on:false, pos:null, err:''}; let id = null, cb = null;
Gps.start = f => { cb = f; if (id != null || !navigator.geolocation) { if (!navigator.geolocation) Gps.err = 'This phone won’t share its location here.'; return; } Gps.on = true; Gps.err = '';
  id = navigator.geolocation.watchPosition(p => { const old = Gps.pos; Gps.pos = {ll:[p.coords.latitude, p.coords.longitude], acc:p.coords.accuracy / YD, t:Date.now()}; Gps.err = ''; if (!old || Geo.yds(old.ll, Gps.pos.ll) > 3 || Math.abs(old.acc - Gps.pos.acc) > 5) cb?.(); }, e => { Gps.err = e.code === 1 ? 'Location is off for this app. Turn it on in Settings, Privacy, Location Services, Safari Websites.' : 'No GPS fix yet.'; if (e.code === 1) Gps.stop(true); cb?.(); }, {enableHighAccuracy:true, maximumAge:3000, timeout:20000}); };
Gps.stop = keep => { if (id != null) navigator.geolocation.clearWatch(id); id = null; Gps.on = false; if (!keep) Gps.err = ''; };
Gps.fresh = () => Gps.pos && Date.now() - Gps.pos.t < 30000 ? Gps.pos : null;

// ---- Live pictures ------------------------------------------------------------------------
// Straight-down pictures: NC OneMap (6 inch, North Carolina only) and the USGS National Map (NAIP, public domain).
const merc = ll => [R * rad(ll[1]), R * Math.log(Math.tan(Math.PI / 4 + rad(ll[0]) / 2))], inNC = ll => ll[0] > 33.8 && ll[0] < 36.6 && ll[1] > -84.4 && ll[1] < -75.4 && !(ll[0] < 35 && ll[1] < -79.0 && ll[0] < 34.8);
const SRC = {nc:'https://services.nconemap.gov/secure/rest/services/Imagery/Orthoimagery_Latest/ImageServer/exportImage', us:'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage'};
// A picture that covers `r` yards each way around a point. Returns where it sits, in yards from that point.
Geo.picture = (ll, rx, ry, px = 1400, src) => { const k = 1 / Math.cos(rad(ll[0])), [x, y] = merc(ll), a = rx * YD * k, b = ry * YD * k, s = px / Math.max(rx, ry) / 2; const S = src || (inNC(ll) ? 'nc' : 'us'); return {src:S, url:`${SRC[S]}?bbox=${[x - a, y - b, x + a, y + b].map(v => v.toFixed(1)).join(',')}&bboxSR=3857&imageSR=3857&size=${Math.round(rx * 2 * s)},${Math.round(ry * 2 * s)}&format=jpg&f=image`, e:-rx, n:ry, w:rx * 2, h:ry * 2}; };
Geo.credit = src => src === 'nc' ? 'Picture: NC OneMap' : 'Picture: USGS National Map';

// ---- Weather ------------------------------------------------------------------------------
// National Weather Service hourly forecast. Free, no key.
Geo.weather = async (ll, signal) => {
  const get = async u => { const r = await fetch(u, {signal, headers:{Accept:'application/geo+json'}}); if (!r.ok) throw new Error('weather ' + r.status); return r.json(); };
  const p = await get(`https://api.weather.gov/points/${ll[0].toFixed(4)},${ll[1].toFixed(4)}`), f = await get(String(p.properties.forecastHourly).replace(/^http:/, 'https:')), days = {};
  for (const h of f.properties.periods || []) { const t = String(h.startTime), date = t.slice(0, 10), w = String(h.windSpeed || '').match(/\d+/g) || [0]; (days[date] ||= []).push({t:t.slice(11, 16), temp:Number(h.temperatureUnit === 'C' ? h.temperature * 9 / 5 + 32 : h.temperature), wind:Math.round(w.reduce((a, b) => a + +b, 0) / w.length), dir:String(h.windDirection || ''), pop:h.probabilityOfPrecipitation?.value ?? 0, sky:String(h.shortForecast || '')}); }
  return days;
};
window.Geo = Geo; window.Gps = Gps;
})();
