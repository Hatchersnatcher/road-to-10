// The AI caddie: Claude Sonnet 5.6, one running conversation per round. It opens with the player's profile, Claude's latest notes, the course and
// the season, then every shot and result is added in order, and the look back after the round is the last turn of the same conversation.
// It only chooses among options the app has already worked out. The numbers are the app's. If it is slow or unreachable, the app's own pick stands.
(() => {
const URL_ = 'https://api.anthropic.com/v1/', MODEL = 'claude-sonnet-5-6', KEYK = 'road10.key', PRICE = {in:2, out:10, read:.1, w5:2.5, w1:4};   // dollars per million tokens
const Brain = {state:'', err:'', answers:{}, busy:''}; let T = null, chain = Promise.resolve(), cb = () => {};
const key = () => { try { return localStorage.getItem(KEYK) || ''; } catch { return ''; } };
Brain.hasKey = () => !!key(); Brain.keyEnd = () => key().slice(-4);
Brain.setKey = k => { try { k ? localStorage.setItem(KEYK, k.trim()) : localStorage.removeItem(KEYK); } catch {} Brain.err = ''; Brain.state = ''; };
Brain.onchange = f => { cb = f; };
const month = () => new Date().toISOString().slice(0, 7), prefs = () => ({on:true, limitMonth:25, limitRound:3, spent:{}, rounds:{}, ...(Store.get('me/ai') || {})});
Brain.prefs = prefs; Brain.setPrefs = p => Store.put('me/ai', {...prefs(), ...p});
Brain.spent = id => { const p = prefs(); return {month:p.spent[month()] || 0, round:p.rounds[id] || 0, limitMonth:p.limitMonth, limitRound:p.limitRound}; };
const spend = (id, usd) => { const p = prefs(), m = month(); p.spent = {...p.spent, [m]:(p.spent[m] || 0) + usd}; p.rounds = {...p.rounds, [id]:(p.rounds[id] || 0) + usd}; Store.put('me/ai', p); };
Brain.why = id => { const s = Brain.spent(id); return !Brain.hasKey() ? 'nokey' : !prefs().on ? 'off' : s.month >= s.limitMonth ? 'month' : s.round >= s.limitRound ? 'round' : navigator.onLine === false ? 'offline' : Brain.dead ? 'dead' : ''; };
Brain.words = id => ({nokey:'No AI key yet, so picks come from the app’s own rules.', off:'AI is switched off. Picks come from the app’s own rules.', month:'This month’s AI limit is reached. Picks come from the app’s own rules.', round:'This round’s AI limit is reached. Picks come from the app’s own rules.', offline:'No signal, so picks come from the app’s own rules.', dead:Brain.err})[Brain.why(id)] || '';
const head = k => ({'x-api-key':k, 'anthropic-version':'2026-10-21', 'content-type':'application/json', 'anthropic-dangerous-direct-browser-access':'true'});
Brain.test = async () => { try { const r = await fetch(URL_ + 'models/' + MODEL, {headers:head(key())}); Brain.dead = false; if (r.ok) return ''; return r.status === 401 ? 'That key wasn’t accepted. Check that you copied all of it.' : r.status === 403 || r.status === 404 ? 'That key can’t use this model.' : 'Couldn’t check the key right now (' + r.status + ').'; } catch { return 'No connection, so the key is saved but not checked.'; } };

const STR = {type:'string'}, SCHEMA = {type:'object', additionalProperties:false, required:['kind', 'pick', 'why', 'miss', 'used_notes', 'review'], properties:{kind:{type:'string', enum:['shot', 'review']}, pick:STR, why:STR, miss:STR, used_notes:{type:'boolean'}, review:{type:'object', additionalProperties:false, required:['good', 'cost', 'focus', 'range'], properties:{good:{type:'array', items:STR}, cost:{type:'array', items:STR}, focus:STR, range:{type:'array', items:STR}}}}};
const RULES = `You are the caddie inside a golf app on the player's phone. You work with one player, and this one conversation covers one round.

Each time the ball is ready, you get the situation and a short list of options, lettered. The app worked out every option from the player's own logged shots, the hole, the height map and the weather. "avg" is the average number of strokes to finish the hole from here. "trouble" is the chance of finishing in trees, water or out of bounds.

Choose the option you believe gives this player the best score today. The app's lowest average is a strong default. Go against it when you have a real reason: how today is going, a pattern in this round or recent rounds, what happened on this hole before, the notes from Claude, or a blow-up risk that an average hides. One or two bad swings are not a pattern. Penalties weigh the same early and late.

How to answer a shot: kind "shot". pick: the letter only. why: one sentence, 16 words at most, saying what decides it. miss: which side to miss on or what to accept, 10 words at most. used_notes: true only if Claude's notes changed or shaped this pick. Leave review empty.
Voice: straight and short, with a little positivity. Never scold, never mention an earlier choice the player made against you, never hedge. Use only numbers that you were given. Don't repeat the club name or the aim, since the screen already shows them.

After the round you get kind "review" once: good (up to 3), cost (up to 3, the biggest first), focus (one line for the next round, 14 words at most), range (2 or 3 practice lines). Judge from the whole conversation and the numbers. Leave pick, why and miss empty then.`;

const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '-', f1 = v => (Math.round(v * 10) / 10).toFixed(1);
// What the season looks like, recent rounds first. This is how the caddie knows how the player has been playing lately.
Brain.season = (rounds, profile, swings, today) => {
  const done = rounds.filter(r => r.id !== today && Object.values(r.holes || {}).some(h => h.score)).sort((a, b) => b.date.localeCompare(a.date)), sh = Caddie.shots(done), L = [];
  L.push('CLUBS (total yards, calm 70 degrees, level): ' + (profile.clubs || []).filter(c => !c.out && c.id !== 'pt').map(c => { const k = Caddie.club(c.id, profile, sh), m = Caddie.misses(c.id, sh, swings, today); return `${k.name} ${k.total ?? '?'}${k.limit ? ' (never past ' + k.limit + ')' : ''}${k.logged ? `, ${k.logged} logged${k.spread ? ', spread ' + k.spread : ''}${m.n >= 3 ? `, misses L${m.leftN} R${m.rightN} of ${m.n}` : ''}` : ''}`; }).join('; '));
  const recent = done.slice(0, 5); if (recent.length) { const o = Stats.round(recent), was = done.length > 7 ? Stats.round(done.slice(5, 15)) : null; L.push(`LAST ${recent.length} LOGGED ROUNDS, strokes against a 10 handicap per 18: ` + Object.keys(Stats.areas).map(a => `${Stats.areas[a]} ${f1(o.per18[a])}${was ? ` (before that ${f1(was.per18[a])})` : ''}`).join(', ')); L.push(`Fairways ${pct(...o.fw)}, greens ${pct(...o.gir)}, three-putts ${o.three} in ${o.puttHoles} holes, long putts short ${o.longShort} of ${o.long}, chips duffed ${o.duffs} of ${o.chips}, sand out and on ${o.sandOk} of ${o.sandN}, hero shots that worked ${o.hero[0]} of ${o.hero[1]}, tee shots lost: ${Object.entries(o.teePens).map(([c, n]) => `${Caddie.name(c)} ${n} of ${o.teeN[c]}`).join(', ') || 'none'}.`); }
  for (const r of recent) { const o = Stats.round([r]); L.push(`${r.date} ${r.course}: ${o.score} for ${o.holes} holes (${o.over >= 0 ? '+' : ''}${o.over}). ${r.review?.focus || r.focus ? 'Focus set: ' + (r.review?.focus || r.focus) : ''}`); }
  const old = rounds.filter(r => !r.holes && r.total).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8); if (old.length) L.push('POSTED SCORES: ' + old.map(r => `${r.date} ${r.course} ${r.total}${(r.played || 18) < 18 ? ' for ' + r.played : ''}`).join('; '));
  const fx = Caddie.facts(done, profile, swings); if (fx.good.length + fx.bad.length) L.push('PATTERNS: ' + [...fx.good, ...fx.bad].map(x => `${x.t} ${x.of ? x.n + ' of ' + x.of : x.v}`).join('; '));
  const sw = [...swings].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2); if (sw.length) L.push('LAST SWING VIDEOS: ' + sw.map(v => `${v.date} ${Caddie.name(v.club)}${v.read?.fix ? ', working on: ' + v.read.fix : ''}`).join('; '));
  return L.join('\n');
};
Brain.system = (r, c, rounds, profile, swings, notes) => `${RULES}

PLAYER: index ${profile.index ?? '?'}, goal ${profile.goal?.to ?? '?'} by ${profile.goal?.by || 'summer'}. ${(profile.notes || []).join(' ')}
${notes ? `NOTES FROM CLAUDE, dated ${notes.date}. Claude has read the full history, so give these real weight:\n${Share.words(notes, r.courseId)}` : 'NOTES FROM CLAUDE: none yet.'}
${Brain.season(rounds, profile, swings, r.id)}
COURSE: ${c.name}, ${r.tee} tees, par ${c.par?.join(' ')}. ${c.map ? c.map.coarse ? 'Hills come from a 10 meter height grid; hole shapes were read off satellite pictures, good to 10 or 15 yards. Green slopes are unknown.' : 'Heights and trees come from a public scan of the ground.' : 'No height map for this course.'}${r.warm != null ? ` The player ${r.warm ? 'warmed up' : 'did not warm up'} today.` : ''}${r.focusIn ? ` Today's focus: ${r.focusIn}` : ''}`;

const load = async id => { if (T?.id === id) return T; const d = await Store.blob('thread/' + id); return T = d || {id, sys:'', msgs:[], sent:{}, usd:0, calls:0, tokens:0}; }, saveT = () => Store.putBlob('thread/' + T.id, T).catch(() => {});
Brain.thread = () => T;
// Shots logged since the last turn, in order. A shot fixed later goes in as a correction, so the conversation only ever grows.
const news = lines => { const out = [], seen = new Set(); for (const [k, t] of lines) { seen.add(k); if (T.sent[k] === t) continue; out.push(T.sent[k] ? 'Correction: ' + t : t); } for (const k of Object.keys(T.sent)) if (!seen.has(k) && T.sent[k]) out.push('Removed: ' + T.sent[k]); return out; };
const cost = u => { const c = u.cache_creation || {}, w1 = c.ephemeral_1h_input_tokens ?? 0, w5 = c.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens || 0) - w1); return ((u.input_tokens || 0) * PRICE.in + w1 * PRICE.w1 + w5 * PRICE.w5 + (u.cache_read_input_tokens || 0) * PRICE.read + (u.output_tokens || 0) * PRICE.out) / 1e6; };
Brain.cost = cost;
async function turn(o, again) {
  await load(o.id); const fresh = !T.msgs.length; if (fresh) T.sys = o.system(); const lines = o.lines(), add = news(lines);
  const user = {role:'user', content:[{type:'text', text:(add.length ? (fresh && add.length > 1 ? 'So far today:\n' : 'Since then:\n') + add.join('\n') + '\n\n' : '') + o.text}]};
  const body = {model:MODEL, max_tokens:o.max || 3000, cache_control:{type:'ephemeral', ttl:'1h'}, output_config:{effort:'medium', format:{type:'json_schema', schema:SCHEMA}}, system:[{type:'text', text:T.sys, cache_control:{type:'ephemeral', ttl:'1h'}}], messages:[...T.msgs, user]};
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000); let res;
  try { res = await fetch(URL_ + 'messages', {method:'POST', headers:head(key()), body:JSON.stringify(body), signal:ctl.signal}); } finally { clearTimeout(t); }
  if (!res.ok) {
    let e = {}; try { e = (await res.json()).error || {}; } catch {} const m = String(e.message || '');
    if (res.status === 401) { Brain.dead = true; Brain.err = 'The AI key wasn’t accepted. Picks come from the app’s own rules.'; }
    else if (res.status === 402 || /credit|billing|balance/i.test(m)) { Brain.dead = true; Brain.err = 'The AI account is out of credit. Picks come from the app’s own rules.'; }
    else if (/spend|usage limit/i.test(m)) { Brain.dead = true; Brain.err = 'The AI account hit its spending limit. Picks come from the app’s own rules.'; }
    else if (res.status === 400 && T.msgs.length && !again) { T.msgs = []; T.sent = {}; T.restarts = (T.restarts || 0) + 1; return turn(o, true); }      // start the conversation over, with the whole day in its first message
    else if ((res.status === 429 || res.status >= 500) && !again) { await new Promise(r => setTimeout(r, 2500)); return turn(o, true); }
    throw new Error('ai ' + res.status);
  }
  const j = await res.json(), usd = cost(j.usage || {}); T.usd += usd; T.calls++; T.tokens = (j.usage?.input_tokens || 0) + (j.usage?.cache_read_input_tokens || 0) + (j.usage?.cache_creation_input_tokens || 0); spend(o.id, usd); Brain.dead = false; Brain.err = '';
  if (j.stop_reason !== 'end_turn') { saveT(); throw new Error('ai stopped: ' + j.stop_reason); }
  const out = JSON.parse(j.content.filter(b => b.type === 'text').map(b => b.text).join(''));
  T.msgs = [...T.msgs, user, {role:'assistant', content:j.content}]; for (const k of Object.keys(T.sent)) if (!lines.some(l => l[0] === k)) T.sent[k] = ''; for (const [k, v] of lines) T.sent[k] = v; saveT();
  return {out, text:T.sys + user.content[0].text};
}
const queue = f => { const p = chain.then(f, f); chain = p.catch(() => {}); return p; };
const clean = (s, n) => String(s || '').replace(/[—–]/g, ',').replace(/\s+/g, ' ').trim().slice(0, n), known = (s, text) => (String(s).match(/\d+(?:\.\d+)?/g) || []).every(x => text.includes(x));
// o: {key, id, options, text, lines(), system()}. Answers land in Brain.answers[key]; the screen keeps the app's own pick until then.
Brain.ask = o => {
  if (Brain.answers[o.key] || Brain.busy === o.key || Brain.why(o.id)) return; Brain.busy = o.key; Brain.since = Date.now(); setTimeout(() => { if (Brain.busy === o.key) cb(); }, 12500);
  queue(async () => {
    if (Brain.busy !== o.key) return;                                                             // a newer shot is waiting; this one's facts go in with it
    try {
      const {out, text} = await turn(o), opt = o.options[String(out.pick || '').trim().toUpperCase().charCodeAt(0) - 65]; if (out.kind !== 'shot' || !opt) throw new Error('ai off the list');
      Brain.answers[o.key] = {opt, why:known(out.why, text) ? clean(out.why, 170) : '', miss:known(out.miss, text) ? clean(out.miss, 110) : '', notes:!!out.used_notes};
    } catch (e) { Brain.answers[o.key] = {fail:true}; Brain.last = String(e?.message || e); if (!/off the list|stopped/.test(Brain.last)) setTimeout(() => { delete Brain.answers[o.key]; }, 45000); }
    if (Brain.busy === o.key) Brain.busy = ''; cb();
  });
};
Brain.review = o => queue(async () => { const {out} = await turn({...o, max:8000}), v = out.review || {}, L = (a, n) => (Array.isArray(a) ? a : []).slice(0, 3).map(x => clean(x, n)).filter(Boolean); return {good:L(v.good, 180), bad:L(v.cost, 180), focus:clean(v.focus, 120), range:L(v.range, 220), by:'AI caddie'}; });
// A swing read is its own short request, with the stills attached.
Brain.swing = async (still, facts) => {
  const S2 = {type:'object', additionalProperties:false, required:['good', 'fix', 'why', 'drill', 'sure'], properties:{good:{type:'array', items:STR}, fix:STR, why:STR, drill:STR, sure:{type:'string', enum:['low', 'medium', 'high']}}}, [, type, b64] = /^data:(image\/\w+);base64,(.+)$/.exec(still) || []; if (!b64) throw new Error('no picture');
  const res = await fetch(URL_ + 'messages', {method:'POST', headers:head(key()), body:JSON.stringify({model:MODEL, max_tokens:6000, output_config:{effort:'medium', format:{type:'json_schema', schema:S2}}, messages:[{role:'user', content:[{type:'image', source:{type:'base64', media_type:type, data:b64}}, {type:'text', text:`These are stills from one golf swing, in order, left to right and top to bottom. Say what you can actually see: up to 3 good things, the one fix that matters most, why it matters for where the ball went, and one simple drill. Clubface angle can't be judged from stills, so don't claim it. One short sentence each, plain words, encouraging. sure: how confident you are.\n${JSON.stringify(facts)}`}]}]})});
  if (!res.ok) { if (res.status === 401) Brain.err = 'The AI key wasn’t accepted.'; throw new Error('ai ' + res.status); } const j = await res.json(); spend('swings', cost(j.usage || {})); if (j.stop_reason !== 'end_turn') throw new Error('ai stopped'); const d = JSON.parse(j.content.filter(b => b.type === 'text').map(b => b.text).join('')); return {good:(d.good || []).slice(0, 3).map(x => clean(x, 160)), fix:clean(d.fix, 200), why:clean(d.why, 240), drill:clean(d.drill, 240), sure:d.sure, by:'Read by the AI caddie from stills'};
};
Brain.letters = options => options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o.name}, aim ${o.aim || 'at it'}: goes ${o.land}${o.leaves ? `, leaves ${o.leaves}` : ''}${o.avg != null ? `, avg ${o.avg}` : ''}${o.trouble != null ? `, trouble ${o.trouble}%` : ''}${o.logged != null ? `, ${o.logged} logged` : ''}`).join('\n');
Brain.prune = keepIds => Store.keys?.('thread/').then(k => k.filter(x => !keepIds.includes(x.slice(7))).forEach(x => Store.delBlob(x)));
window.Brain = Brain;
})();
