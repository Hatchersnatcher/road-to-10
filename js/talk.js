// Turns a spoken line into log entries. Runs on the phone, no signal needed.
(root => {
const NUM = {zero:0,one:1,two:2,too:2,three:3,four:4,five:5,six:6,seven:7,eight:8,ate:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70};
const W = '(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d{1,3})', num = s => s in NUM ? NUM[s] : +s;
const CLUBS = [
  [/\bdriver\b|\bbig stick\b/, () => 'dr'],
  [/\b(three|five|seven|3|5|7)[ -]?(?:wood|would|woods)\b/, m => 'w' + num(m[1])],
  [/\b(two|three|four|for|five|six|2|3|4|5|6)[ -]?(?:hybrid|hibrid|high bred|rescue)\b/, m => 'h' + (m[1] === 'for' ? 4 : num(m[1]))],
  [/\bhybrid\b/, () => 'h4'],
  [/\b(two|three|four|five|six|seven|eight|ate|nine|[2-9])[ -]?(?:iron|irons|ironed|i)\b/, m => 'i' + num(m[1])],
  [/\bpitching(?: wedge)?\b|\bp\.? ?w\b|\bpee ?wee\b/, () => 'pw'], [/\bgap(?: wedge)?\b|\bg\.? ?w\b|\bapproach wedge\b|\b(?:50|52|fifty) ?(?:degree|°)?(?: wedge)?(?=\s)(?! (?:yards?|out|degrees|to|mph))/, () => 'gw'],
  [/\bsand wedge\b|\bs\.? ?w\b|\b(?:5[4-6]|fifty[ -]?six) ?(?:degree|°)?(?: wedge)?(?=\s)(?! (?:yards?|out|degrees|to|mph))/, () => 'sw'], [/\blob(?: wedge)?\b|\bl\.? ?w\b|\b(?:58|60|sixty) ?(?:degree|°)?(?: wedge)?(?=\s)(?! (?:yards?|out|degrees|to|mph))/, () => 'lw']];
const clean = s => ' ' + s.toLowerCase().replace(/[’']/g, "'").replace(/three[ -]?putt/g, 'three putt').replace(/[,.;!]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ') + ' ';
function findClubs(t) {
  const hits = [];
  for (const [re, f] of CLUBS) { const g = new RegExp(re.source, 'g'); let m; while ((m = g.exec(t))) if (!hits.some(h => m.index < h.end && m.index + m[0].length > h.at)) hits.push({at:m.index, end:m.index + m[0].length, id:f(m)}); }
  return hits.sort((a, b) => a.at - b.at);
}
function outcome(seg) {
  const o = {}, t = seg;
  if (/\b(lost|gone|can't find|cannot find|never found|o\.? ?b\.?|out of bounds|re-?teed?|reload(ed)?)\b/.test(t)) o.end = 'lost';
  else if (/\b(water|pond|creek|lake|drink|penalty area|splash)\b/.test(t)) o.end = 'water';
  else if (/\b(trees?|woods|timber|forest)\b/.test(t)) o.end = 'trees';
  else if (/\b(bunker|sand|trap|beach)\b/.test(t)) o.end = 'sand';
  else if (/\b(on the green|on in|hit the green|found the green|green in|on the dance ?floor|pin high|stuck it|on it's on|it's on|is on)\b/.test(t) || (/\bgreen\b/.test(t) && !/\b(left|right|short|long|over|off|missed|side) (?:\w+ ){0,3}green\b/.test(t)) || /\bon\s*$/.test(t)) o.end = 'green';
  else if (/\b(rough|long grass|deep stuff)\b/.test(t)) o.end = 'rough';
  else if (/\b(fairway|short grass|down the middle|in play|piped|striped|fringe)\b/.test(t)) o.end = 'fairway';
  if (/\b(left|pull(ed)?|hook(ed)?|yanked)\b/.test(t)) o.side = 'L';
  if (/\b(right|push(ed)?|slice[d]?|block(ed)?|fanned)\b/.test(t) && !/\bright (?:down|at|on|to the middle)\b/.test(t)) o.side = o.side === 'L' && !/\bpull|hook/.test(t) ? o.side : o.side || 'R';
  if (/\b(straight|middle|center|centre|piped|striped|flushed|pure[d]?|perfect)\b/.test(t) && !o.side) o.side = 'C';
  if (/\b(chunk(ed)?|fat|heavy|duffed)\b/.test(t)) o.contact = 'fat'; else if (/\b(thin(ned)?|skulled|bladed)\b/.test(t)) o.contact = 'thin';
  if (/\b(topped|chunk(ed)?|heavy|duffed|fat|thin(ned)?|skulled|shank(ed)?|bladed|whiff(ed)?|duck hook)\b/.test(t)) o.mishit = true;
  if (/\bshort\b/.test(t) && !/short grass/.test(t)) o.long = 'short'; else if (/\b(long|over the (?:green|back)|flew the green|airmailed)\b/.test(t) && !/long grass/.test(t)) o.long = 'long';
  let m = t.match(/\b(?:from|had|out)\s+(?:about |around |like )?(\d{2,3})\b/) || t.match(/\b(\d{2,3})\s*(?:yards? )?(?:out|to the (?:pin|hole|flag|green|middle))\b/); if (m && +m[1] >= 20) o.from = +m[1];
  m = t.match(/\b(?:went|goes|carried|flew|hit it|about|like)\s+(?:about |around |like )?(\d{2,3})\b/); if (m && +m[1] >= 60 && !o.from) o.dist = +m[1];
  return o;
}
const Talk = {};
// → {shots:[], score, scoreRel, putts, wind, temp, go, undo, trouble, question}
Talk.parse = text => {
  let t = clean(text); const r = {shots:[], raw:text.trim()};
  if (!t.trim()) return r;
  if (/\?|^ (what|what's|which|how|should|where|can i|do i|is it|why|am i|help|tell me|give me|any)\b/.test(t)) {
    r.question = true; const o = outcome(t), c = findClubs(t); if (o.from) r.from = o.from; else { const m = t.match(/\b(\d{2,3})\b/); if (m && +m[1] >= 30 && +m[1] <= 320 && !c.length) r.from = +m[1]; }
    if (/\brough\b/.test(t)) r.lie = 'rough'; else if (/\b(bunker|sand)\b/.test(t) && !/sand wedge/.test(t)) r.lie = 'sand'; else if (/\btrees\b/.test(t)) r.lie = 'trees'; else if (r.from) r.lie = 'fairway';
    return r;
  }
  if (/^ (undo|scratch that|delete that|take that back|never ?mind|remove that)\b/.test(t)) { r.undo = true; return r; }
  let m = t.match(/\b(?:go to |back to |on )?hole (\w+)\b/); if (m && /^ (?:go to |back to |now on |on |we're on )?hole/.test(t) && num(m[1]) >= 1 && num(m[1]) <= 18) r.go = num(m[1]);
  if (/\bnext hole\b/.test(t)) r.go = 'next';
  // weather
  if (/\b(wind|windy|breeze|downwind|into the wind|calm)\b/.test(t)) {
    const w = {}; m = t.match(new RegExp(`\\b(${W}|fifteen|twenty)\\s*(?:mph|miles?|m\\.p\\.h)`)) || t.match(/\bwind\D{0,24}?(\d{1,2})\b/); if (m) w.wind = num(m[1]);
    if (/\b(no wind|calm|wind died|dead still)\b/.test(t)) w.wind = 0;
    if (/\b(into|in my face|hurting|against)\b/.test(t)) w.rel = 0; else if (/\b(behind|helping|downwind|at my back|down wind)\b/.test(t)) w.rel = 180;
    else if (/\bleft to right|(?:off|from) the left\b/.test(t)) w.rel = 270; else if (/\bright to left|(?:off|from) the right\b/.test(t)) w.rel = 90;
    r.wind = w; t = t.replace(/\b(left to right|right to left|(?:off|from) the (?:left|right))\b/g, ' ');
  }
  m = t.match(/\b(\d{2,3}) ?(?:degrees|°)/); if (m && +m[1] >= 15 && +m[1] <= 115 && !/\b(5\d|60) degree wedge/.test(t)) r.temp = +m[1];
  if (r.wind || r.temp != null) { if (!findClubs(t).length) return r; }
  m = t.match(/\btrouble (?:is |on the |on )*(left|right|both)\b/); if (m && !findClubs(t).length) { r.trouble = m[1] === 'both' ? 'LR' : m[1] === 'left' ? 'L' : 'R'; return r; }
  // putts and score first, so "5 wood" and "made 5" can't be mixed up
  const clubs = findClubs(t); let rest = t; for (const c of [...clubs].reverse()) rest = rest.slice(0, c.at) + ' @ ' + rest.slice(c.end);
  m = rest.match(new RegExp(`\\b(${W}|a)[ -]?putt(?:s|ed)?\\b`)); if (m) { r.putts = m[1] === 'a' ? 1 : num(m[1]); rest = rest.replace(m[0], ' '); }
  m = rest.match(new RegExp(`\\b(?:made|took|got|scored|carded|for|with|wrote|that's|had|score(?: of| is)?)\\s+(?:a |an |me a )?(${W})\\b(?!\\s*(?:yards?|out|to the|left|feet|foot|mph|miles))`));
  if (m && num(m[1]) >= 1 && num(m[1]) <= 15) { r.score = num(m[1]); rest = rest.replace(m[0], ' '); }
  else { const lone = rest.trim().match(new RegExp(`^(?:a |an )?(${W})$`)); if (lone && num(lone[1]) >= 1 && num(lone[1]) <= 15) { r.score = num(lone[1]); rest = ''; } }
  if (r.score == null) { const rel = [[/\b(albatross)\b/, -3], [/\beagle\b/, -2], [/\bbird(?:ie|y)\b/, -1], [/\btriple(?: bogey)?\b/, 3], [/\bquad(?:ruple)?\b/, 4], [/\bdouble(?: bogey)?\b/, 2], [/\bbogey(?:ed)?\b/, 1], [/\bpar(?:red)?\b(?!\s*(?:\d|three|four|five))/, 0]].find(([re]) => re.test(rest)); if (rel) { r.scoreRel = rel[1]; rest = rest.replace(rel[0], ' '); } }
  // shots, one per club named
  if (clubs.length) clubs.forEach((c, i) => {
    const a = i ? c.at : 0, b = i + 1 < clubs.length ? clubs[i + 1].at : t.length; let seg = t.slice(a, c.at) + ' ' + t.slice(c.end, b); if (r.putts != null) seg = seg.replace(/\bputt\w*\b/g, ' ');
    const o = outcome(seg); if (c.id === 'dr') c.id = /\bchok/.test(seg) ? 'drc' : /\b(high|high ball|launched)\b/.test(seg) ? 'drh' : /\b(cut|fade)\b/.test(seg) ? 'drx' : 'dr'; r.shots.push({club:c.id, ...o});
  }); else { const o = outcome(rest); if (o.end || o.side || o.mishit || o.long) r.shots.push(o); }
  if (!r.shots.length && r.score == null && r.scoreRel == null && r.putts == null && r.go == null && !r.wind && r.temp == null) r.unknown = true;
  return r;
};
root.Talk = Talk; if (typeof module !== 'undefined') module.exports = Talk;
})(typeof window !== 'undefined' ? window : globalThis);
