/* Campfire, pixel edition: every tree, tent, stone and friend is drawn here, pixel by pixel, when the page loads.
   No image files. One art pixel covers two world units, so the game's map, paths and collisions are unchanged.

   Every sprite comes in three layers, so the light in the game can change:
     a  its own colours, before any light
     s  what the low evening sun adds (black where no sun reaches, solid everywhere the sprite is, so it hides what's behind)
     m  the same for moonlight
*/
window.PixelArt = (function () {
  'use strict';
  const U = 2;                                   // world units per art pixel
  const SUN = [0.96, 0.6, 0.2], MOON = [0.2, 0.3, 0.52];
  const SHX = -0.93, SHY = 0.37;                 // which way long evening shadows fall

  // ---------- helpers ----------
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const ramp = (...hs) => hs.map(hex);
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(x, y, s) { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1440662683) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967296; }
  function noise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return lerp(lerp(hash(xi, yi, s), hash(xi + 1, yi, s), u), lerp(hash(xi, yi + 1, s), hash(xi + 1, yi + 1, s), u), v);
  }
  const fbm = (x, y, s) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 7) * 0.3 + noise(x * 4.3, y * 4.3, s + 13) * 0.15;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // ---------- palettes, dark to light ----------
  const C = {
    pine: ramp('#12303f', '#174a4c', '#1f6a4c', '#2f8a55', '#4aa862', '#86c86c'),
    teal: ramp('#13293f', '#17434f', '#1f5f63', '#2c7d77', '#4a9c88', '#86c09a'),
    blue: ramp('#141f3a', '#1b3853', '#25546b', '#357184', '#559297', '#8fb9a8'),
    sage: ramp('#1c2f3c', '#2a4c4c', '#3c6b57', '#588a63', '#82aa72', '#b4cb86'),
    leaf: ramp('#1f3d4c', '#2f5c50', '#4a7442', '#6d9444', '#98b148', '#cfd860'),
    olive: ramp('#24404c', '#3e5f4c', '#68743a', '#939438', '#bfb242', '#ead95c'),
    gold: ramp('#2a4450', '#4c6248', '#8c7f34', '#c89c2c', '#ecc037', '#fbe168'),
    maple: ramp('#4a2838', '#83392c', '#b85a22', '#e07a1e', '#f79c2c', '#ffc656'),
    rust: ramp('#44263c', '#763634', '#a04a2c', '#c4602c', '#e2813a', '#f7ad5c'),
    bark: ramp('#2b1c2e', '#4a2d34', '#6f4539', '#965e42', '#bd7f52', '#dba56e'),
    wood: ramp('#33202a', '#583628', '#7e4f30', '#a56c3d', '#c98f52', '#e6b878'),
    rock: ramp('#40384a', '#665a62', '#8d7e72', '#b3a184', '#d3c39a', '#efe3c0'),
    grey: ramp('#33323f', '#51505c', '#73727a', '#97958f', '#b9b5a6', '#dcd6c2'),
    sand: ramp('#8a5038', '#a8683e', '#be7e49', '#d29357', '#e2aa6a', '#f0c48c'),
    red: ramp('#3a1524', '#6e2230', '#a8353a', '#d3524a', '#ea7a62', '#f8ae8c'),
    cloth: ramp('#5b4138', '#8a6a52', '#bd9a70', '#dfc493', '#f2e0b4', '#fdf4d8')
  };

  // ---------- a picture being painted ----------
  class Buf {
    constructor(w, h) { this.w = w; this.h = h; this.c = new Uint8ClampedArray(w * h * 4); this.l = new Float32Array(w * h); }
    has(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.c[(y * this.w + x) * 4 + 3] > 0; }
    put(x, y, c, lit = 0) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = y * this.w + x, k = i * 4; this.c[k] = c[0]; this.c[k + 1] = c[1]; this.c[k + 2] = c[2]; this.c[k + 3] = 255; this.l[i] = lit; }
    del(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = y * this.w + x; this.c[i * 4 + 3] = 0; this.l[i] = 0; }
    rect(x, y, w, h, c, lit) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c, lit); }
    // rows of [from, to] pixels, starting at row y
    rows(y, list, c, lit) { list.forEach((r, j) => { if (r) for (let x = r[0]; x <= r[1]; x++) this.put(x, y + j, typeof c === 'function' ? c(x, y + j) : c, lit); }); }
    ell(cx, cy, rx, ry, c, lit) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v <= 1) this.put(x, y, typeof c === 'function' ? c(u, v, x, y) : c, typeof lit === 'function' ? lit(u, v) : lit); } }
    line(x0, y0, x1, y1, c, lit) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) this.put(Math.round(lerp(x0, x1, i / n)), Math.round(lerp(y0, y1, i / n)), c, lit); }
    outline(c) {
      const add = [];
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.has(x, y) && (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1))) add.push([x, y]);
      for (const [x, y] of add) this.put(x, y, c, 0);
      return this;
    }
    // evening sun from the right: the right-hand edge of every row catches it
    rim(w = 3, k = 1, base = 0.12) {
      for (let y = 0; y < this.h; y++) {
        let run = 0;
        for (let x = this.w - 1; x >= 0; x--) {
          if (!this.has(x, y)) { run = 0; continue; }
          run++;
          const i = y * this.w + x, v = run <= w ? 1 : run <= w * 2 ? 0.5 : base;
          this.l[i] = Math.max(this.l[i], v * k);
        }
      }
      return this;
    }
  }
  // turn a painted Buf into the three layers. glow: a second Buf of light that's always on (lit windows, lamps)
  function bake(b, ax, ay, glow) {
    const out = { w: b.w, h: b.h, ax, ay }, n = b.w * b.h;
    for (const key of ['a', 's', 'm']) {
      const cv = canvas(b.w, b.h), g = cv.getContext('2d'), im = g.createImageData(b.w, b.h), d = im.data;
      const T = key === 's' ? SUN : MOON;
      for (let i = 0, k = 0; i < n; i++, k += 4) {
        if (!b.c[k + 3]) continue;
        d[k + 3] = 255;
        if (key === 'a') { d[k] = b.c[k]; d[k + 1] = b.c[k + 1]; d[k + 2] = b.c[k + 2]; }
        else {
          const l = b.l[i];
          let r = b.c[k] * T[0] * l, q = b.c[k + 1] * T[1] * l, u = b.c[k + 2] * T[2] * l;
          if (glow && glow.c[k + 3]) { r += glow.c[k]; q += glow.c[k + 1]; u += glow.c[k + 2]; }
          d[k] = r; d[k + 1] = q; d[k + 2] = u;
        }
      }
      g.putImageData(im, 0, 0); out[key] = cv;
    }
    return out;
  }
  function flip(b) { const o = new Buf(b.w, b.h); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const i = y * b.w + x, j = y * b.w + (b.w - 1 - x); for (let k = 0; k < 4; k++) o.c[j * 4 + k] = b.c[i * 4 + k]; o.l[j] = b.l[i]; } return o; }

  // ---------- foliage ----------
  // one leafy clump: soft form light from above, broken into little leaf-shaped cells
  function clump(b, cx, cy, rx, ry, R, seed, o = {}) {
    const jag = o.jag === undefined ? 0.17 : o.jag, bright = o.bright || 0;
    for (let y = Math.floor(cy - ry * 1.3); y <= cy + ry * 1.3; y++) for (let x = Math.floor(cx - rx * 1.3); x <= cx + rx * 1.3; x++) {
      const row = Math.floor(y / 2), n = hash(Math.floor((x + (row & 1)) / 2), row, seed) * 2 - 1, n2 = hash(Math.floor((x + 1) / 3), Math.floor((y + 1) / 3), seed + 5) * 2 - 1;
      const dx = (x - cx) / rx, dy = (y - cy) / ry, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
      if (d > 1 + Math.sin(a * 5 + seed) * 0.06 + Math.sin(a * 8 + seed * 2.3) * 0.05 + n * jag) continue;
      const nz = Math.sqrt(Math.max(0, 1 - d * d));
      const v = dx * 0.3 - dy * 0.78 + nz * 0.32 + n * 0.16 + n2 * 0.17 + bright;
      const sun = dx * 0.62 - dy * 0.62 + nz * 0.22 + n * 0.2 + n2 * 0.2;
      const i = v < -0.42 ? 0 : v < -0.05 ? 1 : v < 0.3 ? 2 : v < 0.62 ? 3 : v < 0.98 ? 4 : 5;
      b.put(x, y, R[i], sun < 0.34 ? 0 : sun < 0.58 ? 0.45 : sun < 0.8 ? 0.85 : 1);
    }
  }
  // the dark gap a clump leaves on whatever is under it
  function under(b, cx, cy, rx, ry, col, seed) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const u = (x - cx) / rx, v = (y - cy) / ry, n = hash(x >> 1, y >> 1, seed) * 0.35;
      if (u * u + v * v < 1 - n && b.has(x, y)) b.put(x, y, col, 0);
    }
  }
  function limb(b, x0, y0, x1, y1, w0, w1, R = C.bark) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let i = 0; i <= n; i++) {
      const k = i / n, x = lerp(x0, x1, k), y = lerp(y0, y1, k), w = lerp(w0, w1, k);
      for (let j = Math.round(-w / 2); j <= Math.round(w / 2); j++) {
        const u = w ? j / w : 0, t = hash(Math.round(x + j), Math.round(y) >> 2, 3) * 0.24;
        b.put(Math.round(x + j), Math.round(y), R[clamp(Math.floor(1.4 + (u + 0.5) * 2.7 + t * 2), 0, 4)], u > 0.1 ? 0.9 : 0.1);
      }
    }
  }
  // a round-headed tree: a forked trunk and a handful of puffs, the top ones over the lower ones
  function roundTree(seed, R, size) {
    const r = rng(seed), W = 60, H = 84, b = new Buf(W, H), cx = 30, base = 80, s = size;
    const th = 18 * s;
    limb(b, cx, base, cx + (r() - 0.5) * 4, base - th, 7 * s, 4.2 * s);
    for (const k of [-1, 1]) b.put(cx + k * Math.round(4.5 * s), base, C.bark[1]), b.put(cx + k * Math.round(3.5 * s), base - 1, C.bark[k > 0 ? 3 : 1], k > 0 ? 0.8 : 0);
    const forks = [[-14 * s, -26 * s], [13 * s, -29 * s], [1, -40 * s]];
    forks.forEach(([x, y]) => limb(b, cx, base - th + 3, cx + x, base + y, 3.4 * s, 1.6 * s));
    const puffs = [
      [-14 + r() * 3, -24 + r() * 4, 12.5, 9], [14 - r() * 3, -26 + r() * 5, 12.5, 9.5], [0 + r() * 5 - 2, -30, 12, 9],
      [-10 + r() * 3, -39 + r() * 3, 13, 10], [10 - r() * 3, -41 + r() * 3, 12.5, 10], [0 + r() * 4 - 2, -52 + r() * 3, 12.5, 10]
    ];
    if (r() < 0.6) puffs.unshift([(r() < 0.5 ? -1 : 1) * (18 + r() * 2), -18 + r() * 3, 7.5, 6]);
    puffs.forEach(([x, y, rx, ry], i) => {
      const px = cx + x * s, py = base + y * s;
      if (i) under(b, px - 1.5, py + 4 * s, rx * s * 1.02, ry * s * 1.05, R[0], seed + i);
      clump(b, px, py, rx * s, ry * s, R, seed + i * 11, { bright: (i - 3) * 0.05 });
    });
    return bake(b, cx, base);
  }
  // an open, airy tree: little separate puffs on bare forked branches
  function airyTree(seed, R, size) {
    const r = rng(seed), W = 60, H = 90, b = new Buf(W, H), cx = 30, base = 86, s = size, tips = [];
    const top = 40 * s;
    limb(b, cx, base, cx + (r() - 0.5) * 5, base - top, 4.6 * s, 2.4 * s);
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1, y0 = base - top * (0.52 + i * 0.09), x1 = cx + side * (9 + r() * 10) * s, y1 = y0 - (9 + r() * 12) * s;
      limb(b, cx, y0, x1, y1, 2 * s, 1); tips.push([x1, y1]);
    }
    tips.push([cx, base - top - 12 * s]); tips.push([cx - 6 * s, base - top - 4 * s]); tips.push([cx + 7 * s, base - top - 6 * s]);
    tips.sort((p, q) => q[1] - p[1]);
    tips.forEach(([x, y], i) => {
      const rr = (6 + r() * 3.4) * s;
      under(b, x - 1, y + 3 * s, rr, rr * 0.75, R[0], seed + i);
      clump(b, x, y, rr, rr * 0.78, R, seed + i * 7, { jag: 0.24 });
    });
    return bake(b, cx, base);
  }
  // a fir: ragged skirts of branches, each one shading the next
  function fir(seed, R, half, height, tiers) {
    const r = rng(seed), W = half * 2 + 10, H = height + 8, b = new Buf(W, H), cx = Math.floor(W / 2), base = H - 5;
    limb(b, cx, base, cx, base - 14, Math.max(4, half * 0.32), 3);
    const top = base - height + 3;
    for (let i = 0; i < tiers; i++) {
      const k0 = i / tiers, k1 = (i + 1) / tiers;
      const by = base - 6 - (height - 12) * k0, w = lerp(half, 3.4, Math.pow(k0, 0.9)) * (0.94 + r() * 0.12);
      const ay = Math.max(top, base - 6 - (height - 12) * k1 - (height / tiers) * 0.85), droop = lerp(3.4, 1, k0);
      const teeth = []; for (let x = 0; x <= W; x++) teeth.push(0);
      let x = -2; while (x < W) { const tw = 3 + Math.floor(r() * 3), dp = 1.4 + r() * 3.2; for (let q = 0; q < tw; q++) if (x + q >= 0) teeth[x + q] = dp * (1 - Math.abs((q + 0.5) / tw * 2 - 1)); x += tw; }
      const edge = [];
      for (let px = 0; px < W; px++) {
        const u = (px - cx) / w; if (Math.abs(u) > 1) { edge.push(null); continue; }
        edge.push([ay + Math.pow(Math.abs(u), 0.86) * (by - ay) * 0.93, by + droop * u * u - 2.4 + teeth[px]]);
      }
      // shadow on the skirt below
      if (i) edge.forEach((e, px) => { if (e) for (let y = Math.floor(e[1]) - 1; y < e[1] + 3.6 - Math.abs(px - cx) * 0.05; y++) if (b.has(px, y)) b.put(px, y, R[0], 0); });
      edge.forEach((e, px) => {
        if (!e) return;
        const u = (px - cx) / w, off = hash(px, i, seed) * 3;
        for (let y = Math.ceil(e[0]); y <= e[1]; y++) {
          const q = (y - e[0]) / Math.max(1, e[1] - e[0]);
          const n = hash(px >> 1, Math.floor((y + off) / 3), seed + i) * 2 - 1, n2 = hash(Math.floor((px + 2 * i) / 4), Math.floor(y / 4), seed + i + 9) * 2 - 1;
          const v = 0.12 + q * 0.42 + u * 0.34 + n * 0.2 + n2 * 0.24 + k0 * 0.16;
          const sun = u * 0.72 + q * 0.25 + n * 0.22 + n2 * 0.3 + k0 * 0.3;
          b.put(px, y, R[v < -0.08 ? 0 : v < 0.14 ? 1 : v < 0.42 ? 2 : v < 0.7 ? 3 : v < 0.98 ? 4 : 5], sun < 0.42 ? 0 : sun < 0.62 ? 0.42 : sun < 0.86 ? 0.8 : 1);
        }
      });
    }
    b.put(cx, top - 1, R[3], 1); b.put(cx, top - 2, R[2], 0.8);
    return bake(b, cx, base);
  }
  // a tall, narrow tree like a stack of soft clumps
  function column(seed, R, half, height) {
    const r = rng(seed), W = half * 2 + 12, H = height + 8, b = new Buf(W, H), cx = Math.floor(W / 2), base = H - 4;
    limb(b, cx, base, cx, base - 12, 4, 3);
    const n = Math.round(height / 7);
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), rr = half * (1 - Math.pow(k, 2) * 0.55) * (0.86 + r() * 0.2), y = base - 9 - (height - 15) * k, x = cx + (r() - 0.5) * half * 0.55 * (1 - k * 0.6);
      if (i) under(b, x - 1, y + 4, rr, rr * 0.7, R[0], seed + i);
      clump(b, x, y, rr, rr * 0.74, R, seed + i * 5, { jag: 0.14, bright: k * 0.12 });
    }
    return bake(b, cx, base);
  }
  function bush(seed, R, s = 1) {
    const r = rng(seed), b = new Buf(36, 24), cx = 18, base = 21;
    const ps = [[-7, -4, 6, 5], [7, -5, 6.5, 5], [0, -8, 7.5, 6]];
    ps.forEach(([x, y, rx, ry], i) => { const px = cx + x * s + r() * 2, py = base + y * s; if (i) under(b, px - 1, py + 3, rx * s, ry * s, R[0], seed + i); clump(b, px, py, rx * s, ry * s, R, seed + i * 3, { jag: 0.24 }); });
    return bake(b, cx, base);
  }
  function stump(seed, axe) {
    const b = new Buf(26, 24), cx = 11, base = 20;
    b.rows(base - 5, [[cx - 6, cx + 6], [cx - 6, cx + 6], [cx - 7, cx + 7], [cx - 7, cx + 7], [cx - 6, cx + 6], [cx - 8, cx - 4]], (x, y) => C.bark[clamp(1 + Math.floor((x - cx + 7) / 5 + hash(x, 0, seed) * 0.9), 0, 4)]);
    b.rows(base, [[cx + 4, cx + 8]], C.bark[2]);
    b.ell(cx, base - 6, 6.6, 3.5, (u, v) => { const d = u * u + v * v; return d > 0.78 ? C.bark[4] : d > 0.4 ? C.sand[4] : d > 0.18 ? C.sand[2] : d > 0.05 ? C.sand[4] : C.sand[1]; }, 0.75);
    b.rim(3, 0.9);
    if (axe) { b.line(cx + 1, base - 7, cx + 9, base - 15, C.wood[4], 0.8); b.line(cx + 2, base - 7, cx + 10, base - 15, C.wood[2], 0.5); b.rect(cx - 1, base - 9, 4, 3, C.grey[4], 0.9); b.rect(cx - 2, base - 8, 2, 3, C.grey[2], 0.4); }
    return bake(b, cx, base);
  }
  function boulder(seed, w, h, R = C.rock) {
    const W = Math.ceil(w * 2 + 6), H = Math.ceil(h * 2 + 6), b = new Buf(W, H), cx = W / 2, cy = H - 3 - h * 0.8;
    const cut = hash(seed, 1, 1) * 2 - 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x - cx) / w, v = (y - cy) / h, a = Math.atan2(v, u);
      if (Math.hypot(u, v) > 0.92 + Math.sin(a * 3 + seed) * 0.08 + Math.sin(a * 5 + seed * 2) * 0.05 || y > H - 3) continue;
      const n = noise(x / 3.2, y / 2.6, seed) * 2 - 1, facet = u * 0.5 + v * 0.2 > cut * 0.2 ? 0.16 : -0.1;
      const k = -v * 0.75 + u * 0.22 + n * 0.28 + facet;
      b.put(x, y, R[k < -0.5 ? 0 : k < -0.15 ? 1 : k < 0.2 ? 2 : k < 0.55 ? 3 : k < 0.9 ? 4 : 5], u * 0.7 - v * 0.6 + n * 0.3 > 0.35 ? 0.9 : 0);
    }
    if (hash(seed, 2, 2) < 0.6) for (let i = 0; i < w * 3; i++) { const x = Math.round(cx - w * 0.7 + hash(i, 3, seed) * w), y = Math.round(H - 4 - hash(i, 4, seed) * h * 0.6); if (b.has(x, y)) b.put(x, y, C.leaf[2 + (i % 3)], 0.2); }
    return bake(b, Math.round(cx), H - 3);
  }

  function standingStone(seed, glyph, R = C.grey) {
    const W = 24, H = 36, b = new Buf(W, H), cx = 11, base = 32, hgt = 27, lean = (hash(seed, 3, 1) - 0.5) * 2.4, cut = hash(seed, 5, 2) > 0.5 ? 1 : -1;
    for (let y = 0; y <= hgt; y++) {
      const k = y / hgt, half = 7.4 - k * 1.3 - (k > 0.8 ? Math.pow((k - 0.8) / 0.2, 1.6) * 4.6 : 0) + (noise(y / 5, seed, 3) - 0.5) * 1.6, mid = cx + lean * k + (k > 0.84 ? cut * 1.2 : 0);
      for (let x = Math.round(mid - half); x <= Math.round(mid + half); x++) {
        const u = (x - mid) / half, n = noise(x / 2.6, y / 3.4, seed) - 0.5, face = u > 0.42 ? -1.1 : u < -0.7 ? -0.5 : 0.35;
        b.put(x, base - y, R[clamp(Math.round(2.9 + face + n * 2.1 + (k > 0.86 ? 1 : 0) - (k < 0.12 ? 0.8 : 0)), 0, 5)], u > 0.42 ? 0.95 : k > 0.86 ? 0.7 : 0.22 + n * 0.3);
      }
    }
    for (const [x0, y0, x1, y1] of glyph) { b.line(Math.round(cx - 1 + x0 * 4.4 + 1), Math.round(base - 15 + y0 * 6), Math.round(cx - 1 + x1 * 4.4 + 1), Math.round(base - 15 + y1 * 6), dim(R[0], 0.8), 0); }
    for (let i = 0; i < 26; i++) { const x = cx - 7 + Math.floor(hash(i, 1, seed) * 15), y = base - Math.floor(Math.pow(hash(i, 2, seed), 2) * 9); if (b.has(x, y)) b.put(x, y, C.leaf[2 + (i % 3)], 0.3); }
    b.outline(hex('#262236'));
    return bake(b, cx, base);
  }

  // ---------- camp furniture ----------
  function tent(kind) {
    const R = kind ? C.gold : C.red, S = C.cloth, b = new Buf(82, 62), glow = new Buf(82, 62), ox = 34, base = 55;
    // roof panel running back to the right, in broad stripes
    for (let y = 0; y <= 41; y++) {
      const k = y / 41, x0 = ox - 13 + 14 * k, x1 = ox + 21 + 17 * k;
      for (let x = Math.round(x0); x <= x1; x++) {
        const u = (x - x0) / (x1 - x0), stripe = Math.floor(u * 6) % 2, fold = Math.sin(u * 19 + k * 1.5) * 0.35 + noise(x / 4, y / 5, 5) * 0.5;
        const RR = stripe ? S : R, v = 3.1 - k * 0.9 + fold * 0.9 - (y > 38 ? 1.2 : 0) - (y < 2 ? -1 : 0);
        b.put(x, base - 41 + y, RR[clamp(Math.round(v), 0, 5)], 0.55 + (1 - k) * 0.35 + fold * 0.2);
      }
    }
    // front: two flaps tied open, lamplight inside
    for (let y = 0; y <= 41; y++) {
      const k = y / 41, l = ox - 13 - 17 * k, r = ox - 13 + 15 * k, ol = ox - 13 - 9 * smooth(0.28, 1, k), or = ox - 13 + 7.5 * smooth(0.28, 1, k);
      for (let x = Math.round(l); x <= r; x++) {
        const Y = base - 41 + y;
        if (k > 0.3 && x > ol && x < or) {
          const q = 1 - Math.hypot((x - (ox - 13)) / 11, (k - 0.82) * 1.7), c = q > 0.62 ? hex('#ffd98a') : q > 0.36 ? hex('#f2a64e') : q > 0.1 ? hex('#b2642f') : hex('#5c3028');
          b.put(x, Y, hex('#4a2a28'), 0); glow.put(x, Y, dim(c, 0.86)); continue;
        }
        const side = x < ox - 13 ? -1 : 1, edge = Math.abs(x - (side < 0 ? ol : or)) < 1.6 && k > 0.3;
        b.put(x, Y, edge ? S[4] : R[clamp(Math.round(2.6 + side * 0.5 - k * 0.7 + noise(x / 3, y / 6, 8) * 1.2), 0, 5)], side > 0 ? 0.35 : 0.08);
      }
    }
    b.rect(ox - 14, base - 46, 2, 6, C.wood[3], 0.6); b.rect(ox + 20, base - 45, 2, 5, C.wood[3], 0.8);
    b.rect(ox - 12, base - 46, 6, 3, C.maple[3], 0.8); b.put(ox - 7, base - 46, C.maple[4], 1); b.put(ox - 6, base - 44, C.maple[2], 0.4);
    b.outline(hex('#3a2230'));
    b.line(ox - 13, base - 40, ox - 33, base + 1, S[3], 0.3); b.line(ox + 22, base - 38, ox + 45, base + 1, S[4], 0.6);
    for (const x of [ox - 33, ox + 45]) { b.rect(x - 1, base - 1, 2, 4, C.wood[2], 0.4); }
    // a patch and stitches
    b.rect(ox + 14, base - 20, 6, 6, S[2], 0.5); for (let i = 0; i < 6; i += 2) { b.put(ox + 14 + i, base - 21, S[5], 0.6); b.put(ox + 14 + i, base - 14, S[5], 0.6); }
    return bake(b, ox, base, glow);
  }
  function lampPost(h = 24, tilt = 0) {
    const b = new Buf(20, h + 12), glow = new Buf(20, h + 12), cx = 7, base = h + 8;
    limb(b, cx, base, cx + tilt, base - h, 2.4, 2, C.wood);
    b.rect(cx - 1 + tilt, base - h, 9, 2, C.wood[3], 0.8); b.line(cx + 1 + tilt, base - h + 5, cx + 5 + tilt, base - h + 1, C.wood[1]);
    b.rect(cx - 2, base - 1, 5, 2, C.rock[2], 0.4);
    const lx = cx + 5 + tilt, ly = base - h + 3;
    b.rect(lx - 1, ly, 4, 1, C.grey[1]); b.rect(lx - 2, ly + 1, 6, 6, C.grey[1]); b.rect(lx - 1, ly + 7, 4, 1, C.grey[1]);
    b.rect(lx - 1, ly + 2, 4, 4, [0, 0, 0]);
    glow.rect(lx - 1, ly + 2, 4, 4, hex('#ff9e2e')); glow.rect(lx, ly + 3, 2, 2, hex('#ffe48a'));
    b.outline(hex('#2f1f2c'));
    return Object.assign(bake(b, cx, base, glow), { lamp: [(lx + 1 - cx) * U, (ly + 4 - base) * U] });
  }
  function barrel() {
    const b = new Buf(20, 24), cx = 10, base = 21;
    b.rows(base - 15, [[5, 14], [4, 15], [4, 15], [3, 16], [3, 16], [3, 16], [3, 16], [3, 16], [3, 16], [3, 16], [3, 16], [4, 15], [4, 15], [5, 14]], (x, y) => { const hoop = y === base - 12 || y === base - 4; const u = (x - 3) / 13; return hoop ? C.grey[u > 0.6 ? 3 : 1] : C.wood[clamp(Math.floor(1 + Math.sin(u * 3) * 1.7 + (x % 4 === 0 ? -1 : 0) + u * 0.8), 0, 4)]; });
    b.ell(cx - 0.5, base - 15, 5.5, 2.6, (u, v) => u * u + v * v > 0.62 ? C.wood[4] : C.wood[0], 0.6);
    b.rim(3, 0.9); b.outline(hex('#2f1f2c'));
    return bake(b, cx, base);
  }
  function crate(top) {
    const b = new Buf(24, 28), base = 25;
    b.rect(3, base - 13, 17, 13, C.wood[3], 0.2);
    for (let y = 0; y < 13; y++) for (let x = 0; x < 17; x++) { const e = x < 2 || x > 14 || y < 2 || y > 10, pl = y % 4 === 1; b.put(3 + x, base - 13 + y, C.wood[e ? (y < 2 ? 4 : 3) : pl ? 1 : 2 + (hash(x >> 2, y >> 2, 4) > 0.6 ? 1 : 0)], x > 13 ? 0.9 : 0.15); }
    b.rows(base - 17, [[5, 21], [4, 20], [4, 20], [3, 19]], (x, y) => C.wood[(x + y) % 5 === 0 ? 2 : 4], 0.7);
    for (let y = 0; y < 13; y++) b.rect(20, base - 15 + y, 2 - (y > 10 ? 1 : 0), 1, C.wood[1], 0.9);
    if (top === 'pumpkin') { b.ell(11, base - 19, 5.5, 4.2, (u) => C.maple[clamp(Math.floor(3 + Math.cos(u * 9) * 0.9), 1, 4)], u => u > 0 ? 0.9 : 0.2); b.rect(11, base - 25, 2, 3, C.leaf[2], 0.5); }
    b.outline(hex('#2f1f2c'));
    return bake(b, 11, base);
  }
  function woodpile() {
    const b = new Buf(40, 26), base = 22;
    [[7, 0], [15, 0], [23, 0], [31, 0], [11, 1], [19, 1], [27, 1], [15, 2], [23, 2]].forEach(([x, r], i) => {
      const y = base - 4 - r * 6;
      b.ell(x, y, 4.4, 3.8, (u, v) => { const d = u * u + v * v; return d > 0.66 ? C.bark[2] : d > 0.3 ? C.sand[3] : d > 0.12 ? C.sand[1] : C.sand[4]; }, u => u > 0.1 ? 0.8 : 0.25);
    });
    for (let y = base - 15; y < base; y++) for (let x = 5; x < 34; x++) if (!b.has(x, y) && b.has(x - 1, y) + b.has(x + 1, y) + b.has(x - 2, y) + b.has(x + 2, y) + b.has(x, y + 1) + b.has(x, y - 1) > 2) b.put(x, y, C.bark[0]);
    b.outline(hex('#2f1f2c'));
    return bake(b, 19, base);
  }
  function guitar() {
    const b = new Buf(18, 38), base = 35;
    limb(b, 7, base - 14, 12, base - 32, 2, 2, C.bark); b.rect(11, base - 35, 4, 4, C.wood[1], 0.5);
    b.ell(6, base - 5, 5.4, 5, C.maple[3], 0.5); b.ell(7.5, base - 12, 4, 4, C.maple[3], 0.6);
    b.ell(5, base - 6, 3, 3, C.maple[4], 0.7); b.ell(7, base - 9, 1.8, 1.8, C.bark[0]); b.rect(4, base - 4, 4, 1, C.bark[1]);
    b.rim(2, 0.8); b.outline(hex('#2f1f2c'));
    return bake(b, 6, base);
  }
  function mushroom(seed) {
    const b = new Buf(9, 9); b.rect(3, 4, 2, 4, C.cloth[4], 0.4); b.rows(1, [[2, 5], [1, 6], [1, 6]], C.red[3], 0.7); b.put(3, 1, C.cloth[5], 0.9); b.put(5, 2, C.cloth[5], 0.9); b.put(1, 3, C.red[1]);
    return bake(b, 4, 8);
  }

  // ---------- the avatars ----------
  // facing: 0 down, 1 up, 2 left, 3 right. 32 x 46 pixels, feet at (16, 42)
  const AW = 32, AH = 46, AX = 16, AY = 42;
  const span = k => [AX - k, AX - 1 + k];
  const tone = (h, k) => { const c = hex(h); return k > 0 ? mix(c, [255, 236, 200], k) : mix(c, [58, 22, 62], -k); };
  const HEAD = [4, 6, 7, 8, 8, 8, 8, 8, 8, 8, 8, 7, 6, 4];
  function paintAvatar(av, face, o) {
    if (face === 3) return flip(paintAvatar(av, 2, o));
    const b = new Buf(AW, AH), OUT = hex('#2c1a26');
    const sk = hex(av.s), sk1 = tone(av.s, -0.22), sk2 = tone(av.s, 0.3), hc = hex(av.hc), hc1 = tone(av.hc, -0.34), hc2 = tone(av.hc, 0.26);
    const sh = hex(av.sh), sh1 = tone(av.sh, -0.3), sh2 = tone(av.sh, 0.25), tr = hex('#4a4460'), tr1 = hex('#332f48'), bo = hex('#5e3c30');
    const side = face === 2, back = face === 1, walk = o.walk || 0, sit = o.sit, step = walk === 1 ? -1 : walk === 3 ? 1 : 0;
    const up = sit ? 4 : step ? -1 : 0;                 // how far the upper body moves down
    const hy = AY - 27 + up, ty = hy + 13;              // top of the head, top of the torso
    const hair = av.hs !== 'none', hat = av.h && av.h !== 'none';
    // --- hair hanging behind the body
    if (av.hs === 'long') {
      if (side) b.rows(hy + 9, Array.from({ length: 12 }, (_, i) => [AX - 1, AX + 8 - (i > 9 ? i - 9 : 0)]), (x, y) => (x + y) % 5 ? hc : hc1);
      else if (!back) b.rows(hy + 8, Array.from({ length: 12 }, (_, i) => span(i > 10 ? 7 : 9)), hc1);
    }
    // --- legs
    if (sit) {
      if (side) { b.rect(AX - 9, AY - 6, 10, 3, tr, 0); b.rect(AX - 9, AY - 3, 3, 3, tr1); b.rect(AX - 11, AY - 1, 5, 2, bo); }
      else if (!back) { b.rect(AX - 6, AY - 5, 5, 4, tr); b.rect(AX + 1, AY - 5, 5, 4, tr); b.rect(AX - 6, AY - 2, 5, 1, tr1); b.rect(AX + 1, AY - 2, 5, 1, tr1); b.rect(AX - 6, AY - 1, 5, 2, bo); b.rect(AX + 1, AY - 1, 5, 2, bo); }
      else b.rect(AX - 6, AY - 5, 12, 4, tr1);
    } else if (side) {
      const legs = step === 0 ? [[-3, 0], [0, 0]] : step < 0 ? [[-6, 1], [3, 0]] : [[-5, 0], [2, 1]];
      legs.forEach(([x, u], i) => { b.rect(AX + x, AY - 5 - (step ? 1 : 0), 4, 5 - u + (step ? 1 : 0), i ? tr : tr1); b.rect(AX + x - 1, AY - 1 - u, 5, 2, bo); });
    } else {
      [-1, 1].forEach(s => { const x = s < 0 ? AX - 5 : AX + 1, u = step === s ? 2 : 0; b.rect(x, AY - 5, 4, 5 - u, s < 0 ? tr1 : tr); b.rect(x, AY - 1 - u, 4, 2, bo); });
    }
    // --- torso
    const T = side ? [3, 4, 5, 5, 5, 5, 5, 5, 4] : [4, 6, 6, 6, 6, 6, 6, 6, 5];
    b.rows(ty, T.map(span), (x, y) => y > ty + 6 ? sh1 : x < AX - 3 ? sh1 : x > AX + 1 && y < ty + 4 ? sh2 : sh);
    if (!back && !side) { b.rect(AX - 1, ty + 2, 1, 6, sh1); b.put(AX - 1, ty + 4, hex('#f6e6bd')); }
    b.rows(ty, [span(3)], back ? sh1 : sh2);            // collar
    // --- arms
    const arm = (x, dy, c) => { b.rect(x, ty + 1 + dy, 2, 6, c); b.rect(x, ty + 7 + dy, 2, 2, x < AX ? sk1 : sk); };
    if (o.warm && !back) {                              // hands held out to the fire
      if (side) { b.rect(AX - 7, ty + 4, 7, 2, sh1); b.rect(AX - 9, ty + 4, 2, 2, sk); }
      else { b.rect(AX - 8, ty + 2, 2, 4, sh1); b.rect(AX + 6, ty + 2, 2, 4, sh1); b.rect(AX - 6, ty + 5, 3, 2, sh1); b.rect(AX + 3, ty + 5, 3, 2, sh1); b.rect(AX - 3, ty + 5, 2, 2, sk); b.rect(AX + 1, ty + 5, 2, 2, sk); }
    } else if (side) arm(AX - 1 + step * 3, step ? 0 : 1, sh1);
    else { arm(AX - 8, step, sh1); arm(AX + 6, -step, sh1); }
    // --- head
    b.rows(hy, HEAD.map(span), (x, y) => y > hy + 11 || x < AX - 6 ? sk1 : x > AX + 3 && y > hy + 4 && y < hy + 9 ? sk2 : sk);
    // --- face
    if (!back) {
      const eye = hex('#2a1820'), bl = mix(sk, [236, 96, 96], 0.42), ex = side ? [AX - 6, AX] : [AX - 5, AX + 4];
      const e = side ? [ex[0]] : ex;
      for (const x of e) { if (o.blink) b.rect(x - (side ? 0 : 0), hy + 9, 1, 1, eye); else { b.rect(x, hy + 7, 1, 3, eye); } }
      if (side) { b.put(AX - 9, hy + 9, sk); b.rect(AX - 5, hy + 10, 2, 1, bl); b.rect(AX - 7, hy + 11, 2, 1, sk1); }
      else { b.rect(AX - 7, hy + 10, 2, 1, bl); b.rect(AX + 5, hy + 10, 2, 1, bl); b.rect(AX - 1, hy + 11, 2, 1, o.smile ? hex('#a04840') : sk1); }
    }
    // --- hair
    if (hair) {
      const col = (x, y) => (y < hy + 2 && x > AX && x < AX + 6) || (y === hy + 2 && x > AX + 3 && x < AX + 7) ? hc2 : (x + y * 2) % 9 === 0 && y > hy + 1 ? hc1 : hc;
      b.rows(hy - 2, [4, 6, 8, 8, 9, 9].map(span), col);
      if (back) {
        const len = av.hs === 'long' ? 18 : 9;
        b.rows(hy + 4, Array.from({ length: len }, (_, i) => span(i < 7 ? 9 : av.hs === 'long' ? (i > len - 3 ? 8 : 9) : 9 - (i - 6) * 2)), (x, y) => x % 4 === 0 && y > hy + 5 ? hc1 : col(x, y));
        if (av.hs === 'long') for (let x = AX - 8; x < AX + 8; x += 3) b.del(x, hy + 21);
      } else if (side) {
        const L = [1, 2, 3, 2, 2, 3, 3, 4, 5, 7, 8, 8, 8, 8, 8, 8, 7, 5];
        L.forEach((n, i) => { for (let j = 0; j < n; j++) b.put(AX - 9 + i, hy + 4 + j, j === n - 1 ? hc1 : col(AX - 9 + i, hy + 4 + j)); });
        b.rect(AX + 1, hy + 8, 2, 3, sk1); b.put(AX + 1, hy + 9, sk);        // ear
      } else {
        const L = [7, 6, 4, 3, 3, 2, 1, 2, 3, 2, 1, 2, 2, 3, 3, 4, 6, 7];
        L.forEach((n, i) => { for (let j = 0; j < n; j++) b.put(AX - 9 + i, hy + 4 + j, j === n - 1 && n < 6 ? hc1 : col(AX - 9 + i, hy + 4 + j)); });
        if (av.hs === 'long') { b.rect(AX - 9, hy + 10, 2, 9, hc); b.rect(AX + 7, hy + 10, 2, 9, hc); b.rect(AX - 9, hy + 18, 2, 1, hc1); b.rect(AX + 7, hy + 18, 2, 1, hc1); }
      }
      if (av.hs === 'bun' && !hat) { const bx = side ? AX + 3 : AX - 0.5; b.ell(bx, hy - 5, 4.4, 3.8, (u, v) => u > 0.1 && v < 0 ? hc2 : v > 0.5 ? hc1 : hc); }
      if (av.hs === 'curly') {
        const pts = side ? [[-8, 3], [-5, -1], [0, -3], [5, -2], [8, 1], [9, 5], [9, 9]] : [[-9, 6], [-9, 2], [-6, -2], [-1, -3], [5, -2], [8, 2], [8, 6]];
        for (const [x, y] of pts) if (!hat || y > 2) b.ell(AX + x, hy + y, 2.8, 2.8, (u, v) => u > 0 && v < 0.1 ? hc2 : v > 0.4 ? hc1 : hc);
      }
    }
    // --- hat
    if (av.h === 'beanie') {
      const h0 = av.hc === '#c9c4bd' ? '#c9506a' : '#e9dcc0', a = hex(h0), a1 = tone(h0, -0.25);
      b.rows(hy - 4, [4, 6, 8, 8, 9, 9].map(span), (x, y) => (x % 3 === 0 ? a1 : a));
      b.rows(hy + 2, [9, 9].map(span), (x) => x % 2 ? tone(h0, 0.35) : a);
      b.ell(AX - 0.5, hy - 6, 2.4, 2.2, hex('#fdf4e0'));
    } else if (av.h === 'cap') {
      const a = hex('#3f6aa0'), a1 = hex('#2c4a78'), a2 = hex('#6c98c4');
      b.rows(hy - 3, [4, 6, 8, 8, 9, 9].map(span), (x, y) => y < hy && x > AX + 1 ? a2 : x % 6 === 0 ? a1 : a);
      if (side) b.rows(hy + 3, [[AX - 13, AX - 3], [AX - 12, AX - 4]], a1); else if (!back) b.rows(hy + 3, [span(8), span(7)], a1);
    } else if (av.h === 'straw') {
      const a = hex('#e2bd6a'), a1 = hex('#b98d42'), a2 = hex('#f6dc92');
      b.rows(hy - 4, [5, 6, 7, 7, 7].map(span), (x, y) => (x + y) % 3 ? a : a1);
      b.rows(hy, [7, 7].map(span), hex('#b7412e'));
      b.rows(hy + 1, [10, 13, 13, 10].map(span), (x, y) => y > hy + 2 ? a1 : (x + y) % 4 ? a : a2);
    }
    // --- the talisman from the old church
    if (o.tal && !back) { const x = side ? AX - 4 : AX - 1; b.line(x - 2, ty, x, ty + 3, hex('#8a5f37')); b.line(x + 3, ty, x + 1, ty + 3, hex('#8a5f37')); b.rect(x, ty + 3, 2, 2, hex('#ffd36b')); b.put(x, ty + 4, hex('#d3524a')); }
    b.rim(3, 1, 0.1);
    b.outline(OUT);
    return b;
  }
  const avCache = new Map();
  function avatar(av, face, o = {}) {
    const key = [av.s, av.hc, av.hs, av.sh, av.h, face, o.walk || 0, o.sit ? 1 : 0, o.warm ? 1 : 0, o.blink ? 1 : 0, o.tal ? 1 : 0, o.smile ? 1 : 0].join();
    let s = avCache.get(key);
    if (!s) { if (avCache.size > 600) avCache.clear(); s = bake(paintAvatar(av, face, o), AX, AY); avCache.set(key, s); }
    return s;
  }

  // ---------- fire ----------
  // Drawn fresh about 14 times a second: a teardrop of rising noise in five flat colours.
  const FL = ['#a8321f', '#e2572b', '#f78a2a', '#ffc13d', '#ffee9a', '#fffbe0'].map(hex);
  const flameCv = canvas(64, 104), flameG = flameCv.getContext('2d');
  let flameKey = '';
  function flame(t, scale, tint, tintA) {
    const fr = Math.floor(t * 14), key = fr + '|' + scale.toFixed(2) + (tint || '') + (tintA || 0).toFixed(1);
    if (key === flameKey) return flameCv;
    flameKey = key;
    const W = 64, H = 104, im = flameG.createImageData(W, H), d = im.data, q = fr / 14, h = 37 * scale, w = 13.5 * (1 + (scale - 1) * 0.6);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = (H - 4 - y) / h; if (v < -0.12 || v > 1.5) continue;
      const sway = Math.sin(q * 3.1 + v * 3) * 2.2 * v * scale, u = (x - W / 2 + 0.5 - sway) / w;
      const lick = noise(x / (4.6 * scale), y / (7 * scale) + q * 5.2, 5) - 0.5, lick2 = noise(x / (2.6 * scale), y / (4 * scale) + q * 8, 9) - 0.5;
      const body = v < 0.22 ? Math.sqrt(Math.max(0, 1 - Math.pow((0.22 - v) / 0.34, 2))) : Math.pow(Math.max(0, 1 - (v - 0.22) / 0.86), 1.15);
      const f = body - Math.abs(u) + (lick * 0.62 + lick2 * 0.24) * (0.25 + v * 0.9);
      if (f < 0.04) continue;
      const core = f * 1.28 - v * 0.28;
      let c = FL[core < 0.06 ? 0 : core < 0.27 ? 1 : core < 0.48 ? 2 : core < 0.7 ? 3 : core < 0.92 ? 4 : 5];
      if (core < 0.06 && v > 0.95) continue;
      if (tint && core < 0.72) c = mix(c, tint, tintA * 0.8);
      const k = (y * W + x) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
    }
    flameG.putImageData(im, 0, 0);
    return flameCv;
  }

  // ---------- turning a smooth drawing into pixel art (the church, stones, windows…) ----------
  const MASTER = [].concat(...Object.values(C), ramp('#0b0a12', '#14121e', '#1e1a2a', '#2a2438', '#3a3450', '#544c70', '#7a7098', '#a8a0c4', '#d8d0ea', '#f6f0ff', '#fff8e4', '#ffe7a8', '#ffd36b', '#f2a03d', '#1f4c9c', '#3d6fc8', '#7aa4e8', '#5a2f8c', '#8a5bd0', '#c39cf0', '#8c1f3c', '#d8486c', '#f49ab0', '#0f5a5a', '#2fa89c', '#8fe4d0'));
  const lut = new Int16Array(32768).fill(-1);
  function nearest(r, g, b) {
    const i = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3);
    if (lut[i] < 0) { let best = 0, bd = 1e9; MASTER.forEach((c, j) => { const dr = c[0] - r, dg = c[1] - g, db = c[2] - b, q = dr * dr * 0.35 + dg * dg * 0.5 + db * db * 0.25; if (q < bd) { bd = q; best = j; } }); lut[i] = best; }
    return MASTER[lut[i]];
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);
  // src: a canvas whose pixels are 1/k of an art pixel. Returns a canvas at art size, in the palette above.
  function toPixels(src, k, dither = 12, soft = 0.5) {
    const w = Math.floor(src.width / k), h = Math.floor(src.height / k), sd = src.getContext('2d').getImageData(0, 0, w * k, h * k).data;
    const out = canvas(w, h), g = out.getContext('2d'), im = g.createImageData(w, h), d = im.data, n = k * k;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, q = 0, b = 0, a = 0;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const p = ((y * k + j) * w * k + x * k + i) * 4, al = sd[p + 3]; r += sd[p] * al; q += sd[p + 1] * al; b += sd[p + 2] * al; a += al; }
      if (a / n / 255 < soft || !a) continue;
      const e = BAYER[(y & 3) * 4 + (x & 3)] * dither, c = nearest(clamp(r / a + e, 0, 255), clamp(q / a + e, 0, 255), clamp(b / a + e, 0, 255)), p = (y * w + x) * 4;
      d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return out;
  }
  // snap a small canvas that's redrawn all the time to the palette, in place
  function snap(cv) {
    const g = cv.getContext('2d'), im = g.getImageData(0, 0, cv.width, cv.height), d = im.data, w = cv.width;
    for (let k = 0, i = 0; k < d.length; k += 4, i++) { const e = BAYER[((i / w | 0) & 3) * 4 + (i % w & 3)] * 7, c = nearest(clamp(d[k] + e, 0, 255), clamp(d[k + 1] + e, 0, 255), clamp(d[k + 2] + e, 0, 255)); d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; }
    g.putImageData(im, 0, 0);
  }
  // draw(g) paints in world units round (0,0); the box says how far it reaches. warm: bright yellow pixels keep glowing.
  function fromDrawing(draw, box, o = {}) {
    const K = 3, w = Math.ceil((box.l + box.r) / U), h = Math.ceil((box.t + box.b) / U), src = canvas(w * K, h * K), g = src.getContext('2d', { willReadFrequently: true });
    g.scale(K / U, K / U); g.translate(box.l, box.t); draw(g);
    const art = toPixels(src, K, o.dither === undefined ? 8 : o.dither), id = art.getContext('2d').getImageData(0, 0, w, h).data, b = new Buf(w, h), glow = new Buf(w, h);
    for (let i = 0; i < w * h; i++) { const p = i * 4; if (!id[p + 3]) continue; const c = [id[p], id[p + 1], id[p + 2]], x = i % w, y = (i / w) | 0; b.put(x, y, c, 0); if (o.warm && c[0] > 200 && c[1] > 118 && c[2] < 190 && c[0] - c[2] > 60) glow.put(x, y, dim(c, 0.8)); }
    b.rim(o.rim || 3, o.sun === undefined ? 0.85 : o.sun, o.base === undefined ? 0.1 : o.base);
    if (o.outline) b.outline(hex(o.outline));
    return bake(b, Math.round(box.l / U), Math.round(box.t / U), o.warm ? glow : null);
  }

  // ---------- the ground ----------
  // how far every pixel near these lines is from them (99 = far away)
  function lineField(lines, w, h, reach) {
    const f = new Float32Array(w * h).fill(99);
    for (const p of lines) for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      const y1 = Math.min(h - 1, Math.max(ay, by) + reach), x1 = Math.min(w - 1, Math.max(ax, bx) + reach);
      for (let y = Math.max(0, Math.floor(Math.min(ay, by) - reach)); y <= y1; y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - reach)); x <= x1; x++) {
        let t = ((x - ax) * dx + (y - ay) * dy) / l; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - ax - t * dx, ey = y - ay - t * dy, d = Math.sqrt(ex * ex + ey * ey), k = y * w + x; if (d < f[k]) f[k] = d;
      }
    }
    return f;
  }
  // a slow-changing noise, worked out every 4 pixels and blended in between
  function softField(w, h, fn) {
    const cw = Math.ceil(w / 4) + 2, ch = Math.ceil(h / 4) + 2, c = new Float32Array(cw * ch), f = new Float32Array(w * h);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) c[y * cw + x] = fn(x * 4, y * 4);
    for (let y = 0, i = 0; y < h; y++) { const v = (y & 3) / 4, r = (y >> 2) * cw; for (let x = 0; x < w; x++, i++) { const q = r + (x >> 2), u = (x & 3) / 4; f[i] = (c[q] * (1 - u) + c[q + 1] * u) * (1 - v) + (c[q + cw] * (1 - u) + c[q + cw + 1] * u) * v; } }
    return f;
  }
  function buildWorld(L) {
    const GW = L.W / U, GH = L.H / U, F = { x: L.FIRE.x / U, y: L.FIRE.y / U }, A = v => v / U;
    const pts = p => p.map(([x, y]) => [x / U, y / U]), paths = L.PATHS.map(pts), trail = pts(L.TRAIL);
    const lake = { x: A(L.LAKE.x), y: A(L.LAKE.y), rx: A(L.LAKE.rx), ry: A(L.LAKE.ry) }, dock = { x0: A(L.DOCK.x0), x1: A(L.DOCK.x1), y0: A(L.DOCK.y0), y1: A(L.DOCK.y1) };
    const glade = { x: A(L.GLADE.x), y: A(L.GLADE.y), r: A(L.GLADE.r) }, yard = { x: A(L.YARD.x), y: A(L.YARD.y), rx: A(L.YARD.rx), ry: A(L.YARD.ry) }, deep = A(L.W0);
    const b = new Buf(GW, GH), kind = new Uint8Array(GW * GH);    // 0 grass, 1 bare earth, 2 water, 3 planks, 4 shore
    const G = {
      green: ramp('#3f6a34', '#517f37', '#66943c', '#7da844'), olive: ramp('#646a30', '#7a7d36', '#91903c', '#a7a445'), ochre: ramp('#866a30', '#a08236', '#b8993e', '#cdaf4c'),
      soil: ramp('#5f4632', '#745638', '#8a6840', '#a07b4b'), moss: ramp('#2f5340', '#3d6644', '#4e7a48', '#63904e'), sand: C.sand.slice(1, 5), damp: ramp('#6c5a40', '#8a7048', '#a88a56', '#c3a56a')
    };
    const W0 = [hex('#1d4a6e'), hex('#23597c'), hex('#2d6d8a'), hex('#3d8796'), hex('#62a9a2'), hex('#a4d3bd')];
    const pathF = lineField(paths, GW, GH, 18), trailF = lineField([trail], GW, GH, 14);
    const bigF = softField(GW, GH, (x, y) => fbm(x / 74, y / 52, 11)), midF = softField(GW, GH, (x, y) => fbm(x / 26, y / 17, 23)), wobF = softField(GW, GH, (x, y) => fbm(x / 15, y / 12, 41) - 0.5), hazeF = softField(GW, GH, (x, y) => fbm(x / 60, y / 40, 91));
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const i = y * GW + x;
      const big = bigF[i], mid = midF[i], stroke = noise((x + y * 1.6) / 9, (y - x * 0.12) / 2.6, 31), j = hash(x >> 1, y, 3) - 0.5, wob = wobF[i];
      let R, k = 0;
      const g = big * 0.72 + mid * 0.38 + (stroke - 0.5) * 0.16 + j * 0.05;
      R = g < 0.44 ? G.green : g < 0.56 ? G.olive : g < 0.7 ? G.ochre : G.soil;
      const dp = smooth(deep - 40, deep + 90, x + (big - 0.5) * 90);
      if (dp > 0.5 + j * 0.3) R = g < 0.55 ? G.moss : g < 0.68 ? G.olive : G.soil;
      let v = mid * 0.5 + stroke * 0.62 + j * 0.24;
      // the glade and the churchyard: soft, light grass
      const gd = Math.hypot((x - glade.x) / (glade.r + 12), (y - glade.y) / ((glade.r + 12) * 0.8)) + wob * 0.35;
      const yd = Math.hypot((x - yard.x) / yard.rx, (y - yard.y) / yard.ry) + wob * 0.35;
      if (gd < 0.98 || yd < 0.95) { R = Math.min(gd, yd) < 0.8 || g < 0.5 ? G.green : G.olive; v += 0.1; }
      const ring = Math.abs(Math.hypot((x - glade.x) / 35, (y - glade.y) / 28) - 1);
      if (ring < 0.17 + wob * 0.3) { R = G.soil; k = 1; }
      // clearing: warm trodden sand round the fire, worn grass further out
      const fd = Math.hypot((x - F.x) / 1.16, y - F.y) + wob * 26 + (stroke - 0.5) * 9;
      const pd = pathF[i] + wob * 9 + (stroke - 0.5) * 3, td = trailF[i] + wob * 7;
      if (fd < 104 && fd > 80 && g > 0.34) R = G.ochre;
      if (pd < 9.5) { R = pd < 6.2 ? G.sand : G.soil; k = 1; if (pd < 6.2) v = v * 0.8 - 0.05; }
      if (td < 4.4) { R = G.soil; k = 1; }
      if (fd < 84) { R = fd < 73 ? G.sand : G.ochre; k = fd < 73 ? 1 : 0; if (fd < 73) v = 0.28 + stroke * 0.36 + mid * 0.24 + (fd < 34 ? -0.05 : 0); }
      // the lake
      const la = Math.atan2(y - lake.y, x - lake.x), ld = Math.hypot((x - lake.x) / (lake.rx + 1), (y - lake.y) / (lake.ry + 1)) + Math.sin(la * 5 + 1) * 0.012 + (noise(x / 9, y / 9, 71) - 0.5) * 0.05;
      if (ld < 1.17) { if (ld < 1.12 + wob * 0.16) { R = ld < 1.05 ? G.damp : G.sand; k = 4; v = 0.3 + stroke * 0.5 + j * 0.2; } }
      let c = R[clamp(Math.floor(v * 4.1), 0, 3)], lit = 0;
      if (k === 1 && R === G.sand && stroke > 0.86 && hash(x >> 2, y, 9) > 0.5) c = C.sand[0];
      if (ld < 1) {
        k = 2;
        const w = noise(x / 13 + noise(x / 30, y / 9, 5) * 2, y / 3.4, 77), depth = 1 - ld;
        const q = (depth < 0.035 ? 4.2 : depth < 0.1 ? 3.1 : depth < 0.22 ? 2.2 : depth < 0.45 ? 1.3 : 0.6) + (w - 0.5) * 1.5;
        c = W0[clamp(Math.round(q), 0, 4)];
        if (depth < 0.018 + (w - 0.5) * 0.02) c = W0[5];
        lit = w > 0.7 && depth > 0.04 ? 0.75 : 0.12;
      } else if (ld < 1.02) c = G.damp[0];
      b.put(x, y, c, lit); kind[i] = k;
    }
    // flat stones sunk in the ground
    const r = rng(404), at = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH ? kind[(y | 0) * GW + (x | 0)] : 9;
    const slab = (cx, cy, rx, ry, seed) => { for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) { const u = x / rx, v = y / ry, a = Math.atan2(v, u); if (Math.hypot(u, v) > 0.9 + Math.sin(a * 4 + seed) * 0.1) continue; const n = noise((cx + x) / 3, (cy + y) / 2, seed); b.put(cx + x, cy + y, C.rock[y > ry - 2 ? 1 : n > 0.62 ? 4 : n > 0.3 ? 3 : 2]); } };
    for (let i = 0; i < 95; i++) {
      const x = Math.round(r() * GW), y = Math.round(r() * GH); if (at(x, y) !== 0 || Math.hypot(x - F.x, y - F.y) < 84) continue;
      for (let q = 0; q < 2 + r() * 4; q++) slab(x + Math.round((r() - 0.5) * 22), y + Math.round((r() - 0.5) * 11), 3 + Math.round(r() * 5), 2 + Math.round(r() * 2), i);
    }
    for (let i = 0; i < 5; i++) slab(Math.round(A(L.CHURCH.x) + (i % 2 ? 3 : -2)), Math.round(A(L.CHURCH.y) + 6 + i * 6), 8, 3, i + 50);
    // tufts, thick in places and thin in others
    const tuft = (x, y, R, s) => {
      const n = 3 + Math.floor(s() * 4);
      for (let i = 0; i < n; i++) {
        const lean = (i - (n - 1) / 2) * 0.62 + (s() - 0.5) * 0.4, h = 3 + Math.floor(s() * 4) - Math.abs(i - (n - 1) / 2) * 0.6;
        for (let q = 0; q < h; q++) {
          const px = Math.round(x + (i - (n - 1) / 2) * 1.1 + lean * q * 0.72), py = Math.round(y - q), top = q / h;
          b.put(px, py, R[clamp((hash(x, y, 3) > 0.5 ? 2 : 1) + Math.floor(top * 3.2), 0, 5)]);
          if (q > 1 && (q + i) % 2 === 0) b.put(px + (lean < 0 ? -1 : 1), py, R[clamp(2 + Math.floor(top * 3), 0, 5)]);
        }
      }
      for (let q = -n; q <= n; q++) if (hash(x + q, y, 8) > 0.72) b.put(x + (q >> 1), y + 1, R[1]);
    };
    const tr = rng(505), order = [];
    for (let i = 0; i < 9200; i++) order.push([Math.floor(tr() * GW), Math.floor(tr() * GH)]);
    order.sort((p, q) => p[1] - q[1]);
    for (const [x, y] of order) {
      const dens = fbm(x / 30, y / 22, 61); if (dens < 0.42 + tr() * 0.2) continue;
      if (at(x, y) !== 0 || at(x, y + 3) !== 0 || at(x - 4, y) > 1 || at(x + 4, y) > 1) continue;
      if (Math.hypot(x - F.x, y - F.y) < 78 || Math.hypot((x - glade.x) / 34, (y - glade.y) / 28) < 1) continue;
      if (Math.abs(x - A(L.CHURCH.x)) < 14 && y > A(L.CHURCH.y) && y < A(L.CHURCH.y) + 36) continue;
      const n = fbm(x / 44 + 9, y / 34, 67), far = x > deep;
      const R = far ? (n < 0.5 ? C.pine : n < 0.62 ? C.leaf : C.olive) : n < 0.4 ? C.leaf : n < 0.52 ? C.olive : n < 0.68 ? C.gold : tr() < 0.55 ? C.gold : C.maple;
      tuft(x, y, R, tr);
    }
    // flowers, fallen leaves, pebbles
    for (let i = 0; i < 1500; i++) {
      const x = Math.floor(tr() * GW), y = Math.floor(tr() * GH), k = at(x, y); if (k > 1) continue;
      const inG = Math.hypot((x - glade.x) / glade.r, (y - glade.y) / (glade.r * 0.8)) < 1 || Math.hypot((x - yard.x) / yard.rx, (y - yard.y) / yard.ry) < 1, p = tr();
      if (inG && k === 0) { const f = [hex('#f8e27a'), hex('#fff4dc'), hex('#c8b0f4'), hex('#f6a8bc')][i % 4]; b.put(x, y, f, 0.5); b.put(x + 1, y, f, 0.5); b.put(x, y + 1, C.leaf[2]); if (p < 0.4) b.put(x, y - 1, f, 0.6); }
      else if (p < 0.55) { const R = tr() < 0.6 ? C.maple : C.gold, q = 2 + Math.floor(tr() * 3); b.put(x, y, R[q]); b.put(x + 1, y, R[q]); if (p < 0.2) b.put(x, y + 1, R[q - 1]); }
      else if (p < 0.7) { b.put(x, y, C.rock[3]); b.put(x + 1, y, C.rock[4]); b.put(x, y + 1, C.rock[1]); b.put(x + 1, y + 1, C.rock[2]); }
    }
    // reeds and lily pads
    for (let i = 0; i < 70; i++) {
      const a = tr() * Math.PI * 2; if (Math.cos(a) < -0.86 || (Math.abs(a - Math.PI) < 0.5)) continue;
      const x = Math.round(lake.x + Math.cos(a) * lake.rx * 1.0), y = Math.round(lake.y + Math.sin(a) * lake.ry * 1.0); if (noise(a * 3, 1, 12) < 0.48) continue;
      const h = 7 + Math.floor(tr() * 7); for (let q = 0; q < h; q++) b.put(x + Math.round(q * 0.12 * (i % 3 - 1)), y - q, C.leaf[clamp(1 + Math.floor(q / h * 4), 0, 4)]);
      if (i % 3 === 0) b.rect(x, y - h - 2, 2, 4, C.bark[2]);
    }
    for (let i = 0; i < 17; i++) {
      const a = 2.1 + tr() * 2.7, q = 0.62 + tr() * 0.25, x = Math.round(lake.x + Math.cos(a) * lake.rx * q), y = Math.round(lake.y + Math.sin(a) * lake.ry * q);
      if (Math.abs(y - dock.y0 - 6) < 14 && x < dock.x1 + 8) continue;
      b.ell(x, y, 4, 2.2, (u, v) => u > 0.2 && Math.abs(v) < 0.3 ? W0[2] : C.leaf[v < -0.1 ? 4 : 3], 0.2); if (i % 4 === 0) { b.rect(x - 1, y - 3, 3, 2, hex('#f6a8bc'), 0.4); b.put(x, y - 4, hex('#fff0f0'), 0.6); }
    }
    // the dock
    for (let x = dock.x0 + 8; x < dock.x1; x += 21) { b.rect(Math.round(x), dock.y1 - 1, 3, 7, C.wood[1]); b.rect(Math.round(x), dock.y1 + 5, 3, 1, W0[4]); }
    for (let y = Math.round(dock.y0) - 1; y < dock.y1; y++) for (let x = Math.round(dock.x0); x < dock.x1; x++) {
      const pl = Math.floor((x - dock.x0) / 6), e = (x - Math.round(dock.x0)) % 6, last = y > dock.y1 - 2;
      b.put(x, y, C.wood[last ? 1 : e === 0 ? 1 : clamp(3 + (hash(pl, 1, 5) > 0.6 ? 1 : 0) - (hash(x, y >> 1, 6) > 0.86 ? 1 : 0) + (y < dock.y0 ? 1 : 0), 0, 5)]); kind[y * GW + x] = 3;
    }
    for (let y = dock.y1; y < dock.y1 + 3; y++) for (let x = Math.round(dock.x0 + 6); x < dock.x1; x++) if (at(x, y) === 2) b.put(x, y, W0[0], 0);

    // ----- trees: which kind grows where -----
    const S = {
      fir: [fir(1, C.pine, 17, 74, 6), fir(2, C.pine, 15, 66, 5), fir(3, C.teal, 17, 78, 6), fir(4, C.teal, 14, 62, 5), fir(5, C.sage, 16, 70, 5), fir(6, C.blue, 15, 74, 6), fir(7, C.blue, 13, 60, 5)],
      col: [column(8, C.teal, 9, 76), column(9, C.blue, 9, 68), column(10, C.pine, 9, 80), column(11, C.sage, 8, 62)],
      round: [roundTree(12, C.olive, 1), roundTree(13, C.gold, 1), roundTree(14, C.leaf, 1.02), roundTree(15, C.olive, 0.86), roundTree(16, C.gold, 0.84), roundTree(17, C.leaf, 0.88)],
      maple: [roundTree(18, C.maple, 0.98), roundTree(19, C.maple, 0.82), airyTree(20, C.maple, 1), roundTree(23, C.rust, 0.9)],
      airy: [airyTree(21, C.gold, 1), airyTree(22, C.olive, 1.05)],
      bush: [bush(31, C.leaf), bush(32, C.olive, 1.05), bush(33, C.gold, 0.9), bush(34, C.pine, 1.1), bush(35, C.maple, 0.85), bush(36, C.teal, 1)]
    };
    const pick = (list, h) => list[Math.floor(h * list.length) % list.length];
    const trees = L.TREES.map((t, i) => {
      const h = hash(Math.round(t.x), Math.round(t.y), 5), h2 = hash(Math.round(t.y), Math.round(t.x), 9), far = t.x > L.W0 - 40;
      let sp;
      if (t.pine) sp = h < 0.72 ? pick(S.fir, h2) : pick(S.col, h2);
      else sp = far ? (h < 0.6 ? pick(S.round, h2) : pick(S.fir, h2)) : h < 0.52 ? pick(S.round, h2) : h < 0.82 ? pick(S.maple, h2) : pick(S.airy, h2);
      return { x: t.x, y: t.y, sp, tree: true };
    });
    // a wall of forest just past the edges of the map, for framing
    const deco = [], er = rng(606);
    for (let x = 10; x < L.W; x += 38 + er() * 26) deco.push({ x, y: 12 + er() * 26, sp: er() < 0.62 ? pick(S.fir, er()) : er() < 0.5 ? pick(S.round, er()) : pick(S.maple, er()), tree: true });
    for (let x = -10; x < L.W + 20; x += 40 + er() * 26) deco.push({ x, y: L.H + 34 + er() * 46, sp: er() < 0.6 ? pick(S.fir, er()) : er() < 0.55 ? pick(S.round, er()) : pick(S.maple, er()), tree: true });
    for (const x0 of [2, L.W - 2]) for (let y = 60; y < L.H + 20; y += 54 + er() * 30) deco.push({ x: x0 + (er() - 0.5) * 14, y, sp: er() < 0.65 ? pick(S.fir, er()) : pick(S.round, er()), tree: true });
    // bushes at the feet of trees, rocks, stumps, mushrooms
    const free = (x, y, pad) => x > 20 && y > 40 && x < L.W - 20 && y < L.H - 12 && Math.hypot(x - L.FIRE.x, y - L.FIRE.y) > 210 && at(x / U, y / U) === 0 && at((x - pad) / U, y / U) === 0 && at((x + pad) / U, y / U) === 0 && !L.keep(x, y);
    trees.forEach((t, i) => {
      if (er() < 0.62) { const x = t.x + (er() < 0.5 ? -1 : 1) * (18 + er() * 26), y = t.y + 4 + er() * 16; if (free(x, y, 24)) deco.push({ x, y, sp: pick(S.bush, er()), low: true }); }
      if (er() < 0.14) { const x = t.x + (er() - 0.5) * 60, y = t.y + 14 + er() * 14; if (free(x, y, 8)) deco.push({ x, y, sp: mushroom(i), low: true }); }
    });
    for (let i = 0; i < 40; i++) { const x = er() * L.W, y = 60 + er() * (L.H - 90); if (free(x, y, 34) && !L.TREES.some(t => Math.hypot(t.x - x, t.y - y) < 40)) deco.push({ x, y, sp: er() < 0.5 ? pick(S.bush, er()) : stump(i, false), low: true }); }
    L.ROCKS.forEach((k, i) => { if (!k.flower) deco.push({ x: k.x, y: k.y + k.r * 0.7, sp: boulder(i + 1, k.r * 0.62 + 2, k.r * 0.5 + 2, i % 3 ? C.rock : C.grey), low: true }); });

    // ----- logs to sit on, and the ring of stones -----
    for (const a of L.LOG_ANGLES) {
      const cx = F.x + Math.cos(a) * A(L.LOG_R), cy = F.y + Math.sin(a) * A(L.LOG_R) * 0.8, ang = a + Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang);
      const flipEnd = Math.sin(ang) < 0 ? -1 : 1;     // the sawn end that faces us
      for (let y = -32; y <= 32; y++) for (let x = -32; x <= 32; x++) {
        const u = x * ca + y * sa, v = (-x * sa + y * ca), au = Math.abs(u); if (au > 25) continue;
        const across = Math.abs(ca) > 0.3 ? v : v; if (Math.abs(across) > 5.6) continue;
        const X = Math.round(cx + x), Y = Math.round(cy + y), w = across * (Math.cos(ang) >= 0 ? 1 : -1);   // w < 0: the top side
        const end = u * flipEnd - 20.5;
        if (end > 0 && Math.hypot(end / 4.6, across / 5.6) > 1) continue; if (u * flipEnd < -21 && Math.hypot((au - 21) / 4, across / 5.6) > 1) continue;
        const d = Math.hypot((u * flipEnd - 21.5) / 3.4, across / 5.2);
        if (d < 1) { b.put(X, Y, d > 0.8 ? C.bark[4] : d > 0.52 ? C.sand[4] : d > 0.3 ? C.sand[2] : C.sand[4], 0.6); continue; }
        const grain = hash(Math.floor(u / 5), Math.round(across), 14), k = 3.4 - (w + 5.6) / 11.2 * 3.2 + (grain > 0.72 ? -0.8 : grain < 0.16 ? 0.7 : 0);
        b.put(X, Y, C.bark[clamp(Math.round(k), 0, 4)], w < -1 ? 0.55 : 0.05);
        if (w > 4.6) for (let q = 1; q < 4; q++) if (at(X, Y + q) === 1) { const p = ((Y + q) * GW + X) * 4; b.c[p] *= 0.62; b.c[p + 1] *= 0.55; b.c[p + 2] *= 0.66; }
      }
    }
    b.ell(F.x, F.y, 17, 12.5, (u, v, x, y) => { const d = u * u + v * v, n = hash(x >> 1, y >> 1, 2); return d < 0.3 ? hex('#7a3322') : n > 0.82 ? hex('#a8462a') : n > 0.4 ? hex('#33222c') : hex('#241a24'); });
    for (let i = 0; i < 15; i++) {
      const a = i / 15 * Math.PI * 2 + 0.1, x = F.x + Math.cos(a) * 20.5, y = F.y + Math.sin(a) * 15, w = 4.2 + hash(i, 1, 1) * 1.2, h = 3.6 + hash(i, 2, 1);
      b.ell(x, y + 1.4, w, h, hex('#7a4a3c')); b.ell(x, y, w, h, (u, v) => { const k = -v * 0.9 + u * 0.2 + (hash(Math.round(u * 3), Math.round(v * 3), i) - 0.5) * 0.5; return C.rock[k < -0.35 ? 2 : k < 0.2 ? 3 : k < 0.6 ? 4 : 5]; }, u => u > 0 ? 0.6 : 0.1);
    }

    // ----- the evening sun: long shadows across the ground, light in the gaps -----
    const mc = canvas(GW, GH), mg = mc.getContext('2d', { willReadFrequently: true });
    mg.fillStyle = '#fff'; mg.fillRect(0, 0, GW, GH); mg.imageSmoothingEnabled = false;
    const cast = (sp, x, y, len) => {
      if (!sp.k) { sp.k = canvas(sp.w, sp.h); const q = sp.k.getContext('2d'); q.drawImage(sp.a, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#000'; q.fillRect(0, 0, sp.w, sp.h); }
      const bx = x / U, by = y / U, ux = 0.3, uy = 0.62, vx = SHX * len, vy = SHY * len;
      mg.setTransform(ux, uy, -vx, -vy, bx - sp.ax * ux + sp.ay * vx, by - sp.ax * uy + sp.ay * vy);
      mg.drawImage(sp.k, 0, 0);
    };
    for (const t of trees) cast(t.sp, t.x, t.y, 3.1);
    const gh = rng(707); for (let i = 0; i < 120; i++) { const x = gh() * (L.W + 500), y = gh() * L.H - 160; cast(pick(S.fir, gh()), x, y, 3.4 + gh() * 2.2); }
    for (const t of deco) cast(t.sp, t.x, t.y, t.tree ? 3 : 1.6);
    const extra = L.casters || []; for (const e of extra) cast(e.sp, e.x, e.y, 1.5);
    mg.setTransform(1, 0, 0, 1, 0, 0);
    const md = mg.getImageData(0, 0, GW, GH).data, lit = new Uint8Array(GW * GH);
    const out = { a: canvas(GW, GH), s: canvas(GW, GH), m: canvas(GW, GH) }, ims = {};
    for (const k of ['a', 's', 'm']) ims[k] = out[k].getContext('2d').createImageData(GW, GH);
    // a dark pool at the foot of everything that stands
    const ao = new Float32Array(GW * GH), pool = (x, y, rx, ry, k) => { const cx = x / U, cy = y / U; for (let q = Math.floor(cy - ry); q <= cy + ry; q++) for (let p = Math.floor(cx - rx); p <= cx + rx; p++) { if (p < 0 || q < 0 || p >= GW || q >= GH) continue; const d = Math.hypot((p - cx) / rx, (q - cy) / ry) + (hash(p >> 1, q >> 1, 3) - 0.5) * 0.4; if (d < 1) { const i = q * GW + p; ao[i] = Math.max(ao[i], d < 0.55 ? k : k * 0.55); } } };
    for (const t of trees) pool(t.x - 6, t.y + 2, 17, 8, 0.5);
    for (const t of deco) pool(t.x - 2, t.y, t.tree ? 17 : 10, t.tree ? 8 : 4, 0.45);
    for (const e of extra) pool(e.x - 4, e.y + 1, (e.w || 30) / U, (e.h || 10) / U, 0.45);
    for (let i = 0, k = 0; i < GW * GH; i++, k += 4) {
      const x = i % GW, y = (i / GW) | 0, sun = md[k] > 127 ? 1 : 0, dp = smooth(deep - 20, deep + 160, x), kk = kind[i];
      const haze = hazeF[i];
      let l = sun * (haze < 0.34 + dp * 0.3 ? 0.25 : 1) * (1 - dp * 0.35);
      if (kk === 2) l *= b.l[i]; else l *= 0.86 + b.l[i] * 0.2;
      lit[i] = Math.round((kk === 2 ? 0.2 : l) * 255);
      const o = 1 - ao[i], r0 = b.c[k] * o, g0 = b.c[k + 1] * lerp(1, o, 0.94), b0 = b.c[k + 2] * lerp(1, o, 0.8);
      ims.a.data[k] = r0; ims.a.data[k + 1] = g0; ims.a.data[k + 2] = b0; ims.a.data[k + 3] = 255;
      ims.s.data[k] = r0 * SUN[0] * l; ims.s.data[k + 1] = g0 * SUN[1] * l; ims.s.data[k + 2] = b0 * SUN[2] * l; ims.s.data[k + 3] = 255;
      const ml = l * 0.8; ims.m.data[k] = r0 * MOON[0] * ml; ims.m.data[k + 1] = g0 * MOON[1] * ml; ims.m.data[k + 2] = b0 * MOON[2] * ml + (kk === 2 && ml > 0.4 ? 26 : 0); ims.m.data[k + 3] = 255;
    }
    for (const k of ['a', 's', 'm']) out[k].getContext('2d').putImageData(ims[k], 0, 0);
    // how sunny a spot is (0 to 1), a little blurred: lights up whoever walks through a sunbeam
    const sunAt = (wx, wy) => { const cx = Math.round(wx / U), cy = Math.round(wy / U); let q = 0, n = 0; for (let y = -2; y <= 2; y += 2) for (let x = -3; x <= 3; x += 3) { const X = cx + x, Y = cy + y; if (X < 0 || Y < 0 || X >= GW || Y >= GH) continue; q += lit[Y * GW + X]; n++; } return n ? q / n / 255 : 0; };
    return { ground: out, trees, deco, sunAt, S };
  }

  return { U, clump, limb, under, Buf, bake, hex, ramp, C, mix, clamp, noise, fbm, hash, rng, canvas, fir, column, roundTree, airyTree, bush, stump, boulder, standingStone, tent, lampPost, barrel, crate, woodpile, guitar, mushroom, avatar, paintAvatar, flame, snap, toPixels, fromDrawing, buildWorld, nearest };
})();
