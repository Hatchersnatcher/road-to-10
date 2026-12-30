// The caddie's thinking. No screens, storage or network in here, so it works with no signal
// and can move to another app as it is.
(root => {
const Caddie = {};

// ---- Clubs -------------------------------------------------------------------------------
// A driver shot type counts as its own club, so each one learns its own distance and miss.
const NAMES = {dr:'Driver',drh:'Driver, high',drx:'Driver, cut',drc:'Driver, choked down',w3:'3-wood',w5:'5-wood',w7:'7-wood',h2:'2-hybrid',h3:'3-hybrid',h4:'4-hybrid',h5:'5-hybrid',h6:'6-hybrid',
  i2:'2-iron',i3:'3-iron',i4:'4-iron',i5:'5-iron',i6:'6-iron',i7:'7-iron',i8:'8-iron',i9:'9-iron',pw:'Pitching wedge',gw:'Gap wedge',sw:'Sand wedge',lw:'Lob wedge',pt:'Putter',iron:'An iron'};
const ORDER = Object.keys(NAMES);
const ROLL = {dr:10,drh:6,drx:12,drc:10,w3:10,w5:10,w7:6,h:6,i5:6,i6:5,i7:5,i8:4,i9:3,pw:2,gw:1,sw:0,lw:0};
let own = {};
Caddie.useNames = profile => { own = Object.fromEntries((profile?.clubs || []).filter(c => c.name).map(c => [c.id, c.name])); };
Caddie.name = id => own[id] || NAMES[id] || String(id || '');
Caddie.order = id => { const k = ORDER.indexOf(id); return k < 0 ? 99 : k; };
const fam = id => /^(dr.?|w\d)$/.test(id) ? 'wood' : /^h/.test(id) ? 'hybrid' : /^i/.test(id) ? 'iron' : id === 'pt' ? 'putter' : 'wedge';
Caddie.family = fam;
const roll = id => ROLL[id] ?? ROLL[id?.[0]] ?? 5;

// ---- Weather -----------------------------------------------------------------------------
// Andrew Rice's Trackman tests, GOLF.com: about 2 yards per 10°F for every club, and on a 300-yard
// drive a 20 mph headwind costs 41 yards while a 20 mph tailwind adds 33.
const HEAD = 41/300/20, TAIL = 33/300/20, BASE_T = 70;
const rad = d => d * Math.PI / 180;
// rel: where the wind comes from, seen from the ball. 0 into you, 90 from the right, 180 behind, 270 from the left.
Caddie.headwind = wx => wx && wx.wind && wx.rel != null ? wx.wind * Math.cos(rad(wx.rel)) : 0;
Caddie.crosswind = wx => wx && wx.wind && wx.rel != null ? wx.wind * Math.sin(rad(wx.rel)) : 0; // + from the right
const windPct = wx => { const h = Caddie.headwind(wx); return h > 0 ? -HEAD * h : -TAIL * h; };
const tempYds = wx => wx && wx.temp != null ? (wx.temp - BASE_T) * 0.2 : 0;
Caddie.withWeather = (yds, wx) => yds * (1 + windPct(wx)) + tempYds(wx);
Caddie.normal = (yds, wx) => (yds - tempYds(wx)) / (1 + windPct(wx));       // back to a calm 70°F day
// What a logged shot would have gone on level ground, calm, 70°F. A yard for every yard up or down.
Caddie.flat = s => Caddie.normal(s.dist + (s.climb || 0), s.wx) / (s.lie === 'rough' ? .95 : s.lie === 'sand' ? .9 : 1);
Caddie.playsLike = (yds, wx) => Math.round(Caddie.normal(yds, wx));

// ---- Reading the log ---------------------------------------------------------------------
Caddie.shots = rounds => {
  const out = [];
  for (const r of rounds) for (const [n, h] of Object.entries(r.holes || {})) (h.shots || []).forEach((s, i) => out.push({...s, hole:+n, i, round:r.id, courseId:r.courseId, date:r.date, par:h.par}));
  out.sort((a, b) => String(a.t || a.date) < String(b.t || b.date) ? -1 : 1); const order = [...new Set(out.map(s => s.round))].reverse(); for (const s of out) s.ago = order.indexOf(s.round);
  return out;
};
// Off the grass the shorter irons are trusted more, and no wood or hybrid is good.
// Where real shots have changed a number that was typed in.
Caddie.changed = (profile, shots) => (profile?.clubs || []).map(c => Caddie.club(c.id, profile, shots)).filter(k => k.logged >= 3 && k.base && Math.abs(k.total - k.base) >= 4).map(k => ({id:k.id, t:`You now ${k.said.carry ? 'carry' : 'hit'} the ${/^\d/.test(k.name) ? k.name : k.name[0].toLowerCase() + k.name.slice(1)} ${k.said.carry ? k.carry : k.total}. It started at ${k.said.carry || Math.round(k.base)}, and ${k.logged} shots moved it.`}));
const DECK = {i5:.42,i6:.36,i7:.30,i8:.26,i9:.22,pw:.18,gw:.16,sw:.16,lw:.16};
const isBad = e => e === 'lost' || e === 'water' || e === 'trees';
const inPlay = s => !isBad(s.end) && !s.mishit;

// How far each club goes: the player's own number to start with, then real shots take over.
Caddie.club = (id, profile, shots) => {
  const c = (profile?.clubs || []).find(x => x.id === id) || {id};
  let base = c.total ?? (c.carry != null ? c.carry + roll(id) : c.best ? c.best * .95 : null);
  const kind = {drc:-12, drh:5, drx:-5}[id], soft = kind != null && base == null;             // from the plain driver until it has its own shots
  if (soft) { const d = Caddie.club('dr', profile, shots); if (d.total) base = d.total + kind; }
  const mine = shots.filter(s => s.club === id && s.dist > 20 && s.measured && !s.mishit && !s.partial && s.end !== 'lost' && s.end !== 'water')
    .map(s => ({d:Caddie.flat(s), lie:s.lie, ago:s.ago || 0})).filter(s => base == null || s.d > base * .7);
  const w = base == null ? 0 : c.est || soft || c.total == null && c.carry == null ? 2 : 4;
  let sum = (base || 0) * w, sw = w;
  mine.forEach((s, i) => { const k = Math.pow(.97, mine.length - 1 - i) * Math.pow(.9, s.ago); sum += s.d * k; sw += k; });
  const total = sw ? sum / sw : null;
  const mean = mine.length ? mine.reduce((a, s) => a + s.d, 0) / mine.length : null;
  const sd = mine.length > 2 ? Math.sqrt(mine.reduce((a, s) => a + (s.d - mean) ** 2, 0) / (mine.length - 1)) : null;
  const n = mine.length;
  return {id, name:c.name || Caddie.name(id), said:soft || c.total == null && c.carry == null ? {...c, est:true} : c, base, total:total == null ? null : Math.round(total), carry:total == null ? null : Math.round(total - (c.total && c.carry ? c.total - c.carry : roll(id))),
    logged:n, average:mean == null ? null : Math.round(mean), spread:sd == null ? null : Math.round(sd), best:Math.max(c.best || 0, ...mine.map(s => Math.round(s.d))) || null, limit:c.limit || null,
    trust:n >= 8 ? 'learned' : n >= 3 ? 'early' : 'few'};
};

// Which way a club misses. Today's shots count three times, older ones fade.
const START = { // starting guesses, replaced as shots come in
  tee:{driver:[.36,.20], wood:[.28,.11], hybrid:[.28,.06], iron:[.20,.04], wedge:[.12,.02]},
  deck:{wood:[.62,.10], hybrid:[.55,.08], iron:[.30,.04], wedge:[.18,.02]}};
Caddie.misses = (id, shots, swings, today, where = 'tee', safe = false) => {
  const want = s => (where === 'tee') === (s.lie === 'tee');
  let own = shots.filter(s => s.club === id && want(s));
  if (/^dr/.test(id) && own.length < 4) own = shots.filter(s => /^dr/.test(s.club) && want(s));
  const ev = own.map((s, i) => ({s, w:(s.round === today ? 2 : 1) * Math.pow(.97, own.length - 1 - i) * Math.pow(.9, s.ago || 0)}));
  if (own.length < 6) for (const v of swings || []) if (v.club === (id === 'drc' ? 'dr' : id) && 'LCR'.includes(v.side || '-')) ev.push({s:{side:v.side, end:'', video:true}, w:1});
  const t = {n:own.length, today:own.filter(s => s.round === today).length, L:0, C:0, R:0, bad:0, lost:0, w:0, own};
  for (const {s, w} of ev) { t[s.side || 'C'] += w; if (!s.video) { t.w += w; if (isBad(s.end) || s.mishit) t.bad += w; if (s.end === 'lost' || s.end === 'water') t.lost += w; } }
  const st = [...(START[where][/^dr/.test(id) ? 'driver' : fam(id)] || START[where][fam(id)] || [.2,.05])], k = 5; if (where === 'deck' && DECK[id]) st[0] = DECK[id];
  const sideW = t.L + t.C + t.R;
  if (safe && where === 'tee') { st[0] *= .6; st[1] *= .5; }
  t.pBad = (st[0] * k + t.bad) / (k + t.w); t.pLost = (st[1] * k + t.lost) / (k + t.w);
  t.lean = sideW ? (t.R - t.L) / (sideW + 1) : 0;          // + right, − left
  t.leftN = own.filter(s => s.side === 'L').length; t.rightN = own.filter(s => s.side === 'R').length;
  t.goodN = own.filter(inPlay).length; t.videoL = (swings || []).filter(v => v.club === id && v.side === 'L').length;
  return t;
};

// ---- Shape: how far right (+) or left (−) of the aim line each club finishes --------------
Caddie.shape = (id, profile, shots) => {
  const c = (profile?.clubs || []).find(x => x.id === id), sh = {...(c?.move != null ? {move:c.move, est:c.moveEst} : profile?.shape?.[fam(id)] || {move:0})};
  const key = id === 'drc' ? ['dr', 'drc'] : [id]; if (id === 'drx' && c?.move == null) { sh.move = 15; sh.est = true; }
  const d = shots.filter(s => key.includes(s.club) && s.off != null && !s.mishit && s.measured && s.lie !== 'trees').map(s => Math.max(-60, Math.min(60, s.off - (s.aimOff || 0))));
  let sum = (sh.move || 0) * 4, w = 4; d.forEach((x, i) => { const k = Math.pow(.95, d.length - 1 - i); sum += x * k; w += k; });
  const srt = [...d].sort((x, y) => x - y);
  return {move:Math.round(sum / w), n:d.length, start:sh.move || 0, est:!d.length || d.length < 3, lo:srt.length > 2 ? srt[Math.floor(srt.length * .1)] : null, hi:srt.length > 2 ? srt[Math.ceil(srt.length * .9) - 1] : null};
};

// ---- Advice ------------------------------------------------------------------------------
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const wxWords = wx => { if (!wx) return ''; const o = []; if (wx.temp != null) o.push(Math.round(wx.temp) + '°'); const h = Caddie.headwind(wx), c = Caddie.crosswind(wx);
  if (Math.abs(h) >= 4) o.push(Math.round(Math.abs(h)) + ' mph ' + (h > 0 ? 'into you' : 'behind you')); else if (Math.abs(c) >= 5) o.push(Math.round(Math.abs(c)) + ' mph from the ' + (c > 0 ? 'right' : 'left')); return o.join(' and '); };
Caddie.wxWords = wxWords;
const plain = c => /^\d/.test(c.name) ? c.name : c.name.split(',')[0].replace(/^[A-Z]/, x => x.toLowerCase());
const shapeLine = (c, m, sh) => {
  if (m.today >= 2) { const t = m.own.slice(-m.today), l = t.filter(s => s.side === 'L').length, r = t.filter(s => s.side === 'R').length; if (Math.max(l, r) >= 2) return `your ${plain(c)} has gone ${l >= r ? 'left' : 'right'} ${Math.max(l, r)} of ${m.today} times today`; }
  if (!sh.est && Math.abs(sh.move) >= 4) return `your ${plain(c)} finishes about ${Math.abs(sh.move)} yards ${sh.move > 0 ? 'right' : 'left'} of your line${sh.lo != null ? `, anywhere from ${Math.abs(sh.lo)} ${sh.lo < 0 ? 'left' : 'right'} to ${Math.abs(sh.hi)} ${sh.hi < 0 ? 'left' : 'right'}` : ''}`;
  if (sh.move >= 4) return `your ${plain(c)} fades, and I'm allowing ${sh.move} yards for it`;
  if (m.n >= 4 && Math.max(m.leftN, m.rightN) / m.n >= .4) return `your ${plain(c)} goes ${m.leftN >= m.rightN ? 'left' : 'right'} on ${Math.max(m.leftN, m.rightN)} of ${m.n}`;
  if (m.videoL && m.n < 4) return `your ${plain(c)} can pull left or slice right, so the middle gives you the most room`;
  return '';
};
const missSide = (trouble, green, avoid) => trouble === 'L' ? 'Miss right. Left is the trouble.' : trouble === 'R' ? 'Miss left. Right is the trouble.' : trouble === 'LR' ? (green ? 'Miss short. Both sides are trouble.' : 'Short is better than either side.') : avoid ? 'Stay away from: ' + avoid.replace(/^The /, 'the ') : 'No trouble marked here yet. Tap a side if there is some.';
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.') : '';

// Where a club really finishes: a cloud of points [yards right of the aim line, share of its usual distance, weight].
// It starts from what the player said about the club and fills up with logged shots.
const LAT = {driver:.075, wood:.08, hybrid:.075, iron:.075, wedge:.06, putter:.05}, LONG = {driver:.05, wood:.06, hybrid:.06, iron:.05, wedge:.06, putter:.05}, Q = [-1.5, -.8, -.35, .35, .8, 1.5];
const MIS = {tee:{driver:.07, wood:.09, hybrid:.09, iron:.05, wedge:.04}, deck:{driver:.6, wood:.36, hybrid:.3, wedge:.07}}, IMIS = {i2:.35, i3:.33, i4:.27, i5:.2, i6:.16, i7:.12, i8:.1, i9:.08};
const kindOf = id => /^dr/.test(id) ? 'driver' : fam(id);
Caddie.cloud = (id, profile, shots, today) => {
  const c = Caddie.club(id, profile, shots), k = kindOf(id), L = (c.total || 150) * LAT[k], out = [], own = shots.filter(s => (s.club === id || id === 'drc' && s.club === 'dr') && s.off != null && s.measured && !s.mishit && s.lie !== 'trees');
  const comps = k === 'driver' && profile?.twoWay ? (id === 'drx' ? [[12, 17, .56], [-9, 14, .24], [42, 16, .2]] : [[-6, 20, .68], [36, 17, .32]]) : profile?.twoWayIrons && fam(id) === 'iron' ? [[Caddie.shape(id, profile, []).move, L * .85, .76], [-L * 1.1, L * .7, .24]] : [[Caddie.shape(id, profile, []).move, L, 1]], prior = 9;
  for (const [mu, sd, w] of comps) for (const q of Q) for (const z of [-1.1, 0, .7]) out.push([mu + sd * q, 1 + LONG[k] * z, prior * w / (Q.length * 3)]);
  own.forEach((s, i) => out.push([Math.max(-70, Math.min(70, s.off - (s.aimOff || 0))), Math.max(.8, Math.min(1.12, Caddie.flat(s) / (c.total || Caddie.flat(s)))), (s.round === today ? 2 : 1) * Math.pow(.97, own.length - 1 - i) * Math.pow(.9, s.ago || 0)]));
  const t = out.reduce((a, p) => a + p[2], 0); out.forEach(p => { p[2] /= t; }); return out;
};
Caddie.mishitRate = (id, lie, shots) => { const k = kindOf(id), p0 = lie === 'tee' ? MIS.tee[k] : IMIS[id] ?? MIS.deck[k] ?? .15, own = shots.filter(s => s.club === id && (s.lie === 'tee') === (lie === 'tee')), w = own.map(s => Math.pow(.9, s.ago || 0)), n = w.reduce((a, b) => a + b, 0), bad = own.reduce((a, s, i) => a + (s.mishit ? w[i] : 0), 0); return (p0 * 10 + bad) / (10 + n) * (lie === 'rough' ? 1.25 : lie === 'sand' ? 1.5 : 1); };

// Average strokes to finish the hole with this club and aim, playing the whole cloud over the real hole.
function outcome(ctx, c, cloud, pm, off, toG, land) {
  const {G, from} = ctx, HM = ctx.HM, S = ctx.Stats, half = toG ? 13 : 16, T = toG ? ctx.hole.greenTrouble || '' : ctx.hole.trouble || '', max = !toG && ctx.hole.max || 0; let sum = 0, risk = 0, pen = 0;
  const end = (p, d, x) => {
    const togo = HM.dist(p, G.green), z = ctx.surf ? ctx.surf(p) : null; let lie, lost = 0;
    if (togo <= 13 && z !== 'sand' && z !== 'water') return [S.putts(Math.max(3, togo * 3)), 0, 0];
    if (z) { if (z === 'trees' || z === 'building') { lie = 'trees'; lost = ctx.surf([p[0] + 9, p[1]]) === 'trees' && ctx.surf([p[0] - 9, p[1]]) === 'trees' ? .42 : .12; } else if (z === 'water') return [S.expect('rough', togo) + 1, 1, 1]; else if (z === 'sand') { lie = 'sand'; lost = 0; } else lie = Math.abs(x) <= half ? 'fairway' : 'rough'; }
    else { const m = x > 0 ? 'R' : 'L', a = Math.abs(x); if (T.includes(m) && a > (toG ? 15 : 22)) { lie = 'trees'; lost = toG ? .25 : Math.min(.65, .25 + (a - 22) * .02); } else if (!T.includes(m) && a > 40) { lie = 'trees'; lost = .15; } else lie = a <= half ? 'fairway' : 'rough'; }
    if (max && d > max + 5) { lie = 'trees'; lost = Math.max(lost, .5); }
    const bad = lie === 'trees' ? 1 : 0; return [(1 - lost) * (S.expect(lie, Math.max(5, togo)) + (lie === 'sand' ? ctx.sandTax || 0 : 0)) + lost * (1 + S.expect(from.lie, from.toGreen)), bad, lost];
  };
  for (const [x, f, w] of cloud) { const d = land * f, p = HM.aimPoint(G, from.p, d, off + x, toG && d >= from.toGreen - 4), q = toG ? (() => { const u = [(G.green[0] - from.p[0]) / from.toGreen, (G.green[1] - from.p[1]) / from.toGreen]; return [from.p[0] + u[0] * d + u[1] * (off + x), from.p[1] + u[1] * d - u[0] * (off + x)]; })() : p, r = end(q, d, off + x); sum += w * r[0]; risk += w * r[1]; pen += w * r[2]; }
  return {exp:1 + (1 - pm) * sum + pm * S.expect(from.lie === 'tee' ? 'rough' : from.lie, Math.max(20, from.toGreen - land * .35)), risk:risk * (1 - pm), pen:pen * (1 - pm)};
}
// Shots from the trees at the target: how many, and how many got out clean.
Caddie.hero = shots => { const a = shots.filter(s => s.hero); return {n:a.length, won:a.filter(s => !s.mishit && !isBad(s.end) && s.end !== 'sand').length}; };
const pctOf = v => Math.round(v * 20) * 5, aimWords = (off, green) => { const m = Math.abs(off), side = off < 0 ? 'left' : 'right'; return green ? (m >= 3 ? `just ${side} of the middle` : 'middle of the green') : m >= 13 ? `${side} edge of the fairway` : m >= 5 ? `${side} center` : 'center'; };
const STRAIGHT = d => ({kind:'drawn', path:[[0, 0], [0, d]], green:[0, d], geo:null});

// ctx: {profile, rounds, swings, roundId, hole:{par,yds,trouble,greenTrouble,max,play,avoid}, wx, from:{toGreen,lie,p}, G, HM, Stats, surf(p), climb(p), notes, lastDuff}
// Every number here comes from the player's own distances and misses, the hole and the weather.
Caddie.advise = ctx => {
  const live = ctx.rounds.filter(r => r.holes), shots = Caddie.shots(live), lie = ctx.from.lie; ctx = {...ctx, HM:ctx.HM || root.HoleMap, Stats:ctx.Stats || root.Stats, G:ctx.G || STRAIGHT(ctx.from.toGreen)}; ctx.from = {...ctx.from, p:ctx.from.p || [0, 0], toGreen:Math.max(1, ctx.from.toGreen)};
  if (ctx.laser) { const p = ctx.from.p, g = ctx.G.green, d = ctx.HM.dist(p, g) || 1, pin = g.map((v, i) => p[i] + (v - p[i]) * ctx.laser / d); ctx.G = {...ctx.G, green:pin, path:[...ctx.G.path.slice(0, -1), pin]}; ctx.from.toGreen = ctx.laser; if (ctx.laserUp != null) { const k = ctx.laserUp / ctx.laser; ctx.climb = q => ctx.HM.dist(p, q) * k; } }  // the rangefinder's number wins, and its slope replaces the height map's
  const toGreen = Math.round(ctx.from.toGreen), N = ctx.notes || {}, climb = p => ctx.climb?.(p) || 0, up = climb(ctx.G.green); ctx.sandTax = Caddie.sand(shots, ctx.profile).tax;
  const bag = [...new Set([...(ctx.profile?.clubs || []).filter(c => !c.out).map(c => c.id), ...(ctx.profile?.clubs?.some(c => c.id === 'dr' && !c.out) ? ['drh', 'drx', 'drc'] : [])])].filter(id => id !== 'pt');
  const clubs = bag.map(id => Caddie.club(id, ctx.profile, shots)).filter(c => c.total), why = [];
  if (!clubs.length) return {club:null, name:'Add your clubs first', aim:'', aimOff:0, land:0, why:['Open Me and put in how far you hit a few clubs.'], miss:'', options:[]};
  const tee = lie === 'tee' && ctx.hole.par > 3, lieCost = lie === 'rough' ? .95 : lie === 'sand' ? .9 : 1, like = Math.round(Caddie.normal((toGreen + up), ctx.wx) / lieCost), cross = Caddie.crosswind(ctx.wx);
  const plays = {like, up:Math.round(up), wx:wxWords(ctx.wx)}, known = c => c.logged < 3 ? `${c.logged ? `Only ${c.logged} logged with it` : 'None logged with it yet'}, so ${c.base ? Math.round(c.base) + ' is ' + (c.said.est ? 'an estimate' : c.said.total == null && c.said.carry ? 'your ' + c.said.carry + ' carry plus roll' : 'your number') : 'treat this as a guess'}.` : '';
  if (toGreen <= 40 && !tee) return {...Caddie.chip(ctx, clubs, shots, toGreen, lie, ctx.hole.greenTrouble || ''), ...plays};
  const reachIt = c => Caddie.withWeather(c.total, ctx.wx) * lieCost, safe = ctx.profile?.safeTee || [], stock = ctx.profile?.stockDriver;
  const five = !tee && ctx.hole.par === 5 && ctx.used === 1, light = Caddie.greenLight(shots), layup = ctx.profile?.layup || 0;
  const back = ctx.surf && [18, 24, 30].filter(k => { const u = [(ctx.G.green[0] - ctx.from.p[0]) / toGreen, (ctx.G.green[1] - ctx.from.p[1]) / toGreen], z = ctx.surf([ctx.G.green[0] + u[0] * k, ctx.G.green[1] + u[1] * k]); return z === 'trees' || z === 'water'; }).length >= 2, deep = back ? 0 : Caddie.deep(shots);   // This player comes up short, rarely long, so the carry goes a little past the middle
  const drift = -cross * (toGreen > 150 ? .9 : .5), rows = [], shortest = [...clubs].sort((a, b) => a.total - b.total)[0];     // a crosswind pushes the whole cloud
  for (const c of clubs) {
    const k = kindOf(c.id); if (tee ? k === 'wedge' : /^dr./.test(c.id) && lie !== 'tee' || k === 'driver' && lie !== 'tee') continue;
    let t = reachIt(c); const at = ctx.HM.along(ctx.G, ctx.from.p, Math.min(t, toGreen)).p; t -= climb(at);
    if (!tee && t >= toGreen * .93 || ctx.hole.par === 3 && lie === 'tee') t -= (c.total - c.carry) * .6 + c.carry * .03 * 4 / (4 + c.logged);   // into a green the carry counts, a touch under the player's own numbers until real shots come in
    const full = t, toG = !tee && t >= toGreen * .93 || tee && t >= toGreen * .97; let part = '';
    if (c.limit && like > c.limit && toG) continue;
    if (toG && t > toGreen * 1.05) { if (k !== 'wedge' || t > toGreen * 1.75 && c !== shortest) { if (!tee) { if (t > toGreen * 1.12) continue; } } else { part = toGreen > t * .8 ? 'three-quarter' : 'part swing'; t = toGreen; } }
    if (!tee && !toG && k !== 'iron' && k !== 'wedge' && k !== 'hybrid' && k !== 'wood') continue;
    const cloud = Caddie.cloud(c.id, ctx.profile, shots, ctx.roundId).map(([x, f, w]) => [x * t / full + drift * t / 200, f, w]), pm = Caddie.mishitRate(c.id, lie, shots) + (part === 'part swing' ? .05 : 0);
    const lo = toG && !tee ? -5 : -15, hi = toG && !tee ? 5 : c.id === 'drx' ? 5 : 15; let best = null;
    for (let off = lo; off <= hi; off += 5) { const o = outcome(ctx, c, cloud, pm, off, toG && !tee, t); o.off = off; o.exp += Math.abs(off) * (toG && !tee ? .006 : .002) + (ctx.recover ? o.risk * .35 + o.pen * .5 : 0); if (!best || o.exp < best.exp - .004) best = o; }
    const adj = N.aims?.[c.id]; if (adj) best = {...outcome(ctx, c, cloud, pm, Math.max(lo, Math.min(hi, best.off + adj)), toG && !tee, t), off:Math.max(lo, Math.min(hi, best.off + adj)), noted:true};
    let bias = toG && !tee && !part ? Math.max(0, toGreen + deep * (k === 'wedge' ? .4 : 1) - t) * .009 : 0; if (lie !== 'tee' && (k === 'wood' || k === 'hybrid')) bias += .14 * 6 / (6 + shots.filter(s => s.club === c.id && s.lie !== 'tee').length); const own = shots.filter(s => s.club === c.id && (s.lie === 'tee') === (lie === 'tee')).length;
    if (k === 'driver' && stock && c.id !== stock) bias += own >= 8 ? .04 : .16; if (tee && safe.includes(c.id)) bias -= .05; if (tee && k === 'iron' && !safe.includes(c.id)) bias += .06; if (tee && ctx.hole.max && t > ctx.hole.max + 8) bias += 1;
    for (const q of N.prefer || []) if (q.club === c.id && (!q.lie || q.lie === lie)) { bias -= .12; best.noted = true; } for (const q of N.avoid || []) if (q.club === c.id && (!q.lie || q.lie === lie)) { bias += .25; best.noted = true; }
    if (five && toG && like <= light) bias -= .12; if (five && toG && like > light) bias += .2; { const lv = ctx.HM.dist(ctx.HM.aimPoint(ctx.G, ctx.from.p, t, best.off, false), ctx.G.green);          // a full wedge next is the goal: inside 120, not in the half-swing zone
      if (!toG && layup && !tee) bias += Math.min(.12, Math.abs(lv - layup) * .002); else if (!toG && (!tee || ctx.hole.par === 4)) bias += lv > 120 ? Math.min(.1, (lv - 120) * .0012) : lv < 55 && lv > 20 ? .03 : 0; if (tee && ctx.hole.par === 4 && lv <= 120 && k !== 'driver') bias -= .05; }
    if (N.hole?.club === c.id && tee) { bias -= .25; best.noted = true; }
    rows.push({c, id:c.id, t, part, toG, pm, ...best, cost:best.exp + bias, leaves:Math.max(0, Math.round(ctx.HM.dist(ctx.HM.aimPoint(ctx.G, ctx.from.p, t, best.off, toG && !tee), ctx.G.green)))});
  }
  if (ctx.hole.par === 3 && lie === 'tee' && rows.some(r => r.toG)) rows.splice(0, rows.length, ...rows.filter(r => r.toG));       // no laying up on a par three that a club can reach
  if (!rows.length) return {...Caddie.chip(ctx, clubs, shots, toGreen, lie, ctx.hole.greenTrouble || ''), ...plays};
  rows.sort((a, b) => a.cost - b.cost); const b = rows[0], opt = r => ({club:r.id, name:r.c.name + (r.part ? ', ' + r.part : ''), aim:aimWords(r.off, r.toG && !tee), aimOff:r.off, land:Math.round(r.t), leaves:r.toG && !tee ? 0 : r.leaves, avg:+r.exp.toFixed(2), trouble:Math.round(r.risk * 100), lost:Math.round(r.pen * 100), logged:r.c.logged, noted:!!r.noted});
  const pickOut = ids => rows.find(r => ids.includes(r.id)), options = [...new Set([b, ...rows.slice(1, 4), ...(tee ? [pickOut([stock || 'dr']), pickOut(safe.length ? safe : ['i6'])] : [])].filter(Boolean))].map(opt), trouble = tee ? ctx.hole.trouble || '' : ctx.hole.greenTrouble || '';
  const g = opt(b), sh = Caddie.shape(b.id, ctx.profile, shots), m = Caddie.misses(b.id, shots, ctx.swings, ctx.roundId, lie === 'tee' ? 'tee' : 'deck'), sl = shapeLine(b.c, m, sh), dr = tee && pickOut([stock || 'dr']), iron = tee && pickOut(safe.length ? safe : ['i6']);
  const sideRisk = () => { if (!ctx.surf && !trouble) return ''; if (trouble) return missSide(trouble, !tee, ''); const near = o => { let n = 0; for (const f of [.88, .95, 1, 1.06]) for (const x of tee ? [18, 26, 34] : [16, 22, 30]) { const p = ctx.HM.aimPoint(ctx.G, ctx.from.p, (b.toG ? toGreen : b.t) * f, o * x, b.toG && !tee), z = ctx.surf(p); if (x === 30 && z !== 'water') continue; n += z === 'water' ? 3 : z === 'trees' ? 1.4 : z === 'sand' ? .8 : 0; } return n; }, L = near(-1), R = near(1); if (Math.max(L, R) < 2) return ctx.hole.avoid ? 'Room both sides where this lands.' : 'Room both sides. Swing free.'; if (Math.abs(L - R) < Math.max(L, R) * .28) return tee ? 'Trees both sides. Short and straight beats long and lost.' : 'Trouble both sides. Short is fine.'; return L > R ? 'Miss right. Left is worse.' : 'Miss left. Right is worse.'; };
  let kind = tee ? 'tee' : b.toG ? 'approach' : 'layup'; const sandy = !tee && b.toG && (trouble.includes('S') || ctx.surf && [-26, -20, 20, 26].some(x => [-8, 0, 8].some(k => { const u = [(ctx.G.green[0] - ctx.from.p[0]) / toGreen, (ctx.G.green[1] - ctx.from.p[1]) / toGreen]; return ctx.surf([ctx.G.green[0] + u[0] * k + u[1] * x, ctx.G.green[1] + u[1] * k - u[0] * x]) === 'sand'; })));
  if (lie === 'trees') {                                                                          // the safe play and the hero shot, side by side, with odds from the player's own record
    const go = rows.find(r => r.toG) || b, E = ctx.Stats, h = Caddie.hero(shots), p = (h.won + 1.6) / (h.n + 8), pB = [ctx.G.green, ...ctx.G.path].reduce((q, x) => Math.min(q, ctx.HM.dist(ctx.from.p, x)), 60), rest = Math.max(20, toGreen - 12);
    const punch = 1 + .88 * E.expect('fairway', rest) + .12 * E.expect('trees', toGreen), hero = 1 + p * (go.toG ? .45 * E.putts(27) + .55 * E.expect('rough', 25) : E.expect('fairway', Math.max(20, go.leaves))) + (1 - p) * (.18 * (1 + E.expect('trees', toGreen)) + .82 * E.expect('trees', Math.max(30, toGreen * .7))), diff = hero - punch;
    const P = {club:'i7', name:'Punch out sideways', aim:'the widest gap to grass', aimOff:0, land:Math.min(60, Math.round(pB)), leaves:rest, avg:+punch.toFixed(2), trouble:12, logged:h.n, punch:true}, H = {club:go.id, name:`Go for it, ${plain(go.c)}`, aim:'the gap you see', aimOff:0, land:Math.round(go.t), leaves:go.leaves, avg:+hero.toFixed(2), trouble:Math.round((1 - p) * 100), logged:h.n, hero:true};
    return {kind:'escape', ...P, why:[`Going for it works about 1 in ${Math.max(2, Math.round(1 / p))}${h.n >= 6 ? `, from your ${h.n} tries` : h.n ? `, mostly my estimate, with ${h.n} of yours logged` : ', my estimate until you log a few'}.`, diff > .05 ? `Punching out saves about ${diff.toFixed(1)} strokes.` : 'It’s about even, so trust your eyes.'], miss:'Bogey is still a good score here.', ...plays, options:[P, H], alt:null};
  }
  if (tee) {
    const tooFar = ctx.hole.max && dr && dr.t > ctx.hole.max + 5;
    if (dr && b === dr && iron) why.push(iron.exp - dr.exp < .1 ? `Driver and ${plain(iron.c)} come out level here, and driver leaves the shorter shot.` : `Driver is worth it: about ${dr.exp.toFixed(1)} here, ${plain(iron.c)} ${iron.exp.toFixed(1)}.`); else if (dr && b !== dr && !/^dr/.test(b.id)) why.push(tooFar ? `Leave driver: it runs past ${ctx.hole.max}, the longest safe tee shot here.` : dr.exp - b.exp < .1 ? 'Leave driver: it scores about the same here, and this is easier to keep in play.' : `Leave driver: about ${dr.exp.toFixed(1)} with it, ${b.exp.toFixed(1)} with this.`);
    if (!/^dr/.test(b.id) && b.leaves <= 120 && b.leaves > 40) why.push(`It still leaves ${b.leaves}, a wedge you like.`);
    if (b.id === 'drx' && b.off <= -13) why.push('Your stock cut. Start it at the left edge and no further.'); else if (dr && b !== dr && dr.risk > .2 && !tooFar) why.push(`Driver finds trees or worse about ${pctOf(dr.risk)}% of the time here.`); else if (sl) why.push(cap1(sl));
  } else if (kind === 'layup') { const long = rows.find(r => r.toG); why.push(long ? `${cap1(plain(long.c)).slice(0, -1)} could get there, but ${five ? 'your number for going is about ' + light : 'this scores better'}.` : `${toGreen} is out of reach. This leaves about ${b.leaves}.`); if (sl) why.push(cap1(sl)); }
  else { if (five) why.push('Eagle look. Good number for it, so go get it.'); if (lie === 'sand') why.push('Ball first, then sand. A clean strike matters more than power.'); if (b.part) why.push(`A full one goes ${Math.round(reachIt(b.c) - up)}, so take ${b.part === 'three-quarter' ? 'a bit' : 'plenty'} off.`); if (Math.abs(up) >= 4) why.push(`It plays ${Math.round(Math.abs(up))} yards ${up > 0 ? 'uphill, so take the longer club' : 'downhill, so it needs less'}.`); if (sandy && ctx.sandTax > .12) why.push('Sand by the green, so the wide part beats the pin.'); if (sl && (b.c.logged >= 3 || !why.length)) why.push(cap1(sl)); }
  if (Math.abs(cross) >= 8) why.push(`Wind's from the ${cross > 0 ? 'right' : 'left'}, and the aim allows for it.`); const kn = known(b.c); if (kn) why.push(kn);
  const altR = tee ? (/^dr/.test(b.id) ? rows.find(r => !/^dr/.test(r.id)) : dr) : rows.find(r => r !== b && r.id !== b.id);
  return {kind, club:g.club, name:g.name, part:b.part, plan:ctx.recover ? Caddie.rescue(ctx, b) : '', carries:b.toG && !tee && !b.part ? Math.round(b.c.carry) : null, aim:g.aim, aimOff:g.aimOff, land:g.land, leaves:g.leaves, avg:g.avg, trouble:g.trouble, noted:g.noted, why:why.slice(0, 3), miss:sideRisk(), alt:altR && {id:altR.id, name:altR.c.name, land:Math.round(altR.t)}, options, verdict:dr && iron ? [dr, ...(b !== dr && b !== iron ? [b] : []), iron].map(opt) : null, ...plays};
};

// Going for a par five in two: a green light from about 185 (plays-like) and in, where the 5-iron gets there. It moves out as the longer clubs prove themselves off the grass, and in if they don't.
Caddie.greenLight = shots => { const a = shots.filter(s => ['wood', 'hybrid'].includes(fam(s.club)) && s.lie !== 'tee').slice(-20), ok = a.filter(inPlay).length; return a.length < 5 ? 185 : Math.round(185 + Math.max(-10, Math.min(35, (ok / a.length - .6) * 90 * Math.min(1, a.length / 12)))); };
// How far past the middle to carry an approach: about 5 yards, easing off as long misses show up in the log.
Caddie.deep = shots => { const a = shots.filter(s => s.past != null && !s.mishit && s.lie !== 'tee' && s.togo > 60).slice(-24), long = a.filter(s => s.past > 12).length, short = a.filter(s => s.past < -12).length; return Math.max(0, Math.min(8, 5 * (1 + (short - 1.6 * long) / (a.length + 8)))); };
// Greenside sand, from the last dozen tries. It starts a little costly and logged shots move it.
Caddie.isSand = s => s.lie === 'sand' && s.togo != null && s.togo <= 45;
Caddie.sand = (shots, profile) => { const a = shots.filter(Caddie.isSand).slice(-12), ok = a.filter(s => s.end === 'green').length, stay = a.filter(s => s.end === 'sand' && !s.sandOver).length, over = a.filter(s => s.sandOver).length, start = profile?.shaky?.includes('sand') ? .3 : .12, seen = a.length ? Math.max(0, (.72 - ok / a.length) * .9) : 0; return {n:a.length, ok, stay, over, tax:(start * 5 + seen * a.length) / (5 + a.length)}; };
// After a penalty or trouble: count it out plainly.
Caddie.rescue = (ctx, b) => { const used = ctx.used || 0, left = b.toG ? 1 + 2 : Math.max(3, Math.round(b.exp)), t = used + left, over = t - ctx.hole.par, nm = over <= 0 ? 'par' : over === 1 ? 'bogey' : over === 2 ? 'double' : t; return `Hitting ${used + 1}. ${b.toG ? 'On from here and two putts' : 'This, a wedge on and two putts'} ${typeof nm === 'number' ? `makes ${nm}` : `is ${nm}`}.`; };

// ---- Around the green ---------------------------------------------------------------------
// The 60 leads every chip. After a duff it's the same club with the simplest swing.
Caddie.isChip = s => s.togo != null && s.togo <= 40 && s.lie !== 'tee';
Caddie.chips = (shots, today) => {
  const by = {}; for (const s of shots.filter(Caddie.isChip)) { const c = by[s.club] ||= {n:0, duff:0, fat:0, thin:0}; c.n++; if (s.mishit) c.duff++; if (s.contact === 'fat') c.fat++; if (s.contact === 'thin') c.thin++; }
  const t = shots.filter(s => Caddie.isChip(s) && s.round === today); return {by, today:t.length, duffToday:t.filter(s => s.mishit).length};
};
Caddie.chip = (ctx, clubs, shots, toGreen, lie, trouble) => {
  const has = id => clubs.some(c => c.id === id), fav = [ctx.profile?.chipClub, 'lw', 'sw', 'gw', 'pw'].find(x => x && has(x)), C = Caddie.chips(shots, ctx.roundId), nm = Caddie.name(fav), mine = C.by[fav] || {n:0, duff:0, fat:0, thin:0};
  const other = Object.entries(C.by).filter(([id, b]) => id !== fav && has(id) && b.n >= 4).sort((a, b) => a[1].duff / a[1].n - b[1].duff / b[1].n)[0];
  const base = {kind:'short', chip:true, club:fav, name:nm, aimOff:trouble === 'L' ? 4 : trouble === 'R' ? -4 : 0, land:toGreen, aim:'the wide part of the green', miss:missSide(trouble, true), alt:other ? {id:other[0], name:Caddie.name(other[0]), land:toGreen} : null, options:[fav, ...['sw', 'gw', 'pw'].filter(x => x !== fav && has(x))].slice(0, 4).map(id => ({club:id, name:Caddie.name(id), aim:'the wide part of the green', aimOff:0, land:toGreen, leaves:0, avg:null, trouble:C.by[id]?.n ? Math.round(C.by[id].duff / C.by[id].n * 100) : null, logged:C.by[id]?.n || 0}))}, why = [];
  if (lie === 'sand') { const sd = Caddie.sand(shots, ctx.profile), id = ctx.profile?.sandClub && has(ctx.profile.sandClub) ? ctx.profile.sandClub : has('sw') ? 'sw' : fav; return {...base, aimOff:0, club:id, name:Caddie.name(id), why:['Enter two inches behind the ball and finish the swing.', sd.n >= 3 ? `Out and on: ${sd.ok} of your last ${sd.n}${sd.stay || sd.over ? `, ${sd.stay} stayed in, ${sd.over} went over` : ''}.` : 'Anywhere on the green is a good result.'], miss:'Wide part of the green. Leave the pin alone.', alt:fav !== id ? {id:fav, name:nm, land:toGreen} : null, options:[id, ...[fav, 'gw', 'pw'].filter(x => x !== id && has(x))].slice(0, 3).map(x => ({club:x, name:Caddie.name(x), aim:'the wide part of the green', aimOff:0, land:toGreen, leaves:0, avg:null, trouble:null, logged:shots.filter(s => s.club === x && s.lie === 'sand').length}))}; }
  if (ctx.lastDuff || (C.duffToday >= 2 && C.duffToday / C.today >= .4)) return {...base, name:nm + ', the simple one', why:[ctx.lastDuff ? 'That last one is gone. Small swing, square face, let it run.' : `${C.duffToday} duffed chips today, so small swing, square face, let it run.`, 'Brush the grass in front of the ball.'], miss:'Past the hole is fine. Just get it on.'};
  if (mine.n >= 3) why.push(`${nm} around the green: ${mine.n - mine.duff} clean of ${mine.n}${mine.duff ? `, ${mine.fat >= mine.thin ? 'the bad ones mostly fat' : 'the bad ones mostly thin'}` : ''}.`);
  why.push(toGreen <= 12 ? 'Close in, so keep the swing short and the chest moving.' : 'Pick the landing spot first, then swing to that spot.');
  if (other && mine.n >= 4 && other[1].duff / other[1].n < mine.duff / mine.n - .2) why.push(`Your ${Caddie.name(other[0]).toLowerCase()} has been cleaner here, ${other[1].n - other[1].duff} of ${other[1].n}.`);
  return {...base, why};
};

// ---- Memory: what happened here, or on holes like this one -------------------------------
const holeDone = h => h && h.score;
Caddie.remember = (courseId, n, hole, rounds, notId) => {
  const past = rounds.filter(r => r.id !== notId && r.courseId === courseId && holeDone(r.holes?.[n])).map(r => ({r, h:r.holes[n]}));
  const tee = h => h.shots?.[0], say = s => s ? `${Caddie.name(s.club).toLowerCase()}${s.end === 'lost' ? ', lost' : s.end === 'water' ? ' in the water' : s.end === 'trees' ? ' in the trees' : s.side === 'L' ? ' left' : s.side === 'R' ? ' right' : ' straight'}` : 'no shots logged';
  if (past.length) {
    const best = past.reduce((a, b) => b.h.score < a.h.score ? b : a), worst = past.reduce((a, b) => b.h.score >= a.h.score ? b : a);
    if (past.length === 1 || best.h.score === worst.h.score) return {good:best.h.score <= hole.par + 1 ? `Last time here: a ${best.h.score}, ${say(tee(best.h))}.` : '', bad:best.h.score > hole.par + 1 ? `Last time here: a ${best.h.score}, ${say(tee(best.h))}.` : ''};
    return {good:`Best here: a ${best.h.score}, ${say(tee(best.h))}.`, bad:`Worst here: a ${worst.h.score}, ${say(tee(worst.h))}.`};
  }
  if (hole.par > 3) {
    const by = {};
    for (const r of rounds) if (r.id !== notId) for (const h of Object.values(r.holes || {})) if (holeDone(h) && h.par === hole.par && h.shots?.[0]?.lie === 'tee') { const k = h.shots[0].club; (by[k] ||= {n:0, ok:0}).n++; if (h.score <= h.par + 1) by[k].ok++; }
    const rows = Object.entries(by).filter(([, v]) => v.n >= 3).sort((a, b) => b[1].ok / b[1].n - a[1].ok / a[1].n);
    if (rows.length) { const [k, v] = rows[0], z = rows.at(-1); return {good:v.ok / v.n >= .5 ? `On par ${hole.par}s, ${Caddie.name(k).toLowerCase()} off the tee has made bogey or better ${v.ok} of ${v.n}.` : '', bad:rows.length > 1 && z[1].ok / z[1].n < .5 ? `${Caddie.name(z[0])} off the tee: ${z[1].ok} of ${z[1].n}.` : ''}; }
  }
  return {good:'', bad:''};
};

// ---- Looking back ------------------------------------------------------------------------
const PEN = {lost:2, water:1};
Caddie.summary = r => {
  const hs = Object.entries(r.holes || {}).map(([n, h]) => ({n:+n, ...h})).filter(holeDone), shots = hs.flatMap(h => (h.shots || []).map(s => ({...s, hole:h.n, par:h.par})));
  const o = {holes:hs.length, total:hs.reduce((a, h) => a + h.score, 0), par:hs.reduce((a, h) => a + h.par, 0), good:[], bad:[]};
  o.over = o.total - o.par;
  const putts = hs.filter(h => h.putts != null); o.putts = putts.reduce((a, h) => a + h.putts, 0); o.puttHoles = putts.length;
  const three = putts.filter(h => h.putts >= 3), lost = shots.filter(s => PEN[s.end]), trees = shots.filter(s => s.end === 'trees'), tee = shots.filter(s => s.lie === 'tee' && s.par > 3), dbl = hs.filter(h => h.score >= h.par + 2);
  o.penalties = lost.length; o.threePutts = three.length; o.teeN = tee.length; o.teeOk = tee.filter(inPlay).length; o.doubles = dbl.length; o.pars = hs.filter(h => h.score <= h.par).length;
  const cost = [];
  if (lost.length) cost.push([lost.reduce((a, s) => a + PEN[s.end], 0), `${lost.length} lost or wet ${lost.length > 1 ? 'balls' : 'ball'} on ${list(lost.map(s => s.hole))}`]);
  if (trees.length) cost.push([Math.round(trees.length * .8 * 2) / 2, `${trees.length} in the trees on ${list([...new Set(trees.map(s => s.hole))])}`]);
  if (three.length) cost.push([three.reduce((a, h) => a + h.putts - 2, 0), `${three.length} three-${three.length > 1 ? 'putts' : 'putt'} on ${list(three.map(h => h.n))}`]);
  o.bad = cost.sort((a, b) => b[0] - a[0]).map(([k, t]) => `${t}: about ${k} ${k === 1 ? 'stroke' : 'strokes'}.`);
  const by = {}; for (const s of tee) (by[s.club] ||= []).push(s);
  const bestTee = Object.entries(by).filter(([, a]) => a.length >= 3 && a.filter(inPlay).length / a.length >= .7).sort((a, b) => b[1].length - a[1].length)[0];
  if (bestTee) o.good.push(`${Caddie.name(bestTee[0])} off the tee: ${bestTee[1].filter(inPlay).length} of ${bestTee[1].length} in play.`);
  if (o.pars) o.good.push(`${o.pars} ${o.pars > 1 ? 'pars' : 'par'} or better, on ${list(hs.filter(h => h.score <= h.par).map(h => h.n))}.`);
  if (putts.length >= 6 && three.length <= putts.length / 9) o.good.push(`${o.putts} putts in ${putts.length} holes, ${three.length ? 'one three-putt' : 'no three-putts'}.`);
  if (hs.length >= 9 && dbl.length <= hs.length / 6) o.good.push(`Only ${dbl.length || 'zero'} ${dbl.length === 1 ? 'double' : 'doubles'} or worse.`);
  const left = tee.filter(s => s.side === 'L').length, right = tee.filter(s => s.side === 'R').length;
  if (tee.length >= 5 && Math.max(left, right) >= tee.length * .4) o.bad.push(`${Math.max(left, right)} of ${tee.length} tee shots went ${left >= right ? 'left' : 'right'}.`);
  return o;
};

// The short list of things the log has taught, each with its evidence.
Caddie.facts = (rounds, profile, swings) => {
  const app = rounds.filter(r => r.holes && Object.values(r.holes).some(holeDone)), shots = Caddie.shots(app), out = {good:[], bad:[]}, tee = shots.filter(s => s.lie === 'tee' && s.par > 3);
  for (const id of new Set(tee.map(s => s.club))) {
    const a = tee.filter(s => s.club === id); if (a.length < 4) continue;
    const ok = a.filter(inPlay).length, l = a.filter(s => s.side === 'L').length, r = a.filter(s => s.side === 'R').length;
    (ok / a.length >= .65 ? out.good : out.bad).push({t:`${Caddie.name(id)} off the tee finds play`, n:ok, of:a.length});
    if (Math.max(l, r) / a.length >= .4) out.bad.push({t:`${Caddie.name(id)} misses ${l >= r ? 'left' : 'right'}`, n:Math.max(l, r), of:a.length});
  }
  const pen = tee.filter(s => s.end === 'lost' || s.end === 'water'); if (pen.length >= 2) { const by = {}; pen.forEach(s => by[s.club] = (by[s.club] || 0) + 1); const [k, n] = Object.entries(by).sort((a, b) => b[1] - a[1])[0]; out.bad.push({t:`${Caddie.name(k)} off the tee costs a ball`, n, of:tee.filter(s => s.club === k).length}); }
  const ch = shots.filter(Caddie.isChip); if (ch.length >= 4) { const d = ch.filter(s => s.mishit).length; (d / ch.length <= .15 ? out.good : out.bad).push(d / ch.length <= .15 ? {t:'Chips struck clean', n:ch.length - d, of:ch.length} : {t:'Chips duffed', n:d, of:ch.length}); }
  const deck = shots.filter(s => ['wood', 'hybrid'].includes(fam(s.club)) && s.lie !== 'tee'); if (deck.length >= 4) { const ok = deck.filter(inPlay).length; (ok / deck.length >= .6 ? out.good : out.bad).push({t:'Woods and hybrids off the grass find play', n:ok, of:deck.length}); }
  const irons = shots.filter(s => fam(s.club) === 'iron' && s.lie !== 'tee'); if (irons.length >= 6) { const g = irons.filter(s => s.end === 'green').length; (g / irons.length >= .35 ? out.good : out.bad).push({t:'Irons off the grass find the green', n:g, of:irons.length}); }
  const sums = app.map(Caddie.summary), holes = sums.reduce((a, s) => a + s.holes, 0);
  if (holes >= 9) {
    const p = sums.reduce((a, s) => a + s.penalties, 0), t = sums.reduce((a, s) => a + s.threePutts, 0), ph = sums.reduce((a, s) => a + s.puttHoles, 0);
    (p / holes <= 1.5 / 18 ? out.good : out.bad).push({t:'Lost or wet balls per 18', v:(p / holes * 18).toFixed(1)});
    if (ph >= 9) (t / ph <= 1.5 / 18 ? out.good : out.bad).push({t:'Three-putts per 18', v:(t / ph * 18).toFixed(1)});
  }
  return out;
};
Caddie.inPlay = inPlay;
// The swing thought saved for this exact shot, or for its kind of club.
Caddie.thought = (id, lie, profile, chip) => { const t = profile?.thoughts || {}; if (chip === 'sand') return t.sand || ''; if (chip) return t.chip || ''; if (/^dr/.test(id || '') && lie !== 'tee') return ''; return t[id] || (/^dr/.test(id || '') ? t.dr : '') || t[fam(id)] || ''; };
root.Caddie = Caddie; if (typeof module !== 'undefined') module.exports = Caddie;
})(typeof window !== 'undefined' ? window : globalThis);
