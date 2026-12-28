// The loop with Claude: send everything out, take notes back in. Both are the player's own taps. The format is written up in CLAUDE-NOTES-FORMAT.md.
(() => {
const Share = {}, START = 'ROAD-TO-10 NOTES', END = 'END OF NOTES';
const notesDoc = () => Store.get('me/notes');
Share.notes = () => { const d = notesDoc(); return d?.on ? d.on : null; };
Share.canUndo = () => (notesDoc()?.past || []).length > 0 || !!notesDoc()?.on;
const E = {fairway:'F', rough:'R', sand:'S', trees:'T', green:'G', water:'W', lost:'X'}, L = {tee:'t', fairway:'f', rough:'r', sand:'s', trees:'x', green:'g'};
const packShot = s => [s.club, L[s.lie] || s.lie, s.togo ?? null, s.measured ? s.dist : null, s.off ?? null, E[s.end] || s.end, s.side || '', [s.aimOff ? 'aim' + s.aimOff : '', s.contact || (s.mishit ? 'mishit' : ''), s.shape || '', s.partial ? 'part' : '', s.climb ? 'up' + s.climb : '', s.hero ? 'hero' : '', s.sandOver ? 'over' : '', s.sandType || '', s.why === 'number' ? 'wrong-number' : '', s.slope || '', s.by || '', s.note || ''].filter(Boolean).join(' ')];
const packHole = (n, h) => ({n:((n - 1) % 18) + 1, ...(n > 18 ? {again:Math.ceil(n / 18)} : {}), par:h.par, yds:h.yds, score:h.score, putts:h.putts ?? null, ...(h.puttsAt?.length || h.ft1 ? {firstPuttFt:h.puttsAt?.[0]?.ft ?? h.ft1} : {}), ...(h.leave != null ? {firstPuttLeft:h.leave} : {}), ...(h.fw ? {fw:h.fw} : {}), ...(h.gr ? {gr:h.gr} : {}), ...(h.shots?.length ? {shots:h.shots.map(packShot)} : {}), ...(h.wx ? {wx:h.wx} : {})});
Share.packRound = r => ({id:r.id, date:r.date, course:r.course, tees:r.tee, ...(r.holes ? {holes:(r.order || Object.keys(r.holes)).filter(n => r.holes[n]?.score).map(n => packHole(+n, r.holes[n]))} : {total:r.total, played:r.played || 18, ...(r.diff != null ? {diff:r.diff, rating:r.rating, slope:r.slope} : {})}), ...(r.warm != null ? {warmedUp:!!r.warm} : {}), ...(r.feel ? {feel:r.feel} : {}), ...(r.posting ? {posted:true} : {}), ...(r.focusIn ? {focus:r.focusIn} : {}), ...(r.review ? {aiReview:r.review} : {})});
Share.build = () => {
  const p = Store.get('me/profile') || {}, rounds = Store.all('rounds').filter(r => !r.live).sort((a, b) => a.date.localeCompare(b.date) || (a.started || 0) - (b.started || 0)), sw = Store.all('swings'), app = rounds.filter(r => r.holes && !r.imported), sh = Caddie.shots(app), last = app.at(-1), {photo, ...prof} = p;
  const data = {app:'road-to-10', kind:'history', v:1, made:new Date().toISOString(), lastRound:last?.id || null, notSentBefore:app.filter(r => !r.sent).map(r => r.id), claudeNotes:Share.notes(), profile:prof, season:Brain.season(rounds, p, sw), learned:(p.clubs || []).filter(c => c.id !== 'pt').map(c => { const k = Caddie.club(c.id, p, sh), m = Caddie.misses(c.id, sh, sw); return {club:c.id, name:k.name, total:k.total, logged:k.logged, average:k.average, spread:k.spread, left:m.leftN, right:m.rightN, of:m.n}; }), ...(last ? {lastRoundNumbers:(({loss, per18, score, over, holes, teePens, teeN, penAim, order, rows, ...x}) => ({score, over, holes, strokesVs10:Object.fromEntries(Object.entries(loss).map(([k, v]) => [k, +v.toFixed(1)])), teePens, teeN, penAim, three:x.three, long:x.long, longShort:x.longShort, chips:x.chips, duffs:x.duffs, fat:x.fat, thin:x.thin, sandN:x.sandN, sandOk:x.sandOk, hero:x.hero}))(Stats.round([last]))} : {}), swings:sw.map(({still, stillId, videoId, updated, tracer, span, ...v}) => v), rounds:rounds.map(Share.packRound)};
  return `Road to 10: my golf history for Claude, ${new Date().toDateString()}.
Please read it, tell me briefly what you see, and send back notes for my caddie app in the format below. The newest round is ${last ? last.course + ' on ' + last.date : 'not logged yet'}.

HOW TO SEND NOTES BACK
Reply with one block that I can copy, starting with the line "${START}" and ending with "${END}", and JSON in between. Include only what should change or stay. The new notes replace the old ones.
{"v":1,"date":"YYYY-MM-DD","summary":"two or three sentences the caddie should keep in mind","aims":{"club id":yards, minus is left, up to 15},"prefer":[{"club":"id","lie":"tee|fairway|rough","why":""}],"avoid":[{"club":"id","lie":"","why":""}],"safeTee":["club ids, best first"],"holes":{"course id":{"hole number":{"club":"id","note":""}}},"thoughts":{"club id, or iron, wedge, wood, hybrid, chip, sand, putt":"swing thought"},"focus":"one line for the next round","range":[{"title":"","do":["",""]}],"layup":yards}
Club ids: dr driver, drx driver cut, drh driver high, w3 w5 woods, h4 h6 hybrids, i5 to i9 irons, pw, gw 50, sw 56, lw 60. Course ids: ${COURSES.map(c => c.id).join(', ')}${Store.all('courses').filter(c => c.custom).map(c => `, ${c.id} (${c.name})`).join('')}.

HOW TO READ IT
Each shot is [club, lie, yards to the green before it, yards it went, yards right of its aim (minus is left), finish, side, details]. Lie: t tee, f fairway, r rough, s sand, x trees. Finish: F fairway, R rough, S sand, T trees, G green, W water, X lost. "up" is yards uphill. A null distance means it was logged without a spot on the map.

DATA
${JSON.stringify(data)}
`;
};
Share.name = () => `road-to-10-${new Date().toISOString().slice(0, 10)}.txt`;

// ---- Notes coming back -------------------------------------------------------------------
const CLUBS = ['dr', 'drx', 'drh', 'drc', 'w3', 'w5', 'w7', 'h2', 'h3', 'h4', 'h5', 'h6', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7', 'i8', 'i9', 'pw', 'gw', 'sw', 'lw'], KINDS = [...CLUBS, 'iron', 'wedge', 'wood', 'hybrid', 'chip', 'sand', 'putt'], str = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n), isO = x => x && typeof x === 'object' && !Array.isArray(x);
// Reads pasted text or a file. Returns {notes, skipped[]} or {err}. Nothing is saved here.
Share.read = text => {
  let t = String(text || ''); const a = t.lastIndexOf(START); if (a >= 0) t = t.slice(a + START.length); const b = t.indexOf(END); if (b >= 0) t = t.slice(0, b); t = t.replace(/```(?:json)?/g, '').replace(/[“”]/g, '"'); const i = t.indexOf('{'), j = t.lastIndexOf('}'); if (i < 0 || j < i) return {err:'No notes found in that. Copy the whole block, from “' + START + '” to “' + END + '”.'};
  let d; try { d = JSON.parse(t.slice(i, j + 1)); } catch { return {err:'The notes are cut off or changed somewhere. Copy the whole block again.'}; } if (!isO(d) || d.app || d.rounds) return {err:'That’s a data file, not notes from Claude.'};
  const n = {v:1, date:/^\d{4}-\d\d-\d\d$/.test(d.date) ? d.date : new Date().toISOString().slice(0, 10), got:new Date().toISOString()}, skipped = [], club = c => CLUBS.includes(c), lie = l => ['tee', 'fairway', 'rough'].includes(l) ? l : '';
  if (d.summary) n.summary = str(d.summary, 900); if (d.focus) n.focus = str(d.focus, 140);
  if (isO(d.aims)) for (const [c, y] of Object.entries(d.aims)) club(c) && isFinite(y) && Math.abs(y) <= 15 ? (n.aims ||= {})[c] = Math.round(+y) : skipped.push('aim for ' + str(c, 12));
  for (const k of ['prefer', 'avoid']) if (Array.isArray(d[k])) for (const x of d[k].slice(0, 12)) club(x?.club) ? (n[k] ||= []).push({club:x.club, lie:lie(x.lie), why:str(x.why, 140)}) : skipped.push(k + ' ' + str(x?.club, 12));
  if (Array.isArray(d.safeTee)) { const s = d.safeTee.filter(club).slice(0, 4); if (s.length) n.safeTee = s; }
  if (isO(d.holes)) for (const [cid, hs] of Object.entries(d.holes)) if (isO(hs)) for (const [h, x] of Object.entries(hs)) if (+h >= 1 && +h <= 18 && isO(x) && (!x.club || club(x.club))) ((n.holes ||= {})[str(cid, 40)] ||= {})[+h] = {...(x.club ? {club:x.club} : {}), note:str(x.note, 200)}; else skipped.push(`hole ${str(h, 4)}`);
  if (isO(d.thoughts)) for (const [k, v] of Object.entries(d.thoughts)) KINDS.includes(k) ? (n.thoughts ||= {})[k] = str(v, 140) : skipped.push('thought for ' + str(k, 12));
  if (Array.isArray(d.range)) n.range = d.range.slice(0, 4).map(x => ({title:str(x?.title, 60), do:(Array.isArray(x?.do) ? x.do : []).slice(0, 4).map(y => str(y, 200)).filter(Boolean)})).filter(x => x.do.length);
  if (d.layup >= 40 && d.layup <= 150) n.layup = Math.round(d.layup);
  for (const k of Object.keys(d)) if (!['v', 'date', 'summary', 'focus', 'aims', 'prefer', 'avoid', 'safeTee', 'holes', 'thoughts', 'range', 'layup'].includes(k)) skipped.push(`“${str(k, 20)}”, which this app doesn’t use`);
  if (Object.keys(n).length <= 3) return {err:'Those notes are empty, so nothing would change.'}; return {notes:n, skipped};
};
const nm = c => Caddie.name(c), side = y => y ? `${Math.abs(y)} yards ${y < 0 ? 'left' : 'right'}` : 'no change';
// Each line of what the notes say, as [where, text].
Share.lines = n => { if (!n) return []; const o = []; if (n.focus) o.push(['Next focus', n.focus]); if (n.summary) o.push(['For the caddie', n.summary]); for (const [c, y] of Object.entries(n.aims || {})) o.push(['Aim, ' + nm(c), side(y)]); for (const x of n.prefer || []) o.push(['Lean on ' + nm(x.club) + (x.lie ? ', ' + x.lie : ''), x.why || 'Yes']); for (const x of n.avoid || []) o.push(['Hold back ' + nm(x.club) + (x.lie ? ', ' + x.lie : ''), x.why || 'Yes']); if (n.safeTee) o.push(['Safe clubs off the tee', n.safeTee.map(nm).join(', ')]); if (n.layup) o.push(['Lay up to', n.layup + ' yards']); for (const [cid, hs] of Object.entries(n.holes || {})) for (const [h, x] of Object.entries(hs)) o.push([`${COURSES.find(c => c.id === cid)?.name || Store.get('courses/' + cid)?.name || cid}, hole ${h}`, [x.club ? nm(x.club) : '', x.note].filter(Boolean).join('. ')]); for (const [k, v] of Object.entries(n.thoughts || {})) o.push(['Swing thought, ' + ({iron:'irons', wedge:'wedges', wood:'woods', hybrid:'hybrids', chip:'chips', sand:'sand', putt:'putts'}[k] || nm(k)), v]); for (const x of n.range || []) o.push(['Range: ' + (x.title || 'practice'), x.do.join(' ')]); return o; };
Share.diff = (old, now) => { const a = Object.fromEntries(Share.lines(old)), b = Object.fromEntries(Share.lines(now)), out = []; for (const [k, v] of Object.entries(b)) if (a[k] !== v) out.push({k, was:a[k] || '', now:v}); for (const [k, v] of Object.entries(a)) if (!(k in b)) out.push({k, was:v, now:''}); return out; };
Share.words = (n, cid) => Share.lines({...n, holes:n.holes?.[cid] ? {[cid]:n.holes[cid]} : {}}).map(([k, v]) => `${k}: ${v}`).join('\n');
Share.apply = n => { const d = notesDoc() || {past:[]}; Store.put('me/notes', {on:n, past:[...(d.past || []), d.on || null].slice(-8)}); };
Share.undo = () => { const d = notesDoc(); if (!d) return; const past = [...(d.past || [])], on = past.pop() ?? null; Store.put('me/notes', {on, past}); };
window.Share = Share;
})();
