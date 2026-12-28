// Storage. Everything stays on this phone: localStorage for speed, with a copy in the browser's database in case the first one is cleared.
// Swing videos and pictures live in the database only. Nothing here talks to the network.
(() => {
const KEY = 'road10.v1', COLS = ['me', 'rounds', 'swings', 'courses', 'forecasts'], Store = {};
let docs = {}, phoneOk = true, db = null, timer = 0; const subs = new Set(), copy = x => JSON.parse(JSON.stringify(x)), urls = {};
let had = false; try { docs = JSON.parse(localStorage.getItem(KEY)) || {}; had = !!localStorage.getItem(KEY); } catch { docs = {}; }
const idb = new Promise(res => { try { const q = indexedDB.open('road10', 1); q.onupgradeneeded = () => { q.result.createObjectStore('kv'); }; q.onsuccess = () => { db = q.result; res(db); }; q.onerror = () => res(null); } catch { res(null); } });
const tx = async (mode, f) => { const d = await idb; if (!d) return null; return new Promise((ok, no) => { const t = d.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); }); };
const mirror = () => { clearTimeout(timer); timer = setTimeout(() => tx('readwrite', s => s.put(docs, 'docs')).catch(() => {}), 400); };
// The quick copy has a size limit. Past it, the database copy takes over and the quick one is dropped, so an old copy can't win later.
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(docs)); phoneOk = true; } catch { phoneOk = false; try { localStorage.removeItem(KEY); } catch {} } mirror(); };
const tell = why => subs.forEach(f => f(why));
Store.watch = f => subs.add(f);
Store.get = path => docs[path] || null;
Store.all = col => Object.entries(docs).filter(([p]) => p.startsWith(col + '/')).map(([p, v]) => ({...v, id:p.slice(col.length + 1)}));
Store.put = (path, data) => { docs[path] = {...copy(data), updated:Math.max(Date.now(), (docs[path]?.updated || 0) + 1)}; keep(); tell('local'); };
Store.del = path => { delete docs[path]; keep(); tell('local'); };
Store.merge = map => { Object.assign(docs, copy(map)); keep(); tell('local'); };
Store.dump = () => copy(docs);
Store.status = () => ({phoneOk:phoneOk || !!db});
// Files: swing videos, stills.
Store.putBlob = async (id, blob) => { await tx('readwrite', s => s.put(blob, 'blob/' + id)); };
Store.blob = async id => (await tx('readonly', s => s.get('blob/' + id)).catch(() => null)) || null;
Store.blobUrl = async id => urls[id] ||= URL.createObjectURL(await Store.blob(id) || new Blob());
Store.keys = async pre => ((await tx('readonly', s => s.getAllKeys())) || []).map(String).filter(k => k.startsWith('blob/' + pre)).map(k => k.slice(5));
Store.delBlob = id => tx('readwrite', s => s.delete('blob/' + id)).catch(() => {});
Store.open = async () => {
  try { navigator.storage?.persist?.(); } catch {}
  const old = await tx('readonly', s => s.get('docs')).catch(() => null); let back = false;       // whichever copy is newer wins, document by document
  for (const [p, v] of Object.entries(old || {})) if (!docs[p] && !had || docs[p] && (v.updated || 0) > (docs[p].updated || 0)) { docs[p] = v; back = true; }
  if (back) { keep(); tell('remote'); } else mirror();
};
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(timer); tx('readwrite', s => s.put(docs, 'docs')).catch(() => {}); } });
window.Store = Store;
})();
