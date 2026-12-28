// Ball tracers for swing videos. It looks for a small dot that moves smoothly against the sky, and the player taps the ball where it can't be seen.
// Everything runs on the phone. A line is only ever drawn through spots the app saw or the player tapped.
(() => {
const Tracer = {}, STEP = 1 / 30, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const size = v => { const W = Math.min(720, v.videoWidth); return [W, Math.round(W * v.videoHeight / v.videoWidth)]; };
// One frame as softened gray bytes.
const reader = v => { const [W, H] = size(v), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', {willReadFrequently:true}), a = new Uint8Array(W * H); return {W, H, async at(t) { await Swing.seek(v, t); g.drawImage(v, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, o = new Uint8Array(W * H); for (let i = 0, k = 0; i < a.length; i++, k += 4) a[i] = (d[k] * 77 + d[k + 1] * 151 + d[k + 2] * 28) >> 8; for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) o[i] = (a[i - W - 1] + a[i - W + 1] + a[i + W - 1] + a[i + W + 1] + 2 * (a[i - 1] + a[i + 1] + a[i - W] + a[i + W]) + 4 * a[i]) >> 4; return o; }}; };
const half = (a, W, H, k) => { const w = Math.floor(W / k), h = Math.floor(H / k), o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let q = 0; for (let j = 0; j < k; j += 2) for (let i = 0; i < k; i += 2) q += a[(y * k + j) * W + x * k + i]; o[y * w + x] = q / (Math.ceil(k / 2) ** 2); } return {a:o, w, h}; };
// How far frame b has slid against frame a, since a hand-held phone never sits still. Returns [dx, dy, average difference left].
const slide = (a, b, w, h, c, R, st) => { let low = 1e15, bx = c[0], by = c[1], n = 1; const m = R + Math.max(Math.abs(c[0]), Math.abs(c[1])) + 2; for (let dy = c[1] - R; dy <= c[1] + R; dy++) for (let dx = c[0] - R; dx <= c[0] + R; dx++) { let q = 0, k = 0; for (let y = m; y < h - m; y += st) for (let x = m; x < w - m; x += st) { const e = a[y * w + x] - b[(y + dy) * w + x + dx]; q += Math.min(30, e < 0 ? -e : e); k++; } if (q < low) { low = q; bx = dx; by = dy; n = k; } } return [bx, by, low / Math.max(1, n)]; };
const align = (A, b, W, H) => { const B = half(b, W, H, 8); let s = slide(A.s.a, B.a, B.w, B.h, [0, 0], 6, 1); s = slide(A.f, b, W, H, [s[0] * 8, s[1] * 8], 6, 13); return slide(A.f, b, W, H, s, 2, 7); };
const box = (src, W, H, r, f) => { const t = new Uint8Array(W * H), o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = src[y * W + x]; for (let i = Math.max(0, x - r); i <= Math.min(W - 1, x + r); i++) m = f(m, src[y * W + i]); t[y * W + x] = m; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = t[y * W + x]; for (let i = Math.max(0, y - r); i <= Math.min(H - 1, y + r); i++) m = f(m, t[i * W + x]); o[y * W + x] = m; } return o; };
const lo2 = (a, b) => a < b ? a : b, hi2 = (a, b) => a > b ? a : b, rest = () => new Promise(r => setTimeout(r));

// start: {t, x, y}, the ball at impact in frame units (width 1). Returns {pts:[[t, x, y]], cam:[[t, dx, dy]]}, all in units of the frame's width, steady against the picture at impact.
Tracer.track = async (v, start, onStep) => {
  const R = reader(v), {W, H} = R, f0 = await R.at(start.t), A = {f:f0, s:half(f0, W, H, 8)}, fr = [], cam = [[start.t, 0, 0]], N = Math.min(110, Math.floor((v.duration - .06 - start.t) / STEP));
  for (let i = 1; i <= N; i++) { const t = start.t + i * STEP, f = await R.at(t), s = align(A, f, W, H); if (s[2] > 17) break; fr.push({t, f, dx:s[0], dy:s[1]}); cam.push([t, s[0] / W, s[1] / W]); onStep?.(.75 * i / N); }   // the phone swung away or was put down
  const out = {pts:[], cam}; if (fr.length < 12) return out;
  // the still picture behind everything: the middle value of each spot over time
  const pick = Array.from({length:15}, (_, i) => fr[Math.round(i * (fr.length - 1) / 14)]), med = new Uint8Array(W * H), z = new Uint8Array(15), M = 44;
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) { let n = 0; for (const p of pick) { const xx = x + p.dx, yy = y + p.dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const val = p.f[yy * W + xx]; let k = n++; while (k > 0 && z[k - 1] > val) { z[k] = z[k - 1]; k--; } z[k] = val; } med[y * W + x] = n ? z[n >> 1] : 0; } if (y % 160 === 0) await rest(); }
  const lo = box(med, W, H, 2, lo2), hi = box(med, W, H, 2, hi2), a4 = box(med, W, H, 4, lo2), b4 = box(med, W, H, 4, hi2), rough = new Uint8Array(W * H); await rest();
  for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) { let q = 0; for (let j = -4; j <= 4; j += 4) for (let i = -4; i <= 4; i += 4) q += b4[(y + j) * W + x + i] - a4[(y + j) * W + x + i]; rough[y * W + x] = q / 9; }
  // small dots that weren't there before, in calm parts of the picture, away from the club and the golfer
  const by = [], seen = new Int32Array(W * H), stack = new Int32Array(W * H), cw = Math.ceil(W / 8); let id = 0;
  for (let q = 0; q < fr.length; q++) { const {f, dx, dy} = fr[q], on = (x, y) => { const val = f[(y + dy) * W + x + dx], i = y * W + x; return val < lo[i] - 5 || val > hi[i] + 5; }, dots = [], big = new Set();
    id++; const bottom = Math.min(H - M, Math.round(start.y * W) + 10);
    for (let y = M; y < bottom; y++) for (let x = M; x < W - M; x++) { const i = y * W + x; if (seen[i] === id || !on(x, y)) continue; let n = 0, top = 0, x0 = x, x1 = x, y0 = y, y1 = y; stack[top++] = i; seen[i] = id; const start0 = [];
      while (top) { const k = stack[--top], kx = k % W, ky = (k - kx) / W; n++; if (n % 6 === 1) start0.push(k); if (kx < x0) x0 = kx; if (kx > x1) x1 = kx; if (ky < y0) y0 = ky; if (ky > y1) y1 = ky; for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) { const nx = kx + l, ny = ky + j; if (nx < M || ny < M || nx >= W - M || ny >= bottom) continue; const m = ny * W + nx; if (seen[m] !== id && on(nx, ny)) { seen[m] = id; stack[top++] = m; } } }
      if (n > 150) for (const k of start0) { const gx = (k % W) >> 3, gy = Math.floor(k / W) >> 3; for (let j = -2; j <= 2; j++) for (let l = -2; l <= 2; l++) big.add((gy + j) * cw + gx + l); }
      else if (n >= 2 && n <= 90 && x1 - x0 < 14 && y1 - y0 < 14) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (rough[Math.round(cy) * W + Math.round(cx)] < 26) dots.push([cx, cy]); } }
    by.push(dots.filter(d => !big.has((Math.floor(d[1]) >> 3) * cw + (Math.floor(d[0]) >> 3)))); if (q % 8 === 0) { onStep?.(.8 + .2 * q / fr.length); await rest(); } }
  out.pts = link(by, [start.x * W, start.y * W]).map(p => [fr[p[0]].t, p[1] / W, p[2] / W]); return out;
};
const quad = (p, q, r) => { const [a, A] = p, [b, B] = q, [c, C] = r, d = (a - b) * (a - c) * (b - c); return [(c * (B - A) + b * (A - C) + a * (C - B)) / d, (c * c * (A - B) + b * b * (C - A) + a * a * (B - C)) / d, (b * c * (b - c) * A + c * a * (c - a) * B + a * b * (a - b) * C) / d]; }, ev = (k, t) => (k[0] * t + k[1]) * t + k[2];
// The ball is the longest chain of dots on one smooth path that keeps moving and slows as it gets farther away.
const link = (by, from) => {
  let s = 7; const rnd = n => { s = (s * 48271) % 2147483647; return s % n; }, n = by.length, near = (i, x, y, r) => { let best = null, d = r; for (const p of by[i]) { const e = Math.hypot(p[0] - x, p[1] - y); if (e < d) { d = e; best = p; } } return best; }; let top = [];
  for (let it = 0; it < 90000 && n > 10; it++) { const g = 3 + rnd(6), i = rnd(n - 2 * g), j = i + g, k = j + g; if (!by[i].length || !by[j].length || !by[k].length) continue; const a = by[i][rnd(by[i].length)], b = by[j][rnd(by[j].length)], c = by[k][rnd(by[k].length)], v1 = [(b[0] - a[0]) / g, (b[1] - a[1]) / g], v2 = [(c[0] - b[0]) / g, (c[1] - b[1]) / g], s1 = Math.hypot(...v1), s2 = Math.hypot(...v2);
    if (Math.hypot(c[0] - a[0], c[1] - a[1]) < 14 || Math.hypot(v2[0] - v1[0], v2[1] - v1[1]) > Math.max(1.5, s1 * .5) || s2 > s1 * 1.15 + .4) continue;
    const qx = quad([i, a[0]], [j, b[0]], [k, c[0]]), qy = quad([i, a[1]], [j, b[1]], [k, c[1]]), hit = []; for (let q = Math.max(0, i - 4); q < Math.min(n, k + 14); q++) { const m = near(q, ev(qx, q), ev(qy, q), 3); if (m) hit.push([q, ...m]); }
    const run = hit.length ? Math.hypot(hit.at(-1)[1] - hit[0][1], hit.at(-1)[2] - hit[0][2]) : 0; if (hit.length > top.length && run > 16 && hit.length >= .6 * (hit.at(-1)[0] - hit[0][0] + 1)) top = hit; }
  if (top.length < 7) return [];
  const grow = d => { let miss = 0, i = d > 0 ? top.at(-1)[0] : top[0][0]; while (miss < 7) { i += d; if (i < 0 || i >= n) break; const w = d > 0 ? top.slice(-12) : top.slice(0, 12), a = w[0], b = w[w.length >> 1], c = w.at(-1), far = Math.abs(i - (d > 0 ? c[0] : a[0])), m = near(i, ev(quad([a[0], a[1]], [b[0], b[1]], [c[0], c[1]]), i), ev(quad([a[0], a[2]], [b[0], b[2]], [c[0], c[2]]), i), 3 + far * .7 + (d < 0 ? 2 : 0)); if (m) { d > 0 ? top.push([i, ...m]) : top.unshift([i, ...m]); miss = 0; } else miss++; } }; grow(1); grow(-1);
  const A = top[0], Z = top.at(-1), far = p => Math.hypot(p[1] - from[0], p[2] - from[1]); if (Math.hypot(Z[1] - A[1], Z[2] - A[2]) < 32 || A[2] > from[1] - 60 || far(Z) < far(A) + 22) return [];   // too short, too low or going nowhere: a hand or a leaf, not the ball
  const h = top.length >> 1; return Math.hypot(top[0][1] - from[0], top[0][2] - from[1]) < Math.hypot(top[h][1] - from[0], top[h][2] - from[1]) + 4 ? top : [];   // it has to leave the ball's spot, not come toward it
};
// The drawn line: [t, x, y] close together. The first stretch, from the ball to the first spot seen, bends to meet the path and slows like a ball flying away.
Tracer.path = (start, pts) => {
  const P = [...pts].sort((a, b) => a[0] - b[0]).filter(p => p[0] > start.t + .01); if (!P.length) return [];
  const sm = P.length > 8 ? P.map((p, i) => { const w = P.slice(Math.max(0, i - 3), i + 4), m = k => w.reduce((s, q) => s + q[k], 0) / w.length, r = Math.min(i, P.length - 1 - i, 3); return r < 3 ? p : [p[0], m(1), m(2)]; }) : P, a = sm[0], b = sm[Math.min(sm.length - 1, sm.length > 8 ? 6 : 1)], S = [start.x, start.y], L = Math.hypot(a[1] - S[0], a[2] - S[1]) || 1e-6, dt = a[0] - start.t, out = [[start.t, ...S]];
  let dir = [a[1] - S[0], a[2] - S[1]].map(q => q / L), r = .35; if (b !== a) { const e = Math.hypot(b[1] - a[1], b[2] - a[2]); if (e > 1e-4) { const u = [(b[1] - a[1]) / e, (b[2] - a[2]) / e]; if (u[0] * dir[0] + u[1] * dir[1] > .2) dir = u; r = clamp(e / (b[0] - a[0]) * dt / L, .06, .9); } }
  const k = r / (1 - r), C = [a[1] - dir[0] * L * .55, a[2] - dir[1] * L * .55]; for (let i = 1; i <= 24; i++) { const u = i / 24, s = u * (1 + k) / (u + k), q = 1 - s; out.push([start.t + u * dt, q * q * S[0] + 2 * q * s * C[0] + s * s * a[1], q * q * S[1] + 2 * q * s * C[1] + s * s * a[2]]); }
  for (let i = 0; i < sm.length - 1; i++) { const p0 = sm[i - 1] || sm[i], p1 = sm[i], p2 = sm[i + 1], p3 = sm[i + 2] || p2, n = Math.max(1, Math.ceil(Math.hypot(p2[1] - p1[1], p2[2] - p1[2]) / .01)); for (let j = 1; j <= n; j++) { const u = j / n, f = m => .5 * (2 * p1[m] + (p2[m] - p0[m]) * u + (2 * p0[m] - 5 * p1[m] + 4 * p2[m] - p3[m]) * u * u + (3 * p1[m] - p0[m] - 3 * p2[m] + p3[m]) * u * u * u); out.push([p1[0] + (p2[0] - p1[0]) * u, f(1), f(2)]); } }
  return out;
};
Tracer.cam = (cam, t) => { if (!cam?.length) return [0, 0]; if (t <= cam[0][0]) return cam[0].slice(1); let i = cam.findIndex(c => c[0] >= t); if (i < 0) return cam.at(-1).slice(1); const a = cam[i - 1] || cam[i], b = cam[i], u = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 0; return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };
// Draws the line up to time t on a canvas whose width shows the whole frame.
Tracer.draw = (g, w, path, cam, t) => {
  const on = path.filter(p => p[0] <= t); if (on.length < 2) return; const next = path[on.length]; if (next) { const a = on.at(-1), u = (t - a[0]) / (next[0] - a[0]); on.push([t, a[1] + (next[1] - a[1]) * u, a[2] + (next[2] - a[2]) * u]); }
  const [dx, dy] = Tracer.cam(cam, t); g.save(); g.lineCap = g.lineJoin = 'round'; for (const [lw, col] of [[.021, 'rgba(255,90,40,.28)'], [.012, 'rgba(255,120,40,.75)'], [.005, '#fff6d8']]) { g.beginPath(); on.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((p[1] + dx) * w, (p[2] + dy) * w)); g.lineWidth = Math.max(1, lw * w); g.strokeStyle = col; g.stroke(); }
  const e = on.at(-1); g.beginPath(); g.arc((e[1] + dx) * w, (e[2] + dy) * w, Math.max(2, .008 * w), 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore();
};
Tracer.canSave = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
// Plays the swing once and records it with the line on top.
Tracer.film = async (v, path, cam, t0, t1, onStep) => {
  const c = document.createElement('canvas'), k = Math.min(1, 1080 / Math.min(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * k / 2) * 2; c.height = Math.round(v.videoHeight * k / 2) * 2; const g = c.getContext('2d'), type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(x => MediaRecorder.isTypeSupported(x)) || '', put = () => { g.drawImage(v, 0, 0, c.width, c.height); Tracer.draw(g, c.width, path, cam, v.currentTime); };
  await Swing.seek(v, t0); put(); const rec = new MediaRecorder(c.captureStream(30), {...(type ? {mimeType:type} : {}), videoBitsPerSecond:9e6}), bits = []; rec.ondataavailable = e => e.data.size && bits.push(e.data); const end = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = () => no(new Error('The recording stopped.')); }); rec.start(500); await v.play();
  await new Promise(ok => { const stop = performance.now() + (t1 - t0) * 1000 * 3 + 4000, tick = () => { put(); onStep?.(clamp((v.currentTime - t0) / (t1 - t0), 0, 1)); if (v.currentTime >= t1 || v.ended || performance.now() > stop) ok(); else requestAnimationFrame(tick); }; tick(); }); v.pause(); rec.stop(); await end; const m = (rec.mimeType || type || 'video/mp4').split(';')[0]; return new Blob(bits, {type:m});
};
window.Tracer = Tracer;
})();
