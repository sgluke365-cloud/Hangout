/* Campfire, pixel edition: the Otherwhere, painted pixel by pixel when the page loads.
   It is where the lives we didn't live quietly go on: small round islands adrift in calm, dark space, each with one
   warm light in its window.

   Three rules keep it quiet. One night palette (navy and dusk blue) for everything that rests; one warm light for
   everything that matters (the fire, the way home, windows, lanterns); and round, soft shapes, nothing sharp.

   Like the church, every piece is painted twice: its own colours, and the light it gives off. Two world units to an
   art pixel. */
window.PixelOther = (function () {
  'use strict';
  const P = window.PixelArt, { Buf, bake, ramp, mix, clamp, noise, fbm, hash, rng, canvas, clump, limb, under } = P, { Pair, tone, dim } = window.PixelChurch;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

  const R = {
    turf: ramp('#1c2850', '#263c60', '#33526c', '#456c74', '#628874', '#92a676', '#ccc488'),
    leaf: ramp('#141c46', '#1d2d58', '#294766', '#3b606e', '#5c8274', '#96a47c'),
    amber: ramp('#3a2a50', '#6c4850', '#ac7248', '#e0a04c', '#f8cc6c', '#ffeaa6'),
    earth: ramp('#141530', '#1e2044', '#2a2c56', '#3a3c6a', '#4e5080', '#6a6c98', '#8e90b2'),
    stone: ramp('#363a62', '#565b82', '#7e839f', '#a7a9bb', '#cccbd1', '#e8e4de'),
    wood: ramp('#241a36', '#3c2a42', '#5c4250', '#80605e', '#a88670', '#ccb090'),
    glow: ramp('#7a4a3a', '#b8713e', '#eaa04e', '#ffc878', '#ffe6b0', '#fff8e2')
  };
  const INK = [24, 24, 54];

  // ---------- the islands ----------
  // A round clod of earth with grass on top. o: rx, ry (art pixels), depth (how far the earth hangs), seed, wob (how
  // uneven the shore is), top(x, y, d) paints the ground: [colour, glow], light(x, y, d) says what light falls there
  function isle(o) {
    const { rx, ry, depth, seed } = o, m = 16, W = 2 * (rx + m), cx = rx + m, cy = ry + m, H = cy + ry + depth + 36, p = new Pair(W, H), L = new ImageData(W, H), ld = L.data;
    const E = a => 1 + (o.wob || 0) * (noise(Math.cos(a) * 1.7 + 9, Math.sin(a) * 1.7 + 9, seed) * 2 - 1);
    const foot = new Int16Array(W).fill(-1), top = new Uint8Array(W * H);
    const light = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const k = (y * W + x) * 4; ld[k] = clamp(c[0], 0, 1) * 255; ld[k + 1] = clamp(c[1], 0, 1) * 255; ld[k + 2] = clamp(c[2], 0, 1) * 255; ld[k + 3] = 255; };
    for (let y = 0; y < cy + ry + m; y++) for (let x = 0; x < W; x++) { const u = (x - cx + 0.5) / rx, v = (y - cy + 0.5) / ry; if (Math.hypot(u, v) / E(Math.atan2(v, u)) > 1) continue; top[y * W + x] = 1; if (y > foot[x]) foot[x] = y; }
    const x0 = foot.findIndex(v => v >= 0), x1 = W - 1 - [...foot].reverse().findIndex(v => v >= 0), mid = (x0 + x1) / 2, half = (x1 - x0) / 2, bowl = u => depth * Math.pow(Math.max(0, 1 - u * u), 0.62);
    // the earth underneath, like the bottom of a bowl: soft lumps, lighter near the grass
    const lumps = [], rl = rng(seed * 5); for (let i = 0; i < rx; i++) { const a = (rl() * 2 - 1) * half * 0.97; lumps.push([a, foot[clamp(Math.round(mid + a), x0, x1)] + rl() * 0.9 * bowl(a / half), 6 + rl() * 9]); }
    lumps.sort((a, b) => a[1] - b[1]);
    for (let x = x0; x <= x1; x++) {
      const u = (x - mid) / half, len = bowl(u) * (0.93 + (noise(u * 2.6 + 20, 3, seed) - 0.5) * 0.2 + Math.sin(x * 0.5) * 0.008) + 3, X = x - mid;
      for (let j = -2; j < len; j++) {
        const y = foot[x] + j, q = j / len; let k = 3.7 - q * 2.6 - u * 0.6 + (noise(x / 9 + 30, y / 7 + 30, seed) - 0.5) * 0.9, lump = 0;
        for (const [a, b, r] of lumps) { const dx = (X - a) / r, dy = (y - b) / (r * 0.78), d = dx * dx + dy * dy; if (d < 1) lump = -dx * 0.35 - dy * 0.8 - (d > 0.8 ? 0.5 : 0); }
        p.put(x, y, tone(R.earth, k + lump * 0.95), null); const near = 1 - q; light(x, y, add([0.52, 0.55, 0.86], [0.26, 0.17, 0.05], near * near));
      }
    }
    for (let y = 0; y < cy + ry + m; y++) for (let x = 0; x < W; x++) {
      if (!top[y * W + x]) continue;
      const u = x - cx + 0.5, v = y - cy + 0.5, d = Math.hypot(u / rx, v / ry) / E(Math.atan2(v / ry, u / rx)), [c, e] = o.top(u, v, d);
      p.put(x, y, c, e); light(x, y, o.light(u, v, d));
    }
    // turf folding softly over the edge, and a few trailing vines
    const rim = x => { x = clamp(x, x0, x1); return o.light(x - cx, foot[x] - cy, 1); };
    for (let x = x0; x <= x1; x++) { const n = 2 + Math.round(2.4 * Math.abs(Math.sin(x * 0.31 + seed)) + noise(x / 7 + 50, 1, seed) * 2.4); for (let j = 1; j <= n; j++) { p.put(x, foot[x] + j, tone(R.turf, 2.6 - j / n * 1.5 - (j === n ? 0.6 : 0)), null); light(x, foot[x] + j, rim(x)); } }
    const rv = rng(seed + 40); for (let i = 0; i < rx / 9; i++) {
      let x = Math.round(mid + (rv() * 1.7 - 0.85) * half); const n = 9 + Math.floor(rv() * 18), f = foot[x] + 3;
      for (let j = 0; j < n; j++) { if (rv() > 0.86) x += rv() > 0.5 ? 1 : -1; const k = 2.7 - j / n * 1.2; p.put(x, f + j, tone(R.leaf, k), null); light(x, f + j, rim(x)); if (j % 4 === 1) { const s = j % 8 === 1 ? 1 : -1; p.put(x + s, f + j, tone(R.leaf, k + 1), null); p.put(x + s, f + j + 1, tone(R.leaf, k), null); light(x + s, f + j, rim(x)); light(x + s, f + j + 1, rim(x)); } }
    }
    if (o.after) o.after(p, cx, cy);
    const lc = canvas(W, H); lc.getContext('2d').putImageData(L, 0, 0);
    return { sp: p.bake(cx, cy), light: lc };
  }
  // quiet grass: broad soft patches, and here and there a tuft
  function turf(x, y, seed, lift) {
    let k = 2.3 + lift + (fbm(x / 34 + 40, y / 22 + 40, seed) - 0.5) * 2.6 + (hash(Math.floor((x + 900) / 2), Math.floor((y + 900) / 2), seed) - 0.5) * 0.42;
    const by = Math.floor((y + 900) / 7), sx = x + 900 + Math.floor(hash(by, 3, seed) * 9), bx = Math.floor(sx / 9);
    if (hash(bx, by, seed + 2) > 0.8) { const ix = Math.floor(sx) % 9, iy = Math.floor(y + 900) % 7; if (iy > 1 && iy < 6 && (ix === 3 || (ix === 5 && iy > 2) || (ix === 1 && iy > 3))) k += 1; }
    return tone(R.turf, k);
  }
  // a rounded stone set in the ground
  function pebble(p, X, Y, rx, ry, seed, lift = 0) {
    for (let y = -ry; y <= ry + 1; y++) for (let x = -rx; x <= rx; x++) {
      const q = Math.hypot(x / (rx + 0.45), y / (ry + 0.45)); if (q <= 1) p.put(X + x, Y + y, tone(R.stone, 2.7 + lift - y / ry * 0.7 - x / rx * 0.3 + (hash(x >> 1, y, seed) - 0.5) * 0.5 - (q > 0.82 ? 0.5 : 0)), null);
      else if (Math.hypot(x / (rx + 0.45), (y - 1) / (ry + 0.45)) <= 1) p.put(X + x, Y + y, R.turf[0], null);
    }
  }
  function flowers(p, cx, cy, n, seed, at) { const r = rng(seed); for (let i = 0; i < n; i++) { const q = at(r); if (!q) continue; const X = Math.round(cx + q[0]), Y = Math.round(cy + q[1]), c = [236, 232, 214]; if (!p.b.has(X, Y)) continue; p.put(X, Y, c, dim(c, 0.35)); if (r() > 0.6) { p.put(X + 1, Y, c, dim(c, 0.2)); p.put(X, Y - 1, c, dim(c, 0.2)); } p.b.put(X, Y + 1, R.turf[4]); } }
  // stepping stones across the grass from one spot to another
  function path(p, cx, cy, ax, ay, bx, by, seed) { const n = Math.max(1, Math.round(Math.hypot(bx - ax, (by - ay) * 1.3) / 11)), r = rng(seed); for (let i = 0; i <= n; i++) { const k = i / n; pebble(p, Math.round(cx + ax + (bx - ax) * k + (i & 1 ? 1.5 : -1.5)), Math.round(cy + ay + (by - ay) * k + (r() - 0.5) * 2), 4 + (i % 3 === 0 ? 1 : 0), 2, i + seed, -0.5); } }

  const POND = { rx: 92, ry: 60 };
  const pondAt = (x, y, q = POND) => { const u = x / q.rx, v = y / q.ry, r = Math.hypot(u, v) || 1e-6; return r * (1 + (noise(u / r * 1.6 + 20, v / r * 1.6 + 20, 5) - 0.5) * 0.09); };

  function mainIsle(L) {                     // L: gate [x, y], doors: where the stepping stones leave from, in art pixels from the middle
    return isle({
      rx: 169, ry: 118, depth: 84, seed: 5, wob: 0.03,
      top(x, y, d) { const pd = pondAt(x, y); if (pd < 1) return [[18, 22, 56], null]; return [turf(x, y, 21, 0.4 + Math.exp(-(pd - 1) * 5) * 0.8 - smooth(0.7, 1, d) * 0.7), null]; },
      light(x, y, d) { const pd = pondAt(x, y), fire = Math.exp(-Math.max(0, pd - 0.8) * 1.75), g = Math.pow(clamp(1 - Math.hypot(x - L.gate[0], (y - L.gate[1] - 6) * 1.4) / 74, 0, 1), 1.4); return add(add([0.56, 0.61, 0.92], [0.86, 0.48, 0.04], fire), [0.66, 0.38, 0.04], g); },
      after(p, cx, cy) {
        const [gx, gy] = L.gate, r = rng(8);
        for (const [dx, dy] of L.doors) { const a = Math.atan2(dy / POND.ry, dx / POND.rx); path(p, cx, cy, Math.cos(a) * POND.rx * 1.16, Math.sin(a) * POND.ry * 1.16, dx, dy, Math.round(dx + 300)); }
        path(p, cx, cy, gx, gy + 9, gx, -POND.ry * 1.1, 3);
        // round stones set all along the water
        for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283 + r() * 0.03, u = Math.cos(a), v = Math.sin(a), q = 1.04 / pondAt(u * POND.rx, v * POND.ry), big = r(); pebble(p, Math.round(cx + u * POND.rx * q), Math.round(cy + v * POND.ry * q), 3 + Math.round(big * 2), 2 + (big > 0.6 ? 1 : 0), i, 0.2); }
        flowers(p, cx, cy, 46, 14, r => { const a = r() * 6.283, d = Math.sqrt(0.45 + r() * 0.45), x = Math.cos(a) * 160 * d, y = Math.sin(a) * 110 * d; return pondAt(x, y) < 1.2 || Math.hypot(x - gx, (y - gy) * 2) < 34 ? null : [x, y]; });
      }
    });
  }
  // the two smaller islands. warm: where their light is, [x, y, how far it reaches]
  function smallIsle(o) {
    return isle({
      rx: o.rx, ry: o.ry, depth: o.depth, seed: o.seed, wob: 0.045,
      top(x, y, d) { const leaf = o.leaves && hash(x >> 1, y, 52) > 0.986; return [leaf ? R.amber[3 + (x & 1)] : turf(x, y, o.seed + 2, 0.55 - smooth(0.6, 1, d) * 0.8), null]; },
      light(x, y) { let c = [0.58, 0.63, 0.92]; for (const [a, b, r] of o.warm) c = add(c, [0.86, 0.48, 0.04], Math.pow(clamp(1 - Math.hypot(x - a, (y - b) * 1.4) / r, 0, 1), 1.3)); return c; },
      after(p, cx, cy) { for (const [a, b, c, d] of o.paths || []) path(p, cx, cy, a, b, c, d, o.seed); flowers(p, cx, cy, 16, o.seed + 7, r => { const a = r() * 6.283, d = Math.sqrt(r()) * 0.86; return [Math.cos(a) * o.rx * d, Math.sin(a) * o.ry * d]; }); }
    });
  }

  // ---- the pond: still, dark water with a slow galaxy asleep in it, warm in the middle where the fire falls ----
  function galaxy(q) {
    const w = q.rx * 2 + 14, h = q.ry * 2 + 10, cv = canvas(w, h), g = cv.getContext('2d'), im = g.createImageData(w, h), d = im.data, px = [], NA = 1024, NR = 72;
    const C = ramp('#0e1438', '#131b46', '#1a2656', '#243568', '#334a7e', '#4c6694', '#7288ae', '#a4b0c4'), Y = ramp('#3a3a68', '#6e5668', '#b07c62', '#e4aa6c', '#ffd592', '#fff0c8');
    const tex = new Uint8Array(NA * NR * 3);
    for (let r = 0; r < NR; r++) for (let a = 0; a < NA; a++) {
      const rr = (r + 0.5) / NR, th = a / NA * Math.PI * 2, X = Math.cos(th), Z = Math.sin(th), arm = Math.pow(0.5 + 0.5 * Math.cos(2 * th - Math.log(rr + 0.09) * 4.6), 1.7);
      const v = 0.1 + arm * 0.5 * (1 - rr * 0.62) * smooth(1, 0.7, rr) + (noise(X * 2.2 + 8 + rr * 2, Z * 2.2 + 8 + rr * 9, 61) - 0.5) * 0.24;
      const core = Math.pow(clamp(1 - rr / 0.4, 0, 1), 1.35), c = core > 0.14 + arm * 0.06 ? tone(Y, core * 5.6 + arm * 0.7) : tone(C, v * 8.4), k = (r * NA + a) * 3; tex[k] = c[0]; tex[k + 1] = c[1]; tex[k + 2] = c[2];
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x - w / 2 + 0.5, v = y - h / 2 + 0.5, k = pondAt(u, v, q); if (k >= 1) continue; const i = (y * w + x) * 4; d[i + 3] = 255; px.push(i, Math.floor((Math.atan2(v / q.ry, u / q.rx) / (Math.PI * 2) + 1) * NA) % NA, Math.min(NR - 1, Math.floor(k * NR))); }
    const N = Int32Array.from(px), r = rng(31), stars = Array.from({ length: 46 }, () => ({ a: r() * 6.283, r: 0.34 + Math.sqrt(r()) * 0.6, p: r() * 6.283 }));
    return {
      cv, w, h, at: -1,
      draw(step) {
        if (step === this.at) return cv; this.at = step;
        for (let i = 0; i < N.length; i += 3) { const k = N[i], t = (N[i + 2] * NA + ((N[i + 1] - step * 2) & (NA - 1))) * 3; d[k] = tex[t]; d[k + 1] = tex[t + 1]; d[k + 2] = tex[t + 2]; }
        for (const s of stars) { const a = s.a + step * 2 / NA * Math.PI * 2, x = Math.floor(w / 2 + Math.cos(a) * s.r * q.rx), y = Math.floor(h / 2 + Math.sin(a) * s.r * q.ry), k = (y * w + x) * 4, tw = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(step * 0.21 + s.p * 7)); if (!d[k + 3]) continue; d[k] += (240 - d[k]) * tw; d[k + 1] += (238 - d[k + 1]) * tw; d[k + 2] += (226 - d[k + 2]) * tw; }
        g.putImageData(im, 0, 0); return cv;
      }
    };
  }
  // stones round the middle of the pond, and two ordinary logs that happen to hang in the air
  function well() { const p = new Pair(56, 40); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + 0.3; pebble(p, Math.round(28 + Math.cos(a) * 20), Math.round(18 + Math.sin(a) * 13), 4, 2 + (i & 1), i, 0.4); } for (let y = 0; y < 40; y++) for (let x = 0; x < 56; x++) if (p.b.has(x, y)) p.glow(x, y, [58, 34, 12]); return p.bake(28, 18); }
  function logs() {
    const p = new Pair(40, 20);
    for (const s of [1, -1]) for (let i = -13; i <= 13; i++) for (let j = 0; j < 5; j++) { if (Math.abs(i) === 13 && (j === 0 || j === 4)) continue; const end = Math.abs(i) > 11; p.put(20 + i, Math.round(7 + i * 0.16 * s) + j + (s > 0 ? 0 : 1), end ? R.wood[4] : tone(R.wood, 3.4 - j * 0.45 + (hash(i >> 2, j, s + 3) - 0.5) * 0.7), j > 2 ? [150, 84, 30] : j === 2 ? [60, 32, 12] : null); }
    return p.outline(R.wood[0]).bake(20, 10);
  }

  // ---- the seven crystals: small rounded moonstones, each with only a breath of its stone's colour ----
  function moonstone(rgb, seed) {
    const p = new Pair(24, 30), cx = 12, base = 25, tint = mix([206, 206, 226], rgb, 0.42), C = [dim(tint, 0.34), dim(tint, 0.52), dim(tint, 0.72), dim(tint, 0.9), mix(tint, [255, 255, 255], 0.35), mix(tint, [255, 255, 255], 0.7)];
    const one = (x0, h, w, lift) => { for (let j = 0; j < h; j++) { const t = h - j - 0.5, hw = t < w * 1.15 ? w * Math.sqrt(clamp(t / (w * 1.15), 0, 1)) : w; for (let i = -Math.ceil(hw); i <= Math.ceil(hw); i++) { if (Math.abs(i) > hw) continue; const k = 3.1 - i / w * 1.2 + lift + (t < w ? 0.5 : 0) - (j < 2 ? 0.6 : 0); p.put(x0 + i, base - j, tone(C, k), dim(tone(C, k), 0.34 + 0.2 * j / h)); } } };
    one(cx + (seed & 1 ? 5 : -5), 8, 2.6, -0.5); one(cx, 18, 3.9, 0); return p.outline(INK).bake(cx, base);
  }

  // ---- the way home: a round stone doorway, and through it the campsite in its evening light ----
  function gate() {
    const W = 74, H = 74, p = new Pair(W, H), cx = 37, cy = 36, rx = 19, ry = 22, sky = ramp('#e8925c', '#f6ae68', '#ffc87c', '#ffdf9e', '#fff0c4');
    const tree = (x, y, tx, h, w) => { const k = (y - (10 - h)) / h; return k >= 0 && k <= 1 && Math.abs(x - tx) <= Math.max(0.4, w * (0.25 + 0.75 * ((k * 3) % 1)) * (0.35 + 0.65 * k)); };
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const q = Math.hypot(x / rx, y / ry); if (q > 1) continue; let c = tone(sky, 0.6 + (y + ry) / ry * 2.2 + (hash(x >> 1, y >> 1, 3) - 0.5) * 0.3);
      if (y > 9) c = mix([150, 98, 58], [196, 134, 70], clamp((y - 9) / 10, 0, 1));                                  // the clearing
      if (tree(x, y, -13, 21, 6) || tree(x, y, 12, 24, 6.4) || tree(x, y, 17, 16, 5) || tree(x, y, -18, 15, 5)) c = [126, 82, 74]; else if (tree(x, y, -6, 13, 4) || tree(x, y, 6, 12, 4)) c = [186, 122, 82];
      const f = Math.hypot(x / 3.2, (y - 9) / 5.4); if (f < 1) c = f < 0.5 ? [255, 250, 226] : [255, 214, 120]; else if (y === 14 && Math.abs(x) < 5) c = [112, 66, 46];
      p.put(cx + x, cy + y, dim(c, 0.25), dim(c, 0.9 - 0.16 * q));
    }
    // the ring, stone by stone
    for (let y = -30; y <= 30; y++) for (let x = -28; x <= 28; x++) {
      const q = Math.hypot(x / rx, y / ry), w = Math.hypot(x / (rx + 7), y / (ry + 7)); if (q <= 1 || w > 1) continue; const a = Math.atan2(y / ry, x / rx), n = 15, f = ((a / 6.2832 * n) % 1 + 1) % 1, i = Math.floor(a / 6.2832 * n + n), joint = f < 0.09;
      const k = joint ? 0.9 : 2.8 + (hash(i, 1, 4) - 0.5) * 0.9 - x / 30 * 0.4 - y / 30 * 0.7 - (w > 0.94 ? 0.9 : 0) + (noise(x / 3 + 40, y / 3 + 40, 6) - 0.5) * 0.7; p.put(cx + x, cy + y, tone(R.stone, k), q < 1.12 ? [150, 92, 40] : q < 1.22 ? [56, 34, 16] : null);
    }
    for (const s of [-1, 1]) for (let j = 0; j < 7; j++) for (let i = 0; i < 11 - (j > 4 ? 2 : 0); i++) p.put(cx + s * (12 + i) - (s < 0 ? 1 : 0), cy + 29 - j, tone(R.stone, 2.5 - i * 0.08 + (j === 6 || (j === 4 && i > 8) ? 1 : 0) - (j === 0 ? 1 : 0)), i < 4 ? [50, 30, 12] : null);
    p.outline(INK);
    // ivy over one shoulder
    const r = rng(12); for (let i = 0; i < 46; i++) { const a = -2.9 + Math.pow(r(), 1.3) * 1.35, q = 1.02 + r() * 0.2, x = Math.round(cx + Math.cos(a) * (rx + 4) * q), y = Math.round(cy + Math.sin(a) * (ry + 4) * q); for (const [i2, j, k] of [[0, 1, 1.4], [1, 1, 1.8], [0, 0, 3.2], [1, 0, 4], [0, -1, 4.2]]) p.put(x + i2, y + j, tone(R.leaf, k + r() * 0.5), null); }
    return p.bake(cx, cy + 27);
  }

  // ---- stepping stones in the air ----
  // pts: a bent line in art pixels. Round flat stones, a stride apart, left foot and right foot
  function steps(pts) {
    const at = [], out = []; for (let i = 0; i <= 80; i++) { const n = pts.length - 1, f = i / 80 * n, k = Math.min(n - 1, Math.floor(f)), t = f - k, q = j => pts[clamp(j, 0, n)], [a, b, c, d] = [q(k - 1), q(k), q(k + 1), q(k + 2)], cr = z => 0.5 * (2 * b[z] + (c[z] - a[z]) * t + (2 * a[z] - 5 * b[z] + 4 * c[z] - d[z]) * t * t + (3 * b[z] - a[z] - 3 * c[z] + d[z]) * t * t * t); at.push([cr(0), cr(1)]); }
    let acc = 9, n = 0;
    for (let i = 1; i < at.length; i++) {
      const [x0, y0] = at[i - 1], [x1, y1] = at[i]; acc += Math.hypot(x1 - x0, (y1 - y0) * 1.3); if (acc < 14.5) continue; acc = 0; n++;
      const p = new Pair(28, 20), rx = 8 + (n % 3 === 0 ? 1 : 0), ry = 4; pebble(p, 14, 7, rx, ry, n, 0.9);
      for (let x = -rx; x <= rx; x++) { const f = Math.sqrt(Math.max(0, 1 - (x / (rx + 0.4)) ** 2)), y = 7 + Math.round(ry * f), h = Math.round(1 + f * 2.2); for (let j = 1; j <= h; j++) p.put(14 + x, y + j, tone(R.earth, 4 - j * 0.7 - x / rx * 0.5), null); }
      const l = Math.hypot(x1 - x0, y1 - y0) || 1, s = n & 1 ? 2.8 : -2.8; out.push({ sp: p.bake(14, 7), x: (x1 - (y1 - y0) / l * s) * 2, y: (y1 + (x1 - x0) / l * s * 0.7) * 2 });
    }
    return out;
  }

  // ---- trees ----
  // round, full crowns. The warm rim is on their right; mirror() turns it to face the fire from the other side
  function roundTree(seed, s) {
    const r = rng(seed), W = Math.round(66 * s) + 10, H = Math.round(78 * s) + 8, b = new Buf(W, H), cx = Math.round(W / 2), base = H - 5;
    limb(b, cx, base, cx + 1, base - 30 * s, 7 * s, 4 * s, R.wood); for (const k of [-1, 1]) limb(b, cx, base - 3, cx + k * 6 * s, base, 3 * s, 1.4, R.wood); limb(b, cx, base - 22 * s, cx - 11 * s, base - 37 * s, 3 * s, 1.5, R.wood); limb(b, cx, base - 20 * s, cx + 12 * s, base - 35 * s, 3 * s, 1.5, R.wood);
    [[0, -59, 17, 13], [-14, -48, 15, 12], [15, -47, 15, 12], [-3, -45, 18, 13], [8, -56, 13, 10], [-20, -37, 10, 7], [21, -36, 10, 7], [0, -35, 15, 8]].forEach(([x, y, rx, ry], i) => { const X = cx + (x + r() * 3 - 1.5) * s, Y = base + y * s; if (i) under(b, X - 1, Y + 5 * s, rx * s, ry * s * 0.7, R.leaf[0], seed + i); clump(b, X, Y, rx * s, ry * s, R.leaf, seed + i * 5, { jag: 0.09 }); });
    return bake(b.rim(3, 0.62, 0.02), cx, base);
  }
  function bush(seed, s) { const b = new Buf(40, 28), cx = 20, base = 24; [[-8, -5, 8, 6], [8, -6, 8, 6], [0, -10, 10, 8]].forEach(([x, y, rx, ry], i) => { if (i) under(b, cx + x * s - 1, base + y * s + 3, rx * s, ry * s, R.leaf[0], seed + i); clump(b, cx + x * s, base + y * s, rx * s, ry * s, R.leaf, seed + i * 3, { jag: 0.1 }); }); return bake(b.rim(3, 0.5, 0.02), cx, base); }
  function mirror(sp) { const o = Object.assign({}, sp, { ax: sp.w - 1 - sp.ax }); for (const k of ['a', 's', 'm']) { const c = canvas(sp.w, sp.h), g = c.getContext('2d'); g.translate(sp.w, 0); g.scale(-1, 1); g.drawImage(sp[k], 0, 0); o[k] = c; } return o; }
  function lantern(b, gl, x, y) { b.rect(x - 1, y, 3, 1, R.wood[1]); b.rect(x - 2, y + 1, 5, 5, R.wood[1]); b.rect(x - 1, y + 6, 3, 1, R.wood[1]); b.rect(x - 1, y + 2, 3, 3, [0, 0, 0]); gl.rect(x - 1, y + 2, 3, 3, [255, 190, 96]); gl.put(x, y + 3, [255, 244, 206]); }
  // the old tree: the only gold one, with lanterns in it
  function oldTree(seed, lamps) {
    const r = rng(seed), W = 128, H = 124, b = new Buf(W, H), gl = new Buf(W, H), cx = 62, base = H - 5;
    limb(b, cx - 2, base, cx + 3, base - 46, 12, 7, R.wood); for (const k of [-1, 1]) limb(b, cx - 1, base - 6, cx + k * 12, base, 5, 2, R.wood);
    for (const [x, y, w] of [[-34, -66, 4.4], [-14, -80, 4], [14, -82, 4], [38, -66, 4.4]]) limb(b, cx + 2, base - 42, cx + x, base + y, w, 1.6, R.wood);
    [[-2, -98, 24, 16], [-24, -86, 21, 15], [24, -87, 22, 15], [-41, -70, 16, 12], [43, -71, 16, 12], [0, -80, 27, 15], [-22, -68, 18, 10], [22, -68, 19, 10]].forEach(([x, y, rx, ry], i) => { const X = cx + x + r() * 3, Y = base + y; if (i) under(b, X - 1, Y + 6, rx, ry * 0.7, R.amber[0], seed + i); clump(b, X, Y, rx, ry, R.amber, seed + i * 5, { jag: 0.1 }); });
    b.rim(3, 0.5, 0.03); const lights = [];
    for (let i = 0; i < lamps; i++) { const x = Math.round(cx - 40 + 82 * i / (lamps - 1)), y0 = base - 62 + Math.round(Math.abs(i - (lamps - 1) / 2) * -1.5), n = 7 + ((i * 5) % 3) * 6; for (let j = 0; j < n; j++) b.put(x, y0 + j, R.wood[1]); lantern(b, gl, x, y0 + n); lights.push([x - cx, y0 + n + 3 - base]); }
    return Object.assign(bake(b, cx, base, gl), { lights });
  }
  // a lantern on a short post
  function lampPost() { const b = new Buf(18, 34), gl = new Buf(18, 34), cx = 6, base = 30; limb(b, cx, base, cx, base - 22, 2.4, 2, R.wood); b.rect(cx, base - 23, 7, 2, R.wood[3]); lantern(b, gl, cx + 6, base - 20); b.outline(INK); return Object.assign(bake(b, cx, base, gl), { lights: [[6, -17]] }); }

  // ---- the little house ----
  function house() {
    const p = new Pair(92, 92), cx = 44, base = 84, RF = ramp('#2e2448', '#47365a', '#66506e', '#8a6e80', '#b09490'), PL = ramp('#46456c', '#625f86', '#837d9c', '#a69cac', '#c8bab8');
    for (let y = -30; y < 0; y++) for (let x = -25; x < 25; x++) p.put(cx + x, base + y, x < -23 || x > 22 ? tone(R.wood, 2.4) : tone(PL, 2.9 - x / 50 - (y < -25 ? 1.1 : 0) + (noise(x / 5 + 40, y / 4 + 40, 3) - 0.5) * 0.7 - (y > -3 ? 0.8 : 0)), null);
    // chimney, then a deep soft roof that comes down like a hat
    for (let y = -68; y < -46; y++) for (let x = 11; x < 19; x++) p.put(cx + x, base + y, tone(R.stone, y < -65 ? 3.2 : 1.9 + (hash((x + (y >> 2 & 1) * 2) >> 2, y >> 2, 5) - 0.5)), null);
    for (let y = -62; y <= -23; y++) {
      const k = (y + 62) / 39, hw = Math.round(9 + 25 * Math.pow(k, 0.72) + (k > 0.88 ? 1 : 0)), row = Math.floor((y + 62) / 5), iy = (y + 62) % 5, sh = x => x + 60 + (row & 1) * 3;
      for (let x = -hw; x <= hw; x++) { if (k < 0.06 && Math.abs(x) > hw - 3) continue; let q = 2.6 - x / hw * 0.6 - k * 0.3 + (hash(Math.floor(sh(x) / 6), row, 7) - 0.5) * 0.8 - (iy === 4 ? 0.9 : iy === 0 ? -0.35 : 0) - (sh(x) % 6 === 0 && iy > 1 ? 0.6 : 0); if (y > -25) q = 1; p.put(cx + x, base + y, tone(RF, q), null); }
    }
    const pane = (x, y, w, h, round) => { for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) { if (round && Math.hypot((i - (w - 1) / 2) / (w / 2 + 0.7), (j - (h - 1) / 2) / (h / 2 + 0.7)) > 1.06) continue; const out = round ? Math.hypot((i - (w - 1) / 2) / (w / 2), (j - (h - 1) / 2) / (h / 2)) > 1 : i < 0 || j < 0 || i === w || j === h; if (out || i === (w >> 1) || j === (h >> 1)) p.put(cx + x + i, base + y + j, R.wood[out ? 3 : 2], [70, 42, 18]); else { const c = tone(R.glow, 3.6 - j / h * 0.9 + (i < w / 2 ? 0.4 : 0)); p.put(cx + x + i, base + y + j, dim(c, 0.25), c); } } };
    pane(5, -19, 13, 10); pane(-4, -45, 9, 9, true);
    for (let y = -20; y < 0; y++) for (let x = -19; x <= -6; x++) { if (y < -14 && Math.hypot((x + 12.5) / 7, (y + 14) / 6.5) > 1) continue; p.put(cx + x, base + y, x === -19 || x === -6 ? R.wood[1] : tone(R.wood, 3 + (x % 3 === 0 ? -0.9 : 0)), null); }
    for (let y = -15; y < -10; y++) for (let x = -15; x <= -11; x++) if (Math.hypot(x + 13, y + 13) < 2.6) p.put(cx + x, base + y, dim(R.glow[3], 0.25), R.glow[3]); p.put(cx - 8, base - 8, R.glow[3]);
    for (let x = 4; x <= 18; x++) { p.put(cx + x, base - 7, R.wood[3]); p.put(cx + x, base - 6, R.wood[2]); if (x % 3) { p.put(cx + x, base - 8, tone(R.leaf, 3 + (x & 1))); if (x % 4 === 1) p.put(cx + x, base - 9, [232, 214, 206]); } }
    for (let y = -1; y < 4; y++) for (let x = -20; x <= -5; x++) p.put(cx + x, base + y, tone(R.stone, y < 1 ? 3.2 : 1.6), y < 1 ? [40, 24, 10] : null);
    return Object.assign(p.outline(INK).bake(cx, base), { smoke: [15, -70], lights: [[11, -14], [0, -40], [-13, -13]] });
  }
  // a rug with two cushions, and a telescope pointing at the sky
  function rug() {
    const p = new Pair(66, 34), A = ramp('#3a3560', '#5a4a70', '#7e6480', '#a68890'), B = ramp('#584a68', '#8a7078', '#bc9c8c', '#dcc4a6');
    for (let y = -11; y <= 11; y++) for (let x = -31; x <= 31; x++) { const u = x - y * 0.35, q = Math.max(Math.abs(u) / 26, Math.abs(y) / 11); if (q > 1) continue; const st = (Math.floor((u + 60) / 6) & 1) + (Math.floor((y + 60) / 4) & 1); p.put(33 + x, 15 + y, q > 0.93 ? B[2] : tone(st === 2 ? B : A, st === 1 ? 1.8 : st === 2 ? 1.6 : 1.2), null); }
    const cushion = (cx, cy, C) => { for (let y = -5; y <= 5; y++) for (let x = -9; x <= 9; x++) { const q = Math.pow(Math.abs(x) / 9, 2.6) + Math.pow(Math.abs(y) / 5, 2.6); if (q > 1) continue; p.put(cx + x, cy + y, tone(C, 2.5 - y / 5 * 1.1 - x / 9 * 0.3 - (q > 0.8 ? 0.6 : 0)), null); } };
    cushion(21, 10, ramp('#3c3050', '#70505c', '#a87868', '#d2a47c', '#ecca9c')); cushion(43, 11, ramp('#26305a', '#3c4c78', '#5c7096', '#8698b4', '#b8c2d0')); return p.bake(33, 15);
  }
  function telescope() { const p = new Pair(44, 48); for (const [x0, y0, x1, y1] of [[20, 24, 11, 44], [21, 24, 22, 45], [22, 24, 32, 43]]) for (let i = 0; i <= 24; i++) p.b.rect(Math.round(x0 + (x1 - x0) * i / 24), Math.round(y0 + (y1 - y0) * i / 24), 2, 1, R.wood[2]); for (let i = -15; i <= 15; i += 0.5) for (let j = -3; j <= 3; j += 0.5) { if (Math.abs(j) > (i > 4 ? 3 : 2)) continue; const ring = i > 12 || Math.abs(i - 4) < 0.6 || i < -13; p.put(Math.round(21 + i * 0.82 + j * 0.57), Math.round(20 - i * 0.57 + j * 0.82), tone(ring ? R.wood : R.stone, (ring ? 4 : 2.6) - j * 0.45), null); } return p.outline(INK).bake(21, 44); }

  // ---------- the sky ----------
  const SKY = { w: 1180, h: 900, hz: 470 };                      // hz: about where the clouds begin
  const lean = (X, Y) => Math.exp(-Math.pow((Y + 225 + X * 0.24) / 105, 2));
  function skyPaint() {
    const { w, h, hz } = SKY, cv = canvas(w, h), g = cv.getContext('2d'), im = g.createImageData(w, h), d = im.data;
    const S = [[-470, [9, 12, 36]], [-300, [12, 17, 47]], [-180, [18, 24, 62]], [-90, [28, 34, 80]], [-20, [44, 46, 98]], [40, [58, 56, 110]], [130, [38, 42, 92]], [430, [22, 26, 66]]];
    const at = y => { let i = 0; while (i < S.length - 2 && y > S[i + 1][0]) i++; return mix(S[i][1], S[i + 1][1], clamp((y - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1)); };
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) {
      // the night, and one soft band of starlight leaning across it
      const X = x - w / 2, Y = y - hz, c = add(at(Y + (hash(x >> 1, y >> 1, 7) - 0.5) * 10), [30, 34, 62], lean(X, Y) * (0.35 + smooth(0.36, 0.8, fbm(x / 120, y / 78, 81)) * 0.9));
      d[k] = Math.round(c[0] / 4) * 4; d[k + 1] = Math.round(c[1] / 4) * 4; d[k + 2] = Math.round(c[2] / 4) * 4; d[k + 3] = 255;
    }
    const r = rng(9), dot = (x, y, c, a) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h) return; const k = (y * w + x) * 4; d[k] += (c[0] - d[k]) * a; d[k + 1] += (c[1] - d[k + 1]) * a; d[k + 2] += (c[2] - d[k + 2]) * a; };
    for (let i = 0; i < 620; i++) { const x = r() * w, y = r() * (hz + 60); if (r() > 0.45 + lean(x - w / 2, y - hz) * 0.55) continue; const q = r(), a = (0.16 + q * q * 0.6) * smooth(hz + 60, hz - 80, y); dot(x, y, q > 0.5 ? [255, 246, 226] : [200, 214, 246], a); if (q > 0.965) for (const [i2, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(x + i2, y + j, [236, 236, 236], a * 0.4); }
    g.putImageData(im, 0, 0); return cv;
  }
  // one big, gentle world, with a thin ring
  function planet() {
    const W = 200, H = 120, b = canvas(W, H), g = b.getContext('2d'), im = g.createImageData(W, H), d = im.data, cx = W / 2, cy = H / 2, RR = 43, t = -0.24, c = Math.cos(t), s = Math.sin(t), N = ramp('#1c2252', '#2b3166', '#444880', '#676898', '#918eae', '#bab2be', '#ddd0c8');
    const put = (x, y, q, a) => { const k = (y * W + x) * 4, o = d[k + 3] / 255, n = a + o * (1 - a); for (let i = 0; i < 3; i++) d[k + i] = (q[i] * a + d[k + i] * o * (1 - a)) / n; d[k + 3] = n * 255; };
    const ring = front => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = x - cx + 0.5, Y = y - cy + 0.5, u = (X * c + Y * s) / 92, v = (-X * s + Y * c) / 15, q = Math.hypot(u, v); if (q > 1 || q < 0.7 || (v > 0) !== front) continue; put(x, y, tone(N, 4.4 + (q < 0.86 ? 0.5 : -0.5) + u * -0.6), q > 0.84 && q < 0.88 ? 0.12 : q < 0.84 ? 0.6 : 0.42); } };
    ring(false);
    for (let y = -RR; y <= RR; y++) for (let x = -RR; x <= RR; x++) { const q = Math.hypot(x, y) / RR; if (q > 1) continue; const nz = Math.sqrt(1 - q * q), l = -x / RR * 0.52 - y / RR * 0.42 + nz * 0.62, bands = noise((x * s - y * c) / 8 + 40, x / 70 + 9, 5) - 0.5; put(cx + x, cy + y, tone(N, 1 + l * 4.4 + bands * 1.1 + (hash(x >> 1, y >> 1, 4) - 0.5) * 0.35), 1); }
    ring(true); g.putImageData(im, 0, 0); return b;
  }
  // far-off islands: other lives, each with a light on. kind 0: a house and two trees, 1: a house and one, 2: a tent
  function faraway(seed, w, haze, kind) {
    const H = w + 26, W = w + 14, p = new Pair(W, H), cx = Math.round(W / 2), cy = Math.round(w * 0.55) + 12, sky = [42, 46, 98], h = c => mix(c, sky, haze), hw = w / 2, lamp = mix([255, 206, 120], sky, haze * 0.3), lights = [];
    for (let x = -hw; x <= hw; x++) { const f = Math.sqrt(Math.max(0, 1 - (x / hw) ** 2)), t = Math.round(f * w * 0.07), n = Math.round(Math.pow(f, 1.2) * w * 0.34 * (0.85 + noise(x / 5 + 30, 2, seed) * 0.3)); for (let j = 0; j < n + 2; j++) p.put(cx + x, cy + t + j, h(tone(R.earth, 4 - j / (n + 1) * 2.6 - x / hw * 0.7)), null); for (let j = -t; j <= t; j++) p.put(cx + x, cy + j, h(tone(R.turf, 3.2 - j * 0.12 + (hash(x >> 1, j, seed) - 0.5) * 0.4)), null); }
    const puff = (x, y, a) => { for (let j = -a; j <= a; j++) for (let i = -a; i <= a; i++) if (Math.hypot(i, j * 1.1) <= a + 0.2) p.put(cx + x + i, cy + y + j, h(tone(R.leaf, 2.8 - j / a - i / a * 0.5)), null); }, tree = (x, a) => { for (let j = 0; j < a + 2; j++) p.put(cx + x, cy - j, h(R.wood[2]), null); puff(x, -a - 2 - Math.floor(a / 2), a); puff(x - 2, -a - 1, Math.max(2, a - 1)); };
    const s = Math.max(3, Math.round(w * 0.13)), lit = (x, y, w2, h2) => { for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) p.put(cx + x + i, cy + y + j, [40, 26, 20], lamp); lights.push([x + w2 / 2, y + h2 / 2]); };
    tree(-Math.round(hw * 0.52), s); if (kind !== 1) tree(Math.round(hw * 0.6), s - 1);
    if (kind === 2) { const T = ramp('#4a3a5c', '#7c6078', '#b09088', '#d8bea4'), n = Math.round(w * 0.2), m = Math.floor(n * 0.62); for (let j = 0; j <= n; j++) for (let i = -j; i <= j; i++) p.put(cx + i, cy - n + j + 1, h(tone(T, 2.4 - i / n)), null); for (let j = 0; j < m; j++) for (let i = -Math.floor(j * 0.42); i <= j * 0.42; i++) p.put(cx + i, cy - m + j + 1, [40, 26, 20], lamp); lights.push([0, -n * 0.25]); }
    else { const a = Math.round(w * 0.14), b = Math.round(w * 0.17), RF = ramp('#33284e', '#524264', '#786278', '#a08a8e'), PL = ramp('#5a587e', '#7c7896', '#a29aaa', '#c0b4b6'); for (let j = 0; j < b; j++) for (let i = -a; i <= a; i++) p.put(cx + i, cy + 1 - j, h(tone(PL, 1.8 - i / a * 0.5)), null); for (let j = 0; j <= a; j++) for (let i = -j - 2; i <= j + 2; i++) p.put(cx + i, cy + 1 - b - a + j, h(tone(RF, 2.2 - i / a * 0.6 - (j === a ? 1 : 0))), null); lit(Math.round(-a * 0.55), -Math.round(b * 0.62), Math.max(2, Math.round(a * 0.5)), Math.max(2, Math.round(b * 0.38))); if (w > 36) lit(Math.round(a * 0.3), -Math.round(b * 0.62), 2, Math.max(2, Math.round(b * 0.38))); }
    return Object.assign(p.bake(cx, cy), { lights });
  }

  // ---- a bed of quiet cloud, far below ----
  const CW = 760;
  function cloudStrip(seed, h, R0, RT, n) {
    const cv = canvas(CW, h), g = cv.getContext('2d'), im = g.createImageData(CW, h), d = im.data, r = rng(seed), heaps = [];
    for (let i = 0; i < n; i++) heaps.push({ x: (i + r() * 0.8) / n * CW, y: R0 * (1.5 + r() * 1.1), r: R0 * (0.75 + r() * 0.6) }); heaps.sort((a, b) => a.y - b.y);
    const put = (x, y, c) => { if (y < 0 || y >= h) return; const k = (y * CW + ((x % CW) + CW) % CW) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; };
    for (let x = 0; x < CW; x++) for (let y = Math.round(R0 * 2); y < h; y++) put(x, y, tone(RT, 1.4 - (y - R0 * 2) / h * 1.8));
    for (const q of heaps) {
      const wd = q.r * 2.5, ps = []; for (let i = 0; i < 9; i++) { const f = (i + 0.5) / 9, a = Math.PI * (1 - f); ps.push([Math.cos(a) * wd * 0.86, -Math.sin(a) * q.r * 0.62, q.r * (0.34 + Math.sin(f * Math.PI) * 0.34)]); } for (let i = 0; i < 6; i++) ps.push([(i / 5 - 0.5) * wd * 1.7, -q.r * 0.08, q.r * 0.42]); ps.sort((a, b) => a[1] - b[1]);
      for (const [cx, cy, rr] of ps) for (let y = Math.floor(-rr); y <= rr; y++) for (let x = Math.floor(-rr * 1.3); x <= rr * 1.3; x++) { if (Math.hypot(x / rr / 1.3, y / rr) > 1) continue; const Y = cy + y; if (Y > q.r * 0.3) continue; put(Math.round(q.x + cx + x), Math.round(q.y + Y), tone(RT, 1.5 - Y / q.r * 2.7 - Math.abs(cx + x) / wd * 0.9 - (cx + x) / wd * 0.5 + (noise((q.x + cx + x) / 22 + 60, (q.y + Y) / 8 + 60, seed) - 0.5) * 0.7)); }
    }
    g.putImageData(im, 0, 0); return cv;
  }
  const CLOUDS = [ramp('#383d78', '#41467f', '#4b5088', '#575b92', '#666a9e'), ramp('#2a3068', '#333972', '#3e447e', '#4b518a', '#5c6298'), ramp('#1f2558', '#272d62', '#30376e', '#3c437c', '#4b528a')];
  const ROWS = [{ y: 6, h: 90, r: 13, n: 17, sp: 0.5, k: 0.1 }, { y: 52, h: 170, r: 27, n: 11, sp: 0.9, k: 0.18 }, { y: 138, h: 520, r: 48, n: 8, sp: 1.5, k: 0.3 }];

  return { R, POND, SKY, CW, ROWS, CLOUDS, pondAt, mainIsle, smallIsle, galaxy, well, logs, moonstone, gate, steps, roundTree, bush, mirror, oldTree, lampPost, house, rug, telescope, skyPaint, planet, faraway, cloudStrip };
})();
