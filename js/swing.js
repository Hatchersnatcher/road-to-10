// Pulls stills out of a swing video on the phone. The video never leaves the phone.
(() => {
const Swing = {}, sleep = ms => new Promise(r => setTimeout(r, ms));
const once = (el, ev, ms) => new Promise((ok, no) => { const t = setTimeout(() => { el.removeEventListener(ev, f); no(new Error(ev + ' timed out')); }, ms), f = () => { clearTimeout(t); ok(); }; el.addEventListener(ev, f, {once:true}); });
Swing.load = async file => {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(file);
  const bad = new Promise((_, no) => v.addEventListener('error', () => no(new Error('This phone can’t open that video.')), {once:true}));
  await Promise.race([v.readyState >= 1 ? 0 : once(v, 'loadedmetadata', 15000), bad]);
  try { await Promise.race([v.play(), sleep(800)]); } catch {} v.pause();                       // iPhones only decode frames once playback has been touched
  if (!isFinite(v.duration)) { v.currentTime = 1e6; await once(v, 'seeked', 4000).catch(() => {}); }
  return v;
};
Swing.seek = async (v, t) => { t = Math.max(0, Math.min((v.duration || 1) - .05, t)); if (Math.abs(v.currentTime - t) < .001) return; const p = once(v, 'seeked', 4000).catch(() => {}); v.currentTime = t; await p; };
Swing.grab = (v, w) => { const k = Math.min(1, w / v.videoWidth), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return c; };
// Finds the swing, then spreads eight stills over it.
Swing.find = async (v, onStep) => {
  const N = Math.min(48, Math.max(16, Math.round(v.duration * 6))), W = 90, H = Math.max(50, Math.min(160, Math.round(W * v.videoHeight / v.videoWidth))), mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', {willReadFrequently:true}); g.imageSmoothingQuality = 'high'; return g; }, big = mk(W * 2, H * 2), g = mk(W, H), move = []; let last = null;
  const frame = () => { big.drawImage(v, 0, 0, W * 2, H * 2); g.drawImage(big.canvas, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, a = new Float32Array(W * H), o = new Float32Array(W * H); for (let k = 0; k < a.length; k++) a[k] = d[k * 4] * .3 + d[k * 4 + 1] * .59 + d[k * 4 + 2] * .11; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let q = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) q += a[(y + j) * W + x + i] * (2 - Math.abs(i)) * (2 - Math.abs(j)); o[y * W + x] = q / 16; } return o; };
  // A hand-held phone shakes, so the two frames are lined up first. Then it counts what still moved, in the busiest patch about the size of a golfer.
  const moved = (A, B) => { let bx = 0, by = 0, low = 1e12; for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) { let q = 0; for (let y = 8; y < H - 8; y += 3) for (let x = 8; x < W - 8; x += 3) q += Math.min(40, Math.abs(B[y * W + x] - A[(y + dy) * W + x + dx])); if (q < low) { low = q; bx = dx; by = dy; } }
    const sum = new Float32Array((W + 1) * (H + 1)); let all = 0; for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { let on = 0; if (y > 8 && y < H - 9 && x > 8 && x < W - 9) { const b = B[y * W + x]; let lo = 255, hi = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = A[(y + by + j) * W + x + bx + i]; if (a < lo) lo = a; if (a > hi) hi = a; } on = b < lo - 10 || b > hi + 10 ? 1 : 0; } row += on; all += on; sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + row; } }
    let top = 0; for (let y = 26; y <= H; y += 2) for (let x = 18; x <= W; x += 2) top = Math.max(top, sum[y * (W + 1) + x] - sum[(y - 26) * (W + 1) + x] - sum[y * (W + 1) + x - 18] + sum[(y - 26) * (W + 1) + x - 18]); return all > W * H * .06 ? 0 : top; };   // most of the picture changing means the phone was put down
  for (let i = 0; i < N; i++) { const t = v.duration * (i + .5) / N; await Swing.seek(v, t); const f = frame(); move.push({t, s:last ? moved(last, f) : 0}); last = f; onStep?.((i + 1) / N); }
  // The longest busy stretch wins, so one jolt of the phone can't beat a swing.
  const val = k => Math.min(90, move[k]?.s || 0), peak = Math.max(...move.map((m, k) => val(k))), gap = v.duration / N; if (peak < 6) return Array.from({length:8}, (_, i) => v.duration * (i + .5) / 8);   // nothing stood out, so spread them over the whole video
  const busy = k => val(k) > Math.max(5, peak * .12); let a = 0, b = 0, best = 0; for (let k = 0; k < N; k++) if (busy(k)) { const from = k; let q = 0, end = k; while (k < N && (busy(k) || busy(k + 1))) { q += val(k); if (busy(k)) end = k; k++; } if (q > best) { best = q; a = from; b = end; } }
  const t0 = Math.max(0, move[a].t - gap * 1.6), t1 = Math.min(v.duration, move[b].t + gap * .3);
  return Array.from({length:8}, (_, i) => t0 + (t1 - t0) * i / 7);
};
Swing.sheet = (cans, cols) => { const w = cans[0].width, h = cans[0].height, c = document.createElement('canvas'); c.width = w * cols; c.height = h * Math.ceil(cans.length / cols); const g = c.getContext('2d'); cans.forEach((x, i) => g.drawImage(x, (i % cols) * w, Math.floor(i / cols) * h)); return c; };
Swing.blob = (c, q = .85) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
window.Swing = Swing;
})();
