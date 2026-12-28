// Where the strokes go, measured against a 10 handicap.
// Tour averages to finish a hole from each distance: Mark Broadie, "Assessing Golfer Performance on the PGA TOUR" (2011), Table 9.
// The step from there to a 10 handicap is an estimate fitted to Shot Scope's 10-handicap averages: greens hit 32%, up and down 39%, sand 20%, and its putting make rates.
(root => {
const Stats = {}, D = [10,20,30,40,50,60,70,80,90,100,120,140,160,180,200,220,240,260,280,300,320,340,360,380,400,420,440,460,480,500,520,540,560,580,600];
const FW = [2.18,2.40,2.52,2.60,2.66,2.70,2.72,2.75,2.77,2.80,2.85,2.91,2.98,3.08,3.19,3.32,3.45,3.58,3.69,3.78,3.84,3.88,3.95,4.03,4.11,4.19,4.27,4.34,4.42,4.50,4.58,4.66,4.74,4.82,4.89];
const RO = [2.34,2.59,2.70,2.78,2.87,2.91,2.93,2.96,2.99,3.02,3.08,3.15,3.23,3.31,3.42,3.53,3.64,3.74,3.83,3.90,3.95,4.02,4.11,4.21,4.30,4.40,4.49,4.58,4.68,4.77,4.87,4.96,5.06,5.15,5.25];
const SA = [2.43,2.53,2.66,2.82,2.92,3.15,3.21,3.24,3.24,3.23,3.21,3.22,3.28,3.40,3.55,3.70,3.84,3.93,4.00,4.04,4.12,4.26,4.41,4.55,4.69,4.83,4.97,5.11,5.25,5.40,5.54,5.68,5.82,5.96,6.10];
const RE = [3.45,3.51,3.57,3.71,3.79,3.83,3.84,3.84,3.82,3.80,3.78,3.80,3.81,3.82,3.87,3.92,3.97,4.03,4.10,4.20,4.31,4.44,4.56,4.66,4.75,4.84,4.94,5.03,5.13,5.22,5.32,5.41,5.51,5.60,5.70];
const TD = D.slice(9), TE = [2.92,2.99,2.97,2.99,3.05,3.12,3.17,3.25,3.45,3.65,3.71,3.79,3.86,3.92,3.96,3.99,4.02,4.08,4.17,4.28,4.41,4.54,4.65,4.74,4.79,4.82];
const at = (xs, ys, x) => { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys.at(-1); };
const TEN = {tee:[[100,155,200,300,370,450,500,600],[.50,.61,.68,.70,.73,.95,1.12,1.3]], fairway:[[5,20,50,100,150,200,250,400,600],[.15,.32,.42,.52,.60,.72,.82,1.0,1.3]], sand:[[5,20,50,100,600],[.45,.55,.60,.65,1.3]], trees:[[5,600],[.35,.8]]};
Stats.expect = (lie, yds) => lie === 'tee' ? at(TD, TE, yds) + at(...TEN.tee, yds) : lie === 'sand' ? at(D, SA, yds) + at(...TEN.sand, yds) : lie === 'trees' ? at(D, RE, yds) + at(...TEN.trees, yds) : at(D, lie === 'rough' ? RO : FW, yds) + at(...TEN.fairway, yds);
const PF = [0,2,4.5,7.5,10.5,15,21,27,35,45,60,90], PE = [1,1.04,1.35,1.61,1.75,1.84,1.94,2.0,2.09,2.2,2.32,2.5];
Stats.putts = ft => at(PF, PE, ft);

const AREAS = {tee:'Off the tee', approach:'Approach shots', short:'Around the green', putt:'Putting'};
Stats.areas = AREAS;
const area = (s, par) => s.lie === 'tee' && par > 3 ? 'tee' : s.togo <= 40 && s.lie !== 'tee' ? 'short' : 'approach';
const pen = e => e === 'lost' || e === 'water' ? 1 : 0;
// Each logged shot against what a 10 handicap averages from the same spot. Minus is strokes lost.
Stats.holeLoss = (h, n) => {
  const rows = [], S = (h.shots || []).filter(s => s.club !== 'pt'), ft1 = h.puttsAt?.[0]?.ft ?? h.ft1; let used = 0;
  S.forEach((s, i) => {
    used += 1 + pen(s.end); if (s.togo == null) return;
    const nx = S[i + 1], a = area(s, h.par); let after = null, guess = !s.measured;
    if (nx?.togo != null) after = Stats.expect(nx.lie, nx.togo);
    else if (!nx && h.putts != null) { if (h.putts === 0) after = 0; else { after = Stats.putts(ft1 ?? (a === 'short' ? 12 : 27)); if (ft1 == null) guess = true; } }
    if (after == null) return;
    rows.push({hole:n, area:a, club:s.club, v:Stats.expect(s.lie, Math.max(5, s.togo)) - after - 1 - pen(s.end), pen:pen(s.end), end:s.end, side:s.side, mishit:s.mishit, contact:s.contact, guess});
  });
  if (h.putts > 0) { const lastTo = S.at(-1), d = ft1 ?? (lastTo && area(lastTo, h.par) === 'short' ? 12 : 27); rows.push({hole:n, area:'putt', club:'pt', v:Stats.putts(d) - h.putts, guess:ft1 == null}); used += h.putts; }
  return {rows, gap:h.score != null ? h.score - used : 0};
};
const done = h => h && h.score, pct = (a, b) => b ? Math.round(a / b * 100) : null;
Stats.round = (rounds) => {
  const o = {holes:0, score:0, par:0, loss:{tee:0, approach:0, short:0, putt:0}, n:{tee:0, approach:0, short:0, putt:0}, rows:[], gap:0, byPar:{3:[], 4:[], 5:[]}, fw:[0,0], gir:[0,0], ud:[0,0], sand:[0,0], lossHoles:0, putts:0, long:0, longShort:0, longPast:0, longBy:0, hero:[0,0], sandN:0, sandOk:0, sandStay:0, sandOver:0, appMiss:{L:0, R:0, S:0, O:0}, shortHow:{mishit:0, number:0}, puttHoles:0, three:0, one:0, chips:0, duffs:0, fat:0, thin:0, pens:0, teePens:{}, penAim:{}, teeN:{}, teeSide:{L:0, C:0, R:0}, expect:0, dbl:0, prox:[], p1:[]};
  for (const r of rounds) for (const [n, h] of Object.entries(r.holes || {})) {
    if (!done(h)) continue; o.holes++; o.score += h.score; o.par += h.par; o.byPar[h.par]?.push(h.score); o.expect += Stats.expect('tee', h.yds); if (h.score >= h.par + 2) o.dbl++;
    const logged = (h.shots || []).some(s => s.club !== 'pt'); if (logged) o.lossHoles++; const {rows, gap} = logged ? Stats.holeLoss(h, +n) : {rows:[], gap:0}; o.gap += gap; for (const x of rows) { o.loss[x.area] += x.v; o.n[x.area]++; o.rows.push(x); }
    const S = (h.shots || []).filter(s => s.club !== 'pt'), t = S[0];
    S.forEach((s, i) => { if (s.lie === 'tee' && h.par > 3) { o.teeN[s.club] = (o.teeN[s.club] || 0) + 1; o.teeSide[s.side || 'C']++; if (pen(s.end)) { o.teePens[s.club] = (o.teePens[s.club] || 0) + 1; const am = s.aimOff <= -5 ? 'L' : s.aimOff >= 5 ? 'R' : 'C'; o.penAim[am + (s.side || 'C')] = (o.penAim[am + (s.side || 'C')] || 0) + 1; } } o.pens += pen(s.end); if (s.togo <= 40 && s.lie !== 'tee') { o.chips++; if (s.mishit) { o.duffs++; if (s.contact === 'fat') o.fat++; if (s.contact === 'thin') o.thin++; } } });
    for (const s of S) { if (s.hero) { o.hero[1]++; if (!s.mishit && !['lost', 'water', 'trees', 'sand'].includes(s.end)) o.hero[0]++; } if (s.lie === 'sand' && s.togo <= 45) { o.sandN++; if (s.end === 'green') o.sandOk++; else if (s.sandOver) o.sandOver++; else if (s.end === 'sand') o.sandStay++; }
      if (s.lie !== 'tee' || h.par === 3) if (s.togo > 40 && s.past != null && s.end !== 'green' && s.togo < 235) { const k = s.past < -12 ? 'S' : s.past > 12 ? 'O' : s.side === 'L' ? 'L' : s.side === 'R' ? 'R' : ''; if (k) o.appMiss[k]++; if (k === 'S') o.shortHow[s.mishit ? 'mishit' : 'number']++; } }
    if (!S.length) { if (h.fw && h.par > 3) { o.fw[1]++; if (h.fw === 'H') o.fw[0]++; } const g = h.gr ? h.gr === 'H' : h.putts != null ? h.score - h.putts <= h.par - 2 : null; if (g != null) { o.gir[1]++; if (g) o.gir[0]++; } if ('LRSO'.includes(h.gr || '-')) o.appMiss[h.gr]++; if (h.pen) o.pens += h.pen; }
    if (t && h.par > 3) { o.fw[1]++; if (t.end === 'fairway' || t.end === 'green') o.fw[0]++; }
    if (S.length && h.putts != null) {
      const k = S.findIndex(s => s.end === 'green'), str = k < 0 ? 99 : k + 1 + S.slice(0, k).reduce((a, s) => a + pen(s.end), 0); o.gir[1]++; const g = str <= h.par - 2; if (g) o.gir[0]++;
      const c = S.findIndex(s => s.togo <= 40 && s.lie !== 'tee'); if (!g && c >= 0) { const left = S.length - c + h.putts; (S[c].lie === 'sand' ? o.sand : o.ud)[1]++; if (left <= 2) (S[c].lie === 'sand' ? o.sand : o.ud)[0]++; }
    }
    if (h.putts != null) { o.putts += h.putts; o.puttHoles++; if (h.putts >= 3) o.three++; if (h.putts === 1) o.one++; const f1 = h.puttsAt?.[0]?.ft ?? h.ft1; if (f1) o.p1.push(f1); if (f1 >= 20 && h.putts > 1 && h.leave != null) { o.long++; if (h.leave <= -2) o.longShort++; if (h.leave >= 2) o.longPast++; o.longBy += Math.abs(h.leave); } }
  }
  o.over = o.score - o.par; const k = o.lossHoles ? 18 / o.lossHoles : 0; o.per18 = Object.fromEntries(Object.entries(o.loss).map(([a, v]) => [a, v * k])); o.vsTen = o.score - o.expect; o.guessed = o.rows.filter(x => x.guess).length;
  o.order = Object.keys(o.loss).filter(a => o.n[a]).sort((a, b) => o.loss[a] - o.loss[b]);
  o.penCost = -o.rows.filter(x => x.area === 'tee' && x.pen).reduce((a, x) => a + x.v, 0); o.duffCost = -o.rows.filter(x => x.area === 'short' && x.mishit).reduce((a, x) => a + x.v, 0);
  return o;
};
// What a 10 handicap averages, beside your number. Shot Scope via Golf Monthly, updated April 2025.
Stats.table = o => [
  ['Fairways hit', pct(...o.fw), 48, '%'], ['Greens in regulation', pct(...o.gir), 32, '%'], ['Up and down', pct(...o.ud), 39, '%'], ['Sand saves', pct(...o.sand), 20, '%'], ['Out of sand and on', pct(o.sandOk, o.sandN), null, '%'],
  ['Putts per 18', o.puttHoles ? +(o.putts / o.puttHoles * 18).toFixed(1) : null, 31.2, ''], ['Three-putts', pct(o.three, o.puttHoles), 7, '%'], ['Doubles or worse per 18', o.holes ? +(o.dbl / o.holes * 18).toFixed(1) : null, 2.9, '']
].filter(r => r[1] != null);
// Range work and one focus, from the biggest leak down.
Stats.plan = (o, name) => {
  if (o.holes < 3) return null; const top = o.order.filter(a => o.loss[a] < -.4), a = top[0], b = top[1], low = s => s.replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase());
  const worstTee = Object.entries(o.teePens).sort((x, y) => y[1] - x[1])[0], irons = {}; o.rows.filter(x => x.area === 'approach').forEach(x => (irons[x.club] ||= []).push(x.v)); const worstIron = Object.entries(irons).sort((x, y) => x[1].reduce((p, q) => p + q, 0) - y[1].reduce((p, q) => p + q, 0))[0], fatty = o.fat >= o.thin, three = o.three;
  const P = {
    tee:{range:[worstTee ? `${name(worstTee[0])}: 20 balls at a fairway 30 yards wide. Count how many stay in it.` : 'Driver: 20 balls at a fairway 30 yards wide. Count how many stay in it.', 'Then 10 with your 5 or 6-iron, same target. That is your tight-hole club.'], focus:worstTee ? `Leave the ${low(name(worstTee[0]))} in the bag when both sides are trouble.` : 'Pick the club that stays in play, then the target.'},
    approach:{range:[`${worstIron ? name(worstIron[0]) : '7-iron'}: 20 balls at one flag, aimed left enough to let it fade back.`, 'Finish high and stay connected on every one. Note how far right each finishes.'], focus:'Middle of the green on every approach. Take one more club when you are between.'},
    short:{range:[fatty ? 'Chips: 20 with the weight on your front foot and a towel a hand behind the ball. Miss the towel.' : 'Chips: 20 with the weight on your front foot, brushing the grass each time.', 'Then 20 with the 60 to three landing spots, 5, 10 and 15 yards. Count the clean ones out of 20.'], focus:'First chip gets on the green, whatever it looks like.'},
    putt:three >= 2 || o.long && o.longShort / o.long > .5 ? {range:['Putts: 10 from 30 feet, then 10 from 40. Every one gets to the hole and stops within 3 feet past it.', 'Then 10 in a row from 3 feet.'], focus:'Long putts die just past the hole, never short of it.'} : {range:['Putts: 10 in a row from 3 feet, then 20 from 6 feet.', 'Finish with 5 from 30 feet for speed.'], focus:'Read it, one look, roll it. Get the first putt to the hole.'}};
  const SAND = {area:'sand', do:['Sand: draw a line two inches behind the ball spot. Hit the line 15 times with no ball.', 'Then 15 with a ball. Count the ones that finish on the green.']}, sandy = o.sandN >= 2 && o.sandOk / o.sandN < .6;
  const easy = {area:null, do:['20 easy wedges, 20 irons at a flag, 10 drives at a fairway.']};
  if (!a) return {area:null, trips:[easy, ...(sandy ? [SAND] : [])], work:'', focus:'Same plan again. It worked.'};
  return {area:a, lost:-o.loss[a], trips:[{area:a, do:P[a].range}, b ? {area:b, do:P[b].range} : easy, ...(sandy ? [SAND] : [])], work:a === 'tee' && o.penCost > .5 ? `Tee shots that cost a ball: about ${o.penCost.toFixed(1)} strokes.` : a === 'short' && o.duffCost > .5 ? `Duffed chips: about ${o.duffCost.toFixed(1)} strokes.` : '', focus:P[a].focus, next:b || null};
};
// Each area lately against before, per 18 holes. Plus is better than before.
Stats.trend = rounds => {
  const rs = rounds.filter(r => Object.values(r.holes || {}).some(h => done(h) && h.shots?.length)).sort((a, b) => (a.started || 0) - (b.started || 0)), n = rs.length; if (!n) return null;
  const now = Stats.round(rs.slice(-3)), was = n >= 5 ? Stats.round(rs.slice(0, -3)) : null, sand = o => o?.sandN >= 3 ? o.sandOk / o.sandN : null;
  return {n, rows:Object.keys(AREAS).map(a => ({a, t:AREAS[a], now:now.per18[a], was:was?.per18[a] ?? null, by:rs.map(r => { const o = Stats.round([r]); return o.per18[a]; })})), sand:{now:sand(now), was:sand(was), n:now.sandN, ok:now.sandOk}};
};
// How the score goes by holes played so far, whichever hole the day started on.
Stats.stretch = rounds => { const b = [[1, 6, 'Holes 1 to 6'], [7, 12, 'Holes 7 to 12'], [13, 18, 'Holes 13 to 18'], [19, 99, 'Extra holes']].map(([a, z, t]) => ({a, z, t, n:0, over:0, pen:0})); for (const r of rounds) (r.order || Object.keys(r.holes || {}).sort((x, y) => x - y)).filter(k => done(r.holes?.[k])).forEach((k, i) => { const h = r.holes[k], q = b.find(x => i + 1 >= x.a && i + 1 <= x.z); q.n++; q.over += h.score - h.par; q.pen += (h.shots || []).filter(s => pen(s.end)).length; }); return b.filter(q => q.n); };
// First three holes with a warm-up against without.
Stats.warm = rounds => { const a = {y:[0, 0, 0], n:[0, 0, 0]}; for (const r of rounds) { if (r.warm == null) continue; const k = (r.order || []).slice(0, 3).filter(x => done(r.holes?.[x])); if (k.length < 3) continue; const q = a[r.warm ? 'y' : 'n']; q[2]++; for (const x of k) { q[0] += r.holes[x].score - r.holes[x].par; q[1]++; } } return a.y[2] >= 2 && a.n[2] >= 2 ? {with:a.y[0] / a.y[2], without:a.n[0] / a.n[2], y:a.y[2], n:a.n[2]} : null; };
// Ready for longer tees? Judged on the whole game, and silent until the answer is yes.
Stats.ready = rounds => {
  const last = [...rounds].sort((x, y) => (x.started || 0) - (y.started || 0)).slice(-5), o = Stats.round(last); if (last.length < 3 || o.holes < 40) return '';
  const dr = Object.entries(o.teeN).filter(([c]) => /^dr/.test(c)).reduce((x, [, n]) => x + n, 0); if (dr < 12) return '';
  const lost = Object.entries(o.teePens).filter(([c]) => /^dr/.test(c)).reduce((x, [, n]) => x + n, 0), k = 18 / o.holes, over = o.over * k, tee = o.per18.tee, app = o.per18.approach;
  const feel = (1 - lost / dr - .8) * 6 + (18 - over) * .15 + (tee + 1.5) * .5 + (app + 4) * .15;   // driver, scoring, tee shots and approaches together
  return feel > 1.2 ? `Driver kept the ball on ${dr - lost} of ${dr}, and you're averaging ${Math.round(over)} over. Shorter tees aren't testing you now.` : '';
};
root.Stats = Stats; if (typeof module !== 'undefined') module.exports = Stats;
})(typeof window !== 'undefined' ? window : globalThis);
