/* Campfire, pixel edition: the Otherwhere, painted pixel by pixel when the page loads.
   A handful of islands adrift over a violet and peach cloud sea: a turning galaxy for a pond, molten gold running
   down the rock underneath, stairs of light between the islands, and a sky with a ringed planet hung in it.

   Like the church, every piece is painted twice: its own colours, and the light it gives off. Each island also
   carries a picture of the light that falls on it. Two world units to an art pixel. */
window.PixelOther = (function () {
  'use strict';
  const P = window.PixelArt, { Buf, bake, hex, ramp, mix, clamp, noise, fbm, hash, rng, canvas, clump, limb, under } = P, { Pair, tone, dim } = window.PixelChurch;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

  const R = {
    turf: ramp('#1a1d46', '#23345e', '#2c5068', '#3f7368', '#6a9a66', '#a9c26c', '#ecdf90'),
    slate: ramp('#1a1636', '#2a2450', '#3e356c', '#584c88', '#7a6ca6', '#a698c6'),
    rock: ramp('#140d2a', '#21183e', '#322557', '#4a3872', '#6a5190', '#946fa8', '#c99ab8', '#f4c6bc'),
    root: ramp('#170e22', '#2a1a2e', '#44293a', '#643e48', '#8c5c58', '#b98270'),
    gold: ramp('#5e322c', '#96562e', '#cf8a36', '#f2ba4e', '#ffe088', '#fff7d2'),
    glass: ramp('#0f2946', '#15506c', '#1f8494', '#48beba', '#9cf2de', '#e4fff6'),
    metal: ramp('#33284e', '#55426e', '#8a6c8c', '#c29c9c', '#efd0ae', '#fff2d4'),
    lilac: ramp('#3a2c66', '#594494', '#8266c0', '#b094e2', '#dcc8fa', '#f8efff'),
    pale: ramp('#574c80', '#8276a6', '#ada2c8', '#d4cbe4', '#f3ecf8'),
    moss: ramp('#17324a', '#1f5150', '#2f7552', '#56994e', '#93bb52', '#d6dc74')
  };
  const VIOLET = [74, 58, 150], PEACH = [236, 132, 112], CYAN = [90, 190, 230];

  // ---------- the islands ----------
  // o: rx, ry (how far it reaches), depth (how deep the rock hangs), wob (how ragged the shore is), rock (its ramp),
  //    top(x, y, d, a) paints the ground: [colour, glow]   light(x, y, d, below) says what light falls there
  //    band: a built edge under the rim, {h, paint(x, j, u)}   gold: how much molten gold   drip: how many gold threads
  function isle(o) {
    const { rx, ry, depth, seed } = o, m = 26, W = 2 * (rx + m), cx = rx + m, cy = ry + m, H = cy + ry + depth + 74, p = new Pair(W, H), L = new ImageData(W, H), ld = L.data;
    const E = a => 1 + (o.wob || 0) * (noise(Math.cos(a) * 2.6 + 9, Math.sin(a) * 2.6 + 9, seed) * 2 - 1) + (o.wob || 0) * 0.5 * (noise(Math.cos(a) * 8 + 9, Math.sin(a) * 8 + 9, seed + 1) * 2 - 1);
    const foot = new Int16Array(W).fill(-1), top = new Uint8Array(W * H), drips = [];
    const light = (x, y, c) => { const k = (y * W + x) * 4; ld[k] = clamp(c[0], 0, 1) * 255; ld[k + 1] = clamp(c[1], 0, 1) * 255; ld[k + 2] = clamp(c[2], 0, 1) * 255; ld[k + 3] = 255; };
    for (let y = 0; y < cy + ry + m; y++) for (let x = 0; x < W; x++) {
      const u = x - cx + 0.5, v = y - cy + 0.5, a = Math.atan2(v / ry, u / rx), d = Math.hypot(u / rx, v / ry) / E(a); if (d > 1) continue;
      top[y * W + x] = 1; if (y > foot[x]) foot[x] = y;
    }
    // the rock hanging underneath, in long columns: a back layer that goes deep, then a front one
    const x0 = foot.findIndex(v => v >= 0), x1 = W - 1 - [...foot].reverse().findIndex(v => v >= 0), mid = (x0 + x1) / 2, half = (x1 - x0) / 2, inset = o.inset || 1, bh = o.band ? o.band.h : 0, ROCK = o.rock || R.rock;
    for (const lay of [0, 1]) {
      const r = rng(seed * 7 + lay);
      for (let sx = x0; sx <= x1;) {
        const w = 4 + Math.floor(r() * 6), u = clamp((sx + w / 2 - mid) / (half * inset), -1, 1), body = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 1.8)), 0.85), spike = r() > 0.72 ? 1.25 : 1;
        const len = (lay ? 0.52 : 1) * depth * body * (0.62 + r() * 0.42) * spike + 4, sd = Math.floor(r() * 999);
        if (Math.abs(sx + w / 2 - mid) < half * inset) for (let x = sx; x < sx + w && x <= x1; x++) {
          const s = (x - sx + 0.5) / w, ln = len - Math.pow(Math.abs(s - 0.5) * 2, 1.6) * w * 1.9, f = foot[x]; if (f < 0) continue;
          for (let j = -2; j < ln; j++) {
            const y = f + bh + j, q = j / (depth || 1), cut = (y + sd) % 13, brk = hash(sd, Math.floor((y + sd) / 13), 3) > 0.62; if (y >= H) break;
            let k = 1.5 + s * 1.9 + (noise(x / 1.6, y / 15, seed + 3) - 0.5) * 2.2 - q * 1.5 - (lay ? 0 : 1.1) + (j > 1 && j < 6 ? 0.7 : 0);
            if (brk && cut === 0) k -= 1.6; if (brk && cut === 1) k += 1;
            const warm = smooth(-0.4, 0.75, u + s * 0.12) * (1 - q * 0.5), cool = smooth(0.35, -0.8, u);
            let c = tone(ROCK, k), e = null;
            if (s > 0.7) e = dim(PEACH, 0.44 * warm * (lay ? 1 : 0.6)); else if (s < 0.2) e = dim(VIOLET, 0.42 * cool);
            const g = o.gold ? Math.abs(noise(x / 11 + Math.sin(y / 13 + seed) * 0.5 + (noise(x / 9, y / 9, seed + 8) - 0.5) * 0.7, y / 74, seed + 9) - 0.5) + smooth(0.35, 1, q) * 0.05 : 1;
            if (g < 0.02 * o.gold) { const h = 1 - q * 0.8; c = tone(R.gold, 3.4 - q * 2); e = dim(R.gold[g < 0.01 * o.gold ? 4 : 3], 0.85 * h); } else if (g < 0.055 * o.gold) e = add(e || [0, 0, 0], [150, 74, 30], 0.5 * (1 - q));
            p.put(x, y, c, e);
            if (o.light) light(x, y, o.light(x - cx, y - cy, 1, q + 0.01, u));
          }
        }
        // gold runs off the tips in threads
        if (r() < (o.drip || 0) * (lay ? 0.5 : 1) && body > 0.25) { const x = Math.round(sx + w / 2), y = Math.round(foot[clamp(x, x0, x1)] + bh + len - 3), n = 9 + Math.floor(r() * 40); for (let j = 0; j < n; j++) { const f = 1 - j / n, wd = j < 4 && r() < 0.6 ? 2 : 1; for (let i = 0; i < wd; i++) { p.put(x + i, y + j, tone(R.gold, 1 + f * 3), dim(R.gold[f > 0.6 ? 4 : 3], 0.25 + f * 0.75)); light(x + i, Math.min(H - 1, y + j), [1, 1, 1]); } } drips.push([x - cx, y + n - cy]); }
        else if (r() < (o.shard || 0) && body > 0.3) { const x = Math.round(sx + w / 2), y = Math.round(foot[clamp(x, x0, x1)] + bh + len - 4), n = 7 + Math.floor(r() * 8); for (let j = 0; j < n; j++) { const hw = Math.max(0, Math.round((1 - j / n) * 2)); for (let i = -hw; i <= hw; i++) { p.put(x + i, y + j, tone(R.glass, i < 0 ? 4 : 2.6), dim(R.glass[i < 0 ? 3 : 2], 0.75)); light(x + i, y + j, [1, 1, 1]); } } }
        sx += w;
      }
    }
    // a built edge: metal and glass
    if (o.band) for (let x = x0; x <= x1; x++) for (let j = 0; j < bh; j++) { const [c, e] = o.band.paint(x - cx, j, (x - mid) / half); p.put(x, foot[x] + 1 + j, c, e); light(x, foot[x] + 1 + j, o.light ? add(o.light(x - cx, foot[x] - cy, 1, 0, 0), [0.2, 0.2, 0.24]) : [1, 1, 1]); }
    // the ground
    for (let y = 0; y < cy + ry + m; y++) for (let x = 0; x < W; x++) {
      if (!top[y * W + x]) continue;
      const u = x - cx + 0.5, v = y - cy + 0.5, a = Math.atan2(v / ry, u / rx), d = Math.hypot(u / rx, v / ry) / E(a), [c, e] = o.top(u, v, d, a, x, y);
      p.put(x, y, c, e); light(x, y, o.light ? o.light(u, v, d, 0, u / rx) : [1, 1, 1]);
    }
    // grass hanging over the edge
    if (o.fringe) for (let x = x0; x <= x1; x++) { const n = Math.floor(hash(x >> 1, 7, seed) * 5) + (hash(x, 5, seed) > 0.8 ? 3 : 0); for (let j = 1; j <= n; j++) { p.put(x, foot[x] + j, tone(o.fringe, 2.6 - j * 0.45 + (x & 1)), null); light(x, foot[x] + j, o.light(x - cx, foot[x] - cy, 1, 0, (x - mid) / half)); } }
    // the far shore catches the sky
    for (let x = 0; x < W; x++) for (let y = 0; y < cy; y++) if (top[y * W + x]) { p.glow(x, y, dim(PEACH, 0.35)); p.glow(x, y + 1, dim(PEACH, 0.14)); break; }
    if (o.after) o.after(p, cx, cy, light);
    const lc = canvas(W, H); lc.getContext('2d').putImageData(L, 0, 0);
    return { sp: p.bake(cx, cy), light: lc, drips };
  }

  // grass: cells of colour, blades, little star flowers
  function turf(x, y, seed, lift, RT = R.turf) {
    const n = fbm(x / 21 + 40, y / 13 + 40, seed), cy = Math.floor((y + 900) / 2), cell = hash(Math.floor((x + 900 + hash(cy, 9, seed) * 3) / 3), cy, seed + 1);
    let k = 1.6 + lift + (n - 0.5) * 3.4 + (cell - 0.5) * 1.1;
    const by = Math.floor((y + 900) / 5), sx = x + 900 + Math.floor(hash(by, 3, seed) * 4), bx = Math.floor(sx / 4), h = hash(bx, by, seed + 2);
    if (h > 0.74) { const ix = Math.floor(sx) % 4, iy = Math.floor(y + 900) % 5; if (ix === 1 && iy < 4) k += 1.5 - iy * 0.3; if (ix === 2 && iy > 1) k += 0.6; if (iy === 4 && ix < 3) k -= 0.9; }
    return tone(RT, k);
  }
  const FLOWER = [[180, 246, 255], [255, 178, 236], [255, 226, 150], [214, 190, 255]];
  function flowers(p, cx, cy, light, n, seed, ok) {
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const [x, y] = ok(r); if (x === null) continue; const c = FLOWER[Math.floor(r() * 4)], X = Math.round(cx + x), Y = Math.round(cy + y), big = r() > 0.72;
      const dot = (a, b, k) => { if (p.b.has(a, b)) p.put(a, b, c, dim(c, k)); };
      dot(X, Y, 0.95); if (big) { dot(X - 1, Y, 0.5); dot(X + 1, Y, 0.5); dot(X, Y - 1, 0.5); dot(X, Y + 1, 0.5); } else if (r() > 0.5) dot(X, Y - 1, 0.45);
      if (p.b.has(X, Y + 2)) p.b.put(X, Y + 2, R.turf[4]);
    }
  }
  const flat = (p, X, Y, rx, ry, seed) => { for (let y = -ry; y <= ry + 1; y++) for (let x = -rx; x <= rx; x++) { const q = Math.hypot(x / (rx + 0.4), y / (ry + 0.4)); if (q <= 1) p.put(X + x, Y + y, tone(R.pale, 2.2 + (hash(x >> 1, y, seed) - 0.5) * 1.2 - y * 0.25 - (q > 0.8 ? 0.4 : 0))); else if (Math.hypot(x / (rx + 0.4), (y - 1) / (ry + 0.4)) <= 1) p.put(X + x, Y + y, R.slate[1]); } };

  // the pond: which pixels are water, 0 at the middle and 1 at the shore
  const POND = { rx: 100, ry: 64 };
  const pondAt = (x, y, q = POND) => { const u = x / q.rx, v = y / q.ry, r = Math.hypot(u, v) || 1e-6; return r * (1 + (noise(u / r * 2.4 + 20, v / r * 2.4 + 20, 5) - 0.5) * 0.085 + (noise(u / r * 7 + 40, v / r * 7 + 40, 6) - 0.5) * 0.03); };

  function mainIsle(L) {                     // L: gate [x, y], stones [[x, y, rgb]], doors [[x, y]] where the stairs start, all in art pixels from the middle
    const lightAt = (x, y, d, below, u) => {
      if (below) { const w = smooth(-0.5, 0.8, u); return add([0.36, 0.3, 0.62], [0.52, 0.26, 0.06], w * (1 - below * 0.5)); }
      const pd = pondAt(x, y), near = Math.exp(-Math.max(0, pd - 1) * 3.6), a = Math.atan2(y, x), gold = 0.5 + 0.5 * Math.cos(a + 0.5);
      let c = add([0.54, 0.56, 0.88], [0.86, 0.56, 0.16], near * (0.5 + gold * 0.85)); c = add(c, [0.02, 0.2, 0.26], near * (1 - gold));
      const g = Math.hypot(x - L.gate[0], (y - L.gate[1]) * 1.5); c = add(c, [0.72, 0.36, 0.06], Math.pow(clamp(1 - g / 62, 0, 1), 1.5));
      const cloud = noise(x / 26 + 7, y / 15 + 7, 91); return dim(c, 0.76 + cloud * 0.5);
    };
    const top = (x, y, d) => {
      const pd = pondAt(x, y);
      if (pd < 1) return [[16, 12, 40], [6, 5, 16]];
      if (pd < 1.045) return [tone(R.gold, 3.5 + (hash(x >> 1, y >> 1, 4) - 0.5) * 2), dim(R.gold[3], 0.42 + 0.3 * hash(x >> 1, y >> 1, 6))];
      if (pd < 1.12) { const s = hash(Math.floor((x + 300) / 3), Math.floor((y + 300) / 2), 8); return [tone(R.pale, 1.2 + s * 2), pd < 1.07 ? [60, 34, 26] : null]; }
      return [turf(x, y, 21, 0.9 + Math.exp(-(pd - 1.1) * 4.5) * 1.7 - smooth(0.86, 1, d) * 0.8), null];
    };
    const out = isle({
      rx: 169, ry: 118, depth: 150, seed: 5, wob: 0.055, gold: 1, drip: 0.34, shard: 0.12, fringe: R.turf, top, light: lightAt,
      after(p, cx, cy, light) {
        // the step under the way home: two rings of pale stone
        const [gx, gy] = L.gate;
        for (let y = -9; y <= 10; y++) for (let x = -25; x <= 25; x++) { const q = Math.hypot(x / 25, y / 8.4), q2 = Math.hypot(x / 25, (y - 2) / 8.4); if (q <= 1) p.put(cx + gx + x, cy + gy + y, tone(R.pale, q > 0.9 ? 3.6 : q > 0.62 && q < 0.7 ? 0.6 : 2.4 + (hash(x >> 2, y >> 1, 3) - 0.5)), q < 0.62 ? [44, 20, 4] : q > 0.9 ? [40, 22, 14] : null); else if (q2 <= 1) p.put(cx + gx + x, cy + gy + y, R.slate[2]); }
        // stepping stones out to each stair
        const r = rng(8);
        for (const [dx, dy] of L.doors) { const a = Math.atan2(dy / POND.ry, dx / POND.rx), sx = Math.cos(a) * POND.rx * 1.18, sy = Math.sin(a) * POND.ry * 1.18, n = Math.max(2, Math.round(Math.hypot(dx - sx, dy - sy) / 11)); for (let i = 0; i <= n; i++) { const k = i / n; flat(p, Math.round(cx + sx + (dx - sx) * k + (r() - 0.5) * 4), Math.round(cy + sy + (dy - sy) * k + (r() - 0.5) * 3), 4 + (i & 1), 2, i); } }
        for (let i = 0; i < 26; i++) { const a = r() * 6.283, q = 1.1 + r() * 0.05, x = Math.round(cx + Math.cos(a) * POND.rx * q), y = Math.round(cy + Math.sin(a) * POND.ry * q), w = 3 + Math.floor(r() * 5); p.rect(x, y, w, 3, (u, v) => tone(R.pale, v === 0 ? 3.7 : v === 2 ? 0.4 : 2 - u / w)); for (let u = 0; u < w; u++) p.glow(x + u, y, [40, 24, 30]); }
        flowers(p, cx, cy, light, 210, 14, r => { const a = r() * 6.283, d = Math.sqrt(0.35 + r() * 0.6), x = Math.cos(a) * 160 * d, y = Math.sin(a) * 110 * d; return pondAt(x, y) < 1.13 || Math.hypot(x - gx, (y - gy) * 2.6) < 30 ? [null] : [x, y]; });
      }
    });
    return out;
  }

  // the turning galaxy in the pond. draw(step) turns it; the picture is only light
  function galaxy(q) {
    const w = q.rx * 2 + 14, h = q.ry * 2 + 10, cv = canvas(w, h), g = cv.getContext('2d'), im = g.createImageData(w, h), d = im.data, px = [], NA = 512, NR = 72;
    const V = ramp('#0d0930', '#170f46', '#2a1a6c', '#46289a', '#6f3cc0', '#a656d4', '#e080e0', '#ffc0ea', '#fff0f6'), B = ramp('#0a0c34', '#0f1c52', '#163a7c', '#1f60a6', '#378fcc', '#74c4e6', '#bdeef6', '#f2ffff'), Y = ramp('#4a2464', '#8e3e78', '#dc6c70', '#ffa662', '#ffd58a', '#fff4d0', '#ffffff');
    const tex = new Uint8Array(NA * NR * 3);
    for (let r = 0; r < NR; r++) for (let a = 0; a < NA; a++) {
      const rr = (r + 0.5) / NR, th = a / NA * Math.PI * 2, X = Math.cos(th), Z = Math.sin(th), lg = Math.log(rr + 0.07) * 2.5;
      const arm = 0.5 + 0.5 * Math.cos(2 * th - lg * 2.05), arm2 = 0.5 + 0.5 * Math.cos(3 * th - lg * 3 + 1.4);
      const st = noise(X * 3.2 + 8 + rr * 2, Z * 3.2 + 8 + rr * 20, 61), fine = noise(X * 9 + 20, Z * 9 + rr * 34 + 20, 62), cl = fbm(X * rr * 6 + 30, Z * rr * 6 + 30, 63);
      let v = 0.2 + Math.pow(arm, 2.2) * 0.62 * (1 - rr * 0.45) + arm2 * 0.14 + (st - 0.5) * 0.5 + (fine - 0.5) * 0.3 + (cl - 0.5) * 0.34; v *= 1 - smooth(0.72, 1, rr) * 0.45;
      const core = Math.pow(clamp(1 - rr / 0.42, 0, 1), 1.5); v += core * 0.7;
      const pal = core > 0.16 + (fine - 0.5) * 0.14 ? Y : noise(X * 1.7 + 50, Z * 1.7 + rr * 3 + 50, 64) > 0.5 ? B : V, c = tone(pal, v * (pal.length - 1) * (pal === Y ? 0.86 : 0.92)), k = (r * NA + a) * 3;
      tex[k] = c[0]; tex[k + 1] = c[1]; tex[k + 2] = c[2];
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x - w / 2 + 0.5, v = y - h / 2 + 0.5, k = pondAt(u, v, q); if (k >= 1) continue; const i = (y * w + x) * 4; d[i + 3] = 255; px.push(i, Math.floor((Math.atan2(v / q.ry, u / q.rx) / (Math.PI * 2) + 1) * NA) % NA, Math.min(NR - 1, Math.floor(k * NR)), k > 0.955 ? 1 : 0); }
    const N = Int32Array.from(px), r = rng(31), stars = Array.from({ length: Math.round(q.rx * 0.95) }, () => ({ a: r() * 6.283, r: 0.16 + Math.sqrt(r()) * 0.78, p: r() * 6.283, c: r() < 0.5 ? [255, 255, 255] : r() < 0.5 ? [255, 214, 240] : [186, 236, 255], big: r() > 0.86 }));
    return {
      cv, w, h, at: -1,
      draw(step) {
        if (step === this.at) return cv; this.at = step;
        for (let i = 0; i < N.length; i += 4) { const k = N[i], t = (N[i + 2] * NA + ((N[i + 1] - step * 2) & (NA - 1))) * 3, e = N[i + 3]; d[k] = e ? Math.min(255, tex[t] + 90) : tex[t]; d[k + 1] = e ? Math.min(255, tex[t + 1] + 70) : tex[t + 1]; d[k + 2] = e ? Math.min(255, tex[t + 2] + 70) : tex[t + 2]; }
        const dot = (x, y, c, a) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const k = (y * w + x) * 4; if (!d[k + 3]) return; d[k] += (c[0] - d[k]) * a; d[k + 1] += (c[1] - d[k + 1]) * a; d[k + 2] += (c[2] - d[k + 2]) * a; };
        for (const s of stars) { const a = s.a + step * 2 / NA * Math.PI * 2, x = Math.floor(w / 2 + Math.cos(a) * s.r * q.rx), y = Math.floor(h / 2 + Math.sin(a) * s.r * q.ry), tw = 0.45 + 0.55 * Math.sin(step * 0.42 + s.p * 7); dot(x, y, s.c, 0.35 + tw * 0.6); if (s.big && tw > 0.3) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(x + i, y + j, s.c, tw * 0.55); }
        g.putImageData(im, 0, 0); return cv;
      }
    };
  }

  // ---- the island of stone spires, dark, with a small pond of its own ----
  function spireIsle(L) {
    const q = L.pond, inPond = (x, y) => pondAt(x - q.x, y - q.y, q);
    return isle({
      rx: 88, ry: 62, depth: 128, seed: 13, wob: 0.07, gold: 0.35, drip: 0.1, shard: 0.16, fringe: R.slate,
      top(x, y, d) { const k = inPond(x, y); if (k < 1) return [[16, 12, 40], [6, 5, 16]]; if (k < 1.1) return [tone(R.lilac, 3.6), [70, 56, 110]]; const n = fbm(x / 15 + 30, y / 9 + 30, 44), crack = Math.abs(noise(x / 11 + 60, y / 7 + 60, 45) - 0.5) < 0.03; return [n > 0.55 ? turf(x, y, 46, 0.1) : tone(R.slate, 2.3 + (n - 0.5) * 3 + (hash(x >> 1, y >> 1, 47) - 0.5) - (crack ? 1.6 : 0)), null]; },
      light(x, y, d, below, u) { if (below) return add([0.36, 0.3, 0.64], [0.6, 0.3, 0.1], smooth(-0.4, 0.8, u)); const k = Math.exp(-Math.max(0, inPond(x, y) - 1) * 1.6); return add(add([0.58, 0.54, 0.94], [0.3, 0.16, 0.44], k), [0.44, 0.2, 0.04], smooth(0.1, 1, u) * 0.9); },
      after(p, cx, cy, light) { flowers(p, cx, cy, light, 34, 18, r => { const a = r() * 6.283, d = Math.sqrt(r()) * 0.88, x = Math.cos(a) * 84 * d, y = Math.sin(a) * 58 * d; return inPond(x, y) < 1.15 ? [null] : [x, y]; }); }
    });
  }
  // tall six-sided columns of stone, tallest in the middle
  function spires(seed, w, h, RT = R.rock, haze) {
    const r = rng(seed), W = w + 20, p = new Pair(W, h + 14), base = h + 9, cols = [];
    for (let i = 0; i < Math.round(w / 2.1); i++) { const x = 10 + r() * w, u = (x - 10 - w * 0.46) / (w * 0.5), b = Math.floor(r() * 9); cols.push({ x, b, w: 4 + Math.floor(r() * 5), h: Math.max(8, h * Math.pow(clamp(1 - Math.abs(u) * 0.9, 0.05, 1), 1.5) * (0.6 + r() * 0.42) * (1 - b * 0.03)), s: Math.floor(r() * 99) }); }
    cols.sort((a, b) => a.b - b.b);
    for (const c of cols) for (let i = 0; i < c.w; i++) {
      const s = (i + 0.5) / c.w, x = Math.round(c.x - c.w / 2 + i), y1 = base - 8 + c.b, tip = Math.round(Math.abs(s - 0.62) * c.w * 0.9), y0 = Math.round(y1 - c.h + tip);
      for (let y = y0; y <= y1; y++) {
        const q = (y1 - y) / h, brk = (y + c.s) % 17 === 0; let k = (s < 0.3 ? 2.1 : s < 0.72 ? 3 : 4) + (noise(x / 1.5, y / 12, seed) - 0.5) * 1.8 - (1 - q) * 0.7 + (brk ? -1.2 : 0) + (y < y0 + 2 ? 1.4 : 0);
        p.put(x, y, tone(RT, k), haze ? null : s > 0.72 ? dim(PEACH, 0.5 * (0.35 + q)) : s < 0.3 ? dim(VIOLET, 0.34) : y < y0 + 2 ? dim(PEACH, 0.3) : null);
      }
    }
    return p.outline(haze ? RT[1] : [18, 12, 34]).bake(Math.round(W / 2), base - 2);
  }

  // ---- the golden disc: a built island of glass and gold, with a star over it ----
  const DISC = { rx: 84, ry: 59 };
  function discIsle() {
    const G = R.gold;
    return isle({
      rx: DISC.rx, ry: DISC.ry, depth: 104, seed: 23, wob: 0, inset: 0.8, rock: R.root, gold: 2.1, drip: 0.18, shard: 0.05,
      band: { h: 17, paint(x, j, u) {
        if (j < 3) return [tone(G, j === 0 ? 4.6 : 3 - j * 0.5 + u * 0.6), dim(G[3], j === 0 ? 0.6 : 0.3)];
        if (j > 13) return [tone(G, j === 14 ? 3.6 : 1.4), dim(G[2], j === 14 ? 0.4 : 0.12)];
        // glass cells: they bunch up toward the sides, as a round wall does
        const a = Math.asin(clamp(u, -0.999, 0.999)) * 11.5, c = Math.floor(a), f = a - c, v = (j - 8) / 5.6; const inn = Math.hypot((f - 0.5) * 2.25, v) < 1;
        if (!inn) return [tone(R.metal, 1.4 + (j < 6 ? 0.8 : 0)), dim(G[1], 0.25)];
        const lit = hash(c, 3, 9), k = 2 + lit * 1.7 - v * 0.7 + (f < 0.35 ? 0.7 : 0); return [tone(R.glass, k), dim(tone(R.glass, k), 0.5 + lit * 0.45)];
      } },
      top(x, y, d, a) {
        const ring = r => Math.abs(d - r) < 0.0125, gold = (k, e) => [tone(G, k), dim(G[3], e)];
        if (d > 0.955) return gold(d > 0.985 ? 2.4 : 4, 0.45);
        if (ring(0.9) || ring(0.62)) return gold(3.6, 0.6);
        if (ring(0.3)) return gold(4, 0.7);
        if (d < 0.62 && d > 0.3) { const s = ((a / (Math.PI / 8)) % 1 + 1) % 1, i = Math.floor(a / (Math.PI / 8) + 64), pt = 0.3 + 0.3 * (1 - Math.abs(s - 0.5) * 2); return d < pt ? [tone(G, i & 1 ? 3 : 2.2), dim(G[3], 0.36)] : [tone(R.glass, 1 + noise(x / 5 + 40, y / 4 + 40, 3)), dim(R.glass[2], 0.3)]; }
        if (d <= 0.3) return [tone(G, 3.2 + (hash(x >> 1, y >> 1, 6) - 0.5) * 1.4), dim(G[4], 0.42)];
        const tick = ((a / (Math.PI / 24)) % 1 + 1) % 1; if (d > 0.8 && d < 0.875 && Math.abs(tick - 0.5) < 0.2) return gold(3.2, 0.5);
        if (d > 0.68 && d < 0.77) { const s = ((a / (Math.PI / 12)) % 1 + 1) % 1; if (Math.abs(Math.hypot((s - 0.5) * 2.6, (d - 0.725) * 24) - 0.82) < 0.24) return [R.glass[4], dim(R.glass[3], 0.85)]; }
        const sheen = noise(x / 18 + y / 7 + 60, y / 20 + 60, 7); return [tone(R.glass, 0.7 + sheen * 1.5), dim(R.glass[1], 0.25 + sheen * 0.3)];
      },
      light(x, y, d, below, u) { if (below) return add([0.42, 0.32, 0.56], [0.6, 0.3, 0.08], smooth(-0.3, 0.9, u)); return add([0.5, 0.5, 0.82], [0.62, 0.46, 0.1], Math.pow(clamp(1.1 - d, 0, 1), 0.8)); }
    });
  }
  // the star: long points up, down and across, short ones between. Each point is folded down the middle
  function star() {
    const W = 74, H = 92, p = new Pair(W, H), cx = 37, cy = 46, T = [[0, -42], [13, -13], [30, 0], [13, 13], [0, 42], [-13, 13], [-30, 0], [-13, -13]], G = R.gold, n = T.length;
    const side = (ax, ay, bx, by, x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    for (const pass of [1, 0]) T.forEach(([tx, ty], i) => {        // short points behind, long ones in front
      if ((i & 1) !== pass) return; const l = Math.hypot(tx, ty), nx = -ty / l, ny = tx / l, w = i & 1 ? 6 : 7.6, bx = tx / l * 5, by = ty / l * 5;
      for (const s of [1, -1]) for (let y = -44; y <= 44; y++) for (let x = -34; x <= 34; x++) {
        const X = x + 0.01, Y = y + 0.01, a = side(0, 0, tx, ty, X, Y) * s, b = side(tx, ty, bx + nx * w * s, by + ny * w * s, X, Y) * s, c = side(bx + nx * w * s, by + ny * w * s, 0, 0, X, Y) * s; if (a < -0.4 || b < 0 || c < 0) continue;
        const f = Math.hypot(x, y) / l, up = (nx * s * 0.5 - ny * s * 0.8), k = 3.3 + up * 1.5 + (1 - f) * 0.9 - (pass ? 0.8 : 0); p.put(cx + x, cy + y, dim(tone(G, k), 0.2), dim(tone(G, k), 0.93));
      }
    });
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (Math.abs(x) + Math.abs(y) < 5) p.put(cx + x, cy + y, [255, 255, 255], [255, 252, 236]);
    return p.bake(cx, cy);
  }

  // ---- the garden: moss, crystals and glowing lotuses inside a ring of metal ----
  function gardenIsle() {
    const lumps = [[-52, -16, 24, 12], [-20, -30, 26, 12], [28, -27, 28, 13], [60, -4, 22, 12], [-58, 20, 22, 12], [-22, 34, 28, 12], [30, 32, 30, 13], [62, 26, 16, 9]];
    return isle({
      rx: 96, ry: 67, depth: 112, seed: 37, wob: 0, inset: 0.86, gold: 0.5, drip: 0.14, shard: 0.14,
      band: { h: 6, paint(x, j, u) { return [tone(R.metal, j === 0 ? 4 : 2.6 - j * 0.4 + u), j < 2 ? dim(R.metal[4], 0.22) : null]; } },
      top(x, y, d) {
        if (d > 0.945) return [tone(R.metal, d > 0.985 ? 2.6 : d < 0.957 ? 2 : 4.4 - (y > 0 ? 0.6 : 0)), dim(R.metal[4], 0.3)];
        if (d > 0.91) return [R.slate[1], null];
        let best = null; for (const [lx, ly, rx, ry] of lumps) { const u = (x - lx) / rx, v = (y - ly) / ry, q = Math.hypot(u, v) + (noise(x / 5 + 40, y / 4 + 40, 5) - 0.5) * 0.24; if (q < 1 && (!best || ly > best[2])) best = [u, v, ly, q]; }
        if (best) { const k = 2.7 - best[1] * 1.4 + best[0] * 0.5 - (best[3] > 0.86 ? 1 : 0) + (hash(Math.floor((x + 300) / 2), Math.floor(y + 300), 6) - 0.5) * 1.3 + (noise(x / 6 + 40, y / 4 + 40, 8) - 0.5) * 1.4; return [tone(R.moss, k), null]; }
        const n = noise(x / 7 + 40, y / 5 + 40, 9); return [tone(R.moss, 0.9 + n * 1.6 + (hash(x >> 1, y, 10) - 0.5) * 0.8), Math.hypot(x, y * 1.5) < 30 ? [26, 22, 30] : null];
      },
      light(x, y, d, below, u) { if (below) return add([0.36, 0.32, 0.64], [0.56, 0.28, 0.1], smooth(-0.4, 0.8, u)); const k = Math.exp(-Math.hypot(x, y * 1.5) / 34); return add(add([0.66, 0.68, 0.94], [0.5, 0.36, 0.14], k), [0.26, 0.12, 0], smooth(0.1, 1, u)); },
      after(p, cx, cy, light) { flowers(p, cx, cy, light, 44, 28, r => { const a = r() * 6.283, d = Math.sqrt(r()) * 0.86; return [Math.cos(a) * 92 * d, Math.sin(a) * 63 * d]; }); }
    });
  }
  // a lotus: rows of petals, the back ones first. s: how big, c: its colours
  function lotus(s, c, k = 1) {
    const W = Math.round(26 * s) + 8, H = Math.round(20 * s) + 8, p = new Pair(W, H), cx = W / 2, base = H - 4;
    const petal = (ang, len, w, sh) => { const dx = Math.sin(ang), dy = -Math.cos(ang); for (let i = 0; i <= len * 2; i++) { const f = i / (len * 2), hw = w * Math.sin(Math.pow(f, 0.7) * Math.PI) * (f > 0.7 ? 0.8 : 1) + 0.35; for (let q = -hw; q <= hw; q += 0.5) { const x = cx + dx * f * len + dy * q * -1, y = base - 2 * s + dy * f * len + dx * q, t = sh * 0.72 + f * 1.55 + (q > 0 ? 0.45 : -0.45) - 0.5; p.put(Math.round(x), Math.round(y), dim(tone(c, t), 0.34), dim(tone(c, t), (0.62 + f * 0.26) * k)); } } };
    for (const [a, l, w, sh] of [[-0.55, 15, 3, 1], [0.55, 15, 3, 1.3], [0, 17, 3.4, 1.6], [-1.12, 13, 3, 1.6], [1.12, 13, 3, 1.9], [-0.3, 12, 2.8, 2.3], [0.34, 12, 2.8, 2.5], [-1.5, 10, 2.2, 2], [1.5, 10, 2.2, 2.4], [0, 8.6, 2.6, 3.1]]) petal(a, l * s, w * s, sh);
    return p.bake(Math.round(cx), base);
  }
  // ---- crystals ----
  // a clump: one tall prism and a few leaning ones. rgb: its colour
  function crystal(rgb, seed, s = 1, n = 3) {
    const r = rng(seed), W = Math.round(26 * s) + 10, H = Math.round(32 * s) + 8, p = new Pair(W, H), cx = Math.round(W / 2), base = H - 5, C = [dim(rgb, 0.3), dim(rgb, 0.52), dim(rgb, 0.78), rgb, mix(rgb, [255, 255, 255], 0.45), mix(rgb, [255, 255, 255], 0.85)];
    const prism = (x0, h, w, lean, lift) => { for (let j = 0; j < h; j++) { const tip = h - j, hw = Math.min(w, tip * 0.62), c = x0 + lean * j; for (let i = -Math.ceil(hw); i <= Math.ceil(hw); i++) { if (Math.abs(i) > hw) continue; const u = i / (w || 1), f = tip < w * 1.6 ? 1 : 0, k = (u < -0.25 ? 4 : u < 0.35 ? 2.9 : 1.7) + f * (u < 0.1 ? 0.8 : -0.1) + lift + j / h * 0.5 + (hash(i, j >> 2, seed) > 0.9 ? 0.8 : 0); p.put(Math.round(c + i), base - j, dim(tone(C, k), 0.5), dim(tone(C, k), 0.5 + 0.3 * j / h)); } } };
    const side = [[-6.4, 0.46, -0.3], [6.2, 0.56, 0.26], [-3, 0.34, -0.12], [3.4, 0.3, 0.1], [0.6, 0.2, 0.04]];
    for (let i = 0; i < n - 1 && i < 4; i++) if (i < 2) prism(cx + side[i][0] * s, 26 * s * side[i][1] * (0.9 + r() * 0.3), 2.2 * s, side[i][2], -0.5);
    prism(cx, 27 * s, 3.5 * s, 0.02, 0); for (let i = 2; i < n; i++) prism(cx + side[i][0] * s, 26 * s * side[i][1], 1.8 * s, side[i][2], 0.3);
    for (let i = -7; i <= 7; i++) p.put(cx + Math.round(i * s), base + (Math.abs(i) < 5 ? 1 : 0), C[0], dim(rgb, 0.18));
    return p.outline(dim(rgb, 0.16)).bake(cx, base);
  }

  // ---- the little island of the old tree ----
  function treeIsle() {
    return isle({
      rx: 69, ry: 48, depth: 104, seed: 51, wob: 0.08, gold: 0.8, drip: 0.26, shard: 0.08, fringe: R.turf,
      top(x, y, d) { const leaf = hash(x >> 1, y, 52) > 0.965 - Math.max(0, 0.05 - Math.hypot(x, y * 1.4) / 900); return [leaf ? P.C.gold[3 + (x & 1)] : turf(x, y, 53, 1.5 - d * 1.1), leaf ? [70, 44, 10] : null]; },
      light(x, y, d, below, u) { if (below) return add([0.36, 0.3, 0.62], [0.6, 0.3, 0.08], smooth(-0.5, 0.8, u)); return add(add([0.52, 0.5, 0.86], [0.5, 0.34, 0.02], Math.pow(clamp(1.1 - d, 0, 1), 0.8)), [0.3, 0.14, 0], smooth(0, 1, u)); },
      after(p, cx, cy, light) { flowers(p, cx, cy, light, 34, 58, r => { const a = r() * 6.283, d = Math.sqrt(r()) * 0.88; return [Math.cos(a) * 64 * d, Math.sin(a) * 43 * d]; }); }
    });
  }

  // ---- the spirit fire: stones round the bright middle of the pond, and logs that hang above it ----
  function well() {
    const p = new Pair(58, 44), r = rng(4);
    for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + 0.2, x = Math.round(29 + Math.cos(a) * 21), y = Math.round(20 + Math.sin(a) * 14), w = 6 + Math.floor(r() * 3), h = 4 + (i & 1); for (let j = 0; j < h + 2; j++) for (let k = 0; k < w; k++) { if ((j === 0 || j === h + 1) && (k === 0 || k === w - 1)) continue; const c = tone(j > h - 1 ? R.slate : R.pale, j === 0 ? 4 : j > h - 1 ? 2 : 2.8 - k / w * 1.2 + r() * 0.6); p.put(x - (w >> 1) + k, y - (h >> 1) + j, c, j > 1 ? [60, 40, 34] : [24, 40, 66]); } }
    return p.bake(29, 20);
  }
  function hungLogs() {
    const p = new Pair(40, 24), W = ramp('#1c1640', '#30245e', '#4a3a84', '#6e5cae', '#9c8cd4');
    for (const s of [1, -1]) for (let i = -15; i <= 15; i++) for (let j = 0; j < 5; j++) { const x = 20 + i, y = Math.round(9 + i * 0.36 * s) + j, end = Math.abs(i) > 13, c = end ? [190, 176, 230] : tone(W, 3.4 - j * 0.8 + (hash(i >> 1, j, s + 3) - 0.5)); p.put(x, y, c, j > 2 ? [96, 178, 236] : j === 2 ? [40, 80, 130] : null); }
    return p.outline([14, 10, 34]).bake(20, 12);
  }
  // thin circles and a triangle of light, with room for the gems that go round them
  function geometry(r) {
    const n = r * 2 + 8, b = canvas(n, n), g = b.getContext('2d'), im = g.createImageData(n, n), d = im.data, c = n / 2, put = (x, y, a) => { const k = (Math.round(y) * n + Math.round(x)) * 4; d[k] = 214; d[k + 1] = 236; d[k + 2] = 255; d[k + 3] = Math.max(d[k + 3], a * 255); };
    for (const [q, a, dash] of [[r, 0.75, 0], [r - 6, 0.4, 7], [r * 0.62, 0.5, 0]]) for (let i = 0; i < q * 7; i++) { if (dash && Math.floor(i / dash) & 1) continue; const t = i / (q * 7) * 6.283; put(c + Math.cos(t) * q, c + Math.sin(t) * q, a); }
    const T = [[0, -r + 1], [r * 0.8, r * 0.5], [-r * 0.8, r * 0.5]], line = (p0, p1, a) => { for (let i = 0; i <= r * 2; i++) put(c + p0[0] + (p1[0] - p0[0]) * i / r / 2, c + p0[1] + (p1[1] - p0[1]) * i / r / 2, a); };
    line(T[0], T[1], 0.8); line(T[1], T[2], 0.45); line(T[2], T[0], 0.8); line(T[0], [r * 0.2, r * 0.66], 0.5); line(T[1], [r * 0.2, r * 0.66], 0.35); line(T[2], [r * 0.2, r * 0.66], 0.35);
    g.putImageData(im, 0, 0); return b;
  }

  // ---- the way home: a ring of gold standing on its step ----
  function gate() {
    const W = 62, H = 66, p = new Pair(W, H), cx = 31, cy = 32, G = R.gold;
    for (let y = -28; y <= 28; y++) for (let x = -23; x <= 23; x++) {
      const q = Math.hypot(x / 18.5, y / 24.5), w = (q - 1) * 20; if (w < -0.6 || w > 3.4) continue; const a = Math.atan2(y / 24.5, x / 18.5), k = w < 0.6 ? 5 : w > 2.6 ? 1.6 : 3 + Math.sin(a * 12) * 0.4 + (Math.cos(a + 0.9) * 0.9);
      p.put(cx + x, cy + y, tone(G, k), dim(w < 0.6 ? [255, 214, 140] : G[3], w < 0.6 ? 1 : 0.5));
    }
    const gem = (x, y, s, C) => { for (let j = -s; j <= s; j++) for (let i = -s; i <= s; i++) { const q = Math.abs(i) * 1.5 + Math.abs(j); if (q > s) continue; const c = q > s - 1 ? C[1] : i < 0 ? C[4] : C[3]; p.put(cx + x + i, cy + y + j, c, dim(c, 0.9)); } };
    gem(0, -27, 5, R.glass); gem(-22, 0, 4, R.glass); gem(22, 0, 4, R.glass);
    for (const s of [-1, 1]) for (let j = 0; j < 9; j++) for (let i = 0; i < 6 - Math.floor(j / 3); i++) p.put(cx + s * (15 - j * 0.6 + i) - (s < 0 ? 1 : 0), cy + 27 - j, tone(R.pale, 3 - i * 0.6 + (j > 7 ? 1 : 0)), dim(G[2], 0.2));
    return p.bake(cx, cy + 25);
  }

  // ---- steps of light between the islands ----
  // pts: a bent line in art pixels. Gives one plank every few pixels, squared to the way it runs
  function stairs(pts) {
    const out = [], P0 = []; for (let i = 0; i <= 60; i++) { const n = pts.length - 1, f = i / 60 * n, k = Math.min(n - 1, Math.floor(f)), t = f - k, q = j => pts[clamp(j, 0, n)], [a, b, c, d] = [q(k - 1), q(k), q(k + 1), q(k + 2)], cr = z => 0.5 * (2 * b[z] + (c[z] - a[z]) * t + (2 * a[z] - 5 * b[z] + 4 * c[z] - d[z]) * t * t + (3 * b[z] - a[z] - 3 * c[z] + d[z]) * t * t * t); P0.push([cr(0), cr(1)]); }
    let acc = 0; const gap = 7.6;
    for (let i = 1; i < P0.length; i++) {
      const [x0, y0] = P0[i - 1], [x1, y1] = P0[i], l = Math.hypot(x1 - x0, (y1 - y0) * 1.25); acc += l; if (acc < gap && i > 1) continue; acc = 0;
      let dx = x1 - x0, dy = (y1 - y0) / 0.72; const ll = Math.hypot(dx, dy) || 1; dx /= ll; dy /= ll;
      const nx = -dy, ny = dx, p = new Pair(36, 34), cx = 18, cy = 14, hw = 12, hl = 2.7;
      for (let y = -13; y <= 13; y++) for (let x = -16; x <= 16; x++) { const v = y / 0.72, a = x * dx + v * dy, b = x * nx + v * ny; if (Math.abs(a) > hl || Math.abs(b) > hw) continue; const edge = Math.abs(b) > hw - 1.8 || Math.abs(a) > hl - 1; const c = edge ? tone(R.gold, a < 0 ? 4.3 : 3) : tone(R.gold, Math.abs(b) < 5 ? 4 : 3.4); p.put(cx + x, cy + y, c, dim(c, edge ? 0.62 : 0.5)); }
      const tp = []; for (let x = 0; x < 36; x++) for (let y = 33; y >= 0; y--) if (p.b.has(x, y)) { tp.push([x, y]); break; }
      for (const [x, y] of tp) { p.put(x, y + 1, R.gold[1], dim(R.gold[1], 0.5)); p.put(x, y + 2, R.gold[0], dim(R.gold[0], 0.4)); }
      out.push({ sp: p.bake(cx, cy), x: x1 * 2, y: y1 * 2 });
    }
    return out;
  }

  // ---- trees ----
  // a wide old tree with its crown in layers, the sun low behind it
  function greatTree(seed, RT, s = 1, lamps = 0) {
    const r = rng(seed), W = Math.round(132 * s) + 8, H = Math.round(122 * s) + 8, b = new Buf(W, H), gl = new Buf(W, H), cx = Math.round(W * 0.48), base = H - 5, C = ramp('#1d1430', '#38223c', '#5c3844', '#8a5a4c', '#bb8455', '#e2b06e');
    const B = P.C.bark.slice(); for (let i = 0; i < 6; i++) P.C.bark[i] = C[i];
    limb(b, cx - 2, base, cx + 5 * s, base - 44 * s, 11 * s, 5.4 * s); for (const k of [-1, 1]) limb(b, cx - 1, base - 6, cx + k * 11 * s, base, 5 * s, 2);
    const arms = [[-40, -62, 4.2], [-22, -78, 3.6], [2, -86, 3.4], [27, -80, 3.8], [46, -64, 4]]; for (const [x, y, w] of arms) limb(b, cx + 4 * s, base - 40 * s, cx + x * s, base + y * s, w * s, 1.5);
    const puffs = [[-24, -92, 20, 11], [22, -97, 24, 12], [0, -105, 22, 11], [-47, -72, 19, 10], [50, -75, 20, 10], [-30, -78, 22, 11], [31, -82, 23, 11], [0, -88, 26, 12], [-54, -62, 12, 6], [58, -64, 11, 6], [-12, -70, 14, 6], [18, -70, 13, 6]];
    puffs.forEach(([x, y, rx, ry], i) => { const X = cx + (x + r() * 4) * s, Y = base + y * s; if (i) under(b, X - 1, Y + 5 * s, rx * s, ry * s * 0.7, RT[0], seed + i); clump(b, X, Y, rx * s, ry * s, RT, seed + i * 5, { jag: 0.2, bright: i < 3 ? 0.12 : 0 }); });
    b.rim(2, 0.75, 0.05); for (let i = 0; i < 6; i++) P.C.bark[i] = B[i];
    const lights = [];
    for (let i = 0; i < lamps; i++) { const x = Math.round(cx + (-50 + 104 * (i + 0.5) / lamps + (r() - 0.5) * 8) * s), y0 = Math.round(base - (62 + r() * 8) * s), n = Math.round((8 + r() * 20) * s); for (let j = 0; j < n; j++) b.put(x, y0 + j, C[1]); const c = [255, 214, 130]; for (const [i2, j] of [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]]) { b.put(x + i2, y0 + n + j, [255, 236, 180]); gl.put(x + i2, y0 + n + j, c); } lights.push([x - cx, y0 + n - base]); }
    const sp = bake(b, cx, base, gl); sp.lights = lights; return sp;
  }

  // ---------- the sky ----------
  const SKY = { w: 1180, h: 800, hz: 372 };                      // hz: where the sky meets the clouds
  const galaxyArm = (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(v, u); if (r > 1) return 0; const arm = 0.5 + 0.5 * Math.cos(2 * a + Math.log(r + 0.05) * 4.2); return clamp(Math.pow(1 - r, 1.3) * (0.35 + arm * 0.95) + Math.pow(clamp(1 - r / 0.3, 0, 1), 1.6) * 1.1, 0, 1.6); };
  function skyPaint() {
    const { w, h, hz } = SKY, cv = canvas(w, h), g = cv.getContext('2d'), im = g.createImageData(w, h), d = im.data;
    const up = [[-372, [9, 9, 34]], [-240, [18, 15, 58]], [-150, [36, 26, 90]], [-86, [74, 42, 118]], [-46, [132, 64, 132]], [-20, [206, 98, 130]], [-5, [250, 150, 122]], [0, [255, 192, 146]]], dn = [[0, [255, 190, 156]], [16, [226, 146, 160]], [60, [150, 100, 172]], [170, [86, 64, 146]], [430, [36, 30, 88]]];
    const at = (S, y) => { let i = 0; while (i < S.length - 2 && y > S[i + 1][0]) i++; return mix(S[i][1], S[i + 1][1], clamp((y - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1)); };
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) {
      const X = x - w / 2, Y = y - hz, cell = hash(x >> 1, y >> 1, 7) - 0.5; let c;
      if (Y < 0) {
        const warm = 0.62 + 0.38 * smooth(-420, 260, X); c = at(up, Y * (2 - warm) + cell * 9);
        // clouds of starlight, in a band leaning across the sky
        const band = Math.exp(-Math.pow((Y + 215 + X * 0.3) / 120, 2)), f = fbm(x / 74, y / 50, 81), f2 = fbm(x / 40 + 9, y / 30 + 9, 82), hi = smooth(-60, -150, Y), n = smooth(0.42, 0.78, f + cell * 0.05) * (0.3 + band) * hi;
        const tint = f2 > 0.55 ? [150, 70, 220] : f2 > 0.45 ? [70, 84, 220] : [40, 130, 200]; c = add(c, tint, n * 0.52); if (f > 0.62 && f2 > 0.5) c = add(c, [220, 90, 210], smooth(0.62, 0.86, f) * smooth(0.5, 0.62, f2) * 0.3 * hi);
        // long thin clouds over the sunset
        const st = noise(x / 90, Y / 4.5 + 90, 83); if (Y > -74 && st > 0.6) c = mix(c, [92, 48, 120], (st - 0.6) * 1.8 * smooth(-74, -30, Y) * smooth(0, -10, Y));
      } else c = at(dn, Y + cell * 12);
      d[k] = Math.round(c[0] / 7) * 7; d[k + 1] = Math.round(c[1] / 7) * 7; d[k + 2] = Math.round(c[2] / 7) * 7; d[k + 3] = 255;
    }
    const r = rng(9), dot = (x, y, c, a = 1) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h) return; const k = (y * w + x) * 4; d[k] += (c[0] - d[k]) * a; d[k + 1] += (c[1] - d[k + 1]) * a; d[k + 2] += (c[2] - d[k + 2]) * a; };
    for (let i = 0; i < 1300; i++) { const y = Math.pow(r(), 1.25) * (hz - 40), a = (0.25 + r() * 0.75) * smooth(hz - 30, hz - 150, y); dot(r() * w, y, [[255, 255, 255], [255, 212, 236], [190, 220, 255], [255, 232, 190]][i & 3], a); }
    g.putImageData(im, 0, 0); return cv;
  }
  function spiral() {                        // a far galaxy, warm in the middle
    const W = 132, H = 100, b = canvas(W, H), g = b.getContext('2d'), im = g.createImageData(W, H), d = im.data, Y = ramp('#2a1650', '#5a2a66', '#a8465c', '#e8754a', '#ffae5c', '#ffe09a', '#fffbe6'), t = -0.42, c = Math.cos(t), s = Math.sin(t);
    for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) { const X = x - W / 2, Q = y - H / 2, u = (X * c + Q * s) / 60, v = (-X * s + Q * c) / 34, n = noise(x / 4, y / 4, 3) - 0.5, q = galaxyArm(u, v) + n * 0.16 * (1 - Math.hypot(u, v)); if (q < 0.1) continue; const p = tone(Y, q * 5.4); d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = clamp(Math.floor(q * 9) / 5, 0, 1) * 255; }
    const r = rng(5); for (let i = 0; i < 70; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * 0.95, x = Math.round(W / 2 + (Math.cos(a) * 60 * c - Math.sin(a) * 34 * s) * q), y = Math.round(H / 2 + (Math.cos(a) * 60 * s + Math.sin(a) * 34 * c) * q), k = (y * W + x) * 4; d[k] = 255; d[k + 1] = 236; d[k + 2] = 214; d[k + 3] = 160 + r() * 95; }
    g.putImageData(im, 0, 0); return b;
  }
  function planet() {                        // a blue world inside a wide tilted ring
    const W = 196, H = 104, b = canvas(W, H), g = b.getContext('2d'), im = g.createImageData(W, H), d = im.data, cx = W / 2, cy = H / 2, t = -0.27, c = Math.cos(t), s = Math.sin(t), N = ramp('#120f36', '#1c1f58', '#2b3a80', '#4460a4', '#7494c4', '#b8cfe4'), K = ramp('#5a3560', '#93546a', '#d08a72', '#f4bd86', '#ffe6b0', '#fff8dc');
    const put = (x, y, p, a) => { const k = (y * W + x) * 4; d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = a * 255; };
    const ringAt = (x, y) => { const X = x - cx, Y = y - cy, u = (X * c + Y * s) / 92, v = (-X * s + Y * c) / 19, q = Math.hypot(u, v); if (q > 1 || q < 0.58) return null; const f = (q - 0.58) / 0.42, gap = f > 0.5 && f < 0.6; if (gap) return null; const n = noise(f * 22, 5, 3), k = 1.6 + n * 2.6 + (f < 0.5 ? 0.9 : -0.3) + u * 0.8; return [tone(K, k), f > 0.6 ? 0.62 + n * 0.2 : 0.95, v]; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = ringAt(x, y); if (q && q[2] < 0) put(x, y, q[0], q[1]); }
    for (let y = -31; y <= 31; y++) for (let x = -31; x <= 31; x++) { const q = Math.hypot(x, y) / 30; if (q > 1) continue; const nz = Math.sqrt(1 - q * q), l = x / 30 * 0.7 + y / 30 * 0.42 + nz * 0.42, band = noise((x * s - y * c) / 3.4 + 40, x / 40 + 9, 5) - 0.5; put(cx + x, cy + y, tone(N, 1 + l * 3.6 + band * 1.5 + (hash(x >> 1, y >> 1, 4) - 0.5) * 0.4), 1); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = ringAt(x, y); if (q && q[2] >= 0) put(x, y, q[0], q[1]); }
    g.putImageData(im, 0, 0); return b;
  }
  function moon(r, RT) { const b = new Buf(r * 2 + 3, r * 2 + 3); b.ell(r + 1, r + 1, r, r, (u, v) => tone(RT, 2 + u * 1.5 + v * 1 + noise(u * 4 + 9, v * 4 + 9, 3) * 1.4)); return bake(b, r, r).a; }

  // ---- the cloud sea: strips that repeat sideways, nearest last ----
  const CW = 720;
  function cloudStrip(seed, h, R0, RT, n) {
    const cv = canvas(CW, h), g = cv.getContext('2d'), im = g.createImageData(CW, h), d = im.data, r = rng(seed), heaps = [], low = Math.round(R0 * 2.2);
    for (let i = 0; i < n; i++) heaps.push({ x: (i + r() * 0.9) / n * CW * 1.0, y: R0 * (1.7 + r() * 1.7), r: R0 * (0.7 + r() * 0.75) });
    heaps.sort((a, b) => a.y - b.y);
    const put = (x, y, c) => { if (y < 0 || y >= h) return; const k = (y * CW + ((x % CW) + CW) % CW) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; };
    for (let x = 0; x < CW; x++) for (let y = low; y < h; y++) put(x, y, tone(RT, 0.7 + noise(x / 34, y / 7, seed) * 1.1 - y / h * 0.9));
    for (const q of heaps) {
      // each heap is a dome of puffs, wide and flat underneath, lit as one thing with a little light of each puff's own
      const wd = q.r * 1.9, ps = [], m = 11; for (let i = 0; i < m; i++) { const f = (i + 0.5) / m, a = Math.PI * (1 - f), rr = q.r * (0.34 + Math.sin(f * Math.PI) * 0.2 + r() * 0.12); ps.push([Math.cos(a) * wd * 0.82, -Math.sin(a) * q.r * (0.62 + r() * 0.2), rr]); }
      for (let i = 0; i < 9; i++) ps.push([(r() - 0.5) * wd * 1.5, -r() * q.r * 0.45, q.r * (0.36 + r() * 0.2)]); for (let i = 0; i < 8; i++) ps.push([(i / 7 - 0.5) * wd * 2, q.r * 0.16, q.r * (0.24 + r() * 0.1)]);
      ps.sort((a, b) => a[1] - b[1]);
      for (const [cx, cy, rr] of ps) for (let y = Math.floor(-rr); y <= rr; y++) for (let x = Math.floor(-rr * 1.15); x <= rr * 1.15; x++) {
        const u = x / rr / 1.15, v = y / rr, e = Math.hypot(u, v); if (e > 1 + (noise((q.x + cx + x) / 2.6 + 90, (q.y + cy + y) / 2.6 + 90, 5) - 0.5) * 0.14) continue; const Y = cy + y; if (Y > q.r * 0.34) continue;
        const own = u * 0.42 - v * 0.75, all = (cx + x) / wd * 0.5 - Y / q.r * 1.05 - 0.1; put(Math.round(q.x + cx + x), Math.round(q.y + Y), tone(RT, 1.35 + own * 1.15 + all * 1.75 + (noise((q.x + x) / 3 + 70, (q.y + y) / 2 + 70, seed) - 0.5) * 0.5));
      }
    }
    g.putImageData(im, 0, 0); return cv;
  }
  const CLOUDS = [
    ramp('#b9729e', '#d28ca8', '#eaa8ae', '#f9c6b4', '#ffe0c6'), ramp('#81579e', '#9e6cab', '#be86b6', '#dda4ba', '#f8c8c0'),
    ramp('#58438e', '#7055a0', '#8f6cb0', '#b48abc', '#e0aec4'), ramp('#3c327a', '#50428e', '#6a55a0', '#8c70b2', '#ba96c6'), ramp('#282464', '#373078', '#4a3f8c', '#64549e', '#8a73b4')
  ];
  const ROWS = [{ y: -4, h: 60, r: 7, n: 66, sp: 1.1, k: 0.1 }, { y: 22, h: 90, r: 13, n: 40, sp: 1.8, k: 0.15 }, { y: 62, h: 140, r: 22, n: 27, sp: 2.8, k: 0.22 }, { y: 128, h: 210, r: 34, n: 19, sp: 4.2, k: 0.32 }, { y: 232, h: 460, r: 52, n: 14, sp: 6, k: 0.46 }];

  // ---- far islands, one above another, with rings of light between them ----
  function miniIsle(RT, w, h, seed) {
    const p = new Pair(w + 8, h + 34), cx = (w + 8) / 2, cy = 17, r = rng(seed);
    for (let x = -w / 2; x < w / 2; x++) { const u = x / (w / 2), f = Math.sqrt(Math.max(0, 1 - u * u)), n = Math.floor(Math.pow(f, 1.2) * h * (0.55 + noise(x / 2.4 + 40, 3, seed) * 0.6)); for (let j = 0; j < n; j++) p.put(cx + x, cy + f * 3 + j, tone(RT, 2.4 + u * 1.1 - j / h * 2.4 + (noise(x / 1.4 + 40, j / 7, seed) - 0.5) * 1.6), dim(RT[2], 0.25)); if (r() > 0.8 && f > 0.4) for (let j = 0; j < 7 + r() * 9; j++) p.put(cx + x, cy + f * 3 + n + j, tone(RT, 4 - j / 5), dim(RT[4], 0.6)); }
    p.b.ell(cx, cy + 1, w / 2, 4.4, (u, v) => tone(RT, 3.4 + u * 0.7 - v * 0.6));
    for (let i = 0; i < 7; i++) { const x = cx + (r() - 0.5) * w * 0.62, q = 4 + r() * 5; for (let j = 0; j < q; j++) for (let k = -Math.floor(q - j) * 0.8; k <= (q - j) * 0.8; k++) p.put(Math.round(x + k), cy + 1 - j + Math.floor(i / 3), tone(RT, k > 0 ? 4.4 : 3), null); }
    return p.bake(cx, cy);
  }
  function halo(r, c) {                      // a ring of light seen face on
    const n = r * 2 + 18, b = canvas(n, n), g = b.getContext('2d'), im = g.createImageData(n, n), d = im.data;
    for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++, k += 4) { const q = Math.abs(Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) - r), a = q < 1.3 ? 1 : q < 2.6 ? 0.75 : q < 8 ? 0.34 * (1 - (q - 2.6) / 5.4) : 0, w = q < 1.3 ? 1 : 0; if (!a) continue; d[k] = c[0] + (255 - c[0]) * w; d[k + 1] = c[1] + (255 - c[1]) * w; d[k + 2] = c[2] + (255 - c[2]) * w; d[k + 3] = a * 255; }
    g.putImageData(im, 0, 0); return b;
  }

  return { R, POND, DISC, SKY, CW, ROWS, CLOUDS, pondAt, mainIsle, galaxy, spireIsle, spires, discIsle, star, gardenIsle, treeIsle, well, hungLogs, geometry, lotus, crystal, gate, stairs, greatTree, skyPaint, spiral, planet, moon, cloudStrip, miniIsle, halo };
})();
